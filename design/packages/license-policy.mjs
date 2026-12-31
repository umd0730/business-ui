// 許可するライセンスと、SPDX の式の読み方。通信もファイルの読み書きもしない
export const ALLOWED = ["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0"]
export const FONT_ONLY = ["OFL-1.1"]

export const isFont = (name) => /^@fontsource(-variable)?\/[a-z0-9-]+$/.test(name ?? "")

/**
 * SPDX の式を、選び方の一覧にする。1つの選び方は、同時に従うライセンスの集まり。
 * "A OR B" は2通り、"A AND B" は1通り。読めない式は null（"MIT + Commons Clause"、"SEE LICENSE IN …" など）。
 * WITH の例外と、末尾の "+"（以降の版）は、条件が変わるので読まない
 */
export function choices(expression) {
  if (typeof expression !== "string") return null
  const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? []
  let at = 0
  const id = (t) => /^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(t ?? "") && !["AND", "OR", "WITH"].includes(t)
  const atom = () => {
    const token = tokens[at++]
    if (token === "(") {
      const inner = or()
      return inner && tokens[at++] === ")" ? inner : null
    }
    return id(token) ? [[token]] : null
  }
  const and = () => {
    let left = atom()
    while (left && tokens[at] === "AND") {
      at++
      const right = atom()
      left = right && left.flatMap((a) => right.map((b) => [...new Set([...a, ...b])]))
    }
    return left
  }
  const or = () => {
    let left = and()
    while (left && tokens[at] === "OR") {
      at++
      const right = and()
      left = right && [...left, ...right]
    }
    return left
  }
  const found = or()
  return found && at === tokens.length ? found : null
}

/**
 * 従うライセンスを選ぶ。許可できる選び方がなければ null。
 * "OR" は許可できる側を選び、"AND" は全部が許可できるときだけ通す。name はフォントの判定に使う
 */
export function elect(expression, name) {
  const allowed = isFont(name) ? [...ALLOWED, ...FONT_ONLY] : ALLOWED
  const rank = (set) => Math.max(...set.map((l) => allowed.indexOf(l)))
  const usable = (choices(expression) ?? []).filter((set) => set.every((l) => allowed.includes(l)))
  return usable.sort((a, b) => rank(a) - rank(b) || a.length - b.length)[0] ?? null
}

/** 許可できない理由。許可できれば null */
export function refusal(expression, name) {
  if (elect(expression, name)) return null
  if (typeof expression !== "string" || !expression) return "ライセンスが分からない"
  if (!choices(expression)) return `読めないライセンスの指定（${expression}）`
  if (expression.includes("OFL-1.1") && !isFont(name)) return `OFL-1.1 はフォントだけ（${expression}）`
  return `許可していないライセンス（${expression}）`
}
