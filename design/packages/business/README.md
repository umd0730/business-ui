# @yumd/business-ui-react

製造業の業務に特化した部品だけを配る。ボタン、入力欄、ダイアログなどの汎用の部品は含まない。汎用の部品は、OSSの一覧（`@yumd/business-ui-init` の `catalog/oss.json`）から選ぶ。

| 読み込み | 内容 |
|---|---|
| `@yumd/business-ui-react/andon` | `AndonScreen`、`AndonTile`、`AndonButton`、`andonButton`、`andonSurface`。現場に掲示する画面 |
| `@yumd/business-ui-react/timeline` | `Timeline`、`useTimeView`。設備の状態を同じ時間軸に並べる |
| `@yumd/business-ui-react/signal-chart` | `SignalChart`、`SIGNAL_HEIGHT`。測定値と管理値の範囲 |
| `@yumd/business-ui-react/range-meter` | `RangeMeter`。今の値が管理値のどこか |
| `@yumd/business-ui-react/range-chart` | `RangeChart`。月ごとの実績と比較対象、期間の選択 |

React 19、Tailwind CSS v4、`@yumd/business-ui-tokens` が要る。日本語の入力を受ける関数は、React に依存しない [`@yumd/business-ui-input`](../input/README.md) に分けている。

```bash
npm install --save-exact @yumd/business-ui-react@0.1.0 @yumd/business-ui-tokens@0.1.0
```

```css
@import "tailwindcss";
@import "@yumd/business-ui-tokens/tokens.css";
@import "@yumd/business-ui-tokens/base.css";
@import "@yumd/business-ui-react/styles.css";
```

```tsx
import { AndonScreen, AndonTile } from "@yumd/business-ui-react/andon"

<AndonScreen title="設備アンドン" back="status">
  <AndonTile kind="stop" name="圧入1" word="停止" minutes={12} waiting />
</AndonScreen>
```

## 使う前に知っておくこと

- `AndonScreen` の `back` は、閉じたときに移る `location.hash`。パスで画面を切り替えるアプリでは、`hashchange` を受けて移動する
- `Timeline` は、`+`、`-`、`0` のキーを画面全体で受ける。1画面に1つにする
- 上のキーは、入力中、モーダルの表示中（`aria-modal="true"`、`role="alertdialog"`、`showModal()` で開いた `<dialog>`）、フォーカスがダイアログ（`<dialog>`、`role="dialog"`）の中にある間は受けない
- `AndonTile` の見出しは `h2`。画面名は `AndonScreen` の `title` が文書の題名と読み上げ名になる
- 文言は日本語で固定

コードは [business-ui](https://github.com/umd0730/business-ui) の `design/ui` からビルドする。
