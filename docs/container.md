# Docker ComposeとCloudflare Tunnel

## ローカルで動作を確認する

Linuxコンテナを実行できるDocker EngineとDocker Composeを使います。Docker Desktopでは内蔵Linux VMで動作します。

```sh
docker compose up
```

[受信画面](http://127.0.0.1:8787/receive)と[管理画面](http://127.0.0.1:8787/files)を確認できます。`compose.override.yaml` が自動で読み込まれ、受信ポートをループバックだけに公開します。バックグラウンドで起動するには `docker compose up -d` を使います。

`.env.example` を手元の `.env` にコピーすると、`QRTP_LOCAL_PORT` やメモリ上限を変更できます。iPhone Safariのカメラを使う場合は、以下のHTTPS構成で開きます。

## CloudflaredでiPhoneからアクセスする

1. Cloudflare Zero Trustで、許可する利用者を指定したCloudflare Accessアプリケーションを用意します。受信用ホスト名の全パスに適用します。許可された利用者は受信、ダウンロード、削除を行えます。
2. リモート管理の名前付きTunnelを作り、そのトンネルに公開ホスト名を追加します。HTTP Service URLは **`http://receiver:8787`** です。HTTP Host Headerの上書きは空欄にして、Safariが使うホスト名を保持します。
3. 作成したトンネルのコネクタートークンを取得し、次のコマンドを実行します。

=== "macOS / Linux"

    ```sh
    read -r -s CLOUDFLARED_TUNNEL_TOKEN
    export CLOUDFLARED_TUNNEL_TOKEN
    docker compose -f compose.yaml --profile tunnel up -d --build
    unset CLOUDFLARED_TUNNEL_TOKEN
    ```

=== "PowerShell 7"

    ```powershell
    $env:CLOUDFLARED_TUNNEL_TOKEN = Read-Host -MaskInput "Cloudflare tunnel token"
    docker compose -f compose.yaml --profile tunnel up -d --build
    Remove-Item Env:CLOUDFLARED_TUNNEL_TOKEN
    ```

ComposeがトークンをCloudflaredコンテナにsecretとして渡します。トークンは手元の `.env` で設定することもできます。`.env` はGitの追跡対象から除外しています。シェル経由で渡す場合、Cloudflaredを作り直すときはトークンを再入力してください。`-f compose.yaml` を指定すると、アプリはCompose内部ネットワークで待ち受けます。

!!! note "ローカル確認から切り替える場合"
    受信コンテナを作り直すと一時データは消去されます。必要なファイルを先にダウンロードし、ローカル構成を `docker compose down` で停止してからTunnel構成を起動します。

4. iPhone Safariで `https://受信用ホスト名/receive` を開き、Accessで認証して「カメラを開始」を押します。管理画面は同じホスト名の `/files` です。
5. 接続の確認には `docker compose -f compose.yaml --profile tunnel ps` と `docker compose -f compose.yaml --profile tunnel logs --tail=20 cloudflared` を使います。

[Cloudflare Tunnelの手順](https://developers.cloudflare.com/tunnel/get-started/) · [Cloudflare Accessの手順](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Compose secrets](https://docs.docker.com/reference/compose-file/secrets/)

## データの保持と停止

受信チャンク、処理中の7z、復元ファイルは `tmpfs` に置きます。Composeではメモリ上限とメモリ＋スワップ上限を同じ値にし、受信コンテナのスワップ使用を無効にします。受信コンテナを停止・再起動・再作成するとすべて消えます。手元に残すファイルは停止前にWeb画面からダウンロードしてください。

- 一時領域は既定で256 MiB、受信プロセスを含むコンテナ全体のメモリ上限は768 MiBです。`QRTP_TMPFS_SIZE` と `QRTP_MEMORY_LIMIT` で調整できます。
- 一時領域がいっぱいになった場合は、管理画面の「詳細」から不要なセッションを削除できます。
- Tunnel構成を停止するコマンドは `docker compose -f compose.yaml --profile tunnel down` です。

[Dockerのtmpfsマウント](https://docs.docker.com/engine/storage/tmpfs/) · [Dockerのメモリとスワップ設定](https://docs.docker.com/engine/containers/resource_constraints/#--memory-swap-details)
