#!/usr/bin/env bash
# Copies the app out of the disk image and starts it: mac-package.sh <dmg> <version> <arm64|x64>
set -euo pipefail
dmg=${1:?usage: mac-package.sh <dmg> <version> <arch>}
version=${2:?usage: mac-package.sh <dmg> <version> <arch>}
arch=${3:?usage: mac-package.sh <dmg> <version> <arch>}
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
temp=$(mktemp -d)
mounted=
cleanup() {
  if [[ -n $mounted ]]; then hdiutil detach -force "$temp/image" || true; fi
  rm -rf "$temp/app"
}
trap cleanup EXIT
check() {
  local message=$1
  shift
  if ! "$@"; then echo "FAILED: $message" >&2; exit 1; fi
  echo "ok: $message"
}
plist() { /usr/libexec/PlistBuddy -c "Print :$1" "$app/Contents/Info.plist"; }

check 'the disk image is whole' hdiutil verify "$dmg"
hdiutil attach -nobrowse -readonly -mountpoint "$temp/image" "$dmg"
mounted=1
check 'the image shows the folder to drag the app to' test "$(readlink "$temp/image/Applications")" = /Applications
mkdir "$temp/app"
app="$temp/app/Reversi.app"
ditto "$temp/image/Reversi.app" "$app"
hdiutil detach "$temp/image"
mounted=

check 'the app in the image equals the build' diff -r "$root/Reversi-darwin-$arch/Reversi.app" "$app"
check 'the signature fits the files' codesign --verify --deep --strict "$app"
check "the app has version $version" test "$(plist CFBundleShortVersionString)" = "$version"
check 'the app has its own name for macOS' test "$(plist CFBundleIdentifier)" = io.github.yuta-yoshinaga.reversi
check 'the app has its own icon' cmp "$root/installer/icon.icns" "$app/Contents/Resources/$(plist CFBundleIconFile)"
machine=$arch
if [[ $arch == x64 ]]; then machine=x86_64; fi
check "the program is for $machine" test "$(lipo -archs "$app/Contents/MacOS/Reversi")" = "$machine"
echo "needs macOS $(plist LSMinimumSystemVersion)"

cd "$root/e2e"
check 'the app starts and plays' env REVERSI_APP="$app/Contents/MacOS/Reversi" REVERSI_VERSION="$version" npm test -- --project=electron
