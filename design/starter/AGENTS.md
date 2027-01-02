# AGENTS.md

## 画面を作る、直すとき

1. `design/DESIGN.md` を読み、利用者が最初に知りたいことと、その場で変えるものを書き出す。画面や領域ごとに主な作業を決め、何を常時、条件付き、参照時、初回に見せるかを決める（「いつ見せるか」）
2. 構成を2つ以上考えて選ぶ。枠も主役の形も自由に決めてよい。よくある管理画面の形から始めない。現場に掲示する画面は `design/ANDON_SPEC.md` に従う
3. 見た目の値は `npm run -s business-ui -- design` で確かめる。`fonts`、`colors`（`--color <色>` で1色の全部の値）、`layout`、`motion`、`andon`、`principles` を後ろに付けると詳細、`--json` も使える。アプリの色を6色から1つ選び、文字は標準と太字だけ、主ボタンは1画面に1つにする。`design/ui/styles/tokens.css` を直したアプリでは、そちらの値を優先する
4. 主役を作り、周りの操作は `design/COMPONENT_SPEC.md` の表から部品を選んで、`design/catalog/samples` の見本を写す。表にないものは `npm run -s business-ui -- search "<したいこと>"` で探し、`show <id>` で避ける用途とライセンスを確かめる。本番の依存を足す前に、利用者と合意する。「おしゃれ」「高級感」のような見た目の言葉でも探せる。通常検索には実用的な動きも含まれ、`--effects` は印象を作る演出に絞る。紹介する画面は、第一印象を `--intent showcase --focus first-impression`、製品体験を `--intent showcase --focus experience`、機能操作を検索語と `--intent input` などで個別に探す
   - 「参考の外部部品」は、名前、ライセンス、導入条件を確かめ、利用者と合意してから取り込む
   - 削除の確かめ方、保存結果の知らせ方、並べ替え方などの主要な操作は、作る前に `npm run -s business-ui -- decide <部品id かテーマ> --screen <画面>` を実行し、出力に従う。利用者に聞くときは `preview` で動く案を見せ、答えを `select <テーマ=案> --by user` で保存する。保存済みの案は聞き直さない
5. ボタンや入力欄などの基本の部品を自作するときも、承認は要らない。理由を `ui-original:` で1文残す
6. 一度見直し、隠しても仕事が進む言葉、囲み、色を外す（`design/DESIGN.md` の「引き算」）

## 終える前に

画面を作った、直したときは、AI自身がここまで済ませてから終える。終えようとすると `design/scripts/stop-gate.mjs` が確かめ、残っていれば差し戻す。

1. `npm run check` を通す
2. `npm run review` で画面を撮る。開いて初めて見える面（詳細、ダイアログ、メニュー）を足したら、開き方を `design/review.config.mjs` に書く
3. 「コードは変わったが、見た目は同じ」に出た画面のうち、動きを変えたものは、自分で操作して確かめてから `npm run review -- motion <id> <変えた動き>` で審査に出す。書くのは変えた事実だけで、理由や意図は書かない
4. 審査役 `ui-reviewer` を呼び、表示された画面の id だけを渡す。自分では採点せず、意図も説明しない
5. `npm run review:record` で記録する。不適合は直し、2 へ戻る。2回目の審査で残ったものは、画像を見せて利用者に判断を求める
6. `npm run verify` が通ったら、審査の結果、「次に直すこと」、残した `ui-original` の理由を報告する。「次に直すこと」は、頼まれたときだけ直す

`npm run review:accept` は、利用者が認めると言ったときだけ使う。`design/review/` の記録とフックの設定を、検査を通すために書き換えない。

## 約束

- 画面の文言、説明、コミットメッセージは日本語。コードの識別子は英語
- アプリの色は `src/main.tsx` の `<Root color="…">` で選ぶ。選べる6色は `design/DESIGN.md` の「色」にある
- 色、余白、寸法は `design/ui/styles/tokens.css` の名前を使う
- 動きは `design/COMPONENT_SPEC.md` の「動かす」から、起きることで選ぶ（数値が変わる、なぞる、選ぶ、並べ替えるなど）
- 同じ作り方を2か所目で使うときは、`design/ui` の部品にし、`design/catalog/samples` に見本を足す
- 画面は `src/` に作り、`src/main.tsx` の一覧に1行ずつ登録する
