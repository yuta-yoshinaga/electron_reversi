#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
usage() {
  echo 'usage: minify.sh <Reversi|ReversiAnz|ReversiHistory|ReversiPlay|ReversiPoint|ReversiSetting|func>...' >&2
  exit 2
}

names=(Reversi ReversiAnz ReversiHistory ReversiPlay ReversiPoint ReversiSetting func)
(($# > 0)) || usage
for name in "$@"; do
  valid=0
  for allowed in "${names[@]}"; do
    [[ $name == "$allowed" ]] && valid=1
  done
  ((valid)) || usage
done
# A repeated name would be moved into place twice.
mapfile -t selected < <(printf '%s\n' "$@" | sort -u)
set -- "${selected[@]}"

tmpdir=$(mktemp -d)
trap 'rm -rf "$tmpdir"' EXIT
declare -A staged
for name in "$@"; do
  out="$tmpdir/$name.min.js"
  if ! npx --yes uglify-js@3.1.10 "$root/docs/js/$name.js" -c -m >"$out"; then
    echo "minify.sh: minification failed: $name" >&2
    exit 1
  fi
  if [[ ! -s $out ]]; then
    echo "minify.sh: minifier produced empty output: $name" >&2
    exit 1
  fi
  staged[$name]=$out
done

checksum_tmp="$tmpdir/min-js.sha256"
awk -v selected_names="${*}" '
  BEGIN {
    FS = "  "
    count = split(selected_names, selected, " ")
    for (i = 1; i <= count; i++) {
      skip[selected[i] ".js"] = 1
      skip[selected[i] ".min.js"] = 1
    }
  }
  !skip[substr($2, 9)] { print }
' "$root/scripts/min-js.sha256" >"$checksum_tmp"
for name in "$@"; do
  for suffix in js min.js; do
    file="$root/docs/js/$name.$suffix"
    if [[ $suffix == min.js ]]; then
      digest=$(sha256sum "${staged[$name]}" | cut -d' ' -f1)
    else
      digest=$(sha256sum "$file" | cut -d' ' -f1)
    fi
    printf '%s  docs/js/%s.%s\n' "$digest" "$name" "$suffix" >>"$checksum_tmp"
  done
done
LC_ALL=C sort -k2 "$checksum_tmp" -o "$checksum_tmp"

for name in "$@"; do
  dest="$root/docs/js/$name.min.js"
  mode=$(stat -c '%a' "$dest")
  chmod "$mode" "${staged[$name]}"
  mv -f "${staged[$name]}" "$dest"
done
mv -f "$checksum_tmp" "$root/scripts/min-js.sha256"
