/* =====================================================================
 * normalize.js  教材設定の検査と変換
 * 欠けた項目を補い、型をそろえる。Ver.1（schema 1）の設定は schema 2 に変換する。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const s = (v, d = "") => (typeof v === "string" ? v : typeof v === "number" ? String(v) : d);
  const n = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(+v) && +v >= 0 ? +v : d);
  const int = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(n(v, d))));
  const bool = (v, d) => (typeof v === "boolean" ? v : d);
  const list = v => (Array.isArray(v) ? v.filter(x => x && typeof x === "object") : []);
  const rv = r => ({ label: s(r?.label), reason: s(r?.reason), start: n(r?.start), end: n(r?.end) });
  const some = (k, v) => (v.length ? { [k]: v } : {});
  const idOf = v => s(v).replace(/[^\w-]/g, "");
  /* 相対パスと https:// だけを許可する */
  const safeSrc = v => (/^https:\/\//i.test(v) || !/^([a-z][\w+.-]*:|\/\/)/i.test(v) ? v : "");
  /* 初期値がONの機能。OFFのときだけ書き込む（以前の教材の識別値を変えないため） */
  const off = (o, ...keys) => Object.fromEntries(keys.filter(k => o?.[k] === false).map(k => [k, false]));
  /* 重複や空のIDに、E1、E2…の形で番号を振る */
  const ids = pre => { const used = new Set(); return v => { let id = idOf(v), i = 1; while (!id || used.has(id)) id = pre + i++; used.add(id); return id; }; };

  /* ---------- Ver.1 → Ver.2 ---------- */
  KG.upgradeLesson = function (raw) {
    const base = JSON.parse(JSON.stringify(KG.DEFAULT_LESSON));
    const keepReview = (now, old) => (n(old?.end) > n(old?.start) ? { ...now, start: n(old.start), end: n(old.end) } : now);
    const points = list(raw.points).map(p => {
      /* 発問がデモ教材と同じなら、Ver.2の評価設定を使い、時間だけ引き継ぐ */
      const same = base.points.find(b => b.question === p.question);
      if (same) {
        const old = id => list(p.aspects).find(a => a.id === id)?.review;
        const map = same.id === "SE1" ? { E1: "law", E2: "pair" } : { E1: "", E2: "" };
        same.expectations.forEach(e => { e.review = keepReview(e.review, old(map[e.id])); });
        return { ...same, id: p.id, time: p.time, maxTurns: p.maxTurns === 5 ? 0 : p.maxTurns, review: keepReview(same.review, p.review) };
      }
      const req = list(p.aspects).filter(a => a.required !== false), other = list(p.aspects).filter(a => a.required === false);
      const num = Object.fromEntries(req.map((a, i) => [a.id, "E" + (i + 1)]));
      const rules = list(p.rules), when = (r, id, v) => r.when?.[id] === v;
      const off = rules.find(r => other.some(a => when(r, a.id, "yes")) && !req.some(a => when(r, a.id, "yes")));
      return {
        id: p.id, time: p.time, question: p.question, subgoal: p.subgoal, modelAnswer: p.modelAnswer, maxTurns: p.maxTurns, review: p.review,
        expectations: req.map(a => ({
          id: num[a.id], label: a.label, keywords: a.keywords, hint: a.hint, review: a.review,
          ask: s(rules.find(r => when(r, a.id, "no") && req.some(b => b !== a && when(r, b.id, "yes")))?.reply)
        })),
        relations: req.length > 1 ? [{ id: "R1", from: "E" + req.length, to: "E1", label: "" }] : [],
        offTopic: { label: other.map(a => a.label).join("、"), keywords: other.map(a => s(a.keywords).replace(/\n/g, "、")).join("、"), ask: s(off?.reply) },
        replies: { success: p.successReply, unsure: p.unsureReply, noElement: p.defaultReply }
      };
    });
    return {
      ...raw, schema: 2, version: s(raw.version, "1.0"), points,
      support: { ...base.support, basis: raw.options?.cumulative === false ? "single" : "cumulative" },
      conditions: base.conditions, rubric: base.rubric
    };
  };

  KG.normalizeLesson = function (raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("教材設定の形式ではありません。");
    if (!Array.isArray(raw.points) || !Array.isArray(raw.chapters)) throw new Error("chapters または points が見つかりません。");
    if (n(raw.schema) > 2) throw new Error("このサイトより新しい形式の設定ファイルです。");
    if (n(raw.schema, 1) < 2) raw = KG.upgradeLesson(raw);
    const D = KG.DEFAULT_LESSON, C = D.conditions, S = D.support, R = D.rubric;
    const c = raw.conditions || {}, u = raw.support || {}, r = raw.rubric || {}, e = u.end || {};
    const desc = (v, d) => d.map((x, i) => s(v?.[i], x));
    /* Ver.2までは「数学Ⅰ　図形と計量」のように、科目と単元を1つの欄に書いていた */
    const [subject, ...rest] = typeof raw.unit === "string" ? [s(raw.subject), raw.unit] : s(raw.subject).split(/[　\s]+/);
    const pid = ids("SE"), cid = ids("ch");
    const seq = [...new Set((s(u.sequence, S.sequence).normalize("NFKC").match(/[123]/g) || []))].join(",") || "1";
    return {
      schema: 2,
      id: idOf(raw.id) || "lesson", version: s(raw.version, "1.0"), subject, unit: rest.join("　"), title: s(raw.title, "無題の教材"), description: s(raw.description),
      ...(idOf(raw.topic) ? { topic: raw.topic } : {}), ...(raw.listed === false ? { listed: false } : {}), // 目次での場所と、目次に載せるか（catalog.js）
      video: {
        src: safeSrc(s(raw.video?.src).trim()), fileName: s(raw.video?.fileName),
        demoDeck: raw.video?.demoDeck === "sine-law" ? "sine-law" : "generic",
        demoDuration: Math.max(10, n(raw.video?.demoDuration, 110)), duration: n(raw.video?.duration)
      },
      options: { allowForwardSeek: raw.options?.allowForwardSeek !== false, ...off(raw.options, "notes", "reflection", "exerciseFeedback") },
      conditions: {
        label: s(c.label), selfExplanation: bool(c.selfExplanation, C.selfExplanation), evaluation: bool(c.evaluation, C.evaluation),
        adaptive: bool(c.adaptive, C.adaptive), hints: bool(c.hints, C.hints), review: bool(c.review, C.review), model: bool(c.model, C.model)
      },
      support: {
        maxTurns: int(u.maxTurns, 1, 20, S.maxTurns), basis: u.basis === "single" ? "single" : "cumulative", sequence: seq,
        reviewWithHint: bool(u.reviewWithHint, S.reviewWithHint), earlyReview: bool(u.earlyReview, S.earlyReview),
        end: {
          accuracy: e.accuracy === "notError" ? "notError" : "correct", relevance: bool(e.relevance, true),
          completeness: int(e.completeness, 0, 2, 2), justification: int(e.justification, 0, 2, 2)
        }
      },
      rubric: {
        version: s(r.version, R.version), accuracy: s(r.accuracy, R.accuracy), relevance: s(r.relevance, R.relevance),
        completeness: { fullCount: int(r.completeness?.fullCount, 0, 20, 0), descriptions: desc(r.completeness?.descriptions, R.completeness.descriptions) },
        justification: {
          relationCount: int(r.justification?.relationCount, 0, 20, 0), descriptions: desc(r.justification?.descriptions, R.justification.descriptions),
          connectives: s(r.justification?.connectives, R.justification.connectives), predicates: s(r.justification?.predicates, R.justification.predicates)
        }
      },
      chapters: list(raw.chapters).map(x => ({ id: cid(x.id), title: s(x.title), start: n(x.start) })).sort((a, b) => a.start - b.start),
      points: list(raw.points).map(p => {
        const eid = ids("E"), mid = ids("M"), rid = ids("R");
        const item = f => x => ({ id: f(x.id), label: s(x.label), keywords: s(x.keywords), ask: s(x.ask), hint: s(x.hint), review: rv(x.review) });
        const expectations = list(p.expectations).map(item(eid)), has = id => expectations.some(x => x.id === id);
        return {
          id: pid(p.id), time: n(p.time), maxTurns: int(p.maxTurns, 0, 20, 0), question: s(p.question), operation: s(p.operation),
          subgoal: s(p.subgoal), goal: s(p.goal), modelAnswer: s(p.modelAnswer), purposeKeywords: s(p.purposeKeywords),
          expectations, misconceptions: list(p.misconceptions).map(item(mid)),
          relations: list(p.relations).filter(x => has(x.from) && has(x.to) && x.from !== x.to)
            .map(x => ({ id: rid(x.id), from: x.from, to: x.to, label: s(x.label), ask: s(x.ask), hint: s(x.hint), review: rv(x.review) })),
          offTopic: { label: s(p.offTopic?.label), keywords: s(p.offTopic?.keywords), ask: s(p.offTopic?.ask), hint: s(p.offTopic?.hint) },
          replies: { success: s(p.replies?.success), unsure: s(p.replies?.unsure), noElement: s(p.replies?.noElement) },
          review: rv(p.review)
        };
      }).sort((a, b) => a.time - b.time),
      ...some("exercises", list(raw.exercises).map((qid => x => {
        const choices = (Array.isArray(x.choices) ? x.choices : []).map(c => s(c)).filter(c => c.trim());
        return { id: qid(x.id), type: x.type === "choice" ? "choice" : "short", question: s(x.question), choices, correct: int(x.correct, 0, Math.max(0, choices.length - 1), 0), accept: s(x.accept), hint: s(x.hint), solution: s(x.solution) };
      })(ids("Q")))),
      ...some("captions", list(raw.captions).map(x => ({ start: n(x.start), end: n(x.end), text: s(x.text) })).sort((a, b) => a.start - b.start))
    };
  };
  /* 学習の途中の状態と結び付く部分の識別値。確認問題や字幕を足しても、途中の学習は続けられる */
  KG.progressHash = L => {
    const { exercises, captions, ...rest } = L;
    return KG.hash({ ...rest, options: { allowForwardSeek: L.options.allowForwardSeek } });
  };
}
