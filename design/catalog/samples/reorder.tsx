import { useMemo, useRef, useState } from "react"
import { useReorder } from "@ui/motion"
import { Segmented } from "@ui/segmented"

const works = [
  { id: "26-041", name: "ドアパネル自動搬送", due: "2027/02/26", late: 6 },
  { id: "26-038", name: "リチウム電池セル検査装置 2号機", due: "2027/01/29", late: 0 },
  { id: "26-047", name: "食品包装ライン 計量機連動改造", due: "2027/02/12", late: 11 },
  { id: "26-029", name: "サーボプレス 予防保全契約", due: "2027/03/31", late: 2 },
]

export default function ReorderSample() {
  const [by, setBy] = useState<"due" | "late">("due")
  const list = useRef<HTMLUListElement>(null)
  const order = useMemo(() => [...works].sort((a, b) => (by === "due" ? a.due.localeCompare(b.due) : b.late - a.late)), [by])
  useReorder(list, order)
  return (
    <div className="flex w-dialog max-w-full flex-col items-start gap-2">
      <Segmented label="並び順" value={by} onChange={setBy} options={[{ value: "due", label: "納期順" }, { value: "late", label: "遅れ順" }]} />
      <ul ref={list} className="relative w-full overflow-hidden">
        {order.map((w) => (
          <li key={w.id} data-row={w.id} className="flex h-row items-center gap-4 border-b border-border bg-surface px-2">
            <span className="min-w-0 flex-1 truncate">{w.name}</span><span>{w.due}</span><span className="w-control whitespace-nowrap text-right font-bold text-danger">{w.late > 0 && `${w.late}日`}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
