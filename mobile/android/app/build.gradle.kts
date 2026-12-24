import java.util.Properties
import java.io.FileInputStream
import java.util.Base64
import java.net.URI
import java.security.KeyStore
import java.security.MessageDigest
import java.security.cert.X509Certificate
import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
    // Firebase (FCM) — reads google-services.json.
    id("com.google.gms.google-services") apply false
}

// Release signing config — read from android/key.properties (gitignored; written
// from GitHub secrets in CI). Falls back to debug signing when absent so local
// `flutter run` still works without the release keystore.
val keystoreProperties = Properties()
val keystorePropertiesFile = rootProject.file("key.properties")
val hasReleaseKeystore = keystorePropertiesFile.exists()
if (hasReleaseKeystore) {
    FileInputStream(keystorePropertiesFile).use(keystoreProperties::load)
}

// Google Play build = `--dart-define=PLAY_RELEASE=true` (see lib/core/config/
// release_flags.dart). Flutter forwards dart-defines to Gradle as a comma-
// separated list of base64 "KEY=value" strings; PLAY_RELEASE merges
// src/playstore/AndroidManifest.xml (keeps field GPS while stripping
// READ_CONTACTS / *EXTERNAL_STORAGE), while PLAY_STAFF_INTERNAL merges the
// restrictive src/play/AndroidManifest.xml.
val dartDefines: Map<String, String> = ((project.findProperty("dart-defines") as String?) ?: "")
    .split(",")
    .filter { encoded: String -> encoded.isNotBlank() }
    .mapNotNull { encoded: String ->
        runCatching { String(Base64.getDecoder().decode(encoded), Charsets.UTF_8) }.getOrNull()
    }
    .mapNotNull { kv: String ->
        val parts: List<String> = kv.split("=", limit = 2)
        if (parts.size == 2) parts[0] to parts[1] else null
    }
    .toMap()
val isChitApp = dartDefines["CHIT_APP"] == "true"
// Permit an explicit local preview while the Chit Firebase client is pending.
// Release variants always run Google Services with the registered client.
if (isChitApp && dartDefines["CHIT_LOCAL_PREVIEW"] == "true") {
    androidComponents.beforeVariants { variant ->
        if (variant.buildType != "debug") variant.enable = false
    }
 } else {
    apply(plugin = "com.google.gms.google-services")
}
val isPlayRelease = dartDefines["PLAY_RELEASE"] == "true"
val isPlayInternal = dartDefines["PLAY_STAFF_INTERNAL"] == "true"
val playApi = "https://app.zolofunds.com/api/v1"
if (isChitApp && (isPlayRelease || isPlayInternal)) {
    throw GradleException("The standalone Chit app uses its own Android application ID and Firebase configuration")
}
if (isPlayInternal && isPlayRelease) {
    throw GradleException("Select either the Play release or internal staff profile")
}
if (isPlayInternal) {
    val staging = dartDefines["PLAY_STAFF_STAGING_API"]
    val uri = staging?.let { runCatching { URI(it) }.getOrNull() }
    if (uri == null || uri.scheme != "https" || uri.host.isNullOrBlank() || uri.host == "app.zolofunds.com" ||
        uri.path != "/api/v1/play" || uri.userInfo != null || uri.query != null || uri.fragment != null) {
        throw GradleException("Internal Play staff builds require a dedicated HTTPS staging API")
    }
}
if (isPlayRelease) {
    val policyFile = rootProject.file("../../config/play-staff-policy.json")
    val policy = JsonSlurper().parse(policyFile) as Map<*, *>
    val grants = policy["capabilities"] as? Map<*, *>
    if ((policy["approvalEvidence"] as? String).isNullOrBlank() ||
        grants?.values?.any { it is List<*> && it.isNotEmpty() } != true) {
        throw GradleException("Play build requires reviewed capabilities and approval evidence")
    }
    if (dartDefines["API_BASE_URL"]?.let { it != playApi } == true) {
        throw GradleException("Play build requires the fixed production API origin")
    }
    if (!hasReleaseKeystore ||
        listOf("keyAlias", "keyPassword", "storePassword", "storeFile").any {
            keystoreProperties.getProperty(it).isNullOrBlank()
        }) {
        throw GradleException("Play build requires release upload signing configuration")
    }
    val store = file(keystoreProperties.getProperty("storeFile"))
    val expected = System.getenv("PLAY_UPLOAD_CERT_SHA256")?.replace(":", "")?.lowercase()
    if (!store.isFile || expected?.matches(Regex("[a-f0-9]{64}")) != true) {
        throw GradleException("Play build requires an upload keystore and approved certificate fingerprint")
    }
    val keyStore = KeyStore.getInstance(store, keystoreProperties.getProperty("storePassword").toCharArray())
    val alias = keystoreProperties.getProperty("keyAlias")
    val certificate = keyStore.getCertificate(alias) as? X509Certificate
    if (!keyStore.isKeyEntry(alias) || certificate == null ||
        certificate.subjectX500Principal.name.contains("CN=Android Debug", ignoreCase = true)) {
        throw GradleException("Play upload signing certificate must be a release key")
    }
    val actual = MessageDigest.getInstance("SHA-256").digest(certificate.encoded)
        .joinToString("") { "%02x".format(it) }
    if (actual != expected) throw GradleException("Play upload signing certificate does not match")
}

android {
    namespace = "com.zolofund.app"
    compileSdk = 36
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
        isCoreLibraryDesugaringEnabled = true
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = if (isChitApp) "com.zolofund.chits" else "com.zolofund.app"
        manifestPlaceholders["zoloAppLabel"] = if (isChitApp) "ZoloFund Chits" else "ZoloFund"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        // Google Play: new apps/updates must target API 36 from 31 Aug 2026.
        targetSdk = 36
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        manifestPlaceholders["usesCleartextTraffic"] =
            if (isPlayRelease || isPlayInternal) "false" else "true"
    }

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                keyAlias = keystoreProperties["keyAlias"] as String
                keyPassword = keystoreProperties["keyPassword"] as String
                storeFile = file(keystoreProperties["storeFile"] as String)
                storePassword = keystoreProperties["storePassword"] as String
                enableV1Signing = true
                enableV2Signing = true
            }
        }
    }

    if (isPlayInternal) {
        listOf("debug", "profile", "release").forEach { variant ->
            sourceSets.getByName(variant).manifest.srcFile("src/play/AndroidManifest.xml")
        }
    } else if (isPlayRelease) {
        listOf("debug", "profile", "release").forEach { variant ->
            sourceSets.getByName(variant).manifest.srcFile("src/playstore/AndroidManifest.xml")
        }
    }

    buildTypes {
        release {
            // Enable R8 code & resource shrinking for Play Store optimization.
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            // Sign with the stable release keystore when present (CI + releases);
            // otherwise fall back to debug so local dev builds still work.
            signingConfig = if (hasReleaseKeystore)
                signingConfigs.getByName("release")
            else
                signingConfigs.getByName("debug")
        }
    }
}

androidComponents {
    beforeVariants { variant ->
        if (isPlayInternal && variant.buildType != "debug") variant.enable = false
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
}
