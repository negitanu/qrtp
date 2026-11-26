## Why

既存のコネクタートークンをそのまま利用できるようにする。トークンをまだ設定していない環境でも、通常のCompose起動をエラーなく使えるようにする。

## What Changes

- トークンの有無からCloudflaredプロファイルを決める。
- 既存のトークンを使う設定手順を文書化する。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `receiver-deployment`: トークンが設定された場合にCloudflaredを起動する。

## Impact

ローカルと公開用のdotenv設定、起動ガイド。
