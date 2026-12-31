// Opens the real docs/ directory, as GitHub Pages (http) and Electron (file) do. The page itself is
// tested with the browser tests of reversigo; see scripts/shared-e2e.sh.
const { test, expect } = require('@playwright/test');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DOCS = path.join(__dirname, '..', 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const BASE = '/electron_reversi/'; // A project page lies in a subdirectory.
const urls = { file: pathToFileURL(path.join(DOCS, 'index.html')).href };
let server;

test.beforeAll(async () => {
  server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const file = path.join(DOCS, pathname === BASE ? 'index.html' : pathname.slice(BASE.length));
    if (request.method !== 'GET' || !pathname.startsWith(BASE) || !fs.existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    response.end(fs.readFileSync(file));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  urls.http = `http://127.0.0.1:${server.address().port}${BASE}`;
});
test.afterAll(() => server.close());

const idle = (page) => expect(page.locator('.reversi_field')).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
const square = (page, y, x) => page.locator(`.square-wrapper[data-y="${y}"][data-x="${x}"]`);
async function score(page, black, white) {
  await idle(page);
  await expect(page.locator('.cur_sts_msg')).toHaveText(`プレイヤー1 = ${black} プレイヤー2 = ${white}`);
}

for (const kind of ['http', 'file']) {
  test.describe(kind, () => {
    test.skip(({ browserName }) => kind === 'file' && browserName !== 'chromium', 'Electron is Chromium');
    let problems;
    test.beforeEach(() => { problems = []; });
    test.afterEach(() => expect(problems, 'errors, or requests to a server').toEqual([]));

    async function open(page, setting = {}) {
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('request', (request) => {
        const own = request.url().startsWith(kind === 'http' ? urls.http : 'file:');
        if (request.method() !== 'GET' || !own) problems.push(`${request.method()} ${request.url()}`);
      });
      page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`));
      page.on('response', (response) => { if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`); });
      await page.addInitScript((values) => {
        document.addEventListener('DOMContentLoaded', () => {
          if (localStorage.getItem('appSetting-electron')) return;
          const fast = { GameSpd: 0, PlayCpuInterVal: 0, PlayDrawInterVal: 0 };
          localStorage.setItem('appSetting-electron', JSON.stringify({ ...new ReversiSetting(), ...fast, ...values }));
        });
      }, setting);
      await page.goto(urls[kind]);
      await idle(page);
    }

    test('a game goes on after a reload, and undo works', async ({ page }) => {
      await open(page, { Mode: 1 });
      await score(page, 2, 2);
      await square(page, 2, 4).click();
      await score(page, 4, 1);
      await page.reload();
      await score(page, 4, 1);
      await page.locator('.undo').click();
      await score(page, 2, 2);
    });

    test('a whole game against the CPU', async ({ page }) => {
      await open(page, { Mode: 0, Type: 2, MasuCnt: 6, MasuCntMenu: 0, EndAnim: 0 });
      const result = page.locator('.game_msg.result');
      for (let move = 0; move < 32 && !(await result.count()); move++) {
        await page.locator('.cell_back_blue, .cell_back_red').first().click();
        await idle(page);
      }
      await expect(result).toContainText('ゲーム終了');
      await page.reload(); // A finished game is not continued.
      await score(page, 2, 2);
    });

    test('two tabs share one game', async ({ page, context }) => {
      await open(page, { Mode: 1 });
      const other = await context.newPage();
      await open(other);
      await square(other, 2, 4).click();
      await score(other, 4, 1);
      await square(page, 2, 4).click(); // Taken now.
      await expect(page.locator('.game_msg')).toHaveText(/ほかのタブ/);
      await score(page, 4, 1);
    });
  });
}
