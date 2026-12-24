/* e2e.js  試用モード（?sandbox=1）の実際の画面を自動操作する。通常の記録や設定には触れない */
(async () => {
  let ok = 0, ng = 0; const f = document.getElementById("f");
  const t = (name, pass, got) => { pass ? ok++ : ng++; const li = document.createElement("li"); li.textContent = (pass ? "成功　" : "失敗　") + name + (pass || got === undefined ? "" : "　実際: " + JSON.stringify(got)); if (!pass) li.className = "ng"; document.getElementById("out").append(li); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { try { const v = fn(); if (v) return v; } catch {} await wait(50); } return false; };
  const wipe = () => Object.keys(localStorage).filter(k => k.startsWith("kgtest.")).forEach(k => localStorage.removeItem(k));
  let W, $, K; const errors = [];
  const open = async clean => {
    f.src = "about:blank"; await wait(150);
    if (clean) wipe(); // 前の画面が閉じるときに保存した内容も消す
    f.src = "../index.html?sandbox=1&t=" + Date.now();
    await until(() => f.contentWindow.KG?.app && f.contentDocument.querySelector("#chapters button"));
    W = f.contentWindow; K = W.KG; $ = id => W.document.getElementById(id);
    W.addEventListener("error", e => errors.push(e.message)); await wait(200);
  };
  const q = s => W.document.querySelector(s);
  const send = async text => { const n = q("#history").querySelectorAll(".msg.ai").length; $("answer").value = text; $("answer").dispatchEvent(new W.Event("input")); $("send").click(); return until(() => !q(".wait") && q("#history").querySelectorAll(".msg.ai").length > n && !$("history").textContent.includes("回答を読んでいます")); };
  const playTo = async (from, cond) => { K.video.jump(from); K.video.play(); return until(cond); };
  const events = () => K.log.sessions().slice(-1)[0]?.rows || [];
  const last = () => [...W.document.querySelectorAll("#history .msg.ai")].pop().textContent;
  const before = JSON.stringify(Object.entries(localStorage).filter(([k]) => !k.startsWith("kgtest.")).sort());
  const parse = csv => { const rows = [[""]]; let quote = false; const s = csv.slice(1); for (let i = 0; i < s.length; i++) { const c = s[i], r = rows[rows.length - 1]; if (quote) { if (c === '"' && s[i + 1] === '"') { r[r.length - 1] += c; i++; } else if (c === '"') quote = false; else r[r.length - 1] += c; } else if (c === '"') quote = true; else if (c === ",") r.push(""); else if (c === "\r") { i++; rows.push([""]); } else r[r.length - 1] += c; } rows.pop(); return rows; };

  await open(true);
  t("最初は問いが出ていない", $("question").hidden && $("answer").disabled);
  $("seek").value = 100; $("seek").dispatchEvent(new W.Event("input")); $("seek").dispatchEvent(new W.Event("change")); await wait(200);
  t("問いを越えて早送りできない", K.video.time <= 38.05, K.video.time);
  await open(true);
  t("指定時間で自動停止し、問いが出る", await playTo(36.5, () => !$("question").hidden) && K.video.paused && Math.abs(K.video.time - 38) < 0.1, K.video.time);
  $("play").click(); await wait(300);
  t("回答前は再生できない", K.video.paused && K.video.time <= 38.1);
  t("初回はヒントも模範解答も出さない", !q("#history .msg") && !q("[data-review]"));
  const key = (o) => $("answer").dispatchEvent(new W.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...o }));
  $("answer").value = "変換中"; $("answer").dispatchEvent(new W.Event("input")); key({ ctrlKey: true, isComposing: true }); key({}); await wait(150);
  t("日本語変換中のEnterと通常のEnterでは送信しない", !q("#history .msg"));
  await send("正弦定理を使うため");
  t("E1だけの回答に、E2を問い返す", last().includes("どのような情報がそろいますか"), last());
  $("answer").value = "書きかけの文"; $("answer").dispatchEvent(new W.Event("input"));
  await open();
  t("再読み込みしても、対話と書きかけの文が残る", !$("question").hidden && $("history").textContent.includes("正弦定理を使うため") && $("answer").value === "書きかけの文");
  /* 推薦による再視聴 */
  await send("分からない");
  t("「分からない」で、理由と時間つきの再視聴を勧める", !!q("[data-review]") && q(".rcard").textContent.includes("ため") && /00:10～00:25/.test(q(".rcard").textContent));
  $("answer").value = "再視聴の前に書いた文"; $("answer").dispatchEvent(new W.Event("input"));
  const n = W.document.querySelectorAll("#history .msg").length;
  q("[data-review]").click(); await wait(400);
  t("再視聴中であることを、理由と残り時間とともに示す", !$("review-tag").hidden && $("review-why").textContent !== "" && $("review-left").textContent.includes("秒"));
  t("再視聴中は送信できない", $("send").disabled);
  t("区間の終わりで自動停止し、元の問いに戻る", await playTo(24.3, () => $("review-tag").hidden) && K.video.paused && Math.abs(K.video.time - 38) < 0.1, K.video.time);
  t("対話の履歴と入力中の文が残る", W.document.querySelectorAll("#history .msg").length === n + 1 && $("answer").value === "再視聴の前に書いた文");
  q("[data-review]").click(); await wait(400); await open();
  t("再視聴中に再読み込みすると、元の問いに戻り、終了も記録される", Math.abs(K.video.time - 38) < 0.1 && $("review-tag").hidden && events().filter(r => r.type === "review_end").length === 2, K.video.time);
  /* 自発的な再視聴 */
  K.video.jump(20); K.video.play(); await wait(1700); K.video.pause(); await wait(200);
  t("自発的な再視聴を、推薦と区別して記録する", events().some(r => r.type === "self_review_start") && events().filter(r => r.type === "review_start").length === 2);
  await send("辺cと角Cの組がそろうと正弦定理が使えるから");
  t("十分な説明で完了し、続きのボタンが出る", !!q("[data-go]") && !q(".model"));
  t("学習画面に得点や研究用語を出さない", !/完全性|理由づけ|正確性|関連性|\d点|Level|E1|E2/.test($("learn").innerText));
  const A = events().filter(r => r.type === "answer");
  t("回答の直前の再視聴を、推薦と自発に分けて記録する", A[2]?.reviewedBefore.recommended && A[2].reviewedBefore.self && !A[1].reviewedBefore.recommended, A.map(r => r.reviewedBefore));
  q("[data-go]").click(); await wait(500);
  t("続きから再生する", !K.video.paused && K.video.time > 38);
  t("2つ目の問いで停止する", await playTo(60.8, () => $("q-head").textContent === "問い2") && Math.abs(K.video.time - 62) < 0.1);
  for (const a of ["公式だから", "うーん", "=1+1, \"引用\"\n改行"]) await send(a);
  t("最大3回で、説明の例を確認してから進む", !!q(".model") && q("[data-go]").textContent.includes("確認"));
  q("[data-go]").click(); await wait(300);
  t("最後まで見ると完了画面になる", await playTo(109, () => !$("done").hidden) && $("done").textContent.includes("説明の例"));
  /* ログ */
  const ans = parse(K.log.answersCsv()), vid = parse(K.log.videoCsv()), sum = parse(K.log.summaryCsv()), col = (T, r, c) => T[r][T[0].indexOf(c)];
  t("CSVはBOM付きで、全行の列数がそろう", [K.log.answersCsv(), K.log.videoCsv(), K.log.summaryCsv()].every(c => c.charCodeAt(0) === 0xFEFF) && [ans, vid, sum].every(T => T.every(r => r.length === T[0].length)));
  t("CSVの列名が重複しない", [ans, vid, sum].every(T => new Set(T[0]).size === T[0].length));
  t("回答ごとに1行ある", ans.length === 7, ans.length);
  t("単独と累積の評価が別の列にある", col(ans, 3, "単独_合計") === "4" && col(ans, 1, "累積_完全性") === "1" && col(ans, 2, "累積_完全性") === "1" && col(ans, 2, "単独_完全性") === "0");
  t("改行と引用符を含む回答を保ち、数式として実行されない", col(ans, 6, "学習者の回答") === "'=1+1, \"引用\"\n改行", col(ans, 6, "学習者の回答"));
  t("自力での到達と、模範解答の確認後を区別する", col(sum, 1, "SE1_終了理由") === "支援を受けて自分で到達" && col(sum, 1, "SE2_終了理由") === "模範解答を確認して進行");
  t("再視聴の回数を、推薦と自発に分けて集計する", col(sum, 1, "推薦による再視聴回数") === "2" && +col(sum, 1, "自発的な再視聴回数") >= 1);
  const J = JSON.parse(K.log.json());
  t("JSONに原文と教材設定が残り、再評価できる", J.sessions[0].events.filter(e => e.type === "answer")[5].answer.startsWith("=1+1") && J.lessons[J.sessions[0].lessonHash].points[0].expectations.length === 2);
  /* 研究者用画面 */
  K.app.show("research");
  t("研究者用画面に、判定・根拠・支援理由が出る", ["正確性", "根拠の記述", "選択理由", "回答1", "累積"].every(x => $("research").textContent.includes(x)));
  K.app.show("logs");
  t("ログ画面が開く", $("logs").textContent.includes("学習者ごとの集計"));
  /* 教員設定 */
  K.app.show("teacher");
  const go = async x => { q(`#teacher [data-op=tab][data-arg=${x}]`).click(); await wait(50); }, put = (p, v) => { const e = q(`[data-p="${p}"]`); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new W.Event("input", { bubbles: true })); e.dispatchEvent(new W.Event("change", { bubbles: true })); };
  let tabs = true; for (const x of ["points", "support", "conditions", "data", "basic"]) { await go(x); tabs &&= q("#teacher section") !== null; }
  t("設定のすべてのタブが開く", tabs);
  await go("points");
  q("[data-op=addItem][data-arg='0,expectations']").click(); await wait(50);
  t("説明要素を追加すると、次の番号になる", q("#teacher").textContent.includes("E3を削除"));
  q("[data-op=save]").click(); await wait(100);
  t("未入力のままでは保存できない", $("t-errors").textContent.includes("E3"));
  q("[data-op=delItem][data-arg='0,2,expectations']").click(); await until(() => $("ask").open); $("ask-ok").click();
  t("説明要素を削除できる", await until(() => !q("#teacher").textContent.includes("E3を削除")));
  $("try-0").value = "正弦定理を使うため\n辺cとその対角Cの組"; q("[data-op=try][data-arg='0']").click(); await wait(200);
  t("設定画面で累積の判定を試せる", $("tryout-0").textContent.includes("充足 E1、E2"), $("tryout-0").textContent);
  put("points.0.time", "00:30"); put("points.0.expectations.1.ask", "変更した問い返し");
  await go("support"); put("support.maxTurns", "2");
  await go("conditions"); put("conditions.model", false); put("conditions.label", "テスト条件");
  q("[data-op=save]").click(); await until(() => !$("learn").hidden); await wait(200);
  t("変更した停止時間が反映される", await playTo(28.8, () => !$("question").hidden) && Math.abs(K.video.time - 30) < 0.1, K.video.time);
  await send("正弦定理を使うため");
  t("変更した問い返しが反映される", last().includes("変更した問い返し"), last());
  await send("正弦定理を使うため");
  t("変更した最大回数と、模範解答OFFが反映される", !!q("[data-go]") && !q(".model"));
  t("条件名がログに残る", K.log.sessions().slice(-1)[0].meta.conditions.label === "テスト条件");
  t("以前のセッションのログが残る", K.log.sessions().length === 2);
  /* 自己説明OFF */
  const off = JSON.parse(JSON.stringify(K.lesson)); off.conditions.selfExplanation = false;
  await K.app.applyLesson(K.normalizeLesson(off)); K.app.show("learn");
  t("自己説明OFFでは、止まらずに再生する", await playTo(29.3, () => K.video.time > 31) && $("question").hidden);
  /* 処理中の再読み込み */
  await K.app.applyLesson(K.normalizeLesson(K.DEFAULT_LESSON)); K.app.show("learn");
  await playTo(37, () => !$("question").hidden);
  $("answer").value = "送信直後に閉じる"; $("answer").dispatchEvent(new W.Event("input")); $("send").click();
  await open();
  t("応答前に閉じた回答は、入力欄に戻る", $("answer").value === "送信直後に閉じる" && !q("#history .msg"));
  t("通常の保存データを変更していない", before === JSON.stringify(Object.entries(localStorage).filter(([k]) => !k.startsWith("kgtest.")).sort()));
  t("画面でエラーが起きていない", !errors.length && $("fatal").hidden, errors);
  f.src = "about:blank"; await wait(200); wipe();
  document.getElementById("sum").textContent = ng ? `${ng}件失敗（成功 ${ok}件）` : `すべて成功（${ok}件）`;
})().catch(e => { document.getElementById("sum").textContent = "テストを最後まで実行できませんでした: " + e.stack; });
