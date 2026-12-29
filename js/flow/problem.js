/* =====================================================================
 * problem.js  要素別支援の教材設定（schema 3）の読み込みと検査
 *
 *   problems/index.json   … 教材の一覧        problems/<教材ID>.json … 教材の設定
 * 時刻が決まっていない項目は null にする。null のまま自動で停止・誘導することはない。
 * 1問だけの設定（elements が最上位にある形）も、そのまま読み込める。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const s = (v, d = "") => (typeof v === "string" ? v : d);
  const sec = v => (v === null || v === undefined || v === "" ? null : Number(v));
  const int = (v, d, lo = 0) => (Number.isInteger(v) && v >= lo ? v : d);
  const list = v => (Array.isArray(v) ? v.filter(x => x && typeof x === "object") : []);
  const obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const okId = v => typeof v === "string" && /^[A-Za-z0-9][\w-]*$/.test(v);
  const safeSrc = v => (/^https:\/\//i.test(v) || !/^([a-z][\w+.-]*:|\/\/)/i.test(v) ? v : "");
  const copy = o => JSON.parse(JSON.stringify(o));

  /* 判定基準、指示文、進め方の版。基準や規則を変えたら、ここも変える（ログに残る） */
  KG.FLOW_VERSION = { app: "4.1", criteria: "1.0", prompt: "judge-1.0", rules: "1.1" };

  const problem = raw => ({
    id: s(raw.id), version: s(raw.version, "1.0"), stopSec: sec(raw.stopSec),
    problem: s(raw.problem), shownStep: s(raw.shownStep), question: s(raw.question),
    elements: list(raw.elements).map(e => ({ id: s(e.id), kind: e.kind === "reasoning" ? "reasoning" : "knowledge", goal: s(e.goal), requires: Array.isArray(e.requires) ? e.requires.map(String) : [], clip: s(e.clip) })),
    clips: Object.fromEntries(Object.entries(obj(raw.clips)).map(([k, c]) => [k, { label: s(c?.label, k), focus: s(c?.focus), startSec: sec(c?.startSec), endSec: sec(c?.endSec) }])),
    modelAnswer: s(raw.modelAnswer),
    supportsPerElement: int(raw.supportsPerElement, 2, 1), unknownStreakThreshold: int(raw.unknownStreakThreshold, 3, 1), finalRewriteLimit: int(raw.finalRewriteLimit, 1),
    successReply: s(raw.successReply), rewritePrompt: s(raw.rewritePrompt), selfEvalQuestion: s(raw.selfEvalQuestion),
    supplements: obj(raw.supplements), afterSupplement: obj(raw.afterSupplement), afterReplay: obj(raw.afterReplay), afterFragments: s(raw.afterFragments), affirmations: obj(raw.affirmations), supports: obj(raw.supports)
  });

  KG.normalizeProblemSet = raw => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("教材設定の形式ではありません。");
    const single = Array.isArray(raw.elements);
    if (!single && !Array.isArray(raw.problems)) throw new Error("problems または elements が見つかりません。");
    const src = safeSrc(s(raw.videoSrc).trim()), P = (single ? [raw] : list(raw.problems)).map(problem);
    return {
      schema: 3, id: s(raw.id), version: s(raw.version, "1.0"), subject: s(raw.subject), unit: s(raw.unit), ...(okId(raw.topic) ? { topic: raw.topic } : {}),
      title: s(raw.title) || s(raw.id), description: s(raw.description), videoSrc: src || null,
      video: { src, demoDeck: "", demoDuration: 0 }, // 動画エリア（js/video/）が読む形
      options: { allowForwardSeek: raw.options?.allowForwardSeek !== false, resumeDelaySec: Math.max(0, Number(raw.options?.resumeDelaySec ?? 3) || 0) },
      chapters: list(raw.chapters).map((c, i) => ({ id: s(c.id) || "ch" + (i + 1), title: s(c.title), start: Number(c.start) || 0 })),
      captions: list(raw.captions).map(c => ({ start: Number(c.start) || 0, end: Number(c.end) || 0, text: s(c.text) })),
      problems: P.every(p => p.stopSec !== null) ? P.sort((a, b) => a.stopSec - b.stopSec) : P,
      demo: obj(raw.demo)
    };
  };

  /* 設定ファイルに書き戻す形（内部でだけ使う項目を除く） */
  KG.exportProblemSet = set => { const { video, ...rest } = copy(set); return { ...rest, problems: rest.problems }; };

  /* ---------- 検査 ----------
     設定の誤り（structure: true）があると教材を開かない。未設定（unset: true）はデモなら動かせるが、実践には使えない */
  KG.checkProblemSet = (set, duration = null) => {
    const out = [], add = (message, more = {}) => out.push({ message, structure: true, ...more }), unset = m => out.push({ message: m, unset: true });
    const dup = (ids, what) => { const seen = new Set(); ids.forEach(id => { if (!okId(id)) add(`${what}のID「${id}」は使えません。半角の英数字とハイフンで付けてください。`); if (seen.has(id)) add(`${what}のID「${id}」が重複しています。`); seen.add(id); }); };
    if (!set.videoSrc) unset("動画（videoSrc）が未設定です。");
    dup([set.id], "教材"); dup(set.problems.map(p => p.id), "問題");
    if (!set.problems.length) add("問題が1つもありません。");
    for (const p of set.problems) {
      const at = `問題 ${p.id}：`, E = new Map(p.elements.map(e => [e.id, e]));
      dup(p.elements.map(e => e.id), `${at}説明要素`);
      for (const k of ["problem", "question", "modelAnswer"]) if (!p[k].trim()) add(`${at}${{ problem: "問題文", question: "問い", modelAnswer: "模範解答" }[k]}がありません。`);
      if (!p.elements.some(e => e.kind === "knowledge") || !p.elements.some(e => e.kind === "reasoning")) add(`${at}知識要素（knowledge）と理由づけ要素（reasoning）が、それぞれ1つ以上必要です。`);
      for (const e of p.elements) {
        if (!p.clips[e.clip]) add(`${at}${e.id} の動画区間「${e.clip}」がありません。`);
        for (const r of e.requires) if (!E.has(r)) add(`${at}${e.id} の requires にある「${r}」がありません。`);
        if (e.kind === "knowledge" && !s(p.supplements[e.id]).trim()) add(`${at}${e.id} を補う文（supplements）がありません。`);
      }
      const state = new Map(), loop = id => { if (state.get(id) === 1) return true; if (state.get(id) === 2) return false; state.set(id, 1); const r = (E.get(id)?.requires || []).some(loop); state.set(id, 2); return r; };
      if (p.elements.some(e => loop(e.id))) add(`${at}説明要素の requires が循環しています。`);
      const bad = v => v !== null && !(Number.isFinite(v) && v >= 0);
      if (bad(p.stopSec)) add(`${at}停止位置が正しくありません。`);
      else if (p.stopSec === null) unset(`${at}停止位置（stopSec）が未設定です。`);
      else if (duration && !(p.stopSec < duration)) add(`${at}停止位置が、動画の長さ（${duration.toFixed(1)}秒）より後にあります。`);
      for (const [k, c] of Object.entries(p.clips)) {
        const name = `${at}区間「${c.label}」（${k}）`;
        if (c.startSec === null && c.endSec === null) { unset(`${name}の時刻が未設定です。`); continue; }
        if (c.startSec === null || c.endSec === null) { add(`${name}の開始と終了の片方だけが設定されています。`); continue; }
        if (bad(c.startSec) || bad(c.endSec) || !(c.startSec < c.endSec)) add(`${name}は、0以上で、開始が終了より前になるようにしてください。`);
        else if (p.stopSec !== null && c.endSec > p.stopSec) add(`${name}が、停止位置より後まで続いています。`);
      }
      for (const e of p.elements) for (const d of ["A", "B", "C", e.kind === "reasoning" ? "E" : "D"]) for (const n of [1, 2]) if (!KG.supportEntry(p, e.id, d + n)) out.push({ message: `${at}${e.id} の支援文 ${d}${n} がありません。共通の文で代用します。` });
    }
    return out;
  };
  KG.supportEntry = (p, id, key) => p.supports[id]?.[key] || p.supports["*"]?.[key] || null;

  /* 生成AIで判定する設定か。違えば、通常の画面も模擬判定で動く */
  KG.flowApi = () => !KG.demo && KG.config.flow.judge === "api";
  /* 実践前チェック。1件でも残っていれば、生成AIを使う設定では教材を開かない */
  KG.preflight = (set, duration = null) => [
    ...KG.checkProblemSet(set, duration).map(x => ({ ...x, stop: !!(x.structure || x.unset) })),
    ...(KG.config.flow.endpoint && KG.config.flow.judge === "api" ? [] : [{ message: "判定は模擬です。生成AIの接続先（config.js の flow.endpoint と flow.judge）が未設定です。", unset: true, stop: true }])
  ];

  /* デモ用スライドの時刻を当てはめた教材設定を作る。元の設定は変えない */
  KG.demoProblemSet = set => {
    const d = set.demo, out = copy(set);
    if (!KG.demoDecks?.[d.deck]) return null;
    out.videoSrc = null; out.video = { src: "", demoDeck: d.deck, demoDuration: KG.demoDecks[d.deck].duration };
    out.chapters = copy(d.chapters || []); out.captions = [];
    for (const p of out.problems) {
      const x = d.problems?.[p.id]; if (!x) return null;
      p.stopSec = x.stopSec;
      for (const [k, [a, b]] of Object.entries(x.clips || {})) if (p.clips[k]) Object.assign(p.clips[k], { startSec: a, endSec: b });
    }
    return out;
  };
}
