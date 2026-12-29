/* =====================================================================
 * flow-app.js  要素別支援の教材の進行（動画、判定、規則、表示、ログをつなぐ）
 * 次に何をするかは flow.js が決める。ここでは決まったことを画面と保存に反映する。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, rich, mmss, store, toast, emit, video, flow, flowLog: log, flowView: view } = KG;
  const EPS = 0.05;
  let S = null, set = null, busy = false, run = 0, watch = null, lastSave = 0, ready = false, localFile = null, autoGo = 0;

  /* 動画が未設定のとき、動画エリアに置く代わりのもの */
  class NoVideo extends EventTarget {
    constructor(host) { super(); this.kind = "none"; this.silent = true; this.paused = true; this.duration = 0; this.time = 0; host.innerHTML = `<div class="demo"><div class="slide plain"><h3>動画未設定</h3><p>停止点は「デモ操作」から起動できます。</p></div></div>`; setTimeout(() => this.emit("ready")); }
    emit(n) { this.dispatchEvent(new Event(n)); } on(n, f) { this.addEventListener(n, f); return this; }
    play() {} pause() {} seek() {} destroy() {}
  }

  const judge = () => (KG.flowApi() ? KG.judges.api : KG.judges.demo);
  const fresh = () => ({ lesson: set.id, rev: KG.hash(KG.exportProblemSet(set)), kind: "flow", session: log.newSession(), active: null, pts: {}, replay: null, pending: null, skipped: [], frontier: 0, time: 0, draft: "", complete: false, stopped: false, plays: 0 });
  const rec = id => (S.pts[id] ||= flow.newRecord(P(id)));
  const P = id => set.problems.find(p => p.id === id);
  const active = () => (S.active ? P(S.active) : null);
  const ended = id => rec(id).phase === "done", waiting = () => (S.active && !ended(S.active) ? active() : null);
  const save = () => { if (!S) return; if (ready && !S.replay) S.time = video.time; S.draft = view.draft; if (watch && S.replay) S.replay.watchedSec = watch.sum; store.set("state." + set.id, S); };
  const hasVideo = () => video.info.kind !== "none";
  const stopOf = p => (p.stopSec === null || !hasVideo() ? Infinity : p.stopSec);
  const gate = () => set.problems.find(p => !ended(p.id) && stopOf(p) < Infinity);
  const limit = () => (gate() ? stopOf(gate()) : video.duration);
  const next = () => set.problems.find(p => !ended(p.id));

  const clipProblem = id => {
    const c = active()?.clips[id];
    if (!c || c.startSec === null || c.endSec === null || !hasVideo()) return "動画が未設定のため、再視聴できません。";
    if (S.broken) return "動画を読み込めないため、再視聴できません。";
    return "";
  };
  const render = (stick = true) => {
    const p = active(), r = p && rec(p.id), target = p?.elements.find(e => e.id === r.target);
    view.render({
      active: p, no: set.problems.indexOf(p) + 1, count: set.problems.length, phase: r?.phase, history: r?.history || [], speaker: judge().speaker, stick,
      busy, failed: !!S.pending && !busy, pendingText: S.pending?.text || "", replaying: !!S.replay, skipped: S.skipped, cardId: r?.lastQuestion?.id, clipProblem, choiceClip: target?.clip, paused: video.paused,
      goLabel: hasVideo() ? "続きを見る" : next() ? "次の問いへ" : "学習を終える", idleText: S.complete ? "学習は完了しています。動画は自由に見直せます。" : gate() || !hasVideo() ? "動画を視聴しましょう。途中で考える問題が表示されます。" : "動画の続きを視聴しましょう。"
    });
    KG.demoView?.render(state());
  };
  const paint = () => {
    video.paint();
    const n = set.problems.length, ok = set.problems.filter(p => ended(p.id)).length, pct = S.complete ? 100 : hasVideo() ? Math.min(99, Math.round(100 * S.frontier / video.duration)) : Math.round(99 * ok / n);
    $("p-text").textContent = `${hasVideo() ? `動画 ${pct}%　` : ""}問い ${ok}/${n}`;
    $("p-bar").firstElementChild.style.width = pct + "%"; $("p-bar").setAttribute("aria-valuenow", pct);
  };
  const state = () => ({ set, S, rec: S.active ? rec(S.active) : null, problem: active(), busy });

  /* 規則が返した結果を、記録とログに残す。発言やできごとは、問題と発言のIDで二重保存を防ぐ */
  const commit = (pid, r, extra = {}) => {
    const old = S.pts[pid]?.history.length || 0, before = new Set((S.pts[pid]?.history || []).map(x => x.id));
    S.pts[pid] = r.rec;
    const at = answerId => ({ point: pid, ...(answerId ? { answerId } : {}) }), J = r.events.find(e => e.type === "judged"), question = extra.question;
    r.rec.history.slice(old).filter(x => !before.has(x.id)).forEach(x => log.add("turn", { ...at(), turnId: x.id, who: x.who, kind: x.kind || "answer", text: x.text, ...(x.model ? { model: x.model } : {}), ...(x.who === "me" ? { replyTo: x.replyTo, question } : { source: x.id === extra.phrased ? extra.source : "template" }) }, `${pid}:turn:${x.id}`));
    r.events.forEach((e, i) => { const { type, ...d } = e; log.add(type, { ...at(J?.answerId), ...d, ...(type === "judged" ? { model: extra.model, sec: extra.sec } : {}) }, `${pid}:${J ? J.answerId : "op" + (S.ops = (S.ops || 0) + (i ? 0 : 1))}:${type}:${d.element || i}`); });
  };

  /* ---------- 問いを出す、回答を判定する ---------- */
  const ask = p => {
    if (S.active === p.id && rec(p.id).phase !== "idle") return;
    S.active = p.id; clearTimeout(autoGo);
    commit(p.id, flow.start(p, rec(p.id)));
    S.askedAt = Date.now();
    video.exitFull(); save(); render(); view.focusInput();
  };
  const send = async () => {
    const p = waiting(), mine = run, a = S.pending;
    if (!p || !a || busy) return;
    busy = true; save(); render();
    const R = rec(p.id), turns = [...R.history.filter(m => m.who === "me").map(m => ({ id: m.id, text: m.text })), { id: a.id, text: a.text }], question = R.lastQuestion.text;
    let out, info = { model: a.unknown === "typed" ? "unknown-text" : "button", question, sec: a.sec };
    try {
      let j = a.unknown ? KG.unknownJudgement(p, a) : null;
      if (!j) { const r = await judge().judge(KG.judgeRequest(set, p, R, a), set); j = r?.judgement; info.model = String(r?.model || "unknown").slice(0, 80); }
      out = flow.answer(p, R, a, KG.checkJudgement(j, p, turns));
    } catch (e) {
      if (mine !== run) return;
      console.warn(e); busy = false; a.tries = (a.tries || 0) + 1;
      log.add("judge_error", { point: p.id, answerId: a.id, text: a.text, tries: a.tries, message: String(e.message).slice(0, 200) });
      save(); return render();
    }
    if (mine !== run) return;
    /* 支援文だけを生成AIに書かせる設定。失敗したら定型文のまま */
    if (out.phrase && out.message && KG.flowApi() && KG.config.flow.responder === "api") {
      try {
        const r = await KG.judges.api.phrase({ kind: out.phrase.success ? "success" : "support", ...out.phrase, problem: { question: p.question, goal: out.phrase.goal }, answer: a.text });
        out.rec = flow.rephrase(out.rec, out.message.id, KG.checkPhrase(r, out.phrase.success ? "success" : "support")); info.source = "api";
      } catch (e) { console.warn(e); info.source = "fallback"; }
      if (mine !== run) return;
      info.phrased = out.message.id;
    }
    busy = false; S.pending = null;
    if (!a.unknown) log.setMeta({ model: info.model });
    const before = R.history.filter(m => m.recommend).pop()?.recommend.id;
    if (before && R.lastQuestion.id === R.history.filter(m => m.recommend).pop().id && !S.chose?.[before]) choice(before, "answered", p.id);
    commit(p.id, out, info);
    S.askedAt = Date.now();
    save(); render(); paint();
    if (out.rec.phase === "done") resumeSoon(); else view.focusInput();
  };
  const submit = (text, unknown = false) => {
    const p = waiting();
    if (!p || busy || S.pending || S.replay || rec(p.id).phase !== "ask" || !text.trim()) return;
    S.pending = { id: flow.nextAnswerId(rec(p.id)), text, unknown: unknown ? "button" : KG.isUnknown(text) ? "typed" : false, sec: Math.round((Date.now() - (S.askedAt || Date.now())) / 100) / 10 };
    if (!unknown) view.draft = "";
    return send();
  };
  const choice = (recId, c, pid = S.active) => { (S.chose ||= {})[recId] = c; log.add("rec_choice", { point: pid, recId, choice: c }); };
  const recOf = id => rec(S.active).history.find(m => m.recommend?.id === id).recommend;

  /* ---------- 本編の再開 ---------- */
  const go = () => {
    clearTimeout(autoGo);
    const p = active(); if (!p || !ended(p.id)) return;
    if (!hasVideo()) { const n = next(); S.active = null; if (n) return ask(n); return finish(); }
    if (S.broken) return finish();
    const t = stopOf(p);
    if (t < Infinity && Math.abs(video.time - t) > 0.1 && !gateBefore(t)) video.jump(t);
    emit("continue", { t: video.time });
    video.play();
  };
  const gateBefore = t => gate() && stopOf(gate()) < t;
  /* 返事を読む間をおいて再開する。自動再生できない環境では「続きを見る」が残る */
  const resumeSoon = (delay = set.options.resumeDelaySec) => { clearTimeout(autoGo); const mine = run; if (hasVideo() && !S.broken) autoGo = setTimeout(() => { if (mine === run && S && !$("learn").hidden && video.paused && active() && ended(S.active) && !S.stopped) go(); }, delay * 1000); };

  /* ---------- 区間の再視聴（本編の位置と停止点の判定を固定する） ---------- */
  const startReplay = (clipId, recId = "") => {
    const p = active(), c = p.clips[clipId], why = clipProblem(clipId);
    if (S.replay) return; if (why) return toast(why);
    if (!(c.endSec <= video.duration + EPS)) return toast("この区間は、読み込まれている動画の範囲にありません。");
    const playId = `${p.id}-P${++S.plays}`;
    S.replay = { playId, recId, clip: clipId, start: c.startSec, end: c.endSec, label: c.label, reason: c.focus, back: stopOf(p) < Infinity ? stopOf(p) : video.time, watchedSec: 0 };
    log.add("replay_start", { point: p.id, playId, recId, element: p.elements.find(e => e.clip === clipId)?.id, clip: clipId, startSec: c.startSec, endSec: c.endSec }, "start:" + playId);
    watch = new KG.WatchTimer();
    video.pause(); video.jump(c.startSec); video.play();
    save(); render(); paint();
    if (innerWidth < 900) video.show();
  };
  /* 完了、途中終了、読込失敗のどれでも、直前の問いを示し直して戻す。履歴、入力中の文、回数は変えない */
  const endReplay = (result, reask = true) => {
    const r = S.replay; if (!r) return;
    video.pause();
    log.add("replay_end", { point: S.active, playId: r.playId, recId: r.recId, clip: r.clip, result, watchedSec: Math.round((watch ? watch.sum : r.watchedSec) * 10) / 10, endedAtSec: Math.round(video.time * 10) / 10 }, "end:" + r.playId);
    S.replay = null; watch = null;
    if (reask && active()) { const q = flow.reask(active(), rec(S.active), result === "failed"); if (!q.ignored) commit(S.active, q); S.askedAt = Date.now(); }
    video.jump(r.back); video.exitFull();
    save(); render(); paint(); view.focusInput();
  };

  /* ---------- 動画との接続 ---------- */
  const blocked = () => (!hasVideo() ? "動画が未設定です。" : S.stopped ? "学習を再開すると視聴できます。" : !S.replay && waiting() && video.time >= stopOf(waiting()) - EPS ? "問いに回答すると、続きを視聴できます。" : "");
  const hooks = {
    blocked,
    onTick() {
      if (!S) return;
      const t = video.time;
      if (S.replay) { watch.tick(performance.now(), t, !video.paused, +$("rate").value); if (t >= S.replay.end - EPS) return endReplay("completed"); if (Date.now() - lastSave > 1000) { lastSave = Date.now(); save(); } return paint(); }
      const g = gate();
      if (g && t >= stopOf(g) - EPS / 2) {
        const at = stopOf(g);
        if (!video.paused) { video.pause(); emit("auto_stop", { t: at }); }
        S.frontier = Math.max(S.frontier, at);
        if (Math.abs(t - at) > 0.02) video.jump(at);
        ask(g); return paint();
      }
      S.frontier = Math.max(S.frontier, t);
      paint();
    },
    canResume: () => !$("learn").hidden && !blocked(),
    clamp(t) {
      if (S.replay) return [Math.max(S.replay.start, Math.min(S.replay.end - 0.1, t)), "再視聴中は、この区間の中だけ移動できます。"];
      const g = limit(), far = set.options.allowForwardSeek ? g : Math.min(g, S.frontier);
      if (t <= far) return [Math.max(0, t), ""];
      return [far, far === g ? "この先は、問いに回答すると視聴できます。" : "まだ視聴していない部分には進めません。"];
    },
    onState() { if (watch) { watch.tick(performance.now(), video.time, !video.paused, +$("rate").value); if (video.paused) watch.cut(); } if (S && active() && ended(S.active)) render(false); },
    onSeek(to) { watch?.cut(); S.frontier = Math.max(S.frontier, to); if (!S.replay && !gate() && to >= video.duration - EPS) return finish(); save(); paint(); },
    onEnded() { if (S.replay) endReplay("completed"); else if (!gate() && !next()) finish(); },
    onReady() {
      if (hasVideo()) {
        const bad = KG.checkProblemSet(set, video.duration).filter(x => x.structure);
        if (bad.length) { bad.forEach(x => console.error(x.message)); toast("教材の停止位置か区間が、動画の長さと合っていません。先生に伝えてください。"); }
      }
      S.frontier = Math.min(S.frontier, video.duration || 0);
      const back = Math.min(S.time, limit()); if (back > 0) video.jump(back);
      ready = true; // これより前に保存すると、続きの位置が0秒で上書きされる
      render(); paint();
    },
    /* 動画を読み込めない。再視聴中なら失敗として問いに戻す */
    onError() { S.broken = true; if (S.replay) endReplay("failed"); render(false); },
    onReviewEnd: () => endReplay("aborted"),
    view: () => ({ seen: S.frontier, limit: limit(), review: S.replay, idle: !S.active, chapters: set.chapters, captions: set.captions, marks: set.problems.filter(p => stopOf(p) < Infinity).map((p, i) => ({ t: stopOf(p), done: ended(p.id), current: p.id === S.active, label: `問い${i + 1}　${mmss(stopOf(p))}　${ended(p.id) ? "回答済み" : "未回答"}` })) })
  };

  /* ---------- 終了、保存、再開 ---------- */
  const finish = () => {
    clearTimeout(autoGo); video.pause();
    if (!S.complete) { S.complete = true; store.set("done", { ...store.get("done", {}), [set.id]: true }); log.add("lesson_complete", {}, "lesson_complete"); log.setMeta({ endedAt: KG.stamp() }); }
    S.active = null; save(); KG.app.show("done");
  };
  /* 授業終了。いつでも優先し、途中の問題は未完了として保存する */
  const stopClass = async () => {
    if (!S || S.complete || !await KG.ask("ここまでの内容を保存して、学習を終えますか。途中の問いは、未完了として残ります。", "終える")) return;
    if (S.replay) endReplay("aborted", false);
    run++; busy = false; clearTimeout(autoGo); video.stop();
    for (const p of set.problems) if (S.pts[p.id]) commit(p.id, flow.stop(rec(p.id)));
    S.stopped = true; log.add("class_end"); log.setMeta({ endedAt: KG.stamp() });
    save(); KG.app.show("done");
  };
  const reopen = () => {
    for (const p of set.problems) if (S.pts[p.id]) commit(p.id, flow.reopen(rec(p.id)));
    S.stopped = false; log.add("class_reopen"); log.setMeta({ endedAt: "" }); S.askedAt = Date.now(); save(); KG.app.show("learn");
  };

  const handlers = {
    submit, unknown: () => submit("わかりません", true), retry: () => { if (S.pending && !busy) send(); }, stop: stopClass, go, draft: save,
    watch(id) { const r = recOf(id); choice(id, "watch"); startReplay(r.clip, id); },
    skip(id) { choice(id, "skip"); S.skipped.push(id); save(); render(false); view.focusInput(); },
    choose(v) {
      const p = waiting(); if (!p || busy) return;
      const r = flow.choose(p, rec(p.id), v); if (r.ignored) return;
      commit(p.id, r); S.askedAt = Date.now(); save(); render(); paint();
      if (r.replay) startReplay(r.replay); else view.focusInput();
    },
    selfEval(v) { const p = active(), r = flow.selfEval(rec(p.id), v); if (r.ignored) return; commit(p.id, r); save(); render(); paint(); resumeSoon(0); }
  };

  const mount = () => {
    S.broken = false; ready = false;
    if (localFile && KG.demo) return video.useUrl(localFile.url);
    if (set.videoSrc) return video.useUrl(set.videoSrc);
    if (set.video.demoDeck) return video.useDemo(set.video.demoDeck);
    video.usePlayer(new NoVideo($("host")));
  };
  /* デモで使う映像: "deck" 同梱のスライド / "none" 動画未設定のまま / "own" 設定した動画 */
  const forDemo = raw => { const want = KG.demo ? store.get("flow.video", "deck") : "deck"; return want === "deck" && !raw.videoSrc && !localFile ? KG.demoProblemSet(raw) || raw : raw; };

  const videoLabel = () => (localFile && KG.demo ? "手元の動画" : set.videoSrc ? "設定した動画" : set.video.demoDeck ? "デモ用スライド" : "動画未設定");

  KG.flowApp = {
    hooks, get open() { return !!S; }, get point() { return S?.active || ""; }, render, paint, save, stopClass, state,
    /* raw: KG.normalizeProblemSet を通した設定 */
    start(raw) {
      set = KG.flowApi() ? raw : forDemo(raw); KG.lesson = set; run++; busy = false; watch = null; autoGo = 0;
      const old = store.get("state." + set.id), rev = KG.hash(KG.exportProblemSet(set));
      const usable = old?.kind === "flow" && old.rev === rev; // 設定が変わっていたら最初から
      S = null; S = usable ? { ...fresh(), ...old } : fresh();
      log.begin(S.session, set, { judge: judge().name, video: videoLabel() });
      if (S.replay) { const r = S.replay; log.add("replay_end", { point: S.active, playId: r.playId, recId: r.recId, clip: r.clip, result: "interrupted", watchedSec: Math.round(r.watchedSec * 10) / 10 }, "end:" + r.playId); S.time = r.back; S.replay = null; }
      view.bind(handlers, judge().notice); view.draft = S.draft || "";
      video.setHooks(hooks); mount(); save();
    },
    close() { if (!S) return; clearTimeout(autoGo); if (S.replay) endReplay("interrupted", false); video.stop(); save(); run++; busy = false; video.close(); S = null; log.close(); $("dontknow").hidden = true; $("composer").classList.remove("idle", "fold"); KG.demoView?.render(null); },
    restart() { run++; busy = false; clearTimeout(autoGo); watch = null; video.pause(); S = fresh(); view.draft = ""; log.begin(S.session, set, { judge: judge().name, video: videoLabel() }); video.jump(0); save(); render(); paint(); },
    /* デモ操作から使う */
    trigger() { const p = next(); if (!p) return toast("すべての問いが終わっています。「最初から」で、もう一度試せます。"); if (S.replay) endReplay("aborted"); if (stopOf(p) < Infinity) { video.pause(); video.jump(stopOf(p)); } else ask(p); if (S.active !== p.id) ask(p); },
    failReplay() { if (!S.replay) return toast("再視聴を始めてから押してください。"); endReplay("failed"); },
    useLocal(f) { localFile = f; },
    get localFile() { return localFile; },
    renderDone() {
      $("done").innerHTML = `<div class="page"><h2>${S.stopped ? "ここまでの学習を保存しました" : "学習が完了しました"}</h2><p class="lead">${S.stopped ? "続きは、この端末で再開できます。" : `「${esc(set.title)}」を最後まで学習しました。自分の説明を振り返りましょう。`}</p>
        ${set.problems.filter(p => S.pts[p.id]?.answers).map(p => { const r = rec(p.id), shown = r.history.find(m => m.model); return `<section class="recap"><h3>${rich(p.question)}</h3><div class="${shown ? "two" : ""}"><div><h4>あなたの説明</h4>${r.history.filter(m => m.who === "me").map(m => `<p>${esc(m.text)}</p>`).join("")}</div>${shown ? `<div><h4>説明の例</h4><p>${rich(shown.model)}</p></div>` : ""}</div></section>`; }).join("")}
        <div class="acts start">${S.stopped ? `<button class="solid" data-flow="reopen">続きから再開する</button>` : `<button class="solid" data-act="learn">動画を見直す</button>`}<a class="line" href="#">目次に戻る</a><button class="line" data-flow="next">次の人が使う</button></div><p class="note">端末をほかの人と共有しているときは、「次の人が使う」を押すと、対話の内容が画面から消えます。</p></div>`;
    }
  };
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-flow]"); if (!b) return;
    if (b.dataset.flow === "stop") { $("menu").hidden = true; return stopClass(); }
    if (b.dataset.flow === "reopen") return reopen();
    if (b.dataset.flow === "next" && await KG.ask("新しい匿名IDで、最初から始めますか。前の人の対話は画面から消えます（ログには残ります）。", "始める")) { KG.log.setLearner(""); KG.app.newLearner(); }
  });
}
