---
'@powersync/common': patch
---

Speed up how `AttachmentQueue` matches watched attachments against the attachments table. It used a nested scan that grew with the square of the number of attachments and could block the JavaScript thread for seconds on large queues. It now indexes both lists once.
