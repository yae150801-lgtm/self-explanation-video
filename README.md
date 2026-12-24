# 自己説明つき動画教材（プロトタイプ）

動画を途中で止めて学習者に自己説明を求め、回答に応じて問い返しや再視聴を促す、数学の動画教材です。
HTML・CSS・JavaScriptだけの静的サイトで、ビルドやインストールは不要です。

## ローカルで動かす

`index.html` をブラウザで開くと、そのまま動きます。
`config.js` で `lessonUrl` や生成AIを使うときは、簡易サーバーが必要です。

```bash
python3 -m http.server 8000
```

起動したら http://localhost:8000 を開きます。判定処理などのテストは http://localhost:8000/tests/ で実行できます。

数式（KaTeX）とフォントはCDNから読み込むため、インターネット接続が必要です。接続できない場合、数式は元の記法のまま表示されます。

## フォルダ構成

| 直したいもの | 場所 | 主な役割 |
|---|---|---|
| 公開環境の設定 | `config.js` | 配布する教材、AIの方式、教員用メニューの表示 |
| 教材の設定 | `js/lesson/` | `lesson-data.js` デモ教材 / `normalize.js` 検査 / `teacher-view.js` 設定画面 |
| 動画再生 | `js/video/` | `player.js` 再生 / `video-view.js` 操作部 / `demo-slides.js` デモ映像 |
| 自己説明 | `js/explain/` | `dialogue.js` 対話の進め方 / `explain-view.js` 表示と入力 |
| 生成AIとの連携 | `js/ai/` | `client.js` 入口と検査 / `mock.js` 模擬AI / `api.js` サーバー接続 |
| 学習ログ | `js/log/` | `logger.js` 記録とCSV / `log-view.js` 確認画面 |
| 学習の流れ | `js/app.js` | 上の機能をつなぐ |
| 共通処理 | `js/core/util.js` | 数式、保存、通知 |
| 見た目 | `css/app.css` | |

`js/platform/claude.js` はClaude Artifacts上でのファイル保存だけに使います。ほかの環境では何もしないので、`index.html` の読み込み行ごと削除できます。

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

## 生成AIにつなぐ

ブラウザに置いたAPIキーは誰でも読めます。必ず自前のサーバー（サーバーレス関数など）を間に置き、キーはサーバー側の環境変数で管理してください。サーバーは同梱していません。

`config.js` の `ai.provider` を `"api"` に、`ai.endpoint` をサーバーのURLにすると、送信のたびに次のJSONがPOSTされます。

```json
{
  "lesson": { "subject": "数学Ⅰ　図形と計量", "title": "正弦定理の利用" },
  "point": { "id": "SE1", "question": "…", "subgoal": "…", "modelAnswer": "…", "aspects": [], "rules": [] },
  "answer": "今回の回答",
  "previousAnswers": ["以前の回答"],
  "history": [{ "who": "me", "text": "…" }, { "who": "ai", "text": "…" }],
  "usedRules": [],
  "attempt": 2,
  "cumulative": true
}
```

サーバーは次の形で返します。必須は `level` と `reply` だけです。

```json
{
  "level": "partial",
  "reply": "学習者に見せる文。数式は $a$ のように書く",
  "covered": ["law"],
  "missing": ["pair"],
  "review": { "label": "正弦定理について確認する", "start": 10, "end": 25 },
  "rule": "応答の種類（ログ用）",
  "source": "使ったモデル名（ログ用）",
  "trace": ["判定の根拠（研究者用）"]
}
```

- `level` は `sufficient`（先へ進める）、`partial`（問い返す）、`unsure`（分からない）のいずれかです。
- 形式が違う場合や通信に失敗した場合は、入力を残したまま再送信を促します。
- サイトとサーバーのドメインが違う場合は、サーバー側でCORSの許可が必要です。
- 学習者IDは送りません。ただし回答の文章は送られます。
- 公開するサーバーには、利用回数の制限を付けてください。

## 学習ログ

ログは端末のブラウザ内に保存され、外部には送信されません。CSVは学習ログ画面から保存します。
サーバーに集める場合は、`KG.onEvent((type, data) => { … })` で受け口を追加します。送信を始める前に、研究倫理上の手続きと参加者への説明を確認してください。

## 注意

- `staffMenu: false` は、URLに `?staff=1` を付けないとメニューが出ないようにするだけです。アクセス制限ではありません。
- 模範解答や判定条件も、公開したファイルから読めます。
- 模擬AIはキーワードの照合だけで判定し、文の意味や否定は理解しません。
