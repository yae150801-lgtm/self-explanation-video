/* flow-unit.js  要素別支援の自動テスト（固定の判定結果を注入する）。T01〜T13は仕様書の受入テストの番号 */
window.flowUnit = async (raw, report) => {
  const t = (name, pass, got) => report(name, !!pass, got), clone = o => JSON.parse(JSON.stringify(o));
  const throws = f => { try { f(); return false; } catch { return true; } };
  const set = KG.normalizeProblemSet(raw), P = set.problems[0], F = KG.flow, ex = raw.demo.problems["sine-01"].examples;
  const code = s => (s ? [s.relevance, s.accuracy === null ? "-" : s.accuracy, s.completeness, s.reasoning].join("/") : "なし");
  /* 1人分の対話。say(文, 判定) の判定を省くと、発言例の固定判定を使う */
  const talk = (p = P) => {
    const T = { rec: F.newRecord(p), log: [], last: null };
    const take = r => { T.rec = r.rec; T.log.push(...r.events); T.last = r; return T; };
    take(F.start(p, T.rec));
    T.say = (text, spec) => {
      const a = { id: F.nextAnswerId(T.rec), text }, s = spec || ex.find(x => x.text === text), turns = [...T.rec.history.filter(m => m.who === "me"), a];
      if (!s) throw new Error("判定例がありません: " + text);
      return take(F.answer(p, T.rec, a, KG.checkJudgement(KG.buildJudgement(p, a, s), p, turns)));
    };
    T.choose = c => take(F.choose(p, T.rec, c));
    T.ev = k => T.log.filter(e => e.type === k);
    T.path = () => T.log.filter(e => ["support", "supplement", "choice_shown", "rewrite_prompt", "model_shown"].includes(e.type)).map(e => ({ support: `${e.element}${e.stage}${e.diagnosis}`, supplement: `補${e.element}`, choice_shown: "選択", rewrite_prompt: "再構成", model_shown: "解説" }[e.type])).join(" ");
    T.text = () => T.rec.history[T.rec.history.length - 1].text;
    return T;
  };
  const S = (states, more) => ({ states, ...more }), none = S({}), UNK = "わかりません", LIST = "正弦定理を使います。辺cは既知でCが対角です。";
  let a, b;

  a = talk().say("cがわかってるからCを出せば正弦定理が使えるから");
  t("T01 初回で十分なら、言い換えて終了する（支援も自己評価もない）", code(a.rec.first) === "1/1/2/2" && a.rec.phase === "done" && a.rec.endReason === "first" && a.path() === "" && a.text().startsWith("その通りです"), [code(a.rec.first), a.rec.phase, a.path()]);

  a = talk().say("正弦定理を使うため");
  t("T02 「正弦定理を使うため」は1/1/1/1で、E2の1回目", code(a.rec.latest) === "1/1/1/1" && a.path() === "E21D" && a.text().endsWith("どんな情報が必要でしょうか？"), [code(a.rec.latest), a.path()]);
  a.say("辺と角");
  t("T02 「辺と角」でE2の2回目と、辺と対角の区間の推薦", a.path() === "E21D E22D" && a.ev("recommend")[0].clip === "pair" && a.rec.latest.completeness === 1, a.path());
  a.say("向かい側の角C");
  t("T02 E2がそろってR1の1回目へ。断片の集まりを理由づけ2点にしない", a.path() === "E21D E22D R11E" && code(a.rec.latest) === "1/1/2/1" && a.rec.phase === "ask" && a.text().includes("ここまでの内容を使って"), [a.path(), code(a.rec.latest)]);

  a = talk().say("余弦定理");
  t("T03 誤りの1回目は、誤りと告げずに条件と照合させる", a.path() === "E11C" && !/誤|違|間違/.test(a.text()) && a.text().includes("今回の条件でそろっていますか"), [a.path(), a.text()]);
  a.say("2辺とその間の角が必要");
  t("T03 補助質問に正答してもE1は未達のまま。2回目とE1の区間の推薦", a.path() === "E11C E12C" && a.rec.elements.E1.state !== "met" && a.ev("recommend")[0].clip === "rule" && a.ev("judged")[1].turn.accuracy === 1 && a.rec.latest.accuracy === 0, [a.path(), a.rec.elements.E1.state]);

  a = talk().say(LIST);
  t("T04 列挙だけなら完全性2、理由づけ0で、R1の1回目", code(a.rec.latest) === "1/1/2/0" && a.path() === "R11E" && a.text().includes("どんな関係がありますか"), [code(a.rec.latest), a.path()]);
  a.say("向かい合う辺と角を使う定理だから");
  t("T04 R1の2回目と、理由づけの区間の推薦", a.path() === "R11E R12E" && a.ev("recommend")[0].clip === "use", a.path());
  a.say("辺cと角Cの組がそろう");
  t("T04 理由づけ1点なら、最終再構成を1回だけ行う（ヒントと推薦はない）", a.path() === "R11E R12E 再構成" && a.rec.rewriting && a.ev("recommend").length === 1, a.path());
  b = clone(a.rec); a.say("cがわかってるからCを出せば正弦定理が使えるから");
  t("T04 再構成で達成したら終了", a.rec.endReason === "rewritten" && a.rec.phase === "done" && !a.ev("model_shown").length, a.rec.endReason);
  a.rec = b; a.log = []; a.say("辺cと角Cの組がそろう");
  t("T04 再構成でも未達なら、模範解答と自己評価へ。通常の支援に戻らない", a.rec.phase === "selfEval" && a.path() === "解説" && a.rec.endReason === "model_unmet" && a.rec.rewriteUsed === 1, [a.rec.phase, a.path()]);

  a = talk().say("正弦定理を使うため").say("辺と角").say("辺と角");
  t("T05 E2の支援2回でも未達なら、E2だけを補ってR1の1回目を問う", a.path() === "E21D E22D 補E2 R11E" && a.text() === P.supplements.E2 + "では、辺cと角Cの組がそろうことで、正弦定理を使って何ができるようになりますか？" && a.text().startsWith("正弦定理では、辺とその対角の組を利用します。今回は"), [a.path(), a.text()]);
  t("T05 補った直後の完全性は1のまま", a.rec.latest.completeness === 1 && a.rec.elements.E2.supplied && a.rec.elements.E2.state === "missing", a.rec.elements.E2);
  a.say("cがわかってるからCを出せば正弦定理が使えるから");
  t("T05 補ったあとに自分で説明すれば、減点せずに達成とする", code(a.rec.final) === "1/1/2/2" && a.rec.endReason === "supported", code(a.rec.final));

  a = talk().say(UNK).say(UNK);
  t("T06 「わかりません」でE1の1回目、2回目", a.path() === "E11A E12A" && a.rec.latest.accuracy === null, a.path());
  a.say(UNK);
  t("T06 3回続いたら、補う前に3択を出す", a.path() === "E11A E12A 選択" && a.rec.phase === "choose" && !a.rec.elements.E1.supplied, a.path());
  b = clone(a.rec);
  a.choose("continue");
  t("T06 「もう少し考える」：使い切ったE1だけを補い、E2の1回目へ", a.path() === "E11A E12A 選択 補E1 E21D" && a.rec.unknownStreak === 0 && a.text().startsWith("ここでは正弦定理を使います。"), [a.path(), a.text()]);
  a.rec = clone(b); a.log = []; const q0 = a.rec.lastQuestion.id; a.choose("video");
  t("T06 「動画をもう一度見る」：回数を変えず、直前の問いに答え直す", a.last.replay === "rule" && a.rec.phase === "ask" && a.rec.lastQuestion.id === q0 && a.rec.elements.E1.supports === 2 && a.rec.unknownStreak === 0 && !a.path(), a.rec.phase);
  a.say(UNK);
  t("T06 動画のあとの再回答を、通常の判定に戻す（同じ段階で選択画面を出さない）", a.path() === "補E1 E21D", a.path());
  a.rec = clone(b); a.log = []; a.choose("model");
  t("T06 「解説を確認する」：すぐに模範解答と自己評価へ", a.rec.phase === "selfEval" && a.rec.endReason === "model_chosen" && a.path() === "解説", a.rec.phase);
  a = talk().say(UNK).say(UNK).say("余弦定理").say(UNK).say(UNK);
  t("T06 意味のある回答で、連続の数を0に戻す", a.rec.unknownStreak === 2 && !a.ev("choice_shown").length, a.rec.unknownStreak);

  a = talk().say("余弦定理").say("正弦定理").say("やっぱり余弦定理");
  t("T07 E1の1回目 → E2の1回目 → E1の2回目。回数を引き継ぐ", a.path() === "E11C E21D E12C" && a.rec.elements.E1.supports === 2 && a.rec.elements.E2.supports === 1, a.path());
  t("T07 達成の取り消しを記録する", a.ev("revoked").length === 1 && a.ev("revoked")[0].element === "E1" && a.rec.latest.completeness === 0, a.ev("revoked"));
  a = talk().say(LIST).say("やっぱり余弦定理", S({ E1: "incorrect" }, { turn: [1, 0] }));
  t("T07 根拠の要素が取り消されたら、R1も判定し直す", a.rec.elements.R1.state === "missing" && a.rec.elements.E2.state === "met" && a.path() === "R11E E11C", a.path());

  a = talk().say("正弦定理", S({ E1: "met" })).say("辺と角").say("辺と角");
  a.say("辺と角").say("辺と角");
  t("T08 補ったあとR1の支援を2回使っても理由づけ0点なら、再構成せずに模範解答へ", a.path() === "E21D E22D 補E2 R11E R12E 解説" && a.rec.rewriteUsed === 0 && a.rec.endReason === "model_unmet" && a.rec.final.reasoning === 0, a.path());
  b = F.selfEval(a.rec, KG.SELF_EVAL[2]);
  t("T08 自己評価を選ぶと終了する。得点は変わらない", b.rec.phase === "done" && b.rec.selfEval === KG.SELF_EVAL[2] && code(b.rec.final) === code(a.rec.final));

  a = talk().say("わからないけど公式", none);
  t("T10 E1の欠落には、欠けている観点に着目させる", a.path() === "E11D", a.path());
  a.say("余弦定理");
  t("T10 診断が誤りに変わっても回数を引き継ぎ、2回目として誤りを具体的に示す", a.path() === "E11D E12C" && a.text().includes("既知の辺がもう1本必要です"), [a.path(), a.text()]);

  a = talk().say("内角の和が180度だから");
  t("T11 求め方と目的のずれに触れる", a.path() === "E11B" && a.text().includes("それは角Cの求め方ですね"), [a.path(), a.text()]);
  a.say("公式だから", S({}, { type: "off_topic", turn: [0, null] }));
  t("T11 関連性の不足を、要素の回数に数える", a.path() === "E11B E12B" && a.text().includes("求めたいのは辺aの長さです"), a.path());

  a = talk().say("正弦定理を使うため"); b = a.rec;
  const again = F.answer(P, b, { id: "S1", text: "正弦定理を使うため" }, KG.buildJudgement(P, { id: "S1", text: "正弦定理を使うため" }, ex[1]));
  t("T12 同じ回答IDを2回処理しない", again.ignored && again.rec.answers === 1 && again.rec.elements.E2.supports === 1);
  const good = KG.buildJudgement(P, { id: "S1", text: "正弦定理を使うため" }, ex[1]), turns = [{ id: "S1", text: "正弦定理を使うため" }], bad = f => { const j = clone(good); f(j); return throws(() => KG.checkJudgement(j, P, turns)); };
  t("T12 仕様書の出力例の形を受け付ける", !throws(() => KG.checkJudgement({ answerType: "answer", turn: { relevance: 1, accuracy: 1 }, original: { relevance: 1, accuracy: 1 }, elements: [{ id: "E1", state: "met", evidence: [{ turnId: "S1", quote: "正弦定理" }] }, { id: "E2", state: "missing", evidence: [] }, { id: "R1", state: "partial", evidence: [{ turnId: "S1", quote: "使うため" }] }], reasoning: 1, reviewRequired: false }, P, turns)));
  t("T12 範囲外の得点を受け付けない", bad(j => { j.turn.relevance = 2; }) && bad(j => { j.reasoning = 3; }) && bad(j => { j.original.accuracy = "1"; }));
  t("T12 要素の過不足を受け付けない", bad(j => j.elements.pop()) && bad(j => { j.elements[1].id = "E1"; }) && bad(j => { j.elements[1].id = "E9"; }));
  t("T12 生徒が書いていない根拠を受け付けない", bad(j => { j.elements[0].evidence[0].quote = "対角C"; }) && bad(j => { j.elements[0].evidence[0].turnId = "A1"; }) && bad(j => { j.elements[0].evidence = []; }));
  t("T12 状態と得点の不一致を受け付けない", bad(j => { j.reasoning = 2; }) && bad(j => { j.elements[2].state = "met"; }));
  t("T12 判定がない、または形が違うときも受け付けない", [null, {}, "x", { answerType: "answer" }].every(j => throws(() => KG.checkJudgement(j, P, turns))));
  b = F.stop(a.rec);
  t("T12 授業終了は未完了として保存し、達成と扱わない", b.rec.phase === "stopped" && b.rec.endReason === "incomplete" && b.rec.elements.E2.supports === 1);
  b = F.reopen(b.rec);
  t("T12 再開すると、同じ問いと回数から続く", b.rec.phase === "ask" && b.rec.endReason === "" && b.rec.lastQuestion.id === a.rec.lastQuestion.id && b.rec.elements.E2.supports === 1);
  a = talk().say(UNK).say(UNK).say(UNK).choose("model"); b = F.stop(a.rec);
  t("T12 自己評価の前に授業が終わったら、未回答として残す（終了理由は変えない）", b.rec.selfEval === "未回答" && b.rec.endReason === "model_chosen");

  /* T13 E1・E2・R1に2回ずつ */
  a = talk().say("余弦定理").say("2辺とその間の角が必要").say("正弦定理").say("辺と角").say("向かい側の角C").say("向かい合う辺と角を使う定理だから", S({ R1: "partial" })).say("辺cと角Cの組がそろう");
  t("T13 支援は合計6回まで。3回答で打ち切らず、再構成は別に1回", a.ev("support").length === 6 && a.path() === "E11C E12C E21D E22D R11E R12E 再構成" && a.rec.answers === 7, [a.path(), a.rec.answers]);
  a.say("わからないけど", none);
  t("T13 再構成のあとは模範解答へ", a.rec.phase === "selfEval" && a.rec.answers === 8, a.rec.phase);

  /* 境界条件 */
  a = talk().say("正弦定理").say("辺と角").say("辺と角").say("理由だけは言えた", S({ R1: "met" }));
  t("理由づけ2点でも、補った知識を生徒が説明していなければ達成とせず、模範解答へ", a.rec.phase === "selfEval" && a.rec.final.reasoning === 2 && a.rec.final.completeness === 1 && a.rec.rewriteUsed === 0, [a.path(), code(a.rec.final)]);
  a = talk().say("正弦定理").say("辺と角").say("辺と角").say("やっぱり余弦定理");
  t("取り消された要素が使用回数0回なら、1回目から支援する", a.path().endsWith("E11C"), a.path());
  a = talk().say("余弦定理").say("余弦定理").say("余弦定理");
  t("E1を補ったあとは、E2の支援へ進む", a.path() === "E11C E12C 補E1 E21D" && a.text().startsWith("ここでは正弦定理を使います。正弦定理を使って"), [a.path(), a.text()]);
  a.say("正弦定理").say("やっぱり余弦定理");
  t("補ったあとの再否定では支援を繰り返さず、矛盾を記録する", a.ev("contradiction").length >= 1 && a.ev("support").filter(e => e.element === "E1").length === 2 && a.ev("supplement").filter(e => e.element === "E1").length === 1, a.path());
  a = talk().say("正弦定理").say("その組", none);
  t("一度説明した要素は、触れなかっただけでは消えない", a.rec.elements.E1.state === "met");
  a = talk().say("別の解き方で", S({ E1: "met", E2: "met", R1: "met" }, { turn: [1, null], review: true }));
  t("正誤を判断できない別解は、誤りと告げずに要確認として残す", a.rec.reviewRequired && a.path() === "R11E" && !/合わない|誤/.test(a.text()), a.path());
  a = talk().say("全部言えたが誤りも含む", S({ E1: "met", E2: "met", R1: "met" }, { turn: [1, 0] }));
  t("要素がそろっていても、誤りが残れば達成とせずに正確性を支援する", a.path() === "R11C", a.path());
  /* 無作為に回答しても、必ず終わり、上限を超えない */
  let worst = 0, okAll = true; const pool = ["met", "partial", "missing", "incorrect"]; let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 400; i++) {
    const r = talk(); let n = 0;
    while (["ask", "choose"].includes(r.rec.phase) && n++ < 60) {
      if (r.rec.phase === "choose") { r.choose(["continue", "video", "model"][rnd(3)]); continue; }
      const type = ["answer", "answer", "answer", "unknown", "off_topic"][rnd(5)], st = type === "answer" ? { E1: pool[rnd(4)], E2: pool[rnd(4)], R1: pool[rnd(4)] } : {};
      r.say("回答", S(st, { type, turn: type === "answer" ? [1, rnd(2)] : [0, null] }));
    }
    worst = Math.max(worst, n);
    const sup = r.ev("support"), by = id => sup.filter(e => e.element === id).length;
    if (n >= 60 || ["E1", "E2", "R1"].some(id => by(id) > 2) || r.ev("rewrite_prompt").length > 1 || r.ev("supplement").length > 2) okAll = false;
  }
  t("無作為な400通りの対話が必ず終わり、各要素2回、再構成1回を超えない", okAll, worst);

  /* 設定の検査 */
  const errs = f => { const r = clone(raw); f(r.problems[0], r); return KG.checkProblemSet(KG.normalizeProblemSet(r), 110); }, has = (L, x) => L.some(e => e.message.includes(x));
  const ready = p => { p.stopSec = 38; p.clips.rule.startSec = 10; p.clips.rule.endSec = 25; p.clips.pair.startSec = 14; p.clips.pair.endSec = 25; p.clips.use.startSec = 21; p.clips.use.endSec = 25; };
  let L = errs(() => {});
  t("同梱の設定に誤りがなく、未設定の時刻と動画を知らせる", !L.some(e => e.structure) && has(L, "動画（videoSrc）が未設定") && has(L, "stopSec") && L.filter(e => e.message.includes("時刻が未設定")).length === 3 && !has(L, "支援文"), L.filter(e => !e.unset));
  t("時刻と動画を入れると、誤りがなくなる", errs((p, r) => { ready(p); r.videoSrc = "video/a.mp4"; }).length === 0);
  t("IDの重複、ない区間、ない要素への参照を見つける", has(errs(p => { p.elements[1].id = "E1"; }), "重複") && has(errs(p => { p.elements[0].clip = "x"; }), "ありません") && has(errs(p => { p.elements[2].requires = ["E9"]; }), "E9"));
  t("依存関係の循環を見つける", has(errs(p => { p.elements[0].requires = ["R1"]; }), "循環"));
  t("区間の範囲と、停止位置、動画の長さの矛盾を見つける", has(errs(p => { ready(p); p.clips.rule.endSec = 39; }), "停止位置より後") && has(errs(p => { ready(p); p.clips.rule.startSec = 30; }), "開始が終了より前") && has(errs(p => { ready(p); p.stopSec = 110; }), "動画の長さ") && has(errs(p => { ready(p); p.clips.use.endSec = null; }), "片方だけ"));
  const { problems: [one], ...head } = clone(raw);
  t("仕様書の形（1問だけの設定）も読み込める", KG.normalizeProblemSet({ ...one, videoSrc: null }).problems[0].elements.length === 3 && KG.normalizeProblemSet(one).id === "sine-01");
  t("書き出した設定を読み直しても、同じ内容になる", JSON.stringify(KG.normalizeProblemSet(KG.exportProblemSet(set))) === JSON.stringify(set));
  const D = KG.demoProblemSet(set);
  t("デモ用スライドの時刻は、元の設定に混ざらない", D.problems[0].stopSec === 38 && set.problems[0].stopSec === null && !KG.checkProblemSet(D, 110).some(e => e.structure));
  /* 別の問題でも同じ処理が動く */
  const other = KG.normalizeProblemSet({ id: "quad-01", title: "平方完成", problem: "y=x²−4x+1 の最小値を求めよ。", question: "なぜ平方完成をしたのでしょうか。", modelAnswer: "頂点がわかるから。", elements: [{ id: "K1", kind: "knowledge", goal: "頂点", clip: "c" }, { id: "W1", kind: "reasoning", goal: "頂点と最小値", requires: ["K1"], clip: "c" }], clips: { c: { label: "頂点", startSec: null, endSec: null } }, supplements: { K1: "頂点に着目します。" }, supportsPerElement: 1 }).problems[0];
  a = talk(other).say("計算しやすい", S({})).say("計算しやすい", S({})).say("計算しやすい", S({}));
  t("別の問題、別の要素数、別の支援回数でも動く", a.path() === "K11D 補K1 W11E 解説" && !KG.checkProblemSet(KG.normalizeProblemSet({ ...one, id: "x1" })).some(e => e.structure), a.path());

  /* 語句による模擬判定（発言例にない文のとき） */
  const by = async (text, target = null, before = []) => { const rec = F.start(P, F.newRecord(P)).rec; rec.target = target; before.forEach((x, i) => rec.history.push({ id: "S" + (i + 1), who: "me", text: x })); const ans = { id: "S" + (before.length + 1), text }; const r = await KG.judges.demo.judge(KG.judgeRequest(set, P, rec, ans), set); const j = KG.checkJudgement(r.judgement, P, [...rec.history.filter(m => m.who === "me"), ans]); return `${j.answerType} ${j.turn.relevance}${j.turn.accuracy ?? "-"} ${j.elements.map(e => ({ met: "○", partial: "△", missing: "－", incorrect: "×" }[e.state])).join("")}`; };
  for (const [text, target, want] of [["辺cとその対角Cがそろうと、正弦定理が使えるから", null, "answer 11 ○○○"], ["正弦定理を利用したいから", null, "answer 11 ○－△"], ["余弦定理を使うからです", null, "answer 10 ×－－"], ["分からない", null, "unknown 0- －－－"], ["180度から引くと出るから", null, "off_topic 01 －－－"], ["角Cです", "E2", "answer 11 －○－"], ["三平方の定理", null, "off_topic 0- －－－"], ["角Aです", "E2", "answer 10 －×－"], ["Cです", "E2", "answer 11 －○－"], ["辺と角の組が必要です", "E2", "answer 11 －－－"], ["辺aが求められる", "R1", "answer 11 －－－"], ["内角の和が180度だから", "E2", "off_topic 01 －－－"]]) {
    const got = await by(text, target); t(`語句によるデモ判定「${text}」`, got === want, got);
  }
  /* 8パターン。生徒の文を模擬判定に渡し、判定、検査、遷移を通しで確かめる */
  const chat = async (...says) => {
    const T = talk();
    for (const text of says) {
      const ans = { id: F.nextAnswerId(T.rec), text }, turns = [...T.rec.history.filter(m => m.who === "me"), ans];
      if (T.rec.phase === "choose") { T.choose(text); continue; }
      const j = KG.isUnknown(text) ? KG.unknownJudgement(P, ans) : (await KG.judges.demo.judge(KG.judgeRequest(set, P, T.rec, ans), set)).judgement;
      const r = F.answer(P, T.rec, ans, KG.checkJudgement(j, P, turns)); T.rec = r.rec; T.log.push(...r.events); T.last = r;
    }
    return T;
  };
  const FULL = "辺cの長さがわかっているので、その対角Cを求めることで正弦定理が使えるからです。", DIALOG = ["正弦定理を使うためです。", "辺の長さと角度です。", "向かい側にある角Cです。", "辺cと角Cの組がそろうからです。", FULL];
  a = await chat("正弦定理を使うために、長さがわかっている辺cとその向かい側の角Cの組が必要だからです。");
  t("① 初回から十分な説明：支援も自己評価もなく終了", a.path() === "" && a.rec.phase === "done" && a.rec.endReason === "first" && code(a.rec.final) === "1/1/2/2", [a.path(), a.rec.phase]);
  a = await chat(...DIALOG.slice(0, 3));
  t("② 一部不足（期待する対話の3回答目）：模範解答を出さず、R1の1回目へ", a.path() === "E21D E22D R11E" && a.rec.phase === "ask" && a.rec.elements.E1.supports === 0 && a.rec.elements.E2.supports === 2 && a.rec.elements.R1.supports === 1, a.path());
  b = await chat(...DIALOG.slice(0, 4));
  t("② 期待する対話の4回答目：R1の2回目と動画推薦", b.path() === "E21D E22D R11E R12E" && b.ev("recommend").length === 2, b.path());
  a = await chat(...DIALOG);
  t("② 期待する対話の5回答目：達成し、肯定して終了", a.rec.endReason === "supported" && a.rec.answers === 5 && a.text().startsWith("その通りです") && code(a.rec.final) === "1/1/2/2", [a.rec.endReason, a.path()]);
  a = await chat("余弦定理を使うためです。", "余弦定理だと思います。", "正弦定理を使うためです。");
  t("③ 数学的な誤り：1回目は誤りと告げず、2回目に明示し、直したら次の要素へ", a.path() === "E11C E12C E21D" && a.rec.elements.E1.state === "met" && a.rec.latest.accuracy === 1, [a.path(), code(a.rec.latest)]);
  a = await chat("正弦定理を使います。辺cの長さがわかっていて、その対角は角Cです。");
  t("④ 理由づけのみ不足：完全性2・理由づけ0で、R1だけを支援", code(a.rec.latest) === "1/1/2/0" && a.path() === "R11E", [code(a.rec.latest), a.path()]);
  a = await chat("計算しやすいから", "正弦定理を使うためです。", "向かい側にある角Cです。");
  t("⑤ 複数の要素が不足：E1、E2、R1の順に一つずつ支援", /^E11[BD] E21D R11E$/.test(a.path()), a.path());
  a = await chat("わからない", "分かりません", "わかんない");
  t("⑥ 「わかりません」を3回：書き方が違っても数え、選択肢を出す", a.path() === "E11A E12A 選択" && a.rec.phase === "choose", a.path());
  a = await chat("わからない", "分かりません", "わかんない", "continue", ...Array(12).fill("わかりません").slice(0, 3), "continue", "わかりません", "わかりません", "わかりません");
  t("⑥ 繰り返しても、同じ段階で選択肢を重ねて出さず、必ず先へ進む", new Set(a.ev("choice_shown").map(e => e.element + e.stage)).size === a.ev("choice_shown").length && a.path().includes("補E1") && a.path().includes("補E2"), a.path());
  a = await chat("余弦定理を使うためです。", "正弦定理を使うためです。", "やっぱり余弦定理を使います。");
  t("⑦ 達成した要素の再否定：E1の回数を引き継いで2回目。履歴も残る", a.path() === "E11C E21D E12C" && a.rec.elements.E1.supports === 2 && a.rec.elements.E1.past.map(x => x.to).join() === "incorrect,met,incorrect", [a.path(), a.rec.elements.E1.past]);
  a = await chat("正弦定理です。", "辺の長さと角度です。", "辺の長さと角度です。", "辺の長さと角度です。", "辺の長さと角度です。");
  t("⑧ 補完後も説明できない：E2だけを補い、R1を2回支援して、模範解答と自己評価へ", a.path() === "E21D E22D 補E2 R11E R12E 解説" && a.rec.elements.E2.supplied && a.rec.elements.E2.state !== "met" && a.rec.phase === "selfEval", [a.path(), code(a.rec.latest)]);
  a = await chat("正弦定理を使うためです。", "辺の長さと角度です。", "辺の長さと角度です。", "辺の長さと角度です。", "辺の長さと角度です。");
  t("⑧ 理由づけ1点が残れば、ヒントのない再構成を1回だけ行う", a.path() === "E21D E22D 補E2 R11E R12E 再構成" && a.text() === "では、ここまで考えたことを踏まえて、なぜ最初に角Cを求めたのか、自分の言葉でまとめて説明してみましょう。", [a.path(), a.text()]);
  for (const [text, want] of [["正弦定理を使うためです。", "1/1/1/1"], ["正弦定理を使います。辺cの長さがわかっていて、その対角は角Cです。", "1/1/2/0"], ["cがわかってるからCを出せば正弦定理が使えるから。", "1/1/2/2"], ["正弦定理を使うために、長さがわかっている辺cとその向かい側の角Cの組が必要だからです。", "1/1/2/2"]]) { a = await chat(text); t(`評価例「${text}」は ${want}`, code(a.rec.first) === want, code(a.rec.first)); }
  t("「わからない」だけの回答を、内容のある回答と区別する", ["わからない", "分かりません。", "わかんない", "全然わからないです", "わからん！", "まったく分からない…"].every(KG.isUnknown) && !["正弦定理がわからない", "わからないけど公式", "角Cがわかるから", "わかりました", ""].some(KG.isUnknown));

  /* 再視聴のあとの問い */
  a = talk().say("正弦定理を使うため").say("辺と角"); const keep = JSON.stringify([a.rec.elements, a.rec.lastQuestion, a.rec.target, a.rec.answers]); b = F.reask(P, a.rec);
  t("再視聴のあとは、直前の問いを示し直す（回数、達成、対象、元の問いは変えない）", b.rec.history.pop().text === "動画で確認したことを踏まえて、辺cとどのような位置関係にある角が必要か考えてみましょう。" && JSON.stringify([b.rec.elements, b.rec.lastQuestion, b.rec.target, b.rec.answers]) === keep);
  a.say("向かい側の角C").say("向かい合う辺と角を使う定理だから"); b = F.reask(P, a.rec);
  t("再掲用の文がない問いは、直前の問いをそのまま示す", b.rec.history.pop().text.endsWith("\n" + a.rec.lastQuestion.text) && a.rec.target === "R1");

  /* 判定に渡す内容 */
  const req = KG.judgeRequest(set, P, a.rec, { id: "S9", text: "x" });
  t("判定に、支援回数、残り回数、動画の区間を渡さない", !/supports|clip|startSec|unknownStreak|learner/.test(JSON.stringify(req)));

  /* 実視聴時間 */
  const W = new KG.WatchTimer(); let now = 0, at = 10;
  for (let i = 0; i < 20; i++) W.tick(now += 100, at += 0.1, true); const played = W.sum;
  W.tick(now += 100, at, false); for (let i = 0; i < 20; i++) W.tick(now += 100, at, false); // 一時停止
  W.tick(now += 100, at, true); for (let i = 0; i < 20; i++) W.tick(now += 100, at, true); // 読み込み待ち
  const held = W.sum; W.tick(now += 100, at += 8, true); const jumped = W.sum; // シーク
  t("実視聴時間に、一時停止、読み込み待ち、シークの幅を含めない", Math.abs(played - 1.9) < 0.11 && held === played && jumped === held, [played, held, jumped]);
};
