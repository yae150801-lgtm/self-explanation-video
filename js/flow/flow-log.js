/* =====================================================================
 * flow-log.js  要素別支援の研究用ログ（Ver.3までのログとは別の領域に保存する）
 *
 * 保存先（localStorage。接頭辞は 研究用 kg2. / デモ kgdemo. / 試用 kgtest.）
 *   flow.sessions … セッションの一覧   flow.log.<ID> … できごとの時系列   flow.sets … 使った教材設定の写し
 * できごとは eid をもち、同じ eid は二重に保存しない。氏名などは扱わず、外部にも送信しない。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { store } = KG;
  let sessions = store.get("flow.sessions", []), cur = null, rows = [], eids = new Set(), pending = null, warned = false;
  if (!Array.isArray(sessions)) sessions = [];
  const rand = n => Array.from({ length: n }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");
  const load = id => { const r = store.get("flow.log." + id, []); return Array.isArray(r) ? r : []; };
  const saveMeta = () => store.set("flow.sessions", sessions);

  const add = (type, data = {}, eid = "") => {
    if (!cur) return false;
    if (pending) { // 何も始めていないセッションは残さない
      const p = pending; pending = null;
      sessions.push(p.meta); saveMeta();
      const sets = store.get("flow.sets", {}); sets[p.meta.setHash] = p.set; store.set("flow.sets", sets);
    }
    const seq = rows.length + 1, id = eid || `${type}#${seq}`;
    if (eids.has(id)) return false;
    const now = new Date();
    eids.add(id); rows.push({ eid: id, seq, at: KG.stamp(now), ms: now.getTime(), type, ...data });
    if (!store.set("flow.log." + cur, rows) && !warned) { warned = true; KG.toast("ログをブラウザに保存できません。ページを閉じる前に、学習ログ画面から書き出してください。"); }
    return true;
  };
  const meta = () => sessions.find(s => s.id === cur) || pending?.meta;
  const begin = (id, set, info) => {
    cur = id; pending = null; rows = load(id); eids = new Set(rows.map(r => r.eid));
    if (sessions.some(s => s.id === id)) return add("resume");
    const raw = KG.exportProblemSet(set), V = KG.FLOW_VERSION;
    pending = { set: raw, meta: { id, learner: KG.log.learner, mode: KG.demo ? "demo" : KG.flowApi() ? "research" : "trial", judge: info.judge, model: "", lesson: set.id, lessonVersion: set.version, title: set.title, topic: set.topic || "", setHash: KG.hash(raw), problems: set.problems.map(p => ({ id: p.id, version: p.version })), videoState: info.video, criteria: V.criteria, prompt: V.prompt, rules: V.rules, app: V.app, startedAt: KG.stamp(), endedAt: "" } };
  };

  /* ---------- 書き出し ---------- */
  const all = () => sessions.map(s => ({ meta: s, rows: s.id === cur ? rows : load(s.id) }));
  const EL = { met: "達成", partial: "一部", missing: "未達", incorrect: "誤り" }, WHO = { me: "生徒", ai: "AI" };
  const EV = { support: "支援", supplement: "AIによる補完", revoked: "達成の取り消し", contradiction: "支援後・補完後の矛盾", choice_shown: "学習方法の選択肢を表示", choice: "学習方法の選択", rewrite_prompt: "最終再構成", model_shown: "模範解答の表示", self_eval: "自己評価" };
  const OPS = { play: "再生", pause: "一時停止", auto_stop: "停止点で停止", seek: "シーク", rate: "再生速度変更", captions: "字幕の切り替え", continue: "本編を再開" };
  const RESULT = { completed: "完了", aborted: "途中終了", failed: "読込失敗", interrupted: "画面を閉じて中断" };
  const REC = { watch: "再視聴する", skip: "再視聴せずに回答する", answered: "選ばずに回答した" };
  const base = [["セッションID", d => d.meta.id], ["学習者ID（匿名）", d => d.meta.learner], ["データの種別", d => ({ demo: "デモ", trial: "試用（模擬判定）" }[d.meta.mode] || "研究用")], ["判定", d => (d.meta.judge === "api" ? "実API" : "模擬判定")], ["教材ID", d => d.meta.lesson], ["教材の版", d => d.meta.lessonVersion], ["設定の識別値", d => d.meta.setHash]];
  const four = (pre, get) => [["関連性", "relevance"], ["正確性", "accuracy"], ["完全性", "completeness"], ["理由づけ", "reasoning"]].map(([n, k]) => [pre + n, d => { const v = get(d); return v ? (v[k] === null ? "判定なし" : v[k]) : ""; }]);
  const elementsOf = d => store.get("flow.sets", {})[d.meta.setHash]?.problems.find(p => p.id === d.p)?.elements || [];

  /* 1つの問題のできごとから集計する */
  const summarize = (rows, p) => {
    const R = rows.filter(r => r.point === p), of = t => R.filter(r => r.type === t), start = of("problem_start")[0], ends = of("problem_end"), re = of("problem_reopen").pop();
    const end = ends[ends.length - 1], open = !end || (re && re.seq > end.seq), J = of("judged"), last = J[J.length - 1];
    return { start, end: open ? null : end, first: J[0]?.original, last: open ? last?.original : end.final, answers: J.length, sec: start ? Math.round(((open ? R[R.length - 1] : end).ms - start.ms) / 100) / 10 : "", rewrite: of("rewrite_prompt").length, self: of("self_eval").pop()?.value || "", review: J.some(r => r.reviewRequired), R, of };
  };
  /* 要素の状態が変わった回答だけを並べる（例: S1 達成 → S3 誤り） */
  const pastOf = (J, id) => J.reduce((a, r) => { const s = r.elements[id]?.state; if (s !== a.s) { a.L.push(`${r.answerId} ${EL[s]}`); a.s = s; } return a; }, { s: "missing", L: [] }).L.join(" → ");
  const problems = () => all().flatMap(s => [...new Set(s.rows.filter(r => r.type === "problem_start").map(r => r.point))].map(p => ({ meta: s.meta, p, s: summarize(s.rows, p) })));

  const problemsCsv = () => {
    const data = problems(), ids = [...new Set(data.flatMap(d => elementsOf(d).map(e => e.id)))];
    return KG.log.table([
      ...base, ["モデル", d => d.meta.model], ["判定基準の版", d => d.meta.criteria], ["プロンプトの版", d => d.meta.prompt], ["進め方の規則の版", d => d.meta.rules], ["動画の状態", d => d.meta.videoState],
      ["セッション開始", d => d.meta.startedAt], ["セッション終了", d => d.meta.endedAt], ["問題ID", d => d.p], ["問いの表示日時", d => d.s.start.at], ["終了日時", d => d.s.end?.at],
      ...four("初回_", d => d.s.first), ...four("最終_", d => d.s.last), ["回答数", d => d.s.answers], ["所要時間（秒）", d => d.s.sec], ["最終再構成", d => (d.s.rewrite ? "あり" : "なし")],
      ["終了理由", d => (d.s.end ? KG.END_REASONS[d.s.end.reason] : "途中")], ["自己評価", d => d.s.self], ["要確認の判定", d => (d.s.review ? "あり" : "なし")],
      ...ids.flatMap(id => [[`${id}_支援回数`, d => d.s.of("support").filter(r => r.element === id).length], [`${id}_AIによる補完`, d => (d.s.of("supplement").some(r => r.element === id) ? "あり" : "なし")], [`${id}_達成の取り消し`, d => d.s.of("revoked").filter(r => r.element === id).length], [`${id}_状態の履歴`, d => pastOf(d.s.of("judged"), id)], [`${id}_最後の状態`, d => EL[d.s.of("judged").pop()?.elements[id]?.state]]]),
      ["支援対象の推移", d => d.s.of("support").map(r => r.element).join("→")], ["区間の推薦回数", d => d.s.of("recommend").length], ["推薦への選択", d => { const c = d.s.of("rec_choice").map(r => r.choice); return Object.keys(REC).filter(k => c.includes(k)).map(k => `${REC[k]}${c.filter(x => x === k).length}`).join(" / "); }], ["再視聴回数", d => d.s.of("replay_start").length], ["再視聴の実再生時間（秒）", d => Math.round(d.s.of("replay_end").reduce((a, r) => a + r.watchedSec, 0) * 10) / 10]
    ], data);
  };
  const turnsCsv = () => {
    const data = all().flatMap(s => { const n = {}; return s.rows.filter(r => r.type === "turn").map(r => ({ meta: s.meta, p: r.point, r, n: (n[r.point] = (n[r.point] || 0) + 1), j: s.rows.find(x => x.type === "judged" && x.point === r.point && x.answerId === r.turnId && r.who === "me") })); });
    const ids = [...new Set(data.flatMap(d => Object.keys(d.j?.elements || {})))], quote = L => (L || []).map(v => `${v.turnId}「${v.quote}」`).join(" / ");
    return KG.log.table([
      ...base, ["問題ID", d => d.p], ["順序", d => d.n], ["日時", d => d.r.at], ["時刻（ミリ秒）", d => d.r.ms], ["発言ID", d => d.r.turnId], ["発言者", d => WHO[d.r.who]], ["本文", d => d.r.text], ["提示した模範解答", d => d.r.model], ["直前の質問ID", d => d.r.replyTo], ["直前の質問", d => d.r.question],
      ["回答の種類", d => ({ answer: "回答", unknown: "不明", off_topic: "問いとずれた回答" }[d.j?.answerType] || "")], ["発言_関連性", d => d.j?.turn.relevance], ["発言_正確性", d => (d.j ? d.j.turn.accuracy ?? "判定なし" : "")], ...four("元の問い_", d => d.j?.original),
      ...ids.flatMap(id => [[`${id}_状態`, d => EL[d.j?.elements[id]?.state]], [`${id}_それまでの支援回数`, d => d.j?.elements[id]?.supports], [`${id}_AI補完済み`, d => (d.j ? (d.j.elements[id]?.supplied ? "はい" : "いいえ") : "")], [`${id}_根拠`, d => quote(d.j?.elements[id]?.evidence)]]),
      ["要確認", d => (d.j ? (d.j.reviewRequired ? "はい" : "いいえ") : "")], ["判定の方法", d => d.j?.model], ["支援文の作り方", d => ({ template: "定型文", api: "生成AI", fallback: "生成に失敗し定型文" }[d.r.source] || "")]
    ], data);
  };
  const supportsCsv = () => KG.log.table([
    ...base, ["問題ID", d => d.r.point], ["日時", d => d.r.at], ["時刻（ミリ秒）", d => d.r.ms], ["できごとID", d => d.r.eid], ["種類", d => EV[d.r.type]], ["前の支援対象", d => (d.r.type === "support" ? d.r.from || "なし" : "")], ["対象の要素", d => d.r.element], ["診断", d => KG.DIAGNOSES[d.r.diagnosis]], ["段階", d => d.r.stage], ["その要素の累積支援回数", d => d.r.count],
    ["取り消し後の状態", d => (d.r.type === "revoked" ? EL[d.r.state] : "")], ["AI補完済みか", d => (d.r.supplied === undefined ? "" : d.r.supplied ? "はい" : "いいえ")], ["選択・回答", d => (d.r.type === "choice" ? KG.CHOICES[d.r.choice] : d.r.value)], ["補った文", d => (d.r.type === "supplement" ? d.r.text : "")], ["AIの発言ID", d => d.r.messageId], ["直前の回答ID", d => d.r.answerId]
  ], all().flatMap(s => s.rows.filter(r => EV[r.type]).map(r => ({ meta: s.meta, r }))));
  /* 推薦と再視聴は1回につき1行。見なかった推薦も1行残す */
  const videosCsv = () => {
    const data = all().flatMap(s => {
      const R = s.rows, line = r => {
        const plays = R.filter(x => x.type === "replay_start" && x.recId === r.recId), choice = R.filter(x => x.type === "rec_choice" && x.recId === r.recId).map(x => REC[x.choice]).join("→");
        const one = play => ({ meta: s.meta, kind: "推薦した区間", r, choice, play, end: R.find(x => x.type === "replay_end" && x.playId === play?.playId), re: R.find(x => x.type === "judged" && x.point === r.point && x.seq > (play || r).seq)?.answerId });
        return plays.length ? plays.map(one) : [one(null)];
      };
      return [...R.filter(r => r.type === "recommend").flatMap(line),
        ...R.filter(r => r.type === "replay_start" && !r.recId).map(r => ({ meta: s.meta, kind: "学習方法の選択から再視聴", r, play: r, end: R.find(x => x.type === "replay_end" && x.playId === r.playId), re: R.find(x => x.type === "judged" && x.point === r.point && x.seq > r.seq)?.answerId })),
        ...R.filter(r => OPS[r.type]).map(r => ({ meta: s.meta, kind: "動画の操作", op: OPS[r.type], r }))].sort((a, b) => a.r.seq - b.r.seq || (a.play?.seq || 0) - (b.play?.seq || 0));
    });
    return KG.log.table([
      ...base, ["問題ID", d => d.r.point], ["種類", d => d.kind], ["操作", d => d.op], ["日時", d => d.r.at], ["時刻（ミリ秒）", d => d.r.ms], ["推薦ID", d => d.r.recId], ["対象の要素", d => d.r.element], ["区間ID", d => d.r.clip], ["区間の開始（秒）", d => (d.op ? "" : d.r.startSec ?? "未設定")], ["区間の終了（秒）", d => (d.op ? "" : d.r.endSec ?? "未設定")],
      ["選択", d => d.choice], ["再生開始日時", d => d.play?.at], ["実再生時間（秒）", d => d.end?.watchedSec], ["結果", d => (d.play ? RESULT[d.end?.result] || "再生中" : "")], ["再回答ID", d => d.re], ["動画位置（秒）", d => d.r.t], ["移動元（秒）", d => (d.r.type === "seek" ? d.r.from : "")], ["移動先（秒）", d => (d.r.type === "seek" ? d.r.to : "")], ["再生速度", d => (d.r.type === "rate" ? d.r.to : "")]
    ], data);
  };

  KG.flowLog = {
    begin, add, close() { cur = null; pending = null; rows = []; }, newSession: () => "F-" + KG.stamp().replace(/\D/g, "") + "-" + rand(4), get current() { return cur; },
    setMeta(o) { const m = meta(); if (m) { Object.assign(m, o); if (!pending) saveMeta(); } },
    sessions: all, summarize, problemsCsv, turnsCsv, supportsCsv, videosCsv, EV, OPS, RESULT, REC,
    json: () => JSON.stringify({ format: "kg-flow-log", formatVersion: 1, exportedAt: KG.stamp(), sessions: all().map(s => ({ ...s.meta, events: s.rows })), sets: store.get("flow.sets", {}) }, null, 2),
    clear() { sessions.forEach(s => store.del("flow.log." + s.id)); sessions = []; rows = []; eids = new Set(); saveMeta(); store.del("flow.sets"); }
  };
  /* 動画の基本操作（video-view.js が知らせる）。要素別支援の教材を開いている間だけ受け取る */
  KG.onEvent((type, d) => { if (cur && OPS[type]) add(type, { t: Math.round(d.t * 100) / 100, ...(type === "seek" || type === "rate" ? { from: d.from, to: d.to } : {}), ...(type === "captions" ? { on: d.on } : {}), point: KG.flowApp?.point || "" }); });
}
