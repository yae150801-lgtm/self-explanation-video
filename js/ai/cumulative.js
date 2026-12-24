/* =====================================================================
 * cumulative.js  採点の共通規則と updateCumulativeEvaluation() 累積評価の更新
 *
 * 単純な足し合わせではない。
 *   ・学習者が否定した要素、取り消した回答は、以前の充足を取り消す
 *   ・要素がそろったこと（完全性）と、関係の説明（理由づけ）は別々に見る
 *   ・誤概念は、本人が後で訂正するまで残る
 * 入力は学習者の回答の評価だけで、AIの文は含めない。
 * ===================================================================== */
window.KG = window.KG || {};

KG.scoring = {
  elementNeed: (rubric, p) => Math.min(rubric.completeness.fullCount || p.expectations.length, p.expectations.length),
  relationNeed: (rubric, p) => Math.min(rubric.justification.relationCount || p.relations.length, p.relations.length),
  completeness(rubric, p, metIds) {
    const need = KG.scoring.elementNeed(rubric, p), k = metIds.length, score = need && k >= need ? 2 : k ? 1 : 0;
    return { score, reason: `${rubric.completeness.descriptions[score]}（${k}/${p.expectations.length}）` };
  }
};

KG.updateCumulativeEvaluation = function ({ lesson, point: p, previous, single, turn }) {
  const prev = previous ? JSON.parse(JSON.stringify(previous)) : { elements: {}, misconceptions: {}, relations: {}, reasonTurns: [], relatedTurns: [], correctTurns: [] };
  const c = { ...prev, turn, notes: [] }, last = turn - 1;

  /* 直前の回答を取り消した場合、その回答で初めて得た内容を除く */
  if (single.flags.retraction) {
    for (const k of ["elements", "misconceptions", "relations"]) for (const [id, v] of Object.entries(c[k])) if (v.status === "met" && v.turn === last) { v.status = "withdrawn"; v.withdrawnAt = turn; c.notes.push(`${id} は学習者の訂正により取り消し`); }
    for (const k of ["reasonTurns", "relatedTurns", "correctTurns"]) c[k] = c[k].filter(t => t !== last);
  }
  for (const e of single.elements) {
    const now = c.elements[e.id];
    if (e.status === "met") {
      if (now?.status !== "met") c.elements[e.id] = { status: "met", turn, evidence: e.evidence, afterSupport: turn > 1 };
    } else if (e.status === "denied" && now?.status === "met") {
      c.elements[e.id] = { ...now, status: "withdrawn", withdrawnAt: turn }; c.notes.push(`${e.id} は後の回答で否定されたため取り消し`);
    } else if (e.status === "uncertain") c.notes.push(`${e.id} の記述は判断できないため、充足にも取り消しにもしない`);
  }
  const met = id => c.elements[id]?.status === "met";

  /* 誤概念: 本人が否定したか、誤りのない形で要素を説明し直したら解消とみなす */
  for (const m of single.misconceptions) {
    const now = c.misconceptions[m.id];
    if (m.status === "met") c.misconceptions[m.id] = { status: "met", turn: now?.turn || turn, evidence: m.evidence };
    else if (now?.status === "met" && (m.status === "denied" || (m.status === "unmet" && single.accuracy.value === "correct" && single.elements.some(e => e.status === "met")))) {
      c.misconceptions[m.id] = { ...now, status: "resolved", resolvedAt: turn }; c.notes.push(`${m.id} は後の回答で訂正されたと判断`);
    }
  }
  for (const r of single.relations) {
    const ok = r.status === "met" || (r.status === "contextual" && r.needs.length > 0 && r.needs.every(id => c.elements[id]?.status === "met" && c.elements[id].turn < turn));
    if (ok && c.relations[r.id]?.status !== "met") {
      c.relations[r.id] = { status: "met", turn, evidence: r.evidence };
      if (r.status === "contextual") c.notes.push(`${r.id} は、以前の自分の回答（${r.needs.join("、")}）を受けた説明として認めた`);
    }
  }
  for (const r of p.relations) if (c.relations[r.id]?.status === "met" && !(met(r.from) && met(r.to))) c.relations[r.id].status = "withdrawn";

  if (single.justification.score > 0) c.reasonTurns.push(turn);
  if (single.relevance.value === "related") c.relatedTurns.push(turn);
  if (single.accuracy.value === "correct") c.correctTurns.push(turn);

  /* 判定 */
  const errors = Object.entries(c.misconceptions).filter(([, v]) => v.status === "met").map(([id]) => id);
  const unclear = single.elements.some(e => ["denied", "uncertain"].includes(e.status)) || single.misconceptions.some(m => m.status === "uncertain");
  c.accuracy = errors.length ? { value: "error", reason: `誤概念 ${errors.join("、")} が訂正されていない` }
    : unclear ? { value: "undecidable", reason: "最新の回答に、判断できない否定や矛盾がある" }
    : c.correctTurns.length ? { value: "correct", reason: "訂正されていない誤りがない" } : { value: "undecidable", reason: "正誤を判断する記述がない" };
  c.relevance = c.relatedTurns.length ? { value: "related", reason: `回答${c.relatedTurns.join("、")}で目的に言及している` } : single.relevance;
  c.covered = p.expectations.map(e => e.id).filter(met);
  c.missing = p.expectations.map(e => e.id).filter(id => !met(id));
  c.completeness = KG.scoring.completeness(lesson.rubric, p, c.covered);
  const J = lesson.rubric.justification, need = KG.scoring.relationNeed(lesson.rubric, p), done = Object.values(c.relations).filter(r => r.status === "met").length;
  /* 関係の設定がない発問では、単独の理由づけの最高点を使う */
  if (!need) c.bestReason = Math.max(prev.bestReason || 0, single.justification.score);
  const score = need ? (done >= need ? 2 : c.reasonTurns.length ? 1 : 0) : c.reasonTurns.length ? c.bestReason : 0;
  c.justification = { score, reason: J.descriptions[score] };
  c.total = c.completeness.score + c.justification.score;
  return c;
};
