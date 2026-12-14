use crate::database::SerializableSyncStatus;
use crate::database::TauriDatabaseState;
use crate::error::PowerSyncTauriError;
use crate::handle::{Handle, SharedWithJavaScript};
use crate::js_connector::{build_sync_options, ConnectOptions};
use crate::sync_threads::{
    ConnectorShape, JsConnection, RequestId, SyncRequest, SyncRequestSender, SyncThreadRegistry,
    ThreadId,
};
use crate::{PowerSync, Result};
use powersync::error::PowerSyncError;
use powersync::schema::SchemaOrCustom;
use powersync::{StreamPriority, StreamSubscriptionOptions};
use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ToSqlOutput, ValueRef};
use rusqlite::{params_from_iter, Connection, ToSql};
use serde::de::{Error, SeqAccess, Visitor};
use serde::ser::SerializeSeq;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::value::RawValue;
use std::fmt::Formatter;
use std::sync::Arc;
use std::time::Duration;
use tauri::async_runtime::Mutex;
use tauri::ipc::{Channel, JavaScriptChannelId};
use tauri::{command, AppHandle, Runtime, State, Webview};

/// Prefix of names for factories that only exist on a single thread, because `connect()` has been
/// called with an authenticator or uploader instead of a factory name.
const PINNED_FACTORY_PREFIX: &str = "__pinned:";

#[derive(Deserialize)]
pub enum Command {
    OpenDatabase(OpenDatabase),
    CloseHandle(Handle),
    AcquireConnection {
        database: Handle,
        write: bool,
        timeout: Option<f64>,
    },
    ExecuteSql(ExecuteSql),
    ExecuteBatch(ExecuteBatch),
    Disconnect(Handle),
    SubscribeToStream(SubscribeToStream),
    UnsubscribeAll {
        database: Handle,
        name: String,
        parameters: Option<serde_json::Value>,
    },
    GetSyncStatus(Handle),
    RegisterSyncThread {
        database: Handle,
        channel: JavaScriptChannelId,
        factories: Vec<String>,
    },
    UpdateSyncThreadFactories {
        thread: ThreadId,
        factories: Vec<String>,
    },
    UnregisterSyncThread {
        database: Handle,
        thread: ThreadId,
        /// Whether to disconnect the database if no other JavaScript context has it open.
        disconnect_if_last: bool,
    },
    Connect(Connect),
    CompleteSyncRequest {
        thread: ThreadId,
        request: RequestId,
        result: std::result::Result<serde_json::Value, String>,
    },
}

#[derive(Deserialize)]
pub struct Connect {
    /// The database to connect.
    pub database: Handle,
    /// The sync thread calling `connect()`, which has already created a connector.
    pub thread: ThreadId,
    /// The id of the connector created by the calling thread.
    pub connection: String,
    /// The name of the factory to create connectors on other threads.
    pub factory: String,
    /// Whether the factory only exists on the calling thread.
    pub pinned: bool,
    pub shape: ConnectorShape,
    #[serde(default)]
    pub options: ConnectOptions,
}

#[derive(Deserialize)]
pub struct OpenDatabase {
    pub name: String,
    pub schema: Box<RawValue>,
}

#[derive(Deserialize)]
pub struct ExecuteSql {
    pub connection: Handle,
    pub sql: String,
    pub params: Vec<SqliteValue>,
}

impl ExecuteSql {
    fn run(
        &self,
        connection: &Connection,
    ) -> std::result::Result<ExecuteSqlResult, PowerSyncError> {
        let mut stmt = connection.prepare(&self.sql)?;
        let params = params_from_iter(&self.params);

        let column_names = stmt.column_names().iter().map(|s| s.to_string()).collect();
        let num_columns = stmt.column_count();
        let mut cursor = stmt.query(params)?;
        let mut rows = Vec::new();

        while let Some(row) = cursor.next()? {
            let mut wrapped_row: Vec<SqliteValue> = Vec::with_capacity(num_columns);
            for i in 0..num_columns {
                wrapped_row.push(row.get(i)?);
            }

            rows.push(wrapped_row);
        }

        Ok(ExecuteSqlResult {
            is_autocommit: connection.is_autocommit(),
            last_insert_rowid: connection.last_insert_rowid(),
            changes: connection.changes(),
            column_names,
            rows,
        })
    }
}

#[derive(Deserialize)]
pub struct ExecuteBatch {
    pub connection: Handle,
    pub sql: String,
    pub params: Vec<Vec<SqliteValue>>,
}

impl ExecuteBatch {
    fn run(&self, connection: &Connection) -> std::result::Result<CommandResult, PowerSyncError> {
        let mut stmt = connection.prepare(&self.sql)?;
        for instantiation in &self.params {
            let mut cursor = stmt.query(params_from_iter(instantiation.iter()))?;
            while cursor.next()?.is_some() {}
        }

        Ok(CommandResult::ExecuteBatchResult {
            last_insert_rowid: connection.last_insert_rowid(),
            changes: connection.changes(),
        })
    }
}

pub enum SqliteValue {
    Text(String),
    Integer(i64),
    Real(f64),
    Blob(Vec<u8>),
    Null,
}

impl<'de> Deserialize<'de> for SqliteValue {
    fn deserialize<D>(deserializer: D) -> std::result::Result<Self, D::Error>
    where
        D: Deserializer<'de>,
    {
        struct ValueVisitor;

        impl<'de> Visitor<'de> for ValueVisitor {
            type Value = SqliteValue;

            fn expecting(&self, formatter: &mut Formatter) -> std::fmt::Result {
                write!(
                    formatter,
                    "Expected a SQLite value (string, number, boolean, array of bytes, null)"
                )
            }

            fn visit_bool<E>(self, v: bool) -> std::result::Result<Self::Value, E>
            where
                E: Error,
            {
                // SQLite has no boolean type, bind like the web SDK does (true = 1, false = 0).
                Ok(SqliteValue::Integer(i64::from(v)))
            }

            fn visit_i64<E>(self, v: i64) -> std::result::Result<Self::Value, E>
            where
                E: Error,
            {
                Ok(SqliteValue::Integer(v))
            }

            fn visit_u64<E>(self, v: u64) -> std::result::Result<Self::Value, E>
            where
                E: Error,
            {
                // Wrapping cast (v as i64) would silently corrupt values > i64::MAX.
                i64::try_from(v)
                    .map(SqliteValue::Integer)
                    .map_err(E::custom)
            }

            fn visit_f64<E>(self, v: f64) -> std::result::Result<Self::Value, E>
            where
                E: Error,
            {
                Ok(SqliteValue::Real(v))
            }

            fn visit_str<E>(self, v: &str) -> std::result::Result<Self::Value, E>
            where
                E: Error,
            {
                Ok(SqliteValue::Text(v.to_owned()))
            }

            fn visit_unit<E>(self) -> std::result::Result<Self::Value, E>
            where
                E: Error,
            {
                Ok(SqliteValue::Null)
            }

            fn visit_seq<A>(self, mut seq: A) -> std::result::Result<Self::Value, A::Error>
            where
                A: SeqAccess<'de>,
            {
                let mut items: Vec<u8> = match seq.size_hint() {
                    Some(size) => Vec::with_capacity(size),
                    None => Vec::new(),
                };

                while let Some(item) = seq.next_element()? {
                    items.push(item);
                }

                Ok(SqliteValue::Blob(items))
            }
        }

        deserializer.deserialize_any(ValueVisitor)
    }
}

impl Serialize for SqliteValue {
    fn serialize<S>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        match self {
            SqliteValue::Text(text) => serializer.serialize_str(text),
            SqliteValue::Integer(int) => serializer.serialize_i64(*int),
            SqliteValue::Real(double) => serializer.serialize_f64(*double),
            SqliteValue::Blob(bytes) => {
                let mut seq = serializer.serialize_seq(Some(bytes.len()))?;
                for byte in bytes {
                    seq.serialize_element(byte)?;
                }
                seq.end()
            }
            SqliteValue::Null => serializer.serialize_unit(),
        }
    }
}

impl FromSql for SqliteValue {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        Ok(match value {
            ValueRef::Null => Self::Null,
            ValueRef::Integer(int) => Self::Integer(int),
            ValueRef::Real(double) => Self::Real(double),
            ValueRef::Text(text) => Self::Text(
                str::from_utf8(text)
                    .map_err(FromSqlError::other)?
                    .to_string(),
            ),
            ValueRef::Blob(bytes) => Self::Blob(bytes.into()),
        })
    }
}

impl ToSql for SqliteValue {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        Ok(match self {
            SqliteValue::Text(text) => ToSqlOutput::Borrowed(ValueRef::Text(text.as_bytes())),
            SqliteValue::Integer(int) => ToSqlOutput::Borrowed(ValueRef::Integer(*int)),
            SqliteValue::Real(double) => ToSqlOutput::Borrowed(ValueRef::Real(*double)),
            SqliteValue::Blob(bytes) => ToSqlOutput::Borrowed(ValueRef::Blob(bytes)),
            SqliteValue::Null => ToSqlOutput::Borrowed(ValueRef::Null),
        })
    }
}

#[derive(Serialize)]
pub struct ExecuteSqlResult {
    pub is_autocommit: bool,
    pub last_insert_rowid: i64,
    pub changes: u64,
    pub column_names: Vec<String>,
    pub rows: Vec<Vec<SqliteValue>>,
}

#[derive(Deserialize)]
pub struct SubscribeToStream {
    database: Handle,
    name: String,
    parameters: Option<serde_json::Value>,
    ttl: Option<f64>,
    priority: Option<StreamPriority>,
}

#[derive(Serialize)]
pub enum CommandResult {
    CreatedDatabase {
        handle: Handle,
        event_key: i32,
    },
    CreatedHandle(Handle),
    ExecuteSqlResult(ExecuteSqlResult),
    ExecuteBatchResult {
        last_insert_rowid: i64,
        changes: u64,
    },
    SyncStatus(SerializableSyncStatus),
    CreatedSyncThread(ThreadId),
    Void,
}

#[command]
pub(crate) async fn powersync<R: Runtime>(
    app: AppHandle<R>,
    webview: Webview<R>,
    powersync: State<'_, PowerSync<R>>,
    command: Command,
) -> Result<CommandResult> {
    let response = match command {
        Command::OpenDatabase(open) => {
            let db = powersync.open_database(
                app,
                &open.name,
                SchemaOrCustom::from(open.schema.as_ref()),
            )?;

            let event_key = db.event_key;
            CommandResult::CreatedDatabase {
                handle: powersync.handles.put(SharedWithJavaScript::Database(db)),
                event_key,
            }
        }
        Command::CloseHandle(handle) => {
            powersync.handles.delete(handle)?;
            CommandResult::Void
        }
        Command::AcquireConnection {
            database,
            write,
            timeout,
        } => {
            let timeout = timeout.map(Duration::from_secs_f64);

            let handle = powersync.handles.lookup(database)?;
            let resolved = handle.as_database()?;

            let obtain_connection = async {
                if write {
                    resolved.writer().await
                } else {
                    resolved.reader().await
                }
            };

            let conn = Arc::new(Mutex::new(match timeout {
                Some(timeout) => tokio::time::timeout(timeout, obtain_connection)
                    .await
                    .map_err(|_| PowerSyncTauriError::TimeoutExpired)?,
                None => obtain_connection.await,
            }?));
            CommandResult::CreatedHandle(
                powersync
                    .handles
                    .put(SharedWithJavaScript::Connection(conn)),
            )
        }
        Command::ExecuteSql(ref stmt) => {
            let handle = powersync.handles.lookup(stmt.connection)?;
            let connection = handle.as_connection()?;
            let connection = connection.lock().await;

            CommandResult::ExecuteSqlResult(stmt.run(&connection)?)
        }
        Command::ExecuteBatch(batch) => {
            let handle = powersync.handles.lookup(batch.connection)?;
            let connection = handle.as_connection()?;
            let connection = connection.lock().await;

            batch.run(&connection)?
        }
        Command::Disconnect(handle) => {
            let handle = powersync.handles.lookup(handle)?;
            let state = handle.as_database_state()?;
            disconnect(state, &powersync.sync_threads).await;

            CommandResult::Void
        }
        Command::SubscribeToStream(subscribe) => {
            let handle = powersync.handles.lookup(subscribe.database)?;
            let database = handle.as_database()?;
            let subscription = database
                .sync_stream(&subscribe.name, subscribe.parameters.as_ref())
                .subscribe_with({
                    let mut options: StreamSubscriptionOptions = Default::default();
                    if let Some(ttl) = subscribe.ttl {
                        options.with_ttl(Duration::from_secs_f64(ttl));
                    }
                    if let Some(priority) = subscribe.priority {
                        options.with_priority(priority);
                    }

                    options
                })
                .await?;

            CommandResult::CreatedHandle(
                powersync
                    .handles
                    .put(SharedWithJavaScript::Subscription(subscription)),
            )
        }
        Command::UnsubscribeAll {
            database,
            name,
            parameters,
        } => {
            let handle = powersync.handles.lookup(database)?;
            let database = handle.as_database()?;
            database
                .sync_stream(&name, parameters.as_ref())
                .unsubscribe_all()
                .await?;

            CommandResult::Void
        }
        Command::GetSyncStatus(handle) => {
            let handle = powersync.handles.lookup(handle)?;
            let database = handle.as_database()?;

            CommandResult::SyncStatus(SerializableSyncStatus(database.status()))
        }
        Command::RegisterSyncThread {
            database,
            channel,
            factories,
        } => {
            let handle = powersync.handles.lookup(database)?;
            let state = handle.as_database_state()?;

            let channel: Channel<SyncRequest> = channel.channel_on(webview.clone());
            let sender: SyncRequestSender =
                Arc::new(move |message| channel.send(message).map_err(|e| e.to_string()));

            let thread = powersync.sync_threads.register(
                webview.label().to_string(),
                webview.window().label().to_string(),
                state.event_key,
                factories,
                sender,
            );
            CommandResult::CreatedSyncThread(thread)
        }
        Command::UpdateSyncThreadFactories { thread, factories } => {
            if !powersync
                .sync_threads
                .update_factories(thread, factories, |name| {
                    name.starts_with(PINNED_FACTORY_PREFIX)
                })
            {
                return Err(PowerSyncTauriError::NoSuchSyncThread(thread));
            }

            CommandResult::Void
        }
        Command::UnregisterSyncThread {
            database,
            thread,
            disconnect_if_last,
        } => {
            let registry = &powersync.sync_threads;
            registry.unregister(thread);

            if disconnect_if_last {
                let handle = powersync.handles.lookup(database)?;
                let state = handle.as_database_state()?;

                // Windows that were closed or reloaded have already been removed from the thread
                // table, so this only counts database instances that are still alive.
                if !registry.has_threads_for(state.event_key) {
                    disconnect(state, registry).await;
                }
            }

            CommandResult::Void
        }
        Command::CompleteSyncRequest {
            thread,
            request,
            result,
        } => {
            powersync.sync_threads.complete(thread, request, result);
            CommandResult::Void
        }
        Command::Connect(connect) => {
            let handle = powersync.handles.lookup(connect.database)?;
            let state = handle.as_database_state()?;
            let registry = &powersync.sync_threads;

            if registry.thread_database(connect.thread) != Some(state.event_key) {
                return Err(PowerSyncTauriError::NoSuchSyncThread(connect.thread));
            }

            let connection = Arc::new(JsConnection::new(
                connect.connection,
                state.event_key,
                connect.factory,
                connect.pinned,
                connect.shape,
                connect.thread,
            ));
            let options =
                match build_sync_options(registry.clone(), connection.clone(), &connect.options) {
                    Ok(options) => options,
                    Err(e) => {
                        // Dispose the connector the caller has created for this connection.
                        registry.retire(&connection);
                        return Err(e);
                    }
                };

            if connection.pinned {
                registry.add_factory(connect.thread, connection.factory.clone());
            }

            // Like the web SDK, the latest connect() call wins: It replaces the current connection
            // (regardless of which JavaScript context it's been established from).
            {
                let mut current = state.js_connection.lock().await;
                let previous = current.replace(connection.clone());
                // This stops the sync tasks of the previous connection before starting new ones.
                state.database.connect(options).await;
                if let Some(previous) = previous {
                    registry.retire(&previous);
                }
            }

            if connection.pinned {
                disconnect_when_caller_goes_away(state, registry.clone(), connection);
            }

            CommandResult::Void
        }
    };

    Ok(response)
}

/// Disconnects a database, cancelling the JavaScript connection (if any).
async fn disconnect(state: &TauriDatabaseState, registry: &SyncThreadRegistry) {
    let mut current = state.js_connection.lock().await;
    // Disconnect first so that sync tasks stop before pending JavaScript callbacks are cancelled
    // (which would otherwise surface as sync errors).
    state.database.disconnect().await;
    if let Some(previous) = current.take() {
        registry.retire(&previous);
    }
}

/// Connectors passed to `connect()` directly (instead of through a named factory) only exist in
/// the calling JavaScript context. When that context goes away, nothing can serve the connection
/// anymore, so we disconnect the database instead of waiting forever.
fn disconnect_when_caller_goes_away(
    state: &Arc<TauriDatabaseState>,
    registry: Arc<SyncThreadRegistry>,
    connection: Arc<JsConnection>,
) {
    // Don't keep the database alive just for this task.
    let state = Arc::downgrade(state);

    tauri::async_runtime::spawn(async move {
        if !registry
            .wait_until_removed(connection.preferred_thread(), &connection)
            .await
        {
            // The connection has been replaced or disconnected in the meantime.
            return;
        }

        let Some(state) = state.upgrade() else {
            return;
        };

        let mut current = state.js_connection.lock().await;
        if current
            .as_ref()
            .is_some_and(|c| Arc::ptr_eq(c, &connection))
        {
            state.database.disconnect().await;
            current.take();
            registry.retire(&connection);
        }
    });
}
