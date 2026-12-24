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
  let S, busy = false, run = 0, self = null;

  /* ---------- 状態 ---------- */
  const fresh = () => ({ lesson: KG.lesson.id, rev: KG.hash(KG.lesson), session: KG.log.newSession(), active: null, review: null, pts: {}, frontier: 0, time: 0, draft: "", complete: false });
  const rec = id => (S.pts[id] ||= dialogue.newRecord());
  const save = () => { if (video.info.kind) S.time = video.time; S.draft = panel.draft; store.set("state", S); };

  /* 自己説明プロンプトがOFFの条件では、発問を出さずに動画だけを流す */
  const points = () => (KG.lesson.conditions.selfExplanation ? KG.lesson.points : []);

  /* 動画がポイントより短い場合も、末尾で必ず発問する */
  const timeOf = p => Math.min(p.time, Math.max(0, video.duration - 0.2));
  const gate = () => points().find(p => !rec(p.id).cleared);
  const limit = () => { const g = gate(); return g ? timeOf(g) : video.duration; };
  const active = () => points().find(p => p.id === S.active);
  const waiting = () => { const p = active(); return p && !rec(p.id).cleared ? p : null; };

  const renderPanel = () => {
    points().forEach(p => rec(p.id));
    panel.render({ points: points(), records: S.pts, activeId: S.active, busy, reviewing: !!S.review, complete: S.complete });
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
    onSource: () => KG.teacher?.videoChanged(),
    onReviewEnd: () => endReview(false),
    view: () => ({
      seen: S.frontier, limit: limit(), review: S.review, idle: !S.active, chapters: KG.lesson.chapters,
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
    if (!S.complete) { S.complete = true; emit("complete", { t: video.duration }); }
    S.active = null; save(); paint(); show("done");
  }
  const renderDone = () => {
    const showModel = KG.lesson.conditions.model;
    $("done").innerHTML = `<div class="page"><h2>学習が完了しました</h2><p class="lead">「${esc(KG.lesson.title)}」の動画を最後まで視聴しました。${points().length ? showModel ? "自分の説明を、説明の例と比べて振り返りましょう。" : "自分の説明を振り返りましょう。" : ""}</p>
      ${points().map((p, i) => { const d = rec(p.id); return `<section class="recap"><h3>問い${i + 1}　${rich(p.question)}</h3>
        <div class="${showModel ? "two" : ""}"><div><h4>あなたの説明</h4>${d.turns.length ? d.turns.map(a => `<p>${esc(a.answer)}</p>`).join("") : "<p>回答はありません。</p>"}</div>${showModel ? `<div><h4>説明の例</h4><p>${rich(p.modelAnswer)}</p></div>` : ""}</div></section>`; }).join("")}
      <div class="acts start"><button class="solid" data-act="learn">動画を見直す</button><button class="line" data-act="restart">最初から学習する</button></div></div>`;
  };

  /* ---------- 画面の切り替え ---------- */
  function show(v) {
    if (v !== "learn") video.stop();
    for (const id of ["learn", "done", "teacher", "logs", "research"]) $(id).hidden = id !== v;
    if (v === "done") renderDone();
    if (v === "teacher") KG.teacher.open();
    if (v === "logs") KG.logView.open();
    if (v === "research") KG.researchView.open();
    document.body.classList.toggle("staff", ["teacher", "logs", "research"].includes(v));
    if (v === "learn") { renderPanel(); paint(); }
    scrollTo(0, 0);
  }

  /* ---------- 教材と動画の読み込み ---------- */
  const loadLesson = async () => {
    KG.baseLesson = KG.normalizeLesson(KG.DEFAULT_LESSON);
    if (KG.config.lessonUrl) {
      try {
        const r = await fetch(KG.config.lessonUrl, { cache: "no-cache" });
        if (!r.ok) throw new Error(r.status);
        KG.baseLesson = KG.normalizeLesson(await r.json());
      } catch (e) { console.error(e); toast("教材ファイルを読み込めませんでした。デモ教材を表示します。"); }
    }
    try { KG.lesson = KG.normalizeLesson(store.get("lesson") || store.v1("lesson") || KG.baseLesson); } catch { KG.lesson = KG.baseLesson; }
  };
  const loadVideo = async () => {
    const f = await KG.videoStore.get();
    if (f instanceof Blob) video.useFile(f);
    else if (KG.lesson.video.src) video.useUrl(KG.lesson.video.src);
    else video.useDemo(KG.lesson.video.demoDeck);
  };
  const reset = () => {
    run++; busy = false; self = null;
    video.pause();
    S = fresh(); panel.draft = "";
    emit("session", { id: S.session });
    video.jump(0);
    store.set("state", S);
  };
  const header = () => { $("h-subject").textContent = KG.lesson.subject; $("h-title").textContent = KG.lesson.title; };

  /* 教材設定・学習ログの画面が使う操作 */
  KG.app = {
    show,
    restart() { reset(); show("learn"); },
    async applyLesson(lesson) {
      KG.lesson = lesson;
      /* 配布教材と同じなら保存しない（配布教材の更新が届くようにするため） */
      if (JSON.stringify(lesson) === JSON.stringify(KG.baseLesson) && !store.v1("lesson")) store.del("lesson"); else store.set("lesson", lesson);
      video.close(); reset(); header(); await loadVideo();
    },
    async setVideo(file) { reset(); video.useFile(file); return KG.videoStore.set(file); },
    async clearVideo() { await KG.videoStore.del(); reset(); await loadVideo(); }
  };

  /* ---------- メニュー ---------- */
  const bindMenu = () => {
    const menu = on => { $("menu").hidden = !on; $("menu-btn").setAttribute("aria-expanded", on); };
    $("staff").hidden = !(KG.config.staffMenu || new URLSearchParams(location.search).has("staff"));
    $("menu-btn").onclick = () => menu($("menu").hidden);
    document.addEventListener("keydown", e => { if (e.key === "Escape") menu(false); });
    document.addEventListener("click", async e => {
      if (!e.target.closest(".menuwrap")) menu(false);
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (!act) return;
      menu(false);
      if (act === "restart") { if (await KG.ask("最初から学習しますか。対話の内容は画面から消えます（学習ログには残ります）。", "最初から学習する")) KG.app.restart(); }
      else show(act);
    });
  };

  /* ---------- 画面が真っ白にならないための受け皿 ---------- */
  const fatal = e => { console.error(e); $("fatal").hidden = false; };
  addEventListener("error", e => { if (e.error) fatal(e.error); });
  addEventListener("unhandledrejection", e => { if (e.reason instanceof TypeError || e.reason instanceof ReferenceError) fatal(e.reason); });
  $("fatal-reload").onclick = () => location.reload();
  $("fatal-reset").onclick = () => { for (const k of ["lesson", "state", "draft"]) store.del(k); location.reload(); };

  /* ---------- 起動：前回の続きがあれば復元 ---------- */
  (async () => {
    await loadLesson();
    const old = store.get("state"), blank = fresh();
    const usable = old && old.pts && old.lesson === blank.lesson && old.rev === blank.rev;
    S = usable ? { ...blank, ...old, review: null } : blank;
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
    $("sandbox").hidden = !KG.sandbox;
    header(); bindMenu();
    panel.init({ onSubmit: submit, onReview: startReview, onContinue: goOn, onDraft: save });
    video.init(hooks);
    panel.draft = S.draft || "";
    await loadVideo();
    show("learn");
    addEventListener("pagehide", save);
  })().catch(fatal);
}
