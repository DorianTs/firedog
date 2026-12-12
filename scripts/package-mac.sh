#!/bin/sh
# Build Firedog.app (Apple Silicon), sign it ad-hoc and sanity-check the result. Output: dist/Firedog-darwin-arm64/Firedog.app
set -eu
cd "$(dirname "$0")/.."

# node-pty ships its spawn-helper without the executable bit; without it every shell fails with "posix_spawnp failed"
chmod +x node_modules/node-pty/prebuilds/darwin-*/spawn-helper

rm -rf dist/Firedog-darwin-arm64
./node_modules/.bin/electron-packager . Firedog --platform=darwin --arch=arm64 --out dist --overwrite \
  --icon build/icon.icns --app-bundle-id com.firedog.k8s --prune --asar.unpackDir=node_modules/node-pty \
  --ignore='^/dist' --ignore='^/build(/|$)' --ignore='^/(assets|docs|test|test-results|scripts|\.github)(/|$)' \
  --ignore='^/(\.gitignore|build\.sh|eslint\.config\.js|release-please-config\.json|\.release-please-manifest\.json|CLAUDE\.md|CONTRIBUTING\.md|CODE_OF_CONDUCT\.md|SECURITY\.md|CHANGELOG\.md|README\.md|\.gitleaks\.toml)$' \
  --ignore='^/node_modules/node-pty/(deps|src|third_party|scripts|typings)' \
  --ignore='^/node_modules/node-pty/prebuilds/(win32|darwin-x64)'

APP=dist/Firedog-darwin-arm64/Firedog.app
codesign --force --deep -s - "$APP"
codesign --verify --deep --strict "$APP"

# sanity checks: the bundle is named right and the native terminal module really works inside it
PLIST="$APP/Contents/Info.plist"
[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleName' "$PLIST")" = "Firedog" ] || { echo "bad bundle name" >&2; exit 1; }
VERSION=$(node -p "require('./package.json').version")
[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$PLIST")" = "$VERSION" ] || { echo "bundle version does not match package.json ($VERSION)" >&2; exit 1; }
ELECTRON_RUN_AS_NODE=1 "$APP/Contents/MacOS/Firedog" -e "
  const pty = require('$PWD/$APP/Contents/Resources/app.asar/node_modules/node-pty');
  const p = pty.spawn('/bin/sh', ['-c', 'echo PTY_OK'], { cols: 80, rows: 24, env: process.env });
  let out = ''; p.onData((d) => (out += d)); p.onExit(() => { if (!out.includes('PTY_OK')) process.exit(1); process.exit(0); });
  setTimeout(() => process.exit(2), 8000);" || { echo "the packaged app cannot open a terminal (node-pty)" >&2; exit 1; }
echo "Built $APP (v$VERSION)"
