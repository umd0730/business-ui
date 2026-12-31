# AGENTS.md

業務アプリに共通するデザインシステム。新しいアプリも、作り直すアプリも、ここから始める。

## このリポジトリを直すとき

- 文書には、普遍的な考え方、構造、見本を書く。細かな禁止事項は監査（`design/packages/audit`）に入れて機械で調べる
- 部品を足す、変えるときは、`design/catalog/samples` の見本、`design/COMPONENT_SPEC.md` の表、分類 `design/packages/init/catalog/parts.json`、検索用の `components.json` も同時に直す
- 検索に出るものと配布パッケージは、`design/LICENSE_POLICY.md` の許可したライセンスに限る。依存や登録を変えたら `npm run licenses -- update` で記録と第三者表示を作り直し、`npm run licenses` を通す。例外は人の合意なしに足さない
- `components.json` に部品やライブラリを足すときは、版とライセンスを宣言元で確かめて `oss.json` に書き（必須の依存は `peers`、`shadcn add` が入れるものは `components.json` の `shadcn`）、`npm run verify:catalog` で実装例を確かめる。外部のコードは写さない
- `external.json`（外部の参考部品）を直すときは、`external-inventory.json` も合わせ、`npm run verify:external` で公式の一覧、固定したソース、使用例を確かめる。属性は `facets.json` の基準で判断し、確かめていないものは `unknown` にする
- 配るパッケージは `design/packages` に置く。`tokens`、`business`、`input` は `design/ui` からビルドし、コードを複製しない。汎用の部品はパッケージに入れない。変えたら `npm test` と `npm run verify:packages` を通す
- 依存を足すときは、`oss.json` にライセンスを書き、第三者表示は `npm run licenses -- update` で作る（印の間は手で直さない）
- `src/apps/{plc,design,exec}` は、部品を組み合わせた参考例。部品は参考例に依存させず、参考例はアプリに入れない
- `src/` はアプリの画面だけ。部品は `design/ui`、見本は `design/catalog`。画面まるごとの見本は置かない。どのアプリも同じ形になってしまうため
- `design/starter/` は新しいアプリに入るファイル。`npm run new` で作ったアプリの `npm run check` が通ることを確かめる
- 一番上には、ツールがそこに置くことを求めるファイルだけを置く。ほかは `design/` に入れる
- 画面を見て判断できることは文書へ、機械で判定できることは `design/packages/audit/src` へ入れる。このデザインシステムの部品や置き場所に依存する検査だけを `design/scripts/audit-ui.mjs` に書く。AIスロップの規則を変えたら、`design/packages/audit/fixtures/slop-bad.html` と `slop-good.html` も直す

## 終える前に

画面を作った、直したときは、AI自身がここまで済ませてから終える。終えようとすると `design/scripts/stop-gate.mjs` が確かめ、残っていれば差し戻す。

1. `npm run check` を通す
2. `npm run review` で画面を撮る。開いて初めて見える面（詳細、ダイアログ、メニュー）を足したら、開き方を `design/review.config.mjs` に書く
3. 「コードは変わったが、見た目は同じ」に出た画面のうち、動きを変えたものは、自分で操作して確かめてから `npm run review -- motion <id> <変えた動き>` で審査に出す。書くのは変えた事実だけで、理由や意図は書かない
4. 審査役 `ui-reviewer` を呼び、表示された画面の id だけを渡す。自分では採点せず、意図も説明しない
5. `npm run review:record` で記録する。不適合は直し、2 へ戻る。2回目の審査で残ったものは、画像を見せて利用者に判断を求める
6. `npm run verify` が通ったら、審査の結果、「次に直すこと」、残した `ui-original` の理由を報告する。「次に直すこと」は、頼まれたときだけ直す

`npm run review:accept` は、利用者が認めると言ったときだけ使う。`design/review/` の記録とフックの設定を、検査を通すために書き換えない。

## 約束

- 画面の文言、説明、コミットメッセージは日本語。コードの識別子は英語
- コミットの件名は `feat: 〜できるようにする` の形。1文で説明できる単位に分ける
