# electron_reversi
リバーシアルゴリズムをJavaScriptで実装

## Description
リバーシのアルゴリズムをJavaScriptで実装したプロジェクトです。

画面は[reversigo](https://github.com/yuta-yoshinaga/reversigo)と共通で、ゲームの処理は[reversinodejs](https://github.com/yuta-yoshinaga/reversinodejs)から作ったファイルが手元で行います。サーバーは使わず、対局と設定はブラウザーのlocalStorageに保存します。

## Usage
### Windows
最新リリースから `Electron-Reversi-Setup-x.y.z.exe` をダウンロードして実行してください。管理者権限は不要です。署名がないため「Windows によって PC が保護されました」と表示されたら、「詳細情報」から「実行」を選んでください。アンインストールは Windows の設定の「アプリ」から行えます。対局の記録はアンインストール後も `%APPDATA%\Reversi` に残ります。

[最新リリース](https://github.com/yuta-yoshinaga/electron_reversi/releases/latest)

### Install
```sh
git clone https://github.com/yuta-yoshinaga/electron_reversi.git
cd electron_reversi
```

### Deploy
[DEMO](https://yuta-yoshinaga.github.io/electron_reversi/)

## Code signing policy
**Status:** We are applying to SignPath Foundation. Releases are not signed yet. The following applies once the application is approved.

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

- Signed file: the Windows installer (`Electron-Reversi-Setup-x.y.z.exe`) on the [releases page](https://github.com/yuta-yoshinaga/electron_reversi/releases). GitHub Actions builds and tests it from this repository.
- Committers and reviewers: [yuta-yoshinaga](https://github.com/yuta-yoshinaga)
- Approvers: [yuta-yoshinaga](https://github.com/yuta-yoshinaga). Every release needs a manual approval before it is signed.

### Privacy policy
This program does not collect any data. Games and settings stay on your computer. It will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. If you select a color theme that uses web fonts, the program loads them from Google Fonts while that theme is selected ([Google privacy policy](https://policies.google.com/privacy)).

署名は SignPath Foundation に申請する段階で、今のリリースにはまだ付いていません。このアプリはデータを集めません。Web フォントを使うテーマを選んだときだけ、Google Fonts に接続します。

## Future Releases
TensorFlowを使って、AIの更新がしたい。

## Contribution
1. Fork it  
2. Create your feature branch  
3. Commit your changes  
4. Push to the branch  
5. Create new Pull Request

## License
[MIT](LICENSE)
