# COMPONENT_SPEC.md

部品の選び方。見た目と書き方は見本で確かめる。

| 知りたいこと | 場所 |
|---|---|
| 動く見本とコード | `npm run dev` で開くアプリの「部品見本」。各見本の「コード」で、下に開く |
| 見本のファイル | `src/samples/<見本>.tsx`。1ファイルが1つの見本で、そのまま画面へ写して使える |
| 見本の一覧 | `src/samples/index.ts` |
| 部品の本体 | `src/components`。細かな指定は、型とコメントにある |

画面を作るときは、したいことを下の表で探し、見本を写してから値を差し替える。一覧の画面は `list-page` から始める。

## 押す

| したいこと | 部品 | 見本 |
|---|---|---|
| 操作を実行する | `Button`。最も大事な1つを `primary`、補助は `quiet`、戻せない削除は `danger` | `button` |
| アイコンだけで伝わる操作 | `IconButton`。`label` が読み上げ名とツールチップになる | `button` |
| コピーする | `CopyButton` | `copy-button` |
| 周りに影響する操作を確定する | `HoldButton`。0.8秒の長押し | `hold-button` |
| いつもの操作と似た操作、値の一覧から1つ | `SplitButton`、`Menu` | `menu` |
| 対応が必要なものだけに絞る | `CountLink`。絞り込みの帯の右端か、表の下に件数を出す | `list-page` |
| 名前とキーで呼び出す | `useActions`、`Kbd` | `commands` |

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

**並べ方** 入力欄は `Field` に入れ、`FieldGrid` に並べる（見本 `field`）。項目名、入力欄、エラー文の3段を列どうしで共有するので、項目名が2行でも、項目名のないボタンが混じっても、入力欄の高さがそろう。エラー文の1行分は最初から空いていて、出ても下の欄は動かない。送信時のエラーは、`focusFirstError` で最初の欄へ移る。

## 表

2項目以上を比べる一覧は `Grid`（見本 `grid`、読み込みや0件は `grid-states`）。Excelと同じ操作で、範囲選択、入力、貼り付け、下へのコピーができる。

- `main` は行の名前の列で、横に動かしても残る。`type` で、右揃え、選択肢、カレンダー、チェックが決まる
- 編集、貼り付け、下へのコピーは、すべて `onPatch` に届く
- 青は選んだ範囲だけを示す。範囲を選んでいる間は、行のホバーが止まる
- 絞り込みは `useFilter` と `FilterBar`、選んだ行への操作は `BulkBar`、1件の詳細は `Inspector`。組み合わせ方は見本 `list-page`

## 図

| 見せたいこと | 部品 | 見本 |
|---|---|---|
| 状態の移り変わり | `Timeline` と `useTimeView`。並んだ行が同じ時間軸を共有する | `timeline` |
| 測定値と管理値の関係 | `SignalChart`。範囲を淡い緑の面で塗り、上限と下限の値を線と同じ高さに書く。外れた時間は赤い面になる | `signal-chart` |
| 今の値が範囲のどこか | `RangeMeter`。同じ緑の面と、値の線 | `range-meter` |
| 月ごとの実績と比較 | `RangeChart`。押すか引いて期間を選ぶ | `range-chart` |
| 主題の数値の変化 | `RollingNumber` | `scrub` |

対象の系列は青、比較は無彩色、外れた部分は赤。値を図の中に書ければ、目盛りと凡例は要らない。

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
| 見えない場所で起きた結果 | `useToast`。戻せるなら `undo(h.undo)` を付ける。`HistoryButtons` と同じ履歴を使う | `toast` |
| 読み込み中、失敗、0件 | `LoadingMessage`、`ErrorMessage`、`EmptyMessage` | `message` |

## 重ねる

近いものから検討する。`Esc` は、手前の面から1つずつ閉じる。閉じると、開いた部品へフォーカスが戻る。

| 順 | 部品 | 見本 |
|---|---|---|
| 1 | `Popover` その場で終わる選択 | `popover` |
| 2 | `Inspector` 一覧を見たままの詳細と編集 | `list-page` |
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
| default | 入力欄は背景と3:1以上の枠。ボタンは薄い枠と影 |
| hover | 背景が一段濃くなる |
| focus-visible | 青い外枠2px。行やセルは内側 |
| active | わずかに沈み、離すと戻る |
| disabled | 文字と面を薄くする。理由があればツールチップで示す（`disabledReason`） |
| loading | 寸法はそのまま、回転の印に置き換わる。150ms以内に終われば出ない |
| error | 赤い枠と淡い赤の面。欄の下に、入れるべき値を書く |
| empty | 理由と、次にできる操作 |

## 部品から変えてよいとき

基本は部品をそのまま使う。同じ見た目が同じ動きをするから、利用者は1回覚えれば済む。
そのうえで、**意図した差別化は、作る人が自分で判断して変えてよい。承認は要らない。** 画面の主役を、部品より良く伝えられるときが、変えるときになる。

| 変えると良くなる例 | 理由 |
|---|---|
| 停止の帯そのものを押して、理由を付ける | 帯の長さが時間を表し、対象と操作が同じ場所にある |
| 指標の数値を押して、グラフを切り替える | 数値の一覧と切り替えが1つになる |
| 図の中の線をつかんで、上限を決める | すべての候補と見比べながら決められる |

変えた場所には、開始タグの中か直前の行に、理由を1文で残す。`npm run check` が、部品を使っていない場所を探し、理由のあるものを一覧にする。

```tsx
{/* ui-original: 図の中の上限線をつかんで動かす。すべての棒と見比べながら決める */}
<span role="slider" tabIndex={0} aria-label="負荷率の上限" … />
```

- 形と動きは自由に変えてよい。色と余白の名前、共通の状態、キーボード操作、読み上げ名は、部品と同じにする
- 理由には、利用者にとって何が良くなるかを書く。書けないときは、部品のほうが合っている
- 同じものを2か所目で使うときは、部品にする

## 部品を足すとき

1. 使う場面を1文で書く。既存の部品で足りるなら、そちらを使う
2. `src/components/ui` に作り、共通の状態をそろえる
3. `src/samples` に、実物に近い値で動く見本を1ファイル足し、`index.ts` に並べる
4. この文書の表に1行足す

見本か文書が抜けると、`npm run check` が知らせる。

`shadcn add` した部品は、shadcnの色名のままでも動く。余白、角丸、影、文字の太さを `tokens.css` の名前に置き換えてから使う。新しい寸法の名前は `src/lib/utils.ts` にも登録する。
