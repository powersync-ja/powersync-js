import {
  BasePowerSyncDatabaseOptions,
  DBAdapter,
  DownloadOptions,
  LogLevels,
  PowerSyncBackendConnector,
  PowerSyncCloseOptions,
  SQLOpenOptions,
  SyncOptions,
  SyncStream,
  SyncStreamConnectionMethod,
  SyncStreamSubscribeOptions,
  SyncStreamSubscription,
  UploadOptions
} from '@powersync/common';
import { LateHandle, RustDatabaseAdapter } from './pool';
import { CreatedDatabase, powersyncCommand, RustConnectOptions } from './command';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import { join } from '@tauri-apps/api/path';
import {
  BasePowerSyncDatabase,
  BucketStorageAdapter,
  SqliteBucketStorage,
  StreamingSyncImplementation,
  SyncStatusJson,
  SyncStatusSnapshot
} from '@powersync/shared-internals';
import { BACKEND_CONNECTOR_UNSUPPORTED, SyncThread } from './sync/thread';
import { PINNED_FACTORY_PREFIX, SyncConnectorOptions, syncFactoryRegistry } from './sync/provider';

export interface TauriPowerSyncOpenOptions extends BasePowerSyncDatabaseOptions {
  database: TauriSQLOpenOptions;
}

export interface TauriSQLOpenOptions extends SQLOpenOptions {
  /**
   * For Tauri databases, use {@link dbLocationAsync} instead.
   */
  dbLocation?: never;

  /**
   * A promise that resolves to the directory in which the PowerSync database should be stored.
   */
  dbLocationAsync?: () => Promise<string>;
}

/**
 * Options for connecting a {@link PowerSyncTauriDatabase} with a connector created by a named
 * {@link SyncFactory}, registered with {@link registerSyncProvider}.
 *
 * @public
 */
export interface TauriFactoryConnectOptions extends SyncOptions {
  /**
   * The name of the {@link SyncFactory} creating connectors for this database.
   *
   * The factory must be registered in every window that should be able to take over sync when the window having
   * called `connect()` is closed or reloaded.
   */
  factory: string;
}

/**
 * Sync options that the Rust sync client does not support. Passing them to `connect()` throws instead of ignoring them.
 */
const UNSUPPORTED_SYNC_OPTIONS = [
  'params',
  'appMetadata',
  'fetchStrategy',
  'crudUploadThrottleMs',
  'connectTimeoutMs',
  'diagnostics'
] as const;

let didWarnAboutPinnedConnector = false;

/**
 * A PowerSync database backed by a Rust-owned structure for Tauri apps.
 */
export class PowerSyncTauriDatabase extends BasePowerSyncDatabase<TauriPowerSyncOpenOptions> {
  declare private handle: LateHandle;
  private didInitializeSchema = false;
  private tableUpdateListener?: UnlistenFn;
  private syncStatusListener?: UnlistenFn;
  private syncThread?: SyncThread;
  private crudStorage?: SqliteBucketStorage;

  constructor(options: TauriPowerSyncOpenOptions) {
    super(options);
  }

  private async resolvePath(): Promise<string> {
    const options = this.options.database as TauriSQLOpenOptions;
    if (options.dbLocationAsync) {
      return await join(await options.dbLocationAsync(), options.dbFilename);
    } else {
      return options.dbFilename;
    }
  }

  /**
   * The id of the wrapped Rust database instance.
   *
   * This can be used together with custom Rust code to share a PowerSync database between JavaScript and
   * Rust.
   */
  get rustHandle(): number {
    return this.handle.handle;
  }

  protected override openDBAdapter(): DBAdapter {
    this.handle = { handle: -1 };
    return new RustDatabaseAdapter('uninitialized', this.handle);
  }

  protected generateSyncStreamImplementation(): StreamingSyncImplementation {
    throw new Error('Should not be called, sync is implemented in Rust.');
  }

  /**
   * Not supported on Tauri: Use an authenticator and an upload function instead of a backend connector.
   */
  connect(connector: PowerSyncBackendConnector, options?: SyncOptions): Promise<void>;
  /**
   * Connects this database with an authenticator and/or upload function.
   *
   * These are only available in the current window, so syncing stops making progress (until `connect()` is called
   * again) when this window is closed or reloaded. To keep syncing when windows go away, register a
   * {@link SyncFactory} in every window and connect with `connect({ factory: name })` instead.
   */
  connect(options: SyncOptions & (DownloadOptions | UploadOptions)): Promise<void>;
  /**
   * Connects this database with connectors created by the {@link SyncFactory} registered under `options.factory`.
   *
   * The sync client runs in Rust and invokes connector callbacks in one of the windows that have this database open
   * and the factory registered. When that window is closed or reloaded, it continues in another window.
   *
   * Like on other platforms, calling `connect()` again (from any window) replaces the current connection.
   */
  connect(options: TauriFactoryConnectOptions): Promise<void>;

  async connect(
    connectorOrOptions:
      | PowerSyncBackendConnector
      | (SyncOptions & (DownloadOptions | UploadOptions))
      | TauriFactoryConnectOptions,
    legacyOptions?: SyncOptions
  ): Promise<void> {
    if (connectorOrOptions == null || typeof connectorOrOptions !== 'object') {
      throw new Error('connect() requires an options object.');
    }
    if ('fetchCredentials' in connectorOrOptions || legacyOptions !== undefined) {
      throw new Error(BACKEND_CONNECTOR_UNSUPPORTED);
    }

    const options: SyncOptions = connectorOrOptions;
    const rustOptions = toRustConnectOptions(options);
    await this.waitForReady();
    const thread = this.syncThread!;

    const connection = randomId();
    let factory: string;
    let pinned: boolean;
    let connectorOptions: SyncConnectorOptions;

    if ('factory' in connectorOrOptions && connectorOrOptions.factory != null) {
      factory = connectorOrOptions.factory;
      pinned = false;

      const createConnector = syncFactoryRegistry().factories[factory];
      if (createConnector == null) {
        throw new Error(
          `No sync factory named '${factory}' has been registered. Use registerSyncProvider() to register it.`
        );
      }
      connectorOptions = await createConnector({ database: this });
    } else {
      factory = PINNED_FACTORY_PREFIX + connection;
      pinned = true;
      connectorOptions = connectorOrOptions as SyncConnectorOptions;

      if (!didWarnAboutPinnedConnector) {
        didWarnAboutPinnedConnector = true;
        this.logger.log({
          level: LogLevels.warn,
          message:
            'connect() was called with an authenticator or upload function, which only exist in this window. ' +
            'Sync will pause when this window is closed or reloaded. Use registerSyncProvider() and ' +
            'connect({ factory }) to continue syncing in other windows.'
        });
      }
    }

    const shape = thread.createConnector(connection, connectorOptions);
    try {
      await powersyncCommand({
        Connect: {
          database: this.rustHandle,
          thread: thread.id,
          connection,
          factory,
          pinned,
          shape,
          options: rustOptions
        }
      });
    } catch (e) {
      thread.disposeConnector(connection);
      throw e;
    }
  }

  async disconnect(): Promise<void> {
    await powersyncCommand({ Disconnect: this.handle.handle });
  }

  protected generateBucketStorageAdapter(): BucketStorageAdapter {
    // Sync is implemented in Rust, but completing CRUD transactions in upload functions uses the storage adapter.
    const crudStorage = () => (this.crudStorage ??= new SqliteBucketStorage(this.database, this.logger));

    return new Proxy<Partial<BucketStorageAdapter>>(
      {
        handleCrudCheckpoint: (lastClientId, writeCheckpoint) =>
          crudStorage().handleCrudCheckpoint(lastClientId, writeCheckpoint),
        getClientId: () => crudStorage().getClientId()
      },
      {
        get(target, symbol) {
          if (symbol in target) {
            return (...args: any[]) => (target as any)[symbol](...args);
          }

          return () => Promise.reject(new Error(`Stub bucket storage adapter, sync is not implemented in JavaScript.`));
        }
      }
    ) as BucketStorageAdapter;
  }

  async updateSchema(): Promise<void> {
    if (!this.didInitializeSchema) {
      this.didInitializeSchema = true;
      // No need to do anything, the initial schema is also initialized from Rust.
      return;
    }

    // To support this, we need to support reloading schemas. Also, we need to forward the serialized schema to the
    // native database instance so that raw tables are passed to the sync client correctly. This is not just a matter of
    // calling powersync_replace_schema.
    throw new Error('updateSchema() is not yet supported on the PowerSync Tauri SDK.');
  }

  syncStream(name: string, params?: Record<string, any>): SyncStream {
    const database = this;
    const parameters = params ?? null;

    return {
      name,
      parameters,
      async subscribe(options?: SyncStreamSubscribeOptions): Promise<SyncStreamSubscription> {
        await database.init();
        const result = await powersyncCommand({
          SubscribeToStream: {
            database: database.rustHandle,
            name,
            parameters,
            priority: options?.priority,
            ttl: options?.ttl
          }
        });
        const subscriptionHandle = (result as any).CreatedHandle as number;

        return {
          name,
          parameters,
          async waitForFirstSync(abort) {
            await database.waitForStatus((status) => status.forStream(this)?.subscription.hasSynced, abort);
          },
          async unsubscribe() {
            await powersyncCommand({ CloseHandle: subscriptionHandle });
          }
        } satisfies SyncStreamSubscription;
      },
      async unsubscribeAll(): Promise<void> {
        await powersyncCommand({ UnsubscribeAll: { database: database.rustHandle, name, parameters } });
      }
    };
  }

  private updateSyncStatusFromRust({ core, dataFlow }: SyncStatusJson) {
    const updatedStatus = new SyncStatusSnapshot(core, dataFlow);
    this.currentStatus = updatedStatus;
    this.iterateListeners((l) => l.statusChanged?.(this.currentStatus));
  }

  protected async resolveOfflineSyncStatus(): Promise<void> {
    const result = await powersyncCommand({ GetSyncStatus: this.rustHandle });
    const status = (result as any).SyncStatus as SyncStatusJson;

    this.updateSyncStatusFromRust(status);
  }

  async _initialize(): Promise<void> {
    const path = await this.resolvePath();
    const result = await powersyncCommand({
      OpenDatabase: {
        name: path,
        schema: this.schema.toJSON()
      }
    });

    const { handle, event_key } = (result as any).CreatedDatabase as CreatedDatabase;
    this.tableUpdateListener = await listen<string[]>(`table-updates:${event_key}`, (event) => {
      const adapter = this.database;
      if (adapter instanceof RustDatabaseAdapter) {
        adapter.iterateListeners((l) => l.tablesUpdated?.({ tables: event.payload }));
      }
    });
    this.syncStatusListener = await listen<SyncStatusJson>(`sync-status:${event_key}`, (event) => {
      this.updateSyncStatusFromRust(event.payload);
    });

    this.handle.handle = handle;
    if (this.database instanceof RustDatabaseAdapter) {
      this.database.name = path;
    }

    const syncThread = new SyncThread(this);
    await syncThread.register(handle);
    this.syncThread = syncThread;
  }

  /**
   * Closes this database instance.
   *
   * Tauri windows opening the same database share it, along with its sync connection. By default, closing an instance
   * only disconnects the database if no other window has it open. Pass `{ disconnect: true }` to disconnect it for all
   * windows, or `{ disconnect: false }` to keep it connected even if this is the last instance.
   */
  async close(options?: PowerSyncCloseOptions): Promise<void> {
    await this.waitForReady();
    if (this.closed) {
      return;
    }

    if (options?.disconnect === true) {
      // Disconnect before unregistering this instance, which would otherwise move connector callbacks to other
      // instances first.
      await this.disconnect();
    }

    this.tableUpdateListener?.();
    this.syncStatusListener?.();
    await this.syncThread?.close(options?.disconnect === undefined);
    await this.crudStorage?.dispose();

    await super.close({ ...options, disconnect: false });
  }
}

function toRustConnectOptions(options: SyncOptions): RustConnectOptions {
  for (const key of UNSUPPORTED_SYNC_OPTIONS) {
    if (options[key] !== undefined) {
      throw new Error(`The ${key} option is not supported by the PowerSync Tauri SDK.`);
    }
  }
  if (options.connectionMethod !== undefined && options.connectionMethod !== SyncStreamConnectionMethod.HTTP) {
    throw new Error('The PowerSync Tauri SDK only supports the HTTP connection method.');
  }

  const result: RustConnectOptions = {
    retry_delay_ms: options.retryDelayMs,
    include_default_streams: options.includeDefaultStreams
  };

  const mode = options.checkpointMode;
  if (mode === 'legacy') {
    result.checkpoint_mode = { mode: 'legacy' };
  } else if (mode === 'requests') {
    result.checkpoint_mode = { mode: 'requests' };
  } else if (mode != null) {
    result.checkpoint_mode = { mode: 'requests', retry_delay_ms: mode.requests.retryDelay };
  }

  return result;
}

function randomId(): string {
  const crypto = globalThis.crypto;
  if (crypto?.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
