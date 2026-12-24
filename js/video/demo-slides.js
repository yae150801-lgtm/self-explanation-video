/* =====================================================================
 * demo-slides.js  デモ用の疑似動画（授業スライド）
 * 再生時間 t に応じてスライドの内容を組み立てる。
 * KG.demoDecks[名前] = { duration, render(el, t) }
 * ===================================================================== */
window.KG = window.KG || {};
{
  /* ---- 三角形の作図：A=45°, B=75°, C=60°, c=6 を正確な比で描く ---- */
  const U = 50, rad = d => d * Math.PI / 180;
  const A = { x: 40, y: 276 }, B = { x: 40 + 6 * U, y: 276 };
  const bLen = 6 * Math.sin(rad(75)) / Math.sin(rad(60)) * U;
  const C = { x: A.x + bLen * Math.cos(rad(45)), y: A.y - bLen * Math.sin(rad(45)) };
  const at = (p, r, d) => [(p.x + r * Math.cos(rad(d))).toFixed(1), (p.y - r * Math.sin(rad(d))).toFixed(1)];
  const arc = (p, r, d1, d2) => `M${at(p, r, d1)}A${r} ${r} 0 0 0 ${at(p, r, d2)}`;
  const dirs = { A: [0, 45], B: [105, 180], C: [225, 285] };
  const pts = { A, B, C };

  /* o = { angles:{A:"45°"}, sides:{a:"a"}, hot:["a","A"] } */
  const triangle = o => {
    const hot = k => (o.hot || []).includes(k);
    const side = (k, p, q) => `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" class="side${hot(k) ? " hot" : ""}"/>`;
    const ang = Object.entries(o.angles || {}).map(([k, label]) => {
      const [d1, d2] = dirs[k], p = pts[k], m = (d1 + d2) / 2, [x, y] = at(p, k === "A" ? 66 : 58, m);
      return `<path d="${arc(p, 32, d1, d2)}" class="arc${hot(k) ? " hot" : ""}"/>` +
        (label ? `<text x="${x}" y="${+y + 6}" class="ang${hot(k) ? " hot" : ""}">${label}</text>` : "");
    }).join("");
    const pos = { a: [(B.x + C.x) / 2 + 20, (B.y + C.y) / 2 + 2], b: [(A.x + C.x) / 2 - 16, (A.y + C.y) / 2 - 6], c: [(A.x + B.x) / 2, A.y + 27] };
    const sides = Object.entries(o.sides || {}).map(([k, l]) =>
      `<text x="${pos[k][0] + (l.length > 1 ? 14 : 0)}" y="${pos[k][1]}" class="len${/^\d/.test(l) ? " num" : ""}${hot(k) ? " hot" : ""}">${l}</text>`).join("");
    const v = (k, x, y) => `<text x="${x}" y="${y}" class="vtx${hot(k) ? " hot" : ""}">${k}</text>`;
    return `<svg viewBox="0 0 390 312" role="img" aria-label="三角形ABCの図">
      <path d="M${A.x} ${A.y}L${B.x} ${B.y}L${C.x} ${C.y}Z" class="fill"/>
      ${side("c", A, B)}${side("a", B, C)}${side("b", C, A)}${ang}${sides}
      ${v("A", A.x - 18, A.y + 16)}${v("B", B.x + 18, B.y + 16)}${v("C", C.x, C.y - 12)}</svg>`;
  };

  const given = { angles: { A: "45°", B: "75°" }, sides: { a: "a", c: "6" } };
  const solved = { angles: { A: "45°", B: "75°", C: "60°" }, sides: { a: "a", c: "6" } };
  const plain = { angles: { A: "", B: "", C: "" }, sides: { a: "a", b: "b", c: "c" } };

  /* items: at=表示開始, m=数式, h=文（$...$可） / cap: 字幕 */
  const slides = [
    { from: 0, title: "問題", fig: t => ({ ...given, hot: t >= 7 ? ["a"] : [] }),
      items: [
        { at: 0, h: "$\\triangle\\mathrm{ABC}$において、$A=45°$、$B=75°$、$c=6$のとき、辺$a$の長さを求めよ。" },
        { at: 4, h: "分かっているもの：$A,\\ B,\\ c$" },
        { at: 7, h: "求めるもの：辺$a$" }],
      cap: [[0, "次の問題を考えます。"], [4, "分かっているのは、2つの角と1つの辺です。"], [7, "求めるのは、辺aの長さです。"]] },
    { from: 10, title: "正弦定理の復習", fig: t => ({ ...plain, hot: t >= 21 ? ["c", "C"] : t >= 18 ? ["b", "B"] : t >= 14.5 ? ["a", "A"] : [] }),
      items: [
        { at: 10, m: "\\dfrac{a}{\\sin A}=\\dfrac{b}{\\sin B}=\\dfrac{c}{\\sin C}", big: 1 },
        { at: 14.5, h: "向かい合う辺と角を1組とみる" },
        { at: 21, h: "辺の長さと、その対角の正弦の比は、どの組でも等しい" }],
      cap: [[10, "はじめに、正弦定理を確認しておきましょう。"], [14.5, "辺aの向かい側にあるのは角Aです。"], [18, "同じように、辺bと角B、"], [21, "辺cと角Cが組になります。"]] },
    { from: 25, title: "STEP1", fig: t => (t >= 33 ? { ...solved, hot: ["C"] } : given),
      items: [
        { at: 26, h: "角$C$の大きさを求める" },
        { at: 28, m: "C=180°-(45°+75°)" },
        { at: 33, m: "\\phantom{C}=60°" }],
      cap: [[25, "では、解いていきます。まず、角Cの大きさを求めます。"], [28, "180°から、45°と75°の和を引きます。"], [33, "角Cは60°です。"]] },
    { from: 38.3, title: "STEP1をふり返る", fig: t => ({ ...solved, hot: t >= 42 ? ["c", "C"] : ["C"] }),
      items: [
        { at: 38.3, h: "分かっている辺は$c=6$" },
        { at: 42, h: "その対角$C=60°$が分かった" },
        { at: 45, h: "辺$c$と角$C$の組がそろい、正弦定理が使える" }],
      cap: [[38.3, "角Cを求めたのは、辺cの対角だからです。"], [42, "辺cと角Cの組がそろいました。"], [45, "これで、正弦定理を使う準備ができました。"]] },
    { from: 50, title: "STEP2", fig: () => solved,
      items: [
        { at: 51, h: "正弦定理より" },
        { at: 53, m: "\\dfrac{a}{\\sin A}=\\dfrac{c}{\\sin C}" },
        { at: 57, m: "\\dfrac{a}{\\sin 45°}=\\dfrac{6}{\\sin 60°}" }],
      cap: [[50, "次に、正弦定理の式を立てます。"], [57, "分かっている値を代入すると、このようになります。"]] },
    { from: 62.3, title: "STEP2をふり返る", fig: t => ({ ...solved, hot: t >= 66 ? ["a", "A"] : ["c", "C"] }),
      items: [
        { at: 62.3, h: "辺$c$と角$C$の組から、比の値が決まる" },
        { at: 66, h: "求めたい辺$a$の対角$A$も分かっている" },
        { at: 70, h: "分からないものは$a$だけの式になる" }],
      cap: [[62.3, "右辺は、値がすべて分かっています。"], [66, "左辺も、角Aの大きさは分かっています。"], [70, "だから、この式からaを求められます。"]] },
    { from: 74, title: "STEP3", fig: () => ({ ...solved, hot: ["a"] }),
      items: [
        { at: 75, m: "a=\\dfrac{6\\sin 45°}{\\sin 60°}" },
        { at: 80, m: "\\phantom{a}=6\\times\\dfrac{\\sqrt2}{2}\\div\\dfrac{\\sqrt3}{2}" },
        { at: 85, m: "\\phantom{a}=\\dfrac{6\\sqrt2}{\\sqrt3}" },
        { at: 90, m: "\\phantom{a}=2\\sqrt6" }],
      cap: [[74, "両辺にsin45°をかけて、aについて解きます。"], [80, "三角比の値を代入します。"], [85, "整理して、分母を有理化すると、"], [90, "aは2√6です。"]] },
    { from: 96, title: "まとめ", fig: () => ({ ...solved, sides: { a: "2√6", c: "6" }, hot: ["a"] }),
      items: [
        { at: 96, m: "a=2\\sqrt6", big: 1 },
        { at: 99, h: "角$C$を求め、辺$c$との組をそろえる" },
        { at: 102, h: "正弦定理で、組どうしを等式で結ぶ" },
        { at: 105, h: "分からない辺$a$について解く" }],
      cap: [[96, "辺aの長さは2√6と求められました。"], [99, "それぞれの操作の目的を、もう一度確認しておきましょう。"], [105, "これで、この問題の解説を終わります。"]] }
  ];

  const last = (arr, t, f) => arr.filter(x => f(x) <= t + 0.001).pop();

  KG.demoDecks = {
    "sine-law": {
      label: "正弦定理の授業スライド", duration: 110,
      render(el, t) {
        const s = last(slides, t, x => x.from) || slides[0];
        const step = s.items.filter(i => i.at <= t + 0.001).length;
        const cap = last(s.cap, t, c => c[0])?.[1] || "";
        const fig = triangle(s.fig(t));
        const key = s.from + "/" + step + "/" + cap + "/" + fig;
        if (el._key === key) return;
        el._key = key;
        el.innerHTML = `<div class="slide"><h3>${s.title}</h3><div class="fig">${fig}</div><div class="lines">${
          s.items.map((i, n) => `<div class="${i.m ? "eq" : "say"}${i.big ? " big" : ""}${n < step ? "" : " off"}">${i.m ? KG.tex(i.m) : KG.rich(i.h)}</div>`).join("")
        }</div><p class="cap">${KG.esc(cap)}</p></div>`;
      }
    },
    generic: {
      label: "チャプター名だけの仮映像",
      get duration() { return KG.lesson.video.demoDuration; },
      render(el, t) {
        const c = last(KG.lesson.chapters, t, x => x.start), k = "g" + (c?.id || "") + Math.floor(t);
        if (el._key === k) return;
        el._key = k;
        el.innerHTML = `<div class="slide plain"><p>${KG.esc(KG.lesson.title)}</p><h3>${KG.esc(c?.title || "")}</h3><p class="cap">仮の映像です。動画ファイルを読み込むと置き換わります。　${KG.mmss(t)}</p></div>`;
      }
    }
  };
}
