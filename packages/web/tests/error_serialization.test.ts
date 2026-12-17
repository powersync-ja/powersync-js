import { LogRecord, SyncStreamConnectionMethod } from '@powersync/common';
import { PowerSyncDatabase, WASQLiteVFS } from '@powersync/web';
import { describe, expect, it, vi } from 'vitest';
import { sharedMockSyncServiceTest } from './utils/mockSyncServiceTest.js';
import { TEST_SCHEMA } from './utils/test-schema.js';
import { generateTestDb } from './utils/testDb.js';

/**
 * Test to verify that Error instances are properly serialized when passed through MessagePorts.
 * When errors occur in the shared worker and are reported via statusChanged, they should
 * be properly serialized and deserialized to appear in the sync status.
 */
describe('Error Serialization through MessagePorts', { sequential: true }, () => {
  sharedMockSyncServiceTest(
    'should serialize and deserialize Error in sync status when connection fails',
    { timeout: 10_000 },
    async ({ context: { database, mockService } }) => {
      await mockService.setAutomaticResponse({
        status: 401,
        headers: { 'Content-Type': 'application/json' },
        bodyLines: ['Unauthorized']
      });

      // Start connection attempt
      await database.connect(
        {
          fetchCredentials: async () => {
            return {
              endpoint: 'http://localhost:3000',
              token: 'test-token'
            };
          },
          uploadData: async () => {}
        },
        {
          connectionMethod: SyncStreamConnectionMethod.HTTP
        }
      );

      expect(database.currentStatus?.downloadError).toBeDefined();
      expect(database.currentStatus?.downloadError?.name).toBe('Error');
      expect(database.currentStatus?.downloadError?.message).toBe('HTTP : "Unauthorized"\n');
      expect(database.currentStatus?.downloadError?.stack).toBeDefined();
      // `status` is set on the error inside the shared worker (not across Comlink),
      // so it must survive the SyncStatus serialization boundary.
      expect((database.currentStatus?.downloadError as { status?: number })?.status).toBe(401);
    }
  );

  sharedMockSyncServiceTest(
    'should preserve a connector error code and cause across the shared worker relay',
    { timeout: 10_000 },
    async ({ context: { openDatabase } }) => {
      const records: LogRecord[] = [];
      const database = openDatabase({ logger: { log: (record: LogRecord) => records.push(record) } });

      const connectorError = Object.assign(new Error('powersync_control: internal SQLite call returned CORRUPT'), {
        code: 'SQLITE_CORRUPT',
        cause: new Error('disk I/O error')
      });

      await database
        .connect(
          {
            fetchCredentials: async () => {
              throw connectorError;
            },
            uploadData: async () => {}
          },
          { connectionMethod: SyncStreamConnectionMethod.HTTP, retryDelayMs: 60_000 }
        )
        .catch(() => undefined);

      await vi.waitFor(() => {
        expect(database.currentStatus?.downloadError).toBeDefined();
      });

      // The connector rejection is serialized in `SharedSyncClientProvider#relay`
      // before it crosses the MessagePort, so custom fields survive the worker relay.
      const downloadError = database.currentStatus!.downloadError as Error & {
        code?: string | number;
        cause?: unknown;
      };
      expect(downloadError.code).toBe('SQLITE_CORRUPT');
      expect(String((downloadError.cause as Error)?.message ?? downloadError.cause)).toContain('disk I/O error');

      await vi.waitFor(() => {
        expect(
          records.some(
            (record) =>
              record.message === 'Sync error' && (record.error as { code?: string })?.code === 'SQLITE_CORRUPT'
          )
        ).toBe(true);
      });
    }
  );

  sharedMockSyncServiceTest(
    'should mark a connector rejection without a reason as missing across the worker relay',
    { timeout: 10_000 },
    async ({ context: { openDatabase } }) => {
      const records: LogRecord[] = [];
      const database = openDatabase({ logger: { log: (record: LogRecord) => records.push(record) } });

      await database
        .connect(
          {
            fetchCredentials: async () => {
              throw undefined;
            },
            uploadData: async () => {}
          },
          { connectionMethod: SyncStreamConnectionMethod.HTTP, retryDelayMs: 60_000 }
        )
        .catch(() => undefined);

      await vi.waitFor(() => {
        expect(records.some((record) => record.message === 'Sync error')).toBe(true);
      });

      expect(database.currentStatus?.downloadError?.name).toBe('PowerSyncMissingRejectionReason');
      expect(
        records.some(
          (record) => record.message === 'Sync error' && (record.error as { state?: string })?.state === 'missing'
        )
      ).toBe(true);
    }
  );
});

describe('Errors from the database worker', { sequential: true }, () => {
  it.each([
    { name: 'dedicated worker', vfs: WASQLiteVFS.OPFSWriteAheadVFS },
    { name: 'shared worker', vfs: WASQLiteVFS.IDBBatchAtomicVFS }
  ])('should keep the SQLite error code ($name)', async ({ vfs }) => {
    const db = generateTestDb({
      database: { dbFilename: `error-code-${crypto.randomUUID()}.db`, vfs },
      schema: TEST_SCHEMA
    });

    const error = await db.execute('SELECT * FROM missing_table').then(
      () => null,
      (e) => e
    );
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain('missing_table');
    expect(error.stack).toBeDefined();
    expect(error.code).toBe(1); // SQLITE_ERROR
  });

  it('should keep the SQLite error code when opening fails', async () => {
    const dbFilename = `wrong-key-${crypto.randomUUID()}.db`;
    const open = (encryptionKey: string) =>
      new PowerSyncDatabase({
        database: { dbFilename, encryptionKey, vfs: WASQLiteVFS.OPFSCoopSyncVFS },
        schema: TEST_SCHEMA
      });
    const db = open('right key');
    await db.init();
    await db.close();

    const wrong = open('wrong key');
    const error = await wrong.init().then(
      () => null,
      (e) => e
    );
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe(26); // SQLITE_NOTADB
  });
});
