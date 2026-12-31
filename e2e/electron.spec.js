// Starts docs/ in the Electron of package.json, as `npm start` does.
// With REVERSI_APP, starts that built app instead and expects REVERSI_VERSION.
const { test, expect, _electron } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

// biome-ignore lint/correctness/noEmptyPattern: Playwright accepts only an object pattern here.
test('a game goes on after the app was closed', async ({}, testInfo) => {
  const problems = [];
  const built = process.env.REVERSI_APP;
  const docs = testInfo.outputPath('リバーシ %20 #1'); // The app may be in any folder.
  if (!built) fs.cpSync(path.join(__dirname, '..', 'docs'), docs, { recursive: true });
  const profile = testInfo.outputPath('profile');
  // The app checks once a day, so this test must not connect to GitHub.
  if (built) {
    fs.mkdirSync(profile, { recursive: true });
    fs.writeFileSync(path.join(profile, 'updates.json'), JSON.stringify({ auto: true, lastCheck: Date.now() }));
  }
  const netLog = testInfo.outputPath('net-log.json');
  async function launch() {
    const app = await _electron.launch({
      executablePath: built || require('../node_modules/electron'),
      // The sandbox of Chromium needs rights that CI does not have. An installed app must start with it.
      args: [...(process.env.CI && !built ? ['--no-sandbox'] : []), `--user-data-dir=${profile}`, `--log-net-log=${netLog}`, ...(built ? [] : [docs])],
    });
    const page = await app.firstWindow();
    // The reload below would cancel requests, which counts as a problem. The page asks for the theme after its load event.
    await page.waitForLoadState('load');
    await page.waitForFunction(() => document.querySelector('link[href*="/css/theme/"]')?.sheet);
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('request', (request) => { if (!request.url().startsWith('file:')) problems.push(request.url()); });
    page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`));
    await page.reload(); // The page was loading before these listeners were there.
    await expect(page.locator('.reversi_field')).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
    return { app, page };
  }
  const score = ({ page }) => page.locator('.cur_sts_msg');

  const first = await launch();
  if (built) expect(await first.app.evaluate(({ app }) => app.getVersion())).toBe(process.env.REVERSI_VERSION);
  await expect(score(first)).toHaveText('プレイヤー1 = 2 プレイヤー2 = 2');
  expect(await first.page.evaluate(() => typeof require)).toBe('undefined');
  await first.page.locator('.square-wrapper[data-y="2"][data-x="4"]').click();
  await expect(score(first)).toHaveText('プレイヤー1 = 3 プレイヤー2 = 3', { timeout: 15_000 }); // The CPU has answered.
  await expect(first.page.locator('.reversi_field')).toHaveAttribute('data-busy', 'false');
  await first.app.close();
  // The page events above do not show what Electron itself requests, such as its spelling dictionaries.
  const log = fs.readFileSync(netLog, 'utf8');
  expect(log).toContain('"constants"');
  expect([...new Set(log.match(/"url":"(?:https?|wss?):[^"]+/g))]).toEqual([]);

  const second = await launch();
  await expect(score(second)).toHaveText('プレイヤー1 = 3 プレイヤー2 = 3');
  await second.app.close();
  expect(problems).toEqual([]);
});
