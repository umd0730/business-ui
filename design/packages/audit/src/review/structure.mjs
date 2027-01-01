// 撮影した状態ごとの画面の構造を、ブラウザの中で数える。画像と同じ瞬間のものだけを数え、意図は読まない

/**
 * 画面の中で動く。page.evaluate にそのまま渡すため、外の変数を参照しない。
 * mask に当たる要素の中の文言は読まない（数は数える）。入力した値、選んだ値は、名前にも読まない。割合と位置は、最初の画面（viewport）に対する整数の%
 */
export function extractStructure(mask) {
  const W = innerWidth, H = innerHeight
  const clean = (s) => String(s ?? "").replace(/[\u200b-\u200d\u2060\ufeff]/g, "").replace(/\s+/g, " ").trim()
  const short = (s, n = 40) => { const t = clean(s); return t.length > n ? `${t.slice(0, n)}…` : t }
  // 画面に描かれる親。slot で差し込んだ要素は、slot の側をたどる
  const parentOf = (e) => e.assignedSlot ?? e.parentElement ?? e.getRootNode().host ?? null
  const childrenOf = (e) => [...(e.shadowRoot?.children ?? []), ...e.children]
  const hidden = (e) => mask.some((s) => e.matches(s))
  const masked = (e) => { for (let n = e; n; n = parentOf(n)) if (hidden(n)) return true; return false }
  const visible = (e) => {
    while (e && getComputedStyle(e).display === "contents") e = parentOf(e)
    return !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  }
  // 中の文字が、子孫も含めて入力した値や選んだ値になる要素。capture.mjs の holds と同じ
  const VALUE_HOLDERS = '[contenteditable="" i], [contenteditable="true" i], [contenteditable="plaintext-only" i], [role~=textbox i], [role~=searchbox i], [role~=spinbutton i], [role~=slider i], [role~=combobox i]'
  const holds = (e) => e.isContentEditable || e.matches(VALUE_HOLDERS)
  const inValue = (e) => { for (let n = e; n; n = parentOf(n)) if (holds(n)) return true; return false }
  // 選択肢の一覧は、項目を画面の文言として数えるが、名前にはしない
  const choices = (e) => e.matches("[role~=listbox i]")
  /** 伏せる要素と、見えない要素と、入力した値を除いた文字 */
  const textOf = (e) => {
    if (!e || masked(e) || inValue(e)) return ""
    let out = ""
    const walk = (node) => {
      if (node.nodeType === 3) { out += node.data; return }
      if (node.nodeType !== 1 || hidden(node) || ["SCRIPT", "STYLE", "TEMPLATE", "SELECT", "TEXTAREA"].includes(node.tagName) || holds(node) || choices(node) || !visible(node)) return
      // 描かれる順にたどる。slot は、差し込まれたものを読む
      const slotted = node.tagName === "SLOT" ? node.assignedNodes() : []
      for (const c of slotted.length ? slotted : (node.shadowRoot ?? node).childNodes) walk(c)
    }
    walk(e)
    return clean(out)
  }
  const byId = (e, id) => e.getRootNode().getElementById?.(id) ?? document.getElementById(id)
  const referenced = (e, attribute) => (e.getAttribute(attribute) ?? "").split(/\s+/).filter(Boolean).map((id) => byId(e, id)).filter(Boolean)
  const nameOf = (e) => {
    if (masked(e)) return "（伏せた）"
    const by = referenced(e, "aria-labelledby").map(textOf).join(" ")
    const label = e.labels?.length ? [...e.labels].map(textOf).join(" ") : ""
    // value は、ボタンの表示になる種類だけを読む。ほかの欄の value は、入力した値
    const caption = e.tagName === "INPUT" && ["submit", "button", "reset"].includes(e.type) ? e.value : ""
    return short(e.getAttribute("aria-label") || by || label || caption || textOf(e) || e.getAttribute("placeholder") || e.getAttribute("title") || e.getAttribute("name") || "")
  }
  const rectOf = (e) => e.getBoundingClientRect()
  const percent = (v, whole) => Math.round((v / whole) * 100)
  const place = (r) => ({ left: percent(r.left + scrollX, W), top: percent(r.top + scrollY, H), width: percent(r.width, W), height: percent(r.height, H), inFirstView: r.top + scrollY < H && r.bottom + scrollY > 0 && r.left < W && r.right > 0 })
  const union = (rects) => rects.reduce((a, r) => (a ? { left: Math.min(a.left, r.left), top: Math.min(a.top, r.top), right: Math.max(a.right, r.right), bottom: Math.max(a.bottom, r.bottom) } : { left: r.left, top: r.top, right: r.right, bottom: r.bottom }), null)
  /** 最初の画面の中で、矩形が覆う割合。重なりは2回数えない */
  const covered = (rects) => {
    const cols = 48, rows = 36
    let hit = 0
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = ((i + 0.5) * W) / cols, y = ((j + 0.5) * H) / rows
      if (rects.some((r) => x >= r.left + scrollX && x < r.right + scrollX && y >= r.top + scrollY && y < r.bottom + scrollY)) hit++
    }
    return percent(hit, cols * rows)
  }

  // 開いた覆いがあれば、その中だけを数える。後ろの画面は、覆いのない状態の撮影で数える
  const all = []
  const collect = (e) => { if (["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "HEAD"].includes(e.tagName)) return; all.push(e); for (const c of childrenOf(e)) collect(c) }
  collect(document.body)
  // 部品によっては aria-modal を付けず、面の外を aria-hidden か inert にする。
  // 飾りの図にも aria-hidden は付くので、面の外の本文と操作が、すべて閉ざされているときだけ覆いとみなす。
  // 知らせの領域（読み上げを続けるため、閉ざさない）と、面から開いて外に描く選択肢やカレンダーは数えない
  const within = (e, test) => { for (let n = e; n; n = parentOf(n)) if (test(n)) return true; return false }
  const content = (e) => e.matches("button, input:not([type=hidden]), select, textarea, a[href], [role=button]") || [...e.childNodes].some((n) => n.nodeType === 3 && clean(n.data))
  const shut = (n) => n.getAttribute("aria-hidden") === "true" || n.inert
  const shutsOut = (face) => {
    const outside = all.filter((e) => e !== document.body && content(e) && visible(e) && !within(e, (n) => n === face || n.matches("[aria-live], [role=status], [role=alert], [role=log], [role=listbox], [role=menu], [role=tooltip], [role=dialog], [role=alertdialog]")))
    return outside.length > 0 && outside.every((e) => within(e, shut))
  }
  // 開いたままの面の中から開いた吹き出し（日付の欄のカレンダーなど）は、その面の一部。重ねた覆いは、元の面を閉ざす
  const popup = (face) => !!face.id && all.some((t) => (t.getAttribute("aria-controls") ?? "").split(/\s+/).includes(face.id) && within(parentOf(t), (n) => n !== face && n.matches("[role=dialog], [role=alertdialog], dialog") && !within(n, shut)))
  const ariaModal = (e) => e.getAttribute("aria-modal")?.toLowerCase()
  const declared = (e) => e.matches("dialog:modal") || ariaModal(e) === "true"
  const inferred = (e) => ["dialog", "alertdialog"].includes(e.getAttribute("role")) && ariaModal(e) !== "false" && !popup(e) && shutsOut(e)
  const faces = all.filter((e) => visible(e) && !inValue(parentOf(e)) && (declared(e) || inferred(e)))
  // 明示した覆いが閉ざされずにあれば、推測した面で上書きしない。上に面を重ねると、下の面は閉ざされる
  const modal = faces.filter((e) => declared(e) && !within(e, shut)).at(-1) ?? faces.at(-1)
  const nodes = []
  if (modal) { const walk = (e) => { nodes.push(e); for (const c of childrenOf(e)) walk(c) }; walk(modal) }
  else nodes.push(...all)
  // 値を持つ欄の中の見出し、一覧、操作などは、値の一部なので数えない
  const shown = nodes.filter((e) => visible(e) && !inValue(parentOf(e)))
  const inside = (e, selector) => { for (let n = e; n; n = parentOf(n)) if (n.matches(selector)) return n; return null }
  const role = (e) => e.getAttribute("role")

  /* ---------- 入力欄 ---------- */
  const FIELD_ROLES = ["textbox", "searchbox", "combobox", "spinbutton", "slider", "switch", "checkbox", "radio", "listbox", "radiogroup"]
  const isField = (e) => (e.tagName === "INPUT" && !["hidden", "submit", "button", "reset", "image"].includes(e.type)) || ["TEXTAREA", "SELECT"].includes(e.tagName) || FIELD_ROLES.includes(role(e)) || ["", "true", "plaintext-only"].includes(e.getAttribute("contenteditable")?.toLowerCase())
  const clear = (color) => color === "transparent" || /(?:,|\/)\s*0(?:%)?\s*\)$/.test(color)
  /** 文字も面も枠も見えない欄は、一覧の上に重ねた入力の受け口などで、利用者には欄に見えない */
  const invisible = (e) => {
    if (!["INPUT", "TEXTAREA"].includes(e.tagName) || !["text", "search", "textarea", "number"].includes(e.type)) return false
    const style = getComputedStyle(e)
    return clear(style.color) && clear(style.backgroundColor) && ["Top", "Bottom"].every((side) => parseFloat(style[`border${side}Width`]) === 0 || clear(style[`border${side}Color`]))
  }
  const groups = new Set(), fields = []
  for (const e of shown.filter(isField)) {
    if (invisible(e)) continue
    // 欄の中の欄（combobox の中の input）や、選択の一覧の項目は、1つに数える
    if (fields.some((f) => f.element.contains(e))) continue
    if (role(e) === "listbox" && e.tagName !== "SELECT" && inside(e, "[role=combobox]")) continue
    const radio = e.tagName === "INPUT" && e.type === "radio" || role(e) === "radio"
    if (radio) {
      const group = inside(e, "[role=radiogroup], fieldset") ?? (e.name ? `name:${e.name}` : e.parentElement)
      if (groups.has(group)) continue
      groups.add(group)
    }
    const labels = [...(e.labels ?? []), ...referenced(e, "aria-labelledby")]
    const name = nameOf(e), label = `${labels.map(textOf).join(" ")} ${e.getAttribute("aria-label") ?? ""}`
    const filter = e.type === "search" || role(e) === "searchbox" || !!inside(e, "[role=search], search") || /検索|絞り込|search|filter/i.test(`${label} ${e.getAttribute("placeholder") ?? ""}`)
    const required = e.required === true || e.getAttribute("aria-required") === "true" || /必須/.test(label)
    fields.push({
      element: e, name, required, optional: !required && /任意|optional/i.test(label), filter,
      table: !!inside(e, "table, [role=grid], [role=treegrid], [role=table]"),
      readonly: e.disabled === true || e.readOnly === true || e.getAttribute("aria-disabled") === "true",
      type: e.tagName === "INPUT" ? e.type : role(e) ?? e.tagName.toLowerCase(),
      rect: union([e, ...labels.filter(visible)].map(rectOf).filter((r) => r.width > 0 && r.height > 0)) ?? rectOf(e),
    })
  }
  // 入力の量として数えるのは、表の中の編集と、探すための欄を除いた、書ける欄
  const form = fields.filter((f) => !f.filter && !f.table && !f.readonly)
  const box = union(form.map((f) => f.rect))

  /* ---------- 一覧 ---------- */
  const lists = []
  for (const e of shown) {
    const table = e.tagName === "TABLE" || ["table", "grid", "treegrid"].includes(role(e))
    const list = ["UL", "OL"].includes(e.tagName) || role(e) === "list" || (role(e) === "listbox" && e.tagName !== "SELECT" && !inside(e, "[role=combobox]"))
    if (!table && !list) continue
    if (inside(e, "nav, [role=navigation], [role=menu], [role=menubar], [role=tablist]") || lists.some((l) => l.element.contains(e))) continue
    const items = table
      ? (() => { const rows = [...e.querySelectorAll("tr, [role=row]")].filter((r) => visible(r) && !r.closest("thead") && !r.querySelector(":scope > th[scope=col], :scope > [role=columnheader]")); return rows.length })()
      : [...e.children].filter(visible).length
    // 2件以下の箇条書きは、一覧に数えない
    if (!table && items < 3) continue
    const r = rectOf(e)
    if (!r.width || !r.height) continue
    lists.push({ element: e, rect: r, kind: table ? "表" : "一覧", name: masked(e) ? "（伏せた）" : short(e.getAttribute("aria-label") || textOf(e.querySelector("caption")) || ""), rows: items, ...place(r) })
  }
  // 位置と確認候補は、同じ一覧で数える。3件（context.mjs の THRESHOLDS.listRows）以上で、大きい順
  lists.sort((a, b) => (b.rows >= 3) - (a.rows >= 3) || b.rect.width * b.rect.height - a.rect.width * a.rect.height)
  const main = lists[0]
  let listPosition = null
  if (main && box) {
    const dx = (main.rect.left + main.rect.right) / 2 - (box.left + box.right) / 2, dy = (main.rect.top + main.rect.bottom) / 2 - (box.top + box.bottom) / 2
    // 左右に並ぶ（縦の範囲が重なる）なら左右、そうでなければ上下
    const side = main.rect.top < box.bottom && main.rect.bottom > box.top && (main.rect.right <= box.left || main.rect.left >= box.right)
    listPosition = `一覧は入力の${side ? (dx > 0 ? "右" : "左") : dy > 0 ? "下" : "上"}`
  }

  /* ---------- 補足の文 ---------- */
  const described = new Set(shown.flatMap((e) => referenced(e, "aria-describedby")))
  const supplement = (e) => (["P", "SMALL", "FIGCAPTION"].includes(e.tagName) || role(e) === "note" || described.has(e)) && textOf(e).length >= 15
  const breaks = (e) => /^(H[1-6]|BUTTON|A|TABLE|UL|OL|IMG|SVG|CANVAS|VIDEO|SUMMARY|HR)$/i.test(e.tagName) || isField(e) || ["heading", "button", "table", "list", "img"].includes(role(e))
  const runs = [], done = new Set()
  let run = []
  const flush = () => { if (run.length) runs.push(run); run = [] }
  let count = 0
  for (const e of shown) {
    if (done.has(parentOf(e))) { done.add(e); continue }
    if (supplement(e)) { count++; run.push(short(textOf(e))); done.add(e); continue }
    if (breaks(e)) { flush(); continue }
    // 説明でない本文が間にあれば、続きとは数えない
    if ([...e.childNodes].some((n) => n.nodeType === 3 && clean(n.data).length >= 2)) flush()
  }
  flush()

  /* ---------- 開いて見る所、操作、見出し、図や画像 ---------- */
  const unique = (list, n = 20) => [...new Set(list.filter(Boolean))].slice(0, n)
  const closed = [
    ...shown.filter((e) => e.tagName === "DETAILS" && !e.open).map((e) => `詳細「${nameOf(e.querySelector(":scope > summary") ?? e)}」`),
    ...shown.filter((e) => e.getAttribute("aria-expanded") === "false" && !isField(e)).map((e) => `開く「${nameOf(e)}」`),
    ...shown.filter((e) => e.getAttribute("aria-haspopup") === "dialog" && e.getAttribute("aria-expanded") === null).map((e) => `面を開く「${nameOf(e)}」`),
  ]
  // 選んだ値を表示する欄（combobox のボタンなど）は、欄として数え、操作には数えない
  const buttons = shown.filter((e) => !holds(e) && !choices(e) && (e.tagName === "BUTTON" || role(e) === "button" || (e.tagName === "INPUT" && ["submit", "button"].includes(e.type))))
  const submit = buttons.filter((e) => e.type === "submit" && inside(e, "form"))
  const media = shown.filter((e) => { const tag = e.tagName.toLowerCase(); if (!["img", "svg", "canvas", "video"].includes(tag)) return false; const r = rectOf(e); return r.width >= 120 && r.height >= 80 })
  const kinds = {}
  for (const e of media) kinds[e.tagName.toLowerCase()] = (kinds[e.tagName.toLowerCase()] ?? 0) + 1
  const byType = {}
  for (const f of form) byType[f.type] = (byType[f.type] ?? 0) + 1

  // 伏せた面は、属性の名前も読まない
  const face = !modal ? "" : masked(modal) ? "（伏せた）" : short(modal.getAttribute("aria-label") || referenced(modal, "aria-labelledby").map(textOf).join(" ").trim() || textOf(modal.querySelector("h1, h2, h3")), 30) || "名前なし"

  return {
    viewport: { width: W, height: H },
    pageHeightPercent: percent(document.documentElement.scrollHeight, H),
    scope: modal ? `開いた面の中（${face}）` : "画面全体",
    headings: shown.filter((e) => /^H[1-6]$/.test(e.tagName) || role(e) === "heading").slice(0, 20).map((e) => ({ level: Number(e.getAttribute("aria-level") ?? e.tagName.slice(1)) || 0, text: short(textOf(e)) })),
    fields: {
      total: form.length,
      inFirstView: form.filter((f) => place(f.rect).inFirstView).length,
      required: form.filter((f) => f.required).length,
      optional: form.filter((f) => f.optional).length,
      // 必須か任意かの印がない欄。どちらかは、この数からは分からない
      unmarked: form.filter((f) => !f.required && !f.optional).length,
      inTable: fields.filter((f) => f.table).length,
      filters: fields.filter((f) => f.filter && !f.table).length,
      readonly: fields.filter((f) => f.readonly && !f.filter && !f.table).length,
      byType,
      names: form.slice(0, 30).map((f) => f.name),
      areaShare: covered(form.map((f) => f.rect)),
      boundsShare: box ? covered([box]) : 0,
    },
    lists: lists.slice(0, 10).map(({ element: _e, rect: _r, ...l }) => l),
    listPosition,
    supplements: { count, longestRun: Math.max(0, ...runs.map((r) => r.length)), runs: runs.filter((r) => r.length >= 2).slice(0, 5) },
    closed: unique(closed),
    actions: { count: buttons.length, submit: unique(submit.map(nameOf)), names: unique(buttons.map(nameOf)) },
    media: { share: covered(media.map(rectOf)), kinds },
  }
}
