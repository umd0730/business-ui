// 実用と演出の区分、系統、外部の見本の記録
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { load, run, search, searchExternal } from "../init/bin/business-ui.mjs"
import { FRESH, HELD, LOOKS, NOUNS, QUALITY } from "./quality.mjs"
import { validate } from "./schema.mjs"
import { tempDir } from "./temp.mjs"

const root = fileURLToPath(new URL("../../..", import.meta.url))
const json = (f) => JSON.parse(readFileSync(join(root, "design/packages/init/catalog", f), "utf8"))
const catalog = json("components.json"), external = json("external.json"), { families } = json("families.json"), samples = json("samples.json")
const all = [...catalog.items, ...external.items]
const { records, externals } = load()
const cwd = tempDir("bui-effects-")
const read = (...args) => JSON.parse(run([...args, "--json"], { cwd }))
const parts = (found) => [found.results, found.alternates, found.references, found.referenceAlternates].flat()

test("全650件に段階と系統が1つずつあり、従来の用途も読める", () => {
  assert.equal(all.length, 650)
  const counts = Object.fromEntries([...Map.groupBy(all, (item) => item.tier)].map(([tier, items]) => [tier, items.length]))
  assert.deepEqual(counts, { standard: 443, enhanced: 117, expressive: 90 })
  for (const item of all) {
    assert.ok(["practical", "effect"].includes(item.purpose), item.id)
    assert.ok(Object.hasOwn(families, item.family), `${item.id}: ${item.family}`)
  }
  // 区分を変えるときは、1件ずつ確かめる
  assert.equal(all.filter((i) => i.purpose === "effect").length, 109)
  for (const id of Object.keys(families)) assert.ok(all.some((i) => i.family === id), `空の系統: ${id}`)
  validate(json("families.schema.json"), json("families.json"))
})

test("操作や状態を伝える表現と、印象を作る表現は別の段階になる", () => {
  const tier = (id) => all.find((i) => i.id === id).tier
  for (const id of ["button", "basic-table", "input", "badge"]) assert.equal(tier(id), "standard", id)
  for (const id of ["toast", "hold-button", "copy-button", "rolling-number", "sortable-list", "row-reorder-animation", "change-trace", "skeleton", "spinner", "progress", "affectui-number-ticker", "magicui-animated-circular-progress-bar", "magicui-scroll-progress", "motionprimitives-transition-panel", "magicui-iphone", "magicui-hero-video-dialog"]) assert.equal(tier(id), "enhanced", id)
  for (const id of ["magicui-confetti", "magicui-particles", "magicui-aurora-text", "magicui-border-beam", "magicui-smooth-cursor", "affectui-cover-flow", "magicui-marquee", "magicui-noise-texture", "magicui-dotted-map"]) assert.equal(tier(id), "expressive", id)
})

test("選択位置の移動、待機、幅の変更、開閉の動きは提供元をまたいで Enhanced にする", () => {
  const tiers = new Map(all.map((r) => [r.id, r.tier]))
  for (const id of [
    "motion-highlight", "mantine-floating-indicator", "mantine-segmented-control", "heroui-tabs", "motionprimitives-animated-background",
    "spinner", "mantine-loader", "heroui-spinner", "affectui-spinner",
    "resizable-panels", "mantine-splitter", "affectui-resizable", "table-column-resizing", "aria-resizable-table",
    "recharts-brush-chart", "table-column-ordering", "aria-sheet", "heroui-sheet", "heroui-accordion", "heroui-disclosure",
  ]) assert.equal(tiers.get(id), "enhanced", id)
  for (const id of ["mantine-tabs", "aria-tabs", "tremor-tabs", "mantine-indicator"]) assert.equal(tiers.get(id), "standard", id)
})

test("用途は、推奨や禁止の区分を変えない", () => {
  for (const item of external.items) assert.equal(externals.find((r) => r.id === item.id).status, "reference", item.id)
  // 演出を含めても、参考と禁止は推奨の枠に出ない
  for (const text of ["アニメーション", "装飾", "ガラス"]) for (const r of search(records, text, { withEffects: true, limit: 500, alternateLimit: 500 }).results) assert.ok(!["reference", "avoid"].includes(r.status), r.id)
})

test("既定、演出専用、全段階の絞り込みが検索、一覧、補欠候補にかかる", () => {
  const texts = [...QUALITY.map(([t]) => t), ...HELD.map(([t]) => t), ...FRESH.map(([t]) => t), ...LOOKS.map((l) => l + NOUNS[0]), "紙吹雪", "背景", "文字", "光", "カーソル", "Magic UI", "AffectUI", "アニメーション"]
  for (const text of texts) for (const extra of [[], ["--all"]]) {
    const found = read("search", text, "--limit", "500", ...extra)
    for (const r of parts(found)) assert.notEqual(r.tier, "expressive", `${text}: ${r.id}`)
    assert.equal(found.effects.included, false)
    assert.equal(found.effects.mode, "practical")
    for (const r of parts(read("search", text, "--effects", "--limit", "500", ...extra))) assert.equal(r.tier, "expressive", `${text}: ${r.id}`)
  }
  for (const args of [["list"], ["list", "--all"], ["list", "--source", "magic-ui"], ["list", "--category", "background"], ["list", "--motion", "smooth"], ["list", "--family", "light"]]) {
    const found = read(...args)
    for (const r of parts(found)) assert.notEqual(r.tier, "expressive", `${args.join(" ")}: ${r.id}`)
    const expressive = read(...args, "--effects")
    const combined = read(...args, "--with-effects")
    assert.deepEqual(expressive.effects, { mode: "expressive", included: true, hidden: 0 })
    assert.deepEqual(combined.effects, { mode: "all", included: true, hidden: 0 })
    for (const r of parts(expressive)) assert.equal(r.tier, "expressive", r.id)
    assert.equal(combined.total + combined.referenceTotal, found.total + found.referenceTotal + expressive.total + expressive.referenceTotal, args.join(" "))
    assert.equal(found.effects.hidden, expressive.total + expressive.referenceTotal)
  }
  for (const [text, id] of [["紙吹雪", "magicui-confetti"], ["点描の地図", "magicui-dotted-map"], ["演出", "magicui-noise-texture"]]) {
    assert.ok(parts(read("search", text, "--effects", "--limit", "100")).some((r) => r.id === id), text)
  }
  for (const [text, id] of [["NumberFlow", "rolling-number"], ["スマホ枠", "magicui-iphone"], ["動画を開く見出し画像", "magicui-hero-video-dialog"], ["transition-panel", "motionprimitives-transition-panel"]]) {
    assert.ok(parts(read("search", text)).some((r) => r.id === id && r.tier === "enhanced"), text)
    assert.ok(!parts(read("search", text, "--effects")).some((r) => r.id === id), text)
  }
  assert.throws(() => read("search", "紙吹雪", "--effects", "--with-effects"), /同時に指定できない/)
})

test("参考・禁止と系統の非表示件数は、同じ段階で --all にすると増える候補を数える", () => {
  for (const flags of [[], ["--effects"], ["--with-effects"]]) {
    const args = ["list", ...flags]
    const found = read(...args)
    const expanded = read(...args, "--all")
    assert.equal(found.hidden, expanded.total - found.total, flags.join(" "))
    const [family] = read("family", "button", ...flags)
    const [withAll] = read("family", "button", ...flags, "--all")
    assert.equal(family.referenceHidden + family.avoidHidden, withAll.members.length - family.members.length, flags.join(" "))
  }
  for (const args of [["list", "--effects"], ["search", "--effects"], ["family", "button", "--effects"]]) assert.doesNotMatch(run(args, { cwd }), /--all で出す/, args.join(" "))
  assert.throws(() => read("search", "--with-effects"), /list --with-effects/)
  assert.ok(read("list", "--with-effects", "--all").references.length)
})

test("演出だけを頼む言い方と、演出が中心の言葉には、--effects を案内する", () => {
  for (const text of ["演出", "装飾", "派手な演出", "エフェクト"]) {
    const found = read("search", text)
    assert.deepEqual(parts(found), [], text)
    assert.match(found.effects.notice, /--effects/, text)
  }
  for (const text of ["紙吹雪", "マーキー", "パーティクル"]) {
    const found = read("search", text)
    assert.match(found.effects.notice ?? "", /--effects/, text)
    assert.match(run(["search", text], { cwd }), /--effects/, text)
  }
  // 業務の言葉は、案内を出さず、実用の部品がそのまま出る
  for (const [text, id] of [["担当者を並べ替える", "sortable-list"], ["稼働率", "operating-rate"], ["異常履歴", "anomaly-history"], ["数値が変わる動き", "rolling-number"]]) assert.equal(read("search", text).results[0].id, id, text)
  assert.ok(read("search", "ガラス").references.some((r) => r.id === "affectui-tooltip"))
})

test("実用だけの検索でも、業務の問いの上位5件は変わらない", () => {
  const practical = new Set(all.filter((i) => i.tier !== "expressive").map((i) => i.id))
  const missed = QUALITY.flatMap(([text, main, reference]) => {
    const found = [search(records, text, { limit: 5 }), searchExternal(externals, records, text, { limit: 5 })].map((f) => [...f.results, ...f.alternates].slice(0, 5).map((r) => r.id))
    return [[main, found[0]], [reference, found[1]]].filter(([id, ids]) => id && practical.has(id) && !ids.includes(id)).map(([id]) => `${text}: ${id}`)
  })
  assert.deepEqual(missed, [])
})

test("系統から、似た候補、版違い、見本が引ける", () => {
  const view = JSON.parse(run(["family", "confirm", "--json"], { cwd }))
  assert.deepEqual(view[0].members.map((r) => r.id).sort(), ["affectui-decision-inbox", "alert-dialog", "hold-button", "undo-redo"])
  assert.ok(view[0].members.every((r) => r.family === "confirm"))
  const text = run(["family", "confirm", "copy"], { cwd })
  for (const word of ["版違い: decision-inbox（classic）", "見本: Hold to Confirm（UI Moments） https://guanmo-ai.github.io/ui-moments/#hold-confirm", "系統 copy:", "preview confirm-delete"]) assert.ok(text.includes(word), word)
  assert.match(run(["family"], { cwd }), /^button +ボタン（Standard \d+件、Enhanced \d+件）/m)
  assert.match(run(["family"], { cwd }), /演出だけの系統\d+件は出していない/)
  assert.doesNotMatch(run(["family"], { cwd }), /^background /m)
  assert.match(run(["family", "--effects"], { cwd }), /^background .*Expressive \d+件/m)
  assert.match(run(["family", "background"], { cwd }), /演出の\d+件は出していない/)
  assert.throws(() => run(["family", "nope"], { cwd }), /知らない系統/)
  const [practical] = read("family", "button")
  const [expressive] = read("family", "button", "--effects")
  const [combined] = read("family", "button", "--with-effects")
  assert.ok(practical.members.every((r) => r.tier !== "expressive"))
  assert.ok(expressive.members.length && expressive.members.every((r) => r.tier === "expressive" && r.status === "reference"))
  assert.deepEqual(combined.members.map((r) => r.id).sort(), [...practical.members, ...expressive.members].map((r) => r.id).sort())
  for (const r of parts(read("search", "ボタン", "--family", "confirm"))) assert.equal(r.family, "confirm", r.id)
  const grouped = read("search", "ボタン", "--group")
  assert.deepEqual(grouped.groups.flatMap((g) => g.members).sort(), parts(grouped).map((r) => r.id).sort())
})

test("見本の名前で探すと対応する部品が先頭に出て、余分な候補は混ざらない", () => {
  const ids = (text) => search(records, text).results.map((r) => r.id)
  assert.deepEqual(ids("Tag input").slice(0, 1), ["tag-input"])
  assert.ok(!ids("Progress bar").some((id) => ["bar-line-chart", "bulk-bar"].includes(id)), ids("Progress bar").join())
  assert.equal(ids("Progress bar")[0], "progress")
  assert.ok(["stepper", "number-field"].includes(ids("Odometer Stepper")[0]))
  assert.deepEqual(ids("Download Ring").sort(), ["button", "progress"])
})

test("外部の見本は、公式のリンクと権利の記録だけを持つ", () => {
  validate(json("samples.schema.json"), samples)
  // 権利台帳と、版と確認日がそろっている。配布パッケージに入る側にも同じ台帳が要る
  for (const path of ["../../THIRD_PARTY_NOTICES.md", "../init/THIRD_PARTY_NOTICES.md"]) {
    const ledger = readFileSync(new URL(path, import.meta.url), "utf8")
    for (const source of Object.values(samples.sources)) {
      for (const word of [source.name, source.checkedAt, source.commit, source.terms]) if (word && !(word === source.terms && source.commit)) assert.ok(ledger.includes(word), `${path}: ${source.name} の ${word}`)
    }
    for (const word of ["Fluent UI", "Astryx"]) assert.ok(ledger.includes(word), `${path}: ${word}`)
  }
  assert.match(run(["show", "copy-button"], { cwd }), /Copy button（interior\.dev、作者 ozzy \(ddoemonn\)、ライセンス MIT、確認 2026-12-31）/)
  assert.match(run(["show", "copy-button"], { cwd }), /Copy Button（UI Moments、作者 观默 \(Guanmo\)、ライセンス MIT、確認 2026-12-31）/)
  const ids = new Set(all.map((i) => i.id))
  assert.equal(new Set(samples.links.map((l) => l.id)).size, samples.links.length)
  for (const link of samples.links) {
    for (const target of link.targets) assert.ok(ids.has(target), `${link.id}: ${target}`)
    const source = samples.sources[link.source]
    assert.ok(source, `${link.id}: 配布元`)
    // 権利を確かめた配布元は、ライセンス、作者、固定したコミットを持つ
    for (const key of ["license", "author", "checkedAt", "terms", "repository", "commit"]) assert.ok(source[key], `${link.id}: ${key}`)
    assert.match(source.commit, /^[0-9a-f]{40}$/)
    assert.ok(link.code.includes(source.commit), link.id)
  }
  // 画像や動画は配らない
  assert.deepEqual(readdirSync(join(root, "design/packages/init/catalog"), { recursive: true }).filter((f) => /\.(png|jpe?g|gif|webp|mp4|webm|mov)$/i.test(f)), [])
  const text = run(["show", "copy-button"], { cwd })
  for (const word of ["動く見本（開くと外部に接続する。コードは写していない）", "作者 观默 (Guanmo)、ライセンス MIT、確認 2026-12-31", "見本: https://www.interior.dev/docs/copy-button"]) assert.ok(text.includes(word), word)
  assert.match(run(["show", "drawer"], { cwd }), /動きを減らす設定への対応なし/)
  assert.ok(read("search", "Odometer Stepper").results.some((r) => r.id === "stepper"))
})

test("演出の部品は、id を指定すれば詳細が出て、演出と分かる", () => {
  assert.match(run(["show", "magicui-confetti"], { cwd }), /^【参考】[^\n]*\n【演出】/)
})
