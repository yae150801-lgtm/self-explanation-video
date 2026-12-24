/* logger.js  研究用ログ。氏名などは扱わず、匿名IDだけを付ける。 */
window.KG = window.KG || {};
{
  const newId = () => "L-" + Array.from({ length: 6 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");
  let id = KG.store.get("learner") || newId();
  KG.store.set("learner", id);
  let rows = KG.store.get("log", []), warned = false;
  if (!Array.isArray(rows)) rows = [];

  const LABEL = {
    start: "学習開始", play: "再生", pause: "一時停止", seek: "シーク", auto_stop: "自動停止", question: "発問表示",
    answer: "回答", review_start: "再視聴開始", review_end: "再視聴終了", continue: "続きを視聴", complete: "学習完了", ai_error: "応答エラー"
  };
  const COLS = [
    ["連番", (r, i) => i + 1], ["日時", r => r.at], ["学習者ID", r => r.learner], ["教材ID", r => r.lesson],
    ["種類", r => LABEL[r.type] || r.type], ["動画位置（秒）", r => r.t], ["自己説明ポイントID", r => r.point], ["発問内容", r => r.question],
    ["回答回数", r => r.attempt], ["学習者の回答", r => r.answer], ["システムの応答", r => r.reply], ["回答までの時間（秒）", r => r.sec],
    ["判定", r => r.level], ["応答の種類", r => r.rule], ["含まれた観点", r => r.covered], ["不足した観点", r => r.missing],
    ["回答前の再視聴", r => (r.reviewed === undefined ? "" : r.reviewed ? "あり" : "なし")],
    ["再視聴区間 開始（秒）", r => r.rs], ["再視聴区間 終了（秒）", r => r.re], ["再視聴を最後まで見たか", r => (r.full === undefined ? "" : r.full ? "はい" : "途中終了")],
    ["移動元（秒）", r => r.from], ["移動先（秒）", r => r.to], ["応答元", r => r.source]
  ];
  KG.log = {
    get learner() { return id; },
    get rows() { return rows; },
    LABEL,
    setLearner(v) { id = v || newId(); KG.store.set("learner", id); return id; },
    add(type, data = {}) {
      const r = { at: KG.stamp(), learner: id, lesson: KG.lesson.id, type };
      for (const [k, v] of Object.entries(data)) r[k] = typeof v === "number" ? Math.round(v * 10) / 10 : v;
      rows.push(r);
      if (!KG.store.set("log", rows) && !warned) { warned = true; KG.toast("ログをブラウザに保存できません。ページを閉じる前にCSVを書き出してください。"); }
    },
    clear() { rows = []; KG.store.set("log", rows); },
    csv() {
      const cell = v => {
        let s = String(v ?? "");
        if (typeof v === "string" && /^[=+\-@\t]/.test(s)) s = "'" + s; // 表計算ソフトで数式として実行されるのを防ぐ
        return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      };
      return "\uFEFF" + [COLS.map(c => c[0]), ...rows.map((r, i) => COLS.map(c => c[1](r, i)))].map(l => l.map(cell).join(",")).join("\r\n");
    }
  };

  /* 学習中のできごとをすべて記録する。外部へ送信する場合も、ここに受け口を足す */
  KG.onEvent((type, data) => KG.log.add(type, data));
}
