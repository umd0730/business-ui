// @yumd/business-ui-tokens の色名を使ったトークンCSSの、コントラスト比と色の近さを調べる

const parse = (s) => s.match(/oklch\(([\d.]+) ([\d.]+) ([\d.]+)/).slice(1).map(Number)
/** 色の名前と値の組。ほかの色を指すものは、指す先の名前を入れる */
const colorsIn = (text) => Object.fromEntries([...text.matchAll(/--color-([\w-]+): (?:light-dark\((oklch\([^)]*\)), (oklch\([^)]*\))\)|var\(--color-([\w-]+)\))/g)].map(([, name, light, dark, to]) => [name, to ?? { ライト: parse(light), ダーク: parse(dark) }]))
const planes = ["bg", "surface", "raised", "hover", "selected"]
const pairs = [
  ...["text", "text-muted", "brand", "danger", "warning"].flatMap((f) => planes.map((b) => [f, b, 4.5])),
  ["danger", "danger-subtle", 4.5], ["text", "danger-subtle", 4.5],
  ["on-primary", "primary", 4.5], ["on-primary", "primary-hover", 4.5], ["on-primary", "primary-active", 4.5], ["on-check", "check", 4.5],
  ...planes.map((b) => ["border-control", b, 3]), ["brand", "range", 4.5], ["danger", "range", 3], ["border-control", "range", 3],
  ...["stop", "stop-dim", "run", "setup", "off"].map((b) => ["andon-light", `andon-${b}`, 4.5]),
  ["andon-dark", "andon-call", 7],
  ...["run", "setup", "off"].map((b) => ["text", `state-${b}`, 4.5]), ["on-stop", "state-stop", 4.5], ["on-call", "state-call", 4.5],
]
/** 2色の見た目の近さ。0が同じ色 */
const distance = (a, b) => { const lab = ([L, C, h]) => [L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180)], y = lab(b); return Math.hypot(...lab(a).map((v, i) => v - y[i])) }

export function checkContrast(css, { fail, log = console.log, file = "tokens.css" }) {
  const colors = {}, themes = { blue: {} }
  Object.assign(colors, colorsIn(css.split("\n[data-color")[0]))
  // アプリの色。data-color の組ごとに、上の初期値を置き換えて調べる
  for (const [, id, body] of css.matchAll(/\[data-color="(\w+)"\] \{([^}]*)\}/g)) themes[id] = colorsIn(body)
  const palette = (own) => { const all = { ...colors, ...own }, find = (v) => (typeof v === "string" ? find(all[v]) : v); return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, find(v)])) }

  function luminance([L, C, h], name) {
    const r = (h * Math.PI) / 180, a = C * Math.cos(r), b = C * Math.sin(r)
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
    if (rgb.some((v) => v < -0.002 || v > 1.002)) fail(file, `${name} がsRGBの範囲外`)
    const [R, G, B] = rgb.map((v) => Math.min(1, Math.max(0, v)))
    return 0.2126 * R + 0.7152 * G + 0.0722 * B
  }
  // 現場表示の色は明暗で変えない
  for (const [, name, v] of css.matchAll(/--color-(andon-[\w-]+): (oklch\([^)]*\))/g)) colors[name] = { ライト: parse(v), ダーク: parse(v) }
  // 足りない色があると比べられないので、適合にしない
  const needed = [...new Set([...pairs.flatMap(([f, b]) => [f, b]), "state-run", "state-setup", "state-call", "primary", "check"])]
  const missing = needed.filter((n) => !(n in colors))
  if (missing.length) { fail(file, `調べる色がない: ${missing.join("、")}`); return }

  for (const [id, own] of Object.entries(themes)) for (const mode of ["ライト", "ダーク"]) {
    const now = palette(own)
    let min = [Infinity]
    for (const s of ["danger", "warning"]) if (distance(now.brand[mode], now[s][mode]) < 0.13) fail(file, `${id} ${mode} アプリの色が ${s} に近い`)
    // 淡い塗りは、時間軸の帯とも見分けられるようにする
    for (const s of ["state-run", "state-setup", "state-call"]) if (distance(now.primary[mode], now[s][mode]) < 0.055) fail(file, `${id} ${mode} 主ボタンの色が ${s} に近い`)
    // 塗りが背景に溶ける色は、枠で縁を見せる
    const edge = (n) => { const [x, y] = [n, "surface"].map((k) => luminance(now[k][mode], k)).sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
    for (const n of ["primary", "check"]) if (Math.max(edge(n), now[`${n}-border`] ? edge(`${n}-border`) : 0) < 3) fail(file, `${id} ${mode} ${n} の縁が背景と見分けにくい`)
    // 緑は運転中と正常範囲の色。明るさが違っても同じ意味に見えるので、色相で比べる
    if (Math.abs(now.brand[mode][2] - now.range[mode][2]) < 60) fail(file, `${id} ${mode} アプリの色が緑の状態に近い`)
    for (const [f, b, need] of pairs) {
      const [x, y] = [f, b].map((n) => luminance(now[n][mode], n)).sort((p, q) => q - p)
      const ratio = (x + 0.05) / (y + 0.05)
      if (ratio < need) fail(file, `${id} ${mode} ${f} / ${b} = ${ratio.toFixed(2)}（必要 ${need}）`)
      if (need === 4.5 && ratio < min[0]) min = [ratio, f, b]
    }
    log(`コントラスト ${id} ${mode}: 文字の最小値 ${min[0].toFixed(2)}（${min[1]} / ${min[2]}）`)
  }
}
