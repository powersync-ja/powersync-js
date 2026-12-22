import * as Y from 'yjs';
import { ObservableV2 } from 'lib0/observable';
import { CommonPowerSyncDatabase, SyncStream } from '@powersync/common';

import { Uint8ArrayTob64 } from './binary-utils.ts';
import {
  YJS_SNAPSHOTS_TABLE_NAME,
  YJS_OPERATIONS_TABLE_NAME,
  YjsSnapshotsTableRow,
  YjsOperationsTableRow
} from './yjs-local-tables.ts';
import { DeFragmenter } from './defragmenter.ts';

export interface PowerSyncYjsEvents {
  /**
   * Triggered when document contents have been loaded from the database the first time.
   *
   * The document data may not have been synced from the PowerSync service at this point.
   */
  synced: () => void;
}

/** Name of the operations stream defined in `yjs-sync-streams.yaml`. */
export const YJS_OPERATION_STREAM_NAME = 'yjs_operation_stream';
/** Name of the snapshots stream defined in `yjs-sync-streams.yaml`. */
export const YJS_SNAPSHOT_STREAM_NAME = 'yjs_snapshot_stream';

/**
 * The sync streams that deliver one document's rows from `yjs_operations` and `yjs_snapshots`.
 *
 * Create them with `db.syncStream(name, parameters)`.
 */
export interface PowerSyncYjsStreams {
  operations: SyncStream;
  snapshots: SyncStream;
}

export interface PowerSyncYjsProviderOptions {
  /**
   * Which sync streams the provider subscribes to. It subscribes when it is created and
   * unsubscribes when it is destroyed. Other subscriptions to the same streams, e.g. from
   * other tabs, are not affected.
   *
   * - `true` (default): the streams from `yjs-sync-streams.yaml`, {@link YJS_OPERATION_STREAM_NAME}
   *   and {@link YJS_SNAPSHOT_STREAM_NAME}, with the parameters `{ yjs_document_id: documentId }`.
   * - {@link PowerSyncYjsStreams}: these streams instead, e.g. if you renamed the streams or
   *   use different subscription parameters.
   * - `false`: don't touch stream subscriptions at all. You are responsible for subscribing to
   *   streams that sync this document's operations and snapshots while the provider is in use.
   */
  streams?: PowerSyncYjsStreams | boolean;
}

/**
 * Configure bidirectional sync for a Yjs document with a PowerSync database.
 *
 * Local updates are stored in the `yjs_operations` table. Remote updates are read from
 * `yjs_operations` and `yjs_snapshots`.
 *
 * @param doc The Yjs document to sync.
 * @param db The PowerSync database.
 * @param documentId The ID of the document, as stored in the `document_id` columns.
 * @param options See {@link PowerSyncYjsProviderOptions}.
 */
export class PowerSyncYjsProvider extends ObservableV2<PowerSyncYjsEvents> {
  private abortController = new AbortController();

  constructor(
    public readonly doc: Y.Doc,
    public readonly db: CommonPowerSyncDatabase,
    public readonly documentId: string,
    options: PowerSyncYjsProviderOptions = {}
  ) {
    super();

    const streams = options.streams ?? true;
    if (streams === true) {
      this._subscribeToDefaultStreams();
    } else if (streams !== false) {
      this._subscribeToStreams(streams);
    }

    /**
     * Watch for changes to the yjsLocalTables() for this document.
     * This will be used to apply updates from other editors.
     * When we received an added item we apply the update to the Yjs document.
     */
    const updateQuery = db
      .query<YjsOperationsTableRow>({
        sql: /* sql */ `
          SELECT
            *
          FROM
            ${YJS_OPERATIONS_TABLE_NAME}
          WHERE
            document_id = ?
        `,
        parameters: [documentId]
      })
      .differentialWatch();
    const snapshotQuery = db
      .query<YjsSnapshotsTableRow>({
        sql: /* sql */ `
          SELECT
            *
          FROM
            ${YJS_SNAPSHOTS_TABLE_NAME}
          WHERE
            document_id = ?
        `,
        parameters: [documentId]
      })
      .differentialWatch();

    this.abortController.signal.addEventListener(
      'abort',
      () => {
        // Stop the watch query when the abort signal is triggered
        updateQuery.close();
        snapshotQuery.close();
      },
      { once: true }
    );

    this._storeUpdate = this._storeUpdate.bind(this);
    this.destroy = this.destroy.bind(this);

    /**
     * Local document updates get stored to the database and synced.
     *
     * These updates here originate from syncing remote updates.
     * Applying these updates to YJS should not result in the `_storeUpdate`
     * handler creating a new `document_update` record since we mark the `origin`
     * here and check the `origin` in `_storeUpdate`.
     */
    const defragmenter = new DeFragmenter((update) => Y.applyUpdateV2(doc, update, this));
    let synced = false;
    updateQuery.registerListener({
      onDiff: async (diff) => {
        for (const added of diff.added) {
          defragmenter.addFragment(
            added.operation_id!,
            added.fragment_b64!,
            added.fragment_index!,
            added.fragment_count!
          );
        }
        if (!synced) {
          synced = true;
          this.emit('synced', []);
        }
      },
      onError: (error) => {
        console.error('Error in PowerSyncYjsProvider update query:', error);
      }
    });
    snapshotQuery.registerListener({
      onDiff: async (diff) => {
        for (const added of diff.added) {
          defragmenter.addFragment(
            added.snapshot_id!,
            added.fragment_b64!,
            added.fragment_index!,
            added.fragment_count!
          );
        }
        if (!synced) {
          synced = true;
          this.emit('synced', []);
        }
      },
      onError: (error) => {
        console.error('Error in PowerSyncYjsProvider update query:', error);
      }
    });

    doc.on('updateV2', this._storeUpdate);
    doc.on('destroy', this.destroy);
  }

  /**
   * Subscribes to the given streams until the provider is destroyed.
   *
   * TODO: Only subscribe to snapshots when connecting/reconnecting to avoid
   *       redownloading every new snapshot unnecessarily. Blocked until the
   *       SDK can detect gaps in locally available operations and snapshots.
   */
  private _subscribeToStreams(streams: PowerSyncYjsStreams) {
    const signal = this.abortController.signal;
    for (const stream of [streams.operations, streams.snapshots]) {
      stream.subscribe().then(
        (subscription) => {
          if (signal.aborted) {
            // destroy() was called before the subscription resolved.
            subscription.unsubscribe();
            return;
          }
          signal.addEventListener('abort', () => subscription.unsubscribe(), { once: true });
        },
        (error) => {
          console.error(`PowerSyncYjsProvider failed to subscribe to sync stream ${stream.name}:`, error);
        }
      );
    }
  }

  /**
   * Subscribes to the default YJS streams.
   */
  private _subscribeToDefaultStreams() {
    const parameters = { yjs_document_id: this.documentId };
    this._subscribeToStreams({
      operations: this.db.syncStream(YJS_OPERATION_STREAM_NAME, parameters),
      snapshots: this.db.syncStream(YJS_SNAPSHOT_STREAM_NAME, parameters)
    });
  }

  private async _storeUpdate(update: Uint8Array, origin: any) {
    if (origin === this) {
      // update originated from the database / PowerSync - ignore
      return;
    }

    // SQLite allows strings up to 1 billion bytes, so we don't bother
    // splitting into fragments locally. Instead, that happens in
    // uploadData.
    await this.db.execute(
      /* sql */ `
        INSERT INTO
          ${YJS_OPERATIONS_TABLE_NAME} (
            id,
            document_id,
            operation_id,
            fragment_b64,
            fragment_index,
            fragment_count
          )
        VALUES
          (uuid (), ?, uuid (), ?, 0, 1)
      `,
      [this.documentId, Uint8ArrayTob64(update)]
    );
  }

  /**
   * Destroy this persistence provider, removing any attached event listeners and releasing
   * its sync stream subscriptions.
   */
  destroy() {
    this.abortController.abort();
    this.doc.off('updateV2', this._storeUpdate);
    this.doc.off('destroy', this.destroy);
  }

  /**
   * Delete data associated with this document from the database.
   *
   * Also call `destroy()` to remove any event listeners and prevent future updates to the database.
   */
  async deleteData() {
    await this.db.execute(
      /* sql */ `
        DELETE FROM ${YJS_OPERATIONS_TABLE_NAME}
        WHERE
          document_id = ?
      `,
      [this.documentId]
    );
    await this.db.execute(
      /* sql */ `
        DELETE FROM ${YJS_SNAPSHOTS_TABLE_NAME}
        WHERE
          document_id = ?
      `,
      [this.documentId]
    );
  }
}
