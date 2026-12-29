# Applied to apps that use this plugin, when they minify with R8.
#
# @capacitor-community/sqlite (a required peer dependency) brings in Google Tink
# through androidx.security:security-crypto. Tink references these compile-time-only
# annotations, and R8 fails the app's release build on the missing classes. Nothing
# uses them at runtime, so it is safe to ignore them. The Capacitor 9 app template
# minifies release builds by default.
-dontwarn com.google.errorprone.annotations.CanIgnoreReturnValue
-dontwarn com.google.errorprone.annotations.CheckReturnValue
-dontwarn com.google.errorprone.annotations.Immutable
-dontwarn com.google.errorprone.annotations.RestrictedApi
-dontwarn javax.annotation.Nullable
-dontwarn javax.annotation.concurrent.GuardedBy
