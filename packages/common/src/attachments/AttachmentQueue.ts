import { DifferentialWatchedQuery } from '../client/watched/processors/DifferentialQueryProcessor.js';
import { Mutex } from '../utils/mutex.js';
import { LogLevels, PowerSyncLogger } from '../utils/Logger.js';
import { Transaction } from '../db/DBAdapter.js';
import { AttachmentContext } from './AttachmentContext.js';
import { AttachmentErrorHandler } from './AttachmentErrorHandler.js';
import { AttachmentService } from './AttachmentService.js';
import { AttachmentTransportAdapter } from './AttachmentTransportAdapter.js';
import { BufferedAttachmentTransport } from './BufferedAttachmentTransport.js';
import { AttachmentData, LocalStorageAdapter, StreamingLocalStorageAdapter } from './LocalStorageAdapter.js';
import { RemoteStorageAdapter } from './RemoteStorageAdapter.js';
import { ATTACHMENT_TABLE, AttachmentRecord, AttachmentState } from './Schema.js';
import { SyncingService } from './SyncingService.js';
import { WatchedAttachmentItem } from './WatchedAttachmentItem.js';
import { CommonPowerSyncDatabase } from '../client/CommonPowerSyncDatabase.js';

/**
 * Fields common to every {@link AttachmentQueueOptions} variant.
 *
 * @experimental
 * @alpha This is currently experimental and may change without a major version bump.
 */
export interface BaseAttachmentQueueOptions<TLocal extends LocalStorageAdapter = LocalStorageAdapter> {
  /**
   * PowerSync database instance
   */
  db: CommonPowerSyncDatabase;
  /**
   * Local storage adapter for file persistence. Its type determines whether
   * {@link AttachmentQueue.saveFileFromUri} is available (a
   * {@link StreamingLocalStorageAdapter} enables it).
   */
  localStorage: TLocal;
  /**
   * Callback for monitoring attachment changes in your data model
   */
  watchAttachments: (onUpdate: (attachment: WatchedAttachmentItem[]) => Promise<void>, signal: AbortSignal) => void;
  /**
   * Name of the table to store attachment records. Default: 'ps_attachment_queue'
   */
  tableName?: string;
  /**
   * Logger instance. Defaults to db.logger
   */
  logger?: PowerSyncLogger;
  /**
   * Periodic polling interval in milliseconds for retrying failed uploads/downloads. Default: 30000
   */
  syncIntervalMs?: number;
  /**
   * Throttle duration in milliseconds for the reactive watch query that detects attachment changes. Prevents rapid-fire syncs during bulk changes. Default: 30
   */
  syncThrottleDuration?: number;
  /**
   * Whether to automatically download remote attachments. Default: true
   */
  downloadAttachments?: boolean;
  /**
   * Maximum archived attachments before cleanup. Default: 100
   */
  archivedCacheLimit?: number;
  /**
   * Maximum number of attachments to upload, download or delete at the same time. Default: 1
   *
   * With a value above 1, calls to the transport adapter's (or remote storage adapter's) upload,
   * download and delete methods may overlap, so they must be safe to call concurrently.
   */
  syncConcurrency?: number;

  /** Handler for upload, download and delete errors */
  errorHandler?: AttachmentErrorHandler;
}

/**
 * Configuration options for {@link AttachmentQueue}.
 *
 * Provide **exactly one** remote mechanism:
 * - `remoteStorage` — a {@link RemoteStorageAdapter}, wrapped in the default
 *   default buffered transport that delegates upload/download/delete to it.
 * - `transportAdapter` — an {@link AttachmentTransportAdapter} that owns all remote
 *   operations directly (e.g. a native file-URI implementation for buffer-free
 *   transfer of large files). No `remoteStorage` is needed in this case.
 *
 * Supplying both, or neither, is a type error.
 *
 * @experimental
 * @alpha This is currently experimental and may change without a major version bump.
 */
export type AttachmentQueueOptions<TLocal extends LocalStorageAdapter = LocalStorageAdapter> =
  BaseAttachmentQueueOptions<TLocal> &
    (
      | { remoteStorage: RemoteStorageAdapter; transportAdapter?: never }
      | { transportAdapter: AttachmentTransportAdapter; remoteStorage?: never }
    );

/**
 * Fields shared by {@link AttachmentQueue.saveFile} and {@link AttachmentQueue.saveFileFromUri}.
 *
 * @alpha
 */
export interface SaveAttachmentOptions {
  /** File extension (e.g., 'jpg', 'pdf') */
  fileExtension: string;
  /** MIME type of the file (e.g., 'image/jpeg') */
  mediaType?: string;
  /** Optional metadata to associate with the attachment */
  metaData?: string;
  /** Optional custom ID. If not provided, a UUID will be generated */
  id?: string;
  /**
   * Optional callback to execute additional database operations within the same transaction as the
   * attachment creation.
   */
  updateHook?: (transaction: Transaction, attachment: AttachmentRecord) => Promise<void>;
}

/** How the file bytes reach managed storage when creating an upload attachment. */
type AttachmentSource = { kind: 'data'; data: AttachmentData } | { kind: 'uri'; localUri: string };

/**
 * AttachmentQueue manages the lifecycle and synchronization of attachments
 * between local and remote storage.
 * Provides automatic synchronization, upload/download queuing, attachment monitoring,
 * verification and repair of local files, and cleanup of archived attachments.
 *
 * @experimental
 * @alpha This is currently experimental and may change without a major version bump.
 */
export class AttachmentQueue<TLocal extends LocalStorageAdapter = LocalStorageAdapter> {
  /** Timer for periodic synchronization operations */
  private periodicSyncTimer?: ReturnType<typeof setInterval>;

  /** Service for synchronizing attachments between local and remote storage */
  private readonly syncingService: SyncingService;

  /** Adapter for local file storage operations */
  readonly localStorage: TLocal;

  /**
   * Callback function to watch for changes in attachment references in your data model.
   *
   * This should be implemented by the user of AttachmentQueue to monitor changes in your application's
   * data that reference attachments. When attachments are added, removed, or modified,
   * this callback should trigger the onUpdate function with the current set of attachments.
   */
  private readonly watchAttachments: (
    onUpdate: (attachment: WatchedAttachmentItem[]) => Promise<void>,
    signal: AbortSignal
  ) => void;

  /** Name of the database table storing attachment records */
  readonly tableName: string;

  /** Logger instance for diagnostic information */
  readonly logger: PowerSyncLogger;

  /** Interval in milliseconds between periodic sync operations. Acts as a polling timer to retry
   *  failed uploads/downloads, especially after the app goes offline. Default: 30000 (30 seconds) */
  readonly syncIntervalMs: number = 30 * 1000;

  /** Throttle duration in milliseconds for the reactive watch query on the attachments table.
   *  When attachment records change, a watch query detects the change and triggers a sync.
   *  This throttle prevents the sync from firing too rapidly when many changes happen in
   *  quick succession (e.g., bulk inserts). This is distinct from syncIntervalMs — it controls
   *  how quickly the queue reacts to changes, while syncIntervalMs controls how often it polls
   *  for retries. Default: 30 (from DEFAULT_WATCH_THROTTLE_MS) */
  readonly syncThrottleDuration?: number;

  /** Whether to automatically download remote attachments. Default: true */
  readonly downloadAttachments: boolean = true;

  /** Maximum number of archived attachments to keep before cleanup. Default: 100 */
  readonly archivedCacheLimit: number;

  /** Maximum number of attachments to upload, download or delete at the same time. Default: 1 */
  readonly syncConcurrency: number;

  /** Service for managing attachment-related database operations */
  private readonly attachmentService: AttachmentService;

  /** PowerSync database instance */
  private readonly db: CommonPowerSyncDatabase;

  /** Cleanup function for status change listener */
  private statusListenerDispose?: () => void;

  private watchActiveAttachments!: DifferentialWatchedQuery<AttachmentRecord>;

  private watchAttachmentsAbortController!: AbortController;

  /**
   * Serializes concurrent `syncStorage()` triggers (periodic timer, watch-onDiff,
   * status-changed). Held across the whole batch, but only contended by other
   * sync triggers — foreground `saveFile` / `deleteFile` / watched-attachment
   * processing don't take this lock and proceed in parallel via the
   * `AttachmentService` mutex, which is acquired only briefly per row.
   */
  private syncLoopMutex: Mutex;

  /**
   * Aborted by `stopSync()` to interrupt an in-flight batch within one
   * attachment's processing time. Polled between rows by `SyncingService`.
   */
  private syncAbortController?: AbortController;

  /**
   * Creates a new AttachmentQueue instance.
   *
   * @param options - Configuration options
   */
  constructor({
    db,
    localStorage,
    remoteStorage,
    transportAdapter,
    watchAttachments,
    logger,
    tableName = ATTACHMENT_TABLE,
    syncIntervalMs = 30 * 1000,
    syncThrottleDuration,
    downloadAttachments = true,
    archivedCacheLimit = 100,
    syncConcurrency = 1,
    errorHandler
  }: AttachmentQueueOptions<TLocal>) {
    if (!Number.isInteger(syncConcurrency) || syncConcurrency < 1) {
      throw new Error(`syncConcurrency must be a positive integer, got ${syncConcurrency}`);
    }

    this.db = db;
    this.syncLoopMutex = db.createMutex();
    this.localStorage = localStorage;
    this.watchAttachments = watchAttachments;
    this.tableName = tableName;
    this.syncIntervalMs = syncIntervalMs;
    this.syncThrottleDuration = syncThrottleDuration;
    this.archivedCacheLimit = archivedCacheLimit;
    this.downloadAttachments = downloadAttachments;
    this.syncConcurrency = syncConcurrency;
    this.logger = logger ?? db.logger;
    this.attachmentService = new AttachmentService(db, this.logger, tableName, archivedCacheLimit);

    const transport = transportAdapter ?? new BufferedAttachmentTransport(localStorage, remoteStorage!);

    this.syncingService = new SyncingService(
      this.attachmentService,
      localStorage,
      transport,
      this.logger,
      errorHandler,
      syncConcurrency
    );
  }

  /**
   * Generates a new attachment ID using a SQLite UUID function.
   *
   * @returns Promise resolving to the new attachment ID
   */
  async generateAttachmentId(): Promise<string> {
    return this.db.get<{ id: string }>('SELECT uuid() as id').then((row) => row.id);
  }

  /**
   * Starts the attachment synchronization process.
   *
   * This method:
   * - Stops any existing sync operations
   * - Sets up periodic synchronization based on syncIntervalMs
   * - Registers listeners for active attachment changes
   * - Processes watched attachments to queue uploads/downloads
   * - Handles state transitions for archived and new attachments
   */
  async startSync(): Promise<void> {
    this.syncAbortController?.abort();
    const syncAbortController = (this.syncAbortController = new AbortController());
    await this.stopSyncAfterAbort();

    // immediately invoke the sync storage to initialize local storage
    await this.localStorage.initialize();

    await this.verifyAttachments();

    // Skip rest of setup if a stopSync() aborted this call during the async setup steps.
    if (syncAbortController.signal.aborted) {
      return;
    }

    this.watchActiveAttachments = this.attachmentService.watchActiveAttachments({
      throttleMs: this.syncThrottleDuration
    });

    // Sync storage periodically
    this.periodicSyncTimer = setInterval(async () => {
      await this.syncStorage();
    }, this.syncIntervalMs);

    // Sync storage when there is a change in active attachments
    this.watchActiveAttachments.registerListener({
      onDiff: async () => {
        await this.syncStorage();
      }
    });

    this.statusListenerDispose = this.db.registerListener({
      statusChanged: (status) => {
        if (status.connected) {
          // Device came online, process attachments immediately
          this.syncStorage().catch((error) => {
            this.logger.log({ level: LogLevels.error, message: 'Error syncing storage on connection', error });
          });
        }
      }
    });

    this.watchAttachmentsAbortController = new AbortController();
    const signal = this.watchAttachmentsAbortController.signal;

    // Process attachments when there is a change in watched attachments
    this.watchAttachments(async (watchedAttachments) => {
      // Skip processing if sync has been stopped
      if (signal.aborted) {
        return;
      }

      await this.attachmentService.withContext(async (ctx) => {
        // Need to get all the attachments which are tracked in the DB.
        // We might need to restore an archived attachment.
        const currentAttachments = await ctx.getAttachments();
        const attachmentUpdates: AttachmentRecord[] = [];

        for (const watchedAttachment of watchedAttachments) {
          const existingQueueItem = currentAttachments.find((a) => a.id === watchedAttachment.id);
          if (!existingQueueItem) {
            // Item is watched but not in the queue yet. Need to add it.
            if (!this.downloadAttachments) {
              continue;
            }

            const filename = watchedAttachment.filename ?? `${watchedAttachment.id}.${watchedAttachment.fileExtension}`;

            attachmentUpdates.push({
              id: watchedAttachment.id,
              filename,
              state: AttachmentState.QUEUED_DOWNLOAD,
              hasSynced: false,
              metaData: watchedAttachment.metaData,
              mediaType: watchedAttachment.mediaType,
              timestamp: new Date().getTime()
            });
            continue;
          }

          if (existingQueueItem.state === AttachmentState.ARCHIVED) {
            // The attachment is present again. Need to queue it for sync.
            // We might be able to optimize this in future
            if (existingQueueItem.hasSynced === true) {
              // No remote action required, we can restore the record (avoids deletion)
              attachmentUpdates.push({
                ...existingQueueItem,
                state: AttachmentState.SYNCED
              });
            } else {
              // The localURI should be set if the record was meant to be uploaded
              // and hasSynced is false then
              // it must be an upload operation
              const newState =
                existingQueueItem.localUri == null ? AttachmentState.QUEUED_DOWNLOAD : AttachmentState.QUEUED_UPLOAD;

              attachmentUpdates.push({
                ...existingQueueItem,
                state: newState
              });
            }
          }
        }

        for (const attachment of currentAttachments) {
          const notInWatchedItems = watchedAttachments.find((i) => i.id === attachment.id) == null;
          if (notInWatchedItems) {
            switch (attachment.state) {
              case AttachmentState.QUEUED_DELETE:
              case AttachmentState.QUEUED_UPLOAD:
                // Only archive if it has synced
                if (attachment.hasSynced === true) {
                  attachmentUpdates.push({
                    ...attachment,
                    state: AttachmentState.ARCHIVED
                  });
                }
                break;
              default:
                // Archive other states such as QUEUED_DOWNLOAD
                attachmentUpdates.push({
                  ...attachment,
                  state: AttachmentState.ARCHIVED
                });
            }
          }
        }

        if (attachmentUpdates.length > 0) {
          await ctx.saveAttachments(attachmentUpdates);
        }
      });
    }, signal);
  }

  /**
   * Synchronizes all active attachments between local and remote storage.
   *
   * This is called automatically at regular intervals when sync is started,
   * but can also be called manually to trigger an immediate sync.
   *
   * Concurrent invocations are serialized via `syncLoopMutex`.
   */
  async syncStorage(): Promise<void> {
    const signal = this.syncAbortController?.signal;
    // We have a signal from startSync() to stopSync(), so treat the absence of one like an aborted sync.
    if (signal == null || signal?.aborted) return;

    try {
      await this.syncLoopMutex.runExclusive(async () => {
        const activeAttachments = await this.attachmentService.withContext((ctx) => ctx.getActiveAttachments());
        await this.localStorage.initialize();

        await this.syncingService.processAttachments(activeAttachments, { signal });

        if (signal.aborted) return;

        await this.attachmentService.withContext((ctx) => this.syncingService.deleteArchivedAttachments(ctx));
      }, signal);
    } catch (error) {
      // A queued batch's acquire rejects when `stopSync` aborts — expected, not an error.
      if (signal.aborted) return;
      throw error;
    }
  }

  /**
   * Stops the attachment synchronization process.
   *
   * Clears the periodic sync timer, closes all active attachment watchers, and
   * aborts any in-flight `syncStorage()` call so it exits within one
   * attachment's processing time instead of running the batch to completion.
   */
  async stopSync(): Promise<void> {
    if (this.syncAbortController) {
      this.syncAbortController.abort();
      this.syncAbortController = undefined;
    }
    return this.stopSyncAfterAbort();
  }

  private async stopSyncAfterAbort(): Promise<void> {
    clearInterval(this.periodicSyncTimer);
    this.periodicSyncTimer = undefined;
    if (this.watchActiveAttachments) await this.watchActiveAttachments.close();
    if (this.watchAttachmentsAbortController) {
      this.watchAttachmentsAbortController.abort();
    }
    if (this.statusListenerDispose) {
      this.statusListenerDispose();
      this.statusListenerDispose = undefined;
    }
  }

  /**
   * Provides an {@link AttachmentContext} to a callback.
   *
   * The callback runs while the attachment queue mutex is held. Do not call
   * other {@link AttachmentQueue} methods from within the callback, as they may
   * attempt to acquire the same mutex and block indefinitely.
   */
  withAttachmentContext<T>(callback: (context: AttachmentContext) => Promise<T>): Promise<T> {
    /**
     * AttachmentService is internal and private in this class.
     * We only need to expose its locking and context functionality for extending classes.
     */
    return this.attachmentService.withContext(callback);
  }
  /**
   * Creates a `QUEUED_UPLOAD` attachment record, placing the file at the managed
   * `localUri` from the given `source`, and persists the record
   * alongside the caller's `updateHook` in a single transaction.
   */
  private async createUploadAttachment(
    { fileExtension, mediaType, metaData, id, updateHook }: SaveAttachmentOptions,
    source: AttachmentSource
  ): Promise<AttachmentRecord> {
    const resolvedId = id ?? (await this.generateAttachmentId());
    const filename = `${resolvedId}.${fileExtension}`;
    const localUri = this.localStorage.getLocalUri(filename);

    let size: number;
    if (source.kind === 'data') {
      size = await this.localStorage.saveFile(localUri, source.data);
    } else {
      // saveFileFromUri is only exposed for streaming-capable local adapters; guard at
      // runtime too for plain-JS callers.
      const localStorage = this.localStorage as Partial<StreamingLocalStorageAdapter>;
      if (!localStorage.moveFile) {
        throw new Error('The configured local storage adapter does not support moveFile, required by saveFileFromUri.');
      }
      size = await localStorage.moveFile(source.localUri, localUri);
    }

    const attachment: AttachmentRecord = {
      id: resolvedId,
      filename,
      mediaType,
      localUri,
      state: AttachmentState.QUEUED_UPLOAD,
      hasSynced: false,
      size,
      timestamp: new Date().getTime(),
      metaData
    };

    await this.attachmentService.withContext(async (ctx) => {
      await ctx.db.writeTransaction(async (tx) => {
        await updateHook?.(tx, attachment);
        await ctx.upsertAttachment(attachment, tx);
      });
    });

    return attachment;
  }

  /**
   * Saves in-memory file data to local storage and queues it for upload.
   *
   * @param options - File data plus {@link SaveAttachmentOptions}
   * @returns Promise resolving to the created attachment record
   */
  async saveFile(options: SaveAttachmentOptions & { data: AttachmentData }): Promise<AttachmentRecord> {
    return this.createUploadAttachment(options, { kind: 'data', data: options.data });
  }

  /**
   * Registers a file that already exists on disk and queues it for upload, moving it
   * into managed storage without loading it into memory.
   *
   * Prefer this over {@link AttachmentQueue.saveFile} for large, app-originated files
   * (recordings, videos): it avoids reading the file into an `ArrayBuffer` just to write
   * it back to disk. Requires the local storage adapter to implement `moveFile`.
   *
   * Only available when the queue is configured with a {@link StreamingLocalStorageAdapter}
   * (one that implements `moveFile`).
   *
   * @param options - The existing file's `localUri` plus {@link SaveAttachmentOptions}
   * @returns Promise resolving to the created attachment record
   */
  async saveFileFromUri(
    this: AttachmentQueue<StreamingLocalStorageAdapter>,
    options: SaveAttachmentOptions & { localUri: string }
  ): Promise<AttachmentRecord> {
    return this.createUploadAttachment(options, { kind: 'uri', localUri: options.localUri });
  }

  async deleteFile({
    id,
    updateHook
  }: {
    id: string;
    updateHook?: (transaction: Transaction, attachment: AttachmentRecord) => Promise<void>;
  }): Promise<void> {
    await this.attachmentService.withContext(async (ctx) => {
      const attachment = await ctx.getAttachment(id);
      if (!attachment) {
        throw new Error(`Attachment with id ${id} not found`);
      }

      await ctx.db.writeTransaction(async (tx) => {
        await updateHook?.(tx, attachment);
        await ctx.upsertAttachment(
          {
            ...attachment,
            state: AttachmentState.QUEUED_DELETE,
            hasSynced: false
          },
          tx
        );
      });
    });
  }

  async expireCache(): Promise<void> {
    let isDone = false;
    while (!isDone) {
      await this.attachmentService.withContext(async (ctx) => {
        isDone = await this.syncingService.deleteArchivedAttachments(ctx);
      });
    }
  }

  async clearQueue(): Promise<void> {
    await this.attachmentService.withContext(async (ctx) => {
      await ctx.clearQueue();
    });
    await this.localStorage.clear();
  }

  /**
   * Verifies the integrity of all attachment records and repairs inconsistencies.
   *
   * This method checks each attachment record against the local filesystem and:
   * - Updates localUri if the file exists at a different path
   * - Archives attachments with missing local files that haven't been uploaded
   * - Requeues synced attachments for download if their local files are missing
   */
  async verifyAttachments(): Promise<void> {
    await this.attachmentService.withContext(async (ctx) => {
      const attachments = await ctx.getAttachments();
      const updates: AttachmentRecord[] = [];

      for (const attachment of attachments) {
        if (attachment.localUri == null) {
          continue;
        }

        const exists = await this.localStorage.fileExists(attachment.localUri);
        if (exists) {
          // The file exists, this is correct
          continue;
        }

        const newLocalUri = this.localStorage.getLocalUri(attachment.filename);
        const newExists = await this.localStorage.fileExists(newLocalUri);
        if (newExists) {
          // The file exists locally but the localUri is broken, we update it.
          updates.push({
            ...attachment,
            localUri: newLocalUri
          });
        } else {
          // the file doesn't exist locally.
          if (attachment.state === AttachmentState.SYNCED) {
            // the file has been successfully synced to remote storage but is missing
            // we download it again
            updates.push({
              ...attachment,
              state: AttachmentState.QUEUED_DOWNLOAD,
              localUri: undefined
            });
          } else {
            // the file wasn't successfully synced to remote storage, we archive it
            updates.push({
              ...attachment,
              state: AttachmentState.ARCHIVED,
              localUri: undefined // Clears the value
            });
          }
        }
      }

      await ctx.saveAttachments(updates);
    });
  }
}
