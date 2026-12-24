/* =====================================================================
 * support.js  selectSupport() 支援の選択  と  recommendVideoSegment() 再視聴区間の決定
 *
 * 合計得点ではなく、「何が不足しているか」で支援を選ぶ。
 * 戻り値 support = {
 *   kind: "complete" | "ask" | "hint" | "review" | "model" | "generic" | "proceed",
 *   level: 0〜4,  key: 支援の対象（E1、R1、M1、unsure など）,
 *   text: 用意された文,  offerReview: 再視聴を勧めるか,  reason: 選択理由,
 *   end: null | "self_first" | "self_supported" | "model_shown" | "max_turns" | "no_evaluation"
 * }
 * ===================================================================== */
window.KG = window.KG || {};
{
  const valid = r => !!r && r.end > r.start;
  const findTarget = (p, key) => [...p.expectations, ...p.misconceptions, ...p.relations].find(x => x.id === key);

  const endMet = (rule, v) =>
    (rule.accuracy === "correct" ? v.accuracy.value === "correct" : v.accuracy.value !== "error") &&
    (!rule.relevance || v.relevance.value === "related") &&
    v.completeness.score >= rule.completeness && v.justification.score >= rule.justification;

  KG.maxTurns = (lesson, p) => p.maxTurns || lesson.support.maxTurns;

  /* history: これまでの支援 [{ key, level, text }] */
  KG.selectSupport = function ({ lesson, point: p, single, cumulative, history = [], turn }) {
    const C = lesson.conditions, U = lesson.support, max = KG.maxTurns(lesson, p);
    if (!C.evaluation) return { kind: "proceed", level: 0, key: "", text: "説明を受け取りました。動画の続きを見ましょう。", offerReview: false, reason: "自動評価がOFFのため、評価せずに先へ進める", end: "no_evaluation" };

    const v = U.basis === "single" ? { ...single, missing: single.elements.filter(e => e.status !== "met").map(e => e.id), covered: single.elements.filter(e => e.status === "met").map(e => e.id) } : cumulative;
    if (endMet(U.end, v)) return { kind: "complete", level: 0, key: "", text: p.replies.success || "操作の目的を説明できています。", offerReview: false, reason: "終了条件を満たした", end: turn === 1 ? "self_first" : "self_supported" };

    const stop = why => (C.model
      ? { kind: "model", level: 4, key: "model", text: "", offerReview: false, reason: why + "模範的な説明を提示する", end: "model_shown" }
      : { kind: "proceed", level: 0, key: "", text: "ここまで考えたことをもとに、動画の続きを見てみましょう。", offerReview: false, reason: why + "模範解答の提示がOFFのため、提示せずに先へ進める", end: "max_turns" });
    if (turn >= max) return stop(`最大対話回数（${max}回）に達したため、`);

    const used = new Set(history.map(h => h.text));
    const spare = ["もう少し詳しく説明してみましょう。", "図や式のどこに注目したのかを、言葉にしてみましょう。", "友だちに説明するつもりで、もう一度書いてみましょう。"];
    if (!C.adaptive) {
      const text = spare.find(t => !used.has(t));
      return text ? { kind: "generic", level: 1, key: "generic", text, offerReview: false, reason: "適応的な問い返しがOFFのため、内容によらない文を返す", end: null } : stop("用意した問い返しをすべて使ったため、");
    }

    /* 何についての支援が必要か */
    const errors = U.basis === "single" ? single.misconceptions.filter(m => m.status === "met").map(m => m.id) : Object.entries(cumulative.misconceptions).filter(([, m]) => m.status === "met").map(([id]) => id);
    const relation = p.relations.find(r => (U.basis === "single" ? single.relations.find(x => x.id === r.id)?.status : cumulative.relations[r.id]?.status) !== "met");
    const firstMissing = findTarget(p, v.missing[0]);
    let key, src, reason, early = false;
    if (errors.length) { key = errors[0]; src = findTarget(p, key); early = U.earlyReview; reason = `数学的な誤り（${key} ${src.label}）が含まれている`; }
    else if (single.flags.copied) { key = "copied"; src = { ask: "画面の文を写すのではなく、自分の言葉で説明してみましょう。", hint: firstMissing?.hint }; reason = "発問やAIの文の書き写しで、学習者自身の説明と判断できない"; }
    else if (single.flags.unsure) { key = "unsure"; src = { ask: p.replies.unsure || "ここまでの内容を振り返って、もう一度考えてみましょう。", hint: firstMissing?.hint }; early = U.earlyReview; reason = "判断材料となる記述がない"; }
    else if (single.flags.contradiction || (v.accuracy.value === "undecidable" && single.elements.some(e => ["denied", "uncertain"].includes(e.status)))) { key = "unclear"; src = { ask: "「～ではない」「～できない」という部分で、伝えたいことを確認させてください。何のための操作だと考えているのか、もう一度説明してみましょう。", hint: firstMissing?.hint }; reason = "否定や矛盾があり、内容を判断できない"; }
    else if (!v.covered.length && single.relevance.value === "unrelated") { key = "offTopic"; src = { ask: p.offTopic.ask, hint: p.offTopic.hint || firstMissing?.hint }; reason = "数学的な誤りはないが、操作の目的に言及していない"; }
    else if (!v.covered.length) { key = "noElement"; src = { ask: p.replies.noElement, hint: firstMissing?.hint }; reason = "必要な説明要素がまだ含まれていない"; }
    else if (v.missing.length) { key = firstMissing.id; src = firstMissing; reason = `${v.covered.join("、")} は充足し、${v.missing.join("、")} が不足している`; }
    else if (relation) { key = relation.id; src = relation; reason = `要素はそろったが、関係（${relation.id}）が文章で説明されていない`; }
    else { key = "more"; src = {}; reason = "終了条件の一部を満たしていない"; }

    /* 同じ対象への支援が続いたら段階を上げる。一度使った文は使わない */
    const canReview = C.review && !!KG.recommendVideoSegment({ lesson, point: p, key });
    const steps = (early && canReview ? "3," : "") + U.sequence;
    const past = history.filter(h => h.key === key).length;
    const make = level => {
      if (level === "1") return { kind: "ask", text: src.ask };
      if (level === "2") return C.hints ? { kind: "hint", text: src.hint, offerReview: canReview && U.reviewWithHint } : {};
      return canReview ? { kind: "review", text: early ? src.ask || p.replies.unsure : "関連する場面を見直してから、もう一度説明してみましょう。", offerReview: true } : {};
    };
    const plan = [...new Set(steps.split(","))].map(l => ({ level: +l, ...make(l) })).filter(x => x.text && !used.has(x.text));
    const pick = plan[0] || spare.filter(t => !used.has(t)).map(text => ({ level: 1, kind: "generic", text }))[0];
    if (!pick) return stop("用意した問い返しをすべて使ったため、");
    return { offerReview: false, ...pick, key, reason: reason + (past ? `。同じ点への支援が${past + 1}回目のため段階を変える` : ""), end: null };
  };

  /* 対象に設定された区間、なければ発問の区間を使う */
  KG.recommendVideoSegment = function ({ lesson, point: p, key }) {
    if (!lesson.conditions.review) return null;
    /* まだ見ていない場面に入らないよう、発問の停止時間までに限る */
    const cut = r => r && { ...r, end: Math.min(r.end, p.time) }, own = cut(findTarget(p, key)?.review), r = valid(own) ? own : cut(p.review);
    if (!valid(r)) return null;
    return { label: r.label || "関連する場面", reason: r.reason || "説明の手がかりになる場面を確認するため", start: r.start, end: r.end, key };
  };
}
