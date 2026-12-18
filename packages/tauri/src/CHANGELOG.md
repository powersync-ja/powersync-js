# tauri-plugin-powersync

## 0.3.1

### Patch Changes

- d69da97: Update PowerSync SQLite core extension version to 0.5.5 ([release notes](https://github.com/powersync-ja/powersync-sqlite-core/releases/tag/v0.5.5)).

## 0.3.0

### Minor Changes

- a54a3f8: Update to version 0.2 of the `powersync` crate.

## 0.2.0

### Minor Changes

- c5c0619: Add `init_with_options` with `PowerSyncOptions`, allowing apps to configure the `reqwest::Client` used for sync requests (e.g. for custom TLS settings, timeouts or proxies).

## 0.1.1

### Patch Changes

- 6f14426: Allow binding boolean values (as `1` and `0`), matching the web SDK.
- a116520: Report `hasSynced`, `lastSyncedAt` and `priorityStatusEntries` in the sync status, which also makes `waitForFirstSync()` work.

## 0.1.0

### Minor Changes

- bb7e770: Support versions 0.1.x of the `powersync` crate.

## 0.0.6

### Patch Changes

- 3d1fd84: Update PowerSync SQLite core extension to version 0.5.2.

## 0.0.5

### Patch Changes

- 2c3370d: Make `DBAdapter` and `LockContext` abstract classes, refactor `QueryResult` to provide column names and raw data.

## 0.0.4

### Patch Changes

- c9ee11c: Dispatch events on the main thread.
- 7479b9a: Fix integer values being bound as doubles to prepared statements.
- ac03209: Fix PowerSync using invalid tauri event names.

## 0.0.3

### Patch Changes

- 19be4ce: Update feature status to alpha for Tauri SDK

## 0.0.2

### Patch Changes

- 3e6fac6: Initial release
