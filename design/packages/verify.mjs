// 配布パッケージを npm pack し、リポジトリの外の空のプロジェクトへ入れて確かめる。ネットワーク（npm の依存）と Chrome か Edge が要る
// 使い方: npm run verify:packages        確認に使ったフォルダを残すときは KEEP=1
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { generateKeyPairSync } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { basename, dirname, extname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { checkClasses } from "./audit/src/classes.mjs"
import { launch } from "./audit/src/launch.mjs"
import { check as checkLicenses, installedProblems } from "./licenses.mjs"
import { entries } from "./business/build.mjs"
import { answer } from "./tests/review-answer.mjs"
import { checkPreview, checkSaved } from "./preview-check.mjs"
import { npm as runNpm, npmAsync } from "./npm.mjs"
import { pack, PACKAGES } from "./pack.mjs"

const root = fileURLToPath(new URL("../..", import.meta.url))
// 空白のある場所でも、pack と導入が動くことを確かめる
const work = mkdtempSync(join(tmpdir(), "bui verify-"))
const dir = (name) => { const d = join(work, name); mkdirSync(d, { recursive: true }); return d }
const step = (s) => console.log(`\n== ${s}`)
const windows = process.platform === "win32"
const npm = (cwd, ...args) => runNpm(cwd, [...args, "--no-audit", "--no-fund"], ["ignore", "ignore", "inherit"])
// Windows の tar は "C:" を別の機械とみなすことがあるので、場所を移してファイル名だけを渡す
const tar = (file, ...args) => execFileSync("tar", [args[0], basename(file), ...args.slice(1)], { cwd: dirname(file), encoding: "utf8" })
/** 子プロセスを待つ。この中で立てたサーバーを子が読むため、同期では実行しない */
const run = (cwd, file, ...args) => new Promise((done) => {
  const child = spawn(process.execPath, [file, ...args], { cwd })
  let out = ""
  child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d))
  child.on("close", (status) => done({ status, out }))
})
const ok = async (cwd, file, ...args) => { const r = await run(cwd, file, ...args); assert.equal(r.status, 0, `${file} ${args.join(" ")}\n${r.out}`); return r.out }
const bin = (cwd, pkg, file) => join(cwd, "node_modules", pkg, file)

step("登録と依存のライセンス")
assert.deepEqual(checkLicenses().problems, [])

step("pack")
const out = dir("tarballs"), tarballs = pack(out)
const releaseVersion = JSON.parse(readFileSync(join(root, "design/packages/init/package.json"), "utf8")).version
const releases = new Map(PACKAGES.map((folder) => {
  const name = `business-ui-${folder === "business" ? "react" : folder}`
  return [`yumd-${name}-${releaseVersion}.tgz`, { name: `@yumd/${name}`, folder }]
}))
assert.deepEqual(tarballs.map((file) => basename(file)).sort(), [...releases.keys()].sort())
for (const file of tarballs) {
  const { name, folder } = releases.get(basename(file))
  const list = tar(file, "-tzf").split(/\r?\n/).filter(Boolean)
  for (const name of ["LICENSE", "README.md", "THIRD_PARTY_NOTICES.md"]) assert.ok(list.includes(`package/${name}`), `${file} に ${name} がない`)
  console.log(`  ${basename(file)}  ${list.length}ファイル`)
  // 配布物は自分のコードと文書だけ。第三者のコード、フォント、画像を同梱しない
  assert.deepEqual(list.filter((f) => /(^|\/)node_modules\/|\.(woff2?|ttf|otf|png|jpe?g|gif|webp|mp4|webm|tgz)$/i.test(f)), [], `${file} に同梱してはいけないファイルがある`)
  const manifest = JSON.parse(tar(file, "-xOzf", "package/package.json"))
  assert.equal(manifest.name, name, file)
  assert.equal(manifest.license, "MIT", file)
  assert.equal(tar(file, "-xOzf", "package/LICENSE"), readFileSync(join(root, "LICENSE"), "utf8"), file)
  assert.equal(manifest.version, releaseVersion, file)
  assert.ok(!manifest.private, file)
  assert.equal(manifest.publishConfig?.access, "public", file)
  assert.ok(!manifest.bundleDependencies && !manifest.bundledDependencies, `${file} が依存を同梱している`)
  // 第三者表示は、記録から作ったものがそのまま入る
  assert.equal(tar(file, "-xOzf", "package/THIRD_PARTY_NOTICES.md"), readFileSync(join(root, "design/packages", folder, "THIRD_PARTY_NOTICES.md"), "utf8"), `${file} の第三者表示が違う`)
  if (folder !== "business") continue
  // 業務部品の配布物に、汎用の部品とそのライブラリが入っていないこと
  const code = list.filter((f) => f.endsWith(".js")).map((f) => tar(file, "-xOzf", f)).join("\n")
  assert.doesNotMatch(code, /radix|class-variance-authority|number-flow|design\/ui\/(?:button|tooltip|grid|input|dialog)\.tsx/)
}

step("init を、空のフォルダから使う")
const tool = dir("tool"), app = dir("新しい アプリ")
writeFileSync(join(tool, "package.json"), '{ "private": true }\n')
npm(tool, "install", join(out, `yumd-business-ui-init-${releaseVersion}.tgz`))
const init = bin(tool, "@yumd/business-ui-init", "bin/init.mjs")
const features = "audit,tokens,fonts,andon,charts,input,guide"
assert.ok(existsSync(join(tool, "node_modules/.bin", windows ? "business-ui-init.cmd" : "business-ui-init")))
await ok(work, init, app, "--features", features, "--from", out)
assert.match(await ok(work, init, app, "--features", features, "--from", out), /書いた: なし/)
npm(app, "install")

step("init が足した依存のライセンス（この後で足す確認用の道具は含めない）")
const licenses = installedProblems(app)
assert.deepEqual(licenses.problems, [])
// 開発の依存と、引き込まれる依存まで調べていること
for (const name of ["@yumd/business-ui-init", "@yumd/business-ui-audit", "minisearch", "playwright-core", "tailwindcss", "@fontsource-variable/geist", "@fontsource-variable/geist-mono", "@fontsource-variable/noto-sans-jp", "@types/react", "@types/react-dom", "csstype", "scheduler"]) assert.ok(licenses.checked.some((id) => id.startsWith(`${name}@`)), `${name} を調べていない`)
console.log(`  ${licenses.checked.length}件: 適合`)

step("足したパッケージを、型検査してビルドする")
// ビルドの構成はアプリが決める。ここでは Vite と React を使う
const own = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
npm(app, "install", "--save-dev", ...["typescript", "vite", "@vitejs/plugin-react", "@tailwindcss/vite"].map((n) => `${n}@${own.devDependencies[n]}`), `radix-ui@${own.dependencies["radix-ui"]}`)
mkdirSync(join(app, "src"), { recursive: true })
writeFileSync(join(app, "vite.config.mjs"), 'import tailwindcss from "@tailwindcss/vite"\nimport react from "@vitejs/plugin-react"\nexport default { base: "./", plugins: [react(), tailwindcss()], build: { target: "es2023" } }\n')
writeFileSync(join(app, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "es2023", lib: ["es2023", "dom", "dom.iterable"], module: "esnext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, noEmit: true, types: ["vite/client"] }, include: ["src"] }))
writeFileSync(join(app, "index.html"), '<!doctype html><html lang="ja"><head><meta charset="UTF-8"><title>確認</title><link rel="icon" href="data:,"></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>\n')
writeFileSync(join(app, "src/main.tsx"), `import "../business-ui.css"
import type { KeyboardEvent as ReactKeyboardEvent } from "react"
import { useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { Dialog } from "radix-ui"
import { isComposing, parseDate } from "@yumd/business-ui-input"
import { AndonScreen, AndonTile } from "@yumd/business-ui-react/andon"
import { RangeChart } from "@yumd/business-ui-react/range-chart"
import { RangeMeter } from "@yumd/business-ui-react/range-meter"
import { SignalChart } from "@yumd/business-ui-react/signal-chart"
import { Timeline, useTimeView } from "@yumd/business-ui-react/timeline"

const now = new Date(2027, 0, 22, 10).getTime(), hour = 3_600_000

function Charts() {
  const view = useTimeView({ clock: now, start: now - 24 * hour, initial: 8 * hour, min: hour })
  return (
    <main className="flex flex-col gap-4 bg-surface p-6">
      <h1 className="text-heading font-bold">圧入ユニット</h1>
      <p>次の点検 {parseDate("2027-3-5")}</p>
      <Timeline view={view} home={8 * hour} left={120} right={80} width={640} cursor={null} onCursor={() => {}}>
        <div className="h-row">圧入1</div>
      </Timeline>
      <SignalChart name="加圧力" from={now - hour} to={now} width={640} sample={(t) => 10 + Math.sin(t / 200000)} low={9} high={10.8} labels={80} />
      <div className="w-pane"><RangeMeter label="温度" value={42} low={20} high={60} unit="度" /></div>
      <RangeChart label="月ごとの生産数" targetName="計画" data={[{ label: "1月", actual: 120, target: 100 }, { label: "2月", actual: 90, target: 110 }]} range={[1, 1]} onRange={() => {}} onHover={() => {}} />
    </main>
  )
}

function Andon() {
  return (
    <AndonScreen title="設備アンドン" back="">
      <div className="grid h-full grid-cols-2 gap-2">
        <AndonTile kind="stop" name="圧入1" word="停止" minutes={12} waiting />
        <AndonTile kind="run" name="圧入2" word="運転" />
      </div>
    </AndonScreen>
  )
}

// React と DOM のどちらのキーイベントも渡せる
export const composing = (a: ReactKeyboardEvent<HTMLInputElement>, b: KeyboardEvent) => isComposing(a) || isComposing(b)

/** 利用する側のダイアログ。開いている間、時間軸のショートカットが動かないことを確かめる */
function Dialogs() {
  const native = useRef<HTMLDialogElement>(null)
  const [own, setOwn] = useState(false)
  return (
    <>
      <Charts />
      <button onClick={() => native.current!.showModal()}>標準の窓</button>
      <dialog ref={native}><button onClick={() => native.current!.close()}>標準を閉じる</button></dialog>
      <Dialog.Root>
        <Dialog.Trigger>Radixの窓</Dialog.Trigger>
        <Dialog.Portal><Dialog.Content aria-describedby={undefined}><Dialog.Title>詳細</Dialog.Title><Dialog.Close>Radixを閉じる</Dialog.Close></Dialog.Content></Dialog.Portal>
      </Dialog.Root>
      <button onClick={() => setOwn((v) => !v)}>自作の窓</button>
      {own && <div aria-modal="true">自作の窓の中</div>}
      <div aria-modal="true" hidden>閉じて残っている窓</div>
      <dialog open><button>常設の中</button></dialog>
    </>
  )
}

const screens: Record<string, () => React.ReactNode> = { "#andon": Andon, "#dialog": Dialogs }
const Screen = screens[location.hash] ?? Charts
createRoot(document.getElementById("root")!).render(<Screen />)
`)
await ok(app, bin(app, "typescript", "bin/tsc"), "-p", "tsconfig.json")
await ok(app, bin(app, "vite", "bin/vite.js"), "build")
const css = readdirSync(join(app, "dist/assets")).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(app, "dist/assets", f), "utf8")).join("")
for (const name of [".bg-andon-stop", ".h-touch", ".z-sticky", ".fill-selected", ".press", ".morph"]) assert.ok(css.includes(name), `ビルドしたCSSに ${name} がない`)
// 部品に書いたクラスが、利用する側のCSSにすべて生成されること
const sources = [...Object.values(entries).filter((f) => f.endsWith(".tsx")).map((f) => join(root, "design/ui", f)), join(root, "design/packages/business/src/control.tsx")]
const missing = []
checkClasses({ files: sources.map((path) => ({ path, name: path })), cssDir: join(app, "dist/assets"), fail: (where, message) => missing.push(`${where}  ${message}`) })
assert.deepEqual(missing, [])
assert.doesNotMatch(css, /data-preview/)
// Tailwind の hover: は、指せる機器だけで効く
assert.match(css, /@media \(hover: ?hover\)/)

// フォントは npm から入れたものがビルドに入り、読み込みの @import は残らない
for (const family of ["Geist Variable", "Geist Mono Variable", "Noto Sans JP Variable"]) assert.match(css, new RegExp(`@font-face ?\\{[^}]*font-family: ?["']?${family}["']?;[^}]*font-weight: ?100 900`), family)
assert.ok(readdirSync(join(app, "dist/assets")).some((f) => /^noto-sans-jp-.*\.woff2$/.test(f)))
assert.doesNotMatch(css, /@import/)

step("入れた先で、AGENTS.md に書いた命令のまま部品を探す")
const commands = readFileSync(join(app, "AGENTS.md"), "utf8").split("\n").filter((l) => l.startsWith("npm run -s business-ui -- "))
assert.deepEqual(commands.map((c) => c.split(" ")[5]), ["search", "show", "design"])
const search = (...args) => runNpm(app, ["run", "-s", "business-ui", "--", ...args], ["ignore", "pipe", "inherit"]).toString()
for (const [text, id] of [["担当者を並べ替える", "sortable-list"], ["稼働率", "operating-rate"], ["異常履歴", "anomaly-history"], ["表 並べ替え", "data-table"], ["KPI", "kpi-card"]]) {
  const { results } = JSON.parse(search("search", text, "--json"))
  assert.equal(results[0].id, id, text)
  assert.ok(results.every((r) => r.status === "recommended" || r.status === "conditional"), text)
}
assert.match(search("show", "sortable-list"), /@dnd-kit\/sortable: MIT[\s\S]*実装例:/)
// 見た目の言葉は、入れた先でも、推奨とは別の参考の枠に出る
const looks = JSON.parse(search("search", "ガラス", "--json"))
assert.ok(looks.references.length && looks.references.every((r) => r.status === "reference"))
assert.match(search("show", looks.references[0].id), /^【参考】[\s\S]*npx shadcn@4 add /)
// 配っていない部品は、入れた先では推奨しない
assert.match(search("show", "excel-grid"), /^【参考】/)
// 検索は開発の依存だけに入る
assert.ok(!existsSync(join(app, "node_modules/design")))
const production = JSON.parse(runNpm(app, ["ls", "--omit=dev", "--all", "--json"], ["ignore", "pipe", "inherit"]).toString())
assert.doesNotMatch(JSON.stringify(production), /minisearch|@yumd\/business-ui-init/)
// 配る部品の実装例は、入れたパッケージだけで型検査が通る
const { items } = JSON.parse(readFileSync(join(app, "node_modules/@yumd/business-ui-init/catalog/components.json"), "utf8"))
mkdirSync(join(app, "src/examples"))
for (const item of items.filter((i) => i.kind === "package")) writeFileSync(join(app, `src/examples/${item.id}.tsx`), `${item.example.join("\n")}\n`)
await ok(app, bin(app, "typescript", "bin/tsc"), "-p", "tsconfig.json")
rmSync(join(app, "src/examples"), { recursive: true })

step("入れた先で、案をブラウザで比べ、選択を保存して使い回す。CLIは通信しない")
// 接続と名前解決を失敗にした Node で、入れた命令をそのまま動かす
const guard = join(work, "no-network.mjs")
writeFileSync(guard, 'import dns from "node:dns"\nimport net from "node:net"\nconst deny = () => { throw new Error("通信した") }\nnet.Socket.prototype.connect = deny\ndns.lookup = deny\nglobalThis.fetch = deny\n')
const offline = (...args) => ok(app, "--import", pathToFileURL(guard).href, bin(app, "@yumd/business-ui-init", "bin/business-ui.mjs"), ...args)
const choices = () => JSON.parse(readFileSync(join(app, "business-ui.choices.json"), "utf8"))
assert.deepEqual(choices(), { version: 1, mode: "smart", animation: "standard", choices: {} })
const batch = JSON.parse(await offline("batch", "稼働率", "異常履歴"))
assert.deepEqual(batch.results.map((r) => r.results[0].id), ["operating-rate", "anomaly-history"])
writeFileSync(join(app, "search-api.mjs"), 'import { createSearcher } from "@yumd/business-ui-init/search"\nprocess.stdout.write(createSearcher().search({ query: "稼働率" }).results[0].id)\n')
assert.equal(await ok(app, "search-api.mjs"), "operating-rate")
rmSync(join(app, "search-api.mjs"))
// デザイン仕様も、通信せずに引ける
assert.match(await offline("design"), /# デザイン仕様[\s\S]*business-ui\/DESIGN_SPEC\.md[\s\S]*wisteria/)
assert.match(await offline("design", "fonts"), /@fontsource-variable\/noto-sans-jp[\s\S]*OFL-1\.1/)
assert.equal(JSON.parse(await offline("design", "colors", "--color", "violet", "--json")).tokens.length, 13)
const installedSpec = (pkg, path) => readFileSync(join(app, "node_modules/@yumd", pkg, path), "utf8")
assert.equal(installedSpec("business-ui-init", "catalog/design-spec.json"), installedSpec("business-ui-tokens", "dist/design-spec.json"))
assert.equal(readFileSync(join(app, "business-ui/DESIGN_SPEC.md"), "utf8"), installedSpec("business-ui-init", "guide/DESIGN_SPEC.md"))
writeFileSync(join(app, "spec.mjs"), 'import { createRequire } from "node:module"\nconst require = createRequire(import.meta.url)\nprocess.stdout.write([require("@yumd/business-ui-tokens/design-spec.json"), require("@yumd/business-ui-init/design-spec.json")].map((s) => s.colors.appColors.length).join())\n')
assert.equal(await ok(app, "spec.mjs"), "6,6")
rmSync(join(app, "spec.mjs"))
assert.match(await offline("preview", "--text"), /confirm-delete: /)
assert.match(await offline("preview"), /作った: /)
const preview = join(app, "business-ui-preview.html")
const operated = await checkPreview(preview)
assert.equal(operated.demos.length, 24)
writeFileSync(join(app, "selection.json"), JSON.stringify(operated.selection))
assert.match(await offline("select", "--from", "selection.json", "--by", "user"), /保存した: confirm-delete=hold/)
assert.match(await offline("select", "--from", "selection.json", "--by", "user"), /変更なし: confirm-delete=hold/)
assert.equal(Object.keys(choices().choices).length, 8)
assert.match(await offline("decide", "confirm-delete", "--json"), /"hold"/)
await offline("preview", "confirm-delete")
assert.match(readFileSync(preview, "utf8"), /保存済みの選択/)
for (const file of ["business-ui-preview.html", "selection.json"]) rmSync(join(app, file))
// 保存済みの選択は、開いただけや、ほかの案を選んだだけでは変わらない。入れた命令で、画面の命令をそのまま実行する
const kept = dir("kept")
await checkSaved({ dir: kept, cli: (...args) => ok(kept, "--import", pathToFileURL(guard).href, bin(app, "@yumd/business-ui-init", "bin/business-ui.mjs"), ...args) })
// 入れた先でも、主な作業に向く候補を探せる
const showcase = JSON.parse(await offline("search", "--intent", "showcase", "--json"))
assert.equal(showcase.intent.id, "showcase")
assert.equal(showcase.effects.mode, "all")
const [firstImpression, experience] = showcase.showcase
assert.equal(firstImpression.role, "first-impression")
assert.equal(experience.role, "experience")
assert.ok(firstImpression.references.some((r) => r.id === "magicui-dotted-map"))
assert.ok(firstImpression.references.every((r) => r.tier === "expressive" && r.status === "reference"))
assert.ok(experience.references.some((r) => r.id === "magicui-hero-video-dialog" && r.tier === "enhanced" && r.status === "reference"))
const branded = JSON.parse(await offline("search", "Magic UI の洗練された製品紹介ページ", "--intent", "showcase", "--json"))
assert.ok(branded.references.length && branded.references.every((r) => r.fitsIntent && r.sourceId === "magic-ui"))
assert.ok(branded.facets.some((f) => f.values.includes("refined")))
const quotes = JSON.parse(await offline("search", "利用者の声", "--intent", "showcase", "--focus", "experience", "--json"))
assert.deepEqual(quotes.references.map((r) => r.id).sort(), ["magicui-client-tweet-card", "magicui-tweet-card"])
assert.equal(JSON.parse(await offline("search", "NumberFlow", "--json")).results[0].tier, "enhanced")
const effects = JSON.parse(await offline("list", "--source", "magic-ui", "--effects", "--json"))
assert.ok(effects.references.length && effects.references.every((r) => r.tier === "expressive"))
assert.equal(effects.hidden, 0)
assert.equal(JSON.parse(await offline("list", "--source", "magic-ui", "--with-effects", "--json")).referenceTotal, 80)
assert.match(await offline("preview", "magicui-dotted-map", "--text"), /magicui-dotted-map/)
assert.equal(Object.keys(choices().choices).length, 8)
assert.ok(JSON.parse(await offline("search", "ボタン", "--intent", "input", "--json")).results[0].fitsIntent)
assert.ok(existsSync(join(app, "node_modules/@yumd/business-ui-init/catalog/intents.json")))
// 単発と一括は、全件への指定と各件の指定を重ねても同じ結果になる
const one = JSON.parse(await offline("search", "ボタン", "--motion", "smooth", "--expression", "glass", "--json"))
writeFileSync(join(app, "requests.json"), JSON.stringify([{ query: "ボタン", facets: { expression: ["glass"] } }]))
const [{ request: _, ...many }] = JSON.parse(await offline("batch", "requests.json", "--motion", "smooth")).results
assert.deepEqual(many, one)
rmSync(join(app, "requests.json"))

step("足した監査で調べる")
const audit = bin(app, "@yumd/business-ui-audit", "bin/audit.mjs")
console.log((await ok(app, audit, "code")).trim())
writeFileSync(join(app, "src/bad.tsx"), 'export const Bad = () => <div className="p-5">可視化</div>\n')
const bad = await run(app, audit, "code")
assert.equal(bad.status, 1, bad.out)
assert.match(bad.out, /src\/bad\.tsx:1 {2}7段階にない余白/)
assert.match(bad.out, /空虚な語/)
rmSync(join(app, "src/bad.tsx"))
await ok(app, audit, "contrast", "node_modules/@yumd/business-ui-tokens/dist/tokens.css")
await ok(app, audit, "self-test")

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" }
const live = '<!doctype html><html lang="ja"><head><meta charset="UTF-8"><title>中継</title><link rel="icon" href="data:,"></head><body><main><h1>中継</h1></main><script>new EventSource("/events"); setInterval(() => fetch("/ping"), 200)</script></body></html>'
const server = createServer((req, res) => {
  // 通信が止まらない画面。SSE はつないだままにする
  if (req.url === "/events") { res.writeHead(200, { "content-type": "text/event-stream" }).write("data: 1\n\n"); return }
  if (req.url === "/ping") { res.writeHead(204).end(); return }
  if (req.url === "/live") { res.writeHead(200, { "content-type": types[".html"] }).end(live); return }
  const path = new URL(req.url, "http://x").pathname, file = join(app, "dist", path === "/" ? "index.html" : path)
  if (!existsSync(file)) { res.writeHead(404).end(); return }
  res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file))
})
await new Promise((done) => server.listen(0, "127.0.0.1", done))
const url = `http://127.0.0.1:${server.address().port}/`
console.log((await ok(app, audit, "screen", url, `${url}#andon`)).trim())
console.log((await ok(app, audit, "screen", `${url}live`)).trim())
// data: の画面は記憶の場所がない。開いた状態の指定があっても調べられる
const memo = `data:text/html;charset=utf-8,${encodeURIComponent('<!doctype html><html lang="ja"><title>控え</title><main><h1>控え</h1><button>見る</button></main></html>')}`
writeFileSync(join(app, "memo.config.mjs"), `export default { screen: { pages: [{ id: "memo", url: ${JSON.stringify(memo)} }], states: { memo: { "押した後": (page) => page.getByRole("button").click() } } } }\n`)
console.log((await ok(app, audit, "screen", "--config", "memo.config.mjs")).trim())

step("描画と操作を確かめる")
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const errors = []
page.on("pageerror", (e) => errors.push(e.message))
await page.goto(url); await page.getByRole("heading", { name: "圧入ユニット" }).waitFor()
assert.ok(await page.getByText("次の点検 2027/03/05").isVisible())
await page.screenshot({ path: join(work, "charts.png") })
await page.goto(`${url}#andon`); await page.reload()
const tile = page.getByRole("region", { name: "圧入1" })
await tile.waitFor()
// 背景が、停止の色のトークンと同じになる（ビルドで色の書き方は変わる）
const [painted, expected] = await tile.evaluate((e) => { const probe = document.body.appendChild(document.createElement("i")); probe.style.backgroundColor = "var(--color-andon-stop)"; return [getComputedStyle(e).backgroundColor, getComputedStyle(probe).backgroundColor] })
assert.equal(painted, expected)
assert.notEqual(painted, "rgba(0, 0, 0, 0)")
await page.mouse.move(100, 100)
const size = await page.getByRole("button", { name: "全画面で表示" }).boundingBox()
assert.deepEqual([Math.round(size.width), Math.round(size.height)], [32, 32])
await page.screenshot({ path: join(work, "andon.png") })
await page.getByRole("button", { name: "閉じる" }).click()
assert.equal(await page.evaluate(() => location.hash), "")

// 時間軸の目盛りで、ショートカットが動いたかを見る
await page.goto(`${url}#dialog`); await page.reload(); await page.getByRole("heading", { name: "圧入ユニット" }).waitFor()
const ticks = () => page.locator(".cursor-grab").textContent()
const press = async (key) => { await page.keyboard.press(key); await page.waitForTimeout(100); return ticks() }
const button = (name) => page.getByRole("button", { name, exact: true })
const home = await ticks()
assert.notEqual(await press("-"), home, "閉じている間は動く")
assert.equal(await press("0"), home)
for (const [open, close] of [["標準の窓", "標準を閉じる"], ["Radixの窓", "Radixを閉じる"], ["自作の窓", "自作の窓"]]) {
  await button(open).click()
  assert.equal(await press("-"), home, `${open} を開いている間は動かない`)
  await button(close).click()
  assert.notEqual(await press("-"), home, `${open} を閉じた後は動く`)
  await press("0")
}
await button("常設の中").focus()
assert.equal(await press("-"), home, "ダイアログの中にいる間は動かない")

// Tailwind を使わなくても、data-theme で明暗を固定できる
const variables = readFileSync(join(app, "node_modules/@yumd/business-ui-tokens/dist/variables.css"), "utf8")
await page.emulateMedia({ colorScheme: "light" })
const background = async (theme) => { await page.setContent(`<html data-theme="${theme}"><style>${variables} body { background: var(--color-bg) }</style><body></body></html>`); return page.evaluate(() => getComputedStyle(document.body).backgroundColor) }
assert.notEqual(await background("dark"), await background("light"))
await page.emulateMedia({ colorScheme: "dark" })
assert.notEqual(await background("light"), await background(""))
assert.deepEqual(errors, [])
await browser.close()

step("入れた先で、独立レビューを prepare、record、verify まで通す")
// init が書いた設定と命令を、そのまま使う
const config = join(app, "business-ui.audit.config.mjs"), written = readFileSync(config, "utf8")
assert.match(written, /review: \{ mode: "agent" \}/)
writeFileSync(config, written.replace("screen: { pages: [], states: {} }", `screen: { pages: [{ id: "charts", url: "${url}" }, { id: "andon", url: "${url}#andon" }, { id: "dialog", url: "${url}#dialog" }], states: { dialog: { "詳細": (page) => page.getByRole("button", { name: "Radixの窓" }).click() } } }`))
const npmRun = async (...args) => {
  try { return (await npmAsync(app, ["run", "-s", ...args])).stdout } catch (e) { throw new Error(`npm run ${args.join(" ")}\n${e.stdout}${e.stderr}`) }
}
const unreviewed = await run(app, audit, "verify")
assert.equal(unreviewed.status, 1, unreviewed.out)
assert.match(unreviewed.out, /審査していない/)
assert.match(await npmRun("audit:review:prepare", "--", "--author-session", "verify-author-0001"), /画面3、撮影10/)
// 構造、目的、部品の利用が、撮影と一緒に資料に入る。目的は指定していないので不明
const material = (name) => JSON.parse(readFileSync(join(app, ".business-ui-review", name), "utf8"))
const reviewContext = material("context.json")
assert.equal(material("criteria.json").criteria.length, 8)
assert.equal(reviewContext.screens[0].purpose, "不明")
assert.ok(reviewContext.parts.imports.some((i) => i.from === "@yumd/business-ui-react/timeline" && i.names.includes("Timeline")))
for (const c of material("manifest.json").captures) assert.equal(typeof material(c.structure).fields.total, "number", c.id)
const result = join(app, ".business-ui-review/result.json")
writeFileSync(result, JSON.stringify(answer(app, { low: "information" })))
const rejected = await run(app, audit, "review", "record")
assert.equal(rejected.status, 1, rejected.out)
assert.match(rejected.out, /不合格（1回目/)
// 指摘を受けて、画面を直す
const entry = join(app, "src/main.tsx")
writeFileSync(entry, readFileSync(entry, "utf8").replace("次の点検 {", "次の点検日 {"))
await ok(app, bin(app, "vite", "bin/vite.js"), "build")
await npmRun("audit:review:prepare", "--", "--author-session", "verify-author-0001")
const previous = JSON.parse(readFileSync(join(app, ".business-ui-review/previous.json"), "utf8")).findings
writeFileSync(result, JSON.stringify(answer(app, { previous: previous.map((f) => ({ id: f.id, status: "fixed", note: "直した画面を見て、読み取れることを確かめた" })) })))
assert.match(await npmRun("audit:review:record"), /合格（2回目）/)
// 別のプロセスで撮り直しても、画像と文言が一致する
assert.match(await npmRun("audit:verify"), /独立レビュー: 合格[\s\S]*verify: 合格/)
// 設定は agent のまま、README のCIの手順（すべて strict）で署名した記録を作る。実装した会話のIDは渡らない
const sessions = ["BUSINESS_UI_AUTHOR_SESSION", "CLAUDE_CODE_SESSION_ID", "CODEX_THREAD_ID"]
const authorEnv = Object.fromEntries(sessions.map((n) => [n, process.env[n]]))
for (const n of sessions) delete process.env[n]
rmSync(join(app, "business-ui/review.json"))
const { publicKey, privateKey } = generateKeyPairSync("ed25519", { publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } })
process.env.BUSINESS_UI_REVIEW_MODE = "strict"
await ok(app, audit, "review", "prepare")
writeFileSync(result, JSON.stringify(answer(app)))
process.env.BUSINESS_UI_REVIEW_PRIVATE_KEY = privateKey
await ok(app, audit, "review", "sign")
delete process.env.BUSINESS_UI_REVIEW_PRIVATE_KEY
process.env.BUSINESS_UI_REVIEW_PUBLIC_KEY = publicKey
await ok(app, audit, "review", "record", ".business-ui-review/result.signed.json")
assert.match(await ok(app, audit, "verify"), /独立レビュー: 合格（strict/)
delete process.env.BUSINESS_UI_REVIEW_MODE
delete process.env.BUSINESS_UI_REVIEW_PUBLIC_KEY
assert.match(await ok(app, audit, "verify"), /署名はここでは確かめていない[\s\S]*verify: 合格/)
for (const [n, value] of Object.entries(authorEnv)) if (value !== undefined) process.env[n] = value
writeFileSync(entry, readFileSync(entry, "utf8").replace("圧入ユニット", "組立ユニット"))
await ok(app, bin(app, "vite", "bin/vite.js"), "build")
const stale = await run(app, audit, "verify")
assert.equal(stale.status, 1, stale.out)
assert.match(stale.out, /ソースが変わった: src\/main\.tsx[\s\S]*画面の文言が変わった: charts\/light/)
server.closeAllConnections(); server.close()

step("React のないプロジェクトで、入力の関数と CSS変数を使う（Tailwind CSS v3）")
const typed = dir("typed")
writeFileSync(join(typed, "package.json"), '{ "private": true, "type": "module", "devDependencies": { "tailwindcss": "~3.4.0" } }\n')
await ok(work, init, typed, "--features", "input,variables", "--from", out)
npm(typed, "install")
npm(typed, "install", "--save-dev", `typescript@${own.devDependencies.typescript}`)
for (const name of ["react", "@types/react", "lucide-react"]) assert.ok(!existsSync(join(typed, "node_modules", name)), `${name} が入った`)
const strict = { target: "es2023", module: "nodenext", strict: true, noEmit: true, types: [] }
writeFileSync(join(typed, "server.ts"), 'import { isComposing, parseNumber } from "@yumd/business-ui-input"\nexport const a: boolean = isComposing({ keyCode: 13, isComposing: false })\nexport const b: number | null | undefined = parseNumber("1")\n')
writeFileSync(join(typed, "browser.ts"), 'import { isComposing } from "@yumd/business-ui-input"\nexport const c = (e: KeyboardEvent) => isComposing(e)\n')
// skipLibCheck を付けず、配布する型の定義そのものも調べる。DOM の型がない構成とある構成の両方で通ること
for (const [file, lib] of [["server.ts", ["es2023"]], ["browser.ts", ["es2023", "dom"]]]) {
  writeFileSync(join(typed, "tsconfig.json"), JSON.stringify({ compilerOptions: { ...strict, lib }, files: [file] }))
  await ok(typed, bin(typed, "typescript", "bin/tsc"), "-p", "tsconfig.json")
}
await ok(typed, "-e", 'import("@yumd/business-ui-input").then((m) => { if (m.parseNumber("１，２００") !== 1200 || m.parseTime("930") !== "09:30") process.exit(1) })')
// Tailwind CSS v3 の CLI（postcss-import）でも、変数が読み込める
writeFileSync(join(typed, "tailwind.config.js"), 'export default { content: ["./server.ts"] }\n')
await ok(typed, bin(typed, "tailwindcss", "lib/cli.js"), "-i", "business-ui.css", "-o", "out.css")
assert.match(readFileSync(join(typed, "out.css"), "utf8"), /--color-brand:/)

step("React のないプロジェクトで、監査だけを使う")
const plain = dir("plain")
mkdirSync(join(plain, "web"), { recursive: true })
writeFileSync(join(plain, "web/app.js"), 'document.body.textContent = "見積を依頼"\n')
await ok(work, init, plain, "--features", "audit", "--from", out)
npm(plain, "install")
assert.ok(!existsSync(join(plain, "node_modules/react")))
writeFileSync(join(plain, "business-ui.audit.config.mjs"), readFileSync(join(plain, "business-ui.audit.config.mjs"), "utf8").replace('include: ["src"]', 'include: ["web"]'))
console.log((await ok(plain, bin(plain, "@yumd/business-ui-audit", "bin/audit.mjs"), "code")).trim())

step("Tailwind のないプロジェクトで、CSS変数とフォントをビルドする")
const light = dir("light")
writeFileSync(join(light, "index.html"), '<!doctype html><html lang="ja"><head><meta charset="UTF-8"><title>確認</title><link rel="stylesheet" href="/business-ui.css"></head><body></body></html>\n')
await ok(work, init, light, "--features", "variables,fonts", "--from", out)
npm(light, "install", "--save-dev", `vite@${own.devDependencies.vite}`)
await ok(light, bin(light, "vite", "bin/vite.js"), "build")
const lightCss = readdirSync(join(light, "dist/assets")).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(light, "dist/assets", f), "utf8")).join("")
assert.match(lightCss, /@font-face[\s\S]*Noto Sans JP Variable[\s\S]*--color-brand:/)
assert.doesNotMatch(lightCss, /@import/)

step("検索とガイドだけを入れたプロジェクトで、AI_GUIDE.md の手順で監査を足す")
const later = dir("later")
mkdirSync(join(later, "src"))
writeFileSync(join(later, "src/app.js"), 'document.body.textContent = "見積を依頼"\n')
await ok(work, init, later, "--features", "guide", "--from", out)
npm(later, "install")
assert.ok(!existsSync(join(later, "node_modules/@yumd/business-ui-audit")))
const [, add] = /`npx --no-install (business-ui-init [^`]+ --from <tgzのフォルダ>)`/.exec(readFileSync(join(later, "business-ui/AI_GUIDE.md"), "utf8"))
runNpm(later, ["exec", "--offline", "--no", "--", ...add.split(" ").map((w) => (w === "<tgzのフォルダ>" ? out : w))], ["ignore", "ignore", "inherit"])
npm(later, "install")
console.log(runNpm(later, ["run", "-s", "audit:ui"], ["ignore", "pipe", "inherit"]).toString().trim())

console.log("\n配布パッケージの確認: すべて適合")
if (process.env.KEEP) console.log(`確認に使ったフォルダ: ${work}`)
else rmSync(work, { recursive: true, force: true })
