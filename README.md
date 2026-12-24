# 自己説明つき動画教材（Ver.2）

動画を重要な操作の直後に止め、「何のための操作か」を学習者に説明してもらう、数学の動画教材です。回答に足りない要素に応じて、問い返し、ヒント、関連する場面の再視聴を出し分けます。
HTML、CSS、JavaScriptだけの静的サイトで、ビルドやインストールは不要です。

**評価と応答は、キーワードと文の形による模擬AIです。生成AIにはつながっていません。**

| 文書 | 内容 |
|---|---|
| [EVALUATION.md](EVALUATION.md) | 評価の仕組み、累積評価、支援の選び方、基準の変え方 |
| [RESEARCH_LOG.md](RESEARCH_LOG.md) | ログの項目、CSVの列、保存場所 |
| [ROADMAP.md](ROADMAP.md) | 生成AIとの連携、学校で使う前の課題、未実装の機能 |
| [CHANGELOG.md](CHANGELOG.md) | Ver.1からの変更、確認した範囲、残っている課題 |

## ローカルで動かす

`index.html` をブラウザで開くと、そのまま動きます。`config.js` の `lessonUrl` を使うときと、テストを実行するときは、簡易サーバーが必要です。

```bash
python3 -m http.server 8000
```

- 学習画面: http://localhost:8000
- 試用モード: http://localhost:8000/?sandbox=1 （通常の記録や設定とは別に保存します）
- 評価と設定のテスト: http://localhost:8000/tests/
- 画面の通しテスト: http://localhost:8000/tests/e2e.html （約40秒。タブを表示したまま待ちます）

数式（KaTeX）とフォントはCDNから読み込むため、インターネット接続が必要です。接続できない場合、数式は元の記法のまま表示されます。

教員・研究者用の画面は、右上の「設定」から開きます。

## フォルダ構成

| 直したいもの | 場所 | 主な役割 |
|---|---|---|
| 公開環境の設定 | `config.js` | 配布する教材、評価の方式、教員用メニューの表示 |
| 教材の設定 | `js/lesson/` | `lesson-data.js` デモ教材 / `normalize.js` 検査とVer.1からの変換 / `teacher-view.js` 設定画面 |
| 動画再生 | `js/video/` | `player.js` 再生 / `video-view.js` 操作部 / `demo-slides.js` デモ映像 |
| 評価と支援 | `js/ai/` | `text.js` 表記揺れと否定 / `mock.js` 評価 / `cumulative.js` 累積 / `support.js` 支援の選択 / `respond.js` 応答文 / `client.js` 入口と検査 / `api.js` サーバー接続 |
| 自己説明 | `js/explain/` | `dialogue.js` 1回の回答の処理 / `explain-view.js` 表示と入力 |
| 学習ログ | `js/log/` | `logger.js` 記録と書き出し / `log-view.js` ログ画面 / `research-view.js` 評価結果の確認 |
| 学習の流れ | `js/app.js` | 上の機能をつなぐ |
| 共通処理、見た目 | `js/core/util.js`、`css/app.css` | |

`js/platform/claude.js` はClaude Artifacts上でのファイル保存だけに使います。ほかの環境では何もしません。

## 発問を追加する

1. 「設定」→「教材設定」→「自己説明ポイント」で「自己説明ポイントを追加」を押す。
2. 自動停止する時間、発問、模範的な自己説明を入力する。
3. 必要な説明要素（E1、E2…）と、それぞれのキーワード、問い返し、ヒント、再視聴区間を入力する。
4. 要素が2つ以上あれば、「つながりを追加」で「どの要素が、どの要素を可能にするか」を選ぶ。
5. 想定される誤概念（M1、M2…）を入力する。
6. 「判定を試す」に回答例を入れ、意図どおりに判定されるか確かめる。1行が1回分の回答です。
7. 「保存して反映」を押す。学習は最初からになります。

キーワードの書き方は次のとおりです。

| 書き方 | 意味 |
|---|---|
| `対角、向かい` | どれか1つがあればよい |
| 改行 | すべての行が必要 |
| `!残り` | この語があれば不一致 |
| `または` だけの行 | 前後のどちらかの組み合わせでよい |

## 教材と動画を配布する

教材設定画面での変更は、操作したブラウザの中にだけ保存されます。学習者全員に届けるには、次のようにします。

1. 動画を `video/` に置く（例: `video/lesson.mp4`）。
2. 教材設定画面の「動画の場所」に `video/lesson.mp4` と入力し、「JSONを書き出す」を押す。
3. 書き出したJSONを `lessons/` に置く。
4. `config.js` の `lessonUrl` に `"lessons/ファイル名.json"` と書く。
5. サイトを公開し直す。

自分のブラウザに以前の設定や動画が残っていると、そちらが優先されます。「配布時の教材に戻す」を押して保存し、「読み込んだ動画を外す」を押してください。

GitHubに置けるファイルは1つ100MBまでです。それより大きい動画は圧縮するか、別の場所に置いて `https://` のURLを指定します。

## GitHubとGitHub Pagesで公開する

GitHubで空のリポジトリを作ってから、このフォルダで実行します。

```bash
git init -b main
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/ユーザー名/リポジトリ名.git
git push -u origin main
```

リポジトリの Settings → Pages で、Source を「Deploy from a branch」、Branch を `main` / `(root)` にすると公開されます。
Netlify、Cloudflare Pages、大学のWebサーバーなどでも、ビルドなしでこのフォルダをそのまま置けば動きます。

### 公開中のサイトを新しい版に更新する

公開されるのは `main` ブランチの内容です。作業ブランチを送っても、公開中のサイトは変わりません。確認が済んだら、GitHubで作業ブランチから `main` へのプルリクエストを作り、マージすると公開されます。

## 生成AIにつなぐ

この版ではつなぎません。準備の状況と手順は [ROADMAP.md](ROADMAP.md)、やり取りするJSONの形は [EVALUATION.md](EVALUATION.md) を参照してください。APIキーは `config.js` を含め、ブラウザ側のファイルに書かないでください。

## 注意

- `staffMenu: false` は、URLに `?staff=1` を付けないとメニューが出ないようにするだけで、アクセス制限ではありません。
- 模範解答や判定条件も、公開したファイルから読めます。
- 氏名や出席番号など、個人が分かる情報は学習者IDに使わないでください。
