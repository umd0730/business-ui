import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { checkClasses, checkComponents, checkContrast, checkSource, collectFiles, PRESETS } from "../audit/src/index.mjs"
import { tempDir } from "./temp.mjs"

const cli = fileURLToPath(new URL("../audit/bin/audit.mjs", import.meta.url))
const tokens = readFileSync(new URL("../../ui/styles/tokens.css", import.meta.url), "utf8")

/** このリポジトリと関係のないフォルダを作り、そこで監査を動かす */
function project(files) {
  const dir = tempDir("bui-audit-")
  for (const [name, text] of Object.entries(files)) { mkdirSync(join(dir, name, ".."), { recursive: true }); writeFileSync(join(dir, name), text) }
  return (...args) => { const r = spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr } }
}

test("問題がなければ 0。Tailwind の標準のクラスは、指定しなければ指摘しない", () => {
  const run = project({ "src/a.jsx": 'export const A = () => <div className="p-5 text-sm bg-red-500">見積を依頼</div>\n' })
  assert.equal(run("code").status, 0)
})

test("文言、入力、見た目の指摘は 1", () => {
  const run = project({ "src/a.tsx": 'export const A = () => <div className="border-l-4" onKeyDown={(e) => e.key === "Enter"}>可視化</div>\n' })
  const { status, out } = run("code")
  assert.equal(status, 1)
  for (const word of ["空虚な語", "isComposing", "色線"]) assert.match(out, new RegExp(word))
})

test("標準の isComposing を使っていれば指摘しない", () => {
  const run = project({ "src/a.tsx": 'const f = (e) => !e.nativeEvent.isComposing && e.key === "Enter"\n' })
  assert.equal(run("code").status, 0)
})

test("tokens の組を選ぶと、トークンにない指定を指摘する", () => {
  const run = project({ "src/a.tsx": 'export const A = () => <div className="p-5" />\n' })
  assert.match(run("code", "--preset", "tokens").out, /7段階にない余白/)
})

test("設定で、場所、規則、部品の置き換えを指定できる", () => {
  const run = project({
    "app/page.tsx": "export default () => <button>旧名称</button>\n",
    "business-ui.audit.config.mjs": 'export default { code: { include: ["app"], extraRules: [[/旧名称/, "使わない呼び名"]], components: { instead: { button: "MyButton" }, describe: (use) => `${use} を使う` } } }\n',
  })
  const { status, out } = run("code")
  assert.equal(status, 1)
  assert.match(out, /使わない呼び名/)
  assert.match(out, /app\/page\.tsx:1 {2}<button>: MyButton を使う/)
})

test("何も調べられないときは、適合にせず 2", () => {
  const empty = project({ "src/readme.md": "" })
  assert.equal(empty("code").status, 2)
  assert.equal(empty("code", "no-such-folder").status, 2)
  assert.equal(empty("screen").status, 2)
  assert.equal(empty("screen", "not-a-url").status, 2)
  assert.equal(empty("unknown").status, 2)
  assert.equal(empty("code", "--config", "missing.mjs").status, 2)
  assert.equal(project({ "src/a.ts": "" })("code", "--preset", "nope").status, 2)
})

test("コントラスト比は、正本で適合し、崩すと不適合", () => {
  const run = project({ "good.css": tokens, "weak.css": tokens.replace("--color-text: light-dark(oklch(0.21", "--color-text: light-dark(oklch(0.8"), "other.css": ":root { --color-text: black }" })
  assert.equal(run("contrast", "good.css").status, 0)
  assert.equal(run("contrast", "weak.css").status, 1)
  assert.match(run("contrast", "other.css").out, /調べる色がない/)
})

const spinner = 'export default () => <button><LoaderCircle /></button>\n'

test('画面の場所は "./src"、引数、絶対パスのどれで書いても、部品の使い方を調べる', () => {
  const config = 'export default { code: { include: ["./src"], presets: ["components"], components: { instead: { button: "MyButton" } } } }\n'
  const configured = project({ "src/Page.tsx": spinner, "business-ui.audit.config.mjs": config })
  for (const args of [[], ["./src"], ["src/"], ["."], ["src/Page.tsx"]]) {
    const { status, out } = configured("code", ...args)
    assert.equal(status, 1, `${args}: ${out}`)
    assert.match(out, /読み込みの表示/)
    assert.match(out, /MyButton/)
  }
  const bare = project({ "app/Page.tsx": spinner })
  for (const args of [["app"], ["./app/"]]) assert.match(bare("code", ...args, "--preset", "components").out, /読み込みの表示/)
})

test("screens に当たるファイルがなければ、適合にしない", () => {
  const config = 'export default { code: { include: ["src"], screens: ["pages"], presets: ["components"] } }\n'
  const run = project({ "src/Page.tsx": spinner, "business-ui.audit.config.mjs": config })
  assert.equal(run("code").status, 2)
  // 画面の外を名指ししたときは、調べていないと知らせる
  assert.match(run("code", "src").out, /調べていない/)
})

test("exclude は、./ や末尾の / が付いていても効く", () => {
  const config = 'export default { code: { exclude: ["./src/vendor/", "src/old/"] } }\n'
  const run = project({ "src/a.ts": "", "src/vendor/b.ts": 'const a = "可視化"\n', "src/old/c.ts": 'const a = "可視化"\n', "business-ui.audit.config.mjs": config })
  const { status, out } = run("code")
  assert.equal(status, 0, out)
  assert.match(out, /1ファイル/)
})

test("contrast の指摘には、指定したファイル名が出る", () => {
  const run = project({ "src/a.ts": "", "theme/colors.css": ":root { --color-text: black }\n", "business-ui.audit.config.mjs": 'export default { code: { contrast: "theme/colors.css" } }\n' })
  assert.match(run("code").out, /theme\/colors\.css {2}調べる色がない/)
})

test("CSSにないクラスは、.jsx、.vue、.svelte でも指摘する", () => {
  const dir = tempDir("bui-classes-")
  const files = {
    "a.jsx": "export const A = () => <div className={'bg-missing-a bg-ok'} />\n",
    "b.vue": '<template><div class="bg-missing-b" :class="{ \'text-missing-c\': on }" /></template>\n',
    "c.svelte": '<div class="bg-ok" class:bg-missing-d={on}></div>\n',
    "css/app.css": ".bg-ok{}",
  }
  for (const [name, text] of Object.entries(files)) { mkdirSync(join(dir, name, ".."), { recursive: true }); writeFileSync(join(dir, name), text) }
  const found = []
  assert.ok(checkClasses({ files: collectFiles(dir, ["."], { extensions: ["jsx", "vue", "svelte"] }), cssDir: join(dir, "css"), fail: (where, message) => found.push(message.split(": ")[1]) }))
  assert.deepEqual(found.sort(), ["bg-missing-a", "bg-missing-b", "bg-missing-d", "text-missing-c"])
})

test("IME の指摘は、標準の書き方も案内し、言い換えもできる", () => {
  const dir = tempDir("bui-ime-")
  writeFileSync(join(dir, "a.ts"), 'const f = (e) => e.key === "Enter"\n')
  const say = (messages) => { const found = []; checkSource({ files: collectFiles(dir, ["."]), fail: (_, m) => found.push(m), presets: ["input"], messages }); return found }
  assert.match(say()[0], /（isComposing）/)
  assert.deepEqual(say({ ime: "別の言い方" }), ["別の言い方"])
})

test("Radix の書き方は入れ子にせず、重ねたダイアログは指摘する", () => {
  const radix = "export const A = () => <Dialog.Root><Dialog.Content><Dialog.Title>詳細</Dialog.Title></Dialog.Content></Dialog.Root>\n"
  assert.equal(project({ "src/a.tsx": radix })("code").status, 0)
  for (const nested of [radix.replace("</Dialog.Title>", "</Dialog.Title><Dialog.Root />").replace("<Dialog.Root />", "<Dialog.Root></Dialog.Root>"), "export const B = () => <Dialog><Dialog open={x} onClose={() => y}></Dialog></Dialog>\n"])
    assert.match(project({ "src/a.tsx": nested })("code").out, /ダイアログの中にダイアログ/)
})

test("CRLF のファイルでも、LF と同じ結果になる", () => {
  const lf = [
    "// 可視化のため #ffffff",
    "/*",
    " * 正本を読む",
    " */",
    'export const a = "可視化" // 正本',
    "// ui-original: 形が違う",
    'export const B = () => <button onKeyDown={(e) => e.key === "Enter"}>x</button>',
    "",
  ].join("\n")
  const result = (text) => {
    const dir = tempDir("bui-crlf-"), found = [], fail = (where, message) => found.push(`${where} ${message}`)
    writeFileSync(join(dir, "a.tsx"), text)
    const files = collectFiles(dir, ["."])
    checkSource({ files, fail, presets: PRESETS })
    const { originals } = checkComponents({ files, fail, instead: { button: "MyButton" } })
    return { found, originals }
  }
  const expected = result(lf)
  // コメントの中の語と色は指摘せず、コードの2件だけ
  assert.equal(expected.found.length, 2, expected.found.join("\n"))
  assert.equal(expected.originals.length, 1)
  assert.deepEqual(result(lf.replaceAll("\n", "\r\n")), expected)
  const failures = []
  checkContrast(tokens.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n"), { fail: (_, message) => failures.push(message), log: () => {} })
  assert.deepEqual(failures, [])
})
