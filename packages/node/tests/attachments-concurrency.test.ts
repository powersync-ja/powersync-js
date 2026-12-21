import path from 'node:path';
import { describe, expect, onTestFinished, vi } from 'vitest';
import {
  AbstractPowerSyncDatabase,
  AttachmentErrorHandler,
  AttachmentQueue,
  AttachmentRecord,
  AttachmentState,
  AttachmentTable,
  AttachmentTransportAdapter,
  NodeFileSystemAdapter,
  RemoteStorageAdapter,
  Schema,
  attachmentFromSql
} from '../lib/index.js';
import { customDatabaseTest } from './utils.js';

const schema = new Schema({
  attachments: new AttachmentTable()
});

const attachmentTest = customDatabaseTest({ schema });

type Operation = 'upload' | 'download' | 'delete';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * A transport that records each call and how many calls were in flight at once. Each call
 * waits for `run`, which sleeps for 10 ms unless a test passes its own.
 */
function recordingTransport(
  run: (operation: Operation, attachment: AttachmentRecord) => Promise<void> = () => sleep(10)
) {
  const calls: { operation: Operation; id: string }[] = [];
  let inFlight = 0;
  let peak = 0;

  const track = async (operation: Operation, attachment: AttachmentRecord) => {
    calls.push({ operation, id: attachment.id });
    inFlight++;
    peak = Math.max(peak, inFlight);
    try {
      await run(operation, attachment);
    } finally {
      inFlight--;
    }
  };

  const transport: AttachmentTransportAdapter = {
    upload: (attachment) => track('upload', attachment),
    download: (attachment) => track('download', attachment),
    delete: (attachment) => track('delete', attachment)
  };

  return {
    transport,
    calls,
    get inFlight() {
      return inFlight;
    },
    get peak() {
      return peak;
    }
  };
}

async function startQueue(
  db: AbstractPowerSyncDatabase,
  tmpdir: string,
  transportAdapter: AttachmentTransportAdapter,
  options: { syncConcurrency?: number; errorHandler?: AttachmentErrorHandler } = {}
) {
  const queue = new AttachmentQueue({
    db,
    localStorage: new NodeFileSystemAdapter(path.join(tmpdir, 'attachments')),
    transportAdapter,
    watchAttachments: () => {},
    syncIntervalMs: 60_000,
    ...options
  });
  onTestFinished(() => queue.stopSync());

  await queue.startSync();
  return queue;
}

const idPrefix: Partial<Record<AttachmentState, string>> = {
  [AttachmentState.QUEUED_UPLOAD]: 'upload',
  [AttachmentState.QUEUED_DOWNLOAD]: 'download',
  [AttachmentState.QUEUED_DELETE]: 'delete'
};

function record(index: number, state: AttachmentState): AttachmentRecord {
  const id = `${idPrefix[state]}-${index}`;
  return {
    id,
    filename: `${id}.jpg`,
    // Active attachments are processed in timestamp order.
    timestamp: index,
    hasSynced: false,
    localUri: state === AttachmentState.QUEUED_UPLOAD ? `${id}.jpg` : undefined,
    state
  };
}

function queuedDownloads(count: number): AttachmentRecord[] {
  return Array.from({ length: count }, (_, i) => record(i, AttachmentState.QUEUED_DOWNLOAD));
}

/** Saving queued rows triggers a sync through the queue's watch on active attachments. */
async function enqueue(queue: AttachmentQueue, attachments: AttachmentRecord[]) {
  await queue.withAttachmentContext((ctx) => ctx.saveAttachments(attachments));
}

async function statesById(db: AbstractPowerSyncDatabase): Promise<Record<string, AttachmentState>> {
  const rows = (await db.getAll('SELECT * FROM attachments')).map(attachmentFromSql);
  return Object.fromEntries(rows.map((attachment) => [attachment.id, attachment.state]));
}

async function waitForStates(db: AbstractPowerSyncDatabase, expected: Record<string, AttachmentState>) {
  await vi.waitFor(async () => expect(await statesById(db)).toEqual(expected), { timeout: 5000, interval: 20 });
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

describe('AttachmentQueue syncConcurrency', () => {
  attachmentTest('processes one attachment at a time by default', async ({ database, tmpdir }) => {
    const recorder = recordingTransport();
    const queue = await startQueue(database, tmpdir, recorder.transport);

    const attachments = queuedDownloads(5);
    await enqueue(queue, attachments);
    await waitForStates(database, Object.fromEntries(attachments.map((a) => [a.id, AttachmentState.SYNCED])));

    expect(recorder.peak).toBe(1);
    expect(recorder.calls.map((call) => call.id)).toEqual(attachments.map((a) => a.id));
  });

  attachmentTest('processes up to syncConcurrency attachments at a time', async ({ database, tmpdir }) => {
    const recorder = recordingTransport();
    const queue = await startQueue(database, tmpdir, recorder.transport, { syncConcurrency: 4 });

    const attachments = queuedDownloads(12);
    await enqueue(queue, attachments);
    await waitForStates(database, Object.fromEntries(attachments.map((a) => [a.id, AttachmentState.SYNCED])));

    expect(recorder.peak).toBe(4);
    // Every attachment is taken by exactly one worker, in queue order.
    expect(recorder.calls.map((call) => call.id)).toEqual(attachments.map((a) => a.id));
  });

  attachmentTest('starts no new attachments once sync is stopped', async ({ database, tmpdir }) => {
    const gates = new Map<string, ReturnType<typeof deferred>>();
    const recorder = recordingTransport((_, attachment) => {
      const gate = deferred();
      gates.set(attachment.id, gate);
      return gate.promise;
    });
    const queue = await startQueue(database, tmpdir, recorder.transport, { syncConcurrency: 2 });

    const attachments = queuedDownloads(6);
    await enqueue(queue, attachments);
    await vi.waitFor(() => expect(recorder.inFlight).toBe(2));

    await queue.stopSync();
    for (const gate of gates.values()) {
      gate.resolve();
    }

    // The two transfers in flight finish and save their state.
    await waitForStates(database, {
      ...Object.fromEntries(attachments.map((a) => [a.id, AttachmentState.QUEUED_DOWNLOAD])),
      [attachments[0].id]: AttachmentState.SYNCED,
      [attachments[1].id]: AttachmentState.SYNCED
    });
    await sleep(50);
    expect(recorder.calls.map((call) => call.id)).toEqual([attachments[0].id, attachments[1].id]);
  });

  attachmentTest('keeps processing other attachments when one fails', async ({ database, tmpdir }) => {
    const failing = record(2, AttachmentState.QUEUED_DOWNLOAD);
    const recorder = recordingTransport(async (_, attachment) => {
      await sleep(10);
      if (attachment.id === failing.id) {
        throw new Error('Download failed');
      }
    });
    const errorHandler: AttachmentErrorHandler = {
      onUploadError: vi.fn(async () => true),
      onDownloadError: vi.fn(async () => false),
      onDeleteError: vi.fn(async () => true)
    };
    const queue = await startQueue(database, tmpdir, recorder.transport, { syncConcurrency: 3, errorHandler });

    const attachments = queuedDownloads(6);
    await enqueue(queue, attachments);
    await waitForStates(database, {
      ...Object.fromEntries(attachments.map((a) => [a.id, AttachmentState.SYNCED])),
      [failing.id]: AttachmentState.ARCHIVED
    });

    expect(errorHandler.onDownloadError).toHaveBeenCalledOnce();
    expect(errorHandler.onDownloadError).toHaveBeenCalledWith(
      expect.objectContaining({ id: failing.id }),
      expect.any(Error)
    );
    expect(recorder.calls.map((call) => call.id)).toEqual(attachments.map((a) => a.id));
    expect(recorder.peak).toBe(3);
  });

  attachmentTest('handles uploads, downloads and deletes in one batch', async ({ database, tmpdir }) => {
    const recorder = recordingTransport();
    const queue = await startQueue(database, tmpdir, recorder.transport, { syncConcurrency: 4 });

    const states = [AttachmentState.QUEUED_UPLOAD, AttachmentState.QUEUED_DOWNLOAD, AttachmentState.QUEUED_DELETE];
    const attachments = Array.from({ length: 9 }, (_, i) => record(i, states[i % 3]));
    await enqueue(queue, attachments);

    const expectedStates: Record<string, AttachmentState> = {};
    const expectedCalls: { operation: Operation; id: string }[] = [];
    for (const attachment of attachments) {
      switch (attachment.state) {
        case AttachmentState.QUEUED_UPLOAD:
          expectedStates[attachment.id] = AttachmentState.SYNCED;
          expectedCalls.push({ operation: 'upload', id: attachment.id });
          break;
        case AttachmentState.QUEUED_DOWNLOAD:
          expectedStates[attachment.id] = AttachmentState.SYNCED;
          expectedCalls.push({ operation: 'download', id: attachment.id });
          break;
        case AttachmentState.QUEUED_DELETE:
          expectedStates[attachment.id] = AttachmentState.ARCHIVED;
          expectedCalls.push({ operation: 'delete', id: attachment.id });
          break;
      }
    }

    await waitForStates(database, expectedStates);
    expect(recorder.calls).toEqual(expect.arrayContaining(expectedCalls));
    expect(recorder.calls).toHaveLength(expectedCalls.length);
    expect(recorder.peak).toBeGreaterThan(1);
    expect(recorder.peak).toBeLessThanOrEqual(4);
  });

  attachmentTest('defaults syncConcurrency to 1 and rejects invalid values', async ({ database, tmpdir }) => {
    const remoteStorage: RemoteStorageAdapter = {
      uploadFile: async () => {},
      downloadFile: async () => new ArrayBuffer(0),
      deleteFile: async () => {}
    };
    const createQueue = (syncConcurrency?: number) =>
      new AttachmentQueue({
        db: database,
        localStorage: new NodeFileSystemAdapter(path.join(tmpdir, 'attachments')),
        remoteStorage,
        watchAttachments: () => {},
        syncConcurrency
      });

    expect(createQueue().syncConcurrency).toBe(1);
    expect(createQueue(6).syncConcurrency).toBe(6);
    for (const syncConcurrency of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => createQueue(syncConcurrency)).toThrow('syncConcurrency must be a positive integer');
    }
  });
});
