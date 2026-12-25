// Paper sounds made from filtered noise, so nothing has to download.
let ctx = null, noise = null;
let on = true;
try { on = localStorage.getItem('crease-sound') !== 'off'; } catch {}

function init() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  const n = ctx.sampleRate;
  noise = ctx.createBuffer(1, n, n);
  const d = noise.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }
  return true;
}

export function unlock() { if (init() && ctx.state === 'suspended') ctx.resume(); music.start(); }
export function soundOn() { return on; }
export function setSound(v) { on = v; try { localStorage.setItem('crease-sound', v ? 'on' : 'off'); } catch {} music.start(); }

// Background music: Beethoven's "Pastoral" sonata (op. 28), played by Karine Gilanyan for Musopen,
// released into the public domain (see CREDITS.md). Second movement first, then the first.
// Streamed by an <audio> element and sent through a gain node, because iPhones ignore audio.volume.
const TRACKS = ['audio/beethoven-andante.mp3', 'audio/beethoven-allegro.mp3'];
const MUSIC_VOL = 0.32;
let musicOn = true;
try { musicOn = localStorage.getItem('crease-music') !== 'off'; } catch {}
export const music = {
  el: null, gain: null, k: 0,
  setup() {
    if (this.el || !init()) return !!this.el;
    const el = new Audio(); el.preload = 'none';
    el.src = window.CREASE_MUSIC?.[0] || TRACKS[0];
    el.addEventListener('ended', () => { this.k = (this.k + 1) % TRACKS.length; el.src = window.CREASE_MUSIC?.[this.k] || TRACKS[this.k]; el.play().catch(() => {}); });
    try { const src = ctx.createMediaElementSource(el); this.gain = ctx.createGain(); this.gain.gain.value = 0; src.connect(this.gain).connect(ctx.destination); } catch { this.gain = null; }
    this.el = el;
    document.addEventListener('visibilitychange', () => (document.hidden ? this.el.pause() : this.start()));
    return true;
  },
  on() { return musicOn; },
  set(v) { musicOn = v; try { localStorage.setItem('crease-music', v ? 'on' : 'off'); } catch {} this.start(); },
  start() {
    if (navigator.webdriver) return;
    if (!on || !musicOn) { if (this.el) this.fade(0, () => this.el.pause()); return; }
    if (!this.setup() || document.hidden) return;
    this.el.play().then(() => this.fade(MUSIC_VOL)).catch(() => {});
  },
  // folding is the star: the music dips a little while a fold plays
  duck(d = 0.6) { if (this.gain && musicOn && on) { const t = ctx.currentTime, g = this.gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(MUSIC_VOL * d, t + 0.15); g.linearRampToValueAtTime(MUSIC_VOL, t + 1.4); } },
  fade(v, done) {
    if (!this.gain) { if (this.el) this.el.volume = v ? 1 : 0; done?.(); return; }
    const t = ctx.currentTime, g = this.gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + 1.2);
    if (done) setTimeout(done, 1300);
  },
};

function burst({ dur = 0.25, freq = 2400, q = 0.8, gain = 0.25, attack = 0.02, type = 'bandpass', sweep = 0 }) {
  if (!on || !init()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t, Math.random() * 0.5, dur + 0.05);
}

export const sfx = {
  swish() { burst({ dur: 0.32, freq: 1600, q: 0.6, gain: 0.16, attack: 0.08, sweep: 2.2 }); },
  crease() { burst({ dur: 0.09, freq: 3800, q: 1.4, gain: 0.32, attack: 0.004 }); burst({ dur: 0.16, freq: 900, q: 0.9, gain: 0.12, attack: 0.01 }); },
  tap() { burst({ dur: 0.05, freq: 5200, q: 2, gain: 0.08, attack: 0.003 }); },
  note() {},
  star(i) {
    if (!on || !init()) return;
    const t = ctx.currentTime;
    const hz = [659.25, 783.99, 1046.5][i] || 1046.5;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.5);
  },
  done() {
    if (!on || !init()) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((hz, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, t + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.09, t + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.6);
      o.connect(g).connect(ctx.destination); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.65);
    });
  },
};
