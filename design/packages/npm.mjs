// npm をシェルを通さずに起動する。空白のあるパスでも引数が分かれないようにする
import { execFile, execFileSync } from "node:child_process"
import { basename, dirname, join } from "node:path"
import { promisify } from "node:util"

/** 起動するファイルと、先頭の引数。Windows の npm は .cmd なので、シェルなしでは本体の npm-cli.js を node で動かす */
export function npmCommand({ env = process.env, node = process.execPath, platform = process.platform } = {}) {
  // npm run から呼ばれたときは、同じ npm を使う
  if (env.npm_execpath && basename(env.npm_execpath) === "npm-cli.js") return [node, [env.npm_execpath]]
  if (platform === "win32") return [node, [join(dirname(node), "node_modules/npm/bin/npm-cli.js")]]
  return ["npm", []]
}

export function npm(cwd, args, stdio) {
  const [file, head] = npmCommand()
  return execFileSync(file, [...head, ...args], { cwd, stdio })
}

/** 並べて実行するときに使う。出力は、失敗したときのエラーに含まれる */
export function npmAsync(cwd, args) {
  const [file, head] = npmCommand()
  return promisify(execFile)(file, [...head, ...args], { cwd, maxBuffer: 16 * 1024 * 1024 })
}
