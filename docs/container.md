# Docker ComposeとCloudflare Tunnel

## ローカルで動作を確認する

Linuxコンテナを実行できるDocker EngineとDocker Composeを使います。Docker Desktopでは内蔵Linux VMで動作します。

```sh
docker compose up
```

[受信画面](http://127.0.0.1:8787/receive)と[管理画面](http://127.0.0.1:8787/files)を確認できます。`compose.override.yaml` が自動で読み込まれ、受信ポートをループバックだけに公開します。バックグラウンドで起動するには `docker compose up -d` を使います。

`.env.example` を手元の `.env` にコピーすると、`QRTP_LOCAL_PORT` やメモリ上限を変更できます。iPhone Safariのカメラを使う場合は、以下のHTTPS構成で開きます。

`CLOUDFLARED_TUNNEL_TOKEN` が空のときは受信サーバーだけが起動します。トークンを設定済みの環境でも、`docker compose up -d receiver` で受信サーバーを指定できます。

## CloudflaredでiPhoneからアクセスする

1. Cloudflare Zero Trustで、許可する利用者を指定したCloudflare Accessアプリケーションを用意します。受信用ホスト名の全パスに適用します。許可された利用者は受信、ダウンロード、削除を行えます。
2. リモート管理の名前付きTunnelを作り、そのトンネルに公開ホスト名を追加します。HTTP Service URLは **`http://receiver:8787`** です。HTTP Host Headerの上書きは空欄にして、Safariが使うホスト名を保持します。
3. 手元の `.env` の `CLOUDFLARED_TUNNEL_TOKEN` に、そのトンネルの取得済みコネクタートークンを設定します。設定例の `COMPOSE_PROFILES` はトークンがあるときにTunnelを有効にします。`.env` はGitの追跡対象から除外しています。

    ```dotenv
    CLOUDFLARED_TUNNEL_TOKEN=取得済みのコネクタートークン
    COMPOSE_PROFILES=${CLOUDFLARED_TUNNEL_TOKEN:+tunnel}
    ```

    シェルで `CLOUDFLARED_TUNNEL_TOKEN` をエクスポート済みなら、その値が使われます。

4. 次のコマンドを実行します。ComposeがトークンをCloudflaredにsecretとして渡します。PCからはループバックの受信画面も利用できます。

    ```sh
    docker compose up -d
    ```

5. iPhone Safariで `https://受信用ホスト名/receive` を開き、Accessで認証して「カメラを開始」を押します。管理画面は同じホスト名の `/files` です。
6. 接続の確認には `docker compose ps` と `docker compose logs --tail=20 cloudflared` を使います。

### ホストに受信ポートを公開しない構成

同じ `.env` で `docker compose -f compose.yaml up -d` を使います。受信コンテナの設定変更に伴って再作成されると、一時データが消去されます。切り替え前に必要なファイルをダウンロードしてください。

[Cloudflare Tunnelの手順](https://developers.cloudflare.com/tunnel/get-started/) · [Cloudflare Accessの手順](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Compose secrets](https://docs.docker.com/reference/compose-file/secrets/) · [Composeの環境変数](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/)

## データの保持と停止

受信チャンク、処理中の7z、復元ファイルは `tmpfs` に置きます。Composeではメモリ上限とメモリ＋スワップ上限を同じ値にし、受信コンテナのスワップ使用を無効にします。受信コンテナを停止・再起動・再作成するとすべて消えます。手元に残すファイルは停止前にWeb画面からダウンロードしてください。

- 一時領域は既定で256 MiB、受信プロセスを含むコンテナ全体のメモリ上限は768 MiBです。`QRTP_TMPFS_SIZE` と `QRTP_MEMORY_LIMIT` で調整できます。
- 一時領域がいっぱいになった場合は、管理画面の「詳細」から不要なセッションを削除できます。
- 両方のサービスを停止するには `docker compose down` を使います。受信ポートを公開しない構成は `docker compose -f compose.yaml down` で停止します。

[Dockerのtmpfsマウント](https://docs.docker.com/engine/storage/tmpfs/) · [Dockerのメモリとスワップ設定](https://docs.docker.com/engine/containers/resource_constraints/#--memory-swap-details)
