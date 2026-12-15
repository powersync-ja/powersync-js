import { SqliteValue, SyncStreamDescription, SyncStreamSubscribeOptions } from '@powersync/common';
import { SyncStatusJson } from '@powersync/shared-internals';
import { Channel, invoke } from '@tauri-apps/api/core';

export interface OpenDatabase {
  name: string;
  // Serialized schema for core extension
  schema: unknown;
}

export interface ExecuteSql {
  connection: number;
  sql: string;
  params: SqliteValue[];
  include_result_set: boolean;
}

export interface ExecuteBatch {
  connection: number;
  sql: string;
  params: SqliteValue[][];
}

export interface AcquireConnection {
  database: number;
  write: boolean;
  timeout?: number;
}

export interface SubscribeToStream extends SyncStreamDescription, SyncStreamSubscribeOptions {
  database: number;
}

/**
 * Describes which callbacks a connector created in JavaScript implements.
 *
 * This must match `ConnectorShape` in `src/sync_threads.rs`.
 */
export interface ConnectorShape {
  /** The PowerSync endpoint, set if and only if the connector has an authenticator. */
  endpoint: string | null;
  upload: boolean;
  checkpoint_requests: boolean;
  invalidate: boolean;
}

/**
 * Sync options forwarded to the Rust SDK, must match `ConnectOptions` in `src/js_connector.rs`.
 */
export interface RustConnectOptions {
  retry_delay_ms?: number;
  include_default_streams?: boolean;
  checkpoint_mode?: { mode: 'legacy' } | { mode: 'requests'; retry_delay_ms?: number };
}

export interface Connect {
  database: number;
  thread: number;
  connection: string;
  factory: string;
  pinned: boolean;
  shape: ConnectorShape;
  options: RustConnectOptions;
}

/**
 * Messages sent from Rust to a sync thread, must match `SyncRequest` in `src/sync_threads.rs`.
 */
export type SyncRequest =
  | { type: 'CreateConnector'; request: number; connection: string; factory: string; shape: ConnectorShape }
  | { type: 'DisposeConnector'; connection: string }
  | { type: 'ResolveCredentials'; request: number; connection: string }
  | { type: 'Upload'; request: number; connection: string }
  | { type: 'PostCheckpointRequest'; request: number; connection: string; client_id: string; request_id: string }
  | { type: 'InvalidateCredentials'; connection: string }
  | { type: 'Abort'; request: number };

export type SyncRequestResult = { Ok: unknown } | { Err: string };

export type Command =
  | { OpenDatabase: OpenDatabase }
  | { CloseHandle: number }
  | { AcquireConnection: AcquireConnection }
  | { ExecuteSql: ExecuteSql }
  | { ExecuteBatch: ExecuteBatch }
  | { Disconnect: number }
  | { SubscribeToStream: SubscribeToStream }
  | { UnsubscribeAll: { database: number } & SyncStreamDescription }
  | { GetSyncStatus: number }
  | { RegisterSyncThread: { database: number; channel: Channel<SyncRequest>; factories: string[] } }
  | { UpdateSyncThreadFactories: { thread: number; factories: string[] } }
  | { UnregisterSyncThread: { database: number; thread: number; disconnect_if_last: boolean } }
  | { Connect: Connect }
  | { CompleteSyncRequest: { thread: number; request: number; result: SyncRequestResult } };

export interface ExecuteSqlResult {
  is_autocommit: boolean;
  last_insert_rowid: number;
  changes: number;
  column_names: string[];
  rows: SqliteValue[][];
}

export interface ExecuteBatchResult {
  last_insert_rowid: number;
  changes: number;
}

export interface CreatedDatabase {
  handle: number;
  event_key: number;
}

export type CommandResult =
  | { CreatedDatabase: CreatedDatabase }
  | { CreatedHandle: number }
  | { ExecuteSqlResult: ExecuteSqlResult }
  | { ExecuteBatchResult: ExecuteBatchResult }
  | { SyncStatus: SyncStatusJson }
  | { CreatedSyncThread: number }
  | 'Void';

export async function powersyncCommand(command: Command): Promise<CommandResult> {
  return await invoke<CommandResult>('plugin:powersync|powersync', {
    command
  });
}
