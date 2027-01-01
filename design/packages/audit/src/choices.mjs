// 保存した操作の案（business-ui.choices.json）が、後で使い回せる形かを調べる。
// テーマと案の名前は @yumd/business-ui-init が持つので、ここでは形だけを見る。名前は `business-ui choices --check` が調べる
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

export const CHOICES_FILE = "business-ui.choices.json"

const MODES = ["smart", "ask", "auto"], ANIMATIONS = ["standard", "reduced", "none"]
const KEYS = ["variant", "by", "reason", "animation", "provisional", "screen", "decidedAt"]
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v)

/** fail(場所, 内容) を呼ぶ。返り値は仮決めの件数。ファイルがなければ何もしない。形の条件は、@yumd/business-ui-init の読み込みと同じにする */
export function checkChoices(root, { fail }) {
  const file = join(root, CHOICES_FILE)
  if (!existsSync(file)) return 0
  const bad = (message) => fail(CHOICES_FILE, message)
  let data
  try { data = JSON.parse(readFileSync(file, "utf8")) } catch (e) { bad(`選択の記録を読めない: ${e.message}`); return 0 }
  if (!isObject(data) || data.version !== 1 || !isObject(data.choices)) {
    bad("選択の記録は { version: 1, mode, animation, choices } の形")
    return 0
  }
  for (const key of Object.keys(data)) if (!["version", "mode", "animation", "choices"].includes(key)) bad(`知らない項目: ${key}`)
  if (!MODES.includes(data.mode)) bad(`mode は ${MODES.join("、")} のどれか`)
  if (!ANIMATIONS.includes(data.animation)) bad(`animation は ${ANIMATIONS.join("、")} のどれか`)
  let provisional = 0
  for (const [topic, choice] of Object.entries(data.choices)) {
    if (!isObject(choice)) { bad(`${topic}: オブジェクトにする`); continue }
    for (const key of Object.keys(choice)) if (!KEYS.includes(key)) bad(`${topic}: 知らない項目 ${key}`)
    if (typeof choice.variant !== "string" || !choice.variant || !["user", "ai"].includes(choice.by)) bad(`${topic}: variant と by（user か ai）が要る`)
    if (choice.by === "ai" && !String(choice.reason ?? "").trim()) bad(`${topic}: AIが選んだ理由（reason）がない`)
    if (choice.provisional !== undefined && (choice.provisional !== true || choice.by !== "ai")) bad(`${topic}: provisional は、AIの仮決めの true だけ`)
    if (choice.animation !== undefined && !ANIMATIONS.includes(choice.animation)) bad(`${topic}: animation は ${ANIMATIONS.join("、")} のどれか`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(choice.decidedAt ?? "")) bad(`${topic}: decidedAt は YYYY-MM-DD`)
    if (choice.provisional === true) provisional++
  }
  return provisional
}
