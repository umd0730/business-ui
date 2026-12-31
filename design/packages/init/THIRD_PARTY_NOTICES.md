# 第三者の権利表示

このパッケージは第三者のコードを含まず、次を npm の依存として取得する。部品の検索（`business-ui`）だけが使い、アプリの画面には入らない。

| 名前 | ライセンス | 著作権表示 |
|---|---|---|
| minisearch | MIT | Copyright 2022 Luca Ongaro |

`catalog/oss.json` はライブラリの一覧、`catalog/components.json` は部品の一覧で、各ライブラリのコードは含まない。実装例はこのリポジトリで書いたもの（MIT）。ライブラリを足すときは、そのライブラリのライセンスに従う。

## 外部の参考部品の情報

`catalog/external.json` は、次の部品の出典と使い方の一覧。部品のコードは含まない。ただし、属性の根拠として、公開ソースの行の短い抜粋（1か所1行）を載せる。使用例はこのリポジトリで書いた。

| 名前 | ライセンス | 著作権表示 | 確認した版 |
|---|---|---|---|
| [Magic UI](https://github.com/magicuidesign/magicui) | MIT | Copyright (c) Magic UI | `516f1b5bf04f057a2c852e8d8f56e31ee7a501cc` |
| [AffectUI](https://github.com/flohoeller/affectui) | MIT | Copyright (c) 2026 Florian Höller (adfects) | `c4ca5e1f70da04c2f360736ca4cae92480dca983` |

部品の見本に出るロゴと商標は、それぞれの権利者のもの。抜粋には、次の条件が付く。

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 外部の公式見本へのリンク（権利台帳）

`catalog/samples.json` が持つのは、公式の見本のリンク、名前、対応する部品だけ。コード、画像、動画は写していない。外部への接続は、利用者がリンクを開いたときだけ起きる。`preview` の動く案は、このリポジトリで書いたもの。

| 出典 | 作者（著作権表示） | ライセンス、規約 | 確認した版 | 確認日 | 扱い |
|---|---|---|---|---|---|
| [UI Moments](https://guanmo-ai.github.io/ui-moments/) | 观默 (Guanmo)、Copyright (c) 2026 guanmo-ai | MIT | `a82d4693aa965034e676f0abf3bd4fcbdac8243c` | 2026-12-31 | `gallery/originals` の独自部品を厳選してリンク。同梱の Fluent UI と Astryx の見本、フォントは対象外 |
| [Screenrove](https://screenrove.com/motion) | Screenrove | [利用規約](https://screenrove.com/terms)（2026-12-06 発効）。再利用できるライセンスはない | — | 2026-12-31 | 任意の公式見本リンクだけ。自動の一括取得、再実装の転載、画像と動画の転載をしない。紹介先は、下の上流 OSS にあるものだけ |
| [interior.dev](https://github.com/ddoemonn/interior) | Copyright (c) 2026 ozzy | MIT（有料の Interior Pro は対象外） | `c77076910d9843d4502356412354909842ff4f9d` | 2026-12-31 | Screenrove の見本の上流 |
| [Sonner](https://github.com/emilkowalski/sonner) | Copyright (c) 2023 Emil Kowalski | MIT | `0d32cb4cdab9bba16d373bd2b73450c1ae4a321b` | 2026-12-31 | 同上 |
| [Vaul](https://github.com/emilkowalski/vaul) | Copyright (c) 2023 Emil Kowalski | MIT | `3e97aac6a38e4481bade71d7233ed6002e80f9b0` | 2026-12-31 | 同上。動きを減らす設定への対応は確認できていない |
| [Motion-Primitives](https://github.com/ibelick/motion-primitives) | Copyright (c) 2024 ibelick | MIT | `120f64f6ca60348e251f929e9c81f11ccbe45eda` | 2026-12-31 | 同上。動きを減らす設定への対応は確認できていない |
| [WAI-ARIA Authoring Practices Guide](https://github.com/w3c/aria-practices) | Copyright © W3C | W3C-20230101 | `cd214bd34a458293874367971d546c7c08c0e5d7` | 2026-12-31 | 同上 |

Screenrove の行のライセンス欄は Screenrove 自身の規約で、紹介先の上流 OSS のライセンスとは別。部品の表示に出る作者とライセンスは、配布元（上流）のもの。
