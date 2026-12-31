#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
PASS=0
FAIL=0
check() {
  local name=$1 expected=$2; shift 2
  local rc=0
  "$@" >"$TMP/case.out" 2>&1 || rc=$?
  if [ "$rc" -eq "$expected" ]; then echo "ok - $name"; PASS=$((PASS+1)); else echo "FAIL - $name (expected $expected, got $rc)"; cat "$TMP/case.out"; FAIL=$((FAIL+1)); fi
}
repo="$TMP/repo"
mkdir -p "$repo/.claude/skills/land-pr/scripts" "$repo/.claude/skills/mutation-proof/scripts" "$repo/dist" "$repo/test" "$TMP/bin"
git -C "$repo" init -q -b develop
git -C "$repo" config user.name 'Hook Test'
git -C "$repo" config user.email 'hook-test@example.invalid'
printf 'base\n' > "$repo/base.txt"
git -C "$repo" add base.txt
git -C "$repo" commit -qm base
cp "$ROOT/.claude/skills/land-pr/scripts/merge-gate.sh" "$repo/.claude/skills/land-pr/scripts/"
cp "$ROOT/.claude/skills/mutation-proof/scripts/mutate.sh" "$repo/.claude/skills/mutation-proof/scripts/"
chmod +x "$repo/.claude/skills"/*/scripts/*.sh
cat > "$TMP/bin/gh" <<'GH'
#!/usr/bin/env bash
set -euo pipefail
if [[ ${GH_MODE:-} == fail ]]; then exit 7; fi
case ${GH_MODE:-}:$* in
  fail-checks:pr\ checks*|fail-comments:pr\ view*comments*|fail-reviews:pr\ view*reviews*|fail-inline:api*) exit 7 ;;
  bad-checks:pr\ checks*) echo 'not JSON'; exit 0 ;;
esac
if [[ ${GH_MODE:-} == flaky ]]; then key="$GH_STATE/$(printf '%s' "$*" | md5sum | cut -c1-32)"; [ -e "$key" ] || { touch "$key"; exit 7; }; fi
if [[ "$1 $2" == 'pr view' ]]; then
  data='{}'; [[ "$*" != *headRefOid* ]] || data="{\"headRefOid\":\"${GH_SHA:-abc123}\"}"
  [[ "$*" != *reviews* ]] || data='{"reviews":[]}'
  [[ "$*" != *comments* ]] || data='{"comments":[]}'
  jq -r "${*: -1}" <<< "$data"
elif [[ "$1 $2" == 'pr checks' ]]; then
  jobs='[{"bucket":"pass","event":"pull_request","name":"Lint"},{"bucket":"pass","event":"pull_request","name":"Hook Tests"},{"bucket":"pass","event":"pull_request","name":"JavaScript Tests"},{"bucket":"pass","event":"pull_request","name":"Shared Page"},{"bucket":"pass","event":"pull_request","name":"Browser Tests (chromium)"},{"bucket":"pass","event":"pull_request","name":"Browser Tests (webkit)"},{"bucket":"pass","event":"pull_request","name":"Electron"},{"bucket":"pass","event":"pull_request","name":"Windows Installer / Build and Test"},{"bucket":"pass","event":"pull_request","name":"Linux Package / Build and Test"},{"bucket":"pass","event":"pull_request","name":"Mac Package / Build and Test (arm64)"},{"bucket":"pass","event":"pull_request","name":"Mac Package / Build and Test (x64)"},{"bucket":"pass","event":"pull_request","name":"Analyze (javascript-typescript, none)"},{"bucket":"pass","event":"","name":"CodeQL"}]'
  case ${GH_MODE:-green} in
    pending) data=$(jq -c '.[0].bucket="pending"' <<< "$jobs") ;;
    failing) data=$(jq -c '.[0].bucket="fail"' <<< "$jobs") ;;
    cancel) data=$(jq -c '.[0].bucket="cancel"' <<< "$jobs") ;;
    missing) data=$(jq -c '.[1:]' <<< "$jobs") ;;
    no-tests) data=$(jq -c '.[0:2]+.[3:]' <<< "$jobs") ;;
    aging-four) data=$(jq -c '.[0:2]+.[3:]+[{"bucket":"pending","name":"renovate/stability-days"}]' <<< "$jobs") ;;
    push-only) data=$(jq -c 'map(.event="push")' <<< "$jobs") ;;
    push-tests) data=$(jq -c '.[0:2]+.[3:]+[.[2]|.event="push"]' <<< "$jobs") ;;
    push-and-pr) data=$(jq -c '.+map(.event="push")' <<< "$jobs") ;;
    push-failing) data=$(jq -c '.+[.[0]|.event="push"|.bucket="fail"]' <<< "$jobs") ;;
    without) data=$(jq -c --arg name "$GH_WITHOUT" 'map(select(.name!=$name))' <<< "$jobs") ;;
    other-*) data=$(jq -c --arg bucket "${GH_MODE#other-}" '.+[{"bucket":$bucket,"event":"pull_request","name":"Other workflow"}]' <<< "$jobs") ;;
    skipped) data=$(jq -c '.[0].bucket="skipping"' <<< "$jobs") ;;
    aging-failed) data=$(jq -c '.+[{"bucket":"fail","name":"renovate/stability-days"}]' <<< "$jobs") ;;
    others) data='[{"bucket":"pass","name":"Other workflow"}]' ;;
    aging) data=$(jq -c '.+[{"bucket":"pending","name":"renovate/stability-days"}]' <<< "$jobs") ;;
    *) data=$jobs ;;
  esac
  # Like gh, report only the fields that were asked for.
  fields=''; while (($#)); do [[ $1 != --json ]] || fields=$2; shift; done
  jq -c --arg fields "$fields" '($fields|split(",")) as $f | map(with_entries(select(.key as $k | $f|index($k))))' <<< "$data"
elif [[ "$1" == api ]]; then
  [[ " $* " == *' --paginate '* ]] || { echo 'only the first page was asked for' >&2; exit 8; }
fi
GH
chmod +x "$TMP/bin/gh"
export PATH="$TMP/bin:$PATH" GH_STATE="$TMP/gh-state" GATE_RETRY_WAIT=0
mkdir -p "$GH_STATE"
merge="$repo/.claude/skills/land-pr/scripts/merge-gate.sh"
check 'merge gate all pass' 0 env GH_MODE=green GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate missing JavaScript Tests blocks' 1 env GH_MODE=no-tests GH_SHA=abc123 bash "$merge" 12 abc123
# These are the required checks of develop and master.
for job in 'Lint' 'Hook Tests' 'JavaScript Tests' 'Shared Page' 'Browser Tests (chromium)' 'Browser Tests (webkit)' 'Electron' 'Windows Installer / Build and Test' 'Linux Package / Build and Test' 'Mac Package / Build and Test (arm64)' 'Mac Package / Build and Test (x64)' 'Analyze (javascript-typescript, none)' 'CodeQL'; do
  check "merge gate without $job blocks" 1 env GH_MODE=without GH_WITHOUT="$job" GH_SHA=abc123 bash "$merge" 12 abc123
done
check 'merge gate pending blocks' 1 env GH_MODE=pending GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate failing blocks' 1 env GH_MODE=failing GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate cancelled blocks' 1 env GH_MODE=cancel GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate SHA mismatch blocks' 1 env GH_MODE=green GH_SHA=wrong bash "$merge" 12 abc123
check 'merge gate missing required job blocks' 1 env GH_MODE=missing GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate other workflow only blocks' 1 env GH_MODE=others GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate gh failure blocks' 1 env GH_MODE=fail GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate ignores the pending age of an update' 0 env GH_MODE=aging GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate missing two required jobs and pending age blocks' 1 env GH_MODE=aging-four GH_SHA=abc123 bash "$merge" 12 abc123
# A pull request from develop to master also lists the runs of the push to develop.
check 'merge gate push checks only blocks' 1 env GH_MODE=push-only GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate required job only from a push blocks' 1 env GH_MODE=push-tests GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate push and pull request checks pass' 0 env GH_MODE=push-and-pr GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate failing push check blocks' 1 env GH_MODE=push-failing GH_SHA=abc123 bash "$merge" 12 abc123
check 'merge gate transient connection recovers' 0 env GH_MODE=flaky GH_SHA=abc123 bash "$merge" 12 abc123
# Each case breaks one condition only, so no other condition hides a missing one.
says() {
  local text=$1; shift
  check "$@"
  if grep -Fq -- "$text" "$TMP/case.out"; then echo "ok - it says: $text"; PASS=$((PASS+1)); else echo "FAIL - it does not say: $text"; cat "$TMP/case.out"; FAIL=$((FAIL+1)); fi
}
gate() { env GH_MODE="$1" GH_SHA=abc123 bash "$merge" 12 abc123; }
says '1 check(s) pending' 'merge gate pending other check blocks' 1 gate other-pending
says 'unknown: Other workflow' 'merge gate failing other check blocks' 1 gate other-fail
says 'unknown: Other workflow' 'merge gate cancelled other check blocks' 1 gate other-cancel
check 'merge gate skipped other check passes' 0 gate other-skipping
says 'not reported: Lint' 'merge gate skipped required check blocks' 1 gate skipped
says 'not reported: Lint' 'merge gate failing required check is not a pass' 1 gate failing
says 'unknown: renovate/stability-days' 'merge gate failed age check blocks' 1 gate aging-failed
says 'cannot read checks' 'merge gate unreadable checks block' 1 gate fail-checks
says 'cannot parse checks' 'merge gate damaged checks block' 1 gate bad-checks
says 'cannot retrieve review comments' 'merge gate unreadable comments block' 1 gate fail-comments
says 'cannot retrieve PR reviews' 'merge gate unreadable reviews block' 1 gate fail-reviews
says 'cannot retrieve inline review comments' 'merge gate unreadable inline comments block' 1 gate fail-inline
mutate="$repo/.claude/skills/mutation-proof/scripts/mutate.sh"
printf 'const state = "ORIGINAL"\n' > "$TMP/sample.js"
check 'mutation PROVEN' 0 bash "$mutate" "$TMP/sample.js" ORIGINAL MUTATED -- bash -c 'grep -q MUTATED "$1" && exit 1 || exit 0' _ "$TMP/sample.js"
printf 'const state = "ORIGINAL"\r\n' > "$TMP/crlf.js"
cat > "$TMP/check-crlf.sh" <<'CRLF'
#!/usr/bin/env bash
python3 -I - "$1" <<'PYCRLF'
from pathlib import Path
import sys
b = Path(sys.argv[1]).read_bytes()
if b.count(b"\r") != 1:
    sys.exit(2)
sys.exit(1 if b"MUTATED" in b else 0)
PYCRLF
CRLF
check 'mutation preserves CRLF while running' 0 bash "$mutate" "$TMP/crlf.js" ORIGINAL MUTATED -- bash "$TMP/check-crlf.sh" "$TMP/crlf.js"
[ "$(python3 -I -c 'from pathlib import Path; import sys; print(Path(sys.argv[1]).read_bytes().count(b"\r"))' "$TMP/crlf.js")" -eq 1 ] && { echo 'ok - mutation restores CRLF'; PASS=$((PASS+1)); } || { echo 'FAIL - mutation restore changed line endings'; FAIL=$((FAIL+1)); }
grep -q ORIGINAL "$TMP/sample.js" && ! grep -q MUTATED "$TMP/sample.js" && { echo 'ok - PROVEN restores file'; PASS=$((PASS+1)); } || { echo 'FAIL - PROVEN restore'; FAIL=$((FAIL+1)); }
check 'mutation NOT PROVEN' 1 bash "$mutate" "$TMP/sample.js" ORIGINAL MUTATED -- true
grep -q ORIGINAL "$TMP/sample.js" && ! grep -q MUTATED "$TMP/sample.js" && { echo 'ok - NOT PROVEN restores file'; PASS=$((PASS+1)); } || { echo 'FAIL - NOT PROVEN restore'; FAIL=$((FAIL+1)); }
printf 'ORIGINAL ORIGINAL\n' > "$TMP/twice.js"
check 'mutation duplicate literal aborts' 3 bash "$mutate" "$TMP/twice.js" ORIGINAL MUTATED -- true
[ "$(cat "$TMP/twice.js")" = 'ORIGINAL ORIGINAL' ] && { echo 'ok - duplicate leaves file unchanged'; PASS=$((PASS+1)); } || { echo 'FAIL - duplicate changed file'; FAIL=$((FAIL+1)); }
printf 'const x = 1\n' > "$TMP/failures.js"
check 'four failures warns above limit' 0 bash "$mutate" "$TMP/failures.js" 'const x = 1' 'const x = 2' -- bash -c 'if grep -q "const x = 2" "$1"; then printf "ℹ fail 4\\n"; exit 1; else printf "ℹ fail 0\\n"; exit 0; fi' _ "$TMP/failures.js"
grep -Fq 'WARNING: mutation caused 4 failing tests' "$TMP/case.out" && { echo 'ok - four failures warning'; PASS=$((PASS+1)); } || { echo 'FAIL - four failures warning missing'; FAIL=$((FAIL+1)); }
check 'three failures does not warn' 0 bash "$mutate" "$TMP/failures.js" 'const x = 1' 'const x = 2' -- bash -c 'if grep -q "const x = 2" "$1"; then printf "# fail 3\\n"; exit 1; else printf "# fail 0\\n"; exit 0; fi' _ "$TMP/failures.js"
! grep -Fq 'WARNING:' "$TMP/case.out" && { echo 'ok - three failures no warning'; PASS=$((PASS+1)); } || { echo 'FAIL - three failures warned'; FAIL=$((FAIL+1)); }
echo "$PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
