# 棚卸しと部品の分類

2026/12/30 時点（分かれた元のコミット `93f1b01`）。方針は、**監査を中心にし、業務に特化した部品だけを持つ**。

## 現状の棚卸し（変更前）

| 場所 | 量 | 内容 | ほかの場所への依存 |
|---|---|---|---|
| `design/ui` | 52ファイル、約3,900行 | 汎用の部品と業務の部品、フック、トークン | Radix、lucide、NumberFlow、cva、clsx、tailwind-merge |
| `design/catalog` | 61ファイル、約1,400行 | 部品の見本54件 | `design/ui` |
| `src` | 20ファイル、約2,100行 | 参考例のアプリ3つ（9画面） | `design/ui` |
| `design/scripts` | 10ファイル、約800行 | 監査2種、画面の審査、終了時の関門、新しいアプリの作成 | 置き場所（`src`、`design/ui`、`src/main.tsx`）に固定 |

分かった結び付き:

- 監査の規則と、このリポジトリの置き場所、部品の名前が、同じファイルに混ざっていた。ほかのアプリでは使えなかった
- トークンは `design/ui/styles` にあり、部品と一緒にしか持ち出せなかった
- 業務の部品は `design/ui/lib` の関数に依存する。汎用の部品への依存は、`AndonScreen` の `IconButton` だけ
- 画面の審査の記録は `design/ui` と `src` の内容に結び付く。部品を直すと、別のAIの再審査が要る

## 今の置き場所

| パッケージ | 正本 | 配り方 |
|---|---|---|
| `@yumd/business-ui-audit` | `design/packages/audit`（`design/scripts` はここを呼ぶ） | そのまま |
| `@yumd/business-ui-tokens` | `design/ui/styles` | `npm pack` のときに生成 |
| `@yumd/business-ui-react` | `design/ui` の業務部品 | `npm pack` のときにビルド |
| `@yumd/business-ui-input` | `design/ui/lib/input.ts` | `npm pack` のときにビルド |
| `@yumd/business-ui-init` | `design/packages/init` | デザイン仕様と検索の索引だけ、`npm pack` のときに生成 |

`design/ui`、`design/catalog`、`src` のコードは変えていない。今の見本、参考例、`npm run new` は、そのまま使える。

## 部品を探すカタログ

`design/packages/init/catalog/components.json`。部品ごとの用途、避ける用途、導入、公式の文書、実装例を持ち、`business-ui search` が読む。2026/12/31 時点で452件（配布していないプロジェクトで実行したときの状態: 推奨113、条件つき73、参考266、禁止0）。

| 種類 | 件数 | 内容 |
|---|---|---|
| `package` | 8 | business-ui が配る部品 |
| `recipe` | 33 | 満たす振る舞いと、最小の実装例 |
| `pattern` | 3 | 稼働率、異常履歴、保存の再送のような業務の組み合わせ |
| `oss` | 408 | OSSの部品（下の「基本の部品を補う個別の部品」を含む） |

`design/ui` の全部品は、ちょうど1件に載る（テストで固定）。ライブラリは `oss.json` に117件（一緒に入る必須の依存と型のパッケージを含む）。

452件と外部の部品には、印象、動き、表現、用途、情報密度の属性がある。452件の根拠は部品ごとに `attributesBasis` に残す（手元のソース、shadcn の生成コード、用途の説明、見た目を持たない、確かめていない）。

### 基本の部品を補う個別の部品

`supplement: true` の326件（個別の部品324件と、部品集の項目2件）。追加前の部品の点と順位を変えないように、別の段で順位を付ける（[SEARCH_QUALITY.md](SEARCH_QUALITY.md)）。部品の属性は、画面で確かめていないので、ほとんどが「不明」。

| ライブラリ | 件数 | 区分 |
|---|---|---|
| Mantine | 151 | 参考（別の部品体系） |
| HeroUI | 74 | 参考（別の部品体系） |
| React Aria Components | 53 | 33件は同じ役割の推奨部品があるので参考、20件は推奨と条件つき |
| shadcn/ui | 18 | 推奨と条件つき |
| Recharts | 16 | 推奨と条件つき |
| TanStack Table | 12 | 推奨と条件つき |

参考の部品は普段の検索と `family` に出ない。`search <言葉> --status reference` か `--all` で出す。

Motion-Primitives と Tremor Raw は、下の外部の参考部品として持つ。部品集そのものの項目（`motion-primitives`、`tremor-raw`）も1件ずつある。

次のものは足していない。

- Mantine の React のフックと、`Box`、`Center`、`Flex`、`Stack` のような配置の土台、装飾の `Marquee`
- React Aria の Toast（`UNSTABLE_`）、shadcn の `direction`
- `@tremor/react`（React 18 までで、更新が 2025/01 で止まっている。代わりに Tremor Raw を使う）
- Motion-Primitives Pro（有料）

### 外部の参考部品

`catalog/external.json`。2026/12/31 時点で Magic UI 80件、AffectUI 75件（見た目違いの版53件は、同じ部品の別の版）、Motion-Primitives 20件、Tremor Raw 23件。公式の一覧との照合は `catalog/external-inventory.json`。

| 提供元 | 一覧の総数 | 収録 | 版違い | 除外 |
|---|---|---|---|---|
| Magic UI（`516f1b5`） | 304 | 80 | 0 | 224（使い方の見本216、旧版だけ6、補助2） |
| AffectUI（`c4ca5e1`） | 128 | 75 | 53 | 0 |
| Motion-Primitives（`120f64f`） | 33 | 20 | 0 | 13（型検査に通らない） |
| Tremor Raw（`ca4d588`） | 39 | 23 | 0 | 16（許可外ライセンスの依存14、型検査に通らない2） |

型検査に通らないもの（`strict`、React 19、今の motion と recharts）:

- Motion-Primitives: `accordion`、`animated-group`、`animated-number`、`disclosure`、`dock`、`glow-effect`、`morphing-popover`、`scroll-progress`、`sliding-number`、`spinning-text`、`spotlight`、`toolbar-dynamic`、`toolbar-expandable`
- Tremor Raw: `DonutChart`、`TabNavigation`

許可外ライセンスの依存があるもの: Tremor Raw の `Accordion`、`AreaChart`、`BarChart`、`Button`、`Calendar`、`ComboChart`、`DatePicker`、`Dialog`、`Drawer`、`DropdownMenu`、`Input`、`LineChart`、`Select`、`Toast`。`@remixicon/react` の今の版が独自ライセンス（Remix Icon License 1.0）。

足すときの方針:

- 業務で繰り返し要る操作から足す。同じ役割のライブラリを増やすときは、今あるものでは足りない条件を `avoid` か `conditions` に書く
- 版とライセンスは、npm の公開物のライセンス文かリポジトリで確かめて `oss.json` に日付と一緒に書く
- 導入の命令は版を指定する。一緒に入る必須の依存（peer）は `oss.json` の `peers` に、`shadcn add` が入れるパッケージは `components.json` の `shadcn` に書く
- 外部のコードは写さない。実装例はこのリポジトリで書き、`npm run verify:catalog` で、導入の内容ごとに別のフォルダへ入れて型検査とビルドをし、監査と文書のリンクも確かめる
- 許可したライセンス（[ライセンスの検査](LICENSE_POLICY.md)）でないものは、一覧に載せない。別の部品体系は `reference` にして、普段の検索には出さない

## 部品の分類

`design/ui` の全部品。機械が読む正本は `design/packages/init/catalog/parts.json`。型と、`design/catalog` の見本は含まない。

- **独自維持** 業務に固有で、持ち続ける
- **OSSで代替** 新しいアプリではOSSを使う。`design/ui` の実装は見本として残す
- **実装レシピ** 配らない。満たす振る舞いを書き、アプリごとに作る

部品のほかのもの: 監査は独立パッケージ。画面の審査、終了時の関門、プッシュ前の検査は、このリポジトリと `npm run new` で作るアプリの仕組みとして残し、配らない。

<!-- parts:start -->
### 独自維持（21件）

| ファイル | 名前 | 配る場所と理由 |
|---|---|---|
| `andon/andon.tsx` | `AndonScreen` `AndonTile` `AndonButton` `andonSurface` `andonButton` | `@yumd/business-ui-react/andon`。現場に掲示する画面の色、文字の大きさ、点滅の条件は業務の取り決めで、汎用のOSSにない |
| `chart/timeline.tsx` | `Timeline` `useTimeView` | `@yumd/business-ui-react/timeline`。設備の状態を同じ時間軸に並べ、時刻に吸い付き、現在を追う操作をまとめている |
| `chart/signal.tsx` | `SignalChart` `SIGNAL_HEIGHT` | `@yumd/business-ui-react/signal-chart`。間引いても異常が消えない描き方と、管理値の範囲の見せ方が業務に固有 |
| `chart/range-meter.tsx` | `RangeMeter` | `@yumd/business-ui-react/range-meter`。SignalChart と同じ管理値の見せ方 |
| `chart/range-chart.tsx` | `RangeChart` | `@yumd/business-ui-react/range-chart`。月ごとの実績と比較対象を見比べ、期間を選ぶ操作が業務に固有 |
| `lib/input.ts` | `isComposing` `toHalfWidth` `matches` `parseNumber` `parseDate` `parseTime` `toTsv` `fromTsv` | `@yumd/business-ui-input`。日本語入力、全角、省略した日付と時刻、Excelとのやり取りの受け方 |
| `grid.tsx` | `Grid` `openGroups` | **未パッケージ**。日本語変換を保ったままExcelと同じ操作ができる表。汎用部品（Button、Calendar、Checkbox、ErrorMessage、motion）に依存し、そのまま束ねると丸ごとの複製になるため、まだパッケージにしていない |

### OSSで代替（32件）

| ファイル | 名前 | 置き換え先（oss.json の id） |
|---|---|---|
| `button.tsx` | `Button` `IconButton` `buttonVariants` | `shadcn`、`radix-ui`、`cva` |
| `checkbox.tsx` | `Checkbox` `CheckMark` | `radix-ui`、`shadcn` |
| `choice.tsx` | `CheckList` `ChoiceList` `Switch` | `radix-ui`、`shadcn` |
| `combobox.tsx` | `Combobox` | `shadcn`、`cmdk`、`radix-ui`、`base-ui`、`react-aria-components` |
| `calendar.tsx` | `Calendar` | `react-day-picker`、`shadcn` |
| `dialog.tsx` | `Dialog` | `radix-ui`、`shadcn` |
| `details.tsx` | `Disclosure` | `radix-ui`、`shadcn` |
| `input.tsx` | `Input` `Textarea` | `shadcn` |
| `kbd.tsx` | `Kbd` | `shadcn` |
| `popover.tsx` | `Popover` `Menu` | `radix-ui`、`shadcn` |
| `progress.tsx` | `Progress` | `radix-ui`、`shadcn` |
| `rolling-number.tsx` | `RollingNumber` | `number-flow` |
| `segmented.tsx` | `Segmented` | `radix-ui`、`shadcn` |
| `select.tsx` | `Select` | `radix-ui`、`shadcn` |
| `toast.tsx` | `ToastProvider` `useToast` `undo` | `sonner` |
| `tooltip.tsx` | `TooltipProvider` `Tooltip` | `radix-ui`、`shadcn` |
| `tree.tsx` | `Tree` | `react-aria-components` |
| `layout/commands.tsx` | `CommandProvider` `useActions` `CommandPalette` | `cmdk`、`shadcn` |
| `layout/page.tsx` | `Tabs` | `radix-ui`、`shadcn` |
| `lib/utils.ts` | `cn` | `clsx`、`tailwind-merge` |

### 実装レシピ（80件）

| ファイル | 名前 | 満たす振る舞い |
|---|---|---|
| `button.tsx` | `DrawnCheck` `CopyButton` | コピーしたらボタン自身をチェックと結果の文言に変え、1.5秒で戻す。長い方の文言で幅を決め、周りを動かさない。結果は role=status で読み上げる。失敗したら元のままにする |
| `button.tsx` | `HoldButton` | 周りに影響する操作は0.8秒の長押しで確定し、進み具合を塗りで示す。途中で離す、外へ出る、Esc のどれでも取り消す。キーボードでも Space か Enter の長押しで確定できるようにする。二重に確定しないように、成立後はしばらく受け付けない |
| `date-field.tsx` | `DateField` `PeriodPicker` | 打っても選んでもよい。打った値は parseDate で受ける。よく使う期間（今日、昨日、今週、先週、今月、先月）は1回で選ぶ。週は月曜始まり。始まりと終わりはどちらから押してもよい |
| `details.tsx` | `Details` | 名前と値を dl の2列にそろえる。書き写す値は、押すとコピーできるようにする |
| `field.tsx` | `Field` `FieldGrid` | 項目名、入力欄、エラー文の3段を subgrid で横の項目とそろえる。エラー文の1行分は最初から空けておく。aria-invalid と aria-describedby を入力欄に渡し、送信時は最初のエラーへ移る |
| `file-drop.tsx` | `FileDrop` | 落とす、押して選ぶ、貼り付けるのどれでも受ける。進み具合と失敗はそのファイルの行に出し、直せる失敗は再送できるようにする |
| `filter.tsx` | `useFilter` `FilterBar` `CountLink` | 同じ項目の中は「どれか」、項目どうしは「すべて」。条件は端末に記憶し、札を押して直せる。取り消しで戻した行は、条件を外さずに残す |
| `history.tsx` | `HistoryButtons` | 元に戻すとやり直すを組で置き、できないときは無効にする |
| `inline-edit.tsx` | `InlineEdit` | 押すと入力欄、Enter か欄の外で確定、Esc で取り消し、Shift+Enter で改行。編集中に対象が変わっても、始めた時の対象へ書き戻す。読むときと直すときで文字の位置を変えない |
| `input.tsx` | `NumberInput` `DateInput` `TimeInput` | 打っている途中の文字列を保ち、変換中は値を渡さない。Enter で確定、Esc で打つ前の値に戻す。全角と省略した形は parseNumber、parseDate、parseTime で受ける。範囲外は、入れるべき値を欄のそばに出し、離れると元に戻す |
| `input.tsx` | `Stepper` `stepBy` `scrub` | 刻みと上下限に合わせて増減し、小数の誤差を残さない。押し続けると連続して変わる。項目名を左右に引いても変えられる |
| `input.tsx` | `SearchInput` | / で移動、Esc で消す。変換中の文字では絞り込まない |
| `message.tsx` | `EmptyMessage` `ErrorMessage` `Banner` `LoadingMessage` | 0件は理由と次にできる操作、失敗は必ず再試行を出す。続いている状態は Banner で出し、直ったら消す。閉じるボタンは付けない |
| `motion.tsx` | `Glide` `Slide` | 面が選択肢を追うのは200ms以内。開いた直後は滑らせない。矢印キーでも同じ面が動く |
| `motion.tsx` | `scrollEdges` `useReorder` | 続きが隠れた側にだけ影を出す。並べ替えた行は元の位置から滑らせる。動きを減らす設定では動かさない |
| `slider.tsx` | `Slider` | 計画や標準の値を縦線で示し、近づくと吸い付く。ドラッグ1回を履歴の1回にし、Esc で始める前に戻す。正確な値は数値の欄と組にする |
| `split-button.tsx` | `SplitButton` | 左の文言は選んだ後も変えない |
| `steps.tsx` | `Steps` | 済み、今、これからを形と言葉で示す |
| `tag-input.tsx` | `TagInput` | Enter、読点、カンマで確定し、貼り付けた列は1行ずつ分ける。空の欄の Backspace で最後の1つを外す |
| `activity.tsx` | `ActivityList` | 書いた文と自動で残る値の変化を、同じ時系列に並べる |
| `bulk-bar.tsx` | `BulkBar` | 選んだ件数、解除、まとめてする操作を1か所に出す |
| `layout/page.tsx` | `Page` `Section` `Inspector` | 詳細を閉じたら、開いていた行へフォーカスを戻す。詳細の「次へ」「前へ」は、見えている順に進む。画面の構成はアプリごとに決め、この形に固定しない |
| `layout/root.tsx` | `Root` | 提供者（ツールチップ、通知、コマンド）を入口で1回だけ包む。アプリの色は html の data-color で付ける |
| `layout/shell.tsx` | `Shell` | ナビの形はアプリの構成を固定するので配らない。5画面以上を行き来するときだけ作る。Ctrl+K、明暗の切り替え、キーの一覧を持つ |
| `lib/drag.ts` | `startDrag` | 3px動くまでは押しただけとみなし、Esc で始める前に戻す。並べ替えは dnd kit を使う |
| `lib/format.ts` | `formatInt` `formatFixed` `formatSigned` `formatTime` `formatTimeSec` `formatDate` `daysBetween` | Intl.NumberFormat を使い、列の中では小数の桁を固定する。差は +12 / −3 / 0 の形で出す |
| `lib/hooks.ts` | `useHistory` `useShow` `changedRows` `changedKeys` `onHistoryChange` | Ctrl+Z は1操作ずつ。連続する変更は1回にまとめる。取り消せない事実（社外へ送った記録など）は、履歴の全体を書き換えて残す。戻す場所が隠れていれば、戻す直前にそこを開く |
| `lib/hooks.ts` | `usePersistentState` `useMediaQuery` `useIsWide` `useWidth` `useSize` `useHash` `useRoute` `useThumb` `useBusy` `isEditing` `focusFirstError` `restoreFocus` `useReturnFocus` `useKeepFocus` `useShortcut` | 端末の記憶は表示の設定だけに使い、業務データは保存しない。1文字のショートカットは、入力中とダイアログの表示中は動かさない。消えた要素のフォーカスは、同じ役割と名前の要素へ戻す |
| `lib/scale.ts` | `linear` `ticks` `timeTicks` `toDay` `fromDay` `weekday` `barPath` | 日付の計算は協定世界時の通し日数で行い、夏時間の影響を受けないようにする |
| `lib/timing.ts` | `ms` `timing` `reducedMotion` | 動きの長さと加減速はCSS変数から読み、動きを減らす設定を確かめる |
| `lib/trace.ts` | `reveal` `trace` | 取り消しで変わった場所を色だけで淡く示し、1つも見えていないときだけそこまで送る |
<!-- parts:end -->
