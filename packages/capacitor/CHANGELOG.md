# @powersync/capacitor

## 0.10.4

### Patch Changes

- c49acba: Support Android Gradle Plugin 9 (Capacitor 9). The plugin's release build type now uses `proguard-android-optimize.txt`, as AGP 9 rejects `proguard-android.txt`. The plugin also ships consumer R8 rules, so minified release builds (the Capacitor 9 default) no longer fail on missing annotation classes referenced by Tink, which `@capacitor-community/sqlite` brings in.
- Updated dependencies [416fdc8]
- Updated dependencies [880dae2]
- Updated dependencies [23a9655]
- Updated dependencies [53682d7]
- Updated dependencies [9cad9aa]
- Updated dependencies [a864a6b]
  - @powersync/shared-internals@1.6.2
  - @powersync/web@2.7.3

## 0.10.3

### Patch Changes

- d69da97: Update PowerSync SQLite core extension version to 0.5.5 ([release notes](https://github.com/powersync-ja/powersync-sqlite-core/releases/tag/v0.5.5)).
- Updated dependencies [d69da97]
  - @powersync/web@2.7.2

## 0.10.2

### Patch Changes

- 4872d07: Managed tables (the `direct` table option) are now in [beta](https://docs.powersync.com/resources/feature-status).
- 9e38386: Doc comments, log messages, error messages and README examples now describe authenticators and mutation uploaders alongside backend connectors. Also fixes Tauri README example: now connects with an authenticator and an uploader, since the backend connector is no longer supported.
- Updated dependencies [ad83c64]
- Updated dependencies [4872d07]
- Updated dependencies [9e38386]
- Updated dependencies [528118a]
  - @powersync/web@2.7.1
  - @powersync/shared-internals@1.6.1

## 0.10.1

### Patch Changes

- Updated dependencies [d937e80]
- Updated dependencies [a73f3a6]
- Updated dependencies [7098ed1]
- Updated dependencies [aba3d4a]
  - @powersync/web@2.7.0
  - @powersync/shared-internals@1.6.0

## 0.10.0

### Minor Changes

- 109de2c: Add `Authenticator` and `MutationUploader` types, and overloads of `connect()` allowing to connect in download-only and upload-only mode.

### Patch Changes

- 325cb95: Add an `sdkName` getter to the database that names the SDK package, for development tooling.
- 325cb95: Forward core diagnostics events on native platforms so PowerSync DevTools shows per-bucket download totals.
- 7d5255f: Update PowerSync SQLite core extension version to 0.5.4 ([release notes](https://github.com/powersync-ja/powersync-sqlite-core/releases/tag/v0.5.4)).
- Updated dependencies [bf54805]
- Updated dependencies [325cb95]
- Updated dependencies [109de2c]
- Updated dependencies [7600425]
- Updated dependencies [d1cec54]
- Updated dependencies [11a6bf3]
- Updated dependencies [7d5255f]
- Updated dependencies [d6a9cb4]
- Updated dependencies [d30ad72]
- Updated dependencies [7d5255f]
- Updated dependencies [59f1618]
- Updated dependencies [9fe7e5f]
  - @powersync/web@2.6.0
  - @powersync/shared-internals@1.5.0

## 0.9.4

### Patch Changes

- bb7bf4a: Internal optimization: Use text format to receive sync lines from PowerSync service.
- Updated dependencies [544c9ba]
- Updated dependencies [fe8ad22]
- Updated dependencies [20ea996]
- Updated dependencies [fe8ad22]
- Updated dependencies [5a8ed5e]
- Updated dependencies [1a209a0]
  - @powersync/web@2.5.0
  - @powersync/shared-internals@1.4.0

## 0.9.3

### Patch Changes

- Updated dependencies [7bae50c]
  - @powersync/shared-internals@1.3.1
  - @powersync/web@2.4.2

## 0.9.2

### Patch Changes

- 30ca5b6: Fix "database is locked (code 5)" on Android after the webview reloads (for example a live reload) while a write transaction was open.
- 9c8f1e3: Add `DisconnectAndClearOptions.soft` to clear data from public tables while keeping an internal sync for a faster next sync.
- Updated dependencies [9c8f1e3]
- Updated dependencies [7c80576]
- Updated dependencies [59212f1]
- Updated dependencies [7c80576]
- Updated dependencies [7c80576]
  - @powersync/shared-internals@1.3.0
  - @powersync/web@2.4.0

## 0.9.1

### Patch Changes

- eaeb6a4: Update PowerSync SQLite core extension to version 0.5.3.
- Updated dependencies [eaeb6a4]
  - @powersync/web@2.3.1
  - @powersync/shared-internals@1.2.0

## 0.9.0

### Minor Changes

- a07998d: Add `requestCheckpoint()` to `PowerSyncDatabase` to request an explicit sync acknowledgement.
  This feature requires a new `checkpointMode: 'requests'` option on `ConnectOptions` switching to a more
  efficient way to request checkpoints from the PowerSync service.

  For more details on this feature, see [Sync Catch-Up](https://docs.powersync.com/client-sdks/advanced/checkpoint-requests).

### Patch Changes

- Updated dependencies [aa1f171]
- Updated dependencies [a07998d]
  - @powersync/shared-internals@1.2.0
  - @powersync/web@2.3.0

## 0.8.2

### Patch Changes

- Updated dependencies [c787aaf]
  - @powersync/shared-internals@1.1.1
  - @powersync/web@2.1.1

## 0.8.1

### Patch Changes

- 3d1fd84: Make `@journeyapps/wa-sqlite` a regular dependency instead of a dev-dependency.
  When upgrading, you can remove that package from your dependencies if you don't import it directly in your project.
- Updated dependencies [3d1fd84]
- Updated dependencies [3d1fd84]
- Updated dependencies [669ba97]
- Updated dependencies [8d18368]
- Updated dependencies [8d18368]
- Updated dependencies [bc50ecc]
- Updated dependencies [d1b3622]
  - @powersync/web@2.1.0
  - @powersync/shared-internals@1.1.0

## 0.8.0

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
- 299adaf: Remove `SQLOnChangeOptions.rawTableNames` and `WatchOnChangeHandler.onError` - both were already ignored before.
- 5650e7f: Rename `AbstractPowerSyncDatabase` to `CommonPowerSyncDatabase`, make it a TypeScript interface.

  `CrudEntry` is now a TypeScript interface, remove it's constructor and `CrudEntry.fromRow`.

  `SyncStatus` is no longer constructable in user code.

  Deprecate `DataFlowStatus`. Use fields on `SyncStatus` directly instead.

- 2c3370d: Make `DBAdapter` and `LockContext` abstract classes, refactor `QueryResult` to provide column names and raw data.

### Patch Changes

- Updated dependencies [ce608a0]
- Updated dependencies [97358d0]
- Updated dependencies [57373f9]
- Updated dependencies [299adaf]
- Updated dependencies [5650e7f]
- Updated dependencies [45f4d61]
- Updated dependencies [9caca19]
- Updated dependencies [2c3370d]
- Updated dependencies [6aef3ac]
  - @powersync/web@2.0.0
  - @powersync/shared-internals@1.0.1

## 0.7.0

### Minor Changes

- befa2ae: Promote the Capacitor SDK from alpha to beta.

### Patch Changes

- @powersync/web@1.38.3

## 0.6.1

### Patch Changes

- 7b38faa: Fix Capacitor batch operations so they do not start a nested native transaction when executed inside PowerSync's write transaction wrapper.
  - @powersync/web@1.38.2

## 0.6.0

### Minor Changes

- 4fc12f9: Add Swift Package Manager support for iOS projects.

  This raises the minimum supported Capacitor version to Capacitor 8.

## 0.5.3

### Patch Changes

- c2d0f9e: Update PowerSync SQLite core extension to 0.4.12
- a656afa: The `PowerSyncDatabase.connect` method now defaults to using NDJSON-HTTP as the connection method when using the Capacitor Community SQLite driver. This avoids slow binary processing present in Capacitor Community SQLite and should significantly increase sync performance on native platforms.
- 26c2c24: Fixed "Error in reading buffer" error on iOS when connecting via WebSocket.
- Updated dependencies [1506543]
- Updated dependencies [c2d0f9e]
- Updated dependencies [c730604]
- Updated dependencies [838479e]
- Updated dependencies [739e21a]
- Updated dependencies [756a0cf]
  - @powersync/web@1.38.0

## 0.5.2

### Patch Changes

- 8f8ef1c: Remove `async-mutex` dependency in favor of internal implementation.
- Updated dependencies [45f427c]
- Updated dependencies [8f8ef1c]
  - @powersync/web@1.37.0

## 0.5.1

### Patch Changes

- 42afb0e: Share common db adapter implementation logic.
- Updated dependencies [42afb0e]
  - @powersync/web@1.36.0

## 0.5.0

### Minor Changes

- 6c855cd: Improve raw tables by making `put` and `delete` statements optional if a local name is given.

### Patch Changes

- Updated dependencies [6c855cd]
  - @powersync/web@1.35.0

## 0.4.1

### Patch Changes

- f0a36c9: Update PowerSync SQLite core extension to version 0.4.11.
- Updated dependencies [f0a36c9]
  - @powersync/web@1.34.0

## 0.4.0

### Minor Changes

- 8dee8d7: Removed `async-lock` dependency in favor of `async-mutex`.

### Patch Changes

- 8dee8d7: Fixed potential issue where extreme amounts of concurrent calls to `writeLock` could reject with the error "Too many pending tasks in queue"
- c506299: Enable trusted publishing for the PowerSync SDK.
- Updated dependencies [d86799a]
- Updated dependencies [ae3b188]
- Updated dependencies [c506299]
  - @powersync/web@1.33.0

## 0.3.0

### Minor Changes

- 25ece59: Improved ESM exports and module declarations. Importing these packages in SSR environments should no longer throw errors.

### Patch Changes

- Updated dependencies [25ece59]
- Updated dependencies [8db47f3]
- Updated dependencies [aaf6037]
- Updated dependencies [acf6b70]
- Updated dependencies [aaf6037]
  - @powersync/web@1.32.0

## 0.2.0

### Minor Changes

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

- 299c6dc: Update PowerSync SQLite core to v0.4.10
- Updated dependencies [299c6dc]
- Updated dependencies [616c2a1]
  - @powersync/web@1.30.0

## 0.1.3

### Patch Changes

- 4c66487: Fixed readTransaction method throwing "not allowed in read-only mode" errors
  - @powersync/web@1.28.2

## 0.1.2

### Patch Changes

- 3e4a25c: Don't minify releases, enable source maps.
- Updated dependencies [3e4a25c]
  - @powersync/web@1.28.1

## 0.1.1

### Patch Changes

- 58cf447: [Android] Fixed missing CMakeLists file error.
- fe71006: Updated limitations in README

## 0.1.0

### Minor Changes

- a6e3db4: Initial release

### Patch Changes

- Updated dependencies [2f8b30c]
  - @powersync/web@1.28.0
