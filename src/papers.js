// Papers you can fold with. Most unlock with stars; one is free to try each day.

export const PAPERS = [
  { id: 'own', name: 'Original', stars: 0 },
  { id: 'kraft', name: 'Kraft', a: '#b4855a', b: '#efe5d3', pattern: 'plain', stars: 0 },
  { id: 'sakura', name: 'Sakura', a: '#e58d9e', b: '#fbf1ef', pattern: 'dots', stars: 3 },
  { id: 'indigo', name: 'Indigo waves', a: '#34558b', b: '#eef0f4', pattern: 'waves', stars: 6 },
  { id: 'matcha', name: 'Matcha', a: '#75984d', b: '#f3f1e3', pattern: 'checks', stars: 9 },
  { id: 'lemon', name: 'Lemon stripe', a: '#e9bd3f', b: '#fbf5e3', pattern: 'stripes', stars: 12 },
  { id: 'lagoon', name: 'Lagoon', a: '#2c8a86', b: '#e8f4f1', pattern: 'waves', stars: 16 },
  { id: 'plum', name: 'Plum', a: '#7b3d69', b: '#f4ecf1', pattern: 'dots', stars: 20 },
  { id: 'duo', name: 'Coral duo', a: '#e2654a', b: '#f2b49c', pattern: 'plain', stars: 25 },
  { id: 'night', name: 'Night and gold', a: '#232a3d', b: '#c9a45a', pattern: 'stripes', stars: 30 },
];

export const getPaper = (id) => PAPERS.find((p) => p.id === id) || PAPERS[0];

export function withPaper(model, paperId) {
  const p = getPaper(paperId);
  if (p.id === 'own' || model.custom) return model;
  const side = model.paperSide || 'front';
  // models whose inside peeks out (the crane's back) fold best from two-tone paper
  const b = model.duo ? mix(p.a, '#ffffff', 0.3) : p.b;
  return side === 'front'
    ? { ...model, color: p.a, back: b, pattern: p.pattern, paperId: p.id }
    : { ...model, color: b, back: p.a, pattern: p.pattern, paperId: p.id, patternBack: true };
}

// today's free paper and model, the same for everyone on a given day
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function daily(models, d = new Date()) {
  const n = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);
  const pick = models[(n * 7 + 3) % models.length];
  const paper = PAPERS[2 + ((n * 5) % (PAPERS.length - 2))];
  return { model: pick, paper, key: dayKey(d) };
}

function mix(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (sh) => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k);
  return '#' + [16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, '0')).join('');
}
