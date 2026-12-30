import { HistoryButtons } from "@ui/history"
import { NumberInput } from "@ui/input"
import { useHistory } from "@ui/lib/hooks"
import { formatInt } from "@ui/lib/format"

const limits = { step: 1, min: 0, max: 999 }

export default function TraceSample() {
  const h = useHistory({ 材料費: 71, 外注費: 52 }) // これだけで、Ctrl+Z で変わった欄が光る
  return (
    <div className="flex flex-wrap items-center gap-4">
      {Object.entries(h.value).map(([name, value]) => (
        <span key={name} className="flex items-center gap-2 whitespace-nowrap">
          {name}<span className="w-field-sm"><NumberInput aria-label={name} unit="百万円" limits={limits} strict value={value} onChange={(v) => v !== null && h.set((x) => ({ ...x, [name]: v }))} /></span>
        </span>
      ))}
      {/* 表のセルと入力欄のほかは、data-trace を付けた場所が光る */}
      <span data-trace className="rounded-control px-2 font-bold">合計 {formatInt(Object.values(h.value).reduce((a, b) => a + b, 0))}百万円</span>
      <HistoryButtons history={h} />
    </div>
  )
}
