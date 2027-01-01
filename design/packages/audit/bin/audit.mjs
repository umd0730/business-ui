#!/usr/bin/env node
// 使い方は README.md。終了コードは 0=不適合なし、1=不適合あり、2=指定の誤りや実行できない状態
import { existsSync, readFileSync } from "node:fs"
import { relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { gate, preflight, prepare, record, runAdapter, signFile } from "../src/review/index.mjs"
import { auditScreens, checkChoices, checkClasses, checkComponents, checkContrast, checkSource, collectFiles, createReporter, DEFAULT_PRESETS, launch, selfTest, summarizeScreens } from "../src/index.mjs"

const usage = `使い方:
  business-ui-audit code [場所…]      ソースコードを調べる
  business-ui-audit screen [URL…]     起動中の画面を開いて調べる
  business-ui-audit contrast <CSS>    @yumd/business-ui-tokens の色名を使うCSSのコントラスト比を調べる
  business-ui-audit self-test         検査そのものが働くかを確かめる
  business-ui-audit review prepare    別のAIに審査してもらう資料を作る
  business-ui-audit review record [結果.json]   審査の結果を検証して記録する
  business-ui-audit review run --adapter <ファイル>   自分で用意したアダプターで審査する
  business-ui-audit review sign [結果.json]     信頼するCIで、結果に署名する（strict）
  business-ui-audit verify            機械の監査と、独立レビューの最終確認
指定:
  --config <ファイル>  省くと、今のフォルダの business-ui.audit.config.mjs
  --preset <組,組>     wording,input,visual,tokens,components（code だけ）
  --author-session <ID>  review prepare で、実装した側の会話のID
  --key <ファイル>     review sign の秘密鍵`

function code(root, config, args, preset) {
  const { include = ["src"], extensions = ["ts", "tsx", "js", "jsx", "css", "vue", "svelte"], exclude = ["tokens.css"], presets = DEFAULT_PRESETS, extraRules = [], screens, components, contrast, builtCss, messages } = config.code ?? {}
  const targets = args.length ? args : include
  const files = collectFiles(root, targets, { extensions, exclude })
  if (!files.length) throw new Error("調べるファイルがない")
  const reporter = createReporter()
  // 画面のコードの場所は、省くと調べる場所。"./src" や絶対パスでも、ファイル名と同じ形にそろえて比べる
  const scope = (screens ?? targets).map((s) => relative(root, resolve(root, s)).replaceAll("\\", "/"))
  const isScreen = (name) => scope.some((s) => s === "" || name === s || name.startsWith(`${s}/`))
  const active = preset?.split(",") ?? presets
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

async function screen(config, args, allowed) {
  const { pages = [], states = {}, ignoreRules = [] } = config.screen ?? {}
  // URLを渡したら、その画面だけを調べる。設定に同じURLがあれば、その id と開き方を使う
  const chosen = args.length ? args.map((url) => pages.find((p) => p.url === url || p.id === url) ?? { id: url, url }) : pages
  if (!chosen.length) throw new Error("調べる画面がない。URLを指定するか、設定の screen.pages に書く")
  for (const p of chosen) if (!/^(?:https?|file|data):/.test(p.url)) throw new Error(`URLではない: ${p.url}`)
  const browser = await launch()
  try {
    const result = await auditScreens({ browser, pages: chosen, states, ignoreRules, allowed })
    summarizeScreens({ count: chosen.length, ...result })
    return result.failures ? 1 : 0
  } finally { await browser.close() }
}

async function review(options, [action, ...args], values) {
  const allowed = { prepare: 0, record: 1, run: 0, sign: 1 }
  if (!Object.hasOwn(allowed, action ?? "")) throw new Error(`review の後は ${Object.keys(allowed).join("、")} のどれか`)
  if (args.length > allowed[action]) throw new Error(`review ${action} の指定が多い: ${args.join(" ")}`)
  if (action === "prepare") { await prepare({ ...options, authorSession: values["author-session"] }); return 0 }
  if (action === "record") return record({ ...options, file: args[0] })
  if (action === "sign") return signFile({ ...options, file: args[0], key: values.key })
  if (!values.adapter) throw new Error("--adapter <ファイル> を指定する")
  return runAdapter({ ...options, adapter: values.adapter })
}

/** 機械の監査と独立レビューを続けて確かめる。片方が不適合でも、残りを調べて一度に知らせる */
async function verify(options, config) {
  // 審査の設定、撮る場所、strict の鍵の誤りは、画面を開く前に知らせる。審査するときは、監査も手元の外へ移らせない
  const { allowed } = preflight(options)
  console.log("== コードの監査")
  const results = [code(options.root, config, [], undefined)]
  console.log("\n== 画面の監査")
  results.push(await screen(config, [], allowed))
  console.log("\n== 独立レビュー")
  results.push(await gate(options))
  const failed = Math.max(...results)
  console.log(failed ? "\nverify: 不合格" : "\nverify: 合格")
  return failed
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { config: { type: "string" }, preset: { type: "string" }, "author-session": { type: "string" }, adapter: { type: "string" }, key: { type: "string" }, help: { type: "boolean", short: "h" } } })
  const [command, ...args] = positionals
  if (values.help || !command) { console.log(usage); return values.help ? 0 : 2 }
  const root = process.cwd()
  const file = resolve(root, values.config ?? "business-ui.audit.config.mjs")
  if (values.config && !existsSync(file)) throw new Error(`設定がない: ${file}`)
  const config = existsSync(file) ? (await import(pathToFileURL(file).href)).default : {}

  const options = { root, config, configFile: file }
  if (command === "review") return review(options, args, values)
  if (command === "verify") {
    // 一部だけを調べて合格にしない
    if (args.length || values.preset) throw new Error("verify は、場所や組を指定せず、設定のすべてを調べる")
    return verify(options, config)
  }

  if (command === "code") return code(root, config, args, values.preset)

  if (command === "contrast") {
    if (!args.length) throw new Error("調べるCSSを指定してください")
    const reporter = createReporter()
    for (const a of args) checkContrast(readFileSync(resolve(root, a), "utf8"), { fail: reporter.fail, file: a })
    console.log(reporter.failures ? `\n${reporter.failures}件の不適合` : "\n不適合なし")
    return reporter.failures ? 1 : 0
  }

  if (command === "screen") return screen(config, args)

  if (command === "self-test") {
    const browser = await launch()
    try { return (await selfTest({ browser })) ? 1 : 0 } finally { await browser.close() }
  }

  throw new Error(`知らない命令: ${command}`)
}

try { process.exitCode = await main() } catch (e) { console.error(`NG  ${e.message.split("\n")[0]}`); process.exitCode = 2 }
