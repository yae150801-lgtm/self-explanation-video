/* =====================================================================
 * app.js  学習の流れ（各機能をつなぐだけ。表示・判定・記録は各フォルダが担当）
 *
 *   KG.video       動画      KG.explainView 対話の表示   KG.dialogue 対話の進め方
 *   KG.ai          判定      KG.emit(...)   できごとの通知（学習ログが受け取る）
 *
 * 状態 S は保存できる素のデータだけで構成する。
 * ===================================================================== */
{
  const { $, esc, rich, plain, mmss, store, toast, emit, video, explainView: panel, dialogue } = KG;
  const EPS = 0.05;
  let S = null, busy = false, run = 0, self = null;

  /* ---------- 状態 ---------- */
  const fresh = () => ({ lesson: KG.lesson.id, rev: KG.progressHash(KG.lesson), session: KG.log.newSession(), active: null, review: null, pts: {}, frontier: 0, time: 0, draft: "", complete: false, practice: {}, notes: [], reflection: "" });
  const rec = id => (S.pts[id] ||= dialogue.newRecord());
  const key = () => "state." + KG.lesson.id;
  const save = () => { if (!S) return; if (video.info.kind) S.time = video.time; S.draft = panel.draft; store.set(key(), S); };

  /* 自己説明プロンプトがOFFの条件では、発問を出さずに動画だけを流す */
  const points = () => (KG.lesson.conditions.selfExplanation ? KG.lesson.points : []);

  /* 確認問題の記録。問題が書き換えられていたら、その問題だけ最初から */
  const exercises = () => KG.lesson.exercises || [];
  const drill = x => { const h = KG.hash(x); if (S.practice[x.id]?.hash !== h) S.practice[x.id] = { hash: h, tries: [], end: "", askedAt: 0 }; return S.practice[x.id]; };
  const toDrill = () => exercises().some(x => !drill(x).end);

  /* 動画がポイントより短い場合も、末尾で必ず発問する */
  const timeOf = p => Math.min(p.time, Math.max(0, video.duration - 0.2));
  const gate = () => points().find(p => !rec(p.id).cleared);
  const limit = () => { const g = gate(); return g ? timeOf(g) : video.duration; };
  const active = () => points().find(p => p.id === S.active);
  const waiting = () => { const p = active(); return p && !rec(p.id).cleared ? p : null; };

  const renderPanel = () => {
    points().forEach(p => rec(p.id));
    panel.render({ points: points(), records: S.pts, activeId: S.active, busy, reviewing: !!S.review, complete: S.complete, drill: S.complete && toDrill() });
  };
  const paint = () => {
    video.paint();
    const L = points(), ok = L.filter(p => rec(p.id).cleared).length;
    const pct = S.complete ? 100 : Math.min(99, Math.round(100 * S.frontier / video.duration));
    $("p-text").textContent = `動画 ${pct}%${L.length ? `　問い ${ok}/${L.length}` : ""}`;
    $("p-bar").firstElementChild.style.width = pct + "%";
    $("p-bar").setAttribute("aria-valuenow", pct);
  };

  /* ---------- 自発的な再視聴の記録 ----------
     すでに見た場所を、勧められたのではなく自分で再生した区間 */
  const selfStart = t => { if (!S.review && !self && t < S.frontier - 1) self = { start: t, at: Date.now(), logged: false }; };
  const selfMark = t => {
    if (!self || self.logged || t < self.start + 1) return;
    self.logged = true;
    const w = waiting(); self.point = w?.id;
    if (w) { rec(w.id).reviewed.self = true; rec(w.id).reviews.self++; }
    emit("self_review_start", { t: self.start, start: self.start, point: self.point });
  };
  const selfEnd = t => {
    if (self?.logged) emit("self_review_end", { t, start: self.start, end: t, point: self.point });
    self = null;
  };

  /* ---------- 動画との接続 ---------- */
  const blocked = () => { const w = waiting(); return !S.review && w && video.time >= timeOf(w) - EPS ? "問いに回答すると、続きを視聴できます。" : ""; };
  const onTick = () => {
    const t = video.time;
    if (S.review) return t >= Math.min(S.review.end, video.duration) - EPS ? endReview(true) : paint();
    if (self) { selfMark(t); if (t >= S.frontier - 0.1) selfEnd(t); }
    const g = gate();
    if (g && t >= timeOf(g) - EPS / 2) {
      const at = timeOf(g);
      if (!video.paused) { video.pause(); emit("auto_stop", { t: at, point: g.id }); }
      S.frontier = Math.max(S.frontier, at);
      if (Math.abs(t - at) > 0.02) video.jump(at);
      if (S.active !== g.id) ask(g); else video.exitFull();
      return paint();
    }
    S.frontier = Math.max(S.frontier, t);
    /* 解決済みの問いを過ぎたら、右側を視聴中の表示に戻す */
    const a = active();
    if (a && rec(a.id).cleared && t > timeOf(a) + 0.4) { S.active = null; renderPanel(); }
    paint();
  };
  const hooks = {
    blocked, onTick,
    canResume: () => !$("learn").hidden && !blocked(),
    clamp(t) {
      if (S.review) return [Math.max(S.review.start, Math.min(S.review.end - 0.1, t)), "再視聴中は、この区間の中だけ移動できます。"];
      const g = limit(), far = KG.lesson.options.allowForwardSeek ? g : Math.min(g, S.frontier);
      if (t <= far) return [Math.max(0, t), ""];
      return [far, far === g ? "この先は、問いに回答すると視聴できます。" : "まだ視聴していない部分には進めません。"];
    },
    onState(playing) { if (playing) selfStart(video.time); else selfEnd(video.time); },
    onSeek(to, from) {
      selfEnd(from);
      if (!video.paused) selfStart(to);
      S.frontier = Math.max(S.frontier, to);
      if (!S.review && !gate() && to >= video.duration - EPS) finish();
      save(); paint();
    },
    onEnded() { if (!S.review && !gate()) finish(); },
    onReady() {
      const w = active();
      S.frontier = Math.min(S.frontier, video.duration);
      const back = Math.min(S.time, w ? timeOf(w) : limit());
      if (back > 0) video.jump(back);
      paint();
    },
    onReviewEnd: () => endReview(false),
    view: () => ({
      seen: S.frontier, limit: limit(), review: S.review, idle: !S.active, chapters: KG.lesson.chapters, captions: KG.lesson.captions,
      marks: points().map((p, i) => {
        const done = !!rec(p.id).cleared, t = timeOf(p);
        return { t, done, current: p.id === S.active, label: `問い${i + 1}　${mmss(t)}　${done ? "回答済み" : "未回答"}` };
      })
    })
  };

  /* ---------- 自己説明 ---------- */
  function ask(p) {
    S.active = p.id;
    const d = rec(p.id);
    if (!d.startedAt) { d.startedAt = Date.now(); emit("question", { t: timeOf(p), point: p.id, question: plain(p.question) }); }
    d.askedAt = Date.now();
    video.exitFull();
    if (KG.notesView.isOpen) KG.notesView.toggle(false);
    save(); renderPanel(); panel.focusInput();
  }
  const say = (d, m) => { d.history.push(m); save(); renderPanel(); };

  const submit = async text => {
    const p = waiting(), mine = run;
    if (!p || busy || S.review) return;
    const d = rec(p.id), sec = (Date.now() - d.askedAt) / 1000, askedAt = KG.stamp(new Date(d.askedAt));
    busy = true;
    S.pending = { point: p.id, text };
    panel.draft = "";
    say(d, { who: "me", text });
    let r;
    try { r = await dialogue.respond(KG.lesson, p, { ...d, history: d.history.slice(0, -1) }, text); }
    catch (e) {
      console.error(e);
      if (mine !== run) return;
      busy = false; S.pending = null;
      d.history.pop();
      if (!panel.draft) panel.draft = text;
      save(); renderPanel();
      emit("ai_error", { t: timeOf(p), point: p.id, answer: text });
      return toast("応答を受け取れませんでした。もう一度送信してください。");
    }
    if (mine !== run) return; // 待っている間に最初からやり直した
    busy = false; S.pending = null;
    const T = r.turn;
    d.turns.push(T); d.cleared = T.support.end || false;
    emit("answer", {
      t: timeOf(p), point: p.id, question: plain(p.question), turn: d.turns.length, askedAt, sec, answer: text, reply: plain(T.text), model: plain(r.message.model),
      support: { kind: T.support.kind, level: T.support.level, key: T.support.key, reason: T.support.reason, end: T.support.end },
      review: T.review, reviewedBefore: d.reviewed, single: T.single, cumulative: T.cumulative
    });
    if (r.message.model) emit("model_shown", { t: timeOf(p), point: p.id });
    d.reviewed = { recommended: false, self: false }; d.askedAt = Date.now();
    say(d, r.message);
    paint();
    if (d.cleared) panel.focusContinue();
  };

  const goOn = () => {
    const a = active();
    if (!a) return;
    const t = timeOf(a);
    if (Math.abs(video.time - t) > 0.1) video.jump(t);
    emit("continue", { t, point: a.id });
    if (!gate() && t >= video.duration - 0.25) return finish();
    video.play();
  };

  /* ---------- 再視聴 ---------- */
  const startReview = r => {
    const a = active();
    if (!a || S.review) return;
    const end = Math.min(r.end, video.duration);
    if (!(end - 0.2 > r.start)) return toast("この区間は、読み込まれている動画の範囲にありません。");
    selfEnd(video.time); video.pause();
    S.review = { start: r.start, end, label: r.label, reason: r.reason, key: r.key, from: video.time, back: timeOf(a) };
    const d = rec(a.id); d.reviewed.recommended = true; d.reviews.recommended++;
    emit("review_start", { t: r.start, point: a.id, key: r.key, start: r.start, planned: end, from: video.time });
    video.jump(r.start);
    video.play();
    save(); renderPanel(); paint();
    if (innerWidth < 900) video.show();
  };
  function endReview(full) {
    const r = S.review, a = active();
    if (!r) return;
    video.pause();
    emit("review_end", { t: video.time, point: a?.id, key: r.key, start: r.start, end: video.time, planned: r.end, from: r.from, back: r.back, full });
    S.review = null;
    video.jump(r.back);
    if (a && !rec(a.id).cleared) {
      rec(a.id).askedAt = Date.now();
      say(rec(a.id), dialogue.afterReview(full));
      panel.focusInput();
    } else renderPanel();
    video.exitFull();
    save(); paint();
  }

  /* ---------- 完了 ---------- */
  function finish() {
    video.pause();
    if (!S.complete) { S.complete = true; emit("complete", { t: video.duration }); store.set("done", { ...store.get("done", {}), [KG.lesson.id]: true }); }
    S.active = null; save(); paint(); show(toDrill() ? "practice" : "done");
  }

  /* ---------- 確認問題 ---------- */
  const practice = {
    answer(x, text) {
      const r = drill(x), ok = KG.judgeExercise(x, text), feedback = KG.lesson.options.exerciseFeedback !== false;
      if (r.end) return;
      r.tries.push({ answer: text, ok }); r.end = !feedback ? "saved" : ok ? "correct" : "";
      emit("exercise_answer", { exercise: x.id, question: plain(x.question), answer: x.type === "choice" ? plain(x.choices[+text]) : text, correct: ok, turn: r.tries.length, sec: (Date.now() - r.askedAt) / 1000 });
      r.askedAt = Date.now(); save(); KG.practiceView.update(x.id);
    },
    solution(x) { drill(x).end = "shown"; emit("exercise_solution", { exercise: x.id, question: plain(x.question) }); save(); KG.practiceView.update(x.id); }
  };
  const openPractice = () => {
    for (const x of exercises()) drill(x).askedAt = Date.now();
    KG.practiceView.open({ exercises: exercises(), records: S.practice, feedback: KG.lesson.options.exerciseFeedback !== false, title: KG.lesson.title }, practice);
  };

  /* ---------- 学習のまとめ ---------- */
  const FEEL = KG.log.FEEL;
  const reflect = v => { S.reflection = v; emit("reflection", { value: v }); save(); $("done").querySelectorAll("[data-feel]").forEach(b => b.setAttribute("aria-pressed", b.dataset.feel === v)); $("feel-print").textContent = FEEL[v]; };
  const renderDone = () => {
    const next = KG.catalog.next(KG.lesson.id);
    const showModel = KG.lesson.conditions.model;
    $("done").innerHTML = `<div class="page"><div class="paper"><span><b>${esc(KG.lesson.title)}</b>　学習のまとめ　${KG.stamp().slice(0, 10)}</span><span>　　年　　組　　番　名前　　　　　　　　　　</span></div><h2>学習が完了しました</h2><p class="lead">「${esc(KG.lesson.title)}」の動画を最後まで視聴しました。${points().length ? showModel ? "自分の説明を、説明の例と比べて振り返りましょう。" : "自分の説明を振り返りましょう。" : ""}</p>
      ${points().map((p, i) => { const d = rec(p.id); return `<section class="recap"><h3>問い${i + 1}　${rich(p.question)}</h3>
        <div class="${showModel ? "two" : ""}"><div><h4>あなたの説明</h4>${d.turns.length ? d.turns.map(a => `<p>${esc(a.answer)}</p>`).join("") : "<p>回答はありません。</p>"}</div>${showModel ? `<div><h4>説明の例</h4><p>${rich(p.modelAnswer)}</p></div>` : ""}</div></section>`; }).join("")}
      ${exercises().filter(x => drill(x).end).map(x => { const r = drill(x), i = exercises().indexOf(x); return `<section class="recap"><h3>確認問題${i + 1}　${rich(x.question)}</h3>
        <div class="${r.end === "saved" ? "" : "two"}"><div><h4>あなたの答え</h4>${r.tries.map(t => `<p>${KG.practiceView.shown(x, t.answer)}${r.end !== "saved" && t.ok ? "（正解）" : ""}</p>`).join("") || "<p>回答はありません。</p>"}</div>${r.end === "saved" ? "" : `<div><h4>解き方</h4><p>${rich(x.solution)}</p></div>`}</div></section>`; }).join("")}
      ${S.notes.length ? `<section class="recap"><h3>あなたのメモ</h3><ul class="memo">${S.notes.map(n => `<li><span>${mmss(n.t)}</span><p>${esc(n.text).replace(/\n/g, "<br>")}</p></li>`).join("")}</ul></section>` : ""}
      ${KG.lesson.options.reflection === false ? "" : `<section class="recap"><h3>今日の内容を、自分の言葉で説明できそうですか</h3><div class="acts start feel" role="group" aria-label="振り返り">${Object.entries(FEEL).map(([k, l]) => `<button type="button" class="line" data-feel="${k}" aria-pressed="${S.reflection === k}">${l}</button>`).join("")}</div><p id="feel-print" class="paper">${esc(FEEL[S.reflection] || "")}</p><p class="note">「もう一度見直したい」を選ぶと、目次に印が付きます。</p></section>`}
      <div class="acts start recap">${toDrill() ? `<button class="solid" data-act="practice">確認問題に取り組む</button>` : ""}${next ? `<a class="${toDrill() ? "line" : "solid"}" href="#${esc(next.id)}">次の教材へ：${esc(next.title)}</a>` : ""}<a class="${next || toDrill() ? "line" : "solid"}" href="#">目次に戻る</a><button class="line" data-print>印刷・PDFで保存</button><button class="line" data-act="learn">動画を見直す</button><button class="line" data-act="restart">最初から学習する</button></div></div>`;
  };

  /* ---------- 画面の切り替え ---------- */
  const STAFF = ["logs", "research"];
  function show(v) {
    if (v === "learn" && !S) v = "toc";
    if (v !== "learn") { video.stop(); save(); }
    for (const id of ["toc", "learn", "practice", "done", ...STAFF]) $(id).hidden = id !== v;
    if (v === "toc") KG.catalogView.open(lost, place);
    if (v === "practice") openPractice();
    if (v === "done") renderDone();
    if (v === "logs") KG.logView.open();
    if (v === "research") KG.researchView.open();
    const inLesson = ["learn", "practice", "done"].includes(v);
    document.body.classList.toggle("staff", STAFF.includes(v));
    $("progress").hidden = $("to-toc").hidden = $("restart").hidden = !inLesson;
    $("menuwrap").hidden = !inLesson && !staffMenu;
    $("h-subject").textContent = inLesson ? [KG.lesson.subject, KG.lesson.unit].filter(Boolean).join("　") : "";
    $("h-title").textContent = inLesson ? KG.lesson.title : KG.catalog.title;
    document.title = (inLesson ? KG.lesson.title + "｜" : "") + KG.catalog.title;
    if (v === "learn") { renderPanel(); paint(); }
    if (v !== "toc" || !place) scrollTo(0, 0);
  }

  /* ---------- 教材を開く ----------
     アドレスの # の後ろが教材ID。空なら目次、M1-2 のような番号なら目次のその場所を表示する */
  let lost = false, place = "";
  const leave = () => { if (!S) return; video.stop(); save(); run++; busy = false; self = null; video.close(); S = null; };
  const openLesson = async item => {
    leave();
    const mine = ++run;
    let L;
    try { L = await KG.catalog.lesson(item); }
    catch (e) { console.error(e); if (mine === run) { show("toc"); toast("教材を読み込めませんでした。通信の状態を確認して、もう一度選んでください。"); } return; }
    if (mine !== run) return;
    KG.lesson = L;
    const old = store.get(key()), blank = fresh();
    /* 教材が更新されていたら、最初から始める */
    const usable = old && old.pts && old.rev === blank.rev;
    S = usable ? { ...blank, ...old, review: null } : { ...blank, notes: Array.isArray(old?.notes) ? old.notes : [] }; // メモは、教材が更新されても残す
    if (S.active && !active()) S.active = null;
    /* 応答を待つ間に閉じられた回答は、入力欄に戻す */
    if (S.pending) { const h = S.pts[S.pending.point]?.history; if (h?.[h.length - 1]?.who === "me") h.pop(); S.draft = S.draft || S.pending.text; S.pending = null; }
    KG.log.begin(S.session);
    /* 再視聴の途中で閉じられた場合は、そこで終えたものとして元の問いに戻す */
    if (usable && old.review) {
      const r = old.review;
      emit("review_end", { t: S.time, point: S.active, key: r.key, start: r.start, end: S.time, planned: r.end, from: r.from, back: r.back, full: false });
      S.time = r.back;
    }
    panel.draft = S.draft || "";
    $("note-btn").hidden = L.options.notes === false; KG.notesView.clear();
    if (L.video.src) video.useUrl(L.video.src); else video.useDemo(L.video.demoDeck);
    show("learn");
  };
  const route = () => {
    let id = ""; try { id = decodeURIComponent(location.hash.slice(1)); } catch {}
    const item = KG.catalog.get(id);
    place = !item && KG.catalogView.find(id) ? id : "";
    lost = !!id && !item && !place;
    if (item) return openLesson(item);
    leave(); show("toc");
  };
  const reset = () => {
    run++; busy = false; self = null;
    video.pause();
    S = { ...fresh(), notes: S.notes }; panel.draft = "";
    emit("session", { id: S.session });
    video.jump(0);
    store.set(key(), S);
  };

  /* 学習ログの画面などが使う操作 */
  KG.app = {
    show,
    get lessonOpen() { return !!S; },
    restart() { reset(); show("learn"); },
    /* 学習者が替わったとき。画面の進み具合だけを消し、ログは残す */
    newLearner() {
      if (S) { video.stop(); run++; busy = false; self = null; video.close(); S = null; }
      store.keys("state.").forEach(store.del); store.del("done");
      if (location.hash.length > 1) location.hash = ""; else route();
    }
  };

  /* ---------- メニュー ---------- */
  const staffMenu = KG.config.staffMenu || new URLSearchParams(location.search).has("staff");
  const bindMenu = () => {
    const menu = on => { $("menu").hidden = !on; $("menu-btn").setAttribute("aria-expanded", on); };
    $("staff").hidden = !staffMenu;
    $("menu-btn").onclick = () => menu($("menu").hidden);
    document.addEventListener("keydown", e => { if (e.key === "Escape") menu(false); });
    document.addEventListener("click", async e => {
      if (!e.target.closest(".menuwrap")) menu(false);
      const feel = e.target.closest("[data-feel]"); if (feel) reflect(feel.dataset.feel);
      if (e.target.closest("[data-print]")) { emit("print"); print(); }
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (!act) return;
      menu(false);
      if (act === "restart") { if (await KG.ask("最初から学習しますか。対話と確認問題の内容は画面から消えます（メモと学習ログは残ります）。", "最初から学習する")) KG.app.restart(); }
      else show(act);
    });
  };

  /* ---------- 画面が真っ白にならないための受け皿 ---------- */
  const fatal = e => { console.error(e); $("fatal").hidden = false; };
  addEventListener("error", e => { if (e.error) fatal(e.error); });
  addEventListener("unhandledrejection", e => { if (e.reason instanceof TypeError || e.reason instanceof ReferenceError) fatal(e.reason); });
  $("fatal-reload").onclick = () => location.reload();
  $("fatal-reset").onclick = () => { store.keys("state.").forEach(store.del); location.hash = ""; location.reload(); };

  /* ---------- 起動 ---------- */
  (async () => {
    KG.lesson = KG.normalizeLesson(KG.DEFAULT_LESSON);
    $("sandbox").hidden = !KG.sandbox;
    bindMenu();
    panel.init({ onSubmit: submit, onReview: startReview, onContinue: goOn, onDraft: save });
    KG.notesView.init({
      time: () => video.time, pause: () => video.stop(), seek: t => { video.seekTo(t); if (innerWidth < 900) video.show(); }, list: () => S?.notes || [],
      add(text, t) { const n = { id: Math.max(0, ...S.notes.map(x => x.id)) + 1, t: Math.round(t * 10) / 10, text }; S.notes.push(n); S.notes.sort((a, b) => a.t - b.t || a.id - b.id); emit("note_add", { t: n.t, note: n.id, text }); save(); },
      remove(id) { const n = S.notes.find(x => x.id === id); S.notes = S.notes.filter(x => x !== n); emit("note_delete", { t: n.t, note: id, text: n.text }); save(); }
    });
    video.init(hooks);
    await KG.catalog.load();
    route();
    addEventListener("hashchange", route);
    addEventListener("pagehide", save);
  })().catch(fatal);
}
