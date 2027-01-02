import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { plan } from "../init/bin/init.mjs"
import { TOPICS } from "../init/bin/design.mjs"
import { run } from "../init/bin/business-ui.mjs"
import { outputs } from "../init/build-design-spec.mjs"
import { build, toDesignSpec, toJson } from "../tokens/build.mjs"
import { pick } from "../tokens/design-spec.mjs"
import { tempDir } from "./temp.mjs"

const file = (path) => readFileSync(new URL(path, import.meta.url), "utf8")
const [css, globals, index] = ["tokens.css", "globals.css", "index.ts"].map((f) => file(`../../ui/styles/${f}`))
const spec = toDesignSpec(css, globals, index)
const COLORS = ["blue", "violet", "wisteria", "white", "azure", "slate"]
const ROLES = ["brand", "brand-hover", "brand-active", "selected", "primary", "primary-hover", "primary-active", "primary-border", "on-primary", "check", "check-border", "on-check", "focus"]
const cwd = tempDir("bui-design-")
const design = (...args) => run(["design", ...args], { cwd })
const json = (...args) => JSON.parse(design(...args, "--json"))

test("仕様は、正本の全トークンを、正本と同じ値で持つ", () => {
  const { tokens } = toJson(css), found = {}
  // トークンを持つ場所を全部たどり、名前ごとに値を集める
  const walk = (node) => {
    if (!node || typeof node !== "object") return
    if (typeof node.token === "string") (found[node.token] ??= []).push(node)
    Object.values(node).forEach(walk)
  }
  walk({ ...spec, colors: { ...spec.colors, appColors: spec.colors.appColors.find((c) => c.default) } })
  const separate = { "--default-transition-duration": spec.motion.default.duration, "--default-transition-timing-function": spec.motion.default.easing }
  for (const t of spec.fonts.typography) separate[`${t.token}--line-height`] = String(t.lineHeight)
  for (const [name, value] of Object.entries(tokens)) {
    if (name in separate) { assert.equal(separate[name], value, name); continue }
    const entry = found[name]?.[0]
    assert.ok(entry, `${name} がない`)
    if (typeof value === "object") assert.deepEqual({ light: entry.light, dark: entry.dark }, value, name)
    else if (entry.useToken) assert.equal(`var(${entry.useToken})`, value, name)
    else if (/^var\(/.test(value)) assert.ok(entry.light && entry.dark && !entry.light.includes("var("), name)
    else assert.equal(String(entry.value ?? entry.size ?? entry.light), value, name)
  }
})

test("アプリの色6色は、全部の役割の明暗を、参照を残さずに持つ", () => {
  const { tokens, themes } = toJson(css)
  assert.deepEqual(spec.colors.appColors.map((c) => c.id), COLORS)
  for (const c of spec.colors.appColors) {
    assert.deepEqual(c.tokens.map((t) => t.name), ROLES)
    for (const t of c.tokens) {
      for (const mode of ["light", "dark"]) assert.match(t[mode], /^(?:oklch\([^()]+\)|transparent)$/, `${c.id} ${t.name}`)
      const own = (themes[c.id] ?? {})[t.token] ?? (c.default ? tokens[t.token] : undefined)
      if (typeof own === "object") assert.deepEqual({ light: t.light, dark: t.dark }, own, `${c.id} ${t.name}`)
    }
  }
  const of = (id, name) => spec.colors.appColors.find((c) => c.id === id).tokens.find((t) => t.name === name).light
  // 主ボタンは brand に、白のチェックは自分の brand に従う
  assert.equal(of("violet", "primary"), "oklch(0.54 0.18 288)")
  assert.equal(of("white", "check"), of("white", "brand"))
  assert.notEqual(of("white", "primary"), of("white", "brand"))
  assert.equal(of("wisteria", "check-border"), of("wisteria", "primary-border"))
})

test("正本が変わって仕様に入らないものがあれば、止める", () => {
  const add = (line) => css.replace("  --color-text:", `  ${line}\n  --color-text:`)
  const broken = [
    [add("--color-new: light-dark(oklch(1 0 0), oklch(0 0 0)); /* 新しい */"), /分類する: --color-new/],
    [add("--blur-new: 4px; /* 新しい */"), /分類する: --blur-new/],
    [add("--spacing-5: 1.25rem;"), /--spacing-5 の用途がない/],
    [add("--animate-slow: ui-open 400ms; /* 遅い */"), /--animate-slow が上限の 200ms を超える/],
    [css.replace(/^ {2}--color-scrim:.*\n/m, ""), /--color-scrim がない/],
    [`${css}\n[data-color="rose"] {\n  --color-brand: light-dark(oklch(0.5 0.1 10), oklch(0.7 0.1 10));\n}\n`, /アプリの色 rose/],
    [css.replace('[data-color="slate"]', '[data-color="dark-slate"]'), /アプリの色 dark-slate/],
    [css.replace('[data-color="slate"] {', '[data-color="slate"] {\n  --color-bg: light-dark(oklch(1 0 0), oklch(0 0 0));'), /役割のわからない色.*--color-bg/],
  ]
  for (const [changed, message] of broken) {
    assert.notEqual(changed, css, String(message))
    assert.throws(() => toDesignSpec(changed, globals, index), message)
  }
  assert.throws(() => toDesignSpec(css, globals, `${index}import "@fontsource/roboto/400.css"\n`), /@fontsource\/roboto/)
  assert.throws(() => toDesignSpec(css, globals, index.replace('@fontsource-variable/geist/index.css', "@fontsource-variable/geist/wght.css")), /太さが/)
})

test("Windows の改行でも、同じ仕様になる", () => {
  const windows = [css, globals, index].map((s) => s.replaceAll("\n", "\r\n"))
  assert.deepEqual(toDesignSpec(...windows), spec)
})

test("影の light-dark() は、入れ子を含めて片方に決まる", () => {
  assert.equal(pick("0 0 light-dark(oklch(0.2 0.02 260 / 0.09), oklch(1 0 0 / 0.08)), inset light-dark(transparent, red)", "dark"), "0 0 oklch(1 0 0 / 0.08), inset red")
  for (const s of spec.shadows.tokens) for (const mode of ["light", "dark"]) assert.doesNotMatch(s[mode], /light-dark/)
})

test("tokens と init の仕様、init の文書は、正本から作ったものと一致する", () => {
  const out = tempDir("bui-spec-")
  build(out)
  const made = outputs()
  assert.deepEqual(JSON.parse(made["catalog/design-spec.json"]), spec)
  assert.equal(readFileSync(`${out}/design-spec.json`, "utf8"), made["catalog/design-spec.json"])
  for (const [name, content] of Object.entries(made)) assert.equal(file(`../init/${name}`).replaceAll("\r\n", "\n"), content, `${name} が古い。npm run build:packages を実行する`)
  // 文書にも、全部の色の値が入る
  for (const c of spec.colors.appColors) for (const t of c.tokens) assert.ok(made["guide/DESIGN_SPEC.md"].includes(t.light), `${c.id} ${t.name}`)
})

test("手で書いた説明は、正本の文書と食い違わない", () => {
  const doc = file("../../DESIGN.md"), andon = file("../../ANDON_SPEC.md"), root = JSON.parse(file("../../../package.json"))
  for (const c of spec.colors.appColors) assert.match(doc, new RegExp(`\\| \`${c.id}\` \\| ${c.name}[^|]*\\| ${c.audience} \\|`), c.id)
  for (const p of spec.principles.subtraction) assert.ok(doc.includes(`**${p.name}** ${p.rule}`), p.name)
  for (const m of spec.motion.meanings) assert.ok(doc.includes(`| ${m.meaning} |`), m.meaning)
  for (const r of spec.spacing.relations) assert.ok(doc.includes(`| ${r.relation} | ${r.px} |`), r.relation)
  for (const t of spec.fonts.typography.filter((x) => x.readableDistance)) assert.match(andon, new RegExp(`\\| \`${t.class}\` \\| 高さの${t.heightPercent}% \\|[^|]*\\| ${t.readableDistance} \\|`))
  for (const s of spec.andon.screens) assert.ok(andon.includes(`| ${s.size} | ${s.heightMeters}m | 約${s.nameMeters}m | 約${s.numberMeters}m |`), s.size)
  for (const s of spec.andon.states) assert.match(andon, new RegExp(`\\| \`${s.kind}\` \\|[^|]*\\|[^|]*\\| ${s.word} \\|`), s.kind)
  for (const p of spec.fonts.packages) assert.equal(root.dependencies[p.name], p.range)
  assert.equal(spec.spacing.steps.filter((s) => s.step).length, 7)
  assert.equal(spec.andon.blink.hz, 0.7)
})

test("design は、どの項目も文と JSON で出る", () => {
  const overview = design()
  for (const word of [...Object.keys(TOPICS), ...COLORS, "Geist Variable", "Noto Sans JP Variable", "BIZ UDPGothic", "business-ui/DESIGN_SPEC.md", "参照して作る手順"]) assert.ok(overview.includes(word), word)
  assert.deepEqual(Object.keys(json().topics), ["fonts", "colors", "layout", "motion", "andon", "principles"])
  assert.deepEqual(json().colors, spec.colors)
  const expected = {
    fonts: ["@fontsource-variable/geist", "@fontsource-variable/geist-mono", "@fontsource-variable/noto-sans-jp", "font-semibold", "tracking-*", "OFL-1.1", "1.65", "auto-phrase", "-0.02em", '@import "@fontsource-variable/geist/index.css";'],
    colors: ["border-control", "text-muted", ...COLORS, "danger-subtle", "state-setup", "andon-stop-dim", "muted-foreground", "business-ui-audit contrast", "4.5:1"],
    layout: ["--spacing-12", "--flex-basis-field-md", "--size-check", "--radius-overlay", "--shadow-knob-held", "--z-index-toast", "75rem（1200px）"],
    motion: ["200ms", "--ease-roll", "--transition-duration-hold", "animate-andon-blink", "ぴったり合った", "prefers-reduced-motion"],
    andon: ["andon-hero", "画面の高さ × 87", "0.7回", "ΔE 9", "12台", "6文字以内", "信号灯"],
    principles: ["引く", "Ctrl+Z", "isComposing", "2027/03/05", "見積前"],
  }
  for (const [topic, words] of Object.entries(expected)) {
    const text = design(topic)
    for (const word of words) assert.ok(text.includes(word), `${topic}: ${word}`)
    assert.ok(Object.keys(json(topic)).length, topic)
  }
  assert.deepEqual(json("fonts"), spec.fonts)
  assert.deepEqual(Object.keys(json("layout")), ["spacing", "sizing", "radius", "shadows", "zIndex", "breakpoints"])
  // 壊れた文面（値の取り違え）を出さない
  for (const text of [overview, ...Object.keys(TOPICS).map((t) => design(t))]) assert.doesNotMatch(text, /undefined|NaN|\[object/)
  assert.match(run(["--help"]), /design \[fonts\|colors[\s\S]*--color <blue\|violet\|wisteria\|white\|azure\|slate>/)
})

test("design colors --color は、その色の全部の値と設定の例を出す", () => {
  for (const id of COLORS) {
    const color = spec.colors.appColors.find((c) => c.id === id), text = design("colors", "--color", id)
    assert.deepEqual(json("colors", "--color", id), color)
    assert.ok(text.includes(`<html data-color="${id}">`))
    for (const t of color.tokens) assert.ok(text.includes(`| \`${t.name}\` | \`${t.light}\` | \`${t.dark}\` |`), `${id} ${t.name}`)
  }
})

test("design/ui を持つプロジェクトでは、正本の場所を案内する", () => {
  const root = fileURLToPath(new URL("../../..", import.meta.url))
  assert.match(run(["design"], { cwd: root }), /正本は design\/ui\/styles\/tokens\.css/)
  assert.equal(run(["design", "fonts"], { cwd: root }), design("fonts"))
})

test("誤った指定は、理由を示して終了コード2にする", () => {
  const cli = fileURLToPath(new URL("../init/bin/business-ui.mjs", import.meta.url))
  for (const [args, message] of [
    [["design", "typography"], /知らない項目: typography/],
    [["design", "toString"], /知らない項目/],
    [["design", "colors", "--color", "red"], /知らない色: red.*violet/],
    [["design", "colors", "--color="], /知らない色/],
    [["design", "fonts", "--color", "blue"], /--color は design colors/],
    [["design", "--color", "blue"], /--color は design colors/],
    [["search", "ボタン", "--color", "blue"], /--color は design colors/],
    [["design", "fonts", "colors"], /1つだけ/],
    [["design", "fonts", "--limit", "3"], /使えない指定: --limit/],
  ]) {
    const r = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" })
    assert.equal(r.status, 2, args.join(" "))
    assert.match(r.stderr, message)
    assert.equal(r.stdout, "")
  }
  // 正しい指定は 0
  assert.equal(spawnSync(process.execPath, [cli, "design", "colors", "--color", "slate", "--json"], { cwd }).status, 0)
})

test("init の fonts は、仕様と同じ版と読み込みを使う", () => {
  const { writes } = plan(tempDir("bui-design-fonts-"), ["fonts"])
  const written = (name) => writes.find((w) => w.file === name).content
  for (const p of spec.fonts.packages) {
    assert.equal(JSON.parse(written("package.json")).dependencies[p.name], p.range)
    for (const i of p.imports) assert.ok(written("business-ui.css").includes(`@import "${i}";`))
  }
})
