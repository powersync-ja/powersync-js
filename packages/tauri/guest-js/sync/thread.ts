import { Channel } from '@tauri-apps/api/core';
import { LogLevels } from '@powersync/common';
import { InternalConnector, normalizeConnectCall } from '@powersync/shared-internals';
import { ConnectorShape, powersyncCommand, SyncRequest, SyncRequestResult } from '../command';
import type { PowerSyncTauriDatabase } from '../database';
import { SyncConnectorOptions, syncFactoryRegistry } from './provider';

export const BACKEND_CONNECTOR_UNSUPPORTED =
  'The PowerSync Tauri SDK does not support PowerSyncBackendConnector. Pass an authenticator (with ' +
  'powerSyncEndpoint) and an upload function instead.';

/**
 * A JavaScript context able to run connector callbacks for a database connected from JavaScript.
 *
 * Each {@link PowerSyncTauriDatabase} registers one of these with the Rust side, which sends requests to create
 * connectors and to invoke their callbacks over a Tauri channel.
 */
export class SyncThread {
  private readonly channel: Channel<SyncRequest>;
  private threadId?: number;
  private closed = false;
  private readonly connectors = new Map<string, InternalConnector>();
  private readonly pendingRequests = new Map<number, AbortController>();
  private readonly onFactoriesChanged = () => this.updateFactories();

  constructor(private readonly database: PowerSyncTauriDatabase) {
    this.channel = new Channel<SyncRequest>((message) => this.handleMessage(message));
  }

  /**
   * The id of this thread in the Rust thread table.
   */
  get id(): number {
    if (this.threadId == null) {
      throw new Error('Sync thread has not been registered.');
    }
    return this.threadId;
  }

  async register(databaseHandle: number) {
    const registry = syncFactoryRegistry();
    registry.listeners.add(this.onFactoriesChanged);

    const result = await powersyncCommand({
      RegisterSyncThread: {
        database: databaseHandle,
        channel: this.channel,
        factories: Object.keys(registry.factories)
      }
    });
    this.threadId = (result as any).CreatedSyncThread as number;
  }

  private updateFactories() {
    if (this.threadId == null || this.closed) {
      return;
    }

    powersyncCommand({
      UpdateSyncThreadFactories: { thread: this.threadId, factories: Object.keys(syncFactoryRegistry().factories) }
    }).catch((e) => this.logError('Could not update sync factories', e));
  }

  /**
   * Creates a connector for the given connection on this thread and returns its shape.
   */
  createConnector(connection: string, options: SyncConnectorOptions): ConnectorShape {
    if (options == null || typeof options !== 'object') {
      throw new Error('Expected an object with an authenticator, an upload function, or both.');
    }
    if ('fetchCredentials' in options) {
      throw new Error(BACKEND_CONNECTOR_UNSUPPORTED);
    }

    const hasAuthenticator = 'authenticator' in options && options.authenticator != null;
    if (hasAuthenticator && typeof (options as any).powerSyncEndpoint !== 'string') {
      throw new Error('powerSyncEndpoint is required when passing an authenticator.');
    }

    const [connector] = normalizeConnectCall(this.database, options as any);
    this.connectors.set(connection, connector);

    return {
      endpoint: hasAuthenticator ? (options as any).powerSyncEndpoint : null,
      upload: connector.uploadCrud != null,
      checkpoint_requests: connector.postCheckpointRequest != null,
      invalidate: connector.invalidateCredentials != null
    };
  }

  disposeConnector(connection: string) {
    this.connectors.delete(connection);
  }

  private connector(connection: string): InternalConnector {
    const connector = this.connectors.get(connection);
    if (connector == null) {
      throw new Error(`No connector for connection ${connection} in this context.`);
    }
    return connector;
  }

  private handleMessage(message: SyncRequest) {
    if (this.closed) {
      return;
    }

    switch (message.type) {
      case 'CreateConnector':
        this.respond(message.request, async () => {
          const factory = syncFactoryRegistry().factories[message.factory];
          if (factory == null) {
            throw new Error(`No sync factory named '${message.factory}' has been registered in this context.`);
          }

          const shape = this.createConnector(message.connection, await factory({ database: this.database }));
          if (!shapesEqual(shape, message.shape)) {
            this.disposeConnector(message.connection);
            throw new Error(
              `Sync factory '${message.factory}' returned a connector that differs from the one used in connect() ` +
                `(expected ${JSON.stringify(message.shape)}, got ${JSON.stringify(shape)}). Factories must behave ` +
                `the same in every window.`
            );
          }
          return null;
        });
        break;
      case 'DisposeConnector':
        this.disposeConnector(message.connection);
        break;
      case 'ResolveCredentials':
        this.respond(message.request, async (signal) => {
          const connector = this.connector(message.connection);
          if (connector.fetchCredentials == null) {
            throw new Error('Connector has no authenticator.');
          }

          const credentials = await connector.fetchCredentials(signal);
          if (credentials == null) {
            throw new Error('Authenticator did not return credentials.');
          }
          return credentials.token;
        });
        break;
      case 'Upload':
        this.respond(message.request, async (signal) => {
          const connector = this.connector(message.connection);
          if (connector.uploadCrud == null) {
            throw new Error('Connector has no upload function.');
          }

          await connector.uploadCrud(signal);
          return null;
        });
        break;
      case 'PostCheckpointRequest':
        this.respond(message.request, async (signal) => {
          const connector = this.connector(message.connection);
          if (connector.postCheckpointRequest == null) {
            throw new Error('Authenticator does not implement postCheckpointRequest.');
          }

          return await connector.postCheckpointRequest(message.client_id, message.request_id, signal);
        });
        break;
      case 'InvalidateCredentials':
        try {
          const result = this.connectors.get(message.connection)?.invalidateCredentials?.();
          Promise.resolve(result).catch((e) => this.logError('invalidateCredentials() failed', e));
        } catch (e) {
          this.logError('invalidateCredentials() failed', e);
        }
        break;
      case 'Abort':
        this.pendingRequests.get(message.request)?.abort(new Error('Request cancelled by the PowerSync SDK.'));
        break;
    }
  }

  private async respond(request: number, run: (signal: AbortSignal) => Promise<unknown>) {
    const controller = new AbortController();
    this.pendingRequests.set(request, controller);

    let result: SyncRequestResult;
    try {
      result = { Ok: (await run(controller.signal)) ?? null };
    } catch (e) {
      result = { Err: describeError(e) };
    } finally {
      this.pendingRequests.delete(request);
    }

    if (controller.signal.aborted || this.closed || this.threadId == null) {
      // Rust is no longer waiting for this response.
      return;
    }

    try {
      await powersyncCommand({ CompleteSyncRequest: { thread: this.threadId, request, result } });
    } catch (e) {
      this.logError('Could not complete sync request', e);
    }
  }

  private logError(message: string, error: unknown) {
    this.database.logger.log({ level: LogLevels.error, message, error });
  }

  /**
   * Removes this thread from the Rust thread table. Pending requests are retried on other threads.
   *
   * @param disconnectIfLast - Whether to disconnect the database if no other JavaScript context has it open.
   */
  async close(disconnectIfLast: boolean) {
    if (this.closed) {
      return;
    }

    this.closed = true;
    syncFactoryRegistry().listeners.delete(this.onFactoriesChanged);
    for (const controller of this.pendingRequests.values()) {
      controller.abort(new Error('Database has been closed.'));
    }
    this.pendingRequests.clear();
    this.connectors.clear();

    if (this.threadId != null) {
      await powersyncCommand({
        UnregisterSyncThread: {
          database: this.database.rustHandle,
          thread: this.threadId,
          disconnect_if_last: disconnectIfLast
        }
      });
    }
  }
}

function shapesEqual(a: ConnectorShape, b: ConnectorShape) {
  return (
    a.endpoint == b.endpoint &&
    a.upload == b.upload &&
    a.checkpoint_requests == b.checkpoint_requests &&
    a.invalidate == b.invalidate
  );
}

function describeError(e: unknown): string {
  if (e instanceof Error) {
    return e.message;
  }
  return String(e);
}
