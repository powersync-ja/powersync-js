---
'@powersync/capacitor': patch
---

Fix the Android build under Android Gradle Plugin 9: the release build type now uses `proguard-android-optimize.txt`, as AGP 9 rejects `proguard-android.txt`.
