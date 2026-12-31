// 検査そのものが働くかを、悪い例とよい例で確かめる
import { readFileSync } from "node:fs"
import { detect, options } from "./detect.mjs"

const rules = ["左の色線", "光とグラデーション", "緑の点", "同じことの説明", "見出しの上の小ラベル", "スクロールバー", "行の押せる範囲", "ボタンの文言", "文言", "絵文字", "記号", "数字", "バッジ", "重なった面", "文字の大きさ", "アイコン", "操作の形"]

/** 不適合の件数を返す */
export async function selfTest({ browser, log = console.log }) {
  let failures = 0
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  const read = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8")
  await page.setContent(read("slop-bad.html"))
  const hit = new Set((await page.evaluate(detect, options)).found.map((f) => f.rule))
  for (const r of rules) if (!hit.has(r)) { failures++; log(`NG  見つけられない: ${r}`) }
  await page.setContent(read("slop-good.html"))
  const good = await page.evaluate(detect, options)
  for (const f of good.found) { failures++; log(`NG  誤って指摘: ${f.rule}  ${f.where}  ${f.message}`) }
  if (good.originals.length !== 1) { failures++; log("NG  data-ui-original が働いていない") }
  log(failures ? `\n${failures}件の不適合` : `検査の確認: ${rules.length}項目すべてを見つけ、よい例は指摘しない`)
  await page.close()
  return failures
}
