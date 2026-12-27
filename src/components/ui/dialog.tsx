import { X } from "lucide-react"
import { Dialog as D } from "radix-ui"
import type { ReactNode } from "react"
import { IconButton } from "./button"

interface Props { open: boolean; onOpenChange: (open: boolean) => void; title: string; children: ReactNode; footer?: ReactNode }

/** 確認と短い入力に使う。中から別のダイアログを開かない。主ボタンは footer の右端 */
export function Dialog({ open, onOpenChange, title, children, footer }: Props) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-dialog animate-open bg-scrim data-[state=closed]:animate-close" />
        <div className="pointer-events-none fixed inset-0 z-dialog flex items-center justify-center p-4">
          <D.Content
            data-modal tabIndex={-1} aria-describedby={undefined}
            // 閉じるボタンにフォーカスすると、名前の表示が開いて Esc を1回消費する。最初の入力欄か、面そのものへ移す
            onOpenAutoFocus={(e) => { e.preventDefault(); const c = e.currentTarget as HTMLElement; (c.querySelector<HTMLElement>("input, textarea, [role=combobox]") ?? c).focus() }}
            className="outline-none pointer-events-auto flex max-h-full w-dialog max-w-full animate-open flex-col rounded-overlay border border-border-strong bg-raised data-[state=closed]:animate-close shadow-overlay">
            <header className="flex items-center justify-between gap-4 py-3 pl-6 pr-3">
              <D.Title className="text-heading font-bold">{title}</D.Title>
              <D.Close asChild><IconButton label="閉じる"><X aria-hidden /></IconButton></D.Close>
            </header>
            <div className="min-h-0 overflow-y-auto px-6 pb-6 pt-1">{children}</div>
            {footer && <footer className="flex justify-end gap-2 border-t border-border px-6 py-3">{footer}</footer>}
          </D.Content>
        </div>
      </D.Portal>
    </D.Root>
  )
}
