# @powersync/common

## 2.5.1

### Patch Changes

- 4872d07: Managed tables (the `direct` table option) are now in [beta](https://docs.powersync.com/resources/feature-status).
- 9e38386: Doc comments, log messages, error messages and README examples now describe authenticators and mutation uploaders alongside backend connectors. Also fixes Tauri README example: now connects with an authenticator and an uploader, since the backend connector is no longer supported.

## 2.5.0

### Minor Changes

- 109de2c: Add `Authenticator` and `MutationUploader` types, and overloads of `connect()` allowing to connect in download-only and upload-only mode.
- d6a9cb4: Support [direct tables](https://docs.powersync.com/client-sdks/advanced/performance-optimization#managed-views-vs-managed-tables).
- 59f1618: Add `connectTimeoutMs` (default 30s) to time out checkpoint requests and HTTP sync stream connections, and cancel checkpoint requests on disconnect.

### Patch Changes

- 9be90b3: Fix recovery from failing commits.

## 2.4.0

### Minor Changes

- fe8ad22: Add a `diagnostics` sync option that enables the SQLite core's diagnostics event stream.

## 2.3.1

### Patch Changes

- 3d0d5c4: Allow `PowerSyncCredentials.expiresAt` to be explicitly set to `undefined`.

  `fetchCredentials` implementations compiled with `exactOptionalPropertyTypes` can now return
  `{ endpoint, token, expiresAt: undefined }` without a type error.

- 7bae50c: Fix `onChangeWithCallback`, `watchWithCallback`, `compilableQueryWatch`, `AbstractQueryProcessor` and `AttachmentQueue.startSync` leaking listeners when aborted or stopped early (closes #1056, closes #1127).

## 2.3.0

### Minor Changes

- 9c8f1e3: Add `DisconnectAndClearOptions.soft` to clear data from public tables while keeping an internal sync for a faster next sync.

## 2.2.1

### Patch Changes

- 7223ab2: Fix `AttachmentQueue.expireCache()` never returning when there is nothing to delete.

## 2.2.0

### Minor Changes

- a07998d: Add `requestCheckpoint()` to `PowerSyncDatabase` to request an explicit sync acknowledgement.
  This feature requires a new `checkpointMode: 'requests'` option on `ConnectOptions` switching to a more
  efficient way to request checkpoints from the PowerSync service.

  For more details on this feature, see [Sync Catch-Up](https://docs.powersync.com/client-sdks/advanced/checkpoint-requests).

## 2.1.0

### Minor Changes

- 5af3523: Add a streaming attachment transport (`AttachmentTransportAdapter`) and `AttachmentQueue.saveFileFromUri`, with native `createTransportAdapter` implementations for Node, Expo (SDK 56+), and React Native, so large files transfer without being buffered in JS memory.

## 2.0.0

### Major Changes

- ce608a0: Refactor open and sync options:
  - Sync options are now represented through the `SyncOptions` interface alone, which
    replaces `PowerSyncConnectionOptions` and several other existing types.
    Sync options are only set on the call to `connect()`, and can no longer be set when
    constructing a database.
    `SyncOptions` is the same type across all SDKs, SDK-specific options need to be specified
    when opening a database.
  - Refactor open options: Each SDK has its own option type (but most use `PowerSyncDatabaseOptions`).
    Using a custom open factory or an existing `DBAdapter` instance now requires the `factory` and
    `opened` key, respectively (previously these options shadowed the `database` field).
    On the web, all options that previously required a `WASQLiteOpenFactory` are now available on
    `database` too.
    Also on the web, all database open options are represented via `WebSQLOpenOptions`. Additional
    options related to the sync process have moved to the `WebSpecificOptions` type to separate those
    concerns better.
  - Aligning the implementation with the public documentation, the default connection method has changed
    from WebSockets to HTTP.

  As a small guide on how to upgrade, consider these examples:

  ```TypeScript
  // Before: Sync options set on database constructor
  new PowerSyncDatabase({database: { dbFilename: 'test.db' }, retryDelayMs: 1000});

  // After: Sync options can only be set when connecting
  const db = new PowerSyncDatabase({database: { dbFilename: 'test.db' }});
  await db.connect(yourConnector, { retryDelayMs: 1000 });
  ```

  ```TypeScript
  // Before: Using a custom factory
  new PowerSyncDatabase({database: new OPSqliteOpenFactory({ dbFilename: 'test.db' })});

  // After: Option renamed to factory
  new PowerSyncDatabase({factory: new OPSqliteOpenFactory({ dbFilename: 'test.db' })});
  ```

  ```TypeScript
  // Before (web specific): Using WASQLiteOpenFactory to specify a custom VFS
  new PowerSyncDatabase({
    schema: AppSchema,
    database: new WASQLiteOpenFactory({
      dbFilename: 'exampleVFS.db',
      vfs: WASQLiteVFS.OPFSWriteAheadVFS,
      additionalReaders: 2
    })
  });

  // After: Options are available on database variant, factory no longer necessary
  new PowerSyncDatabase({
    schema: AppSchema,
    database: {
      dbFilename: 'exampleVFS.db',
      vfs: WASQLiteVFS.OPFSWriteAheadVFS,
      additionalReaders: 2
    }
  });
  ```

  ```TypeScript
  // Before (web specific): Misc options in flags field
  new PowerSyncDatabase({
    schema: AppSchema,
    database: { dbFilename: 'test.db' },
    flags: { broadcastLogs: true, disableSSRWarning: true }
  });

  // After: Flags moved to more specific keys.
  new PowerSyncDatabase({
    schema: AppSchema,
    database: {
      dbFilename: 'test.db',
      disableSSRWarning: true,
    },
    broadcastLogs: true,
  });
  ```

- 57373f9: Remove the deprecated table v1 syntax. To create tables based on column arrays, use the new ResolvedTable class.
- 299adaf: Remove `SQLOnChangeOptions.rawTableNames` and `WatchOnChangeHandler.onError` - both were already ignored before.
- 2c3370d: Make `DBAdapter` and `LockContext` abstract classes, refactor `QueryResult` to provide column names and raw data.
- 06db9d8: Remove js-logger dependency in favor of a custom logger interface that needs to be passed to PowerSync databases explicitly.

### Minor Changes

- 5650e7f: Rename `AbstractPowerSyncDatabase` to `CommonPowerSyncDatabase`, make it a TypeScript interface.

  `CrudEntry` is now a TypeScript interface, remove it's constructor and `CrudEntry.fromRow`.

  `SyncStatus` is no longer constructable in user code.

  Deprecate `DataFlowStatus`. Use fields on `SyncStatus` directly instead.

## 1.57.0

### Minor Changes

- 115d736: [Attachments] Added `AttachmentTableRecord` type, which describes the attachment table's row type.

### Patch Changes

- bd0bc41: AttachmentQueue: release the mutex per attachment, persist incrementally, and let `stopSync` interrupt mid-batch so foreground `saveFile` / `deleteFile` aren't blocked behind in-flight uploads or downloads.

## 1.56.0

### Minor Changes

- 1c6e980: [Fix] Preserve `Error.cause` when serializing sync status errors, so the full cause chain on `uploadError` and `downloadError` reaches `statusChanged` listeners.

### Patch Changes

- 17e23df: Invoke `powersync_replace_schema` in a transaction.

## 1.55.0

### Minor Changes

- 123fb41: [Attachments] Extracted `AttachmentQueue` constructor options to an options interface named `AttachmentQueueOptions`.

### Patch Changes

- d8d2fd0: Remove `event-iterator` dependency.

## 1.54.0

### Minor Changes

- 0ee8051: Allow watched attachment items to provide a media type for queued downloads.
- 17869e7: Fix `createDiffTrigger` acquiring its own read lock before running setup, even when a `setupContext` was provided.
  On platforms where read and write access share a single connection (e.g. web), this deadlocked when `createDiffTrigger` was called inside a write lock.
- 93199a7: [Attachments] Added `withAttachmentContext` helper method which exposes an `AttachmentContext` for custom attachment logic.

## 1.53.2

### Patch Changes

- ac183c2: Attempt a CRUD upload everytime `connect()` is called, even if we're unable to connect.

## 1.53.1

### Patch Changes

- 8704578: Fix internal client skipping sync lines, causing checksum mismatch errors.

## 1.53.0

### Minor Changes

- 739e21a: Remove support for the JavaScript sync client. The default Rust client is the only option starting from this version.

### Patch Changes

- a0f527c: Fix `No iteration is active` errors due to race conditions when a sync iteration ends (closes https://github.com/powersync-ja/powersync-js/issues/943).
- 94c7c9f: Fix warnings about leaked subscriptions even though `unsubscribe()` was called.
- f39badb: Make `js-logger` a regular dependency to avoid type issues.
- 947ca21: Fix `attempt to write a readonly database` error in `readTransaction`.
- 838479e: Using the Rust sync client on the web, immediately reconnect when the underlying SQLite connection is changed.
- 5513fad: Remove experimental label from raw tables.

## 1.52.0

### Minor Changes

- 9cfca81: Simplify internal handling of HTTP streams.

## 1.51.0

### Minor Changes

- 4b957f0: Internal: Add `Semaphore` utility to manage leases in a connection pool.

## 1.50.0

### Minor Changes

- 8f8ef1c: Remove `async-mutex` dependency in favor of internal implementation.

### Patch Changes

- eac163a: Fixed a deadlock in `deleteAttachment` by reusing the existing `AttachmentContext` instead of opening a nested `withContext` call.

## 1.49.0

### Minor Changes

- 8ff6b3e: Added `setupContext` option to `CreateDiffTriggerOptions` and a lock context option to the cleanup function returned by `createDiffTrigger`, this allows you to create and dispose of a trigger inside of a lock context.
- 42afb0e: Share common db adapter implementation logic.

## 1.48.0

### Minor Changes

- 6c855cd: Improve raw tables by making `put` and `delete` statements optional if a local name is given.

## 1.47.0

### Minor Changes

- d86799a: Deprecated @powersync/attachments in favor of enhanced and consistent attachment functionality built into @powersync/common and platform-specific SDKs
- 8dee8d7: Exported common Mutex helper functions

### Patch Changes

- c506299: Enable trusted publishing for the PowerSync SDK.

## 1.46.0

### Minor Changes

- aaf6037: Add support for storage-backed (non-TEMP) SQLite triggers and tables for managed triggers. These resources persist on disk while in use and are automatically cleaned up when no longer claimed or needed. They should not be considered permanent triggers; PowerSync manages their lifecycle.
- acf6b70: The [Rust sync client](https://www.powersync.com/blog/speeding-up-powersync-with-a-sqlite-extension-written-in-rust) is now enabled by default.
  To keep using the JavaScript client implementation, pass `clientImplementation: SyncClientImplementation.JAVASCRIPT` in `options` when calling
  `PowerSync.connect`.

  Note that the JavaScript client will be removed in a future version of the SDK. If you choose to it due to issues with the Rust client, please
  file an issue or reach out to us.

- 25ece59: [Internal] Add ability to override `AbstractPowerSyncDatabase` `loadVersion` method.

### Patch Changes

- e39359d: Fixed delayed streaming processing, due to a race condition, when connecting via the HTTP connection method (could potentially also affect WebSockets).
- 41953bc: Exported raw tables types

## 1.45.0

### Minor Changes

- 133f376: - Improved serializing of upload and download errors for SyncStatus events. Some JS `Error`s are not cloneable, the JSON representation of a SyncStatus should now always be cloneable.

## 1.44.0

### Minor Changes

- 299c6dc: Update PowerSync SQLite core to v0.4.10
- 616c2a1: Added ability to specify `appMetadata` for sync/stream requests.

  Note: This requires a PowerSync service version `>=1.17.0` in order for logs to display metadata.

  ```javascript
  powerSync.connect(connector, {
    // This will be included in PowerSync service logs
    appMetadata: {
      app_version: MY_APP_VERSION
    }
  });
  ```

## 1.43.1

### Patch Changes

- 9b82867: Fixed issue where using triggers could block syncing after performing uploads.

## 1.43.0

### Minor Changes

- 507197f: Revert `event-iterator` externalization in `@powersync/common` rollup config. This now bundles `event-iterator` again in `@powersync/common`'s non Node.js export.

## 1.42.0

### Minor Changes

- 3af4a2c: Added auto incrementing operation_id column to Trigger based diff temporary tables and results. This allows for better operation ordering compared to using the previous timestamp column.

### Patch Changes

- 66218b2: Improved potential race condition when closing HTTP stream connections.

## 1.41.1

### Patch Changes

- 3e4a25c: Don't minify releases, enable source maps.

## 1.41.0

### Minor Changes

- 2f8b30c: Populate Table `name` values in `schema.props` for Schemas created with typed `Table`s. e.g. `schema.props['some_table'].name` will contain the table name.

## 1.40.0

### Minor Changes

- c2bc2c1: Exposed the connection and connection option used by `connect()`

## 1.39.0

### Minor Changes

- eff8cbf: Add alpha support for sync streams, allowing different sets of data to be synced dynamically.

## 1.38.1

### Patch Changes

- a0ee132: Fixed potential race conditions in WatchedQueries when updateSettings is called frequently.
- ba72a58: Update TriggerManager trackTableDiff API example

## 1.38.0

### Minor Changes

- ce40042: Add `clientImplementation` field to `SyncStatus`.

### Patch Changes

- 9003153: Update core extension to 0.4.5
- 4d532d4: Improved the abort handling for stale watched query results when the query/parameters change. This fixes the edge case where an already fetching query would handle a query change and briefly report `isFetching` being false before becoming true again.

## 1.37.0

### Minor Changes

- c910c66: Add `getCrudTransactions()`, returning an async iterator of transactions. This can be used to batch transactions when uploading CRUD data.
- 9e3e3a5: Added SQLite trigger based table change tracking.

### Patch Changes

- 876c550: Fix issue where Rust sync implementation might not disconnect in some circumstances.

## 1.36.0

### Minor Changes

- 7ad251a: Added CJS specific type declarations.

### Patch Changes

- 7609155: Marked AbstractPowerSyncDatabase.dispose method as deprecated. The AbstractPowerSyncDatabase.close method should be used instead.
- 7f2c53d: Fix warning when reconnecting during CRUD uploads and using the Rust client.

## 1.35.0

### Minor Changes

- c7d2b53: - Added additional listeners for `closing` and `closed` events in `AbstractPowerSyncDatabase`.
  - Added `query` and `customQuery` APIs for enhanced watched queries.
  - Added `triggerImmediate` option to the `onChange` API. This allows emitting an initial event which can be useful for downstream use cases.
- a1abb15: Added ControlledExecutor utility to exports.

### Patch Changes

- 319012e: Fixed bug where a WebSocket connection timeout could cause an uncaught exception.
- 6b38551: Fix a warning about raw tables being used when they're not.

## 1.34.0

### Minor Changes

- ab33799: Add experimental support for raw tables, giving you full control over the table structure to sync into.
  While PowerSync manages tables as JSON views by default, raw tables have to be created by the application
  developer.

  For more information about raw tables, see [the documentation](https://docs.powersync.com/usage/use-case-examples/raw-tables).

- 810c6ad: Propagate logger from PowerSyncDatabase to streaming sync and remote implementations, and tweak some log messages.

### Patch Changes

- a1aa18c: Fix sync stream delays during CRUD upload.
- 9fb898d: [Internal] Removed shared mutex implementation of `readLock` and `writeLock`.

## 1.33.2

### Patch Changes

- 9b2bde3: Fix compilation error due to broken import in `SyncProgress.d.ts`

## 1.33.1

### Patch Changes

- ffe3095: Improve websocket keepalive logic to reduce keepalive errors.
- 36d8f28: Remove unused compaction logic.
- 53236a8: Rust client: Properly upload CRUD entries made while offline.
- b7255b7: Rust sync client: Fix `connect()` resolving before a connection is made.
- 70a9cf5: Added CommonJs output for common package. Ensuring default export entry is last so that require statements don't use .mjs output instead of .cjs.
- d1b7fcb: Rust sync client: Fix reported `lastSyncedAt` values in sync status.

## 1.33.0

### Minor Changes

- cbb20c0: This adds a new (and currently experimental) sync client implementation
  implemented natively in the PowerSync SQLite extension.

  This implementation will eventually become the default, but we encourage
  interested users to try it out. In particular, we expect that it can improve
  sync performance (especially on platforms with challenging JS performance,
  like React Native).

  On all our JavaScript SDKs, the new implementation can be enabled with a
  sync option entry when connecting:

  ```JS
  await db.connect(new MyConnector(), {
    clientImplementation: SyncClientImplementation.RUST
  });
  ```

  Since the new client implements the same protocol, you can also migrate back
  to the JavaScript client later by removing the `clientImplementation` option.

  **However**: After enabling the `RUST` client, you cannot downgrade your
  PowerSync SDK below this version. When enabled for the first time, databases
  will be migrated. The JavaScript sync client from this and later SDK versions
  understands the new format, but the client from an older SDK version will not!

### Patch Changes

- 7e8bb1a: Include metadata and previous values when serializing CRUD entries to JSON.

## 1.32.0

### Minor Changes

- 96ddd5d: Improved behaviour when connect is called multiple times in quick succession. Updating client parameters should now be more responsive.
- efc8ba9: Preserve more details on websocket errors.

### Patch Changes

- 96ddd5d: Fixed bug where changes in SyncStatus downloadError and uploadError might not be reported.

## 1.31.1

### Patch Changes

- b046ebe: Fix reported progress around compactions / defrags on the sync service.

## 1.31.0

### Minor Changes

- 0565a0a: Improved credentials management and error handling. Credentials are invalidated when they expire or become invalid based on responses from the PowerSync service. The frequency of credential fetching has been reduced as a result of this work.

## 1.30.0

### Minor Changes

- 2949d58: - Add `trackPreviousValues` option on `Table` which sets `CrudEntry.previousValues` to previous values on updates.
  - Add `trackMetadata` option on `Table` which adds a `_metadata` column that can be used for updates.
    The configured metadata is available through `CrudEntry.metadata`.
  - Add `ignoreEmptyUpdates` option which skips creating CRUD entries for updates that don't change any values.

### Patch Changes

- c30cbef: Fix applying bucket state around partial syncs.

## 1.29.0

### Minor Changes

- ed11438: Report progress information about downloaded rows. Sync progress is available through `SyncStatus.downloadProgress`.

## 1.28.0

### Minor Changes

- 6807df6: Exposing logger on AbstractPowerSyncDatabase.
- e71dc94: Added logger helpers, which can be used instead of the `js-logger` dependency.
- f40ecf9: Added `fetchOptions` to AbstractRemoteOptions. Allows consumers to include fields such as `dispatcher` (e.g. for proxy support) to the fetch invocations.
  Also ensuring all options provided to `connect()` are passed onwards, allows packages to have their own option definitions for `connect()` and the abstract `generateSyncStreamImplementation()`.

## 1.27.1

### Patch Changes

- 720ad7a: Fix a race condition causing sync changes during uploads not to be applied.

## 1.27.0

### Minor Changes

- b722378: Added `downloadError` and `uploadError` members to `SyncDataFlowStatus` of `SyncStatus`.

## 1.26.0

### Minor Changes

- f8fd814: Introduced `executeRaw`, which processes SQLite query results differently to preserve all columns, preventing duplicate column names from being overwritten.

## 1.25.0

### Minor Changes

- 3c595af: Support bucket priorities

### Patch Changes

- 76dfb06: Changed priorityStatusEntries() to no longer depend on toSorted(), which isn't natively available in React-Native.
- fe98172: Fixed race condition in async closing of databases
- 85f0228: Raise minimum version of core extension to 0.3.11

## 1.24.0

### Minor Changes

- 893d42b: Introduced `fetchStrategy` option to connect, allowing you to choose either `buffered` or `sequential` for the Websocket connect option. Internally the functionality of `buffered` was used by default, but now it can be switched to the sequential mode. This changes the WebSocket sync queue to only process one sync event at a time, improving known keep-alive issues for lower-end hardware with minimal impact on sync performance.
- 0606ac2: add 'connecting' flag to SyncStatus

## 1.23.0

### Minor Changes

- 0f28fb3: Add `retryDelayMs` and `crudUploadThrottleMs` to `connect` so that the values can be dynamically changed upon reconnecting.

## 1.22.2

### Patch Changes

- 2c86114: Update powersync-sqlite-core to 0.3.8 - Increase limit on number of columns per table to 1999.

## 1.22.1

### Patch Changes

- 7a47778: Fix issue where local changes could be reverted when a replication delay is present.
- 4a262cd: Add schema validation

## 1.22.0

### Minor Changes

- 77a9ed2: Added `compilableQueryWatch()` utility function which allows any compilable query to be watched.

## 1.21.0

### Minor Changes

- 7b49661: Updated watch functions to recalculate depedendent tables if schema is updated.

## 1.20.2

### Patch Changes

- 96f1a87: Improved `getCrudBatch` to use a default limit of 100 CRUD entries.

## 1.20.1

### Patch Changes

- 79d4211: Handle additional forward slash in the POWERSYNC_URL environment variable

## 1.20.0

### Minor Changes

- 77e196d: Use powersync-sqlite-core 0.3.0 - faster incremental sync

## 1.19.0

### Minor Changes

- 9dea1b9: Deprecated `rawTableNames` field in `SQLWatchOptions`. All tables specified in `tables` will now be watched, including PowerSync tables with prefixes.

## 1.18.1

### Patch Changes

- 944ee93: Fixed issue where sequentially mutating the same row multiple times could cause the CRUD upload queue monitoring to think CRUD operations have not been processed correctly by the `BackendConnector` `uploadData` method.
- 245bef5: Ensuring sourcemaps are not included for packages.

## 1.18.0

### Minor Changes

- 7428f39: Remove lodash dependency.
- 367d65d: Correctly identify @powersync/common as an ES module

### Patch Changes

- 02f0ce7: Updated dependencies.

## 1.17.0

### Minor Changes

- 447f979: Improve performance of MOVE and REMOVE operations.
- b1a76b3: Fixed SSR Mode detection for DB adapters. Removed the potential for SSR Web Streamining implementations from to perform syncing operations.
- f202944: Merge `Table` and `TableV2` but kept `TableV2` to avoid making this a breaking change.
- 447f979: Add custom x-user-agent header and client_id parameter to requests.
- 447f979: Emit update notifications on `disconnectAndClear()`.
- 447f979: Persist lastSyncedAt timestamp.

### Patch Changes

- e77b1ab: Add a check for maximum number of columns allowed
- 447f979: Always cast `target_op` (write checkpoint) to ensure it's an integer.
- 447f979: Validate that the powersync-sqlite-core version number is in a compatible range of ^0.2.0.

## 1.16.2

### Patch Changes

- 9521e24: Change internals of `deleteBucket` to use simpler action
- 7d04f74: Added basic validations for required options in `PowerSyncDatabase` constructor.
- 4fc1de3: Allow enums to be accessed at runtime by adding `preserveConstEnums` to tsconfig

## 1.16.1

### Patch Changes

- 7668495: Correctly resetting hasSynced value upon a disconnectAndClear call.

## 1.16.0

### Minor Changes

- 042589c: Added a warning if connector `uploadData` functions don't process CRUD items completely.

## 1.15.0

### Minor Changes

- 02ae5de: Prebundling common package with the aim of reducing the need for polyfills.

### Patch Changes

- 32e342a: Fix: correctly apply SQLOpen flags. This fixes an issue where `PowerSyncDatabase` constructor `flags` options were not used when opening SQLite connections in web.

## 1.14.0

### Minor Changes

- 05f3dbd: Add debugMode flag to log queries on the performance timeline

## 1.13.1

### Patch Changes

- 44c568b: Fix issue where WebSockets might not close under some error conditions.

## 1.13.0

### Minor Changes

- dca599f: Improved constructor behavior of `PowerSyncDatabase` and logic for open factories. Deprecated `RNQSPowerSyncDatabaseOpenFactory` and `WASQLitePowerSyncDatabaseOpenFactory`.

## 1.12.0

### Minor Changes

- 590ee67: Added initial support for client parameters. These parameters can be specified as part of the `connect` method's options object.

## 1.11.1

### Patch Changes

- 1b66145: Fixed CRUD uploads which would not retry after failing until the connection status was updated. A failed CRUD operation should not change the status to `connected: false`.

## 1.11.0

### Minor Changes

- 820a81d: [internal] Added ability to provide fetch implementation via FetchImplementationProvider

## 1.10.0

### Minor Changes

- 32dc7e3: Added a mechanism for throttling watch callback executions.

## 1.9.0

### Minor Changes

- 62e43aa: Improved import and usage of BSON library.

## 1.8.1

### Patch Changes

- f5e42af: Introduced base tsconfig. SourceMaps are now excluded in dev and release publishes.

## 1.8.0

### Minor Changes

- 9d1dc6f: Added support for WebSocket sync stream connections.

### Patch Changes

- 395ea24: Remove uuid dependency

## 1.7.1

### Patch Changes

- 3c421ea: Fix hasSynced to change when there is no data on app load

## 1.7.0

### Minor Changes

- c94be6a: Allow compilable queries to be used as hook arguments

### Patch Changes

- 2f1e034: Fix type of Schema.tables
- 21801b9: Fix disconnectAndClear() not clearing ps_untyped

## 1.6.1

### Patch Changes

- b902077: Updated UUID dependency.
- ffe37cf: Update package names from @journey-apps/powersync- to @powersync/
- f9b9a96: Fixed default onError callback for watch() and onChange() that used an unbounded member.

## 1.6.0

### Minor Changes

- 3aaee03: Added support for Full text search out of the box and enabled recursive triggers.

## 1.5.1

### Patch Changes

- 8cc1337: Resolving tables for watch() before handling any results, eliminating a potential race condition between initial result and changes. Also handling a potential uncaught exception.

## 1.5.0

### Minor Changes

- 8f7caa5: Added batch execution functionality to the web and react-native SDKs. This feature allows a SQL statement with multiple parameters to be executed in a single transaction, improving performance and consistency.

### Patch Changes

- 6c43ec6: Fixed potential unhandled exception when aborting stream fetch request for `/sync/stream` endpoint

## 1.4.0

### Minor Changes

- fd7ebc8: Introduced overloaded versions of watch and onChange methods to support a callback approach to handle results and errors alongside the existing AsyncGenerator mechanism.

## 1.3.2

### Patch Changes

- 8fc2164: Fixed regression where watched queries would update for table changes in external (not in query) tables.

## 1.3.1

### Patch Changes

- 37e266d: Fixed issue where sync stream exceptions would not close previous streaming connections.
- 77b3078: Reduce JS bundle size

## 1.3.0

### Minor Changes

- 1aed928: Fix PowerSyncBackendConnector.fetchCredentials type to allow returning null

### Patch Changes

- aede9e7: Internally moved crud upload watching to `SqliteBucketStorageAdapter`. Added `dispose` methods for sync stream clients and better closing of clients.

## 1.2.2

### Patch Changes

- 1229e52: Fixed minor bugs in BucketStorage adapter.
- 69592d0: Improve `AbstractPowerSyncDatabase.getCrudBatch` should use a `getAll` instead of using `database.execute`.
- 69592d0: Removed `object-hash` package as a dependency as this caused issues with NextJs 14.1.0.
  Added `equals` method on `CrudEntry` class to better align comparison operations with Javascript.

## 1.2.1

### Patch Changes

- a0e739e: Fixed missing `transactionId` value in crud transaction response.

## 1.2.0

### Minor Changes

- dd13da4: Added `viewName` option to Schema Table definitions. This allows for overriding a table's view name.

### Patch Changes

- dd13da4: Improved table change updates to be throttled on the trailing edge. This prevents unnecessary query on both the leading and rising edge.

## 1.1.0

### Minor Changes

- 6983121: Added the ability to receive batched table updates from DB adapters.

## 1.0.1

### Patch Changes

- 9bc088d: Improved connector CRUD uploads to be triggered whenever an internal CRUD operation change is triggered. Improved CRUD upload debouncing to rather use a throttled approach - executing multiple continous write/CRUD operations will now trigger a connector upload at most (every) 1 second (by default).

## 1.0.0

### Major Changes

- c665b3f: - Bump version out of Beta
  - The SyncStatus now includes the state of if the connector is uploading or downloading data.
  - Crud uploads are now debounced.
  - Crud uploads now are also triggered on `execute` method calls.
  - Database name is now added to the `DBAdapter` interface for better identification in locks (for Web SDK)
  - Failed crud uploads now correctly throw errors, to be caught upstream, and delayed for retry.

## 0.1.4

### Patch Changes

- 80441ca: Added `raw-data:true` to PowerSync instance streaming requests. This aides with server and client side OplogEntry processing.
- 1b612d7: Fixed streaming sync implementation not delaying CRUD upload retries.

## 0.1.3

### Patch Changes

- ba982eb: Fixed regression where `waitForReady` would not trigger or resolve if not invoked before `init`

## 0.1.2

### Patch Changes

- 280ab96: - Removed `user-id` header from backend connector and remote headers.
  - Added `waitForReady` method on PowerSyncDatabase client which resolves once initialization is complete.

## 0.1.1

### Patch Changes

- 2032643: Fix `Table.createLocalOnly` to not also be `insertOnly`

## 0.1.0

### Minor Changes

- 210de9d: Bump version for Beta release

## 0.0.2

### Patch Changes

- ca458d3: Updated logic to correspond with React Native Quick SQLite concurrent transactions. Added helper methods on transaction contexts.

  API changes include:
  - Removal of synchronous DB operations in transactions: `execute`, `commit`, `rollback` are now async functions. `executeAsync`, `commitAsync` and `rollbackAsync` have been removed.
  - Transaction contexts now have `get`, `getAll` and `getOptional` helpers.
  - Added a default lock timeout of 2 minutes to aide with potential recursive lock/transaction requests.

- b125f75: Use default timeout in post streaming warning message. Update connectivity status on streaming messages.
- ab9957b: Fix update trigger for local only watched tables.
- 413a4d0: Added better logging of streaming errors. Added warnings if Polyfills are not correctly configured.

## 0.0.1

### Patch Changes

- aad52c8: Updated watched queries to trigger for local only tables.
- 822bab9: Bump version to exit prerelease mode. Update SDK readme with known issues.

## 0.0.1-alpha.1

### Patch Changes

- aad52c8: Updated watched queries to trigger for local only tables.
