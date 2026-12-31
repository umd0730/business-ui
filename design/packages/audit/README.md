# @business-ui/audit

AIが作った業務画面を、ソースコードと実際の画面の両方から調べる監査。アプリの構成、フレームワーク、部品を問わない。指摘の文は日本語。

パッケージはまだ公開していない。tgz から入れたプロジェクトで実行する。`--no-install` は、入っていないときにレジストリの同じ名前のパッケージを実行しないための指定。

```bash
npx --no-install business-ui-audit code src
npx --no-install business-ui-audit screen http://localhost:5173/ http://localhost:5173/orders
npx --no-install business-ui-audit self-test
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
| `tokens` | `@business-ui/tokens` にない色、余白、影、動き | トークンを入れたアプリだけ |
| `components` | 読み込みと動きを、画面ごとに作っていないか | 共通部品があるアプリ |

行に `audit-ignore` と書くと、その行は調べない（文字列の規則だけ）。

`code` は、プロジェクトに `business-ui.choices.json`（`@business-ui/init` の操作の案の選択）があれば、組の指定に関係なく、形と、AIが選んだ理由の有無も調べる。仮決めは件数を知らせる。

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
    contrast: undefined,        // @business-ui/tokens の色名を使うCSS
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

## 検査の限界

文字列と画面の見た目の検査で、すべての問題を見つけるものではない。業務の正しさ、操作の順番、アクセシビリティの適合は確かめない。
`screen` はページを開き、ボタンにマウスを重ねる。押すのは `states` に書いた操作だけ。本番のデータにつながる画面には向けない。
