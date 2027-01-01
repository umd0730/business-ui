# 見た目の言葉の検索: 実測

2026/12/31 に、同じ問いを3つの版で比べた。コマンドは `business-ui search <問い>`、`design/ui` を持たないプロジェクトの状態。
「追加前」は属性を足す前、「レビュー前」は属性を足した直後、「現在」は独立レビューの指摘を直した後。
当たりは、期待した部品が、推奨の枠（条件に合うもの、補欠候補の順）か参考の枠（同じ順）の上から5件に入ること。問いと期待は `design/packages/tests/quality.mjs`。

## まとめ

| 組 | 問いの数 | 追加前 | レビュー前 | 現在 |
|---|---|---|---|---|
| 調整に使った問い（回帰テスト） | 22 | 4 | 22 | 22 |
| 別の問い1回目（結果を見る前に期待を決めた） | 18 | 2 | 15 | 16 |
| 別の問い2回目（レビューの修正後、結果を見る前に決めた） | 20 | 13 | 17 | 19 |

- 調整に使った問いは、並びと言葉の表を直しながら確かめた。全部当たるのは当然で、品質の証拠にはならない
- 1回目の別の問いは、一度結果を見たので、今は「見ていない問い」ではない。独立レビューで実在しない id が5件見つかり、直してから数え直した（直す前の値は、追加前1、レビュー前15）
- 2回目の別の問いは、修正の後で決めて、結果を見た後は何も直していない
- 追加前でも2回目が13件当たるのは、業務の言葉を含む問いが多く、追加前は見た目の言葉をほぼ無視していたため
- どの問いも、作った本人が選んだ少数で、実際の利用者の言葉ではない。印象語が本当にその見た目の部品を返すかは、当たりでは測れていない

## 業務の部品が消えないこと

業務の言葉28個（並べ替え、表、フォームなど）と見た目の言葉15個（シンプルな、きれいな、上品な、など）を組み合わせた420通りで、言葉だけで探した上位5件が、結果か補欠候補に残るかを数えた。回帰テストで固定する。

| 版 | 消えた部品がある組み合わせ |
|---|---|
| レビュー前 | 138（消えた部品はのべ387） |
| 現在 | 0 |

## 調整に使った問い

| 問い | 期待 | 追加前 | レビュー前 | 現在 |
|---|---|---|---|---|
| おしゃれ | `command-palette`、`affectui-side-folder` | × | ○ | ○ |
| オシャレなUI | `segmented`、`magicui-dock` | × | ○ | ○ |
| 洗練された | `range-chart`、`affectui-side-folder` | × | ○ | ○ |
| かっこいい | `command-palette`、`magicui-shiny-button` | × | ○ | ○ |
| モダンなデザイン | `segmented`、`magicui-shiny-button` | × | ○ | ○ |
| 高級感のあるボタン | `button`、`magicui-shimmer-button` | ○ | ○ | ○ |
| ガラス | `affectui-tooltip` | × | ○ | ○ |
| すりガラス | `magicui-progressive-blur` | × | ○ | ○ |
| ミニマル | `andon-screen`、`magicui-grid-pattern` | × | ○ | ○ |
| 動きのあるUI | `segmented`、`magicui-globe` | × | ○ | ○ |
| 弾むボタン | `button`、`magicui-shiny-button` | ○ | ○ | ○ |
| カーソルに追従 | `magicui-pointer` | × | ○ | ○ |
| 立体的な演出 | `affectui-cover-flow` | × | ○ | ○ |
| グラデーションの文字 | `magicui-aurora-text` | × | ○ | ○ |
| 光る枠線 | `magicui-border-beam` | × | ○ | ○ |
| 透過する背景 | `magicui-ripple` | × | ○ | ○ |
| 紙吹雪 | `magicui-confetti` | × | ○ | ○ |
| マーキー | `magicui-marquee` | × | ○ | ○ |
| border beam | `magicui-border-beam` | × | ○ | ○ |
| 工場掲示 | `andon-screen` | ○ | ○ | ○ |
| プレゼン向けのゆったりした部品 | `page-section`、`magicui-text-reveal` | × | ○ | ○ |
| 担当者を並べ替えたい | `sortable-list` | ○ | ○ | ○ |

## 別の問い1回目

| 問い | 期待（どれか1件） | 追加前 | レビュー前 | 現在 |
|---|---|---|---|---|
| 地球儀 | `magicui-globe` | × | ○ | ○ |
| 流れるロゴの帯 | `magicui-marquee`、`affectui-logo-marquee` | × | ○ | ○ |
| 背景に粒を散らしたい | `magicui-particles` | × | ○ | ○ |
| 数字がカウントアップする | `magicui-number-ticker`、`affectui-number-ticker`、`rolling-number` | × | ○ | ○ |
| スマホの画面枠に入れて見せる | `magicui-iphone`、`magicui-android` | × | ○ | ○ |
| タイピング風の文字 | `magicui-typing-animation` | × | ○ | ○ |
| ふわっと現れる | `magicui-blur-fade`、`affectui-text-reveal`、`magicui-text-animate` | × | ○ | ○ |
| リキッドグラス | `magicui-dock`、`affectui-frost-cloud`、`affectui-tooltip`、`magicui-progressive-blur` | × | ○ | ○ |
| ネオンのような枠 | `magicui-neon-gradient-card`、`magicui-shine-border`、`magicui-border-beam` | × | ○ | ○ |
| ダークモード切替のアニメーション | `magicui-animated-theme-toggler` | × | ○ | ○ |
| マウスに反応するカード | `magicui-magic-card` | × | ○ | ○ |
| カードがくるくる回る演出 | `affectui-cover-flow`、`affectui-model-wheel` | × | × | × |
| AIの回答を待つ表示 | `affectui-shimmer-loader` | × | × | × |
| お客様の声を並べる | `affectui-testimonial-wall` | × | ○ | ○ |
| 円形の進捗 | `magicui-animated-circular-progress-bar` | × | ○ | ○ |
| コードを見せる | `affectui-code-block`、`magicui-code-comparison`、`magicui-terminal` | × | ○ | ○ |
| 落ち着いた上品な一覧 | `data-table`、`basic-table` | ○ | × | ○ |
| シンプルな入力欄 | `input`、`affectui-text-field`、`field` | ○ | ○ | ○ |

## 別の問い2回目

| 問い | 期待（どれか1件） | 追加前 | レビュー前 | 現在 |
|---|---|---|---|---|
| すっきりした検索欄 | `search-input` | ○ | ○ | ○ |
| きれいな稼働率 | `operating-rate` | ○ | × | ○ |
| モダンな異常履歴 | `anomaly-history` | ○ | ○ | ○ |
| シンプルな担当者の並び替え | `sortable-list` | ○ | × | ○ |
| かっこいいKPI | `kpi-card` | ○ | ○ | ○ |
| 上品な日付の入力 | `date-field`、`calendar`、`affectui-date-picker` | ○ | ○ | ○ |
| 洗練されたタブ | `tabs` | ○ | ○ | ○ |
| ゆったりした現場のボタン | `andon-button` | ○ | ○ | ○ |
| 滑らかな通知 | `toast`、`magicui-animated-list`、`affectui-notification-stack` | ○ | ○ | ○ |
| コンパクトな表 | `data-table`、`basic-table`、`ag-grid` | ○ | ○ | ○ |
| 高級感のあるカード | `magicui-magic-card`、`magicui-neon-gradient-card`、`affectui-card` | × | ○ | ○ |
| 背景にグラデーション | `magicui-warp-background`、`affectui-grid-background`、`magicui-retro-grid`、`magicui-light-rays` | × | ○ | ○ |
| 光が走るボタン | `magicui-shimmer-button`、`magicui-shiny-button` | × | ○ | ○ |
| 吹き出しの会話 | `affectui-ghosted-chat`、`affectui-comment-thread` | × | × | × |
| 地図に拠点を出す | `magicui-dotted-map`、`magicui-globe` | × | ○ | ○ |
| 虫眼鏡で拡大する | `magicui-lens`、`image-zoom` | ○ | ○ | ○ |
| 星の評価 | `affectui-rating` | × | ○ | ○ |
| ファイルの階層 | `magicui-file-tree`、`affectui-tree-view`、`tree` | ○ | ○ | ○ |
| Affect UI のボタン | `affectui-button` | × | ○ | ○ |
| おしゃれなダイアログ | `dialog`、`affectui-dialog` | ○ | ○ | ○ |

## 外れと、分かっている弱点

- 「カードがくるくる回る演出」: 「くるくる回る」という言い方を持たず、「カード」に当たる部品が先に出る
- 「AIの回答を待つ表示」: 期待した部品は出ず、同じ用途の `affectui-thinking-loader` が出る。期待の決め方が狭かった分もある
- 「吹き出しの会話」: 「吹き出し」はポップオーバーのキーワードでもあり、ポップオーバーが出る
- 業務の部品の多くは、印象が「該当なし」か「不明」。印象語を付けた業務の問いは、ほとんどが補欠候補になる。見た目の条件で業務の部品を選ぶ力は弱い
- 印象は判断の値で、幅が広い。「ミニマル」は推奨と参考で150件を超え、並びの上位で選ぶことになる
- 英字の `glass` は、つづりの近い `class` の部品にも当たる（以前からの動き）

## 演出を既定から除いた後

以下の `--effects` は2026-12-31時点の指定。2027-01-01から、全段階を対象にする場合は `--with-effects` を使う。

2026/12/31 に、既定の検索から演出（`purpose` が `effect`）を除いた。上の表の「現在」は `--effects` を付けた値として読む。

- `--effects` を付けると、変更前と順位が同じ。上の3組と一括の問い、業務の言葉と見た目の言葉の組み合わせを合わせた514問で、業務の枠と参考の枠の上位1件と上位5件がすべて一致した
- 既定では、期待が演出の部品の問いは当たらない。3組の当たりは 3/22、7/18、17/20（`--effects` では 22/22、16/18、19/20）
- 期待のうち実用の部品だけを数えると、調整の組は13件すべて、別の問い1回目は8問中7問、2回目は18問中17問が当たる。外れた2問は、変更前と `--effects` でも外れている
- 演出を除いたときは、件数と `--effects` の案内を出力する。「紙吹雪」のように演出が中心の言葉は、「演出が中心」と知らせる

2027-01-01に650件を3段階に分類し、旧版の `--effects` と新版の `--with-effects` を506問で比較した。手元の部品を持つプロジェクトと配布版の双方で、業務と参考の候補、補欠候補の上位5件は一致した。同じ506問の通常の `--intent monitor` には Expressive が出なかった。紹介検索での確認例は [作業記録](tasks/2027-01-01-catalog-tiers.md)。

## 個別の部品を足した後（281件から650件）

2026/12/31 に、8ライブラリの個別の部品を足した。上の値は281件の時点のもの。同じ問いを650件で測り直した。

| 組 | 既定（281件 → 650件） | `--effects`（281件 → 650件） |
|---|---|---|
| 調整の組 | 13/22 → 13/22 | 22/22 → 22/22 |
| 別の問い1回目 | 7/18 → 7/18 | 16/18 → 16/18 |
| 別の問い2回目 | 17/20 → 17/20 | 19/20 → 19/20 |

- 「円形の進捗」で従来の候補が落ちたため、Magic UI の検索語にもこの表現を追加した。調整後は Tremor と Magic UI の両方が参考枠に入る。この問いは調整に使用済み。
- 足した部品（`supplement`、Motion-Primitives、Tremor Raw）は、追加前の部品と別の段で順位を付ける。追加前の部品は追加前の部品だけの索引で点を付けるので、部品を足しても点と順位は変わらない（回帰テストで固定）
- 足した部品は全件の索引で点を付け、追加前の部品の一番上の点で縮尺をそろえて混ぜる。業務の足した部品は点を0.35倍にし、分類の名前による加点をしない
- 重みは 0.4、0.35、0.3、0.25 を比べた。0.3 以下では「色を選択」で専用のカラーピッカーが下がる。0.35 は 0.4 より、弱い一致の部品が押し出す件数が1件少ない
- 足切りの基準は、既定で見える候補から決める。`--all` や `--status` を付けても基準は動かないので、既定の結果は `--all` に含まれ、`hidden` は `--all` で増える件数と同じになる
- 足した部品は、状態と段の重み、分類の加点を除いた「一致の強さ」で切る。一番強い候補（追加前の部品を含む）に対して、業務の枠は2割、参考の枠は3割が下限。2割は、「確認ダイアログ」に `input-otp`（強さの比 0.17）が混ざらない値として決めた。この例に合わせた値で、別の問いでは確かめていない
- 名前かキーワードがそのまま一致する部品は、足切りをしない
- 同じ名前やキーワードを持つ部品は、追加前の部品を先に出す。id をそのまま指定したとき（`Label`、`Toggle` など）は、その部品が先頭
- 全部品の名前とキーワード、上の3組の問いと72問の計2,964語で、演出あり・なしの両方を確かめた。`design/ui` のあるプロジェクトとないプロジェクトの両方で、`--all` で消える候補と `hidden` の不一致は0件（直す前は、消える語が約840、不一致が約1,300）

### 281件の時点の72問との比較

同じ72問を `design/ui` のあるプロジェクトとして実行し、業務と参考の枠の上位5件を比べた。281件の版をこの方法で実行した結果は、保存した基準と全件一致した。

業務の枠から落ちたのは8件。参考の枠から落ちたものはない（足した部品が加わって順番が後ろにずれるものはある）。

| 問い | 落ちた部品 | 代わりに入った部品 |
|---|---|---|
| 列の表示を切り替える | `tabs`、`segmented`、`app-shell` | 表の列の表示切り替え、順の入れ替え、幅の変更 |
| 行をグループ化 | `bulk-bar` | 行のまとめ |
| 工程ごとの構成比 | `radial-chart` | 扇形グラフ |
| 色を選択 | `choice-list` | カラーピッカー |
| 達成率をリングで表示 | `kpi-card` | なし。`radial-chart` に足した同じ言葉の検索語で点が上がり、足切りにかかる |
| 生産数を1個ずつ増やす | `barcode` | `item`（「1」の一致が強く出る。足切りでは除けない） |
