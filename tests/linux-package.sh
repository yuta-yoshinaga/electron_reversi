#!/usr/bin/env bash
# Installs, starts and removes the package: linux-package.sh <deb> <version>. Runs in CI: it changes the system.
set -euo pipefail
deb=$(realpath "${1:?usage: linux-package.sh <deb> <version>}")
version=${2:?usage: linux-package.sh <deb> <version>}
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
app=/opt/Electron-Reversi
check() {
  local message=$1
  shift
  if ! "$@"; then echo "FAILED: $message" >&2; exit 1; fi
  echo "ok: $message"
}
installed() { [[ $(dpkg-query -W -f '${Version} ${db:Status-Status}' electron-reversi 2>/dev/null) == "$version installed" ]]; }
gone() { [[ ! -e $app && ! -L /usr/bin/electron-reversi && ! -e /usr/share/applications/Reversi.desktop && ! -e /usr/share/icons/hicolor/256x256/apps/electron-reversi.png ]]; }

# The CI runner already has the libraries, so only a bare system shows one that Depends lacks.
bare() {
  docker run --rm -v "$(dirname "$deb"):/deb:ro" "$1" bash -ec '
    apt-get update -q >/dev/null
    DEBIAN_FRONTEND=noninteractive apt-get install -yq --no-install-recommends "/deb/$1" >/dev/null
    libraries=$(ldd /opt/Electron-Reversi/Reversi)
    ! grep "not found" <<<"$libraries"' bash "$(basename "$deb")"
}
for system in ubuntu:22.04 debian:12; do check "the package brings all its libraries to $system" bare "$system"; done

check 'nothing is installed yet' gone
sudo apt-get update -q
sudo apt-get install -yq "$deb" desktop-file-utils xvfb
check "version $version is installed" installed
check 'the installed files equal the build' diff -r "$root/Reversi-linux-x64" "$app"
check 'the sandbox helper belongs to root and runs as root' test "$(stat -c '%U %a' "$app/chrome-sandbox")" = 'root 4755'
check 'nobody else can change the app' test -z "$(find "$app" ! -user root -o -perm /022 ! -type l)"
check 'the menu entry is valid' desktop-file-validate /usr/share/applications/Reversi.desktop
check 'all libraries are there' test -z "$(ldd "$app/Reversi" | grep 'not found')"

cd "$root/e2e"
check 'the installed app starts and plays' env REVERSI_APP=/usr/bin/electron-reversi REVERSI_VERSION="$version" xvfb-run -a npm test -- --project=electron

sudo apt-get remove -yq electron-reversi
check 'the package manager removes everything' gone
