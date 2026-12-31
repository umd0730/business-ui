// 配布パッケージをすべて npm pack する。公開はしない
// 使い方: npm run pack:packages -- <出力先>
import { mkdirSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { npm } from "./npm.mjs"

export const PACKAGES = ["audit", "tokens", "business", "input", "init"]

export function pack(out) {
  mkdirSync(out, { recursive: true })
  // tokens、business、input は prepack で正本からビルドする
  for (const name of PACKAGES) npm(fileURLToPath(new URL(`./${name}`, import.meta.url)), ["pack", "--loglevel=error", "--pack-destination", out], ["ignore", "inherit", "inherit"])
  return readdirSync(out).filter((f) => f.endsWith(".tgz")).map((f) => join(out, f))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const to = process.argv[2]
  if (!to) { console.error("出力先を指定してください。例: npm run pack:packages -- ../packages"); process.exit(2) }
  console.log(pack(resolve(process.env.INIT_CWD ?? ".", to)).join("\n"))
}
