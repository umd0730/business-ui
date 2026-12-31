import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { build, toBase } from "../tokens/build.mjs"
import { tempDir } from "./temp.mjs"

const out = tempDir("bui-tokens-")
build(out)
const read = (f) => readFileSync(join(out, f), "utf8")
const count = (s, c) => s.split(c).length - 1

test("tokens.css は正本のまま", () => assert.equal(read("tokens.css"), readFileSync(new URL("../../ui/styles/tokens.css", import.meta.url), "utf8")))

test("base.css は、ほかのファイルを読み込まない", () => {
  assert.doesNotMatch(read("base.css"), /^@import/m)
  assert.match(read("base.css"), /\.press/)
})

test("variables.css は、Tailwind の書き方を含まない", () => {
  const css = read("variables.css")
  assert.doesNotMatch(css, /@theme|--\*:/)
  assert.equal(count(css, "{"), count(css, "}"))
  assert.match(css, /--color-brand: light-dark\(/)
  assert.match(css, /@keyframes ui-spin/)
  assert.match(css, /\[data-color="slate"\]/)
})

test("tokens.json は、明暗とアプリの色を持つ", () => {
  const { tokens, themes } = JSON.parse(read("tokens.json"))
  assert.equal(tokens["--color-bg"].light, "oklch(0.955 0.004 255)")
  assert.equal(tokens["--spacing-4"], "1rem")
  assert.deepEqual(Object.keys(themes), ["violet", "wisteria", "white", "azure", "slate"])
})

test("base.css は、部品見本の指定と汎用の部品のクラスを持たず、hover の条件を上書きしない", () => {
  const css = read("base.css")
  assert.doesNotMatch(css, /data-preview|@custom-variant/)
  assert.doesNotMatch(css, /\.(?:field|thumb|glide|knob|hold-fill|rolling|edge-x|edge-y)(?![\w-])/)
  assert.equal(count(css, "{"), count(css, "}"))
  for (const name of [".press", ".morph", ".band", ".mark", ".hatch", ".ticks", ".focus-inset", ":focus-visible", "prefers-reduced-motion"]) assert.ok(css.includes(name), name)
  // Windows の改行でも同じ結果になる
  const globals = readFileSync(new URL("../../ui/styles/globals.css", import.meta.url), "utf8")
  assert.equal(toBase(globals.replaceAll("\n", "\r\n")).replaceAll("\r\n", "\n").replace(/\n{2,}/g, "\n"), css.replace(/\n{2,}/g, "\n"))
})

test("variables.css だけでも、data-theme で明暗を固定できる", () => {
  for (const theme of ["light", "dark"]) assert.ok(read("variables.css").includes(`:root[data-theme="${theme}"] { color-scheme: ${theme}; }`), theme)
})

test("exports を読まない読み込みでも variables.css が見つかる", () => {
  assert.match(readFileSync(new URL("../tokens/variables.css", import.meta.url), "utf8"), /^@import "\.\/dist\/variables\.css";$/m)
  assert.ok(JSON.parse(readFileSync(new URL("../tokens/package.json", import.meta.url), "utf8")).files.includes("variables.css"))
})
