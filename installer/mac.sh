#!/usr/bin/env bash
# Builds mac_installer/Electron-Reversi-<version>-mac-<arch>.dmg on macOS: mac.sh <version> <arm64|x64>
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
version=${1:?usage: mac.sh <version> <arm64|x64>}
arch=${2:?usage: mac.sh <version> <arm64|x64>}
node app-build.js "$version" darwin "$arch"

app="Reversi-darwin-$arch/Reversi.app"
# The build changed the files that Electron had signed, and macOS calls such an app damaged.
# This signature makes it whole again, but names no developer: macOS still asks before the first start.
codesign --force --deep --sign - "$app"

stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
ditto "$app" "$stage/Reversi.app"
ln -s /Applications "$stage/Applications"
mkdir -p mac_installer
dmg="mac_installer/Electron-Reversi-$version-mac-$arch.dmg"
# macOS sometimes reports "Resource busy" while it still looks at the new files.
for attempt in 1 2 3; do
  if hdiutil create -volname "Electron Reversi" -srcfolder "$stage" -format UDZO -ov "$dmg"; then exit 0; fi
  echo "attempt $attempt failed" >&2
  sleep 5
done
exit 1
