# QRTP

閉域網のテストファイルを7-Zip Ultraで圧縮し、バイナリQRコードを通してiPhoneで受信・復元するWebアプリです。送信側は単一HTMLとして配布できます。受信サーバーは運転中だけデータを一時保持し、Web画面からダウンロードできます。

## 受信サーバーをローカルで確認する

```sh
docker compose up
```

- [受信画面](http://127.0.0.1:8787/receive)
- [受信データ管理](http://127.0.0.1:8787/files)

ローカルのポートやメモリ上限を変えるときは、`.env.example` を `.env` にコピーして編集します。iPhoneからアクセスする場合は `docker compose -f compose.yaml --profile tunnel up -d` でCloudflaredを起動します。トークンとCloudflare Accessの設定は [Docker ComposeとCloudflare Tunnel](docs/container.md) を参照してください。

## 閉域網用のHTMLをビルドする

```sh
npm ci
npm run build:sender
```

`dist/sender/index.html` を閉域網のPCにコピーし、Edge / Chromeで直接開きます。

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
