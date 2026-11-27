# QRTP

閉域網のテストファイルを7-Zip Ultraで圧縮し、バイナリQRコードを通してiPhoneで受信・復元するWebアプリです。送信側は単一HTMLとして配布できます。受信サーバーは運転中だけデータを一時保持し、Web画面からダウンロードできます。

## 受信サーバーをローカルで確認する

```sh
docker compose up
```

- [受信画面](http://127.0.0.1:8787/receive)
- [受信データ管理](http://127.0.0.1:8787/files)

ローカルのポートやメモリ上限を変えるときは、`.env.example` を `.env` にコピーして編集します。iPhoneからアクセスする場合は、`.env` の `CLOUDFLARED_TUNNEL_TOKEN` に取得済みのトークンを設定し、`docker compose up -d` でCloudflaredも起動します。 [トークンとCloudflare Accessの設定](docs/container.md)

## 閉域網用のHTML

[送信用HTMLの配布ファイル](dist/sender/index.html) を開き、GitHubの「Download raw file」で保存します。閉域網のPCへコピーし、Edge / Chromeで直接開いてください。

配布HTMLはQR Code Model 2を使います。「自動」はQRTP v2、「Version 5〜40」の固定指定はQRTP v3です。固定指定とカメラのズームを使うには受信サーバーを更新してください。更新後も旧版の送信HTMLで受信できます。 [プロトコル仕様](docs/protocol.md)

ソースから作り直す場合は、次のコマンドを実行します。

```sh
npm ci
npm run build:sender
```

## ドキュメント

```sh
python3 -m venv .venv
.venv/bin/python -m pip install --no-cache-dir -r requirements-docs.txt
.venv/bin/python -m mkdocs serve
```

- [ビルドと起動](docs/setup.md)
- [送信・受信・復元](docs/operation.md)
- [設計とライブラリ選定](docs/architecture.md)
- [バイナリプロトコル](docs/protocol.md)
- [OpenSpec とテスト](docs/development.md)
