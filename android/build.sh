#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$PWD"
INPUT="$(realpath "${1:?Pass the directory containing the built game assets}")"
SDK="${ANDROID_SDK_ROOT:-$ROOT/tools}"
BT="${ANDROID_BUILD_TOOLS:-$SDK/build-tools/36.0.0}"
PLATFORM="${ANDROID_JAR:-$SDK/platforms/android-36/android.jar}"
if [[ ! -e "$BT/aapt2" ]]; then BT="$ROOT/tools/android-16"; fi
if [[ ! -e "$PLATFORM" ]]; then PLATFORM="$ROOT/tools/android-36/android.jar"; fi
[[ -x "$BT/aapt2" && -r "$PLATFORM" ]]
KEYSTORE="${ANDROID_KEYSTORE:-$ROOT/private/release.p12}"
PASSWORD="${ANDROID_PASS_FILE:-$ROOT/private/release.password}"
ALIAS="${ANDROID_KEY_ALIAS:-dhundbhujia}"
for file in "$KEYSTORE" "$PASSWORD" "$INPUT/index.html" "$INPUT/lib/three.js" "$INPUT/lib/rapier.js"; do
  [[ -f "$file" ]] || { echo "Missing $file" >&2; exit 1; }
done
mkdir -p "$ROOT/out"
TMP="$(mktemp -d "$ROOT/out/job.XXXXXX")"
trap 'rm -rf -- "$TMP"' EXIT
mkdir -p "$TMP"/{classes,dex,generated,assets/game}
cp -R "$INPUT/assets" "$INPUT/lib" "$INPUT/bowls" "$TMP/assets/game/"
find "$INPUT" -maxdepth 1 -type f \( -name '*.js' -o -name '*.css' -o -name '*.webmanifest' -o -name 'index.html' \) -exec cp -t "$TMP/assets/game" {} +
if grep -nE 'inspect.html|>QA</a>|window!==window.top' "$TMP/assets/game/"{index.html,game.js}; then echo 'QA hooks present' >&2; exit 1; fi
if [[ "${PREVIEW:-0}" != "1" ]]; then
  node check-game.mjs "$TMP/assets/game"
fi
"$BT/aapt2" compile --dir res -o "$TMP/res.zip"
"$BT/aapt2" link -o "$TMP/unsigned.apk" -I "$PLATFORM" --manifest AndroidManifest.xml --java "$TMP/generated" -A "$TMP/assets" "$TMP/res.zip" -0 webp -0 woff2 -0 wasm
java -m jdk.compiler/com.sun.tools.javac.Main -Xlint:-options -encoding UTF-8 -source 8 -target 8 -bootclasspath "$BT/core-lambda-stubs.jar:$PLATFORM" -d "$TMP/classes" $(find src "$TMP/generated" -name '*.java')
java -m jdk.jartool/sun.tools.jar.Main cf "$TMP/app.jar" -C "$TMP/classes" .
"$BT/d8" --release --min-api 26 --lib "$PLATFORM" --output "$TMP/dex" "$TMP/app.jar"
(cd "$TMP/dex" && zip -0q ../unsigned.apk classes.dex)
"$BT/zipalign" -P 16 -f 4 "$TMP/unsigned.apk" "$TMP/aligned.apk"
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$PASSWORD" --ks-key-alias "$ALIAS" --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --v4-signing-enabled false --out "$TMP/release.apk" "$TMP/aligned.apk"
"$BT/apksigner" verify --verbose --print-certs "$TMP/release.apk" |tee "$TMP/signature.txt"
"$BT/zipalign" -c -P 16 4 "$TMP/release.apk"
"$BT/aapt" dump badging "$TMP/release.apk" > "$TMP/manifest.txt"
grep -E '^package:|^sdkVersion:|^targetSdkVersion:|^application-label:|^launchable-activity:|^uses-permission:' "$TMP/manifest.txt"
unzip -tqq "$TMP/release.apk"
[[ "$(unzip -Z1 "$TMP/release.apk" |grep -cE '^assets/game/bowls/[0-9]+(-b)?\.json$')" = "24" ]]
(cd "$TMP" && unzip -oq release.apk 'assets/game/*' -d verified && diff -qr assets/game verified/assets/game)
[[ "$(grep -c ^uses-permission: "$TMP/manifest.txt")" = "1" ]]
if grep -q 'application-debuggable' "$TMP/manifest.txt"; then exit 1; fi
if [[ "${PREVIEW:-0}" = "1" ]]; then OUT="Dhund-Bhujia-preview"; else OUT="Dhund-Bhujia"; fi
mv "$TMP/release.apk" "out/$OUT.apk"
mv "$TMP/signature.txt" "out/$OUT-signature.txt"
mv "$TMP/manifest.txt" "out/$OUT-manifest.txt"
(cd out && sha256sum "$OUT.apk" |tee "$OUT.sha256" && ls -lh "$OUT.apk")

