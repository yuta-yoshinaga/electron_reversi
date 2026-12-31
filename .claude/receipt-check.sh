#!/usr/bin/env bash
set -uo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
mode=${1:-full}
if (($# > 1)) || [[ $mode != quick && $mode != full && $mode != auto ]]; then
  echo 'usage: receipt-check.sh [quick|full|auto]' >&2
  exit 2
fi

for file in "$root"/docs/js/{Reversi,ReversiAnz,ReversiHistory,ReversiPlay,ReversiPoint,ReversiSetting,func}.{js,min.js} "$root/docs/main.js" "$root"/tests/*.test.js; do
  node --check "$file" || exit 1
done
[[ $mode == quick ]] && exit 0

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
(cd "$root" && node --test tests/*.test.js >"$tmp/node.log" 2>&1; echo $? >"$tmp/node.rc") & node_pid=$!
(cd "$root" && bash scripts/hooks-test.sh >"$tmp/hooks.log" 2>&1; echo $? >"$tmp/hooks.rc") & hooks_pid=$!
wait "$node_pid" || true
wait "$hooks_pid" || true
status=0
if [[ $(cat "$tmp/node.rc") != 0 ]]; then
  echo 'FAIL node tests'
  cat "$tmp/node.log"
  status=1
fi
if [[ $(cat "$tmp/hooks.rc") != 0 ]]; then
  echo 'FAIL hook tests'
  cat "$tmp/hooks.log"
  status=1
fi
if ((status == 0)); then
  cat "$tmp/node.log"
  cat "$tmp/hooks.log"
fi
exit "$status"
