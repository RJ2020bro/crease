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
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { front: make(model.color || '#d9553a', model.pattern, 7), back: make(model.back || '#f6f1e7', null, 11) };
}
