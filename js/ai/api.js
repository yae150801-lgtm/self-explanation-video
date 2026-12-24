/* =====================================================================
 * api.js  生成AIを使う場合の接続口（今は使っていない）
 * config.js の ai.evaluator / ai.responder を "api" にしたときだけ通信する。
 * APIキーは自前のサーバーに置く。ここにも config.js にも書かないこと。
 * 送る内容・返す内容の形式は EVALUATION.md を参照。学習者IDは送らない。
 * ===================================================================== */
window.KG = window.KG || {};
KG.aiProviders = KG.aiProviders || {};
{
  const post = async (task, input) => {
    const { endpoint, timeoutMs } = KG.config.ai, ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs || 30000);
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task, ...input }), signal: ctl.signal });
      if (!res.ok) throw new Error("サーバーの応答: " + res.status);
      return await res.json();
    } finally { clearTimeout(timer); }
  };
  KG.aiProviders.api = {
    speaker: "AI",
    notice: "AIの応答は誤ることがあります",
    evaluateExplanation: r => post("evaluateExplanation", {
      lesson: { subject: r.lesson.subject, title: r.lesson.title, rubric: r.lesson.rubric },
      point: r.point, answer: r.answer, previousAnswers: r.previousAnswers, shownTexts: r.shownTexts, attempt: r.attempt
    }),
    generateResponse: r => post("generateResponse", { point: r.point, support: r.support, answer: r.answer })
  };
}
