# Dhund Bhujia for Android

This Android shell packages all 24 bowls, the Three.js game, Rapier physics, fonts, shader textures and instructions directly into the APK. It runs on Android 8.0 and newer with Android System WebView 108 or newer. It targets Android 16, API 36. The app requests only Internet access.

## Build

Use an Android SDK containing platform 36 and Build Tools 36.0.0, JDK 21, Node.js 22 or newer, zip and unzip. The build runs under Bash. It uses Android's own resource compiler, D8, zipalign and apksigner directly.

Set ANDROID_SDK_ROOT to the SDK directory. Set ANDROID_KEYSTORE to the path of your own private PKCS12 keystore, ANDROID_PASS_FILE to a private one-line password file and ANDROID_KEY_ALIAS to the alias. This source archive intentionally contains no signing keys or passwords. To publish an update to an already installed app you must use its original signing identity and increment versionCode in AndroidManifest.xml.

Run `bash build.sh ../dist` to create the signed release file under out. The script checks for missing assets, debug hooks, unexpected permissions, ZIP integrity, binary alignment, signing verification, and packaged files differing from the source. Run `bash verify-game.sh out/Dhund-Bhujia.apk` to extract the game from the signed APK and run its logic and physics tests under Node. This is separate from device testing.

## Launcher art

The Godot 4.8 script draws a miniature brass bowl, fried potato strands and the dark curl into a transparent launcher foreground. The Android 13 themed launcher uses a separate monochrome vector. A foreground is already included. To rerender it, run `godot --headless --path godot --script res://icon.gd -- "$PWD/../dist/assets/brass.webp" "$PWD/res/drawable-nodpi/bowl.png"`.

## Runtime boundaries

The local origin is https://appassets.androidplatform.net/ and the on-device game uses no JavaScript-to-native object bridge. Local files are read through the Android asset manager. Only requests to https://occultkranti.com/dhundbhujia/api/ can leave the WebView. External sign-in navigation goes to the system browser under https://occultkranti.com/dhundbhujia/. That service must permit the local app origin and handle any authentication server-side. The game can be played locally without a network connection. Rankings and account features require deployment, network access and any necessary OAuth configuration.

## Before distribution

Install the APK on both an older supported device and a current phone. Check offline cold start, swipes and collecting pieces, motion tilt, rotation and display cutouts. Check the leaderboard over a live connection and confirm that account login completes in a separate browser if enabled. Confirm that preferences persist across an update signed with the same key. Google Play distribution also needs a Play Console listing, privacy disclosures and a separately prepared Android App Bundle.


The optional JVM routing tests use the Android framework classes in the Maven artifact org.robolectric:android-all:15-robolectric-12650502. Pass the downloaded JAR path to `bash verify-routing.sh` to run all 21 checks for URI routing, MIME support and browser compatibility. This runs no emulator.

## Emulator checks

With an isolated Android emulator selected in adb, run `bash android/smoke-test.sh` to install the signed APK, enable airplane mode and disable Wi-Fi on that emulator, capture portrait and post-swipe screens, then rotate to landscape. Use a disposable emulator because the script changes its orientation and connectivity. The GitHub check runs on pushes to the `android-verification` branch that change the APK, test or workflow. The check reads the release package, requires no signing credentials and keeps its screenshots and logs for three days. It checks dimensions and uses the Android accessibility tree to confirm that the game is ready and to exercise Hint, Pause and the instructions. Review the images for rendering quality.

Run `bash android/lifecycle/run.sh` from the repository root with Java 21, Python 3, curl and unzip to test the signed APK in Robolectric in portrait and landscape. The first run downloads the dependencies and verifies the checksums. To use a prefilled folder instead, set ROBOLECTRIC_JARS to its absolute path.
