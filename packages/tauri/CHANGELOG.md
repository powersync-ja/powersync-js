# @powersync/tauri-plugin

## 0.0.7

### Patch Changes

- 4872d07: Managed tables (the `direct` table option) are now in [beta](https://docs.powersync.com/resources/feature-status).
- 9e38386: Doc comments, log messages, error messages and README examples now describe authenticators and mutation uploaders alongside backend connectors. Also fixes Tauri README example: now connects with an authenticator and an uploader, since the backend connector is no longer supported.
- Updated dependencies [4872d07]
- Updated dependencies [9e38386]
  - @powersync/common@2.5.1
  - @powersync/shared-internals@1.6.1

## 0.0.6

### Patch Changes

- 3d1fd84: Update PowerSync SQLite core extension to version 0.5.2.
- Updated dependencies [3d1fd84]
- Updated dependencies [669ba97]
- Updated dependencies [bc50ecc]
  - @powersync/shared-internals@1.1.0

## 0.0.5

### Patch Changes

- 5650e7f: Rename `AbstractPowerSyncDatabase` to `CommonPowerSyncDatabase`, make it a TypeScript interface.

  `CrudEntry` is now a TypeScript interface, remove it's constructor and `CrudEntry.fromRow`.

  `SyncStatus` is no longer constructable in user code.

  Deprecate `DataFlowStatus`. Use fields on `SyncStatus` directly instead.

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

- 299adaf: Remove `SQLOnChangeOptions.rawTableNames` and `WatchOnChangeHandler.onError` - both were already ignored before.
- 2c3370d: Make `DBAdapter` and `LockContext` abstract classes, refactor `QueryResult` to provide column names and raw data.
- Updated dependencies [ce608a0]
- Updated dependencies [57373f9]
- Updated dependencies [299adaf]
- Updated dependencies [5650e7f]
- Updated dependencies [2c3370d]
- Updated dependencies [06db9d8]
- Updated dependencies [6aef3ac]
  - @powersync/common@2.0.0
  - @powersync/shared-internals@1.0.1

## 0.0.4

### Patch Changes

- 7479b9a: Fix integer values being bound as doubles to prepared statements.
- ac03209: Fix PowerSync using invalid tauri event names.

## 0.0.3

### Patch Changes

- 19be4ce: Update feature status to alpha for Tauri SDK

## 0.0.2

### Patch Changes

- 3e6fac6: Initial release
- Updated dependencies [4b957f0]
  - @powersync/common@1.51.0
