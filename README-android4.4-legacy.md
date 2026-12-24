# Legacy Android 4.4 (API 19) branch

This branch is a **work-in-progress refactor** to make OrionTV installable on Android 4.4 TV boxes.

## What changed (vs main/Expo SDK 51 build)
- Dropped Expo SDK 51 / expo-router / Expo prebuild toolchain.
- Targets **react-native-tvos@0.63.4-0** (last RN line that supports Android minSdk 19; RN 0.64+ requires API 21+).
- Navigation rewritten to React Navigation v5 (native stack) via `hooks/useCompatRouter.ts` shim.
- Video playback rewritten from `expo-av` to `react-native-video`.
- Android build patched by `scripts/patch-android44.js` to force minSdk 19 / target 28 / multidex.

## Important limitations
- **No committed `android/` native project yet.** The original repo generated it via `expo prebuild`. For a real 4.4 build you must generate a RN 0.63 tvOS Android project and commit `android/` (or add a generation script/template). CI will fail until `android/` exists.
- Many features may be broken on 4.4 devices (TLS/HTTPS certificates, codecs/HLS, memory). Test on the target box.
- Remote control TCP server, auto-update APK install, and some animations were stubbed/simplified during the refactor and need device verification.
- This is NOT the old Expo build; dependencies and native modules differ.

## Build (once android/ exists)
```sh
yarn install
node scripts/patch-android44.js
cd android && ./gradlew assembleRelease
```

## Expected minimum
- Android 4.4 (API 19) to Android 9 (API 28) target; real device compatibility depends on SoC/codec/TLS.
