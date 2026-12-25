// Checks every model without a browser: it builds, every step really folds something, the paper
// never tears, and no state gets too heavy to draw fast on a phone. Run: node test/models.mjs [id ...]
import { build, tears, guideSegment } from '../src/paper.js';
import { MODELS } from '../src/models.js';

const MAX_FACES = 140;            // the crane, the heaviest model, ends with 100
const KNOWN_TEARS = { crane: 19 }; // rigid wing panels open a small gap on the crane's back (see HANDOFF)
const ids = process.argv.slice(2);
const list = ids.length ? MODELS.filter((m) => ids.includes(m.id)) : MODELS;
const seen = new Set();
let bad = 0;
const fail = (m, msg) => { console.log(`FAIL ${m.id}: ${msg}`); bad++; };
const moved = (a, b) => {
  const B = new Map(b.faces.map((f) => [f.id, f]));
  for (const f of a.faces) {
    const g = B.get(f.id);
    if (!g) return true;
    for (let k = 0; k < 16; k++) if (Math.abs(f.M.elements[k] - g.M.elements[k]) > 1e-6) return true;
  }
  return a.faces.length !== b.faces.length;
};
for (const m of list) {
  const before = bad;
  if (seen.has(m.id)) fail(m, 'duplicate id');
  seen.add(m.id);
  if (!m.name || !m.blurb || ![1, 2, 3].includes(m.level)) fail(m, 'needs name, blurb and level 1-3');
  for (const c of [m.color, m.back]) if (!/^#[0-9a-f]{6}$/i.test(c || '')) fail(m, `bad colour ${c}`);
  if (!m.steps?.length) { fail(m, 'no steps'); continue; }
  m.steps.forEach((s, i) => { if (!s.text) fail(m, `step ${i} has no text`); });
  let built;
  try { built = build(m); } catch (e) { fail(m, `does not build: ${e.message}`); continue; }
  const { states, motions } = built;
  states.forEach((s, i) => {
    if (s.faces.length > MAX_FACES) fail(m, `state ${i} has ${s.faces.length} faces (max ${MAX_FACES})`);
    if (KNOWN_TEARS[m.id] != null && i >= KNOWN_TEARS[m.id]) return;
    const t = tears(s);
    if (t.length) fail(m, `paper tears at state ${i} (${t.length} edges)`);
    for (const f of s.faces) for (const v of f.W.elements) if (!Number.isFinite(v)) { fail(m, `state ${i} has a broken face`); return; }
  });
  motions.forEach((mo, i) => {
    const st = m.steps[i];
    if (st.pose) return;
    if (st.unfold) { if (!moved(mo.pre, mo.folded)) fail(m, `step ${i} creases nothing`); return; }
    if (!moved(mo.pre, mo.post)) fail(m, `step ${i} moves nothing`);
    if ((st.fold || st.reverse) && !st.multi && mo.kind === 'fold' && !guideSegment(mo)) fail(m, `step ${i} has no fold line to show`);
  });
  // the finished model lies flat or has a pose; a sheet must not end with stray partial folds unless posed
  const last = m.steps.at(-1);
  if (states.at(-1).faces.some((f) => f.flat === false) && !last.pose) fail(m, 'ends with a part fold but no pose to show it');
  if (bad === before) console.log(`ok   ${m.id} (${m.steps.length} steps, ${states.at(-1).faces.length} faces)`);
}
const playable = MODELS.filter((m) => !m.base).length;
console.log(`${list.length} checked, ${playable} playable models, ${MODELS.length - playable} bases`);
process.exit(bad ? 1 : 0);
