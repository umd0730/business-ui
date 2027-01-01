# 部品の検索と配布

検索は手元で完結する。検索結果には使い方のコード例が入る。アプリで実行するライブラリ本体は、採用後に取得する。

```mermaid
flowchart TD
 A["人・AI → business-ui search / batch"] --> S["init 内の MiniSearch"]
 B["components.json + oss.json + parts.json"] --> I["catalog/index 事前生成索引"]
 C["external.json 外部参考"] --> I
 I --> S
 S --> D["results 推奨 / alternates 補欠"]
 S --> E["references 外部参考"]
 D --> F["条件・導入コマンド・コード例・資料"]
 F --> G["採用した部品だけアプリへ"]
 G --> H["自作部品 @business-ui/react 等"]
 G --> J["外部 OSS を npm から取得"]
 E --> K["上流で利用条件を確認"]
```

## 「並び替え」を検索すると

リポジトリ直下で実行する。

```sh
node design/packages/init/bin/business-ui.mjs search 並び替え --json
```

先頭の motion-reorder は conditional（条件付き）。install に npm install motion@^15、example に import { Reorder } from "motion/react" から始める実装例が行配列で入る。example.join("\n") でコードに戻せる。例だけではキーボード操作を満たさない。担当者の並べ替えには上下ボタンを用意する。検索だけでインストールやファイル変更は起きない。

| 役割 | 正本と処理 |
|---|---|
| 部品・利用条件・例 | [components.json](packages/init/catalog/components.json) と [oss.json](packages/init/catalog/oss.json)、[parts.json](packages/init/catalog/parts.json) を [CLI](packages/init/bin/business-ui.mjs) が結合 |
| 外部参考 | [external.json](packages/init/catalog/external.json) は参考枠。[external-inventory.json](packages/init/catalog/external-inventory.json) は調査記録 |
| 検索 | [search-core.mjs](packages/init/bin/search-core.mjs) が日英の名前、用途、別名等を索引化。索引が合わなければ実行時に再生成。変更後は npm run build:index |
| 絞り込み・比較 | 部品の `tier` で通常、演出のみ、全件を切り替える。[facets.json](packages/init/catalog/facets.json) はデザイン属性、[families.json](packages/init/catalog/families.json) は系統、[intents.json](packages/init/catalog/intents.json) は用途と紹介の優先候補 |
| 選択 | [topics.json](packages/init/catalog/topics.json) の8テーマ24案を preview で比較。[samples.json](packages/init/catalog/samples.json) はリンク。選択は利用側の business-ui.choices.json |
| 配布後 | node_modules/@business-ui/init/catalog/ に同梱。利用側が init を更新すると検索データも更新される。既存アプリに写した例は自動更新されない |

## 公開まで

1. 現行は [README](../README.md) の手順で npm run pack:packages を実行。5個の tgz を同じ版でまとめ、チェックサム付きで GitHub Releases に載せる方法が最小変更。init は --from で手元の tgz を使う。外部依存の取得には別途 npm が必要。
2. npm 公開時はスコープの所有権と各パッケージ名を確認する。変更する場合は import、生成テンプレート、検証も合わせる。全5件の private 設定を見直し、公開範囲を public に指定する。導入処理に公開済みの固定版を取得する経路を追加し、--from も残す。空のアプリで検証後に init を最後に公開する。
3. [MIT本文](../LICENSE) と [第三者表示](THIRD_PARTY_NOTICES.md) を維持し、[ライセンスの検査](LICENSE_POLICY.md)を通す。検索対象を一律 MIT として再配布しない。UI Moments は対象を独自部品のリンクに限定する。アプリ配布時は実際のバンドルとフォントを照合し、必要なライセンス全文・著作権表示・NOTICE を含める。
