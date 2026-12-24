/* =====================================================================
 * research-view.js  評価結果の確認（研究者用）
 * 保存済みのログを表示するだけで、評価や学習の状態は変えない。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, log, mmss } = KG;
  let chosen = null;
  const pips = n => `<span class="pips" role="img" aria-label="${n}点（2点満点）"><i class="${n > 0 ? "on" : ""}"></i><i class="${n > 1 ? "on" : ""}"></i></span>${n}`;
  const names = (L, p, ids) => (ids.length ? ids.map(id => esc(log.labelOf(L, p, id))).join("<br>") : "なし");

  const verdict = (title, v, L, p) => {
    const list = Array.isArray(v.elements) ? [...v.elements, ...v.misconceptions, ...v.relations] : ["elements", "misconceptions", "relations"].flatMap(k => Object.entries(v[k]).map(([id, x]) => ({ id, ...x })));
    const word = { met: "充足", denied: "否定", uncertain: "判断不能", contextual: "以前の回答と合わせれば成立", withdrawn: "取り消し", resolved: "訂正済み" };
    const ev = list.filter(x => x.evidence && x.status !== "unmet");
    return `<div><h5>${title}</h5><table class="kv">
      <tr><th>正確性</th><td><b>${log.ACC[v.accuracy.value]}</b>　${esc(v.accuracy.reason)}</td></tr>
      <tr><th>関連性</th><td><b>${log.REL[v.relevance.value]}</b>　${esc(v.relevance.reason)}</td></tr>
      <tr><th>完全性</th><td><b>${v.completeness.score}点</b>　${esc(v.completeness.reason)}</td></tr>
      <tr><th>理由づけ</th><td><b>${v.justification.score}点</b>　${esc(v.justification.reason)}</td></tr>
      <tr><th>合計</th><td><b>${log.total(v)}点</b>／4点</td></tr>
      <tr><th>充足要素</th><td>${names(L, p, log.metOf(v))}</td></tr><tr><th>不足要素</th><td>${names(L, p, log.missOf(v))}</td></tr>
      <tr><th>誤概念</th><td>${names(L, p, log.errOf(v))}</td></tr>
      <tr><th>根拠の記述</th><td>${ev.length ? ev.map(x => `${esc(x.id)}（${x.id[0] === "M" && x.status === "met" ? "検出" : word[x.status] || ""}）：「${esc(x.evidence)}」`).join("<br>") : "なし"}</td></tr>
      ${v.notes?.length ? `<tr><th>累積の補足</th><td>${v.notes.map(esc).join("<br>")}</td></tr>` : ""}</table></div>`;
  };

  const pointBlock = (s, L, id) => {
    const a = s.rows.filter(r => r.type === "answer" && r.point === id), scored = a.filter(r => r.cumulative);
    const end = a[a.length - 1].support.end;
    const row = (name, get) => `<tr><th class="name">${name}</th>${scored.map(r => `<td>${get(r)}</td>`).join("")}</tr>`;
    return `<section><h3>${esc(id)}　${esc(a[0].question)}</h3><p class="note">終了理由：${end ? log.END[end] : "途中"}</p>
      ${scored.length ? `<div class="scroll"><table class="change"><thead><tr><th></th>${scored.map(r => `<th>回答${r.turn}</th>`).join("")}</tr></thead><tbody>
        <tr class="grp"><th colspan="${scored.length + 1}">累積</th></tr>
        ${row("正確性", r => log.ACC[r.cumulative.accuracy.value])}${row("関連性", r => log.REL[r.cumulative.relevance.value])}
        ${row("完全性", r => pips(r.cumulative.completeness.score))}${row("理由づけ", r => pips(r.cumulative.justification.score))}${row("合計（4点満点）", r => `<b>${log.total(r.cumulative)}</b>`)}
        <tr class="grp"><th colspan="${scored.length + 1}">その回答だけ</th></tr>
        ${row("完全性", r => pips(r.single.completeness.score))}${row("理由づけ", r => pips(r.single.justification.score))}${row("合計（4点満点）", r => `<b>${log.total(r.single)}</b>`)}
        ${row("支援段階", r => (r.support.end && r.support.kind === "complete" ? "終了" : "Level " + r.support.level))}</tbody></table></div>` : ""}
      ${a.map((r, i) => `<details class="pt" ${i === a.length - 1 ? "open" : ""}><summary><b>回答${r.turn}</b><span>${esc(r.answer)}</span></summary><div class="in">
        <p class="ans">${esc(r.answer).replace(/\n/g, "<br>")}</p><p class="note">${esc(r.at)}　回答時間 ${r.sec}秒　回答前の再視聴：${[r.reviewedBefore.recommended && "推薦", r.reviewedBefore.self && "自発"].filter(Boolean).join("・") || "なし"}</p>
        ${r.single ? `<div class="two">${verdict("その回答だけの評価", r.single, L, id)}${verdict("ここまでの累積評価", r.cumulative, L, id)}</div>` : `<p>自動評価はOFFです。</p>`}
        <table class="kv"><tr><th>選んだ支援</th><td><b>${log.KIND[r.support.kind]}（Level ${r.support.level}）</b>${r.support.key ? "　対象：" + esc(log.labelOf(L, id, r.support.key)) : ""}</td></tr>
          <tr><th>選択理由</th><td>${esc(r.support.reason)}</td></tr><tr><th>応答</th><td>${esc(r.reply)}${r.model ? "<br>説明の例：" + esc(r.model) : ""}</td></tr>
          ${r.review ? `<tr><th>推薦区間</th><td>${esc(r.review.label)}　${mmss(r.review.start)}～${mmss(r.review.end)}<br>${esc(r.review.reason)}</td></tr>` : ""}</table></div></details>`).join("")}</section>`;
  };

  const open = () => {
    const list = log.sessions().reverse(), s = list.find(x => x.meta.id === chosen) || list.find(x => x.meta.id === log.current) || list[0];
    const ids = s ? [...new Set(s.rows.filter(r => r.type === "answer").map(r => r.point))] : [];
    $("research").innerHTML = `<div class="stick"><div><h2>評価結果の確認</h2><span>研究者用</span></div><div class="acts"><button type="button" class="line" data-act="logs">学習ログ</button><button type="button" class="line" data-act="learn">学習画面に戻る</button></div></div>
      <div class="page"><p class="lead">学習者には表示しない画面です。評価は、キーワードと文の形による模擬判定です。</p>
      ${s ? `<label class="f" for="r-session"><span>セッション</span><select id="r-session">${list.map(x => `<option value="${esc(x.meta.id)}" ${x === s ? "selected" : ""}>${esc(x.meta.startedAt)}　${esc(x.meta.learner)}　${esc(x.meta.title)}${x.meta.id === log.current ? "（学習中）" : ""}</option>`).join("")}</select></label>
        <p class="note">教材 ${esc(s.meta.lesson)}（${esc(s.meta.lessonVersion)}）　評価基準 ${esc(s.meta.rubricVersion)}　条件 ${esc(s.meta.conditions.label) || "名称なし"}　評価方式 ${esc(s.meta.evaluator)}</p>
        ${ids.map(id => pointBlock(s, log.lessonOf(s.meta.lessonHash), id)).join("") || `<p class="note">このセッションには、まだ回答がありません。</p>`}` : `<p class="note">まだ記録がありません。学習画面で問いに回答すると、ここに表示されます。</p>`}</div>`;
    if (s) $("r-session").onchange = e => { chosen = e.target.value; open(); };
  };
  KG.researchView = { open: () => { chosen = null; open(); } };
}
