// テストと配布の確認で、審査役の代わりに結果を作る。採点の中身は見ない
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { CRITERIA, RESULT_SCHEMA_ID } from "../audit/src/review/rubric.mjs"

/** dir の資料を読んで結果を作る。low に基準の id を渡すと、3点にして指摘を付ける */
export function answer(dir, { low, previous = [], session = "reviewer-session-0001" } = {}) {
  const json = (name) => JSON.parse(readFileSync(join(dir, ".business-ui-review", name), "utf8"))
  const manifest = json("manifest.json")
  const texts = Object.fromEntries(manifest.captures.map((c) => [c.id, json(c.text)]))
  const screens = [...new Set(manifest.captures.map((c) => c.screen))]
  const first = (screen) => manifest.captures.find((c) => c.screen === screen).id
  const quote = (id) => texts[id].find((t) => t.kind === "本文").text
  const { checks } = json("context.json")
  return {
    schema: RESULT_SCHEMA_ID,
    digest: manifest.digest,
    reviewer: { name: "テストの審査役", session, independent: true },
    captures: manifest.captures.map((c) => ({ id: c.id, observation: `${c.id} の画像で見出しと文が読める` })),
    screens: screens.map((id) => ({ id, criteria: Object.fromEntries(CRITERIA.map((c) => [c.id, { score: c.id === low ? 3 : 4, reason: `${id} の${c.name}を画像と文言で確かめた`, evidence: [{ capture: first(id), quote: quote(first(id)) }] }])) })),
    findings: low ? screens.map((id) => ({ id: `F-${id}`, screen: id, criterion: low, severity: "major", capture: first(id), problem: "数量の単位が何の数か、読み取れず迷う", fix: "見出しを「出荷する数量」にして単位をそろえる" })) : [],
    checks: checks.map((c) => ({ id: c.id, verdict: "ok", alternative: `${c.id} を開いて使う形にする代わりの案`, note: `${c.id} は今の形で困らないと確かめた` })),
    previous,
  }
}
