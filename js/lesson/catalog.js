/* =====================================================================
 * catalog.js  目次（どの教材を、どの順で並べるか）と教材の読み込み
 *
 *   lessons/catalog.json        … 目次。items の並び順がそのまま表示順になる
 *   lessons/<教材ID>/lesson.json … 教材の設定
 * どちらも作成画面（教材スタジオ）が書き出す。手で編集してもよい。
 * builtin: true の教材は、lesson-data.js のデモ教材を使う。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const s = (v, d = "") => (typeof v === "string" ? v : d), n = v => (Number.isFinite(+v) && +v > 0 ? +v : 0);
  const okId = v => typeof v === "string" && /^[A-Za-z0-9][\w-]*$/.test(v);

  KG.normalizeCatalog = raw => {
    if (!raw || !Array.isArray(raw.items)) throw new Error("目次の形式ではありません。");
    const seen = new Set();
    return {
      schema: 1, title: s(raw.title) || "動画教材",
      items: raw.items.filter(x => x && okId(x.id) && !seen.has(x.id) && seen.add(x.id)).map(x => ({
        id: x.id, subject: s(x.subject) || "その他", unit: s(x.unit) || "その他", title: s(x.title) || x.id, description: s(x.description),
        duration: n(x.duration), points: n(x.points), ...(x.builtin === true ? { builtin: true } : {})
      }))
    };
  };
  /* 科目 → 単元 → 教材。最初に出てきた順に並べる */
  KG.groupCatalog = items => {
    const out = [];
    for (const x of items) {
      let a = out.find(g => g.subject === x.subject); if (!a) out.push(a = { subject: x.subject, units: [] });
      let u = a.units.find(g => g.unit === x.unit); if (!u) a.units.push(u = { unit: x.unit, items: [] });
      u.items.push(x);
    }
    return out;
  };
  const json = async url => { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(url + ": " + r.status); return r.json(); };
  const demo = () => { const L = KG.normalizeLesson(KG.DEFAULT_LESSON); return { id: L.id, subject: L.subject, unit: L.unit, title: L.title, description: L.description, duration: L.video.demoDuration, points: L.points.length, builtin: true }; };

  KG.catalog = {
    title: "動画教材", items: [], failed: false,
    async load() {
      try { Object.assign(this, KG.normalizeCatalog(await json(KG.config.catalogUrl))); }
      catch (e) { // index.html を直接開いた場合など。デモ教材だけは使えるようにする
        console.warn(e); this.failed = location.protocol !== "file:"; this.items = [demo()];
      }
    },
    get(id) { return this.items.find(x => x.id === id); },
    next(id) { return this.items[this.items.findIndex(x => x.id === id) + 1]; },
    async lesson(item) { return KG.normalizeLesson(item.builtin ? KG.DEFAULT_LESSON : await json(`lessons/${item.id}/lesson.json`)); }
  };
}
