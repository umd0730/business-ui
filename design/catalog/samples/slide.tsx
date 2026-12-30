import { useState } from "react"
import { Slide } from "@ui/motion"
import { formatInt } from "@ui/lib/format"
import { cn } from "@ui/lib/utils"

const metrics = [{ key: "orders", name: "受注高", value: 2189 }, { key: "sales", name: "売上高", value: 1966 }, { key: "profit", name: "営業利益", value: 169 }]

export default function SlideSample() {
  const [metric, setMetric] = useState("profit")
  return (
    <Slide selected={metric} onSelected={setMetric} role="tablist" aria-label="指標" className="grid w-dialog max-w-full grid-cols-3 rounded-overlay bg-hover p-1">
      {metrics.map(({ key, name, value }) => (
        <button key={key} data-thumb={key} type="button" role="tab" aria-selected={key === metric} tabIndex={key === metric ? 0 : -1} onClick={() => setMetric(key)} className="focus-inset rounded-inner px-3 py-2 text-left">
          <span className={cn("block", key !== metric && "text-text-muted")}>{name}</span>
          <span className="block text-figure font-bold">{formatInt(value)}</span>
        </button>
      ))}
    </Slide>
  )
}
