# Electron Reversi

[![CI](https://github.com/yuta-yoshinaga/electron_reversi/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/yuta-yoshinaga/electron_reversi/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/yuta-yoshinaga/electron_reversi)](https://github.com/yuta-yoshinaga/electron_reversi/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Windows で遊べるリバーシです。Electron で作っていて、サーバーを使わずにオフラインで遊べます。同じ画面をブラウザでも遊べます。

**[Windows 版をダウンロード](https://github.com/yuta-yoshinaga/electron_reversi/releases/latest)** ／ **[ブラウザで遊んでみる](https://yuta-yoshinaga.github.io/electron_reversi/)**

<img src=".github/images/board.png" alt="対局中の画面" width="480">

## できること

- CPU との対戦（弱い・普通・やや強い・強い、先手か後手を選択）と、1 台での二人対戦
- 6×6 から 16×16 までの盤
- 置ける場所と、裏返せる石の数の表示（アシストモード）
- 最後に打った場所の印と、棋譜の表示
- 待った。二人対戦では 1 手、CPU との対戦では自分の番まで戻します
- CPU の強さごとの戦績（待ったを使わず、最後まで打った対局だけを数えます）
- キーボードでの操作。盤の上では矢印キーで動き、Enter で石を置きます
- ゲームの速さと、終了時のアニメーションの切り替え
- 石、マス、枠線の色と、17 種類のテーマの変更

対局、設定、戦績は、使っている PC に保存されます。アプリを閉じても、続きから遊べます。

## Windows へのインストール

1. [最新リリース](https://github.com/yuta-yoshinaga/electron_reversi/releases/latest)から `Electron-Reversi-Setup-x.y.z.exe` をダウンロードして実行します。管理者権限は不要です。
2. 署名がないため、「Windows によって PC が保護されました」と表示されることがあります。そのときは「詳細情報」から「実行」を選びます。

新しい版は、上書きでインストールできます。アンインストールは Windows の設定の「アプリ」から行います。対局の記録は、アンインストールしても `%APPDATA%\Reversi` に残ります。

## ソースから動かす

Node.js 22.12 以降が必要です。動作は Node.js 26 で確認しています。

```sh
git clone https://github.com/yuta-yoshinaga/electron_reversi.git
cd electron_reversi
npm ci
npx install-electron
npm start
```

## 仕組み

画面は [reversigo](https://github.com/yuta-yoshinaga/reversigo) と共通です。ゲームの処理は [reversinodejs](https://github.com/yuta-yoshinaga/reversinodejs) のものをブラウザ用にまとめたファイルで、画面からの要求にアプリの中で答えます。

| 場所 | 役割 |
|---|---|
| `docs/` | アプリ本体。GitHub Pages でも同じものを公開します |
| `docs/main.js` | Electron の入口 |
| `docs/local/` | このリポジトリだけのファイル。`engine.js` は `engine/` から作ります |
| `engine/` | reversinodejs のゲームの処理を画面につなぐコード |
| `installer/` | Windows のインストーラーの定義（Inno Setup） |

`docs/` のほかの画面のファイルを直すときは、reversigo 側を直します。

## ほかの版

同じリバーシを、ほかの言語でも作っています。

[Go](https://github.com/yuta-yoshinaga/reversigo) ／ [Node.js](https://github.com/yuta-yoshinaga/reversinodejs) ／ [Rust](https://github.com/yuta-yoshinaga/reversirust) ／ [Zig](https://github.com/yuta-yoshinaga/reversizig) ／ [Ruby](https://github.com/yuta-yoshinaga/reversiruby) ／ [PHP](https://github.com/yuta-yoshinaga/reversiphp) ／ [Python](https://github.com/yuta-yoshinaga/ReversiPython) ／ [Java](https://github.com/yuta-yoshinaga/reversijava) ／ [Spring Boot](https://github.com/yuta-yoshinaga/reversispring) ／ [ASP.NET Core](https://github.com/yuta-yoshinaga/ReversiAspDotNetCore)

4 色で遊ぶ [Electron 版](https://github.com/yuta-yoshinaga/electron_reversi4color)もあります。

## 開発

| コマンド | 内容 |
|---|---|
| `npm test` | テスト |
| `npm run coverage` | テストと、`docs/local/engine.js` のカバレッジの確認 |
| `npm run lint` | 静的解析 |
| `npm run build:win` | Windows 用のアプリを作る |
| `npm run build:linux` | Linux 用のアプリを作る |
| `npm run build:mac` | macOS 用のアプリを作る（ビルドと起動は未確認） |

ほかのコマンドと開発の決まりは [CLAUDE.md](CLAUDE.md) にあります。変更は `develop` 向けの Pull Request で送ってください。脆弱性の報告方法は [SECURITY.md](SECURITY.md) にあります。

`master` にマージすると、GitHub Pages に反映されます。インストーラーの試験に通ると、[Release](https://github.com/yuta-yoshinaga/electron_reversi/releases) も作られます。

## Code signing policy
**Status:** We are applying to SignPath Foundation. Releases are not signed yet. The following applies once the application is approved.

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

- Signed file: the Windows installer (`Electron-Reversi-Setup-x.y.z.exe`) on the [releases page](https://github.com/yuta-yoshinaga/electron_reversi/releases). GitHub Actions builds and tests it from this repository.
- Committers and reviewers: [yuta-yoshinaga](https://github.com/yuta-yoshinaga)
- Approvers: [yuta-yoshinaga](https://github.com/yuta-yoshinaga). Every release needs a manual approval before it is signed.

### Privacy policy
This program does not collect any data. Games and settings stay on your computer. It will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. If you select a color theme that uses web fonts, the program loads them from Google Fonts while that theme is selected ([Google privacy policy](https://policies.google.com/privacy)).

署名は SignPath Foundation に申請中で、今のリリースにはまだ付いていません。このアプリはデータを集めません。Web フォントを使うテーマを選んだときだけ、Google Fonts に接続します。

## License

[MIT](LICENSE)
