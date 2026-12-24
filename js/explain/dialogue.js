/* =====================================================================
 * dialogue.js  自己説明の対話の進め方（画面表示なし）
 * 判定は KG.ai に任せ、「何回まで問い返すか」「いつ先へ進めるか」を決める。
 * record = { cleared, history, answers, rules, askedAt, reviewed, reviews }
 * ===================================================================== */
window.KG = window.KG || {};

KG.dialogue = {
  newRecord: () => ({ cleared: false, history: [], answers: [], rules: [], askedAt: 0, reviewed: false, reviews: 0 }),

  async respond(lesson, point, record, answer) {
    const attempt = record.answers.length + 1;
    const result = await KG.ai.evaluate({
      lesson: { subject: lesson.subject, title: lesson.title }, point, answer,
      previousAnswers: [...record.answers], usedRules: [...record.rules],
      history: record.history.map(m => ({ who: m.who, text: m.text })),
      attempt, cumulative: lesson.options.cumulative
    });
    const message = { who: "ai", text: result.reply, review: result.review, trace: result.trace };
    let cleared = false;
    if (result.level === "sufficient") cleared = "self";
    else if (attempt >= point.maxTurns) {
      /* 一人で学習していても行き詰まらないよう、最大回数で解説を示して先へ進める */
      cleared = "assisted"; message.review = null;
      message.text = "ここまで、自分の言葉でよく考えました。ここで説明の例を確認しておきましょう。\n" + point.modelAnswer + "\n自分の説明と比べながら、続きを視聴してください。";
      message.trace = [...result.trace, "最大対話回数に達したため、模範解答を提示"];
    }
    return { attempt, result, message, cleared };
  },

  afterReview: full => ({ who: "ai", text: (full ? "動画を振り返りましたね。確認したことをもとに、" : "問いに戻りました。") + "もう一度、自分の言葉で説明してみましょう。" })
};
