// 審査の設定と、「何を審査したか」を表すハッシュ。どれかが変われば、前の結果は古い記録になる
import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { basename, extname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { PROMPT, resultSchema, rubric } from "./rubric.mjs"

export const WORK_DIR = ".business-ui-review"
export const RECORD_FILE = "business-ui/review.json"
/** 弱い順 */
export const MODES = ["off", "agent", "strict"]

const VIEWS = [
  { name: "light", colorScheme: "light", width: 1536, height: 864 },
  { name: "dark", colorScheme: "dark", width: 1536, height: 864 },
  { name: "narrow", colorScheme: "light", width: 960, height: 864 },
]
const KEYS = ["mode", "views", "mask", "allowHosts", "sources", "screens", "now", "locale", "timezone"]
/** 画面の目的として引用できる長さ。長い説明は、作った側の言い分になりやすい */
const QUOTE_LENGTH = 200
/** 指定がなくても、あれば数えるもの。画面の見た目や依存が変わる */
const ALWAYS = ["public", "index.html", "business-ui.css", "business-ui.choices.json", "package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock"]
const SKIP = new Set(["node_modules", WORK_DIR])
/** 一番上にあるときだけ、出力先とみなして数えない */
const OUTPUT = new Set(["dist", "build", "coverage"])
const TEXT = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".css", ".scss", ".html", ".vue", ".svelte", ".json", ".md", ".svg", ".txt", ".yaml", ".yml", ".lock"])

/** path が base の外を指すか。"..鍵.pem" のような名前は、中にある。Windows の別のドライブは、相対にならない */
export const isOutside = (base, path) => { const to = relative(base, path); return to === ".." || to.startsWith(`..${sep}`) || isAbsolute(to) }
export const sha = (value) => createHash("sha256").update(value).digest("hex")
/** 項目の順番が違っても同じ文字列にする。署名とハッシュに使う */
export const canonical = (v) => (Array.isArray(v) ? `[${v.map(canonical).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}` : JSON.stringify(v ?? null))
export const digestOf = (subject) => sha(canonical(subject))
export const pretty = (v) => `${JSON.stringify(v, null, 2)}\n`

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v)

/** 画面の目的と主な作業は、プロジェクトの文書の文を引用する形だけを受け付ける */
function screenSettings(given = {}) {
  if (!isObject(given)) throw new Error("review.screens は { 画面のid: { purpose, task } }")
  return Object.fromEntries(Object.entries(given).map(([id, entry]) => {
    if (!isObject(entry) || Object.keys(entry).some((k) => !["purpose", "task"].includes(k))) throw new Error(`review.screens の ${id} は { purpose, task }`)
    return [id, Object.fromEntries(Object.entries(entry).map(([key, v]) => {
      const at = `review.screens の ${id}.${key}`
      if (!isObject(v) || typeof v.file !== "string" || typeof v.quote !== "string" || Object.keys(v).length !== 2) throw new Error(`${at} は { file, quote }。説明の文は直接書かない`)
      const file = v.file.replaceAll("\\", "/")
      if (isAbsolute(file) || file.split("/").includes("..") || !/\.(?:md|txt)$/i.test(file) || /(?:^|\/)(?:business-ui|\.business-ui-review)\//.test(file)) throw new Error(`${at}: file は、プロジェクトの要件などの文書（.md か .txt。business-ui/ の中は除く）`)
      if (!v.quote.trim() || v.quote.length > QUOTE_LENGTH) throw new Error(`${at}: quote は1〜${QUOTE_LENGTH}文字`)
      return [key, { file, quote: v.quote.trim() }]
    }))]
  }))
}

/** 環境変数は、厳しくする方向だけに効く。作業した側が、CIの決めたモードを弱められないようにするため */
export function reviewSettings(config = {}, env = process.env) {
  const given = config.review ?? {}
  for (const key of Object.keys(given)) if (!KEYS.includes(key)) throw new Error(`review の知らない項目: ${key}（使えるのは ${KEYS.join("、")}）`)
  const asked = [given.mode ?? "agent", env.BUSINESS_UI_REVIEW_MODE || undefined].filter((m) => m !== undefined)
  for (const m of asked) if (!MODES.includes(m)) throw new Error(`審査のモードは ${MODES.join("、")} のどれか: ${m}`)
  const views = given.views ?? VIEWS
  if (!Array.isArray(views) || !views.length) throw new Error("review.views は1件以上")
  const names = new Set()
  for (const v of views) {
    if (!v?.name || !/^[\w-]+$/.test(v.name) || v.name.startsWith("state-") || names.has(v.name.toLowerCase()) || !(v.width > 0) || !(v.height > 0)) throw new Error("review.views は { name, colorScheme, width, height } で、name は半角英数字の重ならない名前")
    names.add(v.name.toLowerCase())
  }
  for (const key of ["mask", "allowHosts", "sources"]) if (given[key] !== undefined && (!Array.isArray(given[key]) || given[key].some((s) => typeof s !== "string" || !s))) throw new Error(`review.${key} は文字列の一覧`)
  return {
    mode: MODES[Math.max(...asked.map((m) => MODES.indexOf(m)))],
    views: views.map(({ name, colorScheme = "light", width, height }) => ({ name, colorScheme, width, height })),
    mask: given.mask ?? [],
    allowHosts: given.allowHosts ?? [],
    sources: given.sources ?? [],
    screens: screenSettings(given.screens),
    now: given.now ?? "2027-01-22T10:00:00+09:00",
    locale: given.locale ?? "ja-JP",
    timezone: given.timezone ?? "Asia/Tokyo",
  }
}

const local = (host) => ["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(host) || host.endsWith(".localhost")

/** 撮ってよい場所。ファイル、data:、手元のホスト、許したホスト */
export function isLocal(url, allowHosts) {
  const at = new URL(url)
  return ["file:", "data:"].includes(at.protocol) || (["http:", "https:"].includes(at.protocol) && (local(at.hostname) || allowHosts.includes(at.hostname)))
}

/** 撮る画面の一覧を確かめる。本番の画面を撮って資料にしないように、手元の画面だけを通す */
export function reviewPages(config, settings) {
  const pages = config.screen?.pages ?? []
  if (!pages.length) throw new Error("審査する画面がない。business-ui.audit.config.mjs の screen.pages に { id, url } を書く")
  const ids = new Set()
  for (const { id, url } of pages) {
    // id は資料のフォルダ名にもなる
    if (typeof id !== "string" || !id || /[\\/:*?"<>|\p{Cc}]/u.test(id) || /^\.+$/.test(id)) throw new Error(`screen.pages の id に使えない名前: ${id}`)
    if (ids.has(id.toLowerCase())) throw new Error(`screen.pages の id が重なる: ${id}`)
    ids.add(id.toLowerCase())
    let protocol
    try { protocol = new URL(url).protocol } catch { throw new Error(`URLではない: ${url}`) }
    if (!["file:", "data:", "http:", "https:"].includes(protocol)) throw new Error(`URLではない: ${url}`)
    if (!isLocal(url, settings.allowHosts)) throw new Error(`手元の画面ではない: ${url}。架空のデータを使う手元のデモを指定する。手元と同じ扱いにするホストは review.allowHosts に書く`)
  }
  for (const id of Object.keys(config.screen?.states ?? {})) if (!pages.some((p) => p.id === id)) throw new Error(`screen.states の ${id} は screen.pages にない`)
  for (const [id, states] of Object.entries(config.screen?.states ?? {})) {
    // 撮影の名前と同じ形にしてから、長さで切る
    const names = Object.keys(states).map((n) => fileName(`state-${n}`).toLowerCase())
    if (new Set(names).size !== names.length) throw new Error(`screen.states の ${id} に、同じファイル名になる状態がある`)
  }
  for (const id of Object.keys(settings.screens ?? {})) if (!pages.some((p) => p.id === id)) throw new Error(`review.screens の ${id} は screen.pages にない`)
  return pages
}

export const fileName = (name) => name.replace(/[\\/:*?"<>|\p{Cc}]/gu, "_").slice(0, 80)

const hashFile = (path) => { const data = readFileSync(path); return sha(TEXT.has(extname(path).toLowerCase()) ? data.toString("utf8").replaceAll("\r\n", "\n") : data) }

/** 審査の対象のファイルと、そのハッシュ */
export function sourceHashes(root, config, settings) {
  const include = config.code?.include ?? ["src"]
  const files = new Map(), seen = new Set()
  const add = (path) => {
    const name = relative(root, path).replaceAll("\\", "/")
    if (name === RECORD_FILE || name.endsWith(".business-ui-tmp") || basename(path) === ".DS_Store") return
    if (!statSync(path).isDirectory()) return files.set(name, hashFile(path))
    const real = realpathSync(path)
    if (seen.has(real)) return
    seen.add(real)
    for (const entry of readdirSync(path)) {
      // リンク先のないリンクは読めないので飛ばす
      if (SKIP.has(entry) || entry.startsWith(".") || (!name && OUTPUT.has(entry)) || !existsSync(join(path, entry))) continue
      add(join(path, entry))
    }
  }
  const documents = Object.values(settings.screens ?? {}).flatMap((s) => Object.values(s).map((v) => v.file))
  for (const target of [...include, ...settings.sources, ...documents]) {
    const path = resolve(root, target)
    if (!existsSync(path)) throw new Error(`審査の対象がない: ${target}（code.include、review.sources、review.screens を確かめる）`)
    seen.clear()
    add(path)
  }
  if (!files.size) throw new Error("審査の対象のファイルがない")
  for (const target of ALWAYS) { const path = join(root, target); if (existsSync(path)) { seen.clear(); add(path) } }
  return Object.fromEntries([...files].sort(([a], [b]) => (a < b ? -1 : 1)))
}

/** 手元のURLは、ポートが変わっても同じ画面とみなす */
const place = (url) => { const at = new URL(url); return ["http:", "https:"].includes(at.protocol) && local(at.hostname) ? `${at.pathname}${at.search}${at.hash}` : url }

export function configHash(configFile, config, settings) {
  const { mode: _, ...rest } = settings
  return sha(canonical({
    file: existsSync(configFile) ? hashFile(configFile) : "",
    pages: (config.screen?.pages ?? []).map((p) => ({ id: p.id, url: place(p.url) })),
    states: Object.fromEntries(Object.entries(config.screen?.states ?? {}).map(([id, s]) => [id, Object.fromEntries(Object.entries(s).map(([n, open]) => [n, String(open)]))])),
    settings: rest,
  }))
}

export const textFile = (texts) => pretty(texts)
/** 基準と指示のハッシュ。この道具の版が持つもの */
export const rubricHashes = () => ({ criteria: sha(canonical(rubric())), prompt: sha(canonical({ prompt: PROMPT, schema: resultSchema() })) })

/** 審査の対象。captures は captureScreens の結果、context は buildContext の結果 */
export function buildSubject({ root, config, configFile, settings, captures, context }) {
  return {
    sources: sourceHashes(root, config, settings),
    config: configHash(configFile, config, settings),
    ...rubricHashes(),
    context: sha(pretty(context)),
    captures: captures.map((c) => ({ id: c.id, screen: c.screen, name: c.name, image: sha(c.image), text: sha(textFile(c.texts)), structure: sha(pretty(c.structure)) })),
  }
}

/** 何が変わったかを、人が読める行にする */
export function differences(before, now) {
  const out = []
  const names = [...new Set([...Object.keys(before.sources ?? {}), ...Object.keys(now.sources)])].filter((f) => before.sources?.[f] !== now.sources[f])
  if (names.length) out.push(`ソースが変わった: ${names.slice(0, 8).join("、")}${names.length > 8 ? ` ほか${names.length - 8}件` : ""}`)
  if (before.config !== now.config) out.push("監査と審査の設定が変わった")
  if (before.criteria !== now.criteria || before.prompt !== now.prompt) out.push("採点の基準か指示が変わった")
  const old = new Map((before.captures ?? []).map((c) => [c.id, c])), next = new Map(now.captures.map((c) => [c.id, c]))
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const a = old.get(id), b = next.get(id)
    if (!a) out.push(`審査していない画面か状態: ${id}`)
    else if (!b) out.push(`審査した画面か状態がなくなった: ${id}`)
    else if (a.text !== b.text) out.push(`画面の文言が変わった: ${id}`)
    else if (a.image !== b.image) out.push(`画面の見た目が変わった: ${id}`)
    else if (a.structure !== b.structure) out.push(`画面の構造が変わった: ${id}`)
  }
  if (before.context !== now.context) out.push("画面の目的、部品の利用、確認候補が変わった")
  return out
}
