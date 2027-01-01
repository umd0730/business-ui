// 主要な操作の見せ方を、利用者かAIが選んで、プロジェクトに残す。次からは同じ選択を使う。通信はしない
import { closeSync, existsSync, openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { renderPreview, describeTopics, isPreview } from "./preview.mjs"

export const CHOICES_FILE = "business-ui.choices.json"
export const MODES = { smart: "初めての重要な操作だけ利用者に聞き、ほかはAIが選ぶ", ask: "決まっていない操作は、すべて利用者に聞く", auto: "AIが選び、理由を残す" }
export const ANIMATIONS = { standard: "通常", reduced: "控えめ", none: "動きなし" }
export const CHOICE_COMMANDS = ["topics", "preview", "decide", "select", "choices"]
const COMMAND = "npm run -s business-ui --"
/** 1回の質問に入れる件数と、1画面で聞く回数の上限 */
const PER_ROUND = 4, MAX_ROUNDS = 2

const read = (file) => JSON.parse(readFileSync(new URL(`../catalog/${file}`, import.meta.url), "utf8"))
let cached
export const topics = () => (cached ??= read("topics.json").topics)
const topic = (id) => {
  const found = topics().find((t) => t.id === id)
  if (!found) throw new Error(`知らないテーマ: ${id}（${topics().map((t) => t.id).join("、")}）`)
  return found
}
export const topicsFor = (componentId) => topics().filter((t) => t.variants.some((v) => v.components.includes(componentId))).map((t) => t.id)

export const emptyStore = (mode = "smart") => ({ version: 1, mode, animation: "standard", choices: {} })

/* ---------- 保存した内容の検査 ---------- */
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v)
const KEYS = ["variant", "by", "reason", "animation", "provisional", "screen", "decidedAt"]

/** 誤りの一覧。空なら使える */
export function validateStore(data) {
  if (!isObject(data)) return ["一番外はオブジェクト"]
  const errors = []
  for (const key of Object.keys(data)) if (!["version", "mode", "animation", "choices"].includes(key)) errors.push(`知らない項目: ${key}`)
  if (data.version !== 1) errors.push("version は 1")
  if (!Object.hasOwn(MODES, data.mode)) errors.push(`mode は ${Object.keys(MODES).join("、")} のどれか`)
  if (!Object.hasOwn(ANIMATIONS, data.animation)) errors.push(`animation は ${Object.keys(ANIMATIONS).join("、")} のどれか`)
  if (!isObject(data.choices)) return [...errors, "choices はオブジェクト"]
  for (const [id, choice] of Object.entries(data.choices)) {
    const known = topics().find((t) => t.id === id)
    if (!known) { errors.push(`${id}: 知らないテーマ`); continue }
    if (!isObject(choice)) { errors.push(`${id}: オブジェクトにする`); continue }
    for (const key of Object.keys(choice)) if (!KEYS.includes(key)) errors.push(`${id}: 知らない項目 ${key}`)
    if (!known.variants.some((v) => v.id === choice.variant)) errors.push(`${id}: 知らない案 ${choice.variant}`)
    if (!["user", "ai"].includes(choice.by)) errors.push(`${id}: by は user か ai`)
    if (choice.by === "ai" && !String(choice.reason ?? "").trim()) errors.push(`${id}: AIが選んだ理由（reason）がない`)
    if (choice.provisional !== undefined && (choice.provisional !== true || choice.by !== "ai")) errors.push(`${id}: provisional は、AIの仮決めの true だけ`)
    if (choice.animation !== undefined && !Object.hasOwn(ANIMATIONS, choice.animation)) errors.push(`${id}: animation は ${Object.keys(ANIMATIONS).join("、")} のどれか`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(choice.decidedAt ?? "")) errors.push(`${id}: decidedAt は YYYY-MM-DD`)
  }
  return errors
}

/** ファイルがなければ初期値。読めない内容は上書きせず、直し方を示して失敗する */
export function readStore(cwd) {
  const file = join(cwd, CHOICES_FILE)
  if (!existsSync(file)) return { exists: false, data: emptyStore() }
  let data
  try { data = JSON.parse(readFileSync(file, "utf8")) } catch (e) { throw new Error(`${CHOICES_FILE} を読めない: ${e.message}。直すか、名前を変えて退避する（上書きしない）`) }
  const errors = validateStore(data)
  if (errors.length) throw new Error(`${CHOICES_FILE} に誤りがある（上書きしない）:\n${errors.map((e) => `  - ${e}`).join("\n")}`)
  return { exists: true, data }
}

/** 読んで直して書くまでを1人だけにする。途中で止まっても、書きかけのファイルは残らない */
function update(cwd, change) {
  const file = join(cwd, CHOICES_FILE), lock = `${file}.lock`
  let handle
  try { handle = openSync(lock, "wx") } catch (e) {
    if (e.code !== "EEXIST") throw e
    throw new Error(`ほかの処理が ${CHOICES_FILE} を書いている。終わらないときは ${CHOICES_FILE}.lock を消して、もう一度実行する`)
  }
  try {
    const { exists, data } = readStore(cwd)
    const result = change(data)
    if (result.changed || !exists) {
      const target = exists ? realpathSync(file) : file
      writeFileSync(`${target}.business-ui-tmp`, `${JSON.stringify(data, null, 2)}\n`)
      renameSync(`${target}.business-ui-tmp`, target)
    }
    return result
  } finally {
    closeSync(handle)
    rmSync(lock, { force: true })
  }
}

/* ---------- 聞くか、使い回すか ---------- */
export function decide(cwd, ids, { screen, interactive = true, none = [] } = {}) {
  if (!ids.length && !none.length) throw new Error(`テーマを指定する: ${topics().map((t) => t.id).join("、")}`)
  const { data } = readStore(cwd)
  const reuse = [], ask = [], choose = [], provisional = []
  const option = (t) => ({ topic: t.id, title: t.title, question: t.question, recommended: t.recommended, options: t.variants.map((v) => ({ variant: v.id, label: v.label, description: v.description })) })
  for (const t of [...new Set(ids)].map(topic)) {
    const saved = data.choices[t.id]
    // 仮決めは、聞ける状態なら聞き直す
    if (saved && !(saved.provisional && interactive && data.mode !== "auto")) { reuse.push({ topic: t.id, title: t.title, ...saved, animation: saved.animation ?? data.animation }); continue }
    if (data.mode === "auto" || (data.mode === "smart" && !t.important)) choose.push(t)
    else if (interactive) ask.push(t)
    else provisional.push(t)
  }
  // 1画面で聞くのは多くて2回。入り切らないものは仮決めにする
  const rounds = []
  for (let i = 0; i < ask.length && rounds.length < MAX_ROUNDS; i += PER_ROUND) rounds.push(ask.slice(i, i + PER_ROUND))
  provisional.push(...ask.slice(rounds.length * PER_ROUND))
  const reason = (t, extra) => `${COMMAND} select ${t.id}=${t.recommended} --by ai ${extra}--reason "<選んだ理由>"${screen ? ` --screen ${screen}` : ""}`
  return {
    mode: data.mode, animation: data.animation, interactive, screen,
    // 比べる案を持たない部品。聞くことも、保存することもない
    none,
    reuse,
    ask: rounds.map((round) => round.map(option)),
    decide: choose.map((t) => ({ ...option(t), command: reason(t, "") })),
    provisional: provisional.map((t) => ({ ...option(t), command: reason(t, "--provisional ") })),
    preview: rounds.length ? `${COMMAND} preview ${rounds.flat().map((t) => t.id).join(" ")}` : undefined,
  }
}

function formatDecision(plan) {
  const out = [`進め方: ${plan.mode}（${MODES[plan.mode]}）${plan.interactive ? "" : " / 非対話"}`]
  const label = (t, v) => topic(t).variants.find((x) => x.id === v)?.label ?? v
  if (plan.none.length) out.push(`比べる案がないので、聞かない: ${plan.none.join("、")}（show <id> で確かめる）`)
  if (plan.reuse.length) out.push("前に決めた案を使う（聞き直さない）:", ...plan.reuse.map((c) => `  ${c.topic}=${c.variant}（${label(c.topic, c.variant)}、${c.by === "user" ? "利用者" : "AI"}、動き: ${ANIMATIONS[c.animation]}）`))
  if (plan.ask.length) {
    out.push(`利用者に聞く（まとめて${plan.ask.length}回）。先に動く見本を作って見せる: ${plan.preview}`)
    plan.ask.forEach((round, i) => {
      out.push(`  ${i + 1}回目:`)
      for (const q of round) out.push(`    ${q.topic}: ${q.question}`, ...q.options.map((o) => `      - ${o.variant}: ${o.label}。${o.description}${o.variant === q.recommended ? "（おすすめ）" : ""}`))
    })
    out.push(`  答えを保存する: ${COMMAND} select <テーマ=案…> --by user`)
  }
  if (plan.decide.length) out.push("AIが選んで、理由を残す（聞かない）:", ...plan.decide.map((q) => `  ${q.command}`))
  if (plan.provisional.length) out.push("いまは聞けないので仮決めにする。次に利用者と話せるときに確かめる:", ...plan.provisional.map((q) => `  ${q.command}`))
  out.push("依存の追加は AI_GUIDE.md の選択モード別の条件に従う。参考の部品には利用者の承認が要る")
  return out.join("\n")
}

/* ---------- 保存 ---------- */
export function select(cwd, assignments, { by, reason, animation, replace = false, provisional = false, screen, today = new Date() } = {}) {
  if (!["user", "ai"].includes(by)) throw new Error("--by は user（利用者が選んだ）か ai（AIが選んだ）")
  if (by === "ai" && !String(reason ?? "").trim()) throw new Error("AIが選ぶときは --reason で理由を残す")
  if (provisional && by !== "ai") throw new Error("--provisional は、AIの仮決めだけ")
  if (animation !== undefined && !Object.hasOwn(ANIMATIONS, animation)) throw new Error(`--animation は ${Object.keys(ANIMATIONS).join("、")} のどれか`)
  if (!assignments.length) throw new Error("テーマ=案 を指定する（topics で一覧を見る）")
  // 1件でも誤りがあれば、何も書かない
  const wanted = new Map()
  for (const { topic: id, variant, animation: each } of assignments) {
    const t = topic(id)
    if (!t.variants.some((v) => v.id === variant)) throw new Error(`${id} の案は ${t.variants.map((v) => v.id).join("、")} のどれか`)
    if (each !== undefined && !Object.hasOwn(ANIMATIONS, each)) throw new Error(`${id}: animation は ${Object.keys(ANIMATIONS).join("、")} のどれか`)
    if (wanted.has(id) && wanted.get(id).variant !== variant) throw new Error(`${id} に2つの案を指定している`)
    wanted.set(id, { t, variant, animation: each ?? animation })
  }
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
  return update(cwd, (data) => {
    const saved = [], unchanged = []
    for (const [id, { t, variant, animation: motion }] of wanted) {
      const now = data.choices[id]
      // 同じ内容をもう一度送っても、何も変えない。指定しなかった項目は比べない
      const same = now && now.variant === variant && now.by === by && Boolean(now.provisional) === provisional
        && (motion === undefined || motion === (now.animation ?? data.animation))
        && (screen === undefined || screen === now.screen)
        && (!String(reason ?? "").trim() || String(reason).trim() === now.reason)
      if (same) { unchanged.push(id); continue }
      if (by === "ai") {
        if (now?.by === "user") throw new Error(`${id} は利用者が選んだので、AIは変えない。変える希望があれば --by user --replace`)
        if (!provisional && data.mode === "ask") throw new Error(`${id}: 進め方が ask なので、利用者に聞く。聞けないときだけ --provisional`)
        if (!provisional && data.mode === "smart" && t.important) throw new Error(`${id} は重要な操作なので、初めは利用者に聞く。聞けないときだけ --provisional`)
      }
      // 仮決めと、AIが選んだ案をそのまま利用者が認めるときは、置き換えの指定は要らない
      const confirms = now && by === "user" && now.by === "ai" && now.variant === variant
      if (now && !now.provisional && !confirms && !replace) throw new Error(`${id} は ${now.variant} に決まっている（${now.by === "user" ? "利用者" : "AI"}、${now.decidedAt}）。選び直すなら --replace（画面名や理由の書き換えも同じ）`)
      // 指定しなかった動きと画面は、前の設定を残す。理由は、同じ案を同じ人が選んだままのときだけ引き継ぐ
      const kept = {
        reason: reason ? String(reason).trim() : now && now.variant === variant && now.by === by ? now.reason : undefined,
        animation: motion ?? now?.animation,
        screen: screen ?? now?.screen,
      }
      data.choices[id] = { variant, by, ...(kept.reason ? { reason: kept.reason } : {}), ...(kept.animation ? { animation: kept.animation } : {}), ...(provisional ? { provisional: true } : {}), ...(kept.screen ? { screen: kept.screen } : {}), decidedAt: date }
      saved.push(id)
    }
    return { saved, unchanged, changed: saved.length > 0, data }
  })
}

export function configure(cwd, { mode, animation }) {
  if (mode !== undefined && !Object.hasOwn(MODES, mode)) throw new Error(`--mode は ${Object.keys(MODES).join("、")} のどれか`)
  if (animation !== undefined && !Object.hasOwn(ANIMATIONS, animation)) throw new Error(`--animation は ${Object.keys(ANIMATIONS).join("、")} のどれか`)
  return update(cwd, (data) => {
    const changed = (mode !== undefined && data.mode !== mode) || (animation !== undefined && data.animation !== animation)
    if (mode !== undefined) data.mode = mode
    if (animation !== undefined) data.animation = animation
    return { changed, data }
  })
}

/** プレビューのHTMLが書き出した JSON */
function fromFile(cwd, file) {
  let data
  try { data = JSON.parse(readFileSync(resolve(cwd, file), "utf8")) } catch (e) { throw new Error(`--from を読めない: ${e.message}`) }
  if (data?.version !== 1 || !isObject(data.selections)) throw new Error("--from は、プレビューが書き出した { version: 1, selections } の形")
  return Object.entries(data.selections).map(([id, v]) => ({ topic: id, variant: v?.variant, animation: v?.animation }))
}

/* ---------- 部品との対応 ---------- */
function componentsOf(catalog, assignments) {
  const all = new Map([...catalog.records, ...catalog.externals].map((r) => [r.id, r]))
  return assignments.map(({ topic: id, variant }) => ({ topic: id, variant, components: topic(id).variants.find((v) => v.id === variant).components.map((c) => all.get(c)).filter(Boolean) }))
}

export function runChoices(command, rest, values, { cwd, catalog }) {
  if (command === "topics") {
    if (values.json) return JSON.stringify(topics(), null, 2)
    return describeTopics(topics(), { store: readStore(cwd).data })
  }
  if (command === "decide") {
    const { ids, loose } = resolveTargets(rest, catalog)
    const plan = decide(cwd, ids, { screen: values.screen, interactive: !values["non-interactive"], none: loose.map((r) => r.id) })
    return values.json ? JSON.stringify(plan, null, 2) : formatDecision(plan)
  }
  if (command === "select") {
    const assignments = [
      ...(values.from ? fromFile(cwd, values.from) : []),
      ...rest.map((text) => {
        const [id, variant, ...extra] = text.split("=")
        if (!id || !variant || extra.length) throw new Error(`テーマ=案 の形で指定する: ${text}`)
        return { topic: id, variant }
      }),
    ]
    const result = select(cwd, assignments, { by: values.by, reason: values.reason, animation: values.animation, replace: values.replace, provisional: values.provisional, screen: values.screen })
    const picked = componentsOf(catalog(), assignments)
    const approval = picked.flatMap((p) => p.components.filter((c) => c.status === "reference" || c.install?.length).map((c) => `  ${c.id}: ${c.status === "reference" ? "参考の部品" : "依存の追加が要る場合がある"}（show ${c.id} で確かめる）`))
    return [
      ...result.saved.map((id) => `保存した: ${id}=${result.data.choices[id].variant}`),
      ...result.unchanged.map((id) => `変更なし: ${id}=${result.data.choices[id].variant}`),
      ...picked.map((p) => `使う部品: ${p.components.map((c) => c.id).join("、")}（${p.topic}=${p.variant}）`),
      ...(approval.length ? ["依存は AI_GUIDE.md の条件を確認。参考の部品には利用者の承認が要る:", ...new Set(approval)] : []),
    ].join("\n")
  }
  if (command === "choices") {
    if (values.check && (values.mode !== undefined || values.animation !== undefined)) throw new Error("--check は検査だけ。--mode、--animation と一緒に使わない")
    if (values.mode !== undefined || values.animation !== undefined) configure(cwd, { mode: values.mode, animation: values.animation })
    const { exists, data } = readStore(cwd)
    if (values.json) return JSON.stringify(data, null, 2)
    if (values.check && !exists) return `${CHOICES_FILE} はまだない（検査するものがない）`
    const rows = Object.entries(data.choices).map(([id, c]) => `  ${id}=${c.variant}  ${c.by === "user" ? "利用者" : "AI"}${c.provisional ? "（仮決め）" : ""}  ${c.decidedAt}  動き: ${ANIMATIONS[c.animation ?? data.animation]}${c.reason ? `  理由: ${c.reason}` : ""}`)
    return [
      ...(values.check ? [`${CHOICES_FILE}: 誤りなし`] : []),
      `進め方: ${data.mode}（${MODES[data.mode]}） / 動き: ${ANIMATIONS[data.animation]}${exists ? "" : " / まだ保存していない"}`,
      ...(rows.length ? rows : ["  選択はまだない"]),
    ].join("\n")
  }
  if (command === "preview") return preview(rest, values, { cwd, catalog: catalog() })
  throw new Error(`知らない命令: ${command}`)
}

/* ---------- テーマと部品の id ---------- */
/** テーマか部品の id を、テーマに直す。案を持たない部品は loose に分ける。カタログは、部品の id が来たときだけ読む */
function resolveTargets(targets, catalog) {
  const chosen = new Set(), loose = new Map()
  let all
  for (const target of targets) {
    if (topics().some((t) => t.id === target)) { chosen.add(target); continue }
    all ??= (({ records, externals }) => new Map([...records, ...externals].map((r) => [r.id, r])))(catalog())
    if (!all.has(target)) throw new Error(`知らないテーマか部品の id: ${target}（テーマは ${topics().map((t) => t.id).join("、")}）`)
    const found = topicsFor(target)
    if (found.length) for (const id of found) chosen.add(id)
    else loose.set(target, all.get(target))
  }
  return { ids: [...chosen], loose: [...loose.values()] }
}

/* ---------- プレビュー ---------- */
function preview(targets, values, { cwd, catalog }) {
  const { ids, loose } = resolveTargets(targets, () => catalog)
  const all = new Map([...catalog.records, ...catalog.externals].map((r) => [r.id, r]))
  const shown = targets.length ? topics().filter((t) => ids.includes(t.id)) : topics()
  const { data } = readStore(cwd)
  if (values.text) return describeTopics(shown, { store: data, records: all, loose })
  const out = resolve(cwd, values.out ?? "business-ui-preview.html")
  if (existsSync(out) && !isPreview(readFileSync(out, "utf8"))) throw new Error(`${out} はプレビューではないファイルなので、上書きしない。--out で別の名前にする`)
  writeFileSync(out, renderPreview({ topics: shown, records: all, loose, store: data }))
  return [
    `作った: ${out}`,
    "ブラウザで開いて操作して比べる。ファイルは外部に接続せず、外部の見本は押したときだけ開く",
    `選んだら、画面の下の命令を実行するか: ${COMMAND} select <テーマ=案…> --by user`,
    "ブラウザが使えない相手には: preview --text（説明と公式の見本のリンク）",
  ].join("\n")
}
