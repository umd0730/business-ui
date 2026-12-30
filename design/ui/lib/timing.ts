/** 動きの値を tokens.css から読む。Web Animations API は var() を受け取れない */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
export const ms = (name: string) => { const v = token(name); return parseFloat(v) * (v.endsWith("ms") ? 1 : 1000) }

const cache = new Map<string, { duration: number; easing: string }>()
/** 長さと加減速の組。値はアプリの中で変わらないので、1回だけ読む */
export function timing(duration: "--transition-duration-move" | "--default-transition-duration", easing: "--ease-move" | "--ease-roll" | "--default-transition-timing-function") {
  const key = duration + easing
  if (!cache.has(key)) cache.set(key, { duration: ms(duration), easing: token(easing) })
  return cache.get(key)!
}
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches
