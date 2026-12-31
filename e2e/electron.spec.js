// Starts docs/ in the Electron of package.json, as `npm start` does.
const { test, expect, _electron } = require('@playwright/test');
const path = require('node:path');

test('a game goes on after the app was closed', async ({}, testInfo) => {
  const problems = [];
  async function launch() {
    const app = await _electron.launch({
      executablePath: require('../node_modules/electron'),
      // The sandbox of Chromium needs rights that CI does not have.
      args: [...(process.env.CI ? ['--no-sandbox'] : []), `--user-data-dir=${testInfo.outputPath('profile')}`, path.join(__dirname, '..', 'docs')],
    });
    const page = await app.firstWindow();
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('request', (request) => { if (!request.url().startsWith('file:')) problems.push(request.url()); });
    await expect(page.locator('.reversi_field')).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
    return { app, page };
  }
  const score = ({ page }) => page.locator('.cur_sts_msg');

  const first = await launch();
  await expect(score(first)).toHaveText('プレイヤー1 = 2 プレイヤー2 = 2');
  expect(await first.page.evaluate(() => typeof require)).toBe('undefined');
  await first.page.locator('.square-wrapper[data-y="2"][data-x="4"]').click();
  await expect(score(first)).toHaveText('プレイヤー1 = 3 プレイヤー2 = 3', { timeout: 15_000 }); // The CPU has answered.
  await expect(first.page.locator('.reversi_field')).toHaveAttribute('data-busy', 'false');
  await first.app.close();

  const second = await launch();
  await expect(score(second)).toHaveText('プレイヤー1 = 3 プレイヤー2 = 3');
  await second.app.close();
  expect(problems).toEqual([]);
});
