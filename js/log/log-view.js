/* log-view.js  学習ログの確認・書き出し・学習者IDの管理 */
window.KG = window.KG || {};
{
  const { $, esc, toast, log, mmss } = KG;
  const btn = (label, op, cls = "line", off = false) => `<button type="button" class="${cls}" data-op="${op}" ${off ? "disabled" : ""}>${label}</button>`;
  const detail = r => ({
    answer: () => `${r.turn}回目（${r.sec}秒）${r.cumulative ? `　累積 ${log.total(r.cumulative)}点` : ""}\n回答：${r.answer}\n応答：${r.reply}`,
    exercise_answer: () => `${r.turn}回目　${r.correct ? "正" : "誤"}（${r.sec}秒）\n${r.answer}`, note_add: () => r.text, note_delete: () => r.text, reflection: () => log.FEEL[r.value], captions: () => (r.on ? "表示" : "非表示"),
    question: () => r.question, seek: () => `${mmss(r.from)} → ${mmss(r.to)}`, rate: () => `${r.from}倍 → ${r.to}倍`,
    review_start: () => `${mmss(r.start)}～${mmss(r.planned)}`, review_end: () => `${mmss(r.start)}～${mmss(r.end)}${r.full ? "" : "（途中終了）"}`, self_review_end: () => `${mmss(r.start)}～${mmss(r.end)}`
  }[r.type] || (() => ""))();

  const open = () => {
    const S = log.sessions(), rows = S.flatMap(s => s.rows.map(r => ({ ...r, learner: s.meta.learner }))), none = !rows.length, old = log.legacy();
    $("logs").innerHTML = `<div class="stick"><div><h2>学習ログ</h2><span>研究者用　${S.length}セッション、回答 ${rows.filter(r => r.type === "answer").length}件</span></div><div class="acts"><button type="button" class="line" data-act="research">評価結果の確認</button>${btn("戻る", "back")}</div></div>
    <div class="page"><p class="lead">この端末のブラウザだけに保存され、外部には送信されません。端末を回収する前に書き出してください。</p>
      <section><h3>書き出し</h3><div class="acts start">${btn("学習者ごとの集計（CSV）", "summary", "line", none)}${btn("回答ごとの詳細（CSV）", "answers", "line", none)}${btn("動画操作（CSV）", "video", "line", none)}${btn("確認問題・メモ・振り返り（CSV）", "practice", "line", none)}${btn("すべてのデータ（JSON）", "json", "solid", none)}</div>
        <p class="note">再分析には、回答文と使った教材設定をそのまま含むJSONも保存してください。</p>
        ${old ? `<div class="acts start">${btn("Ver.1の記録（JSON）", "legacy")}</div><p class="note">Ver.1の記録が${old.length}件残っています。このサイトでは変更も削除もしません。</p>` : ""}
        ${KG.store.get("lesson") ? `<div class="acts start">${btn("Ver.2で編集した教材設定（JSON）", "lesson2")}</div><p class="note">この端末で編集した教材設定が残っています。Ver.3の学習画面では使いません。作成画面で読み込めます。</p>` : ""}</section>
      <section><h3>学習者ID</h3><div class="idrow"><label class="f" for="lid"><span>匿名のID（半角英数字とハイフン、20文字まで）</span><input id="lid" value="${esc(log.learner)}" maxlength="20" autocomplete="off"></label>${btn("このIDで始める", "setId")}${btn("新しいIDで始める", "newId")}</div><p class="note">氏名や出席番号など、個人が分かる情報は入力しないでください。</p></section>
      <section><h3>記録</h3>${none ? `<p class="note">まだ記録がありません。</p>` : `<div class="scroll"><table><thead><tr><th>日時</th><th>学習者ID</th><th>種類</th><th>動画</th><th>問い</th><th>内容</th></tr></thead><tbody>${
        rows.slice(-200).reverse().map(r => `<tr><td>${esc(r.at)}</td><td>${esc(r.learner)}</td><td>${esc(log.LABEL[r.type] || r.type)}</td><td>${r.t === undefined ? "" : mmss(+r.t || 0)}</td><td>${esc(r.point)}</td><td class="d">${esc(detail(r)).replace(/\n/g, "<br>")}</td></tr>`).join("")
      }</tbody></table></div>${rows.length > 200 ? `<p class="note">新しい200件を表示しています。書き出すファイルには全件が含まれます。</p>` : ""}${btn("ログをすべて削除", "wipe", "del")}`}</section></div>`;
  };
  const name = (kind, ext) => `${kind}_${KG.stamp().slice(0, 16).replace(/[- :]/g, "")}.${ext}`;
  const ops = {
    back: () => KG.app.show("learn"),
    summary: () => KG.saveFile(name("summary", "csv"), log.summaryCsv()),
    answers: () => KG.saveFile(name("answers", "csv"), log.answersCsv()),
    video: () => KG.saveFile(name("video-events", "csv"), log.videoCsv()),
    practice: () => KG.saveFile(name("practice-notes", "csv"), log.practiceCsv()),
    json: () => KG.saveFile(name("learning-log", "json"), log.json()),
    legacy: () => KG.saveFile(name("learning-log-v1", "json"), JSON.stringify(log.legacy(), null, 2)),
    lesson2: () => KG.saveFile("lesson-v2.json", JSON.stringify(KG.store.get("lesson"), null, 2)),
    async setId() {
      const v = $("lid").value.normalize("NFKC").trim();
      if (!/^[A-Za-z0-9-]{1,20}$/.test(v)) return toast("半角英数字とハイフンで入力してください。");
      if (!await KG.ask(`学習者ID「${v}」で、学習を最初から始めますか。目次の進み具合も消えます。これまでのログは残ります。`, "始める")) return;
      log.setLearner(v); KG.app.newLearner();
    },
    async newId() {
      if (!await KG.ask("新しい匿名IDを発行し、学習を最初から始めますか。目次の進み具合も消えます。これまでのログは残ります。", "始める")) return;
      log.setLearner(""); KG.app.newLearner(); toast("新しい学習者ID：" + log.learner);
    },
    async wipe() { if (await KG.ask("この端末にある学習ログをすべて削除しますか。元に戻せません。先に書き出してください。", "削除する")) { log.clear(); open(); } }
  };
  $("logs").addEventListener("click", e => { const b = e.target.closest("[data-op]"); if (b) ops[b.dataset.op]?.(); });
  KG.logView = { open };
}
