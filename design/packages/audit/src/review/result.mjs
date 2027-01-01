// 審査の結果を厳しく調べる。形、漏れ、根拠の実在、点と指摘の食い違い、前回の指摘への回答
import { createPublicKey, createPrivateKey, sign, verify } from "node:crypto"
import { readFileSync, realpathSync } from "node:fs"
import { resolve } from "node:path"
import { CRITERIA, NOTE_LENGTH, PASS, RESULT_SCHEMA_ID, SEVERITIES, STATUSES, VERDICTS } from "./rubric.mjs"
import { canonical, isOutside } from "./subject.mjs"

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v)
const squeeze = (s) => String(s).replace(/\s+/g, " ").trim()
/** 引用は、要素の区切りで入る空白を問わずに照らし合わせる */
const bare = (s) => String(s).replace(/\s+/g, "")
export const session = (s) => String(s ?? "").trim().toLowerCase()

/**
 * captures は [{ id, screen, texts }]、required は回答が必要な前回の指摘、checks は回答が必要な確認候補、
 * unchanged は前回の記録と審査の対象が同じこと。誤りの一覧を返す
 */
export function validateResult(result, { digest, captures, required = [], checks = [], unchanged = false, authorSessions = [], mode }) {
  const errors = []
  const bad = (m) => errors.push(m)
  const keys = (value, allowed, at) => {
    if (!isObject(value)) { bad(`${at}: オブジェクトにする`); return false }
    for (const k of Object.keys(value)) if (!allowed.includes(k)) bad(`${at}: 知らない項目 ${k}`)
    return true
  }
  const array = (value, at) => { if (Array.isArray(value)) return value; bad(`${at}: 一覧にする`); return [] }
  const word = (value, at) => { if (typeof value === "string" && value.trim()) return value.trim(); bad(`${at}: 書いていない`); return "" }
  const notes = new Set()
  /** 中身を見て書いたことがわかる長さで、使い回していないこと */
  const note = (value, at, unique = true) => {
    const t = typeof value === "string" ? squeeze(value) : ""
    if (t.length < NOTE_LENGTH) return bad(`${at}: ${NOTE_LENGTH}文字以上で、何を見てそう判断したかを書く`)
    if (unique && notes.has(t)) return bad(`${at}: ほかと同じ文になっている`)
    notes.add(t)
  }

  if (!keys(result, ["schema", "digest", "reviewer", "captures", "screens", "findings", "checks", "previous"], "結果")) return errors
  if (result.schema !== RESULT_SCHEMA_ID) bad(`schema は ${RESULT_SCHEMA_ID}`)
  if (result.digest !== digest) bad("digest が、今の審査の対象と違う。別の資料の結果か、資料の後に画面が変わった")
  if (keys(result.reviewer, ["name", "session", "independent"], "reviewer")) {
    word(result.reviewer.name, "reviewer.name")
    const id = session(result.reviewer.session)
    if (id.length < 8) bad("reviewer.session: 審査した会話や実行のID（8文字以上）を書く")
    if (result.reviewer.independent !== true) bad("reviewer.independent: 実装していない審査役の結果だけを記録できる")
    if (mode === "agent" && !authorSessions.length) bad("実装した側の会話のIDがない。資料を作り直す")
    if (authorSessions.map(session).includes(id)) bad("reviewer.session: 実装した側の会話と同じ。別の会話か別のAIで審査する")
  }

  const screens = new Map()
  for (const c of captures) (screens.get(c.screen) ?? screens.set(c.screen, new Map()).get(c.screen)).set(c.id, bare(c.texts.map((t) => t.text).join(" ")))
  const quoted = (screen, capture, quote) => typeof quote === "string" && bare(quote) && screens.get(screen)?.get(capture)?.includes(bare(quote))

  const looked = new Set()
  for (const [i, c] of array(result.captures, "captures").entries()) {
    if (!keys(c, ["id", "observation"], `captures[${i}]`)) continue
    if (!captures.some((x) => x.id === c.id)) bad(`captures: 資料にない撮影 ${c.id}`)
    else if (looked.has(c.id)) bad(`captures: ${c.id} が2回ある`)
    looked.add(c.id)
    note(c.observation, `captures ${c.id}`)
  }
  for (const c of captures) if (!looked.has(c.id)) bad(`captures: ${c.id} を見た記録がない`)

  const scores = new Map(), judged = new Set()
  for (const [i, s] of array(result.screens, "screens").entries()) {
    if (!keys(s, ["id", "criteria"], `screens[${i}]`)) continue
    if (!screens.has(s.id)) { bad(`screens: 資料にない画面 ${s.id}`); continue }
    if (judged.has(s.id)) bad(`screens: ${s.id} が2回ある`)
    judged.add(s.id)
    if (!keys(s.criteria, CRITERIA.map((c) => c.id), `${s.id}.criteria`)) continue
    for (const criterion of CRITERIA) {
      const at = `${s.id} の「${criterion.name}」`, value = s.criteria[criterion.id]
      if (value === undefined) { bad(`${at}: 判定がない`); continue }
      if (!keys(value, ["score", "reason", "evidence"], at)) continue
      if (!Number.isInteger(value.score) || value.score < 1 || value.score > 5) bad(`${at}: score は1〜5の整数`)
      else scores.set(`${s.id}\n${criterion.id}`, value.score)
      note(value.reason, `${at}の reason`)
      const evidence = array(value.evidence, `${at}の evidence`)
      if (!evidence.length) bad(`${at}: evidence に、根拠の撮影を書く`)
      for (const e of evidence) {
        if (!keys(e, ["capture", "quote"], `${at}の evidence`)) continue
        if (!screens.get(s.id).has(e.capture)) bad(`${at}: evidence の撮影が、この画面にない ${e.capture}`)
        else if (e.quote !== undefined && !quoted(s.id, e.capture, e.quote)) bad(`${at}: quote が ${e.capture} の文言にない: ${e.quote}`)
      }
      if (criterion.quote && [...screens.get(s.id).values()].some(Boolean) && !evidence.some((e) => e?.quote !== undefined)) bad(`${at}: evidence の quote に、画面の文言を写す`)
    }
  }
  for (const id of screens.keys()) if (!judged.has(id)) bad(`screens: ${id} を採点していない`)

  const verdicts = new Map()
  for (const [i, c] of array(result.checks, "checks").entries()) {
    if (!keys(c, ["id", "verdict", "alternative", "note"], `checks[${i}]`)) continue
    if (!checks.some((x) => x.id === c.id)) { bad(`checks: 資料にない確認候補 ${c.id}`); continue }
    if (verdicts.has(c.id)) bad(`checks: ${c.id} が2回ある`)
    verdicts.set(c.id, c.verdict)
    if (!VERDICTS.includes(c.verdict)) bad(`checks ${c.id}: verdict は ${VERDICTS.join("、")} のどれか`)
    note(c.alternative, `checks ${c.id} の alternative`, false)
    note(c.note, `checks ${c.id} の note`)
  }
  for (const { id } of checks) if (!verdicts.has(id)) bad(`checks: 確認候補 ${id} に回答がない`)

  const ids = new Set(), majors = new Set(), linked = new Set()
  for (const [i, f] of array(result.findings, "findings").entries()) {
    const at = `findings[${i}]`
    if (!keys(f, ["id", "screen", "criterion", "severity", "capture", "quote", "check", "problem", "fix"], at)) continue
    const id = word(f.id, `${at}.id`)
    if (ids.has(id)) bad(`${at}: id が重なる ${id}`)
    ids.add(id)
    if (!screens.has(f.screen)) bad(`${at}: 資料にない画面 ${f.screen}`)
    else if (!screens.get(f.screen).has(f.capture)) bad(`${at}: capture が、この画面の撮影にない`)
    else if (f.quote !== undefined && !quoted(f.screen, f.capture, f.quote)) bad(`${at}: quote が ${f.capture} の文言にない: ${f.quote}`)
    if (!CRITERIA.some((c) => c.id === f.criterion)) bad(`${at}: criterion は ${CRITERIA.map((c) => c.id).join("、")} のどれか`)
    if (!SEVERITIES.includes(f.severity)) bad(`${at}: severity は major か minor`)
    if (f.check !== undefined) {
      const candidate = checks.find((c) => c.id === f.check)
      if (!candidate) bad(`${at}: check が確認候補にない ${f.check}`)
      else if (candidate.screen !== f.screen) bad(`${at}: check ${f.check} は、別の画面の確認候補`)
      else if (verdicts.get(f.check) !== "problem") bad(`${at}: check ${f.check} の verdict が problem でない`)
      else linked.add(f.check)
    }
    note(f.problem, `${at}.problem`, false)
    note(f.fix, `${at}.fix`, false)
    if (f.severity === "major") majors.add(`${f.screen}\n${f.criterion}`)
  }
  const answered = new Set()
  for (const [i, p] of array(result.previous, "previous").entries()) {
    if (!keys(p, ["id", "status", "note"], `previous[${i}]`)) continue
    const before = required.find((f) => f.id === p.id)
    if (!before) bad(`previous: 前回の指摘にない id ${p.id}`)
    else if (answered.has(p.id)) bad(`previous: ${p.id} が2回ある`)
    // 直っていない指摘は、書き直さなくても、その画面と基準の major として数え、確認候補の指摘にもする
    else if (p.status === "open") {
      majors.add(`${before.screen}\n${before.criterion}`)
      if (verdicts.has(before.check)) {
        if (verdicts.get(before.check) !== "problem") bad(`checks ${before.check}: 前回の指摘 ${p.id} が open なので、verdict は problem（指摘が誤りなら withdrawn、直ったなら fixed）`)
        linked.add(before.check)
      }
    }
    answered.add(p.id)
    if (!STATUSES.includes(p.status)) bad(`previous ${p.id}: status は ${STATUSES.join("、")} のどれか`)
    if (p.status === "fixed" && unchanged) bad(`previous ${p.id}: 前回から何も変わっていないので fixed にできない`)
    note(p.note, `previous ${p.id} の note`, false)
  }
  for (const { id } of required) if (!answered.has(id)) bad(`previous: 前回の指摘 ${id} に回答がない`)
  for (const [id, verdict] of verdicts) if (verdict === "problem" && !linked.has(id)) bad(`checks ${id}: problem にした候補は、findings の check にその id を書くか、同じ check の前回の指摘を open にする`)
  for (const [key, score] of scores) {
    const [screen, criterion] = key.split("\n"), name = CRITERIA.find((c) => c.id === criterion).name
    if (score < PASS && !majors.has(key)) bad(`${screen} の「${name}」: ${score}点の理由になる major の指摘がない（直っていない前回の指摘は previous を open にする）`)
    if (score >= PASS && majors.has(key)) bad(`${screen} の「${name}」: major の指摘があるのに${score}点`)
  }
  return errors
}

/** 残った指摘。空なら合格。次の審査では、この一覧への回答が要る */
export function remaining(result, { round, before = [] }) {
  const open = before.filter((f) => result.previous.some((p) => p.id === f.id && p.status === "open"))
  const major = result.findings.filter((f) => f.severity === "major").map((f) => ({ ...f, id: `r${round}-${f.id}` }))
  return [...open, ...major]
}

/* ---------- strict の署名 ---------- */
const pem = (value) => value.replaceAll("\\n", "\n")
const ed25519 = (key) => { if (key.asymmetricKeyType !== "ed25519") throw new Error("署名の鍵は Ed25519"); return key }

export const signResult = (result, privatePem) => ({ algorithm: "ed25519", result, signature: sign(null, Buffer.from(canonical(result)), ed25519(createPrivateKey(pem(privatePem)))).toString("base64") })

/** 公開鍵は、作業した側が差し替えられないように、プロジェクトの外からだけ受け取る */
export function trustedKey(root, env = process.env) {
  let text = env.BUSINESS_UI_REVIEW_PUBLIC_KEY
  if (!text && env.BUSINESS_UI_REVIEW_PUBLIC_KEY_FILE) {
    const given = resolve(root, env.BUSINESS_UI_REVIEW_PUBLIC_KEY_FILE), file = realpathSync(given)
    // 指定した場所と、リンクをたどった先の両方が外にあること。中のリンクは、作業した側が差し替えられる
    if (!isOutside(root, given) || !isOutside(realpathSync(root), file)) throw new Error("BUSINESS_UI_REVIEW_PUBLIC_KEY_FILE は、プロジェクトの外に置く")
    text = readFileSync(file, "utf8")
  }
  if (!text) throw new Error("strict は、信頼するCIの公開鍵が要る。CIの環境変数 BUSINESS_UI_REVIEW_PUBLIC_KEY か BUSINESS_UI_REVIEW_PUBLIC_KEY_FILE に設定する")
  return ed25519(createPublicKey(pem(text)))
}

export const signatureOk = (result, signature, key) => typeof signature === "string" && verify(null, Buffer.from(canonical(result)), key, Buffer.from(signature, "base64"))
