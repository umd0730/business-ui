// 審査に出す撮影。同じ画面なら同じ画像と文言になるように、時刻を止め、動きを止めて撮る
import { guard } from "../guard.mjs"
import { extractStructure } from "./structure.mjs"

/**
 * 画面の中で動く。表示している文言を、上から順に返す。mask に当たる要素の中は読まない。
 * 入力した値と選んだ値は、kind を VALUE にして分ける。資料には書かず、prepare の注意にだけ使う。秘密の欄の値は返さない。
 * page.evaluate にそのまま渡すため、外の変数を参照しない
 */
export function extractText(mask) {
  // Shadow DOM の中の要素にも当たるように、1つずつ照らし合わせる
  const hidden = (e) => mask.some((s) => e.matches(s))
  // structure.mjs の holds と同じ。中の文字は、子孫も含めて入力した値や選んだ値
  const VALUE_HOLDERS = '[contenteditable="" i], [contenteditable="true" i], [contenteditable="plaintext-only" i], [role~=textbox i], [role~=searchbox i], [role~=spinbutton i], [role~=slider i], [role~=combobox i]'
  const holds = (e) => e.isContentEditable || e.matches(VALUE_HOLDERS)
  // slot で差し込んだものは、slot の側の親もたどる
  const up = (n) => n.assignedSlot ?? n.parentElement ?? n.getRootNode().host ?? null
  const under = (node, test) => { for (let n = up(node); n; n = up(n)) if (test(n)) return true; return false }
  const secret = (e) => e.type === "password" || /password|one-time-code|(?:^|\s)cc-/i.test(e.getAttribute("autocomplete") ?? "")
  const out = []
  const push = (kind, text) => { const t = String(text ?? "").replace(/[\u200b-\u200d\u2060\ufeff]/g, "").replace(/\s+/g, " ").trim(); if (t) out.push({ kind, text: t }) }
  // display: contents の要素は箱を持たないので、親で見る
  const visible = (e) => {
    while (e && getComputedStyle(e).display === "contents") e = e.parentElement ?? e.getRootNode().host
    return !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  }
  const drawn = (node) => { const range = document.createRange(); range.selectNodeContents(node); return [...range.getClientRects()].some((r) => r.width > 0 && r.height > 0) }
  const walk = (parent) => {
    // 「（{件数}件）」のように分けて描いた文は、1つにつなぐ
    let line = ""
    const flush = () => { push("本文", line); line = "" }
    for (const node of parent.childNodes) {
      if (node.nodeType === 8) continue
      // 伏せた所と値の欄は、slot で差し込んだものも含める
      if (under(node, hidden)) continue
      if (under(node, holds)) { flush(); push("VALUE", node.nodeType === 3 ? node.data : node.innerText); continue }
      if (node.nodeType === 3) {
        const e = node.parentElement ?? node.getRootNode().host
        if (visible(e) && (!node.data.trim() || drawn(node))) line += node.data
        continue
      }
      flush()
      if (node.nodeType !== 1 || hidden(node) || ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"].includes(node.tagName)) continue
      const shown = visible(node)
      if (shown) {
        for (const [name, kind] of [["aria-label", "読み上げ名"], ["title", "吹き出し"], ["alt", "代わりの文"], ["placeholder", "欄の中の例"]]) push(kind, node.getAttribute(name))
        if (node.tagName === "INPUT" && ["submit", "button", "reset"].includes(node.type)) push("ボタン", node.value)
        else if ((node.tagName === "INPUT" && !["hidden", "checkbox", "radio", "file", "range", "color"].includes(node.type) || node.tagName === "TEXTAREA") && !secret(node)) push("VALUE", node.value)
        // どれを選んでいるかは、値なので分けない
        if (node.tagName === "SELECT") for (const o of node.options) push("選択肢", o.label)
        for (const pseudo of ["::before", "::after"]) for (const [, s] of getComputedStyle(node, pseudo).content.matchAll(/"((?:[^"\\]|\\.)*)"/g)) push("飾りの文字", s)
      }
      // 欄と選択肢の中身は、上で読んだ
      if (["TEXTAREA", "SELECT"].includes(node.tagName)) continue
      if (holds(node)) { if (shown) push("VALUE", node.innerText); continue }
      if (node.shadowRoot) walk(node.shadowRoot)
      walk(node)
    }
    flush()
  }
  // 上から下へたどるので、起点より外の要素は、ここで照らし合わせる
  const root = hidden(document.documentElement)
  const title = document.querySelector("title")
  if (!root && !(document.head && hidden(document.head)) && !(title && hidden(title))) push("題名", document.title)
  if (!root && !hidden(document.body)) walk(document.body)
  return out
}

/**
 * 画面の中で動く。秘密の欄の値が文字で見えている所（表示に切り替えたパスワード、確認コード、カード番号）に印を付ける。
 * 撮影で塗る。伏せ字で描く type="password" は、そのまま撮る
 */
export function markSecrets() {
  const walk = (root) => {
    for (const e of root.querySelectorAll("*")) {
      if (e.shadowRoot) walk(e.shadowRoot)
      if (e.tagName === "INPUT" && e.type !== "password" && e.value && /password|one-time-code|(?:^|\s)cc-/i.test(e.getAttribute("autocomplete") ?? "")) e.setAttribute("data-business-ui-secret", "")
    }
  }
  walk(document)
}

/** 画面の中で動く。開いた面が画面全体を覆っているか。覆っていれば、全体ではなく見えている範囲を撮る */
export function covered() {
  return !!document.querySelector("dialog:modal") || [...document.body.querySelectorAll("*")].some((e) => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e)
    return s.position === "fixed" && r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9 && s.pointerEvents !== "none" && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  })
}

/**
 * pages は [{ id, url }]、states は { id: { 名前: (page) => 開く操作 } }。
 * 撮影は [{ id, screen, name, image: Buffer, texts, values, structure }]。values は資料に書かない。開けない画面や状態があれば例外にする（漏れのある資料は作らない）
 */
export async function captureScreens({ browser, pages, states = {}, views, mask = [], now, locale, timezone, allowed }) {
  const captures = []
  for (const { id, url } of pages) {
    const shots = [...views.map((view) => ({ name: view.name, view })), ...Object.entries(states[id] ?? {}).map(([name, open]) => ({ name: `state-${name}`, view: views[0], open }))]
    for (const { name, view, open } of shots) {
      // サービスワーカーは止めない。手元のデモが、模擬のデータを返すのに使うことがある
      const context = await browser.newContext({ viewport: { width: view.width, height: view.height }, colorScheme: view.colorScheme, locale, timezoneId: timezone, reducedMotion: "reduce" })
      let away = () => undefined
      // 手元を離れた画面は、開かず、操作せず、資料にしない
      const stay = (page) => {
        const to = away() ?? (allowed && !allowed(page.url()) ? page.url() : undefined)
        if (to) throw new Error(`手元の画面ではない所へ移ろうとした: ${to}`)
      }
      try {
        const page = await context.newPage()
        if (allowed) away = await guard(context, page, allowed)
        await page.clock.setFixedTime(new Date(now))
        const response = await page.goto(url, { waitUntil: "load" })
        if (response && !response.ok()) throw new Error(`HTTP ${response.status()}`)
        // 通信が止まらない画面があるので、静かになるのは少しだけ待つ
        await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {})
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(700)
        stay(page)
        if (open) { await open(page); await page.waitForTimeout(500); stay(page) }
        const read = await page.evaluate(extractText, mask)
        const texts = read.filter((t) => t.kind !== "VALUE"), values = read.filter((t) => t.kind === "VALUE").map((t) => t.text)
        const structure = await page.evaluate(extractStructure, mask)
        await page.evaluate(markSecrets)
        // 覆いは全体の撮影だと途中で切れ、崩れに見える
        const image = await page.screenshot({ fullPage: !(await page.evaluate(covered)), animations: "disabled", caret: "hide", mask: [...mask, "[data-business-ui-secret]"].map((s) => page.locator(s)) })
        stay(page)
        captures.push({ id: `${id}/${name}`, screen: id, name, image, texts, values, structure })
      } catch (e) {
        const why = away() ? `手元の画面ではない所へ移ろうとした: ${away()}` : e.message.split("\n")[0].slice(0, 160)
        throw new Error(`撮れない: ${id}/${name}  ${why}`)
      } finally { await context.close() }
    }
  }
  return captures
}
