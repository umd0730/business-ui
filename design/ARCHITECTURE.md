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
 G --> H["自作部品 @yumd/business-ui-react 等"]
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
| 配布後 | node_modules/@yumd/business-ui-init/catalog/ に同梱。利用側が init を更新すると検索データも更新される。既存アプリに写した例は自動更新されない |

## デザイン仕様の流れ

フォント、色、寸法、動きの値は `design/ui/styles` だけに書く。配る仕様はそこから作るので、値を写し直さない。

```mermaid
flowchart TD
 A["design/ui/styles の tokens.css・globals.css・index.ts"] --> G["tokens/build.mjs の toDesignSpec"]
 M["tokens/design-spec.mjs 用途・設計原則"] --> G
 G --> T["@yumd/business-ui-tokens/design-spec.json"]
 G --> C["init/catalog/design-spec.json"]
 C --> D["init/guide/DESIGN_SPEC.md → アプリの business-ui/DESIGN_SPEC.md"]
 C --> E["business-ui design（--json）"]
 C --> F["business-ui-init --features fonts の版と読み込み"]
 D --> W["AIが値を決めて実装"]
 E --> W
```

分類していないトークンや説明のないアプリの色があると、生成は失敗する。`init` の2ファイルは `npm run build:packages` と `npm pack` で作り直し、正本とのずれは `npm test` が見つける。

## npm への公開

`@yumd` スコープの所有権と5件の公開権限を確認する。全パッケージを同じ版でそろえる。`init` は新しく登録する `@yumd/business-ui-*` の依存に自身と同じ版を指定し、`npm install` でその版を取得する。

公開前に、依存のライセンス、テスト、空のアプリへの導入を確かめる。同じ tgz をドライランと公開に使う。

```bash
npm ci
npm run licenses
npm test
npm run verify:packages
version=0.2.0
release_dir="$(mktemp -d)"
npm run pack:packages -- "$release_dir"
(
  set -e
  for name in audit tokens react input init; do
    npm publish "$release_dir/yumd-business-ui-$name-$version.tgz" --access public --dry-run --offline
  done
)
```

5件ともドライランが通ったら、`audit`、`tokens`、`react`、`input` を先に公開する。4件の固定版を取得できることを確かめてから `init` を公開する。

```bash
(
  set -e
  registry=https://registry.npmjs.org/
  for name in audit tokens react input; do
    npm publish "$release_dir/yumd-business-ui-$name-$version.tgz" --access public --registry "$registry"
  done
  for name in audit tokens react input; do
    test "$(npm view "@yumd/business-ui-$name@$version" version --registry "$registry" --prefer-online)" = "$version"
  done
  npm publish "$release_dir/yumd-business-ui-init-$version.tgz" --access public --registry "$registry"
)
```

途中で止まった場合は、公開された版の `npm view @yumd/business-ui-<パッケージ>@<版> dist.integrity` と、対応する tgz の `npm publish --dry-run --offline --json` に出る `integrity` を照合する。一致した公開済みのものを飛ばして再開する。公開後は [README の npm 導入手順](../README.md#npm公開後に入れる) を空のアプリで確かめる。

GitHub Releases などで tgz をまとめて配る場合は、5件を同じ版でそろえ、チェックサムを添える。`init --from` は手元の tgz を使う。第三者の依存は npm で取得する。

[MIT本文](../LICENSE) と [第三者表示](THIRD_PARTY_NOTICES.md) を維持する。検索対象ごとの利用条件は [ライセンスの方針](LICENSE_POLICY.md) に従う。UI Moments は対象を独自部品のリンクに限定する。アプリ配布時には実際のバンドルとフォントに対応するライセンス全文・著作権表示・NOTICE を含める。
