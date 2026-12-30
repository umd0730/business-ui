import { useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type FocusEvent, type KeyboardEvent, type PointerEvent, type RefObject, type UIEvent } from "react"
import { useThumb } from "@ui/lib/hooks"
import { reducedMotion, timing } from "@ui/lib/timing"
import { cn } from "@ui/lib/utils"

// 画面を作る側が選ぶ動き。どの場面でどれを使うかは design/COMPONENT_SPEC.md の「動かす」にある

/**
 * なぞっている選択肢の後ろを、淡い面が追いかける。選択肢に data-glide を付ける。選択肢の側に hover の背景は付けない。
 * 矢印キーで動く印を自分で持つ一覧では、選択肢の data-glide に名前を付け、今の名前を at に渡す。
 */
export function Glide({ at, className, children, ...props }: ComponentProps<"div"> & { at?: string }) {
  const root = useRef<HTMLDivElement>(null), current = useRef<HTMLElement | null>(null)
  const [box, setBox] = useState<CSSProperties | null>(null)
  const to = (e: HTMLElement | null) => {
    if (!e) { current.current = null; return setBox(null) }
    const first = !current.current // 最初の1つは、離れた所から滑り込ませない
    current.current = e
    const next = { width: e.offsetWidth, height: e.offsetHeight, translate: `${e.offsetLeft}px ${e.offsetTop}px` }
    setBox((b) => (b && b.translate === next.translate && b.width === next.width && b.height === next.height ? b : first ? { ...next, transitionDuration: "0ms" } : next))
  }
  const find = (t: EventTarget) => { const e = (t as Element).closest<HTMLElement>("[data-glide]"); if (e && root.current?.contains(e)) to(e) }
  useLayoutEffect(() => { if (at !== undefined) to(root.current!.querySelector<HTMLElement>(`[data-glide="${CSS.escape(at)}"]`)) })
  // 開いたときに自動で当たるフォーカスには面を出さない。選択済みに見えるため。Tab と矢印キーは、離したときの移った先を追う。
  // メニューと Select の項目は、フォーカスがそのまま今の項目なので、当たれば追う
  const follow = at === undefined && {
    onPointerMove: (e: PointerEvent) => find(e.target), onFocus: (e: FocusEvent) => { if (e.target.matches("[role=option], [role^=menuitem]")) find(e.target) },
    onKeyUp: (e: KeyboardEvent) => { if (e.key === "Tab" || e.key.startsWith("Arrow")) find(e.target) },
    onPointerLeave: () => to(null), onBlur: (e: FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget)) to(null) },
  }
  return <div {...props} {...follow} ref={root} className={cn("relative isolate", className)}>{box && <span aria-hidden className="glide" style={box} />}{children}</div>
}

/**
 * 選んだものの後ろへ、面が滑る。選択肢に data-thumb で名前を付け、選んだ名前を selected に渡す。onSelected を渡すと、左右の矢印キーでも選び直せる。
 * 短い値の切り替えは Segmented、見せ方の切り替えは Tabs に入っている。数値やカードを選ばせるときに使う。
 */
export function Slide({ selected, onSelected, face = "rounded-inner bg-raised shadow-control", className, children, ...props }: Omit<ComponentProps<"div">, "onKeyDown"> & { selected: string; onSelected?: (name: string) => void; /** 滑る面の見た目 */ face?: string }) {
  const [root, thumb] = useThumb<HTMLDivElement>(selected)
  const step = (e: KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key], all = [...root.current!.querySelectorAll<HTMLElement>("[data-thumb]")]
    if (!d || !onSelected) return
    e.preventDefault()
    const next = all[(all.findIndex((x) => x.dataset.thumb === selected) + d + all.length) % all.length]
    onSelected(next.dataset.thumb!)
    next.focus()
  }
  return <div {...props} ref={root} onKeyDown={step} className={cn("relative isolate", className)}>{thumb && <span aria-hidden style={{ ...thumb, zIndex: -1 }} className={cn("thumb", face)} />}{children}</div>
}

/**
 * スクロールで続きが隠れたことを、端の影で示す。スクロールする要素の onScroll に渡し、固定した見出しに edge-y、固定した列に edge-x を付ける。
 * Grid には入っている。自作の表や一覧で使う。
 */
export function scrollEdges(e: UIEvent<HTMLElement>) {
  const el = e.currentTarget
  el.dataset.scrolled = `${el.scrollLeft > 0 ? "x" : ""} ${el.scrollTop > 0 ? "y" : ""}`
}

/**
 * 並べ替えや絞り込みで場所が変わった行を、元の場所から滑らせる。行に data-row で名前を付け、並び順を order に渡す。
 * Grid には入っている。カードや自作の一覧で使う。
 */
export function useReorder(root: RefObject<HTMLElement | null>, order: unknown) {
  const tops = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const el = root.current, next = new Map<string, number>()
    if (!el) return
    const reach = el.clientHeight, from = el.scrollTop, still = reducedMotion()
    const seen = (y: number) => y > from - reach && y < from + reach * 2
    el.querySelectorAll<HTMLElement>("[data-row]").forEach((row) => {
      const key = row.dataset.row!, was = tops.current.get(key), y = row.offsetTop
      next.set(key, y)
      if (still || was === undefined || was === y || !(seen(was) || seen(y))) return
      const by = Math.max(-reach, Math.min(reach, was - y)) // 遠くから来る行も、見える範囲から入る
      row.animate({ transform: [`translateY(${by}px)`, "none"] }, timing("--transition-duration-move", "--ease-move"))
    })
    tops.current = next
  }, [root, order])
}
