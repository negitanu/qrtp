# ビルドと起動

受信サーバーの運転とiPhoneからのHTTPSアクセスは [Docker ComposeとCloudflare Tunnel](container.md) を参照してください。

## 閉域網用のHTMLをビルドする

Node.js 22.16以上とnpmを使い、プロジェクトのルートで実行します。依存とキャッシュは `node_modules/` と `.npm-cache/` に置かれます。

```sh
npm ci
npm run build:sender
```

`dist/sender/index.html` を閉域網のPCにコピーし、Edge / Chromeで直接開きます。ファイルの選択、圧縮、SHA-256の計算、QR表示までこのHTMLに収まっています。

## Node.jsだけで開発プレビューする

開発用のPCでは、Node.jsと [7-Zip](https://www.7-zip.org/download.html) のコンソール版を使えます。

```sh
npm ci
npm run build:server
npm start
```

既定では受信の [`/receive`](http://127.0.0.1:8787/receive) と管理の [`/files`](http://127.0.0.1:8787/files) をループバックで開けます。実行ファイルは `SEVEN_ZIP`、待ち受けは `HOST` と `PORT` で変更できます。

開発起動は毎回OSの一時ディレクトリに新しい作業領域を作り、通常終了時に除去します。強制終了まで含めて運転データを揮発性にする構成はDocker Composeを使います。

## Material for MkDocsを起動する

Pythonパッケージはリポジトリ内の `.venv` にインストールします。シェルの有効化操作は不要です。

=== "macOS / Linux"

    ```sh
    python3 -m venv .venv
    .venv/bin/python -m pip install --no-cache-dir -r requirements-docs.txt
    .venv/bin/python -m mkdocs serve
    ```

=== "Windows PowerShell"

    ```powershell
    py -3.12 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install --no-cache-dir -r requirements-docs.txt
    .\.venv\Scripts\python.exe -m mkdocs serve
    ```

開発サーバーは既定で `http://127.0.0.1:8000` を使います。静的なドキュメントを作るときは `mkdocs serve` を `mkdocs build --strict` に置き換えます。出力は `site/` に保存されます。 [Material for MkDocs のインストール](https://squidfunk.github.io/mkdocs-material/getting-started/)
