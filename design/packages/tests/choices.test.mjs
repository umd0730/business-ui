// 操作の案を聞くか使い回すかの判定、保存の上書き保護、init と監査との連携、プレビュー
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { checkChoices } from "../audit/src/index.mjs"
import { load, run } from "../init/bin/business-ui.mjs"
import { CHOICES_FILE, decide, readStore, select, topics, validateStore } from "../init/bin/choices.mjs"
import { apply, plan } from "../init/bin/init.mjs"
import { validate } from "./schema.mjs"
import { tempDir } from "./temp.mjs"

const root = fileURLToPath(new URL("../../..", import.meta.url))
const cli = join(root, "design/packages/init/bin/business-ui.mjs")
const json = (f) => JSON.parse(readFileSync(join(root, "design/packages/init/catalog", f), "utf8"))
const temp = () => tempDir("bui-choices-")
const file = (dir) => join(dir, CHOICES_FILE)
const saved = (dir) => JSON.parse(readFileSync(file(dir), "utf8"))
const user = { by: "user" }
const pick = (dir, text, options = user) => select(dir, [Object.fromEntries(text.split("=").map((v, i) => [i ? "variant" : "topic", v]))], options)
const ids = (list) => list.map((t) => t.topic)
const all = topics().map((t) => t.id)

test("テーマは、実在する部品と見本を指し、案を2つ以上持つ", () => {
  validate(json("topics.schema.json"), json("topics.json"))
  const { records, externals } = load()
  const components = new Set([...records, ...externals].map((r) => r.id)), links = new Set(json("samples.json").links.map((l) => l.id))
  for (const topic of topics()) {
    assert.ok(topic.variants.some((v) => v.id === topic.recommended), topic.id)
    for (const v of topic.variants) {
      for (const id of v.components) {
        assert.ok(components.has(id), `${topic.id}/${v.id}: ${id}`)
        // 演出や禁止の部品は、主要な操作の案に入れない
        const record = [...records, ...externals].find((r) => r.id === id)
        assert.ok(record.purpose === "practical" && record.status !== "avoid", `${topic.id}/${v.id}: ${id}`)
      }
      for (const id of v.samples) assert.ok(links.has(id), `${topic.id}/${v.id}: ${id}`)
    }
  }
})

test("smart は、初めての重要な操作だけを、まとめて聞く", () => {
  const dir = temp()
  const first = decide(dir, all, { screen: "出荷入力" })
  assert.equal(first.mode, "smart")
  const important = topics().filter((t) => t.important).map((t) => t.id)
  assert.deepEqual(first.ask.flatMap(ids), important)
  assert.ok(first.ask.length >= 1 && first.ask.length <= 2)
  assert.deepEqual(ids(first.decide), all.filter((id) => !important.includes(id)))
  assert.match(first.preview, /preview confirm-delete /)
  assert.ok(!existsSync(file(dir)), "決めるだけでは書かない")
  select(dir, important.map((id) => ({ topic: id, variant: topics().find((t) => t.id === id).recommended })), { by: "user", screen: "出荷入力" })
  const next = decide(dir, important, { screen: "返品入力" })
  assert.deepEqual([next.ask, next.decide, next.preview], [[], [], undefined])
  assert.deepEqual(ids(next.reuse), important)
})

test("ask はすべて聞き、auto は聞かない。非対話では仮決めにする", () => {
  const dir = temp()
  run(["choices", "--mode", "ask"], { cwd: dir })
  const ask = decide(dir, all)
  assert.deepEqual([ask.ask.length, ask.decide.length, ask.provisional.length], [2, 0, 0])
  assert.deepEqual(ask.ask.flatMap(ids), all)
  run(["choices", "--mode", "auto"], { cwd: dir })
  const auto = decide(dir, all)
  assert.deepEqual([auto.ask.length, auto.decide.length], [0, all.length])
  assert.ok(auto.decide.every((t) => / --by ai --reason /.test(t.command)))
  run(["choices", "--mode", "smart"], { cwd: dir })
  const batch = decide(dir, ["confirm-delete", "loading"], { interactive: false })
  assert.deepEqual([batch.ask, ids(batch.provisional), ids(batch.decide)], [[], ["confirm-delete"], ["loading"]])
  assert.match(batch.provisional[0].command, /--provisional/)
  pick(dir, "confirm-delete=undo", { by: "ai", reason: "質問できないため、おすすめ", provisional: true })
  assert.deepEqual(decide(dir, ["confirm-delete"]).ask.flatMap(ids), ["confirm-delete"], "話せるようになったら聞き直す")
  assert.deepEqual(ids(decide(dir, ["confirm-delete"], { interactive: false }).reuse), ["confirm-delete"])
  pick(dir, "confirm-delete=dialog")
  assert.equal(saved(dir).choices["confirm-delete"].provisional, undefined)
})

test("利用者の選択は守り、選び直しは指定が要る。同じ内容は何度送っても変わらない", () => {
  const dir = temp()
  pick(dir, "quantity=stepper")
  const before = readFileSync(file(dir), "utf8")
  assert.deepEqual(pick(dir, "quantity=stepper").unchanged, ["quantity"])
  assert.throws(() => pick(dir, "quantity=slider"), /選び直すなら --replace/)
  assert.throws(() => pick(dir, "quantity=slider", { by: "ai", reason: "r", replace: true }), /AIは変えない/)
  assert.throws(() => pick(dir, "loading=spinner", { by: "ai" }), /--reason/)
  assert.throws(() => pick(dir, "save-status=toast", { by: "ai", reason: "r" }), /初めは利用者に聞く/)
  assert.throws(() => pick(dir, "quantity=stepper", { by: "nobody" }), /user/)
  assert.equal(readFileSync(file(dir), "utf8"), before)
  pick(dir, "quantity=slider", { by: "user", replace: true })
  assert.equal(saved(dir).choices.quantity.variant, "slider")
  // AIの選択は、利用者が同じ案を認めるときは指定が要らない
  pick(dir, "loading=spinner", { by: "ai", reason: "短い処理だけ" })
  pick(dir, "loading=spinner")
  assert.equal(saved(dir).choices.loading.by, "user")
})

test("1件でも誤りがあれば何も書かない。壊れたファイルと書き込み中は上書きしない", () => {
  const dir = temp()
  assert.throws(() => select(dir, [{ topic: "quantity", variant: "stepper" }, { topic: "quantity2", variant: "x" }], user), /知らないテーマ/)
  assert.throws(() => select(dir, [{ topic: "quantity", variant: "nope" }], user), /のどれか/)
  assert.ok(!existsSync(file(dir)))
  writeFileSync(file(dir), "{ 壊れた")
  assert.throws(() => pick(dir, "quantity=stepper"), /読めない[\s\S]*上書きしない/)
  assert.equal(readFileSync(file(dir), "utf8"), "{ 壊れた")
  writeFileSync(file(dir), JSON.stringify({ version: 1, mode: "smart", animation: "standard", choices: { quantity: { variant: "stepper", by: "ai", decidedAt: "2026-12-31" } } }))
  assert.throws(() => readStore(dir), /理由/)
  writeFileSync(file(dir), JSON.stringify({ version: 1, mode: "smart", animation: "standard", choices: {} }))
  writeFileSync(`${file(dir)}.lock`, "")
  assert.throws(() => pick(dir, "quantity=stepper"), /書いている[\s\S]*\.lock/)
  assert.deepEqual(saved(dir).choices, {})
})

test("命令で、プレビューの書き出しを取り込み、依存と参考の承認は別と知らせる", () => {
  const dir = temp()
  writeFileSync(join(dir, "picked.json"), JSON.stringify({ version: 1, selections: { "reorder": { variant: "drag", animation: "reduced" }, "multi-value": { variant: "chips" } } }))
  const out = run(["select", "--from", "picked.json", "--by", "user"], { cwd: dir })
  assert.match(out, /保存した: reorder=drag/)
  assert.match(out, /利用者の承認が要る[\s\S]*affectui-tag-input: 参考の部品/)
  assert.equal(saved(dir).choices.reorder.animation, "reduced")
  assert.deepEqual(validateStore(saved(dir)), [])
  assert.match(run(["choices"], { cwd: dir }), /reorder=drag[^\n]*動き: 控えめ/)
  assert.match(run(["choices", "--check"], { cwd: dir }), /誤りなし/)
  assert.match(run(["decide", "reorder"], { cwd: dir }), /前に決めた案を使う[\s\S]*reorder=drag/)
  const failed = spawnSync(process.execPath, [cli, "select", "reorder=buttons", "--by", "user"], { cwd: dir, encoding: "utf8" })
  assert.equal(failed.status, 2, failed.stdout)
  assert.match(failed.stderr, /--replace/)
})

test("init は、非対話で smart を作り、保存した内容を上書きしない", () => {
  const version = JSON.parse(readFileSync(new URL("../init/package.json", import.meta.url), "utf8")).version
  const from = temp()
  writeFileSync(join(from, `yumd-business-ui-init-${version}.tgz`), "init")
  const dir = temp()
  const first = plan(dir, ["guide"], { from })
  apply(dir, first.writes)
  assert.deepEqual(saved(dir), { version: 1, mode: "smart", animation: "standard", choices: {} })
  assert.match(readFileSync(join(dir, "AGENTS.md"), "utf8"), /decide <テーマ…>[\s\S]*聞き直さない/)
  pick(dir, "quantity=stepper")
  const again = plan(dir, ["guide"], { from, choiceMode: "auto" })
  assert.ok(!again.writes.some((w) => w.file === CHOICES_FILE))
  assert.ok(again.notes.some((n) => n.includes("--mode auto")))
  writeFileSync(file(dir), "{")
  assert.ok(plan(dir, ["guide"], { from }).kept.some((k) => k.includes(CHOICES_FILE)))
  assert.throws(() => plan(temp(), ["guide"], { from, choiceMode: "nope" }), /--choice-mode/)
  assert.throws(() => plan(temp(), ["audit"], { from: temp(), choiceMode: "ask" }), /guide/)
  const ask = plan(temp(), ["guide"], { from, choiceMode: "ask" })
  assert.equal(JSON.parse(ask.writes.find((w) => w.file === CHOICES_FILE).content).mode, "ask")
})

test("監査は、選択の記録の形と、AIの理由を調べる", () => {
  const dir = temp()
  const problems = () => { const found = []; const provisional = checkChoices(dir, { fail: (where, message) => found.push(message) }); return { found, provisional } }
  assert.deepEqual(problems(), { found: [], provisional: 0 })
  pick(dir, "loading=spinner", { by: "ai", reason: "仮", provisional: true })
  assert.deepEqual(problems(), { found: [], provisional: 1 })
  writeFileSync(file(dir), JSON.stringify({ version: 1, mode: "x", animation: "standard", choices: { loading: { variant: "spinner", by: "ai", decidedAt: "2026-12-31" } } }))
  assert.equal(problems().found.length, 2)
  // business-ui が読めないファイルは、監査も見逃さない
  const choice = { variant: "spinner", by: "user", decidedAt: "2026-12-31" }
  const store = (change = {}, entry = {}) => ({ version: 1, mode: "smart", animation: "standard", choices: { loading: { ...choice, ...entry } }, ...change })
  const broken = [
    store({ animation: "turbo" }), store({ animation: undefined }), store({ extra: 1 }), store({ choices: [] }), store({ choices: { loading: null } }),
    store({}, { animation: "turbo" }), store({}, { decidedAt: undefined }), store({}, { decidedAt: "today" }), store({}, { variant: 3 }), store({}, { extra: 1 }),
    store({}, { provisional: true }), store({}, { by: "ai", reason: "x", provisional: false }),
  ]
  for (const data of broken) {
    const text = JSON.stringify(data)
    writeFileSync(file(dir), text)
    assert.ok(validateStore(JSON.parse(text)).length, text)
    assert.ok(problems().found.length, text)
  }
  writeFileSync(file(dir), JSON.stringify(store()))
  assert.deepEqual([validateStore(store()), problems().found], [[], []])
  writeFileSync(file(dir), JSON.stringify({ version: 1, mode: "x", animation: "standard", choices: { loading: { variant: "spinner", by: "ai", decidedAt: "2026-12-31" } } }))
  writeFileSync(join(dir, "app.js"), "export const a = 1\n")
  const r = spawnSync(process.execPath, [join(root, "design/packages/audit/bin/audit.mjs"), "code", "app.js"], { cwd: dir, encoding: "utf8" })
  assert.equal(r.status, 1, r.stdout + r.stderr)
  assert.match(r.stdout, /AIが選んだ理由/)
})

test("プレビューは1ファイルで完結し、自分が作ったものだけを上書きする", () => {
  const dir = temp()
  run(["preview"], { cwd: dir })
  const html = readFileSync(join(dir, "business-ui-preview.html"), "utf8")
  assert.match(html, /Content-Security-Policy" content="default-src 'none';/)
  // 外部から読み込むものがない。外部の見本は、押して開くリンクだけ
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="http|<img|<iframe|<video|@import|url\(http|fetch\(|XMLHttpRequest|WebSocket|sendBeacon/)
  for (const topic of topics()) for (const v of topic.variants) {
    assert.ok(html.includes(`data-demo="${topic.id}/${v.id}"`), `${topic.id}/${v.id}`)
    assert.ok(html.includes(`"${topic.id}/${v.id}"(stage`), `${topic.id}/${v.id} の動く見本がない`)
  }
  run(["preview", "hold-button", "magicui-globe"], { cwd: dir })
  const narrowed = readFileSync(join(dir, "business-ui-preview.html"), "utf8")
  assert.ok(narrowed.includes('data-demo="confirm-delete/hold"') && !narrowed.includes('data-demo="quantity/'))
  assert.match(narrowed, /手元に動く案がない部品[\s\S]*magicui-globe/)
  writeFileSync(join(dir, "mine.html"), "<p>自分で書いた</p>")
  assert.throws(() => run(["preview", "--out", "mine.html"], { cwd: dir }), /上書きしない/)
  assert.throws(() => run(["preview", "nope"], { cwd: dir }), /テーマか部品の id/)
  const text = run(["preview", "quantity", "--text"], { cwd: dir })
  for (const word of ["増減ボタン", "向く:", "見本（任意、開くと外部に接続する）: Odometer Stepper https://", "録画"]) assert.ok(text.includes(word), word)
})

test("選び直しても、指定しなかった動き、画面、理由は残る", () => {
  const dir = temp()
  pick(dir, "confirm-delete=undo", { by: "user", animation: "reduced", screen: "出荷入力", reason: "よく使う" })
  // 画面の命令のように、動きを指定せず案を変える
  pick(dir, "confirm-delete=dialog", { by: "user", replace: true })
  const { decidedAt, ...kept } = saved(dir).choices["confirm-delete"]
  assert.deepEqual(kept, { variant: "dialog", by: "user", animation: "reduced", screen: "出荷入力" })
  // 同じ案のまま動きだけを変えるときは、理由も残る
  pick(dir, "loading=spinner", { by: "user", reason: "短い処理" })
  pick(dir, "loading=spinner", { by: "user", animation: "none", replace: true })
  assert.deepEqual([saved(dir).choices.loading.reason, saved(dir).choices.loading.animation], ["短い処理", "none"])
  // AIの選択を利用者が認めても、動きは残り、AIの理由は利用者の理由にしない
  pick(dir, "copy-feedback=icon", { by: "ai", reason: "狭い", animation: "reduced" })
  pick(dir, "copy-feedback=icon")
  const confirmed = saved(dir).choices["copy-feedback"]
  assert.deepEqual([confirmed.by, confirmed.animation, confirmed.reason], ["user", "reduced", undefined])
})

test("decide は、部品の id からテーマを引く。案のない部品は、聞かないと知らせる", () => {
  const dir = temp()
  const plan = JSON.parse(run(["decide", "hold-button", "data-table", "--screen", "出荷入力", "--json"], { cwd: dir }))
  assert.deepEqual([plan.ask.flatMap(ids), plan.none], [["confirm-delete"], ["data-table"]])
  assert.match(run(["decide", "data-table"], { cwd: dir }), /比べる案がないので、聞かない: data-table/)
  assert.throws(() => run(["decide", "nope"], { cwd: dir }), /知らないテーマか部品の id/)
  assert.throws(() => run(["decide"], { cwd: dir }), /テーマを指定する/)
  assert.ok(!existsSync(file(dir)))
})

test("preview は、印の文字列を含むだけのファイルを上書きしない。choices --check は書き換えない", () => {
  const dir = temp()
  const source = readFileSync(join(root, "design/packages/init/bin/preview.mjs"), "utf8")
  writeFileSync(join(dir, "code.mjs"), source)
  writeFileSync(join(dir, "note.html"), "<p>印は <!-- business-ui-preview --> と書く</p>\n")
  for (const name of ["code.mjs", "note.html"]) assert.throws(() => run(["preview", "--out", name], { cwd: dir }), /上書きしない/, name)
  assert.equal(readFileSync(join(dir, "code.mjs"), "utf8"), source)
  run(["preview"], { cwd: dir })
  run(["preview"], { cwd: dir })
  for (const flag of [["--mode", "auto"], ["--animation", "none"]]) assert.throws(() => run(["choices", "--check", ...flag], { cwd: dir }), /一緒に使わない/)
  assert.ok(!existsSync(file(dir)))
})

test("同じ案でも、画面名と理由の書き換えは --replace で反映し、同じ内容の再保存は変えない", () => {
  const dir = temp()
  const options = { by: "user", screen: "old", reason: "r1", animation: "reduced" }
  pick(dir, "confirm-delete=undo", options)
  const before = readFileSync(file(dir), "utf8")
  for (const again of [options, { by: "user" }, { by: "user", screen: "old" }, { by: "user", reason: " r1 " }, { ...options, replace: true }])
    assert.deepEqual(pick(dir, "confirm-delete=undo", again).unchanged, ["confirm-delete"], JSON.stringify(again))
  for (const change of [{ screen: "new" }, { reason: "r2" }]) assert.throws(() => pick(dir, "confirm-delete=undo", { by: "user", ...change }), /--replace/)
  assert.equal(readFileSync(file(dir), "utf8"), before)
  // 片方だけを書き換えても、ほかの項目は残る
  pick(dir, "confirm-delete=undo", { by: "user", screen: "new", replace: true })
  const kept = () => { const { decidedAt, ...rest } = saved(dir).choices["confirm-delete"]; return rest }
  assert.deepEqual(kept(), { variant: "undo", by: "user", reason: "r1", animation: "reduced", screen: "new" })
  assert.deepEqual(pick(dir, "confirm-delete=undo", { by: "user", reason: "r2", replace: true }).saved, ["confirm-delete"])
  assert.deepEqual(kept(), { variant: "undo", by: "user", reason: "r2", animation: "reduced", screen: "new" })
})
