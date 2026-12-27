import type { ReactNode } from "react"
import { ToastProvider } from "../toast"
import { TooltipProvider } from "../tooltip"
import { CommandProvider } from "./commands"

/** 部品が動くための土台。アプリの入口で1回だけ包む。見た目と画面の構成は決めない */
export const Root = ({ children }: { children: ReactNode }) => (
  <TooltipProvider><ToastProvider><CommandProvider>{children}</CommandProvider></ToastProvider></TooltipProvider>
)
