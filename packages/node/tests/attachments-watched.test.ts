import path from 'node:path';
import { describe, expect, onTestFinished, vi } from 'vitest';
import {
  AbstractPowerSyncDatabase,
  AttachmentContext,
  AttachmentQueue,
  AttachmentRecord,
  AttachmentState,
  AttachmentTable,
  NodeFileSystemAdapter,
  RemoteStorageAdapter,
  Schema,
  WatchedAttachmentItem,
  attachmentFromSql
} from '../lib/index.js';
import { customDatabaseTest } from './utils.js';

const schema = new Schema({
  attachments: new AttachmentTable()
});

const attachmentTest = customDatabaseTest({ schema });

const remoteStorage: RemoteStorageAdapter = {
  uploadFile: async () => {},
  downloadFile: async () => new ArrayBuffer(0),
  deleteFile: async () => {}
};

/**
 * Starts a queue whose watched attachments are reported by the test. Background syncing is
 * disabled, so the attachments table only changes through the handling of watched attachments.
 */
async function startQueue(db: AbstractPowerSyncDatabase, tmpdir: string, downloadAttachments = true) {
  let onUpdate: ((attachments: WatchedAttachmentItem[]) => Promise<void>) | undefined;
  const queue = new AttachmentQueue({
    db,
    localStorage: new NodeFileSystemAdapter(path.join(tmpdir, 'attachments')),
    remoteStorage,
    watchAttachments: (callback) => {
      onUpdate = callback;
    },
    downloadAttachments
  });
  vi.spyOn(queue, 'syncStorage').mockResolvedValue();
  onTestFinished(() => queue.stopSync());

  await queue.startSync();

  return {
    queue,
    reportWatched: (attachments: WatchedAttachmentItem[]) => onUpdate!(attachments)
  };
}

function record(id: string, state: AttachmentState, overrides: Partial<AttachmentRecord> = {}): AttachmentRecord {
  return {
    id,
    filename: `${id}.jpg`,
    timestamp: 1,
    hasSynced: false,
    state,
    ...overrides
  };
}

function watched(id: string): WatchedAttachmentItem {
  return { id, fileExtension: 'jpg' };
}

async function attachmentsById(db: AbstractPowerSyncDatabase): Promise<Map<string, AttachmentRecord>> {
  const rows = await db.getAll('SELECT * FROM attachments');
  return new Map(rows.map(attachmentFromSql).map((attachment) => [attachment.id, attachment]));
}

describe('AttachmentQueue watched attachments', () => {
  attachmentTest('queues newly watched attachments for download', async ({ database, tmpdir }) => {
    const { reportWatched } = await startQueue(database, tmpdir);

    await reportWatched([
      { id: 'new', fileExtension: 'jpg', mediaType: 'image/jpeg', metaData: 'meta' },
      { id: 'named', filename: 'custom.png' }
    ]);

    const attachments = await attachmentsById(database);
    expect(attachments.size).toBe(2);
    expect(attachments.get('new')).toMatchObject({
      filename: 'new.jpg',
      state: AttachmentState.QUEUED_DOWNLOAD,
      hasSynced: false,
      mediaType: 'image/jpeg',
      metaData: 'meta'
    });
    expect(attachments.get('named')).toMatchObject({
      filename: 'custom.png',
      state: AttachmentState.QUEUED_DOWNLOAD
    });
  });

  attachmentTest('ignores newly watched attachments when downloads are disabled', async ({ database, tmpdir }) => {
    const { reportWatched } = await startQueue(database, tmpdir, false);

    await reportWatched([watched('new')]);

    expect((await attachmentsById(database)).size).toBe(0);
  });

  attachmentTest('restores archived attachments that are watched again', async ({ database, tmpdir }) => {
    const { queue, reportWatched } = await startQueue(database, tmpdir);
    await queue.withAttachmentContext((ctx) =>
      ctx.saveAttachments([
        record('synced', AttachmentState.ARCHIVED, { hasSynced: true, localUri: 'synced.jpg' }),
        record('download', AttachmentState.ARCHIVED),
        record('upload', AttachmentState.ARCHIVED, { localUri: 'upload.jpg' }),
        record('active', AttachmentState.SYNCED, { hasSynced: true, localUri: 'active.jpg' })
      ])
    );

    await reportWatched([watched('synced'), watched('download'), watched('upload'), watched('active')]);

    const attachments = await attachmentsById(database);
    expect(attachments.get('synced')?.state).toBe(AttachmentState.SYNCED);
    expect(attachments.get('download')?.state).toBe(AttachmentState.QUEUED_DOWNLOAD);
    expect(attachments.get('upload')?.state).toBe(AttachmentState.QUEUED_UPLOAD);
    expect(attachments.get('active')?.state).toBe(AttachmentState.SYNCED);
  });

  attachmentTest('archives attachments that are no longer watched', async ({ database, tmpdir }) => {
    const { queue, reportWatched } = await startQueue(database, tmpdir);
    await queue.withAttachmentContext((ctx) =>
      ctx.saveAttachments([
        record('kept', AttachmentState.SYNCED, { hasSynced: true }),
        record('download', AttachmentState.QUEUED_DOWNLOAD),
        record('synced', AttachmentState.SYNCED, { hasSynced: true }),
        record('pending-upload', AttachmentState.QUEUED_UPLOAD),
        record('uploaded', AttachmentState.QUEUED_UPLOAD, { hasSynced: true }),
        record('pending-delete', AttachmentState.QUEUED_DELETE),
        record('deleted', AttachmentState.QUEUED_DELETE, { hasSynced: true }),
        record('archived', AttachmentState.ARCHIVED)
      ])
    );

    await reportWatched([watched('kept')]);

    const states = Object.fromEntries([...(await attachmentsById(database))].map(([id, a]) => [id, a.state]));
    expect(states).toEqual({
      kept: AttachmentState.SYNCED,
      download: AttachmentState.ARCHIVED,
      synced: AttachmentState.ARCHIVED,
      'pending-upload': AttachmentState.QUEUED_UPLOAD,
      uploaded: AttachmentState.ARCHIVED,
      'pending-delete': AttachmentState.QUEUED_DELETE,
      deleted: AttachmentState.ARCHIVED,
      archived: AttachmentState.ARCHIVED
    });
  });

  attachmentTest('saves one update per entry when an attachment is watched twice', async ({ database, tmpdir }) => {
    const { queue, reportWatched } = await startQueue(database, tmpdir);
    await queue.withAttachmentContext((ctx) =>
      ctx.saveAttachments([
        record('restored', AttachmentState.ARCHIVED, { hasSynced: true }),
        record('unwatched', AttachmentState.SYNCED, { hasSynced: true })
      ])
    );
    const saveAttachments = vi.spyOn(AttachmentContext.prototype, 'saveAttachments');
    onTestFinished(() => saveAttachments.mockRestore());

    await reportWatched([watched('new'), watched('restored'), watched('new'), watched('restored')]);

    expect(saveAttachments).toHaveBeenCalledOnce();
    expect(saveAttachments.mock.calls[0][0]).toEqual([
      expect.objectContaining({ id: 'new', state: AttachmentState.QUEUED_DOWNLOAD }),
      expect.objectContaining({ id: 'restored', state: AttachmentState.SYNCED }),
      expect.objectContaining({ id: 'new', state: AttachmentState.QUEUED_DOWNLOAD }),
      expect.objectContaining({ id: 'restored', state: AttachmentState.SYNCED }),
      expect.objectContaining({ id: 'unwatched', state: AttachmentState.ARCHIVED })
    ]);

    const states = Object.fromEntries([...(await attachmentsById(database))].map(([id, a]) => [id, a.state]));
    expect(states).toEqual({
      new: AttachmentState.QUEUED_DOWNLOAD,
      restored: AttachmentState.SYNCED,
      unwatched: AttachmentState.ARCHIVED
    });
  });
});
