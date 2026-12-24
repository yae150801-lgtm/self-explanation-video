/* =====================================================================
 * teacher-view.js  教材設定画面
 * 編集中の内容は下書き D に置き、「保存して反映」で学習画面に渡す。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, store, toast } = KG;
  let D = null, bad = new Set(), dirty = false, tab = "basic", moved = false;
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
  const pick = (label, p, options, note = "") => `<label class="f" for="${id(p)}"><span>${label}</span><select id="${id(p)}" data-p="${p}" ${options.some(o => typeof o[0] === "number") ? 'data-k="num"' : ""}>${options.map(([v, l]) => `<option value="${esc(v)}" ${get(p) === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>${note && `<small>${note}</small>`}</label>`;
  const review = (title, p) => `<fieldset class="rv"><legend>${title}</legend>${text("場面の名前", p + ".label")}${time("開始", p + ".start")}${time("終了", p + ".end")}${text("見直す理由（「～ため」で終える）", p + ".reason")}</fieldset>`;

  /* ---- 自己説明ポイント ---- */
  const itemCard = (kind, i, j, x) => {
    const q = `points.${i}.${kind}.${j}`, M = kind === "misconceptions";
    return `<div class="card"><h5>${esc(x.id)}</h5>
      ${text(M ? "誤概念の内容" : "必要な説明要素", q + ".label")}
      ${area("判定のキーワード", q + ".keywords", 3)}
      ${area(M ? "この誤りへの問い返し" : "この要素が不足しているときの問い返し（Level 1）", q + ".ask", 2)}${area("具体的なヒント（Level 2）", q + ".hint", 2)}
      ${review("再視聴区間（Level 3）", q + ".review")}
      ${btn(`${esc(x.id)}を削除`, "delItem", `${i},${j},${kind}`, "del")}</div>`;
  };
  const relationCard = (i, j, r) => {
    const q = `points.${i}.relations.${j}`, opts = D.points[i].expectations.map(e => [e.id, `${e.id}　${e.label || "（未入力）"}`]);
    return `<div class="card"><h5>${esc(r.id)}</h5>
      <div class="cols two">${pick("この要素が満たされることで", q + ".from", opts)}${pick("この要素が可能になる", q + ".to", opts)}</div>
      ${text("関係の説明", q + ".label")}
      ${area("要素はそろったが、つながりが説明されていないときの問い返し（Level 1）", q + ".ask", 2)}${area("具体的なヒント（Level 2）", q + ".hint", 2)}
      ${review("再視聴区間（Level 3）", q + ".review")}
      ${btn(`${esc(r.id)}を削除`, "delItem", `${i},${j},relations`, "del")}</div>`;
  };
  const pointForm = (p, i) => {
    const b = `points.${i}`;
    return `<details class="pt" data-id="${esc(p.id)}" ${i ? "" : "open"}><summary><b>問い${i + 1}</b><span>${KG.timeText(p.time)}　${esc(KG.plain(p.question)) || "（発問が未入力）"}</span></summary><div class="in">
      <div class="cols">${text("発問ID", b + ".id", "ログに記録されます。半角英数字")}${time("自動停止する時間", b + ".time")}${num("最大対話回数", b + ".maxTurns", 0, 20)}</div><p class="note">最大対話回数を0にすると、「支援と評価」の共通の回数を使います。</p>
      ${area("発問", b + ".question", 2)}
      ${text("対象となる操作", b + ".operation")}
      <div class="cols two">${text("操作の下位目標", b + ".subgoal")}${text("上位の目的", b + ".goal")}</div>
      ${area("模範的な自己説明", b + ".modelAnswer", 3)}
      <h4>必要な説明要素</h4>
      <p class="note">キーワードは、「、」で区切るとどれか1つ、改行するとすべての行が必要です。「!」で始まる行の語があると不一致になります。「または」だけの行で、別の組み合わせを書けます。</p>
      ${p.expectations.map((x, j) => itemCard("expectations", i, j, x)).join("")}${btn("説明要素を追加", "addItem", i + ",expectations")}
      <h4>要素のつながり</h4>
      <p class="note">要素がそろうことと、つながりを文章で説明することは、別々に評価します。</p>
      ${p.relations.map((x, j) => relationCard(i, j, x)).join("")}${p.expectations.length > 1 ? btn("つながりを追加", "addItem", i + ",relations") : `<p class="note">説明要素を2つ以上にすると追加できます。</p>`}
      <h4>想定される誤概念</h4>
      ${p.misconceptions.map((x, j) => itemCard("misconceptions", i, j, x)).join("")}${btn("誤概念を追加", "addItem", i + ",misconceptions")}
      <h4>正しいが、問いの答えになっていない説明</h4>
      <div class="card">${text("内容", b + ".offTopic.label")}${area("判定のキーワード", b + ".offTopic.keywords", 2)}${area("問い返し（Level 1）", b + ".offTopic.ask", 2)}${area("具体的なヒント（Level 2）", b + ".offTopic.hint", 2)}</div>
      <h4>そのほかの応答</h4>
      ${text("目的に触れていると判断する語", b + ".purposeKeywords", "要素はなくても、関連性があると判断する手がかりです。")}
      ${area("十分に説明できたとき", b + ".replies.success", 2)}${area("「分からない」と答えたとき", b + ".replies.unsure", 2)}${area("必要な要素が1つもないとき", b + ".replies.noElement", 2)}
      ${review("要素ごとの区間がないとき、または「分からない」と答えたときの再視聴区間", b + ".review")}
      <div class="card try"><h5>判定を試す</h5><label class="f" for="try-${i}"><span>学習者の回答（1行が1回分の回答）</span><textarea id="try-${i}" rows="3" placeholder="正弦定理を使うため&#10;辺cとその対角Cの組"></textarea></label>${btn("判定する", "try", i)}<div id="tryout-${i}"></div></div>
      ${btn("この自己説明ポイントを削除", "delPoint", i, "del")}
    </div></details>`;
  };

  /* ---- タブごとの内容 ---- */
  const TABS = {
    basic: ["基本情報", () => `<section><h3>教材</h3><div class="cols two">${text("単元名", "subject")}${text("教材名", "title")}${text("教材ID", "id", "ログに記録されます。半角英数字")}${text("教材バージョン", "version", "内容を変えたら更新してください。ログに記録されます。")}</div>
        ${check("未視聴の部分への早送りを許可する（未回答の問いは越えられません）", "options.allowForwardSeek")}</section>
      <section><h3>動画</h3><p id="v-info"></p>
        <div class="acts start"><label class="line file" for="v-file">動画ファイルを選ぶ</label><input type="file" id="v-file" accept="video/mp4,video/webm,.mp4,.webm"><button type="button" class="line" data-op="demo">読み込んだ動画を外す</button></div>
        <p class="note">選ぶとすぐに切り替わり、このブラウザに保存されます。動画は外部に送信されません。設定ファイル（JSON）には含まれないため、別の端末では読み込み直してください。</p>
        <div class="cols two"><label class="f" for="v-deck"><span>動画がないときの映像</span><select id="v-deck" data-p="video.demoDeck">${Object.entries(KG.demoDecks).map(([k, d]) => `<option value="${k}" ${D.video.demoDeck === k ? "selected" : ""}>${d.label}</option>`).join("")}</select></label>${D.video.demoDeck === "generic" ? num("仮映像の長さ（秒）", "video.demoDuration", 10, 7200) : ""}</div>
        ${text("動画の場所（任意）", "video.src", "サイトに動画を置いて公開する場合に指定します。例：video/lesson.mp4 または https:// のURL")}</section>
      <section><h3>チャプター</h3>${D.chapters.map((c, i) => `<div class="chrow">${time("開始時間", `chapters.${i}.start`)}${text("チャプター名", `chapters.${i}.title`)}${btn("削除", "delCh", i, "del")}</div>`).join("")}${btn("チャプターを追加", "addCh")}</section>`],
    points: ["自己説明ポイント", () => `<section><h3>自己説明ポイント</h3>${D.points.map(pointForm).join("") || `<p class="note">まだありません。追加しない場合、動画は止まらずに再生されます。</p>`}${btn("自己説明ポイントを追加", "addPoint")}</section>`],
    support: ["支援と評価", () => `<section><h3>対話と支援の進め方</h3>
        <div class="cols two">${num("最大対話回数（共通）", "support.maxTurns", 1, 20)}${text("支援の段階の順", "support.sequence", "1：問い返し　2：ヒント　3：再視聴。例：1,2,3 や 1,3")}</div>
        ${pick("支援と終了を決める評価", "support.basis", [["cumulative", "これまでの回答を合わせた累積評価"], ["single", "今回の回答だけの評価"]])}
        ${check("「分からない」や誤りのときは、最初から再視聴を勧める", "support.earlyReview")}${check("ヒントにも再視聴ボタンを付ける", "support.reviewWithHint")}</section>
      <section><h3>終了条件</h3><p class="note">すべてを満たすと、模範解答を出さずに続きの動画へ進みます。合計点は使いません。</p>
        <div class="cols two">${pick("正確性", "support.end.accuracy", [["correct", "「正しい」と判定された"], ["notError", "誤りがない（判定不能でもよい）"]])}${pick("完全性", "support.end.completeness", [[2, "2点"], [1, "1点以上"], [0, "問わない"]])}
        ${pick("理由づけ", "support.end.justification", [[2, "2点"], [1, "1点以上"], [0, "問わない"]])}</div>${check("「関連あり」と判定されること", "support.end.relevance")}</section>
      <section><h3>評価基準</h3><p class="note">暫定の基準です。変更したら、評価基準バージョンも変えてください。説明文は研究者用の画面と、将来の生成AIへの指示に使います。</p>
        ${text("評価基準バージョン", "rubric.version")}
        <h4>診断（得点にしない）</h4>${area("正確性の基準", "rubric.accuracy", 2)}${area("関連性の基準", "rubric.relevance", 2)}
        <h4>完全性</h4>${num("2点に必要な要素の数", "rubric.completeness.fullCount", 0, 20)}<p class="note">0は「すべて」です。</p>${[2, 1, 0].map(n => text(n + "点の基準", "rubric.completeness.descriptions." + n)).join("")}
        <h4>理由づけ</h4>${num("2点に必要なつながりの数", "rubric.justification.relationCount", 0, 20)}<p class="note">0は「すべて」です。</p>${[2, 1, 0].map(n => text(n + "点の基準", "rubric.justification.descriptions." + n)).join("")}
        ${area("理由やつながりを表す語（模擬AI用）", "rubric.justification.connectives", 3)}${area("説明の後半に必要な動詞など（模擬AI用）", "rubric.justification.predicates", 2)}</section>`],
    conditions: ["実験条件", () => `<section><h3>実験条件</h3><p class="note">動画と画面は変えずに、支援だけを切り替えます。条件はセッションごとにログへ記録されます。</p>
        ${text("条件名", "conditions.label", "例：統制群、支援あり群。学習者には表示しません。")}
        ${check("自己説明プロンプト：動画を止めて問いを出す", "conditions.selfExplanation")}<p class="note">OFFにすると、問いを出さず動画だけを流します。以下の設定は使いません。</p>
        ${check("自動評価：回答を評価する", "conditions.evaluation")}<p class="note">OFFにすると、回答を記録し、応答は返さず続きへ進みます。以下の設定は使いません。</p>
        ${check("適応的な問い返し：不足に応じて問い返す", "conditions.adaptive")}<p class="note">OFFにすると、内容によらない問い返しをします。ヒントと再視聴の提案も出ません。</p>
        ${check("ヒントの提示", "conditions.hints")}${check("再視聴支援：関連する場面を勧める", "conditions.review")}${check("模範解答の提示（最大回数に達したときと、学習完了画面）", "conditions.model")}</section>`],
    data: ["データ管理", () => `<section><h3>設定ファイル</h3><div class="acts start">${btn("JSONを書き出す", "export")}<label class="line file" for="j-file">JSONを読み込む</label><input type="file" id="j-file" accept=".json,application/json">${btn("配布時の教材に戻す", "defaults")}</div><p class="note">Ver.1で書き出したJSONも読み込めます。</p></section>
      <section><h3>学習ログ</h3><p class="note">CSVとJSONの書き出しは、学習ログ画面で行います。</p>${btn("学習ログを開く", "logs")}</section>`]
  };

  const render = () => {
    const pts = [...document.querySelectorAll("#teacher .pt")], opened = pts.length ? new Set(pts.filter(e => e.open).map(e => e.dataset.id)) : null, known = new Set(pts.map(e => e.dataset.id));
    bad.clear();
    $("teacher").innerHTML = `<div class="stick"><div><h2>教材設定</h2><span id="t-state"></span></div><div class="acts">${btn("学習画面に戻る", "back")}${btn("保存して反映", "save", "", "solid")}</div>
      <nav class="tabs" aria-label="設定の種類">${Object.entries(TABS).map(([k, [l]]) => `<button type="button" data-op="tab" data-arg="${k}" ${k === tab ? 'aria-current="page"' : ""}>${l}</button>`).join("")}</nav></div>
    <div class="page">
      <p class="lead">教員・研究者用の画面です。文中の数式は $ で囲みます（例：$a=2\\sqrt6$）。保存すると、学習は最初からになります。</p>
      ${moved ? `<p class="notice">Ver.1の設定を、Ver.2の形式に変換して表示しています。説明要素、つながり、誤概念を確認してください。元の設定は残っています。</p>` : ""}
      <div id="t-errors" role="alert"></div>${TABS[tab][1]()}</div>`;
    if (opened) document.querySelectorAll("#teacher .pt").forEach(e => { e.open = opened.has(e.dataset.id) || !known.has(e.dataset.id); });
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
    if (!D.title.trim()) e.push("教材名を入力してください。");
    if (!/^[\w-]+$/.test(D.id)) e.push("教材IDは半角英数字、ハイフン、アンダーバーで入力してください。");
    if (!D.chapters.length) e.push("チャプターを1つ以上追加してください。");
    if (!/[1-3１-３]/.test(D.support.sequence)) e.push("支援の段階の順は、1、2、3を使って入力してください。");
    const ids = D.points.map(p => p.id), times = D.points.map(p => p.time);
    if (new Set(ids).size < ids.length) e.push("発問IDが重複しています。");
    if (new Set(times).size < times.length) e.push("同じ時間に複数の自己説明ポイントがあります。");
    D.points.forEach((p, i) => {
      const n = `問い${i + 1}：`;
      if (!/^[\w-]+$/.test(p.id)) e.push(n + "発問IDは半角英数字、ハイフン、アンダーバーで入力してください。");
      if (!p.question.trim()) e.push(n + "発問を入力してください。");
      if (!p.modelAnswer.trim()) e.push(n + "模範的な自己説明を入力してください。");
      if (!p.expectations.length) e.push(n + "必要な説明要素を1つ以上追加してください。");
      for (const x of [...p.expectations, ...p.misconceptions]) if (!x.label.trim() || !x.keywords.trim()) e.push(n + `${x.id}の内容と、判定のキーワードを入力してください。`);
      for (const r of p.relations) if (r.from === r.to) e.push(n + `${r.id}には、異なる2つの要素を選んでください。`);
      if (p.time <= 0) e.push(n + "自動停止する時間は 0秒より後にしてください。");
      if (len && p.time > len) e.push(n + `自動停止する時間が動画の長さ（${KG.mmss(len)}）を超えています。`);
      for (const [r, w] of [[p.review, "共通"], ...[...p.expectations, ...p.misconceptions, ...p.relations].map(x => [x.review, x.id])]) {
        if ((r.start || r.end) && r.end <= r.start) e.push(n + `再視聴区間（${w}）の終了は開始より後にしてください。`);
        else if (r.end > p.time) e.push(n + `再視聴区間（${w}）は、自動停止する時間（${KG.timeText(p.time)}）までの範囲にしてください。`);
      }
    });
    return e;
  };

  /* 試し書き：保存前の設定で、複数回の回答を順に処理する。ログには残らない */
  const tryOut = async (i, lines) => {
    const L = KG.normalizeLesson(clone(D)), p = L.points.find(x => x.id === D.points[i].id) || L.points[i], rec = KG.dialogue.newRecord();
    L.conditions.evaluation = true;
    let html = "";
    for (const a of lines) {
      const { turn: t, message: m } = await KG.dialogue.respond(L, p, rec, a, { evaluate: async r => KG.mockEvaluate(r), respond: async r => KG.templateResponse(r) });
      rec.history.push({ who: "me", text: a }, m); rec.turns.push(t);
      const line = v => `${KG.log.ACC[v.accuracy.value]}・${KG.log.REL[v.relevance.value]}・完全性${v.completeness.score}・理由づけ${v.justification.score}　充足 ${KG.log.metOf(v).join("、") || "なし"}${KG.log.errOf(v).length ? "　誤概念 " + KG.log.errOf(v).join("、") : ""}`;
      html += `<li><b>${esc(a)}</b><br>単独：${line(t.single)}<br>累積：${line(t.cumulative)}<br>支援：${KG.log.KIND[t.support.kind]}（Level ${t.support.level}）。${esc(t.support.reason)}<br>応答：${KG.rich(m.text)}${t.review ? `<br>再視聴：${esc(t.review.label)}　${KG.mmss(t.review.start)}～${KG.mmss(t.review.end)}` : ""}</li>`;
      if (t.support.end) { html += `<li>終了：${KG.log.END[t.support.end]}</li>`; break; }
    }
    return `<ol>${html}</ol>`;
  };

  /* 削除した番号は使い回さない（ログの読み違いを防ぐ） */
  const nextId = (pre, list) => pre + (Math.max(0, ...list.map(x => +(x.id.match(/\d+$/)?.[0] || 0))) + 1);
  const seg = () => ({ label: "", reason: "", start: 0, end: 0 });
  const newItem = (pre, list) => ({ id: nextId(pre, list), label: "", keywords: "", ask: "", hint: "", review: seg() });
  const ops = {
    back: () => KG.app.show("learn"),
    logs: () => KG.app.show("logs"),
    tab(a) { if (bad.size) { toast("時間の入力を直してから切り替えてください。"); return false; } tab = a; render(); $("teacher").scrollTop = 0; return false; },
    async save() {
      const e = validate();
      $("t-errors").innerHTML = e.length ? `<b>保存できませんでした</b><ul>${e.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
      if (e.length) return $("t-errors").scrollIntoView({ block: "center" });
      if (KG.video.info.kind === "video" && !KG.video.info.name.includes(D.video.src || "\0")) D.video.fileName = KG.video.info.name;
      D = KG.normalizeLesson(D); dirty = moved = false; store.del("draft");
      await KG.app.applyLesson(clone(D)); KG.app.show("learn"); toast("教材設定を反映しました。");
    },
    addCh() { D.chapters.push({ id: nextId("ch", D.chapters), title: "", start: 0 }); },
    delCh(a) { D.chapters.splice(+a, 1); },
    addPoint() {
      D.points.push({
        id: nextId("SE", D.points), time: 0, maxTurns: 0, question: "", operation: "", subgoal: "", goal: "", modelAnswer: "", purposeKeywords: "",
        expectations: [newItem("E", [])], misconceptions: [], relations: [], offTopic: { label: "", keywords: "", ask: "", hint: "" },
        replies: { success: "操作の目的を説明できています。", unsure: "ここまでの内容を振り返って、もう一度考えてみましょう。", noElement: "その操作で何が分かるようになったのかに注目して、もう一度説明してみましょう。" }, review: seg()
      });
    },
    async delPoint(a) { if (!await KG.ask(`問い${+a + 1}を削除しますか。`, "削除する")) return false; D.points.splice(+a, 1); },
    addItem(a) {
      const [i, k] = a.split(","), p = D.points[+i], l = p[k];
      if (k !== "relations") return void l.push(newItem(k === "expectations" ? "E" : "M", l));
      const n = p.expectations.length, x = newItem("R", l); delete x.keywords;
      l.push({ ...x, from: p.expectations[n - 1].id, to: p.expectations[0].id });
    },
    async delItem(a) {
      const [i, j, k] = a.split(","), p = D.points[+i], x = p[k][+j];
      if (!await KG.ask(`${x.id}「${x.label || "未入力"}」を削除しますか。${k === "expectations" ? "この要素を使うつながりも削除します。" : ""}`, "削除する")) return false;
      p[k].splice(+j, 1);
      if (k === "expectations") p.relations = p.relations.filter(r => r.from !== x.id && r.to !== x.id);
    },
    async try(a) {
      const v = $("try-" + a).value.split("\n").map(x => x.trim()).filter(Boolean); if (!v.length) return false;
      $("tryout-" + a).innerHTML = await tryOut(+a, v);
      return false;
    },
    async demo() { await KG.app.clearVideo(); D.video.fileName = ""; videoChanged(); return false; },
    async export() { await KG.saveFile((D.id || "lesson") + ".json", JSON.stringify(D, null, 2)); return false; },
    async defaults() { if (!await KG.ask("編集中の内容を、配布時の教材に置き換えますか。", "置き換える")) return false; D = clone(KG.baseLesson); moved = false; }
  };
  const passive = ["back", "save", "logs"];

  $("teacher").addEventListener("click", async e => {
    const b = e.target.closest("[data-op]"); if (!b) return;
    const op = b.dataset.op, r = await ops[op](b.dataset.arg);
    if (r === false || passive.includes(op)) return;
    render(); touch();
  });
  $("teacher").addEventListener("input", e => {
    const el = e.target;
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
    if (el.dataset.p === "video.demoDeck" || /expectations\.\d+\.label$/.test(el.dataset.p || "")) { if (!bad.size) render(); return; }
    if (el.id === "v-file" && el.files[0]) {
      const f = el.files[0]; el.value = "";
      const kept = await KG.app.setVideo(f);
      D.video.fileName = f.name; touch(); videoChanged();
      toast(kept ? "動画を読み込みました。" : "動画を読み込みました。容量の都合で保存できないため、次回は読み込み直してください。");
    }
    if (el.id === "j-file" && el.files[0]) {
      const f = el.files[0]; el.value = "";
      try {
        const raw = JSON.parse(await f.text());
        D = KG.normalizeLesson(raw); moved = (raw.schema || 1) < 2;
        render(); touch(); toast("設定を読み込みました。内容を確認し、「保存して反映」を押してください。");
      } catch (x) { toast("読み込めませんでした。" + (x instanceof SyntaxError ? "JSONの書式に誤りがあります。" : x.message)); }
    }
  });

  KG.teacher = {
    open() {
      if (!dirty) {
        const d = store.get("draft");
        try { D = KG.normalizeLesson(d || KG.lesson); dirty = !!d; moved = !d && !store.get("lesson") && !!store.v1("lesson"); } catch { D = clone(KG.lesson); }
      }
      $("teacher").innerHTML = ""; render();
    },
    videoChanged
  };
}
