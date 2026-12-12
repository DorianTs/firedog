#!/bin/sh
# Local convenience: build Firedog and install it to /Applications (Apple Silicon).
set -e
cd "$(dirname "$0")"
osascript -e 'tell application "Firedog" to quit' 2>/dev/null || true
sleep 1
sh scripts/package-mac.sh
rm -rf /Applications/Firedog.app
cp -R dist/Firedog-darwin-arm64/Firedog.app /Applications/Firedog.app
echo "Installed /Applications/Firedog.app"
