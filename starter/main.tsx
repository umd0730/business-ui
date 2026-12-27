import "@fontsource/inter/400.css"
import "@fontsource/inter/700.css"
import "@fontsource/biz-udpgothic/400.css"
import "@fontsource/biz-udpgothic/700.css"
import "./styles/globals.css"
import { AppWindow, Component, Monitor, PanelsTopLeft, SlidersHorizontal, Table2, TextCursorInput } from "lucide-react"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { AndonCatalogPage, AndonSamplePage, ControlsPage, DisplayPage, InfoPage, InputsPage, TemplatePage } from "./apps/catalog/catalog-page"
import { OrdersPage } from "./apps/main/orders-page"
import { CommandProvider } from "./components/layout/commands"
import { Shell, type AppDef } from "./components/layout/shell"
import { ToastProvider } from "./components/ui/toast"
import { TooltipProvider } from "./components/ui/tooltip"

const main: AppDef = {
  id: "main", name: "アプリ名", icon: <AppWindow aria-hidden />, pages: [
    { id: "orders", name: "注文", icon: <Table2 aria-hidden />, component: OrdersPage },
  ],
}
/** 開発中だけ出す */
const catalog: AppDef = {
  id: "catalog", name: "部品見本", icon: <Component aria-hidden />, pages: [
    { id: "catalog-controls", name: "ボタンと選択", icon: <SlidersHorizontal aria-hidden />, component: ControlsPage },
    { id: "catalog-inputs", name: "入力", icon: <TextCursorInput aria-hidden />, component: InputsPage },
    { id: "catalog-info", name: "情報の表示", icon: <PanelsTopLeft aria-hidden />, component: InfoPage },
    { id: "catalog-display", name: "表と図", icon: <Table2 aria-hidden />, component: DisplayPage },
    { id: "catalog-andon", name: "現場表示", icon: <Monitor aria-hidden />, component: AndonCatalogPage },
    { id: "catalog-template", name: "画面のひな形", icon: <AppWindow aria-hidden />, component: TemplatePage },
    { id: "catalog-screen", name: "現場の画面", icon: <Monitor aria-hidden />, component: AndonSamplePage, field: true },
  ],
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider>
      <ToastProvider>
        <CommandProvider>
          <Shell apps={import.meta.env.DEV ? [main, catalog] : [main]} records={[]} />
        </CommandProvider>
      </ToastProvider>
    </TooltipProvider>
  </StrictMode>,
)
