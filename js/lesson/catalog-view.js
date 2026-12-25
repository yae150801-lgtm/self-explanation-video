/* catalog-view.js  目次の画面 */
window.KG = window.KG || {};
{
  const { $, esc, store, catalog } = KG;
  const length = t => { const m = Math.floor(t / 60), s = Math.round(t % 60); return (m ? m + "分" : "") + (s || !m ? s + "秒" : ""); };
  const status = x => {
    const st = store.get("state." + x.id);
    if (store.get("done", {})[x.id]) return st?.reflection === "again" ? ["now", "見直したい"] : ["done", "完了"];
    return st?.frontier > 1 ? ["now", "途中" + (x.duration ? `（${Math.min(99, Math.round(100 * st.frontier / x.duration))}%）` : "")] : ["", "未視聴"];
  };
  const card = x => {
    const [c, label] = status(x), meta = [x.duration && length(x.duration), x.points && `考える問題 ${x.points}問`, x.exercises && `確認問題 ${x.exercises}問`].filter(Boolean).join("　");
    return `<a href="#${esc(x.id)}"><span class="ti"><b>${esc(x.title)}</b>${x.description ? `<span>${esc(x.description)}</span>` : ""}<small>${meta}</small></span><span class="st ${c}">${label}</span></a>`;
  };
  const section = (u, name, id) => `<section class="unit" ${id ? `id="u-${esc(u.id)}"` : ""}><h3>${esc(name)}</h3><ul>${u.topics.map(t => `<li ${id ? `id="t-${esc(t.id)}"` : ""} class="${t.items.length ? "" : "plan"}">${t.title ? `<h4>${esc(t.title)}</h4>` : ""}${t.items.length ? `<div>${t.items.map(card).join("")}</div>` : "<span>準備中</span>"}</li>`).join("")}</ul></section>`;
  /* 「2次関数」でも「二次関数」でも見つかるようにする */
  const flat = v => String(v).normalize("NFKC").toLowerCase().replace(/[一二三]/g, c => "一二三".indexOf(c) + 1);
  KG.searchOutline = (G, text) => {
    const words = flat(text).split(/\s+/).filter(Boolean), hit = v => { const f = flat(v); return words.every(w => f.includes(w)); };
    return !words.length ? [] : G.flatMap(g => g.units.map(u => ({ ...u, subject: g.subject, topics: u.topics.map(t => {
      const head = [g.subject, u.unit, t.title].join(" ");
      return hit(head) ? t : { ...t, items: t.items.filter(x => hit([head, x.title, x.description].join(" "))), miss: true };
    }).filter(t => !t.miss || t.items.length) }))).filter(u => u.topics.length);
  };
  let G = [], find = "";
  KG.catalogView = {
    /* at: 科目、単元、内容の番号（#M1、#M1-2、#M1-2-04）。その場所を開く */
    find: at => KG.outline(catalog).find(g => g.id === at || g.units.some(u => u.id === at || u.topics.some(t => t.id && t.id === at))),
    open(lost, at = "") {
      G = KG.outline(catalog);
      if (at) find = "";
      const cur = this.find(at) || G.find(g => g.id === store.get("toc.subject")) || G.find(g => g.count) || G[0], only = store.get("toc.only", false) && G.some(g => g.count);
      const some = t => !only || t.items.length, pick = L => L.map(u => ({ ...u, topics: u.topics.filter(some) })).filter(u => u.topics.length);
      const list = () => {
        const R = find.trim() ? pick(KG.searchOutline(G, find)) : null;
        $("toc-body").innerHTML = R ? `<p class="found" role="status">「${esc(find.trim())}」の検索結果　${R.reduce((a, u) => a + u.topics.length, 0)}件</p>${R.map(u => section(u, u.subject + "　" + u.unit)).join("") || `<p class="watch">見つかりませんでした。別の言葉で探してください。</p>`}`
          : pick(cur.units).map(u => section(u, u.unit, true)).join("") || `<p class="watch">この科目の動画は準備中です。</p>`;
        $("toc-name").textContent = R ? "検索" : cur.subject;
        $("toc").querySelector(".subjects").classList.toggle("quiet", !!R);
      };
      $("toc").innerHTML = `<div class="tocpage">${lost ? `<p class="notice">指定された教材が見つかりませんでした。目次から選んでください。</p>` : ""}${catalog.failed ? `<p class="notice">目次を読み込めませんでした。デモ教材だけを表示しています。再読み込みしても直らない場合は、先生に伝えてください。</p>` : ""}
        ${!cur ? `<p class="watch">まだ教材がありません。</p>` : `<nav class="subjects" aria-label="科目">${G.map(g => `<a href="#${esc(g.id)}" ${g === cur ? 'aria-current="page"' : ""}>${esc(g.subject)}${g.count ? `<small>${g.count}本</small>` : ""}</a>`).join("")}</nav>
        <div class="tochead"><h2 id="toc-name"></h2><div class="tools"><input type="search" id="toc-find" value="${esc(find)}" placeholder="単元や内容を検索" aria-label="単元や内容を検索" autocomplete="off">${G.some(g => g.units.some(u => u.topics.some(t => !t.items.length))) ? `<label class="check"><input type="checkbox" id="toc-only" ${only ? "checked" : ""}><span>動画がある内容だけを表示</span></label>` : ""}</div></div><div id="toc-body"></div>`}</div>`;
      if (!cur) return;
      list();
      store.set("toc.subject", cur.id);
      $("toc-find").oninput = e => { find = e.target.value; list(); };
      /* 検索中に、今の科目をもう一度押したとき（アドレスが変わらないので、ここで戻す） */
      $("toc").querySelector(".subjects").onclick = e => { const a = e.target.closest("a"); if (a && find) { find = ""; if (a.hash === location.hash) this.open(false, cur.id); } };
      if ($("toc-only")) $("toc-only").onchange = e => { store.set("toc.only", e.target.checked); this.open(false); $("toc-only").focus(); };
      if (at && at !== cur.id) ($("u-" + at) || $("t-" + at))?.scrollIntoView({ block: "start" });
    }
  };
}
