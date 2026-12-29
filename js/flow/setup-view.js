/* =====================================================================
 * setup-view.js  教材設定の編集と実践前チェック（研究者用。?demo=1 または ?staff=1）
 * 変更はこの端末のデモにだけ反映する。公開するには、書き出したファイルを problems/ に置く。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, store, toast, timeText, parseTime } = KG, clone = o => JSON.parse(JSON.stringify(o));
  let D = null, bad = new Set();
  const key = id => "flow.draft." + id;
  /* デモでは、この画面で編集した内容を優先する */
  KG.problemDraft = id => (KG.demo ? store.get(key(id)) : null);

  /* キーに「.」を含むものは「~」で書く */
  const steps = path => path.split(".").map(k => k.replace("~", "."));
  const get = path => steps(path).reduce((o, k) => o?.[k], D);
  const set = (path, v) => { const ks = steps(path), k = ks.pop(); ks.reduce((o, x) => (o[x] ??= {}), D)[k] = v; };
  const text = (label, path, rows = 0) => `<label class="f"><span>${label}</span>${rows ? `<textarea rows="${rows}" data-p="${path}">${esc(get(path))}</textarea>` : `<input data-p="${path}" value="${esc(get(path))}">`}</label>`;
  const num = (label, path, min) => `<label class="f t"><span>${label}</span><input type="number" min="${min}" max="9" data-p="${path}" data-k="num" value="${get(path)}"></label>`;
  const time = (label, path) => `<div class="f t"><label><span>${label}</span><input data-p="${path}" data-k="time" placeholder="未設定" value="${get(path) === null ? "" : timeText(get(path))}"></label><button type="button" class="line now" data-s="now" data-arg="${path}">今の位置</button></div>`;
  const variants = (p, i, id, k) => {
    const v = p.supports[id]?.[k], base = `problems.${i}.supports.${id}.${k}`, label = `${{ A: "不明", B: "関連性不足", C: "正確性不足", D: "完全性不足", E: "理由づけ不足" }[k[0]]}・${k[1]}回目`;
    return Array.isArray(v) ? v.map((x, n) => text(`${label}（${x.when ? `「${esc(x.when)}」を含む回答` : "それ以外"}）`, `${base}.${n}.text`, 2)).join("") : v === undefined ? "" : text(label, base, 2);
  };
  const problem = (p, i) => `<section><h3>問題 ${esc(p.id)}</h3>${text("問題文", `problems.${i}.problem`, 2)}${text("停止点までに見せた操作", `problems.${i}.shownStep`)}${text("問い", `problems.${i}.question`, 2)}${text("模範解答", `problems.${i}.modelAnswer`, 3)}
    <div class="times">${time("停止位置", `problems.${i}.stopSec`)}${num("要素ごとの支援回数", `problems.${i}.supportsPerElement`, 1)}${num("連続不明で選択を出す回数", `problems.${i}.unknownStreakThreshold`, 1)}${num("最終再構成の回数", `problems.${i}.finalRewriteLimit`, 0)}</div>
    <h4>推薦する区間</h4>${Object.keys(p.clips).map(k => `<div class="card">${text(`区間名（${esc(k)}）`, `problems.${i}.clips.${k}.label`)}${text("着眼点", `problems.${i}.clips.${k}.focus`)}<div class="times">${time("開始", `problems.${i}.clips.${k}.startSec`)}${time("終了", `problems.${i}.clips.${k}.endSec`)}</div></div>`).join("")}
    <h4>説明要素と支援文</h4>${p.elements.map((e, n) => `<details class="pt"><summary><b>${esc(e.id)}</b><span>${esc(e.goal)}</span></summary><div class="in">${text("この要素で説明してほしいこと", `problems.${i}.elements.${n}.goal`)}${e.kind === "knowledge" ? text("2回支援しても未達のときに補う文", `problems.${i}.supplements.${e.id}`) : ""}${Object.keys(p.supports[e.id] || {}).map(k => variants(p, i, e.id, k)).join("")}</div></details>`).join("")}
    ${p.supports["*"] ? `<details class="pt"><summary><b>共通</b><span>どの要素でも使う支援文</span></summary><div class="in">${Object.keys(p.supports["*"]).map(k => variants(p, i, "*", k)).join("")}</div></details>` : ""}
    <details class="pt"><summary><b>終わり方</b><span>達成、最終再構成、自己評価の文</span></summary><div class="in">${text("達成したときの返事", `problems.${i}.successReply`, 2)}${Object.keys(p.afterReplay || {}).map(k => text(`再視聴のあとの問い（${esc(k.replace(".", " "))}）`, `problems.${i}.afterReplay.${k.replace(".", "~")}`, 2)).join("")}${text("最終再構成の指示", `problems.${i}.rewritePrompt`, 2)}${text("自己評価の問い", `problems.${i}.selfEvalQuestion`)}</div></details></section>`;
  const check = () => {
    const v = $("s-video"), L = KG.preflight(KG.normalizeProblemSet(D), v?.duration || null), stop = L.filter(x => x.stop);
    $("s-check").innerHTML = `<h3>実践前チェック</h3><p>${stop.length ? `<b>実践には、まだ使えません。</b>次の${stop.length}件が残っています。` : "<b>設定はそろっています。</b>実際の端末で、通して確認してください。"}</p>${L.length ? `<ul>${L.map(x => `<li class="${x.unset ? "" : "ng"}">${x.unset ? "未設定" : x.stop ? "誤り" : "注意"}：${esc(x.message)}</li>`).join("")}</ul>` : ""}`;
  };
  const video = () => { const f = KG.flowApp.localFile, src = f?.url || D.videoSrc; $("s-stage").innerHTML = src ? `<video id="s-video" controls playsinline src="${esc(src)}"></video><p class="note">${esc(f ? `${f.name}（この画面での確認用。サイトには保存されません）` : D.videoSrc)}</p>` : `<p class="note">動画が未設定です。録画した動画を選ぶと、見ながら時刻を決められます。</p>`; if ($("s-video")) { $("s-video").onloadedmetadata = check; $("s-video").onerror = () => toast("この動画は、このブラウザで再生できません。"); } };
  const open = () => {
    D = KG.setupSource && clone(KG.setupSource); bad.clear();
    if (!D) { $("setup").innerHTML = `<div class="page"><h2>教材設定と実践前チェック</h2><p class="watch">目次から、要素別支援の教材を開いてください。</p><a class="line" href="#">目次に戻る</a></div>`; return; }
    $("setup").innerHTML = `<div class="stick"><div><h2>教材設定と実践前チェック</h2><span>${esc(D.id)}　版 ${esc(D.version)}</span></div><div class="acts">${KG.demo ? `<button type="button" class="solid" data-s="apply">この設定でデモを試す</button>` : ""}<button type="button" class="line" data-s="export">設定ファイルを書き出す</button><button type="button" class="line" data-s="back">戻る</button></div></div>
      <div class="page"><p class="lead">ここでの変更は、この端末の${KG.demo ? "デモ" : "画面"}にだけ反映されます。公開するには、書き出したファイルを problems/${esc(D.id)}.json と置き換えてください。</p>
      <section id="s-check"></section>
      <section><h3>動画</h3><div id="s-stage"></div><div class="acts start"><button type="button" class="line" data-s="pick">手元の動画を選ぶ</button><button type="button" class="line" data-s="load">設定ファイルを読み込む</button>${KG.demo && KG.problemDraft(D.id) ? `<button type="button" class="line" data-s="discard">編集を取り消して、公開中の設定に戻す</button>` : ""}</div><input type="file" id="s-file" accept="video/*" tabindex="-1" aria-hidden="true"><input type="file" id="s-json" accept=".json,application/json" tabindex="-1" aria-hidden="true">
        ${text("公開時の動画の場所（例：video/sine-01.mp4）", "videoSrc")}${text("教材名", "title")}${text("教材の版（内容を変えたら上げる）", "version")}</section>
      ${D.problems.map(problem).join("")}</div>`;
    video(); check();
    $("s-file").onchange = e => { const f = e.target.files[0]; if (!f) return; if (KG.flowApp.localFile) URL.revokeObjectURL(KG.flowApp.localFile.url); KG.flowApp.useLocal({ url: URL.createObjectURL(f), name: f.name }); video(); check(); };
    $("s-json").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const n = KG.normalizeProblemSet(JSON.parse(await f.text())); n.id = D.id; KG.setupSource = KG.exportProblemSet(n); open(); toast("設定ファイルを読み込みました。"); } catch (x) { toast("読み込めませんでした。" + (x instanceof SyntaxError ? "JSONの書式に誤りがあります。" : x.message)); } };
  };
  const ok = () => { if (bad.size) { toast("時刻は「01:05」のように 分:秒 で入力してください。"); return false; } return true; };
  const ops = {
    back: () => KG.app.show(KG.flowApp.open ? "learn" : "toc"),
    pick: () => $("s-file").click(), load: () => $("s-json").click(),
    now(path) { const v = $("s-video"); if (!v?.duration) return toast("先に、手元の動画を選んでください。"); set(path, Math.round(v.currentTime * 10) / 10); const el = $("setup").querySelector(`[data-p="${path}"]`); el.value = timeText(get(path)); bad.delete(path); el.removeAttribute("aria-invalid"); check(); },
    export() { if (ok()) KG.saveFile(D.id + ".json", JSON.stringify(KG.exportProblemSet(KG.normalizeProblemSet(D)), null, 2) + "\n"); },
    apply() {
      if (!ok()) return; const n = KG.normalizeProblemSet(D), e = KG.checkProblemSet(n).filter(x => x.structure);
      if (e.length) { toast("設定の誤りを直してください。" + e[0].message); return $("s-check").scrollIntoView({ block: "center" }); }
      store.set(key(D.id), KG.exportProblemSet(n)); KG.app.reload();
    },
    async discard() { if (await KG.ask("この端末で編集した設定を取り消しますか。必要なら、先に書き出してください。", "取り消す")) { store.del(key(D.id)); KG.flowApp.useLocal(null); KG.app.reload(); } }
  };
  $("setup").addEventListener("click", e => { const b = e.target.closest("[data-s]"); if (b) ops[b.dataset.s](b.dataset.arg); });
  $("setup").addEventListener("input", e => {
    const el = e.target, p = el.dataset.p; if (!p) return;
    if (el.dataset.k === "time") { const t = el.value.trim() === "" ? null : parseTime(el.value), ng = t === null && el.value.trim() !== ""; el.setAttribute("aria-invalid", ng); if (ng) { bad.add(p); return; } bad.delete(p); set(p, t); }
    else if (el.dataset.k === "num") { if (el.value !== "" && +el.value >= +el.min) set(p, Math.round(+el.value)); }
    else set(p, p === "videoSrc" && !el.value.trim() ? null : el.value);
    check();
  });
  KG.setupView = { open };
}
