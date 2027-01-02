<!-- 正本の design/ui/styles から作る（business-ui の npm run build:packages）。直接直さない -->
# デザイン仕様

業務アプリの画面に使うフォント、色、寸法、動きと、設計原則。画面を作る、直すAIが、作る前に読む。
同じ内容を `npm run -s business-ui -- design <fonts|colors|layout|motion|andon|principles>` でも引ける。機械で読むときは `--json`。

## 参照して作る手順

1. フォント、色、余白、寸法、角丸、影、動きの仕様を確認する（`fonts`、`colors`、`layout`、`motion`。現場に掲示する画面は `andon` も）
2. フォントを決める。`@fontsource` が入っているかを `package.json` で確かめ、なければ `--features fonts` か手動で入れる。太さは標準と太字だけ。和文に使わない書体指定を避け、OFL-1.1 の表示を残す
3. 色を決める。面、線、文字は無彩色。アプリの色を6色から1つ選んで `<html data-color="…">` に付け、明暗を固定するなら `<html data-theme="…">`。状態の色と現場表示の色は分け、主ボタンは1画面に1つ。shadcn の色名は置き換える
4. 書き方を、入っているものに合わせる。`tokens` は Tailwind のトークン名のクラス、`variables` は CSS 変数。どちらもなければ、`design --json` か `DESIGN_SPEC.md` の値をプロジェクトのスタイルに写す
5. 色を直したら `npx --no-install business-ui-audit contrast <CSS>` でコントラスト比と色の近さを確かめ、`audit:ui`、`audit:screen`、独立レビュー、`audit:verify` へ進む

## 書き方

- `tokens`（Tailwind CSS v4）: tokens.css を読み込むと、トークン名がクラスになる。例: bg-surface、text-text-muted、border-border-control、p-4、h-control、rounded-control、shadow-surface、z-menu
- `variables`: variables.css を読み込むと、CSS変数になる。例: var(--color-surface)、var(--spacing-4)
- トークンなし: トークンを入れないプロジェクトでは、ここにある値をプロジェクトの変数に写す

## フォント

| 用途 | トークン | フォントの並び |
|---|---|---|
| 画面の全部の文字 | `--font-sans` | `"Geist Variable", "Geist", "Noto Sans JP Variable", "BIZ UDPGothic", "Yu Gothic UI", "Meiryo UI", "Noto Sans CJK JP", sans-serif` |
| 見本のコードだけに使う。画面の数値には使わない | `--default-mono-font-family` | `"Geist Mono Variable", "Geist Mono", "Noto Sans JP Variable", "BIZ UDPGothic", "Yu Gothic UI", "Meiryo UI", "Noto Sans CJK JP", monospace` |

太さは `font-normal`（400） と `font-bold`（700） の2種だけ。太さは標準（400）と太字（700）の2種類に絞る。可変フォントでも中間の太さは使わず、見出しと本文の差をそろえる。

### 導入と読み込み

| パッケージ | 版 | 受け持つ文字 | 太さ | ライセンス |
|---|---|---|---|---|
| `@fontsource-variable/geist` | `^6.0.0` | 英数字、記号（本文） | 可変（400・700を使用） | OFL-1.1 |
| `@fontsource-variable/geist-mono` | `^6.0.0` | 英数字、記号（コード見本） | 可変（400・700を使用） | OFL-1.1 |
| `@fontsource-variable/noto-sans-jp` | `^6.0.0` | 和文 | 可変（400・700を使用） | OFL-1.1 |

`business-ui-init` で入れるか、手動で入れる。フォントのファイルは business-ui のパッケージに同梱していない。

```bash
npx --no-install business-ui-init . --features fonts   # tgz から入れたアプリは --from <tgzのフォルダ> を足す
npm install
npm install @fontsource-variable/geist@^6.0.0 @fontsource-variable/geist-mono@^6.0.0 @fontsource-variable/noto-sans-jp@^6.0.0   # 手動で入れるとき
```

CSS の先頭で読み込む。`@import` は、ほかの規則より前に置く。

```css
@import "@fontsource-variable/geist/index.css";
@import "@fontsource-variable/geist-mono/index.css";
@import "@fontsource-variable/noto-sans-jp/index.css";

/* tokens（base.css）を使うアプリでは、次の指定は要らない */
body { font-family: "Geist Variable", "Geist", "Noto Sans JP Variable", "BIZ UDPGothic", "Yu Gothic UI", "Meiryo UI", "Noto Sans CJK JP", sans-serif; }
```

### ライセンスの表示

- `@fontsource-variable/geist`（OFL-1.1）: フォントのファイルを含むアプリを配るときは、node_modules/@fontsource-variable/geist/LICENSE（著作権表示と OFL-1.1 の全文）を添える。フォントだけを売らない
- `@fontsource-variable/geist-mono`（OFL-1.1）: フォントのファイルを含むアプリを配るときは、node_modules/@fontsource-variable/geist-mono/LICENSE（著作権表示と OFL-1.1 の全文）を添える。フォントだけを売らない
- `@fontsource-variable/noto-sans-jp`（OFL-1.1）: フォントのファイルを含むアプリを配るときは、node_modules/@fontsource-variable/noto-sans-jp/LICENSE（著作権表示と OFL-1.1 の全文）を添える。フォントだけを売らない

### 文字の大きさと行間

| クラス | 大きさ | 行間 | 字間 | 用途 |
|---|---|---|---|---|
| `text-axis` | `0.75rem（12px）` | 1.4 | 0 | 12px グラフの目盛り専用 |
| `text-body` | `0.875rem（14px）` | 1.65 | 0 | 14px 本文、表、操作部品 |
| `text-heading` | `1rem（16px）` | 1.4 | 0 | 16px 画面名、領域の見出し |
| `text-figure` | `2rem（32px）` | 1.2 | -0.02em | 32px 画面の主題となる数値 |
| `text-touch` | `2rem（32px）` | 1.3 | 0 | 32px 現場の操作画面だけ |
| `text-andon-name` | `min(6cqh, 3.4cqw)` | 1.2 | 0 | 設備名、状態。1080pxで65px。読める距離の目安は 画面の高さ × 13 |
| `text-andon-number` | `min(12cqh, 9cqw)` | 1 | 0 | 経過時間、計画、実績。1080pxで130px。読める距離の目安は 画面の高さ × 29 |
| `text-andon-hero` | `min(36cqh, 20cqw)` | 1 | 0 | 画面の主題。1画面に1つ。1080pxで389px。読める距離の目安は 画面の高さ × 87 |

### 組み方

| 指定 | 対象 | 理由 |
|---|---|---|
| `font-variant-numeric: tabular-nums` | 全体 | 数字の桁をそろえる |
| `letter-spacing: 0` | 全体 | 和文の字間を変えない |
| `line-break: strict` | 全体 | 禁則を厳しくする |
| `overflow-wrap: anywhere` | 全体 | 長い型番が枠からはみ出さない |
| `word-break: auto-phrase` | 見出し（h1、h2、h3、th） | 文節の途中で改行しない。未対応のブラウザでは通常の改行になる |

### 和文に使わない書体指定

`italic`、`uppercase`、`tracking-*`、`font-thin`、`font-light`、`font-medium`、`font-semibold`、`font-extrabold`、`font-black`。和文には斜体と大文字がなく、字間を変えると読みにくい。太さは2種類だけ。主題の数値の字間は text-figure が持つ。

## 色

- 画面の約9割は、わずかに青い無彩色。面、線、文字と、主ボタン以外のボタンに使う
- 色は、アプリの色1つと、状態の色だけを使う。赤、黄、緑は状態のために分け、アプリの色と混ぜない
- 主ボタンの塗りは1画面に1つ
- 色だけで伝えず、形か言葉を併用する
- 値は oklch() で書き、light-dark(ライト, ダーク) で明暗の両方を1か所に決める
- 明暗は端末の設定に従う。固定するときは `<html data-theme="light">` か `<html data-theme="dark">`

### 面

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `bg` | `oklch(0.955 0.004 255)` | `oklch(0.145 0.006 260)` | 外枠、ナビ |
| `surface` | `oklch(1 0 0)` | `oklch(0.19 0.007 260)` | 作業領域 |
| `raised` | `oklch(1 0 0)` | `oklch(0.285 0.01 260)` | メニュー、ダイアログ、つまみ |
| `knob` | `oklch(1 0 0)` | `oklch(0.9 0.005 260)` | 量を動かすつまみ |
| `hover` | `oklch(0.962 0.004 255)` | `oklch(0.235 0.008 260)` | ホバー、切り替えの溝 |
| `trace` | `oklch(0.62 0.15 254 / 0.24)` | `oklch(0.7 0.13 254 / 0.34)` | 取り消しで戻った場所 |
| `scrim` | `oklch(0.2 0.01 260 / 0.24)` | `oklch(0.08 0.01 260 / 0.6)` | モーダルの背後 |

### 線

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `border` | `oklch(0.935 0.004 255)` | `oklch(0.265 0.008 260)` | 罫線、領域の境界 |
| `border-strong` | `oklch(0.875 0.008 258)` | `oklch(0.36 0.012 260)` | ボタン、浮いた面、見出しの下 |
| `border-control` | `oklch(0.62 0.018 258)` | `oklch(0.58 0.018 258)` | 入力欄の枠。背景と3:1以上 |

### 文字

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `text` | `oklch(0.21 0.012 260)` | `oklch(0.945 0.002 90)` | 本文、値、見出し |
| `text-muted` | `oklch(0.5 0.014 258)` | `oklch(0.72 0.014 258)` | 見出し、単位、目盛り、選んでいない選択肢 |
| `text-disabled` | `oklch(0.64 0.003 90)` | `oklch(0.55 0.003 90)` | 押せない部品の文字 |

### アプリの色

6色から1つ選ぶ。どれも、状態を表す色と紛れない。

| `data-color` | 色 | 向くアプリ | 主ボタン（ライト / ダーク） | 線と印（ライト / ダーク） |
|---|---|---|---|---|
| `blue` | 青。初期値 | 迷ったとき | `oklch(0.525 0.168 254)` / `oklch(0.77 0.118 254)` | `oklch(0.525 0.168 254)` / `oklch(0.77 0.118 254)` |
| `violet` | 菫。青みの紫 | 青のアプリと見分けたいとき | `oklch(0.54 0.18 288)` / `oklch(0.77 0.124 288)` | `oklch(0.54 0.18 288)` / `oklch(0.77 0.124 288)` |
| `wisteria` | 藤色。淡い塗りに濃い文字。枠で縁を見せる | やわらかい印象にしたいとき | `oklch(0.81 0.09 290)` / `oklch(0.85 0.078 290)` | `oklch(0.53 0.1 290)` / `oklch(0.77 0.09 290)` |
| `white` | 白。白い塗りに、青の枠と文字。選んだ印は青で塗る | 画面をできるだけ軽くしたいとき。主ボタンは控えめになる | `oklch(1 0 0)` / `oklch(0.96 0.01 250)` | `oklch(0.525 0.147 250)` / `oklch(0.77 0.12 250)` |
| `azure` | 縹（はなだ）。落ち着いた青 | 落ち着いた青にしたいとき | `oklch(0.48 0.1 242)` / `oklch(0.75 0.085 242)` | `oklch(0.48 0.1 242)` / `oklch(0.75 0.085 242)` |
| `slate` | 藍鼠（あいねず）。灰色に近い青 | 図やグラフの色を主役にしたいとき | `oklch(0.45 0.05 250)` / `oklch(0.75 0.043 250)` | `oklch(0.45 0.05 250)` / `oklch(0.75 0.043 250)` |

#### アプリの色 blue（青）

初期値。向くアプリ: 迷ったとき。

```html
<html data-color="blue">
<!-- 初期値なので、data-color は省略できる -->
```

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `brand` | `oklch(0.525 0.168 254)` | `oklch(0.77 0.118 254)` | 線、文字、選んだ印 |
| `brand-hover` | `oklch(0.475 0.152 254)` | `oklch(0.83 0.086 254)` | brand のホバー |
| `brand-active` | `oklch(0.425 0.136 254)` | `oklch(0.71 0.136 254)` | brand を押した瞬間 |
| `selected` | `oklch(0.95 0.023 254)` | `oklch(0.29 0.045 254)` | 選択中のセル、行の淡い面 |
| `primary` | `oklch(0.525 0.168 254)` | `oklch(0.77 0.118 254)` | 主ボタンの塗り |
| `primary-hover` | `oklch(0.475 0.152 254)` | `oklch(0.83 0.086 254)` | 主ボタンのホバー |
| `primary-active` | `oklch(0.425 0.136 254)` | `oklch(0.71 0.136 254)` | 主ボタンを押した瞬間 |
| `primary-border` | `transparent` | `transparent` | 主ボタンの枠。淡い塗りの縁を見せる |
| `on-primary` | `oklch(1 0 0)` | `oklch(0.2 0.002 90)` | 主ボタンの文字 |
| `check` | `oklch(0.525 0.168 254)` | `oklch(0.77 0.118 254)` | チェック、入と切、選んだ日の塗り |
| `check-border` | `transparent` | `transparent` | チェックの枠 |
| `on-check` | `oklch(1 0 0)` | `oklch(0.2 0.002 90)` | チェックの印 |
| `focus` | `oklch(0.525 0.168 254)` | `oklch(0.77 0.118 254)` | キーボードフォーカスの枠 |

#### アプリの色 violet（菫）

青みの紫。向くアプリ: 青のアプリと見分けたいとき。

```html
<html data-color="violet">
```

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `brand` | `oklch(0.54 0.18 288)` | `oklch(0.77 0.124 288)` | 線、文字、選んだ印 |
| `brand-hover` | `oklch(0.49 0.18 288)` | `oklch(0.83 0.088 288)` | brand のホバー |
| `brand-active` | `oklch(0.44 0.18 288)` | `oklch(0.71 0.144 288)` | brand を押した瞬間 |
| `selected` | `oklch(0.95 0.025 288)` | `oklch(0.29 0.045 288)` | 選択中のセル、行の淡い面 |
| `primary` | `oklch(0.54 0.18 288)` | `oklch(0.77 0.124 288)` | 主ボタンの塗り |
| `primary-hover` | `oklch(0.49 0.18 288)` | `oklch(0.83 0.088 288)` | 主ボタンのホバー |
| `primary-active` | `oklch(0.44 0.18 288)` | `oklch(0.71 0.144 288)` | 主ボタンを押した瞬間 |
| `primary-border` | `transparent` | `transparent` | 主ボタンの枠。淡い塗りの縁を見せる |
| `on-primary` | `oklch(1 0 0)` | `oklch(0.2 0.002 90)` | 主ボタンの文字 |
| `check` | `oklch(0.54 0.18 288)` | `oklch(0.77 0.124 288)` | チェック、入と切、選んだ日の塗り |
| `check-border` | `transparent` | `transparent` | チェックの枠 |
| `on-check` | `oklch(1 0 0)` | `oklch(0.2 0.002 90)` | チェックの印 |
| `focus` | `oklch(0.54 0.18 288)` | `oklch(0.77 0.124 288)` | キーボードフォーカスの枠 |

#### アプリの色 wisteria（藤色）

淡い塗りに濃い文字。枠で縁を見せる。向くアプリ: やわらかい印象にしたいとき。

```html
<html data-color="wisteria">
```

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `brand` | `oklch(0.53 0.1 290)` | `oklch(0.77 0.09 290)` | 線、文字、選んだ印 |
| `brand-hover` | `oklch(0.475 0.152 254)` | `oklch(0.83 0.086 254)` | brand のホバー |
| `brand-active` | `oklch(0.425 0.136 254)` | `oklch(0.71 0.136 254)` | brand を押した瞬間 |
| `selected` | `oklch(0.95 0.025 290)` | `oklch(0.29 0.045 290)` | 選択中のセル、行の淡い面 |
| `primary` | `oklch(0.81 0.09 290)` | `oklch(0.85 0.078 290)` | 主ボタンの塗り |
| `primary-hover` | `oklch(0.77 0.09 290)` | `oklch(0.9 0.051 290)` | 主ボタンのホバー |
| `primary-active` | `oklch(0.73 0.09 290)` | `oklch(0.78 0.09 290)` | 主ボタンを押した瞬間 |
| `primary-border` | `oklch(0.65 0.09 290)` | `oklch(0.85 0.078 290)` | 主ボタンの枠。淡い塗りの縁を見せる |
| `on-primary` | `oklch(0.27 0.05 290)` | `oklch(0.2 0.002 90)` | 主ボタンの文字 |
| `check` | `oklch(0.81 0.09 290)` | `oklch(0.85 0.078 290)` | チェック、入と切、選んだ日の塗り |
| `check-border` | `oklch(0.65 0.09 290)` | `oklch(0.85 0.078 290)` | チェックの枠 |
| `on-check` | `oklch(0.27 0.05 290)` | `oklch(0.2 0.002 90)` | チェックの印 |
| `focus` | `oklch(0.53 0.1 290)` | `oklch(0.77 0.09 290)` | キーボードフォーカスの枠 |

#### アプリの色 white（白）

白い塗りに、青の枠と文字。選んだ印は青で塗る。向くアプリ: 画面をできるだけ軽くしたいとき。主ボタンは控えめになる。

```html
<html data-color="white">
```

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `brand` | `oklch(0.525 0.147 250)` | `oklch(0.77 0.12 250)` | 線、文字、選んだ印 |
| `brand-hover` | `oklch(0.475 0.152 254)` | `oklch(0.83 0.086 254)` | brand のホバー |
| `brand-active` | `oklch(0.425 0.136 254)` | `oklch(0.71 0.136 254)` | brand を押した瞬間 |
| `selected` | `oklch(0.95 0.023 250)` | `oklch(0.29 0.045 250)` | 選択中のセル、行の淡い面 |
| `primary` | `oklch(1 0 0)` | `oklch(0.96 0.01 250)` | 主ボタンの塗り |
| `primary-hover` | `oklch(0.975 0.012 250)` | `oklch(1 0 0)` | 主ボタンのホバー |
| `primary-active` | `oklch(0.955 0.02 250)` | `oklch(0.88 0.02 250)` | 主ボタンを押した瞬間 |
| `primary-border` | `oklch(0.525 0.147 250)` | `oklch(0.96 0.01 250)` | 主ボタンの枠。淡い塗りの縁を見せる |
| `on-primary` | `oklch(0.525 0.147 250)` | `oklch(0.36 0.09 250)` | 主ボタンの文字 |
| `check` | `oklch(0.525 0.147 250)` | `oklch(0.77 0.12 250)` | チェック、入と切、選んだ日の塗り |
| `check-border` | `transparent` | `transparent` | チェックの枠 |
| `on-check` | `oklch(1 0 0)` | `oklch(0.2 0.002 90)` | チェックの印 |
| `focus` | `oklch(0.525 0.147 250)` | `oklch(0.77 0.12 250)` | キーボードフォーカスの枠 |

#### アプリの色 azure（縹（はなだ））

落ち着いた青。向くアプリ: 落ち着いた青にしたいとき。

```html
<html data-color="azure">
```

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `brand` | `oklch(0.48 0.1 242)` | `oklch(0.75 0.085 242)` | 線、文字、選んだ印 |
| `brand-hover` | `oklch(0.42 0.09 242)` | `oklch(0.81 0.068 242)` | brand のホバー |
| `brand-active` | `oklch(0.37 0.08 242)` | `oklch(0.69 0.085 242)` | brand を押した瞬間 |
| `selected` | `oklch(0.95 0.02 242)` | `oklch(0.29 0.045 242)` | 選択中のセル、行の淡い面 |
| `primary` | `oklch(0.48 0.1 242)` | `oklch(0.75 0.085 242)` | 主ボタンの塗り |
| `primary-hover` | `oklch(0.42 0.09 242)` | `oklch(0.81 0.068 242)` | 主ボタンのホバー |
| `primary-active` | `oklch(0.37 0.08 242)` | `oklch(0.69 0.085 242)` | 主ボタンを押した瞬間 |
| `primary-border` | `transparent` | `transparent` | 主ボタンの枠。淡い塗りの縁を見せる |
| `on-primary` | `oklch(1 0 0)` | `oklch(0.2 0.002 90)` | 主ボタンの文字 |
| `check` | `oklch(0.48 0.1 242)` | `oklch(0.75 0.085 242)` | チェック、入と切、選んだ日の塗り |
| `check-border` | `transparent` | `transparent` | チェックの枠 |
| `on-check` | `oklch(1 0 0)` | `oklch(0.2 0.002 90)` | チェックの印 |
| `focus` | `oklch(0.48 0.1 242)` | `oklch(0.75 0.085 242)` | キーボードフォーカスの枠 |

#### アプリの色 slate（藍鼠（あいねず））

灰色に近い青。向くアプリ: 図やグラフの色を主役にしたいとき。

```html
<html data-color="slate">
```

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `brand` | `oklch(0.45 0.05 250)` | `oklch(0.75 0.043 250)` | 線、文字、選んだ印 |
| `brand-hover` | `oklch(0.39 0.045 250)` | `oklch(0.81 0.034 250)` | brand のホバー |
| `brand-active` | `oklch(0.34 0.04 250)` | `oklch(0.69 0.043 250)` | brand を押した瞬間 |
| `selected` | `oklch(0.95 0.01 250)` | `oklch(0.29 0.023 250)` | 選択中のセル、行の淡い面 |
| `primary` | `oklch(0.45 0.05 250)` | `oklch(0.75 0.043 250)` | 主ボタンの塗り |
| `primary-hover` | `oklch(0.39 0.045 250)` | `oklch(0.81 0.034 250)` | 主ボタンのホバー |
| `primary-active` | `oklch(0.34 0.04 250)` | `oklch(0.69 0.043 250)` | 主ボタンを押した瞬間 |
| `primary-border` | `transparent` | `transparent` | 主ボタンの枠。淡い塗りの縁を見せる |
| `on-primary` | `oklch(1 0 0)` | `oklch(0.2 0.002 90)` | 主ボタンの文字 |
| `check` | `oklch(0.45 0.05 250)` | `oklch(0.75 0.043 250)` | チェック、入と切、選んだ日の塗り |
| `check-border` | `transparent` | `transparent` | チェックの枠 |
| `on-check` | `oklch(1 0 0)` | `oklch(0.2 0.002 90)` | チェックの印 |
| `focus` | `oklch(0.45 0.05 250)` | `oklch(0.75 0.043 250)` | キーボードフォーカスの枠 |

### 状態

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `danger` | `oklch(0.52 0.19 27)` | `oklch(0.77 0.125 27)` | 停止、削除、入力エラー |
| `danger-subtle` | `oklch(0.962 0.017 27)` | `oklch(0.29 0.05 27)` | 危険を伝える淡い面。入力エラーの背景 |
| `warning` | `oklch(0.49 0.1 65)` | `oklch(0.82 0.115 80)` | 注意、期限超過 |
| `range` | `oklch(0.955 0.025 165)` | `oklch(0.285 0.03 168)` | 管理値の範囲。測定値がこの帯の中にあれば正常 |

### 時間軸の設備の状態

意味は現場表示と同じ。机の上で見るため淡くする。

| 名前 | ライト | ダーク | 用途 |
|---|---|---|---|
| `state-run` | `oklch(0.93 0.04 168)` | `oklch(0.32 0.045 170)` | 運転の帯 |
| `state-stop` | `oklch(0.57 0.195 29)` | `oklch(0.58 0.19 29)` | 停止の帯 |
| `state-call` | `oklch(0.86 0.14 90)` | `oklch(0.8 0.14 90)` | 呼び出しの帯 |
| `state-setup` | `oklch(0.72 0.085 258)` | `oklch(0.5 0.1 256)` | 段取りの帯。縦の線の模様を重ねる |
| `state-off` | `oklch(0.93 0.005 260)` | `oklch(0.27 0.008 260)` | 稼働予定なしの帯 |
| `on-stop` | `oklch(1 0 0)` | `oklch(1 0 0)` | 停止の帯の上の文字 |
| `on-call` | `oklch(0.22 0.01 90)` | `oklch(0.2 0.01 90)` | 呼び出しの帯の上の文字 |

### 現場表示（アンドン）

| 名前 | 値（明暗で同じ） | 用途 |
|---|---|---|
| `andon-base` | `oklch(0.13 0.003 240)` | 区画の隙間、通信断 |
| `andon-stop` | `oklch(0.58 0.19 31)` | 停止 |
| `andon-stop-dim` | `oklch(0.4 0.13 31)` | 未対応の停止を点滅させるときの暗い側 |
| `andon-call` | `oklch(0.86 0.17 92)` | 呼び出し、計画からの遅れ |
| `andon-run` | `oklch(0.38 0.07 168)` | 運転。広い面積になるため最も抑える |
| `andon-setup` | `oklch(0.52 0.13 256)` | 段取り |
| `andon-off` | `oklch(0.22 0.004 240)` | 稼働予定なし |
| `andon-light` | `oklch(1 0 0)` | 赤、緑、青、灰の上の文字 |
| `andon-dark` | `oklch(0.18 0.01 92)` | 黄の上の文字 |

- 明暗の設定に従わない。いつ見ても同じ色が同じ意味になる
- 6色は明るさと色みを組で離してある。1型、2型、3型の色覚の見え方でも、最も近い組の差が ΔE 9 以上。1色だけを変えない
- 点滅は未対応の停止だけ。1.4秒周期（1秒に0.7回）。1秒に3回以上の点滅は発作を起こすおそれがあるため、速くしない
- 色の割り当てに統一規格はない。導入前に、現場の信号灯や既存のアンドンの割り当てと合わせる

### shadcn の色名の置き換え

shadcn add で取り込んだ部品がその場で動くための対応表。自作コードと取り込んだコードでは、業務UIの名前に置き換える。primary と border は同じ名前なので、そのまま使う。

| shadcn の色名 | 業務UIの色名 |
|---|---|
| `background` | `bg` |
| `foreground` | `text` |
| `card` | `surface` |
| `card-foreground` | `text` |
| `popover` | `raised` |
| `popover-foreground` | `text` |
| `primary-foreground` | `on-primary` |
| `secondary` | `hover` |
| `secondary-foreground` | `text` |
| `muted` | `hover` |
| `muted-foreground` | `text-muted` |
| `accent` | `hover` |
| `accent-foreground` | `text` |
| `destructive` | `danger` |
| `input` | `border-control` |
| `ring` | `focus` |

### コントラスト比の基準と確認

| 対象 | 必要な比 |
|---|---|
| 文字と背景 | 4.5:1 |
| 入力欄の枠と背景 | 3:1 |
| 現場表示の黄の上の文字 | 7:1 |

色を直したら確かめる（`@yumd/business-ui-audit` を入れたプロジェクトで）。

```bash
npx --no-install business-ui-audit contrast <CSS>
```

## 余白、寸法、角丸、影、重なり順

### 余白

近いものほど関係が深い。4 / 8 / 12 / 16 / 24 / 32 / 48px の7段階から選ぶ。0 と 1px は段階に数えない。

| トークン | 値 | 段階 | 用途 |
|---|---|---|---|
| `--spacing-0` | `0（0px）` | 対象外 | 余白なし |
| `--spacing-px` | `1px` | 対象外 | 1pxの線のずらし |
| `--spacing-1` | `0.25rem（4px）` | ○ | 4px  アイコンと文字、項目名と入力欄 |
| `--spacing-2` | `0.5rem（8px）` | ○ | 8px  部品どうし、セル内 |
| `--spacing-3` | `0.75rem（12px）` | ○ | 12px ボタンの左右 |
| `--spacing-4` | `1rem（16px）` | ○ | 16px 入力項目どうし、ペインの内側 |
| `--spacing-6` | `1.5rem（24px）` | ○ | 24px 領域の間、画面の外周 |
| `--spacing-8` | `2rem（32px）` | ○ | 32px 話題の切れ目 |
| `--spacing-12` | `3rem（48px）` | ○ | 48px 空の状態の上下 |

| 関係 | 余白 |
|---|---|
| アイコンと文字、項目名と入力欄 | 4px |
| 部品どうし、セルの中 | 8px |
| 項目どうし、ペインの内側 | 16px |
| 領域の間、画面の外周 | 24px |
| 話題の切れ目 | 32px |

### 寸法

余白には使わない。中身が変わっても寸法を変えない。エラー文、読み込みの印、完了の表示は、出る前から場所を取っておく。

| トークン | クラス | 値 | 用途 |
|---|---|---|---|
| `--height-control` | `h-control` | `2rem（32px）` | 32px ボタン、入力欄 |
| `--height-row` | `h-row` | `2.25rem（36px）` | 36px 表と時間軸の行 |
| `--height-bar` | `h-bar` | `3rem（48px）` | 48px 画面の見出しの帯、道具の帯 |
| `--height-touch` | `h-touch` | `8rem（128px）` | 128px 手袋で押すボタン。現場の操作画面だけ |
| `--height-palette` | `h-palette` | `25rem（400px）` | 400px 横断検索の結果 |
| `--height-code` | `h-code` | `30rem（480px）` | 480px 見本の下に開くコード |
| `--min-width-button` | `min-w-button` | `4.5rem（72px）` | 72px 日本語2文字でも押しやすい幅 |
| `--min-width-menu` | `min-w-menu` | `14rem（224px）` | メニューの最小の幅 |
| `--min-width-field-sm` | `min-w-field-sm` | `7.5rem（120px）` | 数値、日付の欄の最小の幅 |
| `--min-width-field-md` | `min-w-field-md` | `12.5rem（200px）` | 名称、選択の欄の最小の幅 |
| `--min-width-field-lg` | `min-w-field-lg` | `20rem（320px）` | 検索、長い名称の欄の最小の幅 |
| `--max-width-field-sm` | `max-w-field-sm` | `7.5rem（120px）` | 数値、日付の欄の最大の幅 |
| `--max-width-field-lg` | `max-w-field-lg` | `20rem（320px）` | 検索、長い名称の欄の最大の幅 |
| `--max-width-dialog` | `max-w-dialog` | `30rem（480px）` | ダイアログの最大の幅 |
| `--max-width-prose` | `max-w-prose` | `40rem（640px）` | 1行およそ45文字 |
| `--width-switch` | `w-switch` | `2.25rem（36px）` | 36px 切り替えのつまみの溝 |
| `--width-control` | `w-control` | `2rem（32px）` | アイコンだけのボタン |
| `--width-nav` | `w-nav` | `14rem（224px）` | 224px |
| `--width-rail` | `w-rail` | `3rem（48px）` | 48px 折りたたんだナビ |
| `--width-menu` | `w-menu` | `14rem（224px）` | 224px メニュー、絞り込みの選択肢 |
| `--width-pane` | `w-pane` | `20rem（320px）` | 320px 入力や計算の列、帯を押して開く面 |
| `--width-dialog` | `w-dialog` | `30rem（480px）` | 480px |
| `--width-palette` | `w-palette` | `37.5rem（600px）` | 600px 横断検索 |
| `--width-field-sm` | `w-field-sm` | `7.5rem（120px）` | 120px 数値、日付 |
| `--width-field-md` | `w-field-md` | `12.5rem（200px）` | 200px 名称、選択 |
| `--width-field-lg` | `w-field-lg` | `20rem（320px）` | 320px 検索、長い名称 |
| `--flex-basis-field-md` | `basis-field-md` | `12.5rem（200px）` | 並べて伸び縮みさせる、名称、選択の欄 |
| `--flex-basis-field-lg` | `basis-field-lg` | `20rem（320px）` | 並べて伸び縮みさせる、検索、長い名称の欄 |
| `--size-check` | `size-check` | `1.25rem（20px）` | 20px 丸いチェック |

### 角丸

4段階だけ。内側の角丸は、外側の角丸から余白を引く。

| トークン | クラス | 値 | 用途 |
|---|---|---|---|
| `--radius-mark` | `rounded-mark` | `0.25rem（4px）` | 4px 小さな印、帯、棒 |
| `--radius-control` | `rounded-control` | `0.5rem（8px）` | 8px 操作部品 |
| `--radius-inner` | `rounded-inner` | `0.625rem（10px）` | 10px 溝の中で滑る大きな面。外側の14px − 余白4px |
| `--radius-overlay` | `rounded-overlay` | `0.875rem（14px）` | 14px 浮いた面、作業領域 |

### 影

影は1pxの輪郭を含む。枠線を別に引かない。線は、値や行を分ける所だけに引く。

| トークン | クラス | 値 | 用途 |
|---|---|---|---|
| `--shadow-control` | `shadow-control` | `0 0 0 1px light-dark(oklch(0.2 0.02 260 / 0.09), oklch(1 0 0 / 0.08)), 0 1px 2px light-dark(oklch(0.2 0.02 260 / 0.1), oklch(0 0 0 / 0.4)), 0 2px 8px -2px light-dark(oklch(0.2 0.02 260 / 0.07), oklch(0 0 0 / 0.3)), inset 0 1px 0 light-dark(transparent, oklch(1 0 0 / 0.07))` | 押せるもの、つまみ、選んだ面 |
| `--shadow-surface` | `shadow-surface` | `0 0 0 1px light-dark(oklch(0.2 0.02 260 / 0.06), oklch(1 0 0 / 0.06)), 0 1px 2px light-dark(oklch(0.2 0.02 260 / 0.04), oklch(0 0 0 / 0.3)), 0 16px 40px -20px light-dark(oklch(0.2 0.02 260 / 0.16), oklch(0 0 0 / 0.6)), inset 0 1px 0 light-dark(transparent, oklch(1 0 0 / 0.05))` | 作業領域 |
| `--shadow-overlay` | `shadow-overlay` | `0 0 0 1px light-dark(oklch(0.2 0.02 260 / 0.07), oklch(1 0 0 / 0.09)), 0 24px 56px -12px light-dark(oklch(0.2 0.02 260 / 0.24), oklch(0 0 0 / 0.7)), 0 6px 16px -6px light-dark(oklch(0.2 0.02 260 / 0.1), oklch(0 0 0 / 0.4)), inset 0 1px 0 light-dark(transparent, oklch(1 0 0 / 0.07))` | 浮いた面。メニュー、ダイアログ、通知 |
| `--shadow-edge-x` | `shadow-edge-x` | `6px 0 10px -6px light-dark(oklch(0.2 0.02 260 / 0.2), oklch(0 0 0 / 0.7))` | 左に固定した列の端。右に続きが隠れているとき |
| `--shadow-edge-y` | `shadow-edge-y` | `0 6px 10px -6px light-dark(oklch(0.2 0.02 260 / 0.2), oklch(0 0 0 / 0.7))` | 表の見出しの下端。上に続きが隠れているとき |
| `--shadow-knob` | `shadow-knob` | `0 0 0 1px oklch(0.2 0.02 260 / 0.28), 0 1px 3px oklch(0.2 0.02 260 / 0.24)` | 量を動かすつまみ |
| `--shadow-knob-held` | `shadow-knob-held` | `0 0 0 1.5px var(--color-brand), 0 3px 8px -1px oklch(0.2 0.02 260 / 0.3)` | 指した、つかんだつまみ |

### 重なり順

数字を直接書かず、名前で選ぶ。

| トークン | クラス | 値 | 用途 |
|---|---|---|---|
| `--z-index-cell` | `z-cell` | `1` | 表のカーソル |
| `--z-index-pin` | `z-pin` | `2` | 左に固定した列 |
| `--z-index-cursor` | `z-cursor` | `3` | 固定した列の上のカーソル |
| `--z-index-sticky` | `z-sticky` | `10` | 表の見出し |
| `--z-index-drawer` | `z-drawer` | `20` | 横から出る詳細 |
| `--z-index-dialog` | `z-dialog` | `30` | ダイアログ |
| `--z-index-menu` | `z-menu` | `40` | 選択肢、メニュー、ツールチップ |
| `--z-index-toast` | `z-toast` | `50` | 結果の通知 |

### 画面幅の区切り

| トークン | 接頭辞 | 値 | 用途 |
|---|---|---|---|
| `--breakpoint-md` | `md:` | `75rem（1200px）` | 1200px ナビを広げて表示し、詳細を横に並べる |

## 動き

押した瞬間に反応し、200ms以内に終わる。画面を開いただけでは何も動かない。例外は下の表のものだけ。

既定の遷移: `100ms`、`cubic-bezier(0.2, 0.8, 0.2, 1)`（色の変化）

### 伝えること

次の5つのどれかを伝えるときだけ動かす。

| 伝えること | 例 |
|---|---|
| 触れられる | 淡い面がポインタを追う、図の帯が伸びる |
| ぴったり合った | つまみが計画の線に、時刻の線が帯の端に吸い付く |
| 受け付けた | ボタンが沈む、チェックが描かれる |
| ここへ動いた | 選択の背景と並べ替えた行が滑る、元に戻した場所が光る、数値の変わった桁が動く |
| 終わった | コピーや長押しのボタンが、結果の文言とチェックに変わる |

### 長さ

| トークン | クラス | 値 | 用途 |
|---|---|---|---|
| `--transition-duration-press` | `duration-press` | 45ms | 押した瞬間 |
| `--transition-duration-return` | `duration-return` | 130ms | 離したとき |
| `--transition-duration-move` | `duration-move` | 200ms | 位置と大きさの変化 |
| `--transition-duration-trace` | `duration-trace` | 900ms（上限の例外） | 取り消しで戻った場所の光。位置は動かさず、色だけが消える |
| `--transition-duration-hold` | `duration-hold` | 800ms（上限の例外） | 長押しが成立するまでの時間。進み具合の表示であり、待たせる演出ではない |

### 加減速

| トークン | クラス | 値 | 用途 |
|---|---|---|---|
| `--ease-move` | `ease-move` | `linear(0, 0.173, 0.4574, 0.6915, 0.8448, 0.9317, 0.9754, 0.9946, 1.0015, 1)` | 位置と大きさの変化。わずかに行き過ぎて止まる |
| `--ease-roll` | `ease-roll` | `cubic-bezier(0.25, 0.6, 0.3, 1)` | 数字の桁送り。向きが見えるように、出だしを --ease-move より緩める |
| `--ease-return` | `ease-return` | `cubic-bezier(0.2, 0.9, 0.34, 1.16)` | 押下からの戻り。わずかに行き過ぎる |

### アニメーション

| クラス | 値 | 用途 |
|---|---|---|
| `animate-open` | `ui-open 200ms var(--ease-move)` | その場に開く |
| `animate-close` | `ui-close 100ms ease-in forwards` | 閉じる |
| `animate-slide-right` | `ui-slide-right 200ms var(--ease-move)` | 右端の詳細 |
| `animate-sink` | `ui-sink 150ms ease-in forwards` | 結果の通知が下へ消える |
| `animate-unfold` | `ui-unfold 200ms var(--ease-move)` | たたんだ内容を開く |
| `animate-fold` | `ui-fold 150ms ease-out` | 開いた内容をたたむ |
| `animate-fuse` | `ui-fuse 8000ms linear forwards` | 通知の残り時間。縮みきると閉じる |
| `animate-rise` | `ui-rise 150ms var(--ease-move)` | 結果の通知 |
| `animate-draw` | `ui-draw 130ms var(--ease-move)` | チェックを描く |
| `animate-nudge` | `ui-nudge 150ms ease-out` | 直す場所を示す |
| `animate-flash` | `ui-flash 1500ms linear` | 追加、変化した行に色を付け、最後の150msで消す |
| `animate-spin` | `ui-spin 800ms linear infinite` | 読み込み中だけ |
| `animate-andon-blink` | `ui-andon-blink 1400ms steps(1) infinite` | 未対応の停止だけ。1秒に0.7回 |

```css
@keyframes ui-open { from { opacity: 0; scale: 0.96; translate: 0 -4px; } }
@keyframes ui-close { to { opacity: 0; } }
@keyframes ui-slide-right { from { opacity: 0; translate: 16px 0; } }
@keyframes ui-sink { to { opacity: 0; translate: 0 12px; } }
@keyframes ui-unfold { from { height: 0; opacity: 0; } to { height: var(--radix-collapsible-content-height); } }
@keyframes ui-fold { from { height: var(--radix-collapsible-content-height); } to { height: 0; opacity: 0; } }
@keyframes ui-fuse { to { scale: 0 1; } }
@keyframes ui-rise { from { opacity: 0; translate: 0 8px; } }
@keyframes ui-draw { from { stroke-dashoffset: 1; } }
@keyframes ui-nudge { 25% { translate: -4px 0; } 75% { translate: 4px 0; } }
@keyframes ui-flash { 0%, 90% { background-color: var(--color-selected); } }
@keyframes ui-spin { to { transform: rotate(360deg); } }
@keyframes ui-andon-blink { 50% { background-color: var(--color-andon-stop-dim); } }
```

### 200ms を超えてよいもの

| トークン | 長さ | 理由 |
|---|---|---|
| `--transition-duration-trace` | 900ms | 戻った場所を見つける時間が要る。位置は動かさず、色だけが消える |
| `--transition-duration-hold` | 800ms | 長押しの確定を待つ時間。進み具合を示す |
| `--animate-fuse` | 8000ms | 通知を読む時間。残り時間を示す |
| `--animate-flash` | 1500ms | 変わった行を見つける時間が要る。色だけが変わる |
| `--animate-spin` | 800ms | 読み込みが続く間だけ回る |
| `--animate-andon-blink` | 1400ms | 未対応の停止を離れた場所へ知らせる。現場表示だけ |

### 動きを減らす設定（prefers-reduced-motion）

端末の「動きを減らす」設定では、動きを止めて結果だけを出す。読み込み中の回転は遅くする。長押しの進み具合は残す。アンドンは点滅せず、白枠と経過時間で示す。

```css
@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after { transition-duration: 0ms !important; }
  .animate-open, .animate-close, .animate-slide-right, .animate-rise, .animate-draw, .animate-nudge, .animate-andon-blink,
  [data-state][class*="animate-open"], [data-state][class*="animate-close"], [data-state][class*="animate-fold"] { animation: none !important; }
  .animate-sink { animation-duration: 1ms !important; }
  .animate-spin { animation-duration: 2400ms !important; }
}
```

## 現場表示（アンドン）

工場の現場に掲示する画面と、設備のそばで押す画面だけに使う。

### 状態と色

| 状態 | 背景 | 文字 | 言葉 | 人の動き |
|---|---|---|---|---|
| `stop` | `andon-stop` | `andon-light` | 停止 | すぐ行く |
| `call` | `andon-call` | `andon-dark` | 呼出 | 手が空き次第行く |
| `setup` | `andon-setup` | `andon-light` | 段取り | 行かなくてよい |
| `run` | `andon-run` | `andon-light` | 運転 | なし |
| `off` | `andon-off` | `andon-light` | 計画外 | なし |
| `lost` | `andon-base` | `andon-light` | 通信断 | 通信を確認する。白の破線の枠で囲む |

| 名前 | 値（明暗で同じ） | 用途 |
|---|---|---|
| `andon-base` | `oklch(0.13 0.003 240)` | 区画の隙間、通信断 |
| `andon-stop` | `oklch(0.58 0.19 31)` | 停止 |
| `andon-stop-dim` | `oklch(0.4 0.13 31)` | 未対応の停止を点滅させるときの暗い側 |
| `andon-call` | `oklch(0.86 0.17 92)` | 呼び出し、計画からの遅れ |
| `andon-run` | `oklch(0.38 0.07 168)` | 運転。広い面積になるため最も抑える |
| `andon-setup` | `oklch(0.52 0.13 256)` | 段取り |
| `andon-off` | `oklch(0.22 0.004 240)` | 稼働予定なし |
| `andon-light` | `oklch(1 0 0)` | 赤、緑、青、灰の上の文字 |
| `andon-dark` | `oklch(0.18 0.01 92)` | 黄の上の文字 |

- 明暗の設定に従わない。いつ見ても同じ色が同じ意味になる
- 6色は明るさと色みを組で離してある。1型、2型、3型の色覚の見え方でも、最も近い組の差が ΔE 9 以上。1色だけを変えない
- 点滅は未対応の停止だけ。1.4秒周期（1秒に0.7回）。1秒に3回以上の点滅は発作を起こすおそれがあるため、速くしない
- 色の割り当てに統一規格はない。導入前に、現場の信号灯や既存のアンドンの割り当てと合わせる

### 文字の大きさと読める距離

| クラス | 大きさ | 行間 | 用途 | 読める距離の目安 |
|---|---|---|---|---|
| `text-andon-name` | `min(6cqh, 3.4cqw)`（高さの6%） | 1.2 | 設備名、状態。1080pxで65px | 画面の高さ × 13 |
| `text-andon-number` | `min(12cqh, 9cqw)`（高さの12%） | 1 | 経過時間、計画、実績。1080pxで130px | 画面の高さ × 29 |
| `text-andon-hero` | `min(36cqh, 20cqw)`（高さの36%） | 1 | 画面の主題。1画面に1つ。1080pxで389px | 画面の高さ × 87 |

| 画面 | 高さ | 設備名を読める距離 | 数字を読める距離 |
|---|---|---|---|
| 43型 | 0.54m | 約7m | 約15m |
| 55型 | 0.69m | 約9m | 約20m |
| 65型 | 0.81m | 約10m | 約23m |
| 75型 | 0.93m | 約12m | 約27m |

読める距離は下限。暗い場所、斜めから見る場所、保護めがねを使う場所では、掲示する前に実物で確かめる。

### 点滅

停止のまま未対応で、規定時間（初期値10分）を過ぎたときに、`--animate-andon-blink` で点滅する。1400ms周期、1秒に0.7回。

### 画面の約束

- 1画面で答える問いは1つ。設備の状態と生産の進捗を混ぜず、画面を自動で切り替えない
- 1画面に12台まで（横4 × 縦3）。多ければ画面を分ける
- 並びは工場の配置に合わせて固定する。異常の順に並べ替えない
- 設備名は6文字以内。現場で呼んでいる名前にする
- 状態は背景の色と1語で示す。未対応の停止は太い白枠、通信断は破線の枠で、形も変える
- 通信が切れたら、最後の状態を出し続けず通信断にする
- 経過時間は、人の対応が関わる状態だけに出す
- 呼び出しは1回押すだけ。運転に戻す操作は0.8秒の長押し
- ナビ、見出し、スクロール、文章、凡例を置かない
- 区画の間は黒で8pxあける。角丸と影は付けない

## 設計原則

### 引き算

できあがったら見直し、隠しても仕事が進むものを外す。残すものは、次の5つで決める。

| 考え方 | 意味 | 画面での形 |
|---|---|---|
| **引く** | 言葉と飾りは、なくして困るものだけ残す | 見出しは1つ。ボタンや項目名でわかることは、説明文で繰り返さない |
| **例外だけ目立たせる** | 色、印、動きには必ず意味がある | 予定どおりの行には何も付けず、遅れた行だけに「6日」と出す |
| **そのまま書く** | 押すと何が起きるか、値が何かを書く | 「見積を依頼」「変更を保存」。数字は、画面のデータから計算したものだけ |
| **動かさない、重ねない** | 見ていたものは同じ場所にあり続ける | 読み込みや完了の前後で寸法が同じ。ダイアログは1枚 |
| **同じ役割は同じ形** | 1回覚えれば、次も使える | 入と切、読み込み、一覧の行の押し方をそろえる。文字の大きさは役割ごとに1つ |

### 操作の約束

その操作がある画面では、この割り当てを使う。

| 操作 | 意味 |
|---|---|
| Enter、欄の外を押す | 確定 |
| Esc | 取り消し。ドラッグ中も、始める前に戻る |
| Ctrl+Z / Ctrl+Shift+Z | 元に戻す / やり直す。ドラッグ1回は1回分 |
| Ctrl+K | 画面、対象、操作を探して実行 |
| / | 検索 |
| F | 絞り込み |
| ? | キーの一覧 |
| 矢印キー | ドラッグでできることは、矢印キーでもできる。Shift で10倍 |
| 長押し | 周りに影響する操作の確定 |

- 日本語の変換を確定する Enter は、操作の Enter と区別する（isComposing）
- 入力は寛く受け、表示はそろえる。全角、3/5、930 で打っても、2027/03/05、09:30 になる
- 先に実行して、元に戻せるようにする。戻せない操作だけ確認する
- 選んだ表示、絞り込み、列幅は、次に開いたときも同じにする。保存前の入力も残す
- 出入りするボタンは、並びの端に置く。押した場所に、続けて別の操作を出さない

### ことば

現場の人が口にする言葉で、短く書く。

| 対象 | 書き方 | 例 |
|---|---|---|
| 操作 | 動作を書く。対象が見えていなければ対象も書く | 「追加」「編集」「削除」「保存」「キャンセル」「閉じる」「元に戻す」「見積を依頼」 |
| 結果 | 何が終わったかを書く | 「保存しました」 |
| 失敗 | 失敗したことを書き、再試行を添える | 「読み込みに失敗しました」「再試行」 |
| 入力エラー | 入れるべき値を書く | 「5〜2,000 mm」「依頼先を選択」 |
| 日付 | 年/月/日。月と日は2桁 | 「2027/03/05」 |
| 時刻 | 24時間。時と分は2桁 | 「14:02」 |
| 数値 | 3桁で区切り、増減に符号を付ける。表では単位を見出しに書く | 「1,200」「+12」「−12」「12件」 |
| 値がない | 理由を書く | 「未定」「見積前」 |
