const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');

test('Electron main window lifecycle', () => {
  const app = new EventEmitter();
  app.quit = () => { app.quitCount++; };
  app.quitCount = 0;
  const windows = [];
  const languages = [];
  const session = { defaultSession: { setSpellCheckerLanguages: (list) => languages.push([list, windows.length]) } };
  class BrowserWindow extends EventEmitter {
    constructor(options) { super(); this.options = options; windows.push(this); }
    loadURL(url) { this.url = url; }
  }
  const originalLoad = Module._load;
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  try {
    Module._load = function (request, parent, isMain) {
      if (request === 'electron') return { app, BrowserWindow, session };
      return originalLoad.call(this, request, parent, isMain);
    };
    const mainPath = path.resolve(__dirname, '../docs/main.js');
    delete require.cache[mainPath];
    require(mainPath);
    app.emit('ready');
    assert.equal(windows.length, 1);
    // Otherwise Electron downloads spelling dictionaries from Google.
    assert.deepEqual(languages, [[[], 0]], 'the spelling check is off before the window opens');
    assert.equal(windows[0].options.width, 800);
    assert.equal(windows[0].options.height, 600);
    assert.equal(windows[0].url, pathToFileURL(path.resolve(__dirname, '../docs/index.html')).href);

    Object.defineProperty(process, 'platform', { configurable: true, value: 'linux' });
    app.emit('window-all-closed');
    assert.equal(app.quitCount, 1);
    Object.defineProperty(process, 'platform', { configurable: true, value: 'darwin' });
    app.emit('window-all-closed');
    assert.equal(app.quitCount, 1);

    windows[0].emit('closed');
    app.emit('activate');
    assert.equal(windows.length, 2);
    app.emit('activate');
    assert.equal(windows.length, 2);
  } finally {
    Module._load = originalLoad;
    if (platform) Object.defineProperty(process, 'platform', platform);
    delete require.cache[path.resolve(__dirname, '../docs/main.js')];
  }
});

test('only the packaged app has the updater, which starts once', async () => {
  for (const isPackaged of [false, true]) {
    const calls = { menus: [], fetched: [] };
    const app = Object.assign(new EventEmitter(), { isPackaged, quit() {}, getVersion: () => '2.3.0', getPath: () => path.join(__dirname, 'no such folder') });
    class BrowserWindow extends EventEmitter { loadURL() {} isDestroyed() { return false; } }
    const electron = {
      app, BrowserWindow, session: { defaultSession: { setSpellCheckerLanguages() {} } }, shell: {}, dialog: {},
      net: { fetch: async (url) => { calls.fetched.push(url); throw new Error('offline'); } },
      Menu: { buildFromTemplate: (template) => template, setApplicationMenu: (menu) => calls.menus.push(menu) },
    };
    const originalLoad = Module._load;
    const mainPath = path.resolve(__dirname, '../docs/main.js');
    try {
      Module._load = function (request, ...rest) { return request === 'electron' ? electron : originalLoad.call(this, request, ...rest); };
      delete require.cache[mainPath];
      require(mainPath);
      app.emit('ready');
      app.emit('activate');
      await new Promise((resolve) => setTimeout(resolve, 50));
    } finally {
      Module._load = originalLoad;
      delete require.cache[mainPath];
    }
    assert.equal(calls.menus.length, isPackaged ? 1 : 0);
    assert.equal(calls.fetched.length, isPackaged ? 1 : 0);
    if (isPackaged) assert.equal(calls.menus[0].at(-1).submenu[0].id, 'check-for-updates');
  }
});
