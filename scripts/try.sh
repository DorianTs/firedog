#!/bin/sh
# Build the real .app from your working copy and run it from dist/. Nothing is installed or overwritten,
# and it uses its own settings folder ("Firedog-try"), so your installed Firedog and saved panes are untouched.
set -e
cd "$(dirname "$0")/.."
sh scripts/package-mac.sh
echo "Starting dist/Firedog-darwin-arm64/Firedog.app with the isolated profile 'try' (settings: ~/Library/Application Support/Firedog-try)"
FIREDOG_PROFILE=try exec dist/Firedog-darwin-arm64/Firedog.app/Contents/MacOS/Firedog
