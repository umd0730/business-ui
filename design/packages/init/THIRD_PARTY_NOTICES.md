# 第三者の権利表示

部品の検索（`business-ui`）の依存は開発の依存にだけ入り、アプリの画面には入らない。

`catalog/oss.json` はライブラリの一覧、`catalog/components.json` は部品の一覧で、各ライブラリのコードは含まない。実装例はこのリポジトリで書いたもの（MIT）。ライブラリを足すときは、そのライブラリのライセンスに従う。

<!-- licenses:start（npm run licenses -- update で作る。手で直さない） -->

このパッケージは第三者のコードを含まず、次を npm の依存として取得する。

| 名前 | ライセンス | 著作権表示 |
|---|---|---|
| minisearch | MIT（部品の検索） | Copyright 2022 Luca Ongaro |

## 外部の参考部品の情報

`catalog/external.json` は、次の部品の出典と使い方の一覧。部品のコードは含まない。ただし、属性の根拠として、公開ソースの行の短い抜粋（1か所1行）を載せる。使用例はこのリポジトリで書いた。

| 名前 | ライセンス | 著作権表示 | 確認した版 |
|---|---|---|---|
| [Magic UI](https://github.com/magicuidesign/magicui) | MIT | Copyright (c) Magic UI | `516f1b5bf04f057a2c852e8d8f56e31ee7a501cc` |
| [AffectUI](https://github.com/flohoeller/affectui) | MIT | Copyright (c) 2026 Florian Höller (adfects) | `c4ca5e1f70da04c2f360736ca4cae92480dca983` |
| [Motion-Primitives](https://github.com/ibelick/motion-primitives) | MIT | Copyright (c) 2024 ibelick | `120f64f6ca60348e251f929e9c81f11ccbe45eda` |
| [Tremor Raw](https://github.com/tremorlabs/tremor) | Apache-2.0 | Copyright (c) 2025 Tremor | `ca4d588f47820ff3d514d37fa4ee08a4222dec11` |

## 外部の公式見本へのリンク（権利台帳）

`catalog/samples.json` が持つのは、公式の見本のリンク、名前、対応する部品だけ。コード、画像、動画は写していない。外部への接続は、利用者がリンクを開いたときだけ起きる。`preview` の動く案は、このリポジトリで書いたもの。

| 出典 | 作者（著作権表示） | ライセンス | 確認した版 | 確認日 | 扱い |
|---|---|---|---|---|---|
| [UI Moments](https://guanmo-ai.github.io/ui-moments/) | 观默 (Guanmo)、Copyright (c) 2026 guanmo-ai | [MIT](https://github.com/guanmo-ai/ui-moments/blob/a82d4693aa965034e676f0abf3bd4fcbdac8243c/LICENSE) | `a82d4693aa965034e676f0abf3bd4fcbdac8243c` | 2026-12-31 | MIT のオリジナル部品（gallery/originals）だけを厳選し、リンクを持つ。同梱の Fluent UI と Astryx の見本、フォントは対象にしない。コードは写していない |
| [interior.dev](https://www.interior.dev/) | ozzy (ddoemonn)、Copyright (c) 2026 ozzy | [MIT](https://github.com/ddoemonn/interior/blob/c77076910d9843d4502356412354909842ff4f9d/LICENSE) | `c77076910d9843d4502356412354909842ff4f9d` | 2026-12-31 | 公式の見本へのリンクだけを持つ。コード、画像、動画は写さない。見本はブラウザで開いた人だけが接続する |
| [Sonner](https://sonner.emilkowal.ski) | Emil Kowalski、Copyright (c) 2023 Emil Kowalski | [MIT](https://github.com/emilkowalski/sonner/blob/0d32cb4cdab9bba16d373bd2b73450c1ae4a321b/LICENSE.md) | `0d32cb4cdab9bba16d373bd2b73450c1ae4a321b` | 2026-12-31 | 公式の見本へのリンクだけを持つ。コード、画像、動画は写さない。見本はブラウザで開いた人だけが接続する |
| [Vaul](https://vaul.emilkowal.ski) | Emil Kowalski、Copyright (c) 2023 Emil Kowalski | [MIT](https://github.com/emilkowalski/vaul/blob/3e97aac6a38e4481bade71d7233ed6002e80f9b0/LICENSE.md) | `3e97aac6a38e4481bade71d7233ed6002e80f9b0` | 2026-12-31 | 公式の見本へのリンクだけを持つ。コード、画像、動画は写さない。見本はブラウザで開いた人だけが接続する |
| [Motion-Primitives](https://motion-primitives.com) | ibelick、Copyright (c) 2024 ibelick | [MIT](https://github.com/ibelick/motion-primitives/blob/120f64f6ca60348e251f929e9c81f11ccbe45eda/LICENCE.md) | `120f64f6ca60348e251f929e9c81f11ccbe45eda` | 2026-12-31 | 公式の見本へのリンクだけを持つ。コード、画像、動画は写さない。見本はブラウザで開いた人だけが接続する |

<!-- licenses:end -->

## 外部の部品の抜粋の条件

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
