---
'@powersync/react-native': patch
---

Fix type declarations under `"moduleResolution": "node16"` / `"nodenext"`: relative imports now include `.js` extensions, so exports like `PowerSyncDatabase` resolve.
