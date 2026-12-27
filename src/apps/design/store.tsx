import { createContext, useCallback, useContext, useState, type ReactNode } from "react"
import { useHistory } from "@/lib/hooks"
import { toDay } from "@/lib/scale"

export interface Part { id: string; unit: string; drawing: string; name: string; model: string; supplier: string; qty: number; price: number; due: string | null; quoted: boolean }

// モック用の架空データ。型式、手配先、単価は実在しない
const p = (id: string, unit: string, drawing: string, name: string, model: string, supplier: string, qty: number, price: number, due: string | null, quoted: boolean): Part => ({ id, unit, drawing, name, model, supplier, qty, price, due, quoted })
const parts: Part[] = [
  p("1", "ワーク搬入ユニット", "KT-1101", "直動ガイド", "LGX25-2R-640", "東和機工", 2, 28400, "2027/01/22", true),
  p("2", "ワーク搬入ユニット", "KT-1102", "ギヤードモータ 0.4kW 減速比1/20", "GMS04-20-B", "北斗電機", 1, 46800, "2027/02/19", true),
  p("3", "ワーク搬入ユニット", "KT-1103", "タイミングベルト", "TB-S8M-1200-25", "東和機工", 2, 6200, "2027/01/15", true),
  p("4", "ワーク搬入ユニット", "KT-1104", "ワーク有無検出用 光電センサ（反射形・耐油ケーブル5m付き）", "PEZ-R40-5M", "三葉制御", 4, 9800, "2027/01/15", true),
  p("5", "圧入ユニット", "KT-1201", "サーボプレス 20kN", "SPR-20K-150", "北斗電機", 1, 1280000, "2027/03/12", true),
  p("6", "圧入ユニット", "KT-1202", "ロードセル", "LCF-30K", "三葉制御", 1, 84000, "2027/01/29", true),
  p("7", "圧入ユニット", "KT-1203", "圧入治具 上型", "製作品", "", 1, 0, null, false),
  p("8", "圧入ユニット", "KT-1204", "圧入治具 下型（ワーク品番切り替え対応・位置決めピン2本付き）", "製作品", "", 1, 0, null, false),
  p("9", "安全・制御", "KT-1301", "安全ライトカーテン 検出高さ800mm", "SLC-800-14", "三葉制御", 2, 112000, "2027/02/05", true),
  p("10", "安全・制御", "KT-1302", "シーケンサ CPUユニット", "QX-CPU32", "北斗電機", 1, 158000, "2027/02/26", true),
  p("11", "安全・制御", "KT-1303", "操作盤筐体", "製作品", "", 1, 0, null, false),
]

export const units = ["ワーク搬入ユニット", "圧入ユニット", "安全・制御"]
export const suppliers = ["東和機工", "北斗電機", "三葉制御", "みなと精密工業株式会社 第二製造部"]

/** 組立開始に何日遅れるか */
export const lateDays = (p: Part, start: string) => (p.due ? Math.max(0, toDay(p.due) - toDay(start)) : 0)

/** 部品表と組立開始日。どちらの変更も、同じ順番で元に戻せる */
interface Bom { parts: Part[]; start: string }
interface Store {
  history: ReturnType<typeof useHistory<Bom>>
  parts: Part[]; start: string
  update: (f: (l: Part[]) => Part[], tag?: string) => void
  add: (p: Omit<Part, "id" | "drawing">) => void
  /** 直前に追加した部品 */
  added: string | null; clearAdded: () => void
}
const Context = createContext<Store>(null!)
export const useParts = () => useContext(Context)

let serial = 0
/** ユニットの末尾に、続きの図番で追加する */
export function append(l: Part[], part: Omit<Part, "id" | "drawing">, id = `n${++serial}`) {
  const max = (list: Part[]) => Math.max(0, ...list.map((x) => Number(x.drawing.slice(3)) || 0))
  const mine = l.filter((x) => x.unit === part.unit)
  const next: Part = { ...part, id, drawing: `KT-${(mine.length ? max(mine) : 1100 + units.indexOf(part.unit) * 100) + 1}` }
  const at = l.findLastIndex((x) => x.unit === part.unit)
  return at < 0 ? [...l, next] : [...l.slice(0, at + 1), next, ...l.slice(at + 1)]
}

export function PartsProvider({ children }: { children: ReactNode }) {
  const history = useHistory<Bom>({ parts, start: "2027/02/15" }, { shortcuts: false })
  const [added, setAdded] = useState<string | null>(null)
  const clearAdded = useCallback(() => setAdded(null), [])
  const update = useCallback<Store["update"]>((f, tag) => history.set((b) => ({ ...b, parts: f(b.parts) }), tag), [history.set])
  const add: Store["add"] = (part) => { const id = `n${++serial}`; update((l) => append(l, part, id)); setAdded(id) }
  return <Context.Provider value={{ history, parts: history.value.parts, start: history.value.start, update, add, added, clearAdded }}>{children}</Context.Provider>
}
