#!/bin/sh
# Wrap dist/Firedog-darwin-arm64/Firedog.app into a drag-to-Applications .dmg and a .zip, plus SHA-256 checksums.
set -eu
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
APP=dist/Firedog-darwin-arm64/Firedog.app
[ -d "$APP" ] || { echo "run npm run package first" >&2; exit 1; }
OUT=dist/release; rm -rf "$OUT" dist/dmg-staging; mkdir -p "$OUT" dist/dmg-staging
cp -R "$APP" dist/dmg-staging/Firedog.app
ln -s /Applications dist/dmg-staging/Applications
hdiutil create -volname "Firedog $VERSION" -srcfolder dist/dmg-staging -ov -format UDZO "$OUT/Firedog-$VERSION-arm64.dmg" >/dev/null
ditto -c -k --keepParent "$APP" "$OUT/Firedog-$VERSION-arm64.zip"
(cd "$OUT" && shasum -a 256 Firedog-* > SHA256SUMS.txt)
rm -rf dist/dmg-staging
ls -lh "$OUT"
