import { useState } from "react"
import { DrawnCheck } from "@ui/button"
import { Glide } from "@ui/motion"

const reasons = ["金型の不具合", "材料待ち", "センサの異常", "搬送の詰まり", "品質の確認", "金型の交換"]

export default function GlideSample() {
  const [reason, setReason] = useState("搬送の詰まり")
  return (
    <Glide role="group" aria-label="停止の理由" className="grid w-dialog max-w-full grid-cols-2 gap-px">
      {reasons.map((r) => (
        // ui-original: 2列に並べて、短い理由を1回で選ぶ。もう一度押すと外れる
        <button key={r} data-glide type="button" aria-pressed={r === reason} onClick={() => setReason(r === reason ? "" : r)} className="focus-inset flex h-control items-center justify-between gap-2 rounded-control px-2 text-left">
          {r}{r === reason && <DrawnCheck className="shrink-0" />}
        </button>
      ))}
    </Glide>
  )
}
