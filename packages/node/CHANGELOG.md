# @powersync/node

## 1.4.2

### Patch Changes

- Updated dependencies [416fdc8]
- Updated dependencies [880dae2]
- Updated dependencies [23a9655]
- Updated dependencies [53682d7]
- Updated dependencies [9cad9aa]
- Updated dependencies [a864a6b]
  - @powersync/shared-internals@1.6.2

## 1.4.1

### Patch Changes

- d69da97: Update PowerSync SQLite core extension version to 0.5.5 ([release notes](https://github.com/powersync-ja/powersync-sqlite-core/releases/tag/v0.5.5)).

## 1.4.0

### Minor Changes

- a3677cb: Add `journalSizeLimit` (default 6 MB) and `cacheSizeKb` (default 50 MB) options.

## 1.3.2

### Patch Changes

- 4872d07: Managed tables (the `direct` table option) are now in [beta](https://docs.powersync.com/resources/feature-status).
- Updated dependencies [4872d07]
- Updated dependencies [9e38386]
  - @powersync/common@2.5.1
  - @powersync/shared-internals@1.6.1

## 1.3.1

### Patch Changes

- Updated dependencies [a73f3a6]
- Updated dependencies [7098ed1]
  - @powersync/shared-internals@1.6.0

## 1.3.0

### Minor Changes

- 109de2c: Add `Authenticator` and `MutationUploader` types, and overloads of `connect()` allowing to connect in download-only and upload-only mode.

### Patch Changes

- 325cb95: Add an `sdkName` getter to the database that names the SDK package, for development tooling.
- 9b2270d: Fix errors on Node 26: Use `fetch` from `undici`, fix `NodeFileSystemAdapter.clear()` to avoid deprecated method.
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

## 1.2.0

### Minor Changes

- 9a05212: Forward core diagnostics events to PowerSync DevTools, so the Buckets tab shows per-bucket totals.

### Patch Changes

- Updated dependencies [20ea996]
- Updated dependencies [fe8ad22]
- Updated dependencies [fe8ad22]
- Updated dependencies [5a8ed5e]
- Updated dependencies [1a209a0]
  - @powersync/shared-internals@1.4.0
  - @powersync/common@2.4.0

## 1.1.1

### Patch Changes

- Updated dependencies [3d0d5c4]
- Updated dependencies [7bae50c]
  - @powersync/common@2.3.1
  - @powersync/shared-internals@1.3.1

## 1.1.0

### Minor Changes

- 9c8f1e3: Add `DisconnectAndClearOptions.soft` to clear data from public tables while keeping an internal sync for a faster next sync.

### Patch Changes

- Updated dependencies [9c8f1e3]
- Updated dependencies [7c80576]
- Updated dependencies [7c80576]
- Updated dependencies [7c80576]
  - @powersync/shared-internals@1.3.0
  - @powersync/common@2.3.0

## 1.0.1

### Patch Changes

- eaeb6a4: Update PowerSync SQLite core extension to version 0.5.3.
- Updated dependencies [7223ab2]
  - @powersync/common@2.2.1
  - @powersync/shared-internals@1.2.0

## 1.0.0

### Major Changes

- 92a6ec7: Mark package as stable.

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

## 0.21.0

### Minor Changes

- 5af3523: Add a streaming attachment transport (`AttachmentTransportAdapter`) and `AttachmentQueue.saveFileFromUri`, with native `createTransportAdapter` implementations for Node, Expo (SDK 56+), and React Native, so large files transfer without being buffered in JS memory.

### Patch Changes

- Updated dependencies [5af3523]
  - @powersync/common@2.1.0
  - @powersync/shared-internals@1.1.1

## 0.20.2

### Patch Changes

- Updated dependencies [c787aaf]
  - @powersync/shared-internals@1.1.1

## 0.20.1

### Patch Changes

- 3d1fd84: Update PowerSync SQLite core extension to version 0.5.2.
- Updated dependencies [3d1fd84]
- Updated dependencies [669ba97]
- Updated dependencies [bc50ecc]
  - @powersync/shared-internals@1.1.0

## 0.20.0

### Minor Changes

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
- 5650e7f: Rename `AbstractPowerSyncDatabase` to `CommonPowerSyncDatabase`, make it a TypeScript interface.

  `CrudEntry` is now a TypeScript interface, remove it's constructor and `CrudEntry.fromRow`.

  `SyncStatus` is no longer constructable in user code.

  Deprecate `DataFlowStatus`. Use fields on `SyncStatus` directly instead.

- 9caca19: Internal: Refactor remote to load WebSocket support lazily, reducing the size of the main PowerSync SDK.
- 2c3370d: Make `DBAdapter` and `LockContext` abstract classes, refactor `QueryResult` to provide column names and raw data.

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

## 0.19.2

### Patch Changes

- Updated dependencies [115d736]
- Updated dependencies [bd0bc41]
  - @powersync/common@1.57.0

## 0.19.1

### Patch Changes

- Updated dependencies [1c6e980]
- Updated dependencies [17e23df]
  - @powersync/common@1.56.0

## 0.19.0

### Minor Changes

- 693af13: Potentially breaking change: Remove CommonJS builds. The SDK can still be imported via `require()`, but some build tools might not handle this correctly.

### Patch Changes

- Updated dependencies [123fb41]
- Updated dependencies [d8d2fd0]
  - @powersync/common@1.55.0

## 0.18.8

### Patch Changes

- Updated dependencies [0ee8051]
- Updated dependencies [17869e7]
- Updated dependencies [93199a7]
  - @powersync/common@1.54.0

## 0.18.7

### Patch Changes

- Updated dependencies [ac183c2]
  - @powersync/common@1.53.2

## 0.18.6

### Patch Changes

- Updated dependencies [8704578]
  - @powersync/common@1.53.1

## 0.18.5

### Patch Changes

- c2d0f9e: Update PowerSync SQLite core extension to 0.4.12
- 947ca21: Fix `attempt to write a readonly database` error in `readTransaction`.
- 739e21a: Remove support for the JavaScript sync client. The default Rust client is the only option starting from this version.
- Updated dependencies [a0f527c]
- Updated dependencies [94c7c9f]
- Updated dependencies [f39badb]
- Updated dependencies [947ca21]
- Updated dependencies [838479e]
- Updated dependencies [5513fad]
- Updated dependencies [739e21a]
  - @powersync/common@1.53.0

## 0.18.4

### Patch Changes

- Updated dependencies [9cfca81]
  - @powersync/common@1.52.0

## 0.18.3

### Patch Changes

- 4b957f0: Internal: Refactor connection pool to use `Semaphore` from `@powersync/common`.
- Updated dependencies [4b957f0]
  - @powersync/common@1.51.0

## 0.18.2

### Patch Changes

- 8f8ef1c: Remove `async-mutex` dependency in favor of internal implementation.
- 93703a0: Fix crash when initializing with an external database adapter.
- Updated dependencies [eac163a]
- Updated dependencies [8f8ef1c]
  - @powersync/common@1.50.0

## 0.18.1

### Patch Changes

- 42afb0e: Share common db adapter implementation logic.
- Updated dependencies [8ff6b3e]
- Updated dependencies [42afb0e]
  - @powersync/common@1.49.0

## 0.18.0

### Minor Changes

- 6c855cd: Improve raw tables by making `put` and `delete` statements optional if a local name is given.

### Patch Changes

- Updated dependencies [6c855cd]
  - @powersync/common@1.48.0

## 0.17.1

### Patch Changes

- f0a36c9: Update PowerSync SQLite core extension to version 0.4.11.

## 0.17.0

### Minor Changes

- d86799a: Deprecated @powersync/attachments in favor of enhanced and consistent attachment functionality built into @powersync/common and platform-specific SDKs

### Patch Changes

- c506299: Enable trusted publishing for the PowerSync SDK.
- Updated dependencies [d86799a]
- Updated dependencies [c506299]
- Updated dependencies [8dee8d7]
  - @powersync/common@1.47.0

## 0.16.0

### Minor Changes

- acf6b70: The [Rust sync client](https://www.powersync.com/blog/speeding-up-powersync-with-a-sqlite-extension-written-in-rust) is now enabled by default.
  To keep using the JavaScript client implementation, pass `clientImplementation: SyncClientImplementation.JAVASCRIPT` in `options` when calling
  `PowerSync.connect`.

  Note that the JavaScript client will be removed in a future version of the SDK. If you choose to it due to issues with the Rust client, please
  file an issue or reach out to us.

### Patch Changes

- Updated dependencies [aaf6037]
- Updated dependencies [acf6b70]
- Updated dependencies [e39359d]
- Updated dependencies [41953bc]
- Updated dependencies [25ece59]
  - @powersync/common@1.46.0

## 0.15.2

### Patch Changes

- 133f376: DB operations will now throw a dedicated `ConnectionClosed` error when an attempt to perform an operation on a closed connection is made.
- Updated dependencies [133f376]
  - @powersync/common@1.45.0

## 0.15.1

### Patch Changes

- 84239b7: Fix loading `better-sqlite3` on CommonJS builds.

## 0.15.0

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

## 0.14.3

### Patch Changes

- Updated dependencies [9b82867]
  - @powersync/common@1.43.1

## 0.14.2

### Patch Changes

- Updated dependencies [507197f]
  - @powersync/common@1.43.0

## 0.14.1

### Patch Changes

- Updated dependencies [66218b2]
- Updated dependencies [3af4a2c]
  - @powersync/common@1.42.0

## 0.14.0

### Minor Changes

- b7a150a: Add support for concurrent read queries with Drizzle.

### Patch Changes

- 3e4a25c: Don't minify releases, enable source maps.
- d3808db: Throw when database is used after being closed.
- Updated dependencies [3e4a25c]
  - @powersync/common@1.41.1

## 0.13.0

### Minor Changes

- 2f8b30c: Populate Table `name` values in `schema.props` for Schemas created with typed `Table`s. e.g. `schema.props['some_table'].name` will contain the table name.

### Patch Changes

- b00e1ec: [`node:sqlite`] Prevent `database is locked` errors when instantiating the database.
- Updated dependencies [2f8b30c]
  - @powersync/common@1.41.0

## 0.12.0

### Minor Changes

- 688265f: Experimental support for integrating with node:sqlite.
- 688265f: Support custom better-sqlite3 forks (see an example for encryption in the README).
- aa90aa0: Pre-package all the PowerSync Rust extension binaries for all supported platforms and architectures in the NPM package `lib` folder. Install scripts are no longer required to download the PowerSync core.

  The binary files relevant to a specific architecture now have updated filenames. Custom code which previously referenced binary filenames requires updating. A helper function is available to automatically provide the correct filename.

  ```diff
  + import { getPowerSyncExtensionFilename } from '@powersync/node/worker.js';

  function resolvePowerSyncCoreExtension() {
  -  const platform = OS.platform();
  -  let extensionPath: string;
  -  if (platform === 'win32') {
  -    extensionPath = 'powersync.dll';
  -  } else if (platform === 'linux') {
  -    extensionPath = 'libpowersync.so';
  -  } else if (platform === 'darwin') {
  -    extensionPath = 'libpowersync.dylib';
  -  } else {
  -    throw 'Unknown platform, PowerSync for Node.js currently supports Windows, Linux and macOS.';
  -  }
  +  const extensionPath = getPowerSyncExtensionFilename();

    // This example uses copy-webpack-plugin to copy the prebuilt library over. This ensures that it is
    // available in packaged release builds.
    let libraryPath = path.resolve(__dirname, 'powersync', extensionPath);
  ```

- 688265f: Use upstream better-sqlite3 dependency instead of the PowerSync fork.

  After upgrading:
  1. Ensure you no longer depend on the `@powersync/better-sqlite3` package: `npm uninstall @powersync/better-sqlite3`.
  2. Unlike in older versions, the upstream `better-sqlite3` dependency is marked as optional since custom forks
     are supported too.
     Use `npm install better-sqlite3` to install it.

## 0.11.1

### Patch Changes

- Updated dependencies [c2bc2c1]
  - @powersync/common@1.40.0

## 0.11.0

### Minor Changes

- eff8cbf: Add alpha support for sync streams, allowing different sets of data to be synced dynamically.

### Patch Changes

- c78071f: Update core extension to 0.4.6
- Updated dependencies [eff8cbf]
  - @powersync/common@1.39.0

## 0.10.2

### Patch Changes

- Updated dependencies [a0ee132]
- Updated dependencies [ba72a58]
  - @powersync/common@1.38.1

## 0.10.1

### Patch Changes

- 9003153: Update core extension to 0.4.5
- Updated dependencies [ce40042]
- Updated dependencies [9003153]
- Updated dependencies [4d532d4]
  - @powersync/common@1.38.0

## 0.10.0

### Minor Changes

- c910c66: Add `getCrudTransactions()`, returning an async iterator of transactions. This can be used to batch transactions when uploading CRUD data.
- 9e3e3a5: Added SQLite trigger based table change tracking.

### Patch Changes

- 47294f2: Update PowerSync core extension to version 0.4.4
- Updated dependencies [876c550]
- Updated dependencies [c910c66]
- Updated dependencies [9e3e3a5]
  - @powersync/common@1.37.0

## 0.9.0

### Minor Changes

- 7ad251a: Added CJS specific type declarations.

### Patch Changes

- Updated dependencies [7609155]
- Updated dependencies [7ad251a]
- Updated dependencies [7f2c53d]
  - @powersync/common@1.36.0

## 0.8.1

### Patch Changes

- 6b38551: Fix a warning about raw tables being used when they're not.
- Updated dependencies [319012e]
- Updated dependencies [c7d2b53]
- Updated dependencies [6b38551]
- Updated dependencies [a1abb15]
  - @powersync/common@1.35.0

## 0.8.0

### Minor Changes

- ab33799: Add experimental support for raw tables, giving you full control over the table structure to sync into.
  While PowerSync manages tables as JSON views by default, raw tables have to be created by the application
  developer.

  For more information about raw tables, see [the documentation](https://docs.powersync.com/usage/use-case-examples/raw-tables).

- 810c6ad: Propagate logger from PowerSyncDatabase to streaming sync and remote implementations, and tweak some log messages.

### Patch Changes

- 9fb898d: Fixed an issue where `readLock` and `writeLock` calls were unnecessarily serialized due to a shared mutex. This did not affect individual calls to `get`, `getAll`, or `getOptional`.
- a9f6eba: Update PowerSync core extension to 0.4.2
- a1aa18c: Fix sync stream delays during CRUD upload.
- Updated dependencies [ab33799]
- Updated dependencies [810c6ad]
- Updated dependencies [a1aa18c]
- Updated dependencies [9fb898d]
  - @powersync/common@1.34.0

## 0.7.1

### Patch Changes

- Updated dependencies [9b2bde3]
  - @powersync/common@1.33.2

## 0.7.0

### Minor Changes

- 31e942f: Upgrade undici and use the default undici errors for WebSockets.

### Patch Changes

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

## 0.6.0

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

## 0.5.0

### Minor Changes

- 96ddd5d: Improved behaviour when connect is called multiple times in quick succession. Updating client parameters should now be more responsive.
- efc8ba9: Switch to undici WebSocket for Dispatcher and diagnostics_channel support. This now adds support for the `ALL_PROXY` environment variable by default, as well as `WSS_PROXY` for websocket connections.

### Patch Changes

- Updated dependencies [96ddd5d]
- Updated dependencies [96ddd5d]
- Updated dependencies [efc8ba9]
  - @powersync/common@1.32.0

## 0.4.5

### Patch Changes

- Updated dependencies [b046ebe]
  - @powersync/common@1.31.1

## 0.4.4

### Patch Changes

- 5eae93c: Fix CJS distributables not being published.

## 0.4.3

### Patch Changes

- 2e03dd6: Add a `main` entry to `package.json`. It will be ignored because the package uses conditional exports, but is required for tools like `pkg`.
- 2e03dd6: Support `@powersync/better-sqlite3` versions `0.2.x`.

## 0.4.2

### Patch Changes

- Updated dependencies [0565a0a]
  - @powersync/common@1.31.0

## 0.4.1

### Patch Changes

- Updated dependencies [2949d58]
- Updated dependencies [c30cbef]
  - @powersync/common@1.30.0

## 0.4.0

### Minor Changes

- ed11438: Report progress information about downloaded rows. Sync progress is available through `SyncStatus.downloadProgress`.

### Patch Changes

- 4f68f6a: Update core extension version to 0.3.14
- Updated dependencies [ed11438]
  - @powersync/common@1.29.0

## 0.3.0

### Minor Changes

- f40ecf9: Introduced support for specifying proxy environment variables for the connection methods. For HTTP it supports `HTTP_PROXY` or `HTTPS_PROXY`, and for WebSockets it supports `WS_PROXY` and `WSS_PROXY`.

### Patch Changes

- 6807df6: Using logger types from @powersync/common.
- Updated dependencies [6807df6]
- Updated dependencies [e71dc94]
- Updated dependencies [f40ecf9]
  - @powersync/common@1.28.0

## 0.2.2

### Patch Changes

- Updated dependencies [720ad7a]
  - @powersync/common@1.27.1

## 0.2.1

### Patch Changes

- 1c2ee86: Update README with common installation issues section
- Updated dependencies [b722378]
  - @powersync/common@1.27.0

## 0.2.0

### Minor Changes

- f8fd814: Introduced `executeRaw`, which processes SQLite query results differently to preserve all columns, preventing duplicate column names from being overwritten.

### Patch Changes

- 8c14e99: Include CommonJS distribution for this package.
- 2709a2e: Fix compilation errors on Windows.
- 2709a2e: Provide a more actionable error message when using the `dbLocation` option with a directory that doesn't exist.
- Updated dependencies [f8fd814]
  - @powersync/common@1.26.0

## 0.1.1

### Patch Changes

- 0c8ddda: Update package description
- 2551b40: Update readme to reflect alpha status.
- 7c118b6: Update readme to refer to Node.js docs

## 0.1.0

### Minor Changes

- 12c6649: Initial version
