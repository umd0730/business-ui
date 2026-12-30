# COMPONENT_SPEC.md

部品の選び方。見た目と書き方は見本で確かめる。

| 知りたいこと | 場所 |
|---|---|
| 動く見本とコード | `npm run catalog`。各見本の「コード」で、下に開く |
| 見本のファイル | `design/catalog/samples/<見本>.tsx`。1ファイルが1つの見本で、そのまま画面へ写して使える |
| 見本の一覧 | `design/catalog/samples/index.ts` |
| 部品の本体 | `design/ui`。`@ui/button` のように読み込む。細かな指定は、型とコメントにある |

画面の構成を決めてから（`DESIGN.md` の「画面の構成」）、したいことを下の表で探し、見本を写して値を差し替える。

## 押す

| したいこと | 部品 | 見本 |
|---|---|---|
| 操作を実行する | `Button`。最も大事な1つを `primary`、補助は `quiet`、戻せない削除は `danger` | `button` |
| アプリの色を選ぶ | `Root` の `color`。入口で1回だけ決める | `app-color` |
| アイコンだけで伝わる操作 | `IconButton`。`label` が読み上げ名とツールチップになる | `button` |
| コピーする | `CopyButton` | `copy-button` |
| 周りに影響する操作を確定する | `HoldButton`。0.8秒の長押し | `hold-button` |
| いつもの操作と似た操作、値の一覧から1つ | `SplitButton`、`Menu` | `menu` |
| 対応が必要なものだけに絞る | `CountLink`。件数を添える | `filter` |
| 名前とキーで呼び出す | `useActions`、`Kbd`。`Shell` を使わないときは `CommandPalette` を置き、`useShortcut("mod+k", …)` で開く | `commands` |

`CopyButton` と `HoldButton` は、終わるとボタン自身がチェックと結果の文言に変わり、しばらくして元に戻る。長い方の文言で幅を決めるので、周りは動かない。

## 選ぶ

形で、選べる数がわかる。

| 選べる数 | 形 | 部品 | 見本 |
|---|---|---|---|
| いくつでも | 左に丸いチェック | `Checkbox`、`CheckList`、`Grid` の行選択 | `check-list` |
| 1つ、比べて選ぶ | 選んだ行の右端にチェック | `ChoiceList` | `choice-list` |
| 1つ、2〜5件の短い値 | つまみが滑る | `Segmented`（値）、`Tabs`（見せ方） | `segmented` |
| 1つ、6件以上 | 開いて選ぶ | `Select` | `input` |
| 1つ、10件を超える | 打って探す | `Combobox` | `combobox` |
| 入か切、すぐに効く | つまみの溝 | `Switch` | `switch` |

## 入れる

| 値 | 部品 | 見本 |
|---|---|---|
| 文字、数値、日付、時刻 | `Input`、`Textarea`、`NumberInput`、`DateInput`、`TimeInput` | `input` |
| 個数 | `Stepper` | `stepper` |
| 見比べて決める量 | `Slider`。`NumberInput` と組にする | `slider` |
| カレンダーから選ぶ日付、期間 | `DateField`、`PeriodPicker` | `date-field` |
| 読む時間のほうが長い文章 | `InlineEdit` | `inline-edit` |
| 数が決まっていない値 | `TagInput` | `tag-input` |
| ファイル | `FileDrop` | `file-drop` |
| 一覧の検索 | `SearchInput`。`matches` で全角と半角を区別せずに探す | `search-input` |
| 項目名を引いて変える | `scrub` | `scrub` |

**並べ方** 入力欄は `Field` に入れ、`FieldGrid` に並べる（見本 `field`）。項目名、入力欄、エラー文の3段を列どうしで共有するので、項目名が2行でも、項目名のないボタンが混じっても、入力欄の高さがそろう。エラー文の1行分は最初から空いていて、出ても下の欄は動かない。送信時のエラーは、`focusFirstError` で最初の欄へ移る。`Field` を使わず、つまみや表の横に欄だけを置くときは、`NumberInput` に `strict` を付ける。空欄と範囲外の値を採らず、入れるべき値を欄のそばに出す。

## 表

2項目以上を比べる一覧は `Grid`（見本 `grid`、見るだけの一覧は `grid-list`、読み込みや0件は `grid-states`）。Excelと同じ操作で、範囲選択、入力、貼り付け、下へのコピーができる。

- `main` は行の名前の列で、横に動かしても残る。`type` で、右揃え、選択肢、カレンダー、チェックが決まる
- 編集、貼り付け、下へのコピーは、すべて `onPatch` に届く。行の移動は、つまみを引くか `Alt+↑↓`
- 画面のボタンで行を足すときは `added` に渡す。その行の名前をすぐ打てる
- 編集できる列がなければ、行のどこを押しても詳細が開く。編集できる表では、押したセルを選び、行に出る「開く」で詳細を開く
- アプリの色は選んだ範囲だけを示す。範囲を選んでいる間は、行のホバーが止まる

表に限らず、一覧、図、カードの並びでも、次の3つを組み合わせられる。

| したいこと | 部品 | 見本 |
|---|---|---|
| 条件を重ねて絞り込む | `useFilter` と `FilterBar` | `filter` |
| 選んだものをまとめて操作する | `BulkBar` | `bulk-bar` |
| 元の画面を見たまま、1件を詳しく見る | `Inspector` | `inspector` |

`Inspector` の「次へ」「前へ」は、見えている順に進める。並べ替えできる `Grid` では、`onOrder` で順番を受け取る。閉じると、開いていた行へフォーカスが戻る。図や自作の一覧では、開いている要素に `data-opened` を付けると同じように戻る。

## 枠

使うかどうかはアプリごとに決める。使わない理由は書かなくてよい。

| したいこと | 部品 |
|---|---|
| 部品が動くための土台。見た目はない。アプリの入口で1回だけ包む | `Root` |
| 5画面以上を行き来する。左のナビ、`Ctrl+K`、明暗の切り替えが入る | `Shell`。使い方は `design/catalog/main.tsx` |
| 画面名、操作、絞り込みを上の帯にそろえる | `Page`。`Shell` と組にする |

`Shell` を使わないときは、画面の一番外側を `<main>` にし、画面名を `<h1>` で書く。

## 履歴

編集する値は `useHistory` で持つ。`keep` に名前を渡すと、ほかの画面へ移って戻っても、入力と取り消しの順番が残る。連続した変更は `tag` で1回分にまとめ、終わりに `seal` を呼ぶ。社外へ送った記録のように取り消せない事実は `rewrite` で書き、`Ctrl+Z` の後も残す。

戻す場所が隠れることがある画面では、`useShow` で、戻す直前にそこを開く。見えていれば何もしない。変わる行は `changedRows`、変わる名前は `changedKeys` で調べる。

| 隠れる理由 | 開き方 |
|---|---|
| 検索、絞り込み | `useFilter` の `keep` に行の id を渡す。条件は外さず、次に何かを変えるまでその行を残す。検索も `kept` を見る |
| たたんだグループ | `openGroups` に行を渡す |
| タブ、月、時間の範囲 | 変わる値が出るタブ、月、範囲へ移す |

`Grid` のセル、入力欄、`Segmented`、`ActivityList` は自動で光る。

## 図

| 見せたいこと | 部品 | 見本 |
|---|---|---|
| 状態の移り変わり | `Timeline` と `useTimeView`。並んだ行が同じ時間軸を共有する | `timeline` |
| 測定値と管理値の関係 | `SignalChart`。範囲を淡い緑の面で塗り、上限と下限の値を線と同じ高さに書く。外れた時間は赤い面になる | `signal-chart` |
| 今の値が範囲のどこか | `RangeMeter`。同じ緑の面と、値の線 | `range-meter` |
| 月ごとの実績と比較 | `RangeChart`。押すか引いて期間を選ぶ | `range-chart` |

対象の系列はアプリの色、比較は無彩色、外れた部分は赤。値を図の中に書ければ、目盛りと凡例は要らない。

## 動かす

動きは、起きたことから選ぶ。長さと加減速は部品が持っているので、画面では決めない。

| 起きること | 使うもの | 見本 |
|---|---|---|
| 主題の数値が変わる | `RollingNumber`。後ろの単位は `unit` に渡す。表の中では使わない | `rolling-number` |
| 選択肢をなぞる | `Glide` で囲み、選択肢に `data-glide` を付ける。`hover:bg-hover` は付けない | `glide` |
| 選んだものが替わる | `Slide` で囲み、選択肢に `data-thumb` を付ける | `slide` |
| 行やカードの並び順が変わる | `useReorder`。行に `data-row` を付ける | `reorder` |
| 図の値が変わる | `<svg className="morph">`。棒は `barPath` で描く | `morph` |
| 図の中の帯を押せる | `className="band"` | `band` |
| 元に戻す、やり直す | `useHistory`。セルと入力欄は自動で光る。ほかの場所は `data-trace` を付ける。変わった所が1つも見えていないときだけ、そこまで送る | `trace` |
| 計画や標準の値に合わせる | `Slider` に `target` を渡す。近づくと吸い付く | `slider` |
| 帯の始まりと終わりの時刻を読む | `Timeline` の帯に `data-edges` を付ける。縦線が吸い付く | `timeline` |
| 表の続きが隠れる | `onScroll={scrollEdges}`。固定した見出しに `edge-y`、列に `edge-x` を付ける | `edge` |
| 通知が消える | `useToast`。残り時間の線が付く | `toast` |
| たたんだ内容を開く | `Disclosure` | `disclosure` |
| 自作のボタンを押す | `className="press"`。押すとわずかに沈む | `button` |
| コピーや長押しが終わる | `CopyButton`、`HoldButton`。ボタン自身が結果に変わる | `copy-button`、`hold-button` |

次の部品には最初から入っている。重ねて付けない。

| 動き | 入っている部品 |
|---|---|
| なぞると面が追う | `Menu`、`Select`、`Combobox`、`FilterBar`、`CommandPalette` |
| 選んだ場所へ滑る | `Segmented`、`Tabs`、`Shell` のナビ |
| 行が滑る、続きが隠れた側に影が出る | `Grid` |
| 元に戻した場所が光る | `useHistory` を使うすべての画面 |
| 図が続けて変わる | `RangeChart` |
| その場から開く | `Popover`、`Menu`、`Select`、`Dialog`、`Inspector` |

どれも、端末の「動きを減らす」設定では動かずに結果だけが出る。ここにない動きは、画面で作らず `design/ui/motion.tsx` に足す。

## 伝える

| 伝えること | 部品 | 見本 |
|---|---|---|
| 1件の属性 | `Details`。書き写す値は `copy` を付けると押してコピーできる | `details` |
| 画面や詳細の中の区画 | `Section` | `section` |
| 仕事の現在地 | `Steps` | `steps` |
| 親子の構成 | `Tree` | `tree` |
| やり取りと変化の記録 | `ActivityList` | `activity` |
| 普段は見ない内容 | `Disclosure`。`summary` に要点を書く | `disclosure` |
| 時間のかかる処理 | `Progress` | `progress` |
| 続いている状態 | `Banner`。直ると消える | `banner` |
| 見えない場所で起きた結果 | `useToast`。戻せるなら `undo(h.undo)` を付ける。`HistoryButtons` と同じ履歴を使い、次の変更をすると通知は閉じる | `toast` |
| 読み込み中、失敗、0件 | `LoadingMessage`、`ErrorMessage`、`EmptyMessage` | `message` |

## 重ねる

近いものから検討する。`Esc` は、手前の面から1つずつ閉じる。閉じると、開いた部品へフォーカスが戻る。

| 順 | 部品 | 見本 |
|---|---|---|
| 1 | `Popover` その場で終わる選択 | `popover` |
| 2 | `Inspector` 元の画面を見たままの詳細と編集 | `inspector` |
| 3 | `Dialog` 戻せない操作の確認と、社外へ送る内容の入力 | `dialog` |

## 現場表示

考え方は `ANDON_SPEC.md`。

| したいこと | 部品 | 見本 |
|---|---|---|
| 掲示する画面の土台 | `AndonScreen` | `andon-screen` |
| 1台分の状態 | `AndonTile` | `andon-tile` |
| 手袋のまま押す操作 | `AndonButton`。`HoldButton` には `andonButton` を渡して大きさをそろえる | `andon-button` |

## 共通の状態

すべての部品が同じ約束で動く。

| 状態 | 見え方 |
|---|---|
| default | 入力欄は、下辺が背景と3:1以上の線。ボタンは1pxの輪郭と影 |
| hover | 背景が一段濃くなる。開いた選択肢では、1つの面が追いかける |
| focus-visible | アプリの色の外枠2px。行やセルは内側 |
| active | わずかに沈み、離すと戻る |
| disabled | 文字と面を薄くする。理由があればツールチップで示す（`disabledReason`） |
| loading | 寸法はそのまま、回転の印に置き換わる。150ms以内に終われば出ない |
| error | 赤い枠と淡い赤の面。欄の下に、入れるべき値を書く |
| empty | 理由と、次にできる操作 |

## 部品から変えてよいとき

部品は2つに分けて考える。

| 種類 | 含まれるもの | 自作するとき |
|---|---|---|
| **主役と枠** | 表、図、スライダー、タブ、つまみ、ナビ、画面の枠 | 自由。理由も書かなくてよい |
| **基本の部品** | ボタン、入力欄、選択、チェック、入と切、メニュー、ダイアログ | 自分で判断してよい。理由を1文残す |

基本の部品は、どの画面でも同じに動くから、利用者は1回覚えれば済む。それでも、画面の主役に溶け込ませたほうが良くなることがある。

| 変えると良くなる例 | 理由 |
|---|---|
| 停止の帯そのものを押して、理由を付ける | 帯の長さが時間を表し、対象と操作が同じ場所にある |
| 図の寸法を押して、その値の入力欄へ移る | 形のどこを変えるかを、言葉で探さなくて済む |

理由は、開始タグの中か直前の行に書く。`npm run check` が、理由のない自作を探し、理由のあるものを一覧にする。

```tsx
{/* ui-original: 停止の帯そのものを押して理由を付ける。幅が時間の長さを表す */}
<button type="button" aria-label="停止 09:12から14分" … />
```

- 形と動きは自由に変えてよい。色と余白の名前、共通の状態、キーボード操作、読み上げ名は、主役も基本の部品も同じにする
- 理由には、利用者にとって何が良くなるかを書く。書けないときは、部品のほうが合っている
- 同じものを2か所目で使うときは、部品にする

## 部品を足すとき

1. 使う場面を1文で書く。既存の部品で足りるなら、そちらを使う
2. `design/ui` に作り、共通の状態をそろえる
3. `design/catalog/samples` に、実物に近い値で動く見本を1ファイル足し、`index.ts` に並べる
4. この文書の表に1行足す

見本か文書が抜けると、`npm run check` が知らせる。読み込みの表示は部品の `loading` が受け持つので、画面では作らない。

`shadcn add` した部品は、shadcnの色名のままでも動く。余白、角丸、影、文字の太さを `tokens.css` の名前に置き換えてから使う。新しい寸法の名前は `design/ui/lib/utils.ts` にも登録する。
