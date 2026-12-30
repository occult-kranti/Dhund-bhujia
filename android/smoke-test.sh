#!/usr/bin/env bash
# Run only on an isolated Android emulator with adb as the default target.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
out="$root/android/out/smoke"
mkdir -p "$out"
(cd releases && sha256sum -c Dhund-Bhujia.sha256)
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 || "$(adb shell getprop ro.boot.qemu | tr -d '\r')" == 1 ]] || { echo 'Use a test emulator only'; exit 1; }
pkg=com.occultkranti.dhundbhujia
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0
adb shell svc wifi disable
adb shell svc data disable
adb install -r releases/Dhund-Bhujia.apk
adb shell dumpsys package "$pkg" | grep -E 'versionName|versionCode'
adb shell am start -W -n "$pkg/.GameActivity"
capture() {
  adb exec-out screencap -p > "$out/$1.png"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null || true
  adb exec-out cat /sdcard/ui.xml > "$out/$1.xml" || true
  adb shell dumpsys activity activities > "$out/$1.txt"
  grep -E 'ResumedActivity|topResumedActivity|mResumedActivity' "$out/$1.txt" | grep "$pkg"
}
sleep 18
capture portrait
# Use the active screen dimensions to sweep across the food.
read -r w h <<< "$(adb shell wm size | tail -1 | grep -oE '[0-9]+x[0-9]+' | tr 'x' ' ')"
adb shell input swipe $((w*3/10)) $((h/2)) $((w*7/10)) $((h/2)) 660
sleep 5
capture sifted
adb shell settings put system user_rotation 1
sleep 7
capture landscape
adb logcat -d -b crash > "$out/crashes.txt"
if grep -q "$pkg" "$out/crashes.txt"; then exit 1; fi
adb shell am force-stop "$pkg"
