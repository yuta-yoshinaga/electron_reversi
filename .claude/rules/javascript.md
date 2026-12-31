---
globs: ["docs/local/*.js", "docs/main.js", "app-build.js", "engine/**/*.ts", "tests/**/*.js", "e2e/**/*.js"]
---
# JavaScript Development Rules

- Do not edit shared page files in `docs/` by hand. Change them in reversigo and sync a tag with `scripts/shared-page.sh`.
- Put app-specific browser code and assets in `docs/local/`.
- Do not edit the generated `docs/local/engine.js` by hand. Change `engine/` and run `scripts/build-engine.sh sync`.
- Preserve the CRLF line endings in `docs/main.js`.
- Keep tests deterministic. Fix `Math.random` when testing CPU play.
- Follow TDD: write a failing test, make it pass, then refactor.
- Do not add Biome rule exclusions; the only exceptions are `noExplicitAny` under `engine/` and the empty Playwright pattern.
