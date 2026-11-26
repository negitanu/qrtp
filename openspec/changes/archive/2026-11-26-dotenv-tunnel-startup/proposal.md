## Why

トンネルを日常的に使う利用者が起動オプションを毎回指定する手間を省く。ローカル作業とTunnelを同じComposeプロジェクトで起動できるようにする。

## What Changes

- `.env` でTunnelプロファイルを有効にし、`docker compose up -d` でCloudflaredも起動する。
- `.env.example` と起動ガイドに、通常起動とTunnel専用の起動方法を示す。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `receiver-deployment`: `.env` によるTunnelプロファイルの有効化。

## Impact

ローカルの `.env`、共有する設定例、起動ガイド。
