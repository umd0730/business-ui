import { Button } from "@ui/button"
import { CheckMark } from "@ui/checkbox"
import type { AppColor } from "@ui/layout/root"

// アプリの入口で <Root color="violet"> のように1つ選ぶ。data-color は、ここで並べて見せるためだけに使う
const colors: { id: AppColor; name: string }[] = [
  { id: "blue", name: "青（初期値）" },
  { id: "violet", name: "菫" },
  { id: "wisteria", name: "藤色" },
  { id: "white", name: "白" },
  { id: "azure", name: "縹" },
  { id: "slate", name: "藍鼠" },
]

export default function AppColorSample() {
  return (
    <ul className="flex flex-col gap-2">
      {colors.map((c) => (
        <li key={c.id} data-color={c.id} className="flex items-center gap-4">
          <Button variant="primary">保存</Button>
          <span className="flex h-control w-pane items-center gap-2 rounded-control bg-selected px-2"><CheckMark checked />{c.name}<code className="ml-auto text-text-muted">{c.id}</code></span>
        </li>
      ))}
    </ul>
  )
}
