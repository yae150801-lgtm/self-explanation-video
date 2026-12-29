/* =====================================================================
 * video-view.js  左側の動画エリア（再生・操作部・チャプター）
 * 自己説明やAIのことは知らない。移動や再生の可否は hooks に尋ねる。
 *
 * init(hooks)
 *   clamp(秒) → [実際に移動できる秒, 制限の理由]
 *   blocked() → 再生できない理由（できるなら空文字）
 *   canResume() → シーク後に再生を続けてよいか
 *   onState(再生中か) … 再生・停止が切り替わったとき
 *   onTick() onSeek(先, 元) onEnded() onReady() onSource() onReviewEnd()
 *   view() → { seen, limit, marks:[{t,label,done,current}], chapters, captions, review, idle }
 * ===================================================================== */
window.KG = window.KG || {};
{
  const { $, esc, mmss, toast, emit } = KG;
  const EPS = 0.05;
  const ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M8 5l12 7-12 7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg>',
    on: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>',
    off: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>'
  };
  let player = null, hooks, scrub = null, url = null, name = "";
  const put = (el, k, v) => { if (el["_" + k] !== v) { el["_" + k] = v; if (k === "html") el.innerHTML = v; else el.setAttribute(k, v); } };

  const V = KG.video = {
    get time() { return player ? player.time : 0; },
    get duration() { return player?.duration || 1; },
    get paused() { return player ? player.paused : true; },
    get info() { return { kind: player?.kind, name, duration: player?.duration || 0 }; },
    play() { player?.play(); },
    pause() { player?.pause(); },
    /* 制限を通さない移動（自動停止・再視聴からの復帰など） */
    jump(t) { scrub = null; player?.seek(t); },
    /* 学習者の操作による移動 */
    seekTo(t, from = V.time) {
      const [to, why] = hooks.clamp(t);
      if (why && t > to + 0.3) toast(why);
      emit("seek", { from, to, t: to });
      player.seek(to);
      hooks.onSeek(to, from);
      V.paint();
    },
    toggle() {
      if (V.paused) {
        const why = hooks.blocked();
        if (why) return toast(why);
        if (V.time >= V.duration - EPS) player.seek(0);
        emit("play", { t: V.time });
        player.play();
      } else V.stop();
    },
    stop() { if (!V.paused) { player.pause(); emit("pause", { t: V.time }); } },
    exitFull() { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); },
    show() { $("player").scrollIntoView({ block: "start" }); },

    useDemo(deck) { name = ""; attach(new KG.DemoPlayer($("host"), KG.demoDecks[deck])); },
    useUrl(src) { name = src; attach(new KG.VideoPlayer($("host"), src)); },
    usePlayer(p) { name = ""; attach(p); },
    setHooks(h) { hooks = h; },
    close() { player?.destroy(); player = null; },

    paint() {
      if (!player) return;
      const D = V.duration, t = scrub ?? V.time, v = hooks.view(), pc = x => (100 * Math.min(1, x / D)).toFixed(2) + "%";
      const sk = $("seek");
      sk.max = D; if (scrub === null) sk.value = t;
      sk.setAttribute("aria-valuetext", `${mmss(t)}／${mmss(D)}`);
      sk.parentElement.style.setProperty("--now", pc(t)); sk.parentElement.style.setProperty("--seen", pc(Math.max(v.seen, t)));
      $("t-now").textContent = mmss(t); $("t-all").textContent = mmss(D);
      put($("play"), "html", V.paused ? ICON.play : ICON.pause);
      put($("play"), "aria-label", V.paused ? "再生" : "一時停止");
      put($("mute"), "html", player.muted || player.volume === 0 ? ICON.off : ICON.on);
      $("big-play").hidden = !(V.paused && t < 0.05 && v.idle);
      put($("marks"), "html", v.marks.map(k => `<i class="${k.done ? "ok" : ""}${k.current ? " cur" : ""}" style="--at:${k.t / D}" title="${esc(k.label)}"></i>`).join("") +
        (v.review ? `<b style="--at:${v.review.start / D};--to:${v.review.end / D}"></b>` : ""));
      const cues = v.captions || [], on = KG.store.get("captions", true), cue = on && cues.find(c => c.start <= t + EPS && t < c.end);
      $("cc").hidden = !cues.length; put($("cc"), "aria-pressed", String(on));
      $("caption").hidden = !cue; put($("caption"), "html", cue ? `<span>${esc(cue.text).replace(/\n/g, "<br>")}</span>` : "");
      const cur = v.chapters.filter(c => c.start <= t + EPS).pop();
      put($("chapters"), "html", v.chapters.map(c => {
        const lock = c.start > v.limit + EPS;
        return `<button data-ch="${c.start}" class="${c === cur ? "cur" : ""}${lock ? " lock" : ""}" ${c === cur ? 'aria-current="true"' : ""}><span>${mmss(c.start)}${lock ? "　回答後" : c === cur ? "　視聴中" : ""}</span>${esc(c.title)}</button>`;
      }).join(""));
      $("review-tag").hidden = !v.review;
      if (v.review) {
        $("review-name").textContent = `${v.review.label}　${mmss(v.review.start)}～${mmss(v.review.end)}`;
        $("review-why").textContent = v.review.reason;
        $("review-left").textContent = `あと${Math.max(0, Math.ceil(v.review.end - t))}秒で問いに戻ります`;
      }
    },

    init(h) {
      hooks = h;
      $("play").onclick = $("big-play").onclick = $("host").onclick = V.toggle;
      $("back").onclick = () => V.seekTo(V.time - 10);
      $("fwd").onclick = () => V.seekTo(V.time + 10);
      $("mute").onclick = () => { player.muted = !player.muted; V.paint(); };
      $("vol").oninput = e => { player.volume = +e.target.value; player.muted = false; V.paint(); };
      $("rate").onchange = e => { emit("rate", { t: V.time, from: player.rate, to: +e.target.value }); player.rate = +e.target.value; };
      $("cc").onclick = () => { const next = !KG.store.get("captions", true); KG.store.set("captions", next); emit("captions", { t: V.time, on: next }); V.paint(); };
      $("full").onclick = () => {
        if (document.fullscreenElement) return V.exitFull();
        const no = () => toast("この環境では全画面表示を利用できません。"), r = $("player").requestFullscreen?.();
        r ? r.catch(no) : no();
      };
      let from = 0, resume = false;
      $("seek").oninput = e => {
        if (scrub === null) { from = V.time; resume = !V.paused; scrub = from; player.pause(); }
        scrub = hooks.clamp(+e.target.value)[0];
        player.seek(scrub); V.paint();
      };
      $("seek").onchange = e => {
        const want = +e.target.value;
        if (scrub === null) from = V.time;
        scrub = null; V.seekTo(want, from);
        if (resume && hooks.canResume()) player.play();
        resume = false;
      };
      $("chapters").onclick = e => { const b = e.target.closest("[data-ch]"); if (b) V.seekTo(+b.dataset.ch); };
      $("review-end").onclick = () => hooks.onReviewEnd();
      document.addEventListener("keydown", e => {
        if ($("learn").hidden || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input,textarea,select,button,summary,dialog")) return;
        if (e.key === " " || e.key === "k") { e.preventDefault(); V.toggle(); }
        if (e.key === "ArrowLeft") V.seekTo(V.time - 10);
        if (e.key === "ArrowRight") V.seekTo(V.time + 10);
      });
    }
  };

  function attach(p) {
    const old = player; player = p; scrub = null;
    old?.destroy();
    const mine = fn => () => { if (player === p) fn(); };
    p.on("tick", mine(() => (scrub === null ? hooks.onTick() : V.paint()))).on("state", mine(() => { hooks.onState(!V.paused); V.paint(); }));
    p.on("ended", mine(() => { if (scrub === null) hooks.onEnded(); }));
    p.on("ready", mine(() => {
      p.rate = +$("rate").value; p.volume = +$("vol").value;
      $("vol-wrap").classList.toggle("none", !!p.silent);
      $("vol").disabled = $("mute").disabled = !!p.silent;
      $("vol-wrap").title = p.silent ? "デモ映像には音声がありません" : "";
      hooks.onReady(); V.paint();
    }));
    p.on("error", mine(() => {
      hooks.onError?.();
      if (!KG.lesson.video.src) return toast("動画を再生できませんでした。");
      $("host").insertAdjacentHTML("beforeend", `<div class="broken"><p>動画を読み込めませんでした。</p><p>通信の状態を確認してください。</p><button class="solid" onclick="location.reload()">再読み込み</button></div>`);
      $("big-play").hidden = true;
    }));
  }
}
