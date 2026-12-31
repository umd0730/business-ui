// 日本語の分かち書きと、部品の全文検索の索引。索引はビルド時に作った catalog/index を使い、合わなければ実行時に作る。
// このファイルの内容は索引の鍵に入る。直したら npm run build:index で作り直す
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import MiniSearch from "minisearch"

export const STATUS = { recommended: "推奨", conditional: "条件つき", reference: "参考", avoid: "禁止" }
export const ORDER = Object.keys(STATUS)
const WEIGHT = { recommended: 1, conditional: 0.8, reference: 0.6, avoid: 0.5 }
/** 基本の部品を補う個別の部品は、同じくらい当たるなら後に出す */
const SUPPLEMENT = 0.35

const uniq = (values) => [...new Set(values)]

/* ---------- 日本語の分かち書き ---------- */
export const segmenter = new Intl.Segmenter("ja", { granularity: "word" })
const KANA = /^[ぁ-ゖー]+$/, SINGLE_KANJI = /^\p{sc=Han}$/u, HAN = /\p{sc=Han}$/u
// どの部品の説明にも出る語と、漢字1字の接尾辞。順位を乱すので除く
const STOP = new Set(["画面", "部品", "一つ", "もの", "方法", "表示", "使う", "作る", "出す", "見る", "者", "的", "化", "中", "用", "時", "方", "等", "別", "性", "上", "下", "内", "外", "出", "使", "作", "見", "人", "件", "回", "分", "a", "an", "the", "of", "to", "and", "or", "for", "with", "in", "on"])
const KATAKANA = /^[ァ-ヺー]+$/, SINGLE_KANA = /^[ぁ-ゖァ-ヺー]$/
const VARIANTS = [[/並び替|並びか|並べか/g, "並べ替"], [/(?<=[ァ-ヺ]{2})ー(?![ァ-ヺー])/g, ""]]

export const normalize = (text) => VARIANTS.reduce((s, [from, to]) => s.replace(from, to), String(text).normalize("NFKC").toLowerCase())

/** 辞書にないカタカナ語は「アンド」「ン」のように切れる。1字の切れ端があれば、続きのカタカナを1語に戻す */
function joinKatakana(segments) {
  const runs = []
  for (const s of segments) {
    const run = runs.at(-1)
    if (run && KATAKANA.test(s.segment) && KATAKANA.test(run[0].segment) && run.at(-1).index + run.at(-1).segment.length === s.index) run.push(s)
    else runs.push([s])
  }
  return runs.flatMap((run) => (run.length > 1 && run.some((s) => s.segment.length === 1) ? [{ segment: run.map((s) => s.segment).join(""), isWordLike: true }] : run))
}

export function tokenize(text) {
  // RangeMeter は range、meter、rangemeter のどれでも当たるようにする
  const source = String(text).replace(/\b([A-Z]?[a-z]+)((?:[A-Z][a-z]+)+)\b/g, "$& $1 $2").replace(/([a-z])([A-Z])/g, "$1 $2")
  const segments = joinKatakana([...segmenter.segment(normalize(source))])
  // 「予定表」「稼働率」の最後の1字は語にしない。「表」「率」で探したときに、複合語まで当たるため。複合語は句として当てる
  const words = segments.filter((s, i) => s.isWordLike && !(SINGLE_KANJI.test(s.segment) && HAN.test(segments[i - 1]?.segment ?? "")))
  return words.flatMap((s) => s.segment.split(/[._/-]+/)).filter((w) => w && !STOP.has(w) && !KANA.test(w) && !SINGLE_KANA.test(w))
}

/* ---------- 索引 ---------- */
const escape = /[.*+?^${}()|[\]\\]/g
const edgeClass = (c) => (/[a-z0-9]/.test(c) ? "a-z0-9" : /[ァ-ヺー]/.test(c) ? "ァ-ヺー" : "")
const patterns = new Map()
/** 語の途中では当てない。英数字とカタカナは、句の端の前後に同じ種類の字が続かないことを確かめる（「プログレス」の「ログ」を拾わない） */
export function contains(text, phrase) {
  if (!text.includes(phrase)) return false
  let pattern = patterns.get(phrase)
  if (!pattern) {
    const head = edgeClass(phrase[0]), tail = edgeClass(phrase.at(-1))
    patterns.set(phrase, pattern = new RegExp(`${head ? `(?<![${head}])` : ""}${phrase.replace(escape, "\\$&")}${tail ? `(?![${tail}])` : ""}`))
  }
  return pattern.test(text)
}

const names = (r) => [r.name.ja, r.name.en, ...r.keywords]

/** 索引に入る内容。ここに出る値が変わると、事前に作った索引は使えない */
const indexed = (r) => [r.id, r.name.ja, r.name.en, r.keywords, r.use, r.category, r.categoryName, r.libraries.map((l) => l.package ?? l.id), r.symbols]

const OPTIONS = {
  fields: ["keywords", "name", "use", "other"],
  tokenize: (text) => text.split("\n").filter(Boolean),
  processTerm: (term) => term,
}

/** 語に分けて索引を作る。時間の大半は分かち書き */
export function buildIndex(records) {
  const phrases = new Set()
  for (const r of records) for (const p of [r.id, ...names(r)]) if (normalize(p).length >= 2) phrases.add(normalize(p))
  const whole = (values) => values.map(normalize).filter((v) => v.length >= 2 || !KANA.test(v))
  // 「棒グラフ」は「グラフ」でも当てる。直前がカタカナのときは1つの語なので分けない（「ダイアログ」の「ログ」、「エクセル」の「セル」）
  const kana = new Set(records.flatMap((r) => [...names(r), r.use].flatMap(tokenize)).filter((w) => w.length >= 2 && KATAKANA.test(w)))
  const suffixes = (terms) => terms.flatMap((t) => [t, ...[...kana].filter((k) => t !== k && t.endsWith(k) && !KATAKANA.test(t.at(-k.length - 1)))])
  const index = new MiniSearch({
    ...OPTIONS,
    // 語に加えて、キーワードと名前は句のまま持つ。「並べ替え」のような語を分けずに当てるため。語と句は改行で区切る
    extractField: (r, field) => {
      if (field === "id") return r.id
      const terms = {
        keywords: () => suffixes([...whole(r.keywords), ...r.keywords.flatMap(tokenize)]),
        name: () => suffixes([...whole([r.name.ja, r.name.en]), ...tokenize(`${r.name.ja} ${r.name.en} ${r.id}`)]),
        use: () => tokenize(r.use),
        other: () => tokenize([r.categoryName, ...r.libraries.map((l) => l.package ?? l.id), ...r.symbols].join(" ")),
      }[field]
      return uniq(terms()).join("\n")
    },
  })
  index.addAll(records)
  const categoryTerms = [...new Map(records.map((r) => [r.category, tokenize(r.categoryName)]))]
  return { index, phrases: [...phrases], categoryTerms }
}

/* ---------- 事前に作った索引 ---------- */
let source
/** 索引に入る内容と作り方の鍵。改行の違いは同じとみなす */
export function indexKey(records) {
  source ??= readFileSync(new URL("./search-core.mjs", import.meta.url), "utf8").replaceAll("\r\n", "\n")
  return createHash("sha256").update(source).update(JSON.stringify(records.map(indexed))).digest("hex")
}
/** 分かち書きの辞書（ICU）の版が違えば語の切れ方が変わるので、索引を作った環境と比べる */
export const runtimeKey = () => `${process.versions.icu?.split(".")[0]}/${process.versions.unicode}`

export const indexFile = (name) => new URL(`../catalog/index/${name}.json`, import.meta.url)

/** ファイルがない、壊れている、内容や環境が違うときは null。呼ぶ側はその場で作る */
export function loadPrebuilt(records, name) {
  try {
    const saved = JSON.parse(readFileSync(indexFile(name), "utf8"))
    if (saved.runtime !== runtimeKey() || saved.key !== indexKey(records)) return null
    return { index: MiniSearch.loadJS(saved.index, OPTIONS), phrases: saved.phrases, categoryTerms: saved.categoryTerms }
  } catch {
    return null
  }
}

export const serialize = (records, built) => ({ key: indexKey(records), runtime: runtimeKey(), phrases: built.phrases, categoryTerms: built.categoryTerms, index: built.index.toJSON() })

/** 後から足した個別の部品か。業務の項目はカタログの supplement、外部部品は提供元で決まる */
export const isExtra = (r) => r.supplement === true
/** 追加分がある一覧だけ、追加前の部品だけの索引も持つ */
export const baseOf = (records) => records.filter((r) => !isExtra(r))

/**
 * 言葉から、順位を付けた id と点を返す関数。prebuilt は catalog/index の名前。
 * 後から足した部品は別の段にする。追加前の部品は、追加前の部品だけの索引で点を付けるので、部品を足しても点も順位も変わらない。
 * 足した部品は全件の索引で点を付け、追加前の部品の一番上の点で縮尺をそろえて混ぜる。足切りは段ごとにかける（extra で見分ける）
 */
export function createIndex(records, { prebuilt } = {}) {
  const base = baseOf(records)
  if (base.length === records.length) return createTier(records, { prebuilt })
  const first = createTier(base, { prebuilt: prebuilt && `${prebuilt}-base` }), whole = createTier(records, { prebuilt })
  const extra = new Set(records.filter(isExtra).map((r) => r.id))
  const order = new Map(records.map((r, i) => [r.id, i]))
  const run = (text) => {
    const found = first(text), all = whole(text)
    const same = found.length ? all.find((h) => h.id === found[0].id) : undefined
    const scaled = (h, key) => Number((h[key] * (same ? found[0][key] / same[key] : 1)).toPrecision(12))
    const added = all.filter((h) => extra.has(h.id)).map((h) => ({ id: h.id, score: scaled(h, "score"), strength: scaled(h, "strength"), extra: true }))
    return [...found, ...added].sort((a, b) => b.score - a.score || order.get(a.id) - order.get(b.id))
  }
  run.prebuilt = first.prebuilt && whole.prebuilt
  return run
}

/** 1つの索引で順位を付ける */
function createTier(records, { prebuilt } = {}) {
  const loaded = prebuilt ? loadPrebuilt(records, prebuilt) : null
  const { index, phrases, categoryTerms: categories } = loaded ?? buildIndex(records)
  const byId = new Map(records.map((r) => [r.id, r]))
  const order = new Map(records.map((r, i) => [r.id, i]))
  const categoryTerms = new Map(categories.map(([id, terms]) => [id, new Set(terms)]))
  const normalizedNames = new Map(records.map((r) => [r.id, names(r).map(normalize)]))
  const analyzed = new Map()

  // 文の中に含まれるキーワードも拾う。「担当者を並べ替えたい」から「並べ替え」を取り出す
  const query = (text) => {
    if (analyzed.has(text)) return analyzed.get(text)
    const q = normalize(text)
    const found = phrases.filter((p) => contains(q, p))
    // 「生産」と「生産数」は同じ言葉なので、1つにまとめて数える
    const groups = []
    for (const term of uniq([...tokenize(text), ...found]).sort((a, b) => a.length - b.length)) {
      const group = groups.find((g) => g.some((t) => term.startsWith(t) && term.length - t.length <= 1 && /[^\x20-\x7e]/.test(t)))
      if (group) group.push(term)
      else groups.push([term])
    }
    // 同じ言葉の分析は、1回だけにする。利用者の入力は保存しない（このプロセスの中だけ）
    analyzed.set(text, groups)
    return groups
  }
  const find = (term) => index.search(term, {
    tokenize: (t) => [t],
    boost: { keywords: 4, name: 3, use: 1.5 },
    prefix: (t) => /^[a-z0-9]{3,}$/.test(t),
    fuzzy: (t) => (/^[a-z]{5,}$/.test(t) ? 0.2 : false),
    // 同じくらい当たるなら、条件のないものを先に出す
    boostDocument: (id) => weight(id),
  })

  const weight = (id) => WEIGHT[byId.get(id).status] * (byId.get(id).supplement ? SUPPLEMENT : 1)

  // 言葉のまとまりごとに一番高い点を足し、当たったまとまりの数を掛ける。
  // score は並べる点。strength は一致の強さで、状態と段の重み、分類の加点を含まない
  const run = (text) => {
    const groups = query(text), totals = new Map(), boosted = new Set()
    for (const group of groups) {
      // full は元の語（「生産数」）、part は1字短い語（「生産」）で当たった点
      const longest = Math.max(...group.map((t) => t.length)), best = new Map(), part = new Map()
      const words = group.filter((t) => t.length === longest)
      for (const term of group) {
        const into = term.length === longest ? best : part
        for (const h of find(term)) into.set(h.id, Math.max(into.get(h.id) ?? 0, h.score))
      }
      // 長いキーワードの一部に元の語がある部品（「担当者の並び替え」の「担当者」）も、元の語を持つ側に数える
      for (const [id, score] of part) if (normalizedNames.get(id).some((n) => words.some((w) => contains(n, w)))) best.set(id, Math.max(best.get(id) ?? 0, score))
      // 短い語だけの部品は、元の語を持つどの部品よりも低くする。部品の説明の長さで順位が入れ替わらないように
      const scale = best.size && part.size ? Math.min(0.5, (Math.min(...best.values()) * 0.9) / Math.max(...part.values())) : 1
      const full = new Set(best.keys())
      for (const [id, score] of part) if (!full.has(id)) best.set(id, score * scale)
      // 「グラフ」のように分類の名前を言ったときは、その分類を先に出す。短い語だけで当たった部品には効かせない
      for (const id of best.keys()) if (group.some((t) => categoryTerms.get(byId.get(id).category).has(t) && (!full.size || full.has(id) || t.length === longest))) boosted.add(id)
      for (const [id, score] of best) {
        const total = totals.get(id) ?? { score: 0, matched: 0 }
        totals.set(id, { score: total.score + score, matched: total.matched + 1 })
      }
    }
    // 足す順は索引の作り方で変わり、最下位の桁がずれる。丸めて、同点はカタログの順にする
    const round = (score) => Number(score.toPrecision(12))
    return [...totals].map(([id, t]) => ({ id, score: round(t.score * t.matched * (boosted.has(id) && !byId.get(id).supplement ? 2 : 1)), strength: round((t.score * t.matched) / weight(id)) })).sort((a, b) => b.score - a.score || order.get(a.id) - order.get(b.id))
  }
  run.prebuilt = loaded !== null
  return run
}
