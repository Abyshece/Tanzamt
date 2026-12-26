import fs from "node:fs";

const durations = JSON.parse(fs.readFileSync(new URL("../data/youtube-durations.json", import.meta.url), "utf8"));

/** A YouTube player for tests: same API, no network, 5x faster. Put it in place of the real script. */
export const stub = `(() => {
  const SPEED = 5, DUR = ${JSON.stringify(durations)};
  window.__bad = new Set(); window.__hang = new Set(); window.__decks = []; window.__blockAll = !!window.__startBlocked;
  class Player {
    constructor(el, o) {
      this.o = o; this.vol = 100; this.m = false; this.st = -1; this.t = 0; this.at = 0; this.id = null;
      const f = document.createElement("iframe"); f.title = "stub"; el.replaceWith(f); this.el = f;
      window.__decks.push(this); setTimeout(() => o.events.onReady(), 50);
    }
    set(s) { if (this.st === 1 && s !== 1) this.t = this.getCurrentTime(); if (s === 1 && this.st !== 1) this.at = performance.now(); this.st = s; setTimeout(() => this.o.events.onStateChange({ data: s }), 0); }
    loadVideoById({ videoId, startSeconds }) {
      this.set(3); this.id = videoId; this.t = startSeconds; clearTimeout(this.lt); clearTimeout(this.et);
      if (window.__onLoad) window.__onLoad(this.el, videoId);
      if (window.__hang.has(videoId)) return;
      if (window.__needTap && !this.m) { this.lt = setTimeout(() => { this.st = -1; this.o.events.onAutoplayBlocked(); }, 100); return; }
      this.lt = setTimeout(() => { if (window.__blockAll || window.__bad.has(videoId)) { this.st = -1; return this.o.events.onError({ data: 150 }); } this.set(1); }, 150);
    }
    getVideoData() { return { video_id: this.id }; }
    playVideo() { if (this.id && this.st !== 1) this.set(1); }
    pauseVideo() { if (this.st === 1 || this.st === 3) this.set(2); }
    seekTo(s) { this.t = s; this.at = performance.now(); }
    mute() { this.m = true; } unMute() { this.m = false; } isMuted() { return this.m; }
    setVolume(v) { this.vol = v; } getVolume() { return this.vol; }
    stall() { this.t = this.getCurrentTime(); this.st = 3; clearTimeout(this.lt); }
    getCurrentTime() { return this.st === 1 ? this.t + ((performance.now() - this.at) / 1000) * SPEED : this.t; }
    getDuration() { return this.id && this.st !== 3 ? DUR[this.id] ?? 240 : 0; }
    destroy() { this.st = -1; this.el.remove(); window.__decks = window.__decks.filter((d) => d !== this); }
  }
  window.YT = { Player }; setTimeout(() => window.onYouTubeIframeAPIReady(), 20);
  // sample what comes out of the speakers
  window.__log = [];
  setInterval(() => window.__log.push({ t: performance.now(), v: window.__decks.map((d) => (d.st === 1 && !d.m ? d.vol : 0)) }), 20);
})();`;
