## Why

大きなファイルも固定の小さいチャンクで送るため、QRを送って読み取る回数が増えていた。Model 2の容量を使って手作業の枚数を減らす。

## What Changes

- 誤り訂正MのModel 2で、圧縮後のデータに必要な最小枚数に分割する。
- 各枚のデータ量に収まる最小のバージョンを1〜40の範囲で自動選択する。
- 最大のQRに対応するプロトコルv2を導入し、受信サーバーはv1も引き続き受け付ける。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `offline-sender`: Model 2の容量に合わせたフレーム分割と描画。
- `session-storage`: v1とv2の判別、セッション単位の形式の検証。

## Impact

送信HTML、受信画面、フレーム検証、統合テスト、配布物、仕様書。
