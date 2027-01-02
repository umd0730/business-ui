// 操作の案を、動かして比べるHTMLを作る。1ファイルで完結し、外部のコード、画像、通信は使わない。
// 外部の公式の見本は、利用者が押したときだけ開くリンクにする
import { readFileSync } from "node:fs"

export const PREVIEW_MARK = "<!-- business-ui-preview -->"
/** 自分で作ったプレビューは、先頭の2行がこの形。印の文字列を含むだけの文書やコードは、上書きしない */
export const isPreview = (html) => new RegExp(`^<!doctype html>\\r?\\n${PREVIEW_MARK}\\r?\\n`).test(html)
const COMMAND = "npm run -s business-ui --"
const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
const sampleOf = () => new Map(JSON.parse(readFileSync(new URL("../catalog/samples.json", import.meta.url), "utf8")).links.map((l) => [l.id, l]))

export const VIDEO_GUIDE = "動きを見ないと選べないのにブラウザを使えないときは、開ける人がプレビューのHTMLを操作して画面を録画し、共有する。外部の見本の動画や画像は、保存や転載をしない"

/** ブラウザが使えない場面向けの説明。見本のリンクは任意 */
export function describeTopics(topics, { store, records, loose = [] } = {}) {
  const samples = sampleOf()
  const out = []
  for (const t of topics) {
    const saved = store?.choices[t.id]
    out.push(`${t.id}: ${t.title}${t.important ? "（重要な操作）" : ""}${saved ? `  いまの選択: ${saved.variant}` : ""}`, `  ${t.question}`)
    for (const v of t.variants) {
      out.push(`  - ${v.id}: ${v.label}${v.id === t.recommended ? "（おすすめ）" : ""}。${v.description}`, `      向く: ${v.bestFor} / 注意: ${v.caution}`, `      部品: ${v.components.join("、")}`)
      for (const id of v.samples) { const s = samples.get(id); if (s) out.push(`      見本（任意、開くと外部に接続する）: ${s.title} ${s.url}`) }
    }
  }
  for (const r of loose) {
    out.push(`${r.id}: ${r.name.ja}。${r.use}（手元の動く案はない）`)
    for (const s of records?.get(r.id)?.samples ?? []) out.push(`  見本（任意）: ${s.title} ${s.url}`)
    for (const url of r.docs ?? []) out.push(`  文書（任意）: ${url}`)
  }
  out.push(`選んだら: ${COMMAND} select <テーマ=案…> --by user`, VIDEO_GUIDE)
  return out.join("\n")
}

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--ink:#17202a;--sub:#526070;--line:#d3d9e0;--brand:#1c5fb8;--brand-ink:#fff;--soft:#e8f0fb;--danger:#b3261e;--ok:#146c43;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#11151a;--card:#1a2027;--ink:#e8edf2;--sub:#a3b0bf;--line:#333d48;--brand:#8ab8f5;--brand-ink:#0b1a2e;--soft:#22324a;--danger:#ffb4ab;--ok:#7fd8a6;color-scheme:dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 "Geist Variable","Geist","Noto Sans JP Variable","BIZ UDPGothic","Yu Gothic UI","Meiryo UI","Noto Sans CJK JP",sans-serif;padding-bottom:190px}
header,main{max-width:1180px;margin:0 auto;padding:16px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:18px;margin:28px 0 4px}h3{font-size:15px;margin:0}
p{margin:4px 0}.sub{color:var(--sub);font-size:13px}
[hidden]{display:none!important}
fieldset{border:0;padding:0;margin:0}
.motion{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}
.motion label{border:1px solid var(--line);border-radius:6px;padding:4px 10px;background:var(--card);cursor:pointer}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-top:8px}
.card{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:8px;min-width:0}
.card:has(.pick input:checked){border-color:var(--brand);box-shadow:0 0 0 1px var(--brand)}
.stage{position:relative;border:1px dashed var(--line);border-radius:6px;padding:10px;min-height:170px;overflow:hidden}
.pick{display:flex;gap:8px;align-items:center;font-weight:700;cursor:pointer;border-top:1px solid var(--line);padding-top:8px}
.tag{display:inline-block;background:var(--soft);border-radius:4px;padding:0 6px;font-size:12px;font-weight:400}
a{color:var(--brand)}
button,input,select{font:inherit;color:inherit}
button{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:6px 12px;min-height:36px;cursor:pointer}
button.primary{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}
button.danger{color:var(--danger);border-color:var(--danger)}
button:disabled{opacity:.6;cursor:default}
:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
input[type=text],input[type=number],select{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:6px 8px;min-height:36px;max-width:100%}
ul{list-style:none;margin:0;padding:0}
li.row{display:flex;gap:8px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line);padding:4px 0;background:var(--card)}
.line{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.status{min-height:24px;margin-top:6px;font-size:14px}.status.ok{color:var(--ok)}.status.ng{color:var(--danger)}
.toast{position:absolute;right:8px;bottom:8px;max-width:90%;background:var(--ink);color:var(--bg);border-radius:6px;padding:8px 12px;display:flex;gap:10px;align-items:center;animation:rise .25s ease-out}
.toast button{background:transparent;border-color:var(--bg);color:var(--bg);min-height:28px;padding:2px 8px}
.banner{margin:-10px -10px 8px;padding:8px 10px;background:var(--soft);display:flex;gap:10px;justify-content:space-between;align-items:center;animation:drop .25s ease-out}
.banner.ng{color:var(--danger);font-weight:700}
.hold{position:relative;overflow:hidden;touch-action:manipulation;user-select:none}
.hold .fill{position:absolute;inset:0;background:var(--danger);opacity:.25;transform-origin:left;transform:scaleX(0)}
.hold span{position:relative}
dialog{border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);max-width:min(90vw,360px)}
dialog[open]{animation:appear .2s ease-out}
dialog::backdrop{background:rgb(0 0 0/.45)}
.spin{display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:spin .8s linear infinite;vertical-align:-2px}
.digits{display:inline-block;min-width:4ch;text-align:center;font-size:22px;font-variant-numeric:tabular-nums;overflow:hidden}
.digits b{display:inline-block}
.digits b.up{animation:rise .18s ease-out}.digits b.down{animation:drop .18s ease-out}
.grip{cursor:grab;touch-action:none;min-width:36px}
li.dragging{opacity:.65;outline:2px solid var(--brand)}
.chips{display:flex;flex-wrap:wrap;gap:6px;border:1px solid var(--line);border-radius:6px;padding:6px}
.chip{background:var(--soft);border-radius:4px;padding:2px 4px 2px 8px;display:inline-flex;gap:4px;align-items:center;animation:appear .18s ease-out}
.chip button{min-height:24px;padding:0 6px;border:0;background:transparent}
.chips input{border:0;flex:1;min-width:8ch}
.done{text-decoration:line-through;color:var(--sub)}
.seg{position:relative;display:inline-grid;grid-auto-flow:column;grid-auto-columns:1fr;border:1px solid var(--line);border-radius:8px;padding:2px}
.seg i{position:absolute;top:2px;bottom:2px;left:2px;background:var(--soft);border-radius:6px;transition:transform .2s ease}
.seg label{position:relative;padding:6px 14px;text-align:center;cursor:pointer}
.seg input{position:absolute;opacity:0}
.seg label:has(:focus-visible){outline:2px solid var(--brand)}
.seg label:has(:checked){font-weight:700}
.skeleton{height:14px;border-radius:4px;background:var(--line);margin:10px 0;animation:pulse 1.1s ease-in-out infinite alternate}
progress{width:100%;height:12px;accent-color:var(--brand)}
.bar{position:fixed;left:0;right:0;bottom:0;background:var(--card);border-top:2px solid var(--brand);padding:10px 16px;max-height:45vh;overflow:auto}
.bar .inner{max-width:1180px;margin:0 auto}
pre{margin:6px 0;padding:8px;background:var(--bg);border:1px solid var(--line);border-radius:6px;white-space:pre-wrap;word-break:break-all;font-size:13px}
@keyframes rise{from{transform:translateY(8px);opacity:0}}
@keyframes drop{from{transform:translateY(-8px);opacity:0}}
@keyframes appear{from{transform:scale(.96);opacity:0}}
@keyframes fade{from{opacity:0}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{to{opacity:.35}}
/* 控えめ: 位置や大きさは動かさず、薄さだけで変化を伝える */
html[data-motion=reduced] .toast,html[data-motion=reduced] .banner,html[data-motion=reduced] dialog[open],html[data-motion=reduced] .chip,html[data-motion=reduced] .digits b{animation-name:fade}
html[data-motion=reduced] .seg i{transition:none}
html[data-motion=reduced] .spin,html[data-motion=reduced] .skeleton{animation:none}
/* 動きなし: 状態は、言葉と数で伝える */
html[data-motion=none] *{animation:none!important;transition:none!important}
`

// ここから下はブラウザで動く。関数の文字列としてHTMLに埋め込むので、外の変数を参照しない
function client() {
  const data = JSON.parse(document.getElementById("data").textContent)
  const root = document.documentElement
  const make = (tag, attributes = {}, ...children) => {
    const node = document.createElement(tag)
    for (const [key, value] of Object.entries(attributes)) {
      if (key.startsWith("on")) node.addEventListener(key.slice(2), value)
      else if (value !== false && value !== undefined) node.setAttribute(key, value === true ? "" : value)
    }
    node.append(...children.filter((c) => c !== null && c !== undefined))
    return node
  }
  const status = (stage) => { const node = make("p", { class: "status", role: "status" }); stage.append(node); return node }
  const say = (node, text, kind) => { node.textContent = text; node.className = `status ${kind ?? ""}` }
  const later = (box) => { let timer; return (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms) } }
  const motion = () => root.dataset.motion

  function toast(stage, text, action) {
    stage.querySelector(".toast")?.remove()
    const node = make("div", { class: "toast", role: "status" }, make("span", {}, text))
    if (action) node.append(make("button", { type: "button", onclick: () => { node.remove(); action.run() } }, action.label))
    stage.append(node)
    return node
  }

  function failureSwitch(stage) {
    const box = make("input", { type: "checkbox" })
    stage.append(make("label", { class: "line sub" }, box, "失敗した場合を試す"))
    return () => box.checked
  }

  /* 削除 */
  const records = () => ["図面 A-102", "図面 B-207"]
  function rows(stage, onDelete) {
    const list = make("ul")
    for (const name of records()) {
      const row = make("li", { class: "row" }, make("span", {}, name))
      row.append(make("button", { type: "button", class: "danger", "aria-label": `${name}を削除`, onclick: () => onDelete(row, name) }, "削除"))
      list.append(row)
    }
    stage.append(list)
    return list
  }

  function saving(stage, show) {
    const failing = failureSwitch(stage)
    let busy = false
    const button = make("button", { type: "button", class: "primary" }, "保存する")
    const run = () => {
      // 処理中の二重送信は受けない
      if (busy) return
      busy = true
      show({ state: "busy", button })
      setTimeout(() => { busy = false; show({ state: failing() ? "failed" : "done", button, retry: run }) }, 900)
    }
    button.addEventListener("click", run)
    return button
  }

  function reorderList(stage, controls) {
    const list = make("ul")
    const note = make("p", { class: "status", role: "status" })
    const announce = (row) => say(note, `${row.dataset.name} を ${[...list.children].indexOf(row) + 1}番目にした`)
    const move = (row, to) => {
      const items = [...list.children], from = items.indexOf(row)
      const next = Math.max(0, Math.min(items.length - 1, to))
      if (next === from) return
      list.insertBefore(row, next > from ? items[next].nextSibling : items[next])
      announce(row)
    }
    for (const name of ["佐藤", "鈴木", "高橋", "田中"]) {
      const row = make("li", { class: "row", "data-name": name })
      controls(row, name, list, move, announce)
      list.append(row)
    }
    stage.append(list, note)
  }

  function copy(stage, done) {
    const text = "LOT-2026-0412"
    const fallback = () => {
      const area = make("textarea", {}); area.value = text; stage.append(area); area.select()
      let ok = false
      try { ok = document.execCommand("copy") } catch { ok = false }
      area.remove()
      return ok
    }
    const run = async () => {
      let ok = false
      try { await navigator.clipboard.writeText(text); ok = true } catch { ok = fallback() }
      done(ok, text)
    }
    stage.append(make("p", {}, `ロット番号 ${text}`))
    return run
  }

  const demos = {
    "confirm-delete/undo"(stage) {
      rows(stage, (row, name) => {
        row.hidden = true
        toast(stage, `${name} を削除した`, { label: "元に戻す", run: () => { row.hidden = false } })
      })
    },
    "confirm-delete/dialog"(stage) {
      const title = make("p")
      let target
      const dialog = make("dialog", {}, title, make("p", { class: "sub" }, "削除すると戻せません"))
      const cancel = make("button", { type: "button", autofocus: true, onclick: () => dialog.close() }, "やめる")
      dialog.append(make("div", { class: "line" }, cancel, make("button", { type: "button", class: "danger", onclick: () => { target.remove(); dialog.close(); say(note, "削除した", "ok") } }, "削除する")))
      rows(stage, (row, name) => { target = row; title.textContent = `${name} を削除しますか`; dialog.showModal() })
      const note = status(stage)
      stage.append(dialog)
    },
    "confirm-delete/hold"(stage) {
      const fill = make("i", { class: "fill" }), label = make("span", {}, "長押しで削除")
      const button = make("button", { type: "button", class: "danger hold" }, fill, label)
      const note = make("p", { class: "status", role: "status" })
      const need = 1200
      let from = 0, frame = 0
      const stop = (text) => {
        if (!from) return
        cancelAnimationFrame(frame); from = 0; fill.style.transform = "scaleX(0)"; label.textContent = "長押しで削除"
        if (text) say(note, text)
      }
      const tick = (now) => {
        const rate = Math.min(1, (now - from) / need)
        if (motion() === "standard") fill.style.transform = `scaleX(${rate})`
        label.textContent = `押し続ける あと${((need * (1 - rate)) / 1000).toFixed(1)}秒`
        if (rate < 1) { frame = requestAnimationFrame(tick); return }
        stop(); button.disabled = true; label.textContent = "削除した"; say(note, "削除した", "ok")
      }
      const start = () => { if (from || button.disabled) return; from = performance.now(); say(note, ""); frame = requestAnimationFrame(tick) }
      button.addEventListener("pointerdown", (e) => { if (e.button === 0) start() })
      for (const type of ["pointerup", "pointerleave", "pointercancel", "blur"]) button.addEventListener(type, () => stop("途中で離したので中止した"))
      button.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); start() } if (e.key === "Escape") stop("中止した") })
      button.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") stop("途中で離したので中止した") })
      stage.append(make("p", {}, "図面 A-102"), button, note)
    },

    "save-status/button"(stage) {
      stage.append(saving(stage, ({ state, button }) => {
        button.disabled = state === "busy"
        button.replaceChildren(...(state === "busy" ? [make("span", { class: "spin", "aria-hidden": "true" }), " 保存中"] : [state === "failed" ? "失敗。もう一度保存する" : "保存した"]))
        say(note, state === "failed" ? "保存できなかった" : state === "done" ? "保存した" : "保存中", state === "failed" ? "ng" : "ok")
      }))
      const note = status(stage)
    },
    "save-status/toast"(stage) {
      stage.append(saving(stage, ({ state, button, retry }) => {
        button.disabled = state === "busy"
        if (state === "busy") toast(stage, "保存中")
        else if (state === "done") toast(stage, "保存した")
        else toast(stage, "保存できなかった", { label: "もう一度", run: retry })
      }))
    },
    "save-status/banner"(stage) {
      const slot = make("div")
      stage.append(slot)
      stage.append(saving(stage, ({ state, button, retry }) => {
        button.disabled = state === "busy"
        const node = make("div", { class: `banner ${state === "failed" ? "ng" : ""}`, role: state === "failed" ? "alert" : "status" }, make("span", {}, state === "busy" ? "保存中" : state === "done" ? "保存した" : "保存できていない"))
        if (state === "failed") node.append(make("button", { type: "button", onclick: retry }, "もう一度保存する"))
        slot.replaceChildren(node)
      }))
    },

    "quantity/number"(stage) {
      const input = make("input", { type: "text", inputmode: "numeric", value: "12", "aria-label": "数量" })
      const note = make("p", { class: "status", role: "status" })
      input.addEventListener("input", () => {
        const text = input.value.normalize("NFKC").replace(/,/g, "").trim()
        if (!text) return say(note, "数量を入れてください", "ng")
        const value = Number(text)
        if (!Number.isInteger(value) || value < 0 || value > 999) return say(note, "0〜999の整数で入れてください", "ng")
        say(note, `${value} 個`, "ok")
      })
      stage.append(make("label", { class: "line" }, "数量", input, "個"), note)
    },
    "quantity/stepper"(stage) {
      let value = 12, timer
      const digit = make("b", {}, String(value)), output = make("output", { class: "digits", "aria-live": "polite" }, digit)
      const step = (by) => {
        const next = Math.max(0, Math.min(999, value + by))
        if (next === value) return
        value = next; digit.textContent = String(value)
        digit.className = ""; void digit.offsetWidth; digit.className = by > 0 ? "up" : "down"
      }
      const end = () => clearTimeout(timer)
      const button = (by, label, text) => {
        const node = make("button", { type: "button", "aria-label": label }, text)
        const repeat = (delay) => { timer = setTimeout(() => { step(by); repeat(90) }, delay) }
        node.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; step(by); repeat(450) })
        for (const type of ["pointerup", "pointerleave", "pointercancel"]) node.addEventListener(type, end)
        // キーボードの操作は click で受ける（detail が 0）
        node.addEventListener("click", (e) => { if (e.detail === 0) step(by) })
        return node
      }
      stage.append(make("div", { class: "line" }, button(-1, "1つ減らす", "−"), output, button(1, "1つ増やす", "＋"), "個"), make("p", { class: "sub" }, "押し続けると続けて変わる"))
    },
    "quantity/slider"(stage) {
      const output = make("output", { class: "digits" }, "12")
      const input = make("input", { type: "range", min: "0", max: "50", value: "12", "aria-label": "数量" })
      input.addEventListener("input", () => { output.textContent = input.value })
      stage.append(make("div", { class: "line" }, input, output, "個"), make("p", { class: "sub" }, "0〜50"))
    },

    "reorder/drag"(stage) {
      reorderList(stage, (row, name, list, move, announce) => {
        const grip = make("button", { type: "button", class: "grip", "aria-label": `${name}を移動（上下の矢印キー）` }, "≡")
        grip.addEventListener("keydown", (e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return
          e.preventDefault(); move(row, [...list.children].indexOf(row) + (e.key === "ArrowUp" ? -1 : 1)); grip.focus()
        })
        grip.addEventListener("pointerdown", (e) => {
          if (e.button !== 0) return
          e.preventDefault()
          row.classList.add("dragging")
          const onMove = (event) => {
            const items = [...list.children]
            const at = items.findIndex((item) => { const box = item.getBoundingClientRect(); return event.clientY < box.bottom })
            move(row, at < 0 ? items.length - 1 : at)
          }
          const onUp = () => { row.classList.remove("dragging"); announce(row); removeEventListener("pointermove", onMove); removeEventListener("pointerup", onUp); removeEventListener("pointercancel", onUp) }
          addEventListener("pointermove", onMove); addEventListener("pointerup", onUp); addEventListener("pointercancel", onUp)
        })
        row.append(make("span", { class: "line" }, grip, name))
      })
    },
    "reorder/buttons"(stage) {
      reorderList(stage, (row, name, list, move) => {
        const button = (by, label, text) => make("button", { type: "button", "aria-label": `${name}を${label}`, onclick: (e) => { move(row, [...list.children].indexOf(row) + by); e.currentTarget.focus() } }, text)
        row.append(make("span", {}, name), make("span", { class: "line" }, button(-1, "上へ", "↑"), button(1, "下へ", "↓")))
      })
    },
    "reorder/position"(stage) {
      reorderList(stage, (row, name, list, move) => {
        const input = make("input", { type: "number", min: "1", max: "4", "aria-label": `${name}の移し先の順位`, placeholder: "順位" })
        input.style.width = "6em"
        input.addEventListener("change", () => { if (input.value) move(row, Number(input.value) - 1); input.value = "" })
        row.append(make("span", {}, name), input)
      })
    },

    "multi-value/chips"(stage) {
      const note = make("p", { class: "status", role: "status" })
      const input = make("input", { type: "text", "aria-label": "担当者を追加", placeholder: "名前を入れて Enter" })
      const box = make("div", { class: "chips" }, input)
      const names = () => [...box.querySelectorAll(".chip")].map((c) => c.dataset.name)
      const add = (name) => {
        const chip = make("span", { class: "chip", "data-name": name }, name)
        chip.append(make("button", { type: "button", "aria-label": `${name}を外す`, onclick: () => { chip.remove(); input.focus() } }, "×"))
        box.insertBefore(chip, input)
      }
      input.addEventListener("keydown", (e) => {
        // 日本語変換を確定する Enter では足さない
        if (e.isComposing || e.keyCode === 229) return
        if (e.key === "Enter") {
          e.preventDefault()
          const name = input.value.trim()
          if (!name) return
          if (names().includes(name)) return say(note, `${name} はもう入っている`, "ng")
          add(name); input.value = ""; say(note, "")
        } else if (e.key === "Backspace" && !input.value) box.querySelector(".chip:last-of-type")?.remove()
      })
      stage.append(box, note)
      add("佐藤")
    },
    "multi-value/checklist"(stage) {
      for (const name of ["佐藤", "鈴木", "高橋", "田中"]) {
        const check = make("input", { type: "checkbox" }), text = make("span", {}, name)
        check.addEventListener("change", () => { note.textContent = `${stage.querySelectorAll("input:checked").length}人を選んだ` })
        stage.append(make("label", { class: "line" }, check, text))
      }
      const note = status(stage)
    },
    "multi-value/rows"(stage) {
      const list = make("ul")
      const add = (value = "") => {
        const row = make("li", { class: "row" }, make("input", { type: "text", value, "aria-label": "担当者" }), make("input", { type: "text", "aria-label": "担当する工程", placeholder: "工程" }))
        row.append(make("button", { type: "button", "aria-label": "この行を消す", onclick: () => row.remove() }, "×"))
        for (const input of row.querySelectorAll("input")) input.style.width = "40%"
        list.append(row)
        return row
      }
      add("佐藤")
      stage.append(list, make("button", { type: "button", onclick: () => add().querySelector("input").focus() }, "行を足す"))
    },

    "choose-one/segmented"(stage, id) {
      const names = ["日勤", "夜勤", "全日"]
      const mark = make("i", { "aria-hidden": "true" }), group = make("div", { class: "seg", role: "radiogroup", "aria-label": "勤務帯" }, mark)
      mark.style.width = `calc((100% - 4px) / ${names.length})`
      names.forEach((name, i) => {
        const radio = make("input", { type: "radio", name: id, checked: i === 0 })
        radio.addEventListener("change", () => { mark.style.transform = `translateX(${i * 100}%)`; say(note, `${name} を表示`) })
        group.append(make("label", {}, radio, name))
      })
      stage.append(group)
      const note = status(stage)
      say(note, "日勤 を表示")
    },
    "choose-one/select"(stage) {
      const select = make("select", { "aria-label": "勤務帯" }, ...["日勤", "夜勤", "全日"].map((n) => make("option", {}, n)))
      select.addEventListener("change", () => say(note, `${select.value} を表示`))
      stage.append(make("label", { class: "line" }, "勤務帯", select))
      const note = status(stage)
      say(note, "日勤 を表示")
    },
    "choose-one/radio"(stage, id) {
      for (const [i, [name, text]] of [["日勤", "8時〜17時"], ["夜勤", "20時〜翌5時"], ["全日", "24時間の合計"]].entries()) {
        const radio = make("input", { type: "radio", name: id, checked: i === 0 })
        stage.append(make("label", { class: "line" }, radio, name, make("span", { class: "sub" }, text)))
      }
    },

    "copy-feedback/label"(stage) {
      const wait = later()
      const run = copy(stage, (ok) => { button.textContent = ok ? "コピーした" : "コピーできない"; say(note, ok ? "コピーした" : "コピーできなかった。番号を選んで写してください", ok ? "ok" : "ng"); wait(() => { button.textContent = "コピー" }, 1800) })
      const button = make("button", { type: "button", onclick: run }, "コピー")
      button.style.minWidth = "10em"
      stage.append(button)
      const note = status(stage)
    },
    "copy-feedback/icon"(stage) {
      const wait = later()
      const run = copy(stage, (ok) => { button.textContent = ok ? "✓" : "!"; button.setAttribute("aria-label", ok ? "コピーした" : "コピーできない"); say(note, ok ? "コピーした" : "コピーできなかった", ok ? "ok" : "ng"); wait(() => { button.textContent = "⧉"; button.setAttribute("aria-label", "ロット番号をコピー") }, 1800) })
      const button = make("button", { type: "button", "aria-label": "ロット番号をコピー", onclick: run }, "⧉")
      button.style.minWidth = "3em"
      stage.append(button)
      const note = status(stage)
    },
    "copy-feedback/toast"(stage) {
      const wait = later()
      const run = copy(stage, (ok, text) => { const node = toast(stage, ok ? `${text} をコピーした` : "コピーできなかった"); wait(() => node.remove(), 2500) })
      stage.append(make("button", { type: "button", onclick: run }, "コピー"))
    },

    "loading/skeleton"(stage) {
      const area = make("div", { "aria-live": "polite" })
      const load = () => {
        area.setAttribute("aria-busy", "true")
        area.replaceChildren(...[80, 60, 70].map((w) => { const bar = make("div", { class: "skeleton" }); bar.style.width = `${w}%`; return bar }), make("p", { class: "sub" }, "読み込み中"))
        setTimeout(() => { area.removeAttribute("aria-busy"); area.replaceChildren(...["圧入1 運転", "圧入2 停止", "検査1 運転"].map((t) => make("p", {}, t))) }, 1500)
      }
      stage.append(make("button", { type: "button", onclick: load }, "読み込む"), area)
      load()
    },
    "loading/spinner"(stage) {
      const note = make("p", { class: "status", role: "status" })
      const button = make("button", { type: "button", onclick: () => {
        button.disabled = true; note.replaceChildren(make("span", { class: "spin", "aria-hidden": "true" }), " 在庫を照会中")
        setTimeout(() => { button.disabled = false; say(note, "照会した: 在庫 128個", "ok") }, 1500)
      } }, "照会する")
      stage.append(button, note)
    },
    "loading/progress"(stage) {
      const bar = make("progress", { max: "20", value: "0", "aria-label": "取り込みの進み具合" })
      const note = make("p", { class: "status", role: "status" }, "0 / 20件")
      let timer
      const button = make("button", { type: "button", onclick: () => {
        button.disabled = true
        let done = 0
        timer = setInterval(() => {
          done += 1; bar.value = done; say(note, `${done} / 20件`)
          if (done === 20) { clearInterval(timer); button.disabled = false; say(note, "20件を取り込んだ", "ok") }
        }, 120)
      } }, "取り込む")
      stage.append(button, bar, note)
    },
  }

  for (const stage of document.querySelectorAll("[data-demo]")) demos[stage.dataset.demo]?.(stage, stage.dataset.demo)

  /* 選択と、保存する命令 */
  const output = document.getElementById("command"), summary = document.getElementById("summary")
  // 保存するのは、この画面で押した案だけ。開いたときに選んである保存済みの案は、押さなければ送らない
  const touched = new Set()
  // 動きは、利用者が切り替えたときだけ保存する。初めの表示（保存した標準や、端末の「動きを減らす」）は送らない
  let motionChosen = false
  const picked = () => Object.fromEntries(data.topics.flatMap((t) => {
    const radio = document.querySelector(`input[name="pick-${t.id}"]:checked`)
    return radio ? [[t.id, radio.value]] : []
  }))
  const refresh = () => {
    const now = picked(), entries = Object.entries(now)
    // 保存済みと違うものと、AIが選んだ案を利用者が押して認めるものを送る
    const changed = entries.filter(([topic, variant]) => {
      if (!touched.has(topic)) return false
      const saved = data.saved[topic]
      return !saved || saved.variant !== variant || saved.by === "ai" || (motionChosen && (saved.animation ?? data.animation) !== motion())
    })
    // 仮決めと、AIが選んだ案をそのまま認めるときは、置き換えの指定は要らない
    const replace = changed.some(([topic, variant]) => { const saved = data.saved[topic]; return saved && !saved.provisional && !(saved.by === "ai" && saved.variant === variant) }) ? " --replace" : ""
    summary.textContent = `${entries.length} / ${data.topics.length} 件を選んだ（保存するもの ${changed.length} 件）`
    output.textContent = changed.length
      ? `${data.command} select ${changed.map(([t, v]) => `${t}=${v}`).join(" ")} --by user${motionChosen ? ` --animation ${motion()}` : ""}${replace}`
      : entries.length ? "保存するものはない。案を変えるか、AIが選んだ案の「この案にする」を押すと、命令が出る" : "案を選ぶと、保存する命令がここに出る"
    document.getElementById("from").textContent = `${data.command} select --from business-ui-selection.json --by user${replace}`
    for (const id of ["copy-command", "download"]) document.getElementById(id).disabled = !changed.length
    return changed
  }
  const setMotion = (value) => {
    root.dataset.motion = value
    document.querySelector(`input[name="motion"][value="${value}"]`).checked = true
  }
  const prefersReduced = matchMedia("(prefers-reduced-motion: reduce)").matches
  setMotion(prefersReduced && data.animation === "standard" ? "reduced" : data.animation)
  // 選んである案や動きを押し直したときは change が出ないので、click も受ける
  for (const type of ["click", "change"]) {
    for (const radio of document.querySelectorAll('input[name="motion"]')) radio.addEventListener(type, () => { motionChosen = true; setMotion(radio.value); refresh() })
    for (const radio of document.querySelectorAll('input[name^="pick-"]')) radio.addEventListener(type, () => { touched.add(radio.name.slice(5)); refresh() })
  }
  document.getElementById("copy-command").addEventListener("click", async (e) => {
    const button = e.currentTarget
    try { await navigator.clipboard.writeText(output.textContent); button.textContent = "コピーした" }
    catch { getSelection().selectAllChildren(output); button.textContent = "命令を選んだので、写してください" }
    setTimeout(() => { button.textContent = "命令をコピー" }, 2000)
  })
  document.getElementById("download").addEventListener("click", () => {
    const changed = refresh()
    const content = { version: 1, selections: Object.fromEntries(changed.map(([t, v]) => [t, { variant: v, ...(motionChosen ? { animation: motion() } : {}) }])) }
    const link = make("a", { href: URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" })), download: "business-ui-selection.json" })
    link.click()
    URL.revokeObjectURL(link.href)
  })
  refresh()
}

export function renderPreview({ topics, records, loose = [], store }) {
  const samples = sampleOf()
  const link = (url, text) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(text)}</a>`
  const components = (ids) => ids.map((id) => { const r = records.get(id); return `<code>${escapeHtml(id)}</code>${r?.status === "reference" ? '<span class="tag">参考（承認が要る）</span>' : ""}` }).join(" ")
  const card = (t, v) => {
    const saved = store.choices[t.id]?.variant === v.id
    const links = v.samples.map((id) => samples.get(id)).filter(Boolean)
    return `<article class="card">
<h3>${escapeHtml(v.label)} ${v.id === t.recommended ? '<span class="tag">おすすめ</span>' : ""} ${saved ? '<span class="tag">保存済みの選択</span>' : ""}</h3>
<p>${escapeHtml(v.description)}</p>
<div class="stage" data-demo="${escapeHtml(`${t.id}/${v.id}`)}" aria-label="${escapeHtml(`${v.label}の見本`)}"></div>
<p class="sub">向く: ${escapeHtml(v.bestFor)}<br>注意: ${escapeHtml(v.caution)}<br>部品: ${components(v.components)}</p>
${links.length ? `<p class="sub">公式の見本（開くと外部に接続する）: ${links.map((l) => link(l.url, l.title)).join("、")}</p>` : ""}
<label class="pick"><input type="radio" autocomplete="off" name="pick-${escapeHtml(t.id)}" value="${escapeHtml(v.id)}"${saved ? " checked" : ""}>この案にする</label>
</article>`
  }
  const section = (t) => `<section aria-labelledby="h-${escapeHtml(t.id)}">
<h2 id="h-${escapeHtml(t.id)}">${escapeHtml(t.title)}</h2>
<p class="sub">${escapeHtml(t.question)}</p>
<fieldset><legend class="sub">テーマ ${escapeHtml(t.id)}</legend><div class="cards">${t.variants.map((v) => card(t, v)).join("\n")}</div></fieldset>
</section>`
  const looseItem = (r) => `<li><b>${escapeHtml(r.name.ja)}</b> <code>${escapeHtml(r.id)}</code>: ${escapeHtml(r.use)} ${[...(r.samples ?? []).map((s) => link(s.url, s.title)), ...(r.docs ?? []).filter((d) => d.startsWith("https://")).map((d) => link(d, "公式の文書"))].join(" ")}</li>`
  const saved = Object.fromEntries(Object.entries(store.choices).map(([k, v]) => [k, { variant: v.variant, animation: v.animation, by: v.by, provisional: v.provisional }]))
  const data = JSON.stringify({ command: COMMAND, animation: store.animation, saved, topics: topics.map((t) => ({ id: t.id })) }).replace(/</g, "\\u003c")
  return `<!doctype html>
${PREVIEW_MARK}
<html lang="ja" data-motion="${escapeHtml(store.animation)}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>操作の案を比べる</title>
<link rel="icon" href="data:,">
<style>${CSS}</style>
</head>
<body>
<header>
<h1>操作の案を比べる</h1>
<p class="sub">それぞれ操作して比べ、使う案を選ぶ。データは架空で、どこにも送らない</p>
<fieldset class="motion"><legend class="sub">動き</legend>
<label><input type="radio" name="motion" value="standard"> 通常</label>
<label><input type="radio" name="motion" value="reduced"> 控えめ</label>
<label><input type="radio" name="motion" value="none"> なし</label>
<span class="sub">切り替えた動きは、この画面で押した案にだけ保存する</span>
</fieldset>
</header>
<main>
${topics.map(section).join("\n")}
${loose.length ? `<section><h2>手元に動く案がない部品</h2><ul>${loose.map(looseItem).join("")}</ul></section>` : ""}
</main>
<div class="bar" role="region" aria-label="選んだ案"><div class="inner">
<p id="summary" role="status"></p>
<pre id="command"></pre>
<div class="line"><button type="button" class="primary" id="copy-command">命令をコピー</button><button type="button" id="download">選択をJSONで書き出す</button><span class="sub">命令はプロジェクトのフォルダで実行する。書き出したJSONは <code id="from"></code> で読む</span></div>
</div></div>
<script type="application/json" id="data">${data}</script>
<script>(${client.toString()})()</script>
</body>
</html>
`
}
