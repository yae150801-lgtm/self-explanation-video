/* =====================================================================
 * client.js  判定処理の入口。画面側が使うのは KG.ai だけ。
 * どの方式（mock / api）でも、ここで結果の形を検査してから渡す。
 * 新しい方式は KG.aiProviders.名前 = { speaker, notice, evaluate } で追加できる。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const provider = () => {
    const p = KG.aiProviders[KG.config.ai.provider];
    if (!p) throw new Error("config.js の ai.provider が正しくありません: " + KG.config.ai.provider);
    return p;
  };
  const strings = v => (Array.isArray(v) ? v.filter(x => typeof x === "string") : []);

  KG.ai = {
    get speaker() { return provider().speaker; },
    get notice() { return provider().notice; },
    async evaluate(request) {
      const r = await provider().evaluate(request);
      if (!r || typeof r.reply !== "string" || !r.reply.trim() || !["sufficient", "partial", "unsure"].includes(r.level))
        throw new Error("判定結果の形式が正しくありません。");
      const v = r.review;
      return {
        level: r.level, reply: r.reply, covered: strings(r.covered), missing: strings(r.missing), trace: strings(r.trace),
        rule: typeof r.rule === "string" ? r.rule : "", source: typeof r.source === "string" ? r.source : KG.config.ai.provider,
        review: v && Number.isFinite(v.start) && Number.isFinite(v.end) && v.start >= 0 && v.end > v.start
          ? { label: String(v.label || "関連する場面を確認する"), start: v.start, end: v.end } : null
      };
    }
  };
}
