/* =====================================================================
 * dialogue.js  1回の回答を処理する流れ（画面表示なし）
 *   評価 → 累積評価の更新 → 支援の選択 → 再視聴区間の決定 → 応答文の生成
 *
 * record = {
 *   cleared: false または終了理由,  history: 画面の対話,  askedAt, startedAt,
 *   turns: [{ answer, single, cumulative, support, review, text }],
 *   reviewed: { recommended, self }  前回の回答以降に再視聴したか,
 *   reviews:  { recommended, self }  再視聴の回数
 * }
 * ===================================================================== */
window.KG = window.KG || {};

KG.dialogue = {
  newRecord: () => ({ cleared: false, history: [], turns: [], askedAt: 0, startedAt: 0, reviewed: { recommended: false, self: false }, reviews: { recommended: 0, self: 0 } }),

  async respond(lesson, point, record, answer, use = { evaluate: KG.ai.evaluateExplanation, respond: KG.ai.generateResponse }) {
    const turn = record.turns.length + 1, last = record.turns[record.turns.length - 1];
    let single = null, cumulative = null;
    if (lesson.conditions.evaluation) {
      single = await use.evaluate({
        lesson, point, answer, attempt: turn, previousAnswers: record.turns.map(t => t.answer),
        shownTexts: record.history.filter(m => m.who === "ai").flatMap(m => [m.text, m.model]).filter(Boolean)
      });
      cumulative = KG.updateCumulativeEvaluation({ lesson, point, previous: last?.cumulative, single, turn });
    }
    const support = KG.selectSupport({ lesson, point, single, cumulative, turn, history: record.turns.map(t => t.support) });
    const review = support.offerReview ? KG.recommendVideoSegment({ lesson, point, key: support.key }) : null;
    const reply = await use.respond({ lesson, point, support, answer });
    return {
      turn: { answer, single, cumulative, support: { ...support, text: support.text || reply.text }, review, text: reply.text },
      message: { who: "ai", text: reply.text, model: reply.model, review }
    };
  },

  afterReview: full => ({ who: "ai", text: (full ? "動画を振り返りましたね。" : "問いに戻りました。") + "確認したことをもとに、もう一度、自分の言葉で説明してみましょう。" })
};
