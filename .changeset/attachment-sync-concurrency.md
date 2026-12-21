---
'@powersync/common': minor
---

Add a `syncConcurrency` option to `AttachmentQueue` to upload, download and delete several attachments at the same time. The default of `1` keeps the current behaviour of processing one attachment at a time.
