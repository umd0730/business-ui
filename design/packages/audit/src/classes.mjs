import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

/** トークン名の打ち間違いや登録もれは、エラーにならず見た目だけが崩れる。ビルドしたCSSと照合する。照合できたら true */
export function checkClasses({ files, cssDir, fail }) {
  if (!existsSync(cssDir)) return false
  const built = readdirSync(cssDir).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(cssDir, f), "utf8")).join("").replaceAll("\\", "")
  const utility = /^(?:[\w-]+(?:\[[^\]]*\])?:)*-?(?:[pm][xytblr]?|[wh]|gap|text|bg|border|rounded|flex|grid|col|row|min|max|basis|size|inset|top|left|right|bottom|z|animate|shadow|items|justify|self|overflow|whitespace|font|scroll|cursor|select|touch|aspect|opacity|fill|stroke|transition)-[\w./()-]+$/
  for (const { path, name } of files.filter((f) => /\.(?:tsx|jsx|vue|svelte)$/.test(f.name)))
    for (const text of classTexts(readFileSync(path, "utf8"), name.endsWith(".tsx")))
      for (const c of text.split(/\s+/)) if (utility.test(c) && !built.includes(`.${c}`)) fail(name, `CSSにないクラス: ${c}`)
  return true
}

/** クラス名を書ける文字列。.tsx 以外は、属性の中の ' で囲んだ文字と、Svelte の class:名前 も読む */
function classTexts(source, tsx) {
  const found = (re) => [...source.matchAll(re)].map((m) => m[1])
  const quoted = found(/["`]([^"`\n]*)["`]/g)
  return tsx ? quoted : [...quoted, ...found(/'([^'"`\n]*)'/g), ...found(/\bclass:([^\s=/>{}]+)/g)]
}
