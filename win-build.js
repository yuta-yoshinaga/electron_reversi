// 毎回オプションを書き直すのは面倒くさいのでpackage.jsonから引っ張ってくる
const app = require("./docs/package.json");
const { devDependencies } = require("./package.json");

function options(version = app.version) {
    if (typeof version !== "string" || version.match(/^\d+\.\d+\.\d+$/)?.[0] !== version) {
        throw new Error("Invalid version");
    }
    return {
        name: app.name,
        dir: "./docs",// ソースフォルダのパス
        out: "./",// 出力先フォルダのパス
        icon: "./docs/local/icon.ico",// アイコンのパス
        platform: "win32",
        arch: "x64",
        electronVersion: devDependencies.electron,// Electronのバージョン
        overwrite: true,// 上書き
        asar: false,// asarパッケージ化
        appVersion: version,
        sanitizePackageJson: [(manifest) => ({ ...manifest, version })],
        appCopyright: app.copyright,// コピーライト
        win32metadata: app["version-string"],// Windowsのみのオプション
    };
}

module.exports = { options };

if (require.main === module) {
    const version = process.argv[2];
    try {
        const { packager } = require("@electron/packager");
        packager(options(version)).then((appPaths) => {
            console.log(`Done: ${appPaths}`);
        }).catch((err) => {
            console.error(err);
            process.exitCode = 1;
        });
    } catch (err) {
        console.error(err);
        process.exitCode = 1;
    }
}
