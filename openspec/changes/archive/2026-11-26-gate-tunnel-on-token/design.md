## Context

トークンが未設定でも `COMPOSE_PROFILES=tunnel` を指定すると、ComposeがCloudflaredのsecretを作成できずに起動エラーを返す。

## Goals / Non-Goals

**Goals**

- 同じコネクタートークンをそのまま使う。
- 通常の起動コマンドで、トークンがある場合はCloudflaredも起動する。

**Non-Goals**

- トークンの発行やローテーション。

## Decisions

- dotenvでトークン行の後に `COMPOSE_PROFILES=${CLOUDFLARED_TUNNEL_TOKEN:+tunnel}` を置く。Composeは非空の値がある場合にだけプロファイルを有効にする。
- コネクターには既存のCompose secretで値を渡す。

## Risks / Trade-offs

- トークンの有効性はCloudflaredが接続時に確認する。
