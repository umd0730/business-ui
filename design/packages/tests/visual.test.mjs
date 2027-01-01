import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { AXES, load, matchFacets, parseQuery, run, search, searchExternal, tokenize } from "../init/bin/business-ui.mjs"
import { FRESH, HELD, LOOKS, NOUNS, QUALITY } from "./quality.mjs"
import { tempDir } from "./temp.mjs"
import { validate } from "./schema.mjs"

const root = fileURLToPath(new URL("../../..", import.meta.url))
const cli = join(root, "design/packages/init/bin/business-ui.mjs")
const json = (f) => JSON.parse(readFileSync(join(root, "design/packages/init/catalog", f), "utf8"))
const catalog = json("components.json"), external = json("external.json"), inventory = json("external-inventory.json"), facets = json("facets.json"), oss = json("oss.json")
const { records, externals } = load()
// 検索の精度と条件の扱いは、演出も含めた全部の候補で確かめる。既定（実用だけ）の扱いは choices.test.mjs と effects.test.mjs
const find = (text, options) => {
  const all = { withEffects: true, ...options }
  const main = search(records, text, all), reference = searchExternal(externals, records, text, all)
  // 画面に出る順（条件に合うもの、補欠候補）
  const ids = (found) => [...found.results, ...found.alternates].slice(0, options?.limit ?? Infinity).map((r) => r.id)
  return { main: ids(main), reference: ids(reference), relaxed: main.relaxed, facets: main.facets }
}
const every = (item) => [item, ...(item.variants ?? [])]

test("外部の部品と全数照合の記録が、形式に合う", () => {
  validate(json("external.schema.json"), external)
  validate(json("external-inventory.schema.json"), inventory)
  const ids = [...catalog.items, ...external.items].map((i) => i.id)
  assert.equal(new Set(ids).size, ids.length, "id が重なる")
  for (const item of external.items) {
    assert.ok(Object.hasOwn(catalog.categories, item.category), `${item.id}: ${item.category}`)
    for (const id of item.libraries) assert.ok(oss.items.some((o) => o.id === id), `${item.id}: oss.json にない ${id}`)
  }
})

test("公式の一覧に載るものが、漏れも重なりもなく、収録、版違い、除外に分かれる", () => {
  const { entries, counts, listings } = inventory
  const keys = entries.map((e) => `${e.source}/${e.listing}/${e.name}`)
  assert.equal(new Set(keys).size, keys.length, "同じ行が2回ある")
  const of = (source, list) => entries.filter((e) => e.source === source && list.includes(e.listing))
  const total = (source, part) => listings[source].find((l) => l.url.includes(part)).total
  // Magic UI: registry の全件と、旧版だけの部品
  assert.equal(of("magic-ui", ["registry"]).length, total("magic-ui", "magicui.design/r/registry.json"))
  assert.equal(of("magic-ui", ["registry"]).filter((e) => e.disposition === "included").length, total("magic-ui", "component-index"))
  // AffectUI: llms.txt の全件は収録か除外、registry の全件は収録か版違い
  const listed = of("affectui", ["components", "screens", "blocks", "illustrations", "motion"])
  assert.equal(listed.length, total("affectui", "llms.txt"))
  assert.equal(listed.filter((e) => e.disposition === "included").length + of("affectui", ["registry"]).length, total("affectui", "r/registry.json"))
  for (const e of entries) {
    if (e.disposition === "excluded") assert.ok(inventory.reasons[e.reason], `${e.name}: 除外の理由`)
    else assert.ok(external.items.some((i) => i.id === e.id), `${e.name}: ${e.id} がない`)
  }
  // 収録した部品は、すべて照合の記録にある。版違いは、部品の別の版になっている
  assert.deepEqual(external.items.map((i) => i.id).sort(), entries.filter((e) => e.disposition === "included").map((e) => e.id).sort())
  for (const e of entries.filter((e) => e.disposition === "variant")) {
    const item = external.items.find((i) => i.id === e.id)
    assert.ok([item.name, ...item.variants.map((v) => v.name)].includes(e.name), e.name)
  }
  for (const [source, count] of Object.entries(counts)) {
    const mine = entries.filter((e) => e.source === source)
    assert.equal(count.total, mine.length)
    assert.equal(count.included + count.variant + count.excluded, mine.length)
  }
  // 件数を変えるときは、公式の一覧を確かめ直す（npm run verify:catalog）
  assert.deepEqual(Object.fromEntries(Object.entries(counts).map(([s, c]) => [s, [c.total, c.included, c.variant, c.excluded]])), { "magic-ui": [304, 80, 0, 224], affectui: [128, 75, 53, 0], "motion-primitives": [33, 20, 0, 13], tremor: [39, 23, 0, 16] })
})

test("有料の部品は、収録も記録もしていない", () => {
  assert.ok(!inventory.entries.some((e) => e.reason === "paid" || /^(pro-|mobile$)/.test(e.listing)))
  assert.ok(!Object.hasOwn(inventory.reasons, "paid"))
  for (const item of external.items) assert.doesNotMatch(item.example.join("\n"), /AFFECTUI_TOKEN|pro\.magicui/)
})

test("全部品に5軸があり、動きと表現には根拠の行がある", () => {
  for (const item of catalog.items) assert.deepEqual(Object.keys(item.attributes), AXES, item.id)
  for (const item of external.items) {
    for (const v of every(item)) {
      assert.deepEqual(Object.keys(v.attributes), AXES, item.id)
      for (const axis of ["motion", "expression"]) {
        if (v.attributes[axis] === "unknown") continue
        const tags = v.evidence.filter((e) => e.tag.startsWith(`${axis}.`)).map((e) => e.tag.split(".")[1])
        assert.deepEqual([...tags].sort(), [...v.attributes[axis]].sort(), `${item.id} ${axis}`)
      }
    }
  }
  // 見た目を確かめていないものは、推測で埋めない。禁止の部品は、条件に合わせて出ることがない
  for (const record of records.filter((r) => r.status === "avoid")) for (const axis of AXES) assert.equal(record.attributes[axis], "unknown", `${record.id} ${axis}`)
})

test("条件の言葉は、表記の揺れを含めて読み取る", () => {
  const read = (text) => parseQuery(text).groups.map((g) => `${g.axis}:${g.values.join("|")}`)
  for (const text of ["おしゃれ", "オシャレなUI", "お洒落な画面"]) assert.deepEqual(read(text), ["impression:refined|modern"], text)
  for (const text of ["かっこいい", "カッコいい", "格好いい"]) assert.deepEqual(read(text), ["impression:modern|luxury"], text)
  assert.deepEqual(read("洗練された"), ["impression:refined"])
  assert.deepEqual(read("モダンデザイン"), ["impression:modern"])
  assert.deepEqual(read("高級感のあるボタン"), ["impression:luxury"])
  // 残った言葉は検索に渡る。助詞は分かち書きで落ちる
  assert.deepEqual(tokenize(parseQuery("高級感のあるボタン").rest), ["ボタン"])
  for (const text of ["ガラス", "すりガラス風", "リキッドグラス", "グラスモーフィズム", "ｇｌａｓｓ"]) assert.deepEqual(read(text), ["expression:glass"], text)
  assert.deepEqual(read("グラデ"), ["expression:gradient"])
  assert.deepEqual(read("３Ｄの演出"), ["motion:depth"])
  assert.deepEqual(read("なめらかで弾むUI").sort(), ["motion:bounce", "motion:smooth"])
  assert.deepEqual(read("動きのあるUI"), ["motion:smooth|bounce|follow|depth"])
  assert.deepEqual(read("プレゼン向けのゆったりした部品"), ["usage:presentation", "density:spacious"])
  assert.deepEqual(read("おしゃれなダッシュボード").sort(), ["impression:refined|modern", "usage:dashboard"])
  // 業務の言葉は、条件にしない
  for (const text of ["ダッシュボード", "掲示", "グローバル", "スクール", "稼働率 停止履歴", "担当者を並べ替えたい"]) assert.deepEqual(read(text), [], text)
})

test("代表の問い合わせで、求める部品が上から5件に入る", () => {
  const missed = QUALITY.flatMap(([text, main, reference]) => {
    const found = find(text, { limit: 5 })
    return [main && !found.main.includes(main) && `${text}: 推奨に ${main} がない（${found.main.join("、")}）`, reference && !found.reference.includes(reference) && `${text}: 参考に ${reference} がない（${found.reference.join("、")}）`].filter(Boolean)
  })
  assert.deepEqual(missed, [])
})

test("見た目の言葉は、「UI」だけの検索と違う結果になり、条件に合うものだけを出す", () => {
  const plain = find("UI")
  assert.deepEqual(plain.reference, [])
  const queries = ["おしゃれ", "オシャレなUI", "洗練された", "かっこいい", "モダンなデザイン", "高級感のあるボタン", "ガラス", "動きのあるUI"]
  for (const text of queries) {
    const found = find(text)
    assert.notDeepEqual([found.main, found.reference], [plain.main, plain.reference], text)
    assert.ok(found.reference.length, `${text}: 参考がない`)
    const groups = parseQuery(text).groups
    for (const lane of [search(records, text, { limit: 200 }), searchExternal(externals, records, text, { limit: 200 })]) {
      for (const r of lane.results) assert.equal(matchFacets(r, groups).count, groups.length, `${text}: ${r.id}`)
      // 補欠候補は、どの軸が合わないか、確かめていないかを持つ
      for (const r of lane.alternates) assert.ok(r.unmet.length + r.unverified.length, `${text}: ${r.id}`)
    }
  }
  assert.equal(new Set(["おしゃれ", "洗練された", "かっこいい", "モダンなデザイン", "ガラス", "動きのあるUI"].map((t) => JSON.stringify(find(t)))).size, 6, "言葉が違っても同じ結果")
  assert.deepEqual(find("ガラス").main, [])
  assert.ok(find("高級感のあるボタン").relaxed)
})

test("参考と禁止は推奨の枠に混ざらず、禁止は参考の枠にも出ない", () => {
  const banned = records.filter((r) => r.status === "avoid").map((r) => r.id)
  const texts = [...QUALITY.map(([t]) => t), ...Object.values(facets.axes).flatMap((a) => Object.values(a.values).map((v) => v.label)), "Liquid Glass", "React Bits", "アニメーション"]
  for (const text of texts) {
    const main = search(records, text, { limit: 500, alternateLimit: 500 }), reference = searchExternal(externals, records, text, { limit: 500, alternateLimit: 500 })
    for (const r of [...main.results, ...main.alternates]) assert.ok(!["reference", "avoid"].includes(r.status), `${text}: ${r.id}`)
    for (const r of [...reference.results, ...reference.alternates]) {
      assert.equal(r.status, "reference", `${text}: ${r.id}`)
      assert.ok(!banned.includes(r.id))
    }
  }
  assert.ok(externals.every((r) => r.status === "reference"))
  assert.equal(searchExternal(externals, records, "ボタン", { status: "recommended" }).total, 0)
})

test("5軸の指定で絞れる。「,」はどれか、重ねるとすべて", () => {
  const read = (...args) => JSON.parse(run([...args, "--json"], { cwd: tempDir("bui-visual-") }))
  const glass = read("list", "--expression", "ガラス", "--limit", "100", "--with-effects")
  assert.equal(glass.total, 0)
  assert.ok(glass.references.length >= 5)
  for (const r of glass.references) assert.ok(every(r).some((v) => v.attributes.expression?.includes("glass")), r.id)
  const both = read("list", "--motion", "bounce", "--motion", "follow", "--source", "affectui", "--limit", "100", "--with-effects")
  assert.deepEqual(both.results, [])
  for (const r of both.references) assert.ok(r.attributes.motion.includes("bounce") && r.attributes.motion.includes("follow"), r.id)
  const either = read("list", "--motion", "bounce,follow", "--source", "affectui", "--limit", "100", "--with-effects")
  assert.ok(either.referenceTotal > both.referenceTotal)
  const dense = read("search", "表", "--density", "dense", "--usage", "dashboard", "--source", "business")
  assert.ok(dense.results.length && !dense.references.length)
  for (const r of dense.results) assert.ok(r.attributes.density.includes("dense"), r.id)
  assert.throws(() => run(["list", "--motion", "fast"]), /--motion は smooth（滑らか）/)
})

test("版で見た目が違うときは、合う版を示す", () => {
  const [button] = searchExternal(externals, records, "ボタン", { source: "affectui", facets: [{ axis: "expression", values: ["gradient"] }], limit: 100 }).results.filter((r) => r.id === "affectui-button")
  assert.equal(button.matchedVariant, "button")
  assert.match(run(["search", "ボタン", "--expression", "gradient", "--source", "affectui"]), /（button の版）/)
})

test("外部の部品は、詳細に出典、条件、ライセンス、導入、使用例、根拠が出て、一覧でも出せる", () => {
  const external = tempDir("bui-visual-")
  const text = run(["show", "magicui-globe"], { cwd: external })
  for (const word of ["【参考】", "Magic UI", "属性:", "目視の確認はしていない", "動きと表現の根拠の行:", "cobe", "Copyright (c) Magic UI", "npx shadcn@4 add @magicui/globe", "https://github.com/magicuidesign/magicui/blob/", "npm の magic-ui は別のパッケージ", "実装例:"]) assert.ok(text.includes(word), word)
  const button = run(["show", "affectui-button"], { cwd: external })
  for (const word of ["https://www.affectui.com/r/button-clean.json", "別の版:", "https://www.affectui.com/r/button.json", "npm の affectui は無関係"]) assert.ok(button.includes(word), word)
  assert.match(run(["show", "affectui-integration-beam"]), /第三者の権利と注意:\n {2}- 他社のロゴや商標/)
  assert.equal(JSON.parse(run(["list", "--source", "magic-ui", "--json", "--with-effects"])).referenceTotal, 80)
  assert.equal(JSON.parse(run(["list", "--source", "affectui", "--json", "--with-effects"])).referenceTotal, 75)
  assert.match(run(["list", "--with-effects"], { cwd: external }), /参考の外部部品198件は、--source magic-ui か affectui か motion-primitives か tremor で出す/)
  assert.match(run(["list", "--category", "background", "--with-effects"], { cwd: external }), /magicui-particles/)
  // Tremor はレジストリがないので、ライブラリを入れてファイルを写す
  for (const r of externals) for (const command of r.install ?? []) assert.match(command, r.id.startsWith("tremor-") ? /^npm install / : /^npm install [^ ]+@\^[\d.]+$|^npx shadcn@4 add (@magicui\/|https:\/\/www\.affectui\.com\/r\/|https:\/\/motion-primitives\.com\/c\/)/, r.id)
  // npm の同じ名前の別のパッケージを入れる命令は出さない
  for (const r of [...externals, ...load({ local: true, cwd: root }).externals]) assert.doesNotMatch((r.install ?? []).join(" "), /npm install.* (magicui|magic-ui|affectui|motion-primitives|@tremor\/react)(?![\w-])/, r.id)
})

test("Motion-Primitives と Tremor は、提供元で絞れて、出典と導入の手順が出る", () => {
  const cwd = tempDir("bui-visual-")
  assert.equal(JSON.parse(run(["list", "--source", "motion-primitives", "--json", "--with-effects"])).referenceTotal, 20)
  assert.equal(JSON.parse(run(["list", "--source", "tremor", "--json", "--with-effects"])).referenceTotal, 23)
  const dialog = run(["show", "motionprimitives-dialog"], { cwd })
  for (const word of ["【参考】", "Motion-Primitives", "Copyright (c) 2024 ibelick", "npx shadcn@4 add https://motion-primitives.com/c/dialog.json", "実装例:"]) assert.ok(dialog.includes(word), word)
  const list = run(["show", "tremor-bar-list"], { cwd })
  for (const word of ["【参考】", "Apache-2.0", "写すファイル:", "src/external/tremor/BarList.tsx", "ca4d588f47820ff3d514d37fa4ee08a4222dec11"]) assert.ok(list.includes(word), word)
  assert.doesNotMatch(list, /shadcn@|@tremor\/react/)
})

test("design/ui のあるプロジェクトには、shadcn add を出さない", () => {
  const local = load({ local: true, cwd: root }).externals
  for (const r of local) {
    assert.doesNotMatch([...(r.install ?? []), ...r.example, ...r.variants.map((v) => v.install ?? "")].join("\n"), /shadcn@|["']@\//, r.id)
    // cn は design/ui にある。型だけのパッケージは開発の依存
    assert.doesNotMatch((r.install ?? []).join("\n"), / cn@| shadcn@| tailwindcss@|^npm install (?!--save-dev).*@types\//m, r.id)
    assert.ok(r.copy[0].to.startsWith(`src/external/${r.sourceId}/`) && r.copy[0].from.includes("/raw/"), r.id)
  }
  const by = (id) => local.find((r) => r.id === id)
  assert.deepEqual(by("magicui-file-tree").copy.map((c) => c.to.split("/").at(-1)), ["file-tree.tsx", "button.tsx", "scroll-area.tsx"])
  assert.deepEqual(by("magicui-ripple-button-shader").copy.map((c) => c.to.split("/").at(-1)), ["ripple-button-shader.tsx", "ripple-button.tsx"])
  assert.match(by("magicui-ripple-button-shader").css, /ripple-button の項目/)
  assert.match(by("magicui-confetti").install.join("\n"), /npm install --save-dev @types\/canvas-confetti/)
  for (const item of external.items.filter((i) => i.registryCss)) assert.match(by(item.id).css, /css と cssVars/, item.id)
  assert.equal(external.items.filter((i) => i.registryCss).length, 16)
  const text = run(["show", "magicui-bento-grid", "magicui-pulsating-button"], { cwd: root })
  for (const word of ["写すファイル:", "button.json（JSON の files[0].content）", "読み込み先の書き換え:", "@ui/lib/utils", "CSS:"]) assert.ok(text.includes(word), word)
})

test("外部の部品の詳細に、ライブラリの注意と、写す shadcn のライセンスが出る", () => {
  const cwd = tempDir("bui-visual-")
  const text = run(["show", "magicui-globe", "magicui-dotted-map", "magicui-client-tweet-card", "magicui-confetti"], { cwd })
  for (const word of ["Magic UI の registry は ^0.6.4 を指定する", "Motion+ の有料の部品と例は", "npm の license の欄がない", "投稿の内容の権利は投稿者にある", "shadcn から写すコード（button）: MIT", "一緒に写る部品:", "取り込んだコードの著作権表示を残す"]) assert.ok(text.includes(word), word)
  assert.match(text, /https:\/\/magicui\.design\/docs\/components\/tweet-card/)
  assert.doesNotMatch(text, /docs\/components\/client-tweet-card/)
})

test("見た目の言葉を足しても、言葉だけで探した上位の部品が消えない", () => {
  assert.equal(NOUNS.length * LOOKS.length, 420)
  const lost = []
  for (const effects of [false, true]) {
    for (const noun of NOUNS) {
      const plain = search(records, noun, { effects }).results.slice(0, 5).map((r) => r.id)
      for (const look of LOOKS) {
        const found = search(records, look + noun, { effects })
        const seen = [...found.results, ...found.alternates].map((r) => r.id)
        for (const id of plain) if (!seen.includes(id)) lost.push(`${look}${noun}: ${id}（effects=${effects}）`)
      }
    }
  }
  assert.deepEqual(lost, [])
  for (const [text, id] of [["シンプルな並べ替え", "sortable-list"], ["きれいな表", "data-table"], ["落ち着いた上品な一覧", "data-table"], ["シンプルなグラフ", "bar-line-chart"], ["シンプルなフォーム", "form"], ["シンプルな時系列", "uplot-chart"]]) assert.ok(find(text).main.includes(id), `${text}: ${id}`)
})

test("飾りの言葉は語の単位で除き、ほかの言葉を壊さない", () => {
  const rest = (text) => tokenize(parseQuery(text).rest)
  assert.deepEqual(rest("シンプルな時系列"), tokenize("時系列"))
  assert.ok(rest("おしゃれなfluid").includes("fluid"))
  assert.ok(rest("モダンなUIのquick検索").includes("quick") && !rest("モダンなUIのquick検索").includes("ui"))
  assert.equal(parseQuery("Liquid Glass").rest, "liquid")
  for (const text of ["ガラス風の部品", "プレゼン向けの情報密度"]) assert.equal(parseQuery(text).rest, "", text)
})

test("出さない部品や言葉に合わない部品が、条件を満たしても、候補を消さない", () => {
  for (const text of ["滑らかなExcel", "高密度のExcel"]) {
    const found = search(records, text)
    assert.ok([...found.results, ...found.alternates].some((r) => r.id === "japanese-input"), text)
    assert.ok(found.hidden > 0, text)
  }
  const cards = searchExternal(externals, records, "半透明のカード")
  assert.ok(cards.alternates.some((r) => /card/.test(r.id)))
})

test("指定した条件は緩めない。確かめていない値は、当たりにしない", () => {
  const cwd = tempDir("bui-visual-")
  const read = (...args) => JSON.parse(run([...args, "--json"], { cwd }))
  for (const args of [["search", "ボタン", "--expression", "ガラス"], ["search", "シンプルな表", "--motion", "bounce"], ["list", "--impression", "luxury"]]) {
    const found = read(...args)
    const required = found.facets.filter((f) => !f.word)
    for (const r of [...found.results, ...found.alternates, ...found.references, ...found.referenceAlternates]) assert.ok(matchFacets(r, [], required), `${args.join(" ")}: ${r.id}`)
  }
  assert.equal(read("search", "ボタン", "--expression", "ガラス", "--source", "business").alternates.length, 0)
  assert.match(run(["search", "ボタン", "--expression", "ガラス", "--source", "business"], { cwd }), /指定は緩めない/)
  const reorder = search(records, "シンプルな並べ替え")
  assert.deepEqual(reorder.results, [])
  assert.deepEqual(reorder.alternates.find((r) => r.id === "motion-reorder").unverified, ["impression"])
  assert.match(run(["search", "シンプルな並べ替え"], { cwd }), /補欠候補[\s\S]*確かめていない: 印象/)
})

test("提供元を指定しても条件を示し、list は全件を出し、名前は分解しない", () => {
  const cwd = tempDir("bui-visual-")
  const read = (...args) => JSON.parse(run([...args, "--json", "--with-effects"], { cwd }))
  assert.equal(read("search", "おしゃれ", "--source", "magic-ui").facets[0].axis, "impression")
  assert.match(run(["search", "おしゃれ", "--source", "affectui"], { cwd }), /^条件: 印象=/)
  const all = read("list", "--motion", "smooth", "--source", "affectui")
  assert.equal(all.references.length, all.referenceTotal)
  assert.ok(all.references.length > 5)
  const business = read("list", "--motion", "smooth", "--source", "business")
  assert.equal(business.results.length, business.total)
  const named = read("search", "Neon Gradient Card")
  assert.deepEqual(named.facets, [])
  assert.equal(named.references[0].id, "magicui-neon-gradient-card")
  for (const [text, total] of [["Magic UI", 80], ["AffectUI", 75]]) {
    const found = read("search", text)
    assert.equal(found.referenceTotal, total, text)
    assert.deepEqual(found.results, [], text)
  }
  assert.equal(read("search", "Magic UI の地球儀").references[0].id, "magicui-globe")
})

test("透過の根拠に、モーダルの暗幕を使わない", () => {
  for (const item of external.items) for (const v of every(item)) for (const e of v.evidence) if (e.tag === "expression.translucent") assert.doesNotMatch(e.text, /fixed inset-0|scrim/, item.id)
})

test("測定に使う問いの期待は、実在する部品", () => {
  const ids = new Set([...records, ...externals].map((r) => r.id))
  const expected = [...QUALITY.flatMap(([, ...rest]) => rest), ...[...HELD, ...FRESH].flatMap(([, list]) => list)].filter(Boolean)
  assert.deepEqual(expected.filter((id) => !ids.has(id)), [])
})

test("命令の指定の誤りは、終了コード2で知らせる", () => {
  for (const args of [["list", "--expression", "nope"], ["list", "--source", "nope"]]) {
    const r = spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" })
    assert.equal(r.status, 2, r.stdout + r.stderr)
    assert.match(r.stderr, /^NG {2}/)
  }
})

test("片方の提供元だけを見るときも、指定と言葉の両方の条件を示す", () => {
  const cwd = tempDir("bui-visual-")
  for (const source of ["magic-ui", "affectui"]) {
    for (const [words, flag, value, axes] of [["シンプルなボタン", "--expression", "glass", ["expression", "impression"]], ["おしゃれ", "--motion", "bounce", ["motion", "impression"]]]) {
      const args = ["search", words, flag, value, "--source", source]
      assert.deepEqual(JSON.parse(run([...args, "--json"], { cwd })).facets.map((f) => f.axis), axes, args.join(" "))
      assert.match(run(args, { cwd }), /^条件: [^\n]*、印象=/, args.join(" "))
    }
  }
})

test("条件だけの検索で、見せない部品が条件をすべて満たしても、補欠候補を消さない", () => {
  for (const [text, options, id] of [["高密度 滑らか", { status: "conditional", category: "table" }, "ag-grid"], ["おしゃれ 高密度", { status: "conditional" }, "command-palette"], ["おしゃれ 高密度", { status: "conditional" }, "tree"]]) {
    const found = search(records, text, { ...options, alternateLimit: 100 })
    assert.deepEqual(found.results, [], text)
    assert.ok(found.alternates.some((r) => r.id === id), `${text}: ${found.alternates.map((r) => r.id)}`)
    for (const r of found.alternates) assert.equal(r.status, "conditional", `${text}: ${r.id}`)
    assert.equal(new Set(found.alternates.map((r) => r.id)).size, found.alternates.length, text)
  }
  // 隠した件数は、参考と禁止を1件ずつ数える
  const plain = search(records, "高密度 滑らか", { category: "table", limit: 100, alternateLimit: 100 })
  const all = search(records, "高密度 滑らか", { category: "table", all: true, limit: 100, alternateLimit: 100 })
  assert.equal(plain.hidden, [...all.results, ...all.alternates].filter((r) => ["reference", "avoid"].includes(r.status)).length)
})

test("design/ui のあるプロジェクトでは、入るライブラリが導入の命令と一致し、cn を出さない", () => {
  const local = load({ local: true, cwd: root }).externals
  const installedPackages = (r) => (r.install ?? []).flatMap((c) => c.split(" ").slice(2)).filter((a) => !a.startsWith("-")).map((spec) => spec.replace(/(?<=.)@[^/@]*$/, ""))
  for (const r of local) {
    assert.deepEqual(r.libraries.filter((l) => l.installs).map((l) => l.package).sort(), installedPackages(r).sort(), r.id)
    assert.ok(!r.libraries.some((l) => l.id === "cn" || l.id === "shadcn"), r.id)
    assert.ok(!r.licenses.some((l) => l.name === "cn"), r.id)
    assert.ok(!r.conditions.includes("shadcn で取り込んだコードに合わせて入れる"), r.id)
  }
  for (const id of ["magicui-bento-grid", "magicui-icon-cloud", "magicui-confetti", "magicui-file-tree"]) {
    const record = local.find((r) => r.id === id)
    // 写すコードの著作権表示と条件は残す
    assert.ok(record.licenses.some((l) => l.name.startsWith("shadcn から写すコード") && l.license === "MIT"), id)
    assert.ok(record.conditions.includes("取り込んだコードの著作権表示を残す"), id)
    assert.doesNotMatch(run(["show", id], { cwd: root }), /^ {2}- (cn|shadcn)( MIT（|: MIT)/m, id)
  }
  // shadcn add を使うプロジェクトでは、cn は入る
  assert.ok(externals.find((r) => r.id === "magicui-bento-grid").libraries.some((l) => l.id === "cn" && l.installs))
})

test("言葉で名指しした提供元と --source が違えば、0件", () => {
  const cwd = tempDir("bui-visual-")
  const read = (...args) => JSON.parse(run([...args, "--json", "--with-effects"], { cwd }))
  for (const [text, source] of [["Magic UI", "affectui"], ["AffectUI のカード", "magic-ui"]]) {
    const found = read("search", text, "--source", source)
    assert.deepEqual([found.results, found.alternates, found.references, found.referenceAlternates], [[], [], [], []], text)
    assert.match(run(["search", text, "--source", source, "--with-effects"], { cwd }), /--source（[a-z-]+）が違う/)
  }
  assert.equal(read("search", "Magic UI", "--source", "magic-ui").referenceTotal, 80)
  // 名前のほかが飾りの言葉だけなら、その提供元の全部
  for (const [text, total] of [["Magic UI の部品", 80], ["AffectUI のコンポーネント", 75], ["Magic UI と AffectUI", 155]]) assert.equal(read("search", text).referenceTotal, total, text)
  assert.equal(read("search", "Magic UI と AffectUI", "--source", "affectui").referenceTotal, 75)
})

test("提供元の名前にひらがなの条件を足しても、条件が消えない", () => {
  const cwd = tempDir("bui-visual-")
  const read = (...args) => JSON.parse(run([...args, "--json", "--with-effects"], { cwd }))
  const totals = { "Magic UI": 80, AffectUI: 75 }
  const conditions = (found) => found.facets.map((f) => f.word).filter(Boolean)
  // 条件の言葉のうち、ひらがなだけのものすべて。分かち書きはひらがなの語を落とすので、先に条件として読む
  const kana = facets.terms.filter((t) => !t.weak).flatMap((t) => t.words.map((word) => [word, t.axis])).filter(([word]) => /^[ぁ-ゖー]+$/.test(word))
  assert.ok(kana.length >= 8, String(kana.length))
  for (const [name, total] of Object.entries(totals)) {
    for (const [word, axis] of kana) {
      const found = read("search", `${name} の${word}`, "--limit", "200")
      assert.deepEqual(found.facets.map((f) => f.axis), [axis], `${name} の${word}`)
      // 全件が当てはまる条件（AffectUI の「おしゃれ」）もあるので、件数の減り方ではなく中身を確かめる
      assert.ok(found.references.length && found.referenceTotal <= total, `${name} の${word}`)
      for (const r of found.references) assert.equal(matchFacets(r, found.facets).count, 1, `${name} の${word}: ${r.id}`)
    }
  }
  // 再レビューの例
  for (const [text, word, total] of [["Magic UI のおしゃれ", "おしゃれ", 80], ["Magic UI のかっこいい", "かっこいい", 80], ["Magic UI のゆったりした部品", "ゆったり", 80], ["Magic UI のきれい", "きれい", 80], ["AffectUI のなめらか", "なめらか", 75]]) {
    const found = read("search", text)
    assert.deepEqual(conditions(found), [word], text)
    assert.ok(found.referenceTotal > 0 && found.referenceTotal < total, `${text}: ${found.referenceTotal}`)
  }
  const both = read("search", "Magic UI のおしゃれなUI", "--expression", "glass", "--source", "magic-ui")
  assert.deepEqual(both.facets.map((f) => f.axis), ["expression", "impression"])
  // 条件にない言葉は、推測で条件にせず、無視もしない（言葉だけで探したときと同じ0件）
  for (const text of ["AffectUI のやわらかい", "やわらかい"]) assert.equal(read("search", text).referenceTotal, 0, text)
})

test("提供元の名前だけなら、その提供元の全部", () => {
  const cwd = tempDir("bui-visual-")
  const read = (text) => JSON.parse(run(["search", text, "--json", "--with-effects"], { cwd }))
  for (const [total, texts] of [[80, ["Magic UI", "magicui", "magic-ui", "Magic UI の部品", "Magic UIの"]], [75, ["AffectUI", "affect ui", "AffectUI のコンポーネント", "AffectUI だけ"]], [155, ["Magic UI と AffectUI"]], [20, ["Motion-Primitives", "motion primitives の部品"]], [23, ["Tremor", "Tremor Raw", "tremor-raw の部品"]]]) {
    for (const text of texts) {
      const found = read(text)
      assert.deepEqual([found.facets, found.referenceTotal], [[], total], text)
    }
  }
})

// レジストリの依存に出ないものを足す欄。版の系列とライセンスは oss.json で確かめ、入るライブラリの一覧にも出す
test("unlisted の命令は、oss.json で確かめた版の系列で、libraries にも書いてある", () => {
  const listed = external.items.flatMap((item) => (item.unlisted ?? []).map((command) => [item, command]))
  assert.ok(listed.length)
  for (const [item, command] of listed) {
    const [, name, version] = /^npm install (.+)@\^([\d.]+)$/.exec(command) ?? assert.fail(`${item.id}: ${command}`)
    const library = oss.items.find((o) => o.package === name) ?? assert.fail(`${item.id}: oss.json にない ${name}`)
    assert.ok(library.version === version || library.version.startsWith(`${version}.`), `${item.id}: ${command}（確かめた版 ${library.version}）`)
    assert.ok(item.libraries.includes(library.id), `${item.id}: libraries に ${library.id} がない`)
  }
})

test("外部部品の必須の依存も、ライセンスと導入に出る", () => {
  for (const [local, cwd] of [[false, undefined], [true, root]]) {
    const chart = load({ local, cwd }).externals.find((r) => r.id === "tremor-spark-chart")
    assert.ok(chart.libraries.some((l) => l.package === "react-is" && l.installs), "libraries")
    assert.ok(chart.licenses.some((l) => l.name === "react-is"), "licenses")
    if (local) assert.match(chart.install.join("\n"), /react-is@\^/)
  }
})

test("動きが未確認の部品に、動きを減らす設定の条件を足さない", () => {
  const unverified = externals.filter((r) => r.attributes.motion === "unknown")
  assert.ok(unverified.some((r) => r.id === "tremor-divider"))
  for (const r of unverified) assert.ok(!r.conditions.some((c) => c.startsWith("動きを減らす設定への対応が")), r.id)
})
