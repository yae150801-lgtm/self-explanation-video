/* flow-log-view.js  学習ログ画面のうち、要素別支援の教材の記録（書き出しと一覧） */
window.KG = window.KG || {};
{
  const { $, esc, flowLog: log } = KG;
  const name = (kind, ext) => `${KG.demo ? "demo_" : ""}${kind}_${KG.stamp().slice(0, 16).replace(/[- :]/g, "")}.${ext}`;
  const btn = (label, op, off, cls = "line") => `<button type="button" class="${cls}" data-fl="${op}" ${off ? "disabled" : ""}>${label}</button>`;
  const NAME = { turn: "発言", judged: "判定", judge_error: "判定の失敗", problem_start: "問いを表示", problem_end: "問題の終了", problem_reopen: "再開", recommend: "区間の推薦", rec_choice: "推薦への選択", replay_start: "再視聴の開始", replay_end: "再視聴の終了", class_end: "授業終了", class_reopen: "学習の再開", lesson_complete: "学習完了", resume: "画面を開き直した", ...log.EV, ...log.OPS };
  const four = v => [v.relevance, v.accuracy ?? "－", v.completeness, v.reasoning].join("/");
  const detail = r => ({
    turn: () => `${r.turnId}　${r.text}`, judged: () => `${r.answerId}　元の問い ${four(r.original)}　${Object.entries(r.elements).map(([k, x]) => `${k}:${{ met: "達成", partial: "一部", missing: "未達", incorrect: "誤り" }[x.state]}${x.supplied ? "（補完済み）" : ""}`).join(" ")}${r.reviewRequired ? "　要確認" : ""}`,
    judge_error: () => `${r.answerId}　${r.tries}回目　${r.message}`, support: () => `${r.element}　${r.count}回目　${KG.DIAGNOSES[r.diagnosis]}`, supplement: () => `${r.element}　${r.text}`, revoked: () => r.element, contradiction: () => r.element,
    choice: () => KG.CHOICES[r.choice], self_eval: () => r.value, problem_end: () => `${KG.END_REASONS[r.reason]}　最終 ${four(r.final)}`, recommend: () => `${r.recId}　${r.clip}`, rec_choice: () => `${r.recId}　${log.REC[r.choice]}`, replay_end: () => `${log.RESULT[r.result]}　実再生 ${r.watchedSec}秒`
  }[r.type] || (() => ""))();
  KG.flowLogView = {
    section() {
      const S = log.sessions(), rows = S.flatMap(s => s.rows.map(r => ({ ...r, session: s.meta.id }))), none = !rows.length;
      return `<section id="flow-logs"><h3>要素別支援の教材${KG.demo ? "（デモのデータ）" : ""}</h3><p class="note">${S.length}セッション。この端末のブラウザだけに保存され、研究者には自動で集まりません。端末ごとに書き出してください。</p>
        <div class="acts start">${btn("1問ごとの集計（CSV）", "problems", none)}${btn("発言（CSV）", "turns", none)}${btn("支援（CSV）", "supports", none)}${btn("動画と再視聴（CSV）", "videos", none)}${btn("すべての記録（JSON）", "json", none, "solid")}</div>
        ${none ? "" : `<div class="scroll"><table><thead><tr><th>日時</th><th>セッション</th><th>種類</th><th>内容</th></tr></thead><tbody>${rows.slice(-100).reverse().map(r => `<tr><td>${esc(r.at)}</td><td>${esc(r.session.slice(-4))}</td><td>${esc(NAME[r.type] || r.type)}</td><td class="d">${esc(detail(r))}</td></tr>`).join("")}</tbody></table></div>${rows.length > 100 ? `<p class="note">新しい100件を表示しています。</p>` : ""}${btn("要素別支援の記録を削除", "wipe", false, "del")}`}</section>`;
    }
  };
  const ops = {
    problems: () => KG.saveFile(name("flow-problems", "csv"), log.problemsCsv()), turns: () => KG.saveFile(name("flow-turns", "csv"), log.turnsCsv()),
    supports: () => KG.saveFile(name("flow-supports", "csv"), log.supportsCsv()), videos: () => KG.saveFile(name("flow-videos", "csv"), log.videosCsv()), json: () => KG.saveFile(name("flow-log", "json"), log.json()),
    async wipe() { if (await KG.ask("この端末にある、要素別支援の教材の記録をすべて削除しますか。元に戻せません。先に書き出してください。", "削除する")) { log.clear(); KG.logView.open(); } }
  };
  $("logs").addEventListener("click", e => { const b = e.target.closest("[data-fl]"); if (b) ops[b.dataset.fl](); });
}
