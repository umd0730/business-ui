import { useState } from "react"
import { cn } from "@ui/lib/utils"

const bands = [
  { from: "08:00", minutes: 96, kind: "運転" }, { from: "09:36", minutes: 22, kind: "停止" },
  { from: "09:58", minutes: 74, kind: "運転" }, { from: "11:12", minutes: 38, kind: "停止" }, { from: "11:50", minutes: 60, kind: "運転" },
]

export default function BandSample() {
  const [picked, setPicked] = useState("09:36")
  return (
    <div className="flex w-dialog max-w-full flex-col gap-2">
      <div className="flex h-control items-stretch gap-px py-1">
        {bands.map((b) => b.kind === "運転" ? <span key={b.from} style={{ flexGrow: b.minutes }} className="rounded-mark bg-state-run" /> : (
          // ui-original: 停止の帯そのものを押して選ぶ。幅が時間の長さを表す
          <button key={b.from} type="button" aria-pressed={b.from === picked} aria-label={`${b.from}から${b.minutes}分の停止`} onClick={() => setPicked(b.from)} style={{ flexGrow: b.minutes }} className={cn("band rounded-mark bg-state-stop", b.from === picked && "outline-2 outline-text")} />
        ))}
      </div>
      <p>{picked}から{bands.find((b) => b.from === picked)!.minutes}分の停止</p>
    </div>
  )
}
