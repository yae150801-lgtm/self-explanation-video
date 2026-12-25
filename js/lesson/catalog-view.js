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
  KG.catalogView = {
    open(lost) {
      const G = KG.groupCatalog(catalog.items);
      $("toc").innerHTML = `<div class="tocpage">${lost ? `<p class="notice">指定された教材が見つかりませんでした。目次から選んでください。</p>` : ""}${catalog.failed ? `<p class="notice">目次を読み込めませんでした。デモ教材だけを表示しています。再読み込みしても直らない場合は、先生に伝えてください。</p>` : ""}
        ${G.map(g => `<section class="subj"><h2>${esc(g.subject)}</h2><div>${g.units.map(u => `<h3>${esc(u.unit)}</h3><ol>${u.items.map(x => {
          const [c, label] = status(x), meta = [x.duration && length(x.duration), x.points && `考える問題 ${x.points}問`].filter(Boolean).join("　");
          return `<li><a href="#${esc(x.id)}"><span class="ti"><b>${esc(x.title)}</b>${x.description ? `<span>${esc(x.description)}</span>` : ""}<small>${meta}</small></span><span class="st ${c}">${label}</span></a></li>`;
        }).join("")}</ol>`).join("")}</div></section>`).join("") || `<p class="watch">まだ教材がありません。</p>`}</div>`;
    }
  };
}
