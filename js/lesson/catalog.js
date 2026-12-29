/* =====================================================================
 * catalog.js  目次（どの教材を、どの順で並べるか）と教材の読み込み
 *
 *   curriculum.js               … 目次の骨組み（学習指導要領の科目、単元、内容）
 *   lessons/catalog.json        … 教材の一覧。items の topic で、どの内容に置くかを決める
 *   lessons/<教材ID>/lesson.json … 教材の設定
 * どちらも作成画面（教材スタジオ）が書き出す。手で編集してもよい。
 *   planned: false にすると、教材のない内容を目次に出さない。hidden は隠す内容、extra は作成者が足した内容。
 *   listed: false の教材は目次に出さず、アドレス（#教材ID）でだけ開ける。隠すだけで、アクセス制限ではない。
 *   problems/index.json の replaces: "教材ID" は、目次でその教材の代わりに出す（元の教材は消さず、アドレスで開ける）。
 * builtin: true の教材は、lesson-data.js のデモ教材を使う。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const s = (v, d = "") => (typeof v === "string" ? v : d), n = v => (Number.isFinite(+v) && +v > 0 ? +v : 0);
  const okId = v => typeof v === "string" && /^[A-Za-z0-9][\w-]*$/.test(v);

  KG.normalizeCatalog = raw => {
    if (!raw || !Array.isArray(raw.items)) throw new Error("目次の形式ではありません。");
    const once = () => { const seen = new Set(); return x => x && okId(x.id) && !seen.has(x.id) && seen.add(x.id); };
    return {
      schema: 1, title: s(raw.title) || "動画教材",
      planned: raw.planned !== false, hidden: (Array.isArray(raw.hidden) ? raw.hidden : []).filter(okId),
      extra: (Array.isArray(raw.extra) ? raw.extra : []).filter(once()).map(x => ({ id: x.id, subject: s(x.subject) || "その他", unit: s(x.unit) || "その他", title: s(x.title) || x.id })),
      items: raw.items.filter(once()).map(x => ({
        id: x.id, subject: s(x.subject) || "その他", unit: s(x.unit) || "その他", title: s(x.title) || x.id, description: s(x.description),
        duration: n(x.duration), points: n(x.points), ...(okId(x.topic) ? { topic: x.topic } : {}), ...(x.listed === false ? { listed: false } : {}), ...(x.builtin === true ? { builtin: true } : {})
      }))
    };
  };
  /* 科目 → 単元 → 内容 → 教材。学習指導要領の並び（curriculum.js）に、作成者が足した内容（extra）と教材を入れる。
     all: true なら、隠した内容、目次に載せない教材も含める（作成画面用） */
  KG.outline = (cat, all = false) => {
    const hidden = new Set(cat.hidden), used = new Set();
    const out = KG.CURRICULUM.subjects.map(g => ({ id: g.id, subject: g.subject, units: g.units.map(u => ({ id: u.id, unit: u.unit, topics: u.topics.map(t => ({ ...t, items: [] })) })) }));
    const unitOf = (subject, unit) => {
      let g = out.find(x => x.subject === subject); if (!g) out.push(g = { id: "X" + (out.length + 1), subject, units: [] });
      let u = g.units.find(x => x.unit === unit); if (!u) g.units.push(u = { id: g.id + "-X" + (g.units.length + 1), unit, topics: [] });
      return u;
    };
    for (const x of cat.extra || []) unitOf(x.subject, x.unit).topics.push({ id: x.id, title: x.title, extra: true, items: [] });
    const topics = new Map(out.flatMap(g => g.units.flatMap(u => u.topics.map(t => [t.id, t]))));
    for (const x of cat.items) {
      if (!all && x.listed === false) continue;
      let t = topics.get(x.topic);
      if (!t) { const u = unitOf(x.subject, x.unit); t = u.topics.find(y => y.loose); if (!t) u.topics.push(t = { id: "", title: "", loose: true, items: [] }); } // 内容を選んでいない教材
      t.items.push(x);
    }
    for (const g of out) {
      for (const u of g.units) {
        u.topics.forEach(t => { t.hidden = hidden.has(t.id); });
        if (!all) u.topics = u.topics.filter(t => t.items.length || (cat.planned !== false && !t.hidden));
        u.count = u.topics.reduce((a, t) => a + t.items.length, 0);
      }
      if (!all) g.units = g.units.filter(u => u.topics.length);
      g.count = g.units.reduce((a, u) => a + u.count, 0);
    }
    return all ? out : out.filter(g => g.units.length);
  };
  /* 内容の番号から、科目、単元、内容の名前を引く */
  KG.topicOf = (id, extra = KG.catalog.extra) => {
    for (const g of KG.CURRICULUM.subjects) for (const u of g.units) { const t = u.topics.find(x => x.id === id); if (t) return { ...t, subject: g.subject, unit: u.unit }; }
    return extra.find(x => x.id === id) || null;
  };
  const json = async url => { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(url + ": " + r.status); return r.json(); };
  const demo = () => { const L = KG.normalizeLesson(KG.DEFAULT_LESSON); return { id: L.id, subject: L.subject, unit: L.unit, title: L.title, description: L.description, duration: L.video.demoDuration, points: L.points.length, topic: L.topic, builtin: true }; };

  KG.catalog = {
    title: "動画教材", items: [], extra: [], hidden: [], planned: true, failed: false,
    async load() {
      try { Object.assign(this, KG.normalizeCatalog(await json(KG.config.catalogUrl))); }
      catch (e) { // index.html を直接開いた場合など。デモ教材だけは使えるようにする
        console.warn(e); this.failed = location.protocol !== "file:"; this.items = [demo()];
      }
      /* 要素別支援の教材（problems/）。読み込めなくても、ほかの教材は使える */
      try {
        const raw = await json(KG.config.flow.catalogUrl);
        for (const x of KG.normalizeCatalog(raw).items) if (!this.get(x.id)) {
          if (KG.demo) delete x.listed;
          const old = this.get(raw.items.find(y => y.id === x.id).replaces); if (old && x.listed !== false) old.listed = false;
          this.items.push({ ...x, flow: true });
        }
      }
      catch (e) { console.warn(e); }
    },
    get(id) { return this.items.find(x => x.id === id); },
    /* 目次の並びで次の教材。目次に載せない教材からは、ほかの教材に誘導しない */
    next(id) { const l = KG.outline(this).flatMap(g => g.units.flatMap(u => u.topics.flatMap(t => t.items))), i = l.findIndex(x => x.id === id); return i < 0 ? undefined : l[i + 1]; },
    async lesson(item) { if (item.flow) return KG.normalizeProblemSet(KG.problemDraft(item.id) || await json(`problems/${item.id}.json`)); return KG.normalizeLesson(item.builtin ? KG.DEFAULT_LESSON : await json(`lessons/${item.id}/lesson.json`)); }
  };
}
