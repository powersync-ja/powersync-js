//! Support for connecting databases from JavaScript.
//!
//! The sync client itself always runs in Rust. It only needs JavaScript to run the user-provided
//! authenticator and uploader. Since any JavaScript context (we call them "sync threads") can go
//! away at any time (reloads, navigations, closed windows), we keep a table of all JavaScript
//! contexts able to run connector callbacks. Each JS connection has an active thread that it sends
//! requests to. When that thread goes away, pending requests are retried on another thread that
//! can create an equivalent connector from the same named factory.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tokio::sync::{oneshot, watch};
use tokio_util::sync::CancellationToken;

pub type ThreadId = u64;
pub type RequestId = u64;

/// Identifies a shared [crate::database::TauriDatabaseState] (we use its event key, which is
/// unique for each opened database).
pub type DatabaseKey = i32;

/// Sends a [SyncRequest] to a JavaScript context. An error indicates that the context is gone.
pub type SyncRequestSender = Arc<dyn Fn(SyncRequest) -> Result<(), String> + Send + Sync>;

/// Describes which connector callbacks a JavaScript connector provides.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ConnectorShape {
    /// The PowerSync endpoint to connect to, set if and only if the connector has an
    /// authenticator.
    pub endpoint: Option<String>,
    /// Whether the connector can upload local mutations.
    pub upload: bool,
    /// Whether the authenticator implements `postCheckpointRequest`.
    pub checkpoint_requests: bool,
    /// Whether the authenticator implements `invalidateCredentials`.
    pub invalidate: bool,
}

/// Messages sent from Rust to a JavaScript sync thread.
///
/// Messages with a `request` id expect a response through `CompleteSyncRequest`.
#[derive(Clone, Debug, Serialize)]
#[serde(tag = "type")]
pub enum SyncRequest {
    CreateConnector {
        request: RequestId,
        connection: String,
        factory: String,
        shape: ConnectorShape,
    },
    DisposeConnector {
        connection: String,
    },
    ResolveCredentials {
        request: RequestId,
        connection: String,
    },
    Upload {
        request: RequestId,
        connection: String,
    },
    PostCheckpointRequest {
        request: RequestId,
        connection: String,
        client_id: String,
        request_id: String,
    },
    InvalidateCredentials {
        connection: String,
    },
    Abort {
        request: RequestId,
    },
}

/// Why a call to JavaScript did not return a value.
#[derive(Debug, PartialEq, Eq)]
pub enum CallError {
    /// The connection has been replaced by another `connect()` call, or was disconnected.
    Cancelled,
    /// The JavaScript callback threw.
    Js(String),
}

enum AttemptError {
    ThreadDied,
    Cancelled,
    Js(String),
}

struct ThreadEntry {
    webview: String,
    window: String,
    database: DatabaseKey,
    factories: HashSet<String>,
    sender: SyncRequestSender,
    pending: HashMap<RequestId, oneshot::Sender<Result<Value, String>>>,
}

#[derive(Default)]
struct RegistryState {
    // A BTreeMap since thread ids are increasing: Iterating over this yields the oldest threads
    // first.
    threads: BTreeMap<ThreadId, ThreadEntry>,
}

/// The table of all JavaScript sync threads.
pub struct SyncThreadRegistry {
    state: Mutex<RegistryState>,
    next_thread: AtomicU64,
    next_request: AtomicU64,
    /// Incremented whenever the set of threads (or their factories) changes, used to wake up
    /// requests waiting for a thread.
    version: watch::Sender<u64>,
}

/// A connection established by calling `connect()` in JavaScript.
pub struct JsConnection {
    /// The JavaScript-generated id of this connection, used to refer to connector instances.
    pub id: String,
    pub database: DatabaseKey,
    /// The name of the factory used to create connectors on other threads.
    pub factory: String,
    /// Whether [Self::factory] is a thread-local factory that only exists on the thread having
    /// called `connect()`.
    pub pinned: bool,
    pub shape: ConnectorShape,
    preferred_thread: ThreadId,
    state: Mutex<ConnectionState>,
    cancel: CancellationToken,
}

struct ConnectionState {
    active: Option<ThreadId>,
    /// Threads on which a connector instance for this connection exists.
    built_on: HashSet<ThreadId>,
}

impl JsConnection {
    /// Creates a connection for a connector that has already been built on the `caller` thread.
    pub fn new(
        id: String,
        database: DatabaseKey,
        factory: String,
        pinned: bool,
        shape: ConnectorShape,
        caller: ThreadId,
    ) -> Self {
        Self {
            id,
            database,
            factory,
            pinned,
            shape,
            preferred_thread: caller,
            state: Mutex::new(ConnectionState {
                active: Some(caller),
                built_on: HashSet::from([caller]),
            }),
            cancel: CancellationToken::new(),
        }
    }

    pub fn is_retired(&self) -> bool {
        self.cancel.is_cancelled()
    }

    /// The thread that called `connect()` for this connection.
    pub fn preferred_thread(&self) -> ThreadId {
        self.preferred_thread
    }

    fn is_built_on(&self, thread: ThreadId) -> bool {
        self.state.lock().unwrap().built_on.contains(&thread)
    }

    fn mark_built(&self, thread: ThreadId) {
        self.state.lock().unwrap().built_on.insert(thread);
    }

    fn thread_died(&self, thread: ThreadId) {
        let mut state = self.state.lock().unwrap();
        state.built_on.remove(&thread);
        if state.active == Some(thread) {
            state.active = None;
        }
    }

    fn active_thread(&self) -> Option<ThreadId> {
        let state = self.state.lock().unwrap();
        state.active.filter(|t| state.built_on.contains(t))
    }
}

/// Removes a pending request and asks JavaScript to abort it when the future waiting for the
/// response is dropped before completing.
struct PendingGuard<'a> {
    registry: &'a SyncThreadRegistry,
    thread: ThreadId,
    request: RequestId,
    armed: bool,
}

impl Drop for PendingGuard<'_> {
    fn drop(&mut self) {
        if !self.armed {
            return;
        }

        let sender = {
            let mut state = self.registry.state.lock().unwrap();
            state.threads.get_mut(&self.thread).and_then(|entry| {
                entry.pending.remove(&self.request)?;
                Some(entry.sender.clone())
            })
        };

        if let Some(sender) = sender {
            let _ = sender(SyncRequest::Abort {
                request: self.request,
            });
        }
    }
}

impl Default for SyncThreadRegistry {
    fn default() -> Self {
        Self {
            state: Default::default(),
            next_thread: AtomicU64::new(0),
            next_request: AtomicU64::new(0),
            version: watch::Sender::new(0),
        }
    }
}

impl SyncThreadRegistry {
    fn bump_version(&self) {
        self.version.send_modify(|v| *v = v.wrapping_add(1));
    }

    /// Adds a JavaScript context able to create connectors from the given factories.
    pub fn register(
        &self,
        webview: String,
        window: String,
        database: DatabaseKey,
        factories: impl IntoIterator<Item = String>,
        sender: SyncRequestSender,
    ) -> ThreadId {
        let id = self.next_thread.fetch_add(1, Ordering::SeqCst);
        {
            let mut state = self.state.lock().unwrap();
            state.threads.insert(
                id,
                ThreadEntry {
                    webview,
                    window,
                    database,
                    factories: factories.into_iter().collect(),
                    sender,
                    pending: Default::default(),
                },
            );
        }

        self.bump_version();
        id
    }

    /// Returns the database a thread has been registered for, or `None` if the thread does not
    /// exist (anymore).
    pub fn thread_database(&self, thread: ThreadId) -> Option<DatabaseKey> {
        let state = self.state.lock().unwrap();
        state.threads.get(&thread).map(|t| t.database)
    }

    /// Replaces the factories a thread is able to create connectors from.
    ///
    /// Pinned factories (registered through [Self::add_factory]) are kept.
    pub fn update_factories(
        &self,
        thread: ThreadId,
        factories: impl IntoIterator<Item = String>,
        keep: impl Fn(&str) -> bool,
    ) -> bool {
        let found = {
            let mut state = self.state.lock().unwrap();
            match state.threads.get_mut(&thread) {
                Some(entry) => {
                    entry.factories.retain(|f| keep(f));
                    entry.factories.extend(factories);
                    true
                }
                None => false,
            }
        };

        if found {
            self.bump_version();
        }
        found
    }

    /// Adds a single factory to a thread.
    pub fn add_factory(&self, thread: ThreadId, factory: String) -> bool {
        let found = {
            let mut state = self.state.lock().unwrap();
            match state.threads.get_mut(&thread) {
                Some(entry) => {
                    entry.factories.insert(factory);
                    true
                }
                None => false,
            }
        };

        if found {
            self.bump_version();
        }
        found
    }

    /// Removes a thread, failing all requests pending on it (which will then be retried on other
    /// threads).
    pub fn unregister(&self, thread: ThreadId) -> bool {
        let removed = {
            let mut state = self.state.lock().unwrap();
            state.threads.remove(&thread)
        };

        let found = removed.is_some();
        // Drop outside of the lock: This drops pending senders, which wakes up waiters.
        drop(removed);
        if found {
            self.bump_version();
        }
        found
    }

    /// Removes all threads living in the given webview, e.g. because it has been reloaded.
    pub fn remove_webview(&self, label: &str) {
        self.remove_where(|t| t.webview == label);
    }

    /// Removes all threads living in webviews of the given window, e.g. because it has been
    /// destroyed.
    pub fn remove_window(&self, label: &str) {
        self.remove_where(|t| t.window == label);
    }

    fn remove_where(&self, predicate: impl Fn(&ThreadEntry) -> bool) {
        let removed: Vec<ThreadEntry> = {
            let mut state = self.state.lock().unwrap();
            let ids: Vec<ThreadId> = state
                .threads
                .iter()
                .filter(|(_, t)| predicate(t))
                .map(|(id, _)| *id)
                .collect();

            ids.into_iter()
                .filter_map(|id| state.threads.remove(&id))
                .collect()
        };

        if !removed.is_empty() {
            drop(removed);
            self.bump_version();
        }
    }

    /// Whether any JavaScript context still has the given database open.
    pub fn has_threads_for(&self, database: DatabaseKey) -> bool {
        let state = self.state.lock().unwrap();
        state.threads.values().any(|t| t.database == database)
    }

    /// Waits until the given thread is removed (returning `true`), or until the connection is
    /// retired (returning `false`).
    pub async fn wait_until_removed(&self, thread: ThreadId, connection: &JsConnection) -> bool {
        let mut version = self.version.subscribe();
        loop {
            if !self.state.lock().unwrap().threads.contains_key(&thread) {
                return true;
            }

            tokio::select! {
                _ = connection.cancel.cancelled() => return false,
                // The sender is owned by self, so this can't fail.
                _ = version.changed() => {},
            }
        }
    }

    /// Completes a request previously sent to JavaScript.
    pub fn complete(&self, thread: ThreadId, request: RequestId, result: Result<Value, String>) {
        let sender = {
            let mut state = self.state.lock().unwrap();
            state
                .threads
                .get_mut(&thread)
                .and_then(|t| t.pending.remove(&request))
        };

        if let Some(sender) = sender {
            // The receiver may have been dropped in the meantime, that's fine.
            let _ = sender.send(result);
        }
    }

    fn sender_for(&self, thread: ThreadId) -> Option<SyncRequestSender> {
        let state = self.state.lock().unwrap();
        state.threads.get(&thread).map(|t| t.sender.clone())
    }

    /// Sends a message to a thread without waiting for a response.
    fn send_to(&self, thread: ThreadId, message: SyncRequest) {
        if let Some(sender) = self.sender_for(thread) {
            if let Err(e) = sender(message) {
                log::warn!("Could not send message to sync thread {thread}: {e}");
                self.unregister(thread);
            }
        }
    }

    /// Sends a message that doesn't need a response to the active thread of a connection, if
    /// there is one.
    pub fn send_to_active(&self, connection: &JsConnection, message: SyncRequest) {
        if let Some(thread) = connection.active_thread() {
            self.send_to(thread, message);
        }
    }

    /// Cancels all requests of the connection and disposes connector instances created for it.
    pub fn retire(&self, connection: &JsConnection) {
        connection.cancel.cancel();
        let built: Vec<ThreadId> = {
            let mut state = connection.state.lock().unwrap();
            state.active = None;
            state.built_on.drain().collect()
        };

        if connection.pinned {
            let mut state = self.state.lock().unwrap();
            if let Some(entry) = state.threads.get_mut(&connection.preferred_thread) {
                entry.factories.remove(&connection.factory);
            }
        }

        for thread in built {
            self.send_to(
                thread,
                SyncRequest::DisposeConnector {
                    connection: connection.id.clone(),
                },
            );
        }
    }

    /// Picks a thread to run connector callbacks on, if one is available.
    fn try_elect(&self, connection: &JsConnection) -> Option<ThreadId> {
        let state = self.state.lock().unwrap();
        let mut connection_state = connection.state.lock().unwrap();

        let is_eligible = |id: ThreadId| {
            state.threads.get(&id).is_some_and(|t| {
                t.database == connection.database && t.factories.contains(&connection.factory)
            })
        };

        if let Some(active) = connection_state.active {
            if is_eligible(active) {
                return Some(active);
            }
        }

        let chosen = if is_eligible(connection.preferred_thread) {
            Some(connection.preferred_thread)
        } else {
            state.threads.keys().copied().find(|id| is_eligible(*id))
        };

        connection_state.active = chosen;
        chosen
    }

    /// Waits for a thread able to serve requests for the connection.
    async fn elect(&self, connection: &JsConnection) -> ThreadId {
        let mut version = self.version.subscribe();
        loop {
            if let Some(thread) = self.try_elect(connection) {
                return thread;
            }

            // The sender is owned by self, so this can't fail.
            let _ = version.changed().await;
        }
    }

    /// Sends a single request to a thread and waits for its response.
    async fn attempt(
        &self,
        connection: &JsConnection,
        thread: ThreadId,
        make_request: impl FnOnce(RequestId) -> SyncRequest,
    ) -> Result<Value, AttemptError> {
        let request = self.next_request.fetch_add(1, Ordering::SeqCst);
        let (tx, rx) = oneshot::channel();

        let sender = {
            let mut state = self.state.lock().unwrap();
            let Some(entry) = state.threads.get_mut(&thread) else {
                return Err(AttemptError::ThreadDied);
            };

            entry.pending.insert(request, tx);
            entry.sender.clone()
        };

        let mut guard = PendingGuard {
            registry: self,
            thread,
            request,
            armed: true,
        };

        if let Err(e) = sender(make_request(request)) {
            log::warn!("Could not send request to sync thread {thread}: {e}");
            guard.armed = false;
            self.unregister(thread);
            return Err(AttemptError::ThreadDied);
        }

        let result = tokio::select! {
            // Dropping the guard here sends an abort request to JavaScript.
            _ = connection.cancel.cancelled() => return Err(AttemptError::Cancelled),
            result = rx => result,
        };
        guard.armed = false;

        match result {
            Ok(Ok(value)) => Ok(value),
            Ok(Err(error)) => Err(AttemptError::Js(error)),
            // The sender has been dropped, which happens when the thread is removed.
            Err(_) => Err(AttemptError::ThreadDied),
        }
    }

    /// Runs a connector callback in JavaScript.
    ///
    /// This waits for a thread able to create a connector for the connection, creating a connector
    /// instance on that thread if necessary. When the thread goes away before responding, the
    /// request is retried on another thread.
    pub async fn call(
        &self,
        connection: &JsConnection,
        make_request: impl Fn(RequestId) -> SyncRequest,
    ) -> Result<Value, CallError> {
        loop {
            if connection.is_retired() {
                return Err(CallError::Cancelled);
            }

            let thread = tokio::select! {
                _ = connection.cancel.cancelled() => return Err(CallError::Cancelled),
                thread = self.elect(connection) => thread,
            };

            if !connection.is_built_on(thread) {
                let created = self
                    .attempt(connection, thread, |request| SyncRequest::CreateConnector {
                        request,
                        connection: connection.id.clone(),
                        factory: connection.factory.clone(),
                        shape: connection.shape.clone(),
                    })
                    .await;

                match created {
                    Ok(_) => {
                        connection.mark_built(thread);
                        if connection.is_retired() {
                            // We've raced with retire(), which may not have seen this connector.
                            self.send_to(
                                thread,
                                SyncRequest::DisposeConnector {
                                    connection: connection.id.clone(),
                                },
                            );
                            return Err(CallError::Cancelled);
                        }
                    }
                    Err(AttemptError::ThreadDied) => {
                        connection.thread_died(thread);
                        continue;
                    }
                    Err(AttemptError::Cancelled) => return Err(CallError::Cancelled),
                    Err(AttemptError::Js(e)) => {
                        return Err(CallError::Js(format!(
                            "Could not create connector from sync factory '{}': {e}",
                            connection.factory
                        )))
                    }
                }
            }

            match self.attempt(connection, thread, &make_request).await {
                Ok(value) => return Ok(value),
                Err(AttemptError::ThreadDied) => {
                    connection.thread_died(thread);
                    continue;
                }
                Err(AttemptError::Cancelled) => return Err(CallError::Cancelled),
                Err(AttemptError::Js(e)) => return Err(CallError::Js(e)),
            }
        }
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use std::time::Duration;
    use tokio::sync::mpsc::{unbounded_channel, UnboundedReceiver};

    fn shape() -> ConnectorShape {
        ConnectorShape {
            endpoint: Some("https://example.org".to_string()),
            upload: true,
            checkpoint_requests: false,
            invalidate: false,
        }
    }

    fn fake_thread(
        registry: &SyncThreadRegistry,
        webview: &str,
        factories: &[&str],
    ) -> (ThreadId, UnboundedReceiver<SyncRequest>) {
        let (tx, rx) = unbounded_channel();
        let id = registry.register(
            webview.to_string(),
            webview.to_string(),
            0,
            factories.iter().map(|s| s.to_string()),
            Arc::new(move |msg| tx.send(msg).map_err(|e| e.to_string())),
        );
        (id, rx)
    }

    fn connection(caller: ThreadId) -> Arc<JsConnection> {
        Arc::new(JsConnection::new(
            "conn".to_string(),
            0,
            "main".to_string(),
            false,
            shape(),
            caller,
        ))
    }

    fn upload_request(connection: &JsConnection) -> impl Fn(RequestId) -> SyncRequest + '_ {
        |request| SyncRequest::Upload {
            request,
            connection: connection.id.clone(),
        }
    }

    fn request_id(msg: &SyncRequest) -> RequestId {
        match msg {
            SyncRequest::CreateConnector { request, .. }
            | SyncRequest::ResolveCredentials { request, .. }
            | SyncRequest::Upload { request, .. }
            | SyncRequest::PostCheckpointRequest { request, .. }
            | SyncRequest::Abort { request } => *request,
            other => panic!("Message without request id: {other:?}"),
        }
    }

    #[tokio::test]
    async fn sends_requests_to_caller() {
        let registry = Arc::new(SyncThreadRegistry::default());
        let (_other, mut other_rx) = fake_thread(&registry, "a", &["main"]);
        let (caller, mut caller_rx) = fake_thread(&registry, "b", &["main"]);
        let conn = connection(caller);

        let task = tokio::spawn({
            let registry = registry.clone();
            let conn = conn.clone();
            async move { registry.call(&conn, upload_request(&conn)).await }
        });

        let msg = caller_rx.recv().await.unwrap();
        assert!(matches!(msg, SyncRequest::Upload { .. }));
        registry.complete(caller, request_id(&msg), Ok(Value::Null));
        assert_eq!(task.await.unwrap(), Ok(Value::Null));
        assert!(other_rx.try_recv().is_err());
    }

    #[tokio::test]
    async fn fails_over_to_oldest_thread() {
        let registry = Arc::new(SyncThreadRegistry::default());
        let (first, mut first_rx) = fake_thread(&registry, "a", &["main"]);
        let (_unrelated, mut unrelated_rx) = fake_thread(&registry, "b", &["other"]);
        let (_second, mut second_rx) = fake_thread(&registry, "c", &["main"]);
        let (caller, mut caller_rx) = fake_thread(&registry, "d", &["main"]);
        let conn = connection(caller);

        let task = tokio::spawn({
            let registry = registry.clone();
            let conn = conn.clone();
            async move { registry.call(&conn, upload_request(&conn)).await }
        });

        // The caller receives the request, then dies before responding.
        assert!(matches!(
            caller_rx.recv().await.unwrap(),
            SyncRequest::Upload { .. }
        ));
        registry.remove_webview("d");

        // The oldest thread with a matching factory gets asked to create a connector.
        let create = first_rx.recv().await.unwrap();
        let SyncRequest::CreateConnector { ref factory, .. } = create else {
            panic!("Expected CreateConnector, got {create:?}");
        };
        assert_eq!(factory, "main");
        registry.complete(first, request_id(&create), Ok(Value::Null));

        let upload = first_rx.recv().await.unwrap();
        assert!(matches!(upload, SyncRequest::Upload { .. }));
        registry.complete(first, request_id(&upload), Ok(Value::Null));

        assert_eq!(task.await.unwrap(), Ok(Value::Null));
        assert!(unrelated_rx.try_recv().is_err());
        assert!(second_rx.try_recv().is_err());

        // Subsequent requests don't create a connector again.
        let task = tokio::spawn({
            let registry = registry.clone();
            let conn = conn.clone();
            async move { registry.call(&conn, upload_request(&conn)).await }
        });
        let upload = first_rx.recv().await.unwrap();
        assert!(matches!(upload, SyncRequest::Upload { .. }));
        registry.complete(first, request_id(&upload), Err("failed".to_string()));
        assert_eq!(
            task.await.unwrap(),
            Err(CallError::Js("failed".to_string()))
        );
    }

    #[tokio::test]
    async fn waits_for_thread() {
        let registry = Arc::new(SyncThreadRegistry::default());
        let (caller, _caller_rx) = fake_thread(&registry, "a", &["main"]);
        let conn = connection(caller);
        registry.unregister(caller);

        let task = tokio::spawn({
            let registry = registry.clone();
            let conn = conn.clone();
            async move { registry.call(&conn, upload_request(&conn)).await }
        });

        tokio::time::sleep(Duration::from_millis(50)).await;
        assert!(!task.is_finished());

        // A thread without the factory doesn't help.
        let (other, mut other_rx) = fake_thread(&registry, "b", &[]);
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert!(other_rx.try_recv().is_err());

        // Once it registers the factory, it should be used.
        registry.update_factories(other, ["main".to_string()], |_| false);
        let create = other_rx.recv().await.unwrap();
        assert!(matches!(create, SyncRequest::CreateConnector { .. }));
        registry.complete(other, request_id(&create), Ok(Value::Null));
        let upload = other_rx.recv().await.unwrap();
        registry.complete(other, request_id(&upload), Ok(Value::Bool(true)));

        assert_eq!(task.await.unwrap(), Ok(Value::Bool(true)));
    }

    #[tokio::test]
    async fn retire_cancels_and_disposes() {
        let registry = Arc::new(SyncThreadRegistry::default());
        let (caller, mut caller_rx) = fake_thread(&registry, "a", &["main"]);
        let conn = connection(caller);

        let task = tokio::spawn({
            let registry = registry.clone();
            let conn = conn.clone();
            async move { registry.call(&conn, upload_request(&conn)).await }
        });

        let upload = caller_rx.recv().await.unwrap();
        let request = request_id(&upload);
        registry.retire(&conn);

        assert_eq!(task.await.unwrap(), Err(CallError::Cancelled));

        let mut received = vec![];
        while let Ok(msg) = caller_rx.try_recv() {
            received.push(msg);
        }
        assert!(received.iter().any(
            |m| matches!(m, SyncRequest::DisposeConnector { connection } if connection == "conn")
        ));
        assert!(received
            .iter()
            .any(|m| matches!(m, SyncRequest::Abort { request: r } if *r == request)));

        // Late responses are ignored.
        registry.complete(caller, request, Ok(Value::Null));

        // New calls on the retired connection fail immediately.
        assert_eq!(
            registry.call(&conn, upload_request(&conn)).await,
            Err(CallError::Cancelled)
        );
    }

    #[tokio::test]
    async fn retire_cancels_waiting_requests() {
        let registry = Arc::new(SyncThreadRegistry::default());
        let conn = connection(42);

        let task = tokio::spawn({
            let registry = registry.clone();
            let conn = conn.clone();
            async move { registry.call(&conn, upload_request(&conn)).await }
        });
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert!(!task.is_finished());

        registry.retire(&conn);
        assert_eq!(task.await.unwrap(), Err(CallError::Cancelled));
    }

    #[tokio::test]
    async fn retiring_pinned_connection_removes_factory() {
        let registry = Arc::new(SyncThreadRegistry::default());
        let (caller, _rx) = fake_thread(&registry, "a", &["main"]);
        registry.add_factory(caller, "__pinned:1".to_string());

        let conn = JsConnection::new(
            "conn".to_string(),
            0,
            "__pinned:1".to_string(),
            true,
            shape(),
            caller,
        );
        assert_eq!(registry.try_elect(&conn), Some(caller));

        registry.retire(&conn);
        let state = registry.state.lock().unwrap();
        let factories = &state.threads.get(&caller).unwrap().factories;
        assert!(factories.contains("main"));
        assert!(!factories.contains("__pinned:1"));
    }

    #[tokio::test]
    async fn dropping_call_sends_abort() {
        let registry = Arc::new(SyncThreadRegistry::default());
        let (caller, mut caller_rx) = fake_thread(&registry, "a", &["main"]);
        let conn = connection(caller);

        let task = tokio::spawn({
            let registry = registry.clone();
            let conn = conn.clone();
            async move { registry.call(&conn, upload_request(&conn)).await }
        });

        let upload = caller_rx.recv().await.unwrap();
        task.abort();
        let _ = task.await;

        let abort = caller_rx.recv().await.unwrap();
        assert!(matches!(abort, SyncRequest::Abort { request } if request == request_id(&upload)));
    }

    #[tokio::test]
    async fn tracks_threads_per_database() {
        let registry = SyncThreadRegistry::default();
        assert!(!registry.has_threads_for(0));

        let (first, _first_rx) = fake_thread(&registry, "a", &[]);
        let (second, _second_rx) = fake_thread(&registry, "b", &[]);
        assert!(registry.has_threads_for(0));
        assert!(!registry.has_threads_for(1));

        registry.unregister(first);
        assert!(registry.has_threads_for(0));
        registry.remove_webview("b");
        assert!(!registry.has_threads_for(0));
        assert!(!registry.unregister(second));
    }

    #[tokio::test]
    async fn waits_until_thread_removed() {
        let registry = Arc::new(SyncThreadRegistry::default());
        let (caller, _rx) = fake_thread(&registry, "a", &["main"]);
        let conn = connection(caller);

        let task = tokio::spawn({
            let registry = registry.clone();
            let conn = conn.clone();
            async move {
                registry
                    .wait_until_removed(conn.preferred_thread(), &conn)
                    .await
            }
        });
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert!(!task.is_finished());

        // Unrelated changes don't complete the wait.
        let (_other, _other_rx) = fake_thread(&registry, "b", &["main"]);
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert!(!task.is_finished());

        registry.remove_webview("a");
        assert!(task.await.unwrap());

        // Retiring the connection also completes the wait.
        let (caller, _rx) = fake_thread(&registry, "c", &["main"]);
        let conn = connection(caller);
        let task = tokio::spawn({
            let registry = registry.clone();
            let conn = conn.clone();
            async move {
                registry
                    .wait_until_removed(conn.preferred_thread(), &conn)
                    .await
            }
        });
        registry.retire(&conn);
        assert!(!task.await.unwrap());
    }

    #[tokio::test]
    async fn ignores_threads_of_other_databases() {
        let registry = Arc::new(SyncThreadRegistry::default());
        let (tx, mut other_db_rx) = unbounded_channel();
        registry.register(
            "a".to_string(),
            "a".to_string(),
            1,
            ["main".to_string()],
            Arc::new(move |msg| tx.send(msg).map_err(|e| e.to_string())),
        );
        let conn = connection(42);

        assert_eq!(registry.try_elect(&conn), None);
        assert!(other_db_rx.try_recv().is_err());
    }
}
