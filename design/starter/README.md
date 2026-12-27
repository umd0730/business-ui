# アプリ名

```bash
npm install
npm run dev     # 画面を開く
npm run check   # 型、ビルド、デザインシステムとAIスロップの検査（Chrome か Edge を使う）
npm run review  # 画面を撮り、別のAIによる審査を始める
npm run verify  # 検査と、審査の記録がそろっているかを確かめる
```

最初の画面は `src/apps/main/orders-page.tsx`。これを書き換えて始める。画面は `src/main.tsx` で登録する。
「部品見本」は開発中だけナビに出る。
文書、検査、審査の記録は `design/` にまとまっている。考え方は `design/DESIGN.md`、部品は `design/COMPONENT_SPEC.md` から探す。
