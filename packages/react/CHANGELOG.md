# @powersync/react

## 2.3.1

### Patch Changes

- 2f9b426: Stop `useQuery` without `streams` from subscribing to the sync status, so it no longer re-renders on every status change. Closes https://github.com/powersync-ja/powersync-js/issues/1207.

## 2.3.0

### Minor Changes

- 0c8dd09: Add 'active' parameter to useQuery.

### Patch Changes

- Updated dependencies [4872d07]
- Updated dependencies [9e38386]
  - @powersync/common@2.5.1

## 2.2.1

### Patch Changes

- 7098ed1: Log errors from watched queries with the PowerSync database's logger. Failures such as invalid SQL or a missing table previously only surfaced on the query state, so `useQuery` appeared to silently do nothing. Queries whose listeners register an `onError` handler are left alone, since those report errors themselves.

## 2.2.0

### Minor Changes

- 8327200: Add `usePowerSyncOrNull()` and `useStatusOrNull()` hooks returning null instead of throwing when no database is in context.

### Patch Changes

- Updated dependencies [109de2c]
- Updated dependencies [9be90b3]
- Updated dependencies [d6a9cb4]
- Updated dependencies [59f1618]
  - @powersync/common@2.5.0

## 2.1.0

### Minor Changes

- 582babe: Passing sync streams to suspending hooks now causes a deprecation warning. This was already non-functional before.
- 2a62930: Add `fetchReason` to the `useQuery` result. While `isFetching` is true it is `'initial'`, `'tables-changed'` or `'settings-changed'`, so a parameter change (the previous query's rows are still returned) can be told apart from a refetch of the same query.

### Patch Changes

- 582babe: Calling `refresh` on a `useQuery` with `runQueryOnce` no longer resets `isLoading`, it only sets `isFetching` while the query runs again.
- 774ecf9: Refactor `useQuery` hook to react to parameter changes more consistently.
- Updated dependencies [fe8ad22]
  - @powersync/common@2.4.0

## 2.0.2

### Patch Changes

- 7bae50c: Fix watched `useQuery` hook leaking listeners in strict mode.
- Updated dependencies [3d0d5c4]
- Updated dependencies [7bae50c]
  - @powersync/common@2.3.1

## 2.0.1

### Patch Changes

- 3d0e2a3: Forward `throttleMs` from `useQuery` to the underlying watched query. It was accepted by the options type but never passed on, so the default 30ms throttle always applied.
- Updated dependencies [a07998d]
  - @powersync/common@2.2.0

## 2.0.0

### Major Changes

- 299adaf: Breaking: Remove `usePowerSyncQuery` and `usePowerSyncWatchedQuery` (use `useQuery` instead) and `usePowerSyncStatus` (use `useStatus` instead).

### Patch Changes

- Updated dependencies [ce608a0]
- Updated dependencies [57373f9]
- Updated dependencies [299adaf]
- Updated dependencies [5650e7f]
- Updated dependencies [2c3370d]
- Updated dependencies [06db9d8]
  - @powersync/common@2.0.0

## 1.10.0

### Minor Changes

- ccf16f0: Added `useSyncStreams` hook that allows you to manage a variable number of sync streams, compared to the existing `useSyncStream` hook intended for the one and only one use case.
  Updated `useSyncStream` and `useAllSyncStreamsHaveSynced` to use this hook internally to simplify their implementations.

### Patch Changes

- Updated dependencies [4b957f0]
  - @powersync/common@1.51.0

## 1.9.1

### Patch Changes

- 1bbba11: Fixed an issue where if a `useQuery` hook was waiting for a sync stream, the result sometimes omitted fields that should always be present according to the TypeScript typing.
- Updated dependencies [eac163a]
- Updated dependencies [8f8ef1c]
  - @powersync/common@1.50.0

## 1.9.0

### Minor Changes

- a5d6964: Exporting `useAllSyncStreamsHaveSynced()` member.

## 1.8.3

### Patch Changes

- c506299: Enable trusted publishing for the PowerSync SDK.
- 569cb41: Return cached information from `useSyncStream` if available, potentially reducing flicker.
- Updated dependencies [d86799a]
- Updated dependencies [c506299]
- Updated dependencies [8dee8d7]
  - @powersync/common@1.47.0

## 1.8.2

### Patch Changes

- 3e4a25c: Don't minify releases, enable source maps.
- Updated dependencies [3e4a25c]
  - @powersync/common@1.41.1

## 1.8.1

### Patch Changes

- 3008dbc: Allow using `db.syncStream()` instances in `useQuery` hooks.
- Updated dependencies [c2bc2c1]
  - @powersync/common@1.40.0

## 1.8.0

### Minor Changes

- 7a5aaf5: Add hooks for sync streams

### Patch Changes

- d8236aa: Fix "order and size of this array must remain constant" warning.
- Updated dependencies [eff8cbf]
  - @powersync/common@1.39.0

## 1.7.4

### Patch Changes

- a0ee132: - Fixed bug where the `useQuery` reported `error` state would not clear after updating the query to a valid query.
  - Fixed bug where `useQuery` `isFetching` status would not immediately be reported as true when the query has changed.
- Updated dependencies [a0ee132]
- Updated dependencies [ba72a58]
  - @powersync/common@1.38.1

## 1.7.3

### Patch Changes

- b1aca34: Fixed issue where `useQuery()` would not correctly trigger a new execution when the query or parameters changed while using StrictMode.
- Updated dependencies [ce40042]
- Updated dependencies [9003153]
- Updated dependencies [4d532d4]
  - @powersync/common@1.38.0

## 1.7.2

### Patch Changes

- c191989: Fix regression in useQuery where updating the supplied query parameters would not update the underlaying query.

## 1.7.1

### Patch Changes

- 8decd49: Refactor useQuery hook to avoid calling internal hooks conditionally.
- Updated dependencies [876c550]
- Updated dependencies [c910c66]
- Updated dependencies [9e3e3a5]
  - @powersync/common@1.37.0

## 1.7.0

### Minor Changes

- 7ad251a: Updated package exports to reflect ESM nature.
- 7ad251a: Update package exports to reflect ESM exports.

### Patch Changes

- dce523a: Fixed regression in useSuspendingQuery where `releaseHold is not a function` could be thrown during rendering.
- Updated dependencies [7609155]
- Updated dependencies [7ad251a]
- Updated dependencies [7f2c53d]
  - @powersync/common@1.36.0

## 1.6.0

### Minor Changes

- c7d2b53: - [Internal] Updated implementation to use shared `WatchedQuery` implementation.
- c7d2b53: - Added the ability to limit re-renders by specifying a `rowComparator` for query results. The `useQuery` hook will only emit `data` changes when the data has changed.

  ```javascript
  // The data here will maintain previous object references for unchanged items.
  const { data } = useQuery('SELECT * FROM lists WHERE name = ?', ['aname'], {
    rowComparator: {
      keyBy: (item) => item.id,
      compareBy: (item) => JSON.stringify(item)
    }
  });
  ```

  - Added the ability to subscribe to an existing instance of a `WatchedQuery`

  ```jsx
  import { useWatchedQuerySubscription } from '@powersync/react';

  const listsQuery = powerSync
    .query({
      sql: `SELECT * FROM lists`
    })
    .differentialWatch();

  export const ListsWidget = (props) => {
    const { data: lists } = useWatchedQuerySubscription(listsQuery);

    return (
      <div>
        {lists.map((list) => (
          <div key={list.id}>{list.name}</div>
        ))}
      </div>
    );
  };
  ```

### Patch Changes

- 6b38551: Fix a warning about raw tables being used when they're not.
- Updated dependencies [319012e]
- Updated dependencies [c7d2b53]
- Updated dependencies [6b38551]
- Updated dependencies [a1abb15]
  - @powersync/common@1.35.0

## 1.5.3

### Patch Changes

- 6807df6: Using newly exposed logger from AbstractPowerSyncDatabase to have controlled logging instead of using console based logging.
- Updated dependencies [6807df6]
- Updated dependencies [e71dc94]
- Updated dependencies [f40ecf9]
  - @powersync/common@1.28.0

## 1.5.2

### Patch Changes

- fcb9d58: Fixed an issue with `useQuery` where initial query/parameter changes could cause a race condition if the first query took long.

## 1.5.1

### Patch Changes

- 7b49661: Queries will recalculate dependent tables if schema is updated.
- Updated dependencies [7b49661]
  - @powersync/common@1.21.0

## 1.5.0

### Minor Changes

- 2b0466f: Added `useSuspenseQuery` hook, allowing queries to suspend instead of returning `isLoading`/`isFetching` state.

### Patch Changes

- c8658ca: Fixed `useQuery()`'s' `isFetching` value staying true when used in react-native environment.

## 1.4.5

### Patch Changes

- f8ac369: Ensuring that `useQuery`'s `isFetching` becomes true immediately after the query changes.

## 1.4.4

### Patch Changes

- 70a70d5: Fixed issue with `useQuery` not supporting dynamic query parameters.
- Updated dependencies [9dea1b9]
  - @powersync/common@1.19.0

## 1.4.3

### Patch Changes

- 245bef5: Ensuring sourcemaps are not included for packages.
- Updated dependencies [944ee93]
- Updated dependencies [245bef5]
  - @powersync/common@1.18.1

## 1.4.2

### Patch Changes

- 02f0ce7: Updated dependencies.
- Updated dependencies [02f0ce7]
- Updated dependencies [7428f39]
- Updated dependencies [367d65d]
  - @powersync/common@1.18.0

## 1.4.1

### Patch Changes

- a65cd8c: chore: Added `isLoading` example to README
- c04ecfc: React and Vue helpers should execute queries from compatible query executor methods. This should allow Kysely queries with plugins to function correctly.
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

## 1.4.0

### Minor Changes

- 02ae5de: Prebundling dependencies with the aim of reducing the need for polyfills.

### Patch Changes

- Updated dependencies [32e342a]
- Updated dependencies [02ae5de]
  - @powersync/common@1.15.0

## 1.3.8

### Patch Changes

- 843cfec: revert peer dep change
- Updated dependencies [05f3dbd]
  - @powersync/common@1.14.0

## 1.3.7

### Patch Changes

- Updated dependencies [44c568b]
  - @powersync/common@1.13.1

## 1.3.6

### Patch Changes

- 31c61b9: Change @powersync/common peerDep to ^

## 1.3.5

### Patch Changes

- 48cc01c: Reinclude common package as a dependency

## 1.3.4

### Patch Changes

- 6b01811: Add @powersync/common as peer dependency
- Updated dependencies [62e43aa]
  - @powersync/common@1.9.0

## 1.3.3

### Patch Changes

- f5e42af: Introduced base tsconfig. SourceMaps are now excluded in dev and release publishes.
- Updated dependencies [f5e42af]
  - @powersync/common@1.8.1

## 1.3.2

### Patch Changes

- Updated dependencies [395ea24]
- Updated dependencies [9d1dc6f]
  - @powersync/common@1.8.0

## 1.3.1

### Patch Changes

- Updated dependencies [3c421ea]
  - @powersync/common@1.7.1

## 1.3.0

### Minor Changes

- c94be6a: Allow compilable queries to be used as hook arguments
- d62f367: Deprecate usePowerSyncStatus, usePowerSyncQuery and usePowerSyncWatchedQuery in favor of useQuery and useStatus

### Patch Changes

- Updated dependencies [c94be6a]
- Updated dependencies [2f1e034]
- Updated dependencies [21801b9]
  - @powersync/common@1.7.0

## 1.2.0

### Minor Changes

- 385edf8: Add `usePowerSyncStatus` hook

### Patch Changes

- ffe37cf: Update package names from @journey-apps/powersync- to @powersync/
- Updated dependencies [b902077]
- Updated dependencies [ffe37cf]
- Updated dependencies [f9b9a96]
  - @powersync/common@1.6.1

## 1.1.3

### Patch Changes

- Updated dependencies [3aaee03]
  - @journeyapps/powersync-sdk-common@1.6.0

## 1.1.2

### Patch Changes

- Updated dependencies [8cc1337]
  - @journeyapps/powersync-sdk-common@1.5.1

## 1.1.1

### Patch Changes

- Updated dependencies [8f7caa5]
- Updated dependencies [6c43ec6]
  - @journeyapps/powersync-sdk-common@1.5.0

## 1.1.0

### Minor Changes

- 9bf5a76: No longer using the async iterator version of the watch method for the usePowerSyncWatchedQuery hook, using the callback version instead.

### Patch Changes

- Updated dependencies [fd7ebc8]
  - @journeyapps/powersync-sdk-common@1.4.0

## 1.0.8

### Patch Changes

- Updated dependencies [8fc2164]
  - @journeyapps/powersync-sdk-common@1.3.2

## 1.0.7

### Patch Changes

- Updated dependencies [37e266d]
- Updated dependencies [77b3078]
  - @journeyapps/powersync-sdk-common@1.3.1

## 1.0.6

### Patch Changes

- Updated dependencies [1aed928]
- Updated dependencies [aede9e7]
  - @journeyapps/powersync-sdk-common@1.3.0

## 1.0.5

### Patch Changes

- Updated dependencies [1229e52]
- Updated dependencies [69592d0]
- Updated dependencies [69592d0]
  - @journeyapps/powersync-sdk-common@1.2.2

## 1.0.4

### Patch Changes

- Updated dependencies [a0e739e]
  - @journeyapps/powersync-sdk-common@1.2.1

## 1.0.3

### Patch Changes

- Updated dependencies [dd13da4]
- Updated dependencies [dd13da4]
  - @journeyapps/powersync-sdk-common@1.2.0

## 1.0.2

### Patch Changes

- Updated dependencies [6983121]
  - @journeyapps/powersync-sdk-common@1.1.0

## 1.0.1

### Patch Changes

- Updated dependencies [9bc088d]
  - @journeyapps/powersync-sdk-common@1.0.1

## 1.0.0

### Major Changes

- c665b3f: Release out of beta to production ready

### Patch Changes

- Updated dependencies [c665b3f]
  - @journeyapps/powersync-sdk-common@1.0.0

## 0.1.3

### Patch Changes

- Updated dependencies [80441ca]
- Updated dependencies [1b612d7]
  - @journeyapps/powersync-sdk-common@0.1.4

## 0.1.2

### Patch Changes

- Updated dependencies [ba982eb]
  - @journeyapps/powersync-sdk-common@0.1.3

## 0.1.1

### Patch Changes

- 961f544: Fixed: Added correct typings for React hooks. Previously hooks would return `any`.
- Updated dependencies [280ab96]
  - @journeyapps/powersync-sdk-common@0.1.2

## 0.1.0

### Minor Changes

- 210de9d: Bump version for Beta release

### Patch Changes

- Updated dependencies [210de9d]
  - @journeyapps/powersync-sdk-common@0.1.0

## 0.0.2

### Patch Changes

- Updated dependencies [ca458d3]
- Updated dependencies [b125f75]
- Updated dependencies [ab9957b]
- Updated dependencies [413a4d0]
  - @journeyapps/powersync-sdk-common@0.0.2

## 0.0.1

### Patch Changes

- 5abb174: Fix issue with PowerSync React hooks that caused an infinite re-renders, when no `parameters` are provided
- 822bab9: Bump version to exit prerelease mode. Update SDK readme with known issues.
- Updated dependencies [aad52c8]
- Updated dependencies [822bab9]
  - @journeyapps/powersync-sdk-common@0.0.1
