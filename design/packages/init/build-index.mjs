// 検索の索引を先に作り、catalog/index に置く。単発の検索は、分かち書きをせずに読み込める。
// 部品のカタログや search-core.mjs を直したら、作り直す（npm run build:index）。
// npm pack と build:packages は --if-stale で、内容が変わった索引だけを作る。Node の ICU の版が違うだけでは書き換えない
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { load } from "./bin/business-ui.mjs"
import { baseOf, buildIndex, indexFile, serialize } from "./bin/search-core.mjs"

/** 名前ごとの索引の内容。local は design/ui を持つプロジェクトで、部品の依存が違う */
export function indexes() {
  return [false, true].flatMap((local) => {
    const { records, externals } = load({ local })
    return [records, externals].flatMap((list) => {
      const base = baseOf(list), whole = [list.indexName, serialize(list, buildIndex(list))]
      return base.length === list.length ? [whole] : [whole, [`${list.indexName}-base`, serialize(base, buildIndex(base))]]
    })
  })
}

const savedKey = (name) => {
  try { return JSON.parse(readFileSync(indexFile(name), "utf8")).key } catch { return undefined }
}

/** ifStale は、ないものと、内容の鍵が違うものだけを書く。環境の違いは、読み込むときのフォールバックに任せる */
export function build({ ifStale = false } = {}) {
  mkdirSync(new URL("./catalog/index/", import.meta.url), { recursive: true })
  for (const [name, content] of indexes()) if (!ifStale || savedKey(name) !== content.key) writeFileSync(indexFile(name), `${JSON.stringify(content)}\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) build({ ifStale: process.argv.includes("--if-stale") })
