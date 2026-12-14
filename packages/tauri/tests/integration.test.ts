import { vi, test as baseTest, expect, onTestFinished } from 'vitest';
import { column, Schema, Table } from '@powersync/common';
import { PowerSyncTauriDatabase, TauriPowerSyncOpenOptions } from '../guest-js/database';
import { registerSyncProvider } from '../guest-js/sync/provider';

async function installTauriInTestFrameHack() {
  // Tauri injects these getters on the top-level window so that it can communicate with Rust.
  // vitest runs this in an iframe though, so we forward definitions.
  const root = window.top as any;
  const current = window as any;

  await vi.waitFor(async () => {
    expect(root.__TAURI_INTERNALS__).toBeDefined();
    expect(root.__TAURI_EVENT_PLUGIN_INTERNALS__).toBeDefined();
  });

  current.__TAURI_INTERNALS__ = root.__TAURI_INTERNALS__;
  current.__TAURI_EVENT_PLUGIN_INTERNALS__ = root.__TAURI_EVENT_PLUGIN_INTERNALS__;

  // When binary responses are used, Tauri injects top-level code matching against
  // ArrayBuffers. Ensure this iframe realm uses the same class for compatibility. We
  // don't currently use binary responses in the PowerSync plugin, but it serves as an
  // example for general integration tests with Tauri.
  current.ArrayBuffer = root.ArrayBuffer;
}

const schema = new Schema({
  users: new Table({
    name: column.text
  })
});

const test = baseTest.extend('tauriHack', { auto: true }, async () => {
  await installTauriInTestFrameHack();
});

function openDatabase(options: Partial<TauriPowerSyncOpenOptions>) {
  const db = new PowerSyncTauriDatabase({
    database: {
      dbFilename: ':memory:'
    },
    schema: new Schema([]),
    ...options
  });
  onTestFinished(() => db.close());
  return db;
}

test('stream subscriptions', async () => {
  const db = openDatabase({ schema });
  await db.init();
  expect(db.currentStatus.syncStreams).toHaveLength(0);

  const subscription = await db.syncStream('foo').subscribe();
  await vi.waitFor(() => {
    expect(db.currentStatus.syncStreams).toHaveLength(1);
  });
});

test('reports priority sync status', async () => {
  const db = openDatabase({ schema });
  await db.init();
  expect(db.currentStatus.hasSynced).toBe(false);

  // Pretend that a full sync has completed before. The core extension stores this in ps_sync_state,
  // with timestamps in microseconds since the epoch.
  const lastSyncedAt = new Date('2026-01-01T00:00:00Z');
  await db.execute('INSERT INTO ps_sync_state (priority, last_synced_at) VALUES (?, ?)', [
    2147483647,
    lastSyncedAt.getTime() * 1000
  ]);

  // While offline, subscribing to a stream makes the SDK reload the sync status from the database.
  await db.syncStream('foo').subscribe();
  await db.waitForFirstSync();
  expect(db.currentStatus.lastSyncedAt).toStrictEqual(lastSyncedAt);
});

test('watch smoke test', async () => {
  const db = openDatabase({ schema });
  const fn = vi.fn();
  const disposeWatch = db.onChangeWithCallback(
    {
      onChange: () => {
        fn();
      }
    },
    { tables: ['users'], throttleMs: 0 }
  );

  await db.execute('INSERT INTO users (id, name) VALUES (uuid(), ?)', ['first']);
  await expect.poll(() => fn).toHaveBeenCalledOnce();

  await db.writeTransaction(async (tx) => {
    await tx.execute('INSERT INTO users (id, name) VALUES (uuid(), ?)', ['second']);
  });
  await expect.poll(() => fn).toHaveBeenCalledTimes(2);

  await db.writeTransaction(async (tx) => {
    await tx.execute('DELETE FROM users;');
    await tx.rollback();
  });
  await expect.poll(() => fn).toHaveBeenCalledTimes(2);

  disposeWatch();
  await db.execute('INSERT INTO users (id, name) VALUES (uuid(), ?)', ['fourth']);
  await expect.poll(() => fn).toHaveBeenCalledTimes(2);
});

test('can close instances', async () => {
  const first = openDatabase({ schema });
  await first.execute('INSERT INTO users (id, name) VALUES (uuid(), ?)', ['First user']);
  expect(await first.getAll('SELECT * FROM users')).toHaveLength(1);
  await first.close();

  // Because we're using in-memory databases, the second instance should open a fresh
  // database.
  const second = openDatabase({ schema });
  expect(await second.getAll('SELECT * FROM users')).toHaveLength(0);
});

test('can bind integers', async () => {
  const db = openDatabase({ schema });
  await db.init();

  await db.execute('INSERT INTO users (id, name) VALUES (uuid(), ?)', ['first']);
  await db.execute('INSERT INTO users (id, name) VALUES (uuid(), ?)', ['second']);

  const { name } = await db.get<{ name: string }>('SELECT name FROM users ORDER BY name LIMIT ?', [1]);
  expect(name).toStrictEqual('first');

  const row = await db.get<{ a: string; b: string }>('SELECT typeof(?) as a, typeof(?) as b', [123, 1.23]);
  expect(row).toStrictEqual({ a: 'integer', b: 'real' });
});

test('can bind booleans', async () => {
  const db = openDatabase({ schema });
  await db.init();

  const row = await db.get<{ a: string; b: number; c: number }>('SELECT typeof(?) as a, ? as b, ? as c', [
    true,
    true,
    false
  ]);
  expect(row).toStrictEqual({ a: 'integer', b: 1, c: 0 });
});

async function insertUser(db: PowerSyncTauriDatabase, name = 'user') {
  await db.execute('INSERT INTO users (id, name) VALUES (uuid(), ?)', [name]);
}

async function pendingCrudEntries(db: PowerSyncTauriDatabase) {
  return (await db.getAll('SELECT * FROM ps_crud')).length;
}

function connectorCount(db: PowerSyncTauriDatabase): number {
  return (db as any).syncThread.connectors.size;
}

/**
 * Removes the instance from the Rust thread table without closing it, which is what happens when the webview it
 * lives in is reloaded or closed.
 */
async function simulateWindowGoingAway(db: PowerSyncTauriDatabase) {
  await (db as any).syncThread.close(false);
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Waits a bit and asserts that the function hasn't been called again, i.e. that the database is no longer syncing.
 */
async function expectNoFurtherCalls(fn: ReturnType<typeof vi.fn>) {
  const calls = fn.mock.calls.length;
  await delay(300);
  expect(fn).toHaveBeenCalledTimes(calls);
}

test('connect with upload function from provider', async () => {
  const uploaded: string[] = [];
  registerSyncProvider({
    uploadOnly: () => ({
      async upload({ database }) {
        const tx = await database.getNextCrudTransaction();
        if (tx) {
          uploaded.push(...tx.crud.map((e) => e.opData!['name']));
          await tx.complete();
        }
      }
    })
  });

  const db = openDatabase({ schema });
  await db.init();
  await db.connect({ factory: 'uploadOnly' });

  await insertUser(db, 'first');
  await vi.waitFor(async () => {
    expect(uploaded).toStrictEqual(['first']);
    expect(await pendingCrudEntries(db)).toBe(0);
  });

  await db.disconnect();
  expect(connectorCount(db)).toBe(0);
});

test('connect with pinned upload function', async () => {
  const upload = vi.fn(async ({ database }) => {
    const tx = await database.getNextCrudTransaction();
    await tx?.complete();
  });

  const db = openDatabase({ schema });
  await insertUser(db);
  await db.connect({ upload });

  await vi.waitFor(async () => {
    expect(upload).toHaveBeenCalled();
    expect(await pendingCrudEntries(db)).toBe(0);
  });
});

test('rejects unsupported connect calls', async () => {
  const db = openDatabase({ schema });
  await db.init();

  await expect(db.connect({ fetchCredentials: async () => null, uploadData: async () => {} } as any)).rejects.toThrow(
    /PowerSyncBackendConnector/
  );
  await expect(db.connect({ upload: async () => {}, params: { a: 1 } })).rejects.toThrow(/params/);
  await expect(db.connect({ factory: 'does-not-exist' })).rejects.toThrow(/No sync factory/);
  await expect(db.connect({ authenticator: { resolveCredentials: async () => 'token' } } as any)).rejects.toThrow(
    /powerSyncEndpoint/
  );
  expect(connectorCount(db)).toBe(0);
});

test('resolves credentials through authenticator', async () => {
  const resolveCredentials = vi.fn(async () => 'token');
  registerSyncProvider({
    unreachable: () => ({
      // Nothing listens on this port, so connecting fails after resolving credentials.
      powerSyncEndpoint: 'http://127.0.0.1:1',
      authenticator: { resolveCredentials }
    })
  });

  const db = openDatabase({ schema });
  await db.connect({ factory: 'unreachable', retryDelayMs: 50 });

  await vi.waitFor(() => {
    expect(resolveCredentials).toHaveBeenCalled();
    expect(db.currentStatus.dataFlowStatus.downloadError).toBeDefined();
  });

  await db.disconnect();
  expect(connectorCount(db)).toBe(0);
  const callsAfterDisconnect = resolveCredentials.mock.calls.length;
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(resolveCredentials).toHaveBeenCalledTimes(callsAfterDisconnect);
});

test('fails over to other database instances', async () => {
  const calls: string[] = [];
  let first: PowerSyncTauriDatabase | undefined = undefined;

  registerSyncProvider({
    failover: ({ database: owner }) => ({
      async upload({ database }) {
        if (owner === first) {
          calls.push('first');
          // Simulate a context that goes away while uploading.
          await new Promise(() => {});
        }

        calls.push('second');
        const tx = await database.getNextCrudTransaction();
        await tx?.complete();
      }
    })
  });

  first = openDatabase({ schema });
  const second = openDatabase({ schema });
  await first.init();
  await second.init();

  await insertUser(first);
  await first.connect({ factory: 'failover' });
  await vi.waitFor(() => expect(calls).toStrictEqual(['first']));

  // Unregistering the sync thread is what happens on the Rust side when the webview is reloaded or closed.
  await simulateWindowGoingAway(first);
  await vi.waitFor(async () => {
    expect(calls).toStrictEqual(['first', 'second']);
    expect(await pendingCrudEntries(second)).toBe(0);
  });
  expect(connectorCount(second)).toBe(1);
});

test('connect replaces previous connection', async () => {
  const calls: string[] = [];
  let abortedPendingUpload = false;

  registerSyncProvider({
    replacedA: () => ({
      async upload({ abort }) {
        calls.push('a');
        await new Promise((resolve) => abort?.addEventListener('abort', resolve));
        abortedPendingUpload = true;
        throw abort?.reason;
      }
    }),
    replacedB: () => ({
      async upload({ database }) {
        calls.push('b');
        const tx = await database.getNextCrudTransaction();
        await tx?.complete();
      }
    })
  });

  const first = openDatabase({ schema });
  const second = openDatabase({ schema });
  await first.init();
  await second.init();

  await insertUser(first);
  await first.connect({ factory: 'replacedA' });
  await vi.waitFor(() => expect(calls).toStrictEqual(['a']));

  // Connecting from another instance replaces the connection, like it would on other platforms.
  await second.connect({ factory: 'replacedB' });
  await vi.waitFor(async () => {
    expect(calls).toStrictEqual(['a', 'b']);
    expect(await pendingCrudEntries(second)).toBe(0);
  });

  expect(abortedPendingUpload).toBe(true);
  expect(connectorCount(first)).toBe(0);
  expect(connectorCount(second)).toBe(1);
});

test('closing an instance keeps other instances connected', async () => {
  const resolveCredentials = vi.fn(async () => 'token');
  registerSyncProvider({
    closing: () => ({ powerSyncEndpoint: 'http://127.0.0.1:1', authenticator: { resolveCredentials } })
  });

  const first = openDatabase({ schema });
  const second = openDatabase({ schema });
  await first.init();
  await second.init();

  await first.connect({ factory: 'closing', retryDelayMs: 50 });
  await vi.waitFor(() => expect(resolveCredentials).toHaveBeenCalled());

  // Sync continues, now using a connector created for the second instance.
  await first.close();
  const callsAfterClose = resolveCredentials.mock.calls.length;
  await vi.waitFor(() => expect(resolveCredentials.mock.calls.length).toBeGreaterThan(callsAfterClose));
  expect(connectorCount(second)).toBe(1);

  // Closing the last instance disconnects.
  await second.close();
  await expectNoFurtherCalls(resolveCredentials);
});

test('close with disconnect: true disconnects all instances', async () => {
  const resolveCredentials = vi.fn(async () => 'token');
  registerSyncProvider({
    closingAll: () => ({ powerSyncEndpoint: 'http://127.0.0.1:1', authenticator: { resolveCredentials } })
  });

  const first = openDatabase({ schema });
  const second = openDatabase({ schema });
  await first.init();
  await second.init();

  await first.connect({ factory: 'closingAll', retryDelayMs: 50 });
  await vi.waitFor(() => expect(resolveCredentials).toHaveBeenCalled());

  await first.close({ disconnect: true });
  await vi.waitFor(() => expect(second.currentStatus.connecting).toBe(false));
  expect(connectorCount(second)).toBe(0);
  await expectNoFurtherCalls(resolveCredentials);
});

test('window-local connection disconnects when its window goes away', async () => {
  const resolveCredentials = vi.fn(async () => 'token');

  const first = openDatabase({ schema });
  const second = openDatabase({ schema });
  await first.init();
  await second.init();

  await first.connect({
    powerSyncEndpoint: 'http://127.0.0.1:1',
    authenticator: { resolveCredentials },
    retryDelayMs: 50
  });
  await vi.waitFor(() => expect(resolveCredentials).toHaveBeenCalled());

  // The second instance can't create this connector, so the database disconnects instead of waiting.
  await simulateWindowGoingAway(first);
  await vi.waitFor(() => {
    expect(second.currentStatus.connecting).toBe(false);
    expect(second.currentStatus.connected).toBe(false);
  });
  expect(connectorCount(second)).toBe(0);
  await expectNoFurtherCalls(resolveCredentials);
});
