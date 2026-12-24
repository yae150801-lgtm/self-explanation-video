/* claude.js  Claude Artifacts上でだけ必要な処理。
 * ほかの環境では何もしない。このファイルを外してもサイトは動く。 */
window.KG = window.KG || {};
if (window.claude?.use) {
  let dl = null;
  window.claude.use("downloads").then(d => (dl = d), () => {});
  /* 戻り値: "saved" 保存した / "declined" 取りやめ / "busy" 混雑 / "failed" 使えない */
  KG.platformSave = async (filename, data) => {
    if (!dl) return "failed";
    try { await dl.save({ filename, data }); return "saved"; }
    catch (e) { return { declined: "declined", rate_limited: "busy" }[e?.code] || "failed"; }
  };
}
