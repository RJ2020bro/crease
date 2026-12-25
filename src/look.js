import { paperSize, sheetPolys } from './paper.js';
// Paper textures, drawn once per model: colour, a quiet print and paper fibre.
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function fibre(g, n, seed, strength) {
  const r = rng(seed);
  const img = g.getImageData(0, 0, n, n);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const k = (r() - 0.5) * strength;
    d[i] += k; d[i + 1] += k; d[i + 2] += k;
  }
  g.putImageData(img, 0, 0);
  // long soft fibres
  g.globalAlpha = 0.05;
  g.lineWidth = 1;
  for (let i = 0; i < n * 0.9; i++) {
    const x = r() * n, y = r() * n, a = r() * Math.PI, l = 6 + r() * 22;
    g.strokeStyle = r() > 0.5 ? '#ffffff' : '#000000';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.globalAlpha = 1;
}

function shade(hex, k) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + k)));
  return '#' + c.getHexString();
}

function pattern(g, n, kind, col) {
  const ink = shade(col, -0.06), lite = shade(col, 0.07);
  g.save();
  if (kind === 'stripes') {
    g.fillStyle = lite;
    for (let x = -n; x < n * 2; x += n / 10) { g.save(); g.translate(x, 0); g.rotate(0); g.fillRect(0, 0, n / 40, n); g.restore(); }
  } else if (kind === 'dots') {
    g.fillStyle = lite;
    const s = n / 16;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      g.beginPath(); g.arc((x + (y % 2) * 0.5) * s, (y + 0.5) * s, s * 0.14, 0, Math.PI * 2); g.fill();
    }
  } else if (kind === 'checks') {
    g.fillStyle = ink;
    const s = n / 12;
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if ((x + y) % 2) g.fillRect(x * s, y * s, s, s);
  } else if (kind === 'waves') {
    g.strokeStyle = lite; g.lineWidth = n / 160;
    const s = n / 10;
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) {
      for (let k = 1; k <= 3; k++) { g.beginPath(); g.arc((x + (y % 2) * 0.5) * s, y * s * 0.55, (s / 2) * (k / 3), Math.PI, 0); g.stroke(); }
    }
  }
  g.restore();
}

export function paperTextures(model, size) {
  const n = size || (matchMedia('(pointer: coarse)').matches ? 512 : 1024);
  const make = (col, pat, seed) => {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = col; g.fillRect(0, 0, n, n);
    if (pat && pat !== 'plain') pattern(g, n, pat, col);
    fibre(g, n, seed, 9);
    const base = document.createElement('canvas');
    base.width = base.height = n;
    base.getContext('2d').drawImage(c, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.userData = { base, g, n };
    return t;
  };
  const tex = { front: make(model.color || '#d9553a', model.patternBack ? null : model.pattern, 7), back: make(model.back || '#f6f1e7', model.patternBack ? model.pattern : null, 11) };
  // multi-sheet models: each sheet can be its own colour
  if (model.paper?.sheets?.some((s) => s.color)) {
    const [w, h] = paperSize(model.paper);
    const polys = sheetPolys(model.paper);
    for (const [key, side] of [['front', 'color'], ['back', 'back']]) {
      const t = tex[key], { base, g, n } = t.userData;
      model.paper.sheets.forEach((sh, i) => {
        if (!sh[side]) return;
        g.save(); g.beginPath();
        polys[i].forEach(([x, y], k) => { const X = ((x + w / 2) / w) * n, Y = (1 - (y + h / 2) / h) * n; k ? g.lineTo(X, Y) : g.moveTo(X, Y); });
        g.closePath(); g.clip();
        g.fillStyle = sh[side]; g.fillRect(0, 0, n, n);
        if (side === 'color' && sh.pattern && sh.pattern !== 'plain') pattern(g, n, sh.pattern, sh[side]);
        fibre(g, n, 13 + i, 9);
        g.restore();
      });
      base.getContext('2d').drawImage(g.canvas, 0, 0);
      t.needsUpdate = true;
    }
  }
  return tex;
}

// Press the creases into both sides of the paper: a soft dark valley with a light edge beside it,
// the way a real fold leaves a mark after you open it.
export function drawCreases(tex, segs, w, h) {
  const { base, g, n } = tex.userData;
  g.drawImage(base, 0, 0);
  const X = (x) => ((x + w / 2) / w) * n, Y = (y) => (1 - (y + h / 2) / h) * n;
  const lw = Math.max(1, n / 420);
  g.lineCap = 'round';
  for (const [pass, col, off] of [[0, 'rgba(255,255,255,0.32)', lw * 0.9], [1, 'rgba(70,45,30,0.26)', 0]]) {
    g.strokeStyle = col;
    g.lineWidth = pass ? lw * 1.3 : lw;
    g.beginPath();
    for (const [a, b] of segs) {
      const dx = Y(b[1]) - Y(a[1]), dy = -(X(b[0]) - X(a[0]));
      const L = Math.hypot(dx, dy) || 1;
      const ox = (dx / L) * off, oy = (dy / L) * off;
      g.moveTo(X(a[0]) + ox, Y(a[1]) + oy); g.lineTo(X(b[0]) + ox, Y(b[1]) + oy);
    }
    g.stroke();
  }
  tex.needsUpdate = true;
}

// The craft desk under the paper: a wooden table and a green cutting mat (same look as Fold).
function cnv(n) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }
export function woodCanvas(n = 1024, seed = 13) {
  const c = cnv(n), ctx = c.getContext('2d');
  ctx.fillStyle = '#d8b88f';
  ctx.fillRect(0, 0, n, n);
  const r = rng(seed);
  const planks = 6;
  for (let p = 0; p < planks; p++) {
    const y0 = (p * n) / planks, h = n / planks;
    const tone = 0.9 + r() * 0.18;
    ctx.fillStyle = `rgb(${Math.round(214 * tone)},${Math.round(178 * tone)},${Math.round(136 * tone)})`;
    ctx.fillRect(0, y0, n, h);
    for (let i = 0; i < 70; i++) {
      const yy = y0 + r() * h, amp = 1 + r() * 4, ph = r() * 6, f = 0.004 + r() * 0.01;
      ctx.strokeStyle = r() < 0.6 ? `rgba(120,80,45,${0.05 + r() * 0.1})` : `rgba(255,235,205,${0.05 + r() * 0.08})`;
      ctx.lineWidth = 0.6 + r() * 1.6;
      ctx.beginPath();
      for (let x = 0; x <= n; x += 16) { const y = yy + Math.sin(x * f + ph) * amp; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(90,60,35,0.35)';
    ctx.fillRect(0, y0, n, 2);
  }
  return c;
}
export function woodTexture(n) {
  const t = new THREE.CanvasTexture(woodCanvas(n));
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
export function matTexture(n = 1024, cells = 20) {
  const c = cnv(n), ctx = c.getContext('2d');
  ctx.fillStyle = '#8dbf9f';
  ctx.fillRect(0, 0, n, n);
  const s = n / cells;
  for (let i = 0; i <= cells; i++) {
    const major = i % 5 === 0;
    ctx.strokeStyle = major ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = major ? 2.2 : 1;
    ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, n); ctx.moveTo(0, i * s); ctx.lineTo(n, i * s); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1.2;
  for (let k = -n; k < n * 2; k += s * 5) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + n, n); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `600 ${Math.round(s * 0.42)}px Helvetica, Arial`;
  for (let i = 1; i < cells; i++) { ctx.fillText(String(i), i * s + 3, s * 0.5); ctx.fillText(String(i), 3, i * s + s * 0.45); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
