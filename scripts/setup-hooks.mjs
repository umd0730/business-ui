// npm install、npm run dev、AIが作業を終えるときに動く。後から git init しても入る。プッシュの前に npm run verify を通す設定を、このリポジトリに入れる
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const cwd = fileURLToPath(new URL("..", import.meta.url))
const git = (...a) => { try { return execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() } catch { return null } }
const prefix = git("rev-parse", "--show-prefix")
if (prefix !== null) {
  const want = `${prefix}.githooks`, now = git("config", "--local", "core.hooksPath")
  if (!now) git("config", "--local", "core.hooksPath", want)
  else if (now !== want) console.log(`プッシュ前の検査は入れていない。core.hooksPath が ${now} になっている。そこの pre-push から npm run verify を呼ぶ`)
}
