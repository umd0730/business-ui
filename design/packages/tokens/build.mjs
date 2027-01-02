// 配布するCSSを、デザインシステムの正本から作る。正本は design/ui/styles。dist は直接直さない
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { designSpec } from "./design-spec.mjs"

const here = fileURLToPath(new URL(".", import.meta.url))
const source = join(here, "../../ui/styles")

/** { から対応する } までの中身と、その次の位置 */
function block(css, open) {
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++
    else if (css[i] === "}" && !--depth) return [css.slice(open + 1, i), i + 1]
  }
  throw new Error("tokens.css の { と } が対応していない")
}

/** Tailwind の @theme を、どのCSSからも使える :root の変数にする */
export function toVariables(css) {
  const declarations = [], keyframes = []
  let rest = css.replace(/\/\*[\s\S]*?\*\//g, "")
  for (let at = rest.indexOf("@theme"); at >= 0; at = rest.indexOf("@theme")) {
    const [body, end] = block(rest, rest.indexOf("{", at))
    let inner = body
    for (let k = inner.indexOf("@keyframes"); k >= 0; k = inner.indexOf("@keyframes")) {
      const [, after] = block(inner, inner.indexOf("{", k))
      keyframes.push(inner.slice(k, after))
      inner = inner.slice(0, k) + inner.slice(after)
    }
    declarations.push(...inner.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("--*")))
    rest = rest.slice(0, at) + rest.slice(end)
  }
  // 端末の設定に従い、data-theme で明暗を固定できる
  const theme = ["light", "dark"].map((t) => `:root[data-theme="${t}"] { color-scheme: ${t}; }`).join("\n")
  return `:root {\n  color-scheme: light dark;\n${declarations.map((l) => `  ${l}`).join("\n")}\n}\n${theme}\n\n${rest.trim()}\n\n${keyframes.join("\n")}\n`
}

/** 変数の名前と値。light-dark() の色は、明暗に分ける */
export function toJson(css) {
  const read = (body) => Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => {
    const both = value.match(/^light-dark\((oklch\([^)]*\)), (oklch\([^)]*\))\)$/)
    return [name, both ? { light: both[1], dark: both[2] } : value.trim()]
  }))
  const variables = toVariables(css)
  const tokens = read(block(variables, variables.indexOf("{"))[0])
  const themes = Object.fromEntries([...variables.matchAll(/\[data-color="(\w+)"\] \{([^}]*)\}/g)].map(([, id, body]) => [id, read(body)]))
  return { tokens, themes }
}

/** 汎用の部品（選択の背景、つまみ、桁送り、長押しなど）だけが使うクラス。配らない */
const CATALOG_ONLY = /\.(?:field|thumb|glide|knob|hold-fill|rolling|rolling-unit|edge-x|edge-y)(?![\w-])/

/**
 * globals.css から、配る下地を作る。部品見本のための指定（data-preview と、hover と active の上書き）は落とす。
 * 上書きを残すと、Tailwind の hover: から @media (hover: hover) が外れ、触る画面で指を離しても色が残る
 */
export function toBase(globals) {
  const css = globals
    .replace(/^\/\* 部品見本.*\*\/\r?\n/m, "")
    .replace(/^(?:@import|@custom-variant) .*\r?\n/gm, "")
    .replace(/,[ \t]*\.?[\w-]*\[data-preview="[\w-]+"\]/g, "")
    .replace("*:not(.hold-fill)", "*")
    .replace("遅くし、長押しの進み具合は残す", "遅くする")
    // 入れ子のない規則を、直前のコメントと一緒に取り出し、見本とカタログ専用なら落とす
    .replace(/^[ \t]*(?:\/\*(?:(?!\*\/)[\s\S])*\*\/\s*)?([^{}\/;\s][^{};\n]*)\{[^{}]*\}\r?\n/gm, (rule, selector) => (CATALOG_ONLY.test(selector) ? "" : rule))
  const left = css.match(/data-preview|@custom-variant/)?.[0] ?? css.match(CATALOG_ONLY)?.[0]
  if (left) throw new Error(`globals.css の書き方が変わった。tokens/build.mjs を直す: ${left}`)
  return `/* tailwindcss と tokens.css の後に読み込む。下地、フォーカス、部品が使うCSSクラス */\n${css.replace(/\n{3,}/g, "\n\n").trimStart()}`
}

/** 正本の3ファイルから、フォント、色、寸法、動き、設計原則を1つの JSON にする。init も同じ関数で作る */
export function toDesignSpec(tokensCss, globalsCss, indexTs) {
  return designSpec({ css: tokensCss, ...toJson(tokensCss), base: toBase(globalsCss).replaceAll("\r\n", "\n"), index: indexTs })
}

/** 配る design-spec.json の中身 */
export const designSpecJson = () => `${JSON.stringify(toDesignSpec(...["tokens.css", "globals.css", "index.ts"].map((f) => readFileSync(join(source, f), "utf8"))), null, 2)}\n`

export function build(out = join(here, "dist")) {
  const tokens = readFileSync(join(source, "tokens.css"), "utf8")
  const globals = readFileSync(join(source, "globals.css"), "utf8")
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true })
  writeFileSync(join(out, "tokens.css"), tokens)
  writeFileSync(join(out, "base.css"), toBase(globals))
  writeFileSync(join(out, "variables.css"), toVariables(tokens))
  writeFileSync(join(out, "tokens.json"), `${JSON.stringify(toJson(tokens), null, 2)}\n`)
  writeFileSync(join(out, "design-spec.json"), designSpecJson())
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) build()
