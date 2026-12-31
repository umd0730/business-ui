// parts.json から、design/INVENTORY.md の分類の表を作る。表は直接直さず、parts.json を直して実行する
// 使い方: node design/packages/inventory.mjs
import { readFileSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

const file = new URL("../INVENTORY.md", import.meta.url)
const START = "<!-- parts:start -->", END = "<!-- parts:end -->"

export function render() {
  const { classes, parts } = JSON.parse(readFileSync(new URL("./init/catalog/parts.json", import.meta.url), "utf8"))
  const sections = ["keep", "oss", "recipe"].map((id) => {
    const list = parts.filter((p) => p.class === id)
    const rows = list.map((p) => {
      const note = id === "keep" ? `${p.package ? `\`${p.package}\`` : "**未パッケージ**"}。${p.reason}` : id === "oss" ? p.oss.map((o) => `\`${o}\``).join("、") : p.recipe.join("。")
      return `| \`${p.module.replace("design/ui/", "")}\` | ${p.names.map((n) => `\`${n}\``).join(" ")} | ${note} |`
    })
    return `### ${classes[id]}（${list.reduce((n, p) => n + p.names.length, 0)}件）\n\n| ファイル | 名前 | ${{ keep: "配る場所と理由", oss: "置き換え先（oss.json の id）", recipe: "満たす振る舞い" }[id]} |\n|---|---|---|\n${rows.join("\n")}`
  })
  return `${START}\n${sections.join("\n\n")}\n${END}`
}

export const current = () => { const s = readFileSync(file, "utf8"); return s.slice(s.indexOf(START), s.indexOf(END) + END.length) }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(file, readFileSync(file, "utf8").replace(current(), render()))
