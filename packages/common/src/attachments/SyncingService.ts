import { LogLevels, PowerSyncLogger } from '../utils/Logger.js';
import { AttachmentService } from './AttachmentService.js';
import { AttachmentTransportAdapter } from './AttachmentTransportAdapter.js';
import { LocalStorageAdapter } from './LocalStorageAdapter.js';
import { AttachmentRecord, AttachmentState } from './Schema.js';
import { AttachmentErrorHandler } from './AttachmentErrorHandler.js';
import { AttachmentContext } from './AttachmentContext.js';

/**
 * Orchestrates attachment synchronization between local and remote storage.
 * Handles uploads, downloads, deletions, and state transitions.
 *
 * Remote operations (upload/download/delete) go through the {@link AttachmentTransportAdapter};
 * local file operations use the {@link LocalStorageAdapter}.
 *
 * @internal
 */
export class SyncingService {
  private attachmentService: AttachmentService;
  private localStorage: LocalStorageAdapter;
  private transport: AttachmentTransportAdapter;
  private logger: PowerSyncLogger;
  private errorHandler?: AttachmentErrorHandler;
  private syncConcurrency: number;

  constructor(
    attachmentService: AttachmentService,
    localStorage: LocalStorageAdapter,
    transport: AttachmentTransportAdapter,
    logger: PowerSyncLogger,
    errorHandler?: AttachmentErrorHandler,
    syncConcurrency: number = 1
  ) {
    this.attachmentService = attachmentService;
    this.localStorage = localStorage;
    this.transport = transport;
    this.logger = logger;
    this.errorHandler = errorHandler;
    this.syncConcurrency = syncConcurrency;
  }

  /**
   * Processes attachments based on their state (upload, download, or delete).
   *
   * Each attachment's I/O runs outside the attachment-service mutex, and the row's
   * state transition is persisted immediately after it completes. This keeps the
   * mutex available to concurrent `saveFile` / `deleteFile` / watched-attachment
   * processing while a batch is in flight, and means consumer queries against the
   * attachments queue see incremental progress instead of one atomic commit at the
   * end of the batch.
   *
   * Up to `syncConcurrency` attachments are processed at a time. The workers take attachments
   * from one shared list, so each attachment is processed once.
   *
   * @param attachments - Array of attachment records to process
   * @param options - Optional controls. Pass `signal` (an `AbortSignal`) to interrupt
   *                  the batch: it is checked between attachments and, once aborted, the
   *                  loop exits early — letting `stopSync` stop a running batch within
   *                  one attachment's processing time.
   */
  async processAttachments(
    attachments: AttachmentRecord[],
    options?: {
      signal?: AbortSignal;
    }
  ): Promise<void> {
    const signal = options?.signal;
    this.logger.log({
      level: LogLevels.info,
      message: `Starting processAttachments with ${attachments.length} attachments`
    });

    const queue = attachments.values();
    const workerCount = Math.min(this.syncConcurrency, attachments.length);
    await Promise.all(Array.from({ length: workerCount }, () => this.processQueue(queue, signal)));
  }

  /**
   * Processes attachments from `queue` one after another until it is empty or `signal` is aborted.
   */
  private async processQueue(queue: IterableIterator<AttachmentRecord>, signal?: AbortSignal): Promise<void> {
    for (const attachment of queue) {
      if (signal?.aborted) {
        this.logger.log({
          level: LogLevels.info,
          message: 'Sync cancelled; stopping iteration early'
        });
        return;
      }

      try {
        let updated: AttachmentRecord;
        switch (attachment.state) {
          case AttachmentState.QUEUED_UPLOAD:
            updated = await this.uploadAttachment(attachment);
            break;
          case AttachmentState.QUEUED_DOWNLOAD:
            updated = await this.downloadAttachment(attachment);
            break;
          case AttachmentState.QUEUED_DELETE:
            // `deleteAttachment` needs a context (it removes the row in a
            // transaction); briefly re-acquire the mutex for just this row.
            updated = await this.attachmentService.withContext((ctx) => this.deleteAttachment(attachment, ctx));
            break;
          default:
            continue;
        }

        await this.attachmentService.withContext((ctx) => ctx.saveAttachments([updated]));
      } catch (error) {
        this.logger.log({
          level: LogLevels.warn,
          message: `Error during sync for ${attachment.id}`,
          error
        });
      }
    }
  }

  /**
   * Uploads an attachment from local storage to remote storage.
   * On success, marks as SYNCED. On failure, defers to error handler or archives.
   *
   * @param attachment - The attachment record to upload
   * @returns Updated attachment record with new state
   * @throws Error if the attachment has no localUri
   */
  async uploadAttachment(attachment: AttachmentRecord): Promise<AttachmentRecord> {
    this.logger.log({ level: LogLevels.info, message: `Uploading attachment ${attachment.filename}` });
    try {
      if (attachment.localUri == null) {
        throw new Error(`No localUri for attachment ${attachment.id}`);
      }

      await this.transport.upload({ ...attachment, localUri: attachment.localUri });

      return {
        ...attachment,
        state: AttachmentState.SYNCED,
        hasSynced: true
      };
    } catch (error) {
      const shouldRetry = (await this.errorHandler?.onUploadError(attachment, error)) ?? true;
      if (!shouldRetry) {
        return {
          ...attachment,
          state: AttachmentState.ARCHIVED
        };
      }

      return attachment;
    }
  }

  /**
   * Downloads an attachment from remote storage to local storage.
   * The destination `localUri` is assigned here and the transport writes the file to it.
   * On success, marks as SYNCED. On failure, defers to error handler or archives.
   *
   * @param attachment - The attachment record to download
   * @returns Updated attachment record with local URI and new state
   */
  async downloadAttachment(attachment: AttachmentRecord): Promise<AttachmentRecord> {
    this.logger.log({ level: LogLevels.info, message: `Downloading attachment ${attachment.filename}` });
    try {
      const localUri = this.localStorage.getLocalUri(attachment.filename);
      await this.transport.download({ ...attachment, localUri });

      return {
        ...attachment,
        state: AttachmentState.SYNCED,
        localUri: localUri,
        hasSynced: true
      };
    } catch (error) {
      const shouldRetry = (await this.errorHandler?.onDownloadError(attachment, error)) ?? true;
      if (!shouldRetry) {
        return {
          ...attachment,
          state: AttachmentState.ARCHIVED
        };
      }

      return attachment;
    }
  }

  /**
   * Deletes an attachment from both remote and local storage.
   * Removes the remote file, local file (if exists), and the attachment record.
   * On failure, defers to error handler or archives.
   *
   * @param attachment - The attachment record to delete
   * @param context - Attachment context for database operations
   * @returns Updated attachment record
   */
  async deleteAttachment(attachment: AttachmentRecord, context: AttachmentContext): Promise<AttachmentRecord> {
    try {
      await this.transport.delete(attachment);
      if (attachment.localUri) {
        await this.localStorage.deleteFile(attachment.localUri);
      }

      await context.deleteAttachment(attachment.id);

      return {
        ...attachment,
        state: AttachmentState.ARCHIVED
      };
    } catch (error) {
      const shouldRetry = (await this.errorHandler?.onDeleteError(attachment, error)) ?? true;
      if (!shouldRetry) {
        return {
          ...attachment,
          state: AttachmentState.ARCHIVED
        };
      }

      return attachment;
    }
  }

  /**
   * Performs cleanup of archived attachments by removing their local files and records.
   * Errors during local file deletion are logged but do not prevent record deletion.
   */
  async deleteArchivedAttachments(context: AttachmentContext): Promise<boolean> {
    return await context.deleteArchivedAttachments(async (archivedAttachments) => {
      for (const attachment of archivedAttachments) {
        if (attachment.localUri) {
          try {
            await this.localStorage.deleteFile(attachment.localUri);
          } catch (error) {
            this.logger.log({
              level: LogLevels.error,
              message: 'Error deleting local file for archived attachment',
              error
            });
          }
        }
      }
    });
  }
}
