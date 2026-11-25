plugins {
    alias(libs.plugins.android.application)
}

android {
    namespace = "sa.minicashier.spike.receipt"
    compileSdk = 36

    defaultConfig {
        // A spike-only id. The real applicationId is chosen once, in Step 5, and never changes.
        applicationId = "sa.minicashier.spike.receipt"
        // The Sunmi V2 Pro runs Android 7.1 (API 25).
        minSdk = 25
        targetSdk = 36
        versionCode = 1
        versionName = "spike"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        warningsAsErrors = true
        abortOnError = true
        disable +=
            setOf(
                // A spike has no launcher icon and is never published.
                "MissingApplicationIcon",
                // Versions are pinned and raised on purpose; a new release upstream must not
                // turn the build red by itself. The SDK level of the real app is set in Step 5.
                "GradleDependency",
                "AndroidGradlePluginVersion",
                "OldTargetApi",
            )
    }
}

kotlin {
    compilerOptions {
        allWarningsAsErrors.set(true)
    }
}

dependencies {
    implementation(libs.zxing.core)
    implementation(libs.sunmi.printer)
    testImplementation(libs.junit)
}
