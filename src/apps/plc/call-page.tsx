import { X } from "lucide-react"
import { useEffect, useState } from "react"
import { AndonButton, andonButton, andonSurface, type AndonKind } from "@/components/andon/andon"
import { HoldButton, IconButton } from "@/components/ui/button"
import { useRoute } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { initialMachines, useClock } from "./data"
import { andonWord, isOverdue, minutesSince, setSignal, useSignals } from "./live"

const calls: { kind: AndonKind; label: string }[] = [
  { kind: "stop", label: "止まった" },
  { kind: "call", label: "来てほしい" },
  { kind: "setup", label: "段取り" },
]

/**
 * 設備のそばに置くタブレットの画面。手袋のまま押せる大きさにする。
 * 呼び出しは1回押すだけ。取り消しは周囲が見ている表示を消す操作なので、長押しにする。
 */
export function PlcCallPage() {
  const clock = useClock()
  const [, target] = useRoute()
  const machine = initialMachines.find((m) => m.id === target) ?? initialMachines[0]
  const s = useSignals()[machine.id]
  useEffect(() => { document.title = "呼び出し" }, [])
  // 長押しが終わっても、チェックを見せる間はボタンを残す。押していた指の下に、別のボタンが現れるのも防ぐ
  const [settling, setSettling] = useState(false)
  const active = settling || calls.some((c) => c.kind === s.kind)
  const back = () => { setSettling(true); setSignal(machine.id, { kind: "run", since: Date.now(), handled: false }) }

  return (
    // ui-original: 設備のそばの端末。常に触れる画面なので、操作を隠す AndonScreen には載せない
    <main aria-label="呼び出し" className="@container-size flex h-dvh flex-col gap-2 overflow-hidden bg-andon-base">
      <div className={cn("relative flex min-h-0 flex-1 flex-col items-center justify-center font-bold transition-colors", andonSurface[s.kind], isOverdue(s, clock) && "animate-andon-blink")}>
        <h1 className="absolute left-6 top-6 text-touch">{machine.short}</h1>
        <p className="text-andon-number">{s.handled && s.kind !== "setup" ? "対応中" : andonWord[s.kind]}</p>
        {s.kind !== "run" && <p className="pt-6 text-touch">{minutesSince(s, clock)}分</p>}
        <span className="absolute right-4 top-4 rounded-overlay border border-border-strong bg-raised p-1 text-text">
          <IconButton label="閉じる" onClick={() => { location.hash = "plc-status" }}><X aria-hidden /></IconButton>
        </span>
      </div>
      <div className="flex shrink-0 gap-2">
        {active ? (
          <>
            {!settling && !s.handled && s.kind !== "setup" && (
              <AndonButton onClick={() => setSignal(machine.id, { handled: true })}>対応を開始</AndonButton>
            )}
            <HoldButton onConfirm={back} onSettled={() => setSettling(false)} done="運転に戻しました" className={cn(andonButton, "bg-andon-off text-andon-light")}>長押しで運転に戻す</HoldButton>
          </>
        ) : (
          calls.map((c) => (
            <AndonButton key={c.kind} kind={c.kind} onClick={() => setSignal(machine.id, { kind: c.kind, since: Date.now(), handled: false })}>{c.label}</AndonButton>
          ))
        )}
      </div>
    </main>
  )
}
