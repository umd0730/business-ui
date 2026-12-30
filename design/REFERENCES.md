# 参考にするデザインシステム

判断に迷ったときに見比べる、公開されたデザインシステム。ここに書くのは各社の決まりで、このデザインシステムの決まりではない。食い違うときは `DESIGN.md` に従う。

| 名前 | 主に参考にすること |
|---|---|
| [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/) | 操作の考え方の主軸。色を絞る考え方 |
| [Google Material Design 3](https://m3.material.io) | 色の役割と、上に載せる文字色の組 |
| [Microsoft Fluent 2](https://fluent2.microsoft.design) | 業務アプリの部品。製品ごとの色の使い分け |
| [IBM Carbon Design System](https://carbondesignsystem.com) | 情報の多い画面。ボタンの強弱と組み合わせ |
| [Atlassian Design System](https://atlassian.design) | 無彩色を土台にした製品の画面。色の意味の分け方 |
| [Ant Design](https://ant.design) | 管理画面の部品。1色から濃淡を作る仕組み |

## 動きのライブラリ

2026/12/30 に、公開された9つのソースとライセンスを読んで比べた。依存に加えたのは NumberFlow だけ。ほかは考え方を採り、CSS とブラウザの機能で `design/ui/motion.tsx` に作った。動きを足したくなったら、まず `COMPONENT_SPEC.md` の「動かす」で足りるかを確かめる。

| 名前 | できること | 判断 |
|---|---|---|
| [NumberFlow](https://github.com/barvian/number-flow) | 数字の桁送り。桁の増減と符号の変化もつなぐ | **採用**。`RollingNumber` の中身。繰り上がりで桁が逆に回り、途中に実在しない値が見える問題を直せる |
| [Motion](https://github.com/motiondivision/motion) | ばね、配置の変化、出入り | **値だけ採用**。`spring()` が出した加減速を `--ease-move` に写した。並べ替えの前後をつなぐ考え方は `useReorder` にある。本体は、出入りの組み合わせが CSS で書けなくなったら検討する |
| [dnd kit](https://github.com/clauderic/dnd-kit) | ドラッグでの並べ替え | 考え方だけ採用。場所が変わった行を滑らせる。ドラッグは `startDrag` が受け持つので、カードを列の間で動かす画面ができたら検討する |
| [Bézier Easing](https://github.com/gre/bezier-easing) | JavaScript で曲線の値を求める | 見送り。曲線は CSS の `cubic-bezier()` で書ける |
| [affectUI](https://github.com/flohoeller/affectui) | AIエージェントの画面の部品 | **考え方を採用**。輪郭を含む影、選択肢を追う面（`Glide`）。色と余白を部品ごとに持つので、コードは写さない |
| [Magic UI](https://github.com/magicuidesign/magicui) | 紹介ページ向けの演出 | 見送り。光る枠や登場の動きは、業務画面では目を引くだけになる |
| [Liquid Glass React](https://github.com/rdev/liquid-glass-react) | 背景を屈折させるガラス | 見送り。文字の読みやすさが背景で変わる。Safari と Firefox では屈折が出ない |
| [React Bits](https://github.com/DavidHDev/react-bits) | 文字と背景の演出 | 考え方だけ採用。値への吸い付き、通知の残り時間。飾りの演出は使わない。部品だけの再配布を禁じる条件（Commons Clause）があるので、コードは写さない |
| [Animate UI](https://github.com/imskyleen/animate-ui) | 弾む Radix の部品 | 考え方だけ採用。選択肢を追う面。部品だけの再配布を禁じる条件（Commons Clause）があるので、コードは写さない |

## ボタンの色

2026/12/30 に各社の公式の文書を読んでまとめた。

| | 主ボタンの色 | 主ボタンの数 | そのほかのボタン | 削除など |
|---|---|---|---|---|
| Apple | アプリのアクセントカラーで背景を塗る | 1画面に1〜2個 | 目立たない形にする。複数の部品の背景に色を付けない | システムの赤。最もよく使う操作でも、主ボタンにはしない |
| Material 3 | `primary` で塗る | 1ページに1つが理想 | `secondary container` の淡い面、枠線、文字だけ、の順に弱くする | 状態の色として `error` を分ける |
| Fluent 2 | 製品ごとのブランドカラーで塗る | 1つの配置に1つ | 無彩色。同じ重さの操作が3つ以上並ぶなら、すべて無彩色 | 赤は危険を伝える色として分ける |
| Carbon | 青（Blue 60）で塗る | 1画面に1つ。ヘッダー、ダイアログ、横のパネルは別に数える | 濃い灰色の `secondary`、枠線の `tertiary`、文字だけの `ghost` | 赤（Red 60）。塗り、枠線、文字だけの3種類 |
| Atlassian | ブランドの青で塗る | 1つの領域に1つ | 無彩色 | 赤で塗る |
| Ant Design | `colorPrimary`（初期値は青）で塗る | 1つの区画に1つまで | 枠線、破線、文字だけ、リンク | `danger` の赤 |

### 共通すること

- 主ボタンは、アプリか製品を表す1色で塗る。初期の見た目を無彩色にしているところはない
- 色を付けるボタンは、ほぼ1つに絞る。ほかは無彩色や弱い形にして、強弱を付ける
- 赤、黄、緑は状態のために分けておき、アプリの色と混ぜない
- 色は役割の名前で決め、値だけを差し替えられる

### 違うこと

- **色の広さ** Atlassian は、画面の約9割を無彩色にするよう求める。Ant Design も業務画面では色を控える。Material 3 は、淡い色の面を選択中の印や補助のボタンにも使う
- **色の持ち主** Fluent 2 は製品ごと、Carbon は全製品で同じ青。Apple の Mac では、利用者が選んだ色が優先されることがある
- **今いる場所の色** Apple の Mac と Ant Design は、ボタンと選択中の印に同じ色を使う。Material 3 は `primary` と `secondary` に分ける
- **読みやすさ** Ant Design の初期の青に白い文字を載せると、4.5:1 に届かないと公式に書かれている。値を写すときは、コントラスト比を確かめる

### 読んだページ

- Apple: [Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)、[Color](https://developer.apple.com/design/human-interface-guidelines/color)
- Material 3: [Buttons](https://m3.material.io/components/buttons/guidelines)、[Color roles](https://m3.material.io/styles/color/roles)、[Choosing a color scheme](https://m3.material.io/styles/color/choosing-a-scheme)
- Fluent 2: [Button](https://fluent2.microsoft.design/components/web/react/core/button/usage)、[Color](https://fluent2.microsoft.design/color)、[Button の実装](https://github.com/microsoft/fluentui/blob/master/packages/react-components/react-button/library/src/components/Button/useButtonStyles.styles.ts)
- Carbon: [Button](https://carbondesignsystem.com/components/button/usage/)、[Color](https://carbondesignsystem.com/elements/color/overview/)、[Color tokens](https://www.carbondesignsystem.com/building-blocks/foundations/color/tokens)
- Atlassian: [Button](https://atlassian.design/components/button/usage)、[DESIGN.md](https://atlassian.design/DESIGN.md)
- Ant Design: [Button](https://ant.design/components/button)、[Colors](https://ant.design/docs/spec/colors)、[design.md](https://ant.design/design.md)
