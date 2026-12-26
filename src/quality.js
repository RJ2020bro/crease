// Graphics quality: three tiers (high, medium, low) and a governor that steps down when frames run
// slow. Every step between two levels changes one thing only (reflection size, pixel ratio, shadow
// size, reflection off, bloom off, pixel ratio, then the plain renderer). Low draws the scene the way
// the game did before the graphics upgrade.
// No DOM access at import time, so Node can test it (test/graphics.mjs).

// One entry per step, best first. pr: pixel-ratio cap; mirror: reflection size (share of the screen,
// 0 = off); post: composer with colour grading; bloom: glow pass; env: PMREM room light;
// detail: normal and roughness maps; motes: dust in the light; shadow: shadow-map size.
const POST = { post: true, bloom: true, env: true, detail: true, motes: 60, msaa: 4 };
export const LEVELS = [
  { tier: 'high', ...POST, pr: 2, mirror: 0.5, shadow: 2048 },
  { tier: 'high', ...POST, pr: 2, mirror: 0.25, shadow: 2048 },               // smaller reflection
  { tier: 'high', ...POST, pr: 1.5, mirror: 0.25, shadow: 2048 },             // pixel ratio
  { tier: 'medium', ...POST, pr: 1.5, mirror: 0.25, shadow: 1024 },           // shadow map
  { tier: 'medium', ...POST, pr: 1.5, mirror: 0, shadow: 1024 },              // reflection off
  { tier: 'medium', ...POST, pr: 1.5, mirror: 0, shadow: 1024, bloom: false }, // bloom off
  { tier: 'medium', ...POST, pr: 1, mirror: 0, shadow: 1024, bloom: false },   // pixel ratio
  { tier: 'low', pr: 1, mirror: 0, post: false, bloom: false, env: false, detail: false, motes: 0, shadow: 1024, msaa: 0 }, // plain renderer
];
export const TIER_LEVEL = { high: 0, medium: 3, low: LEVELS.length - 1 };
const LOWEST = LEVELS.length - 1;

// Pick a start tier from what the device tells us. s: { touch, minScreen, dpr, cores, memory }.
export function detectTier(s = {}) {
  const phone = !!s.touch || (s.minScreen || 9999) < 700;
  const cores = s.cores || 0, mem = s.memory || 0;
  if ((cores && cores <= 2) || (mem && mem <= 2)) return 'low';
  if (phone) return 'medium';
  if ((cores && cores <= 4) || (mem && mem <= 4)) return 'medium';
  return 'high';
}

export function readSignals(w = globalThis) {
  const mm = (q) => { try { return !!w.matchMedia?.(q).matches; } catch { return false; } };
  const scr = w.screen || {};
  return {
    touch: mm('(pointer: coarse)'),
    minScreen: Math.min(scr.width || 9999, scr.height || 9999),
    dpr: w.devicePixelRatio || 1,
    cores: w.navigator?.hardwareConcurrency || 0,
    memory: w.navigator?.deviceMemory || 0,
    reducedMotion: mm('(prefers-reduced-motion: reduce)'),
  };
}

// ?quality=low|medium|high forces a tier and turns the governor off.
export function forcedTier(search = '') {
  const q = new URLSearchParams(search).get('quality');
  return q && q in TIER_LEVEL ? q : null;
}

// A level the governor stepped down to is remembered for a day only, so one bad session (a hot phone,
// a busy laptop) never keeps a device below its tier for good, and the governor can still climb back
// from it. Stored as {"lv":n,"t":ms}; anything else (an older plain number) is ignored.
export const SAVED_KEY = 'crease-quality';
export const SAVED_FOR = 24 * 3600 * 1000;
export function savedLevel(raw, now, detected) {
  try {
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return detected;
    const lv = s.lv | 0;
    if (!(now - s.t >= 0 && now - s.t < SAVED_FOR)) return detected;
    return lv > detected && lv < LEVELS.length ? lv : detected;
  } catch { return detected; }
}
export const saveValue = (lv, now) => JSON.stringify({ lv, t: now });

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
// common display intervals (144, 120, 90, 60 and 30 Hz)
const RATES = [1000 / 144, 1000 / 120, 1000 / 90, 1000 / 60, 1000 / 30];
// the slowest common display rate at or above what drawn frames reached (they may be GPU-bound)
const snapDown = (ms) => RATES.filter((r) => r <= ms * 1.05).pop() || ms;

// Watches frame times and steps the level down when the GPU can't keep up, and back up when it can.
//
// The display's own frame interval is measured first (median rAF delta over a warm-up after the
// shaders have compiled, preferring frames that drew nothing, since those tick at the display's rate;
// if every frame drew, the nearest common display rate at or below their pace; later idle frames, and
// drawn frames that come faster, keep it current), so a steady cap is normal: an iPhone in Low Power Mode at 30 fps,
// a 90/120/144 Hz screen or the game's own frame cap never sheds effects. A drawn frame counts as slow
// only when the smoothed time (median of three, then an exponential average) is over
// 1.25 x max(display interval, frame cap), and never while it keeps 55 fps or better. After `slowFor`
// ms of slow drawing it drops one step. It climbs back one step after `fastFor` ms of frames at the
// display's rate, never above the start tier; a step that had to be dropped twice (or right after
// climbing back to it) stays off for the session. Single long frames (shader compiles, tab switches)
// are ignored, and there is a few seconds' grace after load and after a scene change (grace()), and a
// shorter one after each level change.
export class Governor {
  constructor({
    start = 0, ceiling = start, forced = false, frameCap = 0,
    slowFor = 1500, fastFor = 8000, warmup = 1500, grace = 3000, changeGrace = 1500, riseGap = 15000,
    minSlowMs = 1000 / 55, same = null, onChange = null,
  } = {}) {
    this.level = start;
    this.ceiling = Math.min(ceiling, start); // best level it may climb back to
    this.forced = forced;
    this.frameCap = frameCap;
    this.slowFor = slowFor; this.fastFor = fastFor; this.warmupFor = warmup;
    this.graceMs = grace; this.changeGrace = changeGrace; this.riseGap = riseGap;
    this.minSlowMs = minSlowMs;
    this.same = same;            // (a, b) => true when two levels look and cost the same on this device
    this.onChange = onChange;
    this.clock = 0;
    this.hold = grace;           // no decisions before this (the first frames compile shaders)
    this.warm = null;            // { all, idle, until } while measuring
    this.baseline = 0;           // the display's frame interval, ms (0 until measured)
    this.idle = [];              // recent deltas of frames that drew nothing, to follow a changed cap
    this.lastDrop = -Infinity; this.lastRise = -Infinity;
    this.drops = new Map();      // level -> times it was dropped from
    this.recent = []; this.ema = 0; this.slow = 0; this.fast = 0;
  }

  get slowMs() { return Math.max(1.25 * Math.max(this.baseline, this.frameCap), this.minSlowMs); }
  get fastMs() { return Math.max(this.baseline, this.frameCap) * 1.15 + 0.5; }

  // more grace, e.g. after loading a new model
  grace(ms = this.graceMs) {
    this.hold = Math.max(this.hold, this.clock + ms);
    this.recent = []; this.ema = 0; this.slow = 0; this.fast = 0;
  }

  // a drawn frame right after another drawn one
  sample(ms) { return this.frame(ms, true); }

  // every animation frame: ms since the last one; drawn: this frame and the one before both drew;
  // idle: neither drew (those tick at the display's own rate)
  frame(ms, drawn = true, idle = !drawn) {
    if (this.forced || !(ms > 0)) return false;
    this.clock += Math.min(ms, 250);
    if (ms > 250) { this.recent = []; return false; }   // a stall, not a trend
    if (idle) {
      this.idle.push(ms);
      if (this.idle.length >= 32) { if (this.baseline) this.baseline = Math.min(50, Math.max(4, median(this.idle))); this.idle.length = 0; }
    }
    if (this.clock < this.hold) return false;           // settling after load or a change
    if (!this.baseline) {
      // warm-up: measure the display's frame interval
      if (!this.warm) this.warm = { all: [], idle: [], until: this.clock + this.warmupFor };
      this.warm.all.push(ms); if (idle) this.warm.idle.push(ms);
      if (this.clock < this.warm.until) return false;
      // frames that drew nothing tick at the display's rate; if every frame drew, they may have been
      // GPU-bound, so take the nearest common display rate at or below their pace
      const ms0 = this.warm.idle.length >= 10 ? median(this.warm.idle) : snapDown(median(this.warm.all));
      this.baseline = Math.min(50, Math.max(4, ms0));
      this.warm = null;
      return false;
    }
    if (!drawn) return false;
    // median of the last three drawn frames, so one long frame moves nothing
    this.recent.push(ms); if (this.recent.length > 3) this.recent.shift();
    const m = median(this.recent);
    if (this.recent.length === 3 && m < this.baseline * 0.8) this.baseline = Math.max(4, m); // the display is faster than measured
    this.ema = this.ema ? this.ema + (m - this.ema) * 0.1 : m;
    if (this.ema > this.slowMs) { this.slow += ms; this.fast = 0; } else this.slow = Math.max(0, this.slow - ms * 0.5);
    if (this.slow >= this.slowFor && this.level < LOWEST) return this.drop();
    if (this.ema <= this.fastMs) this.fast += ms; else this.fast = 0;
    if (this.fast >= this.fastFor && this.level > this.ceiling && this.clock - this.lastDrop > this.riseGap) return this.rise();
    return false;
  }

  drop() {
    const from = this.level;
    let to = from + 1;
    while (to < LOWEST && this.same && this.same(from, to)) to++;   // skip steps that change nothing here
    const n = (this.drops.get(from) || 0) + 1;
    this.drops.set(from, n);
    // dropped twice, or straight after climbing back to it: that step stays off for the session
    if (n >= 2 || this.clock - this.lastRise < 10000) this.ceiling = Math.max(this.ceiling, to);
    this.lastDrop = this.clock;
    return this.set(to);
  }

  rise() {
    let to = this.level - 1;
    while (to - 1 >= this.ceiling && this.same && this.same(to - 1, to)) to--;
    if (to < this.ceiling) return false;
    this.lastRise = this.clock;
    return this.set(to);
  }

  set(level) {
    level = Math.max(0, Math.min(LOWEST, level));
    if (level === this.level) return false;
    this.level = level;
    this.recent = []; this.ema = 0; this.slow = 0; this.fast = 0;
    this.hold = this.clock + this.changeGrace;
    this.onChange && this.onChange(level);
    return true;
  }
}
