## Why

受信サーバーを配備しやすくし、受信したテストデータの寿命をサーバーの運転中に限定する。未完了や復元に失敗したセッションもWebで確認し、不要になったデータを片付けられるようにする。

## What Changes

- 受信サイトと7-Zipをコンテナ化し、Docker Composeで運転する。
- データはtmpfsで一時保持し、停止または再起動で破棄する。
- Cloudflaredコンテナを使う配備を追加する。
- 管理画面で全セッションの状態、欠番、検索、絞り込み、復元操作、削除を扱う。
- 復元済みデータは同一オリジンのWebフォームからダウンロードする。

## Capabilities

### New Capabilities

- `receiver-deployment`: コンテナ運転、tmpfs、Cloudflare Tunnel。
- `session-management`: Webのセッション一覧、詳細、復元、削除。

### Modified Capabilities

- `session-storage`: 運転中のみの保存と同一オリジンのダウンロード操作。
- `continuous-receiver`: 同じ運転中の読み取り再開。

## Impact

受信サーバー、受信完了画面、管理画面、API、Docker配備、MkDocsガイド。
