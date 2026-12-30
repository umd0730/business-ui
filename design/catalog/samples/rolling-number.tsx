import { useState } from "react"
import { Field } from "@ui/field"
import { Stepper } from "@ui/input"
import { RollingNumber } from "@ui/rolling-number"
import { formatFixed, formatInt, formatSigned } from "@ui/lib/format"

const PLAN = 1000
const limits = { step: 1, min: 0, max: 9999 }

export default function RollingNumberSample() {
  const [count, setCount] = useState(999)
  const figures = [["実績", formatInt(count), "台"], ["計画との差", formatSigned(count - PLAN), "台"], ["達成率", formatFixed((count / PLAN) * 100, 1), "%"]]
  return (
    <>
      <Field label="数えた台数" className="w-field-sm">
        {(p) => <Stepper {...p} value={count} onChange={setCount} limits={limits} />}
      </Field>
      <dl className="flex gap-8">
        {figures.map(([name, value, unit]) => (
          <div key={name} className="w-field-sm"><dt className="text-text-muted">{name}</dt><dd className="text-figure font-bold"><RollingNumber unit={unit}>{value}</RollingNumber></dd></div>
        ))}
      </dl>
    </>
  )
}
