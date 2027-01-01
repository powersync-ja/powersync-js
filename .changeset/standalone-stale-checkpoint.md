---
'@powersync/shared-internals': patch
---

Standalone client: don't apply the checkpoint of a previous connection when retrying a checkpoint on a new connection. This made `waitForSync()` resolve before the new connection had synced.
