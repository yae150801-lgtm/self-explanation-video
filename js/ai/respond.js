/* =====================================================================
 * respond.js  generateResponse() 学習者への応答文の生成（ひな形方式）
 * 選ばれた支援を文にするだけで、評価や支援の選択はしない。
 * ===================================================================== */
window.KG = window.KG || {};

KG.templateResponse = function ({ point, support }) {
  if (support.kind === "model") return { text: "ここで、説明の例を確認しましょう。自分の説明と比べてみてください。", model: point.modelAnswer };
  return { text: support.text };
};
