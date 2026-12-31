#!/usr/bin/env bash
set -uo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
shopt -s nullglob
files=("$root"/.claude/hooks/*.test.sh "$root"/.claude/hooks/lib/*.test.sh "$root"/.agents/hooks/*.test.sh)
if ((${#files[@]} == 0)); then echo 'hooks-test: no hook test scripts found' >&2; exit 1; fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pids=(); names=()
for i in "${!files[@]}"; do
  name=${files[$i]#"$root"/}; names[$i]=$name
  (cd "$root" && bash "${files[$i]}" >"$tmp/$i.log" 2>&1; echo $? >"$tmp/$i.rc") & pids[$i]=$!
done
status=0
for i in "${!files[@]}"; do wait "${pids[$i]}" || true; rc=$(cat "$tmp/$i.rc"); if [[ $rc == 0 ]]; then echo "PASS ${names[$i]}"; else echo "FAIL ${names[$i]} (exit $rc)"; cat "$tmp/$i.log"; status=1; fi; done
exit "$status"
