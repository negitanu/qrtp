## Context

受信サービスの既定設定はホストにポートを公開せず、これまではローカル用Composeファイルを明示する必要があった。

## Goals / Non-Goals

**Goals**

- `docker compose up` だけでローカルのブラウザからアクセスできる。
- 設定の例を追跡し、実際の `.env` とトンネルトークンを追跡対象から外す。

**Non-Goals**

- 公開先リポジトリの作成、push、Tunnelの公開設定。

## Decisions

- 自動読込される `compose.override.yaml` がループバックのポートを追加する。Tunnelの起動は `-f compose.yaml --profile tunnel` でベースだけを明示する。
- `.env` はローカルのポートとメモリ設定を持つ。`.env.example` に同じ初期値と、コメント化したトンネルトークンの項目を置く。

## Risks / Trade-offs

- ローカル構成からTunnel構成に切り替えて受信コンテナを再作成すると一時データが消去される。
