#!/usr/bin/env bash
# Records the short screen video Google Play asks for in the
# "Foreground service permissions" declaration: the rider starts ride
# recording, leaves the app, and the "Recording route" notification stays
# while location keeps coming in. Runs inside the Android emulator job.
set -x
OUT=${1:-video}
PKG=com.apphub12.sledradar
mkdir -p "$OUT"

tap_text() { # tap the first screen element whose text or description contains $1
  for i in 1 2 3 4 5 6; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
    XY=$(python3 - "$1" <<'PY'
import re, sys
want = sys.argv[1].lower()
xml = open('/tmp/ui.xml', encoding='utf-8', errors='ignore').read()
for node in re.findall(r'<node [^>]*>', xml):
    m = re.search(r' text="([^"]*)"', node); d = re.search(r'content-desc="([^"]*)"', node)
    label = ((m.group(1) if m else '') + ' ' + (d.group(1) if d else '')).lower()
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if want in label and b:
        x1, y1, x2, y2 = map(int, b.groups())
        if x2 > x1 and y2 > y1:
            print((x1 + x2) // 2, (y1 + y2) // 2); break
PY
)
    if [ -n "$XY" ]; then adb shell input tap $XY; return 0; fi
    sleep 2
  done
  echo "not found: $1"; return 1
}

move() { # feed a few GPS points so the app keeps tracking
  for p in "-92.1000 46.7800" "-92.0990 46.7808" "-92.0978 46.7815" "-92.0965 46.7823" "-92.0951 46.7830"; do
    adb emu geo fix $p; sleep 1
  done
}

adb shell settings put system show_touches 1
adb shell settings put system time_12_24 24
adb emu geo fix -92.1005 46.7795
adb shell screenrecord --bit-rate 6000000 --time-limit 170 /sdcard/fgs.mp4 &
REC=$!
sleep 2
adb shell am start -n $PKG/.MainActivity
sleep 30
adb exec-out screencap -p > "$OUT/a-start.png"
tap_text "USA"; sleep 15
tap_text "More"; sleep 3
tap_text "Routes"; sleep 4
adb exec-out screencap -p > "$OUT/b-routes.png"
tap_text "Start recording"; sleep 3
move
adb exec-out screencap -p > "$OUT/c-recording.png"
adb shell input keyevent 3; sleep 3          # leave the app (home screen)
move
adb shell cmd statusbar expand-notifications; sleep 6
adb exec-out screencap -p > "$OUT/d-notification.png"
adb shell dumpsys activity services $PKG | grep -iE "ServiceRecord|foregroundServiceType|isForeground" | head -20 > "$OUT/services-while-recording.txt" || true
move
adb shell cmd statusbar collapse; sleep 2
adb shell input keyevent 26; sleep 4          # screen off
move
adb shell input keyevent 26; sleep 2          # screen on
adb shell wm dismiss-keyguard 2>/dev/null; adb shell input keyevent 82; sleep 2
adb shell am start -n $PKG/.MainActivity; sleep 5
adb exec-out screencap -p > "$OUT/e-back.png"
tap_text "Stop and save"; sleep 6
adb exec-out screencap -p > "$OUT/f-saved.png"
adb shell pkill -INT screenrecord; sleep 3; wait $REC 2>/dev/null
adb pull /sdcard/fgs.mp4 "$OUT/fgs-location-demo.mp4"
adb logcat -d | grep -iE "BackgroundGeolocation|sledradar|AndroidRuntime|FATAL" | tail -200 > "$OUT/logcat.txt" || true
ls -la "$OUT"
