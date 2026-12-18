import { NativeModules } from 'react-native';
import { getDylibPath, open, type DB } from '@op-engineering/op-sqlite';
import { BatchedUpdateNotification, DBAdapter, DBLockOptions, QueryResult } from '@powersync/common';
import { timeoutSignal, Semaphore } from '@powersync/shared-internals';
import { Platform } from 'react-native';
import { OPSQLiteConnection } from './OPSQLiteConnection.js';
import { SqliteOptions } from './SqliteOptions.js';

/**
 * Adapter for React Native Quick SQLite
 */
export type OPSQLiteAdapterOptions = {
  name: string;
  dbLocation?: string;
  sqliteOptions?: SqliteOptions;
};

const READ_CONNECTIONS = 5;

export class OPSQLiteDBAdapter extends DBAdapter {
  name: string;

  protected initialized: Promise<void>;

  protected readConnections: Semaphore<OPSQLiteConnection> | null;
  protected writeConnection: Semaphore<OPSQLiteConnection> | null;

  private abortController: AbortController;

  constructor(protected options: OPSQLiteAdapterOptions) {
    super();
    this.name = this.options.name;

    this.readConnections = null;
    this.writeConnection = null;
    this.abortController = new AbortController();
    this.initialized = this.init();
  }

  protected async init() {
    const { lockTimeoutMs, journalMode, journalSizeLimit, synchronous, cacheSizeKb, temporaryStorage } =
      this.options.sqliteOptions!;
    const dbFilename = this.options.name;

    const underlyingWriteConnection = await this.openConnection(false, dbFilename);

    const baseStatements = [
      `PRAGMA busy_timeout = ${lockTimeoutMs}`,
      `PRAGMA cache_size = -${cacheSizeKb}`,
      `PRAGMA temp_store = ${temporaryStorage}`
    ];

    const writeConnectionStatements = [
      ...baseStatements,
      `PRAGMA journal_mode = ${journalMode}`,
      `PRAGMA journal_size_limit = ${journalSizeLimit}`,
      `PRAGMA synchronous = ${synchronous}`,
      // Changes should only occur in the write connection
      `SELECT powersync_update_hooks('install')`
    ];

    for (const statement of writeConnectionStatements) {
      for (let tries = 0; tries < 30; tries++) {
        try {
          await underlyingWriteConnection.execute(statement);
          break;
        } catch (e: any) {
          if (e instanceof Error && e.message.includes('database is locked') && tries < 29) {
            continue;
          } else {
            throw e;
          }
        }
      }
    }

    const underlyingReadConnections = await Promise.all(
      Array.from({ length: READ_CONNECTIONS }, async () => {
        const conn = await this.openConnection(true, dbFilename);
        for (const statement of baseStatements) {
          await conn.execute(statement);
        }
        return conn;
      })
    );

    this.writeConnection = new Semaphore([underlyingWriteConnection]);
    this.readConnections = new Semaphore(underlyingReadConnections);
  }

  protected async openConnection(readOnly: boolean, filenameOverride?: string): Promise<OPSQLiteConnection> {
    const dbFilename = filenameOverride ?? this.options.name;
    const DB: DB = this.openDatabase(dbFilename, readOnly, this.options.sqliteOptions?.encryptionKey ?? undefined);

    //Load extensions for all connections
    this.loadAdditionalExtensions(DB);
    this.loadPowerSyncExtension(DB);

    return new OPSQLiteConnection({
      baseDB: DB
    });
  }

  private openDatabase(dbFilename: string, readOnly: boolean, encryptionKey?: string): DB {
    const openOptions: Parameters<typeof open>[0] = {
      name: dbFilename,
      readOnly
    };

    const helper: NativePowerSyncHelper | undefined = NativeModules.NativePowerSyncHelper;

    if (this.options.dbLocation) {
      openOptions.location = this.options.dbLocation;
    } else if (helper) {
      // In older versions of the PowerSync React Native SDK, we used React Native Quick SQLite instead of OP-SQLite.
      // On Android, RQNS uses context.getFilesDir() instead of context.getDatabasePath() (which OP-SQLite uses as a
      // default). So, to ensure that databases opened with RNQS continue to work with OP-SQLite, we have a native
      // helper method that checks whether the database exists in the old path and would apply that as an explicit
      // location in that case.
      const defaultLocation = helper.resolveDefaultDatabaseLocation(dbFilename);
      if (defaultLocation) {
        openOptions.location = defaultLocation;
      }
    }

    // If the encryption key is undefined/null when using SQLCipher it will cause the open function to fail
    if (encryptionKey) {
      openOptions.encryptionKey = encryptionKey;
    }

    return open(openOptions);
  }

  private loadAdditionalExtensions(DB: DB) {
    if (this.options.sqliteOptions?.extensions && this.options.sqliteOptions.extensions.length > 0) {
      for (const extension of this.options.sqliteOptions.extensions) {
        DB.loadExtension(extension.path, extension.entryPoint);
      }
    }
  }

  private async loadPowerSyncExtension(DB: DB) {
    if (Platform.OS === 'ios') {
      const libPath = getDylibPath('co.powersync.sqlitecore', 'powersync-sqlite-core');
      DB.loadExtension(libPath, 'sqlite3_powersync_init');
    } else {
      DB.loadExtension('libpowersync', 'sqlite3_powersync_init');
    }
  }

  async close() {
    await this.initialized;
    // Abort any pending operations
    this.abortController.abort();

    const { item: writeConnection, release: returnWrite } = await this.writeConnection!.requestOne();
    const { items: readers, release: returnReaders } = await this.readConnections!.requestAll();

    try {
      writeConnection.close();
      readers.forEach((c) => c.close());
    } finally {
      returnWrite();
      returnReaders();
    }
  }

  private generateNestedAbortSignal(options?: DBLockOptions) {
    const outerSignal = this.abortController.signal;
    let signal: AbortSignal;
    let cleanUpInnerSignal: (() => void) | undefined;

    if (options?.timeoutMs && !outerSignal.aborted) {
      // This is essentially an AbortSignal.any() polyfill.
      const innerController = new AbortController();
      cleanUpInnerSignal = () => {
        innerController.abort();
        outerSignal.removeEventListener('abort', cleanUpInnerSignal!);
        timeout.removeEventListener('abort', cleanUpInnerSignal!);
      };

      outerSignal.addEventListener('abort', cleanUpInnerSignal);
      const timeout = timeoutSignal(options.timeoutMs);
      timeout.addEventListener('abort', cleanUpInnerSignal);

      signal = innerController.signal;
    } else {
      signal = outerSignal;
    }

    return { signal, cleanUpInnerSignal };
  }

  async readLock<T>(fn: (tx: OPSQLiteConnection) => Promise<T>, options?: DBLockOptions): Promise<T> {
    await this.initialized;

    const { signal, cleanUpInnerSignal } = this.generateNestedAbortSignal(options);
    const { item, release } = await this.readConnections!.requestOne(signal);
    try {
      return await fn(item);
    } finally {
      release();
      cleanUpInnerSignal?.();
    }
  }

  async writeLock<T>(fn: (tx: OPSQLiteConnection) => Promise<T>, options?: DBLockOptions): Promise<T> {
    await this.initialized;

    const { signal, cleanUpInnerSignal } = this.generateNestedAbortSignal(options);
    const { item, release } = await this.writeConnection!.requestOne(signal);
    try {
      return await fn(item);
    } finally {
      // Fetch committed table updates
      const {
        rawRows: [[jsonUpdate]]
      } = await item.executeRaw("SELECT powersync_update_hooks('get')");

      const notification: BatchedUpdateNotification = {
        tables: JSON.parse(jsonUpdate as string)
      };
      if (notification.tables.length) {
        this.iterateListeners((l) => l.tablesUpdated?.(notification));
      }

      release();
      cleanUpInnerSignal?.();
    }
  }

  async refreshSchema(): Promise<void> {
    await this.initialized;
    await this.writeLock((l) => l.refreshSchema());
    const { items, release } = await this.readConnections!.requestAll();
    try {
      for (let readConnection of items) {
        await readConnection.refreshSchema();
      }
    } finally {
      release();
    }
  }

  executeBatch(query: string, params?: any[][]): Promise<QueryResult<never>> {
    // We need to override this because we don't support executeBatch in connection contexts / transactions, only when
    // called directly on the adapter.
    return this.writeLock((conn) => conn.executeNativeBatch(query, params));
  }
}

interface NativePowerSyncHelper {
  resolveDefaultDatabaseLocation(dbName: string): string | null;
}
