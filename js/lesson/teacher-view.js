/* =====================================================================
 * teacher-view.js  教材設定画面
 * 編集中の内容は下書き D に置き、「保存して反映」で学習画面に渡す。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, store, toast } = KG;
  let D = null, bad = new Set(), dirty = false;
  const clone = o => JSON.parse(JSON.stringify(o));
  const get = path => path.split(".").reduce((o, k) => o?.[k], D);
  const set = (path, v) => { const ks = path.split("."), k = ks.pop(); ks.reduce((o, x) => o[x], D)[k] = v; };
  const touch = () => { dirty = true; store.set("draft", D); state(); };
  const state = () => { const s = $("t-state"); if (s) s.textContent = bad.size ? "時間の入力に誤りがあります" : dirty ? "未保存の変更があります" : "保存済み"; };

  /* ---- 入力部品：data-p が設定内の場所、data-k が値の種類 ---- */
  const id = p => "f-" + p.replace(/\./g, "-");
  const text = (label, p, note = "") => `<label class="f" for="${id(p)}"><span>${label}</span><input id="${id(p)}" data-p="${p}" value="${esc(get(p))}">${note && `<small>${note}</small>`}</label>`;
  const area = (label, p, rows = 2, note = "") => `<label class="f" for="${id(p)}"><span>${label}</span><textarea id="${id(p)}" data-p="${p}" rows="${rows}">${esc(get(p))}</textarea>${note && `<small>${note}</small>`}</label>`;
  const time = (label, p) => `<label class="f t" for="${id(p)}"><span>${label}</span><input id="${id(p)}" data-p="${p}" data-k="time" inputmode="decimal" placeholder="00:00" value="${KG.timeText(get(p))}"></label>`;
  const num = (label, p, min, max) => `<label class="f t" for="${id(p)}"><span>${label}</span><input id="${id(p)}" type="number" min="${min}" max="${max}" data-p="${p}" data-k="num" value="${get(p)}"></label>`;
  const check = (label, p) => `<label class="check"><input id="${id(p)}" type="checkbox" data-p="${p}" data-k="bool" ${get(p) ? "checked" : ""}><span>${label}</span></label>`;
  const btn = (label, op, arg = "", cls = "line") => `<button type="button" class="${cls}" data-op="${op}" data-arg="${arg}">${label}</button>`;
  const review = (title, p) => `<fieldset class="rv"><legend>${title}</legend>${text("ボタンに表示する名前", p + ".label")}${time("開始", p + ".start")}${time("終了", p + ".end")}</fieldset>`;

  const pointForm = (p, i) => {
    const b = `points.${i}`;
    return `<details class="pt" data-id="${esc(p.id)}" open><summary><b>問い${i + 1}</b><span>${KG.timeText(p.time)}　${esc(KG.plain(p.question)) || "（発問が未入力）"}</span></summary><div class="in">
      <div class="cols">${text("自己説明ポイントID", b + ".id", "ログに記録されます。半角英数字")}${time("自動停止する時間", b + ".time")}${num("最大対話回数", b + ".maxTurns", 1, 20)}</div>
      ${area("発問", b + ".question", 2)}
      ${area("下位目標", b + ".subgoal", 1, "学習者には表示しません。将来の生成AIへの指示にも使います。")}
      ${area("模範解答", b + ".modelAnswer", 3, "最大対話回数に達したときと、学習完了画面で表示します。")}
      <h4>説明に必要な観点</h4>
      <p class="note">キーワードは「、」で区切るとどれか1つ、改行するとすべての行が必要になります。</p>
      ${p.aspects.map((a, j) => { const q = `${b}.aspects.${j}`; return `<div class="card">
        <div class="cols two">${text("観点", q + ".label")}${check("十分な説明に必須", q + ".required")}</div>
        ${area("キーワード", q + ".keywords", 3)}
        ${a.required ? area("補足の問い返し（同じ問い返しが続いたとき）", q + ".hint", 2) + review("この観点が不足しているときの再視聴区間", q + ".review") : ""}
        ${btn("この観点を削除", "delAspect", i + "," + j, "del")}</div>`; }).join("")}
      ${btn("観点を追加", "addAspect", i)}
      <h4>問い返し</h4>
      <p class="note">上から順に調べ、最初に条件が合ったものを返します。</p>
      ${p.rules.map((r, j) => { const q = `${b}.rules.${j}`; return `<div class="card">
        ${text("回答の状態", q + ".name")}
        <div class="conds">${p.aspects.map((a, k) => `<label for="${id(q + ".when." + k)}"><span>${esc(a.label || "（名称なし）")}</span><select id="${id(q + ".when." + k)}" data-when="${i},${j},${esc(a.id)}">${[["", "問わない"], ["yes", "含まれる"], ["no", "含まれない"]].map(([v, l]) => `<option value="${v}" ${(r.when[a.id] || "") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>`).join("")}</div>
        ${area("返す文", q + ".reply", 2)}${check("再視聴ボタンも表示する", q + ".offerReview")}
        ${btn("この問い返しを削除", "delRule", i + "," + j, "del")}</div>`; }).join("")}
      ${btn("問い返しを追加", "addRule", i)}
      <h4>そのほかの応答</h4>
      ${area("十分に説明できたとき", b + ".successReply", 2)}${area("「分からない」と答えたとき", b + ".unsureReply", 2)}${area("どの条件にも合わないとき", b + ".defaultReply", 2)}
      ${review("「分からない」と答えたときの再視聴区間", b + ".review")}
      <div class="card try"><label class="f" for="try-${i}"><span>この設定で判定を試す</span><textarea id="try-${i}" rows="2" placeholder="学習者の回答を入力"></textarea></label>${btn("判定する", "try", i)}<div id="tryout-${i}"></div></div>
      ${btn("この自己説明ポイントを削除", "delPoint", i, "del")}
    </div></details>`;
  };

  const render = () => {
    const shut = new Set([...document.querySelectorAll("#teacher .pt:not([open])")].map(e => e.dataset.id));
    bad.clear();
    $("teacher").innerHTML = `<div class="stick"><div><h2>教材設定</h2><span id="t-state"></span></div><div class="acts">${btn("学習画面に戻る", "back")}${btn("保存して反映", "save", "", "solid")}</div></div>
    <div class="page">
      <p class="lead">教員・研究者用の画面です。文中の数式は $ で囲みます（例：$a=2\\sqrt6$）。保存すると、学習は最初からになります。</p>
      <div id="t-errors" role="alert"></div>
      <section><h3>基本情報</h3><div class="cols two">${text("単元名", "subject")}${text("教材タイトル", "title")}</div>${text("教材ID", "id", "ログに記録されます。半角英数字")}
        ${check("未視聴の部分への早送りを許可する（未回答の問いは越えられません）", "options.allowForwardSeek")}
        ${check("同じ問いへの過去の回答も合わせて判定する", "options.cumulative")}</section>
      <section><h3>動画</h3><p id="v-info"></p>
        <div class="acts start"><label class="line file" for="v-file">動画ファイルを選ぶ</label><input type="file" id="v-file" accept="video/mp4,video/webm,.mp4,.webm"><button type="button" class="line" data-op="demo">読み込んだ動画を外す</button></div>
        <p class="note">選ぶとすぐに切り替わり、このブラウザに保存されます。動画は外部に送信されません。設定ファイル（JSON）には含まれないため、別の端末では読み込み直してください。</p>
        <div class="cols two"><label class="f" for="v-deck"><span>動画がないときの映像</span><select id="v-deck" data-p="video.demoDeck">${Object.entries(KG.demoDecks).map(([k, d]) => `<option value="${k}" ${D.video.demoDeck === k ? "selected" : ""}>${d.label}</option>`).join("")}</select></label>${D.video.demoDeck === "generic" ? num("仮映像の長さ（秒）", "video.demoDuration", 10, 7200) : ""}</div>
        ${text("動画の場所（任意）", "video.src", "サイトに動画を置いて公開する場合に指定します。例：video/lesson.mp4 または https:// のURL")}</section>
      <section><h3>チャプター</h3>${D.chapters.map((c, i) => `<div class="chrow">${time("開始時間", `chapters.${i}.start`)}${text("チャプター名", `chapters.${i}.title`)}${btn("削除", "delCh", i, "del")}</div>`).join("")}${btn("チャプターを追加", "addCh")}</section>
      <section><h3>自己説明ポイント</h3>${D.points.map(pointForm).join("") || `<p class="note">まだありません。追加しない場合、動画は止まらずに再生されます。</p>`}${btn("自己説明ポイントを追加", "addPoint")}</section>
      <section><h3>設定ファイル</h3><div class="acts start">${btn("JSONを書き出す", "export")}<label class="line file" for="j-file">JSONを読み込む</label><input type="file" id="j-file" accept=".json,application/json">${btn("配布時の教材に戻す", "defaults")}</div></section>
    </div>`;
    document.querySelectorAll("#teacher .pt").forEach(e => { if (shut.has(e.dataset.id)) e.open = false; });
    videoChanged(); state();
  };

  const videoChanged = () => {
    const el = $("v-info"); if (!el || !D) return;
    const v = KG.video.info;
    el.textContent = v.kind === "video" ? `使用中：${v.name}${v.duration ? `（${KG.mmss(v.duration)}）` : "（読み込み中）"}` : `使用中：デモ映像（${KG.mmss(v.duration)}）${D.video.fileName ? `。この教材は「${D.video.fileName}」を使う設定です。動画ファイルを選んでください。` : ""}`;
  };

  const validate = () => {
    const e = [], len = KG.video.info.kind === "video" ? KG.video.info.duration : 0;
    if (bad.size) e.push("時間は「01:05」のように 分:秒 で入力してください。");
    if (!D.title.trim()) e.push("教材タイトルを入力してください。");
    if (!/^[\w-]+$/.test(D.id)) e.push("教材IDは半角英数字、ハイフン、アンダーバーで入力してください。");
    if (!D.chapters.length) e.push("チャプターを1つ以上追加してください。");
    const ids = D.points.map(p => p.id), times = D.points.map(p => p.time);
    if (new Set(ids).size < ids.length) e.push("自己説明ポイントIDが重複しています。");
    if (new Set(times).size < times.length) e.push("同じ時間に複数の自己説明ポイントがあります。");
    D.points.forEach((p, i) => {
      const n = `問い${i + 1}：`;
      if (!/^[\w-]+$/.test(p.id)) e.push(n + "IDは半角英数字、ハイフン、アンダーバーで入力してください。");
      if (!p.question.trim()) e.push(n + "発問を入力してください。");
      if (!p.aspects.some(a => a.required && a.keywords.trim())) e.push(n + "必須の観点を1つ以上設け、キーワードを入力してください。");
      if (!p.modelAnswer.trim()) e.push(n + "模範解答を入力してください。");
      if (p.time <= 0) e.push(n + "自動停止する時間は 0秒より後にしてください。");
      if (len && p.time > len) e.push(n + `自動停止する時間が動画の長さ（${KG.mmss(len)}）を超えています。`);
      for (const [r, w] of [[p.review, "「分からない」のとき"], ...p.aspects.filter(a => a.required).map(a => [a.review, a.label])])
        if ((r.start || r.end) && r.end <= r.start) e.push(n + `再視聴区間（${w}）の終了は開始より後にしてください。`);
    });
    return e;
  };

  const nextId = (pre, list) => { let i = 1; while (list.some(x => x.id === pre + i)) i++; return pre + i; };
  const newAspect = l => ({ id: nextId("a", l), label: "", required: true, keywords: "", hint: "", review: { label: "", start: 0, end: 0 } });
  const [I, J] = [a => +a.split(",")[0], a => +a.split(",")[1]];
  const ops = {
    back: () => KG.app.show("learn"),
    async save() {
      const e = validate();
      $("t-errors").innerHTML = e.length ? `<b>保存できませんでした</b><ul>${e.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
      if (e.length) return $("t-errors").scrollIntoView({ block: "center" });
      if (KG.video.info.kind === "video" && !KG.video.info.name.includes(D.video.src || "\0")) D.video.fileName = KG.video.info.name;
      D = KG.normalizeLesson(D); dirty = false; store.del("draft");
      await KG.app.applyLesson(clone(D)); KG.app.show("learn"); toast("教材設定を反映しました。");
    },
    addCh() { D.chapters.push({ id: nextId("ch", D.chapters), title: "", start: 0 }); },
    delCh(a) { D.chapters.splice(+a, 1); },
    addPoint() {
      D.points.push({ id: nextId("SE", D.points), time: 0, question: "", subgoal: "", modelAnswer: "", maxTurns: 5, successReply: "その通りです。操作の目的を説明できています。", unsureReply: "関連する場面をもう一度確認してみましょう。", defaultReply: "考えを書いてくれましたね。その操作で何が分かるようになったかに注目して、もう一度説明してみましょう。", review: { label: "", start: 0, end: 0 }, aspects: [newAspect([])], rules: [] });
    },
    async delPoint(a) { if (!await KG.ask(`問い${+a + 1}を削除しますか。`, "削除する")) return false; D.points.splice(+a, 1); },
    addAspect(a) { const l = D.points[+a].aspects; l.push(newAspect(l)); },
    delAspect(a) { const p = D.points[I(a)], [x] = p.aspects.splice(J(a), 1); p.rules.forEach(r => delete r.when[x.id]); },
    addRule(a) { D.points[+a].rules.push({ name: "", when: {}, reply: "", offerReview: false }); },
    delRule(a) { D.points[I(a)].rules.splice(J(a), 1); },
    try(a) {
      const v = $("try-" + a).value.trim(); if (!v) return false;
      const r = KG.mockEvaluate({ point: D.points[+a], answer: v });
      $("tryout-" + a).innerHTML = `<p><b>${{ sufficient: "十分", partial: "不足あり", unsure: "分からない" }[r.level]}</b>　${KG.rich(r.reply)}</p>${r.review ? `<p>再視聴：${esc(r.review.label)}　${KG.mmss(r.review.start)}～${KG.mmss(r.review.end)}</p>` : ""}<ul>${r.trace.map(t => `<li>${esc(t)}</li>`).join("")}</ul>`;
      return false;
    },
    async demo() { await KG.app.clearVideo(); D.video.fileName = ""; videoChanged(); return false; },
    async export() { await KG.saveFile((D.id || "lesson") + ".json", JSON.stringify(D, null, 2)); return false; },
    async defaults() { if (!await KG.ask("編集中の内容を、配布時の教材に置き換えますか。", "置き換える")) return false; D = clone(KG.baseLesson); }
  };
  const passive = ["back", "save"];

  $("teacher").addEventListener("click", async e => {
    const b = e.target.closest("[data-op]"); if (!b) return;
    const op = b.dataset.op, r = await ops[op](b.dataset.arg);
    if (r === false || passive.includes(op)) return;
    render(); touch();
  });
  $("teacher").addEventListener("input", e => {
    const el = e.target;
    if (el.dataset.when) { const [i, j, k] = el.dataset.when.split(","), w = D.points[i].rules[j].when; el.value ? (w[k] = el.value) : delete w[k]; return touch(); }
    const p = el.dataset.p; if (!p) return;
    const k = el.dataset.k;
    if (k === "time") {
      const t = KG.parseTime(el.value);
      el.setAttribute("aria-invalid", t === null);
      if (t === null) { bad.add(p); return state(); }
      bad.delete(p); set(p, t);
    } else if (k === "num") { if (el.value !== "" && +el.value >= +el.min && +el.value <= +el.max) set(p, +el.value); }
    else set(p, k === "bool" ? el.checked : el.value);
    touch();
  });
  $("teacher").addEventListener("change", async e => {
    const el = e.target;
    if (el.dataset.p === "video.demoDeck" || /aspects\.\d+\.(required|label)$/.test(el.dataset.p || "")) { if (!bad.size) render(); return; }
    if (el.id === "v-file" && el.files[0]) {
      const f = el.files[0]; el.value = "";
      const kept = await KG.app.setVideo(f);
      D.video.fileName = f.name; touch(); videoChanged();
      toast(kept ? "動画を読み込みました。" : "動画を読み込みました。容量の都合で保存できないため、次回は読み込み直してください。");
    }
    if (el.id === "j-file" && el.files[0]) {
      const f = el.files[0]; el.value = "";
      try {
        D = KG.normalizeLesson(JSON.parse(await f.text()));
        render(); touch(); toast("設定を読み込みました。内容を確認し、「保存して反映」を押してください。");
      } catch (x) { toast("読み込めませんでした。" + (x instanceof SyntaxError ? "JSONの書式に誤りがあります。" : x.message)); }
    }
  });

  KG.teacher = {
    open() {
      if (!dirty) {
        const d = store.get("draft");
        try { D = KG.normalizeLesson(d || KG.lesson); dirty = !!d; } catch { D = clone(KG.lesson); }
      }
      render();
    },
    videoChanged
  };
}
