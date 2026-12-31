#!/usr/bin/env bash
# Builds linux_installer/electron-reversi_<version>_amd64.deb: linux.sh <version>
set -euo pipefail
umask 022
cd "$(dirname "${BASH_SOURCE[0]}")/.."
version=${1:?usage: linux.sh <version>}
node app-build.js "$version" linux x64

stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
chmod 755 "$stage"
mkdir -p "$stage"/{DEBIAN,opt,usr/bin,usr/share/{applications,doc/electron-reversi,icons/hicolor/256x256/apps}}
cp -r Reversi-linux-x64 "$stage/opt/Electron-Reversi"
chmod -R u=rwX,go=rX "$stage/opt/Electron-Reversi"
# Ubuntu does not let programs open the sandbox of Chromium by themselves, so this helper runs as root.
chmod 4755 "$stage/opt/Electron-Reversi/chrome-sandbox"
ln -s /opt/Electron-Reversi/Reversi "$stage/usr/bin/electron-reversi"
install -m 644 installer/icon.png "$stage/usr/share/icons/hicolor/256x256/apps/electron-reversi.png"
install -m 644 LICENSE "$stage/usr/share/doc/electron-reversi/copyright"
# Electron tells the desktop this file name, so that the window gets the icon.
cat > "$stage/usr/share/applications/Reversi.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Electron Reversi
Comment=Reversi against the computer or another person
Comment[ja]=CPU や友だちと遊べるリバーシ
Exec=/opt/Electron-Reversi/Reversi
Icon=electron-reversi
Categories=Game;BoardGame;
StartupWMClass=Reversi
EOF
# The libraries that the program of Electron is linked with. Since 2024 some names end in t64.
cat > "$stage/DEBIAN/control" <<EOF
Package: electron-reversi
Version: $version
Architecture: amd64
Section: games
Priority: optional
Maintainer: Y.Y Magic <yuta-yoshinaga@users.noreply.github.com>
Homepage: https://github.com/yuta-yoshinaga/electron_reversi
Installed-Size: $(du -sk --exclude=DEBIAN "$stage" | cut -f1)
Depends: libasound2t64 | libasound2, libatk-bridge2.0-0t64 | libatk-bridge2.0-0, libatk1.0-0t64 | libatk1.0-0, libatspi2.0-0t64 | libatspi2.0-0, libc6, libcairo2, libcups2t64 | libcups2, libdbus-1-3, libexpat1, libgbm1, libgcc-s1, libglib2.0-0t64 | libglib2.0-0, libgtk-3-0t64 | libgtk-3-0, libnspr4, libnss3, libpango-1.0-0, libudev1, libx11-6, libxcb1, libxcomposite1, libxdamage1, libxext6, libxfixes3, libxkbcommon0, libxrandr2
Description: Reversi for one player against the computer or for two players.
 Play Reversi against the computer or another person.
EOF
mkdir -p linux_installer
# Debian reads xz everywhere, but zstd, the default of Ubuntu, only since version 12.
dpkg-deb --root-owner-group -Zxz --build "$stage" "linux_installer/electron-reversi_${version}_amd64.deb"
