// components.json の実装例が、その項目に書いた導入の命令だけで型検査とビルドを通ることと、公式の文書が開けることを確かめる。
// 項目ごとに別のフォルダへ入れる。まとめて入れると、ほかの項目が入れたパッケージで不足が隠れる。
// ネットワークが要る。部品を足す、版を上げるときに実行する。
// 使い方: npm run verify:catalog        確認に使ったフォルダを残すときは KEEP=1
import { execFile, execFileSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { availableParallelism, tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import { installed } from "./init/bin/business-ui.mjs"
import { npmAsync } from "./npm.mjs"
import { pack } from "./pack.mjs"

const root = fileURLToPath(new URL("../..", import.meta.url))
const json = (file) => JSON.parse(readFileSync(join(root, file), "utf8"))
const { items, shadcn } = json("design/packages/init/catalog/components.json")
const libraries = new Map(json("design/packages/init/catalog/oss.json").items.map((o) => [o.id, o]))
const own = json("package.json")
const work = mkdtempSync(join(tmpdir(), "bui-catalog-"))
const step = (s) => console.log(`\n== ${s}`)
const write = (folder, file, content) => { mkdirSync(dirname(join(folder, file)), { recursive: true }); writeFileSync(join(folder, file), content) }
const fail = (title, lines) => { if (lines.length) throw new Error(`${title}:\n${lines.join("\n")}`) }

/** 並べて実行する。どれかが失敗したら、出力を付けて止める */
async function each(values, limit, action) {
  const queue = [...values.entries()], errors = []
  await Promise.all(Array.from({ length: limit }, async () => {
    for (let next = queue.shift(); next && !errors.length; next = queue.shift()) {
      try { await action(next[1], next[0]) } catch (e) { errors.push(`${next[1].ids?.join("、") ?? ""} ${e.stdout ?? ""}${e.stderr ?? ""}${e.message}`) }
    }
  }))
  fail("失敗", errors)
}

const packageName = (spec) => spec.replace(/(?<=.)@[^/@]*$/, "")
const argsOf = (item, prefix, from) => (item.install ?? []).filter((c) => c.startsWith(prefix)).flatMap((c) => c.split(" ").slice(from))
const specsOf = (item) => argsOf(item, "npm install ", 2).filter((s) => !s.startsWith("-"))
const shadcnOf = (item) => argsOf(item, "npx shadcn@", 3)
const featuresOf = (item) => (item.install ?? []).flatMap((c) => / --features (\S+)/.exec(c)?.[1] ?? [])

const tarballs = Object.fromEntries(pack(join(work, "tarballs")).flatMap((f) => { const name = /business-ui-(input|react|tokens)-/.exec(f)?.[1]; return name ? [[name, f]] : [] }))
const base = ["react", "react-dom", "@types/react", "@types/react-dom", "typescript", "vite", "tailwindcss"]
  .map((n) => `${n}@${own.dependencies[n] ?? own.devDependencies[n]}`)
const tsconfig = JSON.stringify({ compilerOptions: { target: "es2023", lib: ["es2023", "dom", "dom.iterable"], module: "esnext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, noEmit: true, verbatimModuleSyntax: true, erasableSyntaxOnly: true, noFallthroughCasesInSwitch: true, types: ["vite/client"], skipLibCheck: true, paths: { "@/*": ["./src/*"] } }, include: ["src"] })

step("shadcn の部品を足す")
const shared = join(work, "shared")
write(shared, "package.json", '{ "private": true, "type": "module" }\n')
write(shared, "components.json", `${JSON.stringify({ $schema: "https://ui.shadcn.com/schema.json", style: "new-york", rsc: false, tsx: true, tailwind: { config: "", css: "src/index.css", baseColor: "neutral", cssVariables: true, prefix: "" }, aliases: { components: "@/components", utils: "@/lib/utils", ui: "@/components/ui", lib: "@/lib", hooks: "@/hooks" }, iconLibrary: "lucide" }, null, 2)}\n`)
write(shared, "src/index.css", '@import "tailwindcss";\n')
write(shared, "tsconfig.json", tsconfig)
execFileSync("npx", ["--yes", `shadcn@${libraries.get("shadcn").version}`, "add", "--yes", "--overwrite", ...new Set(items.flatMap(shadcnOf))], { cwd: shared, shell: process.platform === "win32", env: { ...process.env, CI: "1" }, stdio: ["ignore", "ignore", "inherit"] })

step("shadcn add が入れるパッケージが、components.json の記録と同じことを確かめる")
const registry = new Map()
const lookup = async (name) => {
  if (!registry.has(name)) registry.set(name, await fetch(`https://ui.shadcn.com/r/styles/new-york-v4/${name}.json`, { signal: AbortSignal.timeout(30_000) }).then((r) => r.json()))
  return registry.get(name)
}
/** 部品が足す部品もたどる */
async function closure(name) {
  const queue = [name], names = new Set(), dependencies = new Set()
  while (queue.length) {
    const next = queue.shift()
    if (names.has(next)) continue
    names.add(next)
    const entry = await lookup(next)
    for (const d of entry.dependencies ?? []) dependencies.add(d)
    queue.push(...(entry.registryDependencies ?? []))
  }
  return { names: [...names], dependencies: [...dependencies] }
}
const closures = new Map()
for (const name of new Set(items.flatMap(shadcnOf))) closures.set(name, await closure(name))
const packageOf = (id) => libraries.get(id).package
fail("components.json の shadcn が、レジストリと違う", [...closures].flatMap(([name, { dependencies }]) => {
  const actual = dependencies.map(packageName).sort().join(" "), recorded = (shadcn[name] ?? []).map(packageOf).sort().join(" ")
  return actual === recorded ? [] : [`${name}  レジストリ: ${actual}  記録: ${recorded}`]
}))

// 導入の内容が同じ項目は、同じフォルダで確かめる
const sets = new Map()
for (const item of items) {
  const set = { specs: specsOf(item), added: shadcnOf(item), features: featuresOf(item) }
  const key = JSON.stringify(Object.values(set).map((v) => [...v].sort()))
  if (!sets.has(key)) sets.set(key, { ...set, items: [], ids: [] })
  sets.get(key).items.push(item)
  sets.get(key).ids.push(item.id)
}

step(`実装例 ${items.length}件を、導入の内容ごとの ${sets.size}通りに分けて、型検査してビルドする`)
let done = 0
await each([...sets.values()], Math.min(6, availableParallelism()), async (set, i) => {
  const folder = join(work, "sets", String(i))
  write(folder, "package.json", '{ "private": true, "type": "module" }\n')
  const added = set.added.map((n) => closures.get(n))
  const feature = set.features.flatMap((f) => (f === "input" ? [tarballs.input] : [tarballs.react, tarballs.tokens]))
  await npmAsync(folder, ["install", "--no-audit", "--no-fund", "--prefer-offline", ...new Set([...base, ...feature, ...added.flatMap((c) => c.dependencies), ...set.specs])])

  // 必須の依存（peer）は npm が一緒に入れる。一覧のライセンスに出ることを確かめる
  const lacking = []
  for (const item of set.items) {
    const listed = installed(item, { shadcn, libraries })
    const known = new Set([...listed.direct, ...listed.peers, ...listed.features].map(packageOf))
    for (const name of new Set([...listed.direct, ...listed.peers].map(packageOf))) {
      const manifest = join(folder, "node_modules", name, "package.json")
      if (!existsSync(manifest)) { lacking.push(`${item.id}  ${name} が入っていない`); continue }
      const { peerDependencies = {}, peerDependenciesMeta = {} } = JSON.parse(readFileSync(manifest, "utf8"))
      for (const peer of Object.keys(peerDependencies)) {
        if (peerDependenciesMeta[peer]?.optional || known.has(peer) || /^(react|react-dom|tailwindcss|@types\/react(-dom)?)$/.test(peer)) continue
        lacking.push(`${item.id}  ${name} の必須の依存 ${peer}`)
      }
    }
  }
  fail("一覧にないパッケージが入る", lacking)

  write(folder, "tsconfig.json", tsconfig)
  for (const name of added.flatMap((c) => c.names)) {
    for (const file of [`src/components/ui/${name}.tsx`, `src/hooks/${name}.ts`]) if (existsSync(join(shared, file))) cpSync(join(shared, file), join(folder, file))
  }
  if (added.length && existsSync(join(shared, "src/lib"))) cpSync(join(shared, "src/lib"), join(folder, "src/lib"), { recursive: true })
  for (const item of set.items) write(folder, `src/examples/${item.id}.tsx`, `${item.example.join("\n")}\n`)
  write(folder, "src/all.ts", `${set.items.map((item, n) => `import * as m${n} from "./examples/${item.id}"`).join("\n")}\nexport const all = [${set.items.map((_, n) => `m${n}`).join(", ")}]\n`)
  const run = (file, ...args) => promisify(execFile)(process.execPath, [join(folder, "node_modules", file), ...args], { cwd: folder, maxBuffer: 16 * 1024 * 1024 })
  await run("typescript/bin/tsc", "-p", "tsconfig.json")
  // 型検査は CSS の読み込み先を確かめないので、ビルドもする
  write(folder, "vite.config.mjs", 'import { fileURLToPath } from "node:url"\nexport default { logLevel: "error", resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } }, build: { rollupOptions: { input: "src/all.ts", preserveEntrySignatures: "strict" } } }\n')
  await run("vite/bin/vite.js", "build")
  // node_modules が項目の数だけ残ると、一時フォルダの容量を使い切る
  if (!process.env.KEEP) rmSync(folder, { recursive: true, force: true })
  console.log(`  ${++done}/${sets.size}  ${set.ids.join("、")}`)
})

step("実装例を監査する")
// 実装例を写したアプリが、監査で止まらないこと。shadcn が足したコードは対象にしない
const audited = join(work, "audit")
for (const item of items) write(audited, `src/examples/${item.id}.tsx`, `${item.example.join("\n")}\n`)
write(audited, "business-ui.audit.config.mjs", 'export default { code: { include: ["src/examples"], presets: ["wording", "input", "visual", "tokens"] } }\n')
execFileSync(process.execPath, [join(root, "design/packages/audit/bin/audit.mjs"), "code"], { cwd: audited, stdio: "inherit" })

step("公式の文書を開く")
const urls = [...new Set(items.flatMap((i) => i.docs).filter((d) => d.startsWith("https://")))]
const broken = []
for (const url of urls) {
  const status = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: { "user-agent": "catalog-link-check" } }).then((r) => r.status, (e) => e.name)
  if (status !== 200) broken.push(`${url}  ${status}`)
}
if (broken.length) { console.error(`開けない文書:\n${broken.join("\n")}`); process.exitCode = 1 }
else console.log(`  ${urls.length}件`)

if (!broken.length) console.log("\nカタログの確認: すべて適合")
if (process.env.KEEP) console.log(`確認に使ったフォルダ: ${work}`)
else rmSync(work, { recursive: true, force: true })
