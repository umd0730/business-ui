// 審査の資料の構造、画面の目的、確認候補、旧版の記録からの移行。紹介、一覧、常設の入力の3つの画面で確かめる。Chrome か Edge が要る
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, test } from "node:test"
import { fileURLToPath, pathToFileURL } from "node:url"
import { launch } from "../audit/src/launch.mjs"
import { captureScreens } from "../audit/src/review/capture.mjs"
import { partsUsed } from "../audit/src/review/context.mjs"
import { validateResult } from "../audit/src/review/result.mjs"
import { CRITERIA, PROMPT, rubric } from "../audit/src/review/rubric.mjs"
import { canonical, reviewSettings, sha } from "../audit/src/review/subject.mjs"
import { answer } from "./review-answer.mjs"
import { tempDir } from "./temp.mjs"

const cli = fileURLToPath(new URL("../audit/bin/audit.mjs", import.meta.url))
const AUTHOR = "author-session-0001"
const NOTE = "利用する前に、対象の条件を確かめてから操作してください。"

const html = (body) => `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>確認用の画面</title><link rel="icon" href="data:,"><style>body{font:14px sans-serif;margin:16px}label{display:block;margin:4px 0}input,select,textarea{width:240px}table{border-collapse:collapse;width:600px}td,th{border:1px solid #888;padding:4px}</style></head><body><main>${body}</main></body></html>\n`
const rows = `<table><caption>受付の一覧</caption><thead><tr><th>番号</th><th>数量(個)</th></tr></thead><tbody>${[1, 2, 3, 4].map((n) => `<tr><td>受付${n}</td><td>${n * 10}個</td></tr>`).join("")}</tbody></table>`
const fields = (n) => Array.from({ length: n }, (_, i) => `<label>項目${i + 1}${i === 0 ? "（必須）" : i === 1 ? "（任意）" : ""}<input name="f${i}"${i === 0 ? " required" : ""}></label>`).join("")

/** 3つの画面。紹介は文章だけ、監視は一覧と閉じた入力、入力は多項目を常に開き、補足が続く */
const PAGES = {
  intro: `<h1>受付の記録を残す道具</h1><p>${NOTE}</p><p>誰がいつ何を受け付けたかを残せます。後から担当の人がたどって確かめられます。記録は一覧にまとまります。</p><p>毎日の受付を一か所にまとめて、引き継ぎのときに読み返せるようにします。紙の控えを探す手間がなくなります。</p><p>受け付けた内容は、担当ごとに分けて見られます。抜けている項目があれば、その場でわかるようにします。</p><p>集計は月の終わりにまとめて確かめられます。数の合わないものは、一覧から元の記録まで戻って直せます。</p>`,
  watch: `<h1>受付の状況</h1>${rows}<details><summary>受付を追加する</summary><form>${fields(8)}<button>登録する</button></form></details>`,
  entry: `<h1>受付の登録</h1><form>${fields(9)}<div role="search"><label>検索<input type="search"></label></div><p>${NOTE}</p><p>番号は受付の控えに印字されている数字を写してください。</p><p>数量は箱ではなく本数を数えてから入力してください。</p><button type="submit">登録する</button></form><div style="height:600px"></div>${rows}<label class="secret">連絡先 090-1234-5678<input></label>`,
}

function project({ review = "", pages = PAGES, states = "{}", files = {} } = {}) {
  const dir = tempDir("bui-structure-")
  const write = (name, text) => { mkdirSync(join(dir, name, ".."), { recursive: true }); writeFileSync(join(dir, name), text) }
  write("src/app.js", 'export const title = "受付"\n')
  for (const [name, body] of Object.entries(pages)) write(`page/${name}.html`, html(body))
  for (const [name, text] of Object.entries(files)) write(name, text)
  const list = Object.keys(pages).map((id) => ({ id, url: pathToFileURL(join(dir, `page/${id}.html`)).href }))
  const config = (extra = review, more = states) => write("business-ui.audit.config.mjs", `export default { code: { include: ["src"] }, screen: { pages: ${JSON.stringify(list)}, states: ${more} }, ${extra} }\n`)
  config()
  const run = (args, env = {}) => new Promise((done) => {
    const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(?:BUSINESS_UI_|CLAUDE_CODE_SESSION_ID|CODEX_THREAD_ID)/.test(k)))
    execFile(process.execPath, [cli, ...args], { cwd: dir, encoding: "utf8", env: { ...clean, BUSINESS_UI_AUTHOR_SESSION: AUTHOR, ...env } }, (error, stdout, stderr) => done({ status: error ? error.code : 0, out: stdout + stderr }))
  })
  const json = (name) => JSON.parse(readFileSync(join(dir, name), "utf8"))
  const save = (result) => write(".business-ui-review/result.json", JSON.stringify(result))
  return { dir, write, json, config, run, save }
}

const ok = (r, status = 0) => assert.equal(r.status, status, r.out)
const material = (p, name) => p.json(`.business-ui-review/${name}`)

/** 資料の作成を通さず、1つの画面だけを撮る */
async function shoot(body, mask = []) {
  const file = join(tempDir("bui-shot-"), "page.html")
  writeFileSync(file, html(body))
  const browser = await launch()
  try {
    const [capture] = await captureScreens({ browser, pages: [{ id: "page", url: pathToFileURL(file).href }], views: [{ name: "light", width: 1200, height: 800, colorScheme: "light" }], mask, now: "2026-01-01T00:00:00Z", locale: "ja-JP", timezone: "Asia/Tokyo" })
    return capture
  } finally { await browser.close() }
}

/** 資料のフォルダの、画像のほかの全ファイル */
const everyText = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.name.endsWith(".png")).map((e) => readFileSync(join(e.parentPath, e.name), "utf8")).join("\n")

describe("審査の構造と移行", { concurrency: 6 }, () => {
test("紹介、一覧、常設の入力の構造を数え、確認候補は不適合にせず回答を求める", async () => {
  const p = project({ review: 'review: { mask: [".secret"] },', states: '{ watch: { "追加を開く": (page) => page.locator("summary").click() } }' })
  const prepared = await p.run(["review", "prepare"])
  ok(prepared)
  assert.match(prepared.out, /確認候補/)
  const context = material(p, "context.json")
  const screen = Object.fromEntries(context.screens.map((s) => [s.id, s]))
  const kinds = (id) => context.checks.filter((c) => c.screen === id).map((c) => c.kind).sort()

  // 紹介: 文章だけで体験の見えない画面。目的は、指定がないので不明
  assert.equal(screen.intro.purpose, "不明")
  assert.equal(screen.intro.task, "不明")
  assert.deepEqual(kinds("intro"), ["repeated-text", "supplement-run", "text-only"])

  // 一覧と閉じた入力: 開かずに見える入力欄はない。閉じた所は名前でわかる
  assert.equal(screen.watch.structure.fields.total, 0)
  assert.deepEqual(screen.watch.structure.closed, ["詳細「受付を追加する」"])
  assert.equal(screen.watch.structure.lists[0].rows, 4)
  assert.deepEqual(kinds("watch"), [])
  const opened = material(p, "structure/watch/state-追加を開く.json")
  assert.equal(opened.fields.total, 8)

  // 多項目の常設入力: 項目数、任意と必須の印、探す欄を除くこと、占める割合、一覧の位置、続く補足
  const entry = screen.entry.structure
  assert.equal(entry.fields.total, 10, "伏せた欄も数には入る")
  assert.deepEqual([entry.fields.required, entry.fields.optional, entry.fields.unmarked, entry.fields.filters], [1, 1, 8, 1])
  assert.ok(entry.fields.areaShare > 0 && entry.fields.areaShare <= entry.fields.boundsShare)
  assert.equal(entry.listPosition, "一覧は入力の下")
  assert.equal(entry.lists[0].inFirstView, false)
  assert.equal(entry.supplements.longestRun, 3)
  assert.deepEqual(kinds("entry"), ["input-and-list", "many-fields", "repeated-text", "supplement-run"])
  assert.deepEqual(context.duplicates.find((d) => d.text === NOTE).screens.sort(), ["entry", "intro"])

  // 伏せた所の文言は、構造にも出さない
  const raw = ["context.json", "structure/entry/light.json"].map((n) => readFileSync(join(p.dir, ".business-ui-review", n), "utf8")).join()
  assert.doesNotMatch(raw, /090-1234-5678|連絡先/)
  assert.match(raw, /伏せた/)

  // 構造と文脈は、撮影と同じようにハッシュで管理する
  const manifest = material(p, "manifest.json")
  assert.equal(manifest.subject.context, manifest.files["context.json"])
  for (const c of manifest.captures) assert.equal(manifest.subject.captures.find((s) => s.id === c.id).structure, manifest.files[c.structure])
  const good = answer(p.dir)
  assert.equal(good.checks.length, context.checks.length)

  // 確認候補は、すべてに答える。problem は指摘につなぐ
  const refuse = async (change, expected) => {
    const result = structuredClone(good)
    change(result)
    p.save(result)
    const r = await p.run(["review", "record"])
    ok(r, 1)
    assert.match(r.out, expected)
  }
  await refuse((r) => r.checks.pop(), /に回答がない/)
  await refuse((r) => (r.checks[0].verdict = "yes"), /verdict は problem、ok、unknown/)
  await refuse((r) => (r.checks[0].alternative = "なし"), /alternative: 12文字以上/)
  await refuse((r) => (r.checks[0].verdict = "problem"), /findings の check にその id を書く/)
  await refuse((r) => r.checks.push({ ...r.checks[0], id: "ghost:many-fields" }), /資料にない確認候補/)
  // 8基準のどれかが4点未満なら、不合格
  const many = context.checks.find((c) => c.id === "entry:many-fields")
  const failing = structuredClone(good)
  failing.screens.find((s) => s.id === "entry").criteria.cognitiveLoad.score = 3
  failing.checks.find((c) => c.id === many.id).verdict = "problem"
  failing.findings.push({ id: "F1", screen: "entry", criterion: "cognitiveLoad", severity: "major", capture: many.capture, check: many.id, problem: "入力欄が常に開いていて、受付の一覧が最初の画面の外にある", fix: "受付の追加は押して開き、一覧を最初の画面に出す" })
  p.save(failing)
  const failed = await p.run(["review", "record"])
  ok(failed, 1)
  assert.match(failed.out, /不合格（1回目/)
  assert.match(failed.out, /認知負荷・作業分離3/)

  // 閾値を超えていても、理由を確かめて ok なら合格にできる（連続して入力する画面など）
  p.write("page/intro.html", html(PAGES.intro.replace("道具", "画面")))
  ok(await p.run(["review", "prepare"]))
  p.save(answer(p.dir, { previous: [{ id: "r1-F1", status: "withdrawn", note: "続けて登録する画面と読めるので、指摘を取り下げる" }] }))
  ok(await p.run(["review", "record"]))
  ok(await p.run(["verify"]))
})

test("aria-modal のない面は中だけを数え、見えない欄は数えない", async () => {
  const body = `<div id="page"><h1>受付の状況</h1><form>${fields(3)}</form><input aria-label="受け口" style="color:transparent;background:transparent;border:1px solid transparent"><button onclick="document.getElementById('page').setAttribute('aria-hidden','true');document.getElementById('face').hidden=false">追加を開く</button></div><div id="face" role="dialog" aria-label="受付の追加" hidden>${fields(2)}</div>`
  const p = project({ pages: { watch: body }, states: '{ watch: { "追加": (page) => page.getByRole("button", { name: "追加を開く" }).click() } }' })
  ok(await p.run(["review", "prepare"]))
  assert.equal(material(p, "structure/watch/light.json").fields.total, 3)
  const opened = material(p, "structure/watch/state-追加.json")
  assert.equal(opened.fields.total, 2)
  assert.match(opened.scope, /開いた面の中（受付の追加）/)
})

test("画面の目的と主な作業は、文書の引用だけを渡し、文書が変われば古い記録になる", async () => {
  const docs = { "docs/requirements.md": "# 要件\n\n受付の担当者は、当日の受付を続けて登録する。\n一覧で漏れを確かめる。\n" }
  const screens = 'review: { screens: { entry: { purpose: { file: "docs/requirements.md", quote: "当日の受付を続けて登録する" } } } },'
  const p = project({ files: docs, pages: { entry: PAGES.entry }, review: screens })
  ok(await p.run(["review", "prepare"]))
  const [screen] = material(p, "context.json").screens
  assert.deepEqual(screen.purpose, { quote: "当日の受付を続けて登録する", file: "docs/requirements.md" })
  assert.equal(screen.task, "不明")
  p.save(answer(p.dir))
  ok(await p.run(["review", "record"]))
  p.write("docs/requirements.md", `${docs["docs/requirements.md"]}追記\n`)
  const stale = await p.run(["verify"])
  ok(stale, 1)
  assert.match(stale.out, /ソースが変わった: docs\/requirements\.md/)
  // 引用が文書になければ、撮る前に止まる
  p.config('review: { screens: { entry: { purpose: { file: "docs/requirements.md", quote: "常に開いておくのが正しい" } } } },')
  const invented = await p.run(["review", "prepare"])
  ok(invented, 2)
  assert.match(invented.out, /quote が docs\/requirements\.md にない/)

  const purpose = (v) => () => reviewSettings({ review: { screens: { a: { purpose: v } } } }, {})
  assert.throws(purpose("この画面は常設の入力が正しい"), /説明の文は直接書かない/)
  assert.throws(purpose({ file: "src/app.js", quote: "受付" }), /要件などの文書/)
  assert.throws(purpose({ file: "../secret.md", quote: "受付" }), /要件などの文書/)
  assert.throws(purpose({ file: "business-ui/AI_GUIDE.md", quote: "受付" }), /要件などの文書/)
  assert.throws(purpose({ file: "docs/a.md", quote: "長".repeat(201) }), /200文字/)
  assert.throws(() => reviewSettings({ review: { screens: { a: { reason: "正当化" } } } }, {}), /purpose, task/)
})

test("部品の利用は、ソースの読み込みと利用者が選んだ案だけを渡す", () => {
  const dir = tempDir("bui-parts-")
  writeFileSync(join(dir, "package.json"), '{ "dependencies": { "@yumd/business-ui-react": "1", "recharts": "1", "react": "19" } }')
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, "src/a.tsx"), 'import { useState } from "react"\n// import x from "recharts/commented"\nimport { Timeline, useTimeView as view } from "@yumd/business-ui-react/timeline"\nimport * as Charts from "recharts"\nimport local from "./local"\nconst lazy = () => import("@yumd/business-ui-react/andon")\nimport "unknown-package"\n')
  writeFileSync(join(dir, "business-ui.choices.json"), JSON.stringify({ choices: { "confirm-delete": { variant: "hold", by: "user", screen: "受付" }, quantity: { variant: "stepper", by: "ai", reason: "AIの言い分" } } }))
  const parts = partsUsed(dir, { "src/a.tsx": "x" })
  assert.deepEqual(parts.imports, [
    { from: "@yumd/business-ui-react/andon", names: [] },
    { from: "@yumd/business-ui-react/timeline", names: ["Timeline", "useTimeView"] },
    { from: "recharts", names: [] },
  ])
  assert.deepEqual(parts.chosenByUser, [{ topic: "confirm-delete", variant: "hold", screen: "受付" }])
  assert.doesNotMatch(JSON.stringify(parts), /AIの言い分/)
  assert.match(parts.scope, /不明/)
})

test("8基準に、基準ごとの1〜5点の意味と、確認候補の扱いがある", () => {
  assert.equal(CRITERIA.length, 8)
  assert.equal(rubric().version, 3)
  for (const c of CRITERIA) {
    assert.deepEqual(Object.keys(c.anchors), ["1", "2", "3", "4", "5"], c.id)
    assert.equal(new Set(Object.values(c.anchors)).size, 5, c.id)
  }
  for (const word of [/超えたことだけで減点や指摘をしません/, /異常、安全、単位は隠さない/, /連続して入力する作業/, /不明のときは/]) assert.match(PROMPT, word)
  const expression = CRITERIA.find((c) => c.id === "expression")
  for (const word of [/第一印象/, /記憶に残る/, /製品の価値/, /数値のアニメーションだけ/, /文字が読みにくく/, /操作の場所/]) assert.match([expression.question, ...expression.look].join(" "), word)
  assert.match(PROMPT, /装飾の有無や数で採点せず、可読性と操作性/)
  // 特定の業務やデモの答えを、指示と基準に書かない
  assert.doesNotMatch(`${PROMPT}${JSON.stringify(rubric())}`, /出荷|生産|圧入|アンドン/)
  const result = { schema: "business-ui.review-result/1" }
  assert.match(validateResult(result, { digest: "a", captures: [] }).join(), /business-ui\.review-result\/2/)
})

/** 5基準の版が書いた記録を、今の記録から作る */
function downgrade(record, { open = [] } = {}) {
  const old = structuredClone(record)
  const five = CRITERIA.slice(0, 5).map((c) => c.id)
  old.schema = "business-ui.review-record/1"
  old.result.schema = "business-ui.review-result/1"
  delete old.result.checks
  for (const screen of old.result.screens) screen.criteria = Object.fromEntries(five.map((id) => [id, screen.criteria[id]]))
  old.result.findings = open.map(({ id, screen }) => ({ id, screen, criterion: "information", severity: "major", capture: `${screen}/light`, problem: "単位がなくて数の意味が読み取れず迷う", fix: "見出しに単位を付けて数の意味をそろえる" }))
  old.open = old.result.findings.map((f) => ({ ...f, id: `r1-${f.id}` }))
  old.passed = !old.open.length
  old.resultSha = sha(canonical(old.result))
  return old
}

test("旧5基準の合格は使わず、未解決の指摘と実装した会話のIDは引き継ぐ", async () => {
  const p = project({ pages: { watch: PAGES.watch } })
  ok(await p.run(["review", "prepare"]))
  p.save(answer(p.dir))
  ok(await p.run(["review", "record"]))
  const current = p.json("business-ui/review.json")
  const save = (record) => p.write("business-ui/review.json", JSON.stringify(record))

  // 合格していた旧記録
  save(downgrade(current))
  const refused = await p.run(["verify"])
  ok(refused, 1)
  assert.match(refused.out, /5基準の版/)
  const prepared = await p.run(["review", "prepare"])
  ok(prepared)
  assert.match(prepared.out, /合格は引き継がず/)
  assert.deepEqual(material(p, "previous.json").findings, [])

  // 未解決の指摘がある旧記録。回答しないと合格しない
  save(downgrade(current, { open: [{ id: "F-watch", screen: "watch" }] }))
  const off = await p.run(["verify"], { BUSINESS_UI_REVIEW_MODE: "strict", BUSINESS_UI_REVIEW_PUBLIC_KEY: "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAGb9ECWmEzf6FQbrBZ9w7lshQhqowtrbLDFw4rXAxZuE=\n-----END PUBLIC KEY-----\n" })
  ok(off, 1)
  assert.match(off.out, /5基準の版/)
  ok(await p.run(["review", "prepare"], { BUSINESS_UI_AUTHOR_SESSION: "second-author-0001" }))
  assert.deepEqual(material(p, "previous.json").findings.map((f) => f.id), ["r1-F-watch"])
  p.save(answer(p.dir))
  assert.match((await p.run(["review", "record"])).out, /前回の指摘 r1-F-watch に回答がない/)
  // 旧版で実装した側だった会話は、審査役になれない
  p.save(answer(p.dir, { session: AUTHOR, previous: [{ id: "r1-F-watch", status: "withdrawn", note: "単位は表の見出しにあるので取り下げる" }] }))
  assert.match((await p.run(["review", "record"])).out, /実装した側の会話と同じ/)
  p.save(answer(p.dir, { previous: [{ id: "r1-F-watch", status: "withdrawn", note: "単位は表の見出しにあるので取り下げる" }] }))
  const migrated = await p.run(["review", "record"])
  ok(migrated)
  assert.match(migrated.out, /合格/)
  assert.equal(p.json("business-ui/review.json").schema, "business-ui.review-record/2")
  ok(await p.run(["verify"]))

  // 書き換えた旧記録は、引き継がない
  const tampered = downgrade(current, { open: [{ id: "F-watch", screen: "watch" }] })
  tampered.open = []
  tampered.passed = true
  save(tampered)
  const rejected = await p.run(["review", "prepare"])
  ok(rejected, 2)
  assert.match(rejected.out, /改変/)
})

test("入力した値と伏せた所は、資料と記録のどの文字にも出さない", async () => {
  // 入力した値。画像には写るが、文字の資料には書かない
  const values = ["pw-9f3kQ1", "value-4471", "area-5582", "editable-6693", "combo-7704", "combo-button-8815", "combo-wrapped-9926", "otp-246810", "hidden-1122", "slider-text-3344", "taro@example.com", "shadow-5566"]
  const masked = ["伏せた面の読み上げ名", "伏せた面の見出し", "伏せた面の本文", "伏せた欄の見出し", "伏せた欄の名前", "伏せた欄の例", "伏せた欄の吹き出し", "伏せた一覧の名前", "伏せたボタン"]
  const body = `<h1>受付の登録</h1><form>
    <input type="password" value="pw-9f3kQ1"><input value="value-4471"><textarea>area-5582</textarea>
    <div contenteditable="true">editable-6693</div><div role="combobox" tabindex="0" aria-labelledby="own" id="own">combo-7704</div>
    <button type="button" role="combobox">combo-button-8815</button><label>宛先<div role="combobox" tabindex="0">combo-wrapped-9926</div></label>
    <input autocomplete="one-time-code" value="otp-246810"><input type="hidden" value="hidden-1122"><div role="slider" tabindex="0">slider-text-3344</div>
    <input value="taro@example.com"><div id="host"></div>
    <label class="secret">伏せた欄の見出し<input></label>
    <input class="secret" aria-label="伏せた欄の名前" placeholder="伏せた欄の例" title="伏せた欄の吹き出し">
    <ul class="secret" aria-label="伏せた一覧の名前"><li>1</li><li>2</li><li>3</li></ul>
    <button type="button" class="secret" aria-label="伏せたボタン" aria-expanded="false">x</button>
    <input type="submit" value="登録を送る">
  </form><button type="button" onclick="document.getElementById('face').showModal()">面を開く</button>
  <dialog id="face" class="secret" aria-modal="true" aria-label="伏せた面の読み上げ名"><h2>伏せた面の見出し</h2><p>伏せた面の本文</p><input></dialog>
  <script>document.getElementById("host").attachShadow({ mode: "open" }).innerHTML = '<input value="shadow-5566">'</script>`
  const p = project({ review: 'review: { mask: [".secret"] },', pages: { entry: body }, states: '{ entry: { "面": (page) => page.getByRole("button", { name: "面を開く" }).click() } }' })
  const prepared = await p.run(["review", "prepare"])
  ok(prepared)
  // 値は資料に書かないが、画像に写るので、注意は出す
  assert.match(prepared.out, /メールアドレスが画面にある/)
  const materials = everyText(join(p.dir, ".business-ui-review"))
  for (const word of [...values, ...masked]) assert.ok(!materials.includes(word) && !prepared.out.includes(word), word)
  assert.match(materials, /登録を送る/)
  assert.equal(material(p, "structure/entry/state-面.json").scope, "開いた面の中（（伏せた））")
  p.save(answer(p.dir))
  ok(await p.run(["review", "record"]))
  const record = readFileSync(join(p.dir, "business-ui/review.json"), "utf8")
  for (const word of [...values, ...masked]) assert.ok(!record.includes(word), word)
})

test("画面全体を伏せれば本文も名前も読まず、文字で見える秘密の欄は画像でも塗る", async () => {
  const all = await shoot('<h1>受付の名前</h1><input aria-label="欄の名前"><button>ボタンの名前</button>', ["body"])
  assert.doesNotMatch(JSON.stringify([all.texts, all.structure, all.values]), /受付の名前|欄の名前|ボタンの名前/)
  const image = async (attributes, value) => (await shoot(`<h1>確認</h1><input ${attributes} value="${value}">`)).image
  for (const autocomplete of ["one-time-code", "current-password", "shipping cc-number"]) {
    assert.ok((await image(`autocomplete="${autocomplete}"`, "111111")).equals(await image(`autocomplete="${autocomplete}"`, "987654")), autocomplete)
  }
  assert.ok(!(await image('autocomplete="off"', "111111")).equals(await image('autocomplete="off"', "987654")), "普通の値は画像に写る")
})

test("飾りの aria-hidden では覆いとみなさず、面の外がすべて閉ざされていれば中だけを数える", async () => {
  const hint = `<form>${fields(8)}</form><span aria-hidden="true"><svg width="16" height="16"><path d="M0 0h16v16z"/></svg></span><div role="dialog" aria-label="入力のヒント"><p>小さな案内を出しています</p></div>`
  const open = (await shoot(hint)).structure
  assert.deepEqual([open.scope, open.fields.total], ["画面全体", 8])
  // 部品集の面の形: 後ろを aria-hidden にし、目印の要素と知らせの領域は残す
  const face = `<span tabindex="0" style="position:fixed;opacity:0"></span><div aria-hidden="true"><h1>受付の状況</h1><form>${fields(8)}</form></div><div aria-live="polite"><p>保存しました</p></div><div role="dialog" aria-labelledby="t"><h2 id="t">受付の追加</h2>${fields(2)}</div>`
  const shut = (await shoot(face)).structure
  assert.deepEqual([shut.scope, shut.fields.total], ["開いた面の中（受付の追加）", 2])
  // 面の中から選択肢を開くと、選択肢は面の外に描かれ、面も aria-hidden になる
  const popup = (await shoot(`<div aria-hidden="true"><h1>受付の状況</h1></div><div role="dialog" aria-label="受付の追加" aria-hidden="true">${fields(2)}</div><div role="listbox"><div role="option">第1工場</div></div>`)).structure
  assert.deepEqual([popup.scope, popup.fields.total], ["開いた面の中（受付の追加）", 2])
  // 面の中のボタンから開いた吹き出しは面の一部。閉ざした面の上に重ねた覆いは、別の面
  const calendar = (hidden) => `<div aria-hidden="true"><h1>受付の状況</h1></div><div role="dialog" aria-label="受付の追加"${hidden}>${fields(2)}<button type="button" aria-controls="cal" aria-expanded="true">日付を開く</button></div><div id="cal" role="dialog" aria-label="日付の選択"><button type="button">1日</button></div>`
  assert.equal((await shoot(calendar(""))).structure.scope, "開いた面の中（受付の追加）")
  assert.equal((await shoot(calendar(' aria-hidden="true"'))).structure.scope, "開いた面の中（日付の選択）")
  // 本文の一部だけが閉ざされていれば、覆いではない
  const part = (await shoot(`<p aria-hidden="true">飾りの文</p>${hint}`)).structure
  assert.equal(part.scope, "画面全体")
})

test("一覧の位置と確認候補は、同じ主な一覧で数える", async () => {
  const table = `<table style="height:300px"><tbody>${"<tr><td>受付の行</td></tr>".repeat(6)}</tbody></table>`
  const p = project({ pages: { entry: `<ul><li>手順1</li><li>手順2</li><li>手順3</li></ul><form>${fields(3)}</form>${table}` } })
  ok(await p.run(["review", "prepare"]))
  const context = material(p, "context.json")
  assert.equal(context.screens[0].structure.listPosition, "一覧は入力の下")
  assert.match(context.checks.find((c) => c.kind === "input-and-list").measured, /表（6件）.*一覧は入力の下/)
})

test("open の前回の指摘は、書き直さずに確認候補の problem とつながる", async () => {
  const p = project({ pages: { entry: PAGES.entry } })
  const prepare = async (heading) => {
    p.write("page/entry.html", html(PAGES.entry.replace("受付の登録", heading)))
    ok(await p.run(["review", "prepare"]))
    return material(p, "context.json").checks.find((c) => c.id === "entry:many-fields")
  }
  const many = await prepare("受付の登録")
  const first = answer(p.dir)
  first.screens[0].criteria.cognitiveLoad.score = 3
  first.checks.find((c) => c.id === many.id).verdict = "problem"
  first.findings.push({ id: "F1", screen: "entry", criterion: "cognitiveLoad", severity: "major", capture: many.capture, quote: "受付の登録", check: many.id, problem: "入力欄が常に開いていて、受付の一覧が最初の画面の外にある", fix: "受付の追加は押して開き、一覧を最初の画面に出す" })
  p.save(first)
  ok(await p.run(["review", "record"]), 1)

  const again = (verdict, status) => {
    const result = answer(p.dir, { previous: [{ id: "r1-F1", status, note: "画像で確かめた前回の指摘への回答を書く" }] })
    if (status === "open") result.screens[0].criteria.cognitiveLoad.score = 3
    result.checks.find((c) => c.id === many.id).verdict = verdict
    return result
  }
  for (const heading of ["受付の入力", "受付の追加"]) {
    await prepare(heading)
    // 前の回の引用は、次の資料と記録に残さない
    const previous = material(p, "previous.json").findings
    assert.deepEqual(previous.map((f) => [f.id, f.check, f.quote]), [["r1-F1", many.id, undefined]])
    for (const verdict of ["ok", "unknown"]) {
      p.save(again(verdict, "open"))
      const refused = await p.run(["review", "record"])
      ok(refused, 1)
      assert.match(refused.out, /前回の指摘 r1-F1 が open なので、verdict は problem/)
    }
    p.save(again("problem", "open"))
    const failed = await p.run(["review", "record"])
    ok(failed, 1)
    assert.match(failed.out, /不合格（[23]回目、残り1件）/)
    const record = p.json("business-ui/review.json")
    assert.deepEqual(record.open.map((f) => f.id), ["r1-F1"], "同じ指摘は増えない")
    assert.doesNotMatch(JSON.stringify([record.required, record.open]), /quote/)
  }
  // open でない前回の指摘は、problem の根拠にならない
  await prepare("受付の登録と確認")
  p.save(again("problem", "withdrawn"))
  assert.match((await p.run(["review", "record"])).out, /findings の check にその id を書く/)
  p.save(again("ok", "fixed"))
  ok(await p.run(["review", "record"]))
  ok(await p.run(["verify"]))
})

test("値を持つ欄の子孫は、大文字の指定でも Shadow DOM の中でも、資料に書かない", async () => {
  // どれも入力した値か選んだ値。画像には写るが、文字の資料には書かない
  const values = ["編集中の見出し", "編集中の長い本文は顧客との打ち合わせの控え", "編集中の項目", "編集内の操作", "編集内の詳細", "大文字指定の見出し", "大文字指定の本文は社内だけで共有する内容", "平文指定の見出し", "役割指定の見出し", "選んだ担当者の表示", "選んだ札の表示", "影の中の編集の見出し", "影の編集に差し込んだ見出し", "影の編集に差し込んだ長い本文は控え", "影の編集に差し込んだ文字", "影の欄の中の見出し", "editor@example.com"]
  // slot で伏せた所に差し込んだものも、出さない
  const masked = ["伏せた所に差し込んだ見出し", "伏せた所に差し込んだ文字"]
  const long = "この画面の外側の説明は、審査の資料にそのまま残ります。"
  const body = `<h1>外側の見出し</h1><p>${long}</p><ul><li>外側の一覧1</li><li>外側の一覧2</li><li>外側の一覧3</li></ul><button type="button">外側の操作</button>
    <div contenteditable="true" role="textbox" aria-label="本文の欄"><h2 id="inner">編集中の見出し</h2><p>編集中の長い本文は顧客との打ち合わせの控え editor@example.com</p><ul><li>編集中の項目1</li><li>編集中の項目2</li><li>編集中の項目3</li></ul><button type="button">編集内の操作</button><details><summary>編集内の詳細</summary>x</details><span contenteditable="false"><button type="button" aria-label="編集内の操作の名前">x</button></span></div>
    <div contenteditable="TRUE"><h2>大文字指定の見出し</h2><p>大文字指定の本文は社内だけで共有する内容</p></div>
    <div contenteditable="PlainText-Only"><h2>平文指定の見出し</h2></div>
    <div role="TextBox"><h2>役割指定の見出し</h2></div>
    <div role="combobox" aria-label="担当"><button type="button">選んだ担当者の表示</button></div>
    <div role="combobox" aria-label="札"><span role="heading" aria-level="3">選んだ札の表示</span><input></div>
    <button type="button" aria-labelledby="inner">x</button>
    <div role="listbox" aria-label="候補の一覧"><ul><li role="option">候補1</li><li role="option">候補2</li><li role="option">候補3</li></ul></div>
    <div id="shadow-editor"></div>
    <div id="slotted"><h2>影の編集に差し込んだ見出し</h2><p>影の編集に差し込んだ長い本文は控え</p>影の編集に差し込んだ文字</div>
    <div contenteditable="True"><div id="nested"></div></div>
    <div id="covered"><h2>伏せた所に差し込んだ見出し</h2>伏せた所に差し込んだ文字</div>
    <script>
      const shadow = (id, inner) => (document.getElementById(id).attachShadow({ mode: "open" }).innerHTML = inner)
      shadow("shadow-editor", '<div contenteditable="TRUE"><h2>影の中の編集の見出し</h2></div>')
      shadow("slotted", '<div contenteditable="true" aria-label="差し込みの欄"><slot></slot></div>')
      shadow("nested", "<h2>影の欄の中の見出し</h2>")
      shadow("covered", '<div class="secret"><slot></slot></div>')
    </script>`
  const p = project({ review: 'review: { mask: [".secret"] },', pages: { entry: body, watch: body } })
  const prepared = await p.run(["review", "prepare"])
  ok(prepared)
  assert.match(prepared.out, /メールアドレスが画面にある/)
  const materials = everyText(join(p.dir, ".business-ui-review"))
  assert.deepEqual([...values, ...masked].filter((word) => materials.includes(word)), [])
  // 欄の外の見出し、本文、操作は残る。listbox は一覧として数える
  const s = material(p, "structure/entry/light.json")
  // 伏せた見出しは、中身を空にして数には入れる
  assert.deepEqual(s.headings.map((h) => h.text), ["外側の見出し", ""])
  assert.ok(s.actions.names.includes("外側の操作"))
  assert.deepEqual(s.lists.map((l) => l.rows).sort(), [3, 3], "外側の一覧と listbox だけ")
  assert.match(materials, /外側の説明は、審査の資料にそのまま残ります/)
})

test("明示した覆いは、aria-modal=false や開き元のない吹き出しで上書きしない", async () => {
  const page = '<div aria-hidden="true"><h1>受付の状況</h1></div>'
  const face = (attributes) => `<div role="dialog" aria-label="受付の追加" ${attributes}>${fields(2)}</div>`
  const popover = (attributes) => `<div role="dialog" aria-label="日付の選択" ${attributes}><button type="button">1日</button></div>`
  const top = (attributes) => `<div role="dialog" aria-label="確認の面" ${attributes}><button type="button">確定する</button></div>`
  const scope = async (body) => (await shoot(body)).structure.scope
  const base = "開いた面の中（受付の追加）"
  for (const modal of ['aria-modal="true"', 'aria-modal="TRUE"']) for (const over of ['aria-modal="false"', ""]) {
    const s = (await shoot(page + face(modal) + popover(over))).structure
    assert.deepEqual([s.scope, s.fields.total], [base, 2], `${modal} ${over}`)
  }
  // 明示のない面の上の aria-modal="false" も、覆いにしない
  for (const over of ['aria-modal="false"', 'aria-modal="FALSE"']) assert.equal(await scope(page + face("") + popover(over)), base, over)
  // 上に重ねた面が下の面を閉ざしていれば、上の面
  assert.equal(await scope(page + face('aria-modal="true" aria-hidden="true"') + top("")), "開いた面の中（確認の面）")
  assert.equal(await scope(page + face('aria-modal="true" inert') + top('aria-modal="true"')), "開いた面の中（確認の面）")
  // 明示した面が選択肢を開いて自分も閉ざされても、その面
  assert.equal(await scope(`${page}${face('aria-modal="true" aria-hidden="true"')}<div role="listbox"><div role="option">第1工場</div></div>`), base)
  // 影の中の明示した面
  assert.equal(await scope(`${page}<div id="host"></div>${popover("")}<script>document.getElementById("host").attachShadow({ mode: "open" }).innerHTML = '<div role="dialog" aria-modal="true" aria-label="受付の追加"><input></div>'</script>`), base)
})
})
