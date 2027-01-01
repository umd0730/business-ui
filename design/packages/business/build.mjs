// 業務部品を、デザインシステムの正本（design/ui）からビルドする。部品のコードをここに複製しない。
// 汎用の部品を一緒に配らないように、取り込んでよいファイルを限る
import { execFileSync } from "node:child_process"
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import nodePath, { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { build as vite } from "vite"

const here = fileURLToPath(new URL(".", import.meta.url))
const ui = join(here, "../../ui")

/** 配る入口。名前がそのまま @yumd/business-ui-react/<名前> になる */
export const entries = {
  andon: "andon/andon.tsx",
  timeline: "chart/timeline.tsx",
  "signal-chart": "chart/signal.tsx",
  "range-meter": "chart/range-meter.tsx",
  "range-chart": "chart/range-chart.tsx",
}
/** design/ui のうち、取り込んでよいもの。業務部品と、部品に依存しない小さな関数だけ */
export const allowed = new Set([...Object.values(entries), ...["drag", "format", "hooks", "input", "scale", "timing", "trace", "utils"].map((n) => `lib/${n}.ts`)])

/**
 * 配るファイルを限り、配った先に合わせて差し替える。
 * Vite のモジュール ID は Windows でも / 区切りなので、パスは文字列で比べず relative で比べる。path はテストで Windows の扱いを渡す
 */
export function partsPlugin({ ui: root = ui, path = nodePath } = {}) {
  const button = path.join(root, "button.tsx"), hooks = path.join(root, "lib/hooks.ts")
  const same = (file, id) => path.relative(file, id) === ""
  let guarded = false
  return {
    name: "business-parts-only", enforce: "pre",
    async resolveId(source, importer, options) {
      if (source === "business-ui:dialog") return join(here, "src/dialog.ts")
      const found = await this.resolve(source, importer, { ...options, skipSelf: true })
      // 汎用の IconButton は配らず、素の button に差し替える
      return found && same(button, found.id) ? join(here, "src/control.tsx") : found
    },
    transform(code, id) {
      if (!same(hooks, id)) return
      guarded = true
      return { code: adaptShortcuts(code), map: null }
    },
    generateBundle(_, bundle) {
      if (!guarded) this.error("design/ui/lib/hooks.ts を取り込んでいない。ショートカットの調整を見直す")
      for (const chunk of Object.values(bundle)) for (const id of chunk.moduleIds ?? []) {
        const name = path.relative(root, id).replaceAll("\\", "/")
        if (!name.startsWith("..") && !allowed.has(name)) this.error(`配らないはずの部品が混ざった: design/ui/${name}`)
      }
    },
  }
}

export async function build(out = join(here, "dist")) {
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true })
  await vite({
    configFile: false, root: here, logLevel: "warn", publicDir: false,
    plugins: [partsPlugin()],
    resolve: { alias: { "@ui": ui } },
    build: {
      outDir: out, emptyOutDir: false, minify: false, target: "es2023",
      lib: { entry: Object.fromEntries(Object.entries(entries).map(([name, file]) => [name, join(ui, file)])), formats: ["es"] },
      rolldownOptions: {
        external: (id) => /^(?:react|react-dom|lucide-react|clsx|tailwind-merge)(?:\/|$)/.test(id),
        // 使わなくなった外部の読み込みを残さない
        treeshake: { moduleSideEffects: "no-external" },
        output: { entryFileNames: "[name].js", chunkFileNames: "shared/[name].js" },
      },
    },
  })
  types(out)
  cpSync(join(here, "src/styles.css"), join(out, "styles.css"))
}

/**
 * 配った先のダイアログ（Radix、shadcn、標準の dialog）が開いている間も、画面全体のショートカットを止める。
 * 正本は自分の Dialog の印だけを見るので、ビルドするときに判定を置き換える。正本の書き方が変わったら失敗する
 */
export function adaptShortcuts(code) {
  const original = `if (document.querySelector('[role="dialog"][data-modal]')) return`
  if (code.split(original).length !== 2) throw new Error("design/ui/lib/hooks.ts の useShortcut が変わった。business/build.mjs を直す")
  return `import { inDialog } from "business-ui:dialog"\n${code.replace(original, "if (inDialog(e.target)) return")}`
}

/** 型の定義を tsc で作り、入口の名前に合わせる */
function types(out) {
  const temp = join(out, ".types"), tsc = join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin/tsc")
  execFileSync(process.execPath, [tsc, "-p", join(here, "tsconfig.json"), "--outDir", temp], { stdio: "inherit" })
  for (const [name, file] of Object.entries(entries)) {
    const declaration = readFileSync(join(temp, file.replace(/\.tsx?$/, ".d.ts")), "utf8")
    // ほかのファイルの型を参照すると、配った先で解決できない
    const external = [...declaration.matchAll(/(?:from |import\()["']([^"']+)["']/g)].map((m) => m[1]).filter((s) => s.startsWith(".") || s.startsWith("@ui"))
    if (external.length) throw new Error(`${file} の型が、配らないファイルを参照している: ${external.join("、")}`)
    writeFileSync(join(out, `${name}.d.ts`), declaration)
  }
  rmSync(temp, { recursive: true, force: true })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await build()
