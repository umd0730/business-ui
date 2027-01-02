# @yumd/business-ui-init

今あるプロジェクトか空のフォルダに、選んだ機能だけを足す。**アプリの種類は聞かない。** 画面、画面の枠、ビルドの設定は作らない。
部品を探し、デザイン仕様を引くコマンド `business-ui` も、このパッケージに入っている。

### npm公開後に入れる

Node.js 20 以降で、スコープと版を指定して実行する。新しく足す `@yumd/business-ui-*` の依存は、`init` と同じ固定版になる。

```bash
npm exec --package=@yumd/business-ui-init@0.2.0 -- business-ui-init ./app --features audit,tokens,andon
cd app && npm install
```

### 手元の tgz から入れる

公開前の版を試すときは、同じ版の tgz をそろえ、`--from` にそのフォルダを渡す。次の例では、アプリの外の道具用フォルダに `init` を入れて実行する。

```bash
npm install --prefix ./init-tool ./tarballs/yumd-business-ui-init-0.2.0.tgz
./init-tool/node_modules/.bin/business-ui-init ./app --features audit,tokens,andon --from ./tarballs
cd app && npm install
```

### 旧名から移行する

旧名の `@business-ui/<名前>` を使うアプリは、パッケージ名を `@yumd/business-ui-<名前>` に移す。コマンド名は `business-ui`、`business-ui-init`、`business-ui-audit` のまま使える。

1. アプリの `package.json` から、旧名の `audit`、`tokens`、`react`、`input`、`init` の依存宣言を取り除く。`businessUiFeatures` は残す。
2. アプリのソースや設定に自分で書いた `import`、`@import`、`node_modules` への参照を新しいパッケージ名に直す。`/andon` や `/tokens.css` など、名前に続くパスはそのまま使う。
3. 上の手順で新しい `business-ui-init` を実行する。`businessUiFeatures` にない機能は `--features` で指定する。手元の tgz で移行するときは、新しい5件を置いたフォルダを `--from` に指定する。管理対象の `business-ui.css` はこの実行で更新される。
4. `guide` を入れている場合は、残った `business-ui/AI_GUIDE.md`、`business-ui/parts.json`、`business-ui/oss.json` の旧名も直す。アプリで `npm install` を実行し、ビルドと、設定済みの監査を確認する。

### 機能を選ぶ

機能を指定せずに端末で実行すると、一覧から選べる。`--dry-run` は、書く予定だけを出す。

| 機能 | 足すもの |
|---|---|
| `audit` | `@yumd/business-ui-audit`、`business-ui.audit.config.mjs`（新しく作るときは `review.mode: "agent"`）、`audit:ui`、`audit:screen`、`audit:review:prepare`、`audit:review:record`、`audit:verify` |
| `tokens` | `@yumd/business-ui-tokens`、`tailwindcss`、`business-ui.css`（Tailwind CSS v4） |
| `variables` | `@yumd/business-ui-tokens`、`business-ui.css`（CSS変数だけ。Tailwind CSS v3 や、Tailwind を使わないアプリ） |
| `fonts` | `@fontsource-variable/geist`、`@fontsource-variable/geist-mono`、`@fontsource-variable/noto-sans-jp`（OFL-1.1。npm から取得する）、`business-ui.css` の先頭に読み込み。単独でも、`tokens` や `variables` とも組み合わせられる |
| `andon` | `@yumd/business-ui-react`、React。`tokens` も入る |
| `charts` | `@yumd/business-ui-react`、React。`tokens` も入る |
| `input` | `@yumd/business-ui-input`（依存なし。React は要らない） |
| `guide` | `business-ui/` にAI実装ガイド、デザイン仕様（`DESIGN_SPEC.md`）、部品の分類、推奨OSS一覧。`@yumd/business-ui-init`（部品の検索。開発の依存）と `business-ui` の命令。`AGENTS.md` に読み込み、検索、デザイン仕様の参照の指示 |

- `audit` を入れると、画面を作ったAIとは別のAIの審査まで通す命令が入る。`screen.pages` に手元のデモの画面を書き、手順は [`@yumd/business-ui-audit` の README](../audit/README.md) の「独立レビュー」
- 後から機能を足すときも、導入時と同じ方法で実行する。入っている機能は `package.json` の `businessUiFeatures` に残り、既存の依存宣言は保持される
- `andon` と `charts` は React 19、`tokens` は Tailwind CSS v4 が要る。古い版が入っているプロジェクトでは、何も書かずに止まる
- `tokens` を入れると、`variables` の内容は `tokens` に含まれる
- `fonts` は `tokens` がないと書体を当てない。`body` に `font-family` を指定する（実行後の案内に値が出る）。フォントを含むアプリを配るときは、両パッケージの `LICENSE` を添える
- 前の版のガイドが残っているアプリでは、更新のしかたを知らせる。`DESIGN_SPEC.md` は、再実行すると足される
- 自分で書いた内容は上書きしない。`business-ui:start` と `business-ui:end` の間だけを書き直す。印を消したファイルは、以後は書き直さない
- 監査の組を減らすときは、`business-ui.audit.config.mjs` の範囲の外で除く（例: `presets: presets.filter((p) => p !== "tokens")`）
- `--from` を指定すると、新しく足す `@yumd/business-ui-*` の tgz を `business-ui/vendor/` に写し、`file:` で参照する。再実行で写した tgz との違いを見つけたときは、入れ直す命令を表示する
- どちらの方法でも、検索の `minisearch` などの第三者のライブラリは `npm install` で取得する

## デザイン仕様を引く

フォント、色、基礎の値と設計原則を、作る前に確かめる。手元で動き、通信しない。`design/ui` を持つプロジェクトでも同じ。

```bash
npm run -s business-ui -- design                          # 概要、アプリの色6色、参照して作る手順
npm run -s business-ui -- design fonts                    # フォント、大きさ、行間、導入、ライセンス表示
npm run -s business-ui -- design colors --color violet    # アプリの色1つの、全部の役割の値
npm run -s business-ui -- design layout --json            # 機械で読む
```

| 項目 | 内容 |
|---|---|
| `fonts` | 書体の並び、太さ2種、`@fontsource` の導入と読み込み、文字の大きさと行間、和文に使わない書体指定、OFL-1.1 の表示 |
| `colors` | 面、線、文字、アプリの色6色、状態、時間軸、現場表示、shadcn の色名の対応、コントラスト比。`--color <blue\|violet\|wisteria\|white\|azure\|slate>` で1色に絞る |
| `layout` | 余白7段階、寸法、角丸、影、重なり順、画面幅の区切り |
| `motion` | 200msの上限と例外、加減速、長さ、アニメーション、5つの意味、動きを減らす設定 |
| `andon` | 現場表示の色、文字の大きさと読める距離、点滅、画面の約束 |
| `principles` | 引き算、操作の約束、ことば |

- 無指定の `--json` は仕様の全体を返す。知らない項目や色、`colors` 以外での `--color` は終了コード2
- 全項目をまとめた文書は `business-ui/DESIGN_SPEC.md`。パッケージからは `@yumd/business-ui-init/design-spec.json` と `/design-spec.md` で読める
- どれも `design/ui/styles` から `build-design-spec.mjs` が作る。`catalog/design-spec.json` と `guide/DESIGN_SPEC.md` は直接直さず、`npm run build:packages` で作り直す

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
| `--effects` | 強い動きや独創的な装飾を持つ Expressive に絞る（下の「部品の3段階」） |
| `--with-effects` | Standard、Enhanced、Expressive の全段階を候補に入れる。以前の `--effects` の使い方 |
| `--intent <意図>` | `showcase`、`monitor`、`input`、`browse`。画面の主な作業に向く候補を先に出す（下の「主な作業から探す」） |
| `--focus <役割>` | `--intent showcase` と併用し、`first-impression` または `experience` に絞る |
| `--family <系統>`、`--group` | 系統で絞る。系統ごとにもまとめて出す |
| `--limit <件>`、`--json` | 件数と、機械で読む出力 |

`search --json` と `list --json` は `{ results, total, alternates, alternateTotal, hidden, facets, relaxed, references, referenceTotal, referenceAlternates, referenceAlternateTotal, referencesRelaxed, effects: { mode, included, hidden, notice? } }`（`--group` で `groups` も）、`show --json` は部品の配列。1件には、id、日英の名前、段階 `tier`、用途、避ける用途、利用条件、状態、ライセンス、ライブラリの確認した版と日付、導入の命令、公式の文書、実装例、満たす振る舞いが入る。
ライセンスとライブラリには、導入の命令で直接入るものと必須の依存が出る（`installs: true`）。その先の依存は、各パッケージの LICENSE で確かめる。

`design/ui` を持つプロジェクト（business-ui と `npm run new` のアプリ）では、配布パッケージの代わりに手元の部品を指す。`shadcn add` はこの構成の別名を解決できないので、案内しない。

**`npx business-ui` は使わない。** 入っていないプロジェクトで実行すると、レジストリにある同じ名前の別のパッケージを取るおそれがある。

## 主な作業から探す

```bash
npm run -s business-ui -- search "グラフ" --intent monitor
npm run -s business-ui -- search --intent showcase
npm run -s business-ui -- search "背景" --intent showcase --focus first-impression
npm run -s business-ui -- search "動画" --intent showcase --focus experience
npm run -s business-ui -- list --intent input
```

| 意図 | 向く候補 |
|---|---|
| `showcase` 紹介・体験を見せる | 第一印象は文字の演出、背景、図解。製品体験は端末の枠、デモ動画、比較や触れる見本 |
| `monitor` 状態を見張る | 現場表示、時間軸、指標、グラフ、状態と通知 |
| `input` 入力する | 入力欄、選択、並べ替え、確定と取り消し |
| `browse` 探して比べる | 表、一覧、移動、詳しい内容の参照 |

- 言葉を付けると、合う候補を先にして、合わない候補も後ろに残す。言葉を省くと、合う候補だけを、系統が偏らないように並べる
- `showcase` は全段階を検索し、第一印象と製品体験にそれぞれ `--limit` を適用する。参考の外部部品は各枠で利用者の確認を案内する。通常の操作は、操作に合う検索語と `input`、`browse` などを使って別に探す
- `--json` には `intent` と、候補ごとの `fitsIntent`、`intents`、`display`（`always` 常時、`conditional` 条件付き、`reference` 参照時、`first` 初回）が入る。紹介の候補は `showcaseRole` も持つ
- `showcase` の JSON では、従来の `results` と `references` に加え、`showcase` 配列の各枠に `role`、`label`、`results`、`references`、補欠と件数が入る。`batch` と `createSearcher` では `{ "intent": "showcase", "focus": "experience" }` のように指定する
- 用途の意図、表示方法、紹介での優先候補は `catalog/intents.json` にある。分類はカタログの説明と根拠からの判断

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

## 部品の3段階

カタログ650件を、主な用途と表現で分類する。参考部品の承認、ライセンス、導入の条件も確認する。

| 段階と `tier` の値 | 件数 | 分類の目安 |
|---|---:|---|
| Standard（`standard`） | 443 | 基本的な表示、情報整理、入力、操作。通常の押下やフォーカスの反応を含む |
| Enhanced（`enhanced`） | 117 | 変化や位置関係を伝える動き、並べ替え、状態遷移、数値の桁送り、比較やデモの枠 |
| Expressive（`expressive`） | 90 | 見せることが中心の強い動きや独創的な装飾。紙吹雪、流れる文字、点描の地図など |

通常の `search`、`list`、`family` は Standard と Enhanced が対象。`--effects` は Expressive に絞り、`--with-effects` は全段階を対象にする。指定は補欠候補と JSON にも適用する。`--all` は推奨・参考・禁止の表示に関する指定。出さなかった Expressive の件数は `effects.hidden`、対象段階は `effects.mode`（`practical`、`expressive`、`all`）で確認できる。`show <id>` や `preview <id>` では、検索の段階に関係なく指定した部品を参照できる。

以前の `--effects` のように演出を実用候補へ追加する検索は `--with-effects` に置き換える。API と `batch` の `"effects": true` も演出専用になったため、追加動作には `"withEffects": true` を指定する。紹介の既定から演出を外す指定は `"effects": false` または `"withEffects": false`。CLI で製品体験だけを探す場合は `--focus experience` を使う。候補の `purpose` は従来の値を互換用に返す。段階による絞り込みには `tier` を使う。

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
- `@yumd/business-ui-audit` の `code` は、このファイルの形（`business-ui` が読める条件と同じ。テーマと案の名前は除く）と、AIが選んだ理由の有無を調べる。名前は `choices --check` が調べる（`--mode`、`--animation` とは一緒に使えない）

## まとめて検索する

```bash
npm run -s business-ui -- batch "担当者を並べ替える" "稼働率" "異常履歴"
echo '[{"query":"稼働率"},{"query":"紙吹雪","effects":true},{"query":"利用者の声","intent":"showcase","focus":"experience"},{"command":"list","source":"magic-ui","withEffects":true}]' | npm run -s business-ui -- batch -
```

出力は `{ results: [{ request, ...search --json と同じ項目 }] }`。指定は `command`（`search`、`list`）、`query`、`category`、`kind`、`status`、`source`、`family`、`all`、`effects`、`withEffects`、`intent`、`focus`、`group`、`limit`、`facets`（`{"motion":["smooth"]}`）。

- `effects: true` は Expressive だけ、`withEffects: true` は全段階を対象にする。検索語も意図も属性も指定せずに全段階を見る場合は、`command: "list"`（CLI では `list --with-effects`）を使う。参考の外部部品を一覧に出すには `source` か `all` を指定する。
- `intent: "showcase"` は紹介の2枠を出す。`focus` で `first-impression` または `experience` に絞れる。
- 命令の後ろに付けた指定は全件に効き、各件の指定が優先する。`facets` は軸ごとに重なり、同じ軸は各件の指定を使う。値の型は読み替えない（`"false"` は誤り）。どれかが誤っていれば、何も検索せずに終了コード2で止まる。

プログラムからは、読み込みと索引を使い回す。

```js
import { createSearcher } from "@yumd/business-ui-init/search"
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
