---
'@powersync/shared-internals': patch
---

Fix checkpoint requests failing with "Closing sync stream network requests before retry." when a stream subscription restarts the download iteration. They now wait for the next iteration. Closes https://github.com/powersync-ja/powersync-js/issues/1225.
