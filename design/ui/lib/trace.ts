import { ms } from "./timing"

type Target = HTMLElement | SVGElement
// 表のカーソルの入力欄は透明で、下のセルが光る
const targets = "[data-cell], [data-trace], input:not([type=hidden], [data-cursor]), textarea"
// 値なしの data-trace は、React が "true" と書き出す
const read = (e: Target) => (e.dataset.trace && e.dataset.trace !== "true" ? e.dataset.trace : e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement ? e.value : e.textContent)
const all = (selector: string, root: ParentNode = document) => [...root.querySelectorAll<Target>(selector)]

type Sides = Record<"top" | "right" | "bottom" | "left", number>
const none: Sides = { top: 0, right: 0, bottom: 0, left: 0 }

/** 固定した見出しや列が、スクロールする範囲の端をどれだけ覆うか */
function covered(box: Element, e: Target) {
  const edges = { ...none }
  // 固定した列の中の要素は、横にはいつも見えている
  const pinned = e.closest(".sticky")
  box.querySelectorAll<HTMLElement>(".sticky").forEach((s) => {
    if (s.contains(e)) return
    const at = getComputedStyle(s), row = !pinned && s.parentElement!.contains(e)
    for (const side of ["top", "bottom"] as const) if (at[side] !== "auto") edges[side] = Math.max(edges[side], parseFloat(at[side]) + s.offsetHeight)
    if (row) for (const side of ["left", "right"] as const) if (at[side] !== "auto") edges[side] = Math.max(edges[side], parseFloat(at[side]) + s.offsetWidth)
  })
  return edges
}

/** 枠からはみ出した分。上と左は負、下と右は正。はみ出していなければ 0 */
function outside(e: Target, b: Sides, m = none) {
  const r = e.getBoundingClientRect(), over = (a: number, z: number, from: number, to: number) => (a < from - 1 ? a - from : z > to + 1 ? Math.min(z - to, a - from) : 0)
  return { x: over(r.left, r.right, b.left + m.left, b.right - m.right), y: over(r.top, r.bottom, b.top + m.top, b.bottom - m.bottom) }
}
/** スクロールバーを除いた、中身が見える範囲 */
const inner = (box: Element): Sides => { const { left, top } = box.getBoundingClientRect(), x = left + box.clientLeft, y = top + box.clientTop; return { left: x, top: y, right: x + box.clientWidth, bottom: y + box.clientHeight } }
const scrolls = (box: Element) => /auto|scroll/.test(getComputedStyle(box).overflow)

/** 全体が見えているか。切り取る枠の外と、固定した見出しや列の裏は、見えていないとみなす */
function visible(e: Target) {
  const r = e.getBoundingClientRect(), out = (b: Sides, m?: Sides) => { const o = outside(e, b, m); return o.x || o.y }
  if (!r.width || !r.height || out({ top: 0, left: 0, right: innerWidth, bottom: innerHeight })) return false
  for (let box = e.parentElement; box; box = box.parentElement) {
    if (getComputedStyle(box).overflow === "visible") continue
    if (scrolls(box) ? out(inner(box), covered(box, e)) : out(box.getBoundingClientRect())) return false
  }
  return true
}

/** 1つも見えていなければ、最初の1つが見える所まで送る。1つでも見えていれば、見ている所を動かさない */
export function reveal(hits: Target[]) {
  // 並べ替えで滑っている行は、滑り終えた位置で測る
  const slides = document.getAnimations().filter((a) => !(a instanceof CSSAnimation || a instanceof CSSTransition)).map((a) => a.effect as KeyframeEffect)
  const moving = slides.map((s) => s.target)
  slides.forEach((s) => { s.target = null })
  const e = hits.find((h) => h.getClientRects().length)
  if (e && !hits.some(visible)) {
    e.scrollIntoView({ block: "nearest", inline: "nearest" })
    // 固定した見出しや列の裏に入った分だけ、さらに送る
    let box = e.parentElement
    while (box && !scrolls(box)) box = box.parentElement
    if (box) { const { x, y } = outside(e, inner(box), covered(box, e)); box.scrollBy({ left: x, top: y, behavior: "instant" }) }
  }
  slides.forEach((s, i) => { s.target = moving[i] })
}

/** 並び順が変わった行。順番を保った行をできるだけ多く残し、残りを動いた行とみなす */
function movedRows(before: Target[], now: Target[]) {
  const was = new Map(before.map((e, i) => [e, i])), rows = now.filter((e) => was.has(e)), at = rows.map((e) => was.get(e)!)
  const ends: number[] = [], prev: number[] = []
  at.forEach((v, i) => {
    let lo = 0, hi = ends.length
    while (lo < hi) { const mid = (lo + hi) >> 1; if (at[ends[mid]] < v) lo = mid + 1; else hi = mid }
    prev[i] = lo ? ends[lo - 1] : -1
    ends[lo] = i
  })
  const kept = new Set<number>()
  for (let i = ends.at(-1) ?? -1; i >= 0; i = prev[i]) kept.add(i)
  return rows.filter((_, i) => !kept.has(i))
}

/**
 * 取り消しとやり直しで変わった場所を、淡く光らせて示す。どこも見えていなければ、最初の場所まで送る。useHistory が、状態を変える直前に呼ぶ。
 * 表のセルと入力欄は自動で見つける。ほかの場所は data-trace を付ける。文字に出ない値は data-trace の値に入れる。
 * data-row を付けた行は、戻ってきたときと、順番だけが変わったときも光る。
 */
export function trace() {
  const before = new Map(all(targets).map((e) => [e, read(e)])), rows = all("[data-row]"), had = new Set(rows)
  requestAnimationFrame(() => {
    const now = all(targets), after = all("[data-row]")
    // 別の画面へ移ったときは、比べる相手がない
    if (!now.some((e) => before.has(e))) return
    let hits = now.filter((e) => { if (before.has(e)) return before.get(e) !== read(e); const row = e.closest<Target>("[data-row]"); return !!row && !had.has(row) })
    if (!hits.length) hits = movedRows(rows, after).flatMap((r) => all(targets, r))
    if (hits.length) reveal(hits)
    const on = getComputedStyle(document.documentElement).getPropertyValue("--color-trace"), off = "transparent"
    for (const e of hits.slice(0, 200)) {
      const timing = { duration: ms("--transition-duration-trace") }
      // 図の中の文字は、縁取りの色で示す
      if (e instanceof SVGElement) { const rest = getComputedStyle(e).stroke; e.animate([{ stroke: on }, { stroke: on, offset: 0.4 }, { stroke: rest }], timing); continue }
      // 帯は色で状態を表すので、面を塗らずに縁で示す
      const face = (c: string) => (e.classList.contains("band") ? { outline: `3px solid ${c}`, outlineOffset: "1px" } : { boxShadow: `inset 0 0 0 99px ${c}` })
      e.animate([face(on), { ...face(on), offset: 0.4 }, face(off)], timing)
    }
  })
}
