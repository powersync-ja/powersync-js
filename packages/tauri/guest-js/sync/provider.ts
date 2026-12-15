import { DownloadOptions, UploadOptions } from '@powersync/common';
import type { PowerSyncTauriDatabase } from '../database';

/**
 * The connector a {@link SyncFactory} creates: An authenticator (with the PowerSync endpoint to connect to), an
 * upload function, or both.
 *
 * @public
 */
export type SyncConnectorOptions = DownloadOptions | UploadOptions | (DownloadOptions & UploadOptions);

/**
 * Context passed to {@link SyncFactory} functions.
 *
 * @public
 */
export interface SyncFactoryContext {
  /**
   * The database instance in this JavaScript context that the connector will be used for.
   */
  database: PowerSyncTauriDatabase;
}

/**
 * Creates a connector used to sync a database connected from JavaScript.
 *
 * In Tauri apps, the sync client runs in Rust and outlives individual windows. It runs connector callbacks
 * (`resolveCredentials`, `upload`, ...) in one of the windows that have the database open. When that window is
 * closed or reloaded, the SDK calls the same factory in another window to continue syncing there. For this reason,
 * factories should behave the same in every window.
 *
 * @public
 */
export type SyncFactory = (context: SyncFactoryContext) => SyncConnectorOptions | Promise<SyncConnectorOptions>;

/**
 * A set of named {@link SyncFactory} functions.
 *
 * Define these in a module that every window of your app imports, and register them with
 * {@link registerSyncProvider}.
 *
 * @public
 */
export type SyncProvider = Record<string, SyncFactory>;

/**
 * Names of factories used for `connect()` calls passing an authenticator or upload function directly. These only
 * exist in the window that called `connect()`. Must match `PINNED_FACTORY_PREFIX` in `src/commands.rs`.
 */
export const PINNED_FACTORY_PREFIX = '__pinned:';

/**
 * The registry of sync factories for the current JavaScript context.
 *
 * The plugin installs this registry with an initialization script, so that a single registry exists even when the
 * PowerSync package is bundled multiple times. We still create it lazily for contexts without the init script (like
 * iframes).
 */
export interface SyncFactoryRegistry {
  factories: Record<string, SyncFactory>;
  listeners: Set<() => void>;
}

const GLOBAL_KEY = '__POWERSYNC_TAURI_SYNC__';

export function syncFactoryRegistry(): SyncFactoryRegistry {
  const global = globalThis as any;
  if (global[GLOBAL_KEY] == null) {
    Object.defineProperty(global, GLOBAL_KEY, {
      value: { factories: Object.create(null), listeners: new Set() } satisfies SyncFactoryRegistry,
      enumerable: false,
      writable: false,
      configurable: false
    });
  }

  return global[GLOBAL_KEY];
}

/**
 * A helper to define a {@link SyncProvider} with type checking.
 *
 * @example
 * ```ts
 * // sync-provider.ts, imported by every window of the app.
 * export const provider = defineSyncProvider({
 *   main: () => ({
 *     powerSyncEndpoint: 'https://my-instance.powersync.journeyapps.com',
 *     authenticator: new MyAuthenticator(),
 *     upload: uploadMutations
 *   })
 * });
 * registerSyncProvider(provider);
 *
 * // Then, in any window:
 * await db.connect({ factory: 'main' });
 * ```
 *
 * @public
 */
export function defineSyncProvider<T extends SyncProvider>(provider: T): T {
  return provider;
}

/**
 * Registers sync factories in this JavaScript context, making it able to run connector callbacks for databases
 * connected with `connect({ factory: name })`.
 *
 * Call this in every window of your app (typically by importing a shared module defining your provider). Registering a
 * factory under an existing name replaces it.
 *
 * @public
 */
export function registerSyncProvider(provider: SyncProvider): void {
  const registry = syncFactoryRegistry();

  for (const [name, factory] of Object.entries(provider)) {
    if (name.startsWith(PINNED_FACTORY_PREFIX)) {
      throw new Error(`Sync factory names may not start with ${PINNED_FACTORY_PREFIX}`);
    }
    if (typeof factory !== 'function') {
      throw new Error(`Sync factory '${name}' must be a function.`);
    }

    registry.factories[name] = factory;
  }

  for (const listener of registry.listeners) {
    listener();
  }
}
