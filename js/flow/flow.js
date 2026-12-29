/* =====================================================================
 * flow.js  支援回数、遷移、終了を決める規則（画面、動画、通信を含まない）
 *
 * デモ判定でも生成AIでも、検査済みの判定を受け取って、同じこの関数で次を決める。
 * どの関数も元の記録を書き換えず、{ rec: 新しい記録, events: 起きたこと, … } を返す。
 *
 * 記録 rec
 *   phase      idle まだ問いを出していない / ask 回答待ち / choose 学習方法の選択 / selfEval 自己評価 / done 終了 / stopped 授業終了
 *   elements   要素ごとの { state 生徒の達成状態, evidence 根拠, supplied AIが補ったか, supports 支援回数, metIn 達成した回答, revoked 取り消しの回数, past 状態の履歴 }
 *              「AIが補った」と「生徒が説明した」は別の値で、得点には後者だけを使う
 *   first / latest / final   元の問いへの評価 { relevance, accuracy, completeness, reasoning }
 * ===================================================================== */
window.KG = window.KG || {};
{
  const copy = o => JSON.parse(JSON.stringify(o));

  /* 仕様で「実装案」とされた、変更の可能性がある境界条件 */
  const RULES = KG.FLOW_RULES = {
    goal: { relevance: 1, accuracy: 1, completeness: 2, reasoning: 2 },   // 通常達成（合計点では判定しない）
    rewriteWhen: s => s.reasoning === 1,                                  // 最終再構成に進む条件
    choiceOncePerStage: true,                                             // 同じ要素、同じ支援段階で選択画面を再び出さない
    clipFromStage: 2                                                      // 何段階目から動画の区間を添えるか
  };
  KG.END_REASONS = { first: "初回達成", supported: "支援後達成", rewritten: "再構成後達成", model_unmet: "未達で模範解答", model_chosen: "本人選択で模範解答", incomplete: "授業終了時未完了" };
  KG.SELF_EVAL = ["自分で説明できる", "理解できたが、自分で説明するのは難しい", "まだ理解できていない"];
  KG.CHOICES = { continue: "もう少し考える", video: "動画をもう一度見る", model: "解説を確認する" };
  KG.DIAGNOSES = { A: "不明", B: "関連性不足", C: "正確性不足", D: "完全性不足", E: "理由づけ不足" };
  /* 教材設定に文がないときの代わり */
  const SPARE = {
    A1: "この問題でわかっていることを、一つずつ整理してみましょう。", A2: "わかっていることのうち、求めたいものと関係がありそうなのはどれですか？",
    B1: "この問いで考えたいのは、その操作をした理由です。何のための操作だったのでしょうか？", B2: "求めたいものを思い出しましょう。そのために、この操作がなぜ必要だったのでしょうか？",
    C1: "その考えは、この問題の条件に当てはまりますか？", C2: "今の説明には、条件と合わない部分があります。どこを直せばよさそうですか？",
    D1: "説明に、もう一つ加えるとしたら何が必要ですか？", D2: "動画の前半で確認したことのうち、ここで使うものは何ですか？",
    E1: "いま挙げたことは、互いにどのような関係がありますか？", E2: "この問題の条件を使うと、その操作が必要な理由をどのように説明できますか？"
  };

  const newRecord = p => ({
    problem: p.id, phase: "idle", rewriting: false, lastQuestion: null, target: null, supported: "",
    elements: Object.fromEntries(p.elements.map(e => [e.id, { state: "missing", evidence: [], supplied: false, supports: 0, metIn: "", revoked: 0, past: [] }])),
    unknownStreak: 0, choiceShown: [], rewriteUsed: 0, answers: 0, history: [], handled: [], ai: 0, me: 0, recs: 0, supplements: 0,
    first: null, latest: null, final: null, reviewRequired: false, endReason: "", selfEval: null, stoppedFrom: "", resumeAt: null
  });

  const knowledge = p => p.elements.filter(e => e.kind === "knowledge");
  const scores = (p, R, original) => {
    const n = knowledge(p).filter(e => R.elements[e.id].state === "met").length;
    return { relevance: original.relevance, accuracy: original.accuracy, completeness: n === 0 ? 0 : n === knowledge(p).length ? 2 : 1, reasoning: KG.reasoningOf(p, id => R.elements[id].state) };
  };
  const achieved = s => Object.entries(RULES.goal).every(([k, v]) => s[k] === v);

  /* まだ解決していない要素か。AIが補った知識要素は、これ以上支援しない */
  const isOpen = (R, e) => {
    const x = R.elements[e.id];
    if (e.kind === "knowledge") return x.state !== "met" && !x.supplied;
    return e.requires.every(id => R.elements[id].state === "met" || R.elements[id].supplied) && (x.state !== "met" || R.latest.accuracy !== 1 || R.latest.relevance !== 1);
  };
  const pick = (p, R, off) => {
    const open = p.elements.filter(e => isOpen(R, e));
    if (off) return open.find(e => e.id === R.target) || open[0];
    return open.find(e => R.elements[e.id].state === "incorrect") || open.find(e => e.kind === "knowledge") || open[0];
  };
  const textOf = (p, id, key, answer) => {
    const v = KG.supportEntry(p, id, key);
    if (Array.isArray(v)) return (v.find(x => x.when && x.when.split(/[、,]/).some(w => w.trim() && answer.includes(w.trim()))) || v.find(x => !x.when) || {}).text || SPARE[key];
    return v || SPARE[key];
  };
  const say = (R, m) => { const x = { id: "A" + ++R.ai, who: "ai", ...m }; R.history.push(x); return x; };

  const end = (R, ev, reason) => { R.endReason = reason; R.final = copy(R.latest); ev.push({ type: "problem_end", reason, final: R.final }); };
  /* 模範解答。最終得点を、表示する直前に確定する */
  const showModel = (p, R, ev, reason, lead = []) => {
    end(R, ev, reason);
    R.phase = "selfEval"; R.rewriting = false; R.target = null;
    const m = say(R, { kind: "model", text: [...lead, "ここで、説明の例を確認しましょう。"].join(""), model: p.modelAnswer });
    ev.push({ type: "model_shown", messageId: m.id, reason });
  };

  /* 支援の対象を1つ決め、支援、補完、最終再構成、模範解答のどれかに進む */
  const advance = (p, R, ev, { type, turn, text, newly = [] }) => {
    const lead = []; let suppliedNow = "";
    for (;;) {
      const off = !suppliedNow && (type === "unknown" || type === "off_topic" || turn.relevance === 0);
      const e = pick(p, R, off), x = e && R.elements[e.id];
      if (e && x.supports < p.supportsPerElement) {
        const diagnosis = !suppliedNow && type === "unknown" ? "A" : off ? "B" : x.state === "incorrect" || (e.kind === "reasoning" && R.latest.accuracy === 0) ? "C" : e.kind === "knowledge" ? "D" : "E";
        const stage = x.supports + 1, c = p.clips[e.clip];
        let key = diagnosis + Math.min(stage, 2), q = textOf(p, e.id, key, text); const own = q;
        if (e.kind === "reasoning" && stage === 1) {
          const from = new Set(e.requires.map(id => R.elements[id].metIn));
          if (suppliedNow && p.afterSupplement[suppliedNow]) q = p.afterSupplement[suppliedNow];
          else if (diagnosis === "E" && p.afterFragments && from.size > 1 && !from.has("")) q = p.afterFragments;
        }
        if (turn?.accuracy === 1 && !off) lead.unshift(...newly.map(id => p.affirmations[id]).filter(Boolean));
        const recommend = stage >= RULES.clipFromStage ? { id: `${p.id}-V${++R.recs}`, element: e.id, clip: e.clip, label: c.label, focus: c.focus, startSec: c.startSec, endSec: c.endSec } : null;
        const from = R.supported; x.supports = stage; R.target = R.supported = e.id; R.phase = "ask";
        const m = say(R, { kind: "support", lead: lead.join(""), text: lead.join("") + q, ...(recommend ? { recommend } : {}) });
        R.lastQuestion = { id: m.id, text: q, key: q === own ? `${e.id}.${key}` : "" };
        ev.push({ type: "support", messageId: m.id, from, element: e.id, diagnosis, stage, count: x.supports, afterSupplement: suppliedNow });
        if (recommend) ev.push({ type: "recommend", recId: recommend.id, element: e.id, clip: e.clip, startSec: c.startSec, endSec: c.endSec });
        return { message: m, phrase: { target: e.id, goal: e.goal, diagnosis, stage, template: q } };
      }
      if (e && e.kind === "knowledge") { // 2回支援しても未達なら、その要素だけを補って次へ
        x.supplied = true; R.supplements++; suppliedNow = e.id; lead.push(p.supplements[e.id]);
        ev.push({ type: "supplement", element: e.id, text: p.supplements[e.id], count: x.supports });
        continue;
      }
      /* 理由づけの支援も使い切った、または支援できる要素が残っていない */
      if (RULES.rewriteWhen(R.latest) && R.rewriteUsed < p.finalRewriteLimit) {
        R.rewriteUsed++; R.rewriting = true; R.phase = "ask"; R.target = null;
        const q = p.rewritePrompt || "ここまで考えたことを踏まえて、自分の言葉でまとめて説明してください。", m = say(R, { kind: "rewrite", text: lead.join("") + q });
        R.lastQuestion = { id: m.id, text: q };
        ev.push({ type: "rewrite_prompt", messageId: m.id });
        return { message: m };
      }
      showModel(p, R, ev, "model_unmet", lead);
      return {};
    }
  };

  KG.flow = {
    newRecord, achieved,
    start(p, rec) {
      if (rec.phase !== "idle") return { rec, events: [] };
      const R = copy(rec); R.phase = "ask"; R.lastQuestion = { id: "Q0", text: p.question };
      return { rec: R, events: [{ type: "problem_start", question: p.question }] };
    },
    /* 次の回答ID。送信に失敗しても、同じ回答は同じIDで送り直す */
    nextAnswerId: rec => "S" + (rec.me + 1),

    /* answer: { id, text }  j: KG.checkJudgement を通った判定 */
    answer(p, rec, answer, j) {
      if (rec.phase !== "ask" || rec.handled.includes(answer.id)) return { rec, events: [], ignored: true };
      const R = copy(rec), ev = [], asked = R.lastQuestion.id, unknown = j.answerType === "unknown", newly = [];
      R.handled.push(answer.id); R.me++; R.answers++;
      R.history.push({ id: answer.id, who: "me", text: answer.text, replyTo: asked });
      if (!unknown) {
        const lost = [];
        for (const e of [...p.elements.filter(e => e.kind === "knowledge"), ...p.elements.filter(e => e.kind === "reasoning")]) {
          const x = R.elements[e.id], n = j.elements.find(y => y.id === e.id), was = x.state;
          const again = e.requires.some(id => lost.includes(id)); // 根拠にしていた要素が取り消された
          if (n.state === "met" || n.state === "incorrect" || again) { x.state = n.state; x.evidence = n.evidence; }
          else if (n.state === "partial" ? was !== "met" : was === "missing") { x.state = n.state; if (n.evidence.length) x.evidence = n.evidence; } // 省略されただけでは、前の達成を消さない
          if (x.state !== was) x.past.push({ answerId: answer.id, from: was, to: x.state });
          if (x.state === "met" && was !== "met") { x.metIn = answer.id; if (e.kind === "knowledge") newly.push(e.id); }
          if (was === "met" && x.state !== "met") {
            x.revoked++; x.metIn = ""; lost.push(e.id);
            ev.push({ type: "revoked", element: e.id, state: x.state, count: x.supports, supplied: x.supplied });
          }
          if (x.state === "incorrect" && was !== "incorrect" && (x.supplied || x.supports >= p.supportsPerElement)) ev.push({ type: "contradiction", element: e.id, supplied: x.supplied, count: x.supports });
        }
      }
      R.latest = unknown ? R.latest || { relevance: 0, accuracy: null, completeness: 0, reasoning: 0 } : scores(p, R, j.original);
      if (R.answers === 1) R.first = copy(R.latest);
      R.unknownStreak = unknown ? R.unknownStreak + 1 : 0;
      R.reviewRequired ||= j.reviewRequired;
      ev.unshift({ type: "judged", answerId: answer.id, replyTo: asked, answerType: j.answerType, turn: j.turn, original: copy(R.latest), elements: Object.fromEntries(Object.entries(R.elements).map(([k, x]) => [k, { state: x.state, supplied: x.supplied, supports: x.supports, evidence: x.evidence }])), reviewRequired: j.reviewRequired, unknownStreak: R.unknownStreak });

      if (!unknown && achieved(R.latest)) {
        end(R, ev, R.rewriting ? "rewritten" : R.answers === 1 ? "first" : "supported");
        R.phase = "done"; R.rewriting = false; R.target = null;
        const m = say(R, { kind: "success", text: p.successReply || "その通りです。理由を自分の言葉で説明できていますね。" });
        return { rec: R, events: ev, message: m, phrase: { success: true, template: m.text } };
      }
      if (R.rewriting) { showModel(p, R, ev, "model_unmet"); return { rec: R, events: ev }; }
      if (R.unknownStreak >= p.unknownStreakThreshold) {
        const e = pick(p, R, true), key = e ? `${e.id}:${R.elements[e.id].supports}` : "";
        if (e && !(RULES.choiceOncePerStage && R.choiceShown.includes(key))) {
          R.choiceShown.push(key); R.target = e.id; R.phase = "choose";
          const m = say(R, { kind: "choice", text: "ここからの学習方法を選んでください" });
          ev.push({ type: "choice_shown", messageId: m.id, element: e.id, stage: R.elements[e.id].supports });
          return { rec: R, events: ev, message: m };
        }
      }
      return { ...advance(p, R, ev, { type: j.answerType, turn: j.turn, text: answer.text, newly }), rec: R, events: ev };
    },

    /* 続けて答えられないときの3択。choice: continue / video / model */
    choose(p, rec, choice) {
      if (rec.phase !== "choose" || !KG.CHOICES[choice]) return { rec, events: [], ignored: true };
      const R = copy(rec), ev = [{ type: "choice", choice, element: R.target }];
      R.unknownStreak = 0; R.phase = "ask";
      if (choice === "continue") return { ...advance(p, R, ev, { type: "unknown", turn: { relevance: 0, accuracy: null }, text: "" }), rec: R, events: ev };
      if (choice === "model") { showModel(p, R, ev, "model_chosen"); return { rec: R, events: ev }; }
      return { rec: R, events: ev, replay: p.elements.find(e => e.id === R.target).clip }; // 動画を見て、直前の問いに答え直す
    },
    /* 再視聴のあと、直前の問いをもう一度示す。問い、回数、達成状況は変えない */
    reask(p, rec, failed = false) {
      const Q = rec.lastQuestion, text = failed ? `動画を再生できませんでした。動画を見ずに、もう一度考えてみましょう。\n${Q?.text}` : p.afterReplay[Q?.key] || `動画で確認したことを踏まえて、もう一度考えてみましょう。\n${Q?.text}`;
      if (rec.phase !== "ask" || rec.history[rec.history.length - 1]?.text === text) return { rec, events: [], ignored: true };
      const R = copy(rec); say(R, { kind: "reask", text });
      return { rec: R, events: [] };
    },
    selfEval(rec, value) {
      if (rec.phase !== "selfEval" || !KG.SELF_EVAL.includes(value)) return { rec, events: [], ignored: true };
      const R = copy(rec); R.selfEval = value; R.phase = "done";
      return { rec: R, events: [{ type: "self_eval", value }] };
    },
    /* 授業終了。途中の問題は未完了として保存し、達成とは扱わない */
    stop(rec) {
      if (!["ask", "choose", "selfEval"].includes(rec.phase)) return { rec, events: [], ignored: true };
      const R = copy(rec), ev = []; R.stoppedFrom = R.phase; R.phase = "stopped";
      if (R.stoppedFrom === "selfEval") { R.selfEval = "未回答"; ev.push({ type: "self_eval", value: "未回答" }); }
      else end(R, ev, "incomplete");
      return { rec: R, events: ev };
    },
    reopen(rec) {
      if (rec.phase !== "stopped") return { rec, events: [], ignored: true };
      const R = copy(rec); R.phase = R.stoppedFrom; R.stoppedFrom = "";
      if (R.phase === "selfEval") R.selfEval = null; else { R.endReason = ""; R.final = null; }
      return { rec: R, events: [{ type: "problem_reopen" }] };
    },
    /* 生成AIが書いた支援文に差し替える（問いの部分だけ。補った文は変えない） */
    rephrase(rec, messageId, text) {
      const R = copy(rec), m = R.history.find(x => x.id === messageId);
      m.text = (m.lead || "") + text; if (R.lastQuestion.id === messageId) Object.assign(R.lastQuestion, { text, key: "" });
      return R;
    }
  };

  /* 実際に再生していた時間。一時停止、読み込み待ち、シークで飛んだ幅は数えない */
  KG.WatchTimer = class {
    constructor(sum = 0) { this.sum = sum; this.last = null; }
    tick(now, at, playing, rate = 1) {
      const p = this.last; this.last = { now, at, playing };
      if (!p || !p.playing) return;
      const wall = (now - p.now) / 1000, moved = at - p.at;
      if (wall > 0 && moved > 0.001 && moved <= wall * rate * 1.6 + 0.35) this.sum += Math.min(wall, moved / rate + 0.05);
    }
    cut() { this.last = null; }
  };
}
