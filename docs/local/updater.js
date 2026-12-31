// Looks for a new release on GitHub and, on Windows, installs it. Only the packaged Electron app uses this file.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const REPO = 'https://github.com/yuta-yoshinaga/electron_reversi';
const API = `${REPO.replace('https://github.com/', 'https://api.github.com/repos/')}/releases/latest`;
const RELEASES = `${REPO}/releases/`;
const DEFAULT_STATE = { auto: true, lastCheck: 0 };
const DAY = 24 * 60 * 60 * 1000;

// Returns the three numbers of a vX.Y.Z tag or an X.Y.Z app version, or null otherwise.
function numbers(version, tagged = false) {
  const match = typeof version === 'string' && (tagged ? /^v(\d+)\.(\d+)\.(\d+)$/.exec(version) : /^(\d+)\.(\d+)\.(\d+)$/.exec(version));
  return match ? match.slice(1).map(Number) : null;
}
function isNewer(tag, current) {
  const [a, b] = [numbers(tag, true), numbers(current)];
  if (!a || !b) return false;
  const i = a.findIndex((n, index) => n !== b[index]);
  return i >= 0 && a[i] > b[i];
}

function createUpdater({ app, dialog, shell, fetch, spawn, getWindow, platform, now }) {
  const stateFile = path.join(app.getPath('userData'), 'updates.json');
  const updateDir = path.join(app.getPath('temp'), 'Electron-Reversi-update');
  let checking = null;
  let asked = false; // Somebody waits for the answer of the running check.

  function readState() {
    try {
      const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (state && typeof state === 'object' && typeof state.auto === 'boolean' && Number.isFinite(state.lastCheck)) return state;
    } catch {}
    return { ...DEFAULT_STATE };
  }
  function save(patch) {
    try {
      const current = readState();
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      fs.writeFileSync(stateFile, JSON.stringify({ ...current, ...patch }));
    } catch {}
  }
  function parent() {
    const window = getWindow();
    return window && !window.isDestroyed() ? window : undefined;
  }
  async function show(options) {
    const window = parent();
    return window ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options);
  }
  const releasePage = (tag) => `${RELEASES}tag/${tag}`;
  async function failed() {
    if (asked) await show({ type: 'info', message: '更新を確認できませんでした。', buttons: ['閉じる'], defaultId: 0, cancelId: 0, noLink: true });
  }
  async function download(asset, tag) {
    const window = parent();
    let tempFile;
    try {
      fs.rmSync(updateDir, { recursive: true, force: true });
      fs.mkdirSync(updateDir, { recursive: true });
      tempFile = path.join(updateDir, asset.name);
      const response = await fetch(`${RELEASES}download/${tag}/${asset.name}`, { signal: AbortSignal.timeout(30 * 60 * 1000) });
      if (!response.ok || !response.body) throw new Error('Download failed');
      const length = Number(response.headers.get('content-length'));
      let received = 0;
      const source = Readable.from((async function* () {
        for await (const chunk of response.body) {
          const data = Buffer.from(chunk);
          received += data.length;
          if (window && !window.isDestroyed()) window.setProgressBar(Number.isFinite(length) && length > 0 ? Math.min(1, received / length) : 2);
          yield data;
        }
      })());
      await pipeline(source, fs.createWriteStream(tempFile));
      if (window && !window.isDestroyed()) window.setProgressBar(-1);
      // Reads the file again, because this is what Windows will run.
      const hash = createHash('sha256');
      await pipeline(fs.createReadStream(tempFile), hash);
      if (hash.digest('hex') !== asset.digest.slice(7).toLowerCase()) throw new Error('Digest mismatch');
      const child = spawn(tempFile, ['/SILENT', '/NORESTART', '/NORESTARTAPPLICATIONS', '/UPDATE=1'], { detached: true, stdio: 'ignore' });
      await new Promise((resolve, reject) => {
        child.once('spawn', resolve);
        child.once('error', reject);
      });
      child.unref();
      app.quit();
    } catch {
      if (window && !window.isDestroyed()) window.setProgressBar(-1);
      try { if (tempFile) fs.rmSync(tempFile, { force: true }); } catch {}
      const result = await show({ type: 'info', message: '更新できませんでした。', buttons: ['ダウンロードページを開く', '閉じる'], defaultId: 0, cancelId: 1, noLink: true });
      if (result.response === 0) await shell.openExternal(releasePage(tag));
    }
  }
  async function performCheck() {
    let release;
    try {
      const response = await fetch(API, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error('Release check failed');
      release = await response.json();
      if (!release || typeof release !== 'object' || Array.isArray(release)) throw new Error('Bad release');
    } catch {
      await failed();
      return;
    }
    save({ lastCheck: now() });
    if (!isNewer(release.tag_name, app.getVersion())) {
      if (asked) await show({ type: 'info', message: '最新の版です。', buttons: ['閉じる'], defaultId: 0, cancelId: 0, noLink: true });
      return;
    }
    const tag = release.tag_name;
    const version = tag.slice(1);
    const asset = platform === 'win32' && Array.isArray(release.assets) ? release.assets.find((item) => item.name === `Electron-Reversi-Setup-${version}.exe` && typeof item.digest === 'string' && /^sha256:[0-9a-fA-F]{64}$/.test(item.digest)) : null;
    const buttons = asset ? ['更新する', 'あとで'] : ['ダウンロードページを開く', 'あとで'];
    const result = await show({
      type: 'info', message: `新しい版 ${version} があります。(今の版は ${app.getVersion()})`,
      ...(asset ? { detail: 'ダウンロードして入れ替え、アプリを開き直します。対局は続きから遊べます。' } : {}),
      buttons, defaultId: 1, cancelId: 1, noLink: true, // Enter also places stones, so it must not accept.
    });
    if (result.response !== 0) return;
    if (asset) await download(asset, tag);
    else await shell.openExternal(releasePage(tag));
  }
  function check(manual) {
    if (manual) asked = true;
    if (checking) return checking;
    checking = performCheck().catch(() => {}).finally(() => { checking = null; asked = false; });
    return checking;
  }
  async function start() {
    if (platform === 'win32') try { fs.rmSync(updateDir, { recursive: true, force: true }); } catch {}
    const state = readState();
    if (state.auto && (now() - state.lastCheck >= DAY || state.lastCheck > now())) await check(false);
  }
  function menu() {
    const entries = platform === 'darwin' ? [{ role: 'appMenu' }] : [];
    entries.push({ role: 'fileMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' });
    entries.push({ label: '更新', submenu: [
      { id: 'check-for-updates', label: '更新を確認', click: () => check(true) },
      { label: '起動時に自動で確認する', type: 'checkbox', checked: readState().auto, click: (item) => save({ auto: item.checked }) },
    ] });
    return entries;
  }
  return { start, check, menu };
}

module.exports = { createUpdater };
