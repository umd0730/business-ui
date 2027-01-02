// 登録と依存のライセンスを調べ、第三者表示を作る。許可の条件は license-policy.mjs
// 使い方:
//   npm run licenses              手元の記録だけで調べる（通信しない）。CI はこれを実行する
//   npm run licenses -- update    版とライセンスを取り直し、記録と第三者表示を書く（通信する。npm ci の後で）
//   npm run licenses -- notices   記録から第三者表示だけを書き直す
//   npm run licenses -- remote    登録ライブラリの依存を今の版で解決し直して調べる（通信する。何も書かない）
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { choices, elect, refusal } from "./license-policy.mjs"
import { npmAsync } from "./npm.mjs"
import { PACKAGES } from "./pack.mjs"

const root = fileURLToPath(new URL("../..", import.meta.url))
const CATALOG = "design/packages/init/catalog"
const LOCK = "design/packages/licenses.lock.json"
const REVIEWED = "design/packages/licenses.reviewed.json"
/** business-ui-init が、利用する側の package.json に足す第三者のパッケージと版。配る側の依存と同じ扱いにする */
export const INIT_ADDS = { tailwindcss: "^4.3.0", "@fontsource-variable/geist": "^6.0.0", "@fontsource-variable/geist-mono": "^6.0.0", "@fontsource-variable/noto-sans-jp": "^6.0.0", react: "^19.0.0", "react-dom": "^19.0.0", "@types/react": "^19.0.0", "@types/react-dom": "^19.0.0" }
const START = "<!-- licenses:start（npm run licenses -- update で作る。手で直さない） -->"
const END = "<!-- licenses:end -->"

const json = (base, file) => JSON.parse(readFileSync(join(base, file), "utf8"))

export function load(base = root) {
  return {
    base,
    oss: json(base, `${CATALOG}/oss.json`).items,
    components: json(base, `${CATALOG}/components.json`).items,
    samples: json(base, `${CATALOG}/samples.json`),
    external: json(base, `${CATALOG}/external.json`).sources,
    rootPackage: json(base, "package.json"),
    rootLock: json(base, "package-lock.json").packages,
    packages: Object.fromEntries(PACKAGES.map((n) => [n, json(base, `design/packages/${n}/package.json`)])),
    lock: existsSync(join(base, LOCK)) ? json(base, LOCK) : { licenses: {}, catalog: {}, copyright: {}, notice: {} },
    reviewed: json(base, REVIEWED),
  }
}

/**
 * package.json のライセンスの書き方を、SPDX の式にする。古い licenses の配列は、全部に従う扱いで、
 * 要素の中の OR が外に漏れないように1つずつ括弧で包む。読めない要素が混じれば、分からないもの（null）にする
 */
export function declared(manifest) {
  if (typeof manifest.license === "string") return manifest.license
  if (typeof manifest.license?.type === "string") return manifest.license.type
  if (manifest.license !== undefined || !Array.isArray(manifest.licenses) || !manifest.licenses.length) return null
  const each = manifest.licenses.map((l) => (typeof l === "string" ? l : l?.type))
  if (each.length === 1) return typeof each[0] === "string" ? each[0] : null
  return each.every((e) => choices(e)) ? each.map((e) => `(${e})`).join(" AND ") : null
}

const nameOf = (key, entry) => entry.name ?? key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length)
const idOf = (key, entry) => `${nameOf(key, entry)}@${entry.version}`
const splitId = (id) => [id.slice(0, id.lastIndexOf("@")), id.slice(id.lastIndexOf("@") + 1)]

/** from に入ったパッケージが name を読み込むとき、lockfile のどれになるか */
function resolve(packages, from, name) {
  for (let base = from; ; base = base.slice(0, Math.max(0, base.lastIndexOf("/node_modules/")))) {
    const key = `${base ? `${base}/` : ""}node_modules/${name}`
    if (packages[key]) return key
    if (!base) return null
  }
}

/** 名前の一覧から、必須の依存をたどる。lockfile のキーと、見つからない名前を返す */
export function closure(packages, names) {
  const keys = new Set(), missing = [], queue = names.map((name) => ["", name, false])
  while (queue.length) {
    const [from, name, optional] = queue.shift()
    const key = resolve(packages, from, name)
    if (!key) { if (!optional) missing.push(name); continue }
    if (keys.has(key)) continue
    keys.add(key)
    const entry = packages[key]
    for (const n of Object.keys(entry.dependencies ?? {})) queue.push([key, n, false])
    for (const n of Object.keys(entry.optionalDependencies ?? {})) queue.push([key, n, true])
    // 任意の peer は npm が入れないので、たどらない
    for (const n of Object.keys(entry.peerDependencies ?? {})) if (!entry.peerDependenciesMeta?.[n]?.optional) queue.push([key, n, false])
  }
  return { keys: [...keys], missing }
}

/** 配るパッケージが直接入れる第三者のパッケージと版の指定 */
const rangesOf = (data, pkg) => [pkg.peerDependencies, pkg.dependencies, pkg.optionalDependencies]
  .flatMap((group) => Object.entries(group ?? {}))
  .filter(([name]) => !Object.values(data.packages).some((packaged) => packaged.name === name))
/** 配る側の指定の全件。[どこの指定か, 名前, 範囲] */
const shippedRanges = (data) => [
  ...Object.entries(data.packages).flatMap(([folder, pkg]) => rangesOf(data, pkg).map(([n, range]) => [`packages/${folder}`, n, range])),
  ...Object.entries(INIT_ADDS).map(([n, range]) => ["business-ui-init", n, range]),
]
/** 配る側が入れる第三者のパッケージ（全パッケージの依存と、init が足すもの） */
export const distributed = (data) => closure(data.rootLock, [...new Set(shippedRanges(data).map(([, n]) => n))])

/** 版が範囲に入るか。配る側の指定に使う ^、~、版そのもの、|| だけを読み、ほかの書き方は false */
export function satisfies(version, range) {
  const parse = (v) => /^(\d+)\.(\d+)\.(\d+)$/.exec(v ?? "")?.slice(1).map(Number)
  const have = parse(version)
  if (!have || typeof range !== "string") return false
  const parts = range.split("||").map((part) => /^\s*([\^~]?)(\d+\.\d+\.\d+)\s*$/.exec(part))
  if (parts.includes(null)) return false
  return parts.some(([, operator, text]) => {
    const want = parse(text)
    if (!want) return false
    const differs = have.findIndex((n, i) => n !== want[i])
    if (differs < 0) return true
    // ^ は左から最初の 0 でない桁まで、~ は2桁目までを固定する
    const fixed = operator === "^" ? want.findIndex((n) => n > 0) + 1 || 3 : operator === "~" ? 2 : 3
    return differs >= fixed && have[differs] > want[differs]
  })
}

/** ライセンスが分からないもの、読めないものは、例外にできない */
const excepted = (reviewed, name, license) => (choices(license) ? reviewed.exceptions.find((e) => e.license === license && (e.name.endsWith("*") ? name.startsWith(e.name.slice(0, -1)) : e.name === name)) : undefined)
const sameLicense = (a, b) => {
  const normal = (expression) => JSON.stringify(choices(expression)?.map((set) => [...set].sort().join("+")).sort() ?? expression)
  return normal(a) === normal(b)
}
/** 手で確かめた値を使うのは、配布元の記載が SPDX として読めず、確かめたときの記載と同じときだけ */
const reviewedLicense = (reviewed, id, found) => {
  const manual = reviewed.manifest[id]
  return manual && !choices(found) && found === manual.declared && choices(manual.license) ? manual.license : found
}
const licensed = (data, id) => (data.lock.licenses[id] === undefined ? undefined : reviewedLicense(data.reviewed, id, data.lock.licenses[id]))
// distribution の書き方にかかわらず、パッケージ名のあるものはすべて調べる
const registered = (data) => data.oss.filter((o) => o.package)

/** ルートの lockfile と同じ版が入っているパッケージの、記載しているライセンス */
function installedLicenses(data) {
  const found = new Map()
  for (const [key, entry] of Object.entries(data.rootLock)) {
    const manifest = join(data.base, key, "package.json")
    if (!key || entry.link || !existsSync(manifest)) continue
    const installed = JSON.parse(readFileSync(manifest, "utf8"))
    if (installed.version === entry.version) found.set(idOf(key, entry), declared(installed))
  }
  return found
}

/**
 * インストールしたプロジェクトの lockfile の全件を、実際に入った場所ごとに調べる（ネストした別の版も含む）。
 * 配る側の検査なので、例外も手で確かめた値も使わない
 */
export function installedProblems(folder) {
  const checked = [], problems = []
  for (const [key, entry] of Object.entries(json(folder, "package-lock.json").packages)) {
    if (!key) continue
    const manifest = join(folder, key, "package.json")
    if (!existsSync(manifest)) { problems.push(`${key}: 入っていないので調べられない`); continue }
    const installed = JSON.parse(readFileSync(manifest, "utf8")), name = nameOf(key, entry)
    const reason = refusal(declared(installed), name)
    if (reason) problems.push(`${key}: ${reason}`)
    checked.push(`${name}@${installed.version}`)
  }
  return { checked, problems }
}

/** 通信せずに調べる。problems が空なら適合 */
export function check(data = load()) {
  const problems = [], used = new Set()
  const fail = (where, reason) => problems.push(`${where}: ${reason}`)
  const strict = (where, license, name) => { const reason = refusal(license, name); if (reason) fail(where, reason) }
  /** 配らない依存は、理由を書いた例外だけを通す */
  const loose = (where, id) => {
    const [name] = splitId(id), license = licensed(data, id)
    if (license === undefined) return fail(where, `${id} が記録にない（npm run licenses -- update）`)
    if (elect(license, name)) return
    const exception = excepted(data.reviewed, name, license)
    if (!exception) return fail(where, `${id} ${refusal(license, name)}`)
    used.add(exception)
    return id
  }

  // 登録: 検索に出るものと、見本の出典。例外はない
  for (const o of data.oss) {
    strict(`oss.json ${o.id}`, o.license, o.package)
    if (o.distribution === "npm" && !o.package) fail(`oss.json ${o.id}`, "npm で入れるものは、パッケージ名が要る")
  }
  for (const [file, items] of [["oss.json", data.oss], ["components.json", data.components]])
    for (const i of items) if (i.status === "avoid") fail(`${file} ${i.id}`, "入れないもの（avoid）は、一覧に載せない")
  for (const [id, s] of Object.entries(data.external)) strict(`external.json ${id}`, s.license)
  for (const [id, s] of Object.entries(data.samples.sources)) strict(`samples.json ${id}`, s.license)
  for (const link of data.samples.links) if (!data.samples.sources[link.source]) fail(`samples.json ${link.id}`, `出典がない（${link.source}）`)
  for (const [name, pkg] of Object.entries(data.packages)) if (pkg.license !== "MIT") fail(`packages/${name}`, "business-ui のパッケージは MIT")

  // 依存: ルートの lockfile の全件。配るものは例外なし
  const ship = distributed(data)
  for (const name of ship.missing) fail("配布物の依存", `${name} がルートの package-lock.json にないので調べられない`)
  for (const [where, name, range] of shippedRanges(data)) {
    const version = installedVersion(data, name)
    if (version && !satisfies(version, range)) fail(where, `${name} の指定（${range}）に、調べた版（${version}）が入らない`)
  }
  const shipped = new Set(ship.keys.map((k) => idOf(k, data.rootLock[k]))), local = installedLicenses(data)
  const development = new Set(), developmentExceptions = new Set()
  for (const [key, entry] of Object.entries(data.rootLock)) {
    if (!key || entry.link) continue
    const id = idOf(key, entry), name = nameOf(key, entry), recorded = data.lock.licenses[id]
    if (local.has(id) && recorded !== undefined && local.get(id) !== recorded) fail("依存", `${id} のライセンスが記録と違う（記録 ${recorded}、入っているもの ${local.get(id)}。npm run licenses -- update）`)
    if (shipped.has(id)) {
      // 配る依存は、配布元の記載そのものを調べる。例外も手で確かめた値も使わない
      if (recorded === undefined) fail("配布物の依存", `${id} が記録にない（npm run licenses -- update）`)
      else strict(`配布物の依存 ${id}`, recorded, name)
      if (data.reviewed.manifest[id]) fail("手で確かめた値", `${id} は配る依存なので、上書きできない`)
    } else {
      development.add(id)
      if (loose("開発と参考例の依存", id)) developmentExceptions.add(id)
    }
  }

  // 登録ライブラリが引き込む依存（配らない。利用する側が npm から取る）
  const catalog = new Set(), catalogExceptions = new Set()
  for (const o of registered(data)) {
    const snapshot = data.lock.catalog[o.id]
    if (snapshot?.spec !== `${o.package}@${o.version}`) { fail(`oss.json ${o.id}`, "版が記録と違うか、記録にない（npm run licenses -- update）"); continue }
    const actual = licensed(data, snapshot.spec)
    if (actual !== undefined && !sameLicense(actual, o.license)) fail(`oss.json ${o.id}`, `登録のライセンス（${o.license}）が、配布物の記載（${actual}）と違う`)
    for (const id of snapshot.closure) {
      catalog.add(id)
      if (loose(`登録ライブラリ ${o.id} の依存`, id)) catalogExceptions.add(id)
    }
  }
  for (const id of Object.keys(data.lock.catalog)) if (!registered(data).some((o) => o.id === id)) fail("記録", `登録にないライブラリ ${id} が残っている（npm run licenses -- update）`)
  for (const [id, m] of Object.entries(data.reviewed.manifest)) {
    const found = data.lock.licenses[id]
    if (!m.source) fail("手で確かめた値", `${id} の根拠がない`)
    if (!choices(m.license)) fail("手で確かめた値", `${id} の値が SPDX として読めない`)
    if (found === undefined) fail("手で確かめた値", `使っていない値が残っている（${id}）`)
    else if (choices(found)) fail("手で確かめた値", `${id} は配布元の記載（${found}）が読めるので、上書きできない`)
    else if (found !== m.declared) fail("手で確かめた値", `${id} の記載が、確かめたとき（${m.declared}）と違う`)
  }
  for (const e of data.reviewed.exceptions) {
    if (!e.reason) fail("例外", `${e.name} の理由がない`)
    if (!used.has(e)) fail("例外", `使っていない例外が残っている（${e.name} ${e.license}）`)
  }

  for (const [id, key] of listedPackages(data)) {
    if (existsSync(join(data.base, key)) && readNotices(data, key).notice !== (data.lock.notice[id] ?? "")) fail("NOTICE", `${id} の NOTICE が記録と違う（npm run licenses -- update）`)
  }
  for (const [file, content] of Object.entries(notices(data))) if (readFileSync(join(data.base, file), "utf8").replaceAll("\r\n", "\n") !== content) fail(file, "生成した範囲が記録と違う（npm run licenses -- notices）")

  return {
    problems: [...new Set(problems)],
    summary: {
      registrations: { libraries: data.oss.length, sampleSources: Object.keys(data.samples.sources).length, externalSources: Object.keys(data.external).length },
      distributed: shipped.size,
      development: { total: development.size, exceptions: developmentExceptions.size },
      catalog: { total: catalog.size, exceptions: catalogExceptions.size },
    },
  }
}

/* ---------- 第三者表示 ---------- */
const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n")

function dependencyTable(data, entries) {
  return table(["名前", "ライセンス", "著作権表示"], entries.map(([name, version]) => {
    const id = `${name}@${version}`, license = licensed(data, id)
    const elected = elect(license, name)?.join(" と ")
    const note = [excepted(data.reviewed, name, license) && !elected ? "例外" : "", data.reviewed.notes[name]].filter(Boolean).join("。")
    const label = `${elected ?? license ?? "不明"}${elected && elected !== license ? `（${license} から選ぶ）` : ""}${note ? `（${note}）` : ""}`
    const copyright = data.reviewed.copyright[name] ?? data.lock.copyright[id]?.join("、")
    return [name, label, copyright ?? "各パッケージの LICENSE を参照"]
  }))
}

/** 表に載せるパッケージの NOTICE の本文。本文の中の ``` で囲みが切れないように、長い囲みにする */
function noticeSections(data, entries) {
  return entries.flatMap(([name, version]) => {
    const text = data.lock.notice[`${name}@${version}`]
    if (!text) return []
    const fence = "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)))
    return ["", `### ${name} の NOTICE`, "", `${fence}text`, text, fence]
  })
}

const installedVersion = (data, name) => data.rootLock[`node_modules/${name}`]?.version
const sortByName = (entries) => entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
/** lockfile のキーを、名前と版の表にする。同じ名前と版は1つにする */
const entriesOf = (data, keys) => sortByName([...new Map(keys.map((k) => [idOf(k, data.rootLock[k]), [nameOf(k, data.rootLock[k]), data.rootLock[k].version]])).values()])
const runtimeKeys = (data) => closure(data.rootLock, Object.keys(data.rootPackage.dependencies)).keys
const developmentKeys = (data) => Object.keys(data.rootPackage.devDependencies).map((n) => `node_modules/${n}`)
/** 第三者表示に載る全パッケージ。名前@版から、lockfile のキー（実際に入る場所）を引く */
export const listedPackages = (data) => new Map([...distributed(data).keys, ...runtimeKeys(data), ...developmentKeys(data)].map((k) => [idOf(k, data.rootLock[k]), k]))

/** 例外の一覧と、`npm run new` のアプリへの入り方 */
function exceptionSection(data) {
  const found = new Map()
  for (const [key, entry] of Object.entries(data.rootLock)) {
    if (!key || entry.link) continue
    const name = nameOf(key, entry), license = licensed(data, idOf(key, entry))
    const exception = elect(license, name) ? undefined : excepted(data.reviewed, name, license)
    if (!exception) continue
    if (!entry.dev && !entry.devOptional) found.set(exception, "本番の依存に入る")
    else if (!found.has(exception)) found.set(exception, "開発の依存に入る")
  }
  return table(["名前", "ライセンス", "`npm run new` のアプリ", "理由"], data.reviewed.exceptions.map((e) => [`\`${e.name}\``, e.license, found.get(e) ?? "入らない（登録ライブラリが引き込む）", e.reason]))
}

function externalSection(data, path) {
  return [
    "## 外部の参考部品の情報",
    "",
    `\`${path}external.json\` は、次の部品の出典と使い方の一覧。部品のコードは含まない。ただし、属性の根拠として、公開ソースの行の短い抜粋（1か所1行）を載せる。使用例はこのリポジトリで書いた。`,
    "",
    table(["名前", "ライセンス", "著作権表示", "確認した版"], Object.values(data.external).map((s) => [`[${s.name}](${s.repository})`, s.license, s.copyright, `\`${s.commit}\``])),
    "",
    "## 外部の公式見本へのリンク（権利台帳）",
    "",
    `\`${path}samples.json\` が持つのは、公式の見本のリンク、名前、対応する部品だけ。コード、画像、動画は写していない。外部への接続は、利用者がリンクを開いたときだけ起きる。\`preview\` の動く案は、このリポジトリで書いたもの。`,
    "",
    table(["出典", "作者（著作権表示）", "ライセンス", "確認した版", "確認日", "扱い"], Object.values(data.samples.sources).map((s) => [`[${s.name}](${s.homepage})`, `${s.author}、${s.copyright}`, `[${s.license}](${s.terms})`, `\`${s.commit}\``, s.checkedAt, s.policy])),
  ].join("\n")
}

/** ファイルごとの、生成する範囲の中身 */
function blocks(data) {
  const runtime = entriesOf(data, runtimeKeys(data)), development = entriesOf(data, developmentKeys(data))
  const found = {
    "design/LICENSE_POLICY.md": exceptionSection(data),
    "design/THIRD_PARTY_NOTICES.md": [
      "## 実行時に使うもの（参考例と `npm run new` のアプリ。引き込む依存を含む）",
      "",
      dependencyTable(data, runtime),
      "",
      "## 開発と検査に直接使うもの",
      "",
      dependencyTable(data, development),
      ...noticeSections(data, [...runtime, ...development]),
      "",
      externalSection(data, "design/packages/init/catalog/"),
    ].join("\n"),
  }
  for (const [name, pkg] of Object.entries(data.packages)) {
    const entries = entriesOf(data, closure(data.rootLock, rangesOf(data, pkg).map(([dependency]) => dependency)).keys)
    const parts = entries.length
      ? ["このパッケージは第三者のコードを含まず、次を npm の依存として取得する。", "", dependencyTable(data, entries)]
      : ["このパッケージは第三者のコードを含まず、第三者の実行時の依存もない。"]
    parts.push(...noticeSections(data, entries))
    if (name === "init") parts.push("", externalSection(data, "catalog/"))
    found[`design/packages/${name}/THIRD_PARTY_NOTICES.md`] = parts.join("\n")
  }
  return found
}

/** 生成する範囲だけを入れ替えた、第三者表示の全文 */
export function notices(data) {
  return Object.fromEntries(Object.entries(blocks(data)).map(([file, block]) => {
    const text = readFileSync(join(data.base, file), "utf8").replaceAll("\r\n", "\n")
    const from = text.indexOf(START), to = text.indexOf(END)
    if (from < 0 || to < from) throw new Error(`${file} に生成する範囲の印がない`)
    return [file, `${text.slice(0, from)}${START}\n\n${block}\n\n${text.slice(to)}`]
  }))
}

const writeNotices = (data) => { for (const [file, content] of Object.entries(notices(data))) writeFileSync(join(data.base, file), content) }

/* ---------- ここから通信する ---------- */
async function pool(values, limit, action) {
  const queue = [...values]
  await Promise.all(Array.from({ length: limit }, async () => { while (queue.length) await action(queue.shift()) }))
}

/** 1つのライブラリだけを空のフォルダで解決する。インストールもスクリプトの実行もしない */
async function resolveClosure(spec) {
  const folder = mkdtempSync(join(tmpdir(), "bui-license-"))
  try {
    writeFileSync(join(folder, "package.json"), '{ "private": true }\n')
    const install = ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund", spec]
    // peer の版が合わないライブラリ（React 18 向けなど）も、入るパッケージは調べる
    await npmAsync(folder, install).catch(() => npmAsync(folder, [...install, "--force"]))
    const packages = json(folder, "package-lock.json").packages
    return [...new Set(Object.entries(packages).filter(([key, e]) => key && !e.link).map(([key, e]) => idOf(key, e)))].sort()
  } finally { rmSync(folder, { recursive: true, force: true }) }
}

async function registryLicense(id) {
  const [name, version] = splitId(id)
  // 通信の失敗とサーバー側の一時的な誤り（429、5xx）は、間を空けて繰り返す。分からないまま通すことはしない
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`https://registry.npmjs.org/${name}/${version}`, { signal: AbortSignal.timeout(60_000), headers: { "user-agent": "license-check" } }).catch((error) => ({ status: error.name }))
    if (response.ok) return declared(await response.json())
    const temporary = typeof response.status !== "number" || response.status === 429 || response.status >= 500
    if (!temporary || attempt === 4) throw new Error(`${response.status} ${id}`)
    await new Promise((done) => setTimeout(done, attempt * 2000))
  }
}

/** 入っているパッケージの LICENSE と NOTICE を読む。key は lockfile のキー（ネストした依存は、その場所） */
export function readNotices(data, key) {
  const folder = join(data.base, key)
  if (!existsSync(folder)) throw new Error(`${key} が入っていない。npm ci の後で実行する`)
  const read = (pattern) => readdirSync(folder).filter((f) => pattern.test(f)).sort().map((f) => readFileSync(join(folder, f), "utf8").replaceAll("\r\n", "\n"))
  const notice = read(/^notice(\.(txt|md|markdown))?$/i).join("\n").replace(/\r\n?/g, "\n").replace(/[^\S\n]+$/gm, "").trim()
  const lines = (texts) => [...new Set(texts.flatMap((t) => t.split("\n")).filter((l) => /^\s*Copyright\s+(\(c\)|©|\d{4})/i.test(l)).map((l) => l.trim().replace(/[.,]$/, "")))]
  const license = lines(read(/^(licen[cs]e|copying)/i))
  return { copyright: license.length ? license : lines([notice]), notice }
}

async function update() {
  const data = load()
  const catalog = {}
  await pool(registered(data), 6, async (o) => {
    const spec = `${o.package}@${o.version}`
    catalog[o.id] = { spec, closure: await resolveClosure(spec) }
    console.log(`  解決 ${spec}`)
  })
  const ids = new Set([...Object.entries(data.rootLock).filter(([key, e]) => key && !e.link).map(([key, e]) => idOf(key, e)), ...Object.values(catalog).flatMap((c) => c.closure)])
  const local = installedLicenses(data), licenses = {}
  // 公開した版の内容は変わらないので、記録がある版は取り直さない。手元に入っているものは、その記載を使う
  await pool(ids, 8, async (id) => { licenses[id] = local.has(id) ? local.get(id) : data.lock.licenses[id] ?? await registryLicense(id) })
  const copyright = {}, notice = {}
  for (const [id, key] of listedPackages(data)) {
    const found = readNotices(data, key)
    // 手で書いた著作権表示があるものは、NOTICE の第三者の行を拾わない
    if (found.copyright.length && !data.reviewed.copyright[splitId(id)[0]]) copyright[id] = found.copyright
    if (found.notice) notice[id] = found.notice
  }
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]))
  const lock = {
    $comment: "npm run licenses -- update で作る。手で直さない。例外と手で確かめた値は licenses.reviewed.json",
    licenses: sorted(licenses), catalog: sorted(catalog), copyright: sorted(copyright), notice: sorted(notice),
  }
  writeFileSync(join(data.base, LOCK), `${JSON.stringify(lock, null, 1)}\n`)
  writeNotices({ ...data, lock })
  console.log(`記録した: ${Object.keys(licenses).length}版、登録ライブラリ ${Object.keys(catalog).length}件`)
}

async function remote() {
  const data = load(), problems = new Set(), seen = new Map()
  const published = (id) => seen.get(id) ?? seen.set(id, registryLicense(id)).get(id)
  await pool(registered(data), 6, async (o) => {
    // 利用する側が入れるのは、記録した版と同じ系列の新しい版
    for (const id of await resolveClosure(`${o.package}@^${o.version}`)) {
      const [name] = splitId(id), found = reviewedLicense(data.reviewed, id, await published(id))
      if (name === o.package && !sameLicense(found, o.license)) problems.add(`${o.id}: ${id} のライセンス（${found}）が、登録（${o.license}）と違う`)
      if (!elect(found, name) && !excepted(data.reviewed, name, found)) problems.add(`${o.id}: ${id} ${refusal(found, name)}`)
    }
  })
  // 配る側の依存は、例外なし
  const specs = new Set(shippedRanges(data).map(([, name, range]) => `${name}@${range}`))
  await pool(specs, 6, async (spec) => {
    for (const id of await resolveClosure(spec)) {
      const [name] = splitId(id), reason = refusal(await published(id), name)
      if (reason) problems.add(`配布物の依存 ${spec}: ${id} ${reason}`)
    }
  })
  if (problems.size) throw new Error(`配布元の今の版で、許可できないものがある:\n${[...problems].sort().join("\n")}`)
  console.log(`適合: 登録ライブラリ ${registered(data).length}件、配る側の指定 ${specs.size}件、依存 ${seen.size}版`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const command = process.argv[2] ?? "check"
  if (command === "update") await update()
  else if (command === "notices") writeNotices(load())
  else if (command === "remote") await remote()
  else if (command === "check") {
    const { problems, summary } = check()
    console.log(`登録（例外なし）: ライブラリ ${summary.registrations.libraries}件、見本の出典 ${summary.registrations.sampleSources}件、外部部品の出典 ${summary.registrations.externalSources}件`)
    console.log(`配布物が入れる依存（例外なし）: ${summary.distributed}版`)
    console.log(`配布パッケージに入らないルートの依存（参考例、開発、npm run new のアプリ）: ${summary.development.total}版（うち例外 ${summary.development.exceptions}版）`)
    console.log(`登録ライブラリが引き込む依存（配らない）: ${summary.catalog.total}版（うち例外 ${summary.catalog.exceptions}版）`)
    if (problems.length) { console.error(`\n不適合 ${problems.length}件:\n${problems.join("\n")}`); process.exit(1) }
    console.log("ライセンス: 適合")
  } else { console.error("使い方: npm run licenses [-- update|notices|remote]"); process.exit(2) }
}
