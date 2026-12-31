---
'@powersync/shared-internals': patch
---

Run `TriggerManagerImpl` diff trigger setup, disposal, and stale resource cleanup inside `writeTransaction` instead of `writeLock` so DDL statements commit atomically instead of flushing per statement.
