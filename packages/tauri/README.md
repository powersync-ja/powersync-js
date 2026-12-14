<p align="center">
  <a href="https://www.powersync.com" target="_blank"><img src="https://github.com/powersync-ja/.github/assets/7372448/d2538c43-c1a0-4c47-9a76-41462dba484f"/></a>
</p>

_[PowerSync](https://www.powersync.com) keeps a client-side SQLite database in sync with your backend database. Changes appear across users and devices in real-time, user interactions feel instant and your app continues to work even when offline. Supports Postgres, MongoDB, MySQL, and SQL Server. Client SDKs are available for a wide range of environments including web, mobile, desktop, headless and embedded._

# PowerSync Tauri SDK

> [!NOTE]
> This SDK is currently in an [alpha state](https://docs.powersync.com/resources/feature-status), intended for external testing and public feedback. While this SDK exposes the same stable JavaScript APIs as our other JavaScript SDKs, it is based on our Rust SDK which is also in an alpha state. The Rust layer and the IPC protocol between the JS and Rust packages are subject to change.
> Expect breaking changes and instability as development continues.

The PowerSync Tauri SDK (the `@powersync/tauri-plugin` package for JavaScript and the `tauri-plugin-powersync` crate) enable you to use PowerSync in Tauri (v2) apps.

For detailed usage instructions, see the full SDK reference [here](https://docs.powersync.com/client-sdks/reference/tauri).

## Installation

To use this package, add `@powersync/tauri-plugin` using your favorite package management tool for JavaScript. Also use `cargo add tauri-plugin-powersync` in your `src-tauri` to add required native sources.

In `src-tauri/capabilities/default.json`, ensure `powersync:default` is listed under `permissions` to make PowerSync APIs available to JavaScript.

In your `lib.rs`, ensure the plugin is loaded:

```diff
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![connect])
+       .plugin(tauri_plugin_powersync::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### Customizing the HTTP client

By default, the plugin uses a default `reqwest::Client` to connect to the PowerSync Service. To configure TLS, timeouts, proxies or a user agent for the sync connection, pass your own client with `init_with_options`:

```Rust
let client = reqwest::Client::builder()
    .user_agent("my-app")
    .build()
    .expect("could not build HTTP client");

tauri::Builder::default()
    .plugin(tauri_plugin_powersync::init_with_options(
        tauri_plugin_powersync::PowerSyncOptions::default().with_http_client(client),
    ))
```

This is also useful on Android, where the default TLS verifier (`rustls-platform-verifier`) rejects certificates without an OCSP responder ([rustls/rustls-platform-verifier#221](https://github.com/rustls/rustls-platform-verifier/issues/221)), a common setup since Let's Encrypt stopped issuing them. In that case, build a client with a bundled root store (e.g. via `reqwest`'s `tls_certs_only` and the `webpki-root-certs` crate) and pass it via `with_http_client`.

Once your native code is ready, create a new `PowerSyncTauriDatabase` with a schema to start using PowerSync:

```TypeScript
import { column, Schema, Table } from '@powersync/common';
import { PowerSyncTauriDatabase } from '@powersync/tauri-plugin';
import { appDataDir } from '@tauri-apps/api/path';

const lists = new Table({
  created_at: column.text,
  name: column.text
});

const schema = new Schema({ lists });

const db = new PowerSyncTauriDatabase({
  schema,
  database: {
    dbFilename: 'app.db',
    dbLocationAsync: appDataDir,
  }
});
```

## Connecting from JavaScript

The sync client always runs in Rust, so that it keeps running while windows are opened, closed or reloaded. It calls into JavaScript to obtain authentication tokens and to upload local changes.

Because any window can go away at any time, connectors are created by named _sync factories_ that every window registers. Define them once in a module that each window's entry point imports:

```TypeScript
// sync-provider.ts
import { defineSyncProvider, registerSyncProvider } from '@powersync/tauri-plugin';

export const provider = defineSyncProvider({
  main: () => ({
    powerSyncEndpoint: 'https://[your instance].powersync.journeyapps.com',
    authenticator: new MyAuthenticator(),
    upload: async ({ database }) => {
      const transaction = await database.getNextCrudTransaction();
      // ... upload transaction.crud to your backend
      await transaction?.complete();
    }
  })
});

registerSyncProvider(provider);
```

Then, connect from any window:

```TypeScript
import './sync-provider';

await db.connect({ factory: 'main' });
```

The connector created in the window calling `connect()` is used first. When that window is closed or reloaded, pending and future requests continue in another window that has the database open and the factory registered. If no such window exists, requests wait until one does. Factories should therefore behave the same in every window.

As on other platforms, calling `connect()` again (from any window) replaces the current connection, and `disconnect()` stops syncing for all windows.

Calling `close()` on a database only disconnects it if no other window has it open. Pass `{ disconnect: true }` to disconnect it for all windows.

You can also pass an authenticator and upload function directly (`db.connect({ powerSyncEndpoint, authenticator, upload })`). These only exist in the calling window, so the database disconnects when that window is closed or reloaded.

Some limitations apply when connecting from JavaScript:

- `PowerSyncBackendConnector` is not supported. Use an `Authenticator` and an upload function instead.
- The `params`, `appMetadata`, `fetchStrategy`, `crudUploadThrottleMs`, `connectTimeoutMs` and `diagnostics` options are not supported and throw. Only the HTTP connection method is available.
- Don't mix `connect()` calls from JavaScript and Rust for the same database.

## Sharing databases

Multiple Tauri windows opening the same `PowerSyncTauriDatabase` (as identified by its file name) will share the same underlying database.
Watched queries, table updates and the sync status are shared between all of them.

After a `PowerSyncTauriDatabase` has been initialized (await `.init()` to be sure), a database opened in JavaScript can also be shared with your Rust code.

For that, use the `PowerSyncTauriDatabase.rustHandle` getter and pass the returned integer to one of your Tauri commands. That command can recover the underlying database, and use all full Rust SDK APIs on it:

```Rust
#[tauri::command]
async fn connect<R: Runtime>(
    app: AppHandle<R>,
    handle: usize,
) -> tauri_plugin_powersync::Result<()> {
    let ps = app.powersync();
    let database = ps.database_from_javascript_handle(handle)?;

    let options = SyncOptions::new(
        "[Your PowerSync instance URL]",
        MyAuthenticator,
        MyMutationUploader { db: database.clone() },
    );
    // Connect the database opened in JavaScript using the PowerSync Rust SDK.
    database.connect(options).await;

    Ok(())
}
```

`MyAuthenticator` and `MyMutationUploader` implement the Rust SDK's `Authenticator` and `MutationUploader` traits. For examples of both, see the [Tauri SDK reference](https://docs.powersync.com/client-sdks/reference/tauri).

## Demos

For a simple example app using Tauri, check out the [demos/tauri-app](../../demos/tauri-app/) demo.

## Found a bug or need help?

- Join our [Discord server](https://discord.gg/powersync) where you can browse topics from our community, ask questions, share feedback, or just say hello :)
- Please open a [GitHub issue](https://github.com/powersync-ja/powersync-js/issues) when you come across a bug.
- Have feedback or an idea? [Submit an idea](https://roadmap.powersync.com/tabs/5-roadmap/submit-idea) via our public roadmap or [schedule a chat](https://calendly.com/powersync-product/powersync-chat) with someone from our product team.
