# 2027-01-01 09:22 JST カタログの3段階と紹介画面の検索

## 目的

通常の部品検索に、操作や状態変化を伝える動きを含める。紹介画面では、第一印象と製品を使う体験の候補をそれぞれ探せるようにする。

## 制約

- アプリの画面、依存関係、OSSの利用条件を維持する。
- CLI、JSON、選択、配布版で分類の扱いをそろえる。以前の `--effects` と同じく全候補を調べる選択肢を用意する。
- 紹介画面で採用する装飾や部品の数は定めない。

## 作業

- [x] 全カタログを Standard、Enhanced、Expressive に分類する。
- [x] 通常検索、演出検索、紹介の結果表示、CLIとJSONを更新する。
- [x] AI実装ガイド、独立審査ガイド、導入手順を更新する。
- [x] テスト、配布パッケージ、実検索を検証する。

## 分類（レビュー対応後）

| カタログ | Standard | Enhanced | Expressive |
|---|---:|---:|---:|
| 業務部品 | 385 | 67 | 0 |
| Magic UI | 3 | 17 | 60 |
| AffectUI | 32 | 24 | 19 |
| Motion-Primitives | 0 | 9 | 11 |
| Tremor Raw | 23 | 0 | 0 |
| 合計 | 443 | 117 | 90 |

- `tier` は部品の記録と公開スキーマで管理する。`purpose` の従来値は機械で読む利用先のために残した。外部の版違いは親の分類を引き継ぐ。
- 実用の切り替えや対話、状態を伝える動きは Enhanced。ボタンの押下やフォーカスなど基本的な反応は Standard。強い動きや独創的な装飾が主目的の部品は Expressive。
- 紹介検索で各枠に件数を適用する。製品体験は実演、見本、前後比較、実際の画面を見せる部品から選んだ。外部参考の利用には承認が要る。
- 独立審査は既存の8基準のうち「目的に応じた表現」を更新した。審査結果の形式は `/2`、基準の版は3。配布版の古い審査記録は `prepare` から審査し直す。

## 確認

- 変更前の `--effects` と変更後の `--with-effects` を506問で比較した。手元に `design/ui` がある場合と配布版の両方で、推奨、補欠、外部参考、外部参考の補欠の上位5件は全問一致した。同じ506問の通常の `monitor` 検索に Expressive は0件。
- `NumberFlow` は通常検索で `rolling-number` を返し、`--effects` では点描の地図などが出る。「おしゃれな製品紹介」では条件を使いながら、第一印象と製品体験の双方に候補が出る。「動画」では `magicui-video-text` と `magicui-hero-video-dialog` が別枠に出る。機能操作の「表示する例を切り替える」では `segmented` が上位に出る。
- 分類はソースの根拠とカタログの記述に基づく。個々の外部部品の表示や実際の紹介画面の採点は行っていない。

| 検証 | 結果 |
|---|---|
| `npm test` | 215件すべて通過 |
| `npm run verify` | 型、ビルド、画面とコードの監査、既存画面9件の審査記録が適合 |
| `npm run verify:packages` | すべて適合。配布版の検索、選択、ブラウザでの操作、独立レビューの実行手順を検証 |
| 作業完了時の `@business-ui/init` の tgz | 一時プロジェクトにオフラインで入れ、通常検索、演出検索、紹介の2枠、CLIとAPIの一致を検証 |
| `npm run verify:catalog` | すべて適合。実装例452件の型検査、ビルド、監査、公式文書415件を確認。同時にパッケージをビルドした初回は生成途中の tgz を読み込んだため、順に実行し直した |
| `npm run verify:external` | 照合と型検査が適合。手元の構成に写す手順も251件で適合 |
| `npm run licenses` | 適合。収録範囲、導入手順、依存関係、ライセンスのデータを変更前と照合 |

## 2027-01-01 09:48 JST 独立レビューへの対応

- [x] 用途が空の9件に意図を付け、同等部品の段階を根拠と照合する。
- [x] 段階ごとの非表示件数、紹介検索の語句・提供元・属性、無語の `--with-effects` を修正する。
- [x] 一括検索の指定を文書に追記し、回帰テスト、索引更新、配布版の検証を行う。

- 製品の特徴を見せる Bento Grid と、利用者の声を見せる Tweet Card の2種を紹介の参考に入れた。Highlighter と Progressive Blur の2種は閲覧、Empty Calendar は監視と閲覧、Text Morph と Text Shimmer は状態の変化を伝える用途に割り当てた。
- 選んだ位置を伝える指標、回転する待機表示、スワイプするシート、開閉時に内容の高さが変わる折りたたみ、領域の幅変更や並べ替えを Enhanced にそろえた。変更は業務カタログの15件。印象や動きの検索属性は既存の検証範囲を維持した。[Mantine FloatingIndicator](https://mantine.dev/core/floating-indicator/) [Mantine SegmentedControl](https://mantine.dev/core/segmented-control/#transitions) [Mantine Loader](https://mantine.dev/core/loader/) [HeroUI Spinner](https://heroui.com/docs/react/components/spinner) [HeroUI Tabs のスタイル](https://raw.githubusercontent.com/heroui-inc/heroui/v3/packages/styles/components/tabs.css) [HeroUI Accordion のスタイル](https://raw.githubusercontent.com/heroui-inc/heroui/v3/packages/styles/components/accordion.css) [HeroUI Disclosure のスタイル](https://raw.githubusercontent.com/heroui-inc/heroui/v3/packages/styles/components/disclosure.css) [React Aria Sheet](https://react-aria.adobe.com/Sheet)
- 「Magic UI の洗練された製品紹介ページ」では提供元と印象・用途の条件を維持し、同社の紹介向け部品だけを表示する。「高級感のある製品紹介」は演出側に9件あり、製品体験では条件を確かめられた候補がない。
- Tweet Card の検索語に「利用者の声」と「導入事例」を加え、外部カタログの事前索引4種を更新した。参照の状態、導入手順、権利と依存関係は従来の記録を使う。
- 回帰テストを加えた `npm test` は220件通過。`verify`、`verify:external`、`verify:packages`、`licenses` も通過。作り直した tgz を単独でオフライン導入し、複数の提供元を指定した紹介検索で CLI と API が一致した。旧版との506問の比較を再実行し、全段階の上位5件が一致し、通常の監視検索に Expressive が混ざらないことを再確認した。
