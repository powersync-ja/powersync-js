---
'@powersync/capacitor': patch
---

Support Android Gradle Plugin 9 (Capacitor 9). The plugin's release build type now uses `proguard-android-optimize.txt`, as AGP 9 rejects `proguard-android.txt`. The plugin also ships consumer R8 rules, so minified release builds (the Capacitor 9 default) no longer fail on missing annotation classes referenced by Tink, which `@capacitor-community/sqlite` brings in.
