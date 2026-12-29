import { expect, describe } from 'vitest';
import { column, Schema, Table } from '@powersync/common';
import { targetCheckpointRequestId } from '@powersync/shared-internals';
import { databaseTest } from './utils.js';
import { PowerSyncDatabase } from '../lib/index.js';
import type { RawTable } from '../../common/src/db/schema/RawTable.js';
import { MAX_OP_ID } from '../../shared-internals/src/constants.js';

databaseTest('getUploadQueueStats includes the size of pending changes', async ({ database }) => {
  await database.init();
  let stats = await database.getUploadQueueStats(true);
  expect(stats.count).toBe(0);
  expect(stats.size).toBe(0);

  await database.execute('INSERT INTO lists (id, name) VALUES (uuid(), ?)', ['x'.repeat(1000)]);
  await database.execute('DELETE FROM lists');

  stats = await database.getUploadQueueStats(true);
  expect(stats.count).toBe(2);
  expect(stats.size).toBeGreaterThan(1000);
});

databaseTest('include metadata', async ({ database }) => {
  await database.init();
  const schema = new Schema({
    lists: new Table(
      {
        name: column.text
      },
      { trackMetadata: true }
    )
  });
  await database.updateSchema(schema);
  await database.execute('INSERT INTO lists (id, name, _metadata) VALUES (uuid(), ?, ?);', ['entry', 'so meta']);

  const batch = await database.getNextCrudTransaction();
  expect(batch?.crud[0].metadata).toBe('so meta');
  expect(JSON.stringify(batch?.crud[0])).toContain('"metadata":"so meta"');
});

databaseTest('include old values', async ({ database }) => {
  await database.init();
  const schema = new Schema({
    lists: new Table(
      {
        name: column.text
      },
      { trackPrevious: true }
    )
  });
  await database.updateSchema(schema);
  await database.execute('INSERT INTO lists (id, name) VALUES (?, ?);', [
    'a185b7e1-dffa-4a9a-888c-15c0f0cac4b3',
    'entry'
  ]);
  await database.execute('DELETE FROM ps_crud;');
  await database.execute('UPDATE lists SET name = ?', ['new name']);

  const batch = await database.getNextCrudTransaction();
  expect(batch?.crud[0].previousValues).toStrictEqual({ name: 'entry' });
  expect(JSON.stringify(batch?.crud[0])).toBe(
    '{"op_id":2,"op":"PATCH","type":"lists","id":"a185b7e1-dffa-4a9a-888c-15c0f0cac4b3","tx_id":2,"data":{"name":"new name"},"old":{"name":"entry"}}'
  );
});

databaseTest('include old values with column filter', async ({ database }) => {
  await database.init();
  const schema = new Schema({
    lists: new Table(
      {
        name: column.text,
        content: column.text
      },
      { trackPrevious: { columns: ['name'] } }
    )
  });
  await database.updateSchema(schema);
  await database.execute('INSERT INTO lists (id, name, content) VALUES (uuid(), ?, ?);', ['name', 'content']);
  await database.execute('DELETE FROM ps_crud;');
  await database.execute('UPDATE lists SET name = ?, content = ?', ['new name', 'new content']);

  const batch = await database.getNextCrudTransaction();
  expect(batch?.crud[0].previousValues).toStrictEqual({ name: 'name' });
});

databaseTest('include old values when changed', async ({ database }) => {
  await database.init();
  const schema = new Schema({
    lists: new Table(
      {
        name: column.text,
        content: column.text
      },
      { trackPrevious: { onlyWhenChanged: true } }
    )
  });
  await database.updateSchema(schema);
  await database.execute('INSERT INTO lists (id, name, content) VALUES (uuid(), ?, ?);', ['name', 'content']);
  await database.execute('DELETE FROM ps_crud;');
  await database.execute('UPDATE lists SET name = ?', ['new name']);

  const batch = await database.getNextCrudTransaction();
  expect(batch?.crud[0].previousValues).toStrictEqual({ name: 'name' });
});

databaseTest('ignore empty update', async ({ database }) => {
  await database.init();
  const schema = new Schema({
    lists: new Table(
      {
        name: column.text
      },
      { ignoreEmptyUpdates: true }
    )
  });
  await database.updateSchema(schema);
  await database.execute('INSERT INTO lists (id, name) VALUES (uuid(), ?);', ['name']);
  await database.execute('DELETE FROM ps_crud;');
  await database.execute('UPDATE lists SET name = ?', ['name']);

  const batch = await database.getNextCrudTransaction();
  expect(batch).toBeNull();
});

describe('complete with write checkpoint', () => {
  function targetCheckpoint(database: PowerSyncDatabase) {
    return database.readTransaction((tx) => targetCheckpointRequestId(tx));
  }

  databaseTest('sets target once queue is empty', async ({ database }) => {
    await database.execute('INSERT INTO lists (id, name) VALUES (uuid(), ?)', ['entry']);

    const tx = (await database.getNextCrudTransaction())!;
    await tx.complete('5');

    expect(await targetCheckpoint(database)).toBe('5');
  });

  databaseTest('keeps pending target while queue has entries', async ({ database }) => {
    await database.execute('INSERT INTO lists (id, name) VALUES (uuid(), ?)', ['first']);
    await database.execute('INSERT INTO lists (id, name) VALUES (uuid(), ?)', ['second']);

    const tx = (await database.getNextCrudTransaction())!;
    await tx.complete('5');

    expect(await targetCheckpoint(database)).toBe(MAX_OP_ID);
  });
});

describe('raw table', () => {
  async function createTrigger(db: PowerSyncDatabase, table: RawTable, write: string) {
    await db.execute('SELECT powersync_create_raw_table_crud_trigger(?, ?, ?)', [
      JSON.stringify(Schema.rawTableToJson(table)),
      `users_${write}`,
      write
    ]);
  }

  databaseTest('inferred crud trigger', async ({ database }) => {
    const table: RawTable = { name: 'users', schema: {} };
    await database.execute('CREATE TABLE users (id TEXT, name TEXT);');
    await createTrigger(database, table, 'INSERT');

    await database.execute('INSERT INTO users (id, name) VALUES (?, ?);', ['id', 'user']);
    const tx = await database.getNextCrudTransaction()!!;
    expect(tx.crud).toHaveLength(1);
    const write = tx.crud[0];
    expect(write.op).toStrictEqual('PUT');
    expect(write.table).toStrictEqual('users');
    expect(write.id).toStrictEqual('id');
    expect(write.opData).toStrictEqual({
      name: 'user'
    });
  });

  databaseTest('with options', async ({ database }) => {
    const table: RawTable = {
      name: 'custom_sync_name',
      schema: {
        tableName: 'users',
        syncedColumns: ['name'],
        ignoreEmptyUpdates: true,
        trackPrevious: true
      }
    };
    await database.execute('CREATE TABLE users (id TEXT, name TEXT, local TEXT);');
    await database.execute('INSERT INTO users (id, name, local) VALUES (?, ?, ?);', ['id', 'name', 'local']);
    await createTrigger(database, table, 'UPDATE');

    await database.execute('UPDATE users SET name = ?, local = ?;', ['updated_name', 'updated_local']);
    // This should not generate a CRUD entry because the only synced column is not affected.
    await database.execute('UPDATE users SET name = ?, local = ?;', ['name', 'updated_local_2']);

    const tx = await database.getNextCrudTransaction()!!;
    expect(tx.crud).toHaveLength(1);
    const write = tx.crud[0];
    expect(write.op).toStrictEqual('PATCH');
    expect(write.table).toStrictEqual('custom_sync_name');
    expect(write.id).toStrictEqual('id');
    expect(write.opData).toStrictEqual({ name: 'updated_name' });
    expect(write.previousValues).toStrictEqual({
      name: 'name'
    });
  });
});
