import "@fontsource/inter/400.css"
import "@fontsource/inter/700.css"
import "@fontsource/biz-udpgothic/400.css"
import "@fontsource/biz-udpgothic/700.css"
import "./styles/globals.css"
import { Activity, AppWindow, BellRing, ChartColumn, Component, Cpu, Cylinder, Factory, LayoutGrid, ListTree, Monitor, Package, PanelsTopLeft, Ruler, SlidersHorizontal, Table2, Target, TextCursorInput, TrendingUp } from "lucide-react"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { AndonCatalogPage, AndonSamplePage, ControlsPage, DisplayPage, InfoPage, InputsPage, TemplatePage } from "./apps/catalog/catalog-page"
import { CylinderPage } from "./apps/design/cylinder-page"
import { PartsPage } from "./apps/design/parts-page"
import { DesignProvider, useDesign } from "./apps/design/store"
import { projects } from "./apps/exec/data"
import { ProjectsPage } from "./apps/exec/projects-page"
import { ResultsPage } from "./apps/exec/results-page"
import { PlcAndonPage } from "./apps/plc/andon-page"
import { PlcCallPage } from "./apps/plc/call-page"
import { initialMachines } from "./apps/plc/data"
import { PlcProgressPage } from "./apps/plc/progress-page"
import { PlcStatusPage } from "./apps/plc/status-page"
import { PlcTagsPage } from "./apps/plc/tags-page"
import { CommandProvider } from "./components/layout/commands"
import { Shell, type AppDef } from "./components/layout/shell"
import { ToastProvider } from "./components/ui/toast"
import { TooltipProvider } from "./components/ui/tooltip"

const apps: AppDef[] = [
  { id: "plc", name: "PLCデータ取得", icon: <Cpu aria-hidden />, pages: [
    { id: "plc-status", name: "稼働状況", icon: <Activity aria-hidden />, component: PlcStatusPage },
    { id: "plc-tags", name: "取得項目", icon: <ListTree aria-hidden />, component: PlcTagsPage },
    { id: "plc-andon", name: "設備アンドン", icon: <LayoutGrid aria-hidden />, component: PlcAndonPage, field: true },
    { id: "plc-progress", name: "生産進捗", icon: <Target aria-hidden />, component: PlcProgressPage, field: true },
    { id: "plc-call", name: "呼び出し", icon: <BellRing aria-hidden />, component: PlcCallPage, field: true },
  ] },
  { id: "design", name: "設備設計支援", icon: <Ruler aria-hidden />, pages: [
    { id: "design-cylinder", name: "シリンダ選定", icon: <Cylinder aria-hidden />, component: CylinderPage },
    { id: "design-parts", name: "部品表", icon: <Package aria-hidden />, component: PartsPage },
  ] },
  { id: "exec", name: "経営ダッシュボード", icon: <TrendingUp aria-hidden />, pages: [
    { id: "exec-results", name: "業績", icon: <ChartColumn aria-hidden />, component: ResultsPage },
    { id: "exec-projects", name: "案件別採算", icon: <Table2 aria-hidden />, component: ProjectsPage },
  ] },
  { id: "catalog", name: "部品見本", icon: <Component aria-hidden />, pages: [
    { id: "catalog-controls", name: "ボタンと選択", icon: <SlidersHorizontal aria-hidden />, component: ControlsPage },
    { id: "catalog-inputs", name: "入力", icon: <TextCursorInput aria-hidden />, component: InputsPage },
    { id: "catalog-info", name: "情報の表示", icon: <PanelsTopLeft aria-hidden />, component: InfoPage },
    { id: "catalog-display", name: "表と図", icon: <Table2 aria-hidden />, component: DisplayPage },
    { id: "catalog-andon", name: "現場表示", icon: <Monitor aria-hidden />, component: AndonCatalogPage },
    { id: "catalog-template", name: "画面のひな形", icon: <AppWindow aria-hidden />, component: TemplatePage },
    { id: "catalog-screen", name: "現場の画面", icon: <LayoutGrid aria-hidden />, component: AndonSamplePage, field: true },
  ] },
]

function App() {
  const { parts } = useDesign()
  const records = [
    ...initialMachines.map((m) => ({ hash: `plc-status.${m.id}`, name: m.name, kind: "設備", icon: <Factory aria-hidden />, keywords: `${m.short} ${m.address}` })),
    ...projects.map((p) => ({ hash: `exec-projects.${p.id}`, name: p.name, kind: "案件", icon: <TrendingUp aria-hidden />, keywords: `${p.id} ${p.customer} ${p.owner}` })),
    ...parts.map((p) => ({ hash: `design-parts.${p.drawing}`, name: `${p.name} ${p.drawing}`, kind: "部品", icon: <Package aria-hidden />, keywords: `${p.model} ${p.supplier}` })),
  ]
  return <Shell apps={apps} records={records} />
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider>
      <ToastProvider>
        <CommandProvider>
          <DesignProvider>
            <App />
          </DesignProvider>
        </CommandProvider>
      </ToastProvider>
    </TooltipProvider>
  </StrictMode>,
)
