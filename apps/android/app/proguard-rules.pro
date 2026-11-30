# Keep Firebase AI / Firestore model classes when minification is enabled.
-keepattributes Signature
-keepattributes *Annotation*
-keep class com.veronica.app.domain.** { *; }
-keepclassmembers class com.veronica.app.domain.** { *; }
-keepclassmembers class * { @kotlinx.serialization.SerialName <fields>; }
-dontwarn org.slf4j.**
