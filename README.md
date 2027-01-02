# Electron Reversi

[![CI](https://github.com/yuta-yoshinaga/electron_reversi/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/yuta-yoshinaga/electron_reversi/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/yuta-yoshinaga/electron_reversi)](https://github.com/yuta-yoshinaga/electron_reversi/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Windows・Mac・Linux で遊べるリバーシです。Electron で作っていて、サーバーを使わずにオフラインで遊べます。同じ画面をブラウザでも遊べます。

**[アプリをダウンロード](https://github.com/yuta-yoshinaga/electron_reversi/releases/latest)**（Windows・Mac・Linux） ／ **[ブラウザで遊んでみる](https://yuta-yoshinaga.github.io/electron_reversi/)**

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

## アプリの入れ方

[最新リリース](https://github.com/yuta-yoshinaga/electron_reversi/releases/latest)から、使っているパソコンに合うファイルをダウンロードします。`x.y.z` は版の番号です。

| パソコン | ファイル | 必要なもの |
|---|---|---|
| Windows | `Electron-Reversi-Setup-x.y.z.exe` | 64 ビット版の Windows 10 以降 |
| Mac（Apple シリコン） | `Electron-Reversi-x.y.z-mac-arm64.dmg` | macOS 13 以降 |
| Mac（Intel） | `Electron-Reversi-x.y.z-mac-x64.dmg` | macOS 13 以降 |
| Linux | `electron-reversi_x.y.z_amd64.deb` | 64 ビット版（x86）の Ubuntu 22.04 以降か Debian 12 以降 |

新しい版は、上書きでインストールできます。

### Windows

ダウンロードしたファイルを実行します。管理者権限は不要です。

署名がないため、「Windows によって PC が保護されました」と表示されることがあります。そのときは「詳細情報」から「実行」を選びます。

アンインストールは、Windows の設定の「アプリ」から行います。

### Mac

ダウンロードしたファイルを開き、Reversi を Applications フォルダーへドラッグします。

Apple に登録した開発者の署名がないため、最初に開くときに macOS に止められます。一度開こうとしたあと、「システム設定」の「プライバシーとセキュリティ」を開き、下の方にある「このまま開く」を選びます。

アンインストールは、アプリをゴミ箱に入れるだけです。

### Linux

```sh
sudo apt install ./electron-reversi_x.y.z_amd64.deb
```

アプリの一覧か、`electron-reversi` コマンドで起動します。アンインストールは `sudo apt remove electron-reversi` です。

### 更新

アプリは起動時に 1 日 1 回まで、新しい版があるかを GitHub に確認します。確認できなかったときは、次の起動時にもう一度確認します。対局や設定は送りません。メニューの「更新」から、今すぐ確認することも、起動時の確認を止めることもできます。Windows では利用者が「更新する」を選んだときだけ GitHub からインストーラーをダウンロードします。Mac と Linux では選ぶと GitHub のリリースページを開きます。ブラウザ版は更新を確認しません。この機能がない 2.2.0 以前のアプリは、手動で新しい版を入れてください。

### 記録の場所

対局の記録は次の場所にあり、アンインストールしても残ります。

- Windows: `%APPDATA%\Reversi`
- Mac: `~/Library/Application Support/Reversi`
- Linux: `~/.config/Reversi`

## 動かし方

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
| `docs/local/updater.js` | アプリの更新確認と Windows の更新 |
| `docs/main.js` | Electron の入口 |
| `docs/local/` | このリポジトリだけのファイル。`engine.js` は `engine/` から作ります |
| `engine/` | reversinodejs のゲームの処理を画面につなぐコード |
| `app-build.js`、`installer/` | Windows・Mac・Linux 用の配布物の作成 |

`docs/` のほかの画面のファイルを直すときは、reversigo 側を直します。

## ほかの版

同じリバーシを、ほかの言語でも作っています。

2 色のアプリ: [WPF（Windows）](https://github.com/yuta-yoshinaga/reversiwpf) ／ [Windows Forms（Windows）](https://github.com/yuta-yoshinaga/reversiform)

4 色のアプリ: [Electron（Windows・Mac・Linux）](https://github.com/yuta-yoshinaga/electron_reversi4color) ／ [WPF（Windows）](https://github.com/yuta-yoshinaga/reversi4colorwpf) ／ [Windows Forms（Windows）](https://github.com/yuta-yoshinaga/reversi4colorform)

ブラウザで遊べる 2 色の版: [Go](https://github.com/yuta-yoshinaga/reversigo) ／ [Rust](https://github.com/yuta-yoshinaga/reversirust) ／ [Zig](https://github.com/yuta-yoshinaga/reversizig) ／ [Kotlin](https://github.com/yuta-yoshinaga/reversikotlin) ／ [Swift](https://github.com/yuta-yoshinaga/reversiswift) ／ [Haskell](https://github.com/yuta-yoshinaga/reversihaskell) ／ [Elixir](https://github.com/yuta-yoshinaga/reversielixir) ／ [Ruby](https://github.com/yuta-yoshinaga/reversiruby) ／ [PHP](https://github.com/yuta-yoshinaga/reversiphp) ／ [Python](https://github.com/yuta-yoshinaga/ReversiPython) ／ [Java](https://github.com/yuta-yoshinaga/reversijava) ／ [Spring Boot](https://github.com/yuta-yoshinaga/reversispring) ／ [Node.js](https://github.com/yuta-yoshinaga/reversinodejs) ／ [ASP.NET Core](https://github.com/yuta-yoshinaga/ReversiAspDotNetCore) ／ [C](https://github.com/yuta-yoshinaga/reversic) ／ [C++](https://github.com/yuta-yoshinaga/reversicplusplus) ／ [D](https://github.com/yuta-yoshinaga/reversid) ／ [Objective-C](https://github.com/yuta-yoshinaga/reversiobjectivec) ／ [COBOL](https://github.com/yuta-yoshinaga/reversicobol)

ブラウザで遊べる 4 色の版: [Java](https://github.com/yuta-yoshinaga/reversi4colorjava) ／ [PHP](https://github.com/yuta-yoshinaga/reversi4colorphp)

## 開発

| コマンド | 内容 |
|---|---|
| `npm test` | テスト |
| `npm run coverage` | テストと、`docs/local/engine.js` のカバレッジの確認 |
| `npm run lint` | 静的解析 |
| `node app-build.js 1.2.3 win32 x64` | Windows 用のアプリを作る。インストーラーにするには Inno Setup が必要です |
| `bash installer/linux.sh 1.2.3` | Linux 用のパッケージを作る |
| `bash installer/mac.sh 1.2.3 arm64` | Mac 用のディスクイメージを作る。Mac が必要です。Intel 用は `x64` です |

ほかのコマンドと開発の決まりは [CLAUDE.md](CLAUDE.md) にあります。変更は `develop` 向けの Pull Request で送ってください。脆弱性の報告方法は [SECURITY.md](SECURITY.md) にあります。

`master` にマージすると、GitHub Pages に反映されます。すべての配布物の試験に通ると、[Release](https://github.com/yuta-yoshinaga/electron_reversi/releases) も作られます。

## コントリビューション

コントリビューション歓迎です！手順は [CONTRIBUTING.md](CONTRIBUTING.md) を参照してください。

1. Fork する
2. `develop` からブランチを作る (`git switch -c feat/amazing-feature`)
3. コミットする (`git commit -m 'feat: add amazing feature'`)
4. push する (`git push origin feat/amazing-feature`)
5. `develop` へ Pull Request を送る

## Privacy policy
Games and settings stay on your computer and are not sent. The installed app connects to GitHub to check for a new version at most once a day when it starts; if a check fails, it tries again at the next start. It also connects when you choose “更新を確認” (check for updates) in the “更新” (Update) menu, where you can turn off the check at the start. On Windows, the app downloads an installer from GitHub only when you choose “更新する” (update). The browser version does not check for updates. If you select a color theme that uses web fonts, the program loads them from Google Fonts while that theme is selected ([Google privacy policy](https://policies.google.com/privacy)).

対局や設定は PC に保存し、送信しません。インストールしたアプリは起動時に 1 日 1 回まで、新しい版があるかを GitHub に確認します。確認できなかったときは、次の起動時にもう一度確認します。メニューの「更新を確認」を選んだときも GitHub に接続します。起動時の確認は、メニューの「更新」から止められます。Windows では利用者が「更新する」を選んだときだけ GitHub からインストーラーをダウンロードします。ブラウザ版は更新を確認しません。Web フォントを使うテーマを選んだときは Google Fonts に接続します。

## ライセンス

[MIT](LICENSE)
