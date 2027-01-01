# @yumd/business-ui-tokens

製造業の業務アプリ向けのデザイントークン。部品やフレームワークに依存しない。

```bash
npm install --save-exact @yumd/business-ui-tokens@0.1.0
```

| ファイル | 内容 | 使う場面 |
|---|---|---|
| `tokens.css` | Tailwind CSS v4 の `@theme` | Tailwind を使うアプリ |
| `base.css` | 下地、フォーカス、`press` などのCSSクラス | `tokens.css` と組にする |
| `variables.css` | 同じ値を `:root` の変数にしたもの | Tailwind を使わないアプリ |
| `tokens.json` | 変数の名前と値 | 道具から読む |

```css
@import "tailwindcss";
@import "@yumd/business-ui-tokens/tokens.css";
@import "@yumd/business-ui-tokens/base.css";
```

**`tokens.css` は Tailwind 標準の色、余白、影、文字サイズをすべて無効にする。** 範囲外のクラス（`p-5`、`text-sm`、`bg-red-500` など）は生成されない。
すでに Tailwind の標準の値を使っているアプリに入れると、見た目が崩れる。その場合は `variables.css` を読み込み、必要な変数だけを使う（`business-ui-init` では `--features variables`。Tailwind CSS v3 のアプリでも使える）。

- 明暗は端末の設定に従う。固定するときは `<html data-theme="light">` か `"dark"`。`variables.css` だけでも効く（`tokens.css` を使うときは `base.css` が受け持つ）
- アプリの色は `<html data-color="violet">` など。`violet`、`wisteria`、`white`、`azure`、`slate`。指定しなければ青
- 色は `oklch()` と `light-dark()` で書いている。Chrome、Edge 123以降、Firefox 120以降、Safari 17.5以降
- フォントは同梱しない。`Inter` と `BIZ UDPGothic` を想定する。必要なら `@fontsource/inter` と `@fontsource/biz-udpgothic`（SIL OFL 1.1）を入れる

色を変えたら `npx --no-install business-ui-audit contrast <CSS>` でコントラスト比を確かめる（`@yumd/business-ui-audit` を入れたプロジェクトで）。

このパッケージの中身は、[business-ui](https://github.com/umd0730/business-ui) の `design/ui/styles` から作る。
