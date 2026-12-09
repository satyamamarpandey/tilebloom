#!/usr/bin/env bash
# Runs one device suite; if it fails (CI emulators sometimes freeze), reboots the emulator and runs it once more.
# The suite still has to pass in full on that second go.
set -u
mode="$1"; apk="$2"
if node tests/device/android.mjs "$mode" "$apk"; then exit 0; fi
echo "::warning::$mode device suite failed; rebooting the emulator and retrying once"
mkdir -p device-results/attempt1-$mode && mv device-results/*.png device-results/*.txt device-results/attempt1-$mode/ 2>/dev/null || true
timeout 120 adb reboot || true
timeout 300 adb wait-for-device || exit 1
for i in $(seq 1 60); do [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 5; done
timeout 30 adb shell input keyevent 82 || true
for s in window_animation_scale transition_animation_scale animator_duration_scale; do timeout 30 adb shell settings put global $s 0 || true; done
exec node tests/device/android.mjs "$mode" "$apk"
