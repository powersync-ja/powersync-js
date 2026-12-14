use powersync::error::PowerSyncError;
use powersync::schema::SchemaOrCustom;
use powersync::{env::PowerSyncEnvironment, ConnectionPool, PowerSyncDatabase};
use rusqlite::Connection;
use std::collections::hash_map::Entry;
use std::marker::PhantomData;
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::{Arc, Weak};
use std::{collections::HashMap, sync::Mutex};
use tauri::{
    plugin::{Builder, TauriPlugin},
    webview::PageLoadEvent,
    AppHandle, Manager, RunEvent, Runtime, WindowEvent,
};

mod commands;
mod database;
mod error;
mod handle;
mod js_connector;
mod sync_threads;

use crate::database::TauriDatabaseState;
use crate::handle::JavaScriptHandles;
use crate::sync_threads::SyncThreadRegistry;
pub use error::Result;

/// Extensions to [`tauri::App`], [`tauri::AppHandle`] and [`tauri::Window`] to access the PowerSync
/// plugin.
pub trait PowerSyncExt<R: Runtime> {
    fn powersync(&self) -> &PowerSync<R>;
}

impl<R: Runtime, T: Manager<R>> PowerSyncExt<R> for T {
    fn powersync(&self) -> &PowerSync<R> {
        self.state::<PowerSync<R>>().inner()
    }
}

pub struct PowerSync<R: Runtime> {
    app: PhantomData<AppHandle<R>>,
    databases: Mutex<HashMap<String, Weak<TauriDatabaseState>>>,
    event_id_counter: AtomicI32,
    http_client: reqwest::Client,
    pub(crate) handles: JavaScriptHandles,
    /// JavaScript contexts able to run connector callbacks for databases connected from
    /// JavaScript.
    pub(crate) sync_threads: Arc<SyncThreadRegistry>,
}

impl<R: Runtime> PowerSync<R> {
    pub(crate) fn open_database(
        &self,
        app: AppHandle<R>,
        name: &str,
        schema: SchemaOrCustom,
    ) -> Result<Arc<TauriDatabaseState>> {
        let mut map = self.databases.lock().unwrap();
        let mut entry = map.entry(name.to_owned());

        if let Entry::Occupied(entry) = &mut entry {
            if let Some(existing) = entry.get().upgrade() {
                return Ok(existing);
            }
        };

        PowerSyncEnvironment::powersync_auto_extension()?;
        let pool = if name == ":memory:" {
            ConnectionPool::single_connection(
                Connection::open_in_memory().map_err(PowerSyncError::from)?,
            )
        } else {
            ConnectionPool::open(name)?
        };

        let env = PowerSyncEnvironment::custom(
            self.http_client.clone(),
            pool,
            PowerSyncEnvironment::tokio(),
        );

        let database = PowerSyncDatabase::new(env, schema);
        let event_id = self.event_id_counter.fetch_add(1, Ordering::SeqCst);
        let db = Arc::new(TauriDatabaseState::new(app, event_id, database));
        entry.insert_entry(Arc::downgrade(&db));

        Ok(db)
    }

    /// Resolves a [PowerSyncDatabase] from the handle obtained from
    /// `PowerSyncTauriDatabase.rustHandle` in JavaScript.
    pub fn database_from_javascript_handle(&self, handle: usize) -> Result<PowerSyncDatabase> {
        let handle = self.handles.lookup(handle)?;
        Ok(handle.as_database()?.clone())
    }
}

/// Options to customize the PowerSync plugin, passed to [init_with_options].
#[derive(Default)]
pub struct PowerSyncOptions {
    http_client: Option<reqwest::Client>,
}

impl PowerSyncOptions {
    /// Uses the given [reqwest::Client] for all HTTP requests the PowerSync SDK makes (including
    /// the sync stream), e.g. to configure TLS, timeouts, proxies or a user agent.
    ///
    /// The client is shared between all databases opened through this plugin.
    pub fn with_http_client(mut self, client: reqwest::Client) -> Self {
        self.http_client = Some(client);
        self
    }
}

/// Initializes the plugin with default options.
///
/// To customize the plugin, use [init_with_options] instead.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    init_with_options(PowerSyncOptions::default())
}

/// Installs the registry that sync factories (used to create connectors when databases are
/// connected from JavaScript) are registered in. The JavaScript package creates this registry
/// itself if it's missing, but installing it here ensures a single registry exists for each
/// webview before any app code runs.
const SYNC_REGISTRY_INIT_SCRIPT: &str = r#"
(function () {
  if (!globalThis.__POWERSYNC_TAURI_SYNC__) {
    Object.defineProperty(globalThis, '__POWERSYNC_TAURI_SYNC__', {
      value: { factories: Object.create(null), listeners: new Set() },
      enumerable: false,
      writable: false,
      configurable: false
    });
  }
})();
"#;

/// Initializes the plugin with the given [PowerSyncOptions].
pub fn init_with_options<R: Runtime>(options: PowerSyncOptions) -> TauriPlugin<R> {
    let http_client = options.http_client.unwrap_or_default();

    Builder::new("powersync")
        .invoke_handler(tauri::generate_handler![commands::powersync])
        .js_init_script(SYNC_REGISTRY_INIT_SCRIPT)
        .setup(move |app, _api| {
            let powersync = PowerSync {
                app: PhantomData::<AppHandle<R>>,
                databases: Default::default(),
                handles: Default::default(),
                event_id_counter: Default::default(),
                http_client,
                sync_threads: Default::default(),
            };
            app.manage(powersync);
            Ok(())
        })
        .on_page_load(|webview, payload| {
            // A page load (reload or navigation) means all JavaScript state in the webview is
            // gone, so it can no longer run connector callbacks.
            if payload.event() == PageLoadEvent::Started {
                if let Some(powersync) = webview.try_state::<PowerSync<R>>() {
                    powersync.sync_threads.remove_webview(webview.label());
                }
            }
        })
        .on_event(|app, event| {
            if let RunEvent::WindowEvent {
                label,
                event: WindowEvent::Destroyed,
                ..
            } = event
            {
                if let Some(powersync) = app.try_state::<PowerSync<R>>() {
                    powersync.sync_threads.remove_window(label);
                }
            }
        })
        .build()
}
