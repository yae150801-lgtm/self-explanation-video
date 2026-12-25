/* catalog-view.js  目次の画面 */
window.KG = window.KG || {};
{
  const { $, esc, store, catalog } = KG;
  const length = t => { const m = Math.floor(t / 60), s = Math.round(t % 60); return (m ? m + "分" : "") + (s || !m ? s + "秒" : ""); };
  const status = x => {
    const st = store.get("state." + x.id);
    if (store.get("done", {})[x.id]) return ["done", "完了"];
    return st?.frontier > 1 ? ["now", "途中" + (x.duration ? `（${Math.min(99, Math.round(100 * st.frontier / x.duration))}%）` : "")] : ["", "未視聴"];
  };
  const card = x => {
    const [c, label] = status(x), meta = [x.duration && length(x.duration), x.points && `考える問題 ${x.points}問`].filter(Boolean).join("　");
    return `<a href="#${esc(x.id)}"><span class="ti"><b>${esc(x.title)}</b>${x.description ? `<span>${esc(x.description)}</span>` : ""}<small>${meta}</small></span><span class="st ${c}">${label}</span></a>`;
  };
  let G = [];
  KG.catalogView = {
    /* at: 科目、単元、内容の番号（#M1、#M1-2、#M1-2-04）。その場所を開く */
    find: at => KG.outline(catalog).find(g => g.id === at || g.units.some(u => u.id === at || u.topics.some(t => t.id && t.id === at))),
    open(lost, at = "") {
      G = KG.outline(catalog);
      const cur = this.find(at) || G.find(g => g.id === store.get("toc.subject")) || G.find(g => g.count) || G[0], only = store.get("toc.only", false) && G.some(g => g.count);
      const units = cur ? cur.units.map(u => ({ ...u, topics: only ? u.topics.filter(t => t.items.length) : u.topics })).filter(u => u.topics.length) : [];
      $("toc").innerHTML = `<div class="tocpage">${lost ? `<p class="notice">指定された教材が見つかりませんでした。目次から選んでください。</p>` : ""}${catalog.failed ? `<p class="notice">目次を読み込めませんでした。デモ教材だけを表示しています。再読み込みしても直らない場合は、先生に伝えてください。</p>` : ""}
        ${!cur ? `<p class="watch">まだ教材がありません。</p>` : `<nav class="subjects" aria-label="科目">${G.map(g => `<a href="#${esc(g.id)}" ${g === cur ? 'aria-current="page"' : ""}>${esc(g.subject)}${g.count ? `<small>${g.count}本</small>` : ""}</a>`).join("")}</nav>
        <div class="tochead"><h2>${esc(cur.subject)}</h2>${G.some(g => g.units.some(u => u.topics.some(t => !t.items.length))) ? `<label class="check"><input type="checkbox" id="toc-only" ${only ? "checked" : ""}><span>動画がある内容だけを表示</span></label>` : ""}</div>
        ${units.map(u => `<section class="unit" id="u-${esc(u.id)}"><h3>${esc(u.unit)}</h3><ul>${u.topics.map(t => `<li id="t-${esc(t.id)}" class="${t.items.length ? "" : "plan"}">${t.title ? `<h4>${esc(t.title)}</h4>` : ""}${t.items.length ? `<div>${t.items.map(card).join("")}</div>` : "<span>準備中</span>"}</li>`).join("")}</ul></section>`).join("") || `<p class="watch">この科目の動画は準備中です。</p>`}`}</div>`;
      if (cur) store.set("toc.subject", cur.id);
      if ($("toc-only")) $("toc-only").onchange = e => { store.set("toc.only", e.target.checked); this.open(false, cur.id); $("toc-only").focus(); };
      if (at && cur && at !== cur.id) ($("u-" + at) || $("t-" + at))?.scrollIntoView({ block: "start" });
    }
  };
}
