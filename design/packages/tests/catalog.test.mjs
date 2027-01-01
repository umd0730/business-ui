import assert from "node:assert/strict"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { allowed, entries } from "../business/build.mjs"
import { PACKAGES } from "../pack.mjs"
import { current, render } from "../inventory.mjs"
import { validate } from "./schema.mjs"

const root = fileURLToPath(new URL("../../..", import.meta.url))
const json = (p) => JSON.parse(readFileSync(join(root, p), "utf8"))
const { classes, parts } = json("design/packages/init/catalog/parts.json")
const oss = json("design/packages/init/catalog/oss.json")

/** design/ui が外に出している値の名前。型と、部品の中だけで使う描画の土台は数えない */
const exported = () => readdirSync(join(root, "design/ui"), { recursive: true })
  .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("styles"))
  .flatMap((f) => [...readFileSync(join(root, "design/ui", f), "utf8").matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => `design/ui/${f.replaceAll("\\", "/")}#${m[1]}`))

test("design/ui の全部品が、ちょうど1回分類されている", () => {
  const listed = parts.flatMap((p) => p.names.map((n) => `${p.module}#${n}`))
  assert.deepEqual(listed.filter((n, i) => listed.indexOf(n) !== i), [], "2回分類している")
  assert.deepEqual(exported().filter((n) => !listed.includes(n)), [], "分類していない")
  assert.deepEqual(listed.filter((n) => !exported().includes(n)), [], "ない名前を分類している")
})

test("分類ごとに必要な情報がある", () => {
  for (const p of parts) {
    assert.ok(Object.hasOwn(classes, p.class), p.module)
    if (p.class === "oss") assert.ok(p.oss?.length, `${p.module} の置き換え先がない`)
    if (p.class === "recipe") assert.ok(p.recipe?.length, `${p.module} のレシピがない`)
    if (p.class === "keep") assert.ok(p.reason, `${p.module} の理由がない`)
    for (const id of p.oss ?? []) {
      const item = oss.items.find((o) => o.id === id)
      assert.ok(item, `oss.json にない: ${id}`)
      assert.notEqual(item.status, "avoid", `入れないものを勧めている: ${id}`)
    }
  }
})

test("配る業務部品は、独自維持の分類と一致する", () => {
  const packaged = parts.filter((p) => p.package)
  assert.ok(packaged.every((p) => p.class === "keep"))
  // 日本語の入力は React に依存しないので、別のパッケージで配る
  const modules = { ...Object.fromEntries(Object.entries(entries).map(([e, file]) => [`@yumd/business-ui-react/${e}`, file])), "@yumd/business-ui-input": "lib/input.ts" }
  assert.deepEqual(packaged.map((p) => p.package).sort(), Object.keys(modules).sort())
  for (const p of packaged) assert.equal(p.module, `design/ui/${modules[p.package]}`)
  assert.deepEqual(Object.keys(json("design/packages/business/package.json").exports).filter((k) => !/json|css/.test(k)).sort(), Object.keys(entries).map((e) => `./${e}`).sort())
  // 汎用の部品を取り込める一覧に入れていない
  assert.deepEqual([...allowed].filter((f) => !f.startsWith("lib/") && !/^(?:andon|chart)\//.test(f)), [])
})

test("配る部品の説明に、外に出している名前がすべて載っている", () => {
  for (const [readme, files] of [["business", Object.values(entries)], ["input", ["lib/input.ts"]]]) {
    const text = readFileSync(join(root, "design/packages", readme, "README.md"), "utf8")
    for (const name of exported().filter((n) => files.some((f) => n.startsWith(`design/ui/${f}#`))).map((n) => n.split("#")[1]))
      assert.ok(text.includes(`\`${name}\``), `${readme}/README.md に ${name} がない`)
  }
})

test("INVENTORY.md の置き場所の表に、配るパッケージがすべて載っている", () => {
  const inventory = readFileSync(join(root, "design/INVENTORY.md"), "utf8")
  for (const name of PACKAGES) assert.ok(inventory.includes(`| \`${json(`design/packages/${name}/package.json`).name}\` |`), name)
})

test("INVENTORY.md の表が parts.json と同じ", () => assert.equal(current(), render()))

test("oss.json が形式に合い、ライセンスの扱いに矛盾がない", () => {
  validate(json("design/packages/init/catalog/oss.schema.json"), oss)
  const ids = oss.items.map((o) => o.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const o of oss.items) {
    if (o.status !== "recommended") assert.ok(o.rules.length, `${o.id} の条件がない`)
  }
  for (const id of ["radix-ui", "shadcn", "motion", "number-flow", "dnd-kit-core", "affectui", "magic-ui", "bezier-easing"]) assert.ok(ids.includes(id), id)
})

test("依存はすべて、権利表示に載っている", () => {
  const notices = readFileSync(join(root, "design/THIRD_PARTY_NOTICES.md"), "utf8")
  const pkg = json("package.json")
  for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) assert.ok(notices.includes(name), name)
})

test("各パッケージに MIT のライセンス文があり、配布物に入る", () => {
  const license = readFileSync(join(root, "LICENSE"), "utf8")
  assert.equal(json("package.json").private, true)
  const manifests = PACKAGES.map((folder) => json(`design/packages/${folder}/package.json`))
  for (const [index, name] of PACKAGES.entries()) {
    const dir = `design/packages/${name}`, pkg = manifests[index]
    assert.equal(pkg.name, `@yumd/business-ui-${name === "business" ? "react" : name}`)
    assert.equal(readFileSync(join(root, dir, "LICENSE"), "utf8"), license, name)
    assert.equal(pkg.license, "MIT")
    assert.ok(pkg.files.includes("LICENSE"))
    assert.ok(pkg.files.includes("THIRD_PARTY_NOTICES.md"), name)
    const notices = readFileSync(join(root, dir, "THIRD_PARTY_NOTICES.md"), "utf8")
    // このリポジトリから配るパッケージ以外は第三者表示に載せる
    for (const d of Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies }))
      if (!manifests.some((manifest) => manifest.name === d)) assert.ok(notices.includes(d), `${name}: ${d}`)
    assert.ok(existsSync(join(root, dir, "README.md")))
    assert.notEqual(pkg.private, true, name)
    assert.equal(pkg.publishConfig?.access, "public", name)
  }
})

test("部品の標準導入コマンドはローカルのtgzを必要としない", () => {
  const items = Object.values(json("design/packages/init/catalog/components.json").items)
  const commands = items.flatMap(item => item.install ?? []).filter(cmd => cmd.includes("business-ui-init "))
  assert.ok(commands.length >= 14)
  for (const cmd of commands) assert.doesNotMatch(cmd, /--from/)
})
