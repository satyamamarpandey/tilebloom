#!/usr/bin/env bash
# Smoke test: install and launch the app on an iPhone simulator, make sure it
# keeps running, and capture screenshots.
set -euo pipefail
APP="$1"
OUT="${DEVICE_OUT:-device-results}"
mkdir -p "$OUT"
UDID=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devs = json.load(sys.stdin)["devices"]
for runtime, items in sorted(devs.items(), reverse=True):
    if "iOS" in runtime:
        for d in items:
            if d["name"].startswith("iPhone"):
                print(d["udid"]); sys.exit()
')
echo "Simulator: $UDID"
xcrun simctl boot "$UDID" || true
xcrun simctl bootstatus "$UDID" -b
xcrun simctl install "$UDID" "$APP"
xcrun simctl launch "$UDID" com.thinkbloom.braingames
sleep 20
xcrun simctl io "$UDID" screenshot "$OUT/ios-home.png"
# simulator apps run as ordinary macOS processes
if ! pgrep -f "/App.app/App" > /dev/null; then
  echo "App is not running (crashed?)"
  xcrun simctl spawn "$UDID" log show --last 2m --predicate 'process == "App"' --style compact | tail -40 || true
  exit 1
fi
# the home screen must not be blank: check the screenshot has varied pixels
python3 - "$OUT/ios-home.png" <<'PY'
import sys, zlib, struct
data = open(sys.argv[1], 'rb').read()
assert data[:8] == b'\x89PNG\r\n\x1a\n'
size = len(zlib.compress(data))
print('screenshot bytes', len(data))
assert len(data) > 60000, 'screenshot looks blank'
PY
echo "✔ iOS app launched and is showing content"
