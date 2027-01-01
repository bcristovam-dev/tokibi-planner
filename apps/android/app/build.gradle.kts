plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.tokibi.planner"
    compileSdk = 34
    buildToolsVersion = "34.0.0"

    defaultConfig {
        applicationId = "com.tokibi.planner"
        minSdk = 26
        targetSdk = 34
        versionCode = 3
        versionName = "0.3.0"
    }

    // A interface pronta vem direto de apps/planner/dist, sem cópia dentro do projeto Android.
    sourceSets["main"].assets.srcDirs("../../planner/dist")

    buildTypes {
        release {
            isMinifyEnabled = false
            // Chave de teste: serve para instalar no próprio celular, não para publicar.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    lint {
        checkReleaseBuilds = false
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    // Sem bibliotecas externas, como no Companion do Tokibi Desktop.
}
