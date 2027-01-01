# @powersync/web

## 2.7.3

### Patch Changes

- Updated dependencies [416fdc8]
- Updated dependencies [880dae2]
- Updated dependencies [23a9655]
- Updated dependencies [53682d7]
- Updated dependencies [9cad9aa]
- Updated dependencies [a864a6b]
  - @powersync/shared-internals@1.6.2

## 2.7.2

### Patch Changes

- d69da97: Update PowerSync SQLite core extension version to 0.5.5 ([release notes](https://github.com/powersync-ja/powersync-sqlite-core/releases/tag/v0.5.5)).

## 2.7.1

### Patch Changes

- ad83c64: Fix type errors with `"skipLibCheck": false`. Closes https://github.com/powersync-ja/powersync-js/issues/1215.
- 4872d07: Managed tables (the `direct` table option) are now in [beta](https://docs.powersync.com/resources/feature-status).
- 528118a: Fix the README encryption example, which passed `encryptionKey` at the top level. Since 2.0 the key goes inside `database`, and a key passed at the top level is ignored, so databases created with the old example aren't encrypted.
- Updated dependencies [4872d07]
- Updated dependencies [9e38386]
  - @powersync/common@2.5.1
  - @powersync/shared-internals@1.6.1

## 2.7.0

### Minor Changes

- d937e80: Add `WASQLiteVFS.SimpleOpfsVFS`, fast and simple OPFS-based file system supported on all major browsers.
- aba3d4a: Allow `vfs: 'auto'`, which automatically picks a suitable VFS depending on browser features.

### Patch Changes

- Updated dependencies [a73f3a6]
- Updated dependencies [7098ed1]
  - @powersync/shared-internals@1.6.0

## 2.6.0

### Minor Changes

- bf54805: Add `additionalInitializationFunctions` to web database open options. Custom wa-sqlite builds can export no-argument initialization functions for statically linked extensions, which are called after the PowerSync core initializer and before opening SQLite connections. A nonzero result aborts initialization.
- 109de2c: Add `Authenticator` and `MutationUploader` types, and overloads of `connect()` allowing to connect in download-only and upload-only mode.
- d30ad72: Add the `storageBucket` option, to keep an OPFS database in a Storage Bucket instead of the default bucket of the origin private file system.

### Patch Changes

- 325cb95: Add an `sdkName` getter to the database that names the SDK package, for development tooling.
- 7d5255f: Update PowerSync SQLite core extension version to 0.5.4 ([release notes](https://github.com/powersync-ja/powersync-sqlite-core/releases/tag/v0.5.4)).
- Updated dependencies [325cb95]
- Updated dependencies [109de2c]
- Updated dependencies [7600425]
- Updated dependencies [d1cec54]
- Updated dependencies [9be90b3]
- Updated dependencies [11a6bf3]
- Updated dependencies [7d5255f]
- Updated dependencies [d6a9cb4]
- Updated dependencies [59f1618]
- Updated dependencies [9fe7e5f]
  - @powersync/shared-internals@1.5.0
  - @powersync/common@2.5.0

## 2.5.0

### Minor Changes

- fe8ad22: Add a `@powersync/web/devtools` subpath that lists the page's open databases for development tooling, and broadcast core diagnostics events to it.

### Patch Changes

- 544c9ba: OPFS WriteAhead VFS: Improve performance of checkpoints.
- 1a209a0: Preserve error details across Web worker boundaries, including error codes, HTTP status, causes, and missing rejection reasons.
- Updated dependencies [20ea996]
- Updated dependencies [fe8ad22]
- Updated dependencies [fe8ad22]
- Updated dependencies [5a8ed5e]
- Updated dependencies [1a209a0]
  - @powersync/shared-internals@1.4.0
  - @powersync/common@2.4.0

## 2.4.2

### Patch Changes

- Updated dependencies [3d0d5c4]
- Updated dependencies [7bae50c]
  - @powersync/common@2.3.1
  - @powersync/shared-internals@1.3.1

## 2.4.1

### Patch Changes

- a5c3959: Fix a regression from `@powersync/web` version `2.4.0` where `WASQLiteVFS.OPFSWriteAheadVFS` would use larger write-ahead logs than intended.

## 2.4.0

### Minor Changes

- 9c8f1e3: Add `DisconnectAndClearOptions.soft` to clear data from public tables while keeping an internal sync for a faster next sync.

### Patch Changes

- 59212f1: Fix race conditions in `WASQLiteVFS.OPFSWriteAheadVFS`.
- 7c80576: Fix `disconnect()` and subsequent `connect()` calls hanging on pending shared-worker upload or checkpoint connector calls.

  The worker now stops waiting for `uploadCrud` and `postCheckpointRequest` when their sync abort signal fires.

- 7c80576: Fix a stale `downloadError` of "Disconnect has been requested" being reported after a normal disconnect.
- Updated dependencies [9c8f1e3]
- Updated dependencies [7c80576]
- Updated dependencies [7c80576]
- Updated dependencies [7c80576]
  - @powersync/shared-internals@1.3.0
  - @powersync/common@2.3.0

## 2.3.1

### Patch Changes

- eaeb6a4: Update PowerSync SQLite core extension to version 0.5.3.
- Updated dependencies [7223ab2]
  - @powersync/common@2.2.1
  - @powersync/shared-internals@1.2.0

## 2.3.0

### Minor Changes

- a07998d: Add `requestCheckpoint()` to `PowerSyncDatabase` to request an explicit sync acknowledgement.
  This feature requires a new `checkpointMode: 'requests'` option on `ConnectOptions` switching to a more
  efficient way to request checkpoints from the PowerSync service.

  For more details on this feature, see [Sync Catch-Up](https://docs.powersync.com/client-sdks/advanced/checkpoint-requests).

### Patch Changes

- Updated dependencies [aa1f171]
- Updated dependencies [a07998d]
  - @powersync/shared-internals@1.2.0
  - @powersync/common@2.2.0

## 2.2.0

### Minor Changes

- c586cd4: This adds the `preparedStatementsCache` option when opening databases. While disabled by default, caching prepared statements can improve performance by not having to parse them every time a statement is executed.
- c626674: Add `@powersync/web/extra/shared-memory-pool`, a multi-threaded in-memory connection pool useful for high-performance workloads where persistence is not required.

### Patch Changes

- c2fa06b: Upgrade `@journeyapps/wa-sqlite` to no longer use a `postinstall` hook.
- 8430408: Allow opening read workers for the OPFS WriteAhead file system in parallel, improving startup performance.
- Updated dependencies [5af3523]
  - @powersync/common@2.1.0
  - @powersync/shared-internals@1.1.1

## 2.1.1

### Patch Changes

- Updated dependencies [c787aaf]
  - @powersync/shared-internals@1.1.1

## 2.1.0

### Minor Changes

- bc50ecc: When shared sync workers are disabled, use broadcast channels to share the current sync status and
  subscriptions across tabs.

### Patch Changes

- 3d1fd84: Make `@journeyapps/wa-sqlite` a regular dependency instead of a dev-dependency.
  When upgrading, you can remove that package from your dependencies if you don't import it directly in your project.
- 3d1fd84: Update PowerSync SQLite core extension to version 0.5.2.
- 8d18368: Fix timeout option having no effect with OPFS WriteAhead VFS.
- 8d18368: Log error when a worker fails to load.
- d1b3622: Increase maximum `dbFilename` length to 112 and improve errors (closes https://github.com/powersync-ja/powersync-js/issues/1052).
- Updated dependencies [3d1fd84]
- Updated dependencies [669ba97]
- Updated dependencies [bc50ecc]
  - @powersync/shared-internals@1.1.0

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
- 5650e7f: Rename `AbstractPowerSyncDatabase` to `CommonPowerSyncDatabase`, make it a TypeScript interface.

  `CrudEntry` is now a TypeScript interface, remove it's constructor and `CrudEntry.fromRow`.

  `SyncStatus` is no longer constructable in user code.

  Deprecate `DataFlowStatus`. Use fields on `SyncStatus` directly instead.

- 45f4d61: To reduce setup complexity, the database and sync workers have moved to a single file.

  The UMD build for the main library has been removed, import `@powersync/web` directly and
  remove import mappings pointing to `@powersync/web/umd`.

  If you were using the pre-bundled sync or web workers, run `powersync-web copy-assets` again
  and update URLs from `/@powersync/worker/WASQLiteDB.umd.js` and `/@powersync/worker/SharedSyncImplementation.umd.js` to `/@powersync/worker.js`.

- 2c3370d: Make `DBAdapter` and `LockContext` abstract classes, refactor `QueryResult` to provide column names and raw data.

### Minor Changes

- 97358d0: Allow using in-memory databases with `WASQLiteVFS.InMemoryVFS`.
- 9caca19: Internal: Refactor remote to load WebSocket support lazily, reducing the size of the main PowerSync SDK.

### Patch Changes

- Updated dependencies [ce608a0]
- Updated dependencies [57373f9]
- Updated dependencies [299adaf]
- Updated dependencies [5650e7f]
- Updated dependencies [2c3370d]
- Updated dependencies [06db9d8]
- Updated dependencies [6aef3ac]
  - @powersync/common@2.0.0
  - @powersync/shared-internals@1.0.1

## 1.38.6

### Patch Changes

- Updated dependencies [115d736]
- Updated dependencies [bd0bc41]
  - @powersync/common@1.57.0

## 1.38.5

### Patch Changes

- Updated dependencies [1c6e980]
- Updated dependencies [17e23df]
  - @powersync/common@1.56.0

## 1.38.4

### Patch Changes

- Updated dependencies [123fb41]
- Updated dependencies [d8d2fd0]
  - @powersync/common@1.55.0

## 1.38.3

### Patch Changes

- Updated dependencies [0ee8051]
- Updated dependencies [17869e7]
- Updated dependencies [93199a7]
  - @powersync/common@1.54.0

## 1.38.2

### Patch Changes

- Updated dependencies [ac183c2]
  - @powersync/common@1.53.2

## 1.38.1

### Patch Changes

- Updated dependencies [8704578]
  - @powersync/common@1.53.1

## 1.38.0

### Minor Changes

- c2d0f9e: Update PowerSync SQLite core extension to 0.4.12
- 739e21a: Remove support for the JavaScript sync client. The default Rust client is the only option starting from this version.
- 756a0cf: Add `WASQLiteVFS.OPFSWriteAheadVFS`, which also supports concurrent reads.

### Patch Changes

- 1506543: Update `@journeyapps/wa-sqlite` dependency.
- c730604: Remove deprecated `unload` listener.
- 838479e: Using the Rust sync client on the web, immediately reconnect when the underlying SQLite connection is changed.
- Updated dependencies [a0f527c]
- Updated dependencies [94c7c9f]
- Updated dependencies [f39badb]
- Updated dependencies [947ca21]
- Updated dependencies [838479e]
- Updated dependencies [5513fad]
- Updated dependencies [739e21a]
  - @powersync/common@1.53.0

## 1.37.2

### Patch Changes

- Updated dependencies [9cfca81]
  - @powersync/common@1.52.0

## 1.37.1

### Patch Changes

- Updated dependencies [4b957f0]
  - @powersync/common@1.51.0

## 1.37.0

### Minor Changes

- 45f427c: Refactor database worker communication and lock management.

  **Note**: While this is mostly an internal change, it updates how tabs communicate with workers.
  Upgrading should not be an issue when using bundlers like vite which add file hashes to worker paths.
  If you manually load workers you've copied into your app sources, please make sure the workers
  are upgraded along with the SDK. Workers from earlier `@powersync/web` versions will not work
  with this release.

  **Potentially breaking**: Internal but previously exported classes for low-level connection management have been removed.

- 8f8ef1c: Remove `async-mutex` dependency in favor of internal implementation.

### Patch Changes

- Updated dependencies [eac163a]
- Updated dependencies [8f8ef1c]
  - @powersync/common@1.50.0

## 1.36.0

### Minor Changes

- 42afb0e: Share common db adapter implementation logic.

### Patch Changes

- Updated dependencies [8ff6b3e]
- Updated dependencies [42afb0e]
  - @powersync/common@1.49.0

## 1.35.0

### Minor Changes

- 6c855cd: Improve raw tables by making `put` and `delete` statements optional if a local name is given.

### Patch Changes

- Updated dependencies [6c855cd]
  - @powersync/common@1.48.0

## 1.34.0

### Minor Changes

- f0a36c9: Update PowerSync SQLite core extension to version 0.4.11.

## 1.33.0

### Minor Changes

- d86799a: Deprecated @powersync/attachments in favor of enhanced and consistent attachment functionality built into @powersync/common and platform-specific SDKs

### Patch Changes

- ae3b188: Fixed issue where reconnecting after a disconnect would delay reconnection by a period of retryDelayMs
- c506299: Enable trusted publishing for the PowerSync SDK.
- Updated dependencies [d86799a]
- Updated dependencies [c506299]
- Updated dependencies [8dee8d7]
  - @powersync/common@1.47.0

## 1.32.0

### Minor Changes

- 25ece59: Improved ESM exports and module declarations. Importing these packages in SSR environments should no longer throw errors.
- 8db47f3: [Internal] Improved BSON bundling process.
- aaf6037: Add support for storage-backed (non-TEMP) SQLite triggers and tables for managed triggers. These resources persist on disk while in use and are automatically cleaned up when no longer claimed or needed. They should not be considered permanent triggers; PowerSync manages their lifecycle.
- acf6b70: The [Rust sync client](https://www.powersync.com/blog/speeding-up-powersync-with-a-sqlite-extension-written-in-rust) is now enabled by default.
  To keep using the JavaScript client implementation, pass `clientImplementation: SyncClientImplementation.JAVASCRIPT` in `options` when calling
  `PowerSync.connect`.

  Note that the JavaScript client will be removed in a future version of the SDK. If you choose to it due to issues with the Rust client, please
  file an issue or reach out to us.

- aaf6037: Managed triggers now use storage-backed (non-TEMP) SQLite triggers and tables when OPFS is the VFS. Resources persist across tabs and connection cycles to detect cross‑tab changes, and are automatically cleaned up when no longer in use. These should not be treated as permanent triggers; their lifecycle is managed by PowerSync.

### Patch Changes

- Updated dependencies [aaf6037]
- Updated dependencies [acf6b70]
- Updated dependencies [e39359d]
- Updated dependencies [41953bc]
- Updated dependencies [25ece59]
  - @powersync/common@1.46.0

## 1.31.0

### Minor Changes

- 133f376: - Fixed some edge cases where multiple tabs with OPFS can cause sync deadlocks.
  - Fixed issue where calling `powerSync.close()` would cause a disconnect if using multiple tabs (the default should not be to disconnect if using multiple tabs)
  - Improved shared sync implementation database delegation and opening strategy.

### Patch Changes

- d0c67b1: Avoid binding `this` when disposing table change listeners in the web adapter to prevent Comlink serialization errors on close.
- Updated dependencies [133f376]
  - @powersync/common@1.45.0

## 1.30.0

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

### Patch Changes

- Updated dependencies [299c6dc]
- Updated dependencies [616c2a1]
  - @powersync/common@1.44.0

## 1.29.1

### Patch Changes

- Updated dependencies [9b82867]
  - @powersync/common@1.43.1

## 1.29.0

### Minor Changes

- 507197f: Revert `event-iterator` externalization in `@powersync/common` rollup config. This now bundles `event-iterator` again in `@powersync/common`'s non Node.js export.
- 507197f: Fixes regression introduced in `@powersync/web@1.28.1`. Vite users don't need to include `event-iterator` in included optimized dependencies.

  vite.config.js

  ```diff
  include: [
  -   '@powersync/web > event-iterator'
  ]
  ```

### Patch Changes

- e88154e: - Fixed an issue where IndexedDB could cause "cannot start a transaction within a transaction" errors.
  - Improved reconnect logic when multiple tabs are closed.
- Updated dependencies [507197f]
  - @powersync/common@1.43.0

## 1.28.2

### Patch Changes

- Updated dependencies [66218b2]
- Updated dependencies [3af4a2c]
  - @powersync/common@1.42.0

## 1.28.1

### Patch Changes

- 3e4a25c: Don't minify releases, enable source maps.
- Updated dependencies [3e4a25c]
  - @powersync/common@1.41.1

Note for Vite users:

This release introduced a regression which requires including `'@powersync/web > event-iterator'` in the Vite `optimizeDeps -> include` config. This regression was fixed in `@powersync/web@1.29.0`.

## 1.28.0

### Minor Changes

- 2f8b30c: Populate Table `name` values in `schema.props` for Schemas created with typed `Table`s. e.g. `schema.props['some_table'].name` will contain the table name.

### Patch Changes

- Updated dependencies [2f8b30c]
  - @powersync/common@1.41.0

## 1.27.1

### Patch Changes

- Updated dependencies [c2bc2c1]
  - @powersync/common@1.40.0

## 1.27.0

### Minor Changes

- eff8cbf: Add alpha support for sync streams, allowing different sets of data to be synced dynamically.

### Patch Changes

- c9c1e24: Fix issues with multiple tabs when the Rust client and OPFS is used.
- c78071f: Update core extension to 0.4.6
- Updated dependencies [eff8cbf]
  - @powersync/common@1.39.0

## 1.26.2

### Patch Changes

- Updated dependencies [a0ee132]
- Updated dependencies [ba72a58]
  - @powersync/common@1.38.1

## 1.26.1

### Patch Changes

- 9003153: Update core extension to 0.4.5
- Updated dependencies [ce40042]
- Updated dependencies [9003153]
- Updated dependencies [4d532d4]
  - @powersync/common@1.38.0

## 1.26.0

### Minor Changes

- c910c66: Add `getCrudTransactions()`, returning an async iterator of transactions. This can be used to batch transactions when uploading CRUD data.
- 9e3e3a5: Added SQLite trigger based table change tracking.

### Patch Changes

- 47294f2: Update PowerSync core extension to version 0.4.4
- Updated dependencies [876c550]
- Updated dependencies [c910c66]
- Updated dependencies [9e3e3a5]
  - @powersync/common@1.37.0

## 1.25.1

### Patch Changes

- Updated dependencies [7609155]
- Updated dependencies [7ad251a]
- Updated dependencies [7f2c53d]
  - @powersync/common@1.36.0

## 1.25.0

### Minor Changes

- 79acd89: Export AsyncDatabaseConnection (and related) types for internal use
- c7d2b53: Improved query behaviour when client is closed. Pending requests will be aborted, future requests will be rejected with an Error. Fixed read and write lock requests not respecting timeout parameter.

### Patch Changes

- 319012e: Fixed bug where a WebSocket connection timeout could cause an uncaught exception.
- 6b38551: Fix a warning about raw tables being used when they're not.
- Updated dependencies [319012e]
- Updated dependencies [c7d2b53]
- Updated dependencies [6b38551]
- Updated dependencies [a1abb15]
  - @powersync/common@1.35.0

## 1.24.0

### Minor Changes

- ab33799: Add experimental support for raw tables, giving you full control over the table structure to sync into.
  While PowerSync manages tables as JSON views by default, raw tables have to be created by the application
  developer.

  For more information about raw tables, see [the documentation](https://docs.powersync.com/usage/use-case-examples/raw-tables).

- 810c6ad: Propagate logger from PowerSyncDatabase to streaming sync and remote implementations, and tweak some log messages.

### Patch Changes

- a9f6eba: Update PowerSync core extension to 0.4.2
- a1aa18c: Fix sync stream delays during CRUD upload.
- Updated dependencies [ab33799]
- Updated dependencies [810c6ad]
- Updated dependencies [a1aa18c]
- Updated dependencies [9fb898d]
  - @powersync/common@1.34.0

## 1.23.2

### Patch Changes

- Updated dependencies [9b2bde3]
  - @powersync/common@1.33.2

## 1.23.1

### Patch Changes

- b398483: Use `BEGIN EXCLUSIVE` to open write transactions
- ffe3095: Improve websocket keepalive logic to reduce keepalive errors.
- 53236a8: Rust client: Properly upload CRUD entries made while offline.
- d1b7fcb: Rust sync client: Fix reported `lastSyncedAt` values in sync status.
- Updated dependencies [ffe3095]
- Updated dependencies [36d8f28]
- Updated dependencies [53236a8]
- Updated dependencies [b7255b7]
- Updated dependencies [70a9cf5]
- Updated dependencies [d1b7fcb]
  - @powersync/common@1.33.1

## 1.23.0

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

- 0446f15: Update PowerSync core extension to 0.4.0
- Updated dependencies [cbb20c0]
- Updated dependencies [7e8bb1a]
  - @powersync/common@1.33.0

## 1.22.0

### Minor Changes

- 96ddd5d: Improved behaviour when connect is called multiple times in quick succession. Updating client parameters should now be more responsive.

### Patch Changes

- Updated dependencies [96ddd5d]
- Updated dependencies [96ddd5d]
- Updated dependencies [efc8ba9]
  - @powersync/common@1.32.0

## 1.21.1

### Patch Changes

- Updated dependencies [b046ebe]
  - @powersync/common@1.31.1

## 1.21.0

### Minor Changes

- 0565a0a: To support the upstream credentials management changes from `@powersync/common`, the sync worker now communicates credentials invalidation to tabs.

### Patch Changes

- fccf11e: Fixed issue where broadcast logger wasn't being passed to WebRemote, causing worker remote logs not to be broadcasted to the tab's logs.
- Updated dependencies [0565a0a]
  - @powersync/common@1.31.0

## 1.20.1

### Patch Changes

- Updated dependencies [2949d58]
- Updated dependencies [c30cbef]
  - @powersync/common@1.30.0

## 1.20.0

### Minor Changes

- ed11438: Report progress information about downloaded rows. Sync progress is available through `SyncStatus.downloadProgress`.

### Patch Changes

- 4f68f6a: Update core extension version to 0.3.14
- cbab03e: Fix an infinite loop when multiple tabs using `WASQLiteVFS.OPFSCoopSyncVFS` are using the database concurrently.
- Updated dependencies [ed11438]
  - @powersync/common@1.29.0

## 1.19.0

### Minor Changes

- e71dc94: Removed `js-logger` dependency, using the logger helper exposed by `@powersync/common`.

### Patch Changes

- 6807df6: Updated db and sync workers to respect log levels.
- Updated dependencies [6807df6]
- Updated dependencies [e71dc94]
- Updated dependencies [f40ecf9]
  - @powersync/common@1.28.0

## 1.18.0

### Minor Changes

- be18c65: Determining `node_modules` location via `require.resolve` for the `copy-assets` command. Fixes use cases where `node_modules` location might differ such as in a monorepo.

### Patch Changes

- 7fe70bd: Added VFS database options to externals list in build.

## 1.17.2

### Patch Changes

- Updated dependencies [720ad7a]
  - @powersync/common@1.27.1

## 1.17.1

### Patch Changes

- Updated dependencies [b722378]
  - @powersync/common@1.27.0

## 1.17.0

### Minor Changes

- fafd562: Navigator locks are now aquired with a random/unique key.

  This resolves an issue related to sequential `connect()` calls breaking all syncing and never reaching a `connected` state.
  Two typical scenarios that can cause this is switching client parameters and React's `StrictMode` which does multiple calls of hooks like `useEffect`.

## 1.16.0

### Minor Changes

- f8fd814: Introduced `executeRaw`, which processes SQLite query results differently to preserve all columns, preventing duplicate column names from being overwritten.

### Patch Changes

- f0c49f9: Ensuring encryption pragma executes before setting cache size, fixes issue where encryption would throw an error during initialization.
- Updated dependencies [f8fd814]
  - @powersync/common@1.26.0

## 1.15.1

### Patch Changes

- 0c8ddda: Update package description

## 1.15.0

### Minor Changes

- 26025f0: Ensured OPFS tabs are not frozen or put to sleep by browsers. This prevents potential deadlocks in the syncing process.

## 1.14.2

### Patch Changes

- fe98172: Fixed race condition in async closing of databases
- 17fc01e: Update core PowerSync SQLite extensions to 0.3.12
- Updated dependencies [76dfb06]
- Updated dependencies [3c595af]
- Updated dependencies [fe98172]
- Updated dependencies [85f0228]
  - @powersync/common@1.25.0

## 1.14.1

### Patch Changes

- 44582ef: Fixed bug where using OPFS and reconnecting would cause upload triggers to fail.

## 1.14.0

### Minor Changes

- 56185bb: Add cacheSizeKb option, defaulting to 50MB.

### Patch Changes

- Updated dependencies [893d42b]
- Updated dependencies [0606ac2]
  - @powersync/common@1.24.0

## 1.13.1

### Patch Changes

- Updated dependencies [0f28fb3]
  - @powersync/common@1.23.0

## 1.13.0

### Minor Changes

- 065aba6: Added support for OPFS virtual filesystem.

## 1.12.3

### Patch Changes

- 2c86114: Update powersync-sqlite-core to 0.3.8 - Increase limit on number of columns per table to 1999.
- Updated dependencies [2c86114]
  - @powersync/common@1.22.2

## 1.12.2

### Patch Changes

- Updated dependencies [7a47778]
- Updated dependencies [4a262cd]
  - @powersync/common@1.22.1

## 1.12.1

### Patch Changes

- Updated dependencies [77a9ed2]
  - @powersync/common@1.22.0

## 1.12.0

### Minor Changes

- 36af0c8: Added `temporaryStorage` option to `WebSQLOpenFactoryOptions`. The `temp_store` value will now defaults to "MEMORY".

### Patch Changes

- 7e23d65: Added a bin/cli utilty that can be invoked with `npx powersync-web copy-assets` or `pnpm powersync-web copy-assets`.

## 1.11.0

### Minor Changes

- bacc1c5: Updated WA-SQLite to `@journeyapps/wa-sqlite@1.0.0`. Note that WA-SQLite performed some changes to the virtual filesystem structure in this update. An automatic migration will be executed when upgrading, however no down-migration is available. Downgrading to `@journeyapps/wa-sqlite < 1.0.0` will require the IndexDB storage to be erased.

## 1.10.2

### Patch Changes

- fa26eb4: Update powersync-sqlite-core to 0.3.6 to fix issue with dangling rows

## 1.10.1

### Patch Changes

- e9773d9: Add error check for insecure context

## 1.10.0

### Minor Changes

- 7b49661: Added `refreshSchema()` which will cause all connections to be aware of a schema change.

### Patch Changes

- Updated dependencies [7b49661]
  - @powersync/common@1.21.0

## 1.9.2

### Patch Changes

- 96f1a87: Improved `getCrudBatch` to use a default limit of 100 CRUD entries.
- Updated dependencies [96f1a87]
  - @powersync/common@1.20.2

## 1.9.1

### Patch Changes

- 79d4211: Handle additional forward slash in the POWERSYNC_URL environment variable
- 8554526: chore: Updated minimum WA-SQLite peer dependnency version.
- Updated dependencies [79d4211]
  - @powersync/common@1.20.1

## 1.9.0

### Minor Changes

- 77e196d: Use powersync-sqlite-core 0.3.0 - faster incremental sync

### Patch Changes

- Updated dependencies [77e196d]
  - @powersync/common@1.20.0

## 1.8.2

### Patch Changes

- Updated dependencies [9dea1b9]
  - @powersync/common@1.19.0

## 1.8.1

### Patch Changes

- 944ee93: Fixed issue where sequentially mutating the same row multiple times could cause the CRUD upload queue monitoring to think CRUD operations have not been processed correctly by the `BackendConnector` `uploadData` method.
- 245bef5: Ensuring sourcemaps are not included for packages.
- Updated dependencies [944ee93]
- Updated dependencies [245bef5]
  - @powersync/common@1.18.1

## 1.8.0

### Minor Changes

- 7428f39: Remove lodash dependency.
- 02f0ce7: DB and sync workers instantiation can now be overriden with a path or a factory method. Added UMD distribution to introduce `react-native-web` support (available under `@powersync/web/umd`).

### Patch Changes

- Updated dependencies [02f0ce7]
- Updated dependencies [7428f39]
- Updated dependencies [367d65d]
  - @powersync/common@1.18.0

## 1.7.0

### Minor Changes

- b1a76b3: Fixed SSR Mode detection for DB adapters. Removed the potential for SSR Web Streamining implementations from to perform syncing operations.
- 447f979: Use wa-sqlite 0.3.0 / powersync-sqlite-core 0.2.0.

### Patch Changes

- Updated dependencies [447f979]
- Updated dependencies [b1a76b3]
- Updated dependencies [e77b1ab]
- Updated dependencies [447f979]
- Updated dependencies [f202944]
- Updated dependencies [447f979]
- Updated dependencies [447f979]
- Updated dependencies [447f979]
- Updated dependencies [447f979]
  - @powersync/common@1.17.0

## 1.6.0

### Minor Changes

- 9f95437: Updated default streaming connection method to use WebSockets

### Patch Changes

- 2db0e8f: Debounce update notifications to fix performance issue with large amounts of data synced
- Updated dependencies [9521e24]
- Updated dependencies [7d04f74]
- Updated dependencies [4fc1de3]
  - @powersync/common@1.16.2

## 1.5.1

### Patch Changes

- 58fd059: Fix an issue where the shared sync manager would not discard stale credentials
- Updated dependencies [7668495]
  - @powersync/common@1.16.1

## 1.5.0

### Minor Changes

- 042589c: Added a warning if connector `uploadData` functions don't process CRUD items completely.

### Patch Changes

- Updated dependencies [042589c]
  - @powersync/common@1.16.0

## 1.4.0

### Minor Changes

- 02ae5de: Prebundling dependencies with the aim of reducing the need for polyfills.

### Patch Changes

- 32e342a: Fix: correctly apply SQLOpen flags. This fixes an issue where `PowerSyncDatabase` constructor `flags` options were not used when opening SQLite connections in web.
- Updated dependencies [32e342a]
- Updated dependencies [02ae5de]
  - @powersync/common@1.15.0

## 1.3.0

### Minor Changes

- 05f3dbd: Add debugMode flag to log queries on the performance timeline

### Patch Changes

- 843cfec: revert peer dep change
- Updated dependencies [05f3dbd]
  - @powersync/common@1.14.0

## 1.2.4

### Patch Changes

- Updated dependencies [44c568b]
  - @powersync/common@1.13.1

## 1.2.3

### Patch Changes

- 31c61b9: Change @powersync/common peerDep to ^

## 1.2.2

### Patch Changes

- a1b52be: Fix read statements not using the transaction lock

## 1.2.1

### Patch Changes

- 8d5b702: Silencing transactions that are reporting on failed rollback exceptions when they are safe to ignore.

## 1.2.0

### Minor Changes

- dca599f: Improved constructor behavior of `PowerSyncDatabase` and logic for open factories. Deprecated `RNQSPowerSyncDatabaseOpenFactory` and `WASQLitePowerSyncDatabaseOpenFactory`.

### Patch Changes

- Updated dependencies [dca599f]
  - @powersync/common@1.13.0

## 1.1.0

### Minor Changes

- 590ee67: Added initial support for client parameters. These parameters can be specified as part of the `connect` method's options object.

### Patch Changes

- Updated dependencies [590ee67]
  - @powersync/common@1.12.0

## 1.0.2

### Patch Changes

- Updated dependencies [1b66145]
  - @powersync/common@1.11.1

## 1.0.1

### Patch Changes

- Updated dependencies [820a81d]
  - @powersync/common@1.11.0

## 1.0.0

### Major Changes

- 32dc7e3: Bump version for Stable release.

### Patch Changes

- e86e61d: Update PowerSync branding
- Updated dependencies [32dc7e3]
  - @powersync/common@1.10.0

## 0.8.1

### Patch Changes

- c3f29a1: Created a fix to resolve the issue where watched queries would not update after syncing upstream changes

## 0.8.0

### Minor Changes

- 7943626: Allow package to be used without web workers

### Patch Changes

- 48cc01c: Reinclude common package as a dependency

## 0.7.0

### Minor Changes

- 62e43aa: Improved import and usage of BSON library.

### Patch Changes

- 6b01811: Add @powersync/common as peer dependency
- Updated dependencies [62e43aa]
  - @powersync/common@1.9.0

## 0.6.1

### Patch Changes

- f5e42af: Introduced base tsconfig. SourceMaps are now excluded in dev and release publishes.
- Updated dependencies [f5e42af]
  - @powersync/common@1.8.1

## 0.6.0

### Minor Changes

- 9d1dc6f: Added support for WebSocket sync stream connections.

### Patch Changes

- 395ea24: Remove uuid dependency
- Updated dependencies [395ea24]
- Updated dependencies [9d1dc6f]
  - @powersync/common@1.8.0

## 0.5.3

### Patch Changes

- Updated dependencies [3c421ea]
  - @powersync/common@1.7.1

## 0.5.2

### Patch Changes

- Updated dependencies [c94be6a]
- Updated dependencies [2f1e034]
- Updated dependencies [21801b9]
  - @powersync/common@1.7.0

## 0.5.1

### Patch Changes

- ffe37cf: Update package names from @journey-apps/powersync- to @powersync/
- Updated dependencies [b902077]
- Updated dependencies [ffe37cf]
- Updated dependencies [f9b9a96]
  - @powersync/common@1.6.1

## 0.5.0

### Minor Changes

- 3aaee03: Added support for Full text search out of the box and enabled recursive triggers.

### Patch Changes

- Updated dependencies [3aaee03]
  - @journeyapps/powersync-sdk-common@1.6.0

## 0.4.1

### Patch Changes

- Updated dependencies [8cc1337]
  - @journeyapps/powersync-sdk-common@1.5.1

## 0.4.0

### Minor Changes

- 8f7caa5: Added batch execution functionality to the web and react-native SDKs. This feature allows a SQL statement with multiple parameters to be executed in a single transaction, improving performance and consistency.

### Patch Changes

- 6c43ec6: Fixed shared sync broadcast logger sanitization and error handling. Added ability to disabled broadcast logging in `WebPowerSyncFlags`.
- Updated dependencies [8f7caa5]
- Updated dependencies [6c43ec6]
  - @journeyapps/powersync-sdk-common@1.5.0

## 0.3.3

### Patch Changes

- Updated dependencies [fd7ebc8]
  - @journeyapps/powersync-sdk-common@1.4.0

## 0.3.2

### Patch Changes

- 8fc2164: Minor code cleanup for shared sync worker.
- Updated dependencies [8fc2164]
  - @journeyapps/powersync-sdk-common@1.3.2

## 0.3.1

### Patch Changes

- 37e266d: Added some serialization checks for broadcasted logs from shared web worker. Unserializable items will return a warning.
- 77b3078: Reduce JS bundle size
- 37e266d: Fixed issue where SyncBucketStorage logs would not be broadcasted from the shared sync worker to individual tabs.
- Updated dependencies [37e266d]
- Updated dependencies [77b3078]
  - @journeyapps/powersync-sdk-common@1.3.1

## 0.3.0

### Minor Changes

- 1aed928: Fix PowerSyncBackendConnector.fetchCredentials type to allow returning null
- aede9e7: Improved multiple tab syncing by unloading stream and sync bucket adapter functionality to shared webworker.

### Patch Changes

- Updated dependencies [1aed928]
- Updated dependencies [aede9e7]
  - @journeyapps/powersync-sdk-common@1.3.0

## 0.2.3

### Patch Changes

- e472f17: Change to use lib instead of dist build folder

## 0.2.2

### Patch Changes

- 69592d0: Fixed issue on NextJS 14.1.0 where shared sync web worker would fail to initialize.
- Updated dependencies [1229e52]
- Updated dependencies [69592d0]
- Updated dependencies [69592d0]
  - @journeyapps/powersync-sdk-common@1.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a0e739e]
  - @journeyapps/powersync-sdk-common@1.2.1

## 0.2.0

### Minor Changes

- d20386c: Updated common SDK. Changes <https://github.com/powersync-ja/powersync-js/pull/46>

## 0.1.3

### Patch Changes

- 412937f: Fixed watched queries not updating due to race condition when opening multiple WA-SQLite connections due to initiating multiple PowerSync instances simultaneously.

## 0.1.2

### Patch Changes

- 7fb9df2: Fix bug where opening multiple WA-SQLite instances would erase DB table change watches.
- 7fb9df2: Update common SDK dependency to v1.0.1: Improved connector CRUD uploads to be triggered whenever an internal CRUD operation change is triggered. Improved CRUD upload debouncing to rather use a throttled approach - executing multiple continuous write/CRUD operations will now trigger a connector upload at most (every) 1 second (by default).

## 0.1.1

### Patch Changes

- 0e17713: Added ignore directives for Vite to enable bundling the workers correctly.

## 0.1.0

### Minor Changes

- 1fa25e6: Added mock SSR implementation for sync stream client.
  Added better worker and multiple tabs support.
  Added support for Android (without multiple tab support).
  Fixed race conditions in Safari by disabling Shared web workers (multiple tab support).

## 0.0.3

### Patch Changes

- 0bc3758: Improved Server Side Rendering support: Client now does not throw exceptions if used Server Side. DB calls will return empty results, allowing pages to be constructed server side and hydrated with data on the client side.

  Improved TypeScript typings from `@journeyapps/wa-sqlite`.

## 0.0.2

### Patch Changes

- 5d9cbb9: Update package readme

## 0.0.1

### Patch Changes

- af78f76: Initial Alpha version
