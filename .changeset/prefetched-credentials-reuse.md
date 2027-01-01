---
'@powersync/shared-internals': patch
---

Fix credentials being fetched twice when a token is about to expire. The token fetched ahead of time is now cached and used for the reconnect.
