# 設計と構成

## 技術選定

- **7z-wasm 1.2.0** · 7-Zip 24.09 のWASMビルドです。Blob WorkerにWASMを埋め込み、`-t7z -m0=LZMA2 -mx=9 -mmt=1` で圧縮します。`-mx=9` はUltra、`-mmt=1` はブラウザの単一ワーカー向けの設定です。辞書サイズなどは同梱版のUltra設定を使います。 [7z-wasm](https://github.com/use-strict/7z-wasm) · [7-Zip](https://github.com/ip7z/7zip)
- **qrcode** · `Uint8Array` を明示的な `mode: 'byte'` セグメントに渡せます。バイナリのフレームを白黒のCanvasに描画し、4モジュールの白い余白を確保します。 [node-qrcode のバイナリデータ仕様](https://github.com/soldair/node-qrcode#binary-data)
- **jsQR** · カメラのRGBA画像から `binaryData` を読み取ります。背面カメラにフルHD相当を要求し、まず最大800ピクセル角で試し、読み取れないときは元映像の範囲で最大1,440ピクセル角まで引き上げます。デコードはWorkerで続行します。 [jsQR の戻り値](https://github.com/cozmo/jsQR#return-value)
- **Node.js標準ライブラリと7zz** · HTTP、SHA-256、原子的なファイル公開をNode.jsで管理します。ネイティブの7-Zipは固定エントリを標準出力に展開し、アプリがサイズと名前を検証して保存します。
- **esbuild** · 送信画面はWASM・CSS・JavaScriptを1枚にまとめます。受信画面と管理画面は、受信サーバーの同一オリジンから配信します。 [esbuild のコンテンツ形式](https://esbuild.github.io/content-types/)

QRはModel 2の誤り訂正レベルMを使用します。v2は最大2,259バイト/枚を使って枚数を決め、各フレームが収まる最小バージョンを選びます。v3は固定したQRバージョンの容量から枚数を計算します。両形式とも断片の長さを均等にします。最大8,192枚で、Version 40を使うと圧縮後の上限は約17.65 MiBです。 [DENSO WAVEのバージョンと容量](https://www.qrcode.com/en/about/version.html) · [フレーム仕様](protocol.md)

受信側のズームはトラックが許可する範囲でカメラ側の倍率を設定します。残りは映像の中央切り出しで補い、プレビューとデコードの範囲を揃えます。映像の切り出しは構図の調整に使えます。細部の解像にはカメラ側の倍率や送信側でのQR拡大が効きます。 [W3C MediaStream Image Capture](https://www.w3.org/TR/image-capture/#zoom)

## ディレクトリ

```text
qrtp/
├── openspec/          要求仕様と変更履歴
├── docs/              日本語の導入・運用・プロトコルガイド
├── Dockerfile         受信サーバーの実行イメージ
├── compose*.yaml      tmpfs、Cloudflared、ローカル公開設定
├── mkdocs.yml         Material for MkDocs の設定
├── requirements-docs.txt
├── src/
│   ├── shared/        QRフレームと復元用データ形式
│   ├── web/           送信、受信、復元一覧、Worker、共通CSS
│   └── server/        HTTP配信、受領、復元、ダウンロード
├── scripts/build.js   送信用HTMLと受信側アセットを生成
├── test/              バイナリ往復と失敗経路の検証
├── dist/              ビルド出力
│   ├── sender/index.html
│   └── server/
└── site/              MkDocs のビルド出力
```

## セッションの一時保持

```text
/tmp/qrtp-<run>/<session_id>/
├── session.json       受信開始時刻、フレーム形式、総枚数、アーカイブの長さ、SHA-256
├── chunks/            番号別のQRペイロード
├── failure.json       復元に失敗した場合のメッセージと時刻
└── restored/
    ├── file.bin       復元元のバイト列
    └── file.json      ダウンロード名、サイズ、復元日時
```

Composeでは `/tmp` がtmpfsで、受信コンテナのスワップを無効にします。7zの結合ファイルは復元処理の間だけ存在します。受信チャンクと復元結果の更新はセッションごとに直列化し、一時ファイルやディレクトリからのリネームで公開します。

Webの削除は該当セッションを消去し、そのIDを受信プロセスの終了まで拒否します。受信プロセスは起動するたびに作業領域を作ります。運転中に受信画面を開き直すと、同じセッションの受信を再開できます。

## 画面設計

送信は横長のQR表示面とファイル欄、受信はカメラ枠と親指の届く位置の開始ボタン、管理はファイル名と進捗が並ぶ台帳です。欠番と復元操作はセッションの詳細にまとめています。端末をまたいで照合する進捗には等幅の数字を使い、読み取り時だけ枠を短く強調します。配色と画面レビューには Damir Sokolovsky の [unslop](https://heydamir.design/unslop) を適用しました。
