// 実際の画面をブラウザで開き、AIが作ったように見える作りを探す。開くURLと、開いた状態の作り方は、呼び出す側が渡す
import { detect, options } from "./detect.mjs"
import { guard } from "./guard.mjs"

/** 位置を持つ要素の場所。マウスを重ねる前後で比べる */
const places = () => [...document.querySelectorAll(document.querySelector("main") ? "main *, aside *" : "body *")].filter((e) => !(e instanceof SVGElement) && !["absolute", "fixed"].includes(getComputedStyle(e).position)).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join() })

/**
 * pages は [{ id, url }]。states は { id: { 状態の名前: (page) => 開く操作 } }。データが変わる操作は書かない。
 * ignoreRules は、指摘しない規則の名前（"緑の点" など）。不適合は1件ずつ log に出し、件数と意図した表現を返す。
 * allowed(url) を渡すと、それ以外の画面への移動を、送る前に止めて不適合にする。
 */
export async function auditScreens({ browser, pages, states = {}, ignoreRules = [], log = console.log, concurrency = 4, allowed }) {
  if (!pages.length) throw new Error("調べる画面がない")
  let failures = 0
  const ignored = new Set(ignoreRules)
  const seen = new Set(), originals = new Set(), controls = new Map()
  const report = (id, rule, message, where = "") => { if (ignored.has(rule)) return; const key = `${id}  ${rule}: ${message}${where && `  ${where}`}`; if (!seen.has(key)) { seen.add(key); failures++; log(`NG  ${key}`) } }
  // 初回の読み込みで、開発用の部品の準備を済ませる
  // 通信が止まらない画面（SSE、頻繁な問い合わせ）があるので、静かになるのは少しだけ待つ
  const warming = await browser.newContext()
  const warm = await warming.newPage()
  const warmAway = allowed ? await guard(warming, warm, allowed) : () => undefined
  try { await warm.goto(pages[0].url, { waitUntil: "load" }); await warm.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {}) } catch (e) { if (!warmAway()) throw e }
  await warming.close()
  for (const colorScheme of ["light", "dark"]) {
    const queue = [...pages]
    const work = async () => { for (let next = queue.shift(); next; next = queue.shift()) {
      const { id, url } = next
      const context = await browser.newContext({ viewport: { width: 1536, height: 864 }, locale: "ja-JP", colorScheme })
      const page = await context.newPage()
      const away = allowed ? await guard(context, page, allowed) : () => undefined
      const left = () => { const to = away(); if (to) report(id, "開けない", `手元の画面ではない所へ移ろうとした: ${to}`); return !!to }
      const visit = async () => {
        try { return { response: await page.goto(url, { waitUntil: "load" }), ok: true } } catch (e) { if (!away()) throw e; return { ok: false } }
      }
      page.on("pageerror", (e) => report(id, "動作の警告", e.message.split("\n")[0].slice(0, 160)))
      page.on("console", (m) => { if (["error", "warning"].includes(m.type())) report(id, "動作の警告", m.text().split("\n")[0].slice(0, 160)) })
      await page.addInitScript(() => { window.__shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value }).observe({ type: "layout-shift", buffered: true }) })
      const { response, ok } = await visit()
      // 開けていない画面を適合にしない
      if (response && !response.ok()) report(id, "開けない", `HTTP ${response.status()}`)
      if (ok) await page.waitForTimeout(900)
      if (left()) { await context.close(); continue }
      const result = await page.evaluate(detect, options)
      for (const f of result.found) report(id, f.rule, f.message, f.where)
      for (const o of result.originals) originals.add(`${id}  ${o}`)
      for (const c of result.controls) { const m = controls.get(c.name) ?? controls.set(c.name, new Map()).get(c.name); m.set(c.role, id) }
      const shift = await page.evaluate(() => window.__shift)
      if (shift > 0.05) report(id, "位置のずれ", `読み込みの途中で内容が動く（ずれの量 ${shift.toFixed(2)}、上限 0.05）`)
      // マウスを重ねても、周りの部品が動かないこと。時刻で値が変わる画面では、もう一度見て確かめる
      if (colorScheme === "light")
        for (const b of (await page.locator(`${await page.locator("main").count() ? "main " : ""}button:visible`).all()).slice(0, 10)) {
          await page.mouse.move(2, 2); await page.waitForTimeout(60)
          const before = await page.evaluate(places)
          await b.hover({ timeout: 500 }).catch(() => {}); await page.waitForTimeout(180)
          const during = await page.evaluate(places)
          if (before.length === during.length && before.some((x, i) => x !== during[i])) {
            await page.mouse.move(2, 2); await page.waitForTimeout(180)
            if ((await page.evaluate(places)).join() === before.join()) report(id, "位置のずれ", "マウスを重ねると、周りの部品が動く", (await b.innerText()).slice(0, 24) || await b.getAttribute("aria-label") || "")
          }
        }
      // 詳細、ダイアログ、メニューを開いた状態。開き方は、呼び出す側が渡したものだけを使う
      for (const [name, open] of Object.entries(states[id] ?? {})) {
        // data: の画面などは記憶の場所がなく、触ると例外になる
        await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear() } catch {} }); await page.goto("about:blank"); await visit(); await page.waitForTimeout(500)
        if (left()) break
        try { await open(page) } catch (e) { if (left()) break; report(id, "開いた状態", `「${name}」を開けない: ${e.message.split("\n")[0].slice(0, 120)}`); continue }
        await page.waitForTimeout(300)
        if (left()) break
        const opened = await page.evaluate(detect, options)
        for (const f of opened.found) report(`${id}（${name}）`, f.rule, f.message, f.where)
        for (const o of opened.originals) originals.add(`${id}  ${o}`)
      }
      // 調べている間に、画面が自分で移ろうとした分
      left()
      await context.close()
    } }
    await Promise.all(Array.from({ length: concurrency }, work))
  }
  for (const [name, roles] of controls) if (roles.size > 1) report([...roles.values()].join("と"), "操作の形", `「${name}」が画面によって違う部品になっている（${[...roles.keys()].join("、")}）`)
  return { failures, originals: [...originals] }
}

/** auditScreens の結果の締めくくり */
export function summarizeScreens({ count, failures, originals }, log = console.log) {
  log(`画面: ${count}画面を明暗で検査`)
  if (originals.length) log(`意図した表現: ${originals.length}か所\n${originals.map((o) => `    ${o}`).join("\n")}`)
  log(failures ? `\n${failures}件の不適合` : "\nAIスロップの不適合なし")
}
