import { CommonPowerSyncDatabase, createConsoleLogger, Schema } from '@powersync/common';
import { PowerSyncDatabase, TemporaryStorageOption, WASQLiteOpenFactory, WASQLiteVFS } from '@powersync/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_SCHEMA } from './utils/test-schema.js';
import { MultiDatabaseServer } from '../src/worker/db/MultiDatabaseServer.js';
import { DatabaseClient } from '../src/db/adapters/wa-sqlite/DatabaseClient.js';
import { RawWaSqliteDatabaseOptions } from '../src/db/adapters/wa-sqlite/RawSqliteConnection.js';
import { defaultLogLevel, defaultTestLogger } from './utils/logger.js';

const testId = '2290de4f-0488-4e50-abed-f8e8eb1d0b42';

export const basicTest = async (db: CommonPowerSyncDatabase) => {
  await db.execute('INSERT INTO assets(id, description) VALUES(?, ?)', [testId, 'test']);
  expect(await db.getAll('SELECT * FROM assets')).length.gt(0);
  await db.disconnectAndClear();
  await db.close();
};

const proxyWorkers = () => {
  const originalSharedWorker = SharedWorker;
  const originalWorker = Worker;

  const sharedWorkerProxyHandler = {
    construct(target: typeof SharedWorker, args: any[]) {
      const [url, options] = args;

      // Call the original constructor
      const instance = new target(url, options);
      return instance;
    }
  };
  const workerProxyHandler = {
    construct(target: typeof Worker, args: any[]) {
      const [url, options] = args;

      // Call the original constructor
      const instance = new target(url, options);
      return instance;
    }
  };

  window.SharedWorker = new Proxy(SharedWorker, sharedWorkerProxyHandler);
  window.Worker = new Proxy(Worker, workerProxyHandler);

  return {
    proxies: {
      sharedWorkerProxyHandler,
      workerProxyHandler
    },
    dispose: () => {
      window.SharedWorker = originalSharedWorker;
      window.Worker = originalWorker;
    }
  };
};

describe('Open Methods', { sequential: true }, () => {
  let mocks: ReturnType<typeof proxyWorkers>;

  beforeEach(() => {
    mocks = proxyWorkers();
  });

  afterEach(() => mocks?.dispose());

  it('Should open with an existing DBAdapter', async () => {
    const logger = createConsoleLogger({ prefix: 'adapter-test' });
    const server = new MultiDatabaseServer(logger);
    const options: RawWaSqliteDatabaseOptions = {
      vfs: WASQLiteVFS.IDBBatchAtomicVFS,
      temporaryStorage: TemporaryStorageOption.MEMORY,
      cacheSizeKb: 0,
      encryptionKey: undefined,
      filename: '',
      readonly: false,
      preparedStatementsCache: 0
    };
    const connection = await server.openConnectionLocally(logger, options);
    const client = new DatabaseClient(
      {
        connection,
        remoteCanCloseUnexpectedly: false,
        source: null
      },
      { dbFilename: '' }
    );

    const db = new PowerSyncDatabase({ opened: client, schema: TEST_SCHEMA, broadcastLogs: false });
    await basicTest(db);
  });

  it('Should open with provided factory', async () => {
    const factory = new WASQLiteOpenFactory({
      logger: defaultTestLogger,
      open: { databaseWorkerLogLevel: defaultLogLevel, dbFilename: 'factory-test.db' }
    });
    const db = new PowerSyncDatabase({ factory, schema: TEST_SCHEMA });

    await basicTest(db);
  });

  it('Should open with options', async () => {
    const db = new PowerSyncDatabase({ database: { dbFilename: 'options-test.db' }, schema: TEST_SCHEMA });

    await basicTest(db);
  });

  it('Should use shared worker for multiple tabs', async () => {
    const sharedSpy = vi.spyOn(mocks.proxies.sharedWorkerProxyHandler, 'construct');

    const db = new PowerSyncDatabase({ database: { dbFilename: 'options-test.db' }, schema: TEST_SCHEMA });

    await basicTest(db);

    expect(sharedSpy).toBeCalledTimes(1);
  });

  it('Should use dedicated worker when multiple tabs disabled', async () => {
    const sharedSpy = vi.spyOn(mocks.proxies.sharedWorkerProxyHandler, 'construct');
    const dedicatedSpy = vi.spyOn(mocks.proxies.workerProxyHandler, 'construct');

    const db = new PowerSyncDatabase({
      database: { dbFilename: 'options-test.db', enableMultiTabs: false },
      schema: TEST_SCHEMA
    });

    await basicTest(db);

    expect(sharedSpy).toBeCalledTimes(0);
    expect(dedicatedSpy).toBeCalledTimes(1);
  });

  it('Should not use workers when specified', async () => {
    const sharedSpy = vi.spyOn(mocks.proxies.sharedWorkerProxyHandler, 'construct');
    const dedicatedSpy = vi.spyOn(mocks.proxies.workerProxyHandler, 'construct');

    const db = new PowerSyncDatabase({
      database: { dbFilename: 'options-test.db', useWebWorker: false },
      schema: TEST_SCHEMA
    });

    await basicTest(db);

    expect(sharedSpy).toBeCalledTimes(0);
    expect(dedicatedSpy).toBeCalledTimes(0);
  });

  // OPFSCoopSyncVFS would wait for its own lock on the next attempt, OPFSWriteAheadVFS only reported the wrong error.
  it.each([WASQLiteVFS.OPFSCoopSyncVFS, WASQLiteVFS.OPFSWriteAheadVFS])(
    'Should report the original error and release locks if opening fails (%s)',
    { timeout: 20_000 },
    async (vfs) => {
      const dbFilename = `failed-open-${vfs}.db`;
      const open = () =>
        new PowerSyncDatabase({
          database: { dbFilename, vfs, enableMultiTabs: false },
          schema: new Schema([]),
          logger: defaultTestLogger
        });

      // Store a trigger that overflows the stack when SQLite next reads the schema. That leaves an unfinalized
      // statement behind, so SQLite also refuses to close the connection.
      const db = open();
      await db.execute('CREATE TABLE notes (id TEXT, title TEXT)');
      const deep = Array(20_000).fill('NEW.title').join('||');
      await db.writeTransaction(async (tx) => {
        await tx.execute('PRAGMA writable_schema = ON');
        await tx.execute(
          "INSERT INTO sqlite_schema (type, name, tbl_name, rootpage, sql) VALUES ('trigger', 'deep', 'notes', 0, ?)",
          [`CREATE TRIGGER deep AFTER INSERT ON notes BEGIN SELECT ${deep}; END`]
        );
      });
      await db.close();

      const outcome = await Promise.race([
        open()
          .init()
          .then(
            () => 'opened',
            (e) => String(e)
          ),
        new Promise<string>((resolve) => setTimeout(() => resolve('still pending'), 12_000))
      ]);
      expect(outcome).toContain('Maximum call stack size exceeded');

      // Locks are released asynchronously, so they may still be listed right after init() fails.
      await vi.waitFor(
        async () => {
          const { held, pending } = await navigator.locks.query();
          const lockNames = [...held!, ...pending!].map((lock) => lock.name);
          expect(lockNames.filter((name) => name!.includes(dbFilename))).toEqual([]);
        },
        { timeout: 5_000 }
      );
    }
  );

  /**
   * TypeScript should prevent this kind of error. This scenario could happen
   * in pure JavaScript with no language server checking types.
   */
  it('Should throw if schema setting is not valid', async () => {
    const schemaError = 'The `schema` option should be provided';

    expect(
      () =>
        new PowerSyncDatabase({
          database: { dbFilename: 'test.sqlite' },
          // @ts-expect-error
          schema: null
        })
    ).throws(schemaError);

    expect(
      () =>
        new PowerSyncDatabase({
          database: { dbFilename: 'test.sqlite' },
          // @ts-expect-error
          schema: {}
        })
    ).throws(schemaError);

    expect(
      () =>
        new PowerSyncDatabase({
          database: { dbFilename: 'test.sqlite' },
          // @ts-expect-error
          schema: 'schema'
        })
    ).throws(schemaError);

    expect(
      () =>
        new PowerSyncDatabase({
          database: { dbFilename: 'test.sqlite' },
          // @ts-expect-error
          schema: undefined
        })
    ).throws(schemaError);

    // An Extended class should be fine
    class ExtendedSchema extends Schema {}

    const extendedClient = new PowerSyncDatabase({
      database: { dbFilename: 'test.sqlite' },
      schema: new ExtendedSchema([])
    });

    await extendedClient.close();
  });

  /**
   * TypeScript should prevent this kind of error. This scenario could happen
   * in pure JavaScript with no language server checking types.
   */
  it('Should throw if database setting is not valid', async () => {
    const dbError = 'The provided `database` option is invalid.';

    expect(
      () =>
        new PowerSyncDatabase({
          // @ts-expect-error
          database: null,
          schema: new Schema([])
        })
    ).throws(dbError);

    expect(
      () =>
        new PowerSyncDatabase({
          // @ts-expect-error
          database: {},
          schema: new Schema([])
        })
    ).throws(dbError);

    expect(
      () =>
        new PowerSyncDatabase({
          // @ts-expect-error
          database: 'db.sqlite',
          schema: new Schema([])
        })
    ).throws(dbError);
  });
});
