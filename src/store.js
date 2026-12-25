// Local saves and share links.
const K = { done: 'crease-done', mine: 'crease-mine', key: 'crease-apikey' };

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const store = {
  done: () => new Set(read(K.done, [])),
  markDone(id) { const s = this.done(); s.add(id); write(K.done, [...s]); },
  mine: () => read(K.mine, []),
  saveMine(def) {
    const list = this.mine().filter((m) => m.id !== def.id);
    list.unshift(def);
    write(K.mine, list.slice(0, 60));
  },
  removeMine(id) { write(K.mine, this.mine().filter((m) => m.id !== id)); },
  apiKey: () => { try { return localStorage.getItem(K.key) || ''; } catch { return ''; } },
  setApiKey(v) { try { if (v) localStorage.setItem(K.key, v); else localStorage.removeItem(K.key); } catch {} },
};

const round = (v) => (typeof v === 'number' ? Math.round(v * 1e5) / 1e5 : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);

export function encodeModel(def) {
  const slim = round({ n: def.name, c: def.color, b: def.back, p: def.pattern, pa: def.paper, s: def.steps, f: def.face });
  const bytes = new TextEncoder().encode(JSON.stringify(slim));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeModel(str) {
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const o = JSON.parse(new TextDecoder().decode(bytes));
  return validate({ id: 'shared', name: o.n, color: o.c, back: o.b, pattern: o.p, paper: o.pa, steps: o.s, face: o.f });
}

// Keep only fields the engine understands, with sane types.
export function validate(d) {
  const num = (x) => typeof x === 'number' && isFinite(x);
  const pt = (p) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);
  if (!d || !Array.isArray(d.steps) || d.steps.length > 200) throw new Error('No steps found.');
  const hex = (c, f) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : f);
  const paper = d.paper || {};
  const out = {
    id: typeof d.id === 'string' ? d.id.slice(0, 40) : 'm' + Date.now(),
    name: String(d.name || 'My fold').slice(0, 40),
    color: hex(d.color, '#d9553a'), back: hex(d.back, '#f6f1e7'),
    pattern: ['plain', 'stripes', 'dots', 'checks', 'waves'].includes(d.pattern) ? d.pattern : 'plain',
    paper: { w: num(paper.w) ? Math.min(2, Math.max(0.2, paper.w)) : 1, h: num(paper.h) ? Math.min(2, Math.max(0.2, paper.h)) : 1, rot: num(paper.rot) ? paper.rot : 0, start: paper.start === 'back' ? 'back' : 'front' },
    steps: [],
    custom: true,
  };
  for (const s of d.steps) {
    const text = typeof s.text === 'string' ? s.text.slice(0, 200) : '';
    if (s.turn) { out.steps.push({ turn: true, text }); continue; }
    if (num(s.rotate)) { out.steps.push({ rotate: s.rotate, text }); continue; }
    if (s.fold !== 'valley' && s.fold !== 'mountain') throw new Error('Unknown step.');
    const st = { fold: s.fold, text };
    if (pt(s.from) && pt(s.to)) { st.from = s.from; st.to = s.to; }
    else if (Array.isArray(s.line) && pt(s.line[0]) && pt(s.line[1]) && pt(s.move)) { st.line = s.line; st.move = s.move; }
    else throw new Error('A fold is missing its points.');
    if (s.sel && typeof s.sel === 'object') {
      if (num(s.sel.top)) st.sel = { top: Math.max(1, Math.round(s.sel.top)), at: pt(s.sel.at) ? s.sel.at : undefined };
      else if (num(s.sel.bottom)) st.sel = { bottom: Math.max(1, Math.round(s.sel.bottom)), at: pt(s.sel.at) ? s.sel.at : undefined };
    }
    if (s.unfold) st.unfold = true;
    if (num(s.angle) && s.angle > 0 && s.angle < 180) st.angle = s.angle;
    out.steps.push(st);
  }
  if (d.face && typeof d.face === 'object') {
    const eyes = Array.isArray(d.face.eyes) ? d.face.eyes.filter(pt).slice(0, 2) : [];
    out.face = { eyes, nose: pt(d.face.nose) ? d.face.nose : undefined };
  }
  return out;
}
