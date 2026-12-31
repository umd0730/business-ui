// 部品検索の速さを、変更前（baseline.tgz）と今のソースで、同じ機械、同じ実行の中で交互に測る。
// 使い方: node design/bench/search-bench.mjs [--out <file.json>] [--runs 30]
// コールド: node を起動して1回検索する全体の時間。初回: 同じプロセスで import した後の最初の1回。
// ウォーム（同じ5問の繰り返し）: 言葉の解析を覚えた後の1回分。ウォーム（未見の問い）: そのプロセスで初めて見る問いの1回分。
// 一括: 20件の問いをまとめて終える時間。
import { execFileSync, spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { cpus, tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

export const QUERIES = ["担当者を並べ替える", "稼働率", "異常履歴", "おしゃれなダッシュボード", "ガラス"]
export const BATCH = [
  ...QUERIES,
  "保存に失敗したら再送", "日付の期間を選ぶ", "設備アンドン", "数値が変わる動き", "確認ダイアログ",
  "CSVの取り込み", "担当者を選ぶ", "読み込み中の表示", "右クリックのメニュー", "高級感のあるボタン",
  "動きのあるUI", "紙吹雪", "Excel 表", "図面の拡大", "コピーのボタン",
]

/** 繰り返しの5問と重ならない60問。解析を覚えていない状態を測る */
export const UNSEEN = ["出荷", "返品", "検査", "在庫", "図面", "担当", "工程", "設備", "品番", "納期", "受注", "発注"]
  .flatMap((noun) => ["の一覧を絞り込む", "の状態を知らせる", "をまとめて登録する", "の推移を見る", "を削除する前に確かめる"].map((action) => `${noun}${action}`))

const here = dirname(fileURLToPath(import.meta.url))
const current = resolve(here, "../packages/init")

export function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b)
  // p95 は、順位が 95% 以上になる最初の値（nearest-rank）
  const at = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))]
  const median = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
  const round = (v) => Math.round(v * 100) / 100
  return { n: sorted.length, median: round(median), p95: round(at(0.95)), min: round(sorted[0]), max: round(sorted.at(-1)) }
}

const ms = (from) => Number(process.hrtime.bigint() - from) / 1e6

/** 子プロセスの中で測る。引数は、パッケージの場所、測る内容、追加の指定 */
async function worker(pkg, mode, extra) {
  const options = JSON.parse(extra)
  const start = process.hrtime.bigint()
  const api = await import(pathToFileURL(join(pkg, "bin/business-ui.mjs")))
  const imported = ms(start)
  const flags = options.effects ? ["--effects"] : []
  const once = (q) => api.run(["search", q, "--json", ...flags])
  if (mode === "first") {
    const from = process.hrtime.bigint()
    once(options.query)
    return { imported, first: ms(from) }
  }
  if (mode === "warm") {
    // 読み込みは1回。以後は、業務と参考の検索だけを繰り返す
    const searcher = api.createSearcher?.({ cwd: process.cwd() })
    let single
    if (searcher) single = (q) => searcher.search({ query: q, effects: options.effects })
    else {
      const { records, externals } = api.load({ cwd: process.cwd() })
      single = (q) => { api.search(records, q); api.searchExternal(externals, records, q) }
    }
    for (const q of QUERIES) single(q)
    // 同じ問いを繰り返す前に、1回ずつしか聞かない問いを測る
    const unseen = []
    for (const q of UNSEEN) { const from = process.hrtime.bigint(); single(q); unseen.push(ms(from)) }
    const api_ = [], cli = []
    for (let i = 0; i < 100; i++) for (const q of QUERIES) { const from = process.hrtime.bigint(); single(q); api_.push(ms(from)) }
    for (let i = 0; i < 20; i++) for (const q of QUERIES) { const from = process.hrtime.bigint(); once(q); cli.push(ms(from)) }
    return { api: api_, cli, unseen }
  }
  throw new Error(`知らない測定: ${mode}`)
}

async function main() {
  const { values } = parseArgs({ options: { out: { type: "string" }, runs: { type: "string", default: "30" } } })
  const runs = Number(values.runs)
  const scratch = mkdtempSync(join(here, ".bench-"))
  const empty = mkdtempSync(join(tmpdir(), "bui-bench-"))
  try {
    const before = join(scratch, "before")
    mkdirSync(before)
    execFileSync("tar", ["-xzf", join(here, "baseline.tgz"), "-C", before])
    const hasEffects = (await import(pathToFileURL(join(current, "bin/business-ui.mjs")))).createSearcher !== undefined
    // 事前に作った索引の効果を見るため、索引を消した写し（その場で作る）も測る
    const runtime = join(scratch, "runtime")
    if (hasEffects) {
      cpSync(current, runtime, { recursive: true })
      rmSync(join(runtime, "catalog/index"), { recursive: true, force: true })
    }
    // 変更後は、既定で演出を除く。同じ候補を調べる条件（--effects）でも測る
    const targets = [
      { name: "before", pkg: before, effects: false },
      ...(hasEffects ? [{ name: "after", pkg: current, effects: false }, { name: "after-effects", pkg: current, effects: true }, { name: "after-runtime", pkg: runtime, effects: false }] : []),
    ]
    const collect = () => Object.fromEntries(targets.map((t) => [t.name, []]))
    const bin = (t) => join(t.pkg, "bin/business-ui.mjs")
    const cli = (t, args, input) => {
      const from = process.hrtime.bigint()
      const result = spawnSync(process.execPath, [bin(t), ...args], { cwd: empty, encoding: "utf8", input, maxBuffer: 64 * 1024 * 1024 })
      if (result.status !== 0) throw new Error(`${t.name} ${args.join(" ")}\n${result.stderr}`)
      return ms(from)
    }
    const flags = (t) => (t.effects ? ["--effects"] : [])
    const inside = (t, mode, options) => JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), "--worker", t.pkg, mode, JSON.stringify({ ...options, effects: t.effects })], { cwd: empty, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }))

    const cold = collect(), startup = [], imported = collect(), first = collect()
    // 順番の偏りを避けるため、回ごとに前後を入れ替える
    const order = (i) => (i % 2 ? [...targets].reverse() : targets)
    for (let i = 0; i < runs; i++) {
      const from = process.hrtime.bigint()
      spawnSync(process.execPath, ["-e", ""], { cwd: empty })
      startup.push(ms(from))
      for (const q of QUERIES) for (const t of order(i)) cold[t.name].push(cli(t, ["search", q, "--json", ...flags(t)]))
      for (const t of order(i)) {
        const r = inside(t, "first", { query: QUERIES[i % QUERIES.length] })
        imported[t.name].push(r.imported); first[t.name].push(r.first)
      }
    }
    const warm = collect(), warmCli = collect(), unseen = collect()
    for (let i = 0; i < 6; i++) for (const t of order(i)) { const r = inside(t, "warm", {}); warm[t.name].push(...r.api); warmCli[t.name].push(...r.cli); unseen[t.name].push(...r.unseen) }

    // 一括。変更前は一括の命令がないので、1件ずつ20回起動する
    const spawns = collect(), batch = collect()
    for (let i = 0; i < Math.max(5, Math.ceil(runs / 3)); i++) {
      for (const t of order(i)) {
        spawns[t.name].push(BATCH.reduce((total, q) => total + cli(t, ["search", q, "--json", ...flags(t)]), 0))
        if (t.name !== "before") batch[t.name].push(cli(t, ["batch", "-", ...flags(t)], JSON.stringify(BATCH)))
      }
    }
    const table = (data) => Object.fromEntries(Object.entries(data).filter(([, v]) => v.length).map(([k, v]) => [k, stats(v)]))
    const result = {
      measuredAt: new Date().toISOString(),
      machine: { node: process.version, cpu: cpus()[0].model, threads: cpus().length, platform: process.platform },
      queries: QUERIES, unseenQueries: UNSEEN, batchQueries: BATCH, runs,
      unit: "ミリ秒",
      scenarios: {
        "node の起動だけ": { node: stats(startup) },
        "コールド（単発CLI）": table(cold),
        "import": table(imported),
        "import 後の初回": table(first),
        "ウォーム（検索のみ、同じ5問の繰り返し）": table(warm),
        "ウォーム（検索のみ、未見の問い）": table(unseen),
        "ウォーム（run、CLIと同じ処理、同じ5問の繰り返し）": table(warmCli),
        [`一括${BATCH.length}件: 1件ずつ起動`]: table(spawns),
        [`一括${BATCH.length}件: batch 命令`]: table(batch),
      },
      samples: { cold, imported, first, warm, unseen, warmCli, spawns, batch, startup },
    }
    for (const [name, rows] of Object.entries(result.scenarios)) {
      console.log(name)
      for (const [target, s] of Object.entries(rows)) console.log(`  ${target.padEnd(14)} 中央値 ${s.median}  p95 ${s.p95}  (n=${s.n})`)
    }
    if (values.out) { mkdirSync(dirname(resolve(values.out)), { recursive: true }); writeFileSync(resolve(values.out), `${JSON.stringify(result)}\n`) }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
    if (existsSync(empty)) rmSync(empty, { recursive: true, force: true })
  }
}

if (process.argv[2] === "--worker") console.log(JSON.stringify(await worker(...process.argv.slice(3))))
else if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main()
