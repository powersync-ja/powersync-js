import {
  BaseListener,
  BaseObserver,
  CommonPowerSyncDatabase,
  DifferentialWatchedQuery,
  DifferentialWatchedQueryComparator,
  LogLevels,
  WatchedQueryState
} from '@powersync/common';
import {
  AdditionalOptions,
  DifferentialHookOptions,
  FetchReason,
  QueryResult,
  ReadonlyQueryResult
} from './watch-types.js';
import { WatchCompatibleQueryWithParams } from './watch-utils.js';

// We want to generate readonly results, but declare mutable results when useQuery is used without differential hooks
// for backwards compatibility.
export type Result<RowType> = QueryResult<RowType> | ReadonlyQueryResult<RowType>;

/**
 * The configured state a {@link QueryRunner} is in.
 *
 * Creating these instances has no side effects (in particular, doesn't start database queries) and can be done in
 * renders.
 */
export type RunnerConfig<RowType> =
  // No PowerSync database in context, reported as error.
  | { kind: 'missing-db' }
  // Query included sync streams that have not synced yet
  | { kind: 'waiting-for-streams' }
  // Manually disabled by user.
  | { kind: 'inactive' }
  | { kind: 'compile-error'; error: Error }
  | QueryConfig<RowType>;

export interface QueryConfig<RowType> {
  kind: 'query';
  db: CommonPowerSyncDatabase;
  query: WatchCompatibleQueryWithParams<RowType[]>;
  sql: string;
  parameters: ReadonlyArray<any>;
  stringifiedParams: string; // For efficient comparisons
  runOnce: boolean;
  rowComparator: DifferentialWatchedQueryComparator<RowType> | undefined;
  throttleMs: number | undefined;
  reportFetching: boolean;
}

function configEquals<RowType>(a: RunnerConfig<RowType>, b: RunnerConfig<RowType>): boolean {
  if (a === b) return true;

  switch (a.kind) {
    case 'missing-db':
    case 'waiting-for-streams':
    case 'inactive':
      return a.kind == b.kind;
    case 'compile-error':
      // compile() runs on every render, so a failing query throws a new error each time.
      return b.kind == 'compile-error' && a.error.message == b.error.message;
    case 'query':
      return (
        b.kind == 'query' &&
        a.db === b.db &&
        a.sql == b.sql &&
        a.stringifiedParams == b.stringifiedParams &&
        a.runOnce == b.runOnce &&
        // We don't compare rowComparator by reference, since it's typically an inline object changed on every rerender.
        // Only toggling between differential and regular queries is considered a re-run worthy chamge.
        !!a.rowComparator == !!b.rowComparator &&
        a.throttleMs == b.throttleMs &&
        a.reportFetching == b.reportFetching
      );
  }
}

/**
 * Returns a string identifying a query config, such that two configs have the same key if {@link configEquals} considers
 * them equal (apart from the database, which callers are expected to scope keys to).
 */
export function configKey<RowType>(config: QueryConfig<RowType>): string {
  const { runOnce, rowComparator, throttleMs, reportFetching, sql, stringifiedParams } = config;
  return JSON.stringify([runOnce, !!rowComparator, throttleMs ?? null, reportFetching, sql, stringifiedParams]);
}

/**
 * For configs that can't run a query, returns the error to report.
 */
export function configError<RowType>(config: Exclude<RunnerConfig<RowType>, QueryConfig<RowType>>): Error | null {
  return idleResultFor(config).error ?? null;
}

const _loadingState: QueryResult<never> = { isLoading: true, isFetching: false, data: [], error: undefined };
const _inactiveState: QueryResult<never> = { isLoading: false, isFetching: false, data: [], error: undefined };

function idleResultFor<RowType>(config: RunnerConfig<RowType>): Result<RowType> {
  switch (config.kind) {
    case 'missing-db':
      return { isLoading: false, isFetching: false, data: [], error: new Error('PowerSync not configured.') };
    case 'waiting-for-streams':
      return _loadingState;
    case 'inactive':
      return _inactiveState;
    case 'compile-error':
      return { isLoading: false, isFetching: false, data: [], error: config.error };
    case 'query':
      // Single queries always report fetching while they run.
      const isFetching = config.runOnce || config.reportFetching;
      return {
        isLoading: true,
        isFetching,
        data: [],
        error: undefined,
        fetchReason: isFetching ? 'initial' : undefined
      };
  }
}

/**
 * The result to report while inactive, given the result reported before deactivating.
 *
 * Successfully loaded data is kept, so that deactivating and later reactivating a query (e.g. for a screen in the
 * background) doesn't flash an empty state.
 */
function inactiveResultFrom<RowType>(current: Result<RowType>): Result<RowType> {
  if (current === _inactiveState || current.isLoading || current.error != null) {
    return _inactiveState;
  }
  return { isLoading: false, isFetching: false, data: current.data, error: undefined } as Result<RowType>;
}

/**
 * The result to report when reactivating a query, starting from the data kept while it was inactive.
 */
function resumedResultFor<RowType>(config: QueryConfig<RowType>, kept: Result<RowType>): Result<RowType> {
  // Single queries always report fetching while they run.
  const isFetching = config.runOnce || config.reportFetching;
  return { ...kept, isFetching, fetchReason: isFetching ? 'reactivated' : undefined };
}

function isSameQuery<RowType>(a: QueryConfig<RowType>, b: QueryConfig<RowType>): boolean {
  return a.db === b.db && a.sql == b.sql && a.stringifiedParams == b.stringifiedParams;
}

/**
 * Resolves the inputs of `useQuery` into a comparable {@link RunnerConfig}.
 *
 * This is pure (apart from compiling the query) and can run while rendering.
 *
 * `state` is passed separately from `options` because `active` and `streams` are only supported by `useQuery`. Other
 * hooks pass `true` for both, so stray options can't put them into a state they don't support.
 */
export function resolveConfig<RowType>(
  db: CommonPowerSyncDatabase | null,
  query: WatchCompatibleQueryWithParams<RowType[]>,
  options: AdditionalOptions & DifferentialHookOptions<RowType>,
  state: { active: boolean; streamsHaveSynced: boolean }
): RunnerConfig<RowType> {
  if (db == null) {
    return { kind: 'missing-db' };
  }
  if (!state.active) {
    return { kind: 'inactive' };
  }
  if (!state.streamsHaveSynced) {
    return { kind: 'waiting-for-streams' };
  }

  let sql: string;
  let parameters: ReadonlyArray<any>;
  try {
    const compiled = query.compile();
    sql = compiled.sql;
    parameters = compiled.parameters;
  } catch (error) {
    return { kind: 'compile-error', error: error as Error };
  }

  return {
    kind: 'query',
    db,
    query,
    sql,
    parameters,
    stringifiedParams: query.stringifiedParameters ?? JSON.stringify(parameters),
    runOnce: options.runQueryOnce == true,
    rowComparator: options.rowComparator,
    throttleMs: options.throttleMs,
    reportFetching: options.reportFetching ?? true
  };
}

export interface QueryRunnerListener extends BaseListener {
  onChange(): void;
}

/**
 * An imperative store backing the `useQuery` hook. There is always one instance of this per `useQuery` hook.
 *
 * On every render, {@link resultFor} checks for config changes and returns the current result. Configuration changes
 * are not applied during renders. Instead, {@link configure} is used to apply configuration changes in a commit. This
 * ensures multiple {@link resultFor} calls in uncommited renders are cheap and don't trigger queries.
 *
 * Work is only active while at least one listener is registered.
 */
export class QueryRunner<RowType> extends BaseObserver<QueryRunnerListener> {
  private config: RunnerConfig<RowType> | null = null;
  private idleResult: Result<RowType> = _loadingState;
  /**
   * While inactive, the query that produced the data kept in {@link idleResult}. Reactivating that same query resumes
   * from the kept data instead of starting from an empty loading state.
   */
  private keptFrom: QueryConfig<RowType> | null = null;
  /**
   * Whether {@link idleResult} holds data kept from before the query was deactivated, which new work starts from.
   */
  private resuming = false;
  /**
   * The active work, only non-null while we have listeners.
   */
  private work: QueryWork<RowType> | null = null;
  /**
   * A cached result for a config that hasn't been applied yet, so that repeated renders return a stable object.
   */
  private uncommitedConfigChange: {
    config: RunnerConfig<RowType>;
    snapshot: Result<RowType>;
    result: Result<RowType>;
    isOptimisticStateChange: boolean;
  } | null = null;

  readonly subscribe = (onChange: () => void): (() => void) => {
    const listener = { onChange } satisfies QueryRunnerListener;

    const unregister = this.registerListener(listener);
    if (this.listeners.size == 1) {
      this.startWork();
      this.notifyListeners();
    }

    return () => {
      unregister();
      if (this.listeners.size == 0) {
        this.work?.dispose();
        this.work = null;
      }
    };
  };

  readonly getSnapshot = (): Result<RowType> => {
    return this.work?.result ?? this.idleResult;
  };

  /**
   * Returns the result to render for the given config, without changing the runner.
   *
   * If the config has already been applied, this is the current snapshot. Otherwise, it's the result we expect to
   * report right after {@link configure} applies it, so that changed inputs are reflected in the same render (even if
   * that render is ultimately dropped).
   */
  resultFor(config: RunnerConfig<RowType>, snapshot: Result<RowType>): Result<RowType> {
    if (this.config != null && configEquals(this.config, config)) {
      return snapshot;
    }

    const pending = this.uncommitedConfigChange;
    if (pending != null && pending.snapshot === snapshot && configEquals(pending.config, config)) {
      return pending.result;
    }

    // A re-render has changed the query, and we'll start running that query in a useEffect hook calling configure.
    // For now, optimistically return the loading state that query would start.
    const fromWork = this.work?.pendingResultFor(config);
    const result = fromWork ?? this.nextIdleResult(config, snapshot);
    this.uncommitedConfigChange = { config, snapshot, result, isOptimisticStateChange: fromWork == null };
    return result;
  }

  /**
   * The idle result to report after applying `next` to the committed config, given the currently reported result.
   */
  private nextIdleResult(next: RunnerConfig<RowType>, current: Result<RowType>): Result<RowType> {
    if (next.kind == 'inactive') {
      return inactiveResultFrom(current);
    }
    if (this.canResume(next, current)) {
      return resumedResultFor(next, current);
    }
    return idleResultFor(next);
  }

  /**
   * Whether applying `next` reactivates the query that produced the data kept while inactive.
   */
  private canResume(next: RunnerConfig<RowType>, current: Result<RowType>): next is QueryConfig<RowType> {
    return (
      next.kind == 'query' &&
      this.config?.kind == 'inactive' &&
      // This has to compare against the result we actually reported while inactive (which is never copied): if the
      // query was deactivated mid-load, we report _inactiveState even if the load completed before the commit.
      current !== _inactiveState &&
      this.keptFrom != null &&
      isSameQuery(this.keptFrom, next)
    );
  }

  /**
   * Applies the inputs of a committed render to this runner. This does nothing if they haven't changed.
   *
   * This modifies state and should not run during a render.
   *
   * `initial` can be an existing result from another runner. This is used for one-shot suspense queries where state is
   * only shared in the initial loading state and then forked to give each component an independent runner.
   */
  configure(next: RunnerConfig<RowType>, initial?: Result<RowType>) {
    if (this.config != null && configEquals(this.config, next)) {
      return;
    }

    const pending = this.uncommitedConfigChange;
    const previous = this.config;
    const current = this.getSnapshot();
    // These depend on the previous config, so they have to be computed before applying the new one.
    const resuming = initial == null && this.canResume(next, current);
    this.idleResult = initial
      ? initial
      : pending != null && pending.isOptimisticStateChange && configEquals(pending.config, next)
        ? // We already returned this as an optimistic state in a previous resultFor call. Use the same result to not
          // cause another render.
          pending.result
        : this.nextIdleResult(next, current);
    this.keptFrom = next.kind == 'inactive' && previous?.kind == 'query' ? previous : null;
    this.resuming = resuming;
    this.config = next;
    this.uncommitedConfigChange = null;

    if (this.work == null || !this.work.tryUpdate(next)) {
      this.work?.dispose();
      this.work = null;
      if (this.listeners.size > 0) {
        this.startWork();
      }
    }

    this.notifyListeners();
  }

  private startWork() {
    const config = this.config;
    if (config == null || config.kind != 'query') {
      // In waiting or error state, don't run anything.
      return;
    }

    const emit = () => this.notifyListeners();
    this.work = new (config.runOnce ? SingleQueryWork : WatchedQueryWork)(config, this.idleResult, emit, this.resuming);
  }

  private notifyListeners() {
    this.iterateListeners((l) => l.onChange?.());
  }
}

/**
 * Active work to run a query (once or watched).
 */
interface QueryWork<RowType> {
  readonly result: Result<RowType>;
  /**
   * If {@link tryUpdate} would accept the config, returns the result to report until it's applied. Must be pure.
   */
  pendingResultFor(config: RunnerConfig<RowType>): Result<RowType> | null;
  /**
   * Attempts to apply the new config to this work without restarting it.
   */
  tryUpdate(config: RunnerConfig<RowType>): boolean;
  dispose(): void;
}

class SingleQueryWork<RowType> implements QueryWork<RowType> {
  result: QueryResult<RowType>;
  private abortController: AbortController | null = null;
  private disposed = false;

  constructor(
    private readonly config: QueryConfig<RowType>,
    initial: Result<RowType>,
    private readonly emit: () => void,
    // When resuming from data kept while inactive, the query runs again but keeps reporting that data until it's done.
    resume = false
  ) {
    if (!resume && !initial.isLoading && initial.error == null) {
      // Seeded with an existing result, no need to run it again.
      this.result = { ...(initial as QueryResult<RowType>), refresh: this.refresh };
      return;
    }

    const fetchReason: FetchReason = resume ? 'reactivated' : 'initial';
    this.result = {
      ...(initial as QueryResult<RowType>),
      isFetching: true,
      fetchReason,
      refresh: this.refresh
    };
    this.run(fetchReason);
  }

  readonly refresh = async (signal?: AbortSignal) => {
    if (this.disposed) return;
    await this.run('refresh', signal);
  };

  private setResult(update: Partial<QueryResult<RowType>>) {
    this.result = { ...this.result, ...update };
    this.emit();
  }

  private async run(fetchReason: FetchReason, outerSignal?: AbortSignal) {
    this.abortController?.abort();
    const controller = (this.abortController = new AbortController());
    const signal = controller.signal;
    const isAborted = () => signal.aborted || outerSignal?.aborted == true;

    if (!this.result.isLoading || this.result.error) {
      // After an error, data is empty, so we're loading again rather than refreshing existing rows.
      // Initial runs only get here after an error, or when resuming from data kept while inactive.
      const isLoading = this.result.error != null;
      this.setResult({ isLoading, isFetching: true, error: undefined, fetchReason });
    }

    const { query, sql, parameters, db } = this.config;
    try {
      const data = await query.execute({ sql, parameters: [...parameters], db });
      if (isAborted()) return;
      this.setResult({ isLoading: false, isFetching: false, data, error: undefined, fetchReason: undefined });
    } catch (error) {
      if (isAborted()) return;
      // Matches the logging done by watched queries, so that `runQueryOnce` failures are just as discoverable.
      db.logger.log({ level: LogLevels.error, message: `Error in watched query: ${sql}`, error });
      this.setResult({ isLoading: false, isFetching: false, data: [], error: error as Error, fetchReason: undefined });
    }
  }

  pendingResultFor(): null {
    return null;
  }

  tryUpdate(): boolean {
    return false;
  }

  dispose(): void {
    this.abortController?.abort();
    this.abortController = null;
    this.disposed = true;
  }
}

class WatchedQueryWork<RowType> implements QueryWork<RowType> {
  result: Result<RowType>;
  private readonly watch: DifferentialWatchedQuery<RowType>;
  private readonly disposeListener: () => void;
  /**
   * Set after calling `updateSettings` until the watched query starts applying the new settings. We report
   * `isFetching` in the meantime so that the hook doesn't briefly appear settled with stale data.
   */
  private pendingUpdate = false;
  /**
   * Set by {@link tryUpdate} until the updated query has produced its first result. Until then, `data` still holds the
   * previous query's rows, which is reported as `fetchReason: 'settings-changed'`.
   */
  private awaitingUpdatedResult = false;
  /**
   * Set when resuming from data kept while inactive, until the watched query has produced its first result. The
   * watched query reports `isLoading` until then, but we already have data to show.
   */
  private resuming: boolean;
  private reportFetching: boolean;

  constructor(
    private config: QueryConfig<RowType>,
    initial: Result<RowType>,
    private readonly emit: () => void,
    resume = false
  ) {
    this.result = initial;
    this.resuming = resume;
    this.reportFetching = config.reportFetching;

    const { db, query, rowComparator, throttleMs, reportFetching } = config;
    const customQuery = db.customQuery(query);
    // Watched queries only read placeholder data. For differential queries, this also keeps references for unchanged
    // rows stable across the resume.
    const placeholderData = resume ? (initial.data as RowType[]) : undefined;
    this.watch = rowComparator
      ? customQuery.differentialWatch({ rowComparator, reportFetching, throttleMs, placeholderData })
      : customQuery.watch({ reportFetching, throttleMs, placeholderData });

    this.disposeListener = this.watch.registerListener({
      onStateChange: (state) => {
        if (!state.isLoading) {
          this.resuming = false;
        }
        if (this.awaitingUpdatedResult && !this.pendingUpdate && !state.isFetching) {
          // The first completed fetch after the new settings were applied is the updated query's result.
          this.awaitingUpdatedResult = false;
        }
        this.result = this.mapState(state);
        this.emit();
      },
      settingsWillUpdate: () => {
        // The watched query sets isFetching itself after this event, so we stop overriding it. We don't emit
        // here because the state may not reflect that yet, the next onStateChange delivers the updated state.
        this.pendingUpdate = false;
      }
    });
  }

  private mapState(state: WatchedQueryState<ReadonlyArray<Readonly<RowType>>>): Result<RowType> {
    // The state object may be mutated by the watched query, so we copy it into a fresh snapshot.
    const isFetching = state.isFetching || (this.pendingUpdate && this.reportFetching);
    return {
      data: state.data as RowType[],
      isLoading: state.isLoading && !this.resuming,
      isFetching,
      error: state.error ?? undefined,
      fetchReason: this.fetchReasonFor(state.isLoading, isFetching)
    };
  }

  private fetchReasonFor(isLoading: boolean, isFetching: boolean): FetchReason | undefined {
    if (!isFetching) return undefined;
    if (isLoading) return this.resuming ? 'reactivated' : 'initial';
    return this.awaitingUpdatedResult ? 'settings-changed' : 'tables-changed';
  }

  private canUpdate(config: RunnerConfig<RowType>): config is QueryConfig<RowType> {
    return (
      config.kind == 'query' &&
      !config.runOnce &&
      config.db === this.config.db &&
      !!config.rowComparator == !!this.config.rowComparator
    );
  }

  pendingResultFor(config: RunnerConfig<RowType>): Result<RowType> | null {
    if (!this.canUpdate(config)) {
      return null;
    }

    // Keep the previous data while the updated query runs.
    const isFetching = this.result.isFetching || config.reportFetching;
    return {
      ...this.result,
      isFetching,
      fetchReason: !isFetching ? undefined : this.result.isLoading ? 'initial' : 'settings-changed'
    };
  }

  tryUpdate(config: RunnerConfig<RowType>): boolean {
    if (!this.canUpdate(config)) {
      return false;
    }

    this.config = config;
    this.reportFetching = config.reportFetching;
    this.pendingUpdate = true;
    this.awaitingUpdatedResult = true;
    this.watch.updateSettings({
      query: config.query,
      throttleMs: config.throttleMs,
      reportFetching: config.reportFetching
    });
    this.result = this.mapState(this.watch.state);
    return true;
  }

  dispose(): void {
    this.disposeListener();
    this.watch.close();
  }
}
