#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
APK="$(realpath "${1:-out/Dhund-Bhujia.apk}")"
TESTS="$(realpath "${2:-../tests}")"
TMP="$(mktemp -d)"
trap 'rm -rf -- "$TMP"' EXIT
unzip -oq "$APK" 'assets/game/*' -d "$TMP"
mv "$TMP/assets/game" "$TMP/dist"
cp -R "$TESTS" "$TMP/tests"
echo '{"type":"module","private":true}' > "$TMP/package.json"
node check-game.mjs "$TMP/dist"
(cd "$TMP" && node --test tests/*.test.js)

