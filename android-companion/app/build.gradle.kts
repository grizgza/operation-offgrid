plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}
android {
    namespace = "com.glowview.offgrid"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.glowview.offgrid"
        minSdk = 29
        targetSdk = 36
        versionCode = 10012
        versionName = "1.0.11"
    }
    buildFeatures { compose = true; buildConfig = true }
    buildTypes {
        debug {
            if (providers.gradleProperty("physicalProbe").orNull == "true") applicationIdSuffix = ".diagnostic"
            buildConfigField("boolean", "ALLOW_TEST_TERMUX", (providers.gradleProperty("termuxFixture").orNull == "true").toString())
        }
        release {
            buildConfigField("boolean", "ALLOW_TEST_TERMUX", "false")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.10.01"))
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    debugImplementation("androidx.compose.ui:ui-tooling")
    implementation("com.google.zxing:core:3.5.3")
    // The standalone Ed25519 verifier also supports Android versions before API 33.
    implementation("com.google.crypto.tink:tink:1.7.0") { isTransitive = false }
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
