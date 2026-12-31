# ライセンスの検査

検索に出るものと配布パッケージの依存を、OSS の決まったライセンスに限る。判定は `design/packages/license-policy.mjs`、検査は `design/packages/licenses.mjs` が正本（business-ui のリポジトリ。`npm run new` で作ったアプリにはこの文書だけが入る）。

## 許可するライセンス

| ライセンス | 条件 |
|---|---|
| MIT、ISC、BSD-2-Clause、BSD-3-Clause | 著作権表示とライセンス文を残す |
| Apache-2.0 | 著作権表示を残し、NOTICE があれば添える |
| OFL-1.1 | フォント（`@fontsource/*`、`@fontsource-variable/*`）だけ |

複合する式は、次のように読む。

- `A OR B`: 許可できる側を選ぶ。第三者表示には、選んだ方と元の式を書く
- `A AND B`: 両方とも許可できるときだけ通す
- `MIT + Commons Clause`、`WITH` の例外、末尾の `+`、SPDX として読めない指定、記載なし: 通さない

## 何を、どこまで調べるか

| 対象 | 例外 |
|---|---|
| 登録（`oss.json`、`external.json` と `samples.json` の出典） | なし |
| 配るパッケージの依存（推移を含む）と、`business-ui-init` が利用先に足すもの | なし |
| ルートの `package-lock.json` のうち、上に当たらないもの（参考例、開発の道具、`npm run new` のアプリがそのまま使う依存） | `licenses.reviewed.json` に理由を書いたものだけ |
| 登録ライブラリが引き込む推移の依存（配らない。利用先が npm から取る） | 同上 |

調べないもの: 各パッケージに同梱されたファイルごとのライセンス（宣言した値だけを見る）、任意の peer、`business-ui-init` を使わずに利用者が足す依存、外部の参考部品を写したコード、リンク先の文書（仕様や公式の説明）の利用条件、`design/bench/baseline.tgz`（速さを比べる固定の旧版。どこにも配らない）。

## 例外

**例外がないのは、配布パッケージ（tgz）の依存と `business-ui-init` が足すもの。`npm run new` で作るアプリは、ルートの `package.json` と `package-lock.json` をそのまま使うので、下の表の依存が入る。** 利用するアプリでは、自分の条件で確かめる。ライセンスが分からないものは、例外にしない。

<!-- licenses:start（npm run licenses -- update で作る。手で直さない） -->

| 名前 | ライセンス | `npm run new` のアプリ | 理由 |
|---|---|---|---|
| `tslib` | 0BSD | 本番の依存に入る | radix-ui、dnd kit、cmdk、echarts などが使う TypeScript の補助関数。表示を求めない条件 |
| `lightningcss*` | MPL-2.0 | 開発の依存に入る | vite と Tailwind CSS がビルドに使う CSS の変換器。ファイル単位のコピーレフトで、改変せず、配布パッケージに入れない |
| `graceful-fs` | BlueOak-1.0.0 | 開発の依存に入る | ビルドと shadcn の道具が使うファイル操作。配布パッケージに入れない |
| `minimatch` | BlueOak-1.0.0 | 入らない（登録ライブラリが引き込む） | shadcn の道具が使うファイル名の照合。配布パッケージに入れない |
| `isexe` | BlueOak-1.0.0 | 入らない（登録ライブラリが引き込む） | shadcn の道具が使う実行ファイルの判定。配布パッケージに入れない |
| `@isaacs/nonrecursive-glob-match` | BlueOak-1.0.0 | 入らない（登録ライブラリが引き込む） | shadcn の道具が使うファイル名の照合。配布パッケージに入れない |
| `caniuse-lite` | CC-BY-4.0 | 入らない（登録ライブラリが引き込む） | shadcn の道具が使うブラウザの対応表（データ）。配布パッケージに入れない |

<!-- licenses:end -->

例外の正本は、business-ui のリポジトリの `design/packages/licenses.reviewed.json`。

## 命令

```bash
npm run licenses              # 通信せずに調べる。CI が毎回実行する
npm run licenses -- update    # 版とライセンスを取り直し、記録と第三者表示を書く（npm ci の後で）
npm run licenses -- notices   # 第三者表示だけを書き直す
npm run licenses -- remote    # 登録ライブラリと配る依存を今の版で解決し直して調べる。何も書かない
```

`npm run licenses` は、次のときに失敗する。

- 許可外か、ライセンスが分からないもの（例外の一覧にないもの）がある
- 一覧に `avoid`（入れないもの）が載っている
- 配る側の版の指定に、調べた版が入らない。配る依存を手で確かめた値で上書きしている
- 依存や登録の版が `licenses.lock.json` にない、入っているパッケージの記載が記録と違う、登録のライセンスが配布物の記載と違う
- 第三者表示や NOTICE が記録と違う、使っていない例外が残っている

## 失敗したとき

1. 依存や登録を足した、版を上げた: `npm ci`、`npm run licenses -- update` の順に実行し、差分を確かめる
2. 許可外が出た: その依存や登録をやめる。配らない推移の依存に限り、理由を書いて `exceptions` に足せる。足すのは人の合意を取ってから
3. 記載がない、書き方が SPDX でない: 配布物のライセンス文で確かめられたときだけ、`manifest` に値（`license`）、元の記載（`declared`。ないときは `null`）、根拠（`source`）を書く。確かめられなければ使わない。読める記載と、配る依存は上書きできない

`licenses.lock.json` は手で直さない。配布元の版は後から増えるので、`.github/workflows/licenses.yml` が週に1回 `remote` を実行する。
