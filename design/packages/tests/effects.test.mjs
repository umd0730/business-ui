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

test("全288件に、用途と系統が1つずつある", () => {
  assert.equal(all.length, 288)
  for (const item of all) {
    assert.ok(["practical", "effect"].includes(item.purpose), item.id)
    assert.ok(Object.hasOwn(families, item.family), `${item.id}: ${item.family}`)
  }
  // 区分を変えるときは、1件ずつ確かめる
  assert.equal(all.filter((i) => i.purpose === "effect").length, 96)
  for (const id of Object.keys(families)) assert.ok(all.some((i) => i.family === id), `空の系統: ${id}`)
  validate(json("families.schema.json"), json("families.json"))
})

test("状態の知らせと操作の補助は、動いても実用。装飾は演出", () => {
  const purpose = (id) => all.find((i) => i.id === id).purpose
  for (const id of ["toast", "hold-button", "copy-button", "rolling-number", "change-trace", "skeleton", "spinner", "progress", "affectui-number-ticker", "magicui-animated-circular-progress-bar", "magicui-scroll-progress"]) assert.equal(purpose(id), "practical", id)
  for (const id of ["magicui-confetti", "magicui-particles", "magicui-aurora-text", "magicui-border-beam", "magicui-smooth-cursor", "magicui-iphone", "affectui-cover-flow", "magicui-marquee", "liquid-glass", "react-bits"]) assert.equal(purpose(id), "effect", id)
})

test("用途は、推奨や禁止の区分を変えない", () => {
  for (const item of external.items) assert.equal(externals.find((r) => r.id === item.id).status, "reference", item.id)
  for (const id of ["liquid-glass", "react-bits", "animate-ui"]) assert.equal(records.find((r) => r.id === id).status, "avoid", id)
  // 演出を含めても、参考と禁止は推奨の枠に出ない
  for (const text of ["アニメーション", "装飾", "ガラス"]) for (const r of [...search(records, text, { effects: true, limit: 500, alternateLimit: 500 }).results]) assert.ok(!["reference", "avoid"].includes(r.status), r.id)
})

test("既定の検索、一覧、補欠候補、JSONに、演出が出ない。--effects で出る", () => {
  const texts = [...QUALITY.map(([t]) => t), ...HELD.map(([t]) => t), ...FRESH.map(([t]) => t), ...LOOKS.map((l) => l + NOUNS[0]), "紙吹雪", "背景", "文字", "光", "カーソル", "Magic UI", "AffectUI", "アニメーション"]
  for (const text of texts) for (const extra of [[], ["--all"]]) {
    const found = read("search", text, "--limit", "500", ...extra)
    for (const r of parts(found)) assert.equal(r.purpose, "practical", `${text}: ${r.id}`)
    assert.equal(found.effects.included, false)
  }
  for (const args of [["list"], ["list", "--all"], ["list", "--source", "magic-ui"], ["list", "--category", "background"], ["list", "--motion", "smooth"], ["list", "--family", "light"]]) {
    const found = read(...args)
    for (const r of parts(found)) assert.equal(r.purpose, "practical", `${args.join(" ")}: ${r.id}`)
    const withEffects = read(...args, "--effects")
    assert.equal(withEffects.effects.included, true)
    assert.equal(withEffects.total + withEffects.referenceTotal, found.total + found.referenceTotal + found.effects.hidden, args.join(" "))
  }
  assert.ok(parts(read("search", "紙吹雪", "--effects")).some((r) => r.id === "magicui-confetti"))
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
  const practical = new Set(all.filter((i) => i.purpose === "practical").map((i) => i.id))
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
  assert.match(run(["family"], { cwd }), /^button +ボタン（実用 \d+件、演出 \d+件）/m)
  assert.match(run(["family"], { cwd }), /演出だけの系統\d+件は出していない/)
  assert.doesNotMatch(run(["family"], { cwd }), /^background /m)
  assert.match(run(["family", "--effects"], { cwd }), /^background .*演出 \d+件/m)
  assert.match(run(["family", "background"], { cwd }), /演出の\d+件は出していない/)
  assert.throws(() => run(["family", "nope"], { cwd }), /知らない系統/)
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
    for (const word of ["Fluent UI", "Astryx", "再利用できるライセンスはない", "Interior Pro"]) assert.ok(ledger.includes(word), `${path}: ${word}`)
  }
  // 掲載元と配布元が違う見本は、作者とライセンスが配布元のものだと分かる
  assert.match(run(["show", "copy-button"], { cwd }), /Copy button（Screenrove に掲載。配布元 interior\.dev の作者 ozzy \(ddoemonn\)、配布元のライセンス MIT、確認 2026-12-31）/)
  assert.match(run(["show", "copy-button"], { cwd }), /Copy Button（UI Moments、作者 观默 \(Guanmo\)、ライセンス MIT、確認 2026-12-31）/)
  const ids = new Set(all.map((i) => i.id))
  assert.equal(new Set(samples.links.map((l) => l.id)).size, samples.links.length)
  for (const link of samples.links) {
    for (const target of link.targets) assert.ok(ids.has(target), `${link.id}: ${target}`)
    const source = samples.sources[link.upstream ?? link.source]
    assert.ok(source, `${link.id}: 配布元`)
    // 権利を確かめた配布元は、ライセンス、作者、固定したコミットを持つ
    for (const key of ["license", "author", "checkedAt", "terms", "repository", "commit"]) assert.ok(source[key], `${link.id}: ${key}`)
    assert.match(source.commit, /^[0-9a-f]{40}$/)
    assert.ok(link.code.includes(source.commit), link.id)
  }
  // Screenrove からは、リンクだけ。上流の OSS を確かめたものに限る
  for (const link of samples.links.filter((l) => l.source === "screenrove")) {
    assert.match(link.url, /^https:\/\/screenrove\.com\/motion\/[a-z0-9-]+$/)
    assert.ok(link.upstream && samples.sources[link.upstream].license, link.id)
  }
  assert.equal(samples.sources.screenrove.license, null)
  // 画像や動画は配らない
  assert.deepEqual(readdirSync(join(root, "design/packages/init/catalog"), { recursive: true }).filter((f) => /\.(png|jpe?g|gif|webp|mp4|webm|mov)$/i.test(f)), [])
  const text = run(["show", "copy-button"], { cwd })
  for (const word of ["動く見本（開くと外部に接続する。コードは写していない）", "作者 观默 (Guanmo)、ライセンス MIT、確認 2026-12-31", "https://screenrove.com/motion/interior-copy-button", "配布元: https://www.interior.dev/docs/copy-button"]) assert.ok(text.includes(word), word)
  assert.match(run(["show", "drawer"], { cwd }), /動きを減らす設定への対応なし/)
  assert.ok(read("search", "Odometer Stepper").results.some((r) => r.id === "stepper"))
})

test("演出の部品は、id を指定すれば詳細が出て、演出と分かる", () => {
  assert.match(run(["show", "magicui-confetti"], { cwd }), /^【参考】[^\n]*\n【演出】/)
  assert.match(run(["show", "react-bits"], { cwd }), /^【禁止】[^\n]*\n【演出】/)
})
