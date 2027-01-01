// 審査役に渡す、画面の目的と主な作業、部品の利用、構造から見つけた確認候補。
// 作った側の意図や説明は渡さない。分からないことは「不明」のままにする
import { readFileSync, realpathSync } from "node:fs"
import { extname, join } from "node:path"
import { isOutside } from "./subject.mjs"

export const UNKNOWN = "不明"
/** 確認候補を出す目安。超えても不適合ではなく、審査役が画面で確かめる */
export const THRESHOLDS = { fields: 7, listedFields: 3, listRows: 3, supplementRun: 3, repeatedLength: 12, textLength: 200, mediaShare: 10 }

const bare = (s) => String(s).replace(/\s+/g, "")

/** 画面の目的と主な作業。利用者の要件などの文書に、その文があるものだけを渡す */
export function purposes(root, settings, pages) {
  return Object.fromEntries(pages.map(({ id }) => {
    const given = settings.screens[id] ?? {}
    return [id, Object.fromEntries(["purpose", "task"].map((key) => {
      if (!given[key]) return [key, UNKNOWN]
      const { file, quote } = given[key]
      let real
      try { real = realpathSync(join(root, file)) } catch { throw new Error(`review.screens の ${id}.${key}: 文書がない ${file}`) }
      // リンクをたどって、プロジェクトの外の内容を資料に入れない
      if (isOutside(realpathSync(root), real)) throw new Error(`review.screens の ${id}.${key}: プロジェクトの外を指している ${file}`)
      const text = readFileSync(real, "utf8")
      if (!bare(text).includes(bare(quote))) throw new Error(`review.screens の ${id}.${key}: quote が ${file} にない。文書の文をそのまま写す`)
      return [key, { quote, file }]
    }))]
  }))
}

const SOURCE_TYPES = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".vue", ".svelte"])
/** 名前から部品でないと分かるもの */
const NOT_PARTS = /^(?:react(?:-dom)?(?:\/.*)?|@types\/.*|node:.*)$/

/** ソースが読み込んでいる部品とライブラリ。どの画面で使うかは、ここからは分からない */
export function partsUsed(root, sources) {
  let pkg = {}
  try { pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) } catch { /* package.json のないプロジェクト */ }
  const declared = new Set(["dependencies", "devDependencies", "peerDependencies"].flatMap((k) => Object.keys(pkg[k] ?? {})))
  const found = new Map()
  for (const file of Object.keys(sources).filter((f) => SOURCE_TYPES.has(extname(f)))) {
    const code = readFileSync(join(root, file), "utf8").replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, "$1")
    for (const [, clause, from, lazy] of code.matchAll(/(?:\bimport|\bexport)\s+(?:type\s+)?((?:[\w*$\s,]|\{[^}]*\})*?)(?:\s+from\s+)?["']([^"'\n]+)["']|\bimport\(\s*["']([^"'\n]+)["']\s*\)/g)) {
      const spec = from ?? lazy
      const name = spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/")
      if (NOT_PARTS.test(spec) || !(declared.has(name) || spec.startsWith("@ui/"))) continue
      const names = found.get(spec) ?? found.set(spec, new Set()).get(spec)
      const inner = /\{([^}]*)\}/.exec(clause ?? "")?.[1] ?? ""
      for (const n of [...inner.split(","), ...(clause ?? "").replace(/\{[^}]*\}/, "").split(",")]) {
        const value = n.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0].replace(/^\*$/, "")
        if (/^[\w$]+$/.test(value)) names.add(value)
      }
    }
  }
  // 利用者が選んだ操作の案。AIが選んだ案と、その理由は渡さない
  let chosen = []
  try {
    const { choices = {} } = JSON.parse(readFileSync(join(root, "business-ui.choices.json"), "utf8"))
    chosen = Object.entries(choices).filter(([, c]) => c.by === "user").map(([topic, c]) => ({ topic, variant: String(c.variant), ...(c.screen && { screen: String(c.screen) }) }))
  } catch { /* 選択を使わないプロジェクト */ }
  return {
    scope: "アプリ全体。どの画面で使っているかは不明",
    imports: [...found].sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, 80).map(([from, names]) => ({ from, names: [...names].sort() })),
    chosenByUser: chosen,
  }
}

/** 2つ以上の画面に出る、長めの本文。同じ画面の撮影どうしは数えない */
export function duplicates(captures) {
  const seen = new Map()
  for (const c of captures) for (const t of c.texts) {
    if (!["本文", "代わりの文"].includes(t.kind) || bare(t.text).length < THRESHOLDS.repeatedLength) continue
    ;(seen.get(t.text) ?? seen.set(t.text, new Set()).get(t.text)).add(c.screen)
  }
  return [...seen].filter(([, screens]) => screens.size > 1).slice(0, 30).map(([text, screens]) => ({ text, screens: [...screens] }))
}

const QUESTIONS = {
  "many-fields": "閉じた代替構成（開いて入力する、段階に分ける、任意の項目を畳む、決まる値は既定値にする）を挙げ、開いたままにする必要があるかを、画面から読み取れる根拠で判断する。連続して入力する作業は、常に置いてよい",
  "input-and-list": "どちらが主な作業か。従の側を開いて使う形にした場合と比べて、今の配置が主な作業を妨げていないか",
  "supplement-run": "続けて読ませる必要があるか。参照時や条件付きに移せるものはないか。異常、安全、単位は隠さない",
  "repeated-text": "画面ごとに常に見せる必要があるか。参照時や初回に移せないか。異常、安全、単位は隠さない",
  "text-only": "この画面の主な作業が紹介なら、製品を使う体験が見えるか。紹介でないなら、対象外とする理由を書く",
}

/**
 * 画面の構造から、確かめる候補を作る。開かずに見える状態（最初の表示の撮影）で数える。
 * captures は captureScreens の結果
 */
export function buildContext({ captures, purposes: purpose, parts }) {
  const repeated = duplicates(captures)
  const screens = [], checks = []
  for (const id of new Set(captures.map((c) => c.screen))) {
    const first = captures.find((c) => c.screen === id), s = first.structure
    screens.push({ id, ...purpose[id], structure: { capture: first.id, fields: s.fields, lists: s.lists, listPosition: s.listPosition, supplements: s.supplements, closed: s.closed, media: s.media } })
    const add = (kind, measured) => checks.push({ id: `${id}:${kind}`, screen: id, kind, capture: first.id, measured, question: QUESTIONS[kind] })
    const f = s.fields, list = s.lists.find((l) => l.rows >= THRESHOLDS.listRows)
    if (f.total >= THRESHOLDS.fields) add("many-fields", `開かずに見える入力欄が${f.total}項目（必須の印${f.required}、任意の印${f.optional}、印なし${f.unmarked}）。最初の画面の${f.areaShare}%を占め、囲む範囲は${f.boundsShare}%`)
    if (f.total >= THRESHOLDS.listedFields && list) add("input-and-list", `入力欄${f.total}項目と${list.kind}（${list.rows}件）が同じ画面にある。${s.listPosition ?? "位置関係は不明"}。${list.kind}は最初の画面${list.inFirstView ? "に入る" : "の外"}`)
    if (s.supplements.longestRun >= THRESHOLDS.supplementRun) add("supplement-run", `補足の文が${s.supplements.longestRun}つ続く`)
    const same = repeated.filter((d) => d.screens.includes(id))
    if (same.length) add("repeated-text", `ほかの画面と同じ文が${same.length}件（例「${same[0].text.slice(0, 40)}」）`)
    const length = first.texts.filter((t) => t.kind === "本文").reduce((n, t) => n + t.text.length, 0)
    if (!f.total && !s.lists.length && s.media.share < THRESHOLDS.mediaShare && length >= THRESHOLDS.textLength) add("text-only", `入力欄と一覧がなく、図や画像は最初の画面の${s.media.share}%、本文は${length}文字`)
  }
  return {
    note: "目的と主な作業は、利用者の要件などの文書からの引用だけ。書いた人は確かめていない。不明は、画面から読み取って判断し、推測で決めつけない。構造は機械で数えた目安で、div で組んだ一覧や、canvas の中身は数えない。確認候補は不適合ではない",
    thresholds: THRESHOLDS,
    screens,
    duplicates: repeated,
    parts,
    checks,
  }
}
