## Context

Cloudflaredは `tunnel` プロファイルで配備される。受信サーバーは、Composeのローカル設定でループバックに公開される。

## Goals / Non-Goals

**Goals**

- トンネルを使う環境で、起動時の追加オプションを省く。

**Non-Goals**

- プロジェクトのトークン発行や公開ホスト名の設定。

## Decisions

- 手元の `.env` に `COMPOSE_PROFILES=tunnel` とコネクタートークンを設定する。共有する設定例では両方をコメントにする。
- 通常起動はループバックでの受信にも使える。Tunnel専用の運転では `-f compose.yaml` でベースを指定する。

## Risks / Trade-offs

- Cloudflaredの接続には有効なトークンが必要。
