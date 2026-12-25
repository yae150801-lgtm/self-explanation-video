/* =====================================================================
 * practice-view.js  動画のあとの確認問題（表示と入力だけ）
 * open(model, on)
 *   model = { exercises, records, feedback, title }   records[id] = { tries:[{answer, ok}], end: "" | "correct" | "shown" | "saved" }
 *   on    = { answer(問題, 回答), solution(問題) }   処理した側が update(id) を呼ぶ
 * 得点は表示しない。feedback が false なら、正誤も解き方も出さずに回答だけを受け取る。
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, rich, toast } = KG;
  let m, on;
  const shown = (x, a) => (x.type === "choice" ? rich(x.choices[+a]) : esc(a));
  const body = (x, i) => {
    const r = m.records[x.id], last = r.tries[r.tries.length - 1], miss = last && !r.end;
    const field = x.type === "choice"
      ? `<fieldset><legend class="sr">選択肢</legend>${x.choices.map((c, j) => `<label class="opt"><input type="radio" name="x-${esc(x.id)}" value="${j}"><span>${rich(c)}</span></label>`).join("")}</fieldset>`
      : `<label class="f" for="x-${esc(x.id)}"><span>答え</span><input id="x-${esc(x.id)}" name="x-${esc(x.id)}" maxlength="200" autocomplete="off" autocapitalize="off"></label><p class="note">根号は「√」か「ルート」と入力します。例：3√5、ルート2</p>`;
    return `<h3 tabindex="-1">確認問題${i + 1}</h3><p class="xq">${rich(x.question)}</p>${r.end
      ? `<p class="xa"><b>あなたの答え</b>${last ? shown(x, last.answer) : "回答していません"}</p>${r.end === "saved" ? `<p class="xok">回答を記録しました。</p>` : `${r.end === "correct" ? `<p class="xok">正解です。</p>` : ""}<div class="model"><b>解き方</b><p>${rich(x.solution)}</p></div>`}`
      : `<form data-x="${esc(x.id)}">${field}${miss ? `<div class="xng" role="status"><p><b>もう一度考えてみましょう。</b>（前の答え：${shown(x, last.answer)}）</p>${x.hint ? `<p>ヒント：${rich(x.hint)}</p>` : ""}</div>` : ""}
        <div class="acts start"><button class="solid">${m.feedback ? "答えを確かめる" : "回答する"}</button>${miss ? `<button type="button" class="line" data-solution="${esc(x.id)}">解き方を見る</button>` : ""}</div></form>`}`;
  };
  const foot = () => {
    const rest = m.exercises.filter(x => !m.records[x.id].end).length;
    $("x-foot").innerHTML = `<button class="${rest ? "line" : "solid"}" data-act="done">${rest ? "確認問題を終えて、学習のまとめへ" : "学習のまとめへ"}</button><button class="line" data-act="learn">動画を見直す</button>`;
  };
  KG.practiceView = {
    shown,
    open(model, handlers) {
      m = model; on = handlers;
      $("practice").innerHTML = `<div class="page"><h2>確認問題</h2><p class="lead">「${esc(m.title)}」で学んだことを使って考えましょう。紙に図や式をかきながら取り組んでもかまいません。</p>
        ${m.exercises.map((x, i) => `<section class="recap" id="xs-${esc(x.id)}">${body(x, i)}</section>`).join("")}<div class="acts start recap" id="x-foot"></div></div>`;
      foot();
    },
    update(id) {
      const i = m.exercises.findIndex(x => x.id === id), s = $("xs-" + id);
      s.innerHTML = body(m.exercises[i], i); foot();
      s.querySelector("h3").focus({ preventScroll: true });
    }
  };
  $("practice").addEventListener("submit", e => {
    e.preventDefault();
    const x = m.exercises.find(y => y.id === e.target.dataset.x), v = String(new FormData(e.target).get("x-" + x.id) ?? "").trim();
    if (!v) return toast(x.type === "choice" ? "選択肢を1つ選んでください。" : "答えを入力してください。");
    on.answer(x, v);
  });
  $("practice").addEventListener("click", e => { const b = e.target.closest("[data-solution]"); if (b) on.solution(m.exercises.find(x => x.id === b.dataset.solution)); });
}
