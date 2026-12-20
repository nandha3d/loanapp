# Flutter / AndroidX / Firebase / Printing / MLKit keep rules for R8 release builds.
-keepattributes *Annotation*
-keepattributes Signature,InnerClasses,EnclosingMethod

# Preserve Flutter engine & plugin entrypoints
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.** { *; }
-keep class io.flutter.util.** { *; }
-keep class io.flutter.view.** { *; }
-keep class io.flutter.** { *; }
-keep class io.flutter.plugins.** { *; }

# Suppress harmless missing-class R8 warnings from optional Play Core / SLF4J refs
-dontwarn com.google.android.play.core.**
-dontwarn org.slf4j.**
-dontwarn javax.annotation.**
-dontwarn com.google.errorprone.annotations.**

# Preserve Google Sign-In / GMS Auth classes for R8 release builds
-keep class com.google.android.gms.auth.** { *; }
-keep class com.google.android.gms.common.** { *; }
-keep class com.google.android.gms.tasks.** { *; }
