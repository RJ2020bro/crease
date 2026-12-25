// Dev check: build models, report tears per step, and draw every state as SVG (top view).
// node tools/check.mjs [modelId ...] [--out file.html]
import { writeFileSync } from 'fs';
import { build, tears } from '../src/paper.js';
import { MODELS } from '../src/models.js';
import { Vector3 } from 'three';

const args = process.argv.slice(2);
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
const ids = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
const list = ids.length ? ids.map((id) => MODELS.find((m) => m.id === id)).filter(Boolean) : MODELS;
const v = new Vector3();
let html = '<html><body style="background:#eee;font:12px sans-serif">';
let fail = 0;
for (const m of list) {
  let built;
  try { built = build(m); } catch (e) { console.log(`FAIL ${m.id}: ${e.message}`); fail++; continue; }
  const { states } = built;
  const msgs = [];
  states.forEach((s, i) => { const t = tears(s); if (t.length) msgs.push(`state ${i}: ${t.length} torn edges`); });
  console.log(`${msgs.length ? 'TEAR' : 'ok  '} ${m.id} ${states.length - 1} steps, ${states.at(-1).faces.length} faces ${msgs.join('; ')}`);
  if (msgs.length) fail++;
  html += `<h3>${m.id}</h3><div style="display:flex;flex-wrap:wrap;gap:6px">`;
  states.forEach((s, i) => {
    const b = s.bounds(); const sc = 170 / Math.max(b.x1 - b.x0, b.y1 - b.y0, 0.2);
    let g = '';
    const fs = [...s.faces].sort((a, c) => a.W.elements[14] - c.W.elements[14]);
    for (const f of fs) {
      const pts = f.poly.map((p) => { v.set(p[0], p[1], 0).applyMatrix4(f.W); return `${((v.x - b.x0) * sc + 10).toFixed(1)},${((b.y1 - v.y) * sc + 10).toFixed(1)}`; }).join(' ');
      const up = f.W.elements[10] > 0;
      g += `<polygon points="${pts}" fill="${up ? m.color : m.back}" fill-opacity="1" stroke="#222" stroke-width="0.6"/>`;
    }
    const t = i < m.steps.length ? (m.steps[i].text || '').slice(0, 40) : 'done';
    html += `<div style="background:#fff;padding:4px"><svg width="190" height="190">${g}</svg><div style="width:190px">${i}: ${t}</div></div>`;
  });
  html += '</div>';
}
if (out) writeFileSync(out, html + '</body></html>');
process.exit(fail ? 1 : 0);
