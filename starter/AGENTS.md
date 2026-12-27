# AGENTS.md

## 画面を作る、直すとき

1. `DESIGN.md` を読み、画面の主役と、その場で変えるものを決める
2. `COMPONENT_SPEC.md` の表で、したいことから部品を探す
3. `src/samples` の見本を写して始める。一覧の画面は `list-page.tsx`、現場に掲示する画面は `ANDON_SPEC.md` と `andon-screen.tsx` から
4. 主役を部品より良く伝えられるなら、承認を待たず自分で判断して作り変える。理由を `ui-original:` で1文残す
5. 一度見直し、隠しても仕事が進む言葉、囲み、色を外す（`DESIGN.md` の「引き算」）
6. `npm run check` を通し、`AUDIT_CHECKLIST.md` の項目を画面で確かめてから終える

## 約束

- 画面の文言、説明、コミットメッセージは日本語。コードの識別子は英語
- 色、余白、寸法は `src/styles/tokens.css` の名前を使う
- 同じ作り方を2か所目で使うときは、`src/components` の部品にし、`src/samples` に見本を足す
