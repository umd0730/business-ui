# business-ui

製造業の業務アプリに共通するデザインシステム。考え方、部品、見本、検査を1つにまとめ、どのアプリも同じ土台から始める。

React / TypeScript / Tailwind CSS v4 / shadcn/ui（Radix）

![稼働状況](docs/screenshots/plc-status.png)

## アプリを始める

新しく作るときも、既存アプリの画面を作り直すときも同じ。

```bash
npm install
npm run new -- ../在庫管理/frontend   # 空のフォルダか、まだないフォルダを指定する
```

部品、見本、文書、検査、AIへの指示（`AGENTS.md`、`CLAUDE.md`）が入る。最初の画面は一覧の見本で、書き換えて始める。

## 見る、確かめる

```bash
npm run dev     # 部品見本と参考例のアプリを開く
npm run check   # 型、ビルド、色と文言、部品の使用、AIスロップを調べる（Chrome か Edge を使う）
```

## 中身

| 場所 | 内容 |
|---|---|
| `DESIGN.md` | 考え方、画面の構造、作り方 |
| `COMPONENT_SPEC.md` | したいことから部品と見本を探す表 |
| `ANDON_SPEC.md` | 現場に掲示する画面 |
| `AUDIT_CHECKLIST.md` | 仕上げの確認 |
| `src/styles/tokens.css` | 色、余白、文字、寸法 |
| `src/components` | 部品 |
| `src/samples` | 見本。1ファイルが1つで、そのまま写して使える |
| `src/apps/{plc,design,exec}` | 部品を組み合わせた参考例。データは架空 |
| `starter` | 新しいアプリにだけ入るファイル |

## 改良を戻す

アプリで作った部品が2か所以上で使えそうなら、ここへ戻す。候補は `npm run check` が出す「意図して自作した部分」にある。
アプリの `package.json` の `businessUi` に、分かれた時点のコミットが残る。その後の部品の変更は `git diff <コミット> -- src/components` で調べ、必要なものを写す。
