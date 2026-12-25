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

export function unlock() { if (init() && ctx.state === 'suspended') ctx.resume(); }
export function soundOn() { return on; }
export function setSound(v) { on = v; try { localStorage.setItem('crease-sound', v ? 'on' : 'off'); } catch {} }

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
  // a soft wooden note that climbs a pentatonic scale as the model comes together
  note(k) {
    if (!on || !init()) return;
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const hz = 392 * Math.pow(2, scale[Math.round(Math.max(0, Math.min(1, k)) * (scale.length - 1))] / 12);
    const t = ctx.currentTime + 0.02;
    for (const [mul, g0, d] of [[1, 0.05, 0.5], [2.01, 0.015, 0.25], [3.98, 0.006, 0.12]]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = hz * mul;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(g0, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d + 0.05);
    }
  },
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
