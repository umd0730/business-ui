// AIと道具が読む、構造化したデザイン仕様を作る。値は正本のCSSから取り、ここには用途と考え方だけを書く。
// 分類していないトークン、説明のない色や書体、上限を超える動きがあれば止める。正本に足したものを、仕様から漏らさないため
const SOURCES = ["design/ui/styles/tokens.css", "design/ui/styles/globals.css", "design/ui/styles/index.ts"]
const AUDIT_CONTRAST = "npx --no-install business-ui-audit contrast <CSS>"

/* ---------- 正本のコメントにない用途だけを補う ---------- */
const USAGE = {
  "--color-text": "本文、値、見出し",
  "--color-text-disabled": "押せない部品の文字",
  "--color-danger-subtle": "危険を伝える淡い面。入力エラーの背景",
  "--color-state-run": "運転の帯",
  "--color-state-stop": "停止の帯",
  "--color-state-call": "呼び出しの帯",
  "--color-state-setup": "段取りの帯。縦の線の模様を重ねる",
  "--color-state-off": "稼働予定なしの帯",
  "--color-on-stop": "停止の帯の上の文字",
  "--color-on-call": "呼び出しの帯の上の文字",
  "--spacing-0": "余白なし",
  "--spacing-px": "1pxの線のずらし",
  "--min-width-menu": "メニューの最小の幅",
  "--min-width-field-sm": "数値、日付の欄の最小の幅",
  "--min-width-field-md": "名称、選択の欄の最小の幅",
  "--min-width-field-lg": "検索、長い名称の欄の最小の幅",
  "--flex-basis-field-md": "並べて伸び縮みさせる、名称、選択の欄",
  "--flex-basis-field-lg": "並べて伸び縮みさせる、検索、長い名称の欄",
  "--max-width-field-sm": "数値、日付の欄の最大の幅",
  "--max-width-field-lg": "検索、長い名称の欄の最大の幅",
  "--max-width-dialog": "ダイアログの最大の幅",
  "--shadow-control": "押せるもの、つまみ、選んだ面",
  "--shadow-surface": "作業領域",
  "--shadow-overlay": "浮いた面。メニュー、ダイアログ、通知",
  "--shadow-edge-x": "左に固定した列の端。右に続きが隠れているとき",
  "--shadow-edge-y": "表の見出しの下端。上に続きが隠れているとき",
  "--shadow-knob": "量を動かすつまみ",
  "--shadow-knob-held": "指した、つかんだつまみ",
  "--z-index-drawer": "横から出る詳細",
  "--z-index-dialog": "ダイアログ",
  "--z-index-toast": "結果の通知",
  "--ease-move": "位置と大きさの変化。わずかに行き過ぎて止まる",
  "--animate-close": "閉じる",
  "--animate-sink": "結果の通知が下へ消える",
  "--animate-unfold": "たたんだ内容を開く",
  "--animate-fold": "開いた内容をたたむ",
}

/* ---------- 色 ---------- */
const COLOR_GROUPS = {
  surfaces: ["bg", "surface", "raised", "knob", "hover", "trace", "scrim"],
  borders: ["border", "border-strong", "border-control"],
  text: ["text", "text-muted", "text-disabled"],
  status: ["danger", "danger-subtle", "warning", "range"],
  states: ["state-run", "state-stop", "state-call", "state-setup", "state-off", "on-stop", "on-call"],
}
const ANDON_COLORS = ["andon-base", "andon-stop", "andon-stop-dim", "andon-call", "andon-run", "andon-setup", "andon-off", "andon-light", "andon-dark"]
const APP_ROLES = {
  brand: "線、文字、選んだ印",
  "brand-hover": "brand のホバー",
  "brand-active": "brand を押した瞬間",
  selected: "選択中のセル、行の淡い面",
  primary: "主ボタンの塗り",
  "primary-hover": "主ボタンのホバー",
  "primary-active": "主ボタンを押した瞬間",
  "primary-border": "主ボタンの枠。淡い塗りの縁を見せる",
  "on-primary": "主ボタンの文字",
  check: "チェック、入と切、選んだ日の塗り",
  "check-border": "チェックの枠",
  "on-check": "チェックの印",
  focus: "キーボードフォーカスの枠",
}
const APP_COLORS = {
  blue: { name: "青", description: "初期値", audience: "迷ったとき" },
  violet: { name: "菫", description: "青みの紫", audience: "青のアプリと見分けたいとき" },
  wisteria: { name: "藤色", description: "淡い塗りに濃い文字。枠で縁を見せる", audience: "やわらかい印象にしたいとき" },
  white: { name: "白", description: "白い塗りに、青の枠と文字。選んだ印は青で塗る", audience: "画面をできるだけ軽くしたいとき。主ボタンは控えめになる" },
  azure: { name: "縹（はなだ）", description: "落ち着いた青", audience: "落ち着いた青にしたいとき" },
  slate: { name: "藍鼠（あいねず）", description: "灰色に近い青", audience: "図やグラフの色を主役にしたいとき" },
}

/* ---------- 文字 ---------- */
const FONT_PACKAGES = {
  "@fontsource-variable/geist": { family: "Geist Variable", range: "^6.0.0", license: "OFL-1.1", covers: "英数字、記号（本文）" },
  "@fontsource-variable/geist-mono": { family: "Geist Mono Variable", range: "^6.0.0", license: "OFL-1.1", covers: "英数字、記号（コード見本）" },
  "@fontsource-variable/noto-sans-jp": { family: "Noto Sans JP Variable", range: "^6.0.0", license: "OFL-1.1", covers: "和文" },
}
/** 読める距離は、画面の高さに対する倍率。根拠は design/ANDON_SPEC.md */
const READABLE = { "andon-name": 13, "andon-number": 29, "andon-hero": 87 }

/* ---------- 寸法と動き ---------- */
const SIZES = [["height", "h"], ["min-width", "min-w"], ["max-width", "max-w"], ["width", "w"], ["flex-basis", "basis"], ["size", "size"]]
const MOTION_LIMIT = 200
/** 上限を超えてよい理由 */
const MOTION_EXCEPTIONS = {
  "--transition-duration-trace": "戻った場所を見つける時間が要る。位置は動かさず、色だけが消える",
  "--transition-duration-hold": "長押しの確定を待つ時間。進み具合を示す",
  "--animate-fuse": "通知を読む時間。残り時間を示す",
  "--animate-flash": "変わった行を見つける時間が要る。色だけが変わる",
  "--animate-spin": "読み込みが続く間だけ回る",
  "--animate-andon-blink": "未対応の停止を離れた場所へ知らせる。現場表示だけ",
}

const PRINCIPLES = {
  subtraction: [
    { name: "引く", rule: "言葉と飾りは、なくして困るものだけ残す", example: "見出しは1つ。ボタンや項目名でわかることは、説明文で繰り返さない" },
    { name: "例外だけ目立たせる", rule: "色、印、動きには必ず意味がある", example: "予定どおりの行には何も付けず、遅れた行だけに「6日」と出す" },
    { name: "そのまま書く", rule: "押すと何が起きるか、値が何かを書く", example: "「見積を依頼」「変更を保存」。数字は、画面のデータから計算したものだけ" },
    { name: "動かさない、重ねない", rule: "見ていたものは同じ場所にあり続ける", example: "読み込みや完了の前後で寸法が同じ。ダイアログは1枚" },
    { name: "同じ役割は同じ形", rule: "1回覚えれば、次も使える", example: "入と切、読み込み、一覧の行の押し方をそろえる。文字の大きさは役割ごとに1つ" },
  ],
  operation: {
    keys: [
      { keys: "Enter、欄の外を押す", meaning: "確定" },
      { keys: "Esc", meaning: "取り消し。ドラッグ中も、始める前に戻る" },
      { keys: "Ctrl+Z / Ctrl+Shift+Z", meaning: "元に戻す / やり直す。ドラッグ1回は1回分" },
      { keys: "Ctrl+K", meaning: "画面、対象、操作を探して実行" },
      { keys: "/", meaning: "検索" },
      { keys: "F", meaning: "絞り込み" },
      { keys: "?", meaning: "キーの一覧" },
      { keys: "矢印キー", meaning: "ドラッグでできることは、矢印キーでもできる。Shift で10倍" },
      { keys: "長押し", meaning: "周りに影響する操作の確定" },
    ],
    rules: [
      "日本語の変換を確定する Enter は、操作の Enter と区別する（isComposing）",
      "入力は寛く受け、表示はそろえる。全角、3/5、930 で打っても、2027/03/05、09:30 になる",
      "先に実行して、元に戻せるようにする。戻せない操作だけ確認する",
      "選んだ表示、絞り込み、列幅は、次に開いたときも同じにする。保存前の入力も残す",
      "出入りするボタンは、並びの端に置く。押した場所に、続けて別の操作を出さない",
    ],
  },
  wording: [
    { target: "操作", rule: "動作を書く。対象が見えていなければ対象も書く", examples: ["追加", "編集", "削除", "保存", "キャンセル", "閉じる", "元に戻す", "見積を依頼"] },
    { target: "結果", rule: "何が終わったかを書く", examples: ["保存しました"] },
    { target: "失敗", rule: "失敗したことを書き、再試行を添える", examples: ["読み込みに失敗しました", "再試行"] },
    { target: "入力エラー", rule: "入れるべき値を書く", examples: ["5〜2,000 mm", "依頼先を選択"] },
    { target: "日付", rule: "年/月/日。月と日は2桁", examples: ["2027/03/05"] },
    { target: "時刻", rule: "24時間。時と分は2桁", examples: ["14:02"] },
    { target: "数値", rule: "3桁で区切り、増減に符号を付ける。表では単位を見出しに書く", examples: ["1,200", "+12", "−12", "12件"] },
    { target: "値がない", rule: "理由を書く", examples: ["未定", "見積前"] },
  ],
  andon: [
    "1画面で答える問いは1つ。設備の状態と生産の進捗を混ぜず、画面を自動で切り替えない",
    "1画面に12台まで（横4 × 縦3）。多ければ画面を分ける",
    "並びは工場の配置に合わせて固定する。異常の順に並べ替えない",
    "設備名は6文字以内。現場で呼んでいる名前にする",
    "状態は背景の色と1語で示す。未対応の停止は太い白枠、通信断は破線の枠で、形も変える",
    "通信が切れたら、最後の状態を出し続けず通信断にする",
    "経過時間は、人の対応が関わる状態だけに出す",
    "呼び出しは1回押すだけ。運転に戻す操作は0.8秒の長押し",
    "ナビ、見出し、スクロール、文章、凡例を置かない",
    "区画の間は黒で8pxあける。角丸と影は付けない",
  ],
}

const px = (value) => (/^[\d.]+rem$/.test(value) ? parseFloat(value) * 16 : /^[\d.]+px$/.test(value) ? parseFloat(value) : value === "0" ? 0 : undefined)
const milliseconds = (value) => Number(/(?:^|\s)(\d+)ms\b/.exec(value)?.[1])

/** light-dark(a, b) を、入れ子の括弧を数えて片方に決める */
export function pick(value, mode) {
  const at = value.indexOf("light-dark(")
  if (at < 0) return value
  let depth = 1, comma = -1, i = at + "light-dark(".length
  const start = i
  for (; depth; i++) {
    if (i >= value.length) throw new Error(`light-dark() の括弧が対応していない: ${value}`)
    if (value[i] === "(") depth++
    else if (value[i] === ")") depth--
    else if (value[i] === "," && depth === 1) comma = i
  }
  const side = mode === "light" ? value.slice(start, comma) : value.slice(comma + 1, i - 1)
  return pick(value.slice(0, at) + side.trim() + value.slice(i), mode)
}

/** 色を、ほかの色への参照がなくなるまでたどる */
function resolveColor(name, tokens, mode, seen = []) {
  const value = tokens[name]
  if (value === undefined) throw new Error(`色の参照先がない: ${[...seen, name].join(" → ")}`)
  if (seen.includes(name)) throw new Error(`色の参照が回っている: ${[...seen, name].join(" → ")}`)
  const text = typeof value === "string" ? pick(value, mode) : value[mode]
  const to = /^var\((--color-[\w-]+)\)$/.exec(text)?.[1]
  return to ? resolveColor(to, tokens, mode, [...seen, name]) : text
}

/** セレクターから始まる規則の中身 */
function rule(css, selector) {
  const at = css.indexOf(`${selector} {`)
  if (at < 0) throw new Error(`正本のCSSに ${selector} がない`)
  let depth = 0
  for (let i = css.indexOf("{", at); i < css.length; i++) {
    if (css[i] === "{") depth++
    else if (css[i] === "}" && !--depth) return css.slice(css.indexOf("{", at) + 1, i)
  }
  throw new Error(`${selector} の { と } が対応していない`)
}
const declarations = (body) => Object.fromEntries([...body.matchAll(/([\w-]+):\s*([^;{}]+);/g)].map(([, name, value]) => [name, value.trim()]))

/** tokens と themes は toJson の結果、base は配る base.css、css は tokens.css の全文 */
export function designSpec({ css, tokens, themes, base, index }) {
  const plain = css.replaceAll("\r\n", "\n")
  const comments = Object.fromEntries([...plain.matchAll(/^\s*(--[\w-]+):[^;]+;[ \t]*\/\*\s*(.*?)\s*\*\//gm)].map(([, name, text]) => [name, text]))
  const left = new Set(Object.keys(tokens)), explained = new Set()
  const value = (name) => {
    if (!(name in tokens)) throw new Error(`tokens.css に ${name} がない。tokens/design-spec.mjs の分類を直す`)
    left.delete(name)
    return tokens[name]
  }
  const usageOf = (name) => {
    if (comments[name]) return comments[name]
    const text = USAGE[name]
    explained.add(name)
    if (!text) throw new Error(`${name} の用途がない。tokens.css のコメントか、tokens/design-spec.mjs の USAGE に書く`)
    return text
  }
  const family = (prefix) => [...left].filter((name) => name.startsWith(`--${prefix}-`))
  const scale = (prefix, utility) => family(prefix).map((name) => {
    const v = value(name)
    return { name: name.slice(prefix.length + 3), token: name, class: `${utility}-${name.slice(prefix.length + 3)}`, value: v, ...(px(v) !== undefined && { px: px(v) }), usage: usageOf(name) }
  })
  const color = (name) => { value(`--color-${name}`); return { name, token: `--color-${name}`, light: resolveColor(`--color-${name}`, tokens, "light"), dark: resolveColor(`--color-${name}`, tokens, "dark"), usage: usageOf(`--color-${name}`) } }

  /* ---------- 色 ---------- */
  const [, , aliasBlock, ...extra] = plain.replace(/\/\*[\s\S]*?\*\//g, "").split(/^@theme\b/m)
  if (!aliasBlock || extra.length) throw new Error("tokens.css の @theme は、業務UIの名前と shadcn の色名の2つ")
  const shadcnMapping = Object.entries(declarations(aliasBlock.slice(0, aliasBlock.indexOf("}")))).map(([token, to]) => {
    value(token)
    const target = /^var\((--color-[\w-]+)\)$/.exec(to)?.[1]
    if (!target || !(target in tokens)) throw new Error(`shadcn の色名の対応先がわからない: ${token}: ${to}`)
    return { shadcn: token.slice("--color-".length), use: target.slice("--color-".length), token, useToken: target }
  })
  const groups = Object.fromEntries(Object.entries(COLOR_GROUPS).map(([group, names]) => [group, names.map(color)]))

  const ids = [...new Set(["blue", ...[...plain.matchAll(/\[data-color="([^"]+)"\]/g)].map((m) => m[1])])]
  for (const id of ids) if (!APP_COLORS[id] || (id !== "blue" && !themes[id])) throw new Error(`アプリの色 ${id} の説明がないか、値を読めない。tokens/design-spec.mjs の APP_COLORS に足す`)
  for (const id of Object.keys(APP_COLORS)) if (!ids.includes(id)) throw new Error(`アプリの色 ${id} が tokens.css にない`)
  const shared = declarations(rule(plain, "[data-color]"))
  const appColors = ids.map((id) => {
    const own = themes[id] ?? {}, merged = { ...tokens, ...shared, ...own }
    const stray = Object.keys({ ...shared, ...own }).filter((name) => !(name.slice("--color-".length) in APP_ROLES))
    if (stray.length) throw new Error(`アプリの色 ${id} に、役割のわからない色がある: ${stray.join("、")}`)
    return {
      id, ...APP_COLORS[id], default: id === "blue", html: `<html data-color="${id}">`,
      apply: id === "blue" ? '初期値なので data-color は省略できる。明示するなら <html data-color="blue">' : `<html data-color="${id}">`,
      tokens: Object.entries(APP_ROLES).map(([role, usage]) => {
        const token = `--color-${role}`
        value(token)
        return { name: role, token, light: resolveColor(token, merged, "light"), dark: resolveColor(token, merged, "dark"), usage }
      }),
    }
  })

  /* ---------- 動き ---------- */
  const timed = (name, entry) => {
    if (!Number.isFinite(entry.ms)) throw new Error(`${name} の長さを読めない`)
    const exception = MOTION_EXCEPTIONS[name]
    if (entry.ms > MOTION_LIMIT && !exception) throw new Error(`${name} が上限の ${MOTION_LIMIT}ms を超える。理由を tokens/design-spec.mjs の MOTION_EXCEPTIONS に書く`)
    if (entry.ms <= MOTION_LIMIT && exception) throw new Error(`${name} は上限の中なので、例外から外す`)
    return exception ? { ...entry, exception } : entry
  }
  const durations = scale("transition-duration", "duration").map((d) => timed(d.token, { ...d, ms: milliseconds(d.value) }))
  const easings = scale("ease", "ease")
  const animations = scale("animate", "animate").map((a) => {
    const keyframes = a.value.split(" ")[0]
    return timed(a.token, { ...a, ms: milliseconds(a.value), keyframes, css: `@keyframes ${keyframes} { ${rule(plain, `@keyframes ${keyframes}`).replace(/\s+/g, " ").trim()} }` })
  })
  const blink = animations.find((a) => a.name === "andon-blink")
  if (!blink) throw new Error("--animate-andon-blink がない")
  const blinkHz = Math.round(10000 / blink.ms) / 10

  /* ---------- 文字 ---------- */
  const typography = family("text").filter((name) => !name.endsWith("--line-height")).map((token) => {
    const name = token.slice("--text-".length), size = value(token), lineHeight = Number(value(`${token}--line-height`))
    const figure = name === "figure" && { letterSpacing: declarations(rule(base, ".text-figure"))["letter-spacing"] }
    const andon = name.startsWith("andon-")
    if (andon && !READABLE[name]) throw new Error(`${token} の読める距離がない。tokens/design-spec.mjs の READABLE に足す`)
    return { name, token, class: `text-${name}`, size, ...(px(size) !== undefined && { px: px(size) }), lineHeight, ...figure, usage: usageOf(token), ...(andon && { heightPercent: Number(/(\d+)cqh/.exec(size)[1]), readableDistance: `画面の高さ × ${READABLE[name]}` }) }
  })
  const weights = family("font-weight").map((token) => ({ name: token.slice("--font-weight-".length), token, value: Number(value(token)), class: `font-${token.slice("--font-weight-".length)}` }))
  const imports = [...index.matchAll(/^import "(@fontsource[^"]+)"/gm)].map((m) => m[1])
  const packageNames = [...new Set(imports.map((i) => i.split("/").slice(0, 2).join("/")))]
  for (const name of new Set([...packageNames, ...Object.keys(FONT_PACKAGES)])) if (!FONT_PACKAGES[name] || !packageNames.includes(name)) throw new Error(`フォント ${name} が、index.ts と tokens/design-spec.mjs の FONT_PACKAGES でそろっていない`)
  const weightValues = weights.map((w) => w.value)
  const packages = packageNames.map((name) => {
    const own = imports.filter((i) => i.startsWith(`${name}/`))
    const variable = name.startsWith("@fontsource-variable/")
    const loaded = variable ? (own.length === 1 && /\/index\.css$/.test(own[0]) ? weightValues : []) : own.map((i) => Number(/\/(\d+)\.css$/.exec(i)?.[1]))
    return { name, ...FONT_PACKAGES[name], variable, weights: loaded, imports: own, notice: `フォントのファイルを含むアプリを配るときは、node_modules/${name}/LICENSE（著作権表示と OFL-1.1 の全文）を添える。フォントだけを売らない` }
  })
  for (const p of packages) if (p.weights.join() !== weightValues.join()) throw new Error(`${p.name} の読み込む太さが、--font-weight-* と違う`)
  const body = declarations(rule(base, "  body"))
  const wordBreak = declarations(rule(base, "h1, h2, h3, th"))["word-break"]

  const spec = {
    $comment: "正本のCSSから作る。直接直さない",
    sources: SOURCES,
    usage: {
      tailwind: "tokens.css を読み込むと、トークン名がクラスになる。例: bg-surface、text-text-muted、border-border-control、p-4、h-control、rounded-control、shadow-surface、z-menu",
      variables: "variables.css を読み込むと、CSS変数になる。例: var(--color-surface)、var(--spacing-4)",
      none: "トークンを入れないプロジェクトでは、ここにある値をプロジェクトの変数に写す",
    },
    fonts: {
      families: {
        sans: { token: "--font-sans", value: value("--font-sans"), usage: "画面の全部の文字" },
        mono: { token: "--default-mono-font-family", value: value("--default-mono-font-family"), usage: "見本のコードだけに使う。画面の数値には使わない" },
      },
      packages,
      weights: { values: weights, reason: "太さは標準（400）と太字（700）の2種類に絞る。可変フォントでも中間の太さは使わず、見出しと本文の差をそろえる" },
      forbiddenInJapanese: {
        classes: ["italic", "uppercase", "tracking-*", "font-thin", "font-light", "font-medium", "font-semibold", "font-extrabold", "font-black"],
        reason: "和文には斜体と大文字がなく、字間を変えると読みにくい。太さは2種類だけ。主題の数値の字間は text-figure が持つ",
      },
      typography,
      rules: [
        { property: "font-variant-numeric", value: body["font-variant-numeric"], target: "全体", reason: "数字の桁をそろえる" },
        { property: "letter-spacing", value: body["letter-spacing"], target: "全体", reason: "和文の字間を変えない" },
        { property: "line-break", value: body["line-break"], target: "全体", reason: "禁則を厳しくする" },
        { property: "overflow-wrap", value: body["overflow-wrap"], target: "全体", reason: "長い型番が枠からはみ出さない" },
        { property: "word-break", value: wordBreak, target: "見出し（h1、h2、h3、th）", reason: "文節の途中で改行しない。未対応のブラウザでは通常の改行になる" },
      ],
    },
    colors: {
      principles: {
        rules: [
          "画面の約9割は、わずかに青い無彩色。面、線、文字と、主ボタン以外のボタンに使う",
          "色は、アプリの色1つと、状態の色だけを使う。赤、黄、緑は状態のために分け、アプリの色と混ぜない",
          "主ボタンの塗りは1画面に1つ",
          "色だけで伝えず、形か言葉を併用する",
          "値は oklch() で書き、light-dark(ライト, ダーク) で明暗の両方を1か所に決める",
          '明暗は端末の設定に従う。固定するときは <html data-theme="light"> か <html data-theme="dark">',
        ],
        contrast: [
          { target: "文字と背景", ratio: 4.5 },
          { target: "入力欄の枠と背景", ratio: 3 },
          { target: "現場表示の黄の上の文字", ratio: 7 },
        ],
        check: AUDIT_CONTRAST,
      },
      ...groups,
      appColors,
      andon: {
        followsTheme: false,
        tokens: ANDON_COLORS.map((name) => ({ name, token: `--color-${name}`, value: value(`--color-${name}`), usage: usageOf(`--color-${name}`) })),
        rules: [
          "明暗の設定に従わない。いつ見ても同じ色が同じ意味になる",
          "6色は明るさと色みを組で離してある。1型、2型、3型の色覚の見え方でも、最も近い組の差が ΔE 9 以上。1色だけを変えない",
          `点滅は未対応の停止だけ。${blink.ms / 1000}秒周期（1秒に${blinkHz}回）。1秒に3回以上の点滅は発作を起こすおそれがあるため、速くしない`,
          "色の割り当てに統一規格はない。導入前に、現場の信号灯や既存のアンドンの割り当てと合わせる",
        ],
      },
      shadcnMapping: {
        rule: "shadcn add で取り込んだ部品がその場で動くための対応表。自作コードと取り込んだコードでは、業務UIの名前に置き換える。primary と border は同じ名前なので、そのまま使う",
        mapping: shadcnMapping,
      },
    },
    spacing: {
      rule: "近いものほど関係が深い。4 / 8 / 12 / 16 / 24 / 32 / 48px の7段階から選ぶ。0 と 1px は段階に数えない",
      steps: scale("spacing", "p").map(({ class: _, ...s }) => ({ ...s, step: !["0", "px"].includes(s.name) })),
      relations: [
        { relation: "アイコンと文字、項目名と入力欄", px: 4 },
        { relation: "部品どうし、セルの中", px: 8 },
        { relation: "項目どうし、ペインの内側", px: 16 },
        { relation: "領域の間、画面の外周", px: 24 },
        { relation: "話題の切れ目", px: 32 },
      ],
    },
    sizing: {
      rule: "余白には使わない。中身が変わっても寸法を変えない。エラー文、読み込みの印、完了の表示は、出る前から場所を取っておく",
      tokens: SIZES.flatMap(([prefix, utility]) => scale(prefix, utility)),
    },
    radius: { rule: "4段階だけ。内側の角丸は、外側の角丸から余白を引く", tokens: scale("radius", "rounded") },
    shadows: {
      rule: "影は1pxの輪郭を含む。枠線を別に引かない。線は、値や行を分ける所だけに引く",
      tokens: scale("shadow", "shadow").map((s) => ({ ...s, light: pick(s.value, "light"), dark: pick(s.value, "dark") })),
    },
    zIndex: { rule: "数字を直接書かず、名前で選ぶ", tokens: scale("z-index", "z").map((z) => ({ ...z, value: Number(z.value) })) },
    motion: {
      limit: { ms: MOTION_LIMIT, rule: `押した瞬間に反応し、${MOTION_LIMIT}ms以内に終わる。画面を開いただけでは何も動かない。例外は exception に理由があるものだけ` },
      default: { duration: value("--default-transition-duration"), easing: value("--default-transition-timing-function"), usage: usageOf("--default-transition-duration") },
      easings,
      durations,
      animations,
      meanings: [
        { meaning: "触れられる", example: "淡い面がポインタを追う、図の帯が伸びる" },
        { meaning: "ぴったり合った", example: "つまみが計画の線に、時刻の線が帯の端に吸い付く" },
        { meaning: "受け付けた", example: "ボタンが沈む、チェックが描かれる" },
        { meaning: "ここへ動いた", example: "選択の背景と並べ替えた行が滑る、元に戻した場所が光る、数値の変わった桁が動く" },
        { meaning: "終わった", example: "コピーや長押しのボタンが、結果の文言とチェックに変わる" },
      ],
      reducedMotion: {
        rule: "端末の「動きを減らす」設定では、動きを止めて結果だけを出す。読み込み中の回転は遅くする。長押しの進み具合は残す。アンドンは点滅せず、白枠と経過時間で示す",
        css: `@media (prefers-reduced-motion: reduce) {${rule(base, "@media (prefers-reduced-motion: reduce)").replace(/\n {4}/g, "\n  ").trimEnd()}\n}`,
      },
    },
    breakpoints: scale("breakpoint", "md").map(({ class: _, ...b }) => ({ ...b, variant: `${b.name}:` })),
    andon: {
      blink: { token: blink.token, periodMs: blink.ms, hz: blinkHz, after: "停止のまま未対応で、規定時間（初期値10分）を過ぎたとき" },
      states: [
        { kind: "stop", background: "andon-stop", text: "andon-light", word: "停止", action: "すぐ行く" },
        { kind: "call", background: "andon-call", text: "andon-dark", word: "呼出", action: "手が空き次第行く" },
        { kind: "setup", background: "andon-setup", text: "andon-light", word: "段取り", action: "行かなくてよい" },
        { kind: "run", background: "andon-run", text: "andon-light", word: "運転", action: "なし" },
        { kind: "off", background: "andon-off", text: "andon-light", word: "計画外", action: "なし" },
        { kind: "lost", background: "andon-base", text: "andon-light", word: "通信断", action: "通信を確認する。白の破線の枠で囲む" },
      ],
      screens: [
        { size: "43型", heightMeters: 0.54, nameMeters: 7, numberMeters: 15 },
        { size: "55型", heightMeters: 0.69, nameMeters: 9, numberMeters: 20 },
        { size: "65型", heightMeters: 0.81, nameMeters: 10, numberMeters: 23 },
        { size: "75型", heightMeters: 0.93, nameMeters: 12, numberMeters: 27 },
      ],
      note: "読める距離は下限。暗い場所、斜めから見る場所、保護めがねを使う場所では、掲示する前に実物で確かめる",
    },
    principles: PRINCIPLES,
  }
  if (left.size) throw new Error(`仕様に入れていないトークンがある。tokens/design-spec.mjs で分類する: ${[...left].join("、")}`)
  const unused = Object.keys(USAGE).filter((name) => !explained.has(name))
  if (unused.length) throw new Error(`使っていない説明がある。tokens/design-spec.mjs の USAGE から外す: ${unused.join("、")}`)
  return spec
}
