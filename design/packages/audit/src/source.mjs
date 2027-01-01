// ソースコードの文字列検査。画面の構成や部品の置き場所は、呼び出す側が決める
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { buttonWords, wordRules } from "./words.mjs"

/** 規則の組。wording=日本語の文言、input=日本語入力、visual=見た目の作り、tokens=@yumd/business-ui-tokens の使い方、components=共通部品の使い方 */
export const PRESETS = ["wording", "input", "visual", "tokens", "components"]
/** どのアプリでも使える組。tokens と components は、その仕組みを入れたアプリだけで使う */
export const DEFAULT_PRESETS = ["wording", "input", "visual"]

/** 1行ずつ調べる規則。並び順は、結果を出す順 */
export const lineRules = [
  ["tokens", /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?=["'`;\s])|\b(?:rgb|hsl|oklch)a?\(/, "生の色指定。tokens.css の色を使う"],
  ["tokens", /(?<![\w])[a-z][\w-]*-\[[^\]]+\](?!:)/, "任意値クラス。トークンにない寸法は使わない"],
  ["tokens", /\b(?:-?(?:p|m|gap|space)[trblxyse]?(?:-[xy])?)-(?:5|7|9|10|11|14|16|20|24|\d+\.5)\b/, "7段階にない余白"],
  ["tokens", /\b(?:italic|uppercase|tracking-\w+|font-(?:thin|light|medium|semibold|extrabold|black))\b/, "和文に使わない書体指定"],
  ["tokens", /\b(?:bg-gradient|bg-linear|from-|via-|backdrop-blur|drop-shadow|shadow-(?!surface|overlay|control|knob|edge|none))/, "グラデーション、すりガラス、余分な影"],
  ["tokens", /\b(?:transition-all|duration-\d+|animate-(?:pulse|bounce|ping))\b/, "トークンにない動き。transition-colors、press、duration-move などを使う"],
  ["tokens", /\bz-\d+\b/, "数値の重なり順。z-sticky などを使う"],
  ["tokens", /(?<![\w-])(?:bg|text|border|ring|fill|stroke)-(?:background|foreground|card|popover|secondary|muted|accent|destructive|input|ring)(?![\w-])/, "shadcnの色名。tokens.css の名前へ置き換える"],
  ["wording", /["'>](?:Submit|Cancel|Save|Delete|Edit|Close|Search|Loading|No data|Error|OK)(?:\.{3}|…)?["'<]/, "英語のUI文言"],
  ...wordRules.map(([, re, message]) => ["wording", re, message]),
  ["wording", new RegExp(`>\\s*(?:${buttonWords})\\s*</(?:Button|button|AndonButton)>`), "ボタンの文言。押すと何が起きるかを書く"],
  ["visual", /\bborder-[ls]-(?:4|8)\b/, "カードの左端の色線"],
  ["visual", /(?<!repeating-)(?:linear|radial|conic)-gradient\(/, "グラデーション。1色の面にする"],
  ["tokens", /from "(?:react-icons|@heroicons|@tabler\/icons|@phosphor-icons|@mui\/icons|@fortawesome)/, "アイコンは lucide-react にそろえる"],
  ["wording", /[０-９Ａ-Ｚａ-ｚ！]/, "全角英数字または感嘆符"],
  ["wording", /が効|を効か|効いて|担保|俯瞰|可視化|一気通貫|シームレス|直感的|洗練|パワフル|次世代|最適化|ハブ|司令塔/, "空虚な語"],
  ["wording", /正本|整合性|冪等|粒度|差分吸収|フォールバック|ハンドリング|トリガー|スコープ|ペイロード|エンティティ|オブジェクト|アイテム/, "設計用語"],
  ["wording", /ようこそ|始めましょう|あなたの|正常に.{0,6}されました|問題が発生|することができ|を行う|を行い|を実施/, "翻訳調または冗長な言い回し"],
  ["wording", /["'>]?(?:消去|作成|変更)(?:する)?["'<]/, "用語の揺れ。「削除」「追加」「編集」に統一"],
]

const SKIP = new Set(["node_modules", "dist", "build", "coverage", ".git"])

/**
 * root の下の dirs から、調べるファイルを集める。name は root からの相対パス（区切りは /）。
 * dirs にはファイルも書ける。ない場所を指定したら例外にする。何も調べずに適合にしないため。
 */
export function collectFiles(root, dirs, { extensions = ["ts", "tsx", "css"], exclude = ["tokens.css"] } = {}) {
  const match = new RegExp(`\\.(?:${extensions.join("|")})$`), files = []
  const skip = exclude.map((x) => x.replaceAll("\\", "/").replace(/^(?:\.\/)+/, "").replace(/\/+$/, ""))
  const add = (path) => {
    const name = relative(root, path).replaceAll("\\", "/")
    if (match.test(name) && !skip.some((x) => name === x || name.endsWith(`/${x}`) || name.startsWith(`${x}/`))) files.push({ path, name })
  }
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name)
      if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(p) } else add(p)
    }
  }
  for (const dir of dirs) { const p = resolve(root, dir); if (statSync(p).isDirectory()) walk(p); else add(p) }
  return files
}

const defaults = {
  loading: "読み込みの表示を画面で作っている。共通の部品を使う",
  motion: "動きを画面で作っている。共通の部品に足して使う",
  ime: "Enterの処理に、日本語変換中の判定（isComposing）がない",
}

/**
 * files を1件ずつ調べて fail に出す。isScreen は、画面のコード（部品の本体ではない側）を判定する。
 * extraRules は [正規表現, 指摘] の組。行に audit-ignore があれば、その行は調べない。
 */
export function checkSource({ files, fail, presets = DEFAULT_PRESETS, extraRules = [], isScreen = () => true, messages = {}, imeGuard = /isComposing\(|\.isComposing\b/ }) {
  const unknown = presets.filter((p) => !PRESETS.includes(p))
  if (unknown.length) throw new Error(`知らない規則の組: ${unknown.join("、")}（使えるのは ${PRESETS.join("、")}）`)
  const on = new Set(presets), say = { ...defaults, ...messages }
  const rules = [...lineRules.filter(([preset]) => on.has(preset)).map(([, re, message]) => [re, message]), ...extraRules]
  for (const { path, name } of files) {
    const source = readFileSync(path, "utf8")
    // CRLF の行末に \r が残ると、コメントを除く正規表現が効かない
    source.split(/\r?\n/).forEach((raw, i) => {
      const line = raw.replace(/\bkey === "\w+"/g, "").replace(/\/\/ .*$|\/\*.*?\*\/|^\s*\*.*$/g, "")
      if (raw.includes("audit-ignore")) return
      for (const [re, message] of rules) {
        const hit = line.match(re)
        if (hit) fail(`${name}:${i + 1}`, `${message}: ${hit[0]}`)
      }
    })
    // 読み込みの見せ方は部品が持つ。画面ごとに作ると、形と出るまでの時間がばらばらになる
    if (on.has("components") && isScreen(name) && /LoaderCircle|animate-spin|Skeleton/.test(source)) fail(name, say.loading)
    // 長さと加減速は部品が持つ。画面ごとに作ると、同じ出来事が違う動きになる
    if (on.has("components") && isScreen(name) && /\.animate\(|@keyframes|\btransition(?:Duration|TimingFunction)?: ?["'`]|from "(?:motion|framer-motion|gsap|animejs|@react-spring|@number-flow)\b/.test(source)) fail(name, say.motion)
    if (on.has("visual")) {
      let depth = 0
      // Dialog.Title のような部分の部品は、入れ子に数えない。Radix の Dialog.Root はダイアログ1つ
      for (const [tag, close] of source.matchAll(/<(\/)?Dialog(?:\.Root)?(?![\w.])(?:[^>]|=>)*>/g)) { depth += close ? -1 : tag.endsWith("/>") ? 0 : 1; if (depth > 1) { fail(name, "ダイアログの中にダイアログがある"); break } }
    }
    // Enterを扱うファイルは、IME変換中の判定を必ず通す
    if (on.has("input") && /(?:key|code) [!=]== ["']Enter["']/.test(source) && !imeGuard.test(source))
      fail(name, say.ime)
  }
}
