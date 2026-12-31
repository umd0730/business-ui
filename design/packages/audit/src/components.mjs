// 共通の部品があるのに画面で自作した場所を探す。どの要素にどの部品を使うかは、呼び出す側が渡す
import { readFileSync } from "node:fs"

/** 開始タグの終わりまでを取り出す。属性の {} の中にある > は数えない */
const openTag = (s, from) => {
  let depth = 0
  for (let i = from; i < s.length; i++) {
    if (s[i] === "{") depth++
    else if (s[i] === "}") depth--
    else if (s[i] === ">" && !depth) return s.slice(from, i + 1)
  }
  return s.slice(from)
}

/**
 * instead は { 要素名か role: 使う部品の情報 }。describe は、その情報から指摘の文を作る。
 * forbidden は、直接使わせない読み込みや呼び出し。importPrefix から読み込んだ部品の使用も数える。
 * 意図して自作した所は、開始タグの中か直前の行に「ui-original: 理由」と書けば適合になる。
 */
export function checkComponents({ files, fail, instead = {}, forbidden = [], describe = (use) => `${use} を使う。意図した違いなら ui-original: 理由 を書く`, importPrefix, countUses = () => true }) {
  const originals = [], used = new Map()
  let uses = 0
  for (const { path, name } of files) {
    const source = readFileSync(path, "utf8"), lines = source.split("\n")
    const check = (index, found, use, tag = "") => {
      const line = source.slice(0, index).split("\n").length
      const note = `${lines[line - 2] ?? ""}\n${tag || lines[line - 1]}`.match(/ui-original:?\s*([^\n]*?)\s*(?:\*\/|\n|$)/)
      if (note?.[1]) originals.push(`${name}:${line}  ${found}  ${note[1]}`)
      else if (note) fail(`${name}:${line}`, `${found}: ui-original に理由がない`)
      else fail(`${name}:${line}`, `${found}: ${describe(use)}`)
    }
    for (const m of source.matchAll(/<([a-z]\w*)(?=[\s>])/g)) {
      const tag = openTag(source, m.index), role = tag.match(/\brole="(\w+)"/)?.[1]
      if (Object.hasOwn(instead, role)) check(m.index, `role="${role}"`, instead[role], tag)
      // 役割を付け替えた要素（つまみ、タブ、行など）は、主役の部品の材料とみなす
      else if (Object.hasOwn(instead, m[1]) && !role && !/\btype="range"/.test(tag)) check(m.index, `<${m[1]}>`, instead[m[1]], tag)
    }
    for (const { pattern, label, use } of forbidden) for (const m of source.matchAll(pattern)) check(m.index, label(m), use)
    if (!importPrefix) continue
    for (const [, names, from] of source.matchAll(/import \{([^}]*)\} from "([^"]+)"/g)) {
      if (!from.startsWith(importPrefix)) continue
      for (const n of names.split(",").map((x) => x.trim())) if (/^[A-Z]/.test(n)) { used.set(n, (used.get(n) ?? new Set()).add(name)); uses += countUses(name) ? source.split(new RegExp(`<${n}\\b`)).length - 1 : 0 }
    }
  }
  return { originals, used, uses }
}
