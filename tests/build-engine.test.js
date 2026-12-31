'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const repo = path.resolve(__dirname, '..');
const sha = '72e0236f75d5ded5c5153063d5270db0407d1a3e';
function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'build-engine-'));
  for (const name of ['scripts/build-engine.sh', 'engine/local.ts', 'engine/buffer.ts']) {
    const target = path.join(dir, name); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(path.join(repo, name), target);
  }
  fs.mkdirSync(path.join(dir, 'docs/local'), { recursive: true }); fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'docs/local/engine.js'), 'old engine'); fs.writeFileSync(path.join(dir, 'tests/golden.json'), 'old golden'); fs.writeFileSync(path.join(dir, 'scripts/engine.version'), 'old version\n');
  const bin = path.join(dir, 'bin'); fs.mkdirSync(bin);
  const script = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 });
  script('curl', `out=""; while [[ $# -gt 0 ]]; do if [[ $1 == -o ]]; then out=$2; shift 2; else shift; fi; done\nmkdir -p "$FAKE_ARCHIVE/pkg/src" "$FAKE_ARCHIVE/pkg/test"\nprintf 'module.exports = {};\\n' > "$FAKE_ARCHIVE/pkg/package.json"\nprintf '{"ok":true}\\n' > "$FAKE_ARCHIVE/pkg/test/golden.json"\ntar -czf "$out" -C "$FAKE_ARCHIVE" pkg`);
  script('npm', 'exit 0');
  script('npx', `[[ \${FAIL_NPX:-0} == 0 ]] || exit 7\nfor arg in "$@"; do if [[ $arg == --outfile=* ]]; then printf 'generated engine\\n' > "\${arg#--outfile=}"; fi; done`);
  return { dir, bin };
}
function run(dir, bin, ...args) { return cp.spawnSync('bash', [path.join(dir, 'scripts/build-engine.sh'), ...args], { cwd: dir, env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_ARCHIVE: path.join(dir, 'fake') }, encoding: 'utf8' }); }
test('invalid arguments exit 2 without changing outputs', () => {
  const { dir, bin } = setup(); try { for (const args of [[], ['bad'], ['sync', 'nope'], ['check', 'extra']]) { const before = ['docs/local/engine.js', 'tests/golden.json', 'scripts/engine.version'].map((p) => fs.readFileSync(path.join(dir, p), 'utf8')); assert.equal(run(dir, bin, ...args).status, 2); assert.deepEqual(['docs/local/engine.js', 'tests/golden.json', 'scripts/engine.version'].map((p) => fs.readFileSync(path.join(dir, p), 'utf8')), before); } } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('sync writes all artifacts and npx failure leaves all artifacts unchanged', () => {
  const { dir, bin } = setup(); try { assert.equal(run(dir, bin, 'sync', sha).status, 0); assert.equal(fs.readFileSync(path.join(dir, 'docs/local/engine.js'), 'utf8'), 'generated engine\n'); assert.equal(fs.readFileSync(path.join(dir, 'tests/golden.json'), 'utf8'), '{"ok":true}\n'); const before = ['docs/local/engine.js', 'tests/golden.json', 'scripts/engine.version'].map((p) => fs.readFileSync(path.join(dir, p), 'utf8')); const result = cp.spawnSync('bash', [path.join(dir, 'scripts/build-engine.sh'), 'sync', sha], { cwd: dir, env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_ARCHIVE: path.join(dir, 'fake'), FAIL_NPX: '1' }, encoding: 'utf8' }); assert.notEqual(result.status, 0); assert.deepEqual(['docs/local/engine.js', 'tests/golden.json', 'scripts/engine.version'].map((p) => fs.readFileSync(path.join(dir, p), 'utf8')), before); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('check passes after a sync and detects each changed artifact', () => {
  const { dir, bin } = setup();
  try {
    assert.equal(run(dir, bin, 'sync', sha).status, 0);
    assert.equal(run(dir, bin, 'check').status, 0);
    for (const name of ['docs/local/engine.js', 'tests/golden.json']) {
      const file = path.join(dir, name);
      const original = fs.readFileSync(file);
      fs.appendFileSync(file, 'drift');
      const result = run(dir, bin, 'check');
      assert.equal(result.status, 1, name);
      assert.match(result.stderr, new RegExp(path.basename(name)));
      fs.writeFileSync(file, original);
    }
    assert.equal(run(dir, bin, 'check').status, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
