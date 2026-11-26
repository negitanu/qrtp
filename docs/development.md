# OpenSpec とテスト

## 要求仕様

`openspec/specs/` にオフライン送信、連続受信、一時保存、管理、コンテナ配備の要件とシナリオがあります。`openspec/changes/archive/` に各変更の提案、設計、タスクと変更前の差分仕様を保存しています。

OpenSpec CLIは `npm ci --cache .npm-cache` でプロジェクト内に導入されます。仕様の検証と次の変更の起票には次のコマンドが使えます。

```sh
npm run spec:validate
npm exec -- openspec new change example-change
npm exec -- openspec status --change example-change
```

変更では、提案、設計、要件の差分、実装タスクを記述し、変更を厳格検証します。実装・テストが完了した変更をアーカイブすると本体の仕様へ反映されます。 [OpenSpec](https://github.com/Fission-AI/OpenSpec)

## 自動テスト

```sh
npm test
npm run build
.venv/bin/python -m mkdocs build --strict
```

テストはWASMで圧縮したバイナリをQRに描画し、jsQRで読み取ってからHTTPで保存します。順不同の受領、重複排除、CRC32エラー、SHA-256不一致、同時復元、元ファイルとのバイト一致、ダウンロードのHTTPメソッド、削除済みIDの再投稿拒否を検証します。統合テストはループバックの空きポートとOSの一時ディレクトリを使います。

## コンテナの確認

[ローカル構成](container.md)を起動し、テスト用セッションを受信途中の状態と復元済みの状態で1件ずつ用意します。次のコマンドで受信コンテナを再起動し、`/files` を更新すると両方のセッションが消えます。

```sh
docker compose restart receiver
```

## iPhone実機の確認

HTTPSの受信先をiPhone Safariで開き、次を確認します。

1. 背面カメラで連続読み取りができる。
2. 1枚飛ばすと未取得の番号に表示され、送信画面で戻ると読み取れる。
3. Safariのページを開き直し、同じセッションのQRを読むと保存済み分が表示される。
4. 全枚数で自動復元され、一覧のファイル名とダウンロードした内容が一致する。
