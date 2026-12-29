---
'@powersync/shared-internals': patch
---

Fix `disconnectAndClear({ soft: true })` keeping data in local-only tables. They are now cleared unless `clearLocal` is set to `false`.
