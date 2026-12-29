/* =====================================================================
 * config.js  公開環境ごとの設定（サイトを公開する人が編集する）
 * このファイルは誰でも読める。APIキーやパスワードは絶対に書かないこと。
 * ===================================================================== */
window.KG = window.KG || {};

KG.config = {
  /* 目次の場所。作成画面（教材スタジオ）が書き出す */
  catalogUrl: "lessons/catalog.json",

  /* 学習ログ・評価結果のメニューを常に表示するか。
     false にすると、URLの末尾に ?staff=1 を付けたときだけ表示する。
     目立たなくするだけで、アクセス制限ではない。 */
  staffMenu: false,

  /* 評価と応答文の方式。"mock"・"template" は通信しない模擬AI。
     "api" は自前のサーバーを経由して生成AIを使う場合の接続口で、サーバーは未作成。 */
  ai: {
    evaluator: "mock",           // 評価: "mock" または "api"
    responder: "template",       // 応答文: "template" または "api"
    endpoint: "/api/explanation",
    timeoutMs: 30000
  },

  /* 要素別支援の教材（problems/）の設定 */
  flow: {
    catalogUrl: "problems/index.json",
    judge: "mock",               // 判定: "mock"（模擬判定。通信しない）または "api"（生成AI。endpoint も必要）
    endpoint: "",                // 判定用サーバーのアドレス
    responder: "template",       // 支援文: "template"（教材設定の定型文）または "api"（失敗したら定型文）
    timeoutMs: 30000
  }
};
