// まとめて検索する命令と API、先に作った索引。単発の検索と同じ結果になることを確かめる
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath, pathToFileURL } from "node:url"
import { createSearcher, load, run } from "../init/bin/business-ui.mjs"
import { buildIndex, createIndex, indexKey, loadPrebuilt, runtimeKey } from "../init/bin/search-core.mjs"
import { indexes } from "../init/build-index.mjs"
import { BATCH } from "../../bench/search-bench.mjs"
import { FRESH, HELD, QUALITY } from "./quality.mjs"
import { tempDir } from "./temp.mjs"

const root = fileURLToPath(new URL("../../..", import.meta.url))
const init = join(root, "design/packages/init")
const cli = join(init, "bin/business-ui.mjs")
const cwd = tempDir("bui-batch-")
const spawn = (args, input, options = {}) => spawnSync(process.execPath, [options.bin ?? cli, ...args], { cwd: options.cwd ?? cwd, input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
const ok = (args, input, options) => { const r = spawn(args, input, options); assert.equal(r.status, 0, `${args.join(" ")}\n${r.stderr}`); return r.stdout }

/** 指定の組み合わせ。単発の命令の引数と、batch の要求の両方で書く */
const CASES = [
  [["search", "担当者を並べ替える"], { query: "担当者を並べ替える" }],
  [["search", "稼働率", "--limit", "3"], { query: "稼働率", limit: 3 }],
  [["search", "紙吹雪", "--effects"], { query: "紙吹雪", effects: true }],
  [["list", "--source", "magic-ui", "--with-effects", "--limit", "5"], { command: "list", source: "magic-ui", withEffects: true, limit: 5 }],
  [["search", "動画", "--intent", "showcase", "--limit", "1", "--group"], { query: "動画", intent: "showcase", limit: 1, group: true }],
  [["search", "--intent", "showcase", "--focus", "experience"], { intent: "showcase", focus: "experience" }],
  [["search", "紙吹雪"], { query: "紙吹雪" }],
  [["search", "ボタン", "--expression", "glass", "--all"], { query: "ボタン", facets: { expression: ["glass"] }, all: true }],
  [["search", "表", "--category", "table", "--status", "conditional"], { query: "表", category: "table", status: "conditional" }],
  [["search", "通知", "--source", "affectui", "--kind", "external"], { query: "通知", source: "affectui", kind: "external" }],
  [["search", "ボタン", "--family", "confirm", "--group"], { query: "ボタン", family: "confirm", group: true }],
  [["list", "--family", "copy"], { command: "list", family: "copy" }],
  [["list", "--motion", "bounce,follow", "--effects"], { command: "list", facets: { motion: ["bounce,follow"] }, effects: true }],
]

test("batch の各件は、単発の --json と同じ", () => {
  const single = CASES.map(([args]) => JSON.parse(ok([...args, "--json"])))
  const batch = JSON.parse(ok(["batch", "-"], JSON.stringify(CASES.map(([, request]) => request))))
  assert.deepEqual(batch.results.map(({ request, ...response }) => response), single)
  assert.deepEqual(batch.results.map((r) => r.request), CASES.map(([, request]) => request))
  const searcher = createSearcher({ cwd })
  CASES.forEach(([, request], i) => assert.deepEqual(searcher.search(request), single[i], JSON.stringify(request)))
  // 同じ読み込みを使い回しても、順番や回数で結果が変わらない
  assert.deepEqual(searcher.batch(CASES.map(([, r]) => r).reverse()).results.reverse().map(({ request, ...r }) => r), single)
})

test("言葉を並べる書き方、ファイル、全件への指定が使える", () => {
  const words = JSON.parse(ok(["batch", "稼働率", "異常履歴"]))
  assert.deepEqual(words.results.map((r) => r.results[0].id), ["operating-rate", "anomaly-history"])
  const folder = tempDir("bui-batch-")
  writeFileSync(join(folder, "queries.json"), JSON.stringify({ requests: ["紙吹雪", { query: "紙吹雪", effects: false }] }))
  const fromFile = JSON.parse(run(["batch", "queries.json", "--effects"], { cwd: folder }))
  assert.deepEqual(fromFile.results.map((r) => r.effects.included), [true, false])
})

test("どれか1件でも誤っていれば、何も返さず終了コード2", () => {
  for (const [input, message] of [['["稼働率", {"query":"x","nope":1}]', /2件目: 知らない指定: nope/], ['[{"query":""}]', /1件目: 探す言葉/], ['[{"query":"x","limit":0}]', /1以上の整数/], ["[]", /要求の配列/], ["{", /JSON の配列/], ['[{"query":"x","facets":{"nope":["a"]}}]', /facets/]]) {
    const r = spawn(["batch", "-"], input)
    assert.equal(r.status, 2, input)
    assert.equal(r.stdout, "", input)
    assert.match(r.stderr, message, input)
  }
})

test("無語の --with-effects は、単発と一括で list を案内する", () => {
  for (const [args, input] of [[["search", "--with-effects"]], [["batch", "-", "--with-effects"], "[{}]"]]) {
    const result = spawn(args, input)
    assert.deepEqual([result.status, result.stdout], [2, ""])
    assert.match(result.stderr, /list --with-effects/)
  }
  const options = { withEffects: true }
  const searcher = createSearcher({ cwd })
  assert.throws(() => searcher.search(options), /list --with-effects/)
  assert.equal(searcher.batch([{ command: "list", source: "magic-ui" }], options).results[0].referenceTotal, 80)
})

test("catalog/index は、今のカタログと検索の作りから作ったもの", () => {
  // 違ったら npm run build:index
  for (const [name, fresh] of indexes()) {
    const saved = JSON.parse(readFileSync(join(init, `catalog/index/${name}.json`), "utf8"))
    assert.equal(saved.key, fresh.key, `${name} が古い`)
    if (saved.runtime !== runtimeKey()) continue
    assert.deepEqual(saved, JSON.parse(JSON.stringify(fresh)), name)
  }
})

test("先に作った索引と、その場で作った索引で、順位と点が同じ", (t) => {
  const texts = [...new Set([...BATCH, ...[...QUALITY, ...HELD, ...FRESH].map(([text]) => text), "RangeMeter", "ｒａｎｇｅ", "Magic", "グラス", "プログレス"])]
  for (const local of [false, true]) {
    const { records, externals } = load({ local, cwd: root })
    for (const list of [records, externals]) {
      if (!loadPrebuilt(list, list.indexName)) return t.skip(`索引を作った環境と違う（${runtimeKey()}）`)
      const saved = createIndex(list, { prebuilt: list.indexName }), built = createIndex(list)
      assert.deepEqual([saved.prebuilt, built.prebuilt], [true, false])
      for (const text of texts) assert.deepEqual(saved(text), built(text), `${list.indexName}: ${text}`)
    }
  }
})

test("内容が違う、壊れている索引は使わず、同じ結果を返す", () => {
  const { records } = load()
  const changed = records.map((r, i) => (i ? r : { ...r, keywords: [...r.keywords, "新しい言葉"], symbols: r.symbols }))
  assert.equal(loadPrebuilt(changed, "business"), null)
  assert.notEqual(indexKey(changed), indexKey(records))
  assert.equal(loadPrebuilt(records, "nope"), null)
  assert.ok(buildIndex(changed).phrases.includes("新しい言葉"))
  // 配るファイルを写して、索引を壊す。依存は、このリポジトリの node_modules から読む
  const copy = tempDir("bui-index-")
  for (const f of ["bin", "catalog", "package.json"]) cpSync(join(init, f), join(copy, f), { recursive: true })
  cpSync(join(root, "node_modules/minisearch"), join(copy, "node_modules/minisearch"), { recursive: true })
  const args = ["search", "担当者を並べ替える", "--json"]
  const bin = join(copy, "bin/business-ui.mjs")
  const expected = ok(args)
  assert.equal(ok(args, undefined, { bin }), expected)
  writeFileSync(join(copy, "catalog/index/business.json"), "{ 壊れた")
  rmSync(join(copy, "catalog/index/external.json"))
  assert.equal(ok(args, undefined, { bin }), expected)
  assert.equal(pathToFileURL(bin).protocol, "file:")
})

test("全件への見た目の指定と、各件の指定は軸ごとに重なり、単発と同じになる", () => {
  const cases = [
    [["--motion", "smooth"], { query: "ボタン", facets: { expression: ["glass"] } }, ["search", "ボタン", "--motion", "smooth", "--expression", "glass"]],
    // 同じ軸は、各件の指定を使う
    [["--motion", "smooth", "--expression", "glass"], { query: "ボタン", facets: { motion: "bounce" } }, ["search", "ボタン", "--motion", "bounce", "--expression", "glass"]],
    [["--effects", "--limit", "3"], { query: "紙吹雪", effects: false }, ["search", "紙吹雪", "--limit", "3"]],
    [["--with-effects", "--limit", "3"], { query: "ボタン", withEffects: false }, ["search", "ボタン", "--limit", "3"]],
  ]
  for (const [common, request, single] of cases) {
    const [{ request: merged, ...many }] = JSON.parse(spawn(["batch", "-", ...common], JSON.stringify([request])).stdout).results
    assert.deepEqual(many, JSON.parse(spawn([...single, "--json"]).stdout), JSON.stringify(merged))
  }
})

test("型の違う指定と、オブジェクトでない要求は、全件への指定があっても受け付けない", () => {
  const inputs = [
    ["[null]", /1件目: 要求は/], ['["稼働率",123]', /2件目: 要求は/], ["[true]", /要求は/], ['[["稼働率"]]', /要求は/],
    ['[{"query":"紙吹雪","effects":"false"}]', /effects は true か false/], ['[{"query":"x","all":0}]', /all は true か false/], ['[{"query":"x","group":null}]', /group は true か false/],
    ['[{"query":123}]', /query は文字列/], ['[{"query":"x","facets":"glass"}]', /facets は/], ['[{"query":"x","facets":null}]', /facets は/], ['[{"query":"x","facets":{"motion":[]}}]', /motion は、文字列/], ['[{"query":"x","facets":{"motion":[1]}}]', /motion は、文字列/],
    ["null", /要求の配列か/], ["123", /要求の配列か/], ['"稼働率"', /要求の配列か/], ['{"requests":["稼働率"],"effects":true}', /要求の配列か/],
  ]
  for (const [input, message] of inputs) for (const common of [[], ["--motion", "smooth"]]) {
    const r = spawn(["batch", "-", ...common], input)
    assert.deepEqual([r.status, r.stdout], [2, ""], input)
    assert.match(r.stderr, message, input)
    assert.doesNotMatch(r.stderr, /Cannot read/, input)
  }
  assert.equal(JSON.parse(spawn(["batch", "-"], '{"requests":["稼働率"]}').stdout).results.length, 1)
})

test("全件への指定の誤りは、各件が同じ項目を上書きしても、何も返さず終了コード2", () => {
  const cases = [
    [["--motion", "nope"], { query: "ボタン", facets: { motion: "smooth" } }, /全件への指定: --motion は/],
    [["--limit", "0"], { query: "ボタン", limit: 2 }, /全件への指定: --limit は1以上/],
    [["--category", "nope"], { query: "ボタン", category: "input" }, /全件への指定: --category は/],
  ]
  for (const [common, request, message] of cases) {
    const r = spawn(["batch", "-", ...common], JSON.stringify([request]))
    assert.deepEqual([r.status, r.stdout], [2, ""], common.join(" "))
    assert.match(r.stderr, message)
  }
  // プログラムから渡す指定も同じ。正しい指定は、各件の言葉がなくても通る
  const searcher = createSearcher({ cwd: tempDir("bui-common-") })
  assert.throws(() => searcher.batch([{ query: "ボタン", effects: true }], { effects: "false" }), /全件への指定: effects は/)
  assert.throws(() => searcher.batch(["ボタン"], null), /全件への指定/)
  assert.equal(searcher.batch(["ボタン"], { command: "search", limit: 1 }).results[0].results.length, 1)
})
