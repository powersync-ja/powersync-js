---
'@powersync/shared-internals': patch
---

Fix `getUploadQueueStats(true)` reporting 20 bytes per entry instead of the size of the queued data.
