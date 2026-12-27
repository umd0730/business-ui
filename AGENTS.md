# AGENTS.md

業務アプリに共通するデザインシステム。新しいアプリも、作り直すアプリも、ここから始める。

## このリポジトリを直すとき

- 文書には、普遍的な考え方、構造、見本を書く。細かな禁止事項は `scripts/audit-ui.mjs` に入れて機械で調べる
- 部品を足す、変えるときは、`src/samples` の見本と `COMPONENT_SPEC.md` の表も同時に直す
- `src/apps/{plc,design,exec}` は、部品を組み合わせた参考例。部品は参考例に依存させない
- `starter/` は新しいアプリに入るファイル。`npm run new` で作ったアプリの `npm run check` が通ることを確かめる
- 画面を見て判断できることは文書へ、機械で判定できることは `scripts/audit-*.mjs` へ入れる。AIスロップの規則を変えたら、`scripts/slop-bad.html` と `slop-good.html` も直す
- `npm run check` を通し、`AUDIT_CHECKLIST.md` の項目を画面で確かめてから終える

## 約束

- 画面の文言、説明、コミットメッセージは日本語。コードの識別子は英語
- コミットの件名は `feat: 〜できるようにする` の形。1文で説明できる単位に分ける
