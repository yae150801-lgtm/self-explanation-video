/* =====================================================================
 * demo-view.js  デモ操作（?demo=1 のときだけ、動画の下に出す研究者用の欄）
 * 実動画や生成AIがなくても、停止点を起動し、判定を選んで、すべての分岐を試せる。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, store, toast } = KG;
  const ST = { met: "達成", partial: "一部", missing: "未達", incorrect: "誤り" }, PH = { idle: "開始前", ask: "回答待ち", choose: "学習方法の選択", selfEval: "自己評価", done: "終了", stopped: "授業終了" };
  let built = "", M = { mode: "auto", type: "answer", rel: "1", acc: "1", states: {} };
  const opt = (list, v) => list.map(([k, l]) => `<option value="${k}" ${String(k) === String(v) ? "selected" : ""}>${l}</option>`).join("");
  const force = () => {
    KG.judges.demo.force = M.mode === "auto" ? null : M.mode !== "manual" ? { fail: M.mode } : { type: M.type, turn: [M.type === "answer" ? +M.rel : 0, M.type === "unknown" || M.acc === "null" ? null : +M.acc], states: M.type === "answer" ? M.states : {}, review: M.acc === "null" && M.type === "answer" };
  };
  const manual = p => `<div class="manual" ${M.mode === "manual" ? "" : "hidden"}><label>回答の種類<select data-m="type">${opt([["answer", "回答"], ["unknown", "不明"], ["off_topic", "問いとずれた回答"]], M.type)}</select></label>
    <label>関連性<select data-m="rel">${opt([[1, "1"], [0, "0"]], M.rel)}</select></label><label>正確性<select data-m="acc">${opt([[1, "1"], [0, "0"], ["null", "判定なし（要確認）"]], M.acc)}</select></label>
    ${p.elements.map(e => `<label>${esc(e.id)}<select data-m="${esc(e.id)}">${opt([["missing", "触れていない"], ["met", "達成"], ["partial", "一部"], ["incorrect", "誤り"]], M.states[e.id] || "missing")}</select></label>`).join("")}</div>`;
  const status = s => {
    const r = s.rec, v = r?.latest, n = x => (x === null ? "－" : x);
    return !r ? `<p class="note">まだ問いを出していません。</p>` : `<table><thead><tr><th>要素</th><th>生徒の達成</th><th>AIの補完</th><th>支援</th></tr></thead><tbody>${s.problem.elements.map(e => { const x = r.elements[e.id]; return `<tr><td>${esc(e.id)}　${esc(e.goal)}</td><td>${ST[x.state]}</td><td>${x.supplied ? "済み" : "－"}</td><td>${x.supports}／${s.problem.supportsPerElement}回</td></tr>`; }).join("")}</tbody></table>
      <p class="note">状態：${PH[r.phase]}${r.rewriting ? "（最終再構成）" : ""}　対象：${esc(r.target || "－")}　連続不明：${r.unknownStreak}回${v ? `　元の問い（関連性・正確性・完全性・理由づけ）：${n(v.relevance)}/${n(v.accuracy)}/${v.completeness}/${v.reasoning}` : ""}${r.endReason ? `　終了理由：${KG.END_REASONS[r.endReason]}` : ""}</p>`;
  };
  const build = s => {
    const p = s.problem || s.set.problems[0], own = KG.flowApp.localFile || s.set.videoSrc;
    $("demo").innerHTML = `<details ${innerWidth >= 900 ? "open" : ""}><summary>デモ操作<span>研究者用。学習者の画面には出ません</span></summary><div class="dbody">
      <div class="drow"><label>映像<select id="d-video">${opt([["deck", "デモ用スライド"], ["none", "動画未設定のまま"], ...(own ? [["own", "設定した動画"]] : [])], own ? "own" : store.get("flow.video", "deck"))}</select></label>
        <button type="button" class="solid" data-d="trigger">停止点を起動する</button><button type="button" class="line" data-d="fail">再視聴の読込失敗を起こす</button></div>
      <div class="drow"><label>判定<select id="d-mode">${opt([["auto", "自動（発言例と語句によるデモ判定）"], ["manual", "手動で判定を決める"], ["invalid", "不正な判定を返す"], ["network", "通信に失敗する"]], M.mode)}</select></label></div>${manual(p)}
      <div><p class="note">発言例（押すと入力欄に入ります）</p><div class="examples">${(s.set.demo.problems?.[p.id]?.examples || []).map(x => `<button type="button" data-ex="${esc(x.text)}">${esc(x.text)}</button>`).join("")}</div></div>
      <div id="d-status" aria-live="off"></div>
      <div class="drow"><button type="button" class="line" data-d="restart">最初から</button><button type="button" class="line" data-act="setup">教材設定と実践前チェック</button><button type="button" class="line" data-act="logs">デモのログ</button></div></div></details>`;
  };
  KG.demoView = {
    render(s) {
      $("demo").hidden = !s || !KG.demo; if ($("demo").hidden) { built = ""; return; }
      const key = s.set.id + (s.problem?.id || "") + !!KG.flowApp.localFile;
      if (built !== key) { built = key; build(s); }
      $("d-status").innerHTML = status(s);
    }
  };
  $("demo").addEventListener("click", async e => {
    const x = e.target.closest("[data-ex]"), d = e.target.closest("[data-d]")?.dataset.d;
    if (x) { if ($("answer").disabled) return toast("先に「停止点を起動する」を押してください。"); $("answer").value = x.dataset.ex; $("answer").dispatchEvent(new Event("input")); $("answer").focus({ preventScroll: true }); }
    if (d === "trigger") KG.flowApp.trigger();
    if (d === "fail") KG.flowApp.failReplay();
    if (d === "restart" && await KG.ask("デモを最初からやり直しますか。", "最初から")) KG.flowApp.restart();
  });
  $("demo").addEventListener("change", e => {
    const m = e.target.dataset.m;
    if (e.target.id === "d-video") { if (e.target.value !== "own") { KG.flowApp.useLocal(null); store.set("flow.video", e.target.value); } KG.app.reload(); return; }
    if (e.target.id === "d-mode") { M.mode = e.target.value; $("demo").querySelector(".manual").hidden = M.mode !== "manual"; }
    if (m && ["type", "rel", "acc"].includes(m)) M[m] = e.target.value; else if (m) M.states[m] = e.target.value;
    force();
  });
}
