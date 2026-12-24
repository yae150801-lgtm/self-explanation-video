/* log-view.js  学習ログの確認・CSV保存・学習者IDの管理 */
window.KG = window.KG || {};
{
  const { $, esc, toast, log } = KG;
  const btn = (label, op, cls = "line") => `<button type="button" class="${cls}" data-op="${op}">${label}</button>`;

  /* ---------- 学習ログ ---------- */
  const renderLogs = () => {
    const rows = log.rows, ans = rows.filter(r => r.type === "answer").length;
    const detail = r => ({
      answer: `${r.attempt}回目（${r.sec}秒、判定：${r.level}${r.reviewed ? "、再視聴あり" : ""}）\n回答：${r.answer}\n応答：${r.reply}`,
      question: r.question, seek: `${KG.mmss(r.from || 0)} → ${KG.mmss(r.to || 0)}`,
      review_start: `${KG.mmss(r.rs || 0)}～${KG.mmss(r.re || 0)}`, review_end: `${KG.mmss(r.rs || 0)}～${KG.mmss(r.re || 0)}${r.full ? "" : "（途中終了）"}`
    }[r.type] || "");
    $("logs").innerHTML = `<div class="stick"><div><h2>学習ログ</h2><span>${rows.length}件（うち回答 ${ans}件）</span></div><div class="acts">${btn("学習画面に戻る", "back")}<button type="button" class="solid" data-op="csv" ${rows.length ? "" : "disabled"}>CSVを保存</button></div></div>
    <div class="page"><p class="lead">研究用の記録です。この端末のブラウザだけに保存され、外部には送信されません。端末を回収する前にCSVを保存してください。</p>
      <section><h3>学習者ID</h3><div class="idrow"><label class="f" for="lid"><span>匿名のID（半角英数字とハイフン、20文字まで）</span><input id="lid" value="${esc(log.learner)}" maxlength="20" autocomplete="off"></label>${btn("IDを変更", "setId")}${btn("新しい学習者で始める", "newId")}</div><p class="note">氏名や出席番号など、個人が分かる情報は入力しないでください。</p></section>
      <section><h3>記録</h3>${rows.length ? `<div class="scroll"><table><thead><tr><th>日時</th><th>学習者ID</th><th>種類</th><th>動画</th><th>問い</th><th>内容</th></tr></thead><tbody>${
        rows.slice(-200).reverse().map(r => `<tr><td>${esc(r.at)}</td><td>${esc(r.learner)}</td><td>${esc(log.LABEL[r.type] || r.type)}</td><td>${r.t === undefined ? "" : KG.mmss(+r.t || 0)}</td><td>${esc(r.point)}</td><td class="d">${esc(detail(r)).replace(/\n/g, "<br>")}</td></tr>`).join("")
      }</tbody></table></div>${rows.length > 200 ? `<p class="note">新しい200件を表示しています。CSVには全件が含まれます。</p>` : ""}${btn("ログをすべて削除", "wipe", "del")}` : `<p class="note">まだ記録がありません。</p>`}</section></div>`;
  };
  const logOps = {
    back: () => KG.app.show("learn"),
    csv: () => KG.saveFile(`learning-log_${KG.stamp().slice(0, 16).replace(/[- :]/g, "")}.csv`, log.csv()),
    setId() {
      const v = $("lid").value.normalize("NFKC").trim();
      if (!/^[A-Za-z0-9-]{1,20}$/.test(v)) return toast("半角英数字とハイフンで入力してください。");
      log.setLearner(v); renderLogs(); toast("以後の記録に、このIDを付けます。");
    },
    async newId() {
      if (!await KG.ask("新しい匿名IDを発行し、学習を最初から始めますか。これまでのログは残ります。", "始める")) return;
      log.setLearner(""); KG.app.restart(); toast("新しい学習者ID：" + log.learner);
    },
    async wipe() { if (await KG.ask("この端末の学習ログをすべて削除しますか。元に戻せません。先にCSVを保存してください。", "削除する")) { log.clear(); renderLogs(); } }
  };
  $("logs").addEventListener("click", e => { const b = e.target.closest("[data-op]"); if (b) logOps[b.dataset.op]?.(); });

  KG.logView = { open: renderLogs };
}
