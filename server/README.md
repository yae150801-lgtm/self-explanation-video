# 判定用サーバー（未作成）

公開サイトは静的なので、生成AIを使うには、APIキーを置く自前の中継サーバーが別に必要です。このフォルダには指示文と通信の形だけがあります。APIキーはサーバーの環境変数に置き、このリポジトリ、公開するJavaScript、ログには書かないでください。

`config.js` の `flow.endpoint` に中継サーバーのアドレスを入れ、`flow.judge` を `"api"` にすると、学習者の画面が次の形でPOSTします。

| | 送る内容 | 返す内容 |
|---|---|---|
| 判定 | `{ "task": "judge", lesson, problem, originalQuestion, lastQuestion, target, history: [{id, role, text}], answer: {id, text}, versions }` | `{ "judgement": {…}, "model": "モデル識別子" }` |
| 支援文（`flow.responder` を `"api"` にしたとき） | `{ "task": "phrase", kind, target, goal, diagnosis, stage, template, problem, answer }` | `{ "text": "短い日本語で1問だけ", "model": "…" }` |

- `judgement` の形は [judge-prompt.md](judge-prompt.md) を参照。形、得点の範囲、要素の過不足、根拠の実在、状態と得点の一致をサイト側でも検査し、通らなければ採点も支援も進めません。
- 支援文は、失敗したとき、160字を超えたとき、問いが2つ以上あるときに、教材設定の定型文を使います。補う文、模範解答、動画の区間とボタンは、生成AIに書かせません。
- 生徒の回答文と、その問題の対話の履歴が外部に送られます。学習者ID、セッションID、支援回数は送りません。
- 中継サーバー側で必要なこと: 許可するサイトの限定（CORS）、利用回数と費用の上限、ログに残す範囲の確認。
