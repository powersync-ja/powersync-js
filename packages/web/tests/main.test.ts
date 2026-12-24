import {
  LogRecord,
  PowerSyncDatabase,
  Transaction,
  WASQLiteOpenFactory,
  WASQLiteVFS,
  WebDBAdapter,
  WebSQLOpenOptions
} from '@powersync/web';
import { InMemoryWriteAheadLogPool } from '../lib/db/adapters/memory-pool/client.js';
import { v4 as uuid } from 'uuid';
import { describe, expect, it, vi } from 'vitest';
import { TEST_SCHEMA, TestDatabase } from './utils/test-schema.js';
import { generateTestDb } from './utils/testDb.js';
import { defaultLogLevel, defaultTestLogger } from './utils/logger.js';
// TODO import tests from a common package

describe(
  'Basic - With Web Workers',
  { sequential: true },
  describeBasicTests(() => generateTestDb())
);

describe(
  'Basic - Without Web Workers',
  { sequential: true },
  describeBasicTests(() =>
    generateTestDb({
      database: {
        dbFilename: 'basic-no-worker.sqlite',
        useWebWorker: false
      },

      schema: TEST_SCHEMA
    })
  )
);

describe(
  'Basic - With OPFS',
  { sequential: true },
  describeBasicTests(() =>
    generateTestDb({
      factory: new WASQLiteOpenFactory({
        logger: defaultTestLogger,
        open: {
          dbFilename: 'basic-opfs.sqlite',
          vfs: WASQLiteVFS.OPFSCoopSyncVFS,
          databaseWorkerLogLevel: defaultLogLevel
        }
      }),
      schema: TEST_SCHEMA
    })
  )
);

describe('Simple OPFS', () => {
  describe.for([[undefined], ['fallback']])('mode %s', ([mode]) => {
    function openDatabase(name: string, options?: Partial<WebSQLOpenOptions>) {
      return generateTestDb({
        factory: new WASQLiteOpenFactory({
          logger: defaultTestLogger,
          open: {
            dbFilename: name,
            vfs: WASQLiteVFS.SimpleOpfsVFS,
            databaseWorkerLogLevel: defaultLogLevel,
            simpleMode: mode,
            ...options
          }
        }),
        schema: TEST_SCHEMA
      });
    }

    describeBasicTests(() => openDatabase('opfs-simple.db'))();

    it('can use temporary data', async () => {
      // Provoke SQLite to access temporary files by creating a large temporary table. We want to make sure that the
      // VFS can forward those as in-memory stubs.
      const db = openDatabase(crypto.randomUUID());

      await db.execute('PRAGMA temp_store = 1');
      await db.execute('CREATE TEMP TABLE foo (bar TEXT)');
      const data = 'new row'.repeat(100);

      const params = new Array(1000);
      params.fill([data]);

      for (let i = 0; i < 10; i++) {
        await db.executeBatch('INSERT INTO foo VALUES (?)', params);
      }
    });

    it('can re-open closed database', async () => {
      // Keep another database open, so that a shared worker (and its nested worker) stays alive when closing the first
      // database. This path is not tested on Chrome.
      await openDatabase(crypto.randomUUID()).init();

      const name = crypto.randomUUID();
      let db = openDatabase(name);
      await db.execute('INSERT INTO customers (id, name, email) VALUES (uuid(), ?, ?)', ['test', 'test@example.org']);
      await db.close();

      db = openDatabase(name);
      expect(await db.getAll('SELECT name FROM customers')).toEqual([{ name: 'test' }]);
    });

    it('recovers from an interrupted write transaction', async () => {
      const numRows = 500;
      async function replaceCustomers(tx: Transaction, name: string) {
        await tx.execute('DELETE FROM customers');
        await tx.executeBatch(
          'INSERT INTO customers (id, name, email) VALUES (uuid(), ?, ?)',
          new Array(numRows).fill([name, 'x'.repeat(500)])
        );
      }

      // Use a small page cache, so that SQLite writes uncommitted pages to the database file (and the original pages to
      // the rollback journal) before the transaction completes.
      const source = openDatabase(crypto.randomUUID(), { cacheSizeKb: 100 });
      await source.writeTransaction((tx) => replaceCustomers(tx, 'old'));

      // Copying the files in the middle of a transaction leaves the copy in the same state as a tab closed at that point.
      const interruptedName = crypto.randomUUID();
      await source.writeTransaction(async (tx) => {
        await replaceCustomers(tx, 'new');
        await copySimpleOpfsDatabase(source.database.name, interruptedName);
        await tx.rollback();
      });

      // Without a journal to roll back, opening the copy would not test recovery.
      const journal = await readSimpleOpfsFile(interruptedName, 'journal');
      expect(journal.size).toBeGreaterThan(0);

      const db = openDatabase(interruptedName);
      const countByName = 'SELECT name, count(*) AS count FROM customers GROUP BY name ORDER BY name';
      expect(await db.getAll(countByName)).toEqual([{ name: 'old', count: numRows }]);
      expect(await db.get('PRAGMA integrity_check')).toEqual({ integrity_check: 'ok' });

      await db.execute('INSERT INTO customers (id, name) VALUES (uuid(), ?)', ['after']);
      expect(await db.getAll(countByName)).toEqual([
        { name: 'after', count: 1 },
        { name: 'old', count: numRows }
      ]);
    });
  });
});

async function openSimpleOpfsDirectory(dbFilename: string) {
  const root = await navigator.storage.getDirectory();
  const parent = await root.getDirectoryHandle('powersync', { create: true });
  return await parent.getDirectoryHandle(dbFilename, { create: true });
}

async function readSimpleOpfsFile(dbFilename: string, file: 'database' | 'journal') {
  const directory = await openSimpleOpfsDirectory(dbFilename);
  return await (await directory.getFileHandle(file)).getFile();
}

async function copySimpleOpfsDatabase(from: string, to: string) {
  const target = await openSimpleOpfsDirectory(to);
  for (const file of ['database', 'journal'] as const) {
    const handle = await target.getFileHandle(file, { create: true });
    const writable = await handle.createWritable();
    await writable.write(await readSimpleOpfsFile(from, file));
    await writable.close();
  }
}

describe('Basic - With auto VFS', () => {
  describe.for([[true], [false]])('useWebWorker: %s', ([useWebWorker]) => {
    function openDatabase(name: string) {
      return generateTestDb({
        factory: new WASQLiteOpenFactory({
          logger: defaultTestLogger,
          open: {
            dbFilename: name,
            vfs: 'auto',
            useWebWorker,
            databaseWorkerLogLevel: defaultLogLevel
          }
        }),
        schema: TEST_SCHEMA
      });
    }

    describeBasicTests(() => openDatabase(`basic-auto-${useWebWorker}.sqlite`))();

    it('selects OPFS if available', async () => {
      const name = crypto.randomUUID();
      let db = openDatabase(name);
      await db.execute('INSERT INTO customers (id, name, email) VALUES (uuid(), ?, ?)', ['test', 'test@example.org']);

      // Without workers, we can only use an in-memory database. Tests run in Chromium, which supports OPFS in workers.
      const expectedVfs = useWebWorker ? WASQLiteVFS.SimpleOpfsVFS : WASQLiteVFS.InMemoryVfs;
      expect((db.database as WebDBAdapter).getConfiguration().vfs).toBe(expectedVfs);
      await db.close();

      db = openDatabase(name);
      const expectedRows = useWebWorker ? [{ name: 'test' }] : [];
      expect(await db.getAll('SELECT name FROM customers')).toEqual(expectedRows);
    });
  });
});

describe('Basic - with in-memory', () => {
  const defaultOptions = {
    dbFilename: 'in-memory.db',
    vfs: WASQLiteVFS.InMemoryVfs,
    databaseWorkerLogLevel: defaultLogLevel
  };

  describe(
    'in shared worker',
    { sequential: true },
    describeBasicTests(() =>
      generateTestDb({
        schema: TEST_SCHEMA,
        logger: defaultTestLogger,
        database: {
          ...defaultOptions
        }
      })
    )
  );

  describe(
    'in dedicated worker',
    describeBasicTests(() =>
      generateTestDb({
        schema: TEST_SCHEMA,
        logger: defaultTestLogger,
        database: {
          ...defaultOptions,
          enableMultiTabs: false
        }
      })
    )
  );

  describe(
    'in local tab',
    describeBasicTests(() =>
      generateTestDb({
        schema: TEST_SCHEMA,
        logger: defaultTestLogger,
        database: {
          ...defaultOptions,
          enableMultiTabs: false,
          useWebWorker: false
        }
      })
    )
  );
});

describe(
  'in-memory pool',
  describeBasicTests(() =>
    generateTestDb({ schema: TEST_SCHEMA, opened: new InMemoryWriteAheadLogPool({ numWorkers: 1 }) })
  )
);

it('should log worker errors', async () => {
  const logs: LogRecord[] = [];

  const db = new PowerSyncDatabase({
    schema: TEST_SCHEMA,
    logger: {
      log(record) {
        logs.push(record);
      }
    },
    database: {
      worker: '/does_not_exist.js',
      dbFilename: 'test.db'
    }
  });

  // This will never resolve due to the broken worker.
  db.init();

  await vi.waitFor(() => {
    expect(logs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: 'Error in database or sync worker, this likely disrupts PowerSync.'
        })
      ])
    );
  });
});

describe('can use long path names', () => {
  const testedVfs = [
    WASQLiteVFS.IDBBatchAtomicVFS,
    WASQLiteVFS.AccessHandlePoolVFS,
    WASQLiteVFS.OPFSCoopSyncVFS,
    WASQLiteVFS.OPFSWriteAheadVFS,
    WASQLiteVFS.InMemoryVfs
  ];

  for (const vfs of testedVfs) {
    describe(vfs, () => {
      it('should be able to use database names exceeding 64 characters', async () => {
        const db = generateTestDb({
          schema: TEST_SCHEMA,
          logger: defaultTestLogger,
          database: {
            dbFilename: vfs + 'a'.repeat(70),
            vfs
          }
        });
        await db.init();
      });

      it('throws when opening database with path exceeding 112 characters', async () => {
        expect(() => {
          new PowerSyncDatabase({
            schema: TEST_SCHEMA,
            logger: defaultTestLogger,
            database: {
              dbFilename: vfs + 'a'.repeat(112),
              vfs
            }
          });
        }).toThrow('dbFilename too long (max length is 112)');
      });
    });
  }
});

function describeBasicTests(generateDB: () => PowerSyncDatabase) {
  return () => {
    it('should execute a select query using getAll', async () => {
      const db = generateDB();

      const result = await db.getAll('SELECT * FROM customers');
      expect(result.length).toEqual(0);
    });

    it('should allow inserts', async () => {
      const db = generateDB();

      const testName = 'Steven';
      await db.execute('INSERT INTO customers (id, name) VALUES(?, ?)', [uuid(), testName]);
      const result = await db.get<TestDatabase['customers']>('SELECT * FROM customers');

      expect(result.name).equals(testName);
    });

    it('should execute a select query using getAll', async () => {
      const db = generateDB();

      const result = await db.getAll('SELECT * FROM customers');
      expect(result.length).toEqual(0);
    });

    it('should allow batch inserts', async () => {
      const db = generateDB();

      const testName = 'Mugi';
      await db.executeBatch('INSERT INTO customers (id, name) VALUES(?, ?)', [
        [uuid(), testName],
        [uuid(), 'Steven'],
        [uuid(), 'Chris']
      ]);
      const result = await db.getAll<TestDatabase['customers']>('SELECT * FROM customers');

      expect(result.length).equals(3);
      expect(result[0].name).equals(testName);
      expect(result[1].name).equals('Steven');
      expect(result[2].name).equals('Chris');
    });

    it('can use readTransaction', async () => {
      const db = generateDB();
      await db.execute('INSERT INTO customers (id, name) VALUES (uuid(), ?)', ['name']);
      const names = await db.readTransaction(async (tx) => {
        return await tx.getAll<{ name: string }>('SELECT name FROM customers');
      });
      expect(names).deep.equal([{ name: 'name' }]);
    });

    it('can abort', async () => {
      const db = generateDB();

      await db.writeLock(async () => {
        // Acquiring a second write lock with a timeout should throw.
        await expect(db.writeTransaction(async () => {}, 100)).rejects.toThrow('timed out');
      });
    });
  };
}
