/* flow-e2e.js  要素別支援の教材を、試用領域（kgtest.）で実際に操作するテスト。通常の記録には触れない */
(async () => {
  let ok = 0, ng = 0;
  const line = list => (name, pass, got) => { pass ? ok++ : ng++; const li = document.createElement("li"); li.textContent = (pass ? "成功　" : "失敗　") + name + (pass || got === undefined ? "" : "　実際: " + JSON.stringify(got)); if (!pass) li.className = "ng"; document.getElementById(list).append(li); };
  const raw = await (await fetch("../problems/sine-01.json", { cache: "no-cache" })).json();
  await window.flowUnit(raw, line("out1"));
  const t = line("out2"), f = document.getElementById("f"), wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 12000) => { const end = Date.now() + ms; while (Date.now() < end) { try { const v = fn(); if (v) return v; } catch {} await wait(40); } return false; };
  const wipe = () => Object.keys(localStorage).filter(k => k.startsWith("kgtest.")).forEach(k => localStorage.removeItem(k));
  const others = () => JSON.stringify(Object.entries(localStorage).filter(([k]) => !k.startsWith("kgtest.")).sort()), before = others();
  let W, $, K; const errors = [];
  const load = async (query, hash, ready) => {
    f.src = "about:blank"; await wait(120);
    f.src = `../index.html?sandbox=1${query}&t=${Date.now()}${hash}`;
    await until(() => f.contentWindow.KG?.app && f.contentDocument.readyState === "complete"); W = f.contentWindow; K = W.KG; $ = id => W.document.getElementById(id);
    W.addEventListener("error", e => errors.push(e.message)); await until(ready || (() => K.flowApp.open)); await wait(150);
  };
  const open = async (clean = true, video = "deck") => { if (clean) { f.src = "about:blank"; await wait(120); wipe(); localStorage.setItem("kgtest.flow.video", JSON.stringify(video)); } await load("&demo=1", "#sine-01"); };
  const q = s => W.document.querySelector(s), qa = s => [...W.document.querySelectorAll(s)], btn = (s, label) => qa(s).find(b => b.textContent.includes(label));
  const type = v => { $("answer").value = v; $("answer").dispatchEvent(new W.Event("input")); }, rec = () => K.flowApp.state().rec;
  const settle = n => until(() => rec().answers > n && !K.flowApp.state().busy && !q(".wait"));
  const send = async v => { const n = rec().answers; type(v); $("send").click(); await settle(n); };
  const unknown = async () => { const n = rec().answers; $("dontknow").click(); await settle(n); };
  const rows = () => K.flowLog.sessions().slice(-1)[0]?.rows || [], ev = k => rows().filter(r => r.type === k), sup = id => rec().elements[id].supports;
  const last = () => qa("#history .msg.ai .txt").pop().textContent;
  const stopAt = async () => { K.flowApp.trigger(); return until(() => !$("question").hidden); };
  const parse = csv => { const R = [[""]]; let quote = false; const s = csv.slice(1); for (let i = 0; i < s.length; i++) { const c = s[i], r = R[R.length - 1]; if (quote) { if (c === '"' && s[i + 1] === '"') { r[r.length - 1] += c; i++; } else if (c === '"') quote = false; else r[r.length - 1] += c; } else if (c === '"') quote = true; else if (c === ",") r.push(""); else if (c === "\r") { i++; R.push([""]); } else r[r.length - 1] += c; } R.pop(); return R.slice(1).map(r => Object.fromEntries(R[0].map((h, i) => [h, r[i]]))); };

  /* 停止と問い */
  await open();
  t("デモであることと、判定がデモであることを表示する", !$("demo-tag").hidden && $("ai-notice").textContent.includes("模擬応答") && !$("demo").hidden);
  $("seek").value = 100; $("seek").dispatchEvent(new W.Event("input")); $("seek").dispatchEvent(new W.Event("change")); await wait(200);
  t("停止点を越えて先へ進めない", K.video.time <= 38.05, K.video.time);
  await open(); K.video.jump(36.8); K.video.play();
  t("停止点を通過すると一時停止し、問いを1回だけ出す", await until(() => !$("question").hidden) && K.video.paused && Math.abs(K.video.time - 38) < 0.1 && ev("problem_start").length === 1, K.video.time);
  $("play").click(); await wait(250); K.video.jump(38); await wait(150);
  t("回答前は本編が進まず、停止点も重ねて起動しない", K.video.paused && ev("problem_start").length === 1);
  t("問題の条件、見せた操作、元の問いを参照できる", ["A=45°", "C=180°", "なぜ最初に角C"].every(x => $("question").textContent.includes(x)));
  $("sym-btn").click(); t("数式の入力補助がある", ["sin", "cos", "tan", "θ", "∠", "°", "√"].every(x => btn("#symbols button", x))); btn("#symbols button", "∠").click(); t("記号を入力欄に入れられる", $("answer").value === "∠"); $("sym-btn").click();
  type("　 "); t("空白だけでは送信できない", $("send").disabled);
  const key = o => $("answer").dispatchEvent(new W.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...o }));
  type("変換中"); key({ ctrlKey: true, isComposing: true }); key({}); await wait(120); t("日本語変換中のEnterでは送信しない", rec().answers === 0 && !q("#history .msg"));

  /* T12 二重送信 */
  type("正弦定理を使うため"); $("send").click(); $("send").click(); key({ ctrlKey: true }); $("dontknow").click(); await settle(0); await wait(200);
  t("T12 二重に送信しても、回答も支援も1回だけ", rec().answers === 1 && sup("E2") === 1 && ev("judged").length === 1 && ev("turn").filter(r => r.who === "me").length === 1, [rec().answers, sup("E2")]);
  t("生徒の画面に、得点、判定、残り回数、模範解答を出さない", !/関連性|正確性|完全性|理由づけ|\d点|E1|E2|R1|残り|説明の例|c\/sin/.test(q(".right").innerText));

  /* T09 */
  await send("辺と角");
  t("T09 2回目の支援に、着眼点、区間名、時刻、2つのボタンが付く", ["着目", "辺とその対角の関係", "00:14～00:25"].every(x => q(".rcard").textContent.includes(x)) && btn(".rcard button", "該当箇所を再視聴する") && btn(".rcard button", "再視聴せずに回答する"));
  t("T09 推薦しただけでは、動画を巻き戻さない", Math.abs(K.video.time - 38) < 0.1 && K.video.paused);
  const kept = () => JSON.stringify([rec().elements, rec().lastQuestion, rec().target, rec().answers, rec().history.filter(m => m.kind !== "reask")]), same = kept(), asked = () => last().startsWith("動画で確認したことを踏まえて、辺cとどのような位置関係"); type("書きかけの文");
  const back = () => kept() === same && $("answer").value === "書きかけの文" && Math.abs(K.video.time - 38) < 0.1 && K.video.paused && $("review-tag").hidden && !$("answer").disabled;
  const watch = async () => { btn(".rcard button", "該当箇所を再視聴する").click(); return until(() => !$("review-tag").hidden && !K.video.paused); };
  await watch(); await wait(700);
  t("T09 再視聴中は送信できず、停止点の判定も働かない", $("send").disabled && K.video.time >= 14 && K.video.time < 16);
  K.video.jump(23.8); await until(() => $("review-tag").hidden, 5000);
  t("T09 完視聴：区間の終わりで止まり、直前の問いを示し直して戻る", back() && asked() && ev("replay_end").pop().result === "completed");
  const sec = ev("replay_end").pop().watchedSec; t("T09 実再生時間に、飛ばした幅を含めない", sec > 1 && sec < 4, sec);
  await watch(); await wait(400); $("review-end").click(); await wait(150);
  t("T09 途中終了：直前の問いを示し直して戻る（同じ文を重ねない）", back() && asked() && rec().history.filter(m => m.kind === "reask").length === 1 && ev("replay_end").pop().result === "aborted");
  await watch(); K.flowApp.failReplay(); await wait(100);
  t("T09 読込失敗：直前の問いに戻る", back() && last().includes("再生できませんでした") && last().includes("どのような位置関係") && ev("replay_end").pop().result === "failed");
  btn(".rcard button", "再視聴せずに回答する").click(); await wait(100);
  t("T09 辞退：選択を記録し、直前の問いのまま", back() && ev("rec_choice").pop().choice === "skip" && !btn(".rcard button", "再視聴せずに"));
  t("T09 再視聴しても支援回数は変わらない", sup("E2") === 2 && rec().answers === 2);
  await watch(); await open(false);
  t("T09 再視聴の途中で画面を閉じても、同じ問いに戻る", back() && ev("replay_end").pop().result === "interrupted", ev("replay_end").pop());

  /* T12 障害 */
  const mode = async v => { $("d-mode").value = v; $("d-mode").dispatchEvent(new W.Event("change", { bubbles: true })); };
  const fail = async v => { await mode(v); type("向かい側の角C"); $("send").click(); return until(() => q(".fail")); };
  const state = JSON.stringify(rec());
  t("T12 不正な判定では、採点も支援も進めない", await fail("invalid") && JSON.stringify(rec()) === state && q("#history").textContent.includes("向かい側の角C") && $("send").disabled);
  await mode("network"); btn(".fail button", "もう一度送る").click(); await until(() => ev("judge_error").length === 2 && q(".fail"));
  t("T12 通信の失敗でも、回答を保持する", JSON.stringify(rec()) === state && ev("judge_error").every(r => r.answerId === "S3") && ev("judge_error")[1].tries === 2);
  await open(false); t("T12 失敗したまま画面を開き直しても、回答が残る", !!q(".fail") && q("#history").textContent.includes("向かい側の角C") && rec().answers === 2);
  btn(".fail button", "もう一度送る").click(); await settle(2);
  t("T12 同じ回答IDで送り直すと、1回だけ処理される", rec().answers === 3 && rec().handled.join() === "S1,S2,S3" && ev("turn").filter(r => r.turnId === "S3").length === 1 && sup("R1") === 1);
  const l0 = last(); type("途中の文"); await open(false);
  t("T12 再読み込みしても、同じ問い、対話、書きかけの文から続く", last() === l0 && $("answer").value === "途中の文" && rec().answers === 3 && sup("E2") === 2 && Math.abs(K.video.time - 38) < 0.1, K.video.time);
  $("menu-btn").click(); btn("#menu button", "途中で保存して終える").click(); await until(() => $("ask").open); $("ask-ok").click(); await until(() => !$("done").hidden);
  t("T12 授業終了は未完了として保存する", rec().endReason === "incomplete" && ev("problem_end").pop().reason === "incomplete" && $("done").textContent.includes("保存しました") && !K.store.get("done", {})["sine-01"]);
  t("T12 未完了の画面に、見せていない模範解答を出さない", !$("done").textContent.includes("説明の例"));
  await load("&demo=1", "#sine-01", () => !$("done").hidden); btn("#done button", "続きから再開する").click(); await until(() => !$("learn").hidden);
  t("T12 画面を開き直しても、続きから再開できる", last() === l0 && rec().phase === "ask" && sup("E2") === 2);
  await send("cがわかってるからCを出せば正弦定理が使えるから");
  t("達成すると、肯定と言い換えだけを出し、自己評価は出さない", last().startsWith("その通りです") && !q(".choices") && !q(".model") && rec().endReason === "supported");
  t("本編を自動で再開し、同じ停止点を重ねて起動しない", await until(() => !K.video.paused && K.video.time > 38.5) && !$("question").hidden && ev("problem_start").length === 1);
  K.video.jump(109); await until(() => !$("done").hidden); t("最後まで見ると完了する", $("done").textContent.includes("完了") && ev("lesson_complete").length === 1);

  /* T06 3択の3経路 */
  for (const [label, check] of [
    ["もう少し考える", () => rec().elements.E1.supplied && sup("E2") === 1 && last().startsWith("ここでは正弦定理を使います。")],
    ["動画をもう一度見る", async () => { const on = !$("review-tag").hidden; $("review-end").click(); await wait(150); return on && $("review-tag").hidden && sup("E1") === 2 && last().includes("どの定理が使えそうですか") && rec().phase === "ask" && rec().unknownStreak === 0 && !$("answer").disabled; }],
    ["解説を確認する", () => q(".model") && qa("#history .choices button").length === 3 && $("answer").disabled && rec().endReason === "model_chosen"]
  ]) {
    await open(); await stopAt(); await unknown(); await unknown(); await unknown();
    const three = qa("#history .choices button").length === 3 && !q(".rcard") && last() === "ここからの学習方法を選んでください";
    btn("#history .choices button", label).click(); await wait(300);
    t(`T06 3回続くと3択。「${label}」`, three && await check(), [three, rec().phase, last()]);
  }
  const frozen = JSON.stringify(rec().final); btn("#history .choices button", "まだ理解できていない").click(); await wait(100);
  t("T08 自己評価のあと、得点を書き換えずに本編へ戻る", rec().phase === "done" && JSON.stringify(rec().final) === frozen && await until(() => !K.video.paused && K.video.time > 38.2));

  /* 動画未設定 */
  await open(true, "none");
  t("動画が未設定でも、停止点を手動で起動できる", $("host").textContent.includes("動画未設定") && $("question").hidden && await stopAt());
  await send("正弦定理を使うため"); await send("辺と角");
  t("未設定の区間は「動画未設定」と示し、再視聴だけを使えなくする", q(".rcard").textContent.includes("動画未設定") && btn(".rcard button", "該当箇所").disabled && !btn(".rcard button", "再視聴せずに").disabled);
  await unknown(); await unknown(); await unknown(); // E2を補ってR1へ進んだあと、3択になる
  const v = btn("#history .choices button", "動画をもう一度見る"); t("動画が使えないときは理由を添え、ほかの2つは選べる", v?.disabled && v.textContent.includes("未設定") && qa("#history .choices button:not(:disabled)").length === 2, rec().phase);
  btn("#history .choices button", "解説を確認する").click(); await wait(100); btn("#history .choices button", "自分で説明できる").click(); await wait(100); btn("#history button", "学習を終える").click(); await until(() => !$("done").hidden);
  t("動画がなくても、最後まで進める", $("done").textContent.includes("説明の例"));

  /* 手動の判定 */
  await open(); await stopAt(); await mode("manual"); for (const [k, x] of [["E1", "met"], ["E2", "met"], ["R1", "partial"]]) { const s = q(`[data-m="${k}"]`); s.value = x; s.dispatchEvent(new W.Event("change", { bubbles: true })); }
  await send("=1+1,\"引用\"\n改行");
  t("デモで判定を手動で決められる", rec().latest.completeness === 2 && rec().latest.reasoning === 1 && sup("R1") === 1);

  /* ログ */
  const P = parse(K.flowLog.problemsCsv()), T = parse(K.flowLog.turnsCsv()), U = parse(K.flowLog.supportsCsv()), V = parse(K.flowLog.videosCsv());
  t("CSVはBOM付きで、改行、カンマ、引用符を保ち、数式として実行されない", [K.flowLog.problemsCsv(), K.flowLog.turnsCsv(), K.flowLog.supportsCsv(), K.flowLog.videosCsv()].every(c => c.charCodeAt(0) === 0xFEFF) && T.find(r => r["発言ID"] === "S1")["本文"] === "'=1+1,\"引用\"\n改行", T[0]);
  t("1問1行の集計に、4観点、終了理由、支援回数が入る", P.length === 1 && P[0]["初回_完全性"] === "2" && P[0]["最終_理由づけ"] === "1" && P[0]["R1_支援回数"] === "1" && P[0]["終了理由"] === "途中" && P[0]["データの種別"] === "デモ", P[0]);
  await mode("auto"); await send("辺と角"); await send("向かい合う辺と角を使う定理だから"); // 別の要素への影響がないことも含めて記録を確かめる
  await until(() => rec().rewriting); await send("わかりません"); btn("#history .choices button", "理解できたが").click(); await wait(100);
  const P2 = parse(K.flowLog.problemsCsv())[0], T2 = parse(K.flowLog.turnsCsv()), U2 = parse(K.flowLog.supportsCsv()), V2 = parse(K.flowLog.videosCsv());
  t("初回と最終の得点、再構成、終了理由、自己評価が残る", P2["最終再構成"] === "あり" && P2["終了理由"] === "未達で模範解答" && P2["自己評価"].startsWith("理解できたが") && P2["回答数"] === "4" && +P2["所要時間（秒）"] >= 0, P2);
  t("発言ごとに、直前の質問、採点、要素の状態、根拠が残る", T2.filter(r => r["発言者"] === "生徒").every(r => r["直前の質問ID"] && r["E1_状態"]) && T2[0]["直前の質問ID"] === "Q0" && T2[0]["E1_根拠"].includes("S1") && T2.some(r => r["発言者"] === "AI" && r["提示した模範解答"]), T2[0]);
  t("支援の対象、診断、段階、累積回数が残る", U2.filter(r => r["種類"] === "支援").map(r => r["対象の要素"] + r["段階"] + r["その要素の累積支援回数"]).join() === "R111,R122" && U2.some(r => r["種類"] === "最終再構成"), U2.map(r => r["種類"]));
  const vr = V2.filter(r => r["種類"] === "推薦した区間"); t("推薦を選ばずに回答したことと、再回答のIDが残る", vr.length === 1 && vr[0]["選択"] === "選ばずに回答した" && vr[0]["再回答ID"] === "S3" && vr[0]["区間ID"] === "use", vr);
  const J = JSON.parse(K.flowLog.json()), se = J.sessions[J.sessions.length - 1];
  t("JSONに全履歴と、版、判定方法、教材設定が残る", T2[0]["E2_それまでの支援回数"] === "0" && P2["支援対象の推移"] === "R1→R1" && P2["E1_状態の履歴"] === "S1 達成" && U2.some(r => r["前の支援対象"] === "R1") && P2["推薦への選択"] === "選ばずに回答した1" && se.criteria === "1.0" && se.prompt === "judge-1.0" && se.judge === "demo" && se.mode === "demo" && se.events.length === rows().length && J.sets[se.setHash].problems[0].question.includes("角C"));
  t("できごとのIDが重複しない", new Set(se.events.map(e => e.eid)).size === se.events.length);
  K.app.show("logs"); t("ログ画面で、デモのデータと分かり、自動で集まらないと知らせる", $("flow-logs").textContent.includes("デモのデータ") && $("flow-logs").textContent.includes("自動で集まりません"));
  /* 共用端末 */
  K.app.newLearner(); await wait(200); W.location.hash = "sine-01"; await until(() => K.flowApp.open); await wait(150);
  t("学習者が替わると、前の人の対話が表示されない（ログは残る）", $("history").textContent.indexOf("改行") < 0 && !rec() && K.flowLog.sessions().length >= 1);

  /* 教材設定 */
  K.app.show("setup"); await wait(100);
  t("実践前チェックが、未設定の動画、停止位置、区間、接続先を挙げる", ["動画（videoSrc）", "停止位置", "正弦定理を使う場面", "生成AIの接続先"].every(x => $("s-check").textContent.includes(x)));
  const put = (p, x) => { const el = q(`[data-p="${p}"]`); el.value = x; el.dispatchEvent(new W.Event("input", { bubbles: true })); };
  put("problems.0.clips.rule.startSec", "0:30"); put("problems.0.clips.rule.endSec", "0:20"); t("設定の誤りをその場で知らせる", $("s-check").textContent.includes("開始が終了より前")); put("problems.0.clips.rule.startSec", ""); put("problems.0.clips.rule.endSec", "");
  put("problems.0.question", "変更した問いです。"); put("problems.0.supports.E1.A1", "変更した支援です。"); btn("#setup button", "この設定でデモを試す").click(); await until(() => !$("learn").hidden); await wait(200); await stopAt(); await unknown();
  t("設定を変えると、同じ処理のまま問いと支援文が変わる", $("question").textContent.includes("変更した問いです。") && last() === "変更した支援です。", last());

  /* 以前の教材との切り替え */
  const oldRows = () => K.log.sessions().reduce((a, s) => a + s.rows.length, 0);
  W.location.hash = "sine-law-01"; await until(() => !K.flowApp.open && K.lesson.schema === 2 && !$("learn").hidden); await wait(200);
  t("以前の教材は、以前の方式のまま開く", $("dontknow").hidden && $("demo").hidden && K.lesson.schema === 2 && $("ai-notice").textContent.includes("模擬"));
  K.video.jump(37.5); K.video.play(); await until(() => !$("question").hidden); type("正弦定理を使うため"); $("send").click(); await until(() => qa("#history .msg.ai").length === 1 && !q(".wait"));
  t("以前の教材の問い返しが、これまでどおり働く", last().includes("どのような情報がそろいますか"), last());
  const n1 = oldRows(); W.location.hash = "sine-01"; await until(() => K.flowApp.open); await stopAt(); $("back").click(); await wait(100); const n2 = oldRows();
  t("新しい教材の操作が、以前の教材のログに混ざらない", n1 === n2 && n1 > 3, [n1, n2]);

  /* 通常の画面（目次から開き、模擬判定で動く） */
  f.src = "about:blank"; await wait(120); wipe(); await load("", "", () => q("#toc a[href='#sine-01']"));
  t("目次の「正弦定理の利用」は、要素別支援の教材を開く（以前の教材は並べて出さない）", qa("#toc li a").filter(x => x.textContent.includes("正弦定理の利用")).map(x => x.getAttribute("href")).join() === "#sine-01");
  q("#toc a[href='#sine-01']").click(); await until(() => K.flowApp.open && !$("learn").hidden); await wait(200);
  t("通常の画面では、デモ操作を出さず、模擬応答と示す", $("demo").hidden && $("demo-tag").hidden && $("ai-notice").textContent.includes("模擬応答") && !/デモ操作|教材設定/.test(W.document.documentElement.innerHTML));
  K.video.jump(37.5); K.video.play(); await until(() => !$("question").hidden);
  const saw = []; for (const s of ["正弦定理を使うためです。", "辺の長さと角度です。", "向かい側にある角Cです。", "辺cと角Cの組がそろうからです。"]) { await send(s); saw.push(`${rec().target}${sup(rec().target)}${q(".rcard") ? "動画" : ""}${q(".model") ? "解説" : ""}`); }
  t("期待する対話：E2の1回目 → E2の2回目と推薦 → R1の1回目 → R1の2回目と推薦（3回答で終わらない）", saw.join() === "E21,E22動画,R11,R12動画", saw);
  await send("辺cの長さがわかっているので、その対角Cを求めることで正弦定理が使えるからです。");
  t("期待する対話：5回答目で達成し、肯定して、自己評価なしで動画を再開する", rec().phase === "done" && last().startsWith("その通りです") && !q(".choices") && await until(() => !K.video.paused && K.video.time > 38.3), last());
  t("模擬判定の記録は、研究用と区別できる", parse(K.flowLog.problemsCsv())[0]["データの種別"] === "試用（模擬判定）" && parse(K.flowLog.problemsCsv())[0]["判定"] === "模擬判定" && parse(K.flowLog.problemsCsv())[0]["回答数"] === "5");
  await K.app.restart(); K.video.jump(37.5); K.video.play(); await until(() => !$("question").hidden);
  await send("わからない"); await send("分かりません"); await send("わかんない");
  t("手で書いた「わからない」も、3回続くと選択肢を出す", qa("#history .choices button").length === 3 && ev("judged").every(r => r.answerType === "unknown" && r.model === "unknown-text"));
  btn("#history .choices button", "解説を確認する").click(); await wait(150);
  const paused = K.video.paused, evals = qa("#history .choices button").map(b => b.textContent).join(); btn("#history .choices button", "自分で説明できる").click();
  t("模範解答のあとは、自己評価を選ぶまで動画を再開しない", paused && evals === "自分で説明できる,理解できたが、自分で説明するのは難しい,まだ理解できていない" && await until(() => !K.video.paused, 2000) && ev("self_eval").pop().value === "自分で説明できる");

  /* 生成AIを使う設定の画面 */
  f.src = "about:blank"; await wait(120); wipe(); await load("", "", () => q("#toc a")); K.config.flow.judge = "api"; W.location.hash = "sine-01"; await until(() => $("toast").textContent);
  t("生成AIを使う設定で準備が済んでいなければ、教材を開かない", !K.flowApp.open && $("toast").textContent.includes("準備中"));
  await load("", "", () => q("#toc a")); // 生成AIと動画を模したものに差し替えて、研究用の画面を動かす
  const ready = JSON.parse(JSON.stringify(raw)), sent = [], real = W.fetch.bind(W); Object.assign(ready, { videoSrc: "video/stub.mp4", chapters: raw.demo.chapters }); ready.problems[0].stopSec = 38; for (const [k, [a, b]] of Object.entries(raw.demo.problems["sine-01"].clips)) Object.assign(ready.problems[0].clips[k], { startSec: a, endSec: b });
  let reply = null, phrase = null; K.config.flow.judge = "api"; K.config.flow.endpoint = "https://example.invalid/judge";
  W.fetch = (u, o) => { const body = x => Promise.resolve(new W.Response(JSON.stringify(x))); if (String(u).endsWith("problems/sine-01.json")) return body(ready); if (String(u).includes("example.invalid")) { const r = JSON.parse(o.body); sent.push(r); return r.task === "judge" ? body(reply(r)) : phrase ? body(phrase) : Promise.reject(new Error("x")); } return real(u, o); };
  K.VideoPlayer = class extends K.DemoPlayer { constructor(h) { super(h, K.demoDecks["sine-law"]); this.kind = "video"; } };
  W.location.hash = "sine-01"; await until(() => K.flowApp.open);
  t("設定がそろうと、研究用の画面で開ける（デモ表示とデモ操作は出ない）", K.flowApp.open && $("demo").hidden && $("demo-tag").hidden && !/デモ/.test($("learn").innerText));
  K.video.jump(37.5); K.video.play(); await until(() => !$("question").hidden);
  reply = r => ({ judgement: KG.buildJudgement(KG.normalizeProblemSet(raw).problems[0], r.answer, { states: { E1: "met", R1: "partial" } }), model: "test-model" });
  await send("正弦定理を使うため");
  t("実APIの接続口も、デモと同じ遷移の規則を使う", sup("E2") === 1 && last().includes("どんな情報が必要でしょうか？") && K.flowLog.sessions().slice(-1)[0].meta.judge === "api" && K.flowLog.sessions().slice(-1)[0].meta.model === "test-model" && K.flowLog.sessions().slice(-1)[0].meta.mode === "research");
  t("サーバーに、学習者ID、セッションID、支援回数を送らない", sent.length === 1 && !JSON.stringify(sent).includes(K.log.learner) && !JSON.stringify(sent).includes(K.flowLog.current) && !/supports|endSec/.test(JSON.stringify(sent)));
  await unknown(); t("「わかりません」ボタンは、AIに送らずに処理する", sent.length === 1 && sup("E2") === 2);
  K.config.flow.responder = "api"; await send("辺と角"); t("支援文の生成に失敗したら、定型文を使って記録する", last().includes("組がそろうことで") && ev("turn").pop().source === "fallback", ev("turn").pop());
  phrase = { text: "<img src=x onerror=alert(1)>どうつながりますか？" }; await send("辺と角");
  t("生成された文を、HTMLとして実行しない", !q("#history img") && last().includes("<img") && ev("turn").pop().source === "api" && rec().lastQuestion.text === phrase.text, last());
  K.config.flow.responder = "template"; reply = () => ({ judgement: { answerType: "answer", nextAction: "finish" } }); type("x"); $("send").click(); await until(() => q(".fail"));
  t("生成AIが遷移を指示しても従わず、形が違えば採点しない", !!q(".fail") && rec().phase === "ask");
  await wait(100); f.src = "about:blank"; await wait(200);
  t("通常の保存データを変更していない", before === others());
  t("画面でエラーが起きていない", !errors.length, errors);
  wipe();
  document.getElementById("sum").textContent = ng ? `${ng}件失敗（成功 ${ok}件）` : `すべて成功（${ok}件）`;
})().catch(e => { document.getElementById("sum").textContent = "テストを最後まで実行できませんでした: " + e.stack; });
