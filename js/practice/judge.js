/* =====================================================================
 * judge.js  確認問題の正誤の判定（画面表示なし）
 *   choice … 選んだ番号が correct と同じなら正解
 *   short  … 書き方をそろえた上で、accept のどれかと一致すれば正解（「、」か改行で区切る）
 * ===================================================================== */
window.KG = window.KG || {};
{
  /* 全角と半角、空白、根号や掛け算の書き方の違いをそろえる */
  const tidy = v => String(v ?? "").normalize("NFKC").replace(/[\s$\\]/g, "").toLowerCase()
    .replace(/ルート|sqrt/g, "√").replace(/√[({]([\w.]+)[)}]/g, "√$1").replace(/[−‐–—ー]/g, "-").replace(/[×*·・⋅]/g, "*").replace(/(\d)\*(?=[√a-zπ(])/g, "$1")
    .replace(/度$/, "°").replace(/[。.]$/, "");
  /* 「a=4√2」と「4√2」を同じものとして扱う */
  const value = v => tidy(v).replace(/^[a-z]+=(?!.*=)/, "");
  KG.tidyAnswer = tidy;
  KG.judgeExercise = (x, answer) => (x.type === "choice" ? answer !== "" && +answer === x.correct
    : !!tidy(answer) && x.accept.split(/[、\n]/).some(a => tidy(a) && (tidy(a) === tidy(answer) || value(a) === value(answer))));
}
