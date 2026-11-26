## Why

ローカル起動にComposeファイルの明示指定が必要だったため、初回起動を一つのコマンドにまとめる。環境変数の見本を共有しながら、トンネルトークンを含む手元の設定は追跡対象から外す。

## What Changes

- `docker compose up` で受信画面をループバックに公開する。
- ローカルの `.env` と公開できる `.env.example` を用意する。
- Tunnel専用起動とローカル起動のコマンドを文書化する。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `receiver-deployment`: 既定のローカル起動と公開用設定例。

## Impact

Composeファイル、環境変数の例、Git除外、運用ドキュメント。
