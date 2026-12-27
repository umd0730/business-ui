# business-ui

製造業の業務アプリに共通するデザインシステム。考え方、部品、見本、検査を1つにまとめ、どのアプリも同じ土台から始める。

React / TypeScript / Tailwind CSS v4 / shadcn/ui（Radix）

![稼働状況](docs/screenshots/plc-status.png)

## アプリを始める

新しく作るときも、既存アプリの画面を作り直すときも同じ。

```bash
npm install
npm run new -- ../在庫管理   # 空のフォルダか、まだないフォルダを指定する
```

部品、見本、文書、検査、AIへの指示（`AGENTS.md`、`CLAUDE.md`）が入る。AIのフックとCIはリポジトリの一番上でだけ働くので、アプリのフォルダをそのままリポジトリにするか、AIをそのフォルダで開く。最初の画面は一覧の見本で、書き換えて始める。

## 見る、確かめる

```bash
npm run dev     # 部品見本と参考例のアプリを開く
npm run check   # 型、ビルド、色と文言、部品の使用、AIスロップを調べる（Chrome か Edge を使う）
```

## AIに確認まで任せる

Claude Code、Codex、Antigravity のどれで作っても、同じ関門を通る。

```
AIが画面を作る → 機械の検査 → 画面を撮る → 別のAIが審査 → 記録 → 完了
                    └───── 不適合なら差し戻し（3回まで） ─────┘
```

| 関門 | 働く場所 | 備考 |
|---|---|---|
| 作業を終えるとき | `.claude/settings.json`、`.codex/hooks.json`、`.agents/hooks.json` | Codex は `/hooks`、Antigravity はフォルダーを信頼すると動く |
| プッシュするとき | `.githooks/pre-push` | `npm install` か `npm run dev` で入る。使うAIに関係なく動く |
| CI | `.github/workflows/check.yml` | 手元の関門を通さずに送ったものも見つける |

作業を終えるときの関門は、各AIの設定しだいで動かないことがある。プッシュとCIの関門が、それを補う。
人が見るのは `review/` の記録と、`npm run verify` に出る「意図して自作した部分」「人が認めた不適合」。

## 中身

| 場所 | 内容 |
|---|---|
| `DESIGN.md` | 考え方、画面の構造、作り方 |
| `COMPONENT_SPEC.md` | したいことから部品と見本を探す表 |
| `ANDON_SPEC.md` | 現場に掲示する画面 |
| `AUDIT_CHECKLIST.md` | 仕上げの確認 |
| `REVIEW.md` | 審査役のAIが読む手順 |
| `review.config.mjs`、`review` | 審査する状態の開き方と、審査の記録 |
| `src/styles/tokens.css` | 色、余白、文字、寸法 |
| `src/components` | 部品 |
| `src/samples` | 見本。1ファイルが1つで、そのまま写して使える |
| `src/apps/{plc,design,exec}` | 部品を組み合わせた参考例。データは架空 |
| `starter` | 新しいアプリにだけ入るファイル |

## 改良を戻す

アプリで作った部品が2か所以上で使えそうなら、ここへ戻す。候補は `npm run check` が出す「意図して自作した部分」にある。
アプリの `package.json` の `businessUi` に、分かれた時点のコミットが残る。その後の部品の変更は `git diff <コミット> -- src/components` で調べ、必要なものを写す。
