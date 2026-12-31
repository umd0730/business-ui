// プレビューのHTMLを、ブラウザで実際に操作して確かめる。8テーマ24案の動き、動きの切り替え、選択の書き出し、外部への通信がないこと
// 使い方: node design/packages/preview-check.mjs <preview.html> [スクリーンショットのフォルダ]
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { launch } from "./audit/src/launch.mjs"
import { run } from "./init/bin/business-ui.mjs"

/** 案ごとの操作と、期待する結果 */
function demos(page) {
  const at = (key) => page.locator(`[data-demo="${key}"]`)
  const click = (key, name) => at(key).getByRole("button", { name, exact: true }).click()
  const has = (key, text, timeout = 4000) => at(key).getByText(text, { exact: false }).first().waitFor({ timeout })
  const names = (key) => at(key).locator("li").evaluateAll((rows) => rows.map((r) => r.dataset.name))
  const hold = async (key, ms) => {
    const button = at(key).locator("button.hold")
    await button.scrollIntoViewIfNeeded()
    const box = await button.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up()
  }
  return {
    async "confirm-delete/undo"(k) {
      await click(k, "図面 A-102を削除")
      assert.equal(await at(k).getByRole("button", { name: "図面 A-102を削除" }).count(), 0)
      await click(k, "元に戻す")
      await at(k).getByRole("button", { name: "図面 A-102を削除" }).waitFor()
    },
    async "confirm-delete/dialog"(k) {
      await click(k, "図面 A-102を削除")
      await has(k, "図面 A-102 を削除しますか")
      await page.keyboard.press("Escape")
      assert.equal(await at(k).locator("li").count(), 2, "Escで中止できる")
      await click(k, "図面 A-102を削除")
      await click(k, "削除する")
      assert.equal(await at(k).locator("li").count(), 1)
    },
    async "confirm-delete/hold"(k) {
      await hold(k, 300)
      await has(k, "途中で離したので中止した")
      // キーボードでも、押し続けて確定する
      const button = at(k).locator("button.hold")
      await button.focus()
      await page.keyboard.down("Space"); await page.waitForTimeout(1500); await page.keyboard.up("Space")
      await has(k, "削除した")
      assert.ok(await button.isDisabled())
    },
    async "save-status/button"(k) {
      await at(k).getByLabel("失敗した場合を試す").check()
      await click(k, "保存する")
      await has(k, "保存できなかった")
      await at(k).getByLabel("失敗した場合を試す").uncheck()
      await click(k, "失敗。もう一度保存する")
      await at(k).getByRole("button", { name: "保存した" }).waitFor()
    },
    async "save-status/toast"(k) {
      await at(k).getByLabel("失敗した場合を試す").check()
      await click(k, "保存する")
      await has(k, "保存できなかった")
      await at(k).getByLabel("失敗した場合を試す").uncheck()
      await click(k, "もう一度")
      await at(k).locator(".toast").getByText("保存した").waitFor()
    },
    async "save-status/banner"(k) {
      await at(k).getByLabel("失敗した場合を試す").check()
      await click(k, "保存する")
      await has(k, "保存できていない")
      await at(k).getByLabel("失敗した場合を試す").uncheck()
      await click(k, "もう一度保存する")
      await at(k).locator(".banner").getByText("保存した").waitFor()
    },
    async "quantity/number"(k) {
      const input = at(k).getByLabel("数量")
      await input.fill("１，２")
      await has(k, "12 個")
      await input.fill("abc")
      await has(k, "0〜999の整数で入れてください")
    },
    async "quantity/stepper"(k) {
      await click(k, "1つ増やす")
      assert.equal(await at(k).locator("output").textContent(), "13")
      await at(k).getByRole("button", { name: "1つ減らす" }).focus()
      await page.keyboard.press("Enter")
      assert.equal(await at(k).locator("output").textContent(), "12", "キーボードでも1回で1つだけ変わる")
    },
    async "quantity/slider"(k) {
      await at(k).getByLabel("数量").focus()
      await page.keyboard.press("ArrowRight")
      assert.equal(await at(k).locator("output").textContent(), "13")
    },
    async "reorder/drag"(k) {
      await at(k).getByRole("button", { name: "佐藤を移動（上下の矢印キー）" }).focus()
      await page.keyboard.press("ArrowDown")
      assert.deepEqual(await names(k), ["鈴木", "佐藤", "高橋", "田中"])
      const grip = at(k).getByRole("button", { name: "田中を移動（上下の矢印キー）" })
      await grip.scrollIntoViewIfNeeded()
      const from = await grip.boundingBox(), to = await at(k).locator("li").first().boundingBox()
      await page.mouse.move(from.x + 5, from.y + 5); await page.mouse.down()
      await page.mouse.move(from.x + 5, to.y + 4, { steps: 8 }); await page.mouse.up()
      assert.equal((await names(k))[0], "田中", "ドラッグで先頭へ移せる")
    },
    async "reorder/buttons"(k) {
      await click(k, "佐藤を下へ")
      assert.deepEqual(await names(k), ["鈴木", "佐藤", "高橋", "田中"])
    },
    async "reorder/position"(k) {
      const input = at(k).getByLabel("田中の移し先の順位")
      await input.fill("1"); await input.press("Enter")
      assert.equal((await names(k))[0], "田中")
    },
    async "multi-value/chips"(k) {
      const input = at(k).getByLabel("担当者を追加")
      await input.fill("鈴木"); await input.press("Enter")
      assert.equal(await at(k).locator(".chip").count(), 2)
      await input.fill("鈴木"); await input.press("Enter")
      await has(k, "鈴木 はもう入っている")
      await click(k, "鈴木を外す")
      assert.equal(await at(k).locator(".chip").count(), 1)
    },
    async "multi-value/checklist"(k) {
      await at(k).getByLabel("佐藤").check()
      await at(k).getByLabel("高橋").check()
      await has(k, "2人を選んだ")
    },
    async "multi-value/rows"(k) {
      await click(k, "行を足す")
      assert.equal(await at(k).locator("li").count(), 2)
      await at(k).getByRole("button", { name: "この行を消す" }).last().click()
      assert.equal(await at(k).locator("li").count(), 1)
    },
    async "choose-one/segmented"(k) {
      await at(k).getByText("夜勤", { exact: true }).click()
      await has(k, "夜勤 を表示")
      await page.keyboard.press("ArrowRight")
      await has(k, "全日 を表示")
    },
    async "choose-one/select"(k) {
      await at(k).getByLabel("勤務帯").selectOption("夜勤")
      await has(k, "夜勤 を表示")
    },
    async "choose-one/radio"(k) {
      await at(k).getByRole("radio", { name: /夜勤/ }).check()
      assert.ok(await at(k).getByRole("radio", { name: /夜勤/ }).isChecked())
    },
    async "copy-feedback/label"(k) {
      await click(k, "コピー")
      await at(k).getByRole("button", { name: "コピーした" }).waitFor()
    },
    async "copy-feedback/icon"(k) {
      await click(k, "ロット番号をコピー")
      await at(k).getByRole("button", { name: "コピーした" }).waitFor()
    },
    async "copy-feedback/toast"(k) {
      await click(k, "コピー")
      await has(k, "LOT-2026-0412 をコピーした")
    },
    async "loading/skeleton"(k) {
      await has(k, "圧入1 運転")
      await click(k, "読み込む")
      assert.equal(await at(k).locator(".skeleton").count(), 3)
      await has(k, "圧入1 運転")
    },
    async "loading/spinner"(k) {
      await click(k, "照会する")
      assert.ok(await at(k).getByRole("button", { name: "照会する" }).isDisabled())
      await has(k, "在庫 128個")
    },
    async "loading/progress"(k) {
      await click(k, "取り込む")
      await has(k, "20件を取り込んだ", 8000)
    },
  }
}

/**
 * file のプレビューを操作する。テーマを絞ったプレビューは、載っている案だけを調べる。
 * 返すのは、調べた案、画面の命令、書き出したJSON
 */
export async function checkPreview(file, { shots } = {}) {
  const url = pathToFileURL(resolve(file)).href
  const browser = await launch()
  const requests = [], errors = []
  const open = async (options) => {
    const context = await browser.newContext({ acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"], ...options })
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    page.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) requests.push(r.url()) })
    page.on("pageerror", (e) => errors.push(e.message))
    page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.text()) })
    await page.goto(url)
    return page
  }
  try {
    const page = await open({ viewport: { width: 1280, height: 900 } })
    const keys = await page.locator("[data-demo]").evaluateAll((all) => all.map((e) => e.dataset.demo))
    const actions = demos(page)
    assert.ok(keys.length, "案がない")
    for (const key of keys) {
      assert.ok(actions[key], `${key}: 確かめる操作がない`)
      try { await actions[key](key) } catch (e) { throw new Error(`${key}: ${e.message}`) }
    }
    if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: join(shots, "preview-operated.png"), fullPage: true }) }

    // 動きの切り替え。控えめは薄さの変化だけ、なしは動かさない
    const animation = () => page.evaluate(() => {
      const node = document.body.appendChild(Object.assign(document.createElement("div"), { className: "toast" }))
      const name = getComputedStyle(node).animationName
      node.remove()
      return name
    })
    for (const [label, value, expected] of [["通常", "standard", "rise"], ["控えめ", "reduced", "fade"], ["なし", "none", "none"]]) {
      await page.getByRole("radio", { name: label, exact: true }).check()
      assert.equal(await page.locator("html").getAttribute("data-motion"), value)
      assert.equal(await animation(), expected, label)
    }
    await page.getByRole("radio", { name: "控えめ", exact: true }).check()

    // テーマごとに1案を選び、命令とJSONを作る
    const topics = [...new Set(keys.map((k) => k.split("/")[0]))]
    for (const topic of topics) await page.locator(`input[name="pick-${topic}"]`).last().check()
    const command = await page.locator("#command").textContent()
    for (const topic of topics) assert.match(command, new RegExp(` ${topic}=[a-z-]+`))
    assert.match(command, /^npm run -s business-ui -- select .* --by user --animation reduced( --replace)?$/)
    await page.getByRole("button", { name: "命令をコピー" }).click()
    await page.getByRole("button", { name: "コピーした", exact: true }).last().waitFor()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), command)
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "選択をJSONで書き出す" }).click()])
    const selection = JSON.parse(readFileSync(await download.path(), "utf8"))
    assert.deepEqual(Object.keys(selection.selections), topics)

    // 端末が「動きを減らす」なら、控えめで開く
    const calm = await open({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" })
    assert.notEqual(await calm.locator("html").getAttribute("data-motion"), "standard")

    // 狭い画面と暗い配色。横にはみ出さず、下の欄が画面をふさがない
    const narrow = await open({ viewport: { width: 375, height: 700 }, colorScheme: "dark", hasTouch: true })
    for (const topic of topics) await narrow.locator(`input[name="pick-${topic}"]`).first().check()
    assert.ok(await narrow.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "375pxで横にはみ出す")
    const bar = await narrow.locator(".bar").boundingBox()
    assert.ok(bar.height <= 700 * 0.46, `下の欄が高い: ${bar.height}px`)
    if (shots) await narrow.screenshot({ path: join(shots, "preview-narrow.png") })

    assert.deepEqual(requests, [], "外部への通信がある")
    assert.deepEqual(errors, [], "ブラウザの誤りがある")
    return { demos: keys, command, selection }
  } finally {
    await browser.close()
  }
}

/**
 * 保存済みの選択を、プレビューを開いただけや、ほかの案を選んだだけで変えないことを確かめる。
 * dir は空のフォルダ、cli は dir で business-ui の命令を実行して出力を返す関数。画面に出た命令を、そのまま実行する
 */
export async function checkSaved({ dir, cli }) {
  const browser = await launch()
  const stored = () => JSON.parse(readFileSync(join(dir, "business-ui.choices.json"), "utf8")).choices
  const open = async (options = {}) => {
    await cli("preview")
    const page = await browser.newPage({ acceptDownloads: true, ...options })
    page.setDefaultTimeout(8000)
    await page.goto(pathToFileURL(join(dir, "business-ui-preview.html")).href)
    return page
  }
  const pick = (page, topic, variant) => page.locator(`input[name="pick-${topic}"][value="${variant}"]`).click()
  const motion = (page, label) => page.getByRole("radio", { name: label, exact: true }).click()
  const command = (page) => page.locator("#command").textContent()
  const nothing = async (page, label) => {
    assert.match(await page.locator("#summary").textContent(), /保存するもの 0 件/, label)
    assert.doesNotMatch(await command(page), /select/, label)
    assert.ok(await page.locator("#download").isDisabled(), label)
  }
  const execute = async (text) => cli(...text.replace("npm run -s business-ui -- ", "").split(" "))
  const download = async (page) => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#download").click()])
    const content = readFileSync(await file.path(), "utf8")
    writeFileSync(join(dir, "selection.json"), content)
    return JSON.parse(content)
  }
  try {
    await cli("select", "confirm-delete=undo", "--by", "user", "--animation", "reduced", "--screen", "shipping")
    await cli("select", "copy-feedback=icon", "--by", "ai", "--reason", "narrow")
    const before = stored()

    for (const reducedMotion of ["no-preference", "reduce"]) {
      const page = await open({ reducedMotion })
      await nothing(page, `開いただけ（${reducedMotion}）`)
      await pick(page, "quantity", "stepper")
      assert.equal(await command(page), "npm run -s business-ui -- select quantity=stepper --by user", reducedMotion)
      assert.deepEqual((await download(page)).selections, { quantity: { variant: "stepper" } })
      await page.close()
    }
    // 画面の案内どおりの命令で、JSON を取り込める
    let page = await open()
    await pick(page, "reorder", "buttons")
    await download(page)
    assert.equal(await page.locator("#from").textContent(), "npm run -s business-ui -- select --from business-ui-selection.json --by user")
    await cli("select", "--from", "selection.json", "--by", "user")
    assert.deepEqual([stored()["confirm-delete"], stored()["copy-feedback"]], [before["confirm-delete"], before["copy-feedback"]])
    assert.equal(stored().reorder.animation, undefined)

    // 動きを切り替えただけでは、何も変えない。同じ案を押し直すと、その案だけに動きを保存する
    page = await open()
    await motion(page, "なし")
    await nothing(page, "動きの切り替えだけ")
    await pick(page, "confirm-delete", "undo")
    assert.equal(await command(page), "npm run -s business-ui -- select confirm-delete=undo --by user --animation none --replace")

    // 案を変えても、切り替えていない動きと、画面の名前は残る
    page = await open()
    await pick(page, "confirm-delete", "dialog")
    assert.equal(await command(page), "npm run -s business-ui -- select confirm-delete=dialog --by user --replace")
    await execute(await command(page))
    assert.deepEqual([stored()["confirm-delete"].variant, stored()["confirm-delete"].animation, stored()["confirm-delete"].screen], ["dialog", "reduced", "shipping"])

    // AIが選んだ案は、押すと利用者の確認になる
    page = await open()
    await pick(page, "copy-feedback", "icon")
    assert.equal(await command(page), "npm run -s business-ui -- select copy-feedback=icon --by user")
    await execute(await command(page))
    assert.equal(stored()["copy-feedback"].by, "user")
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, shots] = process.argv.slice(2)
  if (!file) { console.error("使い方: node design/packages/preview-check.mjs <preview.html> [スクリーンショットのフォルダ]  または  --saved（保存済みの選択を守ることを確かめる）"); process.exit(2) }
  if (file === "--saved") {
    const dir = mkdtempSync(join(tmpdir(), "bui-saved-"))
    try { await checkSaved({ dir, cli: (...args) => run(args, { cwd: dir }) }) } finally { rmSync(dir, { recursive: true, force: true }) }
    console.log("保存済みの選択を守ることを確かめた")
    process.exit(0)
  }
  const { demos: checked, command } = await checkPreview(file, { shots })
  console.log(`${checked.length}案を操作して確かめた。外部への通信なし、ブラウザの誤りなし\n${command}`)
}
