#!/usr/bin/env node
// 部品を日本語と英語で探し、使い方、公式の文書、ライセンス、避ける用途を引く。通信はしない
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { CHOICE_COMMANDS, runChoices, topicsFor } from "./choices.mjs"
import { TOPICS, runDesign } from "./design.mjs"
import { STATUS, ORDER, contains, createIndex, isExtra, normalize, segmenter, tokenize } from "./search-core.mjs"

const read = (file) => JSON.parse(readFileSync(new URL(`../catalog/${file}`, import.meta.url), "utf8"))

export { STATUS, createIndex, normalize, tokenize }
const KIND = { package: "business-ui のパッケージ", oss: "OSS", recipe: "実装レシピ", pattern: "業務の組み合わせ", external: "外部の参考部品" }
const COMMAND = "npm run -s business-ui --"

const worst = (statuses) => ORDER[Math.max(...statuses.map((s) => ORDER.indexOf(s)))]
const hiddenByDefault = (r) => ORDER.indexOf(r.status) >= ORDER.indexOf("reference")

/** business-ui-init の機能で一緒に入る、第三者のライブラリ。ライセンスの表示に使う */
export const FEATURE_LIBRARIES = {
  andon: ["tailwindcss", "clsx", "lucide-react", "tailwind-merge"],
  charts: ["tailwindcss", "clsx", "lucide-react", "tailwind-merge"],
  input: [],
}

const packageOf = (spec) => spec.replace(/(?<=.)@[^/@]*$/, "")
const uniq = (values) => [...new Set(values)]
const series = (version) => { const [major, minor] = version.split("."); return major === "0" ? `0.${minor}` : major }

const facets = read("facets.json")
export const PURPOSE = { practical: "実用", effect: "演出" }
const TIER = { standard: "Standard", enhanced: "Enhanced", expressive: "Expressive" }
const intents = read("intents.json")
export const INTENTS = Object.keys(intents.intents)
const SHOWCASE = { "first-impression": "第一印象を作る演出", experience: "製品を使う体験" }
const showcaseOrder = new Map(Object.values(intents.showcase).flat().map((id, i) => [id, i]))
const showcaseExperience = new Set(intents.showcase.experience)

/** 系統と部品の用途に、紹介での役割を重ねる */
function usageOf(item) {
  const family = intents.families[item.family] ?? { intents: [] }, own = intents.items[item.id] ?? {}
  const showcaseRole = item.tier === "expressive" ? "first-impression" : showcaseExperience.has(item.id) ? "experience" : undefined
  const declared = (own.intents ?? family.intents).filter((id) => id !== "showcase")
  const display = own.display ?? family.display
  return {
    intents: showcaseRole === "first-impression" ? ["showcase"] : [...declared, ...(showcaseRole ? ["showcase"] : [])],
    ...(showcaseRole && { showcaseRole }), ...(display && { display }),
  }
}
const intentRank = (record, intent) => Number(record.intents.includes(intent))
/** 意図に合う候補を先にする。同じ強さの中の順位は変えない */
const preferIntent = (hits, intent, recordOf = (h) => h.record) => (intent ? [...hits].sort((a, b) => intentRank(recordOf(b), intent) - intentRank(recordOf(a), intent)) : hits)
/** 件数で切る前に、意図に合うものを先にする。id や名前そのもので探したもの（Infinity）は、先頭のまま */
const preferKeepingExact = (hits, intent) => [...hits.filter((h) => h.score === Infinity), ...preferIntent(hits.filter((h) => h.score !== Infinity), intent)]

/** 外部の公式の見本。部品ごとに、配布元と権利を添える */
function samplesByTarget() {
  const { sources, links } = read("samples.json")
  const map = new Map()
  for (const { targets, source, ...link } of links) {
    const { name, author, license, checkedAt } = sources[source]
    const sample = { ...link, origin: name, author, license, checkedAt }
    for (const id of targets) map.set(id, [...(map.get(id) ?? []), sample])
  }
  return map
}
export const AXES = Object.keys(facets.axes)
const label = (axis, value) => facets.axes[axis].values[value].label

/**
 * 導入の命令で入るもの。direct は命令に書いたものと shadcn add が入れるもの、peers はその必須の依存、
 * features は business-ui-init の機能で入るもの。copied は shadcn のコードを写すかどうか
 */
export function installed(item, { shadcn, libraries }) {
  const byPackage = new Map([...libraries.values()].filter((o) => o.package).map((o) => [o.package, o.id]))
  const direct = [], features = []
  let copied = false
  for (const command of item.install ?? []) {
    const words = command.split(" ")
    if (command.startsWith("npm install ")) {
      for (const spec of words.slice(2).filter((w) => !w.startsWith("-"))) {
        const id = byPackage.get(packageOf(spec))
        if (!id) throw new Error(`${item.id}: oss.json にない ${packageOf(spec)}`)
        direct.push(id)
      }
    } else if (command.startsWith("npx shadcn@")) {
      copied = true
      for (const name of words.slice(3)) {
        if (!shadcn[name]) throw new Error(`${item.id}: components.json の shadcn にない ${name}`)
        direct.push(...shadcn[name])
      }
    } else if (command.includes(" --features ")) features.push(...FEATURE_LIBRARIES[words[words.indexOf("--features") + 1]])
  }
  const peers = new Set(), queue = [...direct]
  while (queue.length) for (const id of libraries.get(queue.shift()).peers ?? []) if (!peers.has(id) && !direct.includes(id)) { peers.add(id); queue.push(id) }
  return { direct: uniq(direct), peers: [...peers], features: uniq(features), copied }
}

/* ---------- design/ui を持つプロジェクト ---------- */
const moduleName = (path) => path.replace(/^design\/ui\//, "@ui/").replace(/\.tsx?$/, "")

/** 部品の見本が、どのモジュールの何を読み込むか */
function readSamples(cwd) {
  const folder = join(cwd, "design/catalog/samples")
  if (!existsSync(folder)) return []
  return readdirSync(folder).filter((f) => f.endsWith(".tsx")).sort().map((file) => ({
    file: `design/catalog/samples/${file}`,
    id: file.slice(0, -4),
    imports: [...readFileSync(join(folder, file), "utf8").matchAll(/^import \{([^}]*)\} from "(@ui\/[^"]+)"/gm)]
      .flatMap(([, names, from]) => names.split(",").map((n) => `${from}#${n.trim()}`)),
  }))
}

/**
 * design/ui を持つプロジェクトでは、配布パッケージも business-ui-init も入っていない。
 * 同じ部品が手元にあればそれを指し、なければ、ここで実行できる導入だけを残す
 */
function localize(item, { cwd, samples, parts, shadcn, libraries }) {
  const docs = item.docs.filter((d) => d.startsWith("https://"))
  docs.push(...["design/COMPONENT_SPEC.md", ...(item.category === "andon" ? ["design/ANDON_SPEC.md"] : [])].filter((f) => existsSync(join(cwd, f))))
  if (item.parts) {
    const wanted = item.parts.map((p) => { const [path, name] = p.split("#"); return `${moduleName(path)}#${name}` })
    docs.push(...samples.filter((s) => s.imports.some((i) => wanted.includes(i))).sort((a, b) => (b.id === item.id) - (a.id === item.id)).slice(0, 2).map((s) => s.file))
    let example
    if (item.kind === "package") {
      // 配布パッケージは design/ui から作っているので、読み込み先を替えるだけで同じに使える
      const modules = new Map(parts.filter((p) => p.package).map((p) => [p.package, moduleName(p.module)]))
      example = item.example.map((line) => line.replace(/"(@yumd\/business-ui-[^"]+)"/, (_, from) => `"${modules.get(from)}"`))
    } else {
      const byModule = Map.groupBy(item.parts, (p) => p.split("#")[0]) // モジュールごとに1行
      example = [
        "// 同じ部品が design/ui にある。新しく入れずに、これを使う",
        ...[...byModule].map(([module, names]) => `export { ${names.map((n) => n.split("#")[1]).join(", ")} } from "${moduleName(module)}"`),
      ]
    }
    return { ...item, docs, install: undefined, example }
  }
  if (!item.install?.some((c) => c.startsWith("npx shadcn@"))) return { ...item, docs }
  // shadcn add は別名 @ui を解決できず、./@ui/ に書く。パッケージだけを入れて、design/ui の書き方で作る
  // cn、class-variance-authority、lucide-react は写したコードのためのものか、アプリに入っている
  const added = item.install.filter((c) => c.startsWith("npx shadcn@")).flatMap((c) => c.split(" ").slice(3)).flatMap((n) => shadcn[n])
  const names = uniq(added).filter((id) => id !== "cn").map((id) => libraries.get(id))
  const specs = names.map((o) => `${o.package}@^${series(o.version)}`)
  return {
    ...item,
    docs,
    install: specs.length ? [`npm install ${specs.join(" ")}`] : undefined,
    conditions: [...(item.conditions ?? []), "shadcn add は使わない。このプロジェクトの別名 @ui を解決できず ./@ui/ に書くうえ、design/ui の Button などと違う形で読み込むコードになる"],
    example: [
      "// design/ui に、この部品はない",
      "// 公式の文書を見て、design/ui の書き方（トークン、cn）で作る",
      ...(names.length ? [`// 使うライブラリ: ${names.map((o) => o.package).join("、")}`] : []),
      "export {}",
    ],
  }
}

/**
 * components.json に、ライブラリの情報（oss.json）と振る舞い（parts.json）を合わせる。
 * local は、design/ui を持つプロジェクト（business-ui と npm run new のアプリ）で実行しているとき
 */
export function load({ local = false, cwd = process.cwd() } = {}) {
  const { categories, shadcn, items } = read("components.json")
  const libraries = new Map(read("oss.json").items.map((o) => [o.id, o]))
  const { parts } = read("parts.json")
  const samples = local ? readSamples(cwd) : []
  const links = samplesByTarget()
  const records = items.map((source) => {
    const item = local ? localize(source, { cwd, samples, parts, shadcn, libraries }) : source
    const own = local && item.parts
    const candidates = (item.oss ?? []).filter((id) => !(local && id === "shadcn"))
    // OSSの部品は最初のライブラリ、組み合わせは挙げた全部が必要。ほかは置き換えや併用の候補
    const required = own ? [] : item.kind === "oss" ? candidates.slice(0, 1) : item.kind === "pattern" ? candidates : []
    const { direct, peers, features, copied } = installed(item, { shadcn, libraries })
    const tool = copied ? ["shadcn"] : []
    const used = uniq([...required, ...direct, ...peers, ...features, ...tool])
    let status = worst([item.status ?? "recommended", ...uniq([...required, ...direct, ...peers]).map((id) => libraries.get(id).status)])
    // 配っていない部品は、手元にないプロジェクトでは手本にしかならない
    if (item.repositoryOnly && !local) status = worst([status, "reference"])
    const linked = parts.filter((p) => (source.parts ?? []).some((n) => n.startsWith(`${p.module}#`) && p.names.includes(n.slice(p.module.length + 1))))
    const installs = new Set([...direct, ...peers, ...features, ...tool])
    const record = {
      ...item,
      status,
      categoryName: categories[item.category],
      libraries: uniq([...used, ...candidates]).map((id) => {
        const o = libraries.get(id)
        return { id, package: o.package, license: o.license, status: o.status, version: o.version, checkedAt: o.checkedAt, repository: o.repository, installs: installs.has(id) }
      }),
      licenses: [
        ...(item.kind === "oss" && !own ? [] : [{ name: "business-ui のコードと文書", license: "MIT" }]),
        ...used.map((id) => ({ name: libraries.get(id).package ?? id, license: libraries.get(id).license })),
      ],
      conditions: uniq([...(item.conditions ?? []), ...uniq([...required, ...direct, ...tool]).flatMap((id) => [...libraries.get(id).rules, ...libraries.get(id).caveats])]),
      behaviors: uniq(linked.flatMap((p) => p.recipe ?? [])),
    }
    if (!record.install) delete record.install
    if (!local) delete record.parts
    if (links.has(record.id)) record.samples = links.get(record.id)
    Object.assign(record, usageOf(source))
    // 部品の名前は、出力に出さない環境でも検索に使う
    // direct は、その項目が直接使うライブラリ。検索でライブラリを名指ししたときに使う
    return Object.defineProperties(record, { symbols: { value: (source.parts ?? []).map((p) => p.split("#")[1]) }, direct: { value: source.oss ?? [] } })
  })
  const externals = loadExternal({ categories, libraries, local, links })
  return { categories, ...indexed(records, externals, local) }
}

/** 索引の名前と id の表を付ける。名前そのもので探したかは、業務と外部の両方の名前で調べる */
function indexed(records, externals, local) {
  const suffix = local ? "-local" : ""
  Object.defineProperties(records, { names: { value: [...records, ...externals] }, indexName: { value: `business${suffix}` }, byId: { value: new Map(records.map((r) => [r.id, r])) } })
  Object.defineProperties(externals, { indexName: { value: `external${suffix}` }, byId: { value: new Map(externals.map((r) => [r.id, r])) } })
  return { records, externals }
}

/** 後から足した提供元。先にあった提供元の順位を変えないように、検索では別の段にする */
const ADDED_SOURCES = ["motion-primitives", "tremor"]

/** shadcn add が写す部品の中身。files[0].content がファイル */
const SHADCN_FILE = "https://ui.shadcn.com/r/styles/new-york-v4/{name}.json"

/**
 * 外部の見た目の部品（external.json）。すべて参考で、業務の部品とは別の索引と表示の枠に出す。
 * design/ui を持つプロジェクトは shadcn add を使えないので、写すファイル、読み込み先の直し方、足す依存と CSS を示す
 */
function loadExternal({ categories, libraries, local, links }) {
  const { sources, items } = read("external.json")
  const magic = new Map(items.filter((i) => i.source === "magic-ui").map((i) => [i.name, i]))
  return items.map((item) => {
    const source = sources[item.source]
    const fill = (template, name, file) => template.replace("{name}", name).replace("{file}", file)
    // 一緒に写す部品。Magic UI の部品と、shadcn の部品
    const dependencies = item.registryDependencies ?? []
    const siblings = dependencies.filter((d) => d.startsWith("@magicui/")).map((d) => magic.get(d.slice("@magicui/".length)))
    const copied = dependencies.filter((d) => !d.startsWith("@"))
    // design/ui には cn がある。used はコードに要るもの、added は導入で入るもの
    const ids = uniq([...[item, ...siblings].flatMap((i) => i.libraries), ...(copied.length ? ["shadcn"] : [])])
      .filter((id) => !(local && id === "cn"))
    // 必須の依存（peer）も、ライセンスと導入に出す
    for (const id of ids) for (const peer of libraries.get(id).peers ?? []) if (!ids.includes(peer)) ids.push(peer)
    const used = ids.map((id) => libraries.get(id))
    // shadcn はコードを写すだけで入れない。tailwindcss はアプリに入っている
    const added = used.filter((o) => !(local && ["shadcn", "tailwindcss"].includes(o.id)))
    const styled = [item, ...siblings].filter((i) => i.registryCss).map((i) => i.name)
    const version = (v) => ({ ...v, code: fill(source.code, v.name, v.file) })
    // shadcn のレジストリがない提供元は、固定した版のファイルを写す。design/ui を持つプロジェクトも、shadcn add を使えないので写す
    const copying = local || !source.install
    const record = {
      id: item.id,
      name: item.title,
      category: item.category,
      categoryName: categories[item.category],
      purpose: item.purpose,
      tier: item.tier,
      family: item.family,
      kind: "external",
      status: libraries.get(source.library).status,
      source: source.name,
      sourceId: item.source,
      component: item.name,
      style: item.style,
      keywords: uniq([...item.keywords, item.name.replace(/-clean$/, "")]),
      use: item.use,
      avoid: item.avoid,
      attributes: item.attributes,
      evidence: item.evidence,
      variants: (item.variants ?? []).map((v) => ({ ...version(v), install: copying ? undefined : fill(source.install, v.name, v.file) })),
      reducedMotion: item.reducedMotion,
      notes: item.notes,
      dependencies: [...copied.map((n) => `shadcn の ${n}`), ...siblings.map((i) => `@magicui/${i.name}`)],
      libraries: added.map((o) => ({ id: o.id, package: o.package, license: o.license, status: o.status, version: o.version, checkedAt: o.checkedAt, repository: o.repository, installs: true })),
      licenses: [{ name: `${source.name} のコード（${source.copyright}）`, license: source.license }, ...[...added, ...used.filter((o) => o.id === "shadcn" && !added.includes(o))].map((o) => ({ name: o.id === "shadcn" ? `shadcn から写すコード（${copied.join("、")}）` : o.package ?? o.id, license: o.license }))],
      conditions: uniq([
        ...source.conditions.filter((c) => !(local && c.includes("shadcn の設定"))),
        ...(!item.reducedMotion && Array.isArray(item.attributes.motion) && item.attributes.motion.length ? ["動きを減らす設定への対応が、部品のソースにない。足してから使う"] : []),
        ...(item.attributes.expression !== "unknown" && item.attributes.expression.length ? ["装飾の上の文字のコントラストと、描画の重さを確かめる"] : []),
        // 通信、版、ライセンスの注意は、ライブラリの記録にある。design/ui では shadcn の設定の注意は当たらない
        ...used.flatMap((o) => [...o.rules, ...(local && o.id === "shadcn" ? [] : o.caveats)]),
      ]),
      install: copying ? [] : [fill(source.install, item.name, item.file), ...(item.unlisted ?? [])],
      docs: [item.docs ?? fill(source.docs, item.name, item.file), fill(source.code, item.name, item.file)],
      example: item.example,
    }
    if (copying) {
      // 型だけのパッケージは開発の依存
      const specs = added.map((o) => `${o.package}@^${series(o.version)}`)
      const types = specs.filter((spec) => spec.startsWith("@types/")), runtime = specs.filter((spec) => !spec.startsWith("@types/"))
      record.install = [...(runtime.length ? [`npm install ${runtime.join(" ")}`] : []), ...(types.length ? [`npm install --save-dev ${types.join(" ")}`] : [])]
      const folder = `src/external/${item.source}`
      // 部品と一緒に写るファイルは、同じフォルダに名前だけで並べる
      const files = [...[item, ...siblings].map((i) => [`${i.name}.tsx`, i.file]), ...(item.support ?? []).map((file) => [file.split("/").at(-1), file])]
      // Tremor のファイル名は、公式のソースの名前（BarList.tsx）のままにする。読み込み先が合う
      record.copy = [
        ...files.map(([name, file]) => ({ to: `${folder}/${item.source === "tremor" ? file.split("/").at(-1) : name}`, from: `${source.repository}/raw/${source.commit}/${file}` })),
        ...copied.map((n) => ({ to: `${folder}/${n}.tsx`, from: SHADCN_FILE.replace("{name}", n), field: "files[0].content" })),
      ]
      // design/ui を持つプロジェクトは、手元の cn を使う
      const cn = local ? "@ui/lib/utils" : "@/lib/utils"
      const rewrites = {
        "magic-ui": [{ from: "@/lib/utils と cn", to: cn }, { from: "@/components/ui/<名前> と @/registry/magicui/<名前>", to: "./<名前>" }],
        "motion-primitives": [{ from: "@/lib/utils", to: cn }, { from: "@/components/ui/<名前> と @/hooks/<名前>", to: "./<名前>" }],
        tremor: [{ from: "../../utils/<名前>、../../hooks/<名前>、../<名前>/<名前>", to: "./<名前>" }],
      }[item.source]
      if (rewrites) record.rewrites = rewrites
      if (styled.length) record.css = `${source.repository}/raw/${source.commit}/registry.json の ${styled.join("、")} の項目にある css と cssVars を、アプリの CSS に書く（cssVars.theme は @theme inline の中）。書かないと動きか見た目が欠ける`
      record.conditions.push(local ? "shadcn add は使わない。下の「写すファイル」を写し、読み込み先を直す" : "下の「写すファイル」を写し、読み込み先を直す", ...(local ? ["写したコードは、そのままでは audit:ui に不適合になることがある"] : []))
      record.example = ["// 使うと決めたら、部品のファイルを写して読み込む。この例は、写した先と同じフォルダに置く", ...item.example.map((line) => line.replace(/"@\/components\/(?:ui\/|tremor\/)?([^"]+)"/, '"./$1"'))]
    }
    for (const key of ["style", "install", "dependencies"]) if (!record[key]?.length) delete record[key]
    if (links.has(record.id)) record.samples = links.get(record.id)
    Object.assign(record, usageOf(item))
    return Object.defineProperties(record, { symbols: { value: [] }, supplement: { value: ADDED_SOURCES.includes(item.source) } })
  })
}

/* ---------- 検索 ---------- */
/** 文の中で名指ししたライブラリ */
const LIBRARY_NAMES = [["mantine", "mantine"], ["hero[ -]?ui", "heroui"], ["react[ -]?aria", "react-aria-components"], ["shadcn(?:[ /-]?ui)?", "shadcn"], ["recharts", "recharts"], ["tanstack(?:[ -]?table)?", "tanstack-table"]]
  .map(([word, id]) => [new RegExp(`(?<![a-z0-9])(?:${word})(?![a-z0-9])`), id])
/** 足した部品は、一番強い候補の2割に届かない一致（1語がかすっただけ）を出さない */
const ADDED_THRESHOLD = 0.2
const indexes = new WeakMap()
/** 索引は、使う側（業務か参考）だけを、最初の検索で用意する */
function indexOf(records) {
  if (!indexes.has(records)) indexes.set(records, createIndex(records, { prebuilt: records.indexName }))
  return indexes.get(records)
}

/**
 * id そのもので探したものは、先頭にする。見本の名前（「Odometer Stepper」）そのもので探したら、対応する部品を先頭へ移す。
 * 見本の点は一番上の点にそろえる。索引には足さず、足切りの基準も変えないので、ほかの候補は増えも減りもしない
 */
function ranked(records, text) {
  const q = normalize(text).trim()
  const hits = rankedByScore(records, text)
  // 同じ名前やキーワードを持つ部品は、追加前の部品を先に出す。id で探したときは、その部品が先頭のまま
  const same = (h) => hasWord(h.record, q)
  const last = hits.findLastIndex((h) => !isExtra(h.record) && same(h))
  const early = hits.slice(0, Math.max(0, last)).filter((h) => isExtra(h.record) && h.record.id !== q && same(h))
  if (!early.length) return hits
  const rest = hits.filter((h) => !early.includes(h))
  rest.splice(rest.indexOf(hits[last]) + 1, 0, ...early)
  return rest
}

/** 名前かキーワードが、言葉そのものか */
const hasWord = (record, q) => [record.name.ja, record.name.en, ...record.keywords].some((n) => normalize(n) === q)

function rankedByScore(records, text) {
  const byId = records.byId ?? new Map(records.map((r) => [r.id, r]))
  const q = normalize(text).trim()
  let hits = indexOf(records)(text).map((h) => ({ record: byId.get(h.id), score: h.score, strength: h.strength, extra: h.extra === true }))
  // 足した部品は、基本の部品と言葉を分け合うので点が低い。日英の名前そのもので探したものは、先頭にする
  const taken = records.some((r) => !isExtra(r) && hasWord(r, q))
  const titled = taken ? [] : records.filter((r) => isExtra(r) && [r.name.ja, r.name.en].some((n) => normalize(n) === q))
  const exact = byId.get(q)
  const first = exact ? [exact] : titled
  if (first.length) return [...first.map((record) => ({ record, score: Infinity, extra: isExtra(record) })), ...hits.filter((h) => !first.includes(h.record))]
  const named = LIBRARY_NAMES.filter(([pattern]) => pattern.test(q)).map(([, id]) => id)
  if (named.length) {
    const uses = (r) => r.direct?.some((id) => named.includes(id)) === true
    hits = hits.sort((a, b) => uses(b.record) - uses(a.record))
    // 「Mantine ボタン」のように残りが部品の名前かキーワードなら、そのライブラリの部品を先頭にする
    const rest = LIBRARY_NAMES.reduce((t, [pattern]) => t.replace(pattern, " "), q).replace(/^[\sの]+|[\sの]+$/g, "")
    const own = records.filter((r) => uses(r) && [r.name.ja, ...r.keywords].some((n) => normalize(n).replace(/\(.*\)$/, "") === rest)).sort((a, b) => isExtra(a) - isExtra(b))
    if (own.length) return [...own.map((record) => ({ record, score: Infinity, extra: isExtra(record) })), ...hits.filter((h) => !own.includes(h.record))]
  }
  const scores = new Map(hits.map((h) => [h.record, h.score]))
  const targets = records.filter((r) => r.samples?.some((s) => normalize(s.title) === q)).sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0))
  if (!targets.length) return hits
  const top = hits[0]?.score ?? 1
  return [...targets.map((record) => ({ record, score: top, sample: true, extra: isExtra(record) })), ...hits.filter((h) => !targets.includes(h.record))]
}

/* ---------- 見た目の5軸 ---------- */
const KNOWN = [...facets.terms.flatMap((t) => t.words), ...facets.generic].map(normalize)
const FILLER = facets.filler.map(normalize)
const TERMS = facets.terms.flatMap((t) => t.words.map((word) => ({ ...t, word, key: normalize(word) }))).sort((a, b) => b.key.length - a.key.length)

/** 英数字は語の途中を当てない。カタカナは、前後のカタカナが知っている言葉（「モダンデザイン」）のときだけ当てる */
function findTerm(text, key) {
  for (let at = text.indexOf(key); at >= 0; at = text.indexOf(key, at + 1)) {
    const before = text.slice(0, at), after = text.slice(at + key.length)
    if (/^[a-z0-9]/.test(key) && /[a-z]$/.test(before)) continue
    if (/[a-z0-9]$/.test(key) && /^[a-z]/.test(after)) continue
    if (/^[ァ-ヺー]/.test(key) && /[ァ-ヺー]$/.test(before) && !KNOWN.some((w) => before.endsWith(w))) continue
    if (/[ァ-ヺー]$/.test(key) && /^[ァ-ヺー]/.test(after) && !KNOWN.some((w) => after.startsWith(w))) continue
    return at
  }
  return -1
}

/** 飾りの言葉（「風」「向け」）を語の単位で除く。「fluid」の「ui」や「時系列」の一部は残る */
function dropFiller(text) {
  const segments = [...segmenter.segment(text)].map((s) => s.segment), kept = []
  for (let i = 0; i < segments.length; i++) {
    // 「情報密度」のように2つに切れる言葉は、続きの語をつないで比べる
    let end = segments.length
    while (end > i && !FILLER.includes(segments.slice(i, end).join(""))) end--
    if (end === i) kept.push(segments[i])
    else { kept.push(" "); i = end - 1 }
  }
  return kept.join("")
}

/**
 * 文から見た目の条件を取り出す。言葉1つが条件1つ。1つの言葉に値が複数あれば、どれかでよい。
 * rest は残った探す言葉。weak の言葉は、ほかの条件があるときだけ条件にする（「ダッシュボード」は業務の言葉でもある）。
 * weak は、条件にした業務の言葉。探す言葉が残らないとき、補欠候補を探すのに使う
 */
export function parseQuery(text) {
  let rest = ` ${normalize(text)} `
  const found = []
  for (const term of TERMS) {
    const at = findTerm(rest, term.key)
    if (at < 0) continue
    found.push({ axis: term.axis, values: term.values, word: term.word, weak: term.weak === true })
    rest = `${rest.slice(0, at)} ${rest.slice(at + term.key.length)}`
  }
  if (!found.some((g) => !g.weak)) return { groups: [], rest: normalize(text).trim(), weak: [] }
  rest = dropFiller(rest)
  return { groups: found.map(({ weak, ...g }) => g), rest: tokenize(rest).length ? rest.trim() : "", weak: found.filter((g) => g.weak).map((g) => g.word) }
}

const hitsOf = (attributes, group) => (Array.isArray(attributes?.[group.axis]) ? group.values.filter((v) => attributes[group.axis].includes(v)).length : 0)

/**
 * 条件を満たした数と、当たった値の数。版（variants）があれば、一番合う版で数える。
 * required（指定した条件）をすべて満たす版がなければ null。
 * 満たさない軸は、値があって違う（unmet）と、確かめていない（unverified）に分ける
 */
export function matchFacets(record, groups, required = []) {
  const versions = [record, ...(record.variants ?? [])].map((v, i) => ({ attributes: v.attributes, variant: i ? v.name : undefined }))
    .filter((v) => required.every((g) => hitsOf(v.attributes, g)))
  const scored = versions.map(({ attributes, variant }) => {
    const hits = groups.map((g) => hitsOf(attributes, g))
    const missed = (verified) => groups.filter((g, i) => !hits[i] && Array.isArray(attributes?.[g.axis]) === verified).map((g) => g.axis)
    return { count: hits.filter(Boolean).length, values: hits.reduce((a, b) => a + b, 0), variant, unmet: missed(true), unverified: missed(false) }
  })
  return scored.reduce((best, next) => (!best || next.count > best.count || (next.count === best.count && next.values > best.values) ? next : best), null)
}

/** 「--motion smooth,bounce --motion follow」は、（滑らか か 弾む）かつ 追従 */
function flagGroups(values) {
  return AXES.flatMap((axis) => (values[axis] ?? []).map((text) => {
    const allowed = facets.axes[axis].values
    const ids = text.split(",").map((v) => Object.keys(allowed).find((id) => id === v.trim() || normalize(allowed[id].label) === normalize(v.trim())))
    if (ids.some((id) => !id)) throw new Error(`--${axis} は ${Object.entries(allowed).map(([id, v]) => `${id}（${v.label}）`).join("、")} のどれか`)
    return { axis, values: ids }
  }))
}

/** 名前やキーワードそのもので探したときは、中の言葉（「数値が変わる動き」）を条件にしない */
function isName(records, q) {
  // 「ガラス」のように条件の言葉そのものなら、同じキーワードがあっても条件として扱う
  if (TERMS.some((t) => t.key === q)) return false
  return records.some((r) => [r.id, r.name.ja, r.name.en, ...r.keywords].some((n) => normalize(n) === q))
}

/** 「Magic UI」のように提供元の名前を言ったら、その提供元の部品を探す。id（magicui-globe）は含めない */
const SOURCE_NAMES = [["magic-ui", /(?<![a-z0-9])magic[ -]?ui(?![a-z0-9-])/], ["affectui", /(?<![a-z0-9])affect[ -]?ui(?![a-z0-9-])/], ["motion-primitives", /(?<![a-z0-9])motion[ -]?primitives(?![a-z0-9-])/], ["tremor", /(?<![a-z0-9])tremor(?:[ -]?raw)?(?![a-z0-9-])/]]
/** 提供元を名指ししたときに、業務の一覧から出すライブラリの項目。先に書いたものを先に出す */
const SOURCE_ITEMS = { "motion-primitives": ["motion-primitives"], tremor: ["tremor-raw", "tremor"] }

const PARTICLES = new Set(["の", "と", "や", "も", "を", "は", "が", "に", "で", "な", "から", "まで", "より", "へ", "だけ"])
/** 助詞と飾りの言葉しかないか。分かち書き（tokenize）はひらがなの語を落とすので、探す言葉がないことの判定には使わない */
const isBlank = (text) => [...segmenter.segment(dropFiller(text))].every((s) => !s.isWordLike || PARTICLES.has(s.segment))

function showcaseOverview({ rest, weak }) {
  // 属性語や提供元の名前を除いた後に残る接続語を取り除く
  const topic = rest.replace(/^(?:(?:のある|がある|された|な|の|と|や|and\b|[、・,+&/])\s*)+/, "").replace(/\s+/g, "").replace(/の$/, "")
  return /^(?:(?:製品の?)?紹介(?:ページ|画面)?|製品の?体験|第一印象|ファーストビュー?|ランディングページ|showcase)$/.test(topic)
    || (/^(?:製品の?)?$/.test(topic) && weak.some((word) => ["紹介ページ", "ランディングページ"].includes(word)))
}

function parseSearch(records, text, aim) {
  let q = normalize(text).trim()
  const named = SOURCE_NAMES.filter(([, pattern]) => pattern.test(q))
  for (const [, pattern] of named) q = q.replace(pattern, " ").trim()
  const parsed = !q || isName(records.names ?? records, q) ? { groups: [], rest: q, weak: [] } : parseQuery(q)
  // 名前を除いた残りが「の部品」のように助詞と飾りだけなら、その提供元の全部。「おしゃれ」は条件として読んだ後なので残る
  if (named.length && !parsed.groups.length && isBlank(parsed.rest)) parsed.rest = ""
  const overview = aim === "showcase" && showcaseOverview(parsed)
  return { ...parsed, ...(overview && { rest: "", weak: [] }), overview, sources: named.map(([id]) => id) }
}

/**
 * 条件をすべて満たすもの（full）と、言葉か一部の条件は合うが満たすと言えないもの（others。補欠候補）に分ける。
 * required（指定した条件）を満たさないものは、どちらにも入れない。
 * 見せないもの（visible）と、言葉に合わないもの（relevant、threshold）は、分ける前に除く。
 * 先に分けると、出さないものが条件を満たしたことになり、ほかの候補まで消える
 */
function select(records, { groups, rest, weak }, { keep, required, visible, primary = visible, threshold, relevant, rank = ranked }) {
  const match = (hits) => hits.filter((h) => keep(h.record)).flatMap((h, order) => {
    const matched = matchFacets(h.record, groups, required)
    return matched ? [{ ...h, ...matched, order }] : []
  })
  const byWords = (words) => {
    const hits = match(rank(records, words))
    // 足切りの基準は、--all や状態の指定に左右されないように、既定で見える候補から決める
    const usual = hits.filter((h) => !hiddenByDefault(h.record))
    const top = (list, key) => Math.max(0, ...list.map((h) => h[key]).filter((s) => s !== Infinity))
    // 追加前の部品は、追加前の部品の中の点で切る
    const baseTop = top((usual.some((h) => !h.extra) ? usual : hits).filter((h) => !h.extra), "score")
    // 足した部品は、重みを除いた一致の強さで、追加前の部品も含めた一番上と比べて切る
    const strongest = top(usual.length ? usual : hits, "strength")
    const enough = (h) => (h.extra ? h.strength >= strongest * Math.max(threshold, ADDED_THRESHOLD) : h.score >= baseTop * threshold)
    const q = normalize(words).trim()
    return hits.filter((h) => h.score === Infinity || hasWord(h.record, q) || (enough(h) && (h.sample || relevant(h.record, words, h.score))))
  }
  const full = (h) => h.count === groups.length
  if (rest) {
    // 条件にした業務の言葉（「入力フォーム」）も探す言葉に残す。残りが別の言葉でも、業務の部品が消えないように
    const hits = byWords([rest, ...weak].join(" "))
    return { full: hits.filter(full), others: hits.filter((h) => !full(h)) }
  }
  // 条件だけのとき。業務の言葉（「入力フォーム」）も条件にしたなら、その言葉に合う順にする
  const hits = match(records.map((record) => ({ record, score: 1 })))
  const words = weak.length ? byWords(weak.join(" ")) : []
  const wordScore = new Map(words.map((h) => [h.record.id, h.score]))
  // その言葉そのものをキーワードに持つ部品（「アニメーション」）は、条件が同じなら先に出す
  const keyword = (h, test) => groups.some((g) => g.word && h.record.keywords.some((k) => test(normalize(k), normalize(g.word))))
  const named = (h) => (keyword(h, (k, w) => k === w) ? 2 : keyword(h, (k, w) => k.includes(w)) ? 1 : 0)
  // 「ミニマル」なら飾りの少ない順、ほかは動きと表現の多い順にする
  const size = (value) => (Array.isArray(value) ? value.length : 0)
  const richness = (h) => (size(h.record.attributes?.motion) + size(h.record.attributes?.expression)) * (groups.some((g) => g.values.includes("minimal")) ? -1 : 1)
  // 比較のたびに正規化し直さないように、部品ごとに1回だけ数える
  const once = (measure) => {
    const memo = new Map()
    return (h) => memo.get(h) ?? memo.set(h, measure(h)).get(h)
  }
  const namedOf = once(named), richnessOf = once(richness)
  const order = (a, b) => b.count - a.count || (wordScore.get(b.record.id) ?? 0) - (wordScore.get(a.record.id) ?? 0)
    || namedOf(b) - namedOf(a) || b.values - a.values || richnessOf(b) - richnessOf(a) || ORDER.indexOf(a.record.status) - ORDER.indexOf(b.record.status) || a.order - b.order
  const matched = hits.filter(full).sort(order)
  const byName = words.filter((h) => !full(h))
  // 代わりを出すかは、見せるものがあるかで決める。見せないものは、隠した件数を数えるために残す
  const seen = (list) => list.some((h) => primary(h.record))
  if (seen(byName) || seen(matched) || !groups.length) return { full: matched, others: byName }
  const listed = new Set(byName.map((h) => h.record.id))
  return { full: matched, others: [...byName, ...hits.filter((h) => h.count > 0 && !full(h) && !listed.has(h.record.id)).sort(order)] }
}

const asResult = (h) => (h.variant ? { ...h.record, matchedVariant: h.variant } : h.record)
const asAlternate = (h) => ({ ...asResult(h), unmet: h.unmet, unverified: h.unverified })

/** 同じ候補と言葉の順位付けは、紹介の各枠と演出の件数の計算で使い回す */
function memoRank() {
  const memo = new WeakMap()
  return (records, text) => {
    if (!memo.has(records)) memo.set(records, new Map())
    const byText = memo.get(records)
    if (!byText.has(text)) byText.set(text, ranked(records, text))
    return byText.get(text)
  }
}

const effectMode = ({ effects, withEffects }) => effects ? "expressive" : withEffects ? "all" : "practical"
const matchesMode = (r, mode) => mode === "all" || (r.tier === "expressive") === (mode === "expressive")

/** 除いた演出の件数は、同じ検索条件で数える */
function selectByTier(records, query, { mode, rank, ...options }) {
  const selected = select(records, query, { ...options, rank, keep: (r) => options.keep(r) && matchesMode(r, mode) })
  if (mode !== "practical") return { ...selected, excluded: [] }
  const every = select(records, query, { ...options, rank })
  const excluded = [...every.full, ...every.others].filter((h) => h.record.tier === "expressive" && options.visible(h.record))
  return { ...selected, excluded }
}

/** 除いた演出の件数と、一番上の候補が演出かどうか */
const effectsOf = (excluded, kept) => ({ effectsHidden: excluded.length, effectsFirst: excluded.length > 0 && Math.max(...excluded.map((h) => h.score ?? 0)) > Math.max(0, ...kept.map((h) => h.score ?? 0)) })

/**
 * results は条件をすべて満たすもの、alternates は補欠候補。relaxed は、補欠候補しかないこと。
 * 参考と禁止は、--all か状態の指定がなければ出さない
 */
export function search(records, text, options = {}) {
  return searchBusiness(records, parseSearch(records, text, options.intent), options)
}

function searchBusiness(records, query, { category, kind, status, family, all = false, effects, withEffects, limit = 8, alternateLimit = Math.min(limit, 5), facets: required = [], intent: aim, only = query.overview ? aim : undefined, focus, rank = memoRank() }) {
  const visible = (r) => (status ? r.status === status : all || !hiddenByDefault(r))
  const named = query.sources.flatMap((source) => SOURCE_ITEMS[source] ?? [source])
  const { full, others, excluded } = selectByTier(records, query, {
    // 提供元を名指ししたら、業務の一覧からは、その提供元のライブラリの項目だけを見る
    keep: (r) => (!category || r.category === category) && (!kind || r.kind === kind) && (!family || r.family === family) && (!only || r.intents.includes(only)) && (!focus || r.showcaseRole === focus) && (!query.sources.length || named.includes(r.id)),
    required, visible, mode: effectMode({ effects, withEffects }), rank,
    // 条件の代わりを出すかは、--all に左右されないように、既定で見える候補で決める
    primary: status ? visible : (r) => !hiddenByDefault(r),
    // 1語がかすっただけのものは出さない
    threshold: 0.15, relevant: () => true,
  })
  // 名指ししただけのときは、今の部品集を先に出す
  const ordered = (hits) => (query.sources.length && !query.rest ? [...hits].sort((a, b) => named.indexOf(a.record.id) - named.indexOf(b.record.id)) : hits)
  const shown = preferKeepingExact(ordered(full).filter((h) => visible(h.record)), aim), alternates = preferKeepingExact(others.filter((h) => visible(h.record)), aim)
  const hidden = status || all ? 0 : [...full, ...others].filter((h) => hiddenByDefault(h.record)).length
  return {
    results: shown.slice(0, limit).map(asResult), total: shown.length,
    alternates: alternates.slice(0, alternateLimit).map(asAlternate), alternateTotal: alternates.length,
    hidden, ...effectsOf(excluded, [...shown, ...alternates]), facets: [...required, ...query.groups], relaxed: !shown.length && alternates.length > 0,
  }
}

/** 参考の外部部品。普通の検索でも、言葉か条件に合えば、推奨とは別の枠に出す。補欠候補は、条件を満たすものがないときだけ出す */
export function searchExternal(externals, records, text, options = {}) {
  return searchReferences(externals, parseSearch({ names: records.names ?? [...records, ...externals] }, text, options.intent), options)
}

function searchReferences(externals, query, { category, kind, status, source, family, effects, withEffects, limit = 5, alternateLimit = Math.min(limit, 5), facets: required = [], intent: aim, only = query.overview ? aim : undefined, focus, rank = memoRank() }) {
  const facetsOf = [...required, ...query.groups]
  const none = { results: [], total: 0, alternates: [], alternateTotal: 0, effectsHidden: 0, effectsFirst: false, facets: facetsOf, relaxed: false }
  if ((kind && kind !== "external") || (status && status !== "reference")) return none
  // 言葉で名指しした提供元と --source が違えば、当てはまる部品はない
  if (source && query.sources.length && !query.sources.includes(source)) return none
  const from = source ? [source] : query.sources
  // 説明の文がかすっただけのもの、「UI」のようなどの部品にも当たる言葉は出さない
  const relevant = (r, rest, score) => {
    const words = tokenize(rest).filter((w) => !FILLER.includes(w))
    return score === Infinity || [r.id, r.name.ja, r.name.en, ...r.keywords].some((n) => tokenize(n).some((w) => words.includes(w)) || contains(normalize(rest), normalize(n)))
  }
  if (!query.rest && !facetsOf.length && !query.sources.length && !query.overview) return none
  const { full, others, excluded } = selectByTier(externals, query, {
    keep: (r) => (!category || r.category === category) && (!family || r.family === family) && (!only || r.intents.includes(only)) && (!focus || r.showcaseRole === focus) && (!from.length || from.includes(r.sourceId)),
    required, visible: () => true, threshold: 0.3, relevant, mode: effectMode({ effects, withEffects }), rank,
  })
  const alternates = preferKeepingExact(full.length ? [] : others, aim)
  return {
    results: preferKeepingExact(full, aim).slice(0, limit).map(asResult), total: full.length,
    alternates: alternates.slice(0, alternateLimit).map(asAlternate), alternateTotal: alternates.length,
    ...effectsOf(excluded, [...full, ...alternates]), facets: facetsOf, relaxed: alternates.length > 0,
  }
}

/* ---------- 検索の要求 ---------- */
const SOURCES = ["business", "magic-ui", "affectui", "motion-primitives", "tremor"]
const REQUEST_KEYS = ["command", "query", "category", "kind", "status", "source", "family", "all", "effects", "withEffects", "group", "limit", "facets", "intent", "focus"]
/** 「演出」「派手な装飾」のように、演出そのものだけを頼む言い方 */
const EFFECT_ASK = /^(?:派手|演出|装飾|飾り|エフェクト|effects?|decorations?)+$/
const isEffectAsk = (text) => EFFECT_ASK.test([...segmenter.segment(normalize(text))].map((s) => s.segment).filter((w) => w.trim() && !PARTICLES.has(w)).join(""))

const chosenFrom = (name, value, allowed) => {
  if (value !== undefined && !allowed.includes(value)) throw new Error(`--${name} は ${allowed.join("、")} のどれか`)
  return value
}

const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v)

/** CLI の search、list、batch の共通の要求を調べて、検索できる形にする。知らない項目は黙って無視しない */
/** common は batch の全件への指定。探す言葉は各件にあるので、ここでは求めない */
function readRequest(catalog, request, { common = false } = {}) {
  if (typeof request === "string") request = { query: request }
  if (!isPlain(request)) throw new Error("要求は、探す言葉か、項目を持つオブジェクト")
  for (const key of Object.keys(request)) if (!REQUEST_KEYS.includes(key)) throw new Error(`知らない指定: ${key}（使えるのは ${REQUEST_KEYS.join("、")}）`)
  const command = chosenFrom("command", request.command ?? "search", ["search", "list"])
  // 型の違う値は、読み替えない（"false" を true にしない）
  for (const key of ["all", "effects", "withEffects", "group"]) if (request[key] !== undefined && typeof request[key] !== "boolean") throw new Error(`${key} は true か false`)
  if (request.query !== undefined && typeof request.query !== "string") throw new Error("query は文字列")
  if (request.facets !== undefined && !isPlain(request.facets)) throw new Error('facets は {"motion":["smooth"]} のように、軸ごとの指定')
  const facetValues = Object.fromEntries(Object.entries(request.facets ?? {}).map(([axis, v]) => {
    chosenFrom("facets", axis, AXES)
    const values = [v].flat()
    if (!values.length || values.some((x) => typeof x !== "string")) throw new Error(`facets の ${axis} は、文字列か文字列の配列`)
    return [axis, values]
  }))
  const text = (request.query ?? "").trim(), limit = request.limit
  if (limit !== undefined && !(Number.isInteger(limit) && limit > 0)) throw new Error("--limit は1以上の整数")
  const extra = flagGroups(facetValues)
  const intent = chosenFrom("intent", request.intent, INTENTS)
  const focus = chosenFrom("focus", request.focus, Object.keys(SHOWCASE))
  if (focus && !common && intent !== "showcase") throw new Error("--focus は --intent showcase と一緒に指定する")
  if (request.effects && request.withEffects) throw new Error("--effects と --with-effects は同時に指定できない")
  const effects = request.effects === true
  const withEffects = request.withEffects ?? (request.effects === undefined && intents.intents[intent]?.effects === true)
  const mode = effectMode({ effects, withEffects })
  if (!common && command === "search" && !text && !extra.length && !intent && !effects) {
    throw new Error(withEffects ? "探す言葉を指定する。一覧は list --with-effects で出す" : "探す言葉を指定する")
  }
  const onlyAskingForEffects = isEffectAsk(text)
  const query = onlyAskingForEffects && (effects || intent === "showcase") ? "" : text
  return {
    command, query, limit, extra, intent, focus, all: request.all ?? false, effects, withEffects, mode, group: request.group ?? false,
    explicit: onlyAskingForEffects && mode === "practical" && command === "search",
    category: chosenFrom("category", request.category, Object.keys(catalog.categories)),
    kind: chosenFrom("kind", request.kind, Object.keys(KIND)),
    status: chosenFrom("status", request.status, ORDER),
    source: chosenFrom("source", request.source, SOURCES),
    family: chosenFrom("family", request.family, Object.keys(read("families.json").families)),
  }
}

/**
 * 言葉も条件もなく、意図だけで探すとき。向く部品を、系統が偏らないように1件ずつ回して並べる
 */
function fitting(list, intent) {
  const priority = (r) => intent === "showcase" ? (showcaseOrder.get(r.id) ?? showcaseOrder.size) : 0
  const fit = list.filter((r) => r.intents.includes(intent)).sort((a, b) => priority(a) - priority(b) || ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
  const turns = new Map([...Map.groupBy(fit, (r) => r.family).values()].flatMap((rows) => rows.map((r, i) => [r, i])))
  return fit.sort((a, b) => turns.get(a) - turns.get(b))
}

const emptyResult = (facetsOf) => ({ results: [], total: 0, alternates: [], alternateTotal: 0, hidden: 0, effectsHidden: 0, effectsFirst: false, facets: facetsOf, relaxed: false })

function findCandidates(catalog, q, parsed, rank) {
  const { records, externals } = catalog
  const { query, category, kind, status, source, all, effects, withEffects, family, extra, intent: aim, focus, mode } = q
  // list は指定がなければ全件。指定した条件（--motion など）は、満たすものだけを出す
  const size = q.command === "list" ? Infinity : undefined
  // 言葉のない検索、紹介全体の検索、list は、意図に向く候補だけを出す
  const only = aim && (q.command === "list" || !query || parsed.overview) ? aim : undefined
  const hasTerms = q.command === "search" && query && (!parsed.overview || parsed.groups.length || parsed.sources.length)
  const usesSearch = hasTerms || extra.length
  const options = { category, kind, status, source, family, all, effects, withEffects, limit: q.limit ?? size, alternateLimit: q.limit, facets: extra, intent: aim, only, focus, rank }
  const skipBusiness = source && source !== "business", skipExternal = source === "business"
  let found, reference
  if (q.explicit) [found, reference] = [emptyResult(extra), emptyResult(extra)]
  else if (usesSearch) {
    found = skipBusiness ? emptyResult(extra) : searchBusiness(records, parsed, options)
    reference = skipExternal ? emptyResult(extra) : searchReferences(externals, parsed, options)
  } else {
    const inside = (r) => (!category || r.category === category) && (!kind || r.kind === kind) && (!family || r.family === family) && (!focus || r.showcaseRole === focus)
    const suits = (list) => (only ? fitting(list, only) : list)
    const matched = skipBusiness ? [] : suits(records.filter(inside))
    const visible = (r) => status ? r.status === status : all || !hiddenByDefault(r)
    const inScope = matched.filter((r) => matchesMode(r, mode))
    const listedBusiness = inScope.filter(visible)
    const hidden = status || all ? 0 : inScope.length - listedBusiness.length
    // search は一覧にしないので、意図だけのときも件数で切る
    const count = q.limit ?? (q.command === "search" ? 8 : undefined)
    const effectsHidden = mode === "practical" ? matched.filter((r) => r.tier === "expressive" && visible(r)).length : 0
    found = { ...emptyResult(extra), results: listedBusiness.slice(0, count), total: listedBusiness.length, hidden, effectsHidden }
    // 外部部品は件数が多いので、提供元、分類、系統、状態を指定したときと --all で出す
    const listed = !skipExternal && (only || effects || source || family || kind === "external" || status === "reference" || all || (category && !inScope.length))
    const others = skipExternal || (status && status !== "reference") ? [] : suits(externals.filter((r) => inside(r) && (!source || r.sourceId === source)))
    const shown = others.filter((r) => matchesMode(r, mode))
    reference = { ...emptyResult(extra), results: listed ? shown.slice(0, q.limit ?? (q.command === "search" ? 5 : undefined)) : [], total: shown.length, effectsHidden: mode === "practical" ? others.length - shown.length : 0 }
  }
  return { skipBusiness, found, reference }
}

function resultFields({ found, reference }, aim) {
  const marked = (list) => (aim ? list.map((r) => ({ ...r, fitsIntent: r.intents.includes(aim) })) : list)
  return {
    results: marked(found.results), total: found.total, alternates: marked(found.alternates), alternateTotal: found.alternateTotal, hidden: found.hidden, relaxed: found.relaxed,
    references: marked(reference.results), referenceTotal: reference.total, referenceAlternates: marked(reference.alternates), referenceAlternateTotal: reference.alternateTotal, referencesRelaxed: reference.relaxed,
  }
}
const resultItems = (r) => [...r.results, ...r.alternates, ...r.references, ...r.referenceAlternates]

/** CLI の --json と batch は同じ応答を使う。紹介の各枠は独立した件数で取り出す */
function respond(catalog, request) {
  const q = readRequest(catalog, request)
  const { intent: aim, focus, mode } = q
  const parsed = parseSearch(catalog.records, q.command === "search" ? q.query : "", aim)
  const rank = memoRank()
  const candidates = findCandidates(catalog, q, parsed, rank)
  const { skipBusiness, found, reference } = candidates
  // 業務の一覧を見ないときは、外部の検索が使った条件（指定と言葉の両方）を表示する
  const conditions = skipBusiness ? reference.facets : found.facets
  const hiddenEffects = found.effectsHidden + reference.effectsHidden
  const nothing = !found.results.length && !reference.results.length
  let notice
  if (q.explicit) notice = "演出を探すときは --effects を付ける"
  else if (hiddenEffects && (found.effectsFirst || reference.effectsFirst || nothing)) notice = `この言葉の候補は演出が中心（${hiddenEffects}件は出していない）。必要なら --effects を付ける`
  else if (hiddenEffects) notice = `演出の${hiddenEffects}件は出していない（--effects で出す）`
  const response = {
    ...resultFields(candidates, aim), facets: conditions,
    effects: { mode, included: mode !== "practical", hidden: hiddenEffects, ...(notice ? { notice } : {}) },
    ...(aim && { intent: { id: aim, label: intents.intents[aim].label, note: "合う候補を先に出す。使う数の決まりはなく、画面の主な作業に効くものだけを選ぶ" } }),
  }
  if (aim === "showcase") {
    const roles = focus ? [focus] : Object.keys(SHOWCASE).filter((role) => mode === "all" || (role === "first-impression") === (mode === "expressive"))
    response.showcase = roles.map((role) => ({
      role, label: SHOWCASE[role], ...resultFields(focus ? candidates : findCandidates(catalog, { ...q, focus: role }, parsed, rank), aim),
    }))
  }
  if (q.group) {
    const items = [...(response.showcase ?? []).flatMap(resultItems), ...resultItems(response)]
    response.groups = groupByFamily([...new Map(items.map((r) => [r.id, r])).values()])
  }
  return { response, q, skipBusiness, reference, found, mentioned: parsed.sources }
}

/** 系統ごとに、最初に出た順でまとめる */
export function groupByFamily(list) {
  const { families } = read("families.json")
  return [...Map.groupBy(list, (r) => r.family)].map(([id, members]) => ({ family: id, label: families[id].label, members: members.map((r) => r.id) }))
}

/**
 * 読み込んだカタログ、索引、解析した言葉を、同じプロセスの中で使い回す。
 * search の戻り値は、CLI の search --json（command が list なら list --json）と同じ内容
 */
export function createSearcher({ local, cwd = process.cwd() } = {}) {
  return createSearcherFrom(load({ local: local ?? existsSync(join(cwd, "design/ui/grid.tsx")), cwd }))
}

function createSearcherFrom(catalog) {
  const searchOne = (request) => structuredClone(respond(catalog, request).response)
  return {
    catalog,
    search: searchOne,
    /** どれか1件でも指定が誤っていれば、何も検索せずに失敗する */
    batch(requests, defaults = {}) {
      if (!Array.isArray(requests) || !requests.length) throw new Error("要求の配列を指定する")
      const given = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
      // 全件への指定は、各件に上書きされると誤りが隠れるので、重ねる前に1回だけ調べる
      try {
        if (!isPlain(defaults)) throw new Error("項目を持つオブジェクト")
        readRequest(catalog, given(defaults), { common: true })
      } catch (e) { throw new Error(`全件への指定: ${e.message}`) }
      const merged = Array.from(requests, (r, i) => {
        try {
          if (typeof r !== "string" && !isPlain(r)) throw new Error("要求は、探す言葉か、項目を持つオブジェクト")
          const own = given(typeof r === "string" ? { query: r } : r), request = { ...given(defaults), ...own }
          // 見た目の条件は、軸ごとに重ねる。全件への指定と同じ軸は、各件の指定を使う
          if (isPlain(defaults.facets) && isPlain(own.facets)) request.facets = { ...defaults.facets, ...own.facets }
          readRequest(catalog, request)
          return request
        } catch (e) { throw new Error(`${i + 1}件目: ${e.message}`) }
      })
      return { results: merged.map((request) => ({ request, ...searchOne(request) })) }
    },
  }
}

/* ---------- 系統 ---------- */
export function familyView(catalog, id, { effects, withEffects, all = false } = {}) {
  const { families } = read("families.json")
  if (!Object.hasOwn(families, id)) throw new Error(`知らない系統: ${id}（family で一覧を見る）`)
  const members = [...catalog.records, ...catalog.externals].filter((r) => r.family === id)
  const allowed = members.filter((r) => all || r.status !== "avoid")
  // 別の部品体系の個別の部品は数が多いので、--all のときだけ並べる
  const visible = allowed.filter((r) => all || r.kind === "external" || !(r.supplement && r.status === "reference"))
  const mode = effectMode({ effects, withEffects })
  const inScope = (r) => matchesMode(r, mode)
  const shown = visible.filter(inScope)
  // 業務の部品、参考の外部部品の順。同じ中では、状態の良い順
  shown.sort((a, b) => (a.kind === "external") - (b.kind === "external") || ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
  const allowedCount = allowed.filter(inScope).length
  return { family: { id, ...families[id] }, members: shown, effectsHidden: mode === "practical" ? visible.length - shown.length : 0, avoidHidden: members.filter(inScope).length - allowedCount, referenceHidden: allowedCount - shown.length }
}

function familyList(catalog, mode) {
  const { families } = read("families.json")
  const all = [...catalog.records, ...catalog.externals].filter((r) => r.status !== "avoid")
  return Object.entries(families).map(([id, f]) => {
    const members = all.filter((r) => r.family === id)
    const tiers = Object.fromEntries(Object.keys(TIER).map((tier) => [tier, members.filter((r) => r.tier === tier).length]))
    return { id, ...f, tiers, practical: tiers.standard + tiers.enhanced, effect: tiers.expressive }
  }).filter((f) => mode === "all" || (mode === "expressive" ? f.effect : f.practical))
}

/* ---------- 表示 ---------- */
const line = (r) => `${r.id}  ${r.name.ja}（${r.name.en}）  [${STATUS[r.status]}・${r.source ?? KIND[r.kind]}・${r.categoryName}・${TIER[r.tier]}]`
const list = (title, values) => (values?.length ? `${title}:\n${values.map((v) => `  - ${v}`).join("\n")}\n` : "")

const describe = (attributes) => AXES.map((axis) => {
  const values = attributes?.[axis]
  const text = values === "unknown" || values === undefined ? "不明" : values.length ? values.map((v) => label(axis, v)).join("・") : "該当なし"
  return `${facets.axes[axis].label}: ${text}`
}).join(" / ")

const BASIS = { "local-source": "design/ui のソース", "shadcn-source": "shadcn の生成コード", purpose: "用途の説明", "no-visual": "見た目を持たない", "not-inspected": "見た目は確かめていない" }

const sampleLine = (s) => `${s.title}（${s.origin}、作者 ${s.author}、ライセンス ${s.license}、確認 ${s.checkedAt}）${s.summary ? ` ${s.summary}` : ""}${s.reducedMotion ? "" : "。動きを減らす設定への対応なし"}\n      見本: ${s.url}`

export function format(r, { local = false } = {}) {
  const external = r.kind === "external"
  const head = `${r.status === "avoid" ? "【禁止】入れない\n" : r.status === "reference" ? "【参考】使う前に利用者に確認する\n" : ""}${r.tier === "expressive" ? "【演出】動きや装飾を使って印象を作る\n" : ""}`
  const libraries = (installs) => r.libraries.filter((l) => l.installs === installs).map((l) => `${l.package ?? l.id} ${l.license}（${STATUS[l.status]}、確認した版 ${l.version ?? "なし"}、${l.checkedAt}）`)
  const topics = topicsFor(r.id)
  return [
    `${head}${line(r)}\n`,
    `用途: ${r.use}\n`,
    r.showcaseRole ? `紹介での用途: ${SHOWCASE[r.showcaseRole]}\n` : "",
    r.intents.length ? `用途の意図: ${r.intents.map((i) => intents.intents[i].label).join("・")}\n` : "",
    r.display ? `表示方法: ${intents.displays[r.display]}（分類からの目安）\n` : "",
    `系統: ${r.family}（同じ系統の候補と見本は family ${r.family}）\n`,
    `属性: ${describe(r.attributes)}\n`,
    `属性の根拠: ${external ? "ソースと公式の説明の照合（目視の確認はしていない）" : BASIS[r.attributesBasis]}\n`,
    external ? list("動きと表現の根拠の行", r.evidence.map((e) => `${label(...e.tag.split("."))}: ${e.file}:${e.line}  ${e.text}`)) : "",
    external ? list("別の版", r.variants.map((v) => `${v.name}（${v.style}）${v.install ? `  ${v.install}` : `  ${v.code}`}  ${describe(v.attributes)}`)) : "",
    external ? list("第三者の権利と注意", r.notes) : "",
    external ? list("一緒に写る部品", r.dependencies) : "",
    list("避ける用途", r.avoid),
    list("利用条件", r.conditions),
    list("ライセンス", r.licenses.map((l) => `${l.name}: ${l.license}`)),
    list("入るライブラリ（この先の依存は、各パッケージの LICENSE）", libraries(true)),
    list(r.install && r.status !== "avoid" ? "ほかの候補（下の導入では入らない）" : "置き換えの候補", libraries(false)),
    r.status === "avoid" ? "" : list("導入", r.install),
    r.status !== "avoid" && r.install?.some((cmd) => cmd.startsWith("npx --no-install business-ui-init ")) ? "tgz から導入する場合は business-ui-init の末尾に --from <tgzのフォルダ> を追加する\n" : "",
    list("写すファイル", r.copy?.map((c) => `${c.to} ← ${c.from}${c.field ? `（JSON の ${c.field}）` : ""}`)),
    list("読み込み先の書き換え", r.rewrites?.map((w) => `${w.from} → ${w.to}`)),
    r.css ? list("CSS", [r.css]) : "",
    list("公式の文書", r.docs),
    local ? list("手元の部品", r.parts) : "",
    list("動く見本（開くと外部に接続する。コードは写していない）", r.samples?.map(sampleLine)),
    topics.length ? `手元で比べる: preview ${topics.join(" ")}\n` : "",
    list("満たす振る舞い", r.behaviors),
    `実装例:\n${r.example.map((l) => `  ${l}`).join("\n")}\n`,
  ].join("")
}

function formatSearch(catalog, { response, q, skipBusiness, reference, found, mentioned }) {
  const { categories } = catalog
  const conditions = response.facets
  const detailed = conditions.length > 0
  const aim = response.intent
  const brief = (r, attributes) => `${line(r)}\n    ${r.use}${aim ? `\n    表示方法: ${r.display ? intents.displays[r.display] : "決まりなし"}${r.fitsIntent ? "" : "（この意図向けではない）"}` : ""}${attributes ? `\n    ${describe(r.variants?.find((v) => v.name === r.matchedVariant)?.attributes ?? r.attributes)}${r.matchedVariant ? `（${r.matchedVariant} の版）` : ""}` : ""}`
  const missed = (r) => [["合わない", r.unmet], ["確かめていない", r.unverified]].filter(([, axes]) => axes?.length).map(([title, axes]) => `${title}: ${axes.map((a) => facets.axes[a].label).join("・")}`).join(" / ")
  const alternate = (r) => `${brief(r, detailed)}${detailed && missed(r) ? `\n    ${missed(r)}` : ""}`
  const more = (total = 0, shown, hint) => (total > shown ? [`ほかに${total - shown}件。${hint}`] : [])
  const candidates = (section) => {
    const rows = [...section.results.map((r) => brief(r, detailed)), ...more(section.total, section.results.length, "--limit で増やす")]
    if (section.alternates.length) {
      rows.push("補欠候補（言葉か条件の一部は合うが、条件をすべて満たすと確かめていない）:")
      rows.push(...section.alternates.map(alternate), ...more(section.alternateTotal, section.alternates.length, "--limit で増やす"))
    }
    if (section.references.length) {
      rows.push("参考の外部部品（使う前に利用者に確認する）:")
      rows.push(...section.references.map((r) => brief(r, detailed)), ...more(section.referenceTotal, section.references.length, "--source と --limit で増やす"))
    } else if (section.referenceAlternates.length) {
      rows.push("参考の外部部品の補欠候補（使う前に利用者に確認する。条件をすべて満たすと確かめていない）:")
      rows.push(...section.referenceAlternates.map(alternate), ...more(section.referenceAlternateTotal, section.referenceAlternates.length, "--source と --limit で増やす"))
    }
    return rows
  }
  const output = []
  if (aim) output.push(`意図: ${aim.label}（${aim.note}）`)
  if (detailed) output.push(`条件: ${conditions.map((g) => `${facets.axes[g.axis].label}=${g.values.map((v) => label(g.axis, v)).join("か")}${g.word ? `（「${g.word}」）` : ""}`).join("、")}`)
  if (response.showcase) {
    for (const section of response.showcase) {
      const rows = candidates(section)
      output.push(`【${section.label}】`, ...(rows.length ? rows : ["該当する候補は見つからない"]))
    }
    const fallback = resultItems(response).filter((r) => !r.fitsIntent)
    if (fallback.length) {
      const outside = (list) => list.filter((r) => !r.fitsIntent)
      const candidatesOutside = {
        results: outside(response.results), alternates: outside(response.alternates),
        references: outside(response.references), referenceAlternates: outside(response.referenceAlternates),
      }
      output.push("【ほかに言葉が合う候補】", ...candidates(candidatesOutside))
    }
  } else {
    if (detailed && !found.results.length && !skipBusiness) output.push("条件をすべて満たすと確かめた推奨と条件つきの部品はない")
    output.push(...candidates(response))
    if (q.command === "list" && !detailed && !q.family && reference.total && !response.references.length) output.push(`参考の外部部品${reference.total}件は、--source ${SOURCES.slice(1).join(" か ")} で出す`)
  }
  if (response.hidden) output.push(`参考と禁止の${response.hidden}件は出していない（--all で出す）`)
  const shown = [...(response.showcase ?? []).flatMap(resultItems), ...resultItems(response)]
  if (response.groups?.length) output.push("系統ごと:", ...response.groups.map((g) => `  ${g.family}（${g.label}）: ${g.members.join("、")}`))
  if (response.effects.notice) output.push(response.effects.notice)
  if (!shown.length) {
    if (!response.effects.notice) {
      output.push(q.source && q.source !== "business" && mentioned.length && !mentioned.includes(q.source)
        ? `言葉の提供元（${mentioned.join("、")}）と --source（${q.source}）が違うので、当てはまる部品はない`
        : q.extra.length
        ? "指定した条件をすべて満たす部品は見つからない。指定は緩めないので、指定を減らして探し直す"
        : `見つからない。言葉を短くするか、list で一覧を見る。分類: ${Object.entries(categories).map(([id, name]) => `${id}（${name}）`).join("、")}`)
    }
    return output.join("\n")
  }
  const families = [...new Set(shown.map((r) => r.family))].slice(0, 3)
  return [...output, `詳しく: ${COMMAND} show <id>　似た候補と見本: ${COMMAND} family ${families.join(" ")}`].join("\n")
}

const usage = () => `使い方:
  ${COMMAND} search <言葉…>   部品を探す。日本語、英語、複数の言葉、文でよい
  ${COMMAND} batch <言葉…>    複数の問いをまとめて、JSONで返す。batch - は標準入力の配列、batch <file> はファイル
  ${COMMAND} show <id…>       用途、避ける用途、ライセンス、導入、公式の文書、見本、実装例
  ${COMMAND} family [系統…]   機能ごとの親子。似た候補、版違い、見本
  ${COMMAND} list             一覧
  ${COMMAND} preview [テーマか id…] [--out ファイル]  動く候補を比べるHTMLを作る（--text は説明だけ）
  ${COMMAND} topics           比べられる主要な操作と案
  ${COMMAND} decide <テーマか部品id…> 利用者に聞くか、前の選択を使うかを決める
  ${COMMAND} select <テーマ=案…> --by <user|ai> [--reason 理由]  選んだ案を保存する
  ${COMMAND} choices          保存した選択。--check は内容の検査
  ${COMMAND} design [${Object.keys(TOPICS).join("|")}]
      フォント、色、寸法、動き、現場表示、設計原則の仕様。省くと概要と、参照して作る手順

指定:
  --category <分類>  --kind <${Object.keys(KIND).join("|")}>  --status <${ORDER.join("|")}>
  --source <${SOURCES.join("|")}>   提供元
  --family <系統>   family の系統で絞る
  --group           検索結果を系統ごとにもまとめる
  --effects         印象を作る強い動きや装飾（Expressive）だけを探す
  --with-effects    実用と演出を一緒に探す（以前の --effects）。既定は Standard と Enhanced
  --intent <${INTENTS.map((id) => `${id}=${intents.intents[id].label}`).join("|")}>
      画面の主な作業に向く候補を先に出す。showcase は第一印象と製品体験を別枠で出す
  --focus <${Object.keys(SHOWCASE).join("|")}>   showcase の枠を1つ選ぶ。言葉を省くと一覧
${AXES.map((axis) => `  --${axis} <${Object.entries(facets.axes[axis].values).map(([id, v]) => `${id}=${v.label}`).join("|")}>`).join("\n")}
      見た目の条件。日本語でもよい。「,」はどれか、指定を重ねるとすべて。指定は緩めない
      「おしゃれ」「ガラス」のような言葉でも絞る。言葉は合うが条件を満たすと確かめていないものは、補欠候補に分ける
  --all        参考と禁止も出す
  --limit <件> 既定は8、参考の外部部品と補欠候補は5（list は全件）
  --json       JSONで出す
  --color <blue|violet|wisteria|white|azure|slate>   design colors で、アプリの色1つの全部の値を出す
選択の指定:
  --screen <画面名>  --non-interactive   decide で使う
  --by <user|ai>  --reason <理由>  --animation <standard|reduced|none>  --replace  --provisional  --from <file>
  --mode <smart|ask|auto>  --animation <…>   choices で設定を変える`

const CHOICE_OPTIONS = { screen: { type: "string" }, "non-interactive": { type: "boolean" }, by: { type: "string" }, reason: { type: "string" }, animation: { type: "string" }, replace: { type: "boolean" }, provisional: { type: "boolean" }, from: { type: "string" }, check: { type: "boolean" }, mode: { type: "string" }, out: { type: "string" }, text: { type: "boolean" } }

export function run(argv, { cwd = process.cwd(), input } = {}) {
  const facetOptions = Object.fromEntries(AXES.map((axis) => [axis, { type: "string", multiple: true }]))
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { category: { type: "string" }, kind: { type: "string" }, status: { type: "string" }, source: { type: "string" }, family: { type: "string" }, group: { type: "boolean" }, effects: { type: "boolean" }, "with-effects": { type: "boolean" }, intent: { type: "string" }, focus: { type: "string" }, all: { type: "boolean" }, limit: { type: "string" }, json: { type: "boolean" }, color: { type: "string" }, help: { type: "boolean", short: "h" }, ...facetOptions, ...CHOICE_OPTIONS } })
  const [command, ...rest] = positionals
  if (values.help || !command) return usage()
  const local = existsSync(join(cwd, "design/ui/grid.tsx"))
  if (command === "design") return runDesign(rest, values, { local })
  if (values.color !== undefined) throw new Error("--color は design colors と一緒に指定する")
  if (CHOICE_COMMANDS.includes(command)) return runChoices(command, rest, values, { cwd, catalog: () => load({ local, cwd }) })
  const catalog = load({ local, cwd })
  const { records, externals } = catalog
  const limit = values.limit === undefined ? undefined : Number(values.limit)
  const flags = {
    category: values.category, kind: values.kind, status: values.status, source: values.source, family: values.family,
    all: values.all, effects: values.effects, withEffects: values["with-effects"], group: values.group, limit, intent: values.intent, focus: values.focus,
    facets: AXES.some((axis) => values[axis]) ? Object.fromEntries(AXES.filter((axis) => values[axis]).map((axis) => [axis, values[axis]])) : undefined,
  }
  const given = Object.fromEntries(Object.entries(flags).filter(([, v]) => v !== undefined))

  if (command === "search" || command === "list") {
    const query = rest.join(" ").trim()
    const result = respond(catalog, { ...given, command, query })
    return values.json ? JSON.stringify(result.response, null, 2) : formatSearch(catalog, result)
  }

  if (command === "batch") {
    const [first] = rest
    let requests = rest
    if (rest.length === 1 && (first === "-" || (first.endsWith(".json") && existsSync(resolve(cwd, first))))) {
      const source = first === "-" ? input ?? readFileSync(0, "utf8") : readFileSync(resolve(cwd, first), "utf8")
      let parsed
      try { parsed = JSON.parse(source) } catch (e) { throw new Error(`batch の入力は JSON の配列: ${e.message}`) }
      if (!Array.isArray(parsed) && !(isPlain(parsed) && Object.keys(parsed).join() === "requests")) throw new Error('batch の入力は、要求の配列か {"requests":[…]}')
      requests = Array.isArray(parsed) ? parsed : parsed.requests
    }
    return JSON.stringify(createSearcherFrom(catalog).batch(requests, given))
  }

  if (command === "family") {
    if (flags.effects && flags.withEffects) throw new Error("--effects と --with-effects は同時に指定できない")
    const mode = effectMode(flags)
    if (!rest.length) {
      const families = familyList(catalog, mode)
      if (values.json) return JSON.stringify(families, null, 2)
      const only = mode === "practical" ? familyList(catalog, "all").length - families.length : 0
      const counts = (f) => Object.entries(f.tiers).filter(([tier, count]) => count && matchesMode({ tier }, mode)).map(([tier, count]) => `${TIER[tier]} ${count}件`).join("、")
      return [...families.map((f) => `${f.id.padEnd(14)}${f.label}（${counts(f)}） ${f.use}`), ...(only ? [`演出だけの系統${only}件は出していない（--effects で出す）`] : []), `中身: ${COMMAND} family <系統>`].join("\n")
    }
    const views = rest.map((id) => familyView(catalog, id, flags))
    if (values.json) return JSON.stringify(views, null, 2)
    return views.map(({ family, members, effectsHidden, referenceHidden }) => {
      const rows = members.flatMap((r) => [
        line(r), `    ${r.use}`,
        ...(r.variants?.length ? [`    版違い: ${r.variants.map((v) => `${v.name}（${v.style}）`).join("、")}`] : []),
        ...(r.samples?.length ? r.samples.map((s) => `    見本: ${s.title}（${s.origin}） ${s.url}`) : []),
      ])
      const topics = [...new Set(members.flatMap((r) => topicsFor(r.id)))]
      return [`系統 ${family.id}: ${family.label}。${family.use}`, ...rows, ...(topics.length ? [`手元で比べる: ${COMMAND} preview ${topics.join(" ")}`] : []), ...(effectsHidden ? [`演出の${effectsHidden}件は出していない（--effects で出す）`] : []), ...(referenceHidden ? [`別の部品体系の${referenceHidden}件は出していない（--all で出す）`] : [])].join("\n")
    }).join("\n\n")
  }

  if (command === "show") {
    if (!rest.length) throw new Error("id を指定する")
    const found = rest.map((id) => {
      const record = records.find((r) => r.id === id) ?? externals.find((r) => r.id === id)
      if (!record) {
        const business = search(records, id, { all: true, withEffects: true, limit: 3 }), external = searchExternal(externals, records, id, { withEffects: true, limit: 3 })
        const near = [...business.results, ...business.alternates, ...external.results, ...external.alternates].slice(0, 3).map((r) => r.id)
        throw new Error(`知らない id: ${id}${near.length ? `（近いもの: ${near.join("、")}）` : ""}`)
      }
      return record
    })
    if (values.json) return JSON.stringify(found, null, 2)
    return found.map((r) => format(r, { local })).join("\n")
  }
  throw new Error(`知らない命令: ${command}\n${usage()}`)
}

// npm の bin はリンクになるので、実体の場所で比べる
if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { console.log(run(process.argv.slice(2))) } catch (e) { console.error(`NG  ${e.message}`); process.exitCode = 2 }
}
