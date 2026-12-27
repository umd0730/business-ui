// デザインシステムから新しいアプリを始める。部品、見本、文書、検査を写し、参考例のアプリは入れない。
// 使い方: npm run new -- ../在庫管理/frontend
import { execSync } from "node:child_process"
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { basename, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("..", import.meta.url))
const target = process.argv[2] && resolve(process.env.INIT_CWD ?? ".", process.argv[2])
if (!target) { console.error("作る場所を指定してください。例: npm run new -- ../在庫管理/frontend"); process.exit(1) }
if (existsSync(target) && readdirSync(target).length) { console.error(`空のフォルダではありません: ${target}`); process.exit(1) }

const copy = (from, to = from) => cpSync(join(root, from), join(target, to), { recursive: true })
const shared = [
  "src/components", "src/lib", "src/styles", "src/samples", "src/apps/catalog", "scripts/audit-ui.mjs", "scripts/audit-slop.mjs", "scripts/slop-words.mjs", "scripts/slop-bad.html", "scripts/slop-good.html", ".github/workflows/check.yml",
  "DESIGN.md", "COMPONENT_SPEC.md", "ANDON_SPEC.md", "AUDIT_CHECKLIST.md", "CLAUDE.md",
  "components.json", "index.html", "package.json", "package-lock.json", "tsconfig.json", "vite.config.ts", ".gitignore", ".gitattributes",
]
for (const f of shared) copy(f)
copy("starter/main.tsx", "src/main.tsx")
for (const f of ["AGENTS.md", "README.md"]) copy(`starter/${f}`, f)

// 一覧の画面の見本を、最初の画面にする
copy("src/samples/list-page.tsx", "src/apps/main/orders-page.tsx")
const edit = (f, change) => writeFileSync(join(target, f), change(readFileSync(join(target, f), "utf8")))
edit("src/apps/main/orders-page.tsx", (s) => s.replace("export default function ListPageSample", "export function OrdersPage").replaceAll("sample-orders", "orders"))

let revision = "不明"
try { revision = execSync("git rev-parse --short HEAD", { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() } catch { /* 履歴がなくても作れる */ }
// npm の名前に使えない文字は - にする
const name = basename(target).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-._]+|-+$/g, "") || "app"
edit("package.json", (s) => {
  const p = JSON.parse(s)
  delete p.scripts.new
  // 後で部品の改良を取り込むとき、どの時点から分かれたかを調べるための記録
  return `${JSON.stringify({ ...p, name, businessUi: revision }, null, 2)}\n`
})
edit("package-lock.json", (s) => { const p = JSON.parse(s); p.name = p.packages[""].name = name; return `${JSON.stringify(p, null, 2)}\n` })
console.log(`作りました: ${target}\n次に実行: cd "${target}" && npm install && npm run dev`)
