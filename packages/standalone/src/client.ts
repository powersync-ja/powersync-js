import {
  type DownloadEvent,
  LocalWriteState,
  PowerSyncClient as StandaloneClient,
  type RequestedStreamSubscription,
  type StreamDescription
} from '@powersync/shared-internals/standalone';
import { normalizeSubscriptions } from './subscriptions.js';

/**
 * A PowerSync Sync Stream to subscribe to.
 *
 * These options are mirrored after what [a PowerSync SDK provides](https://docs.powersync.com/sync/streams/client-usage).
 */
export interface StreamSubscription {
  name: string;
  parameters?: Record<string, unknown>;
  priority?: number;
}

/** Global status of the sync client. */
export type SyncStatus = Readonly<{
  state: 'idle' | 'connecting' | 'syncing' | 'ready' | 'retrying';
  error?: Error;
}>;

export interface PowerSyncClientOptions {
  /**
   * The PowerSync endpoint to connect to, e.g. `https://<instance id>.powersync.journeyapps.com`
   */
  endpoint: string;
  /**
   * Authenticates against the PowerSync service.
   *
   * @param signal An abort signal that completes when the client is no longer interested in the token, e.g. because
   * the sync needs to be restarted due to changing streams.
   * @returns The JWT to use to connect to the PowerSync service.
   * @see {@link https://docs.powersync.com/configuration/auth/overview}
   */
  getToken: (signal: AbortSignal) => string | Promise<string>;
  /**
   * A custom fetch implementation. This is used primarily for tests, but could also be used to inject custom headers.
   */
  fetch?: typeof fetch;
  /** Client parameters sent with each sync request. */
  parameters?: Record<string, unknown>;
  /**
   * Initial retry delay, in milliseconds.
   *
   * On errors, the client uses this retry delay (and exponential backoff on subsequent failures) with
   * {@link maxRetryDelayMs} as an upper bound.
   */
  retryDelayMs?: number;
  maxRetryDelayMs?: number;
}

export interface ConfirmWritesOptions {
  /** Controls both the checkpoint HTTP request and the subsequent stream wait. */
  signal?: AbortSignal;
}

export interface CheckpointListenerOptions {
  /** Synchronous errors thrown by the checkpoint listener. Errors thrown by this callback are ignored. */
  onError?: (error: Error) => void;
}

/** A local write registered through {@link PowerSyncClient.markLocalWrite}. */
export interface LocalWrite {
  /**
   * Marks the write as uploaded, allowing checkpoints to be applied again once no other local writes are pending.
   *
   * Calling this more than once has no effect.
   */
  release: () => void;
}

/** A row change for one table: a row value, or `null` for deleted rows. */
export type TableChanges = ReadonlyMap<string, Record<string, unknown> | null>;

export interface TableListener {
  /** Called with all currently synced rows when registered, and with changed rows after each applied checkpoint. */
  onChanges: (changes: TableChanges) => void;
  /** Connection errors, and errors thrown by onChanges. */
  onError?: (error: Error) => void;
}

/** A reference to requested streams, keeping them in the sync request until released. */
export interface StreamLease {
  /**
   * Resolves once a complete checkpoint has been applied on a connection including these streams, or rejects with a
   * {@link StreamError} if the service reported errors for them.
   */
  waitForSync: (signal?: AbortSignal) => Promise<void>;
  release: () => void;
}

export interface StreamLeaseOptions {
  /** Called when the service reports errors for one of the leased streams. */
  onError?: (error: StreamError) => void;
  /**
   * Whether to also request Sync Streams marked as `auto_subscribe: true` in the Sync Config.
   *
   * Defaults to false.
   */
  includeDefaultStreams?: boolean;
}

export class StreamError extends Error {
  constructor(
    readonly stream: StreamSubscription,
    readonly messages: readonly string[]
  ) {
    super(`PowerSync stream "${stream.name}" failed: ${messages.join('; ')}`);
  }
}

type Lease = {
  keys: Set<string>;
  includeDefaults: boolean;
  options: StreamLeaseOptions;
  // Message of the last error passed to onError, to avoid reporting the same error on every checkpoint.
  reportedError?: string;
};
type SyncWaiter = { generation: number; lease: Lease; resolve: () => void; reject: (error: unknown) => void };
type CheckpointWaiter = { resolve: () => void; reject: (error: unknown) => void };
type RowsEvent = Extract<DownloadEvent, { type: 'rows' }>;

export const idle: SyncStatus = Object.freeze({ state: 'idle' });

/**
 * One shared connection per client, requesting the union of all leased streams. Synced rows are reported to every
 * listener of their table, regardless of the stream they came from.
 */
export class PowerSyncClient {
  readonly #options: PowerSyncClientOptions;
  readonly #clientId = crypto.randomUUID();
  readonly #localWrites = new LocalWriteState();
  readonly #client: StandaloneClient;

  readonly #streams = new Map<string, { stream: StreamSubscription; refs: number }>();
  readonly #leases = new Set<Lease>();
  // Number of active leases including default streams.
  #defaultStreamLeases = 0;
  readonly #listeners = new Map<string, Set<TableListener>>();
  readonly #rows = new Map<string, Map<string, Record<string, unknown>>>();

  // Bumped whenever the requested streams change, a connection iteration serves the generation at which it started.
  #generation = 0;
  #syncedGeneration = -1;
  // Errors reported for stream keys and default streams by the latest checkpoint.
  #streamErrors = new Map<string, StreamError>();
  #defaultStreamErrors: StreamError[] = [];
  readonly #syncWaiters = new Set<SyncWaiter>();
  readonly #checkpointWaiters = new Set<CheckpointWaiter>();
  #lastCheckpointRequest = 0n;
  // Local writes registered with markLocalWrite that haven't been released yet.
  #pendingWrites = 0;

  #request?: AbortController;
  #scheduled = false;

  #status: SyncStatus = idle;
  readonly #statusListeners = new Set<() => void>();
  readonly #checkpointListeners = new Set<() => void>();

  constructor(options: PowerSyncClientOptions) {
    const url = new URL(options.endpoint);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('PowerSync endpoint must be HTTP(S)');
    this.#options = options;
    this.#client = new StandaloneClient({ localWrites: this.#localWrites, fetch: options.fetch });
  }

  get status(): SyncStatus {
    return this.#status;
  }

  /**
   * Invokes the listener every time the status changes.
   */
  // Note: This is a field instead of a method to allow tearing it off for usePowerSyncStatus
  readonly subscribeStatus = (listener: () => void): (() => void) => {
    this.#statusListeners.add(listener);
    return () => {
      this.#statusListeners.delete(listener);
    };
  };

  /**
   * Invokes the listener after a complete checkpoint is applied for the current sync connection, including checkpoints
   * with no row changes and checkpoints reporting stream errors. Rows and stream synchronization state are updated
   * before notification, so a lease's {@link StreamLease.waitForSync} can determine whether its streams are healthy.
   *
   * Partial checkpoints and checkpoints applied from a superseded connection do not notify this listener. Subscribing
   * does not invoke the listener immediately, start sync, or keep sync running. The returned callback unsubscribes.
   * Listeners added during checkpoint notification start with the next checkpoint. Listeners removed before their turn,
   * or listeners whose connection is stopped or superseded by an earlier callback, are not invoked for that checkpoint.
   * Synchronous listener errors are passed to `options.onError`, if supplied, without interrupting sync or other listeners.
   */
  readonly subscribeCheckpoint = (listener: () => void, options: CheckpointListenerOptions = {}): (() => void) => {
    const notify = () => {
      try {
        listener();
      } catch (cause) {
        try {
          options.onError?.(toError(cause));
        } catch {
          // A diagnostic callback must not interrupt checkpoint application either.
        }
      }
    };
    this.#checkpointListeners.add(notify);
    return () => {
      this.#checkpointListeners.delete(notify);
    };
  };

  /**
   * Returns {@link PowerSyncClient.status}, exposed as a function for e.g. `useSyncExternalStore` in React.
   */
  // Note: This is a field instead of a method to allow tearing it off for usePowerSyncStatus
  readonly getStatus = () => {
    return this.status;
  };

  get #active() {
    return this.#leases.size > 0 || this.#listeners.size > 0;
  }

  /**
   * @param table The name of the table to materialize
   * @returns the current full snapshot for the given table
   */
  tableSnapshot(table: string): Map<string, Record<string, unknown>> {
    return new Map(this.#rows.get(table));
  }

  /** Report synced rows of a table, starting with a snapshot of the current rows. */
  listen(table: string, listener: TableListener): () => void {
    const listeners = this.#listeners.get(table) ?? new Set();
    this.#listeners.set(table, listeners);
    listeners.add(listener);
    this.#notify(listener, this.tableSnapshot(table));
    this.#onActiveChanged();

    return () => {
      if (!listeners.delete(listener)) return;
      if (!listeners.size) this.#listeners.delete(table);
      this.#onActiveChanged();
    };
  }

  /**
   * Starts syncing the given Sync Streams.
   *
   * Returns a {@link StreamLease} for the subscriptions created by this call. Call its `release()` method once they're
   * no longer needed.
   */
  acquireStreams(streams: readonly StreamSubscription[], options: StreamLeaseOptions = {}): StreamLease {
    const normalized = normalizeSubscriptions(streams);
    const includeDefaults = options.includeDefaultStreams ?? false;
    const lease: Lease = { keys: new Set(normalized.keys()), includeDefaults, options };
    let changed = includeDefaults && this.#defaultStreamLeases++ == 0;
    for (const [key, stream] of normalized) {
      const entry = this.#streams.get(key);
      if (entry) {
        entry.refs++;
      } else {
        this.#streams.set(key, { stream, refs: 1 });
        changed = true;
      }
    }
    this.#leases.add(lease);
    if (changed) this.#restart();
    else this.#onActiveChanged();

    return {
      waitForSync: (signal) => this.#waitForSync(lease, signal),
      release: () => {
        if (!this.#leases.delete(lease)) return;
        let changed = lease.includeDefaults && --this.#defaultStreamLeases == 0;
        for (const key of lease.keys) {
          const entry = this.#streams.get(key)!;
          if (--entry.refs == 0) {
            this.#streams.delete(key);
            changed = true;
            // TODO: Add ttl option in case a stream is re-subscribed shortly afterwards?
          }
        }
        if (changed && this.#active) this.#restart();
        else this.#onActiveChanged();
      }
    };
  }

  /**
   * Registers a local write that hasn't been uploaded to the app's backend yet.
   *
   * While local writes are pending, the client doesn't apply new checkpoints, since they could revert optimistic
   * state applied locally. Call this before uploading a write, and release the returned {@link LocalWrite} once the
   * upload has completed (or failed).
   *
   * This is independent of {@link confirmWrites}, which resolves only after all local writes have been released.
   */
  markLocalWrite(): LocalWrite {
    let pending = true;
    this.#pendingWrites++;
    this.#localWrites.hasLocalWrites = true;

    return {
      release: () => {
        if (!pending) return;
        pending = false;
        if (--this.#pendingWrites == 0) {
          this.#localWrites.hasLocalWrites = false;
          // A checkpoint may have been blocked on local writes, try applying it now.
          this.#client.retryCheckpoint();
        }
      }
    };
  }

  /**
   * Call after the app's backend write commits.
   *
   * This requests a checkpoint from the PowerSync service. As this happens _after_ the write has made it into the
   * source database, PowerSync can determine when data including the write has synced back down.
   *
   * This waits for the checkpoint to be requested _and_ to have been downloaded, validated and applied locally, which
   * also requires all writes registered with {@link markLocalWrite} to be released. Awaiting this in an `onInsert`,
   * `onUpdate` or `onDelete` callback ensures the optimistic state is replaced with confirmed data without flickering.
   */
  async confirmWrites({ signal }: ConfirmWritesOptions = {}): Promise<void> {
    if (!this.#active) {
      throw new Error('PowerSync client is not syncing. Start a live query (or preload a collection) first.');
    }
    signal?.throwIfAborted();

    const tokenSignal = signal ?? new AbortController().signal;
    const token = await this.#options.getToken(tokenSignal);
    const target = await this.#client.requestCheckpoint({
      endpoint: this.#options.endpoint,
      token,
      clientId: this.#clientId,
      checkpoint: ++this.#lastCheckpointRequest,
      signal
    });
    if (target > this.#lastCheckpointRequest) this.#lastCheckpointRequest = target;
    const current = this.#localWrites.targetCheckpoint;
    if (current == null || target > current) this.#localWrites.targetCheckpoint = target;
    // The client may have stopped while the checkpoint was requested, in which case no checkpoint would resolve this.
    if (!this.#active) throw stoppedError();

    // Complete checkpoints are only applied once their write checkpoint reaches the target, so the next one resolves
    // this.
    const applied = this.#wait(this.#checkpointWaiters, (waiter) => waiter, signal);
    // The sync stream may have received the write checkpoint before the request above completed, in which case there
    // might not be another checkpoint. So re-check the last one against the new target.
    this.#client.retryCheckpoint();
    await applied;
  }

  #waitForSync(lease: Lease, signal?: AbortSignal): Promise<void> {
    if (!this.#leases.has(lease)) return Promise.reject(stoppedError());
    if (!lease.keys.size && !lease.includeDefaults) return Promise.resolve();
    if (this.#syncedGeneration >= this.#generation) {
      const error = this.#errorFor(lease);
      return error ? Promise.reject(error) : Promise.resolve();
    }

    return this.#wait(this.#syncWaiters, (waiter) => ({ ...waiter, generation: this.#generation, lease }), signal);
  }

  #wait<W extends CheckpointWaiter>(
    waiters: Set<W>,
    create: (waiter: CheckpointWaiter) => W,
    signal?: AbortSignal
  ): Promise<void> {
    signal?.throwIfAborted();
    return new Promise<void>((resolve, reject) => {
      const finish = (settle: () => void) => {
        waiters.delete(waiter);
        signal?.removeEventListener('abort', abort);
        settle();
      };
      const waiter = create({
        resolve: () => finish(resolve),
        reject: (error) => finish(() => reject(error))
      });
      const abort = () => waiter.reject(signal!.reason);
      waiters.add(waiter);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }

  #errorFor({ keys, includeDefaults }: Lease): StreamError | undefined {
    for (const key of keys) {
      const error = this.#streamErrors.get(key);
      if (error) return error;
    }
    return includeDefaults ? this.#defaultStreamErrors[0] : undefined;
  }

  #setStatus(status: SyncStatus) {
    if (this.#status.state === status.state && this.#status.error === status.error) return;
    this.#status = Object.freeze({ ...status });
    for (const listener of this.#statusListeners) listener();
  }

  #notify(listener: TableListener, changes: TableChanges) {
    try {
      listener.onChanges(changes);
    } catch (cause) {
      listener.onError?.(toError(cause));
    }
  }

  #onActiveChanged() {
    if (this.#active) {
      if (!this.#request && !this.#scheduled) this.#restart();
      return;
    }

    this.#request?.abort();
    this.#request = undefined;
    for (const waiter of [...this.#syncWaiters, ...this.#checkpointWaiters]) waiter.reject(stoppedError());
    this.#setStatus(idle);
  }

  #restart() {
    // Cancel synchronously, then coalesce changes made in the same turn. HTTP streaming requests cannot change their
    // subscriptions in place.
    this.#request?.abort();
    this.#request = undefined;
    this.#generation++;
    if (this.#scheduled) return;
    this.#scheduled = true;
    queueMicrotask(() => {
      this.#scheduled = false;
      if (!this.#active) return;
      const controller = new AbortController();
      this.#request = controller;
      void this.#run(controller.signal);
    });
  }

  async #run(signal: AbortSignal) {
    const generation = this.#generation;
    const includeDefaults = this.#defaultStreamLeases > 0;
    const requested = [...this.#streams];
    const subscriptions = requested.map(([, { stream }]): RequestedStreamSubscription => ({
      stream: stream.name,
      parameters: stream.parameters ?? {},
      override_priority: stream.priority ?? null
    }));

    let failures = 0;
    let prefetchedToken: string | null = null;

    while (!signal.aborted) {
      const request = new AbortController();
      const abort = () => request.abort();
      signal.addEventListener('abort', abort, { once: true });
      try {
        this.#setStatus({ state: 'connecting' });
        const token = prefetchedToken ?? (await this.#options.getToken(request.signal));
        if (signal.aborted) break;

        prefetchedToken = null;
        // Fetched while the current connection keeps running, which is then restarted with the new token.
        let refreshingToken: Promise<{ token: string }> | null = null;
        const events = this.#client.streamingSync({
          endpoint: this.#options.endpoint,
          token,
          clientId: this.#clientId,
          signal: request.signal,
          parameters: this.#options.parameters,
          streams: { include_defaults: includeDefaults, subscriptions }
        });
        let next: ReturnType<typeof events.next> | undefined;
        try {
          while (true) {
            next ??= events.next();
            const result = await (refreshingToken ? Promise.race([next, refreshingToken]) : next);
            if ('token' in result) {
              // Reconnect with the new token.
              prefetchedToken = result.token;
              break;
            }

            next = undefined;
            if (signal.aborted) {
              // Rows have already been applied to the client state and won't be sent again, so they must not be lost.
              if (!result.done && result.value.type == 'rows') this.#handleRows(result.value, generation, signal);
              break;
            }
            if (result.done) throw new Error('Sync stream ended; reconnecting');
            const event = result.value;
            switch (event.type) {
              case 'headersReceived':
                this.#setStatus({ state: 'syncing' });
                break;
              case 'resolvedStreams':
                this.#handleStreamErrors(requested, event.streams);
                break;
              case 'rows':
                if (this.#handleRows(event, generation, signal)) failures = 0;
                break;
              case 'keepalive':
                if (event.keepalive.token_expires_in <= 30 && !refreshingToken) {
                  refreshingToken = Promise.resolve(this.#options.getToken(request.signal)).then((token) => ({
                    token
                  }));
                  // Failures are raised by the race above, unless the connection ends first.
                  refreshingToken.catch(() => {});
                }
                break;
            }
          }
        } finally {
          // Aborting first lets a pending next() call settle, which return() would otherwise wait for.
          request.abort();
          // A pending event may have applied rows already, e.g. if the token refresh won the race above.
          const pending = await next?.catch(() => undefined);
          if (pending && !pending.done && pending.value.type == 'rows') {
            if (this.#handleRows(pending.value, generation, signal)) failures = 0;
          }
          await events.return(undefined).catch(() => {});
        }
      } catch (cause) {
        if (signal.aborted) break;

        const error = toError(cause);
        for (const listeners of this.#listeners.values()) {
          for (const listener of listeners) listener.onError?.(error);
        }
        this.#setStatus({ state: 'retrying', error });
        const base = this.#options.retryDelayMs ?? 1000;
        const max = this.#options.maxRetryDelayMs ?? 30_000;
        await delay(Math.min(max, base * 2 ** Math.min(failures++, 10)) * (0.8 + Math.random() * 0.4), signal);
      } finally {
        request.abort();
        signal.removeEventListener('abort', abort);
      }
    }
  }

  #handleStreamErrors(
    requested: readonly [string, { stream: StreamSubscription }][],
    descriptions: readonly StreamDescription[]
  ) {
    const errors = new Map<string, string[]>();
    const defaultErrors = new Map<string, string[]>();
    for (const description of descriptions) {
      for (const { subscription, message } of description.errors) {
        if (subscription === 'default') {
          defaultErrors.set(description.name, [...(defaultErrors.get(description.name) ?? []), message]);
        } else {
          const key = requested[subscription]?.[0];
          if (key != null) errors.set(key, [...(errors.get(key) ?? []), message]);
        }
      }
    }
    for (const [key, { stream }] of requested) {
      if (!descriptions.some((d) => d.name === stream.name))
        errors.set(key, [`Stream "${stream.name}" was not resolved`]);
    }

    const streams = new Map(requested.map(([key, { stream }]) => [key, stream]));
    this.#streamErrors = new Map(
      [...errors].map(([key, messages]) => [key, new StreamError(streams.get(key)!, messages)])
    );
    this.#defaultStreamErrors = [...defaultErrors].map(([name, messages]) => new StreamError({ name }, messages));
    for (const lease of this.#leases) {
      const error = this.#errorFor(lease);
      if (error?.message === lease.reportedError) continue;
      lease.reportedError = error?.message;
      if (error) lease.options.onError?.(error);
    }
  }

  /**
   * Applies rows and, for complete checkpoints, notifies waiters.
   *
   * @returns Whether a complete checkpoint has been applied on an active connection.
   */
  #handleRows(event: RowsEvent, generation: number, signal: AbortSignal): boolean {
    this.#applyRows(event.changes.updatedRows);
    if (event.priority != null) return false;

    // Complete checkpoints are only applied once they include the requested write checkpoint, so this is valid even if
    // the sync request has been superseded.
    for (const waiter of this.#checkpointWaiters) waiter.resolve();
    // Don't mark streams as synced or set the status to ready if the sync request was superseded.
    if (signal.aborted) return false;

    this.#syncedGeneration = generation;
    for (const waiter of this.#syncWaiters) {
      if (waiter.generation > generation) continue;
      const error = this.#errorFor(waiter.lease);
      if (error) waiter.reject(error);
      else waiter.resolve();
    }
    this.#setStatus({ state: 'ready' });
    // Status and checkpoint callbacks may synchronously retire this connection.
    // Snapshot registrations to prevent a new subscription from joining this dispatch.
    for (const listener of [...this.#checkpointListeners]) {
      if (signal.aborted) return false;
      if (this.#checkpointListeners.has(listener)) listener();
    }
    return !signal.aborted;
  }

  /**
   * Applies changing rows from an applied checkpoint and notifies listeners.
   */
  #applyRows(updatedRows: ReadonlyMap<string, TableChanges>) {
    for (const [table, changes] of updatedRows) {
      let rows = this.#rows.get(table);
      if (!rows) this.#rows.set(table, (rows = new Map()));
      for (const [id, row] of changes) {
        if (row == null) rows.delete(id);
        else rows.set(id, row);
      }

      for (const listener of this.#listeners.get(table) ?? []) this.#notify(listener, changes);
    }
  }
}

function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
    if (signal.aborted) done();
  });
}

function toError(cause: unknown): Error {
  return cause instanceof Error ? cause : new Error(String(cause));
}

function stoppedError() {
  return new DOMException('PowerSync client stopped', 'AbortError');
}
