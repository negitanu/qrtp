## Context

受信ページの小さいfaviconに加え、iPhoneのホーム画面用には既存のマークの大きな画像を提供する。

## Goals / Non-Goals

**Goals**

- Safariが受信ページや受信データページからホーム画面用アイコンを取得できる。

**Non-Goals**

- ホーム画面から起動した場合の表示モードを変更する。

## Decisions

- 既存のQRTPマークと配色を使った不透明な180×180 PNGを同梱する。
- 両ページの `apple-touch-icon` をルートの `/apple-touch-icon.png` に向ける。

## Risks / Trade-offs

- 既に作成したホーム画面の項目は、再度追加すると最新のアイコンを取得できる。
