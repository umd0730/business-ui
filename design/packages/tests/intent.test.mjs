// 用途の意図と表示方法のデータと、--intent の検索
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { createSearcher, load, run, searchExternal } from "../init/bin/business-ui.mjs"
import { validate } from "./schema.mjs"
import { tempDir } from "./temp.mjs"

const json = (file) => JSON.parse(readFileSync(new URL(`../init/catalog/${file}`, import.meta.url), "utf8"))
const data = json("intents.json")
const cwd = tempDir("bui-intent-")
const searcher = createSearcher({ local: false, cwd })
const ids = (list) => list.map((r) => r.id)

test("すべての系統に意図があり、値と上書きの id は実在する", () => {
  validate(json("intents.schema.json"), data)
  assert.deepEqual(Object.keys(data.families).sort(), Object.keys(json("families.json").families).sort())
  const known = new Set([...json("components.json").items, ...json("external.json").items].map((i) => i.id))
  assert.deepEqual(Object.keys(data.items).filter((id) => !known.has(id)), [])
  for (const [name, entry] of [...Object.entries(data.families), ...Object.entries(data.items)]) {
    for (const intent of entry.intents ?? []) assert.ok(Object.hasOwn(data.intents, intent), `${name}: ${intent}`)
    if (entry.display) assert.ok(Object.hasOwn(data.displays, entry.display), `${name}: ${entry.display}`)
  }
  const { records, externals } = load({ cwd })
  for (const r of [...records, ...externals]) assert.ok(Array.isArray(r.intents), r.id)
  const by = (id) => records.find((r) => r.id === id) ?? externals.find((r) => r.id === id)
  assert.equal(by("disclosure").display, "reference")
  assert.equal(by("mantine-tour").display, "first")
  assert.equal(by("toast").display, "conditional")
  assert.deepEqual(by("magicui-globe").intents, ["showcase"])
  // 用途の属性が presentation の部品は、紹介向けにも数える
  assert.ok(by("kpi-card").intents.includes("showcase"))
})

test("意図だけの検索は、向く候補を出す。showcase は演出も検索する", () => {
  const show = searcher.search({ intent: "showcase" })
  assert.equal(show.intent.id, "showcase")
  assert.equal(show.effects.included, true)
  assert.ok(show.results.length && show.results.every((r) => r.fitsIntent && r.intents.includes("showcase")))
  assert.ok(show.references.some((r) => r.purpose === "effect"))
  assert.ok(show.references.every((r) => r.status === "reference" && r.fitsIntent))
  assert.ok(new Set(show.references.map((r) => r.family)).size > 2, "1つの系統に偏らない")
  for (const intent of ["monitor", "input", "browse"]) {
    const r = searcher.search({ intent })
    assert.equal(r.effects.included, false, intent)
    assert.ok(r.results.length && r.results.every((x) => x.fitsIntent && x.purpose !== "effect"), intent)
    assert.ok(r.references.every((x) => x.purpose !== "effect"), intent)
  }
  assert.equal(searcher.search({ intent: "showcase", effects: false }).references.some((r) => r.purpose === "effect"), false)
  assert.ok(searcher.search({ intent: "showcase", all: true }).results.length)
})

test("言葉と併せると、向く候補を先にして、ほかも残す。件数で切る前に並べる", () => {
  const all = searcher.search({ query: "グラフ", limit: 40 })
  const shown = searcher.search({ query: "グラフ", intent: "showcase", limit: 40 })
  assert.ok(ids(all.results).every((id) => ids(shown.results).includes(id)), "候補を外さない")
  const fits = shown.results.map((r) => r.fitsIntent)
  assert.ok(fits.includes(true) && fits.includes(false))
  assert.ok(fits.lastIndexOf(true) < fits.indexOf(false), "向くものが先")
  const first = searcher.search({ query: "グラフ", intent: "showcase", limit: 1 })
  assert.equal(first.results[0].id, shown.results[0].id)
  // 名前そのもので探したものは、意図に合わなくても先頭
  assert.equal(searcher.search({ query: "signal-chart", intent: "showcase" }).results[0].id, "signal-chart")
  // 意図を指定しなければ、応答の形は変わらない
  assert.equal(all.intent, undefined)
  assert.ok(all.results.every((r) => r.fitsIntent === undefined))
})

test("list、batch、CLI、ヘルプで同じ指定が使える", () => {
  const listed = searcher.search({ command: "list", intent: "input" })
  assert.ok(listed.results.length > 8 && listed.results.every((r) => r.intents.includes("input")))
  const { results } = searcher.batch([{ intent: "monitor" }, { query: "ボタン", intent: "input" }, "稼働率"], {})
  assert.deepEqual(results.map((r) => r.intent?.id), ["monitor", "input", undefined])
  const common = JSON.parse(run(["batch", "ボタン", "--intent", "input"], { cwd }))
  assert.equal(common.results[0].intent.id, "input")
  const one = JSON.parse(run(["search", "ボタン", "--intent", "input", "--json"], { cwd }))
  const { request: _, ...many } = common.results[0]
  assert.deepEqual(many, one)
  assert.match(run(["search", "--intent", "showcase"], { cwd }), /意図: 紹介・体験を見せる[\s\S]*参考の外部部品/)
  assert.match(run(["show", "disclosure"], { cwd }), /表示方法: 参照時/)
  assert.match(run(["--help"], { cwd }), /--intent <showcase=/)
  assert.throws(() => searcher.search({ intent: "sales" }), /--intent は showcase、monitor、input、browse/)
  assert.throws(() => run(["search"], { cwd }), /探す言葉を指定する/)
})

test("id そのもので探した外部部品は、どの意図でも先頭", () => {
  const { records, externals } = load({ cwd })
  for (const intent of Object.keys(data.intents)) {
    const missed = externals.filter((r) => searchExternal(externals, records, r.id, { intent, effects: true }).results[0]?.id !== r.id)
    assert.deepEqual(ids(missed), [], intent)
  }
})

test("list と言葉のない検索は、ほかの条件を重ねても、意図に向くものだけを出す", () => {
  for (const request of [{ command: "list", intent: "input", facets: { motion: "smooth" } }, { command: "list", intent: "showcase", facets: { density: "dense" } }, { intent: "input", facets: { density: "dense" } }]) {
    const r = searcher.search(request)
    const all = [...r.results, ...r.alternates, ...r.references, ...r.referenceAlternates]
    assert.ok(all.length, JSON.stringify(request))
    assert.deepEqual(ids(all.filter((x) => !x.fitsIntent)), [], JSON.stringify(request))
  }
})
