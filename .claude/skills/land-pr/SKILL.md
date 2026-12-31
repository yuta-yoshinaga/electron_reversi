---
name: land-pr
description: Verify the merge gate for a PR (head SHA, completed checks, required jobs, and reviews read). Use when checking whether a PR is ready to merge.
allowed-tools: Read, Grep, Glob, Bash
argument-hint: "<pr-number>"
---

# Land PR

Run the read-only gate and review its output:

```sh
bash .claude/skills/land-pr/scripts/merge-gate.sh <pr-number> [expected-head-sha]
```

The gate checks that the PR head matches the expected commit, no checks are pending or failing (a pending `renovate/stability-days` does not count: it is only the age of an update), and every required check of `develop` and `master` passed.

Read all conversation comments, review bodies, and inline comments, and confirm whether outdated comments were addressed:

```sh
gh pr view <pr-number> --json comments --jq '.comments[].body'
gh pr view <pr-number> --json reviews --jq '.reviews[]|"\(.author.login) \(.state)\n\(.body)\n---"'
gh api --paginate repos/{owner}/{repo}/pulls/<pr-number>/comments --jq '.[]|"\(.path):\(.line // "outdated")\n\(.body)\n---"'
```

If any gate condition fails, stop and report it.

Merge only when the user has explicitly instructed you to merge this PR in the current session. Without that instruction, report the gate result and stop. The gate script itself never merges.

A merge to `master` publishes the Pages site, and creates a tag and a GitHub Release with the Windows installer after the installer tests pass. (`.github/workflows/release-tag.yml`)
