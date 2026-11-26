## Why

閉域網のブラウザからテストファイルを光学経由で持ち出す作業には、送信機のオフライン動作と、撮り損ねても続きから復元できる仕組みが必要。

## What Changes

- 7-Zip Ultra 圧縮と Byte Mode の QR 表示を単一のオフライン HTML に収める。
- iPhone Safari で連続スキャンし、重複と欠損を管理しながら復元まで自動で進める。
- セッション単位のディスク保存、復元台帳、ダウンロードを提供する。
- Material for MkDocs で導入、運用、プロトコルを説明する。

## Capabilities

### New Capabilities

- `offline-sender`: オフライン圧縮、フレーム生成、手動ページ送り。
- `continuous-receiver`: カメラからのバイナリ取得、永続化済み番号の追跡と復元起動。
- `session-storage`: ディスクベースの受領、検証、復元、ダウンロード。

### Modified Capabilities

なし。

## Impact

新規プロジェクト。ビルドは Node.js と npm、復元は Node.js と 7-Zip、ドキュメントはローカルの Python 仮想環境を使用する。
