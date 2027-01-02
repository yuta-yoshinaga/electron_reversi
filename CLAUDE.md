# Electron Reversi

## Overview

`docs/` is the Electron app and GitHub Pages site. The shared game screen comes from reversigo; local game logic is built from reversinodejs for browser use. Games and settings are stored in `localStorage`.

## Commands

- `npm run test`
- `npm run lint`
- `npm run coverage`
- `bash scripts/hooks-test.sh`
- `bash scripts/shared-hooks.sh check`
- `bash scripts/shared-page.sh check`
- `bash scripts/build-engine.sh check`
- `npm ci && npx install-electron && npm start` (Electron)
- `(cd e2e && npm ci && npx playwright install --only-shell chromium webkit && npm test)`
- `bash scripts/shared-e2e.sh [playwright arguments]`
- `bash .claude/receipt-check.sh`

## Shared page and engine

Do not edit the shared screen files in `docs/` by hand. Change them in reversigo and sync the release with `scripts/shared-page.sh sync <tag>`. The sync replaces shared JavaScript, CSS, images, fonts, `index.html` and `manifest.json`; local additions belong in `docs/local/` so sync keeps them.

`engine/local.ts` adapts reversinodejs game processing to the page's local AJAX transport. It runs the use cases of reversinodejs (`ReversiInteractor`) and its JSON presenter, and keeps only the storage and the choice between the stored session and the moves here. `engine/buffer.ts` supplies UTF-8 byte length to settings validation. `scripts/build-engine.sh sync <SHA>` pins the source commit in `scripts/engine.version`, builds `docs/local/engine.js`, and copies `tests/golden.json`. `check` regenerates both and compares them.

`docs/local/updater.js` runs only in packaged apps. It finds a release by its `vX.Y.Z` tag, the asset name `Electron-Reversi-Setup-<version>.exe` and the SHA-256 digest of that asset, and starts the installer with `/UPDATE=1` (`installer/reversi.iss`). Do not change any of these: released versions depend on them and could no longer update.

The root `package.json` pins Electron and its packager; `docs/package.json` is the manifest of the app. `node app-build.js <version> <platform> <arch>` builds an app for Windows, Linux, or Mac. `installer/reversi.iss`, `installer/linux.sh`, and `installer/mac.sh` build the Windows installer, Linux .deb, and Mac .dmg; their workflows in `.github/workflows/` build and test the distributables in CI only. The Windows, Linux, and Mac package tests change system settings or require the target OS; do not run them locally. The icons `installer/icon.png` and `installer/icon.icns` were made from the 256px `docs/local/icon.ico`. The Mac app has no developer signature; it uses ad-hoc signing only. The `electron` project of the tests in `e2e/` needs `npm ci && npx install-electron` in the root first, because `npm ci` does not install the Electron binary.

There are two browser test paths: `e2e/` runs this repository's specs against `docs/`; `scripts/shared-e2e.sh` runs reversigo's shared specs against the local engine.

`tests/engine.test.js` checks the built `docs/local/engine.js`: it replays the recorded games of reversinodejs and checks the stored game. After changing `engine/`, run `scripts/build-engine.sh sync` with the SHA in `scripts/engine.version`, or the tests check the old file.

## Git workflow

Use the `land-pr` skill to check a PR before merging it.

Pull requests target `develop`. Merging into `master` publishes the Pages site and creates a GitHub Release (`.github/workflows/release-tag.yml`); the commit messages decide the version. The workflow creates the tag and release only after every distributable has passed its test. Renovate (`renovate.json`) opens dependency updates every Monday; a person merges them. Pushes, pull requests, and merges require the user's explicit instruction in that session.

## Shared hooks

Files listed in `.claude/hooks/shared-hooks.manifest` are exact copies from repo-standards at the commit in `scripts/shared-hooks.conf`; CI checks them. Make shared changes there, then run `bash scripts/shared-hooks.sh sync <SHA>` with a commit of its `main` and review the diff. Put repository-specific checks in local hooks. See [shared-hooks.md](https://github.com/yuta-yoshinaga/repo-standards/blob/main/docs/shared-hooks.md).

## Commit message format

Use Conventional Commits: `<type>[optional scope]: <description>`. Use a lowercase, imperative description without a trailing period. Common types are `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, and `chore`. Mark breaking changes with `!` or a `BREAKING CHANGE:` footer.
