import NumberFlow, { type Format } from "@number-flow/react"
import { timing } from "@ui/lib/timing"
import { cn } from "@ui/lib/utils"

const getTiming = () => ({
  transformTiming: timing("--transition-duration-move", "--ease-move"), // 横の位置。先に落ち着く
  spinTiming: timing("--transition-duration-move", "--ease-roll"), // 縦の桁送り
  opacityTiming: timing("--default-transition-duration", "--default-transition-timing-function"),
})

/** 「+1,200」を、符号、値、書式に分ける。符号と数字だけでないもの（時刻、「見積前」「−999未満」など）は null にして、動かさずに出す */
function parse(text: string) {
  const m = text.match(/^([+−]?)(\d[\d,]*)(?:\.(\d+))?$/)
  if (!m) return null
  const [, prefix, whole, decimals = ""] = m
  const value = Number(`${whole.replaceAll(",", "")}.${decimals || 0}`)
  const format: Format = { minimumFractionDigits: decimals.length, maximumFractionDigits: decimals.length }
  return prefix + new Intl.NumberFormat("ja-JP", format).format(value) === text ? { value, format, prefix } : null
}

/**
 * 変わった桁だけを上下に送る数値。大きさが増えれば上へ、減れば下へ送り、9から0への繰り上がりも同じ向きに1つだけ動く。
 * 桁数で幅が変わるので、後ろの単位は unit に渡す。外に書くと、桁が減るときに数字と重なる。
 * 画面の主題となる数値と、現場表示の生産数だけに使う。表の中では使わない。
 */
export function RollingNumber({ children, unit = "", className }: { children: string; unit?: string; className?: string }) {
  const number = parse(children)
  return (
    <span className={cn("whitespace-nowrap", className)}>
      {number ? (
        <>
          <span className="sr-only">{children}{unit}</span>
          <NumberFlow aria-hidden locales="ja-JP" {...number} suffix={unit} {...getTiming()} className="rolling" />
        </>
      ) : (
        <>
          {children}{unit && <span className="rolling-unit">{unit}</span>}
          {/* 見えない数値を幅0で置き、数値のときと高さをそろえる。値の有無で下が上下しない */}
          <NumberFlow aria-hidden value={0} className="rolling invisible w-0" />
        </>
      )}
    </span>
  )
}
