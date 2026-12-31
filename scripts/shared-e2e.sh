#!/usr/bin/env bash
# Run the browser tests of the shared page, from reversigo, against docs/local/engine.js.
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
version_file="$root/scripts/shared-page.version"
IFS= read -r tag < "$version_file" || true
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "invalid shared-page version" >&2; exit 1; }
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
curl -fsSL --retry 5 --retry-all-errors --max-time 60 "https://github.com/yuta-yoshinaga/reversigo/archive/refs/tags/$tag.tar.gz" -o "$temp/source.tar.gz"
mkdir "$temp/archive"
tar -xzf "$temp/source.tar.gz" -C "$temp/archive"
source=$(find "$temp/archive" -mindepth 1 -maxdepth 1 -type d -print -quit)
mkdir -p "$source/e2e/.bin"
printf 'module.exports = () => {};\n' > "$source/e2e/global-setup.js"
printf '#!/usr/bin/env node\nrequire(process.env.SHARED_SERVER);\n' > "$source/e2e/.bin/server"
chmod +x "$source/e2e/.bin/server"
(cd "$source/e2e" && npm ci && npx playwright install --only-shell chromium webkit && SHARED_SERVER="$root/e2e/shared-server.js" npm test -- "$@")
