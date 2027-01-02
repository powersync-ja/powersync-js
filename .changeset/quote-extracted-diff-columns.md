---
'@powersync/shared-internals': patch
---

Fix `withExtractedDiff` failing with a syntax error for tracked columns named like SQL keywords, such as `order` or `group`.
