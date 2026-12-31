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
