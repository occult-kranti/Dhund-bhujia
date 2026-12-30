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
# The framework reports boot complete before the telephony service on some images.
# Flight mode and Wi-Fi shutdown keep this smoke check independent of telephony.
for attempt in {1..12}; do
  if adb shell cmd connectivity airplane-mode enable && adb shell svc wifi disable &&
    [[ "$(adb shell settings get global airplane_mode_on | tr -d '\r')" == 1 ]]; then break; fi
  sleep 3
done
[[ "$(adb shell settings get global airplane_mode_on | tr -d '\r')" == 1 ]]
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb install -r releases/Dhund-Bhujia.apk
adb shell dumpsys package "$pkg" | grep -E 'versionName|versionCode'
adb shell am start -W -n "$pkg/.GameActivity"
capture() {
  local name="$1" expected="$2" verified=0
  # WebView accessibility can briefly have no root during a dialog transition.
  # Never treat an old dump left on the emulator as a fresh assertion.
  for attempt in {1..8}; do
    sleep 2
    adb shell rm -f /sdcard/ui.xml
    timeout 25 adb shell uiautomator dump /sdcard/ui.xml || continue
    adb exec-out cat /sdcard/ui.xml > "$out/$name.xml" || continue
    if grep -iq "$expected" "$out/$name.xml" && ! grep -qi 'Filling the bowl' "$out/$name.xml"; then
      verified=1
      break
    fi
  done
  sleep 3
  adb exec-out screencap -p > "$out/$name.png"
  adb shell dumpsys activity activities > "$out/$name.txt"
  grep -E 'ResumedActivity|topResumedActivity|mResumedActivity' "$out/$name.txt" | grep "$pkg"
  if [[ "$verified" != 1 ]]; then
    echo "Could not confirm $name ($expected)"
    adb logcat -d -b crash > "$out/crashes.txt"
    exit 1
  fi
  echo "Confirmed $name ($expected)"
}
sleep 30
capture portrait 'Tap the dark curls'
dimensions() {
  node -e "const b=require('node:fs').readFileSync(process.argv[1]);console.log(b.readUInt32BE(16),b.readUInt32BE(20))" "$1"
}
read -r pw ph <<< "$(dimensions "$out/portrait.png")"
echo "Portrait $pw x $ph"
((pw < ph))
# Use the active screen dimensions to sweep across the food.
read -r w h <<< "$(adb shell wm size | tail -1 | grep -oE '[0-9]+x[0-9]+' | tr 'x' ' ')"
adb shell input swipe $((w*3/10)) $((h/2)) $((w*7/10)) $((h/2)) 660
sleep 12
capture sifted 'Tap the dark curls'
adb shell wm user-rotation lock 1
sleep 10
capture landscape 'Tap the dark curls'
read -r lw lh <<< "$(dimensions "$out/landscape.png")"
if ((lw <= lh)); then
  echo 'Switching the emulator display to landscape bounds'
  adb shell wm user-rotation lock 0
  adb shell wm size "${ph}x${pw}"
  sleep 12
  capture landscape 'Tap the dark curls'
  read -r lw lh <<< "$(dimensions "$out/landscape.png")"
fi
echo "Landscape $lw x $lh"
((lw > lh))
grep -q "Tap the dark curls" "$out/landscape.xml"
# Tap the actual visible Android accessibility bounds for each control.
press_button() {
  local xy
  xy=$(python3 - "$out/$1.xml" "$2" <<'PYBUTTON'
import sys, xml.etree.ElementTree as ET, re
for node in ET.parse(sys.argv[1]).iter('node'):
    if sys.argv[2] in (node.get("text"),node.get("content-desc")):
        left,top,right,bottom=map(int,re.findall(r'-?\d+',node.get("bounds")))
        print((left+right)//2,(top+bottom)//2)
        break
else:
    sys.exit("Control missing: "+sys.argv[2])
PYBUTTON
)
  echo "Tapping $2 at $xy"
  adb shell input tap $xy
}
press_button landscape Hint
sleep 3
capture hint 'inside the ring'
grep -qi 'inside the ring' "$out/hint.xml"
# Return to portrait for the menu so its bottom actions are all on screen.
adb shell wm size reset
adb shell wm user-rotation lock 0
sleep 6
capture controls 'inside the ring'
press_button controls Pause
sleep 2
capture paused 'Resume'
grep -q 'Resume' "$out/paused.xml"
press_button paused 'How to play'
sleep 2
capture help 'Match the shape'
grep -qi 'Match the shape' "$out/help.xml"
adb logcat -d -b crash > "$out/crashes.txt"
if grep -q "$pkg" "$out/crashes.txt"; then exit 1; fi
adb shell am force-stop "$pkg"
