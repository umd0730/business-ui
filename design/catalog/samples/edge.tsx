import { scrollEdges } from "@ui/motion"

const days = Array.from({ length: 14 }, (_, i) => `1/${i + 12}`)
const lines = ["第1プレス", "第2プレス", "第3プレス", "脱脂洗浄機", "焼付乾燥炉 1号", "コンプレッサ A"]
const planned = (line: number, day: number) => 180 + ((line * 37 + day * 23) % 90)

export default function EdgeSample() {
  return (
    <div onScroll={scrollEdges} style={{ maxHeight: 180 }} tabIndex={0} role="group" aria-label="設備ごとの日別の計画数" className="focus-inset w-dialog max-w-full overflow-auto">
      <table className="border-separate border-spacing-0 whitespace-nowrap">
        <thead className="edge-y sticky top-0 z-sticky">
          <tr>
            <th scope="col" className="edge-x sticky left-0 z-pin h-row bg-surface px-2 text-left font-normal text-text-muted">設備</th>
            {days.map((d) => <th key={d} scope="col" className="h-row bg-surface px-3 text-right font-normal text-text-muted">{d}</th>)}
          </tr>
        </thead>
        <tbody>
          {lines.map((name, i) => (
            <tr key={name}>
              <th scope="row" className="edge-x sticky left-0 z-pin h-row border-t border-border bg-surface px-2 text-left font-normal">{name}</th>
              {days.map((d, j) => <td key={d} className="h-row border-t border-border px-3 text-right">{planned(i, j)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
