---
'@powersync/tauri-plugin': minor
'tauri-plugin-powersync': minor
---

Support calling `connect()` from JavaScript. The sync client keeps running in Rust and calls into JavaScript for authentication and uploads. Register connectors as named factories with `registerSyncProvider()` in every window, and syncing continues in another window when the one that connected is closed or reloaded. Both packages must be updated together.

`close()` now only disconnects the database if no other window has it open. Pass `{ disconnect: true }` to disconnect it for all windows.
