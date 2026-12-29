import { DiffTriggerOperation } from '@powersync/common';
import { WASQLiteOpenFactory, WASQLiteVFS } from '@powersync/web';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { TEST_SCHEMA } from './utils/test-schema.js';
import { generateTestDb } from './utils/testDb.js';
import { defaultLogLevel, defaultTestLogger } from './utils/logger.js';

// Shared helper to spin up an iframe that creates a persisted trigger table
const createTriggerInIframe = () => {
  const testFileUrl = new URL(import.meta.url);
  const testFileDir = testFileUrl.pathname.substring(0, testFileUrl.pathname.lastIndexOf('/'));
  // Construct the absolute path to the initializer module relative to the test file
  const modulePath = `${testFileUrl.origin}${testFileDir}/utils/triggers/IFrameTriggerConfig.ts`;

  const htmlContent = /* html */ `<!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <title>PowerSync Trigger Client</title>
      </head>
      <body>
        <script type="module">
          // This will create the trigger
          import '${modulePath}';
        </script>
      </body>
    </html>`;

  const blob = new Blob([htmlContent], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.src = url;
  document.body.appendChild(iframe);
  return iframe;
};

describe('Triggers', () => {
  it('should use temporary triggers by default with IndexedDB VFS', async () => {
    const db = generateTestDb({
      factory: new WASQLiteOpenFactory({
        logger: defaultTestLogger,
        open: {
          dbFilename: 'temp-triggers.sqlite',
          databaseWorkerLogLevel: defaultLogLevel
        }
        // default VFS (IndexedDB) - no vfs specified
      }),
      schema: TEST_SCHEMA
    });

    let _destinationName: string | null = null;

    const disposeTrigger = await db.triggers.trackTableDiff({
      source: TEST_SCHEMA.props.customers.name,
      onChange: async (ctx) => {
        _destinationName = ctx.destinationTable;
      },
      when: {
        [DiffTriggerOperation.INSERT]: 'TRUE'
      }
    });

    onTestFinished(() => disposeTrigger());

    await db.execute("INSERT INTO customers (id, name) VALUES (uuid(), 'test')");

    await vi.waitFor(() => {
      expect(_destinationName).toBeTruthy();
    });

    const destinationName = _destinationName!;

    // the table should NOT exist in `sqlite_master` since it's a TEMP table
    const tableRows = await db.getAll<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type='table' AND name = ?`,
      [destinationName]
    );

    expect(tableRows.length).toEqual(0);

    // but it should exist in sqlite_temp_master for TEMP tables
    const tempTableRows = await db.getAll<{ name: string }>(
      `SELECT name FROM sqlite_temp_master WHERE type='table' AND name = ?`,
      [destinationName]
    );

    expect(tempTableRows.length).toEqual(1);
  });

  it('should automatically configure persistence for OPFS triggers', async () => {
    const db = generateTestDb({
      factory: new WASQLiteOpenFactory({
        logger: defaultTestLogger,
        open: {
          databaseWorkerLogLevel: defaultLogLevel,
          dbFilename: 'triggers.sqlite',
          vfs: WASQLiteVFS.OPFSCoopSyncVFS
        }
      }),
      schema: TEST_SCHEMA
    });

    let _destinationName: string | null = null;

    const disposeTrigger = await db.triggers.trackTableDiff({
      source: TEST_SCHEMA.props.customers.name,
      onChange: async (ctx) => {
        _destinationName = ctx.destinationTable;
      },
      when: {
        [DiffTriggerOperation.INSERT]: 'TRUE'
      }
    });

    onTestFinished(() => disposeTrigger());

    await db.execute("INSERT INTO customers (id, name) VALUES (uuid(), 'test')");

    await vi.waitFor(() => {
      expect(_destinationName).toBeTruthy();
    });

    const destinationName = _destinationName!;

    // the table should exist in `sqlite_master` since it's persisted
    const initialTableRows = await db.getAll<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type='table' AND name = ?`,
      [destinationName]
    );

    expect(initialTableRows.length).toEqual(1);
  });

  it('should cleanup persisted trigger tables when opening a new client', async () => {
    const openDB = () =>
      generateTestDb({
        factory: new WASQLiteOpenFactory({
          logger: defaultTestLogger,
          open: {
            databaseWorkerLogLevel: defaultLogLevel,
            dbFilename: 'triggers.sqlite',
            vfs: WASQLiteVFS.OPFSCoopSyncVFS
          }
        }),
        schema: TEST_SCHEMA
      });

    // An initial db for monitoring the iframes and SQLite resources
    const db = openDB();

    // allow the initial open to cleanup any previous resource from previous test runs
    await vi.waitFor(
      async () => {
        const tables = await db.getAll<{ namce: string }>(
          `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'xxxx_test%'`
        );
        expect(tables.length).eq(0);
      },
      { interval: 100 }
    );

    const firstTriggerIFrame = createTriggerInIframe();
    onTestFinished(() => firstTriggerIFrame.remove());

    // poll for the table to exist
    await vi.waitFor(
      async () => {
        const tables = await db.getAll<{ name: string }>(
          `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'xxxx_test%'`
        );
        expect(tables.length).eq(1);
      },
      { interval: 100, timeout: 5000 }
    );

    const secondIFrameClient = createTriggerInIframe();
    onTestFinished(() => secondIFrameClient.remove());

    await vi.waitFor(
      async () => {
        const tables = await db.getAll<{ name: string }>(
          `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'xxxx_test%'`
        );
        expect(tables.length).eq(2);
      },
      { interval: 100, timeout: 2000 }
    );

    // close the first Iframe, releasing holds
    firstTriggerIFrame.remove();

    // This should clear the first resource when the new client is opened
    const refreshClient = openDB();

    await vi.waitFor(
      async () => {
        const tables = await db.getAll<{ name: string }>(
          `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'xxxx_test%'`
        );
        expect(tables.length).eq(1);
      },
      { interval: 100, timeout: 2000 }
    );
  });

  it('should create a trigger inside an already-held write lock via setupContext', async () => {
    const db = generateTestDb();

    const destination = 'temp_setup_context_diff';

    // Mirrors the on-demand sync path: the caller holds the write lock and passes
    // its context in as setupContext. createDiffTrigger must not acquire any
    // additional locks, since read and write access share a single connection
    // queue on web — a nested lock request deadlocks against the held write lock.
    const triggerCreated = db.writeLock(async (tx) =>
      db.triggers.createDiffTrigger({
        source: TEST_SCHEMA.props.customers.name,
        destination,
        when: {
          [DiffTriggerOperation.INSERT]: 'TRUE'
        },
        setupContext: tx
      })
    );

    const dispose = await Promise.race([
      triggerCreated,
      new Promise<never>((_, reject) =>
        setTimeout(
          () =>
            reject(
              new Error('Deadlock: createDiffTrigger requested a new lock while the setupContext write lock was held')
            ),
          5_000
        )
      )
    ]);

    onTestFinished(() => dispose());

    // Sanity check that the trigger is functional
    await db.execute("INSERT INTO customers (id, name) VALUES (uuid(), 'setup-context')");

    await vi.waitFor(async () => {
      const rows = await db.getAll(`SELECT * FROM ${destination}`);
      expect(rows.length).toEqual(1);
    });
  });

  it('should report diff operations across clients (insert from client B observed by client A)', async () => {
    const openDB = (filename: string) =>
      generateTestDb({
        factory: new WASQLiteOpenFactory({
          logger: defaultTestLogger,
          open: {
            databaseWorkerLogLevel: defaultLogLevel,
            dbFilename: filename,
            vfs: WASQLiteVFS.OPFSCoopSyncVFS
          }
        }),
        schema: TEST_SCHEMA
      });

    const filename = 'triggers-multi.sqlite';

    const dbA = openDB(filename);
    const dbB = openDB(filename);

    const observed: Array<{ id: string; op: string }> = [];

    const disposeTrigger = await dbA.triggers.trackTableDiff({
      source: TEST_SCHEMA.props.customers.name,
      when: {
        [DiffTriggerOperation.INSERT]: 'TRUE'
      },
      onChange: async (ctx) => {
        const rows = await ctx.withExtractedDiff<{ id: string; __operation: string }>(
          'SELECT id, __operation FROM DIFF',
          []
        );
        for (const r of rows) observed.push({ id: r.id, op: r.__operation });
      }
    });

    onTestFinished(() => disposeTrigger());

    // Perform an insert from client B
    await dbB.execute("INSERT INTO customers (id, name) VALUES (uuid(), 'from-client-b')");

    // Client A should observe the diff generated by the trigger
    await vi.waitFor(() => {
      expect(observed.some((r) => r.op === 'INSERT')).toBe(true);
    });
  });
});
