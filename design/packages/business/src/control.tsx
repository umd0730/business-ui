// パッケージで配るときに、AndonScreen の全画面と閉じるのボタンに使う。
// デザインシステムの IconButton（ツールチップ、読み込み、無効の理由を持つ汎用品）は配らず、素の button にする
import type { ReactNode } from "react"

export const IconButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-label={label} title={label} onClick={onClick} className="press inline-flex h-control w-control shrink-0 items-center justify-center rounded-control hover:bg-hover [&>svg]:size-4">{children}</button>
)
