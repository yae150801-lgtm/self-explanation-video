/* =====================================================================
 * explain-view.js  右側の自己説明・対話エリア（表示と入力だけ）
 * init({ onSubmit(文), onReview(区間), onContinue(), onDraft() })
 * render({ points, records, activeId, busy, reviewing, complete, drill })
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, rich, mmss } = KG;
  let on, m = null;
  const active = () => m.points.find(p => p.id === m.activeId);
  const waiting = () => { const p = active(); return p && !m.records[p.id].cleared; };

  const bubble = (x, last, rec, live) => `<div class="msg ${x.who}"><span class="who">${x.who === "me" ? "あなた" : esc(KG.ai.speaker)}</span><div class="txt">${x.who === "me" ? esc(x.text).replace(/\n/g, "<br>") : rich(x.text)}</div>${
    x.model ? `<div class="model"><b>説明の例</b><p>${rich(x.model)}</p></div>` : ""}${
    live && x.review && !rec.cleared ? `<div class="rcard"><p>${esc(x.review.reason)}、この場面を見直せます。</p><button class="line review" data-review='${esc(JSON.stringify(x.review))}' ${m.reviewing ? "disabled" : ""}><b>関連する動画を振り返る</b><span>${esc(x.review.label)}　${mmss(x.review.start)}～${mmss(x.review.end)}</span></button></div>` : ""}${
    live && last && rec.cleared ? `<button class="solid" data-go>${x.model ? "確認して動画の続きを見る" : "動画の続きを見る"}</button>` : ""}</div>`;

  /* 長い文でも全体が見えるよう、入力欄を中身に合わせて広げる */
  const fit = () => { const a = $("answer"); a.style.height = "auto"; a.style.height = Math.min(a.scrollHeight + 2, Math.max(96, innerHeight * 0.3)) + "px"; };

  const composer = () => {
    const w = waiting();
    fit();
    $("answer").disabled = $("sym-btn").disabled = !w;
    if (!w) { $("symbols").hidden = true; $("sym-btn").setAttribute("aria-expanded", "false"); }
    $("answer").placeholder = w ? "自分の言葉で説明してみましょう" : active() ? "この問いへの回答は完了しました" : "問いが表示されると入力できます";
    $("send").disabled = !w || m.busy || m.reviewing || !$("answer").value.trim();
    $("hint").textContent = !w ? "" : m.reviewing ? "再視聴のあとに送信できます" : "Ctrl＋Enterでも送信";
  };

  KG.explainView = {
    init(handlers) {
      on = handlers;
      $("ai-notice").textContent = KG.ai.notice;
      const submit = () => { const t = $("answer").value.trim(); if (t && !$("send").disabled) on.onSubmit(t); };
      $("composer").onsubmit = e => { e.preventDefault(); submit(); };
      $("answer").oninput = () => { composer(); on.onDraft(); };
      $("answer").onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); submit(); } };
      $("symbols").innerHTML = ["sin", "cos", "tan", "θ", "α", "β", "γ", "△", "∠", "°", "√", "²", "＝", "≠", "＋", "－", "×", "÷"].map(s => `<button type="button">${s}</button>`).join("");
      $("symbols").onmousedown = e => e.preventDefault(); // 入力欄のカーソルを保つ
      $("symbols").onclick = e => {
        const b = e.target.closest("button"), a = $("answer"); if (!b) return;
        a.focus({ preventScroll: true });
        a.setRangeText(b.textContent, a.selectionStart, a.selectionEnd, "end");
        composer(); on.onDraft();
      };
      $("sym-btn").onclick = () => { const h = $("symbols").hidden = !$("symbols").hidden; $("sym-btn").setAttribute("aria-expanded", !h); };
      $("history").onclick = e => {
        if (e.target.closest("[data-go]")) return on.onContinue();
        const b = e.target.closest("[data-review]"); if (b) on.onReview(JSON.parse(b.dataset.review));
      };
    },
    render(model) {
      m = model;
      const a = active(), box = $("history"), no = p => m.points.indexOf(p) + 1;
      const past = m.points.filter(p => p !== a && m.records[p.id].history.length).map(p =>
        `<details><summary>問い${no(p)}の対話を見る</summary><p class="pq">${rich(p.question)}</p>${m.records[p.id].history.map(x => bubble(x, false, m.records[p.id], false)).join("")}</details>`).join("");
      $("q-head").textContent = a ? `問い${no(a)}` : "自己説明";
      $("question").hidden = !a;
      $("question").innerHTML = a ? `<p>${rich(a.question)}</p>` : "";
      if (a) {
        const r = m.records[a.id];
        box.innerHTML = past + (r.history.length ? "" : `<p class="lead">正しく書こうとしなくてかまいません。今の考えを、自分の言葉で書いてみましょう。</p>`) +
          r.history.map((x, i) => bubble(x, i === r.history.length - 1, r, true)).join("") +
          (m.busy ? `<div class="msg ai"><span class="who">${esc(KG.ai.speaker)}</span><div class="txt wait">回答を読んでいます…</div></div>` : "");
      } else box.innerHTML = `<p class="watch">${m.complete ? "学習は完了しています。動画は自由に見直せます。" : !m.points.length ? "動画を視聴しましょう。" : m.points.some(p => !m.records[p.id].cleared) ? "動画を視聴しましょう。途中で考える問題が表示されます。" : "動画の続きを視聴しましょう。"}</p>${m.complete ? `<div class="acts mid">${m.drill ? `<button class="solid" data-act="practice">確認問題に取り組む</button>` : ""}<button class="line" data-act="done">学習のまとめを見る</button></div>` : ""}` + past;
      box.scrollTop = a ? box.scrollHeight : 0;
      composer();
    },
    get draft() { return $("answer").value; },
    set draft(v) { $("answer").value = v; fit(); },
    focusInput() {
      if (innerWidth < 900) $("question").scrollIntoView({ block: "start" });
      else $("answer").focus({ preventScroll: true });
    },
    focusContinue() { $("history").querySelector("[data-go]")?.focus({ preventScroll: true }); }
  };
}
