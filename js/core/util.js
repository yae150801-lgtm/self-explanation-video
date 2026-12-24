/* util.js  表示・保存・書き出し・できごとの通知（全機能の共通処理） */
window.KG = window.KG || {};
{
  const $ = KG.$ = id => document.getElementById(id);
  KG.esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  KG.tex = (src, display) => {
    try { return katex.renderToString(src, { throwOnError: false, displayMode: !!display, strict: false }); }
    catch { return KG.esc(src); } // KaTeXが読み込めない環境では元の文字のまま表示
  };
  /* $...$ を数式に、残りは文字としてそのまま表示 */
  KG.rich = s => String(s ?? "").split(/\$([^$\n]+)\$/).map((p, i) => (i % 2 ? KG.tex(p) : KG.esc(p).replace(/\n/g, "<br>"))).join("");
  KG.plain = s => String(s ?? "").replace(/\$([^$\n]+)\$/g, "$1");
  KG.mmss = t => { t = Math.max(0, Math.floor(t + 1e-6)); return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); };
  /* 設定画面用：小数の秒も失わない */
  KG.timeText = t => { const f = Math.round((t % 1) * 100) / 100; return KG.mmss(t) + (f ? String(f).slice(1) : ""); };
  KG.parseTime = s => {
    const m = String(s).normalize("NFKC").trim().match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
    return m && !(m[1] && +m[2] >= 60) ? (+(m[1] || 0)) * 60 + +m[2] : null;
  };
  const p2 = n => String(n).padStart(2, "0");
  KG.stamp = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;

  /* ブラウザ内保存（使えない環境ではメモリ上だけで動く） */
  const mem = {};
  KG.store = {
    get(k, d = null) { try { const v = localStorage.getItem("kg." + k); return v === null ? mem[k] ?? d : JSON.parse(v); } catch { return mem[k] ?? d; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem("kg." + k, JSON.stringify(v)); return true; } catch { return false; } },
    del(k) { delete mem[k]; try { localStorage.removeItem("kg." + k); } catch {} }
  };
  /* 動画本体は容量が大きいためIndexedDBへ */
  const idb = (mode, fn) => new Promise((ok, ng) => {
    const o = indexedDB.open("kg-video", 1);
    o.onupgradeneeded = () => o.result.createObjectStore("v");
    o.onerror = () => ng(o.error);
    o.onsuccess = () => {
      const tx = o.result.transaction("v", mode), r = fn(tx.objectStore("v"));
      tx.oncomplete = () => { ok(r.result); o.result.close(); };
      tx.onerror = tx.onabort = () => { ng(tx.error); o.result.close(); };
    };
  });
  KG.videoStore = {
    get: async () => { try { return await idb("readonly", s => s.get("file")); } catch { return null; } },
    set: async f => { try { await idb("readwrite", s => s.put(f, "file")); return true; } catch { return false; } },
    del: async () => { try { await idb("readwrite", s => s.delete("file")); } catch {} }
  };

  let tt;
  KG.toast = msg => {
    const el = $("toast"); el.textContent = msg; el.classList.add("on");
    clearTimeout(tt); tt = setTimeout(() => el.classList.remove("on"), 4200);
  };
  KG.ask = (msg, okLabel = "実行する") => new Promise(res => {
    const d = $("ask"); $("ask-msg").textContent = msg; $("ask-ok").textContent = okLabel;
    d.returnValue = ""; d.onclose = () => res(d.returnValue === "ok"); d.showModal();
  });

  /* ファイル保存：通常はブラウザのダウンロード。
     実行環境が専用の保存方法（KG.platformSave）を用意していれば、そちらを使う。 */
  KG.saveFile = async (filename, data) => {
    if (KG.platformSave) {
      const r = await KG.platformSave(filename, data);
      if (r === "saved") return KG.toast(filename + " を保存しました。");
      if (r === "declined") return KG.toast("保存を取りやめました。");
      if (r === "busy") return KG.toast("少し待ってから、もう一度お試しください。");
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return KG.toast(filename + " を書き出しました。");
    }
    $("copy-name").textContent = filename; $("copy-text").value = data.replace(/^\uFEFF/, ""); $("copy").showModal();
  };

  $("copy-do").onclick = async () => {
    const t = $("copy-text");
    try { await navigator.clipboard.writeText(t.value); KG.toast("コピーしました。"); }
    catch { t.focus(); t.select(); KG.toast("選択した内容を手動でコピーしてください。"); }
  };

  /* できごとの通知：送る側は、受け取る機能（学習ログなど）を知らなくてよい */
  const listeners = [];
  KG.onEvent = fn => listeners.push(fn);
  KG.emit = (type, data = {}) => { for (const f of listeners) try { f(type, data); } catch (e) { console.error(e); } };
}
