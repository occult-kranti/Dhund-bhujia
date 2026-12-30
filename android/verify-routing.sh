#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
TMP="$(mktemp -d)"
trap 'rm -rf -- "$TMP"' EXIT
SDK="${ANDROID_SDK_ROOT:-$PWD/tools}"
BT="${ANDROID_BUILD_TOOLS:-$SDK/build-tools/36.0.0}"
PLATFORM="${ANDROID_JAR:-$SDK/platforms/android-36/android.jar}"
if [[ ! -e "$BT/aapt2" ]]; then BT="$PWD/tools/android-16"; fi
if [[ ! -e "$PLATFORM" ]]; then PLATFORM="$PWD/tools/android-36/android.jar"; fi
ANDROID_RUNTIME="${1:-tools/android-all-15-robolectric-12650502.jar}"
test -f "$ANDROID_RUNTIME"
java -m jdk.compiler/com.sun.tools.javac.Main -Xlint:-options -source 8 -target 8 -bootclasspath "$BT/core-lambda-stubs.jar:$PLATFORM" -d "$TMP" RouteTests.java src/com/occultkranti/dhundbhujia/GameActivity.java
java -cp "$TMP:$ANDROID_RUNTIME" RouteTests
