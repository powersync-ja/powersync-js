import { DifferentialWatchedQueryComparator, SQLOnChangeOptions, SyncSubscriptionDescription } from '@powersync/common';
import { UseSyncStreamOptions } from '../streams.js';

export interface HookWatchOptions extends Omit<SQLOnChangeOptions, 'signal'> {
  /**
   * An optional array of sync streams (with names and parameters) backing the query.
   *
   * When set, `useQuery` will subscribe to those streams (and automatically handle unsubscribing from them, too).
   *
   * If {@link QuerySyncStreamOptions.waitForStream} is set on a stream, `useQuery` will remain in a loading state until
   * that stream is marked as {@link SyncSubscriptionDescription.hasSynced}. This ensures the query is not missing rows
   * that haven't been downloaded.
   * Note however that after an initial sync, the query will not block itself while new rows are downloading. Instead,
   * consistent sync snapshots will be made available as they've been processed by PowerSync.
   */
  streams?: QuerySyncStreamOptions[];
  reportFetching?: boolean;
  /**
   * When set to `false`, the query is not compiled or executed and {@link streams} are not subscribed to. This is
   * useful to avoid the cost of watching queries for UI that isn't visible, e.g. screens in the background.
   *
   * While inactive, the hook reports `isLoading: false` and `isFetching: false`, and keeps reporting the last
   * successfully loaded `data` (or `[]` if the query hadn't loaded). When reactivated with the same SQL and parameters,
   * the query reloads in the background with `fetchReason: 'reactivated'` while still reporting the kept data.
   *
   * Not supported by `useSuspenseQuery`.
   *
   * @default true
   */
  active?: boolean;
}

/**
 * Additional options to control how `useQuery` behaves when subscribing to a stream.
 */
export interface QuerySyncStreamOptions extends UseSyncStreamOptions {
  /**
   * When set to `true`, a `useQuery` hook will remain in a loading state as long as the stream is resolving or
   * downloading for the first time (in other words, until {@link SyncSubscriptionDescription.hasSynced} is true).
   */
  waitForStream?: boolean;
}

export interface AdditionalOptions extends HookWatchOptions {
  runQueryOnce?: boolean;
}

export interface DifferentialHookOptions<RowType> extends HookWatchOptions {
  /**
   * Used to compare result sets.
   *
   * By default the hook will requery on any dependent table change. This will
   * emit a new hook result even if the result set has not changed.
   *
   * Specifying a {@link DifferentialWatchedQueryComparator} will remove emissions for
   * unchanged result sets.
   * Furthermore, emitted `data` arrays will preserve object references between result set emissions
   * for unchanged rows.
   * @example
   * ```javascript
   * {
   *  rowComparator: {
   *    keyBy: (item) => item.id,
   *    compareBy: (item) => JSON.stringify(item)
   *  }
   * }
   * ```
   */
  rowComparator?: DifferentialWatchedQueryComparator<RowType>;
}

/**
 * Adapts `useQuery` options for `useSuspenseQuery`, which doesn't support `streams` or `active`.
 */
type ForSuspense<T> = Omit<T, 'streams' | 'active'> & {
  /**
   * @deprecated Sync streams are not supported by `useSuspenseQuery` and are ignored. Use `useQuery` or
   * `useSyncStream` to subscribe to streams instead.
   */
  streams?: QuerySyncStreamOptions[];
};

/**
 * Options for `useSuspenseQuery`.
 */
export type SuspenseQueryOptions = ForSuspense<AdditionalOptions>;

/**
 * Options for `useSuspenseQuery` with a `rowComparator`.
 */
export type DifferentialSuspenseQueryOptions<RowType> = ForSuspense<DifferentialHookOptions<RowType>>;

/**
 * Why a `useQuery` hook is currently fetching.
 *
 * - `'initial'`: the first load of this query, `isLoading` is true as well.
 * - `refresh`: `QueryResult.refresh` was called.
 * - `'tables-changed'`: a table the query depends on changed and the same query is re-running. `data` is still current.
 * - `'settings-changed'`: the SQL, parameters or options changed. `data` still holds the previous query's rows until the
 *   updated query has produced its first result.
 * - `'reactivated'`: the query was set back to `active` after being inactive and is running again. `data` still holds
 *   the rows loaded before it was deactivated, which may be outdated, until the query has produced its first result.
 */
export type FetchReason = 'initial' | 'refresh' | 'tables-changed' | 'settings-changed' | 'reactivated';

export type ReadonlyQueryResult<RowType> = {
  readonly data: ReadonlyArray<Readonly<RowType>>;
  /**
   * Indicates the initial loading state (hard loading). Loading becomes false once the first set of results from the watched query is available or an error occurs.
   */
  readonly isLoading: boolean;
  /**
   * Indicates whether the query is currently fetching data, is true during the initial load and any time when the query is re-evaluating (useful for large queries).
   */
  readonly isFetching: boolean;
  readonly error: Error | undefined;
  /**
   * Why the query is running while `isFetching` is true, `undefined` otherwise. `'settings-changed'` means the
   * SQL, parameters or options changed and `data` still holds the previous query's rows until the new result arrives.
   */
  readonly fetchReason?: FetchReason;
  /**
   * Function used to run the query again.
   */
  refresh?: (signal?: AbortSignal) => Promise<void>;
};

export type QueryResult<RowType> = {
  data: RowType[];
  /**
   * Indicates the initial loading state (hard loading). Loading becomes false once the first set of results from the watched query is available or an error occurs.
   */
  isLoading: boolean;
  /**
   * Indicates whether the query is currently fetching data, is true during the initial load and any time when the query is re-evaluating (useful for large queries).
   */
  isFetching: boolean;
  error: Error | undefined;
  /**
   * Why the query is running while `isFetching` is true, `undefined` otherwise. `'settings-changed'` means the
   * SQL, parameters or options changed and `data` still holds the previous query's rows until the new result arrives.
   */
  fetchReason?: FetchReason;
  /**
   * Function used to run the query again.
   */
  refresh?: (signal?: AbortSignal) => Promise<void>;
};
