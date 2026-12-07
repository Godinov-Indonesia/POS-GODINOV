# ── Flutter Plugins ───────────────────────────────────────────────────────────
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.** { *; }
-keep class io.flutter.plugins.** { *; }
-keep class io.flutter.util.** { *; }
-keep class io.flutter.view.** { *; }
-dontwarn com.google.android.play.core.**

# ── Drift / SQLite ────────────────────────────────────────────────────────────
-keep class com.tekartik.** { *; }
-keep class org.sqlite.** { *; }
-keep class eu.simonbinder.sqlite3_flutter_libs.** { *; }

# ── flutter_secure_storage & Tink Keystore ────────────────────────────────────
-keep class androidx.security.crypto.** { *; }
-keep class com.it_nomads.fluttersecurestorage.** { *; }
-keep class com.google.crypto.tink.** { *; }
-keepclassmembers enum com.it_nomads.fluttersecurestorage.** {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}

# ── mobile_scanner / CameraX / Google MLKit Barcode ───────────────────────────
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.** { *; }
-keep class dev.steenbakker.mobile_scanner.** { *; }
-keep class androidx.camera.** { *; }
