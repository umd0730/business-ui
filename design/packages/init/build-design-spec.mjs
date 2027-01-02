// デザイン仕様を正本（design/ui/styles）から作り、catalog/design-spec.json と guide/DESIGN_SPEC.md に置く。
// 中身は tokens の design-spec.json と同じ。npm pack と build:packages が実行する
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { designSpecJson } from "../tokens/build.mjs"
import { designDocument } from "./bin/design.mjs"

/** 置き場所ごとの内容 */
export function outputs() {
  const json = designSpecJson()
  return { "catalog/design-spec.json": json, "guide/DESIGN_SPEC.md": designDocument(JSON.parse(json)) }
}

/** 内容が変わったファイルだけを書く */
export function build() {
  for (const [file, content] of Object.entries(outputs())) {
    const path = new URL(`./${file}`, import.meta.url)
    if (!existsSync(path) || readFileSync(path, "utf8") !== content) writeFileSync(path, content)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) build()
