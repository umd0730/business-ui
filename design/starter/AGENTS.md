# AGENTS.md

## 画面を作る、直すとき

1. `design/DESIGN.md` を読み、画面の主役と、その場で変えるものを決める
2. `design/COMPONENT_SPEC.md` の表で、したいことから部品を探す
3. `src/samples` の見本を写して始める。一覧の画面は `list-page.tsx`、現場に掲示する画面は `design/ANDON_SPEC.md` と `andon-screen.tsx` から
4. 主役を部品より良く伝えられるなら、承認を待たず自分で判断して作り変える。理由を `ui-original:` で1文残す
5. 一度見直し、隠しても仕事が進む言葉、囲み、色を外す（`design/DESIGN.md` の「引き算」）

## 終える前に

画面を作った、直したときは、AI自身がここまで済ませてから終える。終えようとすると `design/scripts/stop-gate.mjs` が確かめ、残っていれば差し戻す。

1. `npm run check` を通す
2. `npm run review` で画面を撮る。開いて初めて見える面（詳細、ダイアログ、メニュー）を足したら、開き方を `design/review.config.mjs` に書く
3. 審査役 `ui-reviewer` を呼び、表示された画面の id だけを渡す。自分では採点せず、意図も説明しない
4. `npm run review:record` で記録する。不適合は直し、2 へ戻る。3回で残ったものは、画像を見せて利用者に判断を求める
5. `npm run verify` が通ったら、審査の結果と、残した `ui-original` の理由を報告する

`npm run review:accept` は、利用者が認めると言ったときだけ使う。`design/review/` の記録とフックの設定を、検査を通すために書き換えない。

## 約束

- 画面の文言、説明、コミットメッセージは日本語。コードの識別子は英語
- 色、余白、寸法は `src/styles/tokens.css` の名前を使う
- 同じ作り方を2か所目で使うときは、`src/components` の部品にし、`src/samples` に見本を足す
