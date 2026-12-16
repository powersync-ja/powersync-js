---
'@powersync/shared-internals': patch
'@powersync/web': patch
---

Keep the `code` and `cause` of errors thrown by the database worker, e.g. `SQLITE_CORRUPT` from a failed query.
