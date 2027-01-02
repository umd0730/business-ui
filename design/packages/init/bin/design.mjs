// デザイン仕様（フォント、色、寸法、動き、現場表示、設計原則）を、項目ごとに出す。通信はしない。
// 値は catalog/design-spec.json だけから読む。guide/DESIGN_SPEC.md も、ここの文面から作る（build-design-spec.mjs）
import { readFileSync } from "node:fs"

const COMMAND = "npm run -s business-ui --"
export const TOPICS = {
  fonts: "フォント、太さ、文字の大きさと行間、導入、ライセンス表示",
  colors: "面、線、文字、アプリの色、状態、現場表示、shadcn の色名（--color で1色の全部の値）",
  layout: "余白、寸法、角丸、影、重なり順、画面幅の区切り",
  motion: "長さ、加減速、アニメーション、伝えること、動きを減らす設定",
  andon: "現場表示の色、文字の大きさ、読める距離、点滅、画面の約束",
  principles: "引き算、操作の約束、ことば",
}
export const WORKFLOW = [
  "フォント、色、余白、寸法、角丸、影、動きの仕様を確認する（`fonts`、`colors`、`layout`、`motion`。現場に掲示する画面は `andon` も）",
  "フォントを決める。`@fontsource` が入っているかを `package.json` で確かめ、なければ `--features fonts` か手動で入れる。太さは標準と太字だけ。和文に使わない書体指定を避け、OFL-1.1 の表示を残す",
  '色を決める。面、線、文字は無彩色。アプリの色を6色から1つ選んで `<html data-color="…">` に付け、明暗を固定するなら `<html data-theme="…">`。状態の色と現場表示の色は分け、主ボタンは1画面に1つ。shadcn の色名は置き換える',
  "書き方を、入っているものに合わせる。`tokens` は Tailwind のトークン名のクラス、`variables` は CSS 変数。どちらもなければ、`design --json` か `DESIGN_SPEC.md` の値をプロジェクトのスタイルに写す",
  "色を直したら `npx --no-install business-ui-audit contrast <CSS>` でコントラスト比と色の近さを確かめ、`audit:ui`、`audit:screen`、独立レビュー、`audit:verify` へ進む",
]

let cached
export const designSpec = () => (cached ??= JSON.parse(readFileSync(new URL("../catalog/design-spec.json", import.meta.url), "utf8")))

/* ---------- 文面 ---------- */
const code = (text) => `\`${text}\``
const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((row) => `| ${row.join(" | ")} |`), ""]
const bullets = (items) => [...items.map((item) => `- ${item}`), ""]
const fenced = (language, lines) => [`\`\`\`${language}`, ...lines, "```", ""]
const modes = (tokens) => table(["名前", "ライト", "ダーク", "用途"], tokens.map((t) => [code(t.name), code(t.light), code(t.dark), t.usage]))
const size = (t) => code(t.px === undefined || t.value === `${t.px}px` ? t.value : `${t.value}（${t.px}px）`)
const scale = (tokens, value = size) => table(["トークン", "クラス", "値", "用途"], tokens.map((t) => [code(t.token), code(t.class), value(t), t.usage]))

const importLines = (spec) => spec.fonts.packages.flatMap((p) => p.imports.map((file) => `@import "${file}";`))

function fonts(spec) {
  const { families, packages, weights, forbiddenInJapanese, typography, rules } = spec.fonts
  return [
    "## フォント", "",
    ...table(["用途", "トークン", "フォントの並び"], Object.values(families).map((f) => [f.usage, code(f.token), code(f.value)])),
    `太さは ${weights.values.map((w) => `${code(w.class)}（${w.value}）`).join(" と ")} の2種だけ。${weights.reason}。`, "",
    "### 導入と読み込み", "",
    ...table(["パッケージ", "版", "受け持つ文字", "太さ", "ライセンス"], packages.map((p) => [code(p.name), code(p.range), p.covers, p.variable ? `可変（${p.weights.join("・")}を使用）` : p.weights.join("、"), p.license])),
    "`business-ui-init` で入れるか、手動で入れる。フォントのファイルは business-ui のパッケージに同梱していない。", "",
    ...fenced("bash", ["npx --no-install business-ui-init . --features fonts   # tgz から入れたアプリは --from <tgzのフォルダ> を足す", "npm install", `npm install ${packages.map((p) => `${p.name}@${p.range}`).join(" ")}   # 手動で入れるとき`]),
    "CSS の先頭で読み込む。`@import` は、ほかの規則より前に置く。", "",
    ...fenced("css", [...importLines(spec), "", "/* tokens（base.css）を使うアプリでは、次の指定は要らない */", `body { font-family: ${families.sans.value}; }`]),
    "### ライセンスの表示", "",
    ...bullets(packages.map((p) => `${code(p.name)}（${p.license}）: ${p.notice}`)),
    "### 文字の大きさと行間", "",
    ...table(["クラス", "大きさ", "行間", "字間", "用途"], typography.map((t) => [code(t.class), size({ value: t.size, px: t.px }), t.lineHeight, t.letterSpacing ?? "0", `${t.usage}${t.readableDistance ? `。読める距離の目安は ${t.readableDistance}` : ""}`])),
    "### 組み方", "",
    ...table(["指定", "対象", "理由"], rules.map((r) => [code(`${r.property}: ${r.value}`), r.target, r.reason])),
    "### 和文に使わない書体指定", "",
    `${forbiddenInJapanese.classes.map(code).join("、")}。${forbiddenInJapanese.reason}。`, "",
  ]
}

const paletteTitle = (c) => `${c.id}（${c.name}）`
function palette(c, level = "##") {
  return [
    `${level} アプリの色 ${paletteTitle(c)}`, "",
    `${c.description}。向くアプリ: ${c.audience}。`, "",
    ...fenced("html", [c.html, ...(c.default ? ["<!-- 初期値なので、data-color は省略できる -->"] : [])]),
    ...modes(c.tokens),
  ]
}

const andonColors = (spec) => table(["名前", "値（明暗で同じ）", "用途"], spec.colors.andon.tokens.map((t) => [code(t.name), code(t.value), t.usage]))

function colors(spec, { full = false } = {}) {
  const { principles, appColors, andon, shadcnMapping } = spec.colors
  const role = (c, name) => c.tokens.find((t) => t.name === name)
  return [
    "## 色", "",
    ...bullets(principles.rules.map((r) => r.replace(/<html [^>]*>/g, code))),
    "### 面", "", ...modes(spec.colors.surfaces),
    "### 線", "", ...modes(spec.colors.borders),
    "### 文字", "", ...modes(spec.colors.text),
    "### アプリの色", "",
    "6色から1つ選ぶ。どれも、状態を表す色と紛れない。", "",
    ...table(["`data-color`", "色", "向くアプリ", "主ボタン（ライト / ダーク）", "線と印（ライト / ダーク）"], appColors.map((c) => [code(c.id), `${c.name}。${c.description}`, c.audience, ...["primary", "brand"].map((n) => `${code(role(c, n).light)} / ${code(role(c, n).dark)}`)])),
    ...(full ? appColors.flatMap((c) => palette(c, "####")) : [`全部の役割の値: ${code(`${COMMAND} design colors --color <${appColors.map((c) => c.id).join("|")}>`)}`, ""]),
    "### 状態", "", ...modes(spec.colors.status),
    "### 時間軸の設備の状態", "", "意味は現場表示と同じ。机の上で見るため淡くする。", "", ...modes(spec.colors.states),
    "### 現場表示（アンドン）", "", ...andonColors(spec), ...bullets(andon.rules),
    "### shadcn の色名の置き換え", "", `${shadcnMapping.rule}。`, "",
    ...table(["shadcn の色名", "業務UIの色名"], shadcnMapping.mapping.map((m) => [code(m.shadcn), code(m.use)])),
    "### コントラスト比の基準と確認", "",
    ...table(["対象", "必要な比"], principles.contrast.map((c) => [c.target, `${c.ratio}:1`])),
    "色を直したら確かめる（`@yumd/business-ui-audit` を入れたプロジェクトで）。", "",
    ...fenced("bash", [principles.check]),
  ]
}

function layout(spec) {
  const { spacing, sizing, radius, shadows, zIndex, breakpoints } = spec
  return [
    "## 余白、寸法、角丸、影、重なり順", "",
    "### 余白", "", `${spacing.rule}。`, "",
    ...table(["トークン", "値", "段階", "用途"], spacing.steps.map((s) => [code(s.token), size(s), s.step ? "○" : "対象外", s.usage])),
    ...table(["関係", "余白"], spacing.relations.map((r) => [r.relation, `${r.px}px`])),
    "### 寸法", "", `${sizing.rule}。`, "", ...scale(sizing.tokens),
    "### 角丸", "", `${radius.rule}。`, "", ...scale(radius.tokens),
    "### 影", "", `${shadows.rule}。`, "", ...scale(shadows.tokens, (t) => code(t.value)),
    "### 重なり順", "", `${zIndex.rule}。`, "", ...scale(zIndex.tokens),
    "### 画面幅の区切り", "",
    ...table(["トークン", "接頭辞", "値", "用途"], breakpoints.map((b) => [code(b.token), code(b.variant), size(b), b.usage])),
  ]
}

function motion(spec) {
  const m = spec.motion, over = (t) => `${t.ms}ms${t.exception ? "（上限の例外）" : ""}`
  const exceptions = [...m.durations, ...m.animations].filter((t) => t.exception)
  return [
    "## 動き", "", `${m.limit.rule.replace("例外は exception に理由があるものだけ", "例外は下の表のものだけ")}。`, "",
    `既定の遷移: ${code(m.default.duration)}、${code(m.default.easing)}（${m.default.usage}）`, "",
    "### 伝えること", "", "次の5つのどれかを伝えるときだけ動かす。", "", ...table(["伝えること", "例"], m.meanings.map((x) => [x.meaning, x.example])),
    "### 長さ", "", ...scale(m.durations, over),
    "### 加減速", "", ...scale(m.easings, (t) => code(t.value)),
    "### アニメーション", "", ...table(["クラス", "値", "用途"], m.animations.map((a) => [code(a.class), code(a.value), a.usage])),
    ...fenced("css", m.animations.map((a) => a.css)),
    `### ${m.limit.ms}ms を超えてよいもの`, "", ...table(["トークン", "長さ", "理由"], exceptions.map((t) => [code(t.token), `${t.ms}ms`, t.exception])),
    "### 動きを減らす設定（prefers-reduced-motion）", "", `${m.reducedMotion.rule}。`, "", ...fenced("css", m.reducedMotion.css.split("\n")),
  ]
}

function andon(spec) {
  const { blink, states, screens, note } = spec.andon
  return [
    "## 現場表示（アンドン）", "", "工場の現場に掲示する画面と、設備のそばで押す画面だけに使う。", "",
    "### 状態と色", "", ...table(["状態", "背景", "文字", "言葉", "人の動き"], states.map((s) => [code(s.kind), code(s.background), code(s.text), s.word, s.action])),
    ...andonColors(spec), ...bullets(spec.colors.andon.rules),
    "### 文字の大きさと読める距離", "",
    ...table(["クラス", "大きさ", "行間", "用途", "読める距離の目安"], spec.fonts.typography.filter((t) => t.readableDistance).map((t) => [code(t.class), `${code(t.size)}（高さの${t.heightPercent}%）`, t.lineHeight, t.usage, t.readableDistance])),
    ...table(["画面", "高さ", "設備名を読める距離", "数字を読める距離"], screens.map((s) => [s.size, `${s.heightMeters}m`, `約${s.nameMeters}m`, `約${s.numberMeters}m`])),
    `${note}。`, "",
    "### 点滅", "", `${blink.after}に、${code(blink.token)} で点滅する。${blink.periodMs}ms周期、1秒に${blink.hz}回。`, "",
    "### 画面の約束", "", ...bullets(spec.principles.andon),
  ]
}

function principles(spec) {
  const { subtraction, operation, wording } = spec.principles
  return [
    "## 設計原則", "",
    "### 引き算", "", "できあがったら見直し、隠しても仕事が進むものを外す。残すものは、次の5つで決める。", "",
    ...table(["考え方", "意味", "画面での形"], subtraction.map((p) => [`**${p.name}**`, p.rule, p.example])),
    "### 操作の約束", "", "その操作がある画面では、この割り当てを使う。", "",
    ...table(["操作", "意味"], operation.keys.map((k) => [k.keys, k.meaning])), ...bullets(operation.rules),
    "### ことば", "", "現場の人が口にする言葉で、短く書く。", "",
    ...table(["対象", "書き方", "例"], wording.map((w) => [w.target, w.rule, w.examples.map((e) => `「${e}」`).join("")])),
  ]
}

const SECTIONS = { fonts, colors, layout, motion, andon, principles }

function overview(spec, { local }) {
  const { families, packages, weights } = spec.fonts
  return [
    "# デザイン仕様", "",
    "フォント、色、基礎の値は、作る前にここで確かめる。",
    local ? "このプロジェクトは design/ui を持つ。値の正本は design/ui/styles/tokens.css、考え方は design/DESIGN.md と design/ANDON_SPEC.md。正本を直したアプリでは、そちらの値を優先する。" : "全項目をまとめた文書は business-ui/DESIGN_SPEC.md。", "",
    "## 項目", "", ...Object.entries(TOPICS).map(([id, text]) => `  ${COMMAND} design ${id.padEnd(12)}${text}`), "", "どれも --json を付けられる。無指定の --json は仕様の全体を返す。", "",
    "## フォント", "", `${families.sans.value}`, `太さは ${weights.values.map((w) => w.value).join(" と ")} だけ。${packages.map((p) => `${p.name}（${p.license}）`).join("、")}`, "",
    "## アプリの色", "", ...spec.colors.appColors.map((c) => `  ${c.id.padEnd(10)}${c.name}。${c.description}。${c.audience}`), "",
    "## 参照して作る手順", "", ...WORKFLOW.map((step, i) => `${i + 1}. ${step}`),
  ]
}

/** guide/DESIGN_SPEC.md の全文 */
export function designDocument(spec = designSpec()) {
  return `${[
    "<!-- 正本の design/ui/styles から作る（business-ui の npm run build:packages）。直接直さない -->",
    "# デザイン仕様", "",
    "業務アプリの画面に使うフォント、色、寸法、動きと、設計原則。画面を作る、直すAIが、作る前に読む。",
    `同じ内容を ${code(`${COMMAND} design <${Object.keys(TOPICS).join("|")}>`)} でも引ける。機械で読むときは ${code("--json")}。`, "",
    "## 参照して作る手順", "", ...WORKFLOW.map((step, i) => `${i + 1}. ${step}`), "",
    "## 書き方", "", ...bullets([`${code("tokens")}（Tailwind CSS v4）: ${spec.usage.tailwind}`, `${code("variables")}: ${spec.usage.variables}`, `トークンなし: ${spec.usage.none}`]),
    ...Object.entries(SECTIONS).flatMap(([id, section]) => section(spec, { full: id === "colors" })),
  ].join("\n").trimEnd()}\n`
}

/** 項目ごとの、機械で読む内容 */
const DATA = {
  fonts: (s) => s.fonts,
  colors: (s) => s.colors,
  layout: ({ spacing, sizing, radius, shadows, zIndex, breakpoints }) => ({ spacing, sizing, radius, shadows, zIndex, breakpoints }),
  motion: (s) => s.motion,
  andon: (s) => ({ ...s.andon, colors: s.colors.andon, typography: s.fonts.typography.filter((t) => t.readableDistance), principles: s.principles.andon }),
  principles: (s) => s.principles,
}

/** business-ui design。values は指定された引数だけを持つ */
export function runDesign(positionals, values, { local = false } = {}) {
  const unknown = Object.keys(values).filter((name) => !["color", "json"].includes(name))
  if (unknown.length) throw new Error(`design では使えない指定: ${unknown.map((n) => `--${n}`).join("、")}（使えるのは --color と --json）`)
  if (positionals.length > 1) throw new Error(`design の項目は1つだけ指定する（${Object.keys(TOPICS).join("、")}）`)
  const [topic] = positionals
  if (topic !== undefined && !Object.hasOwn(TOPICS, topic)) throw new Error(`知らない項目: ${topic}（使えるのは ${Object.keys(TOPICS).join("、")}）`)
  if (values.color !== undefined && topic !== "colors") throw new Error("--color は design colors と一緒に指定する")
  const spec = designSpec(), print = (data) => JSON.stringify(data, null, 2)
  if (values.color !== undefined) {
    const found = spec.colors.appColors.find((c) => c.id === values.color)
    if (!found) throw new Error(`知らない色: ${values.color || "（空）"}（使えるのは ${spec.colors.appColors.map((c) => c.id).join("、")}）`)
    return values.json ? print(found) : [...palette(found), "面、線、文字、状態の色は、どのアプリの色でも同じ。", `色を直したら: ${spec.colors.principles.check}`].join("\n")
  }
  if (!topic) return values.json ? print({ topics: TOPICS, workflow: WORKFLOW, ...spec }) : overview(spec, { local }).join("\n")
  return values.json ? print(DATA[topic](spec)) : SECTIONS[topic](spec).join("\n").trimEnd()
}
