// 画面コードの機械検査。細かな規則は文書に書かず、ここに集めて自動で調べる。
// 使い方: npm run audit:ui
// 文字列の規則とコントラスト比は design/packages/audit にある。ここには、このデザインシステムの置き場所と部品だけを書く
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { checkChoices, checkClasses, checkComponents, checkContrast, checkSource, collectFiles, createReporter, PRESETS } from "../packages/audit/src/index.mjs"

const root = fileURLToPath(new URL("../..", import.meta.url))
const reporter = createReporter(), { fail } = reporter

/* ---------- 1. コントラスト比 ---------- */
checkContrast(readFileSync(join(root, "design/ui/styles/tokens.css"), "utf8"), { fail })

/* ---------- 2. コードと文言 ---------- */
const files = collectFiles(root, ["src", "design/ui", "design/catalog"])
/** 画面のコード。部品（design/ui）と分けて調べる */
const isScreen = (name) => /^(?:src|design\/catalog)\//.test(name)
checkSource({
  files, fail, isScreen, presets: PRESETS, imeGuard: /isComposing\(/,
  messages: {
    loading: "読み込みの表示を画面で作っている。Button の loading、Grid の loading、LoadingMessage を使う",
    motion: "動きを画面で作っている。design/COMPONENT_SPEC.md の「動かす」から選ぶ。なければ design/ui/motion.tsx に足す",
    ime: "Enterの処理に isComposing() の判定がない",
  },
})

const provisional = checkChoices(root, { fail })
if (provisional) console.log(`仮決めの操作の案: ${provisional}件（利用者に確かめる。npm run -s business-ui -- choices で見る）`)

/* ---------- 3. 部品の使用 ---------- */
// どの画面でも同じに動いてほしい基本の部品だけを調べる。表、図、スライダー、タブなど、画面の主役になるものと画面の枠は自由に作ってよい
// 素の要素を見つけたら、使える部品を示す。意図して自作したものは、開始タグの中か直前の行に
// 「ui-original: 理由」と書けば適合になる。理由は最後に一覧で出し、design/AUDIT_CHECKLIST.md の手順で見直す
const instead = {
  button: ["Button、IconButton、CountLink、AndonButton", "button"], input: ["Input、NumberInput、SearchInput、Checkbox など", "input"], textarea: ["Textarea、InlineEdit", "input"], select: ["Select、Combobox", "input"],
  dialog: ["Dialog", "dialog"], alertdialog: ["Dialog", "dialog"], checkbox: ["Checkbox、CheckList", "check-list"], switch: ["Switch", "switch"],
  listbox: ["Select、Combobox", "combobox"], combobox: ["Combobox", "combobox"], menu: ["Menu", "menu"], tooltip: ["Tooltip", "button"],
}
const { originals, used, uses } = checkComponents({
  files: files.filter((f) => isScreen(f.name) && f.name.endsWith(".tsx")), fail, instead, importPrefix: "@ui/", countUses: (name) => name.startsWith("src/"),
  describe: ([use, sample]) => `${use} を使う（見本 design/catalog/samples/${sample}.${sample === "index" ? "ts" : "tsx"}）。意図した違いなら ui-original: 理由 を書く`,
  forbidden: [
    { pattern: /from "(?:radix-ui|@radix-ui\/[\w-]+)"/g, label: () => "radix-ui の直接利用", use: ["design/ui の部品", "index"] },
    { pattern: /\b(?:window\.)?(?:alert|confirm|prompt)\("/g, label: (m) => m[0].slice(0, -2), use: ["Dialog、useToast", "dialog"] },
  ],
})

// 部品、見本、一覧、文書がそろっているか
const read = (p) => readFileSync(join(root, p), "utf8")
const listed = [...read("design/catalog/samples/index.ts").matchAll(/\{ file: "([\w-]+)"/g)].map((m) => m[1])
const existing = readdirSync(join(root, "design/catalog/samples")).filter((f) => f.endsWith(".tsx")).map((f) => f.slice(0, -4))
const spec = read("design/COMPONENT_SPEC.md"), docs = spec + read("design/ANDON_SPEC.md") + read("design/DESIGN.md")
for (const s of existing) {
  if (!listed.includes(s)) fail(`design/catalog/samples/${s}.tsx`, "design/catalog/samples/index.ts の一覧にない")
  if (!spec.includes(`\`${s}\``)) fail(`design/catalog/samples/${s}.tsx`, "design/COMPONENT_SPEC.md の見本の欄にない")
}
for (const s of listed) if (!existing.includes(s)) fail("design/catalog/samples/index.ts", `見本のファイルがない: ${s}.tsx`)
const entries = read("src/main.tsx") + read("design/catalog/main.tsx")
const shared = files.filter((f) => /^design\/ui\/.*\.tsx$/.test(f.name)).map((f) => [f.name, readFileSync(f.path, "utf8")])
for (const [file, source] of shared)
  for (const [, n] of source.matchAll(/^export (?:const|function) ([A-Z][a-z]\w*)/gm)) {
    // ほかの部品の材料と、アプリの入口で1回だけ使うものは、見本がなくてよい
    if (shared.some(([f, s]) => f !== file && new RegExp(`<${n}\\b`).test(s)) || new RegExp(`<${n}\\b`).test(entries)) continue
    if (![...(used.get(n) ?? [])].some((f) => f.startsWith("design/catalog/"))) fail(file, `${n} の見本が design/catalog/samples にない`)
    if (!docs.includes(n)) fail(file, `${n} が design/COMPONENT_SPEC.md にない`)
  }
console.log(`部品: 画面で${uses}か所に使用、見本${existing.length}件`)
if (originals.length) console.log(`意図して自作した部分: ${originals.length}か所\n${originals.map((o) => `    ${o}`).join("\n")}`)

/* ---------- 4. CSSが生成されないクラス ---------- */
if (!checkClasses({ files, cssDir: join(root, "dist/assets"), fail })) console.log("クラスの照合: 省略（先に npm run build を実行する）")

console.log(`コード: ${files.length}ファイルを検査`)
console.log(reporter.failures ? `\n${reporter.failures}件の不適合` : "\n不適合なし")
process.exit(reporter.failures ? 1 : 0)
