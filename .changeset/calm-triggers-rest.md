---
'@powersync/shared-internals': patch
---

Fix the periodic cleanup of diff triggers taking a write lock every 2 minutes when there is nothing to clean up. Trigger claims are now checked before the lock is taken, so they no longer block writes.
