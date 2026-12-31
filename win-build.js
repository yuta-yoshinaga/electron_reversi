const { packager } = require("@electron/packager");
// 毎回オプションを書き直すのは面倒くさいのでpackage.jsonから引っ張ってくる
const app = require("./docs/package.json");
const { devDependencies } = require("./package.json");

packager({
    name: app.name,
    dir: "./docs",// ソースフォルダのパス
    out: "./",// 出力先フォルダのパス
    icon: "./docs/local/icon.ico",// アイコンのパス
    platform: "win32",
    arch: "x64",
    electronVersion: devDependencies.electron,// Electronのバージョン
    overwrite: true,// 上書き
    asar: false,// asarパッケージ化
    appVersion: app.version,// アプリバージョン
    appCopyright: app.copyright,// コピーライト
    win32metadata: app["version-string"],// Windowsのみのオプション
}).then((appPaths) => {
    console.log("Done: " + appPaths);
}).catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
