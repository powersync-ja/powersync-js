---
'@powersync/web': patch
---

Fix `SimpleOpfsVFS` databases failing to open with `disk I/O error` after a tab was closed in the middle of a large write transaction.
