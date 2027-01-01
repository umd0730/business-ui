// ライセンスの判定、登録と依存の検査、第三者表示、外したものが戻らないこと
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { FEATURES, plan } from "../init/bin/init.mjs"
import { elect, refusal } from "../license-policy.mjs"
import { check, declared, INIT_ADDS, installedProblems, listedPackages, load, readNotices, satisfies } from "../licenses.mjs"
import { PACKAGES } from "../pack.mjs"
import { tempDir } from "./temp.mjs"

const root = fileURLToPath(new URL("../../..", import.meta.url))
const data = load()
/** 記録を書き換えた写しを調べて、不適合の行を返す */
const broken = (change) => { const copy = structuredClone(data); change(copy); return check(copy).problems.join("\n") }
const idOf = (name) => `${name}@${data.rootLock[`node_modules/${name}`].version}`

test("許可するライセンスだけを通す", () => {
  for (const id of ["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0"]) assert.deepEqual(elect(id, "x"), [id])
  for (const id of ["0BSD", "MPL-2.0", "GPL-3.0-only", "Zlib", "Unlicense", "CC-BY-4.0", "BlueOak-1.0.0", "W3C-20230101", "UNLICENSED", "MIT/X11", "Apache 2.0", "mit"]) assert.equal(elect(id, "x"), null, id)
})

test("複合する式は、OR は許可できる側、AND は全部を調べる", () => {
  assert.deepEqual(elect("Apache-2.0 OR MIT", "x"), ["MIT"])
  assert.deepEqual(elect("(GPL-3.0-only OR ISC)", "x"), ["ISC"])
  assert.deepEqual(elect("(MIT AND ISC) OR GPL-2.0-only", "x"), ["MIT", "ISC"])
  assert.deepEqual(elect("GPL-2.0-only OR (BSD-3-Clause AND MIT)", "x"), ["BSD-3-Clause", "MIT"])
  // AND は OR より強く結び付く
  assert.deepEqual(elect("GPL-2.0-only AND MIT OR ISC", "x"), ["ISC"])
  for (const id of ["MIT AND Zlib", "(MIT OR ISC) AND GPL-3.0-only", "MIT + Commons Clause", "MIT AND Commons-Clause", "Apache-2.0 WITH LLVM-exception", "MIT+", "SEE LICENSE IN LICENSE", "MIT OR", "(MIT", "MIT)", "MIT ISC", "", null, undefined, {}]) assert.equal(elect(id, "x"), null, String(id))
  assert.match(refusal(null, "x"), /分からない/)
  assert.match(refusal("MIT + Commons Clause", "x"), /読めない/)
})

test("OFL-1.1 は、フォントだけ", () => {
  assert.deepEqual(elect("OFL-1.1", "@fontsource/inter"), ["OFL-1.1"])
  assert.deepEqual(elect("OFL-1.1", "@fontsource-variable/inter"), ["OFL-1.1"])
  for (const name of ["x", "fontsource", "@evil/fontsource", undefined]) assert.equal(elect("OFL-1.1", name), null, String(name))
  assert.equal(elect("MIT AND OFL-1.1", "x"), null)
  assert.match(refusal("OFL-1.1", "x"), /フォントだけ/)
})

test("package.json の古い書き方は、厳しい側に読む", () => {
  assert.equal(declared({ license: "MIT" }), "MIT")
  assert.equal(declared({ license: { type: "ISC" } }), "ISC")
  assert.equal(declared({ licenses: [{ type: "MIT" }, { type: "GPL-2.0" }] }), "(MIT) AND (GPL-2.0)")
  assert.equal(declared({}), null)
})

test("今のリポジトリは適合し、第三者表示は記録と一致する", () => {
  assert.deepEqual(check(data).problems, [])
})

test("登録の許可外と不明は、例外があっても通さない", () => {
  for (const license of ["0BSD", "MIT + Commons Clause", null]) {
    assert.match(broken((d) => { d.oss[0].license = license }), new RegExp(`oss\\.json ${data.oss[0].id}: `), String(license))
  }
  assert.match(broken((d) => { d.samples.sources.interior.license = null }), /samples\.json interior: ライセンスが分からない/)
  assert.match(broken((d) => { d.external["magic-ui"].license = "W3C-20230101" }), /external\.json magic-ui: 許可していない/)
  assert.match(broken((d) => { d.samples.links[0].source = "unknown" }), /出典がない/)
})

test("配る依存は、例外があっても通さない", () => {
  const id = idOf("minisearch")
  const found = broken((d) => {
    d.lock.licenses[id] = "0BSD"
    d.reviewed.exceptions.push({ name: "minisearch", license: "0BSD", reason: "確認" })
  })
  assert.match(found, new RegExp(`配布物の依存 ${id.replace(".", "\\.")}: 許可していない`))
})

test("記録にない依存、記録と違う依存、版の上がった登録を見つける", () => {
  const id = idOf("clsx")
  assert.match(broken((d) => { delete d.lock.licenses[id] }), /clsx@.* が記録にない/)
  assert.match(broken((d) => { d.lock.licenses[id] = "ISC" }), /clsx@.* のライセンスが記録と違う/)
  assert.match(broken((d) => { d.rootLock["node_modules/new-package"] = { version: "1.0.0", dev: true } }), /new-package@1\.0\.0 が記録にない/)
  const radix = data.oss.findIndex((o) => o.id === "radix-ui")
  assert.match(broken((d) => { d.oss[radix].version = "99.0.0" }), /oss\.json radix-ui: 版が記録と違う/)
  assert.match(broken((d) => { d.oss[radix].license = "ISC" }), /登録のライセンス（ISC）が、配布物の記載（MIT）と違う/)
  assert.match(broken((d) => { d.oss.splice(radix, 1) }), /登録にないライブラリ radix-ui/)
})

test("配らない推移の依存は、理由のある例外だけを通し、不明は例外にできない", () => {
  const snapshot = data.lock.catalog["radix-ui"]
  const add = (license) => (d) => { d.lock.catalog["radix-ui"].closure = [...snapshot.closure, "odd@1.0.0"]; d.lock.licenses["odd@1.0.0"] = license }
  assert.match(broken(add("GPL-3.0-only")), /登録ライブラリ radix-ui の依存: odd@1\.0\.0 許可していない/)
  for (const license of [null, "SEE LICENSE IN LICENSE"]) {
    const found = broken((d) => { add(license)(d); d.reviewed.exceptions.push({ name: "odd", license, reason: "確認" }) })
    assert.match(found, /odd@1\.0\.0 (ライセンスが分からない|読めない)/, String(license))
  }
  assert.match(broken((d) => { d.reviewed.exceptions[0].reason = "" }), /理由がない/)
  assert.match(broken((d) => { d.reviewed.exceptions.push({ name: "nothing", license: "0BSD", reason: "確認" }) }), /使っていない例外/)
  assert.match(broken((d) => { d.reviewed.manifest["gone@1.0.0"] = { license: "MIT", source: "確認" } }), /使っていない値/)
})

test("第三者表示が記録とずれたら、見つける", () => {
  assert.match(broken((d) => { d.lock.copyright[idOf("react")] = ["Copyright (c) 2000 Someone"] }), /生成した範囲が記録と違う/)
})

test("init が利用先に足す第三者のパッケージは、配る依存として調べる", () => {
  const app = tempDir("bui-license-app-"), from = tempDir("bui-license-from-")
  for (const name of PACKAGES) {
    const pkg = data.packages[name]
    writeFileSync(join(from, `${pkg.name.slice(1).replace("/", "-")}-${pkg.version}.tgz`), "")
  }
  const { writes } = plan(app, Object.keys(FEATURES), { from })
  const written = JSON.parse(writes.find((w) => w.file === "package.json").content)
  const added = Object.keys({ ...written.dependencies, ...written.devDependencies }).filter((n) => !n.startsWith("@yumd/business-ui-"))
  assert.deepEqual(Object.fromEntries(added.map((n) => [n, written.dependencies?.[n] ?? written.devDependencies[n]])), INIT_ADDS)
})

test("外した部品とライブラリが、検索にも配るファイルにも戻っていない", () => {
  const ids = ["sheetjs-npm", "handsontable", "highcharts", "liquid-glass", "react-bits", "animate-ui", "excel-file"]
  const catalog = JSON.parse(readFileSync(join(root, "design/packages/init/catalog/components.json"), "utf8"))
  assert.deepEqual(catalog.items.filter((i) => ids.includes(i.id)), [])
  assert.deepEqual(data.oss.filter((o) => ["xlsx-npm", "handsontable", "highcharts", "liquid-glass-react", "react-bits", "animate-ui", "exceljs"].includes(o.id)), [])
  const banned = /handsontable|highcharts|react[ -]?bits|animate[ -]?ui|liquid-glass-react|sheetjs|screenrove|exceljs/i
  // init の配布物（索引と、npm run new が写す文書を含む）
  const files = ["design/packages/init", "design/REFERENCES.md", "design/THIRD_PARTY_NOTICES.md"].flatMap((path) => (statSync(join(root, path)).isDirectory()
    ? readdirSync(join(root, path), { recursive: true }).map((f) => join(path, f)).filter((f) => statSync(join(root, f)).isFile())
    : [path]))
  assert.deepEqual(files.filter((f) => banned.test(readFileSync(join(root, f), "utf8"))), [])
})

/** 空のフォルダに、指定のファイルを書く */
function folder(files) {
  const base = tempDir("bui-license-files-")
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(base, file)), { recursive: true })
    writeFileSync(join(base, file), typeof content === "string" ? content : JSON.stringify(content))
  }
  return base
}

test("古い licenses の配列は、要素の中の OR を外に漏らさず、読めない要素があれば通さない", () => {
  const joined = declared({ licenses: [{ type: "MIT OR Apache-2.0" }, { type: "GPL-3.0-only" }] })
  assert.equal(elect(joined, "x"), null, joined)
  assert.deepEqual(elect(declared({ licenses: [{ type: "MIT OR GPL-3.0-only" }, "ISC"] }), "x"), ["MIT", "ISC"])
  assert.equal(declared({ licenses: [{ type: "MIT OR ISC" }] }), "MIT OR ISC")
  // 括弧を閉じて抜け出す指定、空、null の要素は、例外を出さずに「分からない」にする
  for (const licenses of [[null], [{}], [""], [{ type: "MIT) OR (ISC" }, { type: "GPL-3.0-only" }], [{ type: "MIT" }, null], [{ type: 1 }]]) {
    assert.equal(elect(declared({ licenses }), "x"), null, JSON.stringify(licenses))
  }
  assert.equal(declared({ license: { type: 1 } }), null)
})

test("手で確かめた値は、読めない記載だけを上書きでき、配る依存には使えない", () => {
  const shipped = idOf("minisearch")
  for (const found of ["GPL-3.0-only", "Apache 2.0"]) {
    const result = broken((d) => { d.lock.licenses[shipped] = found; d.reviewed.manifest[shipped] = { license: "MIT", declared: found, source: "確認" } })
    assert.match(result, /minisearch@.* は配る依存なので、上書きできない/, found)
    assert.match(result, new RegExp(`配布物の依存 minisearch@[^:]+: (許可していない|読めない)`), found)
  }
  // 入っているパッケージの記載との照合は、手で確かめた値があっても省かない
  const dev = idOf("vite")
  assert.match(broken((d) => { d.lock.licenses[dev] = "Apache 2.0"; d.reviewed.manifest[dev] = { license: "MIT", declared: "Apache 2.0", source: "確認" } }), /vite@.* のライセンスが記録と違う/)
  const tremor = "@tremor/react@3.18.7"
  const gpl = broken((d) => { d.lock.licenses[tremor] = "GPL-3.0-only"; d.reviewed.manifest[tremor].declared = "GPL-3.0-only" })
  assert.match(gpl, /@tremor\/react@3\.18\.7 は配布元の記載（GPL-3\.0-only）が読めるので/)
  // 上書きが書いてあっても、依存の検査そのものは配布元の値で落ちる
  assert.match(gpl, /登録ライブラリ tremor の依存: @tremor\/react@3\.18\.7 許可していない/)
  assert.match(broken((d) => { d.lock.licenses[tremor] = "SEE LICENSE IN LICENSE" }), /手で確かめた値: @tremor\/react@3\.18\.7 の記載が、確かめたとき（Apache 2\.0）と違う/)
  assert.match(broken((d) => { d.reviewed.manifest[tremor].license = "Apache 2.0" }), /値が SPDX として読めない/)
})

test("インストールした全パッケージを、ネストした別の版も実際の場所で調べる", () => {
  const base = folder({
    "package-lock.json": { packages: { "": {}, "node_modules/a": { version: "1.0.0" }, "node_modules/b": { version: "1.0.0" }, "node_modules/a/node_modules/b": { version: "2.0.0", dev: true }, "node_modules/gone": { version: "1.0.0", optional: true } } },
    "node_modules/a/package.json": { name: "a", version: "1.0.0", license: "MIT" },
    "node_modules/b/package.json": { name: "b", version: "1.0.0", license: "ISC" },
    "node_modules/a/node_modules/b/package.json": { name: "b", version: "2.0.0", license: "GPL-3.0-only" },
  })
  const { checked, problems } = installedProblems(base)
  assert.deepEqual(checked, ["a@1.0.0", "b@1.0.0", "b@2.0.0"])
  assert.equal(problems.length, 2)
  assert.match(problems[0], /^node_modules\/a\/node_modules\/b: 許可していない/)
  assert.match(problems[1], /^node_modules\/gone: 入っていない/)
})

test("NOTICE は拡張子があっても、ネストした場所からも読み、記録とのずれを見つける", () => {
  for (const file of ["NOTICE", "NOTICE.txt", "Notice.md"]) {
    const base = folder({ [`node_modules/a/node_modules/b/${file}`]: "Copyright (c) 2027 Nested  \r\n\t\r\n", "node_modules/a/node_modules/b/LICENSE": "Apache License\n" })
    assert.deepEqual(readNotices({ base }, "node_modules/a/node_modules/b"), { copyright: ["Copyright (c) 2027 Nested"], notice: "Copyright (c) 2027 Nested" }, file)
  }
  // 配る依存がネストした版を使うときは、その場所を読む
  const nested = "node_modules/react-dom/node_modules/scheduler"
  const copy = structuredClone(data)
  copy.rootLock[nested] = { version: "9.9.9" }
  assert.equal(listedPackages(copy).get("scheduler@9.9.9"), nested)
  const typescript = idOf("typescript")
  assert.ok(data.lock.notice[typescript], "NOTICE.txt を記録していない")
  assert.match(broken((d) => { delete d.lock.notice[typescript] }), /typescript@.* の NOTICE が記録と違う/)
  const notices = readFileSync(join(root, "design/THIRD_PARTY_NOTICES.md"), "utf8")
  for (const name of ["typescript", "playwright-core"]) assert.ok(notices.includes(`### ${name} の NOTICE`), name)
})

test("distribution の書き方で検査を外せず、入れないものは一覧に載せられない", () => {
  const radix = data.oss.findIndex((o) => o.id === "radix-ui")
  // copy と書いても、版、ライセンス、引き込む依存を調べる
  assert.match(broken((d) => { d.oss[radix].distribution = "copy"; d.oss[radix].version = "99.0.0" }), /oss\.json radix-ui: 版が記録と違う/)
  assert.match(broken((d) => { d.oss[radix].distribution = "copy"; d.lock.licenses["radix-ui@1.10.1"] = "GPL-3.0-only" }), /登録ライブラリ radix-ui の依存: radix-ui@1\.10\.1 許可していない/)
  assert.match(broken((d) => { d.oss[radix].package = null }), /パッケージ名が要る/)
  assert.match(broken((d) => { d.oss[radix].status = "avoid" }), /oss\.json radix-ui: 入れないもの（avoid）/)
  assert.match(broken((d) => { d.components[0].status = "avoid" }), /components\.json .*: 入れないもの（avoid）/)
})

test("版の指定は全候補の書式と重複した依存欄の両方を調べる", () => {
  for (const range of ["^19.0.0 || *", ">=1.0.0 || ^19.0.0", "^19.0.0 || "]) {
    assert.equal(satisfies("19.1.0", range), false, range)
  }
  assert.match(broken((d) => {
    d.packages.business.dependencies.clsx = "^99.0.0"
    d.packages.business.optionalDependencies = { clsx: "^2.1.1" }
  }), /clsx の指定（\^99\.0\.0）/)
})

test("配るパッケージの optionalDependencies と版の指定も調べる", () => {
  assert.match(broken((d) => { d.packages.input.optionalDependencies = { "not-recorded": "^1.0.0" } }), /not-recorded がルートの package-lock\.json にない/)
  assert.match(broken((d) => { d.packages.audit.dependencies["playwright-core"] = "^99.0.0" }), /playwright-core の指定（\^99\.0\.0）に、調べた版/)
  assert.match(broken((d) => { d.packages.business.peerDependencies.react = "^18.0.0" }), /packages\/business: react の指定/)
  for (const [version, range] of [["1.2.3", "^1.2.3"], ["1.9.0", "^1.2.3"], ["0.2.9", "^0.2.3"], ["0.0.3", "^0.0.3"], ["1.2.9", "~1.2.3"], ["1.2.3", "1.2.3"], ["19.3.1", "^16.0.0 || ^19.0.0"]]) assert.ok(satisfies(version, range), `${version} ${range}`)
  for (const [version, range] of [["2.0.0", "^1.2.3"], ["1.2.2", "^1.2.3"], ["0.3.0", "^0.2.3"], ["0.0.4", "^0.0.3"], ["1.3.0", "~1.2.3"], ["1.2.4", "1.2.3"], ["1.2.3-beta.1", "^1.2.3"], ["1.2.3", ">=1.0.0"], ["1.2.3", "*"], [undefined, "^1.0.0"]]) assert.ok(!satisfies(version, range), `${version} ${range}`)
})

test("npm run new のアプリに入る例外の依存は方針の文書のとおりで、写した文書のリンクが切れない", () => {
  const app = join(tempDir("bui-license-new-"), "app")
  execFileSync(process.execPath, [join(root, "design/scripts/new-app.mjs"), app], { stdio: "ignore" })
  const read = (file) => readFileSync(join(app, file), "utf8")
  const rows = [...read("design/LICENSE_POLICY.md").matchAll(/^\| `([^`]+)` \| [^|]+ \| ([^|]+) \|/gm)].map(([, name, where]) => ({ name, where: where.trim() }))
  const found = new Map()
  for (const [key, entry] of Object.entries(JSON.parse(read("package-lock.json")).packages)) {
    if (!key) continue
    const name = key.split("node_modules/").at(-1), id = `${name}@${entry.version}`
    const license = data.reviewed.manifest[id]?.license ?? data.lock.licenses[id]
    if (elect(license, name)) continue
    const row = rows.find((r) => (r.name.endsWith("*") ? name.startsWith(r.name.slice(0, -1)) : r.name === name))
    assert.ok(row, `${id}（${license}）が方針の文書にない`)
    if (!entry.dev && !entry.devOptional) found.set(row.name, "本番の依存に入る")
    else if (!found.has(row.name)) found.set(row.name, "開発の依存に入る")
  }
  assert.ok(found.size)
  for (const row of rows) assert.equal(row.where, found.get(row.name) ?? "入らない（登録ライブラリが引き込む）", row.name)
  for (const name of found.keys()) if (found.get(name) === "本番の依存に入る") assert.ok(read("README.md").includes(name), `README.md に ${name} がない`)
  for (const doc of ["README.md", "design/LICENSE_POLICY.md", "design/THIRD_PARTY_NOTICES.md"]) {
    const links = [...read(doc).replace(/(`{3,})[\s\S]*?\1/g, "").matchAll(/\]\((?!https?:|#)([^)#]+)/g)].map((m) => m[1])
    assert.deepEqual(links.filter((target) => !existsSync(join(app, dirname(doc), target))), [], doc)
  }
})
