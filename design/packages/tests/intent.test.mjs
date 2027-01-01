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
  const known = new Map([...json("components.json").items, ...json("external.json").items].map((i) => [i.id, i]))
  assert.deepEqual(Object.keys(data.items).filter((id) => !known.has(id)), [])
  for (const [name, entry] of [...Object.entries(data.families), ...Object.entries(data.items)]) {
    for (const intent of entry.intents ?? []) assert.ok(Object.hasOwn(data.intents, intent), `${name}: ${intent}`)
    if (entry.display) assert.ok(Object.hasOwn(data.displays, entry.display), `${name}: ${entry.display}`)
  }
  const { records, externals } = load({ cwd })
  for (const r of [...records, ...externals]) {
    assert.ok(Array.isArray(r.intents), r.id)
    if (!["utility", "library"].includes(r.family)) assert.ok(r.intents.length, r.id)
  }
  const by = (id) => records.find((r) => r.id === id) ?? externals.find((r) => r.id === id)
  assert.equal(by("disclosure").display, "reference")
  assert.equal(by("mantine-tour").display, "first")
  assert.equal(by("toast").display, "conditional")
  assert.deepEqual(by("magicui-globe").intents, ["showcase"])
  assert.deepEqual(by("kpi-card").intents, ["monitor"])
  for (const id of data.showcase.experience) assert.ok(["standard", "enhanced"].includes(known.get(id)?.tier), id)
  for (const id of data.showcase["first-impression"]) assert.equal(known.get(id)?.tier, "expressive", id)
})

test("意図だけの検索は、向く候補を出す。showcase は演出も検索する", () => {
  const show = searcher.search({ intent: "showcase" })
  assert.equal(show.intent.id, "showcase")
  assert.equal(show.effects.included, true)
  assert.ok(show.results.length && show.results.every((r) => r.fitsIntent && r.intents.includes("showcase")))
  assert.ok(show.references.every((r) => r.status === "reference" && r.fitsIntent))
  const [impression, experience] = show.showcase
  assert.equal(impression.role, "first-impression")
  assert.ok(impression.references.every((r) => r.tier === "expressive" && r.status === "reference"))
  assert.ok(impression.references.some((r) => Array.isArray(r.attributes.motion) && !r.attributes.motion.length), "静的な装飾も出す")
  assert.ok(new Set(impression.references.map((r) => r.family)).size > 2)
  assert.equal(experience.role, "experience")
  assert.ok(experience.results.some((r) => r.id === "image-zoom"))
  assert.ok(experience.references.some((r) => r.id === "magicui-hero-video-dialog"))
  assert.ok(experience.references.some((r) => r.id === "motionprimitives-image-comparison"))
  assert.ok([...experience.results, ...experience.references].every((r) => r.tier !== "expressive" && r.family !== "metric"))
  for (const intent of ["monitor", "input", "browse"]) {
    const r = searcher.search({ intent })
    assert.equal(r.effects.included, false, intent)
    assert.ok(r.results.length && r.results.every((x) => x.fitsIntent && x.tier !== "expressive"), intent)
    assert.ok(r.references.every((x) => x.tier !== "expressive"), intent)
    assert.equal(r.showcase, undefined)
  }
  assert.deepEqual(searcher.search({ intent: "showcase", effects: false }).showcase.map((s) => s.role), ["experience"])
  assert.deepEqual(searcher.search({ intent: "showcase", effects: true }).showcase.map((s) => s.role), ["first-impression"])
  assert.ok(searcher.search({ intent: "showcase", all: true }).results.length)
})

test("用途を割り当てた参考部品を役割から探せる", () => {
  const refs = (request) => searcher.search({ command: "list", kind: "external", ...request }).references
  for (const id of ["magicui-progressive-blur", "motionprimitives-progressive-blur", "magicui-highlighter"]) assert.ok(ids(refs({ intent: "browse" })).includes(id), id)
  for (const id of ["affectui-empty-calendar", "motionprimitives-text-morph", "motionprimitives-text-shimmer"]) assert.ok(ids(refs({ intent: "monitor" })).includes(id), id)
  const experience = refs({ intent: "showcase", focus: "experience" })
  for (const id of ["magicui-bento-grid", "magicui-tweet-card", "magicui-client-tweet-card"]) assert.ok(experience.some((r) => r.id === id && r.status === "reference"), id)
  const quotes = searcher.search({ query: "利用者の声", intent: "showcase", focus: "experience" }).references
  assert.deepEqual(ids(quotes).sort(), ["magicui-client-tweet-card", "magicui-tweet-card"])
})

test("紹介全体の語句は、提供元と見た目の条件を保って紹介に向く候補を出す", () => {
  const examples = [
    ["高級感のある製品紹介", ["luxury"]],
    ["製品紹介の高級感", ["luxury"]],
    ["ファーストビュー", []],
    ["おしゃれなファーストビュー", ["refined", "modern"]],
    ["Magic UI のファーストビュー", [], "magic-ui"],
    ["ランディングページ", []],
    ["洗練された製品紹介", ["refined"]],
    ["ガラスの製品紹介", ["glass"]],
    ["製品紹介ページ", []],
    ["Magic UI 製品紹介", [], "magic-ui"],
    ["Magic UI の高級感のある製品紹介ページ", ["presentation", "luxury"], "magic-ui"],
  ]
  for (const [query, facets, source] of examples) {
    const response = searcher.search({ query, intent: "showcase", limit: 100 })
    assert.deepEqual(response.facets.flatMap((f) => f.values), facets, query)
    const rows = [...response.results, ...response.alternates, ...response.references, ...response.referenceAlternates]
    assert.ok(rows.length, query)
    assert.ok(rows.every((r) => r.fitsIntent && (!source || r.sourceId === source)), query)
    assert.ok(response.showcase[0].references.length, query)
  }
  const text = run(["search", "Magic UI 製品紹介", "--intent", "showcase", "--limit", "100"], { cwd })
  assert.doesNotMatch(text, /ほかに言葉が合う候補|affectui-|motionprimitives-/)
  assert.match(run(["search", "Magic UI 製品紹介", "--intent", "showcase", "--source", "affectui"], { cwd }), /言葉の提供元（magic-ui）と --source（affectui）が違う/)
  const combined = searcher.search({ query: "Magic UI と AffectUI の製品紹介", intent: "showcase", limit: 100 })
  assert.deepEqual([...new Set(combined.references.map((r) => r.sourceId))].sort(), ["affectui", "magic-ui"])
  assert.ok(combined.references.every((r) => r.fitsIntent))
  const { records, externals } = searcher.catalog
  const direct = searchExternal(externals, records, "Magic UI 製品紹介", { intent: "showcase", withEffects: true, limit: 100 })
  assert.ok(direct.results.length && direct.results.every((r) => r.sourceId === "magic-ui" && r.intents.includes("showcase")))
})

test("紹介の2枠は、同じ言葉でも独立した件数と条件で探せる", () => {
  const overview = searcher.search({ query: "製品紹介", intent: "showcase", limit: 1 })
  assert.deepEqual(overview.showcase.map((s) => s.references.length), [1, 1])
  const styled = searcher.search({ query: "おしゃれな製品紹介", intent: "showcase", limit: 1 })
  assert.equal(styled.facets[0].axis, "impression")
  assert.deepEqual(styled.showcase.map((s) => s.references.length), [1, 1])
  assert.ok(styled.showcase.every((s) => s.references.every((r) => r.showcaseRole === s.role)))
  const query = { query: "動画", intent: "showcase", limit: 1, source: "magic-ui" }
  const dual = searcher.search(query)
  assert.deepEqual(dual.showcase.map((s) => ids(s.references)), [["magicui-video-text"], ["magicui-hero-video-dialog"]])
  for (const s of dual.showcase) {
    const focused = searcher.search({ ...query, focus: s.role })
    assert.deepEqual(focused.showcase, [s])
    assert.deepEqual(focused.references, s.references)
  }
  const text = run(["search", "動画", "--intent", "showcase", "--limit", "1"], { cwd })
  assert.match(text, /第一印象を作る演出[\s\S]*magicui-video-text[\s\S]*製品を使う体験[\s\S]*magicui-hero-video-dialog/)
  assert.throws(() => searcher.search({ query: "動画", intent: "monitor", focus: "experience" }), /--focus は --intent showcase と/)
  assert.throws(() => searcher.search({ intent: "showcase", focus: "hero" }), /--focus は first-impression、experience/)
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
    const missed = externals.filter((r) => searchExternal(externals, records, r.id, { intent, withEffects: true }).results[0]?.id !== r.id)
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
