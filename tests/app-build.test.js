const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { options } = require('../app-build.js');
const toolsPackage = require('../package.json');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const common = {
  name: 'Reversi',
  dir: path.join(root, 'docs'),
  out: root,
  electronVersion: toolsPackage.devDependencies.electron,
  overwrite: true,
  asar: false,
  appVersion: '12.34.56',
  appCopyright: 'Copyright (C) 2017 Yuta Yoshinaga.',
};
const expected = {
  win32: {
    icon: path.join(root, 'docs/local/icon.ico'),
    win32metadata: {
      CompanyName: 'Y.Y Magic',
      FileDescription: 'Reversi',
      OriginalFilename: 'Reversi.exe',
      ProductName: 'Reversi',
      InternalName: 'Reversi',
    },
  },
  linux: {},
  darwin: {
    icon: path.join(root, 'installer/icon.icns'),
    appBundleId: 'io.github.yuta-yoshinaga.reversi',
    appCategoryType: 'public.app-category.board-games',
  },
};

for (const [platform, arch] of [['win32', 'x64'], ['linux', 'x64'], ['darwin', 'x64'], ['darwin', 'arm64']]) {
  test(`the options for ${platform} ${arch}`, async () => {
    const { sanitizePackageJson, ...built } = options('12.34.56', platform, arch);
    assert.deepEqual(built, { ...common, platform, arch, ...expected[platform] });
    let manifest = { name: 'Reversi', version: '1.0.0', main: 'main.js' };
    for (const change of sanitizePackageJson) manifest = await change(manifest);
    assert.deepEqual(manifest, { name: 'Reversi', version: '12.34.56', main: 'main.js' });
    if (built.icon) assert.ok(fs.statSync(built.icon).isFile());
  });
}

test('a wrong version, system or processor stops the build', () => {
  for (const version of [undefined, '', 'v1.2.3', '1.2', '1.2.3.4', '1.2.3-abc1234', '1.2.3\n', ' 1.2.3', '1.2.3" /DX="'])
    assert.throws(() => options(version, 'win32', 'x64'), /version/i, JSON.stringify(version));
  for (const [platform, arch] of [[undefined, undefined], ['win32', undefined], ['win32', 'arm64'], ['linux', 'arm64'], ['darwin', 'ia32'], ['toString', 'x64']])
    assert.throws(() => options('1.2.3', platform, arch), /platform/i, `${platform} ${arch}`);
});

test('the shell scripts are valid', () => {
  for (const file of ['installer/linux.sh', 'installer/mac.sh', 'tests/linux-package.sh', 'tests/mac-package.sh']) execFileSync('bash', ['-n', path.join(root, file)]);
});

test('an update finds the installed Windows app: the id never changes', () => {
  // Inno Setup writes a literal "{" as "{{".
  assert.match(read('installer/reversi.iss'), /^AppId=\{\{6B0C3C52-6C1E-4C57-9D0B-2F6B1B7C8E41\}\r?$/m);
});

test('the Windows installer script is ASCII, so no tool can misread its encoding', () => {
  assert.match(read('installer/reversi.iss'), /^[\t\r\n -~]*$/);
});

test('a release is published only after all its installers were tested', () => {
  const release = read('.github/workflows/release-tag.yml');
  const ci = read('.github/workflows/ci.yml');
  assert.equal(release.match(/github-tag-action@/g).length, 1);
  assert.match(release, /dry_run: true/); // It only computes the version.
  for (const workflow of ['windows-installer', 'linux-package', 'mac-package']) {
    const use = `uses: ./.github/workflows/${workflow}.yml`;
    assert.equal(release.split(use).length, 2, `release: ${use}`);
    assert.equal(ci.split(use).length, 2, `ci: ${use}`);
  }
  assert.equal(release.match(/contents: write/g).length, 1);
  const job = release.slice(release.indexOf('\n  release:'));
  assert.match(job, /needs: \[version, windows, linux, mac\]/);
  assert.match(job, /artifactErrorsFailBuild: true/); // Off by default: a release without its files.
  assert.match(job, /immutableCreate: true/); // Uploads to a draft first.
  assert.match(job, /commit: \$\{\{ github\.sha \}\}/);
  // A name without "*", because a pattern that finds only some of the files is no error.
  const files = job.match(/artifacts: >-\n((?: {12}\S.*\n)+)/)[1].trim().split(/,?\n\s*/);
  const version = '$' + '{{ needs.version.outputs.new_version }}';
  assert.deepEqual(files, [`Electron-Reversi-Setup-${version}.exe`, `electron-reversi_${version}_amd64.deb`, `Electron-Reversi-${version}-mac-arm64.dmg`, `Electron-Reversi-${version}-mac-x64.dmg`]);
  // A re-run of an old run must not publish its old commit after a newer release.
  assert.ok(job.indexOf('commits/master') > 0 && job.indexOf('commits/master') < job.indexOf('release-action@'));
  assert.match(job, /if: steps\.tip\.outputs\.current == 'true'\n\s+uses: ncipollo\/release-action@/);
});
