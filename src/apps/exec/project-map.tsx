import { useState } from "react"
import { formatFixed, formatInt } from "@/lib/format"
import { useSize } from "@/lib/hooks"
import { isComposing } from "@/lib/input"
import { fromDay, linear, ticks, toDay } from "@/lib/scale"
import { cn } from "@/lib/utils"
import { ALERT, gap, margin, type Project } from "./data"

const L = 48, R = 48, T = 32, B = 32
/**
 * 納期と粗利率の分布。円の面積が受注額、縦の線が計画からの動き。
 * 納期が近く、大きく、下がっている案件が、左下の大きな円として見つかる。
 */
export function ProjectMap({ projects, open, onOpen }: { projects: Project[]; open: string | null; onOpen: (id: string) => void }) {
  const [ref, { width, height }] = useSize<HTMLDivElement>()
  const [hover, setHover] = useState<string | null>(null)
  const days = projects.map((p) => toDay(p.due)), rates = projects.flatMap((p) => [margin(p, "plan"), margin(p, "forecast")])
  const from = Math.min(...days) - 12, to = Math.max(...days) + 12
  const scale = ticks(Math.min(0, ...rates), Math.max(...rates), 5), top = scale.values.at(-1)!
  const x = linear([from, to], [L, width - R]), y = linear([scale.values[0], top], [height - B, T])
  const months = Array.from({ length: to - from + 1 }, (_, i) => fromDay(from + i)).filter((d) => d.endsWith("/01"))
  const radius = (p: Project) => Math.sqrt(p.amount) * 2.4
  const list = [...projects].sort((a, b) => b.amount - a.amount)
  const focus = projects.find((p) => p.id === hover)
  return (
    <div ref={ref} className="relative min-h-0 flex-1 overflow-hidden">
      {width > 0 && height > 0 && (
        <>
          <svg width={width} height={height} role="group" aria-label="納期と粗利率の分布" className="morph block">
            {scale.values.map((v) => <g key={v}><line x1={L} x2={width - 16} y1={y(v)} y2={y(v)} className={v === 0 ? "stroke-border-control" : "stroke-border"} /><text x={L - 8} y={y(v)} dy="0.35em" textAnchor="end" className="fill-text-muted text-axis">{formatFixed(v, 0)}%</text></g>)}
            {months.map((d) => <g key={d}><line x1={x(toDay(d))} x2={x(toDay(d))} y1={T} y2={height - B} className="stroke-border" /><text x={x(toDay(d)) + 4} y={height - 12} className="fill-text-muted text-axis">{d.slice(0, 7)}</text></g>)}
            {list.map((p) => {
              const cx = x(toDay(p.due)), low = gap(p) <= ALERT, on = p.id === open, r = radius(p)
              return (
                // ui-original: 分布図の点。位置が納期と粗利率、大きさが受注額を表す
                <g
                  key={p.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${p.name} 粗利率の見込み${formatFixed(margin(p, "forecast"), 1)}%`}
                  onClick={() => onOpen(p.id)} onKeyDown={(e) => { if (!isComposing(e) && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(p.id) } }}
                  onPointerEnter={() => setHover(p.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(p.id)} onBlur={() => setHover(null)}
                  className={cn("cursor-pointer transition-opacity", hover && hover !== p.id && "opacity-40")}
                >
                  <circle cx={cx} cy={y(margin(p, "forecast"))} r={r} fillOpacity="0.24" strokeWidth={on ? 3 : 1.5} className={low ? "fill-danger stroke-danger" : on ? "fill-brand stroke-brand" : "fill-text-muted stroke-text-muted"} />
                  <path d={`M${cx - 6} ${y(margin(p, "plan"))}h12M${cx} ${y(margin(p, "plan"))}V${y(margin(p, "forecast"))}`} strokeWidth="2" className={low ? "stroke-danger" : "stroke-text-muted"} />
                  <text x={cx + r + 6} y={y(margin(p, "forecast"))} dy="0.35em" className={cn("text-body", on ? "fill-text font-bold" : "fill-text")}>{p.id}</text>
                </g>
              )
            })}
          </svg>
          {focus && (
            <div role="status" style={{ top: Math.max(8, y(margin(focus, "forecast")) - 40), ...(x(toDay(focus.due)) > width / 2 ? { right: width - x(toDay(focus.due)) + radius(focus) + 12 } : { left: x(toDay(focus.due)) + radius(focus) + 56 }) }} className="pointer-events-none absolute max-w-field-lg rounded-overlay border border-border-strong bg-raised px-3 py-2 shadow-overlay">
              <p className="font-bold">{focus.name}</p>
              <p>粗利率 {formatFixed(margin(focus, "forecast"), 1)}%　計画 {formatFixed(margin(focus, "plan"), 1)}%</p>
              <p>受注額 {formatInt(focus.amount)}百万円　納期 {focus.due}</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
