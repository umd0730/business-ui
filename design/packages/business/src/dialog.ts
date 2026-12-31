/**
 * 画面全体のショートカットを止めるときは true。
 * Radix と shadcn の Dialog は aria-modal を付けないので、フォーカスがダイアログの中にあるかも見る。
 * 閉じても残す作りの部品があるので、見えているものだけを数える
 */
export function inDialog(target: EventTarget | null) {
  if (target instanceof Element && target.closest('dialog, [role="dialog"], [role="alertdialog"]')) return true
  return [...document.querySelectorAll('[role="dialog"][data-modal], [aria-modal="true"], [role="alertdialog"], dialog:modal')]
    .some((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden")
}
