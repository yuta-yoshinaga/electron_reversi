const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
// This needs no node_modules: win-build.js loads the packager only when it builds.
const { options } = require('../win-build.js');

test('the build puts the release version into the exe and the app manifest', async () => {
  const built = options('12.34.56');
  assert.equal(built.appVersion, '12.34.56');
  let manifest = { name: 'Reversi', version: '1.0.0', main: 'main.js' };
  for (const change of built.sanitizePackageJson) manifest = await change(manifest);
  assert.deepEqual(manifest, { name: 'Reversi', version: '12.34.56', main: 'main.js' });
});

test('a build without a version uses the version of the app', () => {
  assert.equal(options().appVersion, require('../docs/package.json').version);
});

test('a wrong version stops the build', () => {
  for (const version of ['', 'v1.2.3', '1.2', '1.2.3.4', '1.2.3-abc1234', '1.2.3\n', ' 1.2.3', '1.2.3" /DX="'])
    assert.throws(() => options(version), /version/i, JSON.stringify(version));
});

test('an update finds the installed app: the id never changes', () => {
  // Inno Setup writes a literal "{" as "{{".
  assert.match(read('installer/reversi.iss'), /^AppId=\{\{6B0C3C52-6C1E-4C57-9D0B-2F6B1B7C8E41\}\r?$/m);
});

test('the installer script is ASCII, so no tool can misread its encoding', () => {
  assert.deepEqual([...read('installer/reversi.iss')].filter((character) => character.codePointAt(0) > 127), []);
});

test('a release is published only after its installer was tested', () => {
  const release = read('.github/workflows/release-tag.yml');
  assert.equal(release.match(/github-tag-action@/g).length, 1);
  assert.match(release, /dry_run: true/); // It only computes the version.
  assert.match(release, /uses: \.\/\.github\/workflows\/windows-installer\.yml/);
  assert.match(release, /artifactErrorsFailBuild: true/); // Off by default: a release without its file.
  assert.match(release, /immutableCreate: true/); // Uploads to a draft first.
  assert.match(release, /commit: \$\{\{ github\.sha \}\}/);
  assert.equal(release.match(/contents: write/g).length, 1);
  // A re-run of an old run must not publish its old commit after a newer release.
  const job = release.slice(release.indexOf('\n  release:'));
  assert.ok(job.indexOf('commits/master') > 0 && job.indexOf('commits/master') < job.indexOf('release-action@'));
  assert.match(job, /if: steps\.tip\.outputs\.current == 'true'\n\s+uses: ncipollo\/release-action@/);
  assert.match(read('.github/workflows/ci.yml'), /uses: \.\/\.github\/workflows\/windows-installer\.yml/);
});
