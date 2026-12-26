// Graphics quality: three tiers (high, medium, low) and a governor that steps down when frames run
// slow. The steps between tiers go in this order: reflections off, then bloom off, then lower resolution
// and the plain renderer. Low draws the scene the way the game did before the graphics upgrade.
// No DOM access at import time, so Node can test it (test/quality.mjs).

// One entry per step, best first. pr: pixel-ratio cap; mirror: reflection size (share of the screen,
// 0 = off); post: composer with colour grading; bloom: glow pass; env: PMREM room light;
// detail: normal and roughness maps; motes: dust in the light; shadow: shadow-map size.
export const LEVELS = [
  { tier: 'high', pr: 2, mirror: 0.5, post: true, bloom: true, env: true, detail: true, motes: 90, shadow: 2048, msaa: 4 },
  { tier: 'medium', pr: 1.5, mirror: 0.25, post: true, bloom: true, env: true, detail: true, motes: 45, shadow: 1024, msaa: 4 },
  { tier: 'medium', pr: 1.5, mirror: 0, post: true, bloom: true, env: true, detail: true, motes: 45, shadow: 1024, msaa: 4 },
  { tier: 'medium', pr: 1.5, mirror: 0, post: true, bloom: false, env: true, detail: true, motes: 45, shadow: 1024, msaa: 4 },
  { tier: 'low', pr: 1, mirror: 0, post: false, bloom: false, env: false, detail: false, motes: 0, shadow: 1024, msaa: 0 },
];
export const TIER_LEVEL = { high: 0, medium: 1, low: LEVELS.length - 1 };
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

// Watches the time between frames that were both drawn. If the smoothed time stays above
// `slowMs` for `slowFor` ms of drawing, it drops one step. It climbs back one step only after a long
// run of frames at the display's own rate, never above the start level, and gives up on a step that
// had to be dropped again soon after.
export class Governor {
  constructor({ start = 0, ceiling = start, forced = false, slowMs = 20, slowFor = 2000, fastFor = 8000, onChange = null } = {}) {
    this.level = start;
    this.ceiling = ceiling;   // best level it may climb back to
    this.forced = forced;
    this.slowMs = slowMs; this.slowFor = slowFor; this.fastFor = fastFor;
    this.onChange = onChange;
    this.ema = 0; this.slow = 0; this.fast = 0; this.refresh = Infinity;
    this.hold = 1500; this.clock = 0; // the first frames compile shaders this.lastDrop = -Infinity; this.lastRise = -Infinity;
  }

  // ms: time since the last drawn frame, for a frame drawn right after another one
  sample(ms) {
    if (this.forced || !(ms > 0)) return false;
    this.clock += Math.min(ms, 250);
    if (ms > 250) return false;                  // a stall (shader compile, tab switch), not a trend
    if (this.clock < this.hold) return false;    // settling after a change
    if (ms >= 6) this.refresh = Math.min(this.refresh, ms);
    this.ema = this.ema ? this.ema + (ms - this.ema) * 0.1 : ms;
    if (this.ema > this.slowMs) { this.slow += ms; this.fast = 0; } else this.slow = Math.max(0, this.slow - ms * 0.5);
    if (this.slow >= this.slowFor && this.level < LOWEST) {
      // a step that had to come back down soon after climbing up is not tried again
      if (this.clock - this.lastRise < 10000) this.ceiling = Math.max(this.ceiling, this.level + 1);
      this.lastDrop = this.clock;
      return this.set(this.level + 1);
    }
    // smooth: keeping up with the display (about 16.7 ms at 60 Hz, 8.3 ms at 120 Hz)
    const smooth = this.ema <= Math.min(this.slowMs * 0.95, Math.max(this.refresh * 1.12, 9));
    if (smooth) this.fast += ms; else this.fast = 0;
    if (this.fast >= this.fastFor && this.level > this.ceiling && this.clock - this.lastDrop > 15000) {
      this.lastRise = this.clock;
      return this.set(this.level - 1);
    }
    return false;
  }

  set(level) {
    level = Math.max(0, Math.min(LOWEST, level));
    if (level === this.level) return false;
    this.level = level;
    this.ema = 0; this.slow = 0; this.fast = 0;
    this.hold = this.clock + 1500;
    this.onChange && this.onChange(level);
    return true;
  }
}
