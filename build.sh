#!/bin/sh
# Build Firedog and INSTALL it to /Applications (Apple Silicon).
# WARNING: this quits a running Firedog and REPLACES /Applications/Firedog.app. To just try your changes, use
#   npm run dev    (run from source, isolated settings)
#   npm run try    (build the .app and run it from dist/, isolated settings; nothing is installed)
set -e
cd "$(dirname "$0")"
if [ "$1" != "--yes" ]; then
  echo "This builds Firedog and replaces /Applications/Firedog.app (quitting it if it is running)."
  echo "To only try your changes without installing: npm run dev  or  npm run try"
  echo "To proceed: ./build.sh --yes"
  exit 1
fi
osascript -e 'tell application "Firedog" to quit' 2>/dev/null || true
sleep 1
sh scripts/package-mac.sh
rm -rf /Applications/Firedog.app
cp -R dist/Firedog-darwin-arm64/Firedog.app /Applications/Firedog.app
echo "Installed /Applications/Firedog.app"
