import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { FEATURE_LIBRARIES, createIndex, familyView, installed, load, normalize, parseQuery, run, search, searchExternal, tokenize } from "../init/bin/business-ui.mjs"
import { baseOf } from "../init/bin/search-core.mjs"
import { FRESH, HELD, QUALITY } from "./quality.mjs"
import { tempDir } from "./temp.mjs"
import { validate } from "./schema.mjs"

const root = fileURLToPath(new URL("../../..", import.meta.url))
const cli = join(root, "design/packages/init/bin/business-ui.mjs")
const json = (f) => JSON.parse(readFileSync(join(root, "design/packages/init/catalog", f), "utf8"))
const catalog = json("components.json"), oss = json("oss.json"), { parts } = json("parts.json")
const library = new Map(oss.items.map((o) => [o.id, o]))
// このリポジトリには design/ui があるので、外のプロジェクトは local なしで確かめる
const { records } = load()
const ids = (text, options) => search(records, text, options).results.map((r) => r.id)

test("カタログが形式に合い、id と分類と参照先がそろう", () => {
  validate(json("components.schema.json"), catalog)
  const all = catalog.items.map((i) => i.id)
  assert.equal(new Set(all).size, all.length)
  for (const item of catalog.items) {
    assert.ok(Object.hasOwn(catalog.categories, item.category), `${item.id}: ${item.category}`)
    for (const id of item.oss ?? []) assert.ok(library.has(id), `${item.id}: oss.json にない ${id}`)
    if (item.kind === "oss") assert.ok(item.oss?.length, `${item.id} のライブラリがない`)
    // 公式の文書がないのは、手元で作る振る舞いだけ
    if (item.kind === "oss" || item.kind === "package") assert.ok(item.docs.length, `${item.id} の文書がない`)
  }
})

test("parts.json の全部品が、ちょうど1件のカタログに載っている", () => {
  const want = parts.flatMap((p) => p.names.map((n) => `${p.module}#${n}`))
  const got = catalog.items.flatMap((i) => i.parts ?? [])
  assert.deepEqual(want.filter((n) => !got.includes(n)), [], "載っていない")
  assert.deepEqual(got.filter((n) => !want.includes(n)), [], "ない名前")
  assert.deepEqual(got.filter((n, i) => got.indexOf(n) !== i), [], "2回載っている")
})

test("配る部品は、パッケージの例になっている", () => {
  for (const p of parts.filter((p) => p.package)) {
    for (const name of p.names) {
      const item = catalog.items.find((i) => i.parts?.includes(`${p.module}#${name}`))
      assert.equal(item.kind, "package", item.id)
      assert.ok(item.example.join("\n").includes(`"${p.package}"`), `${item.id} が ${p.package} を読み込んでいない`)
    }
  }
})

test("参考と禁止のライブラリは、推奨として出ない", () => {
  for (const o of oss.items.filter((o) => ["reference", "avoid"].includes(o.status))) {
    const using = records.filter((r) => r.kind === "oss" && r.libraries[0].id === o.id)
    assert.ok(using.length, `${o.id} がカタログにない`)
    for (const r of using) assert.ok(["reference", "avoid"].includes(r.status), r.id)
  }
  // 推奨する組み合わせと部品は、参考や禁止のライブラリを候補にしない
  for (const r of records.filter((r) => ["recommended", "conditional"].includes(r.status)))
    for (const l of r.libraries) assert.ok(!["reference", "avoid"].includes(l.status), `${r.id}: ${l.id}`)
  for (const text of ["Excel 表", "グラフ", "アニメーション", "ダッシュボード"])
    for (const r of search(records, text, { limit: 100 }).results) assert.ok(!["reference", "avoid"].includes(r.status), `${text}: ${r.id}`)
})

test("参考と禁止は、件数を知らせ、指定すれば出る", () => {
  assert.ok(search(records, "Excel 表").hidden > 0)
  assert.ok(ids("Excel 表", { all: true, limit: 100 }).includes("excel-grid"))
  assert.ok(ids("表", { status: "reference" }).includes("excel-grid"))
  // design/ui のないプロジェクトでは、配っていない部品は参考になる
  assert.match(run(["show", "excel-grid"], { cwd: tempDir("bui-search-") }), /^【参考】/)
})

test("日本語の文、複数の言葉、表記の揺れで探せる", () => {
  const cases = [
    ["担当者を並べ替えたい", "sortable-list"],
    ["担当者を並べ替える", "sortable-list"],
    ["担当者並び替え", "sortable-list"],
    ["ドラッグで作業の順番を入れ替える", "sortable-list"],
    ["表 並べ替え", "data-table"],
    ["KPI", "kpi-card"],
    ["稼働率を出したい", "operating-rate"],
    ["異常履歴", "anomaly-history"],
    ["停止した設備を大型表示", "andon-screen"],
    ["二重送信", "save-retry"],
    ["担当者を選ぶ", "combobox"],
    ["日付の範囲", "period-picker"],
    ["RangeMeter", "range-meter"],
    ["ｒａｎｇｅ　ｍｅｔｅｒ", "range-meter"],
    ["CSV取り込み", "csv"],
    ["確認ダイアログ", "alert-dialog"],
    ["drag and drop", "sortable-list"],
    ["worker-reorder sortable", "sortable-list"],
  ]
  for (const [text, id] of cases) assert.equal(ids(text)[0], id, `${text}: ${ids(text).join(", ")}`)
  assert.ok(ids("稼働率 停止履歴", { limit: 8 }).includes("operating-rate"))
  assert.ok(ids("稼働率 停止履歴", { limit: 8 }).includes("anomaly-history"))
  assert.deepEqual(ids("xyzzy"), [])
  assert.deepEqual(ids("の を に"), [])
})

test("避ける用途の文では当てない", () => {
  // 「担当者や作業順の並べ替えの主な手段にしない」と書いた部品が、その文のせいで上に来ない
  assert.notEqual(ids("担当者の並べ替え")[0], "motion-reorder")
})

test("複合語の最後の1字だけでは当てない", () => {
  assert.deepEqual(tokenize("予定表の稼働率"), ["予定", "稼働"])
  assert.ok(!ids("表", { limit: 100 }).includes("fullcalendar"))
})

test("配っていない部品は、design/ui があるプロジェクトでだけ推奨する", () => {
  const grid = (local) => load({ local }).records.find((r) => r.id === "excel-grid")
  assert.equal(grid(false).status, "reference")
  assert.equal(grid(true).status, "recommended")
  assert.match(run(["show", "excel-grid"], { cwd: tempDir("bui-search-") }), /^【参考】/)
  assert.match(run(["show", "excel-grid"], { cwd: root }), /手元の部品:\n {2}- design\/ui\/grid\.tsx#Grid/)
})

test("詳細に、用途、避ける用途、ライセンス、導入、文書、例、振る舞いが出る", () => {
  const text = run(["show", "sortable-list", "toast"])
  for (const word of ["用途:", "避ける用途:", "利用条件:", "@dnd-kit/sortable: MIT", "導入:", "@dnd-kit/sortable@^10", "公式の文書:", "実装例:", "KeyboardSensor", "満たす振る舞い:", "同時に1件だけ"]) assert.ok(text.includes(word), word)
  // 置き換えの候補のライセンスは、入らないので混ぜない
  const [record] = JSON.parse(run(["show", "range-meter", "--json"], { cwd: tempDir("bui-search-") }))
  assert.deepEqual(record.licenses.map((l) => l.name), ["business-ui のコードと文書", "tailwindcss", "clsx", "lucide-react", "tailwind-merge"])
  const [local] = JSON.parse(run(["show", "range-meter", "--json"], { cwd: root }))
  assert.deepEqual(local.licenses, [{ name: "business-ui のコードと文書", license: "MIT" }])
})

test("shadcn で写す部品には、監査の直しが要ることを出す", () => {
  const copied = records.filter((r) => r.install?.some((c) => c.startsWith("npx shadcn@")))
  assert.ok(copied.some((r) => r.id === "dialog"))
  for (const r of copied) assert.ok(r.conditions.some((c) => c.includes("監査に不適合")), r.id)
})

test("導入の命令は、すべて版を指定し、oss.json で確かめた版と同じ系列", () => {
  const byPackage = new Map(oss.items.filter((o) => o.package && o.version).map((o) => [o.package, o.version]))
  const series = (v) => (v.startsWith("0.") ? v.split(".").slice(0, 2).join(".") : v.split(".")[0])
  for (const item of catalog.items) {
    for (const command of item.install ?? []) {
      if (command.startsWith("npx shadcn@")) assert.equal(command.match(/shadcn@(\d+)/)[1], series(library.get("shadcn").version), item.id)
      if (!command.startsWith("npm install ")) continue
      for (const spec of command.split(" ").slice(2).filter((w) => !w.startsWith("-"))) {
        const [, name, version] = /^(@?[^@]+)@\^?(\d[\w.-]*)$/.exec(spec) ?? assert.fail(`${item.id}: 版の指定がない ${spec}`)
        assert.ok(byPackage.has(name), `${item.id}: oss.json にない ${name}`)
        assert.equal(series(version), series(byPackage.get(name)), `${item.id}: ${name}`)
      }
    }
  }
})

test("導入で入るものは、すべてライブラリとライセンスに出る", () => {
  for (const o of oss.items) for (const id of o.peers ?? []) assert.ok(library.has(id), `${o.id}: peers の ${id}`)
  for (const [name, ids] of Object.entries(catalog.shadcn)) for (const id of ids) assert.ok(library.has(id), `shadcn ${name}: ${id}`)
  for (const item of catalog.items) {
    const record = records.find((r) => r.id === item.id)
    const { direct, peers, features, copied } = installed(item, { shadcn: catalog.shadcn, libraries: library })
    for (const id of [...direct, ...peers, ...features, ...(copied ? ["shadcn"] : [])]) {
      const o = library.get(id)
      assert.ok(record.libraries.some((l) => l.id === id && l.installs), `${item.id}: libraries に ${id} がない`)
      assert.ok(record.licenses.some((l) => l.name === (o.package ?? o.id) && l.license === o.license), `${item.id}: licenses に ${id} がない`)
    }
    // 2つ目以降のライブラリの守ることと注意も落とさない
    for (const id of direct) for (const text of [...library.get(id).rules, ...library.get(id).caveats]) assert.ok(record.conditions.includes(text), `${item.id}: ${id}「${text}」`)
  }
  const of = (id) => records.find((r) => r.id === id)
  const names = (id) => of(id).licenses.map((l) => l.name)
  for (const name of ["radix-ui", "cn", "class-variance-authority", "lucide-react", "shadcn"]) assert.ok(names("dialog").includes(name), name)
  for (const id of ["alert-dialog", "sheet", "accordion"]) assert.ok(names(id).includes("radix-ui"), id)
  for (const name of ["vis-data", "uuid", "moment"]) assert.ok(names("vis-timeline").includes(name), name)
  assert.ok(names("big-calendar").includes("@types/react-big-calendar"))
  assert.ok(of("big-calendar").install.includes("npm install --save-dev @types/react-big-calendar@^1"))
  // dialog の生成コードは button を読み込むが、shadcn add dialog だけでは入らない
  assert.ok(of("dialog").install.includes("npx shadcn@4 add dialog button"))
  assert.ok(of("class-names").conditions.includes("独自のトークン名を登録する"))
})

test("business-ui の機能で入る第三者のライブラリは、パッケージの依存と同じ", () => {
  const manifest = (name) => JSON.parse(readFileSync(join(root, "design/packages", name, "package.json"), "utf8"))
  const react = [...Object.keys(manifest("business").dependencies), "tailwindcss"].sort()
  for (const feature of ["andon", "charts"]) assert.deepEqual(FEATURE_LIBRARIES[feature].map((id) => library.get(id).package).sort(), react)
  assert.deepEqual(Object.keys(manifest("input").dependencies ?? {}), [])
})

test("実装例が読み込むものは、導入の命令で入る", () => {
  // react と react-dom は、どのアプリにもある。型だけのパッケージは数えない
  const base = ["react", "react-dom"]
  const feature = { "@yumd/business-ui-input": "input", "@yumd/business-ui-react": "charts|andon" }
  for (const item of catalog.items) {
    const install = (item.install ?? []).join("\n")
    for (const [, specifier] of item.example.join("\n").matchAll(/^import (?:[^"]*? from )?"([^"]+)"/gm)) {
      const name = specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/")
      if (base.includes(name)) continue
      if (specifier.startsWith("@/components/ui/")) assert.match(install, new RegExp(`shadcn@\\d+ add .*\\b${specifier.split("/").at(-1)}(?![\\w-])`), `${item.id}: ${specifier}`)
      else if (feature[name]) assert.match(install, new RegExp(`--features (?:${feature[name]})\\b`), `${item.id}: ${specifier}`)
      else assert.ok(new RegExp(`(?<![\\w@/-])${name.replace(/[.]/g, "\\.")}(?![\\w/-])`).test(install), `${item.id}: ${name}`)
    }
  }
})

test("命令の誤りは、終了コード2で知らせる", () => {
  const exec = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" })
  for (const args of [["search"], ["show"], ["show", "nope"], ["search", "表", "--category", "nope"], ["search", "表", "--limit", "0"], ["remove"], ["search", "表", "--nope"]]) {
    const r = exec(...args)
    assert.equal(r.status, 2, `${args.join(" ")}: ${r.stdout}${r.stderr}`)
    assert.match(r.stderr, /^NG {2}/)
  }
  assert.match(exec("show", "data-tabl").stderr, /近いもの:.*data-table/)
  assert.equal(exec("--help").status, 0)
})

test("JSON の出力と絞り込み", () => {
  const r = spawnSync(process.execPath, [cli, "search", "表", "並べ替え", "--category", "table", "--kind", "oss", "--limit", "2", "--json"], { encoding: "utf8" })
  assert.equal(r.status, 0, r.stderr)
  const found = JSON.parse(r.stdout)
  assert.ok(found.results.length && found.results.length <= 2 && found.total >= found.results.length)
  for (const x of found.results) assert.deepEqual([x.category, x.kind], ["table", "oss"])
  const listed = JSON.parse(run(["list", "--category", "andon", "--json"]))
  assert.deepEqual(listed.results.map((x) => x.id), ["andon-screen", "andon-tile", "andon-button"])
})

test("名前とキーワードで探すと、推奨と条件つきの全部品が8件以内に出る", () => {
  const missed = records.filter((r) => ["recommended", "conditional"].includes(r.status))
    .flatMap((r) => [r.name.ja, ...r.keywords].filter((text) => !ids(text).includes(r.id)).map((text) => `${r.id}: ${text}`))
  assert.deepEqual(missed, [])
})

test("長い言葉を2回数えず、辞書にないカタカナ語を切らない", () => {
  assert.deepEqual(tokenize("アンドン"), ["アンドン"])
  assert.deepEqual(tokenize("バナー"), ["バナ"])
  assert.ok(["kpi-card", "range-chart"].includes(ids("生産数")[0]), ids("生産数").join(", "))
  assert.equal(ids("生産数のグラフ")[0], "range-chart")
  for (const r of search(records, "生産数のグラフ", { limit: 3 }).results) assert.ok(r.category === "chart" || r.id === "range-chart", r.id)
  assert.deepEqual(ids("アンドン").sort(), ["andon-button", "andon-screen", "andon-tile"])
  assert.deepEqual(ids("バナー"), ["banner"])
  assert.ok(ids("グラフ").includes("range-chart"), "「棒グラフ」は「グラフ」でも当たる")
})

test("カタカナの語の中の一部では当てない", () => {
  // 「プログレス」と「ダイアログ」の「ログ」、「タブレット」の「タブ」、「キーワード」の「キー」、「エクセル」の「セル」
  assert.deepEqual(ids("プログレス"), ["progress"])
  assert.deepEqual(ids("ログ"), ["virtual-list"])
  assert.deepEqual(ids("ダイアログ"), ["dialog", "alert-dialog"])
  assert.equal(ids("タブレット")[0], "native-select")
  assert.ok(!ids("タブレット").includes("tabs"))
  assert.equal(ids("キーワード")[0], "search-input")
  assert.ok(!ids("キーワード").includes("kbd"))
  // カタカナ1語で探した結果は、どれもその語を持つ
  const own = (r) => normalize([r.name.ja, ...r.keywords, r.use, r.categoryName].join("\n"))
  // 「アニメーション」のような見た目の言葉は、語ではなく条件として探す
  const words = records.flatMap((r) => [r.name.ja, ...r.keywords]).filter((w) => /^[ァ-ヺー]+$/.test(w) && tokenize(w).join() === normalize(w) && !parseQuery(w).groups.length)
  assert.ok(words.length > 50)
  for (const w of words) for (const r of search(records, w, { all: true, limit: 200 }).results) assert.ok(own(r).includes(normalize(w)), `${w}: ${r.id}`)
})

test("言葉そのものを持つ部品を、1字短い語だけの部品より先に出す", () => {
  const before = (text, first, second) => {
    const found = ids(text)
    assert.ok(found.includes(first) && found.indexOf(first) < (found.indexOf(second) + 1 || Infinity), `${text}: ${found.join(", ")}`)
  }
  before("生産数", "range-chart", "date-field")
  assert.deepEqual(ids("生産数").slice(0, 2).sort(), ["kpi-card", "range-chart"])
  assert.equal(ids("現在値")[0], "range-meter")
  assert.equal(ids("構成比")[0], "radial-chart")
  before("稼働日", "calendar", "operating-rate")
  before("配置図", "canvas-layout", "dashboard-grid")
  before("工程図", "flow-diagram", "steps")
  before("工程表", "vis-timeline", "steps")
})

test("分類、種類、状態で絞ってから、点の低いものを除く", () => {
  assert.ok(ids("異常履歴", { category: "chart" }).includes("signal-chart"))
  assert.ok(ids("担当者の並び替え", { kind: "recipe" }).includes("row-reorder-animation"))
  const external = tempDir("bui-search-")
  const listed = JSON.parse(run(["list", "--json"], { cwd: external }))
  const hidden = records.filter((r) => ["reference", "avoid"].includes(r.status)).length
  assert.ok(hidden > 0)
  assert.equal(listed.hidden, hidden)
  assert.equal(listed.total + listed.hidden, records.length)
  assert.match(run(["list"], { cwd: external }), new RegExp(`参考と禁止の${hidden}件は出していない`))
})

test("design/ui のないプロジェクトには、手元の部品の場所を出さない", () => {
  const external = tempDir("bui-search-")
  const shown = JSON.parse(run(["show", ...records.map((r) => r.id), "--json"], { cwd: external }))
  for (const r of shown) {
    assert.ok(!("parts" in r), r.id)
    for (const d of r.docs) assert.doesNotMatch(d, /^design\//, r.id)
  }
})

const localRecords = load({ local: true, cwd: root }).records
// 手元の部品を指すか、shadcn add の代わりの導入に替えた項目
const replaced = localRecords.filter((r) => r.parts || catalog.items.find((i) => i.id === r.id).install?.some((c) => c.startsWith("npx shadcn@")))

test("design/ui のあるプロジェクトには、そこで実行できる導入と読み込みだけを出す", () => {
  assert.ok(replaced.length > 80)
  for (const r of localRecords) {
    const text = [...r.example, ...(r.install ?? []), ...r.docs].join("\n")
    assert.doesNotMatch(text, /business-ui-init|shadcn@|@yumd\/business-ui-|node_modules|["']@\//, r.id)
    for (const command of r.install ?? []) assert.match(command, /^npm install /, r.id)
    for (const path of [...r.docs.filter((d) => d.startsWith("design/")), ...(r.parts ?? []).map((p) => p.split("#")[0])]) assert.ok(existsSync(join(root, path)), `${r.id}: ${path}`)
  }
})

test("design/ui のあるプロジェクトに出す実装例が、型検査を通る", () => {
  // tsconfig の include の外で、node_modules が解決できる場所に置く
  const cache = join(root, "node_modules/.cache")
  mkdirSync(cache, { recursive: true })
  const folder = mkdtempSync(join(cache, "bui-examples-"))
  try {
    for (const r of replaced) writeFileSync(join(folder, `${r.id}.tsx`), `${r.example.join("\n")}\n`)
    writeFileSync(join(folder, "tsconfig.json"), JSON.stringify({ extends: relative(folder, join(root, "tsconfig.json")), include: ["*.tsx", relative(folder, join(root, "design/ui"))] }))
    const tsc = spawnSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", folder], { encoding: "utf8" })
    assert.equal(tsc.status, 0, tsc.stdout + tsc.stderr)
  } finally { rmSync(folder, { recursive: true, force: true }) }
})

test("未公開の名前を、レジストリから実行する書き方で案内しない", () => {
  const files = (folder) => readdirSync(folder, { withFileTypes: true }).flatMap((e) => (["node_modules", "dist", "tests"].includes(e.name) ? [] : e.isDirectory() ? files(join(folder, e.name)) : /\.(md|mjs|json)$/.test(e.name) ? [join(folder, e.name)] : []))
  const targets = [...files(join(root, "design/packages")), ...files(join(root, "design/starter")), join(root, "README.md"), join(root, "AGENTS.md")]
  const found = targets.flatMap((f) => readFileSync(f, "utf8").split("\n").flatMap((line, n) => (/\bnpx\s+(?!--no-install\s)(?:-\S+\s+)*(?:business-ui|@yumd\/business-ui-)/.test(line) && !/使わない|おそれ/.test(line) ? [`${relative(root, f)}:${n + 1}  ${line.trim()}`] : [])))
  assert.deepEqual(found, [])
})

test("基本の部品を補う個別の部品は、同じくらい当たるなら基本の部品の後に出る", () => {
  const found = ids("グラフ", { limit: 10 })
  const supplement = new Set(catalog.items.filter((i) => i.supplement).map((i) => i.id))
  const first = found.findIndex((id) => supplement.has(id))
  assert.ok(first > 0, found.join(" "))
  assert.ok(found.indexOf("range-chart") < first, found.join(" "))
  // 名指しされた補う部品は、上に出る
  assert.ok(ids("円グラフ").includes("recharts-pie-chart"))
  assert.ok(ids("散布図", { limit: 2 }).includes("recharts-scatter-chart"))
})

test("参考も含む全部品が、日英の名前とキーワードで --all の結果に出る", () => {
  const { records, externals } = load()
  const all = { all: true, withEffects: true, limit: 1000 }
  const missed = [[records, (text) => search(records, text, all)], [externals, (text) => searchExternal(externals, records, text, all)]].flatMap(([list, find]) =>
    list.flatMap((r) => [r.name.ja, r.name.en, ...r.keywords]
      // 「アニメーション」のような見た目の条件の言葉は、名前ではなく条件として読む
      .filter((text) => !parseQuery(text).groups.length && !find(text).results.some((x) => x.id === r.id))
      .map((text) => `${r.id}: ${text}`)))
  assert.deepEqual(missed, [])
})

test("参考の足した部品は、基本の部品が強く当たっても脱落せず、件数も知らせる", () => {
  for (const text of ["日付", "ツールチップ"]) {
    assert.ok(search(records, text, { all: true, limit: 100 }).results.some((r) => r.status === "reference"), text)
    assert.ok(search(records, text).hidden > 0, text)
  }
})

test("ライブラリや提供元を併記すると、その部品が先に出る", () => {
  const first = (text) => ids(text, { all: true })[0]
  assert.equal(first("端末の選択欄（Mantine）"), "mantine-native-select")
  assert.equal(first("Mantine ボタン"), "mantine-button")
  assert.equal(first("React Aria テーブル"), "aria-table")
  assert.equal(first("shadcn チャート"), "chart")
  assert.equal(first("shadcn/ui チャート"), "chart")
  for (const text of ["Tremor", "Tremor Raw"]) assert.equal(first(text), "tremor-raw", text)
  // 部品集そのものの項目も、提供元の名前で探せる
  assert.equal(ids("Motion-Primitives", { all: true, withEffects: true })[0], "motion-primitives")
  const { records, externals } = load()
  assert.ok(searchExternal(externals, records, "Tremor Raw").results.every((r) => r.sourceId === "tremor"))
})

test("部品を足しても、追加前の部品の点と順位は変わらない", () => {
  const { records, externals } = load()
  const texts = [...QUALITY, ...HELD, ...FRESH].map(([text]) => text).concat("円形の進捗", "表の列を固定", "グラフ", "日付")
  for (const list of [records, externals]) {
    const whole = createIndex(list), base = createIndex(baseOf(list))
    for (const text of texts) assert.deepEqual(whole(text).filter((h) => !h.extra), base(text), text)
  }
  // 足す部品が新しい複合語を持ち込んでも、追加前の部品の点は同じ
  const model = externals.find((r) => r.id === "tremor-progress-circle")
  const added = Object.defineProperties({ ...model, id: "tremor-added", keywords: ["円の進み具合"] }, { supplement: { value: true }, symbols: { value: [] } })
  const before = createIndex(baseOf(externals))("円の進み具合"), after = createIndex([...externals, added])("円の進み具合")
  assert.ok(before.length && after.some((h) => h.id === added.id))
  assert.deepEqual(after.filter((h) => !h.extra), before)
})

test("family は、参考の足した業務部品を --all のときだけ並べる", () => {
  const catalog = load()
  const without = familyView(catalog, "button"), all = familyView(catalog, "button", { all: true })
  assert.ok(without.referenceHidden > 0 && !without.members.some((r) => r.id === "mantine-button"))
  assert.ok(all.referenceHidden === 0 && all.members.some((r) => r.id === "mantine-button"))
  assert.ok(familyView(catalog, "chart").members.some((r) => r.kind === "external" && r.sourceId === "tremor"))
})

test("どの言葉でも、既定の結果は --all に含まれ、hidden は --all で増える件数と同じ", () => {
  const { externals } = load()
  const words = new Set([...[...records, ...externals].flatMap((r) => [r.name.ja, r.name.en, ...r.keywords]), ...[...QUALITY, ...HELD, ...FRESH].map(([text]) => text)])
  const every = { limit: 1e4, alternateLimit: 1e4 }
  const bad = []
  for (const effects of [false, true]) for (const text of words) {
    const usual = search(records, text, { ...every, effects }), full = search(records, text, { ...every, effects, all: true })
    const list = (found) => [...found.results, ...found.alternates].map((r) => r.id)
    const all = new Set(list(full))
    if (list(usual).some((id) => !all.has(id)) || usual.hidden !== list(full).length - list(usual).length) bad.push(text)
  }
  assert.deepEqual(bad, [])
  // 状態で絞った結果も、--all に含まれる
  for (const [text] of [...QUALITY, ...HELD, ...FRESH]) {
    const all = new Set(ids(text, { ...every, all: true }))
    for (const status of ["recommended", "conditional", "reference", "avoid"]) assert.deepEqual(ids(text, { ...every, status }).filter((id) => !all.has(id)), [], `${text} ${status}`)
  }
})

test("足した部品は、1語がかすっただけでは出ない", () => {
  for (const all of [false, true]) {
    const found = (text) => ids(text, { all, limit: 100, alternateLimit: 100 })
    for (const id of ["input-otp", "recharts-scatter-chart"]) assert.ok(!found("確認ダイアログ").includes(id), id)
    assert.ok(!found("担当者を並べ替えたい").includes("avatar"))
    for (const [text, id] of [["散布図", "recharts-scatter-chart"], ["表の列を固定", "table-column-pinning"], ["行をグループ化", "table-grouping"], ["色を選択", "aria-color-picker"]]) assert.ok(found(text).includes(id), `${text}: ${id}`)
  }
})

test("同じ名前やキーワードの部品は、追加前の部品を先に出す", () => {
  const { records, externals } = load()
  for (const [text, before, after] of [
    ["Progressive Blur", "magicui-progressive-blur", "motionprimitives-progressive-blur"],
    ["Dialog", "affectui-dialog", "motionprimitives-dialog"],
    ["チェックボックス", "affectui-checkbox", "tremor-checkbox"],
    ["区切り線", "affectui-separator", "tremor-divider"],
    ["状態の札", "affectui-badge", "tremor-badge"],
    ["複数行の入力欄", "affectui-text-area", "tremor-textarea"],
    ["独自のカーソル", "magicui-pointer", "motionprimitives-cursor"],
    ["流れ続ける帯", "magicui-marquee", "motionprimitives-infinite-slider"],
  ]) {
    const found = searchExternal(externals, records, text, { withEffects: true, limit: 100, alternateLimit: 100 }).results.map((r) => r.id)
    assert.equal(found[0], before, text)
    assert.ok(found.includes(after), `${text}: ${after}`)
  }
  // id をそのまま指定したときは、その部品が先頭
  assert.equal(searchExternal(externals, records, "tremor-checkbox").results[0].id, "tremor-checkbox")
})
