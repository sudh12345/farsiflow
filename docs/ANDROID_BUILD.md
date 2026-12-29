# Android Build Guide (Capacitor 8)

- **App ID:** `com.farsiflow.app`
- **Target / Compile SDK:** Android 16 (API 36)
- **Native source:** `android-src/` (`MainActivity.java`, `NativeTTSPlugin.java`, `SystemThemePlugin.java`)
- **Config:** `capacitor.config.json`

## Local Debug Build

```bash
npm ci
npm run build
# Optional: build audio if ffmpeg + piper-tts are installed
# npm run build:audio && npm run validate:audio
npx cap add android
mkdir -p android/app/src/main/java/com/farsiflow/app
cp android-src/*.java android/app/src/main/java/com/farsiflow/app/
npx cap sync android
cd android && ./gradlew assembleDebug
```

`android/` and `assets/` are git-ignored and generated cleanly on CI (`build-apk.yml`).

## Native Plugins

- **`NativeTTSPlugin.java`**: Thread-safe (`volatile`) TTS lifecycle using `Locale.forLanguageTag("fa-IR")` with fallback to `fa`, `UtteranceProgressListener` emitting `ttsState` events, clamped speech rates, safe cancellation in `stop()`, and clean teardown in `handleOnDestroy()`.
- **`SystemThemePlugin.java`**: Synchronizes Android status bar, navigation bar, decorView, and WebView backgrounds with FarsiFlow's light (`#f6f1e7`), dark (`#0f181d`), or auto system theme; safely null-checks colors and `WindowInsetsControllerCompat`.
- **`MainActivity.java`**: Registers plugins and re-syncs system bars in `onCreate`, `onResume`, `onWindowFocusChanged`, and `onConfigurationChanged`.

## Release Signing (Never Commit Keys)

Configure these GitHub Actions secrets for signed release AAB/APK builds:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Without those secrets, CI builds an unsigned release AAB and a debug APK to verify compilation.
