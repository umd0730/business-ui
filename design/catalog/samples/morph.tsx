import { useState } from "react"
import { Segmented } from "@ui/segmented"
import { barPath, linear } from "@ui/lib/scale"

const loads = { day: [84, 62, 91, 47], night: [58, 71, 40, 66] }
const machines = ["第1プレス", "第2プレス", "第3プレス", "脱脂洗浄機"]
const x = linear([0, 100], [96, 400])

export default function MorphSample() {
  const [shift, setShift] = useState<"day" | "night">("day")
  return (
    <div className="flex flex-col items-start gap-2">
      <Segmented label="勤務" value={shift} onChange={setShift} options={[{ value: "day", label: "日勤" }, { value: "night", label: "夜勤" }]} />
      {/* 同じ要素のまま値だけを変えると、前の形から続けて動く */}
      <svg width="440" height="128" role="img" aria-label="設備ごとの稼働率" className="morph">
        {machines.map((name, i) => (
          <g key={name}>
            <text x="0" y={i * 32 + 21} className="fill-text text-body">{name}</text>
            <path d={barPath(i * 32 + 8, 16, x(0), x(loads[shift][i]))} className="fill-brand" />
            <text x={x(loads[shift][i]) + 8} y={i * 32 + 21} className="fill-text text-body">{loads[shift][i]}%</text>
          </g>
        ))}
      </svg>
    </div>
  )
}
