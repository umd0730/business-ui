# @business-ui/init

今あるプロジェクトか空のフォルダに、選んだ機能だけを足す。**アプリの種類は聞かない。** 画面、画面の枠、ビルドの設定は作らない。
部品を探すコマンド `business-ui` も、このパッケージに入っている。

まだ公開していないので、レジストリの名前では実行しない（`npx business-ui-init` は、同じ名前の別のパッケージを取るおそれがある）。`npm pack` で作った tgz を、アプリの外の道具用フォルダに入れて実行する。

```bash
npm install --prefix ./init-tool <tgzのフォルダ>/business-ui-init-0.1.0.tgz
./init-tool/node_modules/.bin/business-ui-init ./app --features audit,tokens,andon --from <tgzのフォルダ>
cd app && npm install
```

機能を指定せずに端末で実行すると、一覧から選べる。`--dry-run` は、書く予定だけを出す。

| 機能 | 足すもの |
|---|---|
| `audit` | `@business-ui/audit`、`business-ui.audit.config.mjs`（新しく作るときは `review.mode: "agent"`）、`audit:ui`、`audit:screen`、`audit:review:prepare`、`audit:review:record`、`audit:verify` |
| `tokens` | `@business-ui/tokens`、`tailwindcss`、`business-ui.css`（Tailwind CSS v4） |
| `variables` | `@business-ui/tokens`、`business-ui.css`（CSS変数だけ。Tailwind CSS v3 や、Tailwind を使わないアプリ） |
| `andon` | `@business-ui/react`、React。`tokens` も入る |
| `charts` | `@business-ui/react`、React。`tokens` も入る |
| `input` | `@business-ui/input`（依存なし。React は要らない） |
| `guide` | `business-ui/` にAI実装ガイド、部品の分類、推奨OSS一覧。`@business-ui/init`（部品の検索。開発の依存）と `business-ui` の命令。`AGENTS.md` に読み込みと検索の指示 |

- `audit` を入れると、画面を作ったAIとは別のAIの審査まで通す命令が入る。`screen.pages` に手元のデモの画面を書き、手順は [`@business-ui/audit` の README](../audit/README.md) の「独立レビュー」
- 後から機能を足すときは、同じように実行する。入っている機能は `package.json` の `businessUiFeatures` に残る
- `andon` と `charts` は React 19、`tokens` は Tailwind CSS v4 が要る。古い版が入っているプロジェクトでは、何も書かずに止まる
- `tokens` を入れると、`variables` の内容は `tokens` に含まれる
- 自分で書いた内容は上書きしない。`business-ui:start` と `business-ui:end` の間だけを書き直す。印を消したファイルは、以後は書き直さない
- 監査の組を減らすときは、`business-ui.audit.config.mjs` の範囲の外で除く（例: `presets: presets.filter((p) => p !== "tokens")`）
- パッケージはまだ公開していないので、`--from` の tgz を `business-ui/vendor/` に写し、`file:` で参照する。レジストリからは取らない。第三者のライブラリ（検索の `minisearch` など）は npm から取る。もう一度実行したときに `--from` の tgz と写した tgz の中身が違えば、入れ直す命令を知らせる（書き換えない）

## 部品を探す

`guide` を入れたプロジェクトで使う。手元で動き、通信しない。

```bash
npm run -s business-ui -- search "担当者を並べ替える"   # 日本語、英語、複数の言葉、文
npm run -s business-ui -- show sortable-list toast     # 詳細
npm run -s business-ui -- list --category table        # 分類ごとの一覧
```

| 指定 | 内容 |
|---|---|
| `--category <分類>` | `table`、`kpi`、`history`、`ordering` など。`list` の見出しと、見つからないときの表示に一覧が出る |
| `--kind <種類>` | `package`（business-ui の部品）、`oss`、`recipe`（作り方の約束）、`pattern`（業務の組み合わせ） |
| `--status <状態>` | `recommended`、`conditional`、`reference`、`avoid` |
| `--source <提供元>` | `business`、`magic-ui`、`affectui`、`motion-primitives`、`tremor` |
| `--impression`、`--motion`、`--expression`、`--usage`、`--density` | 見た目の5軸（下の表） |
| `--all` | 参考と禁止も出す。指定がなければ出さない |
| `--effects` | 演出も候補に入れる。指定がなければ出さない（下の「実用と演出」） |
| `--intent <意図>` | `showcase`、`monitor`、`input`、`browse`。画面の主な作業に向く候補を先に出す（下の「主な作業から探す」） |
| `--family <系統>`、`--group` | 系統で絞る。系統ごとにもまとめて出す |
| `--limit <件>`、`--json` | 件数と、機械で読む出力 |

`search --json` と `list --json` は `{ results, total, alternates, alternateTotal, hidden, facets, relaxed, references, referenceTotal, referenceAlternates, referenceAlternateTotal, referencesRelaxed, effects: { included, hidden, notice? } }`（`--group` で `groups` も）、`show --json` は部品の配列。1件には、id、日英の名前、用途、避ける用途、利用条件、状態、ライセンス、ライブラリの確認した版と日付、導入の命令、公式の文書、実装例、満たす振る舞いが入る。
ライセンスとライブラリには、導入の命令で直接入るものと必須の依存が出る（`installs: true`）。その先の依存は、各パッケージの LICENSE で確かめる。

`design/ui` を持つプロジェクト（business-ui と `npm run new` のアプリ）では、配布パッケージの代わりに手元の部品を指す。`shadcn add` はこの構成の別名を解決できないので、案内しない。

**`npx business-ui` は使わない。** 入っていないプロジェクトで実行すると、レジストリにある同じ名前の別のパッケージを取るおそれがある。

## 主な作業から探す

```bash
npm run -s business-ui -- search "グラフ" --intent monitor
npm run -s business-ui -- search --intent showcase       # 言葉を省くと、向く候補の一覧
npm run -s business-ui -- list --intent input
```

| 意図 | 向く候補 |
|---|---|
| `showcase` 紹介・体験を見せる | 端末の枠、図解、動く数値、画像の見比べ、背景や文字の演出。演出の部品も候補に入る |
| `monitor` 状態を見張る | 現場表示、時間軸、指標、グラフ、状態と通知 |
| `input` 入力する | 入力欄、選択、並べ替え、確定と取り消し |
| `browse` 探して比べる | 表、一覧、移動、詳しい内容の参照 |

- 言葉を付けると、合う候補を先にして、合わない候補も後ろに残す。言葉を省くと、合う候補だけを、系統が偏らないように並べる
- `showcase` は `--effects` と同じく演出も検索する。API と `batch` は `"effects": false` で外せる
- 参考の外部部品は、これまでどおり別の枠に出る。使う前に利用者に確認する。使う数の決まりはない
- `--json` には `intent` と、候補ごとの `fitsIntent`、`intents`、`display`（`always` 常時、`conditional` 条件付き、`reference` 参照時、`first` 初回）が入る。`batch` と `createSearcher` では `intent` を指定する
- 用途の意図と表示方法は `catalog/intents.json` に、系統ごとの目安と部品ごとの上書きで持つ。分類からの判断で、画面で確かめたものではない

## 見た目で探す

| 軸 | 指定 | 値（日本語でも指定できる） |
|---|---|---|
| 印象 | `--impression` | `refined` 洗練、`modern` モダン、`luxury` 高級感、`minimal` ミニマル |
| 動き | `--motion` | `smooth` 滑らか、`bounce` 弾む、`follow` 追従、`depth` 立体的 |
| 表現 | `--expression` | `glass` ガラス、`gradient` グラデーション、`glow` 発光、`translucent` 透過 |
| 用途 | `--usage` | `dashboard` ダッシュボード、`form` 業務入力、`presentation` プレゼン、`factory` 工場掲示 |
| 情報密度 | `--density` | `dense` 高密度、`standard` 標準、`spacious` ゆったり |

- 「,」はどれか（`--motion smooth,bounce`）、指定を重ねるとすべて（`--motion bounce --motion follow`）
- 検索の文の言葉も条件になる。「おしゃれ」「オシャレ」「かっこいい」「すりガラス」「グラデ」「３Ｄ」のような言い方と表記の揺れは `catalog/facets.json` にある。部品の名前やキーワードそのもの（「数値が変わる動き」）は、条件にしない
- 指定（`--expression` など）は緩めない。満たすものだけを出し、なければ0件
- 文の言葉から読んだ条件は、すべて満たすと確かめた部品（`results`）と、**補欠候補**（`alternates`）に分ける。補欠候補は、言葉は合うが条件を満たすと言えないもので、`unmet`（値が違う軸）と `unverified`（確かめていない軸）を持つ。「シンプルな並べ替え」で並べ替えの部品が消えないようにするため。条件を満たした部品として扱わない
- 参考の外部部品の補欠候補（`referenceAlternates`）は、条件を満たすものがないときだけ出す
- `relaxed` は、条件を満たすものがなく補欠候補だけのこと
- `list` に条件を指定したときも、満たす全件を出す
- 「Magic UI」「AffectUI」「Motion-Primitives」「Tremor」と言うと、その提供元の部品を探す。複数を言えば、そのすべて。言葉の提供元と `--source` が違えば0件
- 値が `不明` は、確かめていないこと。`該当なし` は、確かめて当てはまらないこと。条件では、どちらも当たらない

```bash
npm run -s business-ui -- search "おしゃれなダッシュボード"
npm run -s business-ui -- list --expression ガラス
npm run -s business-ui -- show magicui-globe affectui-button
```

## 扱うライセンス

検索に出る部品、ライブラリ、見本の出典は、MIT、ISC、BSD-2-Clause、BSD-3-Clause、Apache-2.0、OFL-1.1（フォントだけ）のものに限る。一覧の元のリポジトリが検査する。ライブラリが引き込む依存には、これ以外のライセンスが混じることがある（[第三者の権利表示](THIRD_PARTY_NOTICES.md)は配布物の依存だけを載せる）。足す前に、利用するアプリでも確かめる。

## 別の部品体系と、個別の部品

Mantine、HeroUI の部品と、推奨部品と役割が重なる React Aria の部品は、**参考**にして普段の検索には出さない。`--status reference` か `--all` を付けて探す。

ライブラリ名を併記すると、そのライブラリの部品が先に出る（「Mantine ボタン」「shadcn チャート」）。参考の部品を出すには、その場合も `--all` が要る。

```bash
npm run -s business-ui -- search "円グラフ" --status reference
npm run -s business-ui -- search "日付の範囲" --all
npm run -s business-ui -- search "bar list" --source tremor
```

## 外部の参考部品

Magic UI の80件、AffectUI の75件（ほかに AffectUI の見た目違いの版53件）、Motion-Primitives の20件、Tremor Raw の23件を、`catalog/external.json` に持つ。**すべて参考**で、推奨の枠には混ぜず、「参考の外部部品」の枠に出す。

- コードは写していない。出典、固定したコミット、ライセンス、足す依存、導入の命令、このリポジトリで書いた使用例を持つ
- MIT（Tremor Raw は Apache-2.0）で公開されている部品だけを扱う。その公式の一覧の全件を、収録、版違い、除外と理由に分けて `catalog/external-inventory.json` に残す
- 動きと表現は、ソースの行を根拠にする（`show` に出る）。印象、用途、情報密度はソースと公式の説明からの判断。**画面に表示した目視の確認はしていない**
- 使用例は型検査を通るところまで確かめた。部品は実行していないので、見た目、操作、アクセシビリティは、使う側で確かめる
- `design/ui` を持つプロジェクトでは `shadcn add` が使えないので、`show` が「写すファイル」「読み込み先の書き換え」「CSS」「導入」を出す。「入るライブラリ」は導入の命令で入るものだけ（`cn` は `design/ui` にあり、`tailwindcss` はアプリに入っている。`shadcn` はコードを写すだけなので、ライセンスと条件に出す）。一緒に写る部品（shadcn の `button` など）も含む。この手順のとおりに写して型検査が通ることまで `verify:external` で確かめる（CSS を書いた後の見た目は未確認）
- npm の `magic-ui`、`affectui` は別のパッケージ。入れない
- Tremor Raw はレジストリがないので、どの構成でも固定した版のファイルを写す
- レジストリは最新を返す。`npm run verify:external` で、一覧、ソース、依存、文書の URL、使用例の型検査を確かめ直す

## 実用と演出

全部品（業務452件、Magic UI 80件、AffectUI 75件、Motion-Primitives 20件、Tremor Raw 23件の650件）に、用途 `purpose`（`practical` 実用541件、`effect` 演出109件）と系統 `family` を付けている。ライセンスの扱いと、推奨／参考／禁止の区分は、これと別のまま。

- 実用: 状態の知らせ、操作の補助、内容の表示。動きがあっても実用（トースト、長押し、数値の桁送りなど）
- 演出: 装飾と過剰な演出（背景、文字の演出、紙吹雪、カーソル、端末の枠、紹介ページの区画、図解など）
- 既定の `search`、`list`、`--json`、補欠候補は実用だけ。`--effects` で演出も入る。除いた件数は `effects.hidden` と、出力の1行に出る。演出が中心の言葉には、`--effects` を案内する
- `show <id>` は、id を指定すれば演出も出す（【演出】を添える）

## 系統と見本

```bash
npm run -s business-ui -- family                 # 系統の一覧
npm run -s business-ui -- family confirm         # 似た候補、版違い、公式の見本
```

公式の見本は `catalog/samples.json` にリンクだけを持つ（UI Moments、interior.dev、Sonner、Vaul、Motion-Primitives）。配布元、作者、ライセンス、固定したコミット、確認日も同じファイルにある。**コード、画像、動画は写していない。** 外部への接続は、利用者がリンクを開いたときだけ起きる。

## 操作の案を比べて、選ぶ

```bash
npm run -s business-ui -- topics                                 # テーマ8件と案24件
npm run -s business-ui -- preview confirm-delete quantity        # business-ui-preview.html を作る。引数なしは全テーマ
npm run -s business-ui -- preview hold-button --text             # ブラウザを使えないとき（説明と見本のリンク）
npm run -s business-ui -- decide confirm-delete quantity --screen 出荷入力
npm run -s business-ui -- select confirm-delete=undo quantity=number --by user
npm run -s business-ui -- choices --check
```

- プレビューは1ファイルで完結する。案を操作して比べ、動きは「通常、控えめ、なし」を切り替える。画面の下に出る `select` の命令を実行するか、JSON を書き出して、画面に出る `select --from` の命令で取り込む。外部のコードは読み込まない（CSP で禁止）
- プレビューが保存するのは、その画面で押した案だけ。開いたときに選んである保存済みの案は変えない。動きは、切り替えたときだけ、押した案に保存する（端末の「動きを減らす」は表示にだけ効く）。保存済みの案の動きを変えるときは、動きを切り替えて、同じ案の「この案にする」を押す
- `select` で指定しなかった動きと画面名は、前の値を残す。同じ内容の再保存は何も変えない。決まった案の動き、画面名、理由を書き換えるのも `--replace` が要る
- 選択は、プロジェクトの `business-ui.choices.json` に残り、次から `decide` が返す。利用者の選択は AI が上書きできない。変えるには `--replace`
- 進め方は `smart`（既定）、`ask`、`auto`。`business-ui-init --choice-mode` か `choices --mode` で決める
- `decide` と `preview` は、テーマの代わりに部品の id も受ける。案を持たない部品は、`decide` が「聞かない」と返す
- `@business-ui/audit` の `code` は、このファイルの形（`business-ui` が読める条件と同じ。テーマと案の名前は除く）と、AIが選んだ理由の有無を調べる。名前は `choices --check` が調べる（`--mode`、`--animation` とは一緒に使えない）

## まとめて検索する

```bash
npm run -s business-ui -- batch "担当者を並べ替える" "稼働率" "異常履歴"
echo '[{"query":"稼働率"},{"query":"紙吹雪","effects":true},{"command":"list","family":"copy"}]' | npm run -s business-ui -- batch -
```

出力は `{ results: [{ request, ...search --json と同じ項目 }] }`。指定は `command`（`search`、`list`）、`query`、`category`、`kind`、`status`、`source`、`family`、`all`、`effects`、`group`、`limit`、`facets`（`{"motion":["smooth"]}`）。命令の後ろに付けた指定は全件に効き、各件の指定が優先する。`facets` は軸ごとに重なり、同じ軸は各件の指定を使う。値の型は読み替えない（`"false"` は誤り）。どれかが誤っていれば、何も検索せずに終了コード2で止まる。

プログラムからは、読み込みと索引を使い回す。

```js
import { createSearcher } from "@business-ui/init/search"
const searcher = createSearcher()
searcher.search({ query: "稼働率" })
searcher.batch(["異常履歴", { query: "紙吹雪", effects: true }])
```

単発の起動を速くするため、索引は `catalog/index/` に先に作ってある。部品の内容や `bin/search-core.mjs` が索引と違うとき、ICU と Unicode の版が違うときは使わず、その場で作る（結果は同じ）。作り直しは `npm run build:index`。`npm pack` と `build:packages` は、内容が変わった索引だけを作り直し、ICU の版が違うだけでは書き換えない。計測は `npm run bench:search`、結果は `design/bench/`。

カタログの正本は `catalog/components.json`（形式は `components.schema.json`）。版とライセンスは `oss.json`、振る舞いは `parts.json` から合わせて出す。

## tgz を作る

business-ui のリポジトリで実行する。

```bash
npm ci
npm run pack:packages -- <出力先>
```
