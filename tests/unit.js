/* unit.js  評価・支援・設定の自動テスト。教材や基準を変えたら、ここに例を足す */
(async () => {
  let ok = 0, ng = 0;
  const out = document.getElementById("out"); let ul;
  const group = n => { const h = document.createElement("h2"); h.textContent = n; ul = document.createElement("ul"); out.append(h, ul); };
  const t = (name, pass, got) => { pass ? ok++ : ng++; const li = document.createElement("li"); li.textContent = (pass ? "成功　" : "失敗　") + name + (pass || got === undefined ? "" : "　実際: " + JSON.stringify(got)); if (!pass) li.className = "ng"; ul.append(li); };
  const throws = f => { try { f(); return false; } catch { return true; } };
  const clone = o => JSON.parse(JSON.stringify(o));
  KG.aiProviders.fast = { speaker: "", notice: "", evaluateExplanation: async r => KG.mockEvaluate(r) };
  KG.config.ai.evaluator = "fast"; KG.config.ai.responder = "template";
  const L = KG.normalizeLesson(KG.DEFAULT_LESSON);
  const A = { correct: "正", error: "誤", undecidable: "？" }, R = { related: "関", unrelated: "無", undecidable: "？" };
  const code = v => A[v.accuracy.value] + R[v.relevance.value] + v.completeness.score + v.justification.score;
  const one = (i, answer, extra) => KG.mockEvaluate({ lesson: L, point: L.points[i], answer, previousAnswers: [], shownTexts: [], ...extra });
  /* 複数の回答を順に処理する */
  const talk = async (answers, i = 0, lesson = L) => {
    const rec = KG.dialogue.newRecord();
    for (const a of answers) {
      const r = await KG.dialogue.respond(lesson, lesson.points[i], rec, a);
      rec.history.push({ who: "me", text: a }, r.message); rec.turns.push(r.turn);
      if (r.turn.support.end) { rec.cleared = r.turn.support.end; break; }
    }
    return rec;
  };
  const met = c => c.covered.join("");

  group("回答1つの評価（正確性・関連性・完全性・理由づけ）");
  for (const [i, answer, want] of [
    [0, "正弦定理を使うため", "正関11"],
    [0, "辺cとその向かいの角をそろえるため", "正関11"],
    [0, "三角形の内角の和が180°だから", "正無00"],
    [0, "C＝180°－(45°＋75°)＝60°", "正無00"],
    [0, "正弦定理。辺cと角Cの組。", "正関20"],
    [0, "正弦定理、辺c、角C、組", "正関20"],
    [0, "正弦定理と辺cと角Cの組だから", "正関21"],
    [0, "正弦定理を使うには3つの角が必要だから", "誤関11"],
    [0, "正弦定理では辺cと隣の角を組にするから", "誤関11"],
    [0, "正弦定理を使うには三辺の長さが必要だから", "誤関11"],
    [0, "分からない", "？？00"],
    [0, "わかりません。", "？？00"],
    [0, "なんとなく", "？？00"],
    [0, "正弦定理を使うために、辺cとその対角Cの組をそろえる必要があるから", "正関22"],
    [0, L.points[0].modelAnswer, "正関22"],
    [0, "辺cと角Cがそろうと正弦定理が使えるから", "正関22"],
    [0, "ｓｉｎの定理を使うには辺ｃと向い合う角Ｃがペアで必要だから", "正関22"],
    [0, "角cが分からないと辺cとの組がそろわず、正弦定理が使えないから", "正関22"],
    [0, "辺cと角Cの組をそろえる必要がある。そうすれば正弦定理が使える。", "正関22"],
    [0, "正弦定理は使わないと思う", "？？00"],
    [0, "正弦定理を使うのに、3つの角が必要ではなく、辺cと角Cの組が必要だから", "正関22"],
    [0, "正弦定理は使わない。でも正弦定理を使うため", "？？00"],
    [0, "辺aを求めるため", "正関01"],
    [0, "余弦定理を使うため", "？？00"],
    [0, "正弦定理を使うためではなく、角の大きさを知りたいから", "？？00"],
    [0, "このままだと正弦定理が使えないから", "正関11"],
    [0, "3つの角のうち2つが分かっていて、残りの角が必要だから", "正無00"],
    [0, "辺cの隣の角ではなく、向かいの角Cとの組が必要だから", "？？00"],
    [0, "正弦定理は、使わない", "？？00"],
    [0, "cの向かいの角がわかると、正弦定理の式にあてはめられるから", "正関22"],
    [0, "c/sinCを作るため", "正関11"],
    [0, "正弦定理には向かい合う辺と角がわかっている組が1つ必要だから", "正関22"],
    [0, "正弦定理は、必要ないと思います", "？？00"],
    [1, L.points[1].modelAnswer, "正関22"],
    [1, "公式だから", "正無00"],
    [1, "比が等しいから", "正関11"],
    [1, "角Aと、辺cと角Cの組が分かっているから", "正関11"],
    [1, "辺の比が等しい式で、分からないのがaだけになるから", "正関22"],
    [1, "辺と角の大きさは比例するから", "誤関11"],
    [1, "直角三角形だから", "誤関00"]
  ]) { const g = code(one(i, answer)); t(`問い${i + 1}「${answer}」→ ${want}`, g === want, g); }
  t("長く書いても、内容がなければ加点しない", code(one(0, "ていねいに考えることが大切なので、一つ一つ順番に落ち着いて取り組んでいくことがとても重要だと考えたからです。")) === "？？00");
  t("判定の根拠に、回答中の記述が残る", one(0, "正弦定理を使うため").elements[0].evidence === "正弦定理を使うため");

  group("不足に応じた支援");
  const first = async a => (await talk([a])).turns[0];
  const e1 = await first("正弦定理を使うため"), e2 = await first("辺cとその向かいの角をそろえるため");
  t("E1だけ充足: E2を問い返す", e1.support.key === "E2" && e1.support.level === 1);
  t("E2だけ充足: E1を問い返す", e2.support.key === "E1" && e2.support.level === 1);
  t("同じ得点でも支援が異なる", code(e1.single) === code(e2.single) && e1.text !== e2.text);
  t("関連性の不足: 目的を問う", (await first("三角形の内角の和が180°だから")).support.key === "offTopic");
  t("用語の列挙: つながりを問う", (await first("正弦定理。辺cと角Cの組。")).support.key === "R1");
  const m1 = await first("正弦定理を使うには3つの角が必要だから"), m2 = await first("正弦定理では辺cと隣の角を組にするから");
  t("誤り: 再視聴を勧め、正解扱いしない", m1.support.key === "M1" && m1.review && !m1.support.end);
  t("誤概念ごとに再視聴区間が変わる", m2.support.key === "M2" && m2.review.start !== m1.review.start);
  t("分からない: 早い段階で再視聴を勧める", await first("分からない").then(x => x.support.level === 3 && x.review.reason));
  t("十分な説明: 初回で終了", (await talk(["正弦定理を使うために、辺cとその対角Cの組をそろえる必要があるから"])).cleared === "self_first");
  t("初回の問い返しに模範解答を含めない", [e1, e2, m1].every(x => !x.message && !x.text.includes(L.points[0].modelAnswer)));

  group("累積評価");
  let r = await talk(["正弦定理を使うため", "辺cとその対角Cの組"]);
  t("2回の回答でE1とE2がそろう", met(r.turns[0].cumulative) === "E1" && met(r.turns[1].cumulative) === "E1E2");
  t("要素がそろっても、関係の説明がなければ終了しない", !r.cleared && r.turns[1].cumulative.completeness.score === 2 && r.turns[1].cumulative.justification.score === 1 && r.turns[1].support.key === "R1");
  t("単独の評価は累積と別に残る", r.turns[1].single.completeness.score === 1);
  r = await talk(["正弦定理を使うため", "辺cとその対角Cの組", "その組がそろえば使えるようになるから"]);
  t("以前の自分の回答を受けた説明を認める", r.cleared === "self_supported" && r.turns[2].single.justification.score < 2, r.turns[2].cumulative);
  r = await talk(["正弦定理を使うため", "正弦定理を使うため"]);
  t("AIの問い返しの内容は加点しない", met(r.turns[1].cumulative) === "E1");
  r = await talk(["辺cとその向かいの角をそろえるため", "辺とその向かいの角の組がそろうと、どのような定理を利用できますか"]);
  t("AIの文を書き写しても加点しない", r.turns[1].single.flags.copied && r.turns[1].single.completeness.score === 0 && r.turns[1].support.key === "copied");
  r = await talk(["正弦定理を使うため", "やっぱり正弦定理は使わない"]);
  t("後から否定した要素は取り消す", met(r.turns[0].cumulative) === "E1" && met(r.turns[1].cumulative) === "" && r.turns[1].cumulative.elements.E1.status === "withdrawn");
  r = await talk(["正弦定理を使うため", "さっきの説明は間違いで、辺cと角Cの組をそろえるため"]);
  t("訂正した回答の内容を引き継がない", met(r.turns[1].cumulative) === "E2");
  r = await talk(["正弦定理を使うには3つの角が必要だから", "正弦定理を使うために辺cと角Cの組が必要だから"]);
  t("誤りを訂正すれば終了できる", r.turns[0].cumulative.accuracy.value === "error" && r.cleared === "self_supported" && r.turns[1].cumulative.misconceptions.M1.status === "resolved");
  r = await talk(["正弦定理を使うには3つの角が必要だから", "辺cと角Cの組がそろうと正弦定理が使えて、3つの角が必要だから"]);
  t("誤りが残っていれば、得点が高くても終了しない", !r.cleared && r.turns[1].cumulative.total === 4, r.turns[1].cumulative.accuracy);

  group("支援段階と終了条件");
  r = await talk(["正弦定理を使うため", "正弦定理を使うため", "正弦定理を使うため"]);
  t("同じ不足が続くと段階が上がる（1→2→4）", r.turns.map(x => x.support.level).join() === "1,2,4", r.turns.map(x => x.support.level));
  t("最大3回で模範的な説明を示して終了する", r.cleared === "model_shown" && r.history[5].model === L.points[0].modelAnswer);
  const with20 = clone(L); with20.support.maxTurns = 20;
  for (const a of ["正弦定理を使うため", "分からない", "公式", "3つの角がないと正弦定理が使えないから"]) {
    r = await talk(Array(20).fill(a), 0, with20);
    const texts = r.turns.map(x => x.text);
    t(`「${a}」を続けても、同じ文を繰り返さず必ず終わる（${texts.length}回）`, new Set(texts).size === texts.length && r.cleared === "model_shown", texts);
  }
  r = await talk(["正弦定理を使うため", "正弦定理を使うため", "正弦定理を使うため"], 0, with20);
  t("Level 3で該当区間の再視聴を勧める", r.turns[2].support.level === 3 && r.turns[2].review.start === 14);
  const own = clone(L); own.points[0].maxTurns = 1;
  t("発問ごとの最大回数が優先される", (await talk(["うーん"], 0, own)).cleared === "model_shown");
  const loose = clone(L); loose.support.end.justification = 1;
  t("終了条件を変更できる", (await talk(["正弦定理を使うため", "辺cとその対角Cの組"], 0, loose)).cleared === "self_supported");
  const partial = clone(L); partial.rubric.completeness.fullCount = 1;
  t("評価基準を変更できる", KG.mockEvaluate({ lesson: partial, point: partial.points[0], answer: "正弦定理を使うため" }).completeness.score === 2);

  group("実験条件の切り替え");
  const cond = o => { const x = clone(L); Object.assign(x.conditions, o); return x; };
  r = await talk(["なんとなく"], 0, cond({ evaluation: false }));
  t("自動評価OFF: 評価せずに進める", r.cleared === "no_evaluation" && r.turns[0].single === null);
  const g = cond({ adaptive: false });
  t("適応的な問い返しOFF: 内容によらず同じ文", (await talk(["正弦定理を使うため"], 0, g)).turns[0].text === (await talk(["3つの角が必要"], 0, g)).turns[0].text);
  r = await talk(["正弦定理を使うため", "正弦定理を使うため"], 0, cond({ hints: false }));
  t("ヒントOFF: Level 2を出さない", r.turns.every(x => x.support.level !== 2), r.turns.map(x => x.support.level));
  r = await talk(["分からない", "3つの角が必要だから"], 0, cond({ review: false }));
  t("再視聴支援OFF: 再視聴を勧めない", r.turns.every(x => !x.review && x.support.level !== 3));
  r = await talk(["あ", "い", "う"], 0, cond({ model: false }));
  t("模範解答OFF: 示さずに進める", r.cleared === "max_turns" && !r.history.some(m => m.model));

  group("教材設定");
  t("書き出して読み込んでも変わらない", JSON.stringify(KG.normalizeLesson(clone(L))) === JSON.stringify(L));
  t("形式の違うJSONを受け付けない", throws(() => KG.normalizeLesson({ a: 1 })) && throws(() => KG.normalizeLesson({ ...clone(L), schema: 3 })));
  const v1 = KG.normalizeLesson(KG.V1_LESSON);
  t("Ver.1のデモ教材を変換できる", v1.schema === 2 && v1.points[0].expectations.length === 2 && v1.points[0].misconceptions.length === 3 && v1.points[0].time === 38);
  const c1 = clone(KG.V1_LESSON); c1.points[0].question = "別の発問"; c1.points[0].time = 20;
  const u = KG.normalizeLesson(c1).points[0];
  t("Ver.1で編集した発問も変換できる", u.question === "別の発問" && u.time === 20 && u.expectations.map(e => e.id + e.label).join().startsWith("E1正弦定理") && u.expectations[1].ask.includes("組ができますか") && u.offTopic.ask !== "" && u.relations[0].from === "E2", u);
  const src = v => KG.normalizeLesson({ ...clone(L), video: { src: v } }).video.src;
  t("動画の場所は相対パスとhttpsだけ", src("video/a.mp4") === "video/a.mp4" && src("https://example.com/a.mp4") !== "" && src("javascript:alert(1)") === "" && src("//example.com/a.mp4") === "");
  t("時間の読み書き", KG.parseTime("01:05") === 65 && KG.parseTime("1:75") === null && KG.timeText(65.5) === "01:05.5");
  const v2 = KG.normalizeLesson({ ...clone(KG.DEFAULT_LESSON), unit: undefined, subject: "数学Ⅰ　図形と計量" });
  t("Ver.2の教材の科目と単元を分ける", v2.subject === "数学Ⅰ" && v2.unit === "図形と計量");
  /* 目次 */
  const cat = KG.normalizeCatalog({ hidden: ["M1-1-01"], extra: [{ id: "own-1", subject: "数学Ⅰ", unit: "数と式", title: "中学校の復習" }, { id: "own-2", subject: "探究", unit: "課題", title: "調べる" }], items: [{ id: "a", topic: "M1-2-04", title: "1" }, { id: "b", topic: "MC-3-03", title: "2", listed: false }, { id: "c", topic: "M1-2-04", title: "3" }, { id: "d", subject: "数学Ⅰ", unit: "図形と計量", title: "4" }, { id: "e", topic: "own-2", title: "5" }, { id: "../x", title: "6" }, { id: "a", title: "7" }] });
  const all = g => g.flatMap(x => x.units.flatMap(u => u.topics)), ids = g => all(g).filter(x => x.items.length).map(x => (x.id || "-") + ":" + x.items.map(y => y.id).join("")).join(" "), O = KG.outline(cat);
  t("科目と単元が、学習指導要領の名前と順番どおり", KG.CURRICULUM.subjects.map(g => g.subject + ":" + g.units.map(u => u.unit).join("、")).join(" / ") === "数学Ⅰ:数と式、図形と計量、二次関数、データの分析、課題学習 / 数学Ⅱ:いろいろな式、図形と方程式、指数関数・対数関数、三角関数、微分・積分の考え、課題学習 / 数学Ⅲ:極限、微分法、積分法、課題学習 / 数学A:図形の性質、場合の数と確率、数学と人間の活動 / 数学B:数列、統計的な推測、数学と社会生活 / 数学C:ベクトル、平面上の曲線と複素数平面、数学的な表現の工夫");
  const T = all(KG.CURRICULUM.subjects);
  t("内容の番号と名前に、重複や空欄がない", T.length === 135 && new Set(T.map(x => x.id)).size === 135 && T.every(x => /^M[123ABC]-\d-\d\d$/.test(x.id) && x.title && x.ref) && KG.CURRICULUM.subjects.every(g => g.units.every(u => new Set(u.topics.map(x => x.title)).size === u.topics.length)));
  t("教材を内容ごとに置き、不正なIDと重複を除く", ids(O) === "M1-2-04:ac -:d own-2:e", ids(O));
  t("足した内容は、同じ名前の単元か新しい科目に入る", O[0].units[0].topics.some(x => x.id === "own-1") && O[O.length - 1].subject === "探究" && O.length === 7);
  t("隠した内容と、目次に載せない教材は出ない", !all(O).some(x => x.id === "M1-1-01") && !ids(O).includes(":b") && ids(KG.outline(cat, true)).includes("MC-3-03:b"));
  t("準備中の内容を、まとめて隠せる", all(KG.outline({ ...cat, planned: false })).every(x => x.items.length));
  t("内容の番号から名前を引ける", KG.topicOf("M1-2-04").title === "正弦定理" && KG.topicOf("M1-2-04").unit === "図形と計量" && KG.topicOf("own-2", cat.extra).subject === "探究" && KG.topicOf("x") === null);
  t("内容の番号がない以前の教材は、設定の識別値が変わらない", !("topic" in KG.normalizeLesson({ ...clone(KG.DEFAULT_LESSON), topic: undefined })) && !("listed" in KG.normalizeLesson(clone(KG.DEFAULT_LESSON))));
  /* 確認問題、字幕、切り替えられる機能 */
  const plainL = clone(KG.DEFAULT_LESSON); delete plainL.exercises; const P0 = KG.normalizeLesson(plainL), P1 = KG.normalizeLesson({ ...clone(plainL), exercises: KG.DEFAULT_LESSON.exercises, captions: [{ start: 1, end: 2, text: "字幕" }], options: { allowForwardSeek: true, notes: false } });
  t("使わない教材には新しい項目を書き込まず、識別値が変わらない", !("exercises" in P0) && !("captions" in P0) && JSON.stringify(P0.options) === '{"allowForwardSeek":true}');
  t("確認問題や字幕を足しても、途中の学習を続けられる", KG.progressHash(P0) === KG.hash(P0) && KG.progressHash(P1) === KG.progressHash(P0) && KG.hash(P1) !== KG.hash(P0));
  t("問いを変えると、途中の学習は最初からになる", KG.progressHash({ ...P0, points: P0.points.slice(1) }) !== KG.progressHash(P0));
  const Q = P1.exercises, J = (x, a) => KG.judgeExercise(x, a);
  t("選択問題を判定できる", J(Q[0], "0") && !J(Q[0], "1") && !J(Q[0], ""));
  t("書き方が違っても、同じ答えなら正解にする", ["4√2", "４√２", " 4 √ 2 ", "4ルート2", "4×√2", "a=4√2", "a＝4√(2)", "4\\sqrt{2}", "4・√2"].every(a => J(Q[1], a)), ["4√2", "４√２", " 4 √ 2 ", "4ルート2", "4×√2", "a=4√2", "a＝4√(2)", "4\\sqrt{2}", "4・√2"].filter(a => !J(Q[1], a)));
  t("違う答えは正解にしない", ["", "a=", "4", "√2", "2√4", "42", "-4√2", "4√2+1", "4√20"].every(a => !J(Q[1], a)));
  t("複数の正解や、負の数、角度も判定できる", J({ type: "short", accept: "-1/2、-0.5" }, "－０．５") && J({ type: "short", accept: "30°" }, "30度") && !J({ type: "short", accept: "-1/2" }, "1/2") && J({ type: "short", accept: "x=1,y=2" }, "x=1, y=2"));
  /* 別の単元 */
  const other = KG.normalizeLesson({ schema: 2, id: "quad", title: "2次関数", chapters: [], points: [{ time: 5, question: "なぜ平方完成をしたのでしょうか。", expectations: [{ label: "頂点が分かる形にする", keywords: "頂点" }, { label: "最小値を求める", keywords: "最小値、最大値" }], relations: [{ from: "E1", to: "E2" }] }] });
  t("別の単元の教材でも評価できる", (await talk(["頂点が分かると最小値が求められるから"], 0, other)).cleared === "self_first" && (await talk(["頂点"], 0, other)).turns[0].support.key === "E2");

  group("生成AIへの差し替え口");
  const p = L.points[0], good = KG.mockEvaluate({ lesson: L, point: p, answer: "正弦定理を使うため" });
  t("模擬AIの結果が、定めた形式に合う", !throws(() => KG.checkEvaluation(good, L, p)));
  t("形式の違う結果をエラーにする", throws(() => KG.checkEvaluation({ reply: "x" }, L, p)) && throws(() => KG.checkEvaluation({ ...good, justification: { score: 9 } }, L, p)));
  t("完全性は返された得点ではなく、要素の状態から数え直す", KG.checkEvaluation({ ...good, completeness: { score: 2 } }, L, p).completeness.score === 1);

  document.getElementById("sum").textContent = ng ? `${ng}件失敗（成功 ${ok}件）` : `すべて成功（${ok}件）`;
})().catch(e => { document.getElementById("sum").textContent = "テストを実行できませんでした: " + e.stack; });
