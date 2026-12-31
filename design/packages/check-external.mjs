// 外部の参考部品（external.json）と全数照合の記録を、公式の一覧、固定したコミットのソース、公式のレジストリと突き合わせる。
// 使用例は、記録した導入の命令（shadcn add）で入れた部品に対して型検査する。部品のコードは実行しない。
// design/ui を持つプロジェクト向けは、npm run new でアプリを作り、検索が出す手順のとおりに写して型検査する。
// ネットワークが要る。部品を足す、版を上げるときに実行する。一覧が変わっていれば失敗するので、差を確かめて記録を直す。
// 使い方: npm run verify:external        確認に使ったフォルダを残すときは KEEP=1
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { npm } from "./npm.mjs"

const root = fileURLToPath(new URL("../..", import.meta.url))
const json = (file) => JSON.parse(readFileSync(join(root, file), "utf8"))
const catalog = "design/packages/init/catalog"
const { sources, items } = json(`${catalog}/external.json`)
const inventory = json(`${catalog}/external-inventory.json`)
const libraries = new Map(json(`${catalog}/oss.json`).items.map((o) => [o.id, o]))
const own = json("package.json")
const work = mkdtempSync(join(tmpdir(), "bui-external-"))
const step = (s) => console.log(`\n== ${s}`)
const write = (folder, file, content) => { mkdirSync(dirname(join(folder, file)), { recursive: true }); writeFileSync(join(folder, file), content) }
const problems = []
const report = (text) => { problems.push(text); console.log(`NG  ${text}`) }
const get = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { "user-agent": "catalog-check" } })
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response.text()
}
const same = (title, actual, recorded) => {
  const added = [...new Set(actual)].filter((n) => !recorded.includes(n)), removed = recorded.filter((n) => !actual.includes(n))
  if (added.length || removed.length) report(`${title}: 公式にあって記録にない [${added.join(" ")}]、記録にあって公式にない [${removed.join(" ")}]`)
  else console.log(`OK  ${title}: ${actual.length}件`)
}
const packageName = (spec) => spec.replace(/(?<=.)@[^/@]*$/, "")
/** ソースが読み込むパッケージ名。相対の指定と @/ の別名は除く */
const importsOf = (code) => [...code.matchAll(/^[ \t]*(?:import|export)[ \t]+(?:type[ \t]+)?(?:[\w$*{},\s]+?\s+from[ \t]+|(?<=import[ \t]+))["']([^"'\n]+)["']/gm), ...code.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1])
  .filter((spec) => !spec.startsWith(".") && !spec.startsWith("@/") && !spec.startsWith("@ui/"))
  .map((spec) => spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/"))
// どのアプリにもあるもの
const PRESENT = ["react", "react-dom"]
/** 中身のある指定か。Motion-Primitives の定義は、空の cssVars を持つ */
const filled = (v) => (v !== null && typeof v === "object" ? Object.values(v).some(filled) : v !== undefined && v !== "")
const sameDependencies = (id, actual, recorded) => { if ([...actual].sort().join() !== [...recorded].sort().join()) report(`${id}: registryDependencies が固定版と違う（${actual.join(" ")}）`) }
const entries = (source, ...listings) => inventory.entries.filter((e) => e.source === source && listings.includes(e.listing))
const names = (list) => list.map((e) => e.name)
const all = (item) => [{ name: item.name, file: item.file, evidence: item.evidence }, ...(item.variants ?? [])]

step("公式の一覧と、全数照合の記録")
const registries = {
  "magic-ui": JSON.parse(await get("https://magicui.design/r/registry.json")).items,
  affectui: JSON.parse(await get("https://www.affectui.com/r/registry.json")).items,
  "motion-primitives": JSON.parse(await get("https://motion-primitives.com/c/registry.json")).items,
}
same("Magic UI の registry", registries["magic-ui"].map((i) => i.name), names(entries("magic-ui", "registry")))
same("Magic UI の registry:ui は収録している", registries["magic-ui"].filter((i) => i.type === "registry:ui").map((i) => i.name), names(entries("magic-ui", "registry").filter((e) => e.disposition === "included")))
const index = JSON.parse(await get("https://magicui.design/component-index.json")).components
same("Magic UI の component-index", index.map((c) => c.name), items.filter((i) => i.source === "magic-ui").map((i) => i.name))
const current = new Set(registries["magic-ui"].map((i) => i.name))
const v3 = [...(await get("https://v3.magicui.design/sitemap.xml")).matchAll(/\/docs\/components\/([a-z0-9-]+)<\/loc>/g)].map((m) => m[1]).filter((n) => !current.has(n))
same("Magic UI の旧版だけの部品（除外）", [...new Set(v3)], names(entries("magic-ui", "v3")))

const llms = [...(await get("https://www.affectui.com/llms.txt")).matchAll(/^- \[.+?\]\(https:\/\/www\.affectui\.com\/([a-z]+)\/([a-z0-9-]+)\): .* \((Free|Pro), [^)]+\)$/gm)]
const listed = entries("affectui", "components", "screens", "blocks", "illustrations", "motion")
same("AffectUI の収録対象（llms.txt）", llms.filter((m) => m[3] === "Free").map((m) => `${m[1]}/${m[2]}`), listed.filter((e) => e.disposition === "included").map((e) => `${e.listing}/${e.name}`))
same("Motion-Primitives の registry", registries["motion-primitives"].map((i) => i.name), names(entries("motion-primitives", "registry")))
same("AffectUI の registry", registries.affectui.map((i) => i.name), items.filter((i) => i.source === "affectui").flatMap((i) => all(i).map((v) => v.name)))

step("固定したコミットのソース、ライセンス、根拠の行")
for (const [id, source] of Object.entries(sources)) {
  const folder = join(work, "sources", id)
  mkdirSync(folder, { recursive: true })
  const git = (...args) => execFileSync("git", ["-C", folder, ...args], { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" })
  git("init", "-q")
  git("fetch", "-q", "--depth", "1", `${source.repository}.git`, source.commit)
  git("checkout", "-q", "FETCH_HEAD")
  const read = (file) => readFileSync(join(folder, file), "utf8")
  const license = read({ "magic-ui": "LICENSE.md", "motion-primitives": "LICENCE.md" }[id] ?? "LICENSE")
  // Apache-2.0 のライセンス文には著作権者の名前がないので、README の表示を照合する
  const apache = source.license === "Apache-2.0"
  const holder = source.copyright.replace("Copyright (c) ", "")
  const stated = apache ? read("README.md").replace("&copy;", "(c)").includes(source.copyright) : license.includes(holder)
  if (!license.includes(apache ? "Apache License" : "MIT") || !stated) report(`${source.name}: ライセンスか著作権表示が記録と違う`)
  if (id === "tremor") same("Tremor Raw の components フォルダ", readdirSync(join(folder, "src/components")), names(entries("tremor", "components")))
  let lines = 0
  for (const item of items.filter((i) => i.source === id)) for (const version of all(item)) {
    for (const e of version.evidence) {
      lines++
      // 根拠は部品のファイルのほか、レジストリの定義（registry.json のアニメーションの指定）にもある
      const code = readFileSync(join(folder, e.file), "utf8").split("\n")
      // 長い行は、記録では省略している
      if (!code[e.line - 1]?.replace(/\s+/g, " ").includes(e.text.replace(/…$/, "").replace(/\s+/g, " ").trim())) report(`${item.id}: ${e.file}:${e.line} が記録と違う`)
    }
  }
  console.log(`OK  ${source.name} ${source.commit.slice(0, 7)}: 根拠の行 ${lines}件を照合`)
}

step("公式のレジストリの依存と、記録した依存")
const before = problems.length
const fetched = new Map()
const entryOf = (url) => fetched.get(url) ?? fetched.set(url, get(url).then(JSON.parse)).get(url)
// 一緒に写る部品の依存もたどる。名前だけのものは shadcn、@magicui/ は Magic UI
async function installedBy(entry, seen = new Set()) {
  const found = (entry.dependencies ?? []).map(packageName)
  for (const name of entry.registryDependencies ?? []) {
    if (seen.has(name)) continue
    seen.add(name)
    const url = name.startsWith("@magicui/") ? sources["magic-ui"].registry.replace("{name}", name.slice("@magicui/".length)) : name.startsWith("http") ? name : `https://ui.shadcn.com/r/styles/new-york-v4/${name}.json`
    found.push(...await installedBy(await entryOf(url), seen))
  }
  return found
}
for (const item of items.filter((i) => sources[i.source].registry)) for (const version of all(item)) {
  const entry = await entryOf(sources[item.source].registry.replace("{name}", version.name))
  const recorded = item.libraries.map((l) => libraries.get(l).package)
  const missing = (entry.dependencies ?? []).map(packageName).filter((d) => !recorded.includes(d))
  if (missing.length) report(`${item.id}（${version.name}）: レジストリの依存 ${missing.join(" ")} が libraries にない`)
  // まとめて入れる型検査では、ほかの部品が入れたもので不足が隠れる。部品ごとに、入るものと読み込みを照らす
  const unlisted = (item.unlisted ?? []).flatMap((c) => c.split(" ").slice(2)).map(packageName)
  const got = new Set([...PRESENT, ...await installedBy(entry), ...unlisted, "clsx", "tailwind-merge"])
  const lacking = [...new Set((entry.files ?? []).flatMap((f) => importsOf(f.content ?? "")))].filter((d) => !got.has(d))
  if (lacking.length) report(`${item.id}（${version.name}）: 導入の命令で入らないパッケージ ${lacking.join(" ")} を読み込む`)
}
// レジストリのない提供元と、Motion-Primitives は、固定したソースの読み込みから調べる。相対で読むファイルは、file か support に要る
for (const item of items.filter((i) => ["tremor", "motion-primitives"].includes(i.source))) {
  const files = [item.file, ...(item.support ?? [])]
  for (const file of files) for (const [, spec] of readFileSync(join(work, "sources", item.source, file), "utf8").matchAll(/(?:from|import)\s+["'](\.[^"']+)["']/g)) {
    const target = join(dirname(file), spec)
    if (!files.some((f) => f === target || f.replace(/\.tsx?$/, "") === target)) report(`${item.id}: ${file} が読み込む ${spec} が support にない`)
  }
}
for (const item of items.filter((i) => ["tremor", "motion-primitives"].includes(i.source))) {
  const recorded = item.libraries.map((l) => libraries.get(l).package)
  const used = [item.file, ...(item.support ?? [])].flatMap((file) => [...readFileSync(join(work, "sources", item.source, file), "utf8").matchAll(/(?:from|import)\s+["']([^"'./@][^"']*|@[^"'/]+\/[^"']+)["']/g)].map((m) => m[1]))
    .filter((spec) => !spec.startsWith("@/")).map((spec) => spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/"))
  const missing = [...new Set(used)].filter((d) => !["react", "react-dom"].includes(d) && !recorded.includes(d))
  if (missing.length) report(`${item.id}: ソースが読み込む ${missing.join(" ")} が libraries にない`)
}
if (problems.length === before) console.log("OK  レジストリとソースの依存は、すべて libraries にある")

step("公式の文書の URL")
/** 並べて実行する */
const each = async (values, limit, action) => {
  const queue = [...values]
  await Promise.all(Array.from({ length: limit }, async () => { while (queue.length) await action(queue.shift()) }))
}
const reach = async (item) => {
  const url = item.docs ?? sources[item.source].docs.replace("{name}", item.name)
  try { await get(url) } catch (e) { report(`${item.id}: 文書が開けない（${e.message}）`) }
}
let failed = problems.length
await each(items, 6, reach)
if (problems.length === failed) console.log(`OK  文書 ${items.length}件が開ける`)

step("レジストリの CSS の指定と、記録した registryCss")
const pinned = new Map(JSON.parse(readFileSync(join(work, "sources/magic-ui/registry.json"), "utf8")).items.map((i) => [i.name, i]))
const pinnedOf = (item) => (item.source === "magic-ui" ? pinned.get(item.name) : JSON.parse(readFileSync(join(work, "sources/motion-primitives/public/c", `${item.name}.json`), "utf8")))
failed = problems.length
for (const item of items.filter((i) => ["magic-ui", "motion-primitives"].includes(i.source))) {
  const entry = pinnedOf(item)
  if ([entry.css, entry.cssVars, entry.tailwind].some(filled) !== Boolean(item.registryCss)) report(`${item.id}: registryCss が固定版の registry.json と違う`)
  sameDependencies(item.id, entry.registryDependencies ?? [], item.registryDependencies ?? [])
}
if (problems.length === failed) console.log("OK  CSS と、一緒に写る部品の指定が固定版と同じ")

step("記録した導入の命令で入れ、使用例を型検査する")
const tsconfig = JSON.stringify({ compilerOptions: { target: "es2023", lib: ["es2023", "dom", "dom.iterable"], module: "esnext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, noEmit: true, skipLibCheck: true, types: [], paths: { "@/*": ["./src/*"] } }, include: ["src"] })
const base = ["react", "react-dom", "@types/react", "@types/react-dom", "typescript", "tailwindcss"].map((n) => `${n}@${own.dependencies[n] ?? own.devDependencies[n]}`)
for (const [id, source] of Object.entries(sources).filter(([, s]) => s.install)) {
  const folder = join(work, "check", id)
  write(folder, "package.json", '{ "private": true, "type": "module" }\n')
  write(folder, ".npmrc", "ignore-scripts=true\n")
  write(folder, "components.json", `${JSON.stringify({ $schema: "https://ui.shadcn.com/schema.json", style: "new-york", rsc: false, tsx: true, tailwind: { config: "", css: "src/index.css", baseColor: "neutral", cssVariables: true, prefix: "" }, aliases: { components: "@/components", utils: "@/lib/utils", ui: "@/components/ui", lib: "@/lib", hooks: "@/hooks" }, iconLibrary: "lucide" }, null, 2)}\n`)
  write(folder, "src/index.css", '@import "tailwindcss";\n')
  write(folder, "tsconfig.json", tsconfig)
  // shadcn init が作る cn。Magic UI の利用条件（shadcn の設定）にあたる
  write(folder, "src/lib/utils.ts", 'import { clsx, type ClassValue } from "clsx"\nimport { twMerge } from "tailwind-merge"\n\nexport const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))\n')
  const mine = items.filter((i) => i.source === id)
  npm(folder, ["install", "--ignore-scripts", "--no-audit", "--no-fund", ...base, "clsx", "tailwind-merge"], ["ignore", "ignore", "inherit"])
  const targets = mine.flatMap((item) => all(item).map((v) => source.install.replace("{name}", v.name).split(" ").at(-1)))
  const unlisted = [...new Set(mine.flatMap((item) => item.unlisted ?? []))].flatMap((c) => c.split(" ").slice(2))
  if (unlisted.length) npm(folder, ["install", "--ignore-scripts", "--no-audit", "--no-fund", ...unlisted], ["ignore", "ignore", "inherit"])
  execFileSync("npx", ["--yes", `shadcn@${libraries.get("shadcn").version}`, "add", "--yes", "--overwrite", ...targets], { cwd: folder, shell: process.platform === "win32", env: { ...process.env, CI: "1", npm_config_ignore_scripts: "true" }, stdio: ["ignore", "ignore", "inherit"] })
  let count = 0
  for (const item of mine) for (const version of all(item)) {
    count++
    write(folder, `src/examples/${version.name}.tsx`, `${item.example.map((l) => l.replace(`/${item.name}"`, `/${version.name}"`)).join("\n")}\n`)
  }
  try {
    execFileSync("npx", ["tsc", "-p", "tsconfig.json"], { cwd: folder, shell: process.platform === "win32", stdio: "pipe" })
    console.log(`OK  ${source.name}: 使用例 ${count}件が型検査を通る`)
  } catch (e) {
    report(`${source.name}: 型検査に失敗\n${e.stdout}`)
  }
}

step("design/ui を持つアプリで、検索が出す手順のとおりに写して型検査する")
{
  const app = join(work, "local-app")
  execFileSync(process.execPath, [join(root, "design/scripts/new-app.mjs"), app], { stdio: "ignore" })
  npm(app, ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], ["ignore", "ignore", "inherit"])
  const cli = (...args) => JSON.parse(execFileSync(process.execPath, ["design/packages/init/bin/business-ui.mjs", ...args], { cwd: app, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }))
  const records = cli("show", ...items.map((i) => i.id), "--json")
  // 検索が出す導入の命令を、まとめて実行する。--save-dev の有無は変えない
  for (const flags of [[], ["--save-dev"]]) {
    const specs = [...new Set(records.flatMap((r) => r.install ?? []).map((c) => c.split(" ").slice(2)).filter((a) => a.includes("--save-dev") === flags.length > 0).flat().filter((a) => !a.startsWith("-")))]
    if (specs.length) npm(app, ["install", "--ignore-scripts", "--no-audit", "--no-fund", ...flags, ...specs], ["ignore", "ignore", "inherit"])
  }
  const cache = new Map()
  const content = async ({ from, field }, record) => {
    if (!cache.has(from)) {
      const local = from.startsWith(`${sources[record.sourceId].repository}/raw/`)
      // 固定版は取得済みのフォルダから読み、URL は開けることだけを確かめる
      const body = await get(from)
      if (local) {
        const file = from.split(`/raw/${sources[record.sourceId].commit}/`)[1]
        if (body !== readFileSync(join(work, "sources", record.sourceId, file), "utf8")) report(`${record.id}: ${from} が固定版と違う`)
      }
      cache.set(from, field ? JSON.parse(body).files[0].content : body)
    }
    return cache.get(from)
  }
  // 検索が出す書き換えの規則
  const rewrite = (code) => code.replace(/(from |import )(["'])(@\/lib\/utils|cn)\2/g, "$1$2@ui/lib/utils$2").replace(/(from |import )(["'])@\/(?:components\/ui|registry\/magicui|hooks)\/([^"']+)\2/g, "$1$2./$3$2")
    .replace(/(from )(["'])\.\.(?:\/\.\.)?\/(?:utils\/|hooks\/|[A-Z][A-Za-z]+\/)([^"'/]+)\2/g, "$1$2./$3$2")
  let count = 0
  await each(records, 6, async (record) => {
    // 部品ごとのフォルダに写す。同じフォルダにまとめると、ほかの部品が写したファイルで不足が隠れる
    const folder = `src/external/${record.sourceId}/${record.id}`
    const here = (to) => to.replace(`src/external/${record.sourceId}/`, `${folder}/`)
    const listed = new Set([...PRESENT, ...record.libraries.map((l) => l.package)])
    const put = (file, code) => {
      write(app, file, code)
      const lacking = [...new Set(importsOf(code))].filter((d) => !listed.has(d))
      if (lacking.length) report(`${record.id}: ${file} が読み込む ${lacking.join(" ")} が、入るライブラリにない`)
    }
    for (const file of record.copy) put(here(file.to), record.rewrites ? rewrite(await content(file, record)) : await content(file, record))
    const versions = [{ name: record.component }, ...record.variants]
    for (const version of versions) {
      if (version.code) put(`${folder}/${version.name}.tsx`, rewrite(await content({ from: version.code.replace("/blob/", "/raw/") }, record)))
      put(`${folder}/example-${version.name}.tsx`, `${record.example.map((l) => l.replace(`"./${record.component}"`, `"./${version.name}"`)).join("\n")}\n`)
      count++
    }
    // 必須の依存（peer）も、入るライブラリとライセンスに出ていること
    for (const { package: name } of record.libraries) {
      const manifest = join(app, "node_modules", name ?? "", "package.json")
      if (!name || !existsSync(manifest)) continue
      const { peerDependencies = {}, peerDependenciesMeta = {} } = JSON.parse(readFileSync(manifest, "utf8"))
      for (const peer of Object.keys(peerDependencies)) {
        if (peerDependenciesMeta[peer]?.optional || listed.has(peer) || /^(react|react-dom|tailwindcss|@types\/react(-dom)?)$/.test(peer)) continue
        report(`${record.id}: ${name} の必須の依存 ${peer} が、入るライブラリにない`)
      }
    }
  })
  try {
    execFileSync("npx", ["tsc", "-p", "tsconfig.json"], { cwd: app, shell: process.platform === "win32", stdio: "pipe" })
    console.log(`OK  手順どおりに写した部品と使用例 ${count}件が、アプリの型検査を通る`)
  } catch (e) {
    report(`design/ui のアプリで型検査に失敗\n${e.stdout}`)
  }
}

if (process.env.KEEP !== "1") rmSync(work, { recursive: true, force: true })
else console.log(`\n確認に使ったフォルダ: ${work}`)
if (problems.length) {
  console.log(`\n失敗 ${problems.length}件`)
  process.exit(1)
}
console.log("\n外部の部品の確認は、すべて通った")
