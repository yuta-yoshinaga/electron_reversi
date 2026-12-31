#!/usr/bin/env bash
set -uo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
mode=${1:-full}
if (($# > 1)) || [[ $mode != quick && $mode != full && $mode != auto ]]; then
  echo 'usage: receipt-check.sh [quick|full|auto]' >&2
  exit 2
fi

for file in "$root/docs/local/engine.js" "$root/docs/local/updater.js" "$root/docs/main.js" "$root/app-build.js" "$root"/e2e/*.js "$root"/tests/*.test.js; do
  node --check "$file" || exit 1
done
[[ $mode == quick ]] && exit 0

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
(cd "$root" && node --test tests/*.test.js >"$tmp/node.log" 2>&1; echo $? >"$tmp/node.rc") & node_pid=$!
(cd "$root" && bash scripts/hooks-test.sh >"$tmp/hooks.log" 2>&1; echo $? >"$tmp/hooks.rc") & hooks_pid=$!
if [[ -x "$root/node_modules/.bin/biome" ]]; then
  (cd "$root" && npm run lint >"$tmp/lint.log" 2>&1; echo $? >"$tmp/lint.rc") & lint_pid=$!
else
  echo 'SKIP lint (node_modules/.bin/biome is missing)' >"$tmp/lint.log"
  echo 0 >"$tmp/lint.rc"
  lint_pid=''
fi
wait "$node_pid" || true
wait "$hooks_pid" || true
[[ -z $lint_pid ]] || wait "$lint_pid" || true
status=0
if [[ $(cat "$tmp/node.rc") != 0 ]]; then
  echo 'FAIL node tests'
  cat "$tmp/node.log"
  status=1
fi
if [[ $(cat "$tmp/lint.rc") != 0 ]]; then
  echo 'FAIL lint'
  cat "$tmp/lint.log"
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
  cat "$tmp/lint.log"
fi
exit "$status"
