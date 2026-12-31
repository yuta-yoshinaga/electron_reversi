'use strict';

const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const names = ['Reversi', 'ReversiAnz', 'ReversiHistory', 'ReversiPlay', 'ReversiPoint', 'ReversiSetting', 'func'];

test('index loads exactly the seven project minified scripts', () => {
  const html = fs.readFileSync(path.join(root, 'docs/index.html'), 'utf8');
  const loaded = [...html.matchAll(/<script\b[^>]*\bsrc=["'][^"']*\/js\/([^"']+\.min\.js)["'][^>]*>/gi)]
    .map((match) => match[1])
    .filter((file) => !['bootstrap.min.js', 'jquery.minicolors.min.js', 'jquery-1.12.4.min.js', 'npm.js'].includes(file))
    .map((file) => file.replace(/\.min\.js$/, ''))
    .sort();
  assert.deepEqual(loaded, [...names].sort());
});

test('checksum manifest covers the fourteen source and minified files', () => {
  const manifestPath = path.join(root, 'scripts/min-js.sha256');
  const manifest = fs.readFileSync(manifestPath, 'utf8').trimEnd().split('\n');
  const expected = names.flatMap((name) => [`docs/js/${name}.js`, `docs/js/${name}.min.js`]).sort();
  const actual = manifest.map((line) => {
    const match = /^([a-f0-9]{64})  (docs\/js\/[^\s]+)$/.exec(line);
    assert.ok(match, `Invalid checksum line: ${line}`);
    return match[2];
  });
  assert.deepEqual(actual, expected, 'Manifest file set is incomplete or has extra paths. Run scripts/minify.sh <name> after updating a script.');
  const result = spawnSync('sha256sum', ['-c', manifestPath], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}Update with scripts/minify.sh <name>.`);
});

test('minify script stages output and validates names before writing', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'min-js-test-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const repo = path.join(temp, 'repo');
  fs.mkdirSync(path.join(repo, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'docs/js'), { recursive: true });
  const sourceScript = path.join(root, 'scripts/minify.sh');
  fs.copyFileSync(sourceScript, path.join(repo, 'scripts/minify.sh'));
  fs.chmodSync(path.join(repo, 'scripts/minify.sh'), 0o755);
  const checksum = 'f'.repeat(64);
  fs.writeFileSync(path.join(repo, 'scripts/min-js.sha256'), `${checksum}  docs/js/Reversi.js\n${checksum}  docs/js/Reversi.min.js\n`);
  fs.writeFileSync(path.join(repo, 'docs/js/Reversi.js'), 'source\n');
  fs.writeFileSync(path.join(repo, 'docs/js/Reversi.min.js'), 'old-minified\n', { mode: 0o640 });
  const bin = path.join(temp, 'bin');
  fs.mkdirSync(bin);
  const npx = path.join(bin, 'npx');
  fs.writeFileSync(npx, '#!/bin/sh\ncase "${FAKE_NPX_MODE:-success}" in\n success) printf "new-minified\\n";;\n empty) :;;\n fail) exit 9;;\n esac\n');
  fs.chmodSync(npx, 0o755);
  const run = (args, mode = 'success') => spawnSync(path.join(repo, 'scripts/minify.sh'), args, {
    cwd: temp,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_NPX_MODE: mode },
  });
  const minPath = path.join(repo, 'docs/js/Reversi.min.js');
  const sumPath = path.join(repo, 'scripts/min-js.sha256');
  const originals = () => [fs.readFileSync(minPath, 'utf8'), fs.readFileSync(sumPath, 'utf8')];
  const before = originals();

  assert.equal(run([], 'success').status, 2);
  assert.equal(run(['unknown'], 'success').status, 2);
  assert.deepEqual(originals(), before);

  assert.equal(run(['Reversi'], 'fail').status, 1);
  assert.deepEqual(originals(), before);
  assert.equal(run(['Reversi'], 'empty').status, 1);
  assert.deepEqual(originals(), before);

  const success = run(['Reversi', 'Reversi'], 'success');
  assert.equal(success.status, 0, success.stderr);
  assert.equal(fs.readFileSync(minPath, 'utf8'), 'new-minified\n');
  assert.equal(fs.statSync(minPath).mode & 0o777, 0o640);
  assert.match(fs.readFileSync(sumPath, 'utf8'), /docs\/js\/Reversi\.min\.js$/m);
  assert.equal(fs.readFileSync(sumPath, 'utf8').includes('ReversiAnz'), false);
  assert.deepEqual(fs.readdirSync(path.join(repo, 'scripts')).sort(), ['min-js.sha256', 'minify.sh']);
});
