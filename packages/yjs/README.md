# Yjs Helper

Usage instructions:

## 1. Create Tables

In your backend DB, create the two tables in `yjs_tables.sql`, alongside your other tables. You'll need your own (PowerSync-enabled) table for the document metadata, with one row per document.

Optional: add a foreign key to both `document_id` columns.

## 2. Create Sync Streams

In your PowerSync Sync Streams config, add the two streams in `yjs-sync-streams.yaml`, alongside your other sync streams. Fill in both TODOs with the _same_ query for document_ids to subscribe; we give an example assuming you have a `documents` table with an ID column.

## 3. Register Local Tables

Add our local PowerSync table definitions to your Schema:

```ts
import { yjsLocalTables } from '@/yjs-helper/ts';
import { Schema } from '@powersync/web';

export const AppSchema = new Schema({
  // Your other tables...

  ...yjsLocalTables()
});
```

## 4. Configure uploadData Helper

In your PowerSyncBackendConnector's `uploadData` function, before uploading `CrudEntry`s, process them with `batchYjsUpdates`. For example:

```ts
const batch = await database.getCrudBatch(200);
if (!batch) {
  return;
}
const crud = batchYjsUpdates(batch.crud);

// Now upload crud normally.
```

## 5. Create PowerSyncYjsProvider and Connect

Create a `PowerSyncYjsProvider` for each open document, passing the Yjs document, your PowerSync database and the document's ID. Call `destroy()` when the document is closed.

```ts
import { PowerSyncYjsProvider } from '@/yjs-helper/ts';

const provider = new PowerSyncYjsProvider(ydoc, db, documentId);

// When the document is closed:
provider.destroy();
```

By default, the provider subscribes to the two streams from step 2 with the parameters `{ yjs_document_id: documentId }`, and releases those subscriptions in `destroy()`. Other subscriptions to the same streams, such as the same document open in another tab, are not affected.

Use the `streams` option to change this:

```ts
// Default: subscribe to yjs_operation_stream and yjs_snapshot_stream.
new PowerSyncYjsProvider(ydoc, db, documentId, { streams: true });

// Subscribe to your own streams, e.g. if you renamed them or use different parameters.
new PowerSyncYjsProvider(ydoc, db, documentId, {
  streams: {
    operations: db.syncStream('my_operation_stream', { doc: documentId }),
    snapshots: db.syncStream('my_snapshot_stream', { doc: documentId })
  }
});

// Don't touch stream subscriptions at all. You must keep streams that sync this
// document's operations and snapshots subscribed while the provider is in use.
new PowerSyncYjsProvider(ydoc, db, documentId, { streams: false });
```
