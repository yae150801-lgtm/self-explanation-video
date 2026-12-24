/* normalize.js  教材設定の検査 */
window.KG = window.KG || {};

/* 読み込んだJSONの欠落・型違いを補い、学習画面が必ず動く形にそろえる */
KG.normalizeLesson = function (raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("教材設定の形式ではありません。");
  if (!Array.isArray(raw.points) || !Array.isArray(raw.chapters)) throw new Error("chapters または points が見つかりません。");
  const s = (v, d = "") => (typeof v === "string" ? v : typeof v === "number" ? String(v) : d);
  const n = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(+v) && +v >= 0 ? +v : d);
  const rv = r => ({ label: s(r?.label), start: n(r?.start), end: n(r?.end) });
  /* 相対パスと https:// だけを許可する */
  const safeSrc = v => (/^https:\/\//i.test(v) || !/^([a-z][\w+.-]*:|\/\/)/i.test(v) ? v : "");
  const used = new Set();
  const uid = (v, pre) => {
    let id = s(v).replace(/[^\w-]/g, "") || pre + "1", i = 1;
    while (used.has(pre + id)) id = pre + ++i;
    used.add(pre + id);
    return id;
  };
  const list = v => (Array.isArray(v) ? v.filter(x => x && typeof x === "object") : []);
  return {
    schema: 1,
    id: s(raw.id, "lesson").replace(/[^\w-]/g, "") || "lesson",
    subject: s(raw.subject), title: s(raw.title, "無題の教材"),
    video: {
      src: safeSrc(s(raw.video?.src).trim()),
      fileName: s(raw.video?.fileName),
      demoDeck: raw.video?.demoDeck === "sine-law" ? "sine-law" : "generic",
      demoDuration: Math.max(10, n(raw.video?.demoDuration, 110))
    },
    options: {
      allowForwardSeek: raw.options?.allowForwardSeek !== false,
      cumulative: raw.options?.cumulative !== false
    },
    chapters: list(raw.chapters).map(c => ({ id: uid(c.id, "ch"), title: s(c.title), start: n(c.start) })).sort((a, b) => a.start - b.start),
    points: list(raw.points).map(p => {
      const seen = new Set();
      const aspects = list(p.aspects).map((a, i) => {
        let id = s(a.id).replace(/[^\w-]/g, "") || "a" + i;
        while (seen.has(id)) id += "x";
        seen.add(id);
        return { id, label: s(a.label), required: a.required !== false, keywords: s(a.keywords), hint: s(a.hint), review: rv(a.review) };
      });
      return {
        id: uid(p.id, "SE"), time: n(p.time), question: s(p.question), subgoal: s(p.subgoal), modelAnswer: s(p.modelAnswer),
        maxTurns: Math.min(20, Math.max(1, Math.round(n(p.maxTurns, 5)))),
        successReply: s(p.successReply), unsureReply: s(p.unsureReply), defaultReply: s(p.defaultReply),
        review: rv(p.review), aspects,
        rules: list(p.rules).map(r => ({
          name: s(r.name), reply: s(r.reply), offerReview: r.offerReview === true,
          when: Object.fromEntries(Object.entries(r.when || {}).filter(([k, v]) => seen.has(k) && (v === "yes" || v === "no")))
        }))
      };
    }).sort((a, b) => a.time - b.time)
  };
};
