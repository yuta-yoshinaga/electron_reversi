const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createUpdater } = require('../docs/local/updater.js');

const API = 'https://api.github.com/repos/yuta-yoshinaga/electron_reversi/releases/latest';
const PAGE = 'https://github.com/yuta-yoshinaga/electron_reversi/releases/';
const NOW = Date.UTC(2027, 0, 10);
const HOUR = 3_600_000;
const installer = Buffer.from('MZ the new installer');
const digest = `sha256:${createHash('sha256').update(installer).digest('hex')}`;
const release = (tag, change = {}) => ({
  tag_name: tag,
  html_url: 'https://evil.example/page',
  assets: [{ name: `Electron-Reversi-Setup-${String(tag).replace(/^v/, '')}.exe`, digest, browser_download_url: 'https://evil.example/setup.exe', ...change }],
});

// Every part of Electron that the updater uses, with a record of what it did.
function setup(t, { platform = 'win32', version = '2.3.0', reply = release('v2.4.0'), file = installer, answers = [], state, startFails = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const userData = path.join(root, 'data');
  const temp = path.join(root, 'temp');
  fs.mkdirSync(userData);
  fs.mkdirSync(temp);
  const stateFile = path.join(userData, 'updates.json');
  if (state !== undefined) fs.writeFileSync(stateFile, typeof state === 'string' ? state : JSON.stringify(state));
  const log = { urls: [], dialogs: [], opened: [], started: [], quit: 0, progress: [] };
  const window = { isDestroyed: () => false, setProgressBar: (value) => log.progress.push(value) };
  const updater = createUpdater({
    app: { getVersion: () => version, getPath: (name) => ({ userData, temp })[name], quit: () => { log.quit++; } },
    dialog: { showMessageBox: async (...args) => {
      const options = args.at(-1);
      log.dialogs.push(options);
      return { response: answers.length ? answers.shift() : options.cancelId ?? 0 };
    } },
    shell: { openExternal: async (url) => { log.opened.push(url); } },
    fetch: async (url, options) => {
      log.urls.push(url);
      assert.ok(options?.signal instanceof AbortSignal, 'a request can end by a time limit');
      if (url === API) {
        if (reply instanceof Error) throw reply;
        if (reply instanceof Response) return reply;
        return Response.json(reply);
      }
      if (file instanceof Error) throw file;
      return file instanceof Response ? file : new Response(file, { headers: { 'content-length': String(file.length) } });
    },
    spawn: (command, args, options) => {
      const child = new EventEmitter();
      child.unref = () => {};
      log.started.push({ args, options, content: fs.readFileSync(command), command });
      setImmediate(() => (startFails ? child.emit('error', new Error('blocked')) : child.emit('spawn')));
      return child;
    },
    getWindow: () => window,
    platform,
    now: () => NOW,
  });
  const saved = () => JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  return { updater, log, saved, temp, stateFile };
}
const nothing = (log) => {
  assert.deepEqual(log.dialogs, []);
  assert.deepEqual(log.opened, []);
  assert.deepEqual(log.started, []);
  assert.equal(log.quit, 0);
};

for (const [current, tag, newer] of [
  ['2.3.0', 'v2.3.1', true], ['2.3.0', 'v2.4.0', true], ['2.3.0', 'v3.0.0', true], ['2.9.0', 'v2.10.0', true], ['2.3.9', 'v2.3.10', true],
  ['2.3.0', 'v2.3.0', false], ['2.3.0', 'v2.2.9', false], ['2.10.0', 'v2.9.0', false], ['3.0.0', 'v2.99.99', false],
  ['2.3.0', '2.4.0', false], ['2.3.0', 'V2.4.0', false], ['2.3.0', 'vv2.4.0', false], ['2.3.0', 'v2.4', false], ['2.3.0', 'v2.4.0-beta', false],
  ['2.3.0', 'v2.4.0\n', false], ['2.3.0', 'v../2.4.0', false], ['2.3.0', undefined, false], ['2.3.0', 24, false],
])
  test(`${current} with the release ${JSON.stringify(tag)}: ${newer ? 'an update' : 'nothing'}`, async (t) => {
    const { updater, log } = setup(t, { version: current, reply: release(tag) });
    await updater.start();
    assert.deepEqual(log.urls, [API]);
    assert.equal(log.dialogs.length, newer ? 1 : 0);
    if (newer) assert.equal(log.dialogs[0].message, `新しい版 ${tag.slice(1)} があります。(今の版は ${current})`);
    assert.deepEqual([log.opened, log.started, log.quit], [[], [], 0]);
  });

test('the names fit a real release of this repository', async (t) => {
  // From https://api.github.com/repos/yuta-yoshinaga/electron_reversi/releases/latest on 2027-01-01.
  const real = { tag_name: 'v2.2.0', assets: [
    { name: 'Electron-Reversi-2.2.0-mac-arm64.dmg', digest: 'sha256:2b379bed661e9801938791e2fd583af9fec9a5e9e1640fb737f5f397c517f5fc' },
    { name: 'Electron-Reversi-Setup-2.2.0.exe', digest: 'sha256:5d3dff2045110f9410317fdaf5058521c47ce9ca9b8285451175acc382fed6b5' },
    { name: 'electron-reversi_2.2.0_amd64.deb', digest: 'sha256:200707e9938c065e57b72052d2c7091d09c077fcea7c2909fbbcfea30af1e77c' },
  ] };
  const { updater, log } = setup(t, { version: '2.1.4', reply: real, answers: [0, 1] });
  await updater.start();
  assert.deepEqual(log.urls, [API, 'https://github.com/yuta-yoshinaga/electron_reversi/releases/download/v2.2.0/Electron-Reversi-Setup-2.2.0.exe']);
  assert.deepEqual(log.started, [], 'the test file is not the real installer');
});

for (const [name, state, checks] of [
  ['no state yet', undefined, true],
  ['23 hours ago', { auto: true, lastCheck: NOW - 23 * HOUR }, false],
  ['24 hours ago', { auto: true, lastCheck: NOW - 24 * HOUR }, true],
  ['a time in the future', { auto: true, lastCheck: NOW + HOUR }, true],
  ['turned off', { auto: false, lastCheck: 0 }, false],
  ['a broken file', '{"auto":', true],
  ['a file with something else', 'null', true],
])
  test(`the check at the start: ${name}`, async (t) => {
    const { updater, log, saved } = setup(t, { state, reply: release('v2.3.0') });
    await updater.start();
    assert.equal(log.urls.length, checks ? 1 : 0);
    if (checks) assert.deepEqual(saved(), { auto: true, lastCheck: NOW });
    nothing(log);
  });

for (const [name, reply] of [
  ['offline', new Error('net::ERR_INTERNET_DISCONNECTED')],
  ['the limit of GitHub', () => new Response('{}', { status: 403 })],
  ['no release', () => new Response('{}', { status: 404 })],
  ['no JSON', () => new Response('<html>')],
  ['null', () => new Response('null')],
])
  test(`a failed check is silent at the start and told when asked for: ${name}`, async (t) => {
    const make = () => (typeof reply === 'function' ? reply() : reply);
    const quiet = setup(t, { reply: make() });
    await quiet.updater.start();
    nothing(quiet.log);
    assert.equal(fs.existsSync(quiet.stateFile), false, 'the next start tries again');
    const asked = setup(t, { reply: make() });
    await asked.updater.check(true);
    assert.equal(asked.log.dialogs.length, 1);
    assert.match(asked.log.dialogs[0].message, /確認できませんでした/);
  });

test('asking for a check works when the check at the start is off, and tells that nothing is new', async (t) => {
  const { updater, log, saved } = setup(t, { reply: release('v2.3.0'), state: { auto: false, lastCheck: NOW } });
  await updater.check(true);
  assert.equal(log.dialogs.length, 1);
  assert.match(log.dialogs[0].message, /最新/);
  assert.equal(saved().auto, false);
});

test('Windows: the update is downloaded, checked and started, then the app ends', async (t) => {
  const { updater, log, temp } = setup(t, { answers: [0] });
  await updater.start();
  assert.deepEqual(log.urls, [API, `${PAGE}download/v2.4.0/Electron-Reversi-Setup-2.4.0.exe`]);
  assert.deepEqual(log.dialogs[0].buttons, ['更新する', 'あとで']);
  assert.equal(log.dialogs[0].cancelId, 1);
  assert.equal(log.dialogs[0].defaultId, 1, 'Enter also places stones, so it must not accept an update');
  assert.equal(log.started.length, 1);
  const [{ command, args, options, content }] = log.started;
  assert.deepEqual(content, installer);
  assert.ok(command.startsWith(temp + path.sep));
  assert.deepEqual(args, ['/SILENT', '/NORESTART', '/NORESTARTAPPLICATIONS', '/UPDATE=1']);
  assert.equal(options.detached, true);
  assert.equal(options.stdio, 'ignore');
  assert.equal(log.quit, 1);
  assert.equal(log.progress.at(-1), -1);
  assert.ok(log.progress.some((value) => value > 0 && value <= 1));
});

for (const [name, change] of [
  ['another file', { file: Buffer.from('MZ something else') }],
  ['a file that ends early', { file: installer.subarray(0, 5) }],
  ['an error page', { file: new Response('no', { status: 404 }) }],
  ['a broken connection', { file: new Error('net::ERR_CONNECTION_RESET') }],
  ['an installer that Windows does not start', { startFails: true }],
])
  test(`Windows: nothing is installed after ${name}, and the page is offered`, async (t) => {
    const { updater, log, temp } = setup(t, { ...change, answers: [0, 0] });
    await updater.start();
    assert.equal(log.quit, 0);
    if (!change.startFails) assert.deepEqual(log.started, []);
    assert.equal(log.dialogs.length, 2);
    assert.match(log.dialogs[1].message, /更新できませんでした/);
    assert.deepEqual(log.opened, [`${PAGE}tag/v2.4.0`]);
    assert.equal(log.progress.at(-1), -1);
    assert.deepEqual(fs.readdirSync(temp, { recursive: true }).filter((file) => file.endsWith('.exe')), []);
  });

for (const [name, change] of [
  ['no digest', { digest: null }], ['another kind of digest', { digest: 'sha512:00' }], ['a short digest', { digest: 'sha256:00' }], ['another file name', { name: 'Setup.exe' }],
])
  test(`Windows: a release with ${name} is never downloaded, only its page is offered`, async (t) => {
    const { updater, log } = setup(t, { reply: release('v2.4.0', change), answers: [0] });
    await updater.start();
    assert.deepEqual(log.urls, [API]);
    assert.deepEqual(log.dialogs[0].buttons, ['ダウンロードページを開く', 'あとで']);
    assert.deepEqual(log.opened, [`${PAGE}tag/v2.4.0`]);
    assert.deepEqual([log.started, log.quit], [[], 0]);
  });

for (const platform of ['darwin', 'linux'])
  test(`${platform}: the page of the release opens in the browser`, async (t) => {
    for (const [answer, opened] of [[0, [`${PAGE}tag/v2.4.0`]], [1, []]]) {
      const { updater, log } = setup(t, { platform, answers: [answer] });
      await updater.start();
      assert.deepEqual(log.dialogs[0].buttons, ['ダウンロードページを開く', 'あとで']);
      assert.deepEqual(log.opened, opened);
      assert.deepEqual([log.urls, log.started, log.quit], [[API], [], 0]);
    }
  });

test('only one check runs at a time', async (t) => {
  const { updater, log } = setup(t, { answers: [1, 1] });
  await Promise.all([updater.start(), updater.check(true), updater.check(true)]);
  assert.equal(log.urls.length, 1);
  await updater.check(true);
  assert.equal(log.urls.length, 2);
});

for (const [name, reply, message] of [['nothing is new', release('v2.3.0'), /最新/], ['it fails', new Error('offline'), /確認できませんでした/]])
  test(`asking while the check at the start runs is answered when ${name}`, async (t) => {
    const { updater, log } = setup(t, { reply });
    await Promise.all([updater.start(), updater.check(true)]);
    assert.equal(log.urls.length, 1);
    assert.equal(log.dialogs.length, 1);
    assert.match(log.dialogs[0].message, message);
    await updater.check(false);
    assert.equal(log.dialogs.length, 1, 'the next silent check is silent again');
  });

test('the installer of the last update is removed at the next start', async (t) => {
  const first = setup(t, { answers: [0] });
  await first.updater.start();
  assert.equal(fs.existsSync(first.log.started[0].command), true);
  await first.updater.start();
  assert.equal(fs.existsSync(first.log.started[0].command), false);
});

for (const platform of ['win32', 'darwin', 'linux'])
  test(`the menu on ${platform} keeps the usual entries and can turn the check off`, async (t) => {
    const { updater, log, saved } = setup(t, { platform, reply: release('v2.3.0'), state: { auto: true, lastCheck: 5 } });
    const menu = updater.menu();
    assert.deepEqual(menu.slice(0, -1), [...(platform === 'darwin' ? ['appMenu'] : []), 'fileMenu', 'editMenu', 'viewMenu', 'windowMenu'].map((role) => ({ role })));
    const [check, auto] = menu.at(-1).submenu;
    assert.equal(check.id, 'check-for-updates');
    assert.equal(auto.type, 'checkbox');
    assert.equal(auto.checked, true);
    auto.click({ checked: false });
    assert.deepEqual(saved(), { auto: false, lastCheck: 5 });
    assert.equal(updater.menu().at(-1).submenu[1].checked, false);
    auto.click({ checked: true });
    assert.equal(saved().auto, true);
    await check.click();
    assert.equal(log.dialogs.length, 1);
  });
