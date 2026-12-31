// アプリケーション作成用のモジュールを読み込み
const electron = require('electron');
const app = electron.app;
const BrowserWindow = electron.BrowserWindow;

const path = require('node:path');
const url = require('node:url');
const { spawn } = require('node:child_process');
const { createUpdater } = require('./local/updater.js');

// メインウィンドウ
let mainWindow;

function createWindow() {
  // Electronは既定でスペルチェック用の辞書をGoogleからダウンロードするので、使わないように止める。
  electron.session.defaultSession.setSpellCheckerLanguages([]);
  // メインウィンドウを作成します
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    icon: path.join(__dirname, 'local/icon-sm.png'),
  });

  // メインウィンドウに表示するURLを指定します
  // （今回はmain.jsと同じディレクトリのindex.html）
  mainWindow.loadURL(url.pathToFileURL(path.join(__dirname, 'index.html')).href);

  // デベロッパーツールの起動
  //mainWindow.webContents.openDevTools();

  // メインウィンドウが閉じられたときの処理
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

//  初期化が完了した時の処理
app.on('ready', () => {
  createWindow();
  // 配布したアプリだけが、新しい版を確認する
  if (app.isPackaged) {
    const updater = createUpdater({
      app, dialog: electron.dialog, shell: electron.shell,
      fetch: (u, o) => electron.net.fetch(u, o), spawn,
      getWindow: () => mainWindow, platform: process.platform, now: Date.now,
    });
    electron.Menu.setApplicationMenu(electron.Menu.buildFromTemplate(updater.menu()));
    updater.start();
  }
});

// 全てのウィンドウが閉じたときの処理
app.on('window-all-closed', () => {
  // macOSのとき以外はアプリケーションを終了させます
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
// アプリケーションがアクティブになった時の処理(Macだと、Dockがクリックされた時）
app.on('activate', () => {
  /// メインウィンドウが消えている場合は再度メインウィンドウを作成する
  if (mainWindow === null) {
    createWindow();
  }
});
