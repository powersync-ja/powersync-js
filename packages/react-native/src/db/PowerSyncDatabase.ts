import {
  BasePowerSyncDatabaseOptions,
  CommonPowerSyncDatabase,
  DatabaseSource,
  DBAdapter,
  PowerSyncBackendConnector,
  PowerSyncDatabaseConstructor,
  SyncStreamConnectionMethod
} from '@powersync/common';
import {
  BasePowerSyncDatabase,
  AbstractStreamingSyncImplementation,
  BucketStorageAdapter,
  CreateSyncImplementationOptions,
  DiagnosticsEvent,
  openDatabase,
  InternalConnector
} from '@powersync/shared-internals';
import { ReactNativeRemote, ReactNativeRemoteOptions } from '../sync/stream/ReactNativeRemote.js';
import { ReactNativeStreamingSyncImplementation } from '../sync/stream/ReactNativeStreamingSyncImplementation.js';
import { ReactNativeBucketStorageAdapter } from './../sync/bucket/ReactNativeBucketStorageAdapter.js';
import type { OPSQLiteOpenFactoryOptions } from './adapters/op-sqlite/OPSqliteDBOpenFactory.js';
import { defaultFetchImplementation } from '../sync/stream/fetch.js';

export type ReactNativeDatabaseOptions = BasePowerSyncDatabaseOptions &
  DatabaseSource<OPSQLiteOpenFactoryOptions> &
  ReactNativeSpecificOptions;

export interface ReactNativeSpecificOptions {
  remote?: ReactNativeRemoteOptions;
}

class ReactNativePowerSyncDatabase extends BasePowerSyncDatabase<ReactNativeDatabaseOptions> {
  private readonly diagnosticsListeners = new Set<(event: DiagnosticsEvent) => void>();

  constructor(options: ReactNativeDatabaseOptions) {
    super(options);
  }

  get sdkName(): string {
    return '@powersync/react-native';
  }

  async _initialize(): Promise<void> {}

  /**
   * Calls `listener` with each core diagnostics event, emitted while connected with `diagnostics: true`.
   * Used by PowerSync DevTools. Returns a function that removes the listener.
   *
   * @internal
   */
  registerDiagnosticsListener(listener: (event: DiagnosticsEvent) => void): () => void {
    this.diagnosticsListeners.add(listener);
    return () => this.diagnosticsListeners.delete(listener);
  }

  protected override openDBAdapter(): DBAdapter {
    return openDatabase(this.options, (database) => {
      // Lazily require the op-sqlite adapter so that importing this module does not load
      // op-sqlite. This allows custom database factories (e.g. SQL.js in Expo Go) in
      // environments where the op-sqlite native module is not available.
      const { OPSqliteOpenFactory } =
        require('./adapters/op-sqlite/OPSqliteDBOpenFactory.js') as typeof import('./adapters/op-sqlite/OPSqliteDBOpenFactory.js');
      const defaultFactory = new OPSqliteOpenFactory(database);
      return defaultFactory.openDB();
    });
  }

  protected generateBucketStorageAdapter(): BucketStorageAdapter {
    return new ReactNativeBucketStorageAdapter(this.database, this.logger);
  }

  protected generateSyncStreamImplementation(
    connector: InternalConnector,
    options: CreateSyncImplementationOptions
  ): AbstractStreamingSyncImplementation {
    const remote = new ReactNativeRemote(connector, this.logger, this.options.remote);

    return new ReactNativeStreamingSyncImplementation({
      ...this.commonSyncOptions(connector, options),
      remote,
      onDiagnostics: (event) => {
        for (const listener of this.diagnosticsListeners) listener(event);
      }
    });
  }

  protected get defaultConnectionMethod(): SyncStreamConnectionMethod {
    const fetch = this.options.remote?.fetchImplementation ?? defaultFetchImplementation(this.logger);
    return fetch.supportsStreams ? SyncStreamConnectionMethod.HTTP : SyncStreamConnectionMethod.WEB_SOCKET;
  }
}

/**
 * A PowerSync database which provides SQLite functionality
 * which is automatically synced.
 *
 * @example
 * ```typescript
 * export const db = new PowerSyncDatabase({
 *  schema: AppSchema,
 *  database: {
 *    dbFilename: 'example.db'
 *  }
 * });
 * ```
 */
export const PowerSyncDatabase: PowerSyncDatabaseConstructor<ReactNativeDatabaseOptions> = ReactNativePowerSyncDatabase;

export interface PowerSyncDatabase extends CommonPowerSyncDatabase {}
