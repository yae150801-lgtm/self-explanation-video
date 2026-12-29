/* =====================================================================
 * judge.js  自己説明の判定（意味の判定だけ）
 *
 *   KG.judgeRequest()   判定に渡す内容を作る
 *   KG.judges.demo      固定の発言例と語句による「デモ判定」。通信しない
 *   KG.judges.api       自前のサーバー経由で生成AIに判定させる接続口
 *   KG.checkJudgement() 返ってきた判定の検査。通らなければ採点も支援も進めない
 *
 * 判定は、支援回数、次の遷移、動画の区間、終了を決めない。それらは flow.js が決める。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const STATES = ["met", "partial", "missing", "incorrect"], TYPES = ["answer", "unknown", "off_topic"];
  const fail = m => { throw new Error("判定の形式が正しくありません: " + m); };

  KG.judgeRequest = (set, p, rec, answer) => ({
    lesson: { id: set.id, version: set.version, subject: set.subject, title: set.title },
    problem: { id: p.id, version: p.version, problem: p.problem, shownStep: p.shownStep, elements: p.elements.map(({ id, kind, goal, requires }) => ({ id, kind, goal, requires })), modelAnswer: p.modelAnswer },
    originalQuestion: p.question, lastQuestion: { id: rec.lastQuestion.id, text: rec.lastQuestion.text }, target: rec.target,
    history: rec.history.filter(m => m.text).map(m => ({ id: m.id, role: m.who === "me" ? "student" : "ai", text: m.text })),
    answer: { id: answer.id, text: answer.text },
    versions: { criteria: KG.FLOW_VERSION.criteria, prompt: KG.FLOW_VERSION.prompt }
  });

  /* 理由づけの得点は、理由づけ要素の状態から決まる */
  KG.reasoningOf = (p, state) => {
    const r = p.elements.filter(e => e.kind === "reasoning").map(e => state(e.id));
    return r.every(x => x === "met") ? 2 : r.some(x => x === "met" || x === "partial") ? 1 : 0;
  };

  /* turns: [{ id, text }] 今回を含む、生徒のすべての発言 */
  KG.checkJudgement = (j, p, turns) => {
    if (!j || typeof j !== "object") fail("判定がありません");
    if (!TYPES.includes(j.answerType)) fail("answerType");
    const pair = (v, what) => {
      if (!v || ![0, 1].includes(v.relevance)) fail(what + ".relevance");
      if (![0, 1, null].includes(v.accuracy)) fail(what + ".accuracy");
      return { relevance: v.relevance, accuracy: v.accuracy };
    };
    const turn = pair(j.turn, "turn"), original = pair(j.original, "original");
    if (!Array.isArray(j.elements) || j.elements.length !== p.elements.length) fail("elements の件数");
    const text = new Map(turns.map(t => [t.id, t.text]));
    const elements = p.elements.map(e => {
      const x = j.elements.filter(y => y?.id === e.id);
      if (x.length !== 1) fail(`要素 ${e.id} の過不足`);
      if (!STATES.includes(x[0].state)) fail(`要素 ${e.id} の state`);
      const evidence = (Array.isArray(x[0].evidence) ? x[0].evidence : fail(`要素 ${e.id} の evidence`)).map(v => {
        if (typeof v?.quote !== "string" || !v.quote.trim() || !text.get(v.turnId)?.includes(v.quote)) fail(`要素 ${e.id} の根拠が、生徒の発言にありません`);
        return { turnId: v.turnId, quote: v.quote };
      });
      if (x[0].state === "met" && !evidence.length) fail(`要素 ${e.id} の根拠がありません`);
      return { id: e.id, state: x[0].state, evidence };
    });
    if (![0, 1, 2].includes(j.reasoning)) fail("reasoning");
    if (j.reasoning !== KG.reasoningOf(p, id => elements.find(e => e.id === id).state)) fail("理由づけの得点と要素の状態が合いません");
    if (typeof j.reviewRequired !== "boolean") fail("reviewRequired");
    if (j.answerType === "unknown") turn.accuracy = null; // 主張がない発言の正確性は判定しない
    return { answerType: j.answerType, turn, original, elements, reasoning: j.reasoning, reviewRequired: j.reviewRequired };
  };

  /* 状態の一覧から、判定の形を組み立てる（デモ判定とテスト用） */
  KG.buildJudgement = (p, answer, { type = "answer", turn = [1, 1], original = turn, states = {}, quotes = {}, review = false }) => {
    const st = id => states[id] || "missing";
    return {
      answerType: type, turn: { relevance: turn[0], accuracy: turn[1] }, original: { relevance: original[0], accuracy: original[1] },
      elements: p.elements.map(e => ({ id: e.id, state: st(e.id), evidence: st(e.id) === "missing" ? [] : [{ turnId: answer.id, quote: quotes[e.id] && answer.text.includes(quotes[e.id]) ? quotes[e.id] : answer.text }] })),
      reasoning: KG.reasoningOf(p, st), reviewRequired: review
    };
  };
  /* 「わかりません」ボタン。意味の判定が要らないので、AIには送らない */
  KG.unknownJudgement = (p, answer) => KG.buildJudgement(p, answer, { type: "unknown", turn: [0, null] });

  /* 手で「わからない」とだけ書いた場合。「正弦定理がわからない」のように内容があるものは含めない */
  KG.isUnknown = text => /^(すみません|えっと|うーん|正直|全然|ぜんぜん|全く|まったく|よく|あまり|まだ|何も|なにも)*(わか|分か|解か|判|解)(りません|りませんでした|らない|らなかった|んない|らん|らないです|んないです|らなかったです)[ー〜~…！!？?]*$/.test(String(text).normalize("NFKC").replace(/[\s。、.,]/g, ""));

  /* ---------- 模擬判定 ---------- */
  const flat = v => String(v).normalize("NFKC").replace(/[\s。、.]/g, "");
  const byWords = (demo, p, req) => {
    const R = demo.rules, r = KG.mockEvaluate({ lesson: { rubric: KG.DEFAULT_LESSON.rubric }, point: { question: p.question, ...R }, answer: req.answer.text, shownTexts: [p.modelAnswer, ...req.history.filter(m => m.role === "ai").map(m => m.text)] });
    if (r.flags.unsure) return { type: "unknown", turn: [0, null] };
    const states = {}, acc = { correct: 1, error: 0, undecidable: null }[r.accuracy.value];
    r.elements.forEach(e => { if (e.status === "met") states[e.id] = "met"; });
    r.misconceptions.forEach(m => { const id = R.misconceptions.find(x => x.id === m.id).element; if (m.status === "met") states[id] = "incorrect"; });
    if (r.justification.score) p.elements.filter(e => e.kind === "reasoning").forEach(e => { states[e.id] = r.justification.score === 2 ? "met" : "partial"; });
    /* 「向かい側の角」のような短い答えは、直前の問いの対象に照らして読む */
    if (!states[req.target] && demo.context?.[req.target] && KG.text.anyOf(demo.context[req.target], KG.text.normalize(req.answer.text))) states[req.target] = "met";
    const hit = list => list?.[req.target] && KG.text.anyOf(list[req.target], KG.text.normalize(req.answer.text));
    if (!states[req.target] && hit(demo.contextWrong)) { states[req.target] = "incorrect"; return { type: "answer", turn: [1, 0], states }; }
    if (!Object.keys(states).length && r.relevance.value !== "related" && !R.offTopic.keywords.split("、").some(w => req.answer.text.includes(w)) && hit(demo.contextNear)) return { type: "answer", turn: [1, 1], states }; // 問いに沿っているが、まだ足りない
    const rel = r.relevance.value === "related" || Object.keys(states).length ? 1 : 0, said = req.history.some(m => m.role === "student" && m.id !== req.answer.id);
    return { type: rel ? "answer" : "off_topic", turn: [rel, Object.keys(states).length && acc === null ? 1 : acc], original: [rel || (said ? 1 : 0), Object.keys(states).length && acc === null ? 1 : acc], states, review: !rel && acc === null };
  };
  KG.judges = {
    demo: {
      name: "demo", speaker: "AI（模擬）", notice: "模擬応答（生成AIには未接続）",
      force: null, // デモ操作で選んだ判定。{ fail:"network"|"invalid" } または buildJudgement の指定
      async judge(req, set) {
        await new Promise(r => setTimeout(r, KG.sandbox ? 30 : 600));
        const p = set.problems.find(x => x.id === req.problem.id), demo = set.demo.problems?.[p.id] || {}, F = this.force;
        if (F?.fail === "network") throw new Error("デモ：通信の失敗");
        if (F?.fail === "invalid") return { judgement: { answerType: "answer", score: 5 }, model: "demo-invalid" };
        if (F) return { judgement: KG.buildJudgement(p, req.answer, F), model: "demo-manual" };
        const fixed = (demo.examples || []).find(x => flat(x.text) === flat(req.answer.text));
        if (fixed) return { judgement: KG.buildJudgement(p, req.answer, fixed), model: "demo-fixed" };
        return { judgement: KG.buildJudgement(p, req.answer, demo.rules ? byWords(demo, p, req) : { type: "answer", turn: [1, null], review: true }), model: "demo-words" };
      }
    },
    /* APIキーは自前のサーバーに置く。ここにも config.js にも書かないこと。通信の形は server/README.md */
    api: {
      name: "api", speaker: "AI", notice: "AIの応答は誤ることがあります",
      async post(body) {
        const { endpoint, timeoutMs } = KG.config.flow, ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs || 30000);
        try {
          const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
          if (!r.ok) throw new Error("サーバーの応答: " + r.status);
          return await r.json();
        } finally { clearTimeout(timer); }
      },
      judge(req) { return this.post({ task: "judge", ...req }); }, // { judgement, model }
      phrase(req) { return this.post({ task: "phrase", ...req }); } // { text, model }
    }
  };

  /* 支援文を生成AIに書かせる場合の検査。通らなければ、教材設定の定型文を使う */
  KG.checkPhrase = (r, kind) => {
    const t = typeof r?.text === "string" ? r.text.trim() : "";
    if (!t || t.length > 160 || (kind === "support" && (t.match(/[?？]/g) || []).length > 1)) fail("支援文");
    return t;
  };
}
