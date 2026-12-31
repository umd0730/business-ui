// ブラウザで画面を開くための、このデザインシステムの置き場所に沿った部分。audit-slop と review が使う
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { launch as open } from "../packages/audit/src/launch.mjs"

export { detect, options } from "../packages/audit/src/detect.mjs"
export const root = fileURLToPath(new URL("../..", import.meta.url))
/** 文書、検査、審査の記録を置く場所 */
export const design = join(root, "design")

/** src/main.tsx に登録した画面。並び順もそのまま。1画面を1行で { id: "…", name: "…", component: … } と書く */
const registered = () => { const main = readFileSync(join(root, "src/main.tsx"), "utf8"); return main.includes('design/catalog/app"') ? main + readFileSync(join(design, "catalog/app.tsx"), "utf8") : main }
export const screens = () => [...registered().matchAll(/\{ id: "([\w-]+)", name: "([^"]+)",[^\n]*?\bcomponent: (\w+)/g)].map(([, id, name, component]) => ({ id, name, component }))

/** 開いた状態の撮り方など。design/review.config.mjs に書く */
export const config = async () => (await import(pathToFileURL(join(design, "review.config.mjs")).href)).default

export async function serve() {
  const { createServer } = await import("vite")
  const server = await createServer({ root, logLevel: "error", server: { port: 0, host: "127.0.0.1" } })
  await server.listen()
  return { url: `http://127.0.0.1:${server.httpServer.address().port}/`, close: () => server.close() }
}

export async function launch() {
  try { return await open() } catch (e) { console.error(e.message); process.exit(1) }
}
