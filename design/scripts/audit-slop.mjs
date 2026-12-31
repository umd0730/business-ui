// 実際の画面をブラウザで開き、AIが作ったように見える作りを探す。押す操作は、design/review.config.mjs に書いた「開いた状態」だけ
// 使い方: npm run audit:slop            すべての画面
//         npm run audit:slop -- orders   画面を選ぶ
//         npm run audit:slop -- --self-test   検査そのものが働くかを確かめる
// 意図した表現は、要素に data-ui-original="理由" を付けると適合になる
// 検査の本体は design/packages/audit にある。ここでは、このアプリの画面の開き方だけを決める
import { auditScreens, selfTest, summarizeScreens } from "../packages/audit/src/index.mjs"
import { config, launch, screens, serve } from "./browser.mjs"

const browser = await launch()
let failures = 0

if (process.argv.includes("--self-test")) {
  failures = await selfTest({ browser })
} else {
  const { url, close } = await serve()
  const { states = {} } = await config()
  const picked = process.argv.slice(2).filter((a) => !a.startsWith("-"))
  const pages = picked.length ? picked : screens().map((s) => s.id)
  if (!pages.length) { console.log("NG  src/main.tsx に画面の登録が見つからない"); console.log("\n1件の不適合"); failures++ }
  else {
    const result = await auditScreens({ browser, states, pages: pages.map((id) => ({ id, url: `${url}#${id}` })) })
    failures = result.failures
    summarizeScreens({ count: pages.length, ...result })
  }
  await close()
}
await browser.close()
process.exit(failures ? 1 : 0)
