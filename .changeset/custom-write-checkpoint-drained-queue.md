---
'@powersync/shared-internals': patch
---

Fix custom write checkpoints passed to `complete()` being ignored when the upload queue is empty, which kept downloaded data from being applied after local writes.
