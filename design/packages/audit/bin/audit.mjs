#!/usr/bin/env node
// 使い方は README.md。終了コードは 0=不適合なし、1=不適合あり、2=指定の誤りや実行できない状態
import { existsSync, readFileSync } from "node:fs"
import { relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { auditScreens, checkChoices, checkClasses, checkComponents, checkContrast, checkSource, collectFiles, createReporter, DEFAULT_PRESETS, launch, selfTest, summarizeScreens } from "../src/index.mjs"

const usage = `使い方:
  business-ui-audit code [場所…]      ソースコードを調べる
  business-ui-audit screen [URL…]     起動中の画面を開いて調べる
  business-ui-audit contrast <CSS>    @business-ui/tokens の色名を使うCSSのコントラスト比を調べる
  business-ui-audit self-test         検査そのものが働くかを確かめる
指定:
  --config <ファイル>  省くと、今のフォルダの business-ui.audit.config.mjs
  --preset <組,組>     wording,input,visual,tokens,components`

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { config: { type: "string" }, preset: { type: "string" }, help: { type: "boolean", short: "h" } } })
  const [command, ...args] = positionals
  if (values.help || !command) { console.log(usage); return values.help ? 0 : 2 }
  const root = process.cwd()
  const file = resolve(root, values.config ?? "business-ui.audit.config.mjs")
  if (values.config && !existsSync(file)) throw new Error(`設定がない: ${file}`)
  const config = existsSync(file) ? (await import(pathToFileURL(file).href)).default : {}

  if (command === "code") {
    const { include = ["src"], extensions = ["ts", "tsx", "js", "jsx", "css", "vue", "svelte"], exclude = ["tokens.css"], presets = DEFAULT_PRESETS, extraRules = [], screens, components, contrast, builtCss, messages } = config.code ?? {}
    const targets = args.length ? args : include
    const files = collectFiles(root, targets, { extensions, exclude })
    if (!files.length) throw new Error("調べるファイルがない")
    const reporter = createReporter()
    // 画面のコードの場所は、省くと調べる場所。"./src" や絶対パスでも、ファイル名と同じ形にそろえて比べる
    const scope = (screens ?? targets).map((s) => relative(root, resolve(root, s)).replaceAll("\\", "/"))
    const isScreen = (name) => scope.some((s) => s === "" || name === s || name.startsWith(`${s}/`))
    const active = values.preset?.split(",") ?? presets
    if ((components || active.includes("components")) && !files.some((f) => isScreen(f.name))) {
      // 場所の指定が違うまま、何も調べずに適合にしない
      if (!args.length) throw new Error(`screens に当たるファイルがない: ${scope.join("、")}`)
      console.log("部品の使い方: 指定した場所に画面のコード（screens）がないので、調べていない")
    }
    if (contrast) checkContrast(readFileSync(resolve(root, contrast), "utf8"), { fail: reporter.fail, file: contrast })
    checkSource({ files, fail: reporter.fail, presets: active, extraRules, isScreen, messages })
    const provisional = checkChoices(root, { fail: reporter.fail })
    if (provisional) console.log(`仮決めの操作の案: ${provisional}件（利用者に確かめる。business-ui choices で見る）`)
    if (components) {
      const { originals } = checkComponents({ files: files.filter((f) => isScreen(f.name) && /\.[jt]sx$/.test(f.name)), fail: reporter.fail, ...components })
      if (originals.length) console.log(`意図して自作した部分: ${originals.length}か所\n${originals.map((o) => `    ${o}`).join("\n")}`)
    }
    if (builtCss && !checkClasses({ files, cssDir: resolve(root, builtCss), fail: reporter.fail })) console.log("クラスの照合: 省略（ビルドしたCSSがない）")
    console.log(`コード: ${files.length}ファイルを検査`)
    console.log(reporter.failures ? `\n${reporter.failures}件の不適合` : "\n不適合なし")
    return reporter.failures ? 1 : 0
  }

  if (command === "contrast") {
    if (!args.length) throw new Error("調べるCSSを指定してください")
    const reporter = createReporter()
    for (const a of args) checkContrast(readFileSync(resolve(root, a), "utf8"), { fail: reporter.fail, file: a })
    console.log(reporter.failures ? `\n${reporter.failures}件の不適合` : "\n不適合なし")
    return reporter.failures ? 1 : 0
  }

  if (command === "screen") {
    const { pages = [], states = {}, ignoreRules = [] } = config.screen ?? {}
    // URLを渡したら、その画面だけを調べる。設定に同じURLがあれば、その id と開き方を使う
    const chosen = args.length ? args.map((url) => pages.find((p) => p.url === url || p.id === url) ?? { id: url, url }) : pages
    if (!chosen.length) throw new Error("調べる画面がない。URLを指定するか、設定の screen.pages に書く")
    for (const p of chosen) if (!/^(?:https?|file|data):/.test(p.url)) throw new Error(`URLではない: ${p.url}`)
    const browser = await launch()
    try {
      const result = await auditScreens({ browser, pages: chosen, states, ignoreRules })
      summarizeScreens({ count: chosen.length, ...result })
      return result.failures ? 1 : 0
    } finally { await browser.close() }
  }

  if (command === "self-test") {
    const browser = await launch()
    try { return (await selfTest({ browser })) ? 1 : 0 } finally { await browser.close() }
  }

  throw new Error(`知らない命令: ${command}`)
}

try { process.exitCode = await main() } catch (e) { console.error(`NG  ${e.message.split("\n")[0]}`); process.exitCode = 2 }
