# @yumd/business-ui-audit

AIが作った業務画面を、ソースコードと実際の画面の両方から調べる監査。アプリの構成、フレームワーク、部品を問わない。指摘の文は日本語。

公開後、アプリのフォルダで監査パッケージを入れる。`business-ui-init --features audit` を使うと、設定のひな形と npm スクリプトも入る。

```bash
npm install --save-dev --save-exact @yumd/business-ui-audit@0.1.0
```

`--no-install` を付けて、アプリに入れたコマンドを実行する。

```bash
npx --no-install business-ui-audit code src
npx --no-install business-ui-audit screen http://localhost:5173/ http://localhost:5173/orders
npx --no-install business-ui-audit self-test
npx --no-install business-ui-audit verify      # 機械の監査と、独立レビューの最終確認
```

終了コードは、0 が不適合なし、1 が不適合あり、2 が指定の誤りや実行できない状態。調べるファイルや画面が1件もないときは、適合ではなく 2 になる。`components` の組を使うのに、`screens` に当たるファイルが1件もないときも同じ（引数で場所を指定したときは、調べていないことを出力する）。
`screen` と `self-test` は、端末にある Chrome、Edge、Playwright の Chromium を使う。場所は環境変数 `BROWSER_PATH` でも指定できる。ブラウザは同梱しない。

## 規則の組

`code` で使う組を `--preset` か設定で選ぶ。指定しないときは `wording,input,visual`。

| 組 | 調べること | 使う条件 |
|---|---|---|
| `wording` | 日本語の文言。用語の揺れ、空虚な語、設計用語、全角英数字 | 画面の文言が日本語 |
| `input` | `Enter` を扱うファイルで、日本語変換中の判定があるか | どのアプリでも |
| `visual` | 左端の色線、グラデーション、重なったダイアログ | どのアプリでも |
| `tokens` | `@yumd/business-ui-tokens` にない色、余白、影、動き | トークンを入れたアプリだけ |
| `components` | 読み込みと動きを、画面ごとに作っていないか | 共通部品があるアプリ |

行に `audit-ignore` と書くと、その行は調べない（文字列の規則だけ）。

`code` は、プロジェクトに `business-ui.choices.json`（`@yumd/business-ui-init` の操作の案の選択）があれば、組の指定に関係なく、形と、AIが選んだ理由の有無も調べる。仮決めは件数を知らせる。

## 設定

`business-ui.audit.config.mjs`。すべて省ける。

```js
export default {
  code: {
    include: ["src"],           // 調べる場所
    screens: ["src/pages"],     // このうち画面のコード。省くと、調べる場所（引数があれば引数）と同じ
    presets: ["wording", "input", "visual"],
    exclude: ["tokens.css"],
    extraRules: [[/旧システム/, "使わない呼び名"]],
    contrast: undefined,        // @yumd/business-ui-tokens の色名を使うCSS
    builtCss: undefined,        // ビルドしたCSSのフォルダ。指定すると、.tsx .jsx .vue .svelte に書いたクラスがCSSにあるかを調べる
    // 共通部品があるのに画面で自作した場所を調べる
    components: { instead: { button: "自分の Button" }, describe: (use) => `${use} を使う` },
  },
  screen: {
    pages: [{ id: "orders", url: "http://localhost:5173/orders" }],
    // 開いて初めて見える面の開き方。データが変わる操作は書かない
    states: { orders: { 詳細を開く: (page) => page.getByRole("button", { name: "詳細" }).first().click() } },
    ignoreRules: [],            // 指摘しない規則の名前
  },
}
```

意図して残す表現には、要素に `data-ui-original="理由"` を付ける。自作した部品には、`ui-original: 理由` のコメントを書く。

## 独立レビュー

機械の検査で分からないことを、画面を作ったAIとは別のAIに採点してもらう。基準は次の8つで、画面ごとに1〜5点。すべて4点以上で、重い指摘がなければ合格。基準ごとの1〜5点の意味は `criteria.json` にある。どのAIやモデルでも、ファイルを読んで1つの JSON を書ければ審査役になる。APIキーは要らない。

| 基準 | 見ること |
|---|---|
| 文章の必要性 | 表示する文が、判断か操作に要るか |
| AIくさい冗長さ | 現場の言葉で短く書いているか |
| 見た目 | 読みやすく、そろっているか |
| 情報設計 | 最初に知りたいことが先に目に入るか |
| 操作性 | 次の操作と戻り方がわかるか |
| 段階的開示 | 常時、条件付き、参照時、初回の見せ分けが合い、異常、安全、単位が隠れていないか |
| 目的に応じた表現 | 紹介なら第一印象、記憶に残る表現、製品価値と体験が伝わるか。監視や入力なら状態と操作が先に伝わるか |
| 認知負荷・作業分離 | 主な作業が絞れ、項目の多い入力と一覧が分かれているか |

紹介画面では、数値のアニメーションだけに頼らず、製品を使う場面や結果が伝わるかを確かめる。静かな表現も、記憶に残る構成なら評価する。可読性と操作性もあわせて見る。基準の版が変わるため、既存の審査記録があるアプリは更新後に `audit:review:prepare` から審査をやり直す。

```bash
npm run audit:review:prepare   # 手元のデモを起動してから。資料を .business-ui-review/ に作る
# 別の会話か別のAIに「.business-ui-review/PROMPT.md に従って審査して」と頼む
npm run audit:review:record    # .business-ui-review/result.json を検証して business-ui/review.json に記録
npm run audit:verify           # コードの監査、画面の監査、記録の確認
```

不合格なら直して `prepare` からやり直す。画面の構造から見つけた **確認候補**（下の「資料」）には、すべて答える。候補は不適合ではなく、審査役が画面で確かめる。前回の重い指摘は `previous.json` で渡り、直った（fixed）、直っていない（open）、指摘が誤り（withdrawn）のどれかを答えるまで合格しない。何も変えずに fixed にはできない。open にした指摘は書き直さず、その画面の基準を3点以下にする（同じ指摘は増えない）。その指摘が確認候補につながっていれば（`check`）、同じ候補の verdict は problem にする。

### 資料

| ファイル | 中身 |
|---|---|
| `captures/<画面>/*.png`、`*.json` | `screen.pages` の全画面を、明、暗、幅960と、`screen.states` の開いた状態で撮った画像と、表示した全文言。ダイアログなどの覆いがある状態は、見えている範囲だけを撮る |
| `structure/<画面>/*.json` | 撮影ごとの構造。開かずに見える入力欄の数（必須と任意の印、表の中、探す欄を分ける）、占める割合、一覧の位置、続く補足、閉じた所、図や画像の割合。開いた面があれば、その中だけを数える |
| `context.json` | 画面ごとの目的と主な作業（指定がなければ「不明」）、部品の利用（ソースの読み込みと、利用者が選んだ案）、画面をまたぐ同じ文、確認候補 |
| `criteria.json`、`PROMPT.md`、`result.schema.json`、`result.template.json` | 採点の基準、指示、結果の形式 |
| `previous.json` | 前回の指摘 |
| `manifest.json` | 撮影の一覧と、ソース、設定、基準、指示、画像、文言、構造、`context.json` のハッシュ |

### 画面の目的と主な作業

利用者の要件などを書いた文書（`.md` か `.txt`）があれば、その文を引用して指定する。説明を直接は書けない。引用が文書になければ、撮る前に止まる。文書が変われば審査し直す。指定がなければ「不明」のまま渡し、審査役が画面から読み取る。作った側が正当化を書き足さないこと。引用を書いた人は、道具では確かめられない。

```js
review: {
  screens: {
    orders: {
      purpose: { file: "docs/requirements.md", quote: "当日の受付を続けて登録する" },  // 200文字まで
      task: { file: "docs/requirements.md", quote: "一覧で漏れを確かめる" },
    },
  },
}
```

### 確認候補

| 種類 | 出る目安 | 審査役が確かめること |
|---|---|---|
| `many-fields` | 開かずに見える入力欄が7項目以上 | 閉じた代替構成と、常に開く必要があるか。連続して入力する作業は常設でよい |
| `input-and-list` | 入力欄3項目以上と、3件以上の一覧が同じ画面 | 主な作業はどちらか |
| `supplement-run` | 補足の文が3つ以上続く | 参照時や条件付きに移せるか。異常、安全、単位は隠さない |
| `repeated-text` | 12文字以上の同じ本文が、ほかの画面にもある | 毎回見せる必要があるか |
| `text-only` | 入力欄と一覧がなく、図や画像が少なく、本文が200文字以上 | 紹介なら、使う体験が見えるか |

数は見落としを防ぐための目安で、超えても不適合にしない。結果の `checks` に、候補ごとの `verdict`（`problem`、`ok`、`unknown`）、`alternative`（代わりの構成）、`note`（根拠）を書く。`problem` にした候補は、指摘の `check` にその id を書く。構造は機械で数えた目安で、`div` で組んだ一覧や `canvas` の中身は数えない。

### 5基準の版からの移行

前の版（5基準）の合格は、8基準の合格にしない。`verify` は「5基準の版」と知らせて失敗する。新しい tgz に入れ替えたら、`prepare` から審査し直す。

- 未解決の指摘は `previous.json` に入り、回答するまで合格しない
- 実装した会話のIDは引き継ぐ。前の版で作った側は、審査役になれない
- 書き換わった記録は、引き継がずに失敗する
- 署名した記録（`strict`）も、署名し直す。`off` のアプリは変わらない
- 前の版で作った `.business-ui-review/` の資料は、`prepare` で作り直す

### 道具を入れ替えるとき

旧名で導入したアプリは、[init の README](../init/README.md#旧名から移行する) の手順でパッケージ名を移行する。

npm から導入した場合は、監査と `init` を使う版にそろえる。たとえば両方を `0.1.0` にそろえる場合は次のように実行する。

```bash
npm install --save-dev --save-exact @yumd/business-ui-audit@0.1.0 @yumd/business-ui-init@0.1.0
```

手元で同じ版の tgz を詰め直したときは、`business-ui-init` を `--from` で実行すると、写した tgz との違いを知らせる。新しい tgz を `business-ui/vendor/` に写してから入れ直す。

```bash
cp <tgzのフォルダ>/yumd-business-ui-{audit,init}-0.1.0.tgz business-ui/vendor/
npm install --save-dev ./business-ui/vendor/yumd-business-ui-audit-0.1.0.tgz ./business-ui/vendor/yumd-business-ui-init-0.1.0.tgz
```

指示や基準が変われば、前の記録は古くなる。`prepare` から審査し直す。未解決の指摘と実装した会話のIDは引き継ぐので、`business-ui/review.json` は消さない。前の版で作った `.business-ui-review/` には入力した値が残っていることがあるので、`prepare` で作り直すか消す。

`record` は、形の誤り、撮影や画面や基準や確認候補の抜け、資料にない撮影や文言の引用、点と指摘の食い違い、書き換えた資料、資料の後のソースや設定の変更があると記録しない。`verify` は画面を撮り直し、記録と1つでも違えば「古い記録」で失敗する。

### モード

`business-ui.audit.config.mjs` の `review.mode`。省くと `agent`。環境変数 `BUSINESS_UI_REVIEW_MODE` は、厳しくする方向にだけ効く（CIで下限を決める）。

| モード | `verify` が求めるもの | 向き |
|---|---|---|
| `off` | 機械の監査だけ | 審査を使わないアプリ |
| `agent`（既定） | 別の会話の審査の記録 | 普段の開発 |
| `strict` | 信頼するCIが署名した記録 | 出荷の関門 |

**`agent` の限界:** 審査役が別の会話かは、審査役と実装側の自己申告で、道具には確かめられない。会話のIDを偽る、何も直さず指摘を withdrawn にする（理由と回数は記録に残る）、記録を消して前回の指摘をなくす、記録とハッシュを一緒に書き換える、`mode` を下げる、といったことは防げない。防ぎたいときは `strict` を使う。実装側の会話のIDは `--author-session`、環境変数 `BUSINESS_UI_AUTHOR_SESSION`、`CLAUDE_CODE_SESSION_ID`、`CODEX_THREAD_ID` を合わせて記録する（指定しても、環境変数の分は残る）。記録には合格した回の分も含めて新しい50件を残し、そのどれも審査役になれない。

### strict

Ed25519 の秘密鍵を **信頼するCIの秘密の変数だけ** に置き、公開鍵を検証するジョブの環境変数で渡す。公開鍵が設定されていなければ、記録も確認も失敗する。設定ファイルやプロジェクトの中の鍵は使わない。

```bash
openssl genpkey -algorithm ed25519 -out review-key.pem      # プロジェクトの外で作る
openssl pkey -in review-key.pem -pubout -out review-pub.pem
```

CIでは、**すべての手順を `strict` で動かす**。設定ファイルが `agent` のままでも、環境変数で厳しくできる。`$KEY` と `$PUB` は鍵の中身（PEM）。

```bash
export BUSINESS_UI_REVIEW_MODE=strict
npx --no-install business-ui-audit review prepare
#   …CIが呼んだ審査役が .business-ui-review/result.json を書く…
BUSINESS_UI_REVIEW_PRIVATE_KEY="$KEY" npx --no-install business-ui-audit review sign
export BUSINESS_UI_REVIEW_PUBLIC_KEY="$PUB"
npx --no-install business-ui-audit review record .business-ui-review/result.signed.json
npx --no-install business-ui-audit verify
```

`review sign` は、指定がなくても `strict` の条件で調べる。`record` と `verify` は、`BUSINESS_UI_REVIEW_MODE=strict` を付けないと署名を求めない。

CIが作った記録をコミットすると、手元の `agent` の `verify` でも使える（画像を比べるので、撮影環境はCIと同じにする）。実装した会話のIDがない記録は、署名があるものだけを通す。手元に公開鍵があれば署名を確かめ、なければ「署名はここでは確かめていない」と出す。出荷の判断には、公開鍵を持つCIの `strict` の結果を使う。

署名は「この鍵を持つ人がこの結果を認めた」ことだけを示す。強さはCIの運用で決まる。署名するジョブは、自分で呼んだ審査の結果だけに署名し、開発者が持ち込んだ結果に署名しない。審査するブランチのコードから鍵が読めないようにし、監査の道具は固定した版を入れる。画像は OS、フォント、ブラウザで変わるので、`prepare` と `verify` は同じ環境で動かす。

### アダプター（任意）

審査を呼び出すところまで自動にするときは、自分でアダプターを書き、命令で指定する。道具は設定した画面を開くほかに通信せず、画像や秘密を自分では送らない。アダプターは指定したときだけ動き、`verify` からは動かない。結果は `record` と同じ検証を通る（`strict` では署名した結果を返す）。

```js
// my-reviewer.mjs
export default async function review({ prompt, criteria, schema, digest, captures, context, previous }) {
  // captures は [{ id, screen, name, image, text, structure }]（image、text、structure はファイルの場所）。context は context.json の内容
  // 利用者が選んだ審査役を呼ぶ。鍵が要るなら、環境変数などから自分で読む
  return { schema: "business-ui.review-result/2", digest /* … */ }
}
```

```bash
npx --no-install business-ui-audit review run --adapter my-reviewer.mjs
```

### 機微な情報と、安全な撮り方

- 資料には画面の画像と全文言が入る。**架空のデータを使う手元のデモ** を撮る。`localhost`、`127.0.0.1`、`0.0.0.0`、`[::1]`、`*.localhost`、`file:`、`data:` 以外は撮らない。手元と同じ扱いにするホストは `review.allowHosts` に書く
- `review.mode` が `off` でなければ、`prepare` と `verify`（画面の監査を含む）は、画面の外への移動（転送、操作、別のタブ）を要求を送る前に止め、失敗にする。画面が読み込む iframe、フォント、API は止めない。サービスワーカーが代わりに送る要求までは確かめていない。`screen` 命令だけを直接使うときは、どのURLも開く
- `states` には、送信、保存、削除などデータが変わる操作を書かない。道具は操作の中身を確かめない
- 資料のフォルダは、中の `.gitignore` で git から除く。外部のAIへ渡す前に中を確かめる
- 記録 `business-ui/review.json` は画像を持たないが、指摘の理由と画面の文言の引用を持つ
- 構造と `context.json` には、欄やボタンの名前、一覧の見出し、部品の読み込み、要件の引用が入る。`review.mask` の中の名前は出さない（欄の数は数える）。AIが選んだ案の理由と、`data-ui-original` などの作った側の説明は入れない
- 入力欄の値と選んだ値（`input`、`textarea`、`select` の値と、`contenteditable`、`role` が `textbox`、`combobox` などの欄の中身。子孫の要素と、Shadow DOM の `slot` で差し込んだ内容も含む）は、文言、構造、`context.json`、記録のどれにも書かない。画面に見えている値は画像には写る。値が画面のほかの場所にも表示されていれば、そこは本文として文言に入る。closed の Shadow DOM の中は読めないので、そこへ `slot` で差し込んだ内容は本文として入る。欄の値や伏せる内容なら、部品の要素そのものを `review.mask` に書く
- パスワード、確認コード、カード番号の欄（`type="password"` か、`autocomplete` が `*password`、`one-time-code`、`cc-*`）の値は、`prepare` の注意にも使わない。表示に切り替えて文字で見えるときは、画像でも塗る。`autocomplete` のない欄は見分けられないので、`review.mask` に書く
- 前の回の指摘を次の回に渡すときは、画面の文言の引用（`quote`）を外す。指摘の文章は審査役が書いたままなので、後から `mask` を足したときは `previous.json` と記録を確かめる
- メールアドレス、鍵らしい文字列、電話番号らしい数字が画面にあれば `prepare` が知らせる（見つけ漏れはある）。`review.mask` に CSS セレクターを書くと、その場所を画像で塗り、文言にも出さない（外側の要素の読み上げ名は伏せない。題名は `title` を指定したときに伏せる）

```js
review: {
  mode: "agent",
  mask: ["[data-sensitive]"],      // 伏せる場所。毎回変わる表示（乱数、実時刻）もここで
  sources: ["../shared/ui"],       // code.include のほかに、変われば審査し直すもの
  screens: {},                     // 画面の目的と主な作業の引用（上の「画面の目的と主な作業」）
  now: "2027-01-22T10:00:00+09:00", // 撮影で固定する時刻
  views: [{ name: "light", colorScheme: "light", width: 1536, height: 864 }], // 省くと明、暗、幅960
  // locale（ja-JP）、timezone（Asia/Tokyo）、allowHosts
}
```

`code.include` のファイルと、あれば `public`、`index.html`、`business-ui.css`、`business-ui.choices.json`、`package.json`、ロックファイルが「対象のソース」になる。CIで確かめるときは、記録をコミットし、同じ撮影環境で `verify` を動かす。

### 審査で分からないこと

審査役が見るのは画像、文言、構造だけで、取り消し、キーボード操作、読み上げ、動きは確かめない。`screen.pages` と `states` に書いていない画面や状態は撮らない。画面の中で別にスクロールする領域の外側は、文言には入るが画像に写らないことがある。`iframe` と `canvas` の中の文字は文言に入らない。

## 検査の限界

文字列と画面の見た目の検査で、すべての問題を見つけるものではない。業務の正しさ、操作の順番、アクセシビリティの適合は確かめない。
`screen` はページを開き、ボタンにマウスを重ねる。押すのは `states` に書いた操作だけ。本番のデータにつながる画面には向けない。
