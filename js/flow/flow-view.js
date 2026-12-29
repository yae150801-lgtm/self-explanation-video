/* =====================================================================
 * flow-view.js  要素別支援の対話の表示と入力（右側のエリア。部品は explain-view.js と共通）
 * 得点、判定、残り回数、まだ見せていない模範解答は、ここでは一切受け取らない。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, rich, mmss } = KG, lines = v => rich(v);
  let on, m = null;
  const time = c => (c.startSec === null || c.endSec === null ? "動画未設定" : `${mmss(c.startSec)}～${mmss(c.endSec)}`);
  const card = x => { const r = x.recommend; return `<div class="rcard"><p>${esc(r.focus)}</p><p class="clip"><b>${esc(r.label)}</b>　${time(r)}</p>${m.clipProblem(r.clip) ? `<p class="why">${esc(m.clipProblem(r.clip))}</p>` : ""}<div class="acts start"><button type="button" class="line" data-f="watch" data-rec="${esc(r.id)}" ${m.replaying || m.busy || m.clipProblem(r.clip) ? "disabled" : ""}>該当箇所を再視聴する</button>${m.skipped.includes(r.id) ? "" : `<button type="button" class="line" data-f="skip" data-rec="${esc(r.id)}" ${m.replaying ? "disabled" : ""}>再視聴せずに回答する</button>`}</div></div>`; };
  const options = (list, f, note = () => "") => `<div class="choices">${list.map(([v, label]) => `<button type="button" class="line" data-f="${f}" data-v="${esc(v)}" ${note(v) || m.busy || m.replaying ? "disabled" : ""}>${esc(label)}${note(v) ? `<small>${esc(note(v))}</small>` : ""}</button>`).join("")}</div>`;
  const bubble = (x, live) => `<div class="msg ${x.who}"><span class="who">${x.who === "me" ? "あなた" : esc(m.speaker)}</span><div class="txt">${x.who === "me" ? esc(x.text).replace(/\n/g, "<br>") : lines(x.text)}</div>${x.model ? `<div class="model"><b>説明の例</b><p>${lines(x.model)}</p></div>` : ""}${live && x.recommend ? card(x) : ""}</div>`;

  const fit = () => { const a = $("answer"); a.style.height = "auto"; a.style.height = Math.min(a.scrollHeight + 2, Math.max(96, innerHeight * 0.3)) + "px"; };
  const composer = () => {
    const w = m.active && m.phase === "ask", hold = !w || m.busy || m.failed || m.replaying;
    fit();
    $("answer").disabled = $("sym-btn").disabled = !w;
    if (!w) { $("symbols").hidden = true; $("sym-btn").setAttribute("aria-expanded", "false"); }
    $("answer").placeholder = w ? "自分の言葉で説明してみましょう" : m.phase === "choose" ? "学習方法を選ぶと入力できます" : m.active ? "この問いへの回答は終わりました" : "問いが表示されると入力できます";
    $("composer").classList.toggle("idle", !w); $("composer").classList.toggle("fold", m.phase === "choose" || m.phase === "selfEval"); // 選ぶ場面と、狭い画面で書けない間は、入力欄をたたむ
    $("dontknow").hidden = !w; $("dontknow").disabled = hold;
    $("send").disabled = hold || !$("answer").value.trim();
    $("hint").textContent = !w ? "" : m.replaying ? "再視聴のあとに送信できます" : "Ctrl＋Enterでも送信";
  };

  KG.flowView = {
    /* on: { submit(文), unknown(), watch(推薦ID), skip(推薦ID), choose(値), selfEval(値), retry(), stop(), go(), draft() } */
    bind(handlers, notice) {
      on = handlers;
      $("ai-notice").textContent = notice;
      const submit = () => { const t = $("answer").value.trim(); if (t && !$("send").disabled) on.submit(t); };
      $("composer").onsubmit = e => { e.preventDefault(); submit(); };
      $("answer").oninput = () => { composer(); on.draft(); };
      $("answer").onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); submit(); } };
      $("dontknow").onclick = () => on.unknown();
      $("symbols").onclick = e => {
        const b = e.target.closest("button"), a = $("answer"); if (!b) return;
        a.focus({ preventScroll: true }); a.setRangeText(b.textContent, a.selectionStart, a.selectionEnd, "end"); composer(); on.draft();
      };
      $("history").onclick = e => { const b = e.target.closest("[data-f]"); if (b && !b.disabled) on[b.dataset.f](b.dataset.rec || b.dataset.v); };
    },
    render(model) {
      m = model;
      const p = m.active, box = $("history"), keep = box.scrollTop, atEnd = m.stick;
      $("q-head").textContent = p ? (m.count > 1 ? `問い${m.no}` : "考える時間") : "自己説明";
      $("question").hidden = !p;
      $("question").innerHTML = p ? `<p class="cond">${lines(p.problem)}</p>${p.shownStep ? `<p class="cond">ここまでの操作：${lines(p.shownStep)}</p>` : ""}<p>${lines(p.question)}</p>` : "";
      if (p) {
        const h = m.history, last = h.map(x => x.who).lastIndexOf("ai");
        box.innerHTML = (h.length ? "" : `<p class="lead">正しく書こうとしなくてかまいません。今の考えを、自分の言葉で書いてみましょう。</p>`) +
          h.map((x, i) => bubble(x, i === last && m.phase === "ask" && !m.pendingText)).join("") + (m.pendingText ? bubble({ who: "me", text: m.pendingText }) : "") +
          (m.busy ? `<div class="msg ai"><span class="who">${esc(m.speaker)}</span><div class="txt wait">回答を読んでいます…</div></div>` : "") +
          (m.failed ? `<div class="msg ai fail" role="alert"><div class="txt">応答を受け取れませんでした。書いた内容は残っています。</div><div class="acts start"><button type="button" class="solid" data-f="retry">もう一度送る</button><button type="button" class="line" data-f="stop">途中で保存して終える</button></div></div>` : "") +
          (m.phase === "choose" ? options(Object.entries(KG.CHOICES), "choose", v => (v === "video" ? m.clipProblem(m.choiceClip) : "")) : "") +
          (m.phase === "selfEval" ? `<div class="msg ai"><div class="txt"><b>${lines(p.selfEvalQuestion || "この操作が必要だった理由を、理解できましたか？")}</b></div></div>${options(KG.SELF_EVAL.map(v => [v, v]), "selfEval")}` : "") +
          (m.phase === "done" && m.paused ? `<div><button type="button" class="solid" data-f="go">${esc(m.goLabel)}</button></div>` : "");
      } else box.innerHTML = `<p class="watch">${esc(m.idleText)}</p>`;
      composer(); // 入力欄の高さが決まってから、対話の位置を合わせる
      const shown = m.phase === "selfEval" && box.querySelector(".model")?.closest(".msg");
      box.scrollTop = !p ? 0 : shown ? shown.offsetTop - box.offsetTop - 12 : atEnd ? box.scrollHeight : keep; // 自己評価では、説明の例を先に見せる
    },
    get draft() { return $("answer").value; }, set draft(v) { $("answer").value = v; fit(); },
    focusInput() { if (innerWidth < 900) $("question").scrollIntoView({ block: "start" }); else if (!$("answer").disabled) $("answer").focus({ preventScroll: true }); }
  };
}
