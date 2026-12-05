---
'@powersync/common': patch
---

Fix the attachment queue overwriting a row that changed while its upload or download was in flight. A `deleteFile` call made during an upload is no longer replaced by `SYNCED`, so the remote file is deleted on the next pass.
