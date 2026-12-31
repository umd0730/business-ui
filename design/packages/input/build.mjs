// 日本語の入力を受ける関数を、デザインシステムの正本（design/ui/lib/input.ts）からビルドする。
// 配る側は React にも DOM の型にも依存させないので、引数の型だけをここで置き換える
import { execFileSync } from "node:child_process"
import { readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const here = fileURLToPath(new URL(".", import.meta.url))
const EVENT = `/** React と DOM のどちらのキーイベントも受け取れる、必要な分だけの形 */
export type ComposingEvent = { keyCode: number } & ({ nativeEvent: { isComposing: boolean } } | { isComposing: boolean });
`

/** 型の定義から React と DOM の型を外す。正本の書き方が変わったら、黙って通さず失敗する */
export function detach(declaration) {
  const swap = (text, from, to) => {
    if (text.split(from).length !== 2) throw new Error(`design/ui/lib/input.ts の型が変わった。input/build.mjs を直す: ${from.trim()}`)
    return text.replace(from, () => to)
  }
  // tsc の改行は OS で変わるので、そろえてから探す
  const next = swap(swap(declaration.replaceAll("\r\n", "\n"), 'import type { KeyboardEvent as ReactKeyboardEvent } from "react";\n', EVENT), "ReactKeyboardEvent | KeyboardEvent", "ComposingEvent")
  const left = next.match(/from ["'][^"']+["']|import\(|\bKeyboardEvent\b/)
  if (left) throw new Error(`input の型に、ほかの型への参照が残っている: ${left[0]}`)
  return next
}

export function build(out = join(here, "dist")) {
  rmSync(out, { recursive: true, force: true })
  const tsc = join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin/tsc")
  execFileSync(process.execPath, [tsc, "-p", join(here, "tsconfig.json"), "--outDir", out], { stdio: "inherit" })
  const file = join(out, "input.d.ts")
  writeFileSync(file, detach(readFileSync(file, "utf8")))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) build()
