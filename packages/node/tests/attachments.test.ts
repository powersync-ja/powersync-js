import { describe, expect, it, vi, beforeEach, afterEach, onTestFinished } from 'vitest';
import {
  PowerSyncDatabase,
  Schema,
  Table,
  column,
  NodeFileSystemAdapter,
  AbstractPowerSyncDatabase,
  AttachmentQueue,
  AttachmentTable,
  attachmentFromSql,
  AttachmentRecord,
  AttachmentState,
  RemoteStorageAdapter,
  WatchedAttachmentItem,
  AttachmentErrorHandler,
  AttachmentTransportAdapter,
  SyncStatus
} from '../lib/index.js';
import { BasePowerSyncDatabase } from '@powersync/shared-internals';

const MOCK_JPEG_U8A = [
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01,
  0x00, 0x00, 0xff, 0xd9
];
// This creates a 1x1 pixel JPEG that's base64 encoded
const createMockJpegBuffer = (): ArrayBuffer => {
  return new Uint8Array(MOCK_JPEG_U8A).buffer;
};

const mockUploadFile = vi.fn().mockResolvedValue(undefined);
const mockDownloadFile = vi.fn().mockResolvedValue(createMockJpegBuffer());
const mockDeleteFile = vi.fn().mockResolvedValue(undefined);

const mockRemoteStorage: RemoteStorageAdapter = {
  downloadFile: mockDownloadFile,
  uploadFile: mockUploadFile,
  deleteFile: mockDeleteFile
};

const mockLocalStorage = new NodeFileSystemAdapter('./temp/attachments');

let db: AbstractPowerSyncDatabase;
let queue: AttachmentQueue<NodeFileSystemAdapter>;
const schema = new Schema({
  users: new Table({
    name: column.text,
    email: column.text,
    photo_id: column.text
  }),
  attachments: new AttachmentTable()
});

const INTERVAL_MILLISECONDS = 1000;

const watchAttachments = (onUpdate: (attachments: WatchedAttachmentItem[]) => Promise<void>) => {
  db.watch(
    /* sql */
    `
      SELECT
        photo_id
      FROM
        users
      WHERE
        photo_id IS NOT NULL
    `,
    [],
    {
      onResult: async (result: any) =>
        await onUpdate(
          result.rows?._array.map((r: any) => ({
            id: r.photo_id,
            fileExtension: 'jpg'
          })) ?? []
        )
    }
  );
};

beforeEach(() => {
  db = new PowerSyncDatabase({
    schema,
    database: {
      dbFilename: 'testing.db'
    }
  });
  // Reset mock call history
  mockUploadFile.mockClear();
  mockDownloadFile.mockClear();
  mockDeleteFile.mockClear();
  queue = new AttachmentQueue({
    db: db,
    watchAttachments,
    remoteStorage: mockRemoteStorage,
    localStorage: mockLocalStorage,
    syncIntervalMs: INTERVAL_MILLISECONDS,
    archivedCacheLimit: 0
  });
});

afterEach(async () => {
  await queue.stopSync();
  await db.disconnectAndClear();
  await db.close();
});

// Helper to watch the attachments table
async function* watchAttachmentsTable(): AsyncGenerator<AttachmentRecord[]> {
  const watcher = db.watch(
    `
        SELECT
        *
      FROM
        attachments;
    `
  );

  for await (const result of watcher) {
    const attachments = result.rows?._array.map((r: any) => attachmentFromSql(r)) ?? [];
    yield attachments;
  }
}

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function waitForMatchCondition(
  iteratorGenerator: () => AsyncGenerator<AttachmentRecord[]>,
  predicate: (attachments: AttachmentRecord[]) => boolean,
  timeoutSeconds: number = 5
): Promise<AttachmentRecord[]> {
  const timeoutMs = timeoutSeconds * 1000;
  const abortController = new AbortController();
  const startTime = Date.now();

  const generator = iteratorGenerator();

  try {
    for await (const value of generator) {
      if (Date.now() - startTime > timeoutMs) {
        throw new Error(`Timeout waiting for condition after ${timeoutSeconds}s`);
      }

      if (predicate(value)) {
        return value;
      }
    }
    throw new Error('Stream ended without match');
  } finally {
    await generator.return?.(undefined);
    abortController.abort();
  }
}

describe('attachment queue', () => {
  it('should use the correct relative path for the local file', async () => {
    await queue.startSync();
    const id = await queue.generateAttachmentId();
    await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
      'steven',
      'steven@journeyapps.com',
      id
    ]);

    // wait for the file to be synced
    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.id === id && r.state === AttachmentState.SYNCED),
      5
    );
    const expectedLocalUri = await queue.localStorage.getLocalUri(`${id}.jpg`);

    expect(await mockLocalStorage.fileExists(expectedLocalUri)).toBe(true);

    await queue.stopSync();
  });

  it(
    'should download attachments when a new record with an attachment is added',
    {
      timeout: 10000 // 10 seconds
    },
    async () => {
      await queue.startSync();

      await db.execute(/* sql */
      `
        INSERT INTO
          users (id, name, email, photo_id)
        VALUES
          (
            uuid (),
            'example',
            'example@example.com',
            uuid ()
          )
      `);

      const attachments = await waitForMatchCondition(
        () => watchAttachmentsTable(),
        (results) => {
          return results.some((r) => r.state === AttachmentState.SYNCED);
        },
        5
      );

      const attachmentRecord = attachments.find((r) => r.state === AttachmentState.SYNCED);
      if (!attachmentRecord) {
        throw new Error('No attachment record found');
      }

      // Verify the download was called
      expect(mockDownloadFile).toHaveBeenCalled();

      // Verify local file exists
      const localData = await queue.localStorage.readFile(attachmentRecord.localUri!);
      expect(Array.from(new Uint8Array(localData))).toEqual(MOCK_JPEG_U8A);

      await queue.stopSync();
    }
  );

  it(
    'should pass watched media type to downloaded attachments',
    {
      timeout: 10000
    },
    async () => {
      queue = new AttachmentQueue({
        db,
        watchAttachments: (onUpdate) => {
          db.watch(
            /* sql */
            `
              SELECT
                photo_id
              FROM
                users
              WHERE
                photo_id IS NOT NULL
            `,
            [],
            {
              onResult: async (result: any) =>
                await onUpdate(
                  result.rows?._array.map((r: any) => ({
                    id: r.photo_id,
                    fileExtension: 'jpg',
                    mediaType: 'image/jpeg'
                  })) ?? []
                )
            }
          );
        },
        remoteStorage: mockRemoteStorage,
        localStorage: mockLocalStorage,
        syncIntervalMs: INTERVAL_MILLISECONDS,
        archivedCacheLimit: 0
      });
      onTestFinished(() => queue.stopSync());

      await queue.startSync();

      const id = await queue.generateAttachmentId();
      await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
        'testuser',
        'testuser@journeyapps.com',
        id
      ]);

      const attachments = await waitForMatchCondition(
        () => watchAttachmentsTable(),
        (results) => results.some((r) => r.id === id && r.state === AttachmentState.SYNCED),
        5
      );

      const attachmentRecord = attachments.find((r) => r.id === id);
      expect(attachmentRecord?.mediaType).toBe('image/jpeg');
      expect(mockDownloadFile).toHaveBeenCalledWith(expect.objectContaining({ mediaType: 'image/jpeg' }));
    }
  );

  it(
    'should upload attachments when a new file is saved',
    {
      timeout: 10000
    },
    async () => {
      await queue.startSync();

      // Create mock file data (123 bytes)
      const mockFileData = new Uint8Array(123).fill(42); // Fill with some data

      // Save file with updateHook to link to user
      const record = await queue.saveFile({
        data: mockFileData.buffer,
        fileExtension: 'jpg',
        mediaType: 'image/jpeg',
        updateHook: async (tx, attachment) => {
          await tx.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
            'testuser',
            'testuser@journeyapps.com',
            attachment.id
          ]);
        }
      });

      expect(record.size).toBe(123);
      expect(record.state).toBe(AttachmentState.QUEUED_UPLOAD);

      // Wait for attachment to be uploaded and synced
      const attachments = await waitForMatchCondition(
        () => watchAttachmentsTable(),
        (results) => results.some((r) => r.id === record.id && r.state === AttachmentState.SYNCED),
        5
      );

      const attachmentRecord = attachments.find((r) => r.id === record.id);
      expect(attachmentRecord?.state).toBe(AttachmentState.SYNCED);

      // Verify upload was called
      expect(mockUploadFile).toHaveBeenCalled();
      const uploadCall = mockUploadFile.mock.calls[0];
      expect(uploadCall[1].id).toBe(record.id);

      // Verify local file exists
      expect(await mockLocalStorage.fileExists(record.localUri!)).toBe(true);

      // Clear the user's photo_id to archive the attachment
      await db.execute('UPDATE users SET photo_id = NULL');

      // Wait for attachment to be archived
      await waitForMatchCondition(
        () => watchAttachmentsTable(),
        (results) => results.some((r) => r.id === record.id && r.state === AttachmentState.ARCHIVED),
        5
      );

      // Wait for attachment to be deleted (not just archived)
      await waitForMatchCondition(
        () => watchAttachmentsTable(),
        (results) => !results.some((r) => r.id === record.id),
        5
      );

      // File should be deleted too
      expect(await mockLocalStorage.fileExists(record.localUri!)).toBe(false);

      await queue.stopSync();
    }
  );

  it('should delete attachments', async () => {
    await queue.startSync();

    const id = await queue.generateAttachmentId();

    await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
      'steven',
      'steven@journeyapps.com',
      id
    ]);

    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.id === id && r.state === AttachmentState.SYNCED),
      5
    );

    await queue.deleteFile({
      id,
      updateHook: async (tx, attachment) => {
        await tx.execute('UPDATE users SET photo_id = NULL WHERE photo_id = ?', [attachment.id]);
      }
    });

    const toBeDeletedAttachments = await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.id === id && r.state === AttachmentState.QUEUED_DELETE),
      5
    );

    expect(toBeDeletedAttachments.length).toBe(1);
    expect(toBeDeletedAttachments[0].id).toBe(id);
    expect(toBeDeletedAttachments[0].state).toBe(AttachmentState.QUEUED_DELETE);
    expect(toBeDeletedAttachments[0].hasSynced).toBe(false);

    // wait for the file to be deleted
    await new Promise((resolve) => setTimeout(resolve, 1500));

    expect(await mockLocalStorage.fileExists(toBeDeletedAttachments[0].localUri!)).toBe(false);

    await queue.stopSync();
  });

  it('should recover from deleted local file', async () => {
    const id = 'test-attachment-id';

    // create an attachment record that has an invalid localUri
    await db.execute(
      /* sql */ `
        INSERT
        OR REPLACE INTO attachments (
          id,
          timestamp,
          filename,
          local_uri,
          size,
          media_type,
          has_synced,
          state
        )
        VALUES
          (?, current_timestamp, ?, ?, ?, ?, ?, ?)
      `,
      [id, `${id}.jpg`, 'invalid/dir/test.jpg', 100, 'image/jpeg', 1, AttachmentState.SYNCED]
    );

    // Create a user that references this attachment so it stays watched
    await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
      'testuser',
      'testuser@test.com',
      id
    ]);

    await queue.startSync();

    // Wait for the attachment to be re-downloaded and synced
    const attachments = await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.id === id && r.state === AttachmentState.SYNCED && r.localUri !== null),
      5
    );

    const attachmentRecord = attachments.find((r) => r.id === id);
    expect(attachmentRecord?.state).toBe(AttachmentState.SYNCED);
    expect(attachmentRecord?.localUri).not.toBe('invalid/dir/test.jpg'); // Should have new valid path

    // Verify the file exists at the new localUri
    expect(await mockLocalStorage.fileExists(attachmentRecord!.localUri!)).toBe(true);

    await queue.stopSync();
  });

  it('should cache downloaded attachments', async () => {
    await queue.startSync();

    const id = await queue.generateAttachmentId();
    await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
      'testuser',
      'testuser@journeyapps.com',
      id
    ]);

    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.state === AttachmentState.SYNCED),
      5
    );

    expect(mockDownloadFile).toHaveBeenCalled();
    expect(mockDownloadFile).toHaveBeenCalledWith({
      filename: `${id}.jpg`,
      hasSynced: false,
      id: id,
      // The destination localUri is assigned before the transfer.
      localUri: expect.any(String),
      mediaType: null,
      metaData: null,
      size: null,
      state: AttachmentState.QUEUED_DOWNLOAD,
      timestamp: expect.any(Number)
    });

    // Archive attachment by not referencing it anymore.
    await db.execute('UPDATE users SET photo_id = NULL');
    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.state === AttachmentState.ARCHIVED),
      5
    );

    // Restore from cache
    await db.execute('UPDATE users SET photo_id = ?', [id]);
    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.state === AttachmentState.SYNCED),
      5
    );

    const localUri = await queue.localStorage.getLocalUri(`${id}.jpg`);
    expect(await mockLocalStorage.fileExists(localUri)).toBe(true);

    // Verify the download was not called again
    expect(mockDownloadFile).toHaveBeenCalledExactlyOnceWith({
      filename: `${id}.jpg`,
      hasSynced: false,
      id: id,
      localUri: expect.any(String),
      mediaType: null,
      metaData: null,
      size: null,
      state: AttachmentState.QUEUED_DOWNLOAD,
      timestamp: expect.any(Number)
    });

    await queue.stopSync();
  });

  it('should skip failed download and retry it in the next sync', async () => {
    const mockErrorHandler = vi.fn().mockRejectedValue(false);
    const errorHandler: AttachmentErrorHandler = {
      onDeleteError: mockErrorHandler,
      onDownloadError: mockErrorHandler,
      onUploadError: mockErrorHandler
    };
    const mockDownloadFile = vi
      .fn()
      .mockRejectedValueOnce(new Error('Download failed'))
      .mockResolvedValueOnce(createMockJpegBuffer());

    const mockRemoteStorage: RemoteStorageAdapter = {
      downloadFile: mockDownloadFile,
      uploadFile: mockUploadFile,
      deleteFile: mockDeleteFile
    };

    // no error handling yet expose error handling
    const localeQueue = new AttachmentQueue({
      db: db,
      watchAttachments,
      remoteStorage: mockRemoteStorage,
      localStorage: mockLocalStorage,
      syncIntervalMs: INTERVAL_MILLISECONDS,
      errorHandler
    });
    onTestFinished(() => localeQueue.stopSync());

    const id = await localeQueue.generateAttachmentId();

    await localeQueue.startSync();

    await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
      'testuser',
      'testuser@journeyapps.com',
      id
    ]);

    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.id === id && r.state === AttachmentState.SYNCED),
      5
    );

    expect(mockErrorHandler).toHaveBeenCalledOnce();
    expect(mockDownloadFile).toHaveBeenCalledTimes(2);
  });

  it(
    'stopSync should interrupt an in-flight batch without waiting for the current network call',
    { timeout: 10000 },
    async () => {
      const firstDownloadStarted = deferred();
      const firstDownloadGate = deferred<ArrayBuffer>();
      const slowDownload = vi.fn().mockImplementation(() => {
        firstDownloadStarted.resolve();
        return firstDownloadGate.promise;
      });

      const slowQueue = new AttachmentQueue({
        db,
        watchAttachments,
        remoteStorage: { downloadFile: slowDownload, uploadFile: mockUploadFile, deleteFile: mockDeleteFile },
        localStorage: mockLocalStorage,
        syncIntervalMs: INTERVAL_MILLISECONDS,
        archivedCacheLimit: 0
      });
      onTestFinished(() => slowQueue.stopSync());

      await slowQueue.startSync();

      // Queue three downloads.
      for (let i = 0; i < 3; i++) {
        await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, uuid())', [
          `user${i}`,
          `user${i}@example.com`
        ]);
      }

      // Wait until the first download is actually in flight.
      await firstDownloadStarted.promise;

      // stopSync must return promptly even though a download is stuck.
      const stopStart = Date.now();
      await slowQueue.stopSync();
      expect(Date.now() - stopStart).toBeLessThan(500);

      // Release the stuck download so the worker can observe the abort and exit cleanly.
      firstDownloadGate.resolve(createMockJpegBuffer());

      // Give the loop a tick to notice the abort. No further downloads should be attempted.
      await new Promise((r) => setImmediate(r));
      expect(slowDownload).toHaveBeenCalledTimes(1);
    }
  );

  it('attachments queue should commit per-attachment, not at end of batch', { timeout: 10000 }, async () => {
    const gates: Array<ReturnType<typeof deferred<ArrayBuffer>>> = [deferred<ArrayBuffer>(), deferred<ArrayBuffer>()];
    const downloadIds: string[] = [];
    const slowDownload = vi.fn().mockImplementation((attachment: AttachmentRecord) => {
      const idx = downloadIds.length;
      downloadIds.push(attachment.id);
      return gates[idx]?.promise ?? Promise.resolve(createMockJpegBuffer());
    });

    const slowQueue = new AttachmentQueue({
      db,
      watchAttachments,
      remoteStorage: { downloadFile: slowDownload, uploadFile: mockUploadFile, deleteFile: mockDeleteFile },
      localStorage: mockLocalStorage,
      syncIntervalMs: INTERVAL_MILLISECONDS,
      archivedCacheLimit: 0
    });
    onTestFinished(() => slowQueue.stopSync());

    await slowQueue.startSync();

    // Queue two downloads.
    for (let i = 0; i < 2; i++) {
      await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, uuid())', [
        `user${i}`,
        `user${i}@example.com`
      ]);
    }

    // Wait until the first download is in flight.
    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      () => slowDownload.mock.calls.length >= 1,
      5
    );

    // Resolve only the first download. The second is still pending.
    gates[0].resolve(createMockJpegBuffer());

    // The first attachment must transition to SYNCED while the second is still
    // QUEUED_DOWNLOAD — i.e. the commit happened mid-batch, not at the end.
    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (rows) => {
        const first = rows.find((r) => r.id === downloadIds[0]);
        const others = rows.filter((r) => r.id !== downloadIds[0]);
        return (
          first?.state === AttachmentState.SYNCED && others.some((r) => r.state === AttachmentState.QUEUED_DOWNLOAD)
        );
      },
      5
    );

    // Clean up: release the second so the worker drains and stopSync finishes.
    gates[1].resolve(createMockJpegBuffer());
  });

  it('saveFile should not be blocked by an in-flight sync batch', { timeout: 10000 }, async () => {
    const downloadStarted = deferred();
    const downloadGate = deferred<ArrayBuffer>();
    const slowDownload = vi.fn().mockImplementation(() => {
      downloadStarted.resolve();
      return downloadGate.promise;
    });

    const slowQueue = new AttachmentQueue({
      db,
      watchAttachments,
      remoteStorage: { downloadFile: slowDownload, uploadFile: mockUploadFile, deleteFile: mockDeleteFile },
      localStorage: mockLocalStorage,
      syncIntervalMs: INTERVAL_MILLISECONDS,
      archivedCacheLimit: 0
    });
    onTestFinished(() => slowQueue.stopSync());

    await slowQueue.startSync();

    // Queue a download that will hang.
    await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, uuid())', [
      'downloader',
      'downloader@example.com'
    ]);

    await downloadStarted.promise;

    // saveFile must complete promptly even while a download is in flight.
    const saveStart = Date.now();
    const saved = await slowQueue.saveFile({
      data: new Uint8Array(10).fill(7).buffer,
      fileExtension: 'jpg'
    });
    expect(Date.now() - saveStart).toBeLessThan(500);
    expect(saved.state).toBe(AttachmentState.QUEUED_UPLOAD);

    // Clean up.
    downloadGate.resolve(createMockJpegBuffer());
  });

  it(
    'stopSync should release a sync call queued behind a stalled batch instead of leaving it hanging',
    { timeout: 10000 },
    async () => {
      const firstDownloadStarted = deferred();
      // Never resolved: the in-flight batch stays stuck holding the sync mutex.
      const stalledGate = deferred<ArrayBuffer>();
      const slowDownload = vi.fn().mockImplementation(() => {
        firstDownloadStarted.resolve();
        return stalledGate.promise;
      });

      const slowQueue = new AttachmentQueue({
        db,
        watchAttachments,
        remoteStorage: { downloadFile: slowDownload, uploadFile: mockUploadFile, deleteFile: mockDeleteFile },
        localStorage: mockLocalStorage,
        syncIntervalMs: INTERVAL_MILLISECONDS,
        archivedCacheLimit: 0
      });
      onTestFinished(() => slowQueue.stopSync());

      await slowQueue.startSync();

      // Queue a download that hangs; this batch holds the sync mutex.
      await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, uuid())', [
        'downloader',
        'downloader@example.com'
      ]);
      await firstDownloadStarted.promise;

      // A second sync call queues behind the stalled batch on `syncLoopMutex`.
      let outcome: 'resolved' | 'rejected' | 'pending' = 'pending';
      const queuedSync = slowQueue.syncStorage().then(
        () => (outcome = 'resolved'),
        () => (outcome = 'rejected')
      );

      // stopSync aborts the signal; the queued acquire must reject and be swallowed,
      // so the queued call settles rather than waiting on the stalled batch forever.
      await slowQueue.stopSync();
      await new Promise((r) => setImmediate(r));
      expect(outcome).toBe('resolved');

      // Clean up: release the stalled download so the running batch can drain.
      stalledGate.resolve(createMockJpegBuffer());
      await queuedSync;
    }
  );
});

describe('attachment queue - connection status', () => {
  // Sends a status change to the database's listeners, as the sync client does while connecting and syncing.
  const emitStatus = (connected: boolean) =>
    (db as BasePowerSyncDatabase).iterateListeners((listener) => listener.statusChanged?.({ connected } as SyncStatus));

  const startQueue = async (syncIntervalMs: number) => {
    let firstUpdate: Promise<void> | undefined;
    const statusQueue = new AttachmentQueue({
      db,
      // These tests do not watch a table, so no read is left running when the database closes.
      watchAttachments: (onUpdate) => {
        firstUpdate = onUpdate([]);
      },
      remoteStorage: mockRemoteStorage,
      localStorage: mockLocalStorage,
      syncIntervalMs,
      archivedCacheLimit: 0
    });
    onTestFinished(() => statusQueue.stopSync());
    await statusQueue.startSync();
    await firstUpdate;
    return statusQueue;
  };

  it('starts one pass when the connection comes up, not one per status change while connected', async () => {
    // A long interval keeps the periodic timer out of this test.
    const statusQueue = await startQueue(60_000);
    const syncStorage = vi.spyOn(statusQueue, 'syncStorage').mockResolvedValue();

    emitStatus(true);
    emitStatus(true);
    emitStatus(true);
    emitStatus(true);
    expect(syncStorage).toHaveBeenCalledTimes(1);
  });

  it('starts another pass when the connection comes up again', async () => {
    const statusQueue = await startQueue(60_000);
    const syncStorage = vi.spyOn(statusQueue, 'syncStorage').mockResolvedValue();

    emitStatus(true);
    emitStatus(true);
    emitStatus(false);
    emitStatus(false);
    expect(syncStorage).toHaveBeenCalledTimes(1);

    emitStatus(true);
    emitStatus(true);
    expect(syncStorage).toHaveBeenCalledTimes(2);
  });

  it('still starts passes from the periodic timer while connected', async () => {
    const statusQueue = await startQueue(100);
    emitStatus(true);
    const syncStorage = vi.spyOn(statusQueue, 'syncStorage').mockResolvedValue();

    await vi.waitFor(() => expect(syncStorage.mock.calls.length).toBeGreaterThanOrEqual(2), { timeout: 2000 });
  });
});

describe('attachment queue - transport', () => {
  const linkUser = (id: string) => async (tx: any, attachment: AttachmentRecord) => {
    await tx.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
      'transport',
      'transport@example.com',
      attachment.id
    ]);
  };

  it('default transport round-trips upload through localStorage.readFile', async () => {
    const readFileSpy = vi.spyOn(mockLocalStorage, 'readFile');
    onTestFinished(() => readFileSpy.mockRestore());

    await queue.startSync();

    const record = await queue.saveFile({
      data: new Uint8Array(64).fill(9).buffer,
      fileExtension: 'jpg',
      updateHook: linkUser('')
    });

    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.id === record.id && r.state === AttachmentState.SYNCED),
      5
    );

    expect(mockUploadFile).toHaveBeenCalled();
    expect(readFileSpy).toHaveBeenCalledWith(record.localUri);

    await queue.stopSync();
  });

  it('custom transport handles upload and bypasses the buffer round-trip', async () => {
    const readFileSpy = vi.spyOn(mockLocalStorage, 'readFile');
    const transportUpload = vi.fn().mockResolvedValue(undefined);
    const transportAdapter: AttachmentTransportAdapter = {
      upload: transportUpload,
      download: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined)
    };

    const q = new AttachmentQueue({
      db,
      watchAttachments,
      localStorage: mockLocalStorage,
      transportAdapter,
      syncIntervalMs: INTERVAL_MILLISECONDS,
      archivedCacheLimit: 0
    });
    onTestFinished(async () => {
      await q.stopSync();
      readFileSpy.mockRestore();
    });

    await q.startSync();

    const record = await q.saveFile({
      data: new Uint8Array(64).fill(9).buffer,
      fileExtension: 'jpg',
      updateHook: linkUser('')
    });

    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.id === record.id && r.state === AttachmentState.SYNCED),
      5
    );

    // The transport owns the transfer; the buffer path is never touched.
    expect(transportUpload).toHaveBeenCalled();
    expect(transportUpload.mock.calls[0][0].localUri).toBe(record.localUri);
    expect(mockUploadFile).not.toHaveBeenCalled();
    expect(readFileSpy).not.toHaveBeenCalled();
  });

  it('custom transport handles download with a pre-assigned localUri', async () => {
    const transportDownload = vi.fn(async (attachment: AttachmentRecord & { localUri: string }) => {
      // A native transport writes directly to the destination, no buffer returned.
      await mockLocalStorage.saveFile(attachment.localUri, createMockJpegBuffer());
    });
    const transportAdapter: AttachmentTransportAdapter = {
      upload: vi.fn().mockResolvedValue(undefined),
      download: transportDownload,
      delete: vi.fn().mockResolvedValue(undefined)
    };

    const q = new AttachmentQueue({
      db,
      watchAttachments,
      localStorage: mockLocalStorage,
      transportAdapter,
      syncIntervalMs: INTERVAL_MILLISECONDS,
      archivedCacheLimit: 0
    });
    onTestFinished(() => q.stopSync());

    await q.startSync();

    const id = await q.generateAttachmentId();
    await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
      'downloader',
      'downloader@example.com',
      id
    ]);

    const attachments = await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.id === id && r.state === AttachmentState.SYNCED),
      5
    );

    // localUri is assigned before download and the buffer download path is skipped.
    expect(transportDownload).toHaveBeenCalled();
    expect(transportDownload.mock.calls[0][0].localUri).toBeTruthy();
    expect(mockDownloadFile).not.toHaveBeenCalled();

    const record = attachments.find((r) => r.id === id)!;
    expect(await mockLocalStorage.fileExists(record.localUri!)).toBe(true);
  });

  // A custom transport replaces remoteStorage for ALL remote operations. Upload and
  // download are covered by the two tests above; this covers the delete slice.
  it('delete goes through the custom transport (not remoteStorage)', async () => {
    const transportDelete = vi.fn().mockResolvedValue(undefined);
    const transportAdapter: AttachmentTransportAdapter = {
      upload: vi.fn().mockResolvedValue(undefined),
      download: vi.fn(async (attachment: AttachmentRecord & { localUri: string }) => {
        await mockLocalStorage.saveFile(attachment.localUri, createMockJpegBuffer());
      }),
      delete: transportDelete
    };

    const q = new AttachmentQueue({
      db,
      watchAttachments,
      localStorage: mockLocalStorage,
      transportAdapter,
      syncIntervalMs: INTERVAL_MILLISECONDS,
      archivedCacheLimit: 0
    });
    onTestFinished(() => q.stopSync());

    await q.startSync();

    const id = await q.generateAttachmentId();
    await db.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
      'deleter',
      'deleter@example.com',
      id
    ]);
    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.id === id && r.state === AttachmentState.SYNCED),
      5
    );

    await q.deleteFile({
      id,
      updateHook: async (tx) => {
        await tx.execute('UPDATE users SET photo_id = NULL WHERE photo_id = ?', [id]);
      }
    });

    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => !results.some((r) => r.id === id),
      5
    );

    // With a custom transport present, it owns delete; the passed-alongside
    // remoteStorage.deleteFile is not used.
    expect(transportDelete).toHaveBeenCalled();
    expect(mockDeleteFile).not.toHaveBeenCalled();
  });
});

describe('attachment queue - saveFileFromUri', () => {
  it('registers an on-disk file into managed storage without buffering', async () => {
    await mockLocalStorage.initialize();

    // Simulate an app that has already written a recording to disk.
    const sourceUri = mockLocalStorage.getLocalUri('incoming-recording.m4a');
    await mockLocalStorage.saveFile(sourceUri, new Uint8Array(256).fill(7).buffer);

    const readFileSpy = vi.spyOn(mockLocalStorage, 'readFile');
    const saveFileSpy = vi.spyOn(mockLocalStorage, 'saveFile');
    onTestFinished(() => {
      readFileSpy.mockRestore();
      saveFileSpy.mockRestore();
    });

    // No startSync, so nothing uploads: this isolates the registration step.
    const record = await queue.saveFileFromUri({
      localUri: sourceUri,
      fileExtension: 'm4a',
      mediaType: 'audio/m4a'
    });

    expect(record.state).toBe(AttachmentState.QUEUED_UPLOAD);
    expect(record.size).toBe(256);
    expect(record.localUri).toBe(mockLocalStorage.getLocalUri(`${record.id}.m4a`));

    // Registration never reads or rewrites the bytes.
    expect(readFileSpy).not.toHaveBeenCalled();
    expect(saveFileSpy).not.toHaveBeenCalled();

    // The file was moved from the source path to the managed path.
    expect(await mockLocalStorage.fileExists(sourceUri)).toBe(false);
    expect(await mockLocalStorage.fileExists(record.localUri!)).toBe(true);
  });

  it('queues the registered file for upload like any other attachment', async () => {
    await mockLocalStorage.initialize();

    const sourceUri = mockLocalStorage.getLocalUri('incoming-clip.m4a');
    await mockLocalStorage.saveFile(sourceUri, new Uint8Array(128).fill(3).buffer);

    await queue.startSync();

    const record = await queue.saveFileFromUri({
      localUri: sourceUri,
      fileExtension: 'm4a',
      updateHook: async (tx, attachment) => {
        await tx.execute('INSERT INTO users (id, name, email, photo_id) VALUES (uuid(), ?, ?, ?)', [
          'recorder',
          'recorder@example.com',
          attachment.id
        ]);
      }
    });

    await waitForMatchCondition(
      () => watchAttachmentsTable(),
      (results) => results.some((r) => r.id === record.id && r.state === AttachmentState.SYNCED),
      5
    );

    expect(mockUploadFile).toHaveBeenCalled();
    expect(mockUploadFile.mock.calls[0][1].id).toBe(record.id);

    await queue.stopSync();
  });

  it('throws when the local storage adapter cannot move files', async () => {
    const noMove: any = Object.create(mockLocalStorage);
    noMove.moveFile = undefined;

    const q = new AttachmentQueue({
      db,
      watchAttachments,
      remoteStorage: mockRemoteStorage,
      localStorage: noMove,
      syncIntervalMs: INTERVAL_MILLISECONDS,
      archivedCacheLimit: 0
    });
    onTestFinished(() => q.stopSync());

    await expect(q.saveFileFromUri({ localUri: 'anywhere.m4a', fileExtension: 'm4a' })).rejects.toThrow(/moveFile/);
  });
});
