import { build } from '../src/paper.js';
import { MODELS } from '../src/models.js';
import { Vector3 } from 'three';
const out = {};
for (const m of MODELS) {
  try {
    const { states } = build(m);
    out[m.id] = states.map((s) => s.faces.map((f) => ({ up: f.W.elements[10] > 0, z: f.W.elements[14], flat: f.flat !== false,
      pts: f.poly.map((p) => { const v = new Vector3(p[0], p[1], 0).applyMatrix4(f.W); return [v.x, v.y, v.z]; }) })));
  } catch (e) { console.log(m.id, 'ERR', e.message); }
}
import fs from 'fs'; fs.writeFileSync('/tmp/dbg/states.json', JSON.stringify(out));
for (const k in out) console.log(k, out[k].map((s) => s.length).join(' '));
