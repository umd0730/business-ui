import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { cpSync, existsSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { basename, dirname, join, win32 } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { adaptShortcuts, partsPlugin } from "../business/build.mjs"
import { build, detach } from "../input/build.mjs"
import { npm, npmCommand } from "../npm.mjs"
import { PACKAGES } from "../pack.mjs"
import { tempDir } from "./temp.mjs"

test("input の配布物は、React にも DOM の型にも依存しない", () => {
  const out = tempDir("bui-input-")
  build(out)
  const js = readFileSync(join(out, "input.js"), "utf8"), types = readFileSync(join(out, "input.d.ts"), "utf8")
  assert.doesNotMatch(js, /^import /m)
  assert.doesNotMatch(types, /from ["']|import\(|\bKeyboardEvent\b/)
  assert.match(types, /isComposing\(e: ComposingEvent\)/)
  const pkg = JSON.parse(readFileSync(new URL("../input/package.json", import.meta.url), "utf8"))
  for (const key of ["dependencies", "peerDependencies", "optionalDependencies"]) assert.equal(pkg[key], undefined, key)
  assert.throws(() => detach("export declare function isComposing(e: Event): boolean;\n"), /型が変わった/)
})

test("部品のショートカットは、ビルドで配った先のダイアログに合わせる。正本の書き方が変われば失敗する", () => {
  const hooks = readFileSync(new URL("../../ui/lib/hooks.ts", import.meta.url), "utf8")
  assert.match(adaptShortcuts(hooks), /if \(inDialog\(e\.target\)\) return/)
  assert.throws(() => adaptShortcuts("export const a = 1\n"), /useShortcut が変わった/)
})

test("npm はシェルを通さずに起動する", () => {
  const node = "C:/Program Files/nodejs/node.exe"
  assert.deepEqual(npmCommand({ env: { npm_execpath: "C:/a b/npm-cli.js" }, node, platform: "win32" }), [node, ["C:/a b/npm-cli.js"]])
  assert.deepEqual(npmCommand({ env: { npm_execpath: "/x/yarn.js" }, node, platform: "linux" }), ["npm", []])
  assert.equal(npmCommand({ env: {}, node, platform: "win32" })[1][0].replaceAll("\\", "/"), "C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js")
  for (const file of ["pack.mjs", "verify.mjs", "npm.mjs"]) assert.doesNotMatch(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), /shell:/, file)
})

test("Windows の改行（CRLF）で出力された型でも、input をビルドできる", () => {
  const tsconfig = fileURLToPath(new URL("../input/tsconfig.json", import.meta.url)), out = tempDir("bui-crlf-")
  const tsc = join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin/tsc")
  execFileSync(process.execPath, [tsc, "-p", tsconfig, "--newLine", "crlf", "--outDir", out])
  const windows = readFileSync(join(out, "input.d.ts"), "utf8")
  assert.match(windows, /\r\n/)
  assert.doesNotMatch(detach(windows), /\r|\bKeyboardEvent\b/)
  // 配布物の改行は、ビルドした OS で変えない
  assert.equal(JSON.parse(readFileSync(tsconfig, "utf8")).compilerOptions.newLine, "lf")
})

test("Windows の区切り文字でも、汎用の部品を差し替えて、混入を見つける", async () => {
  // 正本の場所は \ 区切り、Vite が返すモジュール ID は / 区切り
  const plugin = partsPlugin({ ui: "C:\\repo\\design\\ui", path: win32 }), id = (name) => `C:/repo/design/ui/${name}`
  const context = { resolve: async (source) => ({ id: id(source) }), error: (message) => { throw new Error(message) } }
  assert.match((await plugin.resolveId.call(context, "button.tsx")).replaceAll("\\", "/"), /business\/src\/control\.tsx$/)
  assert.deepEqual(await plugin.resolveId.call(context, "lib/scale.ts"), { id: id("lib/scale.ts") })
  const hooks = readFileSync(new URL("../../ui/lib/hooks.ts", import.meta.url), "utf8")
  assert.match(plugin.transform(hooks, id("lib/hooks.ts")).code, /inDialog\(e\.target\)/)
  const bundle = (name) => ({ a: { moduleIds: [id(name)] } })
  plugin.generateBundle.call(context, {}, bundle("lib/hooks.ts"))
  assert.throws(() => plugin.generateBundle.call(context, {}, bundle("button.tsx")), /混ざった: design\/ui\/button\.tsx/)
})

test("何も生成していない状態から build:packages を実行すると、配るファイルがすべてそろう", () => {
  const root = fileURLToPath(new URL("../../..", import.meta.url)), copy = tempDir("bui-clean-")
  // このリポジトリの生成物は消さず、dist、検索の索引、デザイン仕様を除いた写しで作る
  const index = join("design", "packages", "init", "catalog", "index")
  const generated = [join("init", "catalog", "design-spec.json"), join("init", "guide", "DESIGN_SPEC.md")].map((f) => join("design", "packages", f))
  for (const name of ["package.json", "tsconfig.json", "design/ui", "design/packages"]) cpSync(join(root, name), join(copy, name), { recursive: true, filter: (from) => basename(from) !== "dist" && !from.endsWith(index) && !generated.some((f) => from.endsWith(f)) })
  for (const file of [index, ...generated]) assert.ok(!existsSync(join(copy, file)), file)
  // junction は Windows で権限がなくても作れる。ほかの OS では普通のリンクになる
  symlinkSync(join(root, "node_modules"), join(copy, "node_modules"), "junction")
  try {
    npm(copy, ["run", "build:packages"], "pipe")
    for (const name of PACKAGES) {
      const dir = join(copy, "design/packages", name), pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
      for (const target of Object.values(pkg.exports ?? {}).flatMap((e) => (typeof e === "string" ? [e] : Object.values(e))))
        assert.ok(existsSync(join(dir, target)), `${pkg.name} の ${target} がない`)
    }
    for (const file of generated) assert.equal(readFileSync(join(copy, file), "utf8"), readFileSync(join(root, file), "utf8"), `${file} が古い。npm run build:packages を実行する`)
    const built = ["business", "external", "business-local", "external-local"].map((name) => join(copy, index, `${name}.json`))
    for (const file of built) assert.ok(existsSync(file), file)
    // 内容が同じ索引は、ICU の版が違っても書き換えない（pack と検証で、作業ツリーを汚さない）。内容が違えば作り直す
    const [first, second] = built
    const other = JSON.stringify({ ...JSON.parse(readFileSync(first, "utf8")), runtime: "0/0.0" })
    writeFileSync(first, other)
    writeFileSync(second, JSON.stringify({ ...JSON.parse(readFileSync(second, "utf8")), key: "古い" }))
    npm(copy, ["run", "build:packages"], "pipe")
    assert.equal(readFileSync(first, "utf8"), other)
    assert.notEqual(JSON.parse(readFileSync(second, "utf8")).key, "古い")
  } finally { unlinkSync(join(copy, "node_modules")) }
})
