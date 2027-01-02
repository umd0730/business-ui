#!/usr/bin/env node
// 今あるプロジェクトか空のフォルダに、選んだ機能だけを足す。アプリの種類は聞かず、画面も構成も作らない。
// 何度実行してもよい。利用者が書いた内容は上書きせず、足せなかったものは最後に知らせる
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { createInterface } from "node:readline/promises"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { CHOICES_FILE, MODES, emptyStore, validateStore } from "./choices.mjs"
import { designSpec } from "./design.mjs"

const own = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"))

export const FEATURES = {
  audit: { label: "監査（ソースコードと実際の画面）と、別のAIによる独立レビュー" },
  tokens: { label: "デザイントークン（Tailwind CSS v4 とCSS変数）" },
  variables: { label: "デザイントークンのCSS変数だけ（Tailwind CSS v3 や、Tailwind を使わないアプリ）" },
  fonts: { label: "フォント（Geist、Geist Mono、Noto Sans JP。@fontsource-variable を npm から入れる）" },
  andon: { label: "現場表示の部品（React）", needs: ["tokens"] },
  charts: { label: "時間軸と管理値の図の部品（React）", needs: ["tokens"] },
  input: { label: "日本語の入力を受ける関数" },
  guide: { label: "AI実装ガイド、デザイン仕様、部品の検索、部品の分類、推奨OSS一覧" },
}
const guideFiles = [["guide/AI_GUIDE.md", "business-ui/AI_GUIDE.md"], ["guide/DESIGN_SPEC.md", "business-ui/DESIGN_SPEC.md"], ...["parts.json", "oss.json", "oss.schema.json"].map((f) => [`catalog/${f}`, `business-ui/${f}`])]
// 印は、コメントの先頭に書いたものだけ。本文で名前に触れた行を、範囲の端と取り違えない
const START = /^\s*(?:\/\*|\/\/|<!--)\s*business-ui:start\b/, END = /^\s*(?:\/\*|\/\/|<!--)\s*business-ui:end\b/
const marks = (name) => `business-ui:${name}`

export function resolveFeatures(names) {
  const chosen = new Set()
  const add = (name) => {
    if (!Object.hasOwn(FEATURES, name)) throw new Error(`知らない機能: ${name}（使えるのは ${Object.keys(FEATURES).join("、")}）`)
    for (const n of FEATURES[name].needs ?? []) add(n)
    chosen.add(name)
  }
  names.forEach(add)
  return Object.keys(FEATURES).filter((n) => chosen.has(n))
}

/**
 * 自動で書く範囲だけを置き換える。印がなければ undefined、そろっていなければ null。
 * 利用者の内容を消さないため、開始と終了が1つずつ順に並ぶときだけ置き換える
 */
function replaceBlock(text, block) {
  const lines = text.split("\n"), find = (re) => lines.flatMap((l, i) => (re.test(l) ? [i] : []))
  const from = find(START), to = find(END)
  if (!from.length && !to.length) return undefined
  if (from.length !== 1 || to.length !== 1 || to[0] <= from[0]) return null
  // 改行が CRLF のファイルは、CRLF のまま書く
  const cr = lines[from[0]].endsWith("\r") ? "\r" : ""
  return [...lines.slice(0, from[0]), ...block.split("\n").map((l) => l + cr), ...lines.slice(to[0] + 1)].join("\n")
}

/** リンク先のないリンクを通る場所へは書かない。普通のファイルに置き換わったり、途中で失敗したりする */
function assertWritable(target, file) {
  const parts = file.split("/")
  for (let n = 1; n <= parts.length; n++) {
    const path = join(target, ...parts.slice(0, n))
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() && !existsSync(path)) throw new Error(`${parts.slice(0, n).join("/")} のリンク先がない。直してから実行する`)
  }
}

/** 書く内容をすべて決めてから返す。ここではファイルを変えない */
export function plan(target, requested, { from, choiceMode } = {}) {
  if (from === "") throw new Error("--from には tgz のあるフォルダを指定する")
  if (choiceMode !== undefined && !Object.hasOwn(MODES, choiceMode)) throw new Error(`--choice-mode は ${Object.keys(MODES).join("、")} のどれか`)
  const writes = [], notes = [], kept = []
  const at = (f) => join(target, f)
  const read = (f) => (existsSync(at(f)) ? readFileSync(at(f), "utf8") : null)
  const json = read("package.json")
  let pkg
  try { pkg = json === null ? { name: basename(target).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-._]+|-+$/g, "") || "app", version: "0.0.0", private: true, type: "module" } : JSON.parse(json) }
  catch (e) { throw new Error(`package.json を読めない: ${e.message}`) }
  const declared = (name) => ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"].some((k) => pkg[k]?.[name])
  // パッケージ名が替わってもコマンド名は同じ。両方の版が入る前に、依存の移行を案内する
  const legacy = ["audit", "tokens", "react", "input", "init"].map((name) => `@business-ui/${name}`).filter(declared)
  if (legacy.length) throw new Error(`package.json に旧名の依存がある（${legacy.join("、")}）。旧名の依存を削除し、アプリの import を @yumd/business-ui-<名前> に直してから、もう一度 business-ui-init を実行する`)
  const features = resolveFeatures([...(pkg.businessUiFeatures ?? []), ...requested])
  const has = (f) => features.includes(f)
  if (choiceMode !== undefined && !has("guide")) throw new Error("--choice-mode は、guide の機能と一緒に指定する")

  // 版が合わないまま書くと、後の npm install が失敗して中途半端になる。書く前に止める
  const requireMajor = (name, major, why) => {
    const found = ["dependencies", "devDependencies", "peerDependencies"].map((k) => pkg[k]?.[name]).find(Boolean)
    const now = found?.match(/^\D*(\d+)/)?.[1]
    if (now && Number(now) < major) throw new Error(`${why}には ${name} ${major} 以降が要る（今は ${found}）。先に上げるか、この機能を外す`)
  }
  if (has("andon") || has("charts")) for (const name of ["react", "react-dom"]) requireMajor(name, 19, "業務部品（andon、charts）")
  if (has("tokens")) requireMajor("tailwindcss", 4, "tokens（Tailwind CSS v3 のアプリは variables）")

  /* ---------- package.json ---------- */
  const depend = (kind, name, version) => { if (!declared(name)) pkg[kind] = { ...pkg[kind], [name]: version } }
  const ours = (kind, name) => {
    if (!from) {
      depend(kind, name, own.version)
      return
    }
    const file = `${name.slice(1).replace("/", "-")}-${own.version}.tgz`
    const latest = join(from, file), vendored = `business-ui/vendor/${file}`
    if (declared(name)) {
      // 手元で同じ版を詰め直した場合、利用者が入れ直せるよう違いを知らせる
      if (existsSync(latest) && existsSync(at(vendored)) && !readFileSync(at(vendored)).equals(readFileSync(latest)))
        notes.push(`${vendored} が --from のものと違う。新しい tgz をそこへ写し、「npm install ${pkg.devDependencies?.[name] ? "--save-dev " : ""}./${vendored}」を実行する`)
      return
    }
    if (!existsSync(latest)) throw new Error(`--from のフォルダに ${file} がない`)
    writes.push({ file: vendored, content: readFileSync(latest) })
    depend(kind, name, `file:${vendored}`)
  }
  const script = (name, command) => {
    if (!pkg.scripts?.[name]) pkg.scripts = { ...pkg.scripts, [name]: command }
    else if (pkg.scripts[name] !== command) notes.push(`package.json の scripts.${name} は変えていない。必要なら「${command}」を足す`)
  }

  if (has("audit")) {
    ours("devDependencies", "@yumd/business-ui-audit")
    script("audit:ui", "business-ui-audit code")
    script("audit:screen", "business-ui-audit screen")
    script("audit:review:prepare", "business-ui-audit review prepare")
    script("audit:review:record", "business-ui-audit review record")
    script("audit:verify", "business-ui-audit verify")
  }
  if (has("tokens") || has("variables")) ours("dependencies", "@yumd/business-ui-tokens")
  if (has("tokens")) depend("devDependencies", "tailwindcss", "^4.3.0")
  // フォントの種類、版、読み込みは、デザイン仕様（正本の index.ts から作る）に合わせる
  const { families, packages: fontPackages } = designSpec().fonts
  if (has("fonts")) for (const { name, range } of fontPackages) depend("dependencies", name, range)
  if (has("input")) ours("dependencies", "@yumd/business-ui-input")
  // 部品の検索は、このパッケージ自身を開発の依存に入れて手元で動かす。アプリの実行時の依存にはしない
  if (has("guide")) { ours("devDependencies", own.name); script("business-ui", "business-ui") }
  if (has("andon") || has("charts")) {
    ours("dependencies", "@yumd/business-ui-react")
    for (const name of ["react", "react-dom"]) depend("dependencies", name, "^19.0.0")
    for (const name of ["@types/react", "@types/react-dom"]) depend("devDependencies", name, "^19.0.0")
  }
  pkg.businessUiFeatures = features
  const indent = json?.match(/^[ \t]+/m)?.[0] ?? 2
  writes.push({ file: "package.json", content: `${JSON.stringify(pkg, null, indent)}\n` })

  /* ---------- 自動で書く範囲を持つファイル ---------- */
  const managed = (file, block, initial, { append = false } = {}) => {
    const now = read(file)
    if (now === null) return writes.push({ file, content: initial })
    const next = replaceBlock(now, block)
    if (next) return writes.push({ file, content: next })
    if (next === null) return kept.push(`${file} は ${marks("start")} と ${marks("end")} の印がそろっていないので変えていない。印を直すか、次を足す:\n${block}`)
    if (append) {
      const eol = now.includes("\r\n") ? "\r\n" : "\n"
      return writes.push({ file, content: `${now.replace(/(?:\r?\n)+$/, "")}${eol}${eol}${block.replaceAll("\n", eol)}${eol}` })
    }
    kept.push(`${file} は自分で書いた内容があるので変えていない。次を足す:\n${block}`)
  }

  const stylesheet = (lines) => {
    const css = [`/* ${marks("start")} この範囲は business-ui-init が書き直す */`, ...lines, `/* ${marks("end")} */`].join("\n")
    managed("business-ui.css", css, `${css}\n`)
  }

  // @import は、ほかの規則より前に置く決まり。この範囲は @import だけにし、フォント、トークンの順に並べる
  const fontImports = has("fonts") ? fontPackages.flatMap((p) => p.imports.map((file) => `@import "${file}";`)) : []
  if (has("tokens")) {
    stylesheet([...fontImports, '@import "tailwindcss";', '@import "@yumd/business-ui-tokens/tokens.css";', '@import "@yumd/business-ui-tokens/base.css";', ...(has("andon") || has("charts") ? ['@import "@yumd/business-ui-react/styles.css";'] : [])])
    notes.push("business-ui.css をアプリの入口で読み込み、ビルドに Tailwind CSS v4 のプラグイン（@tailwindcss/vite か @tailwindcss/postcss）を設定する")
    notes.push("tokens.css は Tailwind 標準の色、余白、文字サイズを無効にする。標準のクラスを使い続けるアプリは、tokens ではなく variables を選ぶ")
  } else if (has("variables")) {
    stylesheet([...fontImports, '@import "@yumd/business-ui-tokens/variables.css";'])
    notes.push("business-ui.css をアプリの入口で読み込み、var(--color-brand) などの変数を使う")
  } else if (has("fonts")) stylesheet(fontImports)
  if (has("fonts")) {
    // base.css は body に書体を指定する。ほかの組み合わせでは、アプリが指定する
    if (!has("tokens")) notes.push(`business-ui.css をアプリの入口で読み込み、body に font-family: ${has("variables") ? "var(--font-sans)" : families.sans.value} を指定する`)
    notes.push(`フォントのファイルを含むアプリを配るときは、OFL-1.1 の著作権表示とライセンス文を添える（${fontPackages.map((p) => `node_modules/${p.name}/LICENSE`).join("、")}）`)
  }
  if (has("audit")) {
    const presets = ["wording", "input", "visual", ...(has("tokens") ? ["tokens"] : [])]
    const block = [`// ${marks("start")} この範囲は business-ui-init が書き直す`, `const presets = ${JSON.stringify(presets)}`, `// ${marks("end")}`].join("\n")
    const dirs = ["src", "app", "components", "pages"].filter((d) => existsSync(at(d)) && statSync(at(d)).isDirectory())
    const include = dirs.length ? dirs : ["src"]
    managed("business-ui.audit.config.mjs", block, `${block}

export default {
  // 使わない組は、上の範囲は直さず、ここで除く。例: presets: presets.filter((p) => p !== "tokens")
  code: { include: ${JSON.stringify(include)}, presets },
  // pages に { id, url }、states に開いて初めて見える面の開き方を書く。データが変わる操作は書かない
  // 架空のデータを使う手元のデモを指定する。画面の画像と文言が、審査の資料になる
  screen: { pages: [], states: {} },
  // 独立レビュー。agent は別の会話のAIが審査する（別の会話かは自己申告）。strict は信頼するCIの署名が要る。off は機械の監査だけ
  // 画面の目的と主な作業は、利用者の要件を書いた文書があれば引用で指定する。なければ指定しない（不明のまま審査する）
  // 例: review: { mode: "agent", screens: { orders: { task: { file: "docs/requirements.md", quote: "文書の文をそのまま写す" } } } }
  review: { mode: "agent" },
}
`)
    const current = read("business-ui.audit.config.mjs")
    if (current === null) notes.push("business-ui.audit.config.mjs の screen.pages に手元のデモの画面を書く。書くまで audit:verify は通らない。終える前に audit:review:prepare、別のAIの審査、audit:review:record、audit:verify（手順は node_modules/@yumd/business-ui-audit/README.md の「独立レビュー」）")
    else if (!/\breview\s*:/.test(current)) notes.push("business-ui.audit.config.mjs に review がないので、独立レビューは agent として扱う。機械の監査だけにするなら review: { mode: \"off\" } を足す")
    if (!dirs.length) notes.push("監査は src を調べる。コードの場所が違えば business-ui.audit.config.mjs の include を直す。場所がないと監査は失敗する")
  }
  if (has("guide")) {
    const guide = read("business-ui/AI_GUIDE.md")
    // 加筆したガイドは残し、古い検索や審査の手順の更新を知らせる
    if (has("audit") && guide !== null && !guide.includes("別のAIに審査してもらう")) notes.push("business-ui/AI_GUIDE.md に独立レビューの手順がない。自分で足した内容を控えてから消し、もう一度 business-ui-init を実行すると新しいものが入る")
    else if (guide !== null && !guide.includes("段階的開示")) notes.push("business-ui/AI_GUIDE.md が前の版で、段階的開示と --intent の手順がない。自分で足した内容を控えてから消し、もう一度 business-ui-init を実行すると新しいものが入る")
    else if (guide !== null && !guide.includes("--focus first-impression")) notes.push("business-ui/AI_GUIDE.md の紹介画面と --effects の手順が前の版。加筆を控えてから消し、business-ui-init を再実行すると更新できる")
    else if (guide !== null && !guide.includes("デザイン仕様を参照する")) notes.push("business-ui/AI_GUIDE.md が前の版で、デザイン仕様（フォント、色、基礎の値）を参照する手順がない。加筆を控えてから消し、business-ui-init を再実行すると更新できる")
    for (const [source, file] of guideFiles) {
      const content = readFileSync(new URL(`../${source}`, import.meta.url), "utf8"), now = read(file)
      if (now === null) writes.push({ file, content })
      // Git が改行を CRLF にしただけのファイルは、同じ内容とみなす
      else if (now.replaceAll("\r\n", "\n") !== content.replaceAll("\r\n", "\n")) kept.push(`${file} は内容が違うので残した`)
    }
    const block = [
      `<!-- ${marks("start")} この範囲は business-ui-init が書き直す -->`,
      "## 画面を作る、直すとき",
      "",
      "`business-ui/AI_GUIDE.md` に従う。部品は、作り始める前に検索して選ぶ。",
      "",
      "```bash",
      'npm run -s business-ui -- search "担当者を並べ替える"  # 日本語、英語、複数の言葉。--json も使える',
      "npm run -s business-ui -- show <id>                   # 避ける用途、ライセンス、導入、公式の文書、実装例",
      "npm run -s business-ui -- design                      # フォント、色、寸法、動きの仕様。後ろに fonts、colors、layout、motion、andon、principles を付けると詳細",
      "```",
      "",
      "- 作る前に、画面や領域ごとの主な作業（見張る、探して比べる、入力する、紹介する）と、常時、条件付き、参照時、初回に見せるものを決める。異常、安全、単位は隠さない。部品は `--intent monitor|browse|input|showcase` でも探せる。アプリの種類は聞かない",
      "- 見た目を書く前に、`business-ui/DESIGN_SPEC.md` か `npm run -s business-ui -- design` で、フォント、アプリの色（6色から1つ）、余白、寸法、角丸、影、動きを確かめ、その値で作る。`--json` も使える。手順は `business-ui/AI_GUIDE.md` の「デザイン仕様を参照する」",
      "- 見た目の言葉（おしゃれ、高級感、ガラス、動きのある）でも探せる。「参考の外部部品」の枠に出るものは、使う前に利用者に確認する",
      ...(has("audit") ? ["- 画面を作った、直した後は、`npm run audit:review:prepare` で資料を作り、実装していない別の会話か別のAIに審査を頼む。`npm run audit:review:record` で記録し、`npm run audit:verify` が通ってから終える。自分で採点しない。手順は `business-ui/AI_GUIDE.md`"] : []),
      "- 紹介画面では、第一印象（`--intent showcase --focus first-impression`）、製品体験（`--intent showcase --focus experience`）、機能の操作（検索語と `--intent input` など）を個別に探す。通常検索には実用的な動きも含む。`--effects` は印象を作る演出だけを探す",
      "- 削除、保存、数量の入力、並べ替えなどを作る前に `npm run -s business-ui -- decide <テーマ…> --screen <画面名>` を実行し、出力に従う（テーマは `topics`）。聞くときは `preview` で動く見本を見せてまとめて聞き、答えは `select` で残す。決まっている案は聞き直さない。詳しくは `business-ui/AI_GUIDE.md`",
      "- 命令が動かないときは `npm install` をする。`npx business-ui` は使わない。レジストリにある同じ名前の別のパッケージが入るおそれがある",
      "- 部品の分類は `business-ui/parts.json`、ライブラリは `business-ui/oss.json`",
      `<!-- ${marks("end")} -->`,
    ].join("\n")
    managed("AGENTS.md", block, `# AGENTS.md\n\n${block}\n`, { append: true })
    const claude = read("CLAUDE.md")
    // 片方がもう片方へのリンクなら、読み込みの指示は要らない
    const linked = claude !== null && existsSync(at("AGENTS.md")) && realpathSync(at("AGENTS.md")) === realpathSync(at("CLAUDE.md"))
    if (claude === null) writes.push({ file: "CLAUDE.md", content: "@AGENTS.md\n" })
    else if (!linked && !claude.includes("AGENTS.md")) notes.push("CLAUDE.md から AGENTS.md を読み込んでいない。必要なら「@AGENTS.md」の行を足す")
  }

  /* ---------- 操作の案の選択 ---------- */
  if (has("guide")) {
    const now = read(CHOICES_FILE)
    if (now === null) writes.push({ file: CHOICES_FILE, content: `${JSON.stringify(emptyStore(choiceMode), null, 2)}\n` })
    else {
      // 保存した選択は上書きしない。読めないときも、直すのは利用者
      let data, errors
      try { data = JSON.parse(now); errors = validateStore(data) } catch (e) { errors = [e.message] }
      if (errors.length) kept.push(`${CHOICES_FILE} に誤りがあるので変えていない:\n${errors.map((e) => `  - ${e}`).join("\n")}`)
      else if (choiceMode !== undefined && data.mode !== choiceMode) notes.push(`${CHOICES_FILE} の進め方は ${data.mode} のまま。変えるなら「npm run -s business-ui -- choices --mode ${choiceMode}」`)
    }
  }

  for (const { file } of writes) assertWritable(target, file)
  const changed = writes.filter(({ file, content }) => !existsSync(at(file)) || !readFileSync(at(file)).equals(Buffer.from(content)))
  return { features, writes: changed, notes, kept }
}

/** 一時ファイルに書いてから置き換える。途中で止まっても、書きかけのファイルは残らない。もう一度実行すれば続きから揃う */
export function apply(target, writes) {
  // package.json は最後に書く。ほかが書けなかったときに、入れた扱いにしないため
  for (const { file, content } of [...writes].sort((a, b) => (a.file === "package.json") - (b.file === "package.json"))) {
    let path = join(target, file)
    // AGENTS.md がリンクのときは、リンクを壊さず、指している先を書く
    if (existsSync(path)) path = realpathSync(path)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(`${path}.business-ui-tmp`, content)
    renameSync(`${path}.business-ui-tmp`, path)
  }
}

const list = () => Object.entries(FEATURES).map(([name, f], i) => `  ${i + 1}. ${name.padEnd(10)}${f.label}${f.needs ? `（${f.needs.join("、")} も入る）` : ""}`).join("\n")
const usage = () => `使い方: business-ui-init [フォルダ] --features <機能,機能> [--from <tgzのフォルダ>] [--choice-mode smart|ask|auto] [--dry-run]

--from を省くと、@yumd/business-ui-* の依存に init と同じ版（${own.version}）を指定する。npm install でレジストリから取得する
--from を指定すると、同じ版の tgz を business-ui/vendor/ に写して使う

--choice-mode は、操作の案の決め方（guide と一緒に使う。既定は smart。非対話でも聞かない）:
${Object.entries(MODES).map(([id, text]) => `  ${id.padEnd(6)}${text}`).join("\n")}

機能:
${list()}`

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { features: { type: "string" }, from: { type: "string" }, "choice-mode": { type: "string" }, "dry-run": { type: "boolean" }, help: { type: "boolean", short: "h" } } })
  if (values.help) { console.log(usage()); return }
  if (positionals.length > 1) throw new Error("フォルダは1つだけ指定する")
  const target = resolve(positionals[0] ?? ".")
  let requested = values.features?.split(",").map((s) => s.trim()).filter(Boolean)
  if (!requested?.length) {
    if (!process.stdin.isTTY) throw new Error(`--features を指定する\n${usage()}`)
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    const answer = await rl.question(`入れる機能の番号か名前を、カンマで区切って入力\n${list()}\n> `)
    rl.close()
    requested = answer.split(",").map((s) => s.trim()).filter(Boolean).map((s) => Object.keys(FEATURES)[Number(s) - 1] ?? s)
    if (!requested.length) throw new Error("機能を選んでいない")
  }
  const { features, writes, notes, kept } = plan(target, requested, { from: values.from && resolve(values.from), choiceMode: values["choice-mode"] })
  if (!values["dry-run"]) apply(target, writes)
  console.log(`${values["dry-run"] ? "書く予定（まだ書いていない）" : "書いた"}: ${writes.length ? "" : "なし"}`)
  for (const w of writes) console.log(`    ${w.file}`)
  console.log(`入っている機能: ${features.join("、")}`)
  for (const k of kept) console.log(`\n手で直す: ${k}`)
  if (notes.length) console.log(`\n確かめること:\n${notes.map((n) => `  - ${n}`).join("\n")}`)
  if (!values["dry-run"] && writes.some((w) => w.file === "package.json")) console.log(`\n次に実行: cd "${target}" && npm install`)
}

// npm の bin はリンクになるので、実体の場所で比べる
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { await main() } catch (e) { console.error(`NG  ${e.message}`); process.exitCode = 2 }
}
