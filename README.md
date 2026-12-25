# 自己説明つき動画教材（Ver.3.2）

動画を重要な操作の直後に止め、「何のための操作か」を学習者に説明してもらう、数学の動画教材です。目次は高等学校学習指導要領（平成30年告示）の数学6科目に沿い、科目、単元、内容ごとに教材を選べます。回答に足りない要素に応じて、問い返し、ヒント、関連する場面の再視聴を出し分けます。動画のあとには確認問題があり、自分の説明、メモと合わせて「学習のまとめ」として印刷できます。
HTML、CSS、JavaScriptだけの静的サイトで、ビルドやインストールは不要です。

**評価と応答は、キーワードと文の形による模擬AIです。生成AIにはつながっていません。**

| 文書 | 内容 |
|---|---|
| [EVALUATION.md](EVALUATION.md) | 評価の仕組み、累積評価、支援の選び方、基準の変え方 |
| [RESEARCH_LOG.md](RESEARCH_LOG.md) | ログの項目、CSVの列、保存場所 |
| [ROADMAP.md](ROADMAP.md) | 生成AIとの連携、学校で使う前の課題、未実装の機能 |
| [CHANGELOG.md](CHANGELOG.md) | Ver.1からの変更、確認した範囲、残っている課題 |

## ローカルで動かす

目次と教材を読み込むため、簡易サーバーで開きます。

```bash
python3 -m http.server 8000
```

- 目次: http://localhost:8000
- 1つの教材を直接開く: http://localhost:8000/#sine-law-01 （`#` の後ろは教材ID）
- 目次の1つの単元を開く: http://localhost:8000/#M1-2 （科目は `#M1`、内容は `#M1-2-04`）
- 研究者用メニュー: http://localhost:8000/?staff=1 （ログの確認と書き出し、学習者IDの変更）
- 試用モード: http://localhost:8000/?sandbox=1 （通常の記録や設定とは別に保存します）
- 評価と設定のテスト: http://localhost:8000/tests/
- 画面の通しテスト: http://localhost:8000/tests/e2e.html （約40秒。タブを表示したまま待ちます）

数式（KaTeX）とフォントはCDNから読み込むため、インターネット接続が必要です。接続できない場合、数式は元の記法のまま表示されます。


## フォルダ構成

| 直したいもの | 場所 | 主な役割 |
|---|---|---|
| 公開環境の設定 | `config.js` | 目次の場所、評価の方式、研究者用メニューの表示 |
| 目次と教材 | `lessons/` | `catalog.json` 目次 / `教材ID/` 教材の設定と動画。教材スタジオが書き込む |
| 教材の読み込み | `js/lesson/` | `curriculum.js` 目次の骨組み（学習指導要領） / `catalog.js` 目次の読み込み / `catalog-view.js` 目次の画面 / `lesson-data.js` デモ教材 / `normalize.js` 検査と以前の版からの変換 |
| 動画再生 | `js/video/` | `player.js` 再生 / `video-view.js` 操作部 / `demo-slides.js` デモ映像 |
| 評価と支援 | `js/ai/` | `text.js` 表記揺れと否定 / `mock.js` 評価 / `cumulative.js` 累積 / `support.js` 支援の選択 / `respond.js` 応答文 / `client.js` 入口と検査 / `api.js` サーバー接続 |
| 自己説明 | `js/explain/` | `dialogue.js` 1回の回答の処理 / `explain-view.js` 表示と入力 |
| 確認問題 | `js/practice/` | `judge.js` 正誤の判定 / `practice-view.js` 画面 |
| メモ | `js/notes/notes-view.js` | 場面つきのメモの表示と入力 |
| 学習ログ | `js/log/` | `logger.js` 記録と書き出し / `log-view.js` ログ画面 / `research-view.js` 評価結果の確認 |
| 学習の流れ | `js/app.js` | 上の機能をつなぐ |
| 共通処理、見た目 | `js/core/util.js`、`css/app.css` | |

`js/platform/claude.js` はClaude Artifacts上でのファイル保存だけに使います。ほかの環境では何もしません。

## 教材を作る

教材の作成には、別に用意した「教材スタジオ」を使います。作成者のパソコンでだけ動き、このリポジトリにも公開サイトにも含まれません。録画した動画を取り込み、止める場面と問いを画面上で付けて、「公開する」を押すと `lessons/` に書き込まれます。使い方は、教材スタジオのREADMEにあります。

手作業で追加する場合は、`lessons/教材ID/lesson.json` と動画を置き、`lessons/catalog.json` の `items` に1件加えます。`topic` には `js/lesson/curriculum.js` の内容の番号を書きます。同じ内容に複数の教材があるときは、`items` の並び順で表示します。

```json
{ "id": "教材ID", "subject": "数学Ⅰ", "unit": "二次関数", "topic": "M1-3-02", "title": "平方完成の利用", "description": "", "duration": 300, "points": 2, "exercises": 1 }
```

`"listed": false` を加えた教材は目次に出ず、アドレスを知っている人だけが開けます。目立たなくするだけで、アクセス制限ではありません。

### 確認問題、字幕、切り替えられる機能

`lesson.json` に次の項目を加えます。どれも省略できます。

```json
"exercises": [
  { "id": "Q1", "type": "choice", "question": "問題文", "choices": ["1つ目", "2つ目"], "correct": 0, "hint": "", "solution": "解き方" },
  { "id": "Q2", "type": "short", "question": "問題文", "accept": "4√2、5.66", "hint": "", "solution": "解き方" }
],
"captions": [{ "start": 1.5, "end": 4, "text": "字幕の文" }],
"options": { "allowForwardSeek": true, "notes": false, "reflection": false, "exerciseFeedback": false }
```

- `correct` は0から数えます。`accept` は「、」か改行で区切り、どれかと一致すれば正解です。全角と半角、`√` と「ルート」、`a=4` と `4` の違いは区別しません。式の変形までは判断しないため、`√32` のような書き方も認めるなら書き加えてください。
- `options` の3つは、`false` にするとOFFになります。順に、メモ、振り返り、確認問題の正誤と解き方の表示です。
- 確認問題と字幕を足しても、途中まで学習していた人はそのまま続けられます。

## 目次の区切り方

- 出典は、文部科学省の[高等学校学習指導要領解説 数学編 理数編](https://www.mext.go.jp/content/20260115-mxt_kyoiku02-100002620_04.pdf)です。付録3の条文と、15〜16ページの「各科目の内容」を使いました。
- 科目と単元の名前と順番は、条文のとおりです。
- 「内容」の135項目は、条文と解説の項目を、動画1〜数本で扱える大きさに分けたものです。区切り方と短い名前は、このサイトで決めました。教科書の章立てとは違うことがあります。
- 番号（`M1-2-04` など）はログにも残ります。公開した後は、変えたり使い回したりしないでください。

GitHubに置けるファイルは1つ100MBまでです。公開をやめた動画も、GitHubの履歴には残ります。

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
- 公開サイトは、アドレスを知っていれば誰でも見られます。模範解答や判定条件も、公開したファイルから読めます。
- 教材設定画面は公開サイトから外しましたが、Ver.2までのコードはGitHubの履歴に残っています。学習者の画面には影響しません。
- 氏名や出席番号など、個人が分かる情報は学習者IDに使わないでください。
