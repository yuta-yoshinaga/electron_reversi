#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
usage() { echo "usage: build-engine.sh sync <40-character SHA> | check" >&2; exit 2; }
[[ $# -ge 1 ]] || usage
command=$1
case "$command" in
  sync) [[ $# == 2 && $2 =~ ^[0-9a-f]{40}$ ]] || usage; sha=$2 ;;
  check) [[ $# == 1 ]] || usage; [[ -f "$root/scripts/engine.version" ]] || { echo "missing scripts/engine.version" >&2; exit 1; }; IFS= read -r sha < "$root/scripts/engine.version" || true; [[ $sha =~ ^[0-9a-f]{40}$ ]] || { echo "invalid scripts/engine.version" >&2; exit 1; } ;;
  *) usage ;;
esac
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
curl -fsSL --retry 5 --retry-all-errors --max-time 60 "https://github.com/yuta-yoshinaga/reversinodejs/archive/$sha.tar.gz" -o "$temp/source.tar.gz"
mkdir "$temp/archive"
tar -xzf "$temp/source.tar.gz" -C "$temp/archive"
source=$(find "$temp/archive" -mindepth 1 -maxdepth 1 -type d -print -quit)
[[ -n $source ]] || { echo "archive has no source directory" >&2; exit 1; }
(cd "$source" && npm ci --omit=dev --ignore-scripts)
cp "$root"/engine/*.ts "$source/src/"
(cd "$source" && npx --yes esbuild@0.28.2 src/local.ts --bundle --minify --format=iife --target=chrome109,safari15 --charset=utf8 --inject:src/buffer.ts --define:ENGINE_VERSION=\"${sha}\" --banner:js="// Generated from reversinodejs $sha by scripts/build-engine.sh" --outfile="$temp/engine.js")
cp "$source/test/golden.json" "$temp/golden.json"
printf '%s\n' "$sha" > "$temp/engine.version"
if [[ $command == check ]]; then
  status=0
  for pair in "engine.js:$root/docs/local/engine.js" "golden.json:$root/tests/golden.json"; do
    name=${pair%%:*}; actual=${pair#*:}
    if [[ ! -f $actual ]] || ! cmp -s "$temp/$name" "$actual"; then echo "generated $name does not match $actual" >&2; status=1; fi
  done
  exit "$status"
fi
mkdir -p "$root/docs/local" "$root/tests"
cp "$temp/engine.js" "$root/docs/local/engine.js"
cp "$temp/golden.json" "$root/tests/golden.json"
cp "$temp/engine.version" "$root/scripts/engine.version"
