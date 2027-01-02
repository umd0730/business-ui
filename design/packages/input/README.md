# @yumd/business-ui-input

日本語の入力と、Excelとのやり取りを受ける関数。依存はなく、React がないプロジェクトでも使える。

```bash
npm install --save-exact @yumd/business-ui-input@0.2.0
```

| 名前 | 内容 |
|---|---|
| `isComposing` | 日本語の変換中かどうか。React と DOM のキーイベントを受け取る |
| `toHalfWidth`、`matches` | 全角と半角を区別せずに扱う、探す |
| `parseNumber`、`parseDate`、`parseTime` | 「１，２００」「3/5」「930」を読む |
| `toTsv`、`fromTsv` | Excelに貼り付ける、貼り付けを読む |

```ts
import { isComposing, parseNumber } from "@yumd/business-ui-input"

input.addEventListener("keydown", (e) => {
  if (isComposing(e)) return
  if (e.key === "Enter") submit(parseNumber(input.value))
})
```

コードは [business-ui](https://github.com/umd0730/business-ui) の `design/ui/lib/input.ts` からビルドする。
