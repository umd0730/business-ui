import { useLayoutEffect, type ReactNode } from "react"
import { useKeepFocus } from "@ui/lib/hooks"
import { ToastProvider } from "../toast"
import { TooltipProvider } from "../tooltip"
import { CommandProvider } from "./commands"

/** アプリの色。青（初期値）、菫、藤色、白、縹、藍鼠。値は tokens.css */
export type AppColor = "blue" | "violet" | "wisteria" | "white" | "azure" | "slate"

/** 部品が動くための土台。アプリの入口で1回だけ包み、color でアプリの色を選ぶ。画面の構成は決めない */
export function Root({ color = "blue", children }: { color?: AppColor; children: ReactNode }) {
  useKeepFocus()
  // ダイアログやメニューは body の直下に出るので、html に付ける
  useLayoutEffect(() => { document.documentElement.dataset.color = color }, [color])
  return <TooltipProvider><ToastProvider><CommandProvider>{children}</CommandProvider></ToastProvider></TooltipProvider>
}
