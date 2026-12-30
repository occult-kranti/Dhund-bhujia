#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
base="$PWD"
apk="$(realpath "${1:-../../releases/Dhund-Bhujia.apk}")"
dir="${ROBOLECTRIC_JARS:-$base/lib}"
if [[ ! -d "$dir" ]]; then
  [[ "$dir" == "$base/lib" ]] || exit 1
  python3 libs.py
fi
(cd "$dir" && sha256sum --quiet -c "$base/jars.sha256")
job="$(mktemp -d)"
trap 'rm -rf "$job"' EXIT
mkdir -p "$job/classes/com/android/tools"
unzip -oq "$apk" 'assets/game/*' -d "$job"
cat >"$job/classes/com/android/tools/test_config.properties" <<EOT
android_merged_manifest=$PWD/../AndroidManifest.xml
android_merged_resources=$PWD/../res
android_merged_assets=$job/assets
android_resource_apk=$apk
android_custom_package=com.occultkranti.dhundbhujia
EOT
cp="$job/classes"
while read -r _ name; do cp="$cp:$dir/$name"; done <jars.sha256
java -m jdk.compiler/com.sun.tools.javac.Main -proc:none -Xlint:-options -source 17 -target 17 -cp "$cp" -d "$job/classes" ShellTest.java ../src/com/occultkranti/dhundbhujia/GameActivity.java
java -cp "$cp" -Dtest.apk="$apk" -Drobolectric.offline=true -Drobolectric.dependency.dir="$dir" -Drobolectric.usePreinstrumentedJars=false org.junit.runner.JUnitCore com.occultkranti.dhundbhujia.ShellTest
