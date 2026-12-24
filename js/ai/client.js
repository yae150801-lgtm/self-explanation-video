/* =====================================================================
 * client.js  判定・応答処理の入口
 *
 *   KG.ai.evaluateExplanation(req)   評価（mock / api を切り替え、形を検査）
 *   KG.updateCumulativeEvaluation()  累積評価   cumulative.js
 *   KG.selectSupport()               支援の選択 support.js
 *   KG.recommendVideoSegment()       再視聴区間 support.js
 *   KG.ai.generateResponse(req)      応答文     respond.js / api
 *
 * どれか1つだけを差し替えても、ほかはそのまま使える。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const provider = name => {
    const p = KG.aiProviders[name];
    if (!p) throw new Error("config.js の ai の設定が正しくありません: " + name);
    return p;
  };
  const str = v => (typeof v === "string" ? v : "");
  const pick = (v, ok, what) => { if (!ok.includes(v)) throw new Error("評価結果の形式が正しくありません: " + what); return v; };

  /* 評価結果の検査。要素の得点は、返ってきた状態から設定どおりに数え直す */
  const checkEvaluation = KG.checkEvaluation = (r, lesson, p) => {
    if (!r || typeof r !== "object") throw new Error("評価結果がありません。");
    const state = (list, id, ok) => { const x = (Array.isArray(list) ? list : []).find(y => y?.id === id) || {}; return { ...x, id, status: ok.includes(x.status) ? x.status : "unmet", evidence: str(x.evidence) }; };
    const S = ["met", "unmet", "denied", "uncertain"];
    const elements = p.expectations.map(e => state(r.elements, e.id, S));
    return {
      schemaVersion: str(r.schemaVersion) || "1.0", evaluator: str(r.evaluator) || "unknown",
      accuracy: { value: pick(r.accuracy?.value, ["correct", "error", "undecidable"], "accuracy"), reason: str(r.accuracy?.reason) },
      relevance: { value: pick(r.relevance?.value, ["related", "unrelated", "undecidable"], "relevance"), reason: str(r.relevance?.reason) },
      completeness: KG.scoring.completeness(lesson.rubric, p, elements.filter(e => e.status === "met").map(e => e.id)),
      justification: { score: pick(r.justification?.score, [0, 1, 2], "justification"), reason: str(r.justification?.reason), evidence: str(r.justification?.evidence) },
      elements, misconceptions: p.misconceptions.map(m => state(r.misconceptions, m.id, S)),
      relations: p.relations.map(x => {
        const v = state(r.relations, x.id, ["met", "unmet", "contextual"]);
        return { ...v, needs: v.status === "contextual" ? [].concat(v.needs || [x.from, x.to]).filter(id => id === x.from || id === x.to) : [] };
      }),
      flags: { unsure: r.flags?.unsure === true, retraction: r.flags?.retraction === true, copied: r.flags?.copied === true, contradiction: r.flags?.contradiction === true }
    };
  };

  KG.ai = {
    get speaker() { return provider(KG.config.ai.evaluator).speaker; },
    get notice() { return provider(KG.config.ai.evaluator).notice; },
    async evaluateExplanation(req) { return checkEvaluation(await provider(KG.config.ai.evaluator).evaluateExplanation(req), req.lesson, req.point); },
    async generateResponse(req) {
      const base = KG.templateResponse(req);
      if (KG.config.ai.responder !== "api") return base;
      const r = await provider("api").generateResponse(req);
      if (!str(r?.text).trim()) throw new Error("応答文の形式が正しくありません。");
      return { ...base, text: r.text };
    }
  };
}
