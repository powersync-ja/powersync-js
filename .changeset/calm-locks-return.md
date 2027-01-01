---
'@powersync/web': patch
---

Fix opening a database hanging forever when a previous attempt failed and SQLite could not close the connection. The files and locks of the failed attempt are now released, and the original error is reported.
