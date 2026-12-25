/* =====================================================================
 * notes-view.js  動画の場面を付けて残す、学習者のメモ（右側のエリアに表示）
 * init({ time(), pause(), seek(秒), list(), add(文, 秒), remove(番号) })
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, mmss, toast } = KG;
  let on, at = 0;
  const label = () => { $("note-at").textContent = `${mmss(at)}の場面にメモを残す`; };
  const V = KG.notesView = {
    get isOpen() { return !$("notes").hidden; },
    init(h) {
      on = h;
      $("note-btn").onclick = () => V.toggle(!V.isOpen);
      /* 書いている間に動画が進まないよう、止めてから場面を決める */
      $("note-text").onfocus = () => { if (!$("note-text").value) { on.pause(); at = on.time(); label(); } };
      $("note-form").onsubmit = e => {
        e.preventDefault();
        const t = $("note-text").value.trim(); if (!t) return toast("メモを入力してください。");
        on.add(t, at); $("note-text").value = ""; at = on.time(); label(); V.paint();
      };
      $("note-list").onclick = async e => {
        const s = e.target.closest("[data-at]"), d = e.target.closest("[data-del]");
        if (s) on.seek(+s.dataset.at);
        if (d && await KG.ask("このメモを削除しますか。画面から消えます（学習ログには残ります）。", "削除する")) { on.remove(+d.dataset.del); V.paint(); }
      };
    },
    toggle(open) {
      for (const id of ["question", "history", "composer"]) $(id).classList.toggle("away", open);
      $("notes").hidden = !open;
      $("note-btn").setAttribute("aria-expanded", open);
      if (open) { if (!$("note-text").value) at = on.time(); label(); V.paint(); }
      else V.paint();
    },
    paint() {
      const L = on.list();
      $("note-btn").textContent = V.isOpen ? "対話に戻る" : L.length ? `メモ（${L.length}）` : "メモ";
      $("note-list").innerHTML = L.length ? L.map(n => `<li><button type="button" class="nt" data-at="${n.t}" aria-label="${mmss(n.t)}の場面を開く">${mmss(n.t)}</button><p>${esc(n.text).replace(/\n/g, "<br>")}</p><button type="button" class="del" data-del="${n.id}">削除</button></li>`).join("") : `<li class="none">気づいたことや疑問を書き残せます。時間を押すと、その場面に戻れます。</li>`;
    },
    /* 別の教材を開いたとき */
    clear() { $("note-text").value = ""; V.toggle(false); }
  };
}
