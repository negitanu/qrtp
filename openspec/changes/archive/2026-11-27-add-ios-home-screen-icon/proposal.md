## Why

iPhoneでQRTPをホーム画面に追加したときに、文字の代替アイコンではなく、画面内で使っているQRTPのマークを表示できるようにする。

## What Changes

- 受信画面と受信データ画面に、同じ180ピクセル四方のホーム画面アイコンを指定する。
- 受信サーバーのビルドにアイコンを含め、同一オリジンから配信する。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `operator-interface`: iPhoneのホーム画面用アイコン。

## Impact

受信サイトのHTML、静的資産、コンテナビルド。
