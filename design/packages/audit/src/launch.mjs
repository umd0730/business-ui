import { existsSync, readdirSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

export const NO_BROWSER = "Chrome か Edge が見つからない。場所を環境変数 BROWSER_PATH で指定する"

/** 端末にある Chromium 系のブラウザを開く。見つからなければ例外 */
export async function launch() {
  const { chromium } = await import("playwright-core")
  const cache = join(homedir(), ".cache/ms-playwright")
  const saved = existsSync(cache) ? readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.slice(9) - a.slice(9)).flatMap((d) => ["chrome-linux64", "chrome-linux"].map((x) => join(cache, d, x, "chrome"))).filter(existsSync) : []
  // Windows には Edge が、CI には Chrome が入っている
  for (const o of [process.env.BROWSER_PATH && { executablePath: process.env.BROWSER_PATH }, { channel: "chrome" }, { channel: "msedge" }, ...saved.map((executablePath) => ({ executablePath }))].filter(Boolean))
    try { return await chromium.launch(o) } catch { /* 次の候補を試す */ }
  throw new Error(NO_BROWSER)
}
