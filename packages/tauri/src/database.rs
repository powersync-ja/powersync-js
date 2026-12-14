use crate::sync_threads::JsConnection;
use powersync::error::PowerSyncError;
use powersync::{PowerSyncDatabase, PriorityStatus, SyncStatusData};
use serde::ser::{SerializeSeq, SerializeStruct};
use serde::{Serialize, Serializer};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Emitter, Runtime};
use tokio::task::JoinHandle;
use tokio_stream::StreamExt;

pub struct TauriDatabaseState {
    pub database: PowerSyncDatabase,
    pub event_key: i32,
    /// The connection established by calling `connect()` in JavaScript, if any.
    ///
    /// This is an async mutex so that `connect()` and `disconnect()` calls from JavaScript are
    /// applied one after the other, in the order in which they were made.
    pub js_connection: tokio::sync::Mutex<Option<Arc<JsConnection>>>,
    forward_updates: JoinHandle<()>,
    forward_sync_status: JoinHandle<()>,
}

impl TauriDatabaseState {
    pub fn new<R: Runtime>(
        handle: AppHandle<R>,
        event_key: i32,
        source: PowerSyncDatabase,
    ) -> Self {
        let forward_updates = {
            let handle = handle.clone();
            let db = source.clone();
            let event_key = Arc::new(format!("table-updates:{}", event_key));

            tokio::spawn(async move {
                let mut stream = db.watch_all_updates();

                while let Some(update) = stream.next().await {
                    let cloned_handle = handle.clone();
                    let event_key = event_key.clone();

                    handle
                        .run_on_main_thread(move || {
                            cloned_handle
                                .emit(&event_key, &update)
                                .expect("should emit table update")
                        })
                        .expect("should run on main thread");
                }
            })
        };
        let forward_sync_status = {
            let db = source.clone();
            let event_key = format!("sync-status:{}", event_key);

            tokio::spawn(async move {
                let mut stream = db.watch_status();
                while let Some(status) = stream.next().await {
                    let cloned_handle = handle.clone();
                    let event_key = event_key.clone();

                    handle
                        .run_on_main_thread(move || {
                            cloned_handle
                                .emit(&event_key, SerializableSyncStatus(status))
                                .expect("should emit sync status change")
                        })
                        .expect("should run on main thread");
                }
            })
        };

        Self {
            database: source,
            event_key,
            js_connection: Default::default(),
            forward_updates,
            forward_sync_status,
        }
    }
}

impl Drop for TauriDatabaseState {
    fn drop(&mut self) {
        self.forward_updates.abort();
        self.forward_sync_status.abort();
    }
}

#[derive(Clone)]
pub(crate) struct SerializableSyncStatus(pub Arc<SyncStatusData>);

impl Serialize for SerializableSyncStatus {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let status = self.0.as_ref();
        // Note: This must match SyncStatusJson in shared-internals/src/db/crud/SyncStatus.ts
        let mut inner = serializer.serialize_struct("SyncStatusJson", 2)?;
        inner.serialize_field("core", &SerializableCoreSyncStatus(status))?;
        inner.serialize_field("dataFlow", &SerializableDataFlowStatus(status))?;

        inner.end()
    }
}

struct SerializableCoreSyncStatus<'a>(&'a SyncStatusData);

impl Serialize for SerializableCoreSyncStatus<'_> {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        #[derive(Serialize, Default)]
        struct EmptyDownloadProgress {
            buckets: HashMap<String, ()>,
        }

        let status = self.0;
        // Note: This must match CoreSyncStatus in shared-internals/src/client/sync/stream/core-instruction.ts
        let mut inner = serializer.serialize_struct("CoreSyncStatus", 5)?;
        inner.serialize_field("connected", &status.is_connected())?;
        inner.serialize_field("connecting", &&status.is_connecting())?;

        inner.serialize_field(
            "priority_status",
            &SerializablePriorityStatuses(status.priority_status()),
        )?;

        // Note: Download progress is not available outside of streams.
        if status.is_downloading() {
            let progress = Some(EmptyDownloadProgress::default());
            inner.serialize_field("downloading", &progress)
        } else {
            inner.serialize_field("downloading", &None::<()>)
        }?;

        inner.serialize_field("streams", status.internal_streams())?;

        inner.end()
    }
}

struct SerializablePriorityStatuses<'a>(&'a [PriorityStatus]);

impl Serialize for SerializablePriorityStatuses<'_> {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let mut seq = serializer.serialize_seq(Some(self.0.len()))?;
        for status in self.0 {
            seq.serialize_element(&SerializablePriorityStatus(status))?;
        }

        seq.end()
    }
}

struct SerializablePriorityStatus<'a>(&'a PriorityStatus);

impl Serialize for SerializablePriorityStatus<'_> {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let status = self.0;
        // Like the core extension, report timestamps as microseconds since the epoch.
        let last_synced_at = status
            .last_synced_at()
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .and_then(|duration| i64::try_from(duration.as_micros()).ok());

        // Note: This must match SyncPriorityStatus in shared-internals/src/client/sync/stream/core-instruction.ts
        let mut inner = serializer.serialize_struct("SyncPriorityStatus", 3)?;
        inner.serialize_field("priority", &status.priority)?;
        inner.serialize_field("last_synced_at", &last_synced_at)?;
        inner.serialize_field("has_synced", &status.has_synced())?;

        inner.end()
    }
}

struct SerializableDataFlowStatus<'a>(&'a SyncStatusData);

impl Serialize for SerializableDataFlowStatus<'_> {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let status = self.0;
        // Note: This must match JavaScriptSyncState in common/src/db/crud/SyncStatus.ts
        let mut inner = serializer.serialize_struct("JavaScriptSyncState", 3)?;
        inner.serialize_field("uploading", &status.is_uploading())?;
        inner.serialize_field(
            "downloadError",
            &status.download_error().map(SerializeAsJavaScriptError),
        )?;
        inner.serialize_field(
            "uploadError",
            &status.upload_error().map(SerializeAsJavaScriptError),
        )?;

        inner.end()
    }
}

struct SerializeAsJavaScriptError<'a>(&'a PowerSyncError);

impl<'a> Serialize for SerializeAsJavaScriptError<'a> {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let mut inner = serializer.serialize_struct("Error", 2)?;
        inner.serialize_field("name", "PowerSyncRustError")?;
        inner.serialize_field("message", &self.0.to_string())?;

        inner.end()
    }
}
