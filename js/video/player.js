/* =====================================================================
 * player.js  動画プレイヤー（対話機能からは独立）
 * DemoPlayer と VideoPlayer は同じ操作口をもつ。
 *   play() pause() seek(秒) time duration paused rate volume muted destroy()
 *   イベント: "tick"（再生中・移動時） "state"（再生/停止） "ready" "ended" "error"
 * 学習の流れ（自動停止・再視聴など）は app.js が担当する。
 * ===================================================================== */
window.KG = window.KG || {};
{
  class Base extends EventTarget {
    emit(name) { this.dispatchEvent(new Event(name)); }
    on(name, fn) { this.addEventListener(name, fn); return this; }
  }

  KG.DemoPlayer = class extends Base {
    constructor(host, deck) {
      super();
      this.kind = "demo"; this.deck = deck; this.silent = true;
      this.el = document.createElement("div");
      this.el.className = "demo";
      host.replaceChildren(this.el);
      this._t = 0; this.rate = 1; this.volume = 1; this.muted = false; this.paused = true;
      this.deck.render(this.el, 0);
      setTimeout(() => this.emit("ready"));
    }
    get duration() { return this.deck.duration; }
    get time() { return this._t; }
    play() {
      if (!this.paused) return;
      this.paused = false;
      let prev = performance.now();
      this._timer = setInterval(() => {
        const now = performance.now();
        this._t = Math.min(this.duration, this._t + Math.min(1.5, (now - prev) / 1000) * this.rate);
        prev = now;
        this.deck.render(this.el, this._t);
        this.emit("tick");
        if (!this.paused && this._t >= this.duration) { this.pause(); this.emit("ended"); }
      }, 50);
      this.emit("state");
    }
    pause() {
      if (this.paused) return;
      this.paused = true; clearInterval(this._timer); this.emit("state");
    }
    seek(t) {
      this._t = Math.max(0, Math.min(this.duration, t));
      this.deck.render(this.el, this._t);
      this.emit("tick");
    }
    destroy() { this.paused = true; clearInterval(this._timer); }
  };

  KG.VideoPlayer = class extends Base {
    constructor(host, url) {
      super();
      this.kind = "video";
      const v = this.el = document.createElement("video");
      v.playsInline = true; v.preload = "auto"; v.disablePictureInPicture = true;
      v.addEventListener("loadedmetadata", () => this.emit("ready"));
      v.addEventListener("error", () => this.emit("error"));
      v.addEventListener("ended", () => { this.emit("tick"); this.emit("ended"); });
      v.addEventListener("seeked", () => this.emit("tick"));
      for (const e of ["play", "pause"]) v.addEventListener(e, () => this.emit("state"));
      /* timeupdateは間隔が粗いので、停止位置の精度のため自前で監視する */
      this._timer = setInterval(() => { if (!v.paused && !v.seeking) this.emit("tick"); }, 50);
      host.replaceChildren(v);
      v.src = url;
    }
    get duration() { return Number.isFinite(this.el.duration) ? this.el.duration : 0; }
    get time() { return this.el.currentTime; }
    get paused() { return this.el.paused; }
    get rate() { return this.el.playbackRate; } set rate(r) { this.el.defaultPlaybackRate = this.el.playbackRate = r; }
    get volume() { return this.el.volume; } set volume(v) { this.el.volume = v; }
    get muted() { return this.el.muted; } set muted(m) { this.el.muted = m; }
    play() { this.el.play().catch(() => this.emit("state")); }
    pause() { this.el.pause(); }
    seek(t) { this.el.currentTime = Math.max(0, Math.min(this.duration || t, t)); }
    destroy() { clearInterval(this._timer); this.el.pause(); this.el.removeAttribute("src"); this.el.load(); }
  };
}
