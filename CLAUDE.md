# Electron Reversi

## Overview

A Reversi game in plain JavaScript. `docs/` is both the Electron app and the site that GitHub Pages publishes from `master`. There is no root `package.json` and there are no npm dependencies.

## Commands

- `node --test tests/*.test.js`
- `bash scripts/minify.sh <name>`
- `bash scripts/hooks-test.sh`
- `bash scripts/shared-hooks.sh check`
- `bash .claude/receipt-check.sh`

Required tools: Node.js 26, jq, python3, and curl. Electron builds (`win-build.bat`, `linux-build.bat`, `mac-build.bat`, with globally installed `electron-packager` and Electron 1.4.15) and `gulp create_windows_installer` do not run in CI and are not checked by this harness.

## Architecture

`docs/index.html` loads the `.min.js` files, never the `.js` files. The project's own scripts in `docs/js/` are below; the others (bootstrap, jquery, npm.js) are vendored.

- `Reversi.js` implements the board, the move rules, and the position analysis (`AnalysisReversi`).
- `ReversiAnz.js` is the record that holds the analysis result of one square.
- `ReversiHistory.js` is the record of one move: its color and point.
- `ReversiPlay.js` controls turns, passes, the CPU's moves, and the end of a game.
- `ReversiPoint.js` represents a board coordinate.
- `ReversiSetting.js` stores game and display settings.
- `func.js` connects game state to the page UI.
- `docs/main.js` is the Electron entry point.

## Editing the game scripts

Edit `docs/js/<name>.js`, run `bash scripts/minify.sh <name>`, and commit the source, the `.min.js`, and `scripts/min-js.sha256` together. Without the second step the page keeps the old behavior; `tests/min-js.test.js` fails until it is done. Do not edit `.min.js` by hand.

The `.js` files were compiled from TypeScript, but the `.ts` sources are not in this repository, so edit the `.js` directly. `minify.sh` downloads a pinned uglify-js through npx. The first run on `ReversiPlay` or `func` also changes variable names and the grouping of expressions, because an unknown version made the current files.

## Testing

`tests/game.test.js` runs the same checks against each `.js` and `.min.js` pair. `Math.random` uses a fixed seed and `setTimeout` uses a fake clock. `func.js` and `main.js` need the DOM or Electron, so they have no unit tests, except for `applyTheme` in `func.js`. After changing `func.js`, open `docs/index.html` in a browser and check it. The page does not load `main.js`: after changing it, start the app with Electron (`electron docs`), or report that it was not verified.

## Git workflow

Pull requests target `develop`. Merging into `master` publishes the Pages site and creates a tag and GitHub Release (`.github/workflows/release-tag.yml`); the commit messages decide the version. Renovate (`renovate.json`) opens the updates of the pinned actions every Monday; a person merges them. No check on a pull request tries the "release actions" group. Pushes, pull requests, and merges require the user's explicit instruction in that session.

## Shared hooks

Files listed in `.claude/hooks/shared-hooks.manifest` are exact copies from go_trumpcards at the commit in `scripts/shared-hooks.conf`; CI checks them. Make shared changes there, then run `bash scripts/shared-hooks.sh sync <SHA>` with a commit of its `develop` and review the diff. Put repository-specific checks in local hooks. See [shared-hooks.md](https://github.com/yuta-yoshinaga/go_trumpcards/blob/develop/docs/shared-hooks.md).

## Commit message format

Use Conventional Commits: `<type>[optional scope]: <description>`. Use a lowercase, imperative description without a trailing period. Common types are `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, and `chore`. Mark breaking changes with `!` or a `BREAKING CHANGE:` footer.
