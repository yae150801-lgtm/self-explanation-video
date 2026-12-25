/* =====================================================================
 * logger.js  研究用ログの記録と書き出し
 * 学習中のできごとを、加工せずに時系列で残す。集計と表は書き出すときに作る。
 * 氏名などは扱わない。外部には送信しない。項目の定義は RESEARCH_LOG.md を参照。
 *
 * 保存先（localStorage）
 *   kg2.sessions … セッションの一覧   kg2.log.<ID> … セッションごとの記録
 *   kg2.lessons  … 記録時に使った教材設定の写し（後から再分析するため）
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { store } = KG;
  const rand = n => Array.from({ length: n }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");
  let learner = store.get("learner") || store.v1("learner") || "L-" + rand(6);
  store.set("learner", learner);
  let sessions = store.get("sessions", []), cur = null, rows = [], pending = null, warned = false;
  if (!Array.isArray(sessions)) sessions = [];

  const LABEL = {
    start: "学習開始", resume: "再開", question: "発問表示", answer: "回答", ai_error: "応答エラー", model_shown: "模範解答の提示", continue: "続きを視聴", complete: "学習完了",
    play: "再生", pause: "一時停止", auto_stop: "自動停止", seek: "シーク", rate: "再生速度変更", captions: "字幕の切り替え",
    review_start: "再視聴開始（推薦）", review_end: "再視聴終了（推薦）", self_review_start: "再視聴開始（自発）", self_review_end: "再視聴終了（自発）",
    exercise_answer: "確認問題の回答", exercise_solution: "解き方の表示", note_add: "メモの追加", note_delete: "メモの削除", reflection: "振り返り", print: "まとめの印刷"
  };
  const VIDEO = ["play", "pause", "auto_stop", "seek", "rate", "captions", "review_start", "review_end", "self_review_start", "self_review_end", "continue", "complete"];
  const AFTER = ["exercise_answer", "exercise_solution", "note_add", "note_delete", "reflection", "print"];
  const FEEL = { can: "説明できそう", unsure: "少し不安がある", again: "もう一度見直したい" };
  const ACC = { correct: "正しい", error: "誤りあり", undecidable: "判定不能" }, REL = { related: "関連あり", unrelated: "関連なし", undecidable: "判定不能" };
  const END = { self_first: "初回の説明で到達", self_supported: "支援を受けて自分で到達", model_shown: "模範解答を確認して進行", max_turns: "最大回数に到達（模範解答なし）", no_evaluation: "自動評価なし" };
  const KIND = { complete: "終了", ask: "問い返し", hint: "ヒント", review: "再視聴の推薦", model: "模範解答の提示", generic: "内容によらない問い返し", proceed: "先へ進む" };

  const round = v => (typeof v === "number" ? Math.round(v * 100) / 100 : v);
  const write = r => {
    rows.push(r);
    if (!store.set("log." + cur, rows) && !warned) { warned = true; KG.toast("ログをブラウザに保存できません。ページを閉じる前に、学習ログ画面から書き出してください。"); }
  };
  const add = (type, data = {}) => {
    if (!cur) return;
    if (pending) { // 何も操作していないセッションは残さない
      const p = pending; pending = null;
      sessions.push(p.meta); store.set("sessions", sessions);
      const lessons = store.get("lessons", {}); lessons[p.meta.lessonHash] = p.lesson; store.set("lessons", lessons);
      write({ seq: 1, at: p.meta.startedAt, ms: p.ms, type: "start" });
    }
    const now = new Date(), r = { seq: rows.length + 1, at: KG.stamp(now), ms: now.getTime(), type };
    for (const [k, v] of Object.entries(data)) r[k] = round(v);
    write(r);
  };
  const begin = id => {
    const known = sessions.find(s => s.id === id), L = KG.lesson, now = new Date();
    cur = id; rows = store.get("log." + id, []); pending = null;
    if (known) return add("resume");
    pending = {
      ms: now.getTime(), lesson: JSON.parse(JSON.stringify(L)),
      meta: {
        id, learner, lesson: L.id, subject: L.subject, unit: L.unit, topic: L.topic || "", topicTitle: KG.topicOf(L.topic)?.title || "", title: L.title, lessonVersion: L.version, lessonHash: KG.hash(L), rubricVersion: L.rubric.version,
        conditions: { ...L.conditions }, support: JSON.parse(JSON.stringify(L.support)), evaluator: KG.config.ai.evaluator, startedAt: KG.stamp(now)
      }
    };
  };

  /* ---------- 書き出し ---------- */
  const cell = v => {
    let s = v === undefined || v === null ? "" : String(v);
    if (typeof v === "string" && /^[=+\-@\t]/.test(s)) s = "'" + s; // 表計算ソフトで数式として実行されるのを防ぐ
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const table = (cols, data) => "\uFEFF" + [cols.map(c => c[0]), ...data.map(d => cols.map(c => c[1](d)))].map(l => l.map(cell).join(",")).join("\r\n") + "\r\n";
  const all = () => sessions.map(s => ({ meta: s, rows: s.id === cur ? rows : store.get("log." + s.id, []) }));
  const labelOf = (lesson, point, id) => {
    const p = lesson?.points?.find(x => x.id === point), x = p && [...p.expectations, ...p.misconceptions, ...p.relations].find(y => y.id === id);
    return x?.label ? `${id} ${x.label}` : id;
  };
  const names = (d, ids) => (ids || []).map(id => labelOf(d.lesson, d.r.point, id)).join(" / ");
  const metOf = v => (v.covered ? v.covered : v.elements.filter(e => e.status === "met").map(e => e.id));
  const missOf = v => (v.missing ? v.missing : v.elements.filter(e => e.status !== "met").map(e => e.id));
  const errOf = v => (Array.isArray(v.misconceptions) ? v.misconceptions.filter(m => m.status === "met").map(m => m.id) : Object.entries(v.misconceptions).filter(([, m]) => m.status === "met").map(([k]) => k));
  const evidence = v => {
    const list = Array.isArray(v.elements) ? [...v.elements, ...v.misconceptions, ...v.relations] : ["elements", "misconceptions", "relations"].flatMap(k => Object.entries(v[k]).map(([id, x]) => ({ id, ...x })));
    return list.filter(x => x.evidence && x.status !== "unmet").map(x => `${x.id}(${{ met: "充足", denied: "否定", uncertain: "判断不能", contextual: "文脈依存", withdrawn: "取り消し", resolved: "訂正済み" }[x.status]}): ${x.evidence}`).join(" / ");
  };
  const total = v => v.completeness.score + v.justification.score;
  const scores = (pre, get) => [
    [pre + "正確性", d => get(d) && ACC[get(d).accuracy.value]], [pre + "関連性", d => get(d) && REL[get(d).relevance.value]],
    [pre + "完全性", d => get(d)?.completeness.score], [pre + "理由づけ", d => get(d)?.justification.score], [pre + "合計", d => get(d) && total(get(d))]
  ];
  const detail = (pre, get) => [
    ...scores(pre, get), [pre + "充足要素", d => get(d) && names(d, metOf(get(d)))], [pre + "不足要素", d => get(d) && names(d, missOf(get(d)))],
    [pre + "誤概念", d => get(d) && names(d, errOf(get(d)))], [pre + "判定根拠", d => get(d) && evidence(get(d))]
  ];
  const base = [
    ["学習者ID", d => d.meta.learner], ["セッションID", d => d.meta.id], ["科目", d => d.meta.subject], ["単元", d => d.meta.unit], ["内容", d => d.meta.topicTitle], ["内容の番号", d => d.meta.topic], ["教材名", d => d.meta.title], ["教材ID", d => d.meta.lesson], ["教材バージョン", d => d.meta.lessonVersion],
    ["教材設定の識別値", d => d.meta.lessonHash], ["評価基準バージョン", d => d.meta.rubricVersion], ["条件名", d => d.meta.conditions.label]
  ];
  const span = r => (r ? `${KG.mmss(r.start)}-${KG.mmss(r.end)}` : "");
  const before = v => (!v ? "" : v.recommended && v.self ? "推薦と自発" : v.recommended ? "推薦" : v.self ? "自発" : "なし");

  const answersCsv = () => {
    const lessons = store.get("lessons", {});
    const data = all().flatMap(s => s.rows.filter(r => r.type === "answer").map(r => ({ meta: s.meta, r, lesson: lessons[s.meta.lessonHash], first: s.rows.find(x => x.type === "answer" && x.point === r.point) })));
    return table([
      ...base, ["発問ID", d => d.r.point], ["発問内容", d => d.r.question], ["回答回数", d => d.r.turn], ["発問・応答の表示日時", d => d.r.askedAt], ["回答日時", d => d.r.at],
      ["回答時間（秒）", d => d.r.sec], ["学習者の回答", d => d.r.answer], ["AIの応答", d => d.r.reply], ["提示した模範解答", d => d.r.model],
      ["支援の種類", d => KIND[d.r.support.kind]], ["支援段階", d => d.r.support.level], ["支援の対象", d => d.r.support.key], ["支援の選択理由", d => d.r.support.reason],
      ["推薦した再視聴区間", d => span(d.r.review)], ["回答前の再視聴", d => before(d.r.reviewedBefore)],
      ...scores("初回_", d => d.first.single), ...detail("単独_", d => d.r.single), ...detail("累積_", d => d.r.cumulative),
      ["終了理由", d => (d.r.support.end ? END[d.r.support.end] : "")], ["評価方式", d => d.r.single?.evaluator]
    ], data);
  };
  const videoCsv = () => table([
    ...base, ["日時", d => d.r.at], ["時刻（ミリ秒）", d => d.r.ms], ["種類", d => LABEL[d.r.type]], ["動画位置（秒）", d => d.r.t], ["移動元（秒）", d => (d.r.type === "seek" ? d.r.from : "")], ["移動先（秒）", d => (d.r.type === "seek" ? d.r.to : "")],
    ["変更前の速度", d => (d.r.type === "rate" ? d.r.from : "")], ["変更後の速度", d => (d.r.type === "rate" ? d.r.to : "")],
    ["再視聴の種別", d => (/^self_/.test(d.r.type) ? "自発" : /^review_/.test(d.r.type) ? "推薦" : "")], ["再視聴開始位置（秒）", d => d.r.start], ["再視聴終了位置（秒）", d => d.r.end],
    ["推薦区間の終了（秒）", d => d.r.planned], ["推薦区間を最後まで見たか", d => (d.r.full === undefined ? "" : d.r.full ? "はい" : "いいえ")], ["再視聴の対象", d => d.r.key], ["発問ID", d => d.r.point], ["字幕", d => (d.r.type === "captions" ? (d.r.on ? "表示" : "非表示") : "")]
  ], all().flatMap(s => s.rows.filter(r => VIDEO.includes(r.type)).map(r => ({ meta: s.meta, r }))));
  const practiceCsv = () => table([
    ...base, ["日時", d => d.r.at], ["種類", d => LABEL[d.r.type]], ["問題ID", d => d.r.exercise], ["問題", d => d.r.question], ["回答回数", d => d.r.turn],
    ["内容", d => (d.r.type === "reflection" ? FEEL[d.r.value] : d.r.answer ?? d.r.text)], ["正誤", d => (d.r.correct === undefined ? "" : d.r.correct ? "正" : "誤")], ["回答時間（秒）", d => d.r.sec],
    ["動画位置（秒）", d => d.r.t], ["メモの番号", d => d.r.note]
  ], all().flatMap(s => s.rows.filter(r => AFTER.includes(r.type)).map(r => ({ meta: s.meta, r }))));
  const summaryCsv = () => {
    const data = all().map(s => ({ meta: s.meta, rows: s.rows })), n = (d, t) => d.rows.filter(r => r.type === t).length;
    const points = [...new Set(data.flatMap(d => d.rows.filter(r => r.point).map(r => r.point)))];
    const on = k => [{ selfExplanation: "自己説明", evaluation: "自動評価", adaptive: "適応的な問い返し", hints: "ヒント", review: "再視聴支援", model: "模範解答" }[k] + "の条件", d => (d.meta.conditions[k] ? "ON" : "OFF")];
    return table([
      ...base, ...["selfExplanation", "evaluation", "adaptive", "hints", "review", "model"].map(on), ["最大対話回数", d => d.meta.support.maxTurns],
      ["学習開始日時", d => d.meta.startedAt], ["学習終了日時", d => d.rows.find(r => r.type === "complete")?.at], ["最後の記録日時", d => d.rows[d.rows.length - 1]?.at],
      ["回答数", d => n(d, "answer")], ["推薦による再視聴回数", d => n(d, "review_start")], ["自発的な再視聴回数", d => n(d, "self_review_start")],
      ["再生回数", d => n(d, "play")], ["一時停止回数", d => n(d, "pause")], ["シーク回数", d => n(d, "seek")], ["速度変更回数", d => n(d, "rate")],
      ...points.flatMap(p => {
        const a = d => d.rows.filter(r => r.type === "answer" && r.point === p), z = d => a(d)[a(d).length - 1], pre = p + "_";
        return [[pre + "回答回数", d => a(d).length], ...scores(pre + "初回_", d => a(d)[0]?.single), ...scores(pre + "最終累積_", d => z(d)?.cumulative),
          [pre + "推薦による再視聴回数", d => d.rows.filter(r => r.type === "review_start" && r.point === p).length], [pre + "自発的な再視聴回数", d => d.rows.filter(r => r.type === "self_review_start" && r.point === p).length],
          [pre + "終了理由", d => (z(d)?.support.end ? END[z(d).support.end] : a(d).length ? "途中" : "")]];
      }),
      ...[...new Set(data.flatMap(d => d.rows.filter(r => r.exercise).map(r => r.exercise)))].flatMap(q => {
        const a = d => d.rows.filter(r => r.type === "exercise_answer" && r.exercise === q), pre = "確認問題" + q + "_";
        return [[pre + "回答回数", d => a(d).length], [pre + "初回の正誤", d => (a(d)[0] ? (a(d)[0].correct ? "正" : "誤") : "")], [pre + "正解に到達", d => (a(d).length ? (a(d).some(r => r.correct) ? "はい" : "いいえ") : "")],
          [pre + "解き方を見た", d => (d.rows.some(r => r.type === "exercise_solution" && r.exercise === q) ? "はい" : "")]];
      }),
      ["メモの追加回数", d => n(d, "note_add")], ["最後の振り返り", d => FEEL[d.rows.filter(r => r.type === "reflection").pop()?.value]]
    ], data);
  };

  KG.log = {
    LABEL, ACC, REL, END, KIND, labelOf, metOf, missOf, errOf, total, FEEL, summaryCsv, answersCsv, videoCsv, practiceCsv,
    get learner() { return learner; }, get current() { return cur; },
    newSession: () => "S-" + KG.stamp().replace(/\D/g, "") + "-" + rand(4),
    setLearner(v) { learner = v || "L-" + rand(6); store.set("learner", learner); return learner; },
    begin, add, sessions: all, lessonOf: h => store.get("lessons", {})[h],
    legacy: () => { const v = store.v1("log"); return Array.isArray(v) && v.length ? v : null; },
    json: () => JSON.stringify({ format: "kg-learning-log", formatVersion: 2, exportedAt: KG.stamp(), sessions: all().map(s => ({ ...s.meta, events: s.rows })), lessons: store.get("lessons", {}), version1Log: KG.log.legacy() || [] }, null, 2),
    clear() { sessions.forEach(s => store.del("log." + s.id)); sessions = []; rows = []; store.set("sessions", []); store.del("lessons"); if (cur) begin(cur); }
  };

  /* 学習中のできごとをすべて受け取る */
  KG.onEvent((type, data) => (type === "session" ? begin(data.id) : add(type, data)));
}
