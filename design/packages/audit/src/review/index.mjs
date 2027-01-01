// 独立レビューの流れ。prepare（資料を作る）→ 別のAIが審査 → record（検証して記録）→ gate（記録が今の画面のものか確かめる）
// このファイルは、設定した手元の画面を開くほかに通信しない
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { launch } from "../launch.mjs"
import { captureScreens } from "./capture.mjs"
import { buildContext, partsUsed, purposes } from "./context.mjs"
import { remaining, session, signatureOk, signResult, trustedKey, validateResult } from "./result.mjs"
import { CRITERIA, PROMPT, resultSchema, rubric, template } from "./rubric.mjs"
import { buildSubject, canonical, configHash, differences, digestOf, fileName, isLocal, isOutside, pretty, RECORD_FILE, reviewPages, reviewSettings, rubricHashes, sha, sourceHashes, textFile, WORK_DIR } from "./subject.mjs"

export { MODES, RECORD_FILE, reviewSettings, WORK_DIR } from "./subject.mjs"

const MATERIALS = "business-ui.review-materials/2", RECORD = "business-ui.review-record/2"
/** 5基準の版の記録。合格は使わず、未解決の指摘と実装した会話のIDだけを引き継ぐ */
const OLD_RECORD = "business-ui.review-record/1"
/** この回数で合格しなければ、利用者の判断を仰ぐように知らせる */
const ROUNDS = 2
/** 記録に残す、実装した会話のIDの数。合格した後の回も残すのは、前に作った会話に審査させないため */
const AUTHORS = 50
/** AIの道具が会話のIDを置く環境変数 */
const SESSIONS = ["BUSINESS_UI_AUTHOR_SESSION", "CLAUDE_CODE_SESSION_ID", "CODEX_THREAD_ID"]

const readJson = (path, what) => {
  try { return JSON.parse(readFileSync(path, "utf8")) } catch (e) { throw new Error(`${what}を読めない: ${e.message.split("\n")[0]}`) }
}
const write = (path, content) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(`${path}.business-ui-tmp`, content)
  renameSync(`${path}.business-ui-tmp`, path)
}
const loadRecord = (root) => {
  const file = join(root, RECORD_FILE)
  if (!existsSync(file)) return null
  const record = readJson(file, `審査の記録（${RECORD_FILE}）`)
  if (![RECORD, OLD_RECORD].includes(record?.schema) || !record.subject || !record.result || !Array.isArray(record.open)) throw new Error(`審査の記録（${RECORD_FILE}）の形が違う。git で戻すか、消して審査し直す`)
  return record
}
/** 記録した後の書き換え。指摘の一覧だけを消して、次の審査に渡らないようにするのも見つける */
const altered = (record) => {
  const same = (a, b) => canonical(a) === canonical(b)
  try {
    const ids = (items) => items.map(({ id }) => id).sort()
    const complete = Array.isArray(record.required) && Array.isArray(record.result.previous)
      && same(ids(record.required), ids(record.result.previous))
    if (complete && sha(canonical(record.result)) === record.resultSha && same(record.open, remaining(record.result, { round: record.round, before: record.required })) && record.passed === !record.open.length) return null
  } catch { /* 形が壊れているのも、書き換え */ }
  return `改変: ${RECORD_FILE} が、記録した後に書き換わっている。git で戻す`
}
/** 前の記録を引き継ぐときは、書き換わっていないものだけを使う */
const trustedRecord = (root) => {
  const record = loadRecord(root)
  if (record && altered(record)) throw new Error(altered(record))
  return record
}
/** 過去に実装した会話と、今回の会話。今回を後ろに置き、多すぎるときは古いものから捨てる */
const allAuthors = (last, manifest) => [...new Set([...(last?.authorSessions ?? []).filter((s) => !manifest.authorSessions.includes(s)), ...manifest.authorSessions])]
/** 前の回の引用は引き継がない。後から mask に足した所の文言が、次の資料と記録に残らないようにする */
const carried = (record) => (record?.open ?? []).map(({ quote: _quote, ...finding }) => finding)
/** 次の審査に渡す、前回の指摘 */
const previousOf = (record) => pretty({ digest: record?.digest ?? null, findings: carried(record) })

const shoot = async (given) => {
  const { root, config, settings, pages } = given
  // 文書の引用の誤りは、画面を撮る前に知らせる
  const purpose = purposes(root, settings, pages)
  const browser = await launch()
  try {
    const captures = await captureScreens({ browser, pages, states: config.screen?.states, ...settings, allowed: (url) => isLocal(url, settings.allowHosts) })
    const parts = partsUsed(root, sourceHashes(root, config, settings))
    return { captures, context: buildContext({ captures, purposes: purpose, parts }), browser: browser.version() }
  } finally { await browser.close() }
}

/** verify の最初に、画面を開く前に分かる誤りで止める。外の画面を調べた後で断らないため。off では何もしない */
export function preflight({ root, config, env = process.env }) {
  const settings = reviewSettings(config, env)
  if (settings.mode === "off") return {}
  reviewPages(config, settings)
  if (settings.mode === "strict") trustedKey(root, env)
  return { allowed: (url) => isLocal(url, settings.allowHosts) }
}

/** 共通の下準備。off では、審査の命令を使わせない */
function begin({ root, config, configFile, env = process.env }) {
  const settings = reviewSettings(config, env)
  if (settings.mode === "off") throw new Error("review.mode が off。審査するときは agent か strict にする")
  return { root, config, configFile, env, settings, pages: reviewPages(config, settings) }
}

const WARNINGS = [["メールアドレス", /[\w.+-]+@[\w-]+\.[\w.-]+/], ["鍵やトークンらしい文字列", /(?:sk-|ghp_|AKIA|Bearer\s)[\w-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY/], ["電話番号らしい数字", /(?<![\d-])0\d{1,4}-\d{2,4}-\d{4}(?![\d-])/]]

/** 資料を .business-ui-review/ に作り直す。撮れない画面があれば、前の資料を残して失敗する */
export async function prepare(options) {
  const context = begin(options), { root, env, settings } = context, log = options.log ?? console.log
  // 指定した ID があっても、道具が置いた ID は残す。どちらで審査しても、実装した側とわかるようにする
  const sessions = [...new Set([options.authorSession, ...SESSIONS.map((n) => env[n])].map((s) => String(s ?? "").trim()).filter(Boolean))]
  if (settings.mode === "agent" && !sessions.length) throw new Error("実装した側の会話のIDがない。--author-session <ID> か環境変数 BUSINESS_UI_AUTHOR_SESSION で指定する")

  const dir = join(root, WORK_DIR)
  const found = lstatSync(dir, { throwIfNoEntry: false })
  // 自分で作ったもの以外は消さない
  if (found && !(found.isDirectory() && (existsSync(join(dir, "manifest.json")) || !readdirSync(dir).length))) throw new Error(`${WORK_DIR} に、審査の資料ではないものがある。移してから実行する`)

  const last = trustedRecord(root)
  const before = sourceHashes(root, context.config, settings)
  const shot = await shoot(context)
  const { captures, browser } = shot
  const subject = buildSubject({ ...context, captures, context: shot.context })
  if (canonical(before) !== canonical(subject.sources)) throw new Error("撮影中にソースが変わった。変更を終えてから実行する")
  const digest = digestOf(subject)

  const tmp = `${dir}.tmp`
  rmSync(tmp, { recursive: true, force: true })
  mkdirSync(tmp)
  // 画面の画像と文言を、コミットに混ぜない
  writeFileSync(join(tmp, ".gitignore"), "*\n")
  const files = {}
  const put = (name, content) => { mkdirSync(dirname(join(tmp, name)), { recursive: true }); writeFileSync(join(tmp, name), content); files[name] = sha(content) }
  put("PROMPT.md", PROMPT)
  put("criteria.json", pretty(rubric()))
  put("result.schema.json", pretty(resultSchema()))
  put("previous.json", previousOf(last))
  put("context.json", pretty(shot.context))
  const list = captures.map((c) => {
    const base = `captures/${c.screen}/${fileName(c.name)}`
    const structure = `structure/${c.screen}/${fileName(c.name)}.json`
    put(`${base}.png`, c.image)
    put(`${base}.json`, textFile(c.texts))
    put(structure, pretty(c.structure))
    return { id: c.id, screen: c.screen, name: c.name, image: `${base}.png`, text: `${base}.json`, structure }
  })
  writeFileSync(join(tmp, "result.template.json"), pretty(template({ digest, captures: list, previous: last?.open ?? [], checks: shot.context.checks })))
  writeFileSync(join(tmp, "manifest.json"), pretty({ schema: MATERIALS, digest, subject, files, captures: list, clock: { now: settings.now, locale: settings.locale, timezone: settings.timezone }, masked: settings.mask, authorSessions: sessions, browser, preparedAt: new Date().toISOString() }))
  rmSync(dir, { recursive: true, force: true })
  renameSync(tmp, dir)

  log(`審査の資料を作った: ${WORK_DIR}/（画面${context.pages.length}、撮影${captures.length}）`)
  for (const [what, pattern] of WARNINGS) {
    // 入力した値は資料の文字にないが、画像には写る
    const where = captures.filter((c) => [...c.texts.map((t) => t.text), ...c.values].some((t) => pattern.test(t))).map((c) => c.id)
    // 画面の目的の引用は、画面の外の文書から来る
    if (shot.context.screens.some((s) => [s.purpose, s.task].some((v) => pattern.test(v?.quote ?? "")))) where.push("context.json の引用")
    if (where.length) log(`注意  ${what}が画面にある: ${where.slice(0, 3).join("、")}。架空のデータか確かめ、伏せる所は review.mask に書く`)
  }
  if (shot.context.checks.length) log(`確認候補 ${shot.context.checks.length}件を context.json に入れた（不適合ではなく、審査役が確かめる）`)
  if (last?.schema === OLD_RECORD) log(`前の記録は5基準の版。合格は引き継がず、8基準で審査し直す（未解決の指摘は引き継ぐ）`)
  if (last?.open.length) log(`前回の指摘 ${last.open.length}件を previous.json に入れた`)
  log(`
次にすること
1. この画面を実装していない別の会話か別のAIに、「${WORK_DIR}/PROMPT.md に従って審査して」と頼む。作った側の説明や意図は渡さない
2. 審査役が ${WORK_DIR}/result.json を書いたら、記録する（audit:review:record）
3. 不合格なら直して、資料を作り直す。合格したら audit:verify
資料には画面の画像と文言が入る。外部のAIに渡すときは、渡してよい内容かを先に確かめる`)
  return { digest, captures: list }
}

/** 資料が、この道具が作ったままで、今のソースと記録に合うことを確かめる */
function materials(context) {
  const { root, config, configFile, settings } = context
  const dir = join(root, WORK_DIR)
  if (!existsSync(join(dir, "manifest.json"))) throw new Error("審査の資料がない。audit:review:prepare で作る")
  const manifest = readJson(join(dir, "manifest.json"), "資料の manifest.json ")
  if (manifest?.schema !== MATERIALS) throw new Error("資料の manifest.json の形が違う。作り直す")
  const errors = integrity(dir, manifest)
  if (manifest.files["context.json"] !== manifest.subject.context) errors.push("改変: context.json が、撮影の一覧と違う")
  const expected = { "PROMPT.md": PROMPT, "criteria.json": pretty(rubric()), "result.schema.json": pretty(resultSchema()) }
  for (const [name, content] of Object.entries(expected)) if (manifest.files[name] !== sha(content)) errors.push(`改変: ${name} が、この版の指示や基準と違う`)
  if (manifest.files["previous.json"] !== sha(previousOf(loadRecord(root)))) errors.push("資料の後に審査の記録が変わった")
  const captures = []
  for (const c of manifest.captures) {
    const listed = manifest.subject.captures.find((s) => s.id === c.id)
    if (!listed || listed.screen !== c.screen || listed.image !== manifest.files[c.image] || listed.text !== manifest.files[c.text] || listed.structure !== manifest.files[c.structure]) errors.push(`改変: ${c.id} の画像、文言、構造が、撮影の一覧と違う`)
    else if (!errors.length) captures.push({ ...c, texts: readJson(join(dir, c.text), `${c.text} `) })
  }
  if (manifest.subject.captures.length !== manifest.captures.length) errors.push("改変: 撮影の一覧が足りない")
  if (manifest.digest !== digestOf(manifest.subject)) errors.push("改変: digest が資料の内容と違う")
  const now = { ...manifest.subject, ...rubricHashes(), sources: sourceHashes(root, config, settings), config: configHash(configFile, config, settings) }
  errors.push(...differences(manifest.subject, now).map((d) => `資料が古い: ${d}`))
  // 書き換わっていると分かった資料は読まない
  const checks = errors.length ? [] : readJson(join(dir, "context.json"), "context.json ").checks
  return { manifest, captures, checks, errors }
}

function integrity(dir, manifest) {
  return Object.entries(manifest.files ?? {}).flatMap(([name, hash]) => {
    const path = resolve(dir, name)
    if (isOutside(dir, path)) return [`改変: 資料の外を指している ${name}`]
    if (!existsSync(path)) return [`改変: 資料がない ${name}`]
    return sha(readFileSync(path)) === hash ? [] : [`改変: ${name} が作った後に変わった`]
  })
}

const report = (log, errors) => { for (const e of errors) log(`NG  ${e}`) }
const show = (log, result, left) => {
  for (const screen of result.screens) log(`  ${screen.id}  ${CRITERIA.map((c) => `${c.name}${screen.criteria[c.id].score}`).join(" ")}`)
  for (const f of left) log(`NG  ${f.id}  ${f.screen}  ${f.problem}\n      直し方: ${f.fix}`)
  for (const f of result.findings.filter((f) => f.severity === "minor")) log(`  次に直すこと: ${f.screen}  ${f.problem}`)
}

/** 結果を検証して記録する。形や根拠の誤りがあれば記録しない。不合格も記録し、次の審査で回答を求める。戻り値は終了コード */
export async function record(options) {
  const context = begin(options), { root, env, settings } = context, log = options.log ?? console.log
  const file = resolve(root, options.file ?? join(WORK_DIR, "result.json"))
  if (!existsSync(file)) throw new Error(`審査の結果がない: ${relative(root, file)}`)
  const given = readJson(file, "審査の結果")
  const signed = given && typeof given === "object" && "signature" in given
  const result = signed ? given.result : given
  const key = settings.mode === "strict" ? trustedKey(root, env) : null
  if (key && !(signed && signatureOk(result, given.signature, key))) { log("NG  strict は、信頼するCIが署名した結果だけを記録する。署名がないか、公開鍵と合わない"); return 1 }

  const { manifest, captures, checks, errors } = materials(context)
  if (errors.length) { report(log, errors); return 1 }
  const last = trustedRecord(root)
  const authorSessions = allAuthors(last, manifest)
  const required = carried(last)
  const unchanged = last?.digest === manifest.digest
  const wrong = validateResult(result, { digest: manifest.digest, captures, required, checks, unchanged, authorSessions, mode: settings.mode })
  if (wrong.length) { report(log, wrong); log(`\n結果を記録していない: ${wrong.length}件の誤り`); return 1 }

  const round = last && !last.passed ? last.round + 1 : 1
  const left = remaining(result, { round, before: required })
  const passed = !left.length
  write(join(root, RECORD_FILE), pretty({
    schema: RECORD, digest: manifest.digest, round, passed, subject: manifest.subject, authorSessions: authorSessions.slice(-AUTHORS),
    required, unchanged, result, resultSha: sha(canonical(result)), ...(signed && { signature: given.signature }), open: left,
    history: [...(last?.history ?? []), { digest: manifest.digest, round, passed, reviewer: result.reviewer.name, session: session(result.reviewer.session) }].slice(-10),
    recordedAt: new Date().toISOString(),
  }))
  show(log, result, left)
  log(passed ? `\n審査: 合格（${round}回目）。audit:verify で確かめる` : `\n審査: 不合格（${round}回目、残り${left.length}件）。直して audit:review:prepare からやり直す`)
  if (!passed && round >= ROUNDS) log(`${round}回続けて合格していない。利用者に画像と指摘を見せ、どうするかを確かめる`)
  return passed ? 0 : 1
}

/** 利用者が用意したアダプターで審査する。命令で指定したときだけ動く。何をどこへ送るかはアダプターが決める */
export async function runAdapter(options) {
  const context = begin(options), { root } = context, log = options.log ?? console.log
  // 記録が書き換わっていたり、鍵がなくて記録できなかったりするときは、アダプターに画像を渡さない
  const last = trustedRecord(root)
  if (context.settings.mode === "strict") trustedKey(root, context.env)
  const { manifest, captures, errors } = materials(context)
  if (errors.length) { report(log, errors); return 1 }
  const adapter = resolve(root, options.adapter)
  if (!existsSync(adapter)) throw new Error(`アダプターがない: ${options.adapter}`)
  const { default: review } = await import(pathToFileURL(adapter).href)
  if (typeof review !== "function") throw new Error("アダプターは、審査の関数を default export する")
  const dir = join(root, WORK_DIR)
  log(`アダプターに資料を渡す: ${options.adapter}（画像${captures.length}枚。外部へ送るかはアダプターしだい）`)
  const result = await review({ dir, prompt: PROMPT, criteria: rubric(), schema: resultSchema(), digest: manifest.digest, captures: captures.map((c) => ({ ...c, image: join(dir, c.image), text: join(dir, c.text), structure: join(dir, c.structure) })), context: readJson(join(dir, "context.json"), "context.json "), previous: carried(last) })
  if (!result || typeof result !== "object") throw new Error("アダプターが結果を返さない")
  write(join(dir, "result.json"), pretty(result))
  return record({ ...options, file: undefined })
}

/** 信頼するCIで使う。結果を調べてから署名し、<結果>.signed.json を書く */
export function signFile(options) {
  // 署名は strict のためのもの。設定が agent でも、strict の条件で調べる
  const context = begin({ ...options, env: { ...(options.env ?? process.env), BUSINESS_UI_REVIEW_MODE: "strict" } }), { root, env, settings } = context, log = options.log ?? console.log
  const file = resolve(root, options.file ?? join(WORK_DIR, "result.json"))
  const key = options.key ? readFileSync(resolve(root, options.key), "utf8") : env.BUSINESS_UI_REVIEW_PRIVATE_KEY
  if (!key) throw new Error("署名の秘密鍵がない。--key <ファイル> か環境変数 BUSINESS_UI_REVIEW_PRIVATE_KEY で指定する")
  const result = readJson(file, "審査の結果")
  const { manifest, captures, checks, errors } = materials(context)
  const last = trustedRecord(root)
  const wrong = errors.length ? errors : validateResult(result, { digest: manifest.digest, captures, checks, required: last?.open ?? [], unchanged: last?.digest === manifest.digest, authorSessions: allAuthors(last, manifest), mode: settings.mode })
  if (wrong.length) { report(log, wrong); return 1 }
  const to = file.replace(/(\.json)?$/, ".signed.json")
  write(to, pretty(signResult(result, key)))
  log(`署名した: ${relative(root, to)}`)
  return 0
}

/** 最終の関門。画面を撮り直し、合格の記録が、今のソース、設定、基準、画面のものかを確かめる。戻り値は終了コード */
export async function gate({ root, config, configFile, env = process.env, log = console.log }) {
  const settings = reviewSettings(config, env)
  if (settings.mode === "off") { log("独立レビュー: off（機械の監査だけ。別のAIは審査していない）"); return 0 }
  const context = { root, config, configFile, env, settings, pages: reviewPages(config, settings) }
  const key = settings.mode === "strict" ? trustedKey(root, env) : null
  const fail = (errors, next = "audit:review:prepare から審査し直す") => { report(log, errors); log(`\n独立レビュー: 不合格。${next}`); return 1 }

  // 手元に資料があれば、審査役に渡したものが書き換わっていないかも見る
  const dir = join(root, WORK_DIR)
  if (existsSync(join(dir, "manifest.json"))) {
    const changed = integrity(dir, readJson(join(dir, "manifest.json"), "資料の manifest.json "))
    if (changed.length) return fail(changed)
  }
  const last = loadRecord(root)
  if (!last) return fail([`審査していない（${RECORD_FILE} がない）`], "audit:review:prepare で資料を作り、別のAIに審査を頼む")
  if (altered(last)) return fail([altered(last)])
  if (last.schema === OLD_RECORD) return fail([`記録は5基準の版。8基準の合格にはならない（未解決の指摘${last.open.length}件は、次の資料に引き継ぐ）`], "audit:review:prepare から、8基準で審査し直す")
  if (key && !signatureOk(last.result, last.signature, key)) return fail(["strict: 記録に、信頼するCIの署名がない"])
  // strict のCIで作った記録には、実装した会話のIDがない。agent の手元でも確かめられるようにする
  const signed = settings.mode === "agent" && "signature" in last
  if (signed && (typeof last.signature !== "string" || !/^[A-Za-z0-9+/]{85}[AQgw]==$/.test(last.signature))) return fail(["記録の署名の形式が正しくない"])
  const fromCi = signed && !last.authorSessions?.length
  const given = !!(env.BUSINESS_UI_REVIEW_PUBLIC_KEY || env.BUSINESS_UI_REVIEW_PUBLIC_KEY_FILE)
  if (signed && given && !signatureOk(last.result, last.signature, trustedKey(root, env))) return fail(["記録の署名が、公開鍵と合わない"])

  const shot = await shoot(context)
  const { captures } = shot
  const subject = buildSubject({ ...context, captures, context: shot.context })
  const changed = differences(last.subject, subject)
  const digest = digestOf(subject)
  if (changed.length || digest !== last.digest) return fail((changed.length ? changed : ["審査の対象が違う"]).map((c) => `記録が古い: ${c}`))

  const wrong = validateResult(last.result, { digest, captures, checks: shot.context.checks, required: last.required ?? [], unchanged: last.unchanged, authorSessions: last.authorSessions ?? [], mode: fromCi ? "strict" : settings.mode })
  if (wrong.length) return fail(wrong.map((w) => `記録: ${w}`))
  const left = remaining(last.result, { round: last.round, before: last.required })
  if (left.length) return fail(left.map((f) => `${f.id}  ${f.screen}  ${f.problem}`), "指摘を直して、審査し直す")
  log(`独立レビュー: 合格（${settings.mode}、審査役 ${last.result.reviewer.name}、撮影${captures.length}）`)
  if (fromCi) log(given ? "CIが署名した記録。署名を確かめた" : "strict のCIで作った記録。署名はここでは確かめていない（確かめるのは strict の verify）")
  else if (settings.mode === "agent") log("審査役が別の会話であることは自己申告。偽れないようにするには strict を使う")
  return 0
}
