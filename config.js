/* =====================================================================
 * config.js  公開環境ごとの設定（サイトを公開する人が編集する）
 * このファイルは誰でも読める。APIキーやパスワードは絶対に書かないこと。
 * ===================================================================== */
window.KG = window.KG || {};

KG.config = {
  /* 配布する教材。教材設定画面で書き出したJSONの場所（例: "lessons/sine-law.json"）。
     空なら js/lesson/lesson-data.js のデモ教材を使う。 */
  lessonUrl: "",

  /* 教材設定・学習ログのメニューを常に表示するか。
     false にすると、URLの末尾に ?staff=1 を付けたときだけ表示する。
     目立たなくするだけで、アクセス制限ではない。 */
  staffMenu: true,

  /* 評価と応答文の方式。"mock"・"template" は通信しない模擬AI。
     "api" は自前のサーバーを経由して生成AIを使う場合の接続口で、サーバーは未作成。 */
  ai: {
    evaluator: "mock",           // 評価: "mock" または "api"
    responder: "template",       // 応答文: "template" または "api"
    endpoint: "/api/explanation",
    timeoutMs: 30000
  }
};
