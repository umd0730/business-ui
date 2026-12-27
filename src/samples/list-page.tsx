import { useRef, useState } from "react"
import { Inspector, Page } from "@/components/layout/page"
import { BulkBar } from "@/components/ui/bulk-bar"
import { Button } from "@/components/ui/button"
import { Details } from "@/components/ui/details"
import { CountLink, FilterBar, useFilter, type FilterDef } from "@/components/ui/filter"
import { Grid, type Column, type Patch } from "@/components/ui/grid"
import { HistoryButtons } from "@/components/ui/history"
import { SearchInput } from "@/components/ui/input"
import { EmptyMessage } from "@/components/ui/message"
import { undo, useToast } from "@/components/ui/toast"
import { formatInt } from "@/lib/format"
import { useHistory } from "@/lib/hooks"
import { matches } from "@/lib/input"

interface Order { id: string; name: string; supplier: string; due: string | null; price: number | null }
const initial: Order[] = [
  { id: "K-2041", name: "直動ガイド", supplier: "東和機工", due: "2027/01/22", price: 68_400 },
  { id: "K-2042", name: "タイミングベルト", supplier: "東和機工", due: null, price: 3_200 },
  { id: "K-2043", name: "ワーク有無検出用 光電センサ（反射形・耐油ケーブル5m付き）", supplier: "三葉制御", due: "2027/02/19", price: 12_800 },
  { id: "K-2044", name: "サーボプレス 20kN", supplier: "北斗電機", due: "2027/03/05", price: 1_840_000 },
  { id: "K-2045", name: "ロードセル", supplier: "北斗電機", due: null, price: null },
]
const suppliers = ["東和機工", "三葉制御", "北斗電機"]
const total = (rows: Order[]) => formatInt(rows.reduce((sum, r) => sum + (r.price ?? 0), 0))

const columns: Column<Order>[] = [
  { key: "name", header: "品名", width: 240, main: true, editable: true, value: (o) => o.name, error: (o) => (o.name ? undefined : "品名を入力してください") },
  { key: "id", header: "注文番号", width: 104, value: (o) => o.id },
  { key: "supplier", header: "手配先", width: 144, type: "select", options: suppliers, editable: true, value: (o) => o.supplier },
  { key: "due", header: "納期", width: 120, type: "date", editable: true, value: (o) => o.due, text: (o) => o.due ?? "未定", render: (o) => o.due ?? <span className="text-text-muted">未定</span> },
  { key: "price", header: "金額", unit: "円", width: 120, type: "number", editable: true, value: (o) => o.price, total, render: (o) => (o.price === null ? <span className="text-text-muted">見積前</span> : formatInt(o.price)) },
]
const defs: FilterDef<Order>[] = [
  { key: "supplier", name: "手配先", value: (o) => o.supplier, order: suppliers },
  { key: "due", name: "納期", value: (o) => (o.due ? "決定" : "未定") },
]

export default function ListPageSample() {
  const toast = useToast()
  const h = useHistory(initial) // 編集する値は履歴ごと持つ
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [openKey, setOpenKey] = useState<string | null>(null)
  const serial = useRef(2045) // 取り消した番号も使い回さない
  const [added, setAdded] = useState<string | null>(null)
  const { filters, setFilters, shown: filtered } = useFilter("sample-orders", defs, h.value)
  const shown = filtered.filter((o) => matches(query, o.id, o.name, o.supplier))
  const open = h.value.find((o) => o.id === openKey)
  const undecided = h.value.filter((o) => !o.due).length

  const reset = () => { setQuery(""); setFilters({}) }
  const unpriced = shown.filter((o) => o.price === null).length

  const patch = (patches: Patch[]) => h.set((rows) => rows.map((r) => patches.filter((p) => p.row === r.id).reduce((x, p) => ({ ...x, [p.key]: p.value }), r)))
  const remove = () => {
    h.set((rows) => rows.filter((r) => !selected.has(r.id)))
    setSelected(new Set())
    toast(`注文${selected.size}件を削除しました`, undo(h.undo))
  }
  const add = () => {
    const id = `K-${++serial.current}`
    h.set((rows) => [{ id, name: "", supplier: suppliers[0], due: null, price: null }, ...rows])
    reset() // 絞り込みで、足した行が隠れないようにする
    setAdded(id)
  }
  const step = (d: 1 | -1) => setOpenKey((key) => shown[shown.findIndex((o) => o.id === key) + d]?.id ?? key)

  return (
    <Page
      title="注文" actions={<><HistoryButtons history={h} /><Button variant="primary" onClick={add}>注文を追加</Button></>}
      tools={
        <>
          <SearchInput label="注文番号、品名、手配先で検索" value={query} onChange={setQuery} className="w-field-md" />
          <FilterBar defs={defs} rows={h.value} filters={filters} onChange={setFilters} />
          {undecided > 0 && <CountLink tone="warning" onClick={() => setFilters({ due: ["未定"] })} className="ml-auto">納期が未定 {undecided}件</CountLink>}
        </>
      }
    >
      <Grid
        id="sample-orders" label="注文" columns={columns} rows={shown} rowKey={(o) => o.id} rowName={(o) => o.name || o.id} added={added}
        onPatch={patch} selected={selected} onSelected={setSelected} openKey={openKey} onOpen={(o) => setOpenKey(o.id)}
        footer={<>{shown.length}件{unpriced > 0 && <span className="text-text-muted">見積前の{unpriced}件は合計に含まない</span>}</>}
        empty={<EmptyMessage action={<Button onClick={reset}>絞り込みを解除</Button>}>条件に合う注文がありません</EmptyMessage>}
      />
      <BulkBar count={selected.size} onClear={() => setSelected(new Set())}>
        <Button variant="quiet" className="text-danger" onClick={remove}>削除</Button>
      </BulkBar>
      {open && (
        <Inspector title={open.name || "新しい注文"} onClose={() => setOpenKey(null)} onStep={step}>
          <div className="px-4"><Details items={[
            { name: "注文番号", value: open.id, copy: open.id },
            { name: "手配先", value: open.supplier },
            { name: "納期", value: open.due ?? "未定" },
            { name: "金額", value: open.price === null ? "見積前" : `${formatInt(open.price)}円` },
          ]} /></div>
        </Inspector>
      )}
    </Page>
  )
}
