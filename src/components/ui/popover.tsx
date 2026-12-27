import { Check } from "lucide-react"
import { DropdownMenu as M, Popover as P } from "radix-ui"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { Kbd } from "./kbd"

const face = "z-menu animate-open rounded-overlay border border-border-strong bg-raised shadow-overlay outline-none data-[state=closed]:animate-close"

/** ボタンのすぐ下に開く小さな面。入力や選択に使う。閉じるとボタンへフォーカスが戻る */
export function Popover({ trigger, open, onOpenChange, align = "start", className, children }: { trigger: ReactNode; open?: boolean; onOpenChange?: (o: boolean) => void; align?: "start" | "end"; className?: string; children: ReactNode }) {
  return (
    <P.Root open={open} onOpenChange={onOpenChange}>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal><P.Content align={align} sideOffset={4} collisionPadding={8} className={cn(face, "origin-(--radix-popover-content-transform-origin)", className)}>{children}</P.Content></P.Portal>
    </P.Root>
  )
}

export interface MenuEntry { label: string; icon?: ReactNode; keys?: string; danger?: boolean; checked?: boolean; onSelect: () => void }
/** 操作の一覧。null は区切り線 */
export function Menu({ trigger, items, align = "start" }: { trigger: ReactNode; items: (MenuEntry | null)[]; align?: "start" | "end" }) {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align={align} sideOffset={4} collisionPadding={8} className={cn(face, "min-w-menu origin-(--radix-dropdown-menu-content-transform-origin) p-1")}>
          {items.map((it, i) => it === null ? <M.Separator key={i} className="my-1 border-t border-border" /> : (
            <M.Item key={i} onSelect={it.onSelect} className={cn("flex h-control items-center gap-2 whitespace-nowrap rounded-control px-2 outline-none data-highlighted:bg-hover [&_svg]:size-4 [&_svg]:shrink-0", it.danger ? "text-danger" : "[&_svg]:text-text-muted")}>
              {it.icon}{it.label}
              <span className="ml-auto flex pl-6">{it.checked && <Check aria-hidden />}{it.keys && <Kbd keys={it.keys} />}</span>
            </M.Item>
          ))}
        </M.Content>
      </M.Portal>
    </M.Root>
  )
}
