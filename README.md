# business-ui

製造業の業務アプリに共通するデザインシステム。考え方、部品、見本、検査を1つにまとめ、どのアプリも同じ土台から始める。

[部品の検索から配布までの構成図](design/ARCHITECTURE.md)

React / TypeScript / Tailwind CSS v4 / shadcn/ui（Radix）

![稼働状況](design/screenshots/plc-status.png)

## アプリを始める

新しく作るときも、既存アプリの画面を作り直すときも同じ。

```bash
npm install
npm run new -- ../在庫管理   # 空のフォルダか、まだないフォルダを指定する
```

部品、見本、文書、検査、AIへの指示（`AGENTS.md`、`CLAUDE.md`）が入る。AIのフックとCIはリポジトリの一番上でだけ働くので、アプリのフォルダをそのままリポジトリにするか、AIをそのフォルダで開く。`src/` には空の画面が1つだけ入る。画面の構成と枠は、アプリごとに自由に決める。アプリの色は `src/main.tsx` の `<Root color="…">` で、6色から選ぶ。

## 見る、確かめる

```bash
npm run catalog # 部品の見本を開く
npm run -s business-ui -- search "稼働率" # 部品を言葉で探す（show <id> で詳細）
npm run -s business-ui -- search "おしゃれなダッシュボード" # 見た目の言葉でも探せる
npm run -s business-ui -- search "紙吹雪" --effects # 印象を作る演出を探す
npm run -s business-ui -- search --intent showcase # 第一印象と製品体験の候補を別枠で見る
npm run -s business-ui -- batch "担当者を並べ替える" "稼働率" # まとめて探す（起動は1回）
npm run -s business-ui -- preview confirm-delete # 操作の案を動かして比べるHTMLを作る
npm run -s business-ui -- decide confirm-delete # 保存済みの案、聞く案、AIが選ぶ案を返す
npm run -s business-ui -- design colors --color violet # フォント、色、寸法、動きの仕様を引く（design だけで概要）
npm run licenses # 登録と依存のライセンスを調べる（条件は design/LICENSE_POLICY.md）
npm run dev     # 参考例のアプリを開く
npm run check   # 型、ビルド、色と文言、部品の使用、AIスロップを調べる（Chrome か Edge を使う）
```

通常検索は Standard と Enhanced が対象。数値の桁送り、並べ替え、状態遷移なども探せる。`--effects` は強い動きや独創的な装飾を持つ Expressive に絞る。以前の `--effects` と同じく全段階を対象にするときは `--with-effects` を使う。主要な操作（削除の確かめ方など）は、`preview` で比べて選んだ案を `business-ui.choices.json` に残し、次から聞き直さない。指定の一覧は [`@yumd/business-ui-init` の README](design/packages/init/README.md)。

## AIに確認まで任せる

Claude Code、Codex、Antigravity のどれで作っても、同じ関門を通る。

```
AIが画面を作る → 機械の検査 → 画面を撮る → 別のAIが審査 → 記録 → 完了
                    └───── 不適合なら差し戻し（2回まで） ─────┘
```

| 関門 | 働く場所 | 備考 |
|---|---|---|
| 作業を終えるとき | `.claude/settings.json`、`.codex/hooks.json`、`.agents/hooks.json` | Codex は `/hooks`、Antigravity はフォルダーを信頼すると動く |
| プッシュするとき | `design/githooks/pre-push` | `npm install` か `npm run dev` で入る。使うAIに関係なく動く |
| CI | `.github/workflows/check.yml` | 手元の関門を通さずに送ったものも見つける |

作業を終えるときの関門は、各AIの設定しだいで動かないことがある。プッシュとCIの関門が、それを補う。
人が見るのは `design/review/` の記録と、`npm run verify` に出る「意図して自作した部分」「人が認めた不適合」。

## 今あるアプリに、必要な機能だけを足す

アプリを作り直さずに、監査、トークン、業務部品、AI実装ガイドを組み合わせて入れる。アプリの種類は聞かない。

| パッケージ | 内容 |
|---|---|
| [`@yumd/business-ui-audit`](design/packages/audit/README.md) | 画面の監査と、別のAIによる独立レビュー。構成や部品を問わない |
| [`@yumd/business-ui-tokens`](design/packages/tokens/README.md) | デザイントークンと、AIや道具が読むデザイン仕様 |
| [`@yumd/business-ui-react`](design/packages/business/README.md) | 業務に特化した部品（現場表示、時間軸、管理値の図） |
| [`@yumd/business-ui-input`](design/packages/input/README.md) | 日本語の入力と、Excelとのやり取りを受ける関数。React がなくても使える |
| [`@yumd/business-ui-init`](design/packages/init/README.md) | 選んだ機能を足す。AI実装ガイド、デザイン仕様、フォントの導入、部品の検索、部品の分類、推奨OSS一覧 |

### npm公開後に入れる

Node.js 20 以降で、必要な機能を指定する。新しく足す `@yumd/business-ui-*` の依存は、指定した `init` と同じ固定版になる。

```bash
npm exec --package=@yumd/business-ui-init@0.2.0 -- business-ui-init ../既存アプリ --features audit,guide
cd ../既存アプリ
npm install
```

### 手元の tgz から入れる

公開前の版を試すときは、5つの tgz を作り、`--from` にそのフォルダを渡す。新しく足す `@yumd/business-ui-*` の依存は、プロジェクトに写した tgz を参照する。

```bash
npm ci
npm run pack:packages -- ../business-ui-packages
npm install --prefix ../init-tool ../business-ui-packages/yumd-business-ui-init-0.2.0.tgz
../init-tool/node_modules/.bin/business-ui-init ../既存アプリ --features audit,guide --from ../business-ui-packages
cd ../既存アプリ
npm install
```

どちらの方法でも、既存の依存宣言は保持される。tgz を使うアプリに後から機能を足す場合も `--from` を指定する。旧名で導入済みのアプリは [init の移行手順](design/packages/init/README.md#旧名から移行する) を参照する。

`audit` を入れたアプリは、`audit:review:prepare`（全画面と開いた状態の画像、全文言、採点の基準を作る）→ 別のAIが審査 → `audit:review:record` → `audit:verify` の順で、作ったAIとは別の目を通してから終える。審査は `off`、`agent`（新しいアプリの既定）、`strict`（信頼するCIの署名）の3段。基準は、文章、見た目、情報設計、操作性に、段階的開示、目的に応じた表現、認知負荷・作業分離を加えた8つ。詳しくは [監査の README](design/packages/audit/README.md#独立レビュー)。

現状の棚卸しと、部品ごとの分類は [design/INVENTORY.md](design/INVENTORY.md)。

### 空の React アプリから始めて、部品を足す

[Vite](https://vite.dev/guide/) の空のアプリに、公開されたパッケージを入れる。公開前は `init` の実行を上の tgz の手順に置き換える。

```bash
npm create vite@latest app -- --template react-ts --no-interactive
npm exec --package=@yumd/business-ui-init@0.2.0 -- business-ui-init ./app --features audit,tokens,fonts,guide,input,andon,charts
cd app
npm install
npm install --save-dev @tailwindcss/vite@^4
```

続けて、次を直す。

1. `vite.config.ts` の `plugins` に `tailwindcss()`（`@tailwindcss/vite`）を足す
2. `src/main.tsx` の `import './index.css'` を `import '../business-ui.css'` に替える。`src/index.css`、`src/App.css`、`src/assets` と `src/App.tsx` の見本は消して書き直す（残すと監査が不適合になる）
3. `npm run build`、`npm run audit:ui` が通ることを確かめる

AI は `AGENTS.md` から、デザイン仕様の参照（`npm run -s business-ui -- design`）と部品の検索（`npm run -s business-ui -- search "<したいこと>"`）を使う。

shadcn/ui の部品を写すときは、先に `@/` の別名（`tsconfig.json`、`tsconfig.app.json`、`vite.config.ts`）と `components.json` を用意する。`css` には `business-ui.css` ではない空のファイルを指定する。取り込んだままのコードは、`tokens` と監査を入れたアプリでは不適合になるので、色、余白、影、文字の太さを直す。

## 中身

一番上には、ツールがそこに置くことを求めるファイルだけを置く。

```
AGENTS.md  CLAUDE.md          AIへの指示
LICENSE                       MIT License
.claude  .codex  .agents      AIごとのフックと審査役
.github                       CI
package.json  index.html  …   npm、Vite、TypeScript、shadcn/ui の設定
src/                          アプリの画面だけ（ここでは参考例）
design/                       デザインシステム。部品、見本、文書、検査、審査の記録
```

| 場所 | 内容 |
|---|---|
| `design/ui` | 部品。画面からは `@ui/button` のように読み込む |
| `design/ui/styles/tokens.css` | 色、余白、文字、寸法 |
| `design/catalog` | 部品の見本。1ファイルが1つで、そのまま写して使える |
| `design/DESIGN.md` | 考え方、構成の決め方、作り方 |
| `design/COMPONENT_SPEC.md` | したいことから部品と見本を探す表 |
| `design/ANDON_SPEC.md` | 現場に掲示する画面 |
| `design/REFERENCES.md` | 参考にするデザインシステムと、ボタンの色の比較 |
| `design/AUDIT_CHECKLIST.md` | 仕上げの確認 |
| `design/REVIEW.md` | 審査役のAIが読む手順 |
| `design/review.config.mjs`、`design/review` | 審査する状態の開き方と、審査の記録 |
| `design/scripts`、`design/githooks` | 検査と、プッシュ前の関門 |
| `design/packages` | 配るパッケージ。監査の本体、init、トークンと業務部品のビルド |
| `LICENSE`、`design/THIRD_PARTY_NOTICES.md` | MIT License と、第三者の権利表示 |
| `src/apps/{plc,design,exec}` | 部品を組み合わせた参考例。データは架空。アプリには入らない |

`design/starter`（新しいアプリの最初のファイル）と `design/screenshots` は、アプリには入らない。

## 改良を戻す

アプリで作った部品が2か所以上で使えそうなら、ここへ戻す。候補は `npm run check` が出す「意図して自作した部分」にある。
アプリの `package.json` の `businessUi` に、分かれた時点のコミットが残る。その後の部品の変更は `git diff <コミット> -- design/ui` で調べ、必要なものを写す。

## ライセンス

[MIT License](LICENSE)。依存するソフトウェアとフォントは、[それぞれのライセンス](design/THIRD_PARTY_NOTICES.md)に従う。検索に出るものと配布パッケージの依存は、[許可したライセンス](design/LICENSE_POLICY.md)のものに限る。`npm run new` で作るアプリには、例外として扱う依存が入る（一覧は同じ文書）。
