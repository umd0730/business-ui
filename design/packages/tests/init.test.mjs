import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { apply, plan, resolveFeatures } from "../init/bin/init.mjs"
import { tempDir } from "./temp.mjs"

const cli = fileURLToPath(new URL("../init/bin/init.mjs", import.meta.url))
const temp = () => tempDir("bui-init-")
const version = JSON.parse(readFileSync(new URL("../init/package.json", import.meta.url), "utf8")).version
const tgz = (name) => `yumd-business-ui-${name}-${version}.tgz`
const from = temp()
for (const name of ["audit", "tokens", "react", "input", "init"]) writeFileSync(join(from, tgz(name)), name)
const run = (dir, features) => { const p = plan(dir, features, { from }); apply(dir, p.writes); return p }
const read = (dir, f) => readFileSync(join(dir, f), "utf8")
const pkg = (dir) => JSON.parse(read(dir, "package.json"))

test("部品を選ぶと、必要なトークンも入る", () => {
  assert.deepEqual(resolveFeatures(["andon"]), ["tokens", "andon"])
  assert.throws(() => resolveFeatures(["dashboard-app"]), /知らない機能/)
})

test("空のフォルダに足し、もう一度実行しても何も変わらない", () => {
  const dir = temp()
  run(dir, ["audit", "andon", "guide"])
  assert.equal(pkg(dir).devDependencies["@yumd/business-ui-audit"], `file:business-ui/vendor/${tgz("audit")}`)
  assert.ok(existsSync(join(dir, `business-ui/vendor/${tgz("react")}`)))
  assert.ok(existsSync(join(dir, "business-ui/oss.json")))
  // 画面も構成も作らない
  assert.deepEqual(readdirSync(dir).sort(), ["AGENTS.md", "CLAUDE.md", "business-ui", "business-ui.audit.config.mjs", "business-ui.choices.json", "business-ui.css", "package.json"])
  assert.deepEqual(run(dir, ["audit", "andon", "guide"]).writes, [])
})

test("--from を省くと、レジストリから取る依存に init と同じ固定版を指定する", () => {
  const dir = temp(), args = [cli, dir, "--features", "audit,charts,input,guide"]
  const first = spawnSync(process.execPath, args, { encoding: "utf8" })
  assert.equal(first.status, 0, first.stderr)
  const { dependencies, devDependencies } = pkg(dir)
  for (const name of ["tokens", "react", "input"]) assert.equal(dependencies[`@yumd/business-ui-${name}`], version)
  for (const name of ["audit", "init"]) assert.equal(devDependencies[`@yumd/business-ui-${name}`], version)
  assert.ok(!existsSync(join(dir, "business-ui/vendor")))
  assert.deepEqual(plan(dir, ["audit", "charts", "input", "guide"]).writes, [])
})

test("旧名の依存があると、新旧の CLI を混在させずに止まる。旧名を外すと機能を引き継げる", () => {
  const dir = temp(), manifest = { devDependencies: { "@business-ui/audit": "0.1.0" }, businessUiFeatures: ["audit", "tokens"] }
  const css = "/* business-ui:start */\n@import \"@business-ui/tokens/tokens.css\";\n/* business-ui:end */\nbody {}\n"
  writeFileSync(join(dir, "package.json"), JSON.stringify(manifest))
  writeFileSync(join(dir, "business-ui.css"), css)
  const args = [cli, dir, "--features", "input", "--from", from]
  const stopped = spawnSync(process.execPath, args, { encoding: "utf8" })
  assert.equal(stopped.status, 2, stopped.stderr)
  assert.match(stopped.stderr, /旧名の依存.*@business-ui\/audit/)
  assert.deepEqual(pkg(dir), manifest)
  assert.equal(read(dir, "business-ui.css"), css)
  assert.deepEqual(readdirSync(dir).sort(), ["business-ui.css", "package.json"])

  delete manifest.devDependencies["@business-ui/audit"]
  writeFileSync(join(dir, "package.json"), JSON.stringify(manifest))
  const migrated = spawnSync(process.execPath, args, { encoding: "utf8" })
  assert.equal(migrated.status, 0, migrated.stderr)
  assert.deepEqual(pkg(dir).businessUiFeatures, ["audit", "tokens", "input"])
  assert.equal(pkg(dir).devDependencies["@yumd/business-ui-audit"], `file:business-ui/vendor/${tgz("audit")}`)
  assert.match(read(dir, "business-ui.css"), /@yumd\/business-ui-tokens\/tokens\.css/)
  assert.match(read(dir, "business-ui.css"), /body \{\}/)
})

test("途中で取得元を変えても、既存の依存の取得元と版は維持する", () => {
  const dir = temp()
  run(dir, ["guide"])
  apply(dir, plan(dir, ["input"]).writes)
  run(dir, ["audit"])
  assert.deepEqual(pkg(dir).dependencies, { "@yumd/business-ui-input": version })
  assert.deepEqual(pkg(dir).devDependencies, {
    "@yumd/business-ui-init": `file:business-ui/vendor/${tgz("init")}`,
    "@yumd/business-ui-audit": `file:business-ui/vendor/${tgz("audit")}`,
  })
  assert.deepEqual(readdirSync(join(dir, "business-ui/vendor")).sort(), [tgz("audit"), tgz("init")])
})

test("後から機能を足すと組み合わさり、手で書いた内容は残る", () => {
  const dir = temp()
  run(dir, ["audit", "guide"])
  writeFileSync(join(dir, "business-ui.audit.config.mjs"), read(dir, "business-ui.audit.config.mjs").replace('include: ["src"]', 'include: ["web"]'))
  writeFileSync(join(dir, "AGENTS.md"), `${read(dir, "AGENTS.md")}\n自分の約束\n`)
  run(dir, ["charts"])
  assert.match(read(dir, "business-ui.audit.config.mjs"), /"tokens"/)
  assert.match(read(dir, "business-ui.audit.config.mjs"), /include: \["web"\]/)
  assert.match(read(dir, "AGENTS.md"), /自分の約束/)
  assert.deepEqual(pkg(dir).businessUiFeatures, ["audit", "tokens", "charts", "guide"])
})

test("今あるプロジェクトの版、命令、ファイルは上書きしない", () => {
  const dir = temp()
  writeFileSync(join(dir, "package.json"), '{\n    "name": "mine",\n    "scripts": { "audit:ui": "my-audit" },\n    "dependencies": { "react": "19.0.0" },\n    "businessUi": "93f1b01"\n}\n')
  writeFileSync(join(dir, "business-ui.css"), "body {}\n")
  writeFileSync(join(dir, "AGENTS.md"), "# 約束\n")
  const { kept, notes } = run(dir, ["audit", "andon", "guide"])
  assert.equal(pkg(dir).scripts["audit:ui"], "my-audit")
  assert.equal(pkg(dir).dependencies.react, "19.0.0")
  assert.equal(pkg(dir).businessUi, "93f1b01")
  assert.match(read(dir, "package.json"), /^ {4}"name"/m)
  assert.equal(read(dir, "business-ui.css"), "body {}\n")
  assert.match(read(dir, "AGENTS.md"), /^# 約束\n\n<!-- business-ui:start/)
  assert.ok(kept.some((k) => k.startsWith("business-ui.css")))
  assert.ok(notes.some((n) => n.includes("audit:ui")))
})

test("AGENTS.md がリンクなら、リンクを残して指す先に書く", { skip: process.platform === "win32" }, () => {
  const dir = temp()
  writeFileSync(join(dir, "CLAUDE.md"), "# 約束\n")
  symlinkSync("CLAUDE.md", join(dir, "AGENTS.md"))
  run(dir, ["guide"])
  assert.ok(lstatSync(join(dir, "AGENTS.md")).isSymbolicLink())
  assert.match(read(dir, "CLAUDE.md"), /business-ui:start/)
})

test("書けない指定では、何も書かない", () => {
  const broken = temp()
  writeFileSync(join(broken, "package.json"), "{")
  const cases = [
    [temp(), ["--features", "audit", "--from="]], // 空の --from をレジストリに読み替えない
    [temp(), ["--features", "audit", "--from", temp()]], // tgz がない
    [temp(), ["--features", "nope", "--from", from]],
    [temp(), []], // 端末でなければ、機能の指定が要る
    [broken, ["--features", "guide"]],
  ]
  for (const [dir, args] of cases) {
    const before = readdirSync(dir)
    const r = spawnSync(process.execPath, [cli, dir, ...args], { encoding: "utf8", input: "" })
    assert.equal(r.status, 2, r.stdout + r.stderr)
    assert.deepEqual(readdirSync(dir), before)
  }
})

test("版が合わないプロジェクトには、何も書かずに止める", () => {
  for (const [json, feature, word] of [['{ "dependencies": { "react": "^18.2.0" } }', "andon", /react 19/], ['{ "devDependencies": { "tailwindcss": "~3.4.0" } }', "tokens", /variables.*tailwindcss 4/]]) {
    const dir = temp()
    writeFileSync(join(dir, "package.json"), json)
    assert.throws(() => plan(dir, [feature], { from }), word)
    // 関係のない機能は足せる
    run(dir, ["audit"])
  }
})

test("日本語の入力は、React の版に関係なく、React を足さずに入る", () => {
  const react18 = temp()
  writeFileSync(join(react18, "package.json"), '{ "dependencies": { "react": "^18.2.0" } }')
  run(react18, ["input"])
  assert.deepEqual(pkg(react18).dependencies, { react: "^18.2.0", "@yumd/business-ui-input": `file:business-ui/vendor/${tgz("input")}` })
  const empty = temp()
  run(empty, ["input"])
  assert.deepEqual(Object.keys(pkg(empty).dependencies), ["@yumd/business-ui-input"])
  assert.equal(pkg(empty).devDependencies, undefined)
})

test("variables は Tailwind v3 でも入り、再実行しても tokens に戻らない", () => {
  const dir = temp()
  writeFileSync(join(dir, "package.json"), '{ "devDependencies": { "tailwindcss": "~3.4.0" } }')
  run(dir, ["audit", "variables"])
  assert.match(read(dir, "business-ui.css"), /variables\.css/)
  assert.doesNotMatch(read(dir, "business-ui.css"), /tailwindcss|base\.css/)
  assert.equal(pkg(dir).devDependencies.tailwindcss, "~3.4.0")
  assert.doesNotMatch(read(dir, "business-ui.audit.config.mjs"), /const presets = .*"tokens"/)
  assert.deepEqual(run(dir, ["audit"]).writes, [])
})

test("後から tokens を足すと、variables の読み込みは置き換わる", () => {
  const dir = temp()
  run(dir, ["variables"])
  run(dir, ["tokens"])
  assert.match(read(dir, "business-ui.css"), /tokens\.css/)
  assert.doesNotMatch(read(dir, "business-ui.css"), /variables\.css/)
})

test("印の名前に触れただけの行は、消さない", () => {
  const dir = temp()
  const mine = "# 約束\n\nbusiness-ui:start と business-ui:end の間は自動で書かれる。\n大事な行\n"
  writeFileSync(join(dir, "AGENTS.md"), mine)
  run(dir, ["guide"])
  assert.ok(read(dir, "AGENTS.md").startsWith(mine))
  assert.match(read(dir, "AGENTS.md"), /<!-- business-ui:start/)
  assert.deepEqual(run(dir, ["guide"]).writes, [])
})

test("印がそろっていないファイルは、変えずに知らせる", () => {
  for (const text of ["<!-- business-ui:start -->\n大事な行\n", "<!-- business-ui:end -->\n大事な行\n<!-- business-ui:start -->\n", "<!-- business-ui:start -->\n<!-- business-ui:end -->\n大事な行\n<!-- business-ui:end -->\n"]) {
    const dir = temp()
    writeFileSync(join(dir, "AGENTS.md"), text)
    const { kept } = run(dir, ["guide"])
    assert.equal(read(dir, "AGENTS.md"), text)
    assert.ok(kept.some((k) => k.startsWith("AGENTS.md")), text)
  }
})

test("CRLF のファイルは CRLF のまま書き、もう一度実行しても変えない", () => {
  const dir = temp()
  writeFileSync(join(dir, "AGENTS.md"), "# 約束\r\n")
  run(dir, ["audit", "guide"])
  assert.doesNotMatch(read(dir, "AGENTS.md"), /(?<!\r)\n/)
  for (const f of ["business-ui.audit.config.mjs", "business-ui/AI_GUIDE.md"]) writeFileSync(join(dir, f), read(dir, f).replaceAll("\n", "\r\n"))
  const { writes, kept } = run(dir, ["audit", "guide"])
  assert.deepEqual([writes, kept], [[], []])
})

test("AGENTS.md が CLAUDE.md へのリンクなら、読み込みを足すように言わない", { skip: process.platform === "win32" }, () => {
  for (const [file, link] of [["CLAUDE.md", "AGENTS.md"], ["AGENTS.md", "CLAUDE.md"]]) {
    const dir = temp()
    writeFileSync(join(dir, file), "# 約束\n")
    symlinkSync(file, join(dir, link))
    assert.ok(!run(dir, ["guide"]).notes.some((n) => n.includes("CLAUDE.md")))
  }
})

test("リンク先のないリンクがあれば、何も書かない", { skip: process.platform === "win32" }, () => {
  for (const [link, feature] of [["AGENTS.md", "guide"], ["business-ui", "guide"], ["business-ui.css", "variables"], ["package.json", "guide"]]) {
    const dir = temp()
    symlinkSync("missing/target", join(dir, link))
    assert.throws(() => plan(dir, [feature], { from }), /リンク先がない/)
    assert.deepEqual(readdirSync(dir), [link])
    assert.ok(lstatSync(join(dir, link)).isSymbolicLink())
  }
})

test("guide を入れると、部品の検索が開発の依存に入り、AGENTS.md から使い方がわかる", () => {
  const dir = temp()
  run(dir, ["guide"])
  assert.deepEqual(pkg(dir).devDependencies, { "@yumd/business-ui-init": `file:business-ui/vendor/${tgz("init")}` })
  assert.equal(pkg(dir).dependencies, undefined)
  assert.equal(pkg(dir).scripts["business-ui"], "business-ui")
  assert.match(read(dir, "AGENTS.md"), /npm run -s business-ui -- search/)
  assert.match(read(dir, "AGENTS.md"), /npm run -s business-ui -- show/)
  assert.throws(() => plan(temp(), ["guide"], { from: temp() }), /--from .*business-ui-init/)
})

test("前に写した tgz が --from のものと違えば、どのパッケージも知らせる", () => {
  const dir = temp()
  run(dir, ["audit", "guide", "input"])
  const stale = () => run(dir, ["audit", "guide", "input"]).notes.filter((n) => n.includes("--from のものと違う"))
  assert.deepEqual(stale(), [])
  for (const name of ["audit", "init", "input"]) writeFileSync(join(dir, `business-ui/vendor/${tgz(name)}`), "old")
  const notes = stale()
  assert.equal(notes.length, 3)
  for (const [name, command] of [["audit", "npm install --save-dev ./"], ["init", "npm install --save-dev ./"], ["input", "npm install ./"]]) assert.ok(notes.some((n) => n.includes(`${command}business-ui/vendor/${tgz(name)}`)), name)
  assert.equal(read(dir, `business-ui/vendor/${tgz("init")}`), "old")
})

test("--dry-run は書かない", () => {
  const dir = temp()
  const r = spawnSync(process.execPath, [cli, dir, "--features", "guide", "--from", from, "--dry-run"], { encoding: "utf8" })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /business-ui\/AI_GUIDE\.md/)
  assert.deepEqual(readdirSync(dir), [])
})

test("audit を入れると、独立レビューの命令と agent の設定が入り、AGENTS.md に手順が出る", () => {
  const dir = temp()
  const { notes } = run(dir, ["audit", "guide"])
  assert.deepEqual(Object.keys(pkg(dir).scripts).filter((n) => n.startsWith("audit:")), ["audit:ui", "audit:screen", "audit:review:prepare", "audit:review:record", "audit:verify"])
  assert.match(read(dir, "business-ui.audit.config.mjs"), /review: \{ mode: "agent" \}/)
  assert.match(read(dir, "AGENTS.md"), /audit:review:prepare[\s\S]*別のAI[\s\S]*audit:verify/)
  assert.match(read(dir, "business-ui/AI_GUIDE.md"), /別のAIに審査してもらう/)
  assert.match(read(dir, "business-ui/AI_GUIDE.md"), /段階的開示[\s\S]*--intent showcase/)
  assert.match(read(dir, "AGENTS.md"), /主な作業[\s\S]*--intent/)
  assert.match(read(dir, "AGENTS.md"), /--focus first-impression[\s\S]*--focus experience/)
  assert.match(read(dir, "business-ui/AI_GUIDE.md"), /--focus first-impression[\s\S]*--focus experience[\s\S]*--intent input/)
  assert.ok(existsSync(join(dir, "business-ui/AI_GUIDE.md")))
  assert.ok(notes.some((n) => n.includes("screen.pages")))
  // 一つ前のガイドを残した導入済みアプリにも、検索の変更を知らせる
  const installedGuide = read(dir, "business-ui/AI_GUIDE.md").replace("--focus first-impression", "")
  writeFileSync(join(dir, "business-ui/AI_GUIDE.md"), installedGuide)
  assert.ok(run(dir, ["audit", "guide"]).notes.some((n) => n.includes("紹介画面と --effects の手順が前の版")))
  assert.equal(read(dir, "business-ui/AI_GUIDE.md"), installedGuide)
  // audit のないプロジェクトには、審査の指示を書かない
  const guide = temp()
  run(guide, ["guide"])
  assert.doesNotMatch(read(guide, "AGENTS.md"), /audit:review/)
})

test("今あるアプリの設定、古いガイド、古い監査は書き換えず、知らせる", () => {
  const dir = temp()
  writeFileSync(join(dir, "package.json"), JSON.stringify({ devDependencies: { "@yumd/business-ui-audit": `file:business-ui/vendor/${tgz("audit")}` } }))
  mkdirSync(join(dir, "business-ui/vendor"), { recursive: true })
  writeFileSync(join(dir, `business-ui/vendor/${tgz("audit")}`), "old")
  writeFileSync(join(dir, "business-ui/AI_GUIDE.md"), "# 前のガイド\n")
  writeFileSync(join(dir, "business-ui.audit.config.mjs"), 'export default { code: { include: ["web"] } }\n')
  const { notes } = run(dir, ["audit", "guide"])
  assert.equal(read(dir, "business-ui.audit.config.mjs"), 'export default { code: { include: ["web"] } }\n')
  assert.equal(read(dir, `business-ui/vendor/${tgz("audit")}`), "old")
  assert.equal(read(dir, "business-ui/AI_GUIDE.md"), "# 前のガイド\n")
  for (const word of ["review がないので", "--from のものと違う", "独立レビューの手順がない"]) assert.ok(notes.some((n) => n.includes(word)), word)
  // 審査の手順はあるが、段階的開示のない版のガイド
  writeFileSync(join(dir, "business-ui/AI_GUIDE.md"), "## 別のAIに審査してもらう\n")
  assert.ok(run(dir, ["audit", "guide"]).notes.some((n) => n.includes("段階的開示")))
  assert.equal(read(dir, "business-ui/AI_GUIDE.md"), "## 別のAIに審査してもらう\n")
})

const FONT_IMPORTS = ["geist", "geist-mono", "noto-sans-jp"].map((f) => `@import "@fontsource-variable/${f}/index.css";`)
const importsOf = (dir) => read(dir, "business-ui.css").split("\n").filter((l) => l.startsWith("@import"))

test("fonts だけでも入り、読み込みとライセンス表示を案内する", () => {
  const dir = temp(), { notes } = run(dir, ["fonts"])
  assert.deepEqual(pkg(dir).dependencies, { "@fontsource-variable/geist": "^6.0.0", "@fontsource-variable/geist-mono": "^6.0.0", "@fontsource-variable/noto-sans-jp": "^6.0.0" })
  assert.equal(pkg(dir).devDependencies, undefined)
  assert.deepEqual(importsOf(dir), FONT_IMPORTS)
  assert.ok(notes.some((n) => /入口で読み込み.*font-family: "Geist Variable", "Geist", "Noto Sans JP Variable"/.test(n)))
  assert.ok(notes.some((n) => /OFL-1\.1 の著作権表示とライセンス文/.test(n)))
  assert.deepEqual(run(dir, ["fonts"]).writes, [])
})

test("fonts は、後から足しても tokens や variables の読み込みより前に並ぶ", () => {
  const tailwind = temp()
  run(tailwind, ["andon"])
  run(tailwind, ["fonts"])
  assert.deepEqual(importsOf(tailwind), [...FONT_IMPORTS, '@import "tailwindcss";', '@import "@yumd/business-ui-tokens/tokens.css";', '@import "@yumd/business-ui-tokens/base.css";', '@import "@yumd/business-ui-react/styles.css";'])
  const plain = temp(), { notes } = run(plain, ["variables", "fonts"])
  assert.deepEqual(importsOf(plain), [...FONT_IMPORTS, '@import "@yumd/business-ui-tokens/variables.css";'])
  assert.ok(notes.some((n) => n.includes("font-family: var(--font-sans)")))
  // @import の後に規則を書いても、範囲の中は @import だけ
  for (const dir of [tailwind, plain]) assert.ok(read(dir, "business-ui.css").split("\n").filter(Boolean).every((l) => l.startsWith("@import") || l.startsWith("/*")))
})

test("今ある @fontsource の版は変えない", () => {
  const dir = temp()
  writeFileSync(join(dir, "package.json"), '{ "dependencies": { "@fontsource-variable/geist": "5.0.0" } }')
  run(dir, ["fonts"])
  assert.equal(pkg(dir).dependencies["@fontsource-variable/geist"], "5.0.0")
})

test("guide はデザイン仕様も置き、AGENTS.md とガイドから参照できる。前の版のガイドには更新を知らせる", () => {
  const dir = temp()
  const noted = (notes) => notes.some((n) => n.includes("デザイン仕様（フォント、色、基礎の値）を参照する手順がない"))
  assert.ok(!noted(run(dir, ["guide"]).notes))
  assert.ok(!noted(run(dir, ["guide"]).notes))
  assert.equal(read(dir, "business-ui/DESIGN_SPEC.md"), readFileSync(new URL("../init/guide/DESIGN_SPEC.md", import.meta.url), "utf8"))
  assert.match(read(dir, "AGENTS.md"), /npm run -s business-ui -- design[\s\S]*business-ui\/DESIGN_SPEC\.md/)
  const guide = read(dir, "business-ui/AI_GUIDE.md")
  for (const word of ["DESIGN_SPEC.md", "--features fonts", "data-color", "data-theme", "OFL-1.1", "shadcn", "business-ui-audit contrast", "audit:verify"]) assert.ok(guide.includes(word), word)
  const old = guide.replaceAll("デザイン仕様を参照する", "")
  writeFileSync(join(dir, "business-ui/AI_GUIDE.md"), old)
  assert.ok(noted(run(dir, ["guide"]).notes))
  assert.equal(read(dir, "business-ui/AI_GUIDE.md"), old)
})
