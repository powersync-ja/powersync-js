# @powersync/react-native

## 2.4.5

### Patch Changes

- Updated dependencies [416fdc8]
- Updated dependencies [880dae2]
- Updated dependencies [23a9655]
- Updated dependencies [53682d7]
- Updated dependencies [9cad9aa]
- Updated dependencies [a864a6b]
  - @powersync/shared-internals@1.6.2
  - @powersync/react@2.3.1

## 2.4.4

### Patch Changes

- d69da97: Update PowerSync SQLite core extension version to 0.5.5 ([release notes](https://github.com/powersync-ja/powersync-sqlite-core/releases/tag/v0.5.5)).
- 3a24022: Fix type declarations under `"moduleResolution": "node16"` / `"nodenext"`: relative imports now include `.js` extensions, so exports like `PowerSyncDatabase` resolve.
  - @powersync/react@2.3.1

## 2.4.3

### Patch Changes

- Updated dependencies [2f9b426]
  - @powersync/react@2.3.1

## 2.4.2

### Patch Changes

- 4872d07: Managed tables (the `direct` table option) are now in [beta](https://docs.powersync.com/resources/feature-status).
- Updated dependencies [0c8dd09]
- Updated dependencies [4872d07]
- Updated dependencies [9e38386]
  - @powersync/react@2.3.0
  - @powersync/common@2.5.1
  - @powersync/shared-internals@1.6.1

## 2.4.1

### Patch Changes

- cd6f786: Hand core diagnostics events to PowerSync DevTools.
- 36c071a: Configure the op-sqlite read connections concurrently during initialization instead of one after another, reducing time to database readiness on cold start.
- Updated dependencies [a73f3a6]
- Updated dependencies [7098ed1]
  - @powersync/shared-internals@1.6.0
  - @powersync/react@2.2.1

## 2.4.0

### Minor Changes

- 109de2c: Add `Authenticator` and `MutationUploader` types, and overloads of `connect()` allowing to connect in download-only and upload-only mode.

### Patch Changes

- 325cb95: Add an `sdkName` getter to the database that names the SDK package, for development tooling.
- 7d5255f: Update PowerSync SQLite core extension version to 0.5.4 ([release notes](https://github.com/powersync-ja/powersync-sqlite-core/releases/tag/v0.5.4)).
- Updated dependencies [325cb95]
- Updated dependencies [109de2c]
- Updated dependencies [7600425]
- Updated dependencies [d1cec54]
- Updated dependencies [9be90b3]
- Updated dependencies [8327200]
- Updated dependencies [11a6bf3]
- Updated dependencies [7d5255f]
- Updated dependencies [d6a9cb4]
- Updated dependencies [59f1618]
- Updated dependencies [9fe7e5f]
  - @powersync/shared-internals@1.5.0
  - @powersync/common@2.5.0
  - @powersync/react@2.2.0

## 2.3.3

### Patch Changes

- f6a7dd3: Send a `User-Agent` header on the WebSocket handshake used for sync connections, matching the Node.js SDK. This fixes connections to self-hosted PowerSync service deployments behind proxies or WAF rules that reject requests without a `User-Agent` header.

## 2.3.2

### Patch Changes

- 4aae81d: Load `@op-engineering/op-sqlite` lazily to avoid importing it on incompatible platforms like Expo Go.
- Updated dependencies [582babe]
- Updated dependencies [774ecf9]
- Updated dependencies [20ea996]
- Updated dependencies [fe8ad22]
- Updated dependencies [fe8ad22]
- Updated dependencies [5a8ed5e]
- Updated dependencies [582babe]
- Updated dependencies [2a62930]
- Updated dependencies [1a209a0]
  - @powersync/react@2.1.0
  - @powersync/shared-internals@1.4.0
  - @powersync/common@2.4.0

## 2.3.1

### Patch Changes

- Updated dependencies [7bae50c]
- Updated dependencies [3d0d5c4]
- Updated dependencies [7bae50c]
  - @powersync/react@2.0.2
  - @powersync/common@2.3.1
  - @powersync/shared-internals@1.3.1

## 2.3.0

### Minor Changes

- 9c8f1e3: Add `DisconnectAndClearOptions.soft` to clear data from public tables while keeping an internal sync for a faster next sync.

### Patch Changes

- Updated dependencies [9c8f1e3]
- Updated dependencies [7c80576]
- Updated dependencies [7c80576]
- Updated dependencies [7c80576]
  - @powersync/shared-internals@1.3.0
  - @powersync/common@2.3.0
  - @powersync/react@2.0.1

## 2.2.1

### Patch Changes

- eaeb6a4: Update PowerSync SQLite core extension to version 0.5.3.
- 70e292b: Android: Support `android.builtInKotlin=true` with Android Gradle Plugin version 9 or later.
- Updated dependencies [7223ab2]
  - @powersync/common@2.2.1
  - @powersync/react@2.0.1
  - @powersync/shared-internals@1.2.0

## 2.2.0

### Minor Changes

- c6e7343: Add experimental support for Swift Package Manager builds (requires React Native version 0.87.0 or later).
- a07998d: Add `requestCheckpoint()` to `PowerSyncDatabase` to request an explicit sync acknowledgement.
  This feature requires a new `checkpointMode: 'requests'` option on `ConnectOptions` switching to a more
  efficient way to request checkpoints from the PowerSync service.

  For more details on this feature, see [Sync Catch-Up](https://docs.powersync.com/client-sdks/advanced/checkpoint-requests).

### Patch Changes

- Updated dependencies [aa1f171]
- Updated dependencies [a07998d]
- Updated dependencies [3d0e2a3]
  - @powersync/shared-internals@1.2.0
  - @powersync/common@2.2.0
  - @powersync/react@2.0.1

## 2.1.0

### Minor Changes

- 89e605d: For consistency with other platforms and better performance, use update hooks from the PowerSync SQLite core extension instead of registering them as JavaScript callbacks.

### Patch Changes

- Updated dependencies [5af3523]
  - @powersync/common@2.1.0
  - @powersync/react@2.0.0
  - @powersync/shared-internals@1.1.1

## 2.0.2

### Patch Changes

- Updated dependencies [c787aaf]
  - @powersync/shared-internals@1.1.1
  - @powersync/react@2.0.0

## 2.0.1

### Patch Changes

- 3d1fd84: Update PowerSync SQLite core extension to version 0.5.2.
- Updated dependencies [3d1fd84]
- Updated dependencies [669ba97]
- Updated dependencies [bc50ecc]
  - @powersync/shared-internals@1.1.0
  - @powersync/react@2.0.0

## 2.0.0

### Major Changes

- 57373f9: Remove the deprecated table v1 syntax. To create tables based on column arrays, use the new ResolvedTable class.
- 1a644f9: This release removes polyfills previously embedded into the React Native SDK to support
  older React Native versions.

  In particular, the following polyfills have been removed:
  - `TextEncoder` and `TextDecoder`: Support for `TextDecoder` has recently been added to React Native,
    and the SDK only uses it with very old PowerSync service versions as binary streams are preferred.
  - `react-native-fetch-api`: The package was effectively unmaintained. We now use `expo/fetch` as a default
    HTTP client. When unavailable, we fall back to the builtin `fetch` polyfill in React Native.
    Note that this doesn't support streams, so we recommend enabling `{ connectionMethod: SyncStreamConnectionMethod.WEB_SOCKET }` for non-Expo apps with PowerSync.
  - `ReadableStream`: We expect that `fetch` implementations correctly implement `Response.getReader()`.

- 299adaf: Remove `SQLOnChangeOptions.rawTableNames` and `WatchOnChangeHandler.onError` - both were already ignored before.
- 5650e7f: Rename `AbstractPowerSyncDatabase` to `CommonPowerSyncDatabase`, make it a TypeScript interface.

  `CrudEntry` is now a TypeScript interface, remove it's constructor and `CrudEntry.fromRow`.

  `SyncStatus` is no longer constructable in user code.

  Deprecate `DataFlowStatus`. Use fields on `SyncStatus` directly instead.

- 2c3370d: Make `DBAdapter` and `LockContext` abstract classes, refactor `QueryResult` to provide column names and raw data.
- 1a644f9: Remove support for React Native Quick SQLite (RNQS). Additionally, `OPSqliteOpenFactory` is now the default and part
  of the `@powersync/react-native` package.

  To upgrade, drop dependencies on `@powersync/op-sqlite`. If you've previously used RNQS, also add a dependency on
  `@op-engineering/op-sqlite`.

  If you've previously used a `OPSqliteOpenFactory`, all options are now available on the `PowerSyncDatabase`
  constructor directly:

  ```TypeScript
  // Before
  const db = new PowerSyncDatabase({
    database: new OPSqliteOpenFactory({dbFilename: 'test.db'})
  });

  // After
  const db = new PowerSyncDatabase({
    database: { dbFilename: 'test.db' }
  });
  ```

### Minor Changes

- 9caca19: Internal: Refactor remote to load WebSocket support lazily, reducing the size of the main PowerSync SDK.

### Patch Changes

- Updated dependencies [ce608a0]
- Updated dependencies [57373f9]
- Updated dependencies [299adaf]
- Updated dependencies [299adaf]
- Updated dependencies [5650e7f]
- Updated dependencies [2c3370d]
- Updated dependencies [06db9d8]
- Updated dependencies [6aef3ac]
  - @powersync/common@2.0.0
  - @powersync/react@2.0.0
  - @powersync/shared-internals@1.0.1

## 1.35.7

### Patch Changes

- Updated dependencies [115d736]
- Updated dependencies [bd0bc41]
  - @powersync/common@1.57.0
  - @powersync/react@1.10.0

## 1.35.6

### Patch Changes

- Updated dependencies [1c6e980]
- Updated dependencies [17e23df]
  - @powersync/common@1.56.0
  - @powersync/react@1.10.0

## 1.35.5

### Patch Changes

- Updated dependencies [123fb41]
- Updated dependencies [d8d2fd0]
  - @powersync/common@1.55.0
  - @powersync/react@1.10.0

## 1.35.4

### Patch Changes

- Updated dependencies [0ee8051]
- Updated dependencies [17869e7]
- Updated dependencies [93199a7]
  - @powersync/common@1.54.0
  - @powersync/react@1.10.0

## 1.35.3

### Patch Changes

- Updated dependencies [ac183c2]
  - @powersync/common@1.53.2
  - @powersync/react@1.10.0

## 1.35.2

### Patch Changes

- 6830f4a: Force React Native remote HTTP requests onto the text response path so RN 0.85 does not drop non-streaming response bodies.

## 1.35.1

### Patch Changes

- Updated dependencies [8704578]
  - @powersync/common@1.53.1
  - @powersync/react@1.10.0

## 1.35.0

### Minor Changes

- 739e21a: Remove support for the JavaScript sync client. The default Rust client is the only option starting from this version.

### Patch Changes

- c2d0f9e: Update PowerSync SQLite core extension to 0.4.12
- Updated dependencies [a0f527c]
- Updated dependencies [94c7c9f]
- Updated dependencies [f39badb]
- Updated dependencies [947ca21]
- Updated dependencies [838479e]
- Updated dependencies [5513fad]
- Updated dependencies [739e21a]
  - @powersync/common@1.53.0
  - @powersync/react@1.10.0

## 1.34.0

### Minor Changes

- 9cfca81: Simplify internal handling of HTTP streams.

### Patch Changes

- Updated dependencies [9cfca81]
  - @powersync/common@1.52.0
  - @powersync/react@1.10.0

## 1.33.1

### Patch Changes

- Updated dependencies [ccf16f0]
- Updated dependencies [4b957f0]
  - @powersync/react@1.10.0
  - @powersync/common@1.51.0

## 1.33.0

### Minor Changes

- 8f8ef1c: Remove `async-mutex` dependency in favor of internal implementation.

### Patch Changes

- Updated dependencies [1bbba11]
- Updated dependencies [eac163a]
- Updated dependencies [8f8ef1c]
  - @powersync/react@1.9.1
  - @powersync/common@1.50.0

## 1.32.0

### Minor Changes

- 42afb0e: Share common db adapter implementation logic.

### Patch Changes

- Updated dependencies [8ff6b3e]
- Updated dependencies [42afb0e]
  - @powersync/common@1.49.0
  - @powersync/react@1.9.0

## 1.31.0

### Minor Changes

- 6c855cd: Improve raw tables by making `put` and `delete` statements optional if a local name is given.

### Patch Changes

- Updated dependencies [6c855cd]
  - @powersync/common@1.48.0
  - @powersync/react@1.9.0

## 1.30.2

### Patch Changes

- Updated dependencies [a5d6964]
  - @powersync/react@1.9.0

## 1.30.1

### Patch Changes

- f0a36c9: Update PowerSync SQLite core extension to version 0.4.11.
  - @powersync/react@1.8.3

## 1.30.0

### Minor Changes

- d86799a: Deprecated @powersync/attachments in favor of enhanced and consistent attachment functionality built into @powersync/common and platform-specific SDKs

### Patch Changes

- c506299: Enable trusted publishing for the PowerSync SDK.
- Updated dependencies [d86799a]
- Updated dependencies [c506299]
- Updated dependencies [569cb41]
- Updated dependencies [8dee8d7]
  - @powersync/common@1.47.0
  - @powersync/react@1.8.3

## 1.29.0

### Minor Changes

- 8db47f3: [Internal] Improved BSON bundling process.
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
  - @powersync/react@1.8.2

## 1.28.1

### Patch Changes

- Updated dependencies [133f376]
  - @powersync/common@1.45.0
  - @powersync/react@1.8.2

## 1.28.0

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
  - @powersync/react@1.8.2

## 1.27.1

### Patch Changes

- Updated dependencies [9b82867]
  - @powersync/common@1.43.1
  - @powersync/react@1.8.2

## 1.27.0

### Minor Changes

- 507197f: Revert `event-iterator` externalization in `@powersync/common` rollup config. This now bundles `event-iterator` again in `@powersync/common`'s non Node.js export.

### Patch Changes

- Updated dependencies [507197f]
  - @powersync/common@1.43.0
  - @powersync/react@1.8.2

## 1.26.2

### Patch Changes

- Updated dependencies [66218b2]
- Updated dependencies [3af4a2c]
  - @powersync/common@1.42.0
  - @powersync/react@1.8.2

## 1.26.1

### Patch Changes

- 3e4a25c: Don't minify releases, enable source maps.
- Updated dependencies [3e4a25c]
  - @powersync/common@1.41.1
  - @powersync/react@1.8.2

## 1.26.0

### Minor Changes

- 2f8b30c: Populate Table `name` values in `schema.props` for Schemas created with typed `Table`s. e.g. `schema.props['some_table'].name` will contain the table name.

### Patch Changes

- Updated dependencies [2f8b30c]
  - @powersync/common@1.41.0
  - @powersync/react@1.8.1

## 1.25.1

### Patch Changes

- Updated dependencies [3008dbc]
- Updated dependencies [c2bc2c1]
  - @powersync/react@1.8.1
  - @powersync/common@1.40.0

## 1.25.0

### Minor Changes

- eff8cbf: Add alpha support for sync streams, allowing different sets of data to be synced dynamically.

### Patch Changes

- c78071f: Update core extension to 0.4.6
- Updated dependencies [eff8cbf]
- Updated dependencies [d8236aa]
- Updated dependencies [7a5aaf5]
  - @powersync/common@1.39.0
  - @powersync/react@1.8.0

## 1.24.3

### Patch Changes

- Updated dependencies [a0ee132]
- Updated dependencies [a0ee132]
- Updated dependencies [ba72a58]
  - @powersync/common@1.38.1
  - @powersync/react@1.7.4

## 1.24.2

### Patch Changes

- 9003153: Update core extension to 0.4.5
- Updated dependencies [ce40042]
- Updated dependencies [9003153]
- Updated dependencies [b1aca34]
- Updated dependencies [4d532d4]
  - @powersync/common@1.38.0
  - @powersync/react@1.7.3

## 1.24.1

### Patch Changes

- Updated dependencies [c191989]
  - @powersync/react@1.7.2

## 1.24.0

### Minor Changes

- c910c66: Add `getCrudTransactions()`, returning an async iterator of transactions. This can be used to batch transactions when uploading CRUD data.
- 9e3e3a5: Added SQLite trigger based table change tracking.

### Patch Changes

- 47294f2: Update PowerSync core extension to version 0.4.4
- Updated dependencies [876c550]
- Updated dependencies [c910c66]
- Updated dependencies [8decd49]
- Updated dependencies [9e3e3a5]
  - @powersync/common@1.37.0
  - @powersync/react@1.7.1

## 1.23.2

### Patch Changes

- Updated dependencies [dce523a]
- Updated dependencies [7609155]
- Updated dependencies [7ad251a]
- Updated dependencies [7f2c53d]
- Updated dependencies [7ad251a]
- Updated dependencies [7ad251a]
  - @powersync/react@1.7.0
  - @powersync/common@1.36.0

## 1.23.1

### Patch Changes

- 319012e: Fixed bug where a WebSocket connection timeout could cause an uncaught exception.
- 6b38551: Fix a warning about raw tables being used when they're not.
- Updated dependencies [319012e]
- Updated dependencies [c7d2b53]
- Updated dependencies [c7d2b53]
- Updated dependencies [6b38551]
- Updated dependencies [a1abb15]
- Updated dependencies [c7d2b53]
  - @powersync/common@1.35.0
  - @powersync/react@1.6.0

## 1.23.0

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
  - @powersync/react@1.5.3

## 1.22.2

### Patch Changes

- Updated dependencies [9b2bde3]
  - @powersync/common@1.33.2
  - @powersync/react@1.5.3

## 1.22.1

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
  - @powersync/react@1.5.3

## 1.22.0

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
- 450b2c9: Fix issues forwarding array buffers to Rust sync client.
- Updated dependencies [cbb20c0]
- Updated dependencies [7e8bb1a]
  - @powersync/common@1.33.0
  - @powersync/react@1.5.3

## 1.21.0

### Minor Changes

- 96ddd5d: Fixed issue where iOS WebSockets could fail to reconnect after a connection issue.
- 96ddd5d: Improved behaviour when connect is called multiple times in quick succession. Updating client parameters should now be more responsive.

### Patch Changes

- Updated dependencies [96ddd5d]
- Updated dependencies [96ddd5d]
- Updated dependencies [efc8ba9]
  - @powersync/common@1.32.0
  - @powersync/react@1.5.3

## 1.20.4

### Patch Changes

- Updated dependencies [b046ebe]
  - @powersync/common@1.31.1
  - @powersync/react@1.5.3

## 1.20.3

### Patch Changes

- Updated dependencies [0565a0a]
  - @powersync/common@1.31.0
  - @powersync/react@1.5.3

## 1.20.2

### Patch Changes

- 84cdd9d: Fixed issue where CRUD uploads could fail with the error

  ```
  Exception: require(_dependencyMap[11], "rea(...)/BlobManager").createFromOptions is not a function (it is undefined)
  ```

## 1.20.1

### Patch Changes

- Updated dependencies [2949d58]
- Updated dependencies [c30cbef]
  - @powersync/common@1.30.0
  - @powersync/react@1.5.3

## 1.20.0

### Minor Changes

- ed11438: Report progress information about downloaded rows. Sync progress is available through `SyncStatus.downloadProgress`.

### Patch Changes

- 4f68f6a: Update core extension version to 0.3.14
- Updated dependencies [ed11438]
  - @powersync/common@1.29.0
  - @powersync/react@1.5.3

## 1.19.3

### Patch Changes

- Updated dependencies [6807df6]
- Updated dependencies [6807df6]
- Updated dependencies [e71dc94]
- Updated dependencies [f40ecf9]
  - @powersync/react@1.5.3
  - @powersync/common@1.28.0

## 1.19.2

### Patch Changes

- Updated dependencies [720ad7a]
  - @powersync/common@1.27.1
  - @powersync/react@1.5.2

## 1.19.1

### Patch Changes

- Updated dependencies [b722378]
  - @powersync/common@1.27.0
  - @powersync/react@1.5.2

## 1.19.0

### Minor Changes

- f8fd814: Introduced `executeRaw` member to `RNQSDBAdapter` to match `DBAdapter` interface.
  It handles SQLite query results differently to `execute` - to preserve all columns, preventing duplicate column names from being overwritten.

  The implementation for RNQS will currently fall back to `execute`, preserving current behavior. Users requiring this functionality should migrate to `@powersync/op-sqlite`.

### Patch Changes

- Updated dependencies [f8fd814]
  - @powersync/common@1.26.0
  - @powersync/react@1.5.2

## 1.18.2

### Patch Changes

- 0c8ddda: Update package description
- fcb9d58: Fixed an issue with `useQuery` where initial query/parameter changes could cause a race condition if the first query took long.
- Updated dependencies [fcb9d58]
  - @powersync/react@1.5.2

## 1.18.1

### Patch Changes

- 17fc01e: Update core PowerSync SQLite extensions to 0.3.12
- Updated dependencies [76dfb06]
- Updated dependencies [3c595af]
- Updated dependencies [fe98172]
- Updated dependencies [85f0228]
  - @powersync/common@1.25.0
  - @powersync/react@1.5.1

## 1.18.0

### Minor Changes

- 893d42b: Introduced `fetchStrategy` option to connect, allowing you to choose either `buffered` or `sequential` for the Websocket connect option. Internally the functionality of `buffered` was used by default, but now it can be switched to the sequential mode. This changes the WebSocket sync queue to only process one sync event at a time, improving known keep-alive issues for lower-end hardware with minimal impact on sync performance.

### Patch Changes

- Updated dependencies [893d42b]
- Updated dependencies [0606ac2]
  - @powersync/common@1.24.0

## 1.17.0

### Minor Changes

- 0f28fb3: Add `retryDelayMs` and `crudUploadThrottleMs` to `connect` so that the values can be dynamically changed upon reconnecting.

### Patch Changes

- Updated dependencies [0f28fb3]
  - @powersync/common@1.23.0

## 1.16.3

### Patch Changes

- b38bcdb: Fixed an issue where the read and write locks were executing mutually exclusively. A read conccurent with a write or another read should correctly proceed instead of being blocked until the other lock has released.
- 2c86114: Update powersync-sqlite-core to 0.3.8 - Increase limit on number of columns per table to 1999.
- Updated dependencies [2c86114]
  - @powersync/common@1.22.2

## 1.16.2

### Patch Changes

- Updated dependencies [7a47778]
- Updated dependencies [4a262cd]
  - @powersync/common@1.22.1

## 1.16.1

### Patch Changes

- Updated dependencies [77a9ed2]
  - @powersync/common@1.22.0

## 1.16.0

### Minor Changes

- d1d740d: Update RNQS to v 2.2.0 for Expo 52 and RN 0.76 support

## 1.15.1

### Patch Changes

- fa26eb4: Update powersync-sqlite-core to 0.3.6 to fix issue with dangling rows

## 1.15.0

### Minor Changes

- 7b49661: Added `refreshSchema()` which will cause all connections to be aware of a schema change.

### Patch Changes

- Updated dependencies [7b49661]
- Updated dependencies [7b49661]
  - @powersync/common@1.21.0
  - @powersync/react@1.5.1

## 1.14.4

### Patch Changes

- 96f1a87: Improved `getCrudBatch` to use a default limit of 100 CRUD entries.
- Updated dependencies [96f1a87]
  - @powersync/common@1.20.2

## 1.14.3

### Patch Changes

- Updated dependencies [79d4211]
  - @powersync/common@1.20.1

## 1.14.2

### Patch Changes

- Updated dependencies [c8658ca]
- Updated dependencies [2b0466f]
  - @powersync/react@1.5.0

## 1.14.1

### Patch Changes

- a3f625e: Fix inline require for react-native-quick-sqlite

## 1.14.0

### Minor Changes

- 77e196d: Use powersync-sqlite-core 0.3.0 - faster incremental sync

### Patch Changes

- Updated dependencies [77e196d]
  - @powersync/common@1.20.0

## 1.13.0

### Minor Changes

- 9c140b5: Make `react-native-quick-sqlite` an optional dependency so that it can be used conditionally.

## 1.12.4

### Patch Changes

- Updated dependencies [f8ac369]
  - @powersync/react@1.4.5

## 1.12.3

### Patch Changes

- Updated dependencies [9dea1b9]
- Updated dependencies [70a70d5]
  - @powersync/common@1.19.0
  - @powersync/react@1.4.4

## 1.12.2

### Patch Changes

- 944ee93: Fixed issue where sequentially mutating the same row multiple times could cause the CRUD upload queue monitoring to think CRUD operations have not been processed correctly by the `BackendConnector` `uploadData` method.
- 245bef5: Ensuring sourcemaps are not included for packages.
- Updated dependencies [944ee93]
- Updated dependencies [245bef5]
  - @powersync/common@1.18.1
  - @powersync/react@1.4.3

## 1.12.1

### Patch Changes

- 02f0ce7: Updated dependencies.
- Updated dependencies [02f0ce7]
- Updated dependencies [7428f39]
- Updated dependencies [367d65d]
  - @powersync/common@1.18.0
  - @powersync/react@1.4.2

## 1.12.0

### Minor Changes

- 447f979: Use react-native-quick-sqlite 1.3.0 / powersync-sqlite-core 0.2.1.

### Patch Changes

- b4d64f0: Updated crypto.js vendor file to include fast-base64-decode dependency instead of bundling it.
- 892e172: fixed Flipper warning still showing if an HTTP request rejected due to an error.
- Updated dependencies [447f979]
- Updated dependencies [b1a76b3]
- Updated dependencies [e77b1ab]
- Updated dependencies [a65cd8c]
- Updated dependencies [c04ecfc]
- Updated dependencies [447f979]
- Updated dependencies [f202944]
- Updated dependencies [447f979]
- Updated dependencies [447f979]
- Updated dependencies [447f979]
- Updated dependencies [447f979]
  - @powersync/common@1.17.0
  - @powersync/react@1.4.1

## 1.11.0

### Minor Changes

- 9f95437: Updated default streaming connection method to use WebSockets

### Patch Changes

- Updated dependencies [9521e24]
- Updated dependencies [7d04f74]
- Updated dependencies [4fc1de3]
  - @powersync/common@1.16.2

## 1.10.1

### Patch Changes

- Updated dependencies [7668495]
  - @powersync/common@1.16.1

## 1.10.0

### Minor Changes

- 042589c: Added a warning if connector `uploadData` functions don't process CRUD items completely.

### Patch Changes

- Updated dependencies [042589c]
  - @powersync/common@1.16.0

## 1.9.0

### Minor Changes

- 02ae5de: Prebundling react-native dependencies with the aim of reducing the need for polyfills.

### Patch Changes

- Updated dependencies [02ae5de]
- Updated dependencies [32e342a]
- Updated dependencies [02ae5de]
  - @powersync/react@1.4.0
  - @powersync/common@1.15.0

## 1.8.4

### Patch Changes

- 843cfec: revert peer dep change
- Updated dependencies [843cfec]
- Updated dependencies [05f3dbd]
  - @powersync/react@1.3.8
  - @powersync/common@1.14.0

## 1.8.3

### Patch Changes

- Updated dependencies [44c568b]
  - @powersync/common@1.13.1
  - @powersync/react@1.3.7

## 1.8.2

### Patch Changes

- 31c61b9: Change @powersync/common peerDep to ^
- Updated dependencies [31c61b9]
  - @powersync/react@1.3.6

## 1.8.1

### Patch Changes

- 8d5b702: Updated dependencies

## 1.8.0

### Minor Changes

- dca599f: Improved constructor behavior of `PowerSyncDatabase` and logic for open factories. Deprecated `RNQSPowerSyncDatabaseOpenFactory` and `WASQLitePowerSyncDatabaseOpenFactory`.

### Patch Changes

- Updated dependencies [dca599f]
  - @powersync/common@1.13.0

## 1.7.2

### Patch Changes

- Updated dependencies [590ee67]
  - @powersync/common@1.12.0

## 1.7.1

### Patch Changes

- Updated dependencies [1b66145]
  - @powersync/common@1.11.1

## 1.7.0

### Minor Changes

- 820a81d: Fixed potentially using incorrect `fetch` implementation by directly depending on `react-native-fetch-api`

### Patch Changes

- Updated dependencies [820a81d]
  - @powersync/common@1.11.0

## 1.6.2

### Patch Changes

- e86e61d: Update PowerSync branding
- Updated dependencies [32dc7e3]
  - @powersync/common@1.10.0

## 1.6.1

### Patch Changes

- 48cc01c: Reinclude common package as a dependency
- Updated dependencies [48cc01c]
  - @powersync/react@1.3.5

## 1.6.0

### Minor Changes

- 62e43aa: Improved import and usage of BSON library.

### Patch Changes

- 6b01811: Add @powersync/common as peer dependency
- Updated dependencies [62e43aa]
- Updated dependencies [6b01811]
  - @powersync/common@1.9.0
  - @powersync/react@1.3.4

## 1.5.1

### Patch Changes

- f5e42af: Introduced base tsconfig. SourceMaps are now excluded in dev and release publishes.
- Updated dependencies [f5e42af]
  - @powersync/common@1.8.1
  - @powersync/react@1.3.3

## 1.5.0

### Minor Changes

- 9d1dc6f: Added support for WebSocket sync stream connections.

### Patch Changes

- 395ea24: Remove react-native-get-random-values dependency
- Updated dependencies [395ea24]
- Updated dependencies [9d1dc6f]
  - @powersync/common@1.8.0
  - @powersync/react@1.3.2

## 1.4.6

### Patch Changes

- Updated dependencies [3c421ea]
  - @powersync/common@1.7.1
  - @powersync/react@1.3.1

## 1.4.5

### Patch Changes

- Updated dependencies [c94be6a]
- Updated dependencies [2f1e034]
- Updated dependencies [21801b9]
- Updated dependencies [d62f367]
  - @powersync/common@1.7.0
  - @powersync/react@1.3.0

## 1.4.4

### Patch Changes

- bed3be5: Updated @journeyapps/react-native-quick-sqlite dependency.

## 1.4.3

### Patch Changes

- ffe37cf: Update package names from @journey-apps/powersync- to @powersync/
- b902077: Updated react-native-quick-sqlite dependency.
- Updated dependencies [385edf8]
- Updated dependencies [b902077]
- Updated dependencies [ffe37cf]
- Updated dependencies [f9b9a96]
  - @powersync/react@1.2.0
  - @powersync/common@1.6.1

## 1.4.2

### Patch Changes

- Updated dependencies [3aaee03]
  - @journeyapps/powersync-sdk-common@1.6.0
  - @journeyapps/powersync-react@1.1.3

## 1.4.1

### Patch Changes

- Updated dependencies [8cc1337]
  - @journeyapps/powersync-sdk-common@1.5.1
  - @journeyapps/powersync-react@1.1.2

## 1.4.0

### Minor Changes

- 8f7caa5: Added batch execution functionality to the web and react-native SDKs. This feature allows a SQL statement with multiple parameters to be executed in a single transaction, improving performance and consistency.

### Patch Changes

- Updated dependencies [8f7caa5]
- Updated dependencies [6c43ec6]
  - @journeyapps/powersync-sdk-common@1.5.0
  - @journeyapps/powersync-react@1.1.1

## 1.3.3

### Patch Changes

- Updated dependencies [9bf5a76]
- Updated dependencies [fd7ebc8]
  - @journeyapps/powersync-react@1.1.0
  - @journeyapps/powersync-sdk-common@1.4.0

## 1.3.2

### Patch Changes

- Updated dependencies [8fc2164]
  - @journeyapps/powersync-sdk-common@1.3.2
  - @journeyapps/powersync-react@1.0.8

## 1.3.1

### Patch Changes

- Updated dependencies [37e266d]
- Updated dependencies [77b3078]
  - @journeyapps/powersync-sdk-common@1.3.1
  - @journeyapps/powersync-react@1.0.7

## 1.3.0

### Minor Changes

- 1aed928: Fix PowerSyncBackendConnector.fetchCredentials type to allow returning null

### Patch Changes

- Updated dependencies [1aed928]
- Updated dependencies [aede9e7]
  - @journeyapps/powersync-sdk-common@1.3.0
  - @journeyapps/powersync-react@1.0.6

## 1.2.2

### Patch Changes

- Updated dependencies [1229e52]
- Updated dependencies [69592d0]
- Updated dependencies [69592d0]
  - @journeyapps/powersync-sdk-common@1.2.2
  - @journeyapps/powersync-react@1.0.5

## 1.2.1

### Patch Changes

- a0e739e: Fixed issue where SDK would fail to reconnect after disconnecting.
- Updated dependencies [a0e739e]
  - @journeyapps/powersync-sdk-common@1.2.1
  - @journeyapps/powersync-react@1.0.4

## 1.2.0

### Minor Changes

- dd13da4: Bumped powersync-sqlite-core to v0.1.6. dependant projects should:
  - Upgrade to `@journeyapps/react-native-quick-sqlite@1.1.1`
  - run `pod repo update && pod update` in the `ios` folder for updates to reflect.

### Patch Changes

- dd13da4: Added global locks for syncing connections. Added warning when creating multiple Powersync instances.
- Updated dependencies [dd13da4]
- Updated dependencies [dd13da4]
  - @journeyapps/powersync-sdk-common@1.2.0
  - @journeyapps/powersync-react@1.0.3

## 1.1.0

### Minor Changes

- 6983121: Added the ability to receive batched table updates from DB adapters.

### Patch Changes

- 6983121: Fixed watched queries from updating before writes have been commited on the write connection.
- Updated dependencies [6983121]
  - @journeyapps/powersync-sdk-common@1.1.0
  - @journeyapps/powersync-react@1.0.2

## 1.0.1

### Patch Changes

- Updated dependencies [9bc088d]
  - @journeyapps/powersync-sdk-common@1.0.1
  - @journeyapps/powersync-react@1.0.1

## 1.0.0

### Major Changes

- c665b3f: Release out of beta to production ready

### Patch Changes

- Updated dependencies [c665b3f]
- Updated dependencies [c665b3f]
  - @journeyapps/powersync-sdk-common@1.0.0
  - @journeyapps/powersync-react@1.0.0

## 0.1.4

### Patch Changes

- Updated dependencies [80441ca]
- Updated dependencies [1b612d7]
  - @journeyapps/powersync-sdk-common@0.1.4
  - @journeyapps/powersync-react@0.1.3

## 0.1.3

### Patch Changes

- Updated dependencies [ba982eb]
  - @journeyapps/powersync-sdk-common@0.1.3
  - @journeyapps/powersync-react@0.1.2

## 0.1.2

### Patch Changes

- 2c0a54f: Fixed: `get`, `getAll` and `getOptional` should execute inside a readLock for concurrency
- Updated dependencies [280ab96]
- Updated dependencies [961f544]
  - @journeyapps/powersync-sdk-common@0.1.2
  - @journeyapps/powersync-react@0.1.1

## 0.1.1

### Patch Changes

- Updated dependencies [2032643]
  - @journeyapps/powersync-sdk-common@0.1.1

## 0.1.0

### Minor Changes

- 210de9d: Bump version for Beta release

### Patch Changes

- Updated dependencies [210de9d]
  - @journeyapps/powersync-sdk-common@0.1.0
  - @journeyapps/powersync-react@0.1.0

## 0.0.2

### Patch Changes

- ca458d3: Updated logic to correspond with React Native Quick SQLite concurrent transactions. Added helper methods on transaction contexts.

  API changes include:
  - Removal of synchronous DB operations in transactions: `execute`, `commit`, `rollback` are now async functions. `executeAsync`, `commitAsync` and `rollbackAsync` have been removed.
  - Transaction contexts now have `get`, `getAll` and `getOptional` helpers.
  - Added a default lock timeout of 2 minutes to aide with potential recursive lock/transaction requests.

- ab9957b: Update README polyfill command.
- b125f75: Use default timeout in post streaming warning message. Update connectivity status on streaming messages.
- 413a4d0: Added better logging of streaming errors. Added warnings if Polyfills are not correctly configured.
- Updated dependencies [ca458d3]
- Updated dependencies [b125f75]
- Updated dependencies [ab9957b]
- Updated dependencies [413a4d0]
  - @journeyapps/powersync-sdk-common@0.0.2
  - @journeyapps/powersync-react@0.0.2

## 0.0.1

### Patch Changes

- aad52c8: Updated watched queries to trigger for local only tables.
- 822bab9: Bump version to exit prerelease mode. Update SDK readme with known issues.
- Updated dependencies [aad52c8]
- Updated dependencies [5abb174]
- Updated dependencies [822bab9]
  - @journeyapps/powersync-sdk-common@0.0.1
  - @journeyapps/powersync-react@0.0.1

## 0.0.1-alpha.2

### Patch Changes

- aad52c8: Updated watched queries to trigger for local only tables.
- Updated dependencies [aad52c8]
  - @journeyapps/powersync-sdk-common@0.0.1-alpha.1
