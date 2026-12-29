import * as path from 'node:path';
import { Worker } from 'node:worker_threads';

import { column, LockContext, QueryResult, Schema, Table, WatchOnChangeEvent } from '@powersync/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, test, vi } from 'vitest';
import { CrudEntry, CrudTransaction, PowerSyncDatabase } from '../lib/index.js';
import { WorkerOpener } from '../src/db/options.js';
import { AppSchema, databaseTest, tempDirectoryTest } from './utils.js';
import { BasePowerSyncDatabase } from '@powersync/shared-internals';

test('validates options', async () => {
  await expect(async () => {
    const database = new PowerSyncDatabase({
      schema: AppSchema,
      database: {
        dbFilename: '/dev/null',
        readWorkerCount: 0
      }
    });
    await database.init();
  }).rejects.toThrowError('Needs at least one worker for reads');
});

tempDirectoryTest('can customize loading workers', async ({ tmpdir }) => {
  const defaultWorker: WorkerOpener = (...args) => new Worker(...args);

  const openFunction = vi.fn(defaultWorker); // Wrap in vi.fn to count invocations

  const database = new PowerSyncDatabase({
    schema: AppSchema,
    database: {
      dbFilename: 'test.db',
      dbLocation: tmpdir,
      openWorker: openFunction,
      readWorkerCount: 2
    }
  });

  await database.get('SELECT 1;'); // Make sure the database is ready and works
  expect(openFunction).toHaveBeenCalledTimes(3); // One writer, two readers
  await database.close();
});

tempDirectoryTest('can customize connection initialization', async ({ tmpdir }) => {
  const initializeConnection = vi.fn(async (db: LockContext, isWriter: boolean) => {
    const row = await db.get('pragma journal_mode');
    if (isWriter) {
      // This should run before anything else, so the database should not be in WAL mode here.
      expect(row).toMatchObject({ journal_mode: 'delete' });
    } else {
      // Readers are initialized after writers, and initializing the writer will enable WAL mode.
      expect(row).toMatchObject({ journal_mode: 'wal' });
    }
  });

  const database = new PowerSyncDatabase({
    schema: AppSchema,
    database: {
      dbFilename: 'test.db',
      dbLocation: tmpdir,
      initializeConnection,
      readWorkerCount: 2
    }
  });

  await database.get('SELECT 1;'); // Make sure the database is ready and works
  expect(initializeConnection).toHaveBeenCalledTimes(3); // One writer, two readers
  await database.close();
});

databaseTest('links powersync', async ({ database }) => {
  await database.get('select powersync_rs_version();');
});

tempDirectoryTest('runs queries on multiple threads', async ({ tmpdir }) => {
  const database = new PowerSyncDatabase({
    schema: AppSchema,
    database: {
      dbFilename: 'test.db',
      dbLocation: tmpdir
    }
  });
  const threads = new Set<number>();

  const collectWorkerThreadId = async () => {
    const row = await database.get<{ r: number }>('SELECT node_thread_id() AS r');
    threads.add(row.r);
    return row.r;
  };

  const queryTasks: Promise<number>[] = [];
  for (let i = 0; i < 10; i++) {
    queryTasks.push(collectWorkerThreadId());
  }

  const res = await Promise.all(queryTasks);
  await database.close();
  expect(res).toHaveLength(10);
  expect([...threads]).toHaveLength(5);
});

databaseTest('can watch tables', async ({ database }) => {
  const fn = vi.fn();
  const disposeWatch = database.onChangeWithCallback(
    {
      onChange: () => {
        fn();
      }
    },
    { tables: ['todos'], throttleMs: 0 }
  );

  await database.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['first']);
  await expect.poll(() => fn).toHaveBeenCalledOnce();

  await database.writeTransaction(async (tx) => {
    await tx.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['second']);
  });
  await expect.poll(() => fn).toHaveBeenCalledTimes(2);

  await database.writeTransaction(async (tx) => {
    await tx.execute('DELETE FROM todos;');
    await tx.rollback();
  });
  await expect.poll(() => fn).toHaveBeenCalledTimes(2);

  disposeWatch();
  await database.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['fourth']);
  await expect.poll(() => fn).toHaveBeenCalledTimes(2);
});

databaseTest('onChangeWithCallback initially aborted', async ({ database }) => {
  await database.init();
  function countUpdateListeners() {
    let found = 0;
    database.database.iterateListeners((l) => {
      if (l.tablesUpdated) {
        found++;
      }
    });

    return found;
  }

  // There is a permanent update listener for the bucket storage.
  const baseline = countUpdateListeners();

  // Registering onChange with an aborted signal should not register update listeners.
  const disposeWatch = database.onChangeWithCallback(
    {
      onChange: () => {}
    },
    { tables: ['todos'], throttleMs: 0, signal: AbortSignal.abort() }
  );

  expect(countUpdateListeners()).toStrictEqual(baseline);
  disposeWatch();
  expect(countUpdateListeners()).toStrictEqual(baseline);
});

databaseTest('closing a query processor while it is initializing does not leak listeners', async ({ database }) => {
  await database.init();

  function countLifecycleListeners() {
    let found = 0;
    (database as BasePowerSyncDatabase).iterateListeners((l) => {
      if (l.closing || l.schemaChanged) {
        found++;
      }
    });
    return found;
  }

  const baseline = countLifecycleListeners();

  const watchedQuery = database.query({ sql: 'SELECT * FROM todos' }).watch({ throttleMs: 0 });
  watchedQuery.close();

  await expect.poll(() => countLifecycleListeners()).toStrictEqual(baseline);
});

databaseTest('watch with initially aborted signal does not leak listeners', async ({ database }) => {
  await database.init();

  function countLifecycleListeners() {
    let found = 0;
    (database as BasePowerSyncDatabase).iterateListeners((l) => {
      if (l.closing || l.schemaChanged) {
        found++;
      }
    });
    return found;
  }

  const baseline = countLifecycleListeners();

  database.watch('SELECT * FROM todos', [], { onResult: () => {} }, { signal: AbortSignal.abort() });
  expect(countLifecycleListeners()).toStrictEqual(baseline);

  const iterator = database.watch('SELECT * FROM todos', [], { signal: AbortSignal.abort() });
  for await (const _ of iterator) {
    expect.fail('Should not emit results for an aborted watch');
  }
  expect(countLifecycleListeners()).toStrictEqual(baseline);
});

tempDirectoryTest('throws error if target directory does not exist', async ({ tmpdir }) => {
  const directory = path.join(tmpdir, 'some', 'nested', 'location', 'that', 'does', 'not', 'exist');

  await expect(async () => {
    const database = new PowerSyncDatabase({
      schema: AppSchema,
      database: {
        dbFilename: 'test.db',
        dbLocation: directory,
        readWorkerCount: 2
      }
    });
    await database.waitForReady();
  }).rejects.toThrowError(/The dbLocation directory at ".+" does not exist/);
});

databaseTest.skip('can watch queries', async ({ database }) => {
  const query = await database.watch('SELECT * FROM todos;', [])[Symbol.asyncIterator]();
  expect((await query.next()).value.rows).toHaveLength(0);

  await database.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['first']);
  // TODO: There is a race condition somewhere, this reports now rows sometimes.
  expect((await query.next()).value.rows).toHaveLength(1);

  await database.writeTransaction(async (tx) => {
    await tx.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['second']);
    await tx.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['third']);
  });

  expect((await query.next()).value.rows).toHaveLength(3);

  await database.writeTransaction(async (tx) => {
    await tx.execute('DELETE FROM todos;');
    await tx.rollback();
  });

  await database.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['fourth']);
  expect((await query.next()).value.rows).toHaveLength(4);
});

databaseTest('getCrudTransactions', async ({ database }) => {
  async function createTransaction(amount: number) {
    await database.writeTransaction(async (tx) => {
      for (let i = 0; i < amount; i++) {
        await tx.execute('insert into todos (id) values (uuid())');
      }
    });
  }

  let iterator = database.getCrudTransactions()[Symbol.asyncIterator]();
  expect(await iterator.next()).toMatchObject({ done: true });

  await createTransaction(5);
  await createTransaction(10);
  await createTransaction(15);

  let lastTransaction: CrudTransaction | null = null;
  let batch: CrudEntry[] = [];

  // Take the first two transactions via the async generator.
  for await (const transaction of database.getCrudTransactions()) {
    batch.push(...transaction.crud);
    lastTransaction = transaction;

    if (batch.length > 10) {
      break;
    }
  }

  expect(batch).toHaveLength(15);
  await lastTransaction!.complete();

  const remainingTransaction = await database.getNextCrudTransaction();
  expect(remainingTransaction?.crud).toHaveLength(15);
});

// This is not a SemVer check, but is basic enough to skip this test on older versions of Node.js
tempDirectoryTest.skipIf(process.versions.node < '22.5.0')(
  'should not present database is locked errors on startup',
  async ({ tmpdir }) => {
    for (let i = 0; i < 10; i++) {
      const database = new PowerSyncDatabase({
        schema: AppSchema,
        database: {
          dbFilename: `${randomUUID()}.sqlite`,
          dbLocation: tmpdir,
          implementation: {
            type: 'node:sqlite'
          }
        }
      });

      // This should not throw
      await database.waitForReady();
      await database.close();
    }
  }
);

databaseTest('clear raw tables', async ({ database }) => {
  await database.init();
  const schema = new Schema({});
  schema.withRawTables({
    users: {
      schema: {
        tableName: 'lists'
      },
      clear: 'DELETE FROM lists'
    }
  });
  await database.updateSchema(schema);
  await database.execute('CREATE TABLE lists (id TEXT NOT NULL PRIMARY KEY, name TEXT)');
  await database.execute('INSERT INTO lists (id, name) VALUES (uuid(), ?)', ['list']);

  expect(await database.getAll('SELECT * FROM lists')).toHaveLength(1);
  await database.disconnectAndClear();
  expect(await database.getAll('SELECT * FROM lists')).toHaveLength(0);
});

databaseTest('soft clear', async ({ database }) => {
  await database.init();
  await database.execute('INSERT INTO lists (id, name) VALUES (uuid(), ?)', ['list']);
  await database.execute('INSERT INTO ps_buckets (name, last_applied_op) VALUES (?, ?)', ['bkt', 10]);

  // Doing a soft-clear should delete data but keep the bucket around.
  await database.disconnectAndClear({ soft: true });
  expect(await database.get('SELECT name FROM ps_buckets')).toStrictEqual({ name: 'bkt' });

  // Doing a default clear also deletes buckets.
  await database.disconnectAndClear();
  expect(await database.getAll('SELECT name FROM ps_buckets')).toStrictEqual([]);
});

databaseTest('clears local-only tables unless clearLocal is false', async ({ database }) => {
  await database.updateSchema(new Schema({ drafts: new Table({ name: column.text }, { localOnly: true }) }));
  const addDraft = () => database.execute('INSERT INTO drafts (id, name) VALUES (uuid(), ?)', ['draft']);

  for (const options of [undefined, {}, { soft: true }, { soft: false }]) {
    await addDraft();
    await database.disconnectAndClear(options);
    expect(await database.getAll('SELECT * FROM drafts'), JSON.stringify(options)).toHaveLength(0);
  }

  await addDraft();
  await database.disconnectAndClear({ clearLocal: false, soft: true });
  expect(await database.getAll('SELECT * FROM drafts')).toHaveLength(1);
});

databaseTest('rolls back failing transactions', async ({ database }) => {
  // Regression test for https://github.com/powersync-ja/powersync-js/issues/1176.
  await database.writeLock((tx) => tx.execute('PRAGMA foreign_keys = ON'));
  await database.execute('CREATE TABLE parent (id TEXT PRIMARY KEY)');
  await database.execute('CREATE TABLE child (id TEXT REFERENCES parent(id) DEFERRABLE INITIALLY DEFERRED)');

  await expect(() =>
    database.writeTransaction((tx) => tx.execute("INSERT INTO child VALUES ('missing')"))
  ).rejects.toThrow();

  // Transaction should have been rolled back, so the row should not exist.
  expect(await database.writeLock((tx) => tx.getAll('SELECT * FROM child'))).toHaveLength(0);

  // We should still be able to issue transactions.
  await database.writeTransaction((tx) => tx.execute('SELECT 1'));
});

describe('onChangeWithAsyncGenerator', () => {
  databaseTest('receives change events', async ({ database }) => {
    const changes: WatchOnChangeEvent[] = [];
    const abort = new AbortController();

    const iterating = (async () => {
      for await (const event of database.onChangeWithAsyncGenerator({
        tables: ['todos'],
        throttleMs: 0,
        signal: abort.signal
      })) {
        changes.push(event);
      }
    })();

    await database.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['first']);
    await expect.poll(() => changes).toHaveLength(1);
    expect(changes[0].changedTables).toContain('ps_data__todos');

    await database.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['second']);
    await expect.poll(() => changes).toHaveLength(2);

    abort.abort();
    await iterating;
  });

  databaseTest('clears listeners after break', async ({ database }) => {
    await database.init();
    expect((database.database as any).listeners).toHaveLength(1);

    const first = (async () => {
      for await (const event of database.onChangeWithAsyncGenerator({ tables: ['todos'], throttleMs: 0 })) {
        return event;
      }

      throw new Error('Expected event');
    })();

    // Added listener for onChange
    expect((database.database as any).listeners).toHaveLength(2);
    await database.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['first']);
    await first;

    // Removed listener after aborting.
    await Promise.resolve();
    expect((database.database as any).listeners).toHaveLength(1);
  });
});

describe('watchWithAsyncGenerator', () => {
  databaseTest('yields initial result and updates', async ({ database }) => {
    const results: QueryResult[] = [];
    const abort = new AbortController();

    const iterating = (async () => {
      for await (const result of database.watchWithAsyncGenerator('SELECT * FROM todos', [], {
        throttleMs: 0,
        signal: abort.signal
      })) {
        results.push(result);
      }
    })();

    await expect.poll(() => results).toHaveLength(1);
    expect(results[0].rows?.length).toBe(0);

    await database.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['first']);
    await expect.poll(() => results).toHaveLength(2);
    expect(results[1].rows?.length).toBe(1);

    abort.abort();
    await iterating;
  });

  databaseTest('stops delivering results after break', async ({ database }) => {
    await database.init();
    expect((database.database as any).listeners).toHaveLength(1);

    const event = (async () => {
      let isFirst = true;

      for await (const event of database.watchWithAsyncGenerator('SELECT * FROM todos', [], { throttleMs: 0 })) {
        if (isFirst) {
          isFirst = false;
          continue;
        }

        return event;
      }

      throw new Error('Expected two events');
    })();

    // Added listener for onChange
    await expect.poll(() => (database.database as any).listeners).toHaveLength(2);
    await database.execute('INSERT INTO todos (id, content) VALUES (uuid(), ?)', ['first']);
    await event;

    // Removed listener after returning.
    await Promise.resolve();
    expect((database.database as any).listeners).toHaveLength(1);
  });
});

databaseTest('execute batch', async ({ database }) => {
  await database.execute('CREATE TABLE users (id TEXT NOT NULL PRIMARY KEY, name TEXT)');

  await database.executeBatch('INSERT INTO users (id, name) VALUES (uuid(), ?)', [['a'], ['b'], ['c']]);
  expect(await database.getAll('SELECT * FROM users')).toHaveLength(3);
});

databaseTest('read transaction', async ({ database }) => {
  await database.execute('INSERT INTO lists (id, name) VALUES (uuid(), ?)', ['before tx']);

  let completeHasRead: () => void, completeDidWrite: () => void;
  const hasReadTx = new Promise<void>((resolve) => (completeHasRead = resolve));
  const didWrite = new Promise<void>((resolve) => (completeDidWrite = resolve));

  const listsInReadTx = database.readTransaction(async (tx) => {
    completeHasRead();
    await didWrite;

    // Because this transaction was started before the write, we shouldn't see it in here.
    return await tx.getAll<{ name: string }>('SELECT name FROM lists');
  });

  await hasReadTx;
  await database.execute('INSERT INTO lists (id, name) VALUES (uuid(), ?)', ['after tx']);
  completeDidWrite!();

  expect(await listsInReadTx).toEqual([{ name: 'before tx' }]);
});
