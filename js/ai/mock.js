/* =====================================================================
 * mock.js  自己説明の判定（模擬AI）
 *
 * これは生成AIではない。設定された観点ごとのキーワード照合と
 * 条件分岐だけで応答を選ぶ。文の意味や否定は理解しない。
 * 生成AIへの切り替えは config.js の ai.provider で行う（api.js を参照）。
 *
 * request = {
 *   lesson:  { subject, title },
 *   point:   { id, question, subgoal, modelAnswer, aspects, rules, ... },
 *   answer:  "今回の回答",
 *   previousAnswers: ["過去の回答", ...],
 *   usedRules: ["前回までに使った応答の種類", ...],
 *   attempt: 1,
 *   cumulative: true
 * }
 * result = {
 *   level:   "sufficient" | "partial" | "unsure",
 *   covered: ["観点ID"], missing: ["不足している必須観点ID"],
 *   reply:   "学習者に返す文",
 *   review:  { label, start, end } | null,   // 再視聴を勧める区間
 *   rule:    "使った応答の種類",
 *   source:  "mock",
 *   trace:   ["研究者向けの判定根拠", ...]
 * }
 * ===================================================================== */
window.KG = window.KG || {};
{
  const UNSURE = /(分か|わか|解か|判)(らない|りません|らん|んない)(?![辺角値長も])|知らない|思いつかない|難しい|むずかしい|ヒント/;

  /* 全角・半角をそろえ、記号としてのsinや三角形名が変数名と誤一致しないようにする */
  const normalize = s => String(s).normalize("NFKC")
    .replace(/[△三角形]*ABC/g, "三角形")
    .replace(/sinの定理/gi, "正弦定理")
    .replace(/\b(sin|cos|tan)|(sin|cos|tan)(?=[A-Zθαβγ\d(])/g, " ")
    .replace(/\s+/g, "");

  /* 1行の中は「いずれか」、行どうしは「すべて」 */
  const matchAspect = (aspect, text) => {
    const lines = aspect.keywords.split("\n").map(l => l.split(/[、,，]/).map(k => normalize(k)).filter(Boolean)).filter(l => l.length);
    if (!lines.length) return null;
    const hits = lines.map(l => l.find(k => text.includes(k)));
    return hits.every(Boolean) ? hits : null;
  };

  const validReview = r => (r && r.end > r.start ? { label: r.label || "関連する場面を確認する", start: r.start, end: r.end } : null);

  KG.mockEvaluate = function (req) {
    const { point, answer, previousAnswers = [], usedRules = [], cumulative = true } = req;
    const now = normalize(answer);
    const scope = cumulative ? [...previousAnswers, answer].map(normalize) : [now];
    const trace = [], covered = [];
    let hitNow = false;

    for (const a of point.aspects) {
      let hits = matchAspect(a, now);
      if (hits) hitNow = true;
      const past = !hits && scope.map(t => matchAspect(a, t)).find(Boolean);
      hits = hits || past;
      if (hits) covered.push(a.id);
      trace.push(`${hits ? "○" : "−"} ${a.label}${a.required ? "（必須）" : ""}${hits ? "：" + hits.join("＋") + (past ? "（過去の回答）" : "") : ""}`);
    }
    const missingAspects = point.aspects.filter(a => a.required && !covered.includes(a.id));
    const missing = missingAspects.map(a => a.id);
    const hasRequired = point.aspects.some(a => a.required);
    const fallback = validReview(missingAspects.map(a => validReview(a.review)).find(Boolean)) || validReview(point.review);
    const done = (level, rule, reply, review) => {
      trace.push("応答：" + rule);
      return { level, covered, missing, reply, review: review || null, rule, source: "mock", trace };
    };

    if (UNSURE.test(answer.normalize("NFKC")) && !hitNow)
      return done("unsure", "分からない", point.unsureReply || "関連する場面をもう一度確認してみましょう。", validReview(point.review) || fallback);

    if (hasRequired && !missing.length)
      return done("sufficient", "十分な説明", point.successReply || "その通りです。よく説明できています。");

    const rule = point.rules.find(r => r.reply && Object.keys(r.when).length &&
      Object.entries(r.when).every(([id, v]) => covered.includes(id) === (v === "yes")));
    const name = rule ? rule.name || "無名の条件" : "どの条件にも当てはまらない";

    /* 同じ問い返しが続くときは、不足している観点の補足と再視聴を出す */
    if (usedRules.includes(name)) {
      const hint = missingAspects.find(a => a.hint)?.hint;
      return done("partial", name + "（2回目以降：補足と再視聴）",
        (hint || point.defaultReply || "もう少し詳しく説明してみましょう。") + "\n動画の関連する場面を見直してから答えてもかまいません。", fallback);
    }
    return done("partial", name, rule ? rule.reply : point.defaultReply || "もう少し詳しく説明してみましょう。",
      !rule || rule.offerReview ? fallback : null);
  };

  KG.aiProviders = KG.aiProviders || {};
  KG.aiProviders.mock = {
    speaker: "AI（模擬）",
    notice: "模擬応答（生成AIには未接続）",
    async evaluate(request) {
      await new Promise(r => setTimeout(r, 700)); // 対話の間を再現
      return KG.mockEvaluate(request);
    }
  };
}
