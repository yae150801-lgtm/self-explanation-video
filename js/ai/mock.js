/* =====================================================================
 * mock.js  evaluateExplanation() 自己説明の評価（模擬AI）
 *
 * 生成AIではない。教材設定のキーワード、文の接続、否定表現を手がかりに、
 * 今回の回答「だけ」を評価する。累積の評価は cumulative.js が行う。
 * 判断できない書き方は、無理に正誤を決めず「判定不能」にする。
 *
 * request = { lesson, point, answer, previousAnswers, shownTexts, attempt }
 *   shownTexts … これまで画面に出した発問やAIの文（書き写しを加点しないため）
 * 戻り値の形は EVALUATION.md を参照（生成AIを使う場合も同じ形）。
 * ===================================================================== */
window.KG = window.KG || {};
KG.aiProviders = KG.aiProviders || {};
{
  const { normalize, sentences, clauses, find, anyOf } = KG.text;
  const UNSURE = /(分か|知)(らない|りません|らん|んない)(?![辺角値長も]|の[がはも])|思いつかない|難しい|むずかしい|むずい|ヒント|^(さあ|うーん|えっと|なんとなく|特にない|なし)$/;
  const RETRACT = /(さっき|先ほど|前の|最初の|1回目の)[^。]{0,15}(違|間違|訂正|取り消)|訂正(し|す)|間違え(た|まし)/;
  const plain = v => normalize(KG.plain(v)).replace(/[、。？?「」]/g, "");

  /* 発問やAIの文をそのまま書き写した文か */
  const copied = (text, shown) => { const t = text.replace(/[、。？?「」]/g, ""); return t.length >= 10 && shown.some(x => x.includes(t)); };

  const mockEvaluate = KG.mockEvaluate = function (req) {
    const { point: p, answer, previousAnswers = [], shownTexts = [] } = req, J = req.lesson.rubric.justification;
    const shown = [p.question, ...shownTexts].map(plain);
    const all = sentences(answer), mine = all.filter(x => !copied(x.text, shown));
    const S = mine.map(x => {
      const c = clauses(x.text), join = f => c.filter(y => f(y.kind)).map(y => y.text).join("、");
      return { raw: x.raw, clauses: c, affirm: join(k => k === "affirm"), soft: join(k => k !== "deny"), full: c.map(y => y.text).join("、") };
    });
    const whole = k => S.map(x => x[k]).filter(Boolean).join("。");
    const quote = f => { const h = S.filter(f).map(x => x.raw); return [...new Set(h)].join(" / ") || S.map(x => x.raw).join(" / "); };

    /* 要素・誤概念ごとの状態: met 充足 / unmet 記述なし / denied 否定 / uncertain 判断できない */
    const judge = (spec, perSentence) => {
      const scopes = perSentence ? S : [{ affirm: whole("affirm"), soft: whole("soft"), full: whole("full") }];
      const hit = k => scopes.some(x => find(spec, x[k]));
      const denied = S.some(x => x.clauses.some(c => c.kind === "deny" && find(spec, c.text)));
      let status = "unmet";
      if (hit("affirm")) status = denied ? "uncertain" : "met";
      else if (denied) status = "denied";
      else if (hit("full")) status = "uncertain"; // 否定された部分と肯定された部分にまたがる
      if (status === "unmet") return { status, evidence: "", words: [] };
      const f = find(spec, whole("full")) || scopes.map(x => find(spec, x.full)).find(Boolean);
      return { status, evidence: quote(x => find(spec, x.full) || f.hits.some(h => x.full.includes(h))), words: f.hits };
    };
    const elements = p.expectations.map(e => ({ id: e.id, ...judge(e.keywords, false) }));
    const misconceptions = p.misconceptions.map(m => ({ id: m.id, ...judge(m.keywords, true) }));
    const state = id => elements.find(e => e.id === id).status;
    const spec = id => p.expectations.find(e => e.id === id).keywords;

    /* 要素間の関係: 同じ文の中で、2つの要素が接続表現でつながり、述語まで書かれているか */
    const relations = p.relations.map(r => {
      for (const x of S) {
        const t = x.affirm, a = find(spec(r.from), t), b = find(spec(r.to), t);
        if (a && b) {
          const [x1, x2] = a.start <= b.start ? [a, b] : [b, a];
          const apart = x2.start >= x1.end, between = apart ? t.slice(x1.end, x2.start) : t.replace(/(から|ので|ため)(です)?$/, "");
          const tail = apart ? t.slice(x2.start) : t;
          if (anyOf(J.connectives, between) && anyOf(J.predicates, tail)) return { id: r.id, status: "met", evidence: x.raw };
        }
        /* 「その組がそろえば使えるから」のように、要素の名前を省いた文。
           省いた要素（needs）を以前の回答で説明していたときだけ、累積評価で成立する */
        const back = /(その|この|それら?の)(組|情報|ペア|値|関係|式)|それらが|それが|これが|両方が/.test(t);
        const possible = u => /使え|利用でき|適用でき|求められ|求めることができ|式が(立|つく|作)|解け|できる/.test(u) && anyOf(J.connectives, u);
        if (a && !b && possible(t.slice(a.start))) return { id: r.id, status: "contextual", needs: [r.to], evidence: x.raw };
        if (b && !a && back && anyOf(J.connectives, t) && anyOf(J.predicates, t)) return { id: r.id, status: "contextual", needs: [r.from], evidence: x.raw };
        if (!a && !b && back && possible(t)) return { id: r.id, status: "contextual", needs: [r.from, r.to], evidence: x.raw };
      }
      return { id: r.id, status: "unmet", evidence: "" };
    });

    /* 正確性・関連性 */
    const text = whole("affirm"), met = elements.filter(e => e.status === "met"), err = misconceptions.filter(m => m.status === "met");
    const conflict = [...elements.filter(e => ["denied", "uncertain"].includes(e.status)), ...misconceptions.filter(m => m.status === "uncertain")];
    const purpose = !!p.purposeKeywords && anyOf(p.purposeKeywords, text), off = !!p.offTopic.keywords && anyOf(p.offTopic.keywords, text);
    const denies = misconceptions.some(m => m.status === "denied");
    const label = (k, id) => p[k].find(x => x.id === id).label;
    const unsure = UNSURE.test(normalize(answer).replace(/[。、]/g, "")) && !met.length && !err.length && !off;

    let accuracy;
    if (err.length) accuracy = { value: "error", reason: `誤概念 ${err.map(m => `${m.id}「${label("misconceptions", m.id)}」`).join("、")} に当たる記述がある` };
    else if (conflict.length) accuracy = { value: "undecidable", reason: `${conflict.map(e => e.id).join("、")} に関する否定や矛盾した記述があり、正誤を判断できない` };
    else if (met.length || off || purpose || denies) accuracy = { value: "correct", reason: "設定された誤概念に当たる記述がない" };
    else accuracy = { value: "undecidable", reason: unsure ? "分からないという趣旨の回答で、判断する記述がない" : "正誤を判断する記述がない" };

    let relevance;
    if (met.length || err.length) relevance = { value: "related", reason: "必要な説明要素または手続きの条件に言及している" };
    else if (off) relevance = { value: "unrelated", reason: `「${p.offTopic.label || "問われていない内容"}」にとどまっている` };
    else if (purpose) relevance = { value: "related", reason: "操作の目的に言及している" };
    else relevance = { value: "undecidable", reason: "判断する記述がない" };

    /* 理由づけ */
    const ok = relations.filter(r => r.status === "met"), need = KG.scoring.relationNeed(req.lesson.rubric, p);
    const reasoned = S.find(x => anyOf(J.connectives, x.affirm) && (p.expectations.some(e => state(e.id) === "met" && find(e.keywords, x.affirm)) || (p.purposeKeywords && anyOf(p.purposeKeywords, x.affirm) && !off)));
    let justification;
    if (need && ok.length >= need) justification = { score: 2, reason: J.descriptions[2], evidence: ok[0].evidence };
    else if (!need && reasoned && met.length === p.expectations.length) justification = { score: 2, reason: J.descriptions[2], evidence: reasoned.raw };
    else if (reasoned) justification = { score: 1, reason: J.descriptions[1], evidence: reasoned.raw };
    else justification = { score: 0, reason: J.descriptions[0], evidence: "" };

    return {
      schemaVersion: "1.0", evaluator: "mock-rule-2",
      accuracy, relevance,
      completeness: KG.scoring.completeness(req.lesson.rubric, p, met.map(e => e.id)),
      justification, elements, misconceptions, relations,
      flags: { unsure, retraction: RETRACT.test(normalize(answer)) && previousAnswers.length > 0, copied: all.length > 0 && !mine.length }
    };
  };

  KG.aiProviders.mock = {
    speaker: "AI（模擬）",
    notice: "模擬応答（生成AIには未接続）",
    async evaluateExplanation(req) {
      await new Promise(r => setTimeout(r, KG.sandbox ? 50 : 700)); // 対話の間を再現
      return mockEvaluate(req);
    }
  };
}
