// Updates the packaged app of REVERSI_APP. The answers of GitHub come from the test, so no real release is needed.
const { test, expect, _electron } = require('@playwright/test');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const built = process.env.REVERSI_APP;
const next = process.env.REVERSI_UPDATE; // The installer of REVERSI_UPDATE_VERSION. Changes the installed app.
const nextVersion = process.env.REVERSI_UPDATE_VERSION;
const pageUrl = (version) => `https://github.com/yuta-yoshinaga/electron_reversi/releases/tag/v${version}`;

// Takes the place of GitHub and of the person who answers the dialogs.
const fake = (app, release) => app.evaluate(({ protocol, dialog, shell }, { version, file, digest, answers }) => {
  const fs = process.getBuiltinModule('node:fs');
  const { Readable } = process.getBuiltinModule('node:stream');
  globalThis.seen = { urls: [], dialogs: [], opened: [] };
  if (protocol.isProtocolHandled('https')) protocol.unhandle('https');
  protocol.handle('https', (request) => {
    globalThis.seen.urls.push(request.url);
    if (request.url.startsWith('https://api.github.com/')) return Response.json({ tag_name: `v${version}`, assets: [{ name: `Electron-Reversi-Setup-${version}.exe`, digest }] });
    return new Response(Readable.toWeb(fs.createReadStream(file)), { headers: { 'content-length': String(fs.statSync(file).size) } });
  });
  dialog.showMessageBox = async (...args) => {
    globalThis.seen.dialogs.push(args.at(-1).message);
    return { response: answers.shift() ?? 1 };
  };
  shell.openExternal = async (url) => { globalThis.seen.opened.push(url); };
}, release);
const askForCheck = (app) => app.evaluate(({ Menu }) => { Menu.getApplicationMenu().getMenuItemById('check-for-updates').click(); });
const seen = (app) => app.evaluate(() => globalThis.seen);

test('the app offers a newer release', async () => {
  test.skip(!built, 'only the packaged app updates itself');
  const profile = test.info().outputPath('profile');
  fs.mkdirSync(profile);
  fs.writeFileSync(path.join(profile, 'updates.json'), JSON.stringify({ auto: true, lastCheck: Date.now() }));
  const app = await _electron.launch({ executablePath: built, args: [`--user-data-dir=${profile}`] });
  await app.firstWindow();
  // Windows downloads this file, which is not the one that the release promises, and must refuse it.
  await fake(app, { version: '99.0.0', file: __filename, digest: `sha256:${'0'.repeat(64)}`, answers: [0, 0] });
  await askForCheck(app);
  await expect.poll(async () => (await seen(app)).opened, { timeout: 15_000 }).toEqual([pageUrl('99.0.0')]);
  const { urls, dialogs } = await seen(app);
  expect(dialogs[0]).toContain('99.0.0');
  expect(dialogs).toHaveLength(process.platform === 'win32' ? 2 : 1);
  expect(urls).toHaveLength(process.platform === 'win32' ? 2 : 1);
  await app.close();
});

test('the installed app replaces itself and the game goes on', async () => {
  test.skip(!next, 'needs an installed app and a newer installer');
  test.setTimeout(240_000);
  const data = path.join(process.env.APPDATA, 'Reversi'); // The app starts again by itself, so it uses the real folder.
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'updates.json'), JSON.stringify({ auto: true, lastCheck: Date.now() }));
  const score = (page) => page.locator('.cur_sts_msg');
  const idle = (page) => expect(page.locator('.reversi_field')).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
  const running = () => execFileSync('tasklist', ['/FI', 'IMAGENAME eq Reversi.exe', '/NH'], { encoding: 'utf8' }).includes('Reversi.exe');

  const old = await _electron.launch({ executablePath: built });
  expect(await old.evaluate(({ app }) => app.getVersion())).toBe(process.env.REVERSI_VERSION);
  const page = await old.firstWindow();
  await idle(page);
  await expect(score(page)).toHaveText('プレイヤー1 = 2 プレイヤー2 = 2');
  await page.locator('.square-wrapper[data-y="2"][data-x="4"]').click();
  await expect(score(page)).toHaveText('プレイヤー1 = 3 プレイヤー2 = 3', { timeout: 15_000 }); // The CPU has answered.
  await idle(page);
  const digest = `sha256:${createHash('sha256').update(fs.readFileSync(next)).digest('hex')}`;
  await fake(old, { version: nextVersion, file: next, digest, answers: [0] });
  const closed = new Promise((resolve) => old.once('close', resolve));
  await askForCheck(old);
  await closed;

  const manifest = path.join(path.dirname(built), 'resources', 'app', 'package.json');
  const version = () => { try { return JSON.parse(fs.readFileSync(manifest, 'utf8')).version; } catch { return 'being replaced'; } };
  await expect.poll(version, { timeout: 120_000, intervals: [500] }).toBe(nextVersion);
  await expect.poll(running, { timeout: 60_000, intervals: [500], message: 'the new version starts by itself' }).toBe(true);
  await expect.poll(() => { // Without /F this closes the window, as a person would.
    if (running()) try { execFileSync('taskkill', ['/IM', 'Reversi.exe'], { stdio: 'ignore' }); } catch {} // A helper process has no window.
    return running();
  }, { timeout: 60_000, intervals: [1000] }).toBe(false);

  const updated = await _electron.launch({ executablePath: built });
  expect(await updated.evaluate(({ app }) => app.getVersion())).toBe(nextVersion);
  const again = await updated.firstWindow();
  await idle(again);
  await expect(score(again)).toHaveText('プレイヤー1 = 3 プレイヤー2 = 3');
  await updated.close();
});
