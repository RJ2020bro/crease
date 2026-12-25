// Traditional models folded from more than one sheet. Each piece is folded on its own sheet,
// then the pieces are put together. Piece steps are written around (0, 0) and moved to their sheet.
const r2 = Math.SQRT2;
const a = r2 / 2;
const nb = Math.hypot(r2 - 1, 1);

// sheet centres for n diamonds side by side (they must not overlap)
const XS = [[0], [-0.76, 0.76], [-1.52, 0, 1.52], [-2.28, -0.76, 0.76, 2.28], [-3.04, -1.52, 0, 1.52, 3.04]];
const ring = (n, k, r, deg0 = 90) => { const t = ((deg0 + (360 * k) / n) * Math.PI) / 180; return { at: [r * Math.cos(t), r * Math.sin(t)], rot: deg0 + (360 * k) / n + 90 - 180 }; };

// Move a piece's step onto sheet k (centred at dx, dy) and pick that sheet.
function onSheet(st, k, dx, dy) {
  const P = (p) => [p[0] + dx, p[1] + dy];
  const o = { ...st };
  for (const key of ['from', 'to', 'move']) if (st[key]) o[key] = P(st[key]);
  if (st.line) o.line = st.line.map(P);
  if (st.creases) o.creases = st.creases.map(([x0, y0, x1, y1, s]) => [x0 + dx, y0 + dy, x1 + dx, y1 + dy, s]);
  if (st.fix) o.fix = P(st.fix);
  if (st.sel) {
    o.sel = { ...st.sel };
    for (const key of ['at', 'flap']) if (st.sel[key]) o.sel[key] = P(st.sel[key]);
    if (st.sel.region) o.sel.region = st.sel.region.map(P);
  } else if (st.fold || st.reverse) o.sel = { sheet: k };
  return o;
}

// pieces: [{ color, back, steps }], join: steps after the pieces (place, pose)
function multi(o) {
  const n = o.pieces.length;
  const xs = o.xs || XS[n - 1];
  const ys = o.ys || xs.map(() => 0);
  const steps = [];
  o.pieces.forEach((pc, k) => {
    pc.steps.forEach((st, i) => {
      const s2 = onSheet(st, k, xs[k], ys[k]);
      if (i === 0 && pc.intro) s2.text = `${pc.intro} ${st.text}`;
      steps.push(s2);
    });
  });
  steps.push(...o.join);
  const { pieces, join, xs: _x, ys: _y, ...rest } = o;
  return { pattern: 'plain', ...rest, color: rest.color || pieces[0].color, back: rest.back || pieces[0].back,
    paper: { start: 'back', sheets: pieces.map((pc, k) => ({ c: [xs[k], ys[k]], rot: pc.rot ?? 45, color: pc.color, back: pc.back })) }, steps };
}

// ---- pieces (local coordinates, diamond with corners at (0, ±a) and (±a, 0)) ----
const foxHead = () => [
  { fold: 'valley', from: [0, a], to: [0, -a], text: 'Fold the top corner down to the bottom corner.' },
  { fold: 'valley', line: [[-0.5, 0], [0, -0.5]], move: [-0.65, -0.03], text: 'Fold the left edge over so the corner pokes up. An ear.' },
  { fold: 'valley', line: [[0.5, 0], [0, -0.5]], move: [0.65, -0.03], text: 'And the other ear.' },
  { fold: 'mountain', from: [0, -0.5], to: [0, -0.3], text: 'Fold the bottom point behind.' },
];
const bearHead = () => [
  { fold: 'valley', from: [0, -a], to: [0, a], text: 'Fold the bottom corner up to the top corner.' },
  { fold: 'mountain', from: [0, a], to: [0, 0.26], text: 'Fold the top point behind.' },
  { fold: 'valley', from: [-a, 0], to: [-0.4, 0.62], text: 'Fold the left corner up. An ear.' },
  { fold: 'valley', from: [a, 0], to: [0.4, 0.62], text: 'And the right ear.' },
  { fold: 'mountain', from: [0, 0.62], to: [0, 0.42], text: 'Fold the ear tips behind to round them.' },
  { fold: 'mountain', from: [0, 0], to: [0, 0.14], text: 'Fold the bottom edge behind.' },
];
const rabbitHead = () => [
  { fold: 'valley', from: [0, -a], to: [0, a], text: 'Fold the bottom corner up to the top corner.' },
  { fold: 'mountain', from: [0, a], to: [0, 0.2], text: 'Fold the top point behind.' },
  { fold: 'valley', from: [-a, 0], to: [-0.17, 0.82], text: 'Fold the left corner straight up. A long ear.' },
  { fold: 'valley', from: [a, 0], to: [0.17, 0.82], text: 'And the right ear.' },
];
const body = (x0) => [
  { fold: 'valley', from: [0, -a], to: [0, a], text: 'Fold the bottom corner up to the top corner.' },
  { fold: 'valley', line: [[x0, 0], [x0 + 1, 1]], move: [a - 0.02, 0.005], text: 'Fold the right corner up along the side. That is the tail.' },
];
const triUp = (text = 'Fold the bottom corner up to the top corner.') => [{ fold: 'valley', from: [0, -a], to: [0, a], text }];
const octagon = (d = 0.2) => [
  { fold: 'mountain', from: [0, a], to: [0, a - d], text: 'Fold the top corner behind a little.' },
  { fold: 'mountain', from: [0, -a], to: [0, -a + d], text: 'And the bottom corner.' },
  { fold: 'mountain', from: [-a, 0], to: [-a + d, 0], text: 'And the left corner.' },
  { fold: 'mountain', from: [a, 0], to: [a - d, 0], text: 'And the right corner. Now it is round enough.' },
];
const hull = () => [
  { fold: 'valley', from: [0, a], to: [0, -a], text: 'Fold the top corner down to the bottom corner.' },
  { fold: 'mountain', from: [0, -a], to: [0, -0.16], text: 'Fold the bottom point behind to flatten the hull.' },
];


const kite = (up) => up ? [
  { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Fold in half side to side and open it.' },
  { fold: 'valley', from: [-a, 0], to: [0, a - 1], text: 'Fold the upper left edge to the center crease.' },
  { fold: 'valley', from: [a, 0], to: [0, a - 1], text: 'And the upper right edge. A kite.' },
] : [
  { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Fold in half side to side and open it.' },
  { fold: 'valley', from: [-a, 0], to: [0, 1 - a], text: 'Fold the lower left edge to the center crease.' },
  { fold: 'valley', from: [a, 0], to: [0, 1 - a], text: 'And the lower right edge. A kite.' },
];
// a thin kite: kite folds twice, point down (stems, leaves), with the wide end folded behind
const stem = (top = -0.13) => [
  ...kite(false),
  { fold: 'valley', from: [-(r2 - 1), 1 - a], to: [0, -a + nb], text: 'Fold the left edge to the middle again. It gets thin.' },
  { fold: 'valley', from: [r2 - 1, 1 - a], to: [0, -a + nb], text: 'And the right edge.' },
  { fold: 'mountain', from: [0, a], to: [0, top], text: 'Fold the wide top behind.' },
];
const dome = () => [
  ...triUp(),
  { fold: 'mountain', from: [0, a], to: [0, 0.3], text: 'Fold the top point behind.' },
  { fold: 'mountain', line: [[-0.5, 0], [-0.3, 0.2]], move: [-0.65, 0.01], text: 'Fold the left corner behind to round it.' },
  { fold: 'mountain', line: [[0.5, 0], [0.3, 0.2]], move: [0.65, 0.01], text: 'And the right corner.' },
];
const strip = (flip) => [
  { fold: 'valley', from: [-0.5, 0], to: [0.5, 0], text: 'Fold the left edge to the right edge.' },
  { fold: 'valley', from: [0, 0], to: [0.5, 0], text: 'Fold it in half again the same way. A long strip.' },
  flip
    ? { fold: 'valley', line: [[0.25, 0.25], [0.5, 0.5]], move: [0.27, 0.48], text: 'Fold the top end over at a slant.' }
    : { fold: 'valley', line: [[0.5, 0.25], [0.25, 0.5]], move: [0.48, 0.48], text: 'Fold the top end over at a slant.' },
  flip
    ? { fold: 'valley', line: [[0.5, -0.25], [0.25, -0.5]], move: [0.48, -0.48], text: 'And the bottom end the other way.' }
    : { fold: 'valley', line: [[0.25, -0.25], [0.5, -0.5]], move: [0.27, -0.48], text: 'And the bottom end the other way.' },
];

const blintz = () => [
  { fold: 'valley', from: [-0.5, 0.5], to: [0, 0], text: 'Fold a corner to the center.' },
  { fold: 'valley', from: [0.5, 0.5], to: [0, 0], text: 'And the next corner.' },
  { fold: 'valley', from: [0.5, -0.5], to: [0, 0], text: 'And the next.' },
  { fold: 'valley', from: [-0.5, -0.5], to: [0, 0], text: 'And the last one.' },
];
const tulipHead = (pre = '') => [
  { fold: 'valley', from: [0, a], to: [0, -a], text: `${pre}Fold the top corner down to the bottom.`.trim() },
  { fold: 'valley', from: [-a, 0], to: [-0.2, 0.24], text: 'Fold the left corner up past the top. A petal.' },
  { fold: 'valley', from: [a, 0], to: [0.2, 0.24], text: 'And the right petal.' },
];
const owlHead = () => [
  { fold: 'valley', from: [0, -a], to: [0, a], text: 'Fold the bottom corner up to the top corner.' },
  { fold: 'mountain', from: [0, a], to: [0, 0.2], text: 'Fold the top point behind.' },
  { fold: 'valley', from: [-a, 0], to: [-0.15, 0.64], text: 'Fold the left corner straight up. An ear tuft.' },
  { fold: 'valley', from: [a, 0], to: [0.15, 0.64], text: 'And the right one.' },
];

const pigHead = () => [
  { fold: 'valley', from: [0, a], to: [0, -a], text: 'Fold the top corner down to the bottom corner.' },
  { fold: 'valley', from: [-a, 0], to: [0, -a], text: 'Fold the left corner down to the bottom point.' },
  { fold: 'valley', from: [a, 0], to: [0, -a], text: 'And the right corner.' },
  { fold: 'valley', from: [0, -a], to: [-0.36, 0.02], sel: { top: 2, at: [-0.04, -0.63] }, text: 'Fold the left flap up and out. An ear.' },
  { fold: 'valley', from: [0, -a], to: [0.36, 0.02], sel: { top: 2, at: [0.04, -0.63] }, text: 'And the right ear.' },
  { fold: 'valley', from: [0, -a], to: [0, -0.3], sel: { top: 1, at: [0, -0.66] }, text: 'Fold the front layer of the bottom point up. The snout.' },
  { fold: 'mountain', from: [0, -a], to: [0, -0.45], sel: { bottom: 1, at: [0.03, -0.66] }, text: 'Fold the last point behind.' },
];

// a thin stick: fold the square in half three times the same way (it ends up at x 0.375..0.5)
const stick = (short) => [
  { fold: 'valley', from: [-0.5, 0], to: [0.5, 0], text: 'Fold the left edge to the right edge.' },
  { fold: 'valley', from: [0, 0], to: [0.5, 0], text: 'Fold it in half again the same way.' },
  { fold: 'valley', from: [0.25, 0], to: [0.5, 0], text: 'And once more. A thin stick.' },
  ...(short ? [{ fold: 'valley', from: [0.44, 0.5], to: [0.44, -0.5], text: 'Fold it in half, top to bottom. Short and thick.' }] : []),
];
// a small round piece: fold the square in half twice, then round its corners (heads, small fruit)
const smallRound = (pre = '') => [
  { fold: 'valley', from: [0, 0.5], to: [0, -0.5], text: `${pre}Fold the top edge down to the bottom edge.`.trim() },
  { fold: 'valley', from: [-0.5, 0], to: [0.5, 0], text: 'Fold it in half side to side. A small square.' },
  { fold: 'mountain', from: [0.5, 0], to: [0.38, -0.12], text: 'Fold a corner behind.' },
  { fold: 'mountain', from: [0.5, -0.5], to: [0.38, -0.38], text: 'And the next.' },
  { fold: 'mountain', from: [0, 0], to: [0.12, -0.12], text: 'And the next.' },
  { fold: 'mountain', from: [0, -0.5], to: [0.12, -0.38], text: 'And the last. Now it is round.' },
];

// a long band: fold the square in half top to bottom twice (it ends up at y -0.5..-0.25)
const band = () => [
  { fold: 'valley', from: [0, 0.5], to: [0, -0.5], text: 'Fold the top edge down to the bottom edge.' },
  { fold: 'valley', from: [0, 0], to: [0, -0.5], text: 'And again. A long band.' },
];
const halfSquare = () => [
  { fold: 'valley', from: [0, 0.5], to: [0, -0.5], text: 'Fold the top edge down to the bottom edge.' },
  { fold: 'valley', from: [-0.5, 0], to: [0.5, 0], text: 'Fold it in half side to side. A small square.' },
];
const triDown = (text = 'Fold the top corner down to the bottom corner.') => [{ fold: 'valley', from: [0, a], to: [0, -a], text }];
const heartSteps = () => [
  { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Fold in half side to side and open it.' },
  { fold: 'valley', from: [0, a], to: [0, 0], text: 'Fold the top corner down to the middle.' },
  { fold: 'valley', from: [0, -a], to: [0, a / 2], text: 'Fold the bottom corner up to the top edge.' },
  { fold: 'valley', line: [[0, -a / 4], [1, 1 - a / 4]], move: [0.5, -0.2], text: 'Fold the lower right edge up along the center crease.' },
  { fold: 'valley', line: [[0, -a / 4], [-1, 1 - a / 4]], move: [-0.5, -0.2], text: 'And the lower left edge.' },
  { fold: 'mountain', from: [0, 0.56], to: [0, 0.4], text: 'Fold the two top points behind. A heart.' },
];
const penguinSteps = (pre = '') => [
  { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: `${pre}Fold in half side to side and open it.`.trim() },
  { fold: 'valley', from: [0, -a], to: [0, 0.1], text: 'Fold the bottom corner up past the middle. The white is the tummy.' },
  { fold: 'mountain', line: [[-0.25, -1], [-0.25, 1]], move: [-0.5, 0], text: 'Fold the left side behind.' },
  { fold: 'mountain', line: [[0.25, -1], [0.25, 1]], move: [0.5, 0], text: 'And the right side.' },
  { fold: 'mountain', from: [0, a], to: [0, 0.42], text: 'Fold the top point behind for the head.' },
];
const ladybugSteps = () => [
  { fold: 'valley', from: [0, -a], to: [0, a], text: 'Black side up. Fold the bottom corner up to the top corner.' },
  { fold: 'valley', from: [-a, 0], to: [0, a], text: 'Fold the left corner up to the top point.' },
  { fold: 'valley', from: [a, 0], to: [0, a], text: 'And the right corner.' },
  { fold: 'valley', from: [0, a], to: [-0.14, -0.08], sel: { top: 2, at: [-0.04, 0.6] }, text: 'Fold the left flap down and out a little. A wing.' },
  { fold: 'valley', from: [0, a], to: [0.14, -0.08], sel: { top: 2, at: [0.04, 0.6] }, text: 'And the right wing.' },
  { fold: 'mountain', from: [0, a], to: [0, 0.46], text: 'Fold the top point behind for the head.' },
];

export const MULTI = [
  multi({
    id: 'foxbody', name: 'Sitting fox', blurb: 'The fox face on a body with a bushy tail. Two sheets.', level: 2,
    pieces: [
      { color: '#e0773a', back: '#f7efe3', intro: 'Two sheets. The head first.', steps: foxHead() },
      { color: '#d46a2f', back: '#f7efe3', intro: 'Now the body.', steps: body(0.28) },
    ],
    join: [{ place: 0, at: [0.62, 0.62], text: 'Put the head on top of the body.' }],
    face: { eyes: [[0.5, 0.6], [0.74, 0.6]], nose: [0.62, 0.48] },
  }),
  multi({
    id: 'bearbody', name: 'Sitting bear', blurb: 'The bear head on a round body. Two sheets.', level: 2,
    pieces: [
      { color: '#8a5a3c', back: '#f3e6d4', intro: 'Two sheets. The head first.', steps: bearHead() },
      { color: '#7b4f33', back: '#f3e6d4', intro: 'Now the body.', steps: [...triUp(), { fold: 'mountain', from: [0, a], to: [0, 0.3], text: 'Fold the top point behind.' }] },
    ],
    join: [{ place: 0, at: [0.76, 0.6], text: 'Put the head on top of the body.' }],
    face: { eyes: [[0.65, 0.62], [0.87, 0.62]], nose: [0.76, 0.52] },
  }),
  multi({
    id: 'rabbitbody', name: 'Sitting rabbit', blurb: 'Tall ears, a body and a little tail. Two sheets.', level: 2,
    pieces: [
      { color: '#f1ece4', back: '#e9a3b0', intro: 'Two sheets. The head first.', steps: rabbitHead() },
      { color: '#e8e2d8', back: '#e9a3b0', intro: 'Now the body.', steps: body(0.5) },
    ],
    join: [{ place: 0, at: [0.5, 0.75], text: 'Put the head on top of the body.' }],
    face: { eyes: [[0.41, 0.66], [0.59, 0.66]], nose: [0.5, 0.57] },
  }),
  multi({
    id: 'pinetree', name: 'Pine tree', blurb: 'Three triangles stacked into a tall tree. Three sheets.', level: 1,
    pieces: [
      { color: '#3f8a52', back: '#e3eedc', intro: 'Three sheets, one for each layer of branches.', steps: triUp() },
      { color: '#357a47', back: '#e3eedc', steps: triUp('Fold this one the same way.') },
      { color: '#2b6a3c', back: '#e3eedc', steps: triUp('And the last one.') },
    ],
    join: [
      { place: 0, at: [0, 0.85], text: 'Put the first layer on top of the middle one.' },
      { place: 2, at: [0, -0.15], under: true, text: 'Slide the last layer underneath, lower down. A tree.' },
    ],
  }),
  multi({
    id: 'snowman', name: 'Snowman', blurb: 'Two round pieces and a face. Two sheets.', level: 1,
    pieces: [
      { color: '#cfd8e3', back: '#f7f8fa', intro: 'Two sheets. Start with the head.', steps: octagon(0.24) },
      { color: '#cfd8e3', back: '#f3f5f8', intro: 'Now the body.', steps: octagon(0.18) },
    ],
    join: [{ place: 0, at: [0.76, 0.95], text: 'Put the head on top of the body.' }],
    face: { eyes: [[0.66, 1.0], [0.86, 1.0]], nose: [0.76, 0.9] },
  }),
  multi({
    id: 'sailboat2', name: 'Boat with a sail', blurb: 'A hull and a tall sail. Two sheets.', level: 1,
    pieces: [
      { color: '#f6f2ea', back: '#d8d0c2', intro: 'Two sheets. The sail first.', steps: [
        { fold: 'valley', from: [-a, 0], to: [a, 0], text: 'Fold the left corner over to the right corner. A tall triangle.' },
      ] },
      { color: '#9a5a35', back: '#e9d6bf', intro: 'Now the hull.', steps: hull() },
    ],
    join: [{ place: 0, at: [0.76, 0.5], under: true, text: 'Slide the sail behind the hull. Set sail.' }],
  }),
  multi({
    id: 'mushroom', name: 'Mushroom', blurb: 'A round cap on a thick stem. Two sheets.', level: 2,
    pieces: [
      { color: '#c8402f', back: '#f6efe3', intro: 'Two sheets. The cap first.', steps: dome() },
      { color: '#efe6d2', back: '#d9c9a8', intro: 'Now the stem.', steps: [...kite(false), { fold: 'mountain', from: [0, a], to: [0, -0.1], text: 'Fold the wide top behind.' }, { fold: 'mountain', from: [0, -a], to: [0, -0.4], text: 'Fold the bottom point behind. A thick stem.' }] },
    ],
    join: [{ place: 0, at: [0.76, 0.3], text: 'Put the cap on top of the stem.' }],
  }),
  multi({
    id: 'strawberry', name: 'Strawberry', blurb: 'A red berry with a green leafy top. Two sheets.', level: 1, pattern: 'dots',
    pieces: [
      { color: '#d83a3f', back: '#f7e6e2', intro: 'Two sheets. The berry first.', steps: [...kite(false), { fold: 'mountain', from: [0, a], to: [0, 0.2], text: 'Fold the top point behind.' }] },
      { color: '#4f9a3f', back: '#e3efd9', intro: 'Now the leaves.', steps: [
        { fold: 'valley', from: [0, a], to: [0, -a], text: 'Fold the top corner down to the bottom corner.' },
        { fold: 'valley', from: [-a, 0], to: [0, -a], text: 'Fold the left corner down to the bottom point.' },
        { fold: 'valley', from: [a, 0], to: [0, -a], text: 'And the right corner. A small diamond of leaves.' },
      ] },
    ],
    join: [{ place: 1, at: [-0.76, 0.3], text: 'Put the leaves on top of the berry.' }],
  }),
  multi({
    id: 'apple', name: 'Apple', blurb: 'A round red apple with a leaf. Two sheets.', level: 1,
    pieces: [
      { color: '#f6e4dc', back: '#d23b33', intro: 'Two sheets. The apple first.', steps: octagon(0.2) },
      { color: '#4f9a3f', back: '#e3efd9', intro: 'Now the leaf.', steps: stem(-0.3) },
    ],
    join: [{ place: 1, at: [-0.62, 0.68], rot: -30, text: 'Put the leaf at the top of the apple, tipped to one side.' }],
  }),
  multi({
    id: 'cherries', name: 'Cherries', blurb: 'Two cherries hanging from one stem. Three sheets.', level: 2,
    pieces: [
      { color: '#f5e1e1', back: '#b8203a', intro: 'Three sheets. The first cherry.', steps: octagon(0.24) },
      { color: '#f5e1e1', back: '#a81c34', intro: 'The second cherry.', steps: octagon(0.24) },
      { color: '#4f8a3a', back: '#e3efd9', intro: 'Now the stem.', steps: stem(0.1) },
    ],
    join: [
      { place: 2, at: [0, 0.2], rot: 180, text: 'Turn the stem point up and set it in the middle.' },
      { place: 0, at: [-0.62, -0.6], text: 'Hang the first cherry at the bottom left.' },
      { place: 1, at: [0.62, -0.6], text: 'And the second one at the bottom right.' },
    ],
  }),
  multi({
    id: 'carrot', name: 'Carrot', blurb: 'A long orange root with green leaves. Two sheets.', level: 1,
    pieces: [
      { color: '#e8762b', back: '#f8eadc', intro: 'Two sheets. The carrot first.', steps: stem(0.3) },
      { color: '#4f9a3f', back: '#e3efd9', intro: 'Now the leaves.', steps: [...kite(true), { fold: 'mountain', from: [0, -a], to: [0, -0.1], text: 'Fold the wide bottom behind.' }] },
    ],
    join: [{ place: 1, at: [-0.76, 0.72], under: true, text: 'Tuck the leaves under the top of the carrot.' }],
  }),
  multi({
    id: 'icecream2', name: 'Double scoop', blurb: 'A cone with two scoops. Three sheets.', level: 2,
    pieces: [
      { color: '#d6a15e', back: '#f5e8d4', intro: 'Three sheets. The cone first.', steps: [...kite(false), { fold: 'mountain', from: [0, a], to: [0, 0.3], text: 'Fold the top behind.' }] },
      { color: '#fbeef2', back: '#f3a7bd', intro: 'The first scoop.', steps: octagon(0.24) },
      { color: '#f1e2d6', back: '#7a4a2e', intro: 'The second scoop.', steps: octagon(0.24) },
    ],
    join: [
      { place: 1, at: [-1.52, 0.75], under: true, text: 'Slide the pink scoop under the top of the cone.' },
      { place: 2, at: [-1.52, 1.35], under: true, text: 'And the chocolate scoop on top, behind the first.' },
    ],
  }),
  multi({
    id: 'rocket', name: 'Rocket', blurb: 'A thin body with fins at the bottom. Two sheets.', level: 2,
    pieces: [
      { color: '#e9e5dc', back: '#c43d35', intro: 'Two sheets. The body first.', steps: [
        ...kite(true),
        { fold: 'valley', from: [-(r2 - 1), a - 1], to: [0, a - nb], text: 'Fold the left edge to the middle again. It gets thin.' },
        { fold: 'valley', from: [r2 - 1, a - 1], to: [0, a - nb], text: 'And the right edge.' },
        { fold: 'mountain', from: [0, -a], to: [0, 0.1], text: 'Fold the wide bottom behind.' },
      ] },
      { color: '#c43d35', back: '#f3e3dc', intro: 'Now the fins.', steps: triUp() },
    ],
    join: [{ place: 1, at: [-0.76, -0.25], under: true, text: 'Slide the fins under the bottom of the rocket. Liftoff.' }],
  }),
  multi({
    id: 'roofhouse', name: 'House with a roof', blurb: 'Walls and a wide roof from two sheets.', level: 1,
    pieces: [
      { color: '#c75b39', back: '#f4e3c8', intro: 'Two sheets. The roof first.', steps: triUp() },
      { color: '#f2dcb4', back: '#e7c993', rot: 0, intro: 'Now the walls.', steps: [
        { fold: 'mountain', from: [0, 0.5], to: [0, 0.3], text: 'Fold the top edge behind a little.' },
        { fold: 'valley', from: [0, -0.5], to: [0, -0.4], text: 'Fold up a thin strip at the bottom. The doorstep.' },
      ] },
    ],
    join: [{ place: 0, at: [0.76, 0.6], text: 'Put the roof on top of the walls.' }],
  }),
  multi({
    id: 'shuriken', name: 'Ninja star', blurb: 'Two strips crossed into a throwing star. Two sheets.', level: 2,
    xs: [-0.6, 0.6],
    pieces: [
      { color: '#3a4b7a', back: '#dfe4ef', rot: 0, intro: 'Two sheets. The first strip.', steps: strip(false) },
      { color: '#b8433a', back: '#f2dfd9', rot: 0, intro: 'The second strip, slanted the other way.', steps: strip(true) },
    ],
    join: [{ place: 1, at: [-0.225, 0], rot: 90, text: 'Turn the second strip across the first one. In real paper, tuck the points into the pockets.' }],
  }),
  multi({
    id: 'compass', name: 'Compass star', blurb: 'Four kites put together point out. Four sheets.', level: 2,
    pieces: [0, 1, 2, 3].map((k) => ({ color: ['#e0a33a', '#d9902c', '#e0a33a', '#d9902c'][k], back: '#f7ecd8', intro: k ? 'The next point the same way.' : 'Four sheets, one for each point.', steps: kite(false) })),
    join: [
      { place: 0, at: [-0.76, 2 * a], rot: 180, text: 'Turn the first point up and set it on top of the second.' },
      { place: 2, at: [-0.76 + a, a], rot: 90, text: 'Set the next one pointing right.' },
      { place: 3, at: [-0.76 - a, a], rot: -90, text: 'And the last one pointing left. A four-point star.' },
    ],
  }),
  multi({
    id: 'tulippair', name: 'Two tulips', blurb: 'Two flowers on one stem. Three sheets.', level: 2,
    pieces: [
      { color: '#e0566e', back: '#f8efe6', intro: 'Three sheets. The first flower.', steps: [
        { fold: 'valley', from: [0, a], to: [0, -a], text: 'Fold the top corner down to the bottom.' },
        { fold: 'valley', from: [-a, 0], to: [-0.2, 0.24], text: 'Fold the left corner up past the top. A petal.' },
        { fold: 'valley', from: [a, 0], to: [0.2, 0.24], text: 'And the right petal.' },
      ] },
      { color: '#e8a83c', back: '#f8efe6', intro: 'The second flower the same way.', steps: [
        { fold: 'valley', from: [0, a], to: [0, -a], text: 'Fold the top corner down to the bottom.' },
        { fold: 'valley', from: [-a, 0], to: [-0.2, 0.24], text: 'Fold the left corner up past the top.' },
        { fold: 'valley', from: [a, 0], to: [0.2, 0.24], text: 'And the right petal.' },
      ] },
      { color: '#5f9a4e', back: '#e6efd9', intro: 'Now the stem.', steps: stem(-0.13) },
    ],
    join: [
      { place: 0, at: [1.3, 0.3], text: 'Put the red flower on top of the stem.' },
      { place: 1, at: [1.84, 0.16], under: true, text: 'Tuck the yellow one behind it, a little lower.' },
    ],
  }),
  multi({
    id: 'lion', name: 'Lion', blurb: 'A face in front of a big round mane. Two sheets.', level: 2,
    pieces: [
      { color: '#e3a23f', back: '#f6e3bf', intro: 'Two sheets. The face first.', steps: bearHead() },
      { color: '#f6e3bf', back: '#b8642c', intro: 'Now the mane.', steps: octagon(0.16) },
    ],
    join: [{ place: 1, at: [-0.76, 0.32], rot: 22.5, under: true, text: 'Slide the mane behind the face, turned a little so its corners stick out.' }],
    face: { eyes: [[-0.87, 0.3], [-0.65, 0.3]], nose: [-0.76, 0.2] },
  }),
  multi({
    id: 'sun', name: 'Sun', blurb: 'Two eight-sided pieces, one turned. Sixteen rays. Two sheets.', level: 1,
    pieces: [
      { color: '#f8ecc9', back: '#f2b632', intro: 'Two sheets. The first piece.', steps: octagon(0.22) },
      { color: '#f8e0c0', back: '#e8812f', intro: 'The second piece the same way.', steps: octagon(0.22) },
    ],
    join: [{ place: 1, at: [-0.76, 0], rot: 22.5, under: true, text: 'Put the second piece behind the first, turned a little. Every corner is a ray.' }],
    face: { eyes: [[-0.88, 0.08], [-0.64, 0.08]], nose: [-0.76, -0.06] },
  }),
  multi({
    id: 'eightstar', name: 'Eight-point star', blurb: 'Two folded squares, one turned on its point. Two sheets.', level: 1, xs: [-0.6, 0.6],
    pieces: [
      { color: '#3b6fb6', back: '#e4ecf7', rot: 0, intro: 'Two sheets. Fold all four corners of the first to the middle.', steps: blintz() },
      { color: '#c9a227', back: '#f6efd9', rot: 0, intro: 'Now the second sheet the same way.', steps: blintz() },
    ],
    join: [{ place: 1, at: [-0.6, 0], rot: 45, text: 'Turn the second square on its point and lay it on the first. Eight points.' }],
  }),
  multi({
    id: 'balloon', name: 'Hot air balloon', blurb: 'A round balloon and a little basket. Two sheets.', level: 1, xs: [-0.76, 0.66],
    pieces: [
      { color: '#f7ece0', back: '#d9483b', intro: 'Two sheets. The balloon first.', steps: octagon(0.18) },
      { color: '#a8743f', back: '#e8d2b0', rot: 0, intro: 'Now the basket.', steps: [
        { fold: 'valley', from: [0, 0.5], to: [0, -0.5], text: 'Fold the top edge down to the bottom edge.' },
        { fold: 'valley', from: [-0.5, 0], to: [0.5, 0], text: 'Fold it in half side to side. A small square.' },
      ] },
    ],
    join: [{ place: 1, at: [-0.76, -0.95], text: 'Hang the basket under the balloon. Up, up and away.' }],
  }),
  multi({
    id: 'cupcake', name: 'Cupcake', blurb: 'A paper cup with frosting on top. Two sheets.', level: 1,
    pieces: [
      { color: '#f2a4c0', back: '#fbeef3', intro: 'Two sheets. The frosting first.', steps: dome() },
      { color: '#e7b85d', back: '#f7ead0', intro: 'Now the cup.', steps: hull() },
    ],
    join: [{ place: 0, at: [0.76, 0.22], text: 'Put the frosting on top of the cup.' }],
  }),
  multi({
    id: 'butterfly2', name: 'Butterfly', blurb: 'Two wings and a body. Three sheets.', level: 1,
    pieces: [
      { color: '#e07a3a', back: '#f8eadb', intro: 'Three sheets. The left wing first.', steps: [
        { fold: 'valley', from: [a, 0], to: [-a, 0], text: 'Fold the right corner over to the left corner.' },
        { fold: 'mountain', from: [-a, 0], to: [-0.5, 0], text: 'Fold the tip of the wing behind.' },
      ] },
      { color: '#e07a3a', back: '#f8eadb', intro: 'The right wing, the other way round.', steps: [
        { fold: 'valley', from: [-a, 0], to: [a, 0], text: 'Fold the left corner over to the right corner.' },
        { fold: 'mountain', from: [a, 0], to: [0.5, 0], text: 'Fold the tip of the wing behind.' },
      ] },
      { color: '#3a3330', back: '#cfc6bd', intro: 'Now the body.', steps: stem(0.2) },
    ],
    join: [
      { place: 0, at: [-0.3, 0], text: 'Set the left wing against the right one.' },
      { place: 2, at: [0, 0.05], rot: 180, text: 'Lay the body down the middle.' },
    ],
  }),
  multi({
    id: 'santa', name: 'Santa', blurb: 'A face with a white beard and a red hat. Two sheets.', level: 2,
    pieces: [
      { color: '#f0c3a2', back: '#fbfaf7', intro: 'Two sheets. The face: white side up.', steps: [
        { fold: 'valley', from: [0, a], to: [0, 0], text: 'Fold the top corner down to the middle. That is the face. The white below is the beard.' },
        { fold: 'mountain', from: [-a, 0], to: [-0.5, 0], text: 'Fold the left corner behind.' },
        { fold: 'mountain', from: [a, 0], to: [0.5, 0], text: 'And the right corner.' },
      ] },
      { color: '#cf2d2d', back: '#fbfaf7', intro: 'Now the hat.', steps: [
        ...triUp(),
        { fold: 'mountain', from: [-a, 0], to: [-0.55, 0.06], text: 'Fold the left corner behind so the hat leans.' },
      ] },
    ],
    join: [{ place: 1, at: [-0.76, 0.62], text: 'Put the hat on top of the face. Ho ho ho.' }],
    face: { eyes: [[-0.88, 0.22], [-0.64, 0.22]], nose: [-0.76, 0.12] },
  }),
  multi({
    id: 'owlbranch', name: 'Owl on a branch', blurb: 'The owl sits on a twig. Two sheets.', level: 1,
    pieces: [
      { color: '#9a6a43', back: '#f4e6cf', intro: 'Two sheets. The owl first.', steps: owlHead() },
      { color: '#6b4a2e', back: '#d9c3a3', intro: 'Now the branch.', steps: stem(0.1) },
    ],
    join: [{ place: 1, at: [-0.76, 0.06], rot: 90, under: true, text: 'Lay the branch across, under the owl.' }],
    face: { eyes: [[-0.86, 0.2], [-0.66, 0.2]], nose: [-0.76, 0.1] },
  }),
  multi({
    id: 'tulipleaf', name: 'Tulip with a leaf', blurb: 'Flower, stem and leaf. Three sheets.', level: 2,
    pieces: [
      { color: '#d9435e', back: '#f8efe6', intro: 'Three sheets. The flower first.', steps: tulipHead() },
      { color: '#5f9a4e', back: '#e6efd9', intro: 'Now the stem.', steps: stem(-0.13) },
      { color: '#4c8a3e', back: '#e6efd9', intro: 'And the leaf, the same way.', steps: stem(-0.13) },
    ],
    join: [
      { place: 0, at: [0, 0.28], text: 'Put the flower on top of the stem.' },
      { place: 2, at: [0.2, -0.38], rot: 35, under: true, text: 'Tuck the leaf behind the stem, leaning out.' },
    ],
  }),
  multi({
    id: 'pigbody', name: 'Sitting pig', blurb: 'The pig face on a round pink body. Two sheets.', level: 2,
    pieces: [
      { color: '#f0a4a0', back: '#fbe3dc', intro: 'Two sheets. The head first.', steps: pigHead() },
      { color: '#e8948f', back: '#fbe3dc', intro: 'Now the body.', steps: [...triUp(), { fold: 'mountain', from: [0, a], to: [0, 0.3], text: 'Fold the top point behind.' }] },
    ],
    join: [{ place: 0, at: [0.76, 0.42], text: 'Put the head on top of the body.' }],
    face: { eyes: [[0.64, 0.38], [0.88, 0.38]] },
  }),
  multi({
    id: 'fish', name: 'Fish', blurb: 'A pointed body and a wide tail. Two sheets.', level: 1,
    pieces: [
      { color: '#f08a3c', back: '#fbe9d9', intro: 'Two sheets. The tail first.', steps: [...triUp(), { fold: 'mountain', from: [0, a], to: [0, 0.2], text: 'Fold the top point behind.' }] },
      { color: '#f39a4a', back: '#fbe9d9', intro: 'Now the body.', steps: kite(false) },
    ],
    join: [
      { place: 1, at: [0.76, 0], rot: 90, text: 'Turn the body so its point faces right.' },
      { place: 0, at: [0.06, 0], rot: -90, under: true, text: 'Slide the tail under the wide end of the body.' },
    ],
    face: { eyes: [[1.1, 0.06]] },
  }),
  multi({
    id: 'robot', name: 'Robot', blurb: 'A square head on a square body. Two sheets.', level: 1, xs: [-0.6, 0.6],
    pieces: [
      { color: '#9aa7b4', back: '#dde3ea', rot: 0, intro: 'Two sheets. The head: fold all four corners to the middle.', steps: blintz() },
      { color: '#7d8b99', back: '#dde3ea', rot: 0, intro: 'Now the body.', steps: [
        { fold: 'valley', from: [0, 0.5], to: [0, 0], text: 'Fold the top edge down to the middle.' },
        { fold: 'valley', from: [-0.5, 0], to: [-0.2, 0], text: 'Fold the left edge in a little. An arm.' },
        { fold: 'valley', from: [0.5, 0], to: [0.2, 0], text: 'And the right arm.' },
      ] },
    ],
    join: [{ place: 0, at: [0.6, 0.48], rot: 45, text: 'Set the head on the body, turned on its point. Beep.' }],
    face: { eyes: [[0.5, 0.5], [0.7, 0.5]], nose: [0.6, 0.4] },
  }),
  multi({
    id: 'kimono', name: 'Kimono doll', blurb: 'A paper doll from Japan: a crossed robe and a small head. Two sheets.', level: 2, xs: [-0.6, 0.6],
    pieces: [
      { color: '#2a2523', back: '#f3dcc8', rot: 0, intro: 'Two sheets. The head first.', steps: [
        { fold: 'valley', from: [0, 0.5], to: [0, -0.5], text: 'Fold the top edge down to the bottom edge.' },
        { fold: 'valley', from: [-0.5, 0], to: [0.5, 0], text: 'Fold it in half side to side. A small square.' },
        { fold: 'mountain', from: [0.5, 0], to: [0.38, -0.12], text: 'Fold the top corner behind.' },
        { fold: 'mountain', from: [0.5, -0.5], to: [0.38, -0.38], text: 'And the bottom corner.' },
        { fold: 'mountain', from: [0, 0], to: [0.12, -0.12], text: 'And the other top corner.' },
        { fold: 'mountain', from: [0, -0.5], to: [0.12, -0.38], text: 'And the last one. The head is round now.' },
      ] },
      { color: '#c8465a', back: '#f3d9c8', rot: 0, intro: 'Now the robe.', steps: [
        { fold: 'valley', line: [[-0.22, -1], [-0.22, 1]], move: [-0.45, 0], text: 'Fold the left side over, past the middle.' },
        { fold: 'valley', line: [[0.22, -1], [0.22, 1]], move: [0.45, 0], text: 'Fold the right side over it. The robe crosses at the front.' },
        { fold: 'mountain', from: [0, 0.5], to: [0, 0.34], text: 'Fold the top edge behind for the shoulders.' },
      ] },
    ],
    join: [{ place: 0, at: [0.6, 0.6], text: 'Set the head on top of the robe.' }],
  }),
  multi({
    id: 'pumpkin', name: 'Pumpkin', blurb: 'A round orange pumpkin with a stalk. Two sheets.', level: 1,
    pieces: [
      { color: '#f7e3cc', back: '#e8792b', intro: 'Two sheets. The pumpkin first.', steps: octagon(0.2) },
      { color: '#4f7a33', back: '#dfe9d2', intro: 'Now the stalk.', steps: stem(-0.3) },
    ],
    join: [{ place: 1, at: [-0.76, 0.62], rot: 180, under: true, text: 'Tuck the stalk behind the top of the pumpkin.' }],
  }),
  multi({
    id: 'shamrock', name: 'Shamrock', blurb: 'Three round leaves and a stem. Four sheets.', level: 2,
    pieces: [
      ...[0, 1, 2].map((k) => ({ color: '#e4efd9', back: ['#3f9a4a', '#358a40', '#3f9a4a'][k], intro: k ? 'The next leaf the same way.' : 'Four sheets. The first leaf.', steps: octagon(0.24) })),
      { color: '#2f7a3a', back: '#e4efd9', intro: 'Now the stem.', steps: stem(0.1) },
    ],
    join: [
      { place: 0, at: [2.28, 0.55], text: 'Put the first leaf at the top of the stem.' },
      { place: 1, at: [1.73, -0.02], text: 'Put the second leaf to the left.' },
      { place: 2, at: [2.83, -0.02], text: 'And the third leaf to the right.' },
    ],
  }),
  multi({
    id: 'gift', name: 'Gift box', blurb: 'A box with a ribbon across it. Three sheets.', level: 2, xs: [-1.2, 0, 1.2],
    pieces: [
      { color: '#e3edf7', back: '#3f7fc4', rot: 0, intro: 'Three sheets. The box first.', steps: [
        { fold: 'mountain', from: [0, 0.5], to: [0, 0.4], text: 'Fold the top edge behind a little.' },
        { fold: 'mountain', from: [0, -0.5], to: [0, -0.4], text: 'And the bottom edge.' },
      ] },
      { color: '#d9363e', back: '#d9363e', rot: 0, intro: 'Now the ribbon. Two strips.', steps: strip(false).slice(0, 2) },
      { color: '#d9363e', back: '#d9363e', rot: 0, intro: 'The second strip the same way.', steps: strip(false).slice(0, 2) },
    ],
    join: [
      { place: 1, at: [-1.2, 0], text: 'Lay the first strip down the middle of the box.' },
      { place: 2, at: [-1.2, 0], rot: 90, text: 'And the second one across it.' },
    ],
  }),
  multi({
    id: 'mouse', name: 'Mouse', blurb: 'A pointed face, a round body and a long tail. Three sheets.', level: 2,
    pieces: [
      { color: '#9c9aa3', back: '#f2d6d6', intro: 'Three sheets. The head first.', steps: foxHead() },
      { color: '#8f8d97', back: '#f2d6d6', intro: 'Now the body.', steps: [...triUp(), { fold: 'mountain', from: [0, a], to: [0, 0.3], text: 'Fold the top point behind.' }] },
      { color: '#8f8d97', back: '#f2d6d6', intro: 'And the tail.', steps: stem(0.2) },
    ],
    join: [
      { place: 0, at: [0, 0.55], text: 'Put the head on top of the body.' },
      { place: 2, at: [0.75, 0.0], rot: 60, under: true, text: 'Tuck the tail under the body so it sticks out to the side.' },
    ],
    face: { eyes: [[-0.12, 0.5], [0.12, 0.5]], nose: [0, 0.36] },
  }),
  multi({
    id: 'turtle', name: 'Turtle', blurb: 'A round shell, four legs, a head and a tail. Three sheets.', level: 2, xs: [-1.52, -0.1, 1.4],
    pieces: [
      { color: '#e4efd9', back: '#4f8a4a', intro: 'Three sheets. The shell first.', steps: octagon(0.3) },
      { color: '#e7f0dc', back: '#8fb86a', rot: 0, intro: 'Now the legs.', steps: [
        { fold: 'mountain', from: [-0.5, 0.5], to: [-0.4, 0.4], text: 'Fold a corner behind a little.' },
        { fold: 'mountain', from: [0.5, 0.5], to: [0.4, 0.4], text: 'And the next.' },
        { fold: 'mountain', from: [0.5, -0.5], to: [0.4, -0.4], text: 'And the next.' },
        { fold: 'mountain', from: [-0.5, -0.5], to: [-0.4, -0.4], text: 'And the last. Each corner is a leg.' },
      ] },
      { color: '#8fb86a', back: '#e7f0dc', intro: 'And the head and tail.', steps: stem(0.6) },
    ],
    join: [
      { place: 2, at: [-0.1, 0.04], rot: 180, text: 'Lay the head and tail down the middle of the legs.' },
      { place: 0, at: [-0.1, 0], text: 'Put the shell on top.' },
    ],
  }),
  multi({
    id: 'windmill', name: 'Windmill', blurb: 'A tower with four sails. Three sheets.', level: 2, xs: [-1.4, 0, 1.2],
    pieces: [
      { color: '#d8c39a', back: '#a9783f', intro: 'Three sheets. The tower first.', steps: [...kite(true), { fold: 'mountain', from: [0, a], to: [0, 0.1], text: 'Fold the top point behind.' }, { fold: 'mountain', from: [0, -a], to: [0, -0.4], text: 'And the bottom point. A tall tower.' }] },
      { color: '#f4f0e8', back: '#cfc6b6', rot: 0, intro: 'Now the sails. A strip.', steps: strip(false).slice(0, 2) },
      { color: '#f4f0e8', back: '#cfc6b6', rot: 0, intro: 'And a second strip.', steps: strip(false).slice(0, 2) },
    ],
    join: [
      { place: 1, at: [-1.4, 0.35], rot: 45, text: 'Pin the first sail across the top of the tower.' },
      { place: 2, at: [-1.4, 0.35], rot: -45, text: 'And the second one the other way.' },
    ],
  }),
  multi({
    id: 'ship', name: 'Two-mast ship', blurb: 'A hull and two sails. Three sheets.', level: 2,
    pieces: [
      { color: '#f6f2ea', back: '#d8d0c2', intro: 'Three sheets. The big sail.', steps: [{ fold: 'valley', from: [-a, 0], to: [a, 0], text: 'Fold the left corner over to the right corner.' }] },
      { color: '#efe9dd', back: '#d8d0c2', intro: 'The small sail.', steps: [{ fold: 'valley', from: [a, 0], to: [-a, 0], text: 'Fold the right corner over to the left corner.' }] },
      { color: '#7a4a2e', back: '#e9d6bf', intro: 'Now the hull.', steps: hull() },
    ],
    join: [
      { place: 0, at: [1.6, 0.5], under: true, text: 'Slide the big sail behind the hull.' },
      { place: 1, at: [1.1, 0.42], under: true, text: 'And the small sail beside it. All aboard.' },
    ],
  }),
  multi({
    id: 'flowerpot', name: 'Flower pot', blurb: 'A tulip in a pot. Three sheets.', level: 2,
    pieces: [
      { color: '#d9435e', back: '#f8efe6', intro: 'Three sheets. The flower first.', steps: tulipHead() },
      { color: '#5f9a4e', back: '#e6efd9', intro: 'Now the stem.', steps: stem(-0.13) },
      { color: '#c0663c', back: '#f2dcc8', intro: 'And the pot.', steps: hull() },
    ],
    join: [
      { place: 0, at: [0, 0.28], text: 'Put the flower on top of the stem.' },
      { place: 2, at: [0, -0.55], text: 'Set the pot over the bottom of the stem.' },
    ],
  }),
  multi({
    id: 'snail', name: 'Snail', blurb: 'A round shell on a long body. Two sheets.', level: 1,
    pieces: [
      { color: '#f3e6d0', back: '#b5763d', intro: 'Two sheets. The shell first.', steps: octagon(0.34) },
      { color: '#c9b58f', back: '#efe6d4', intro: 'Now the body.', steps: stem(0.5) },
    ],
    join: [
      { place: 1, at: [-1.0, -0.42], rot: -90, under: true, text: 'Lay the body under the shell, its point sticking out in front.' },
    ],
    face: { eyes: [[-1.5, -0.38]] },
  }),
  multi({
    id: 'caterpillar', name: 'Caterpillar', blurb: 'Four round pieces in a row and a face. Four sheets.', level: 1,
    pieces: [0, 1, 2, 3].map((k) => ({ color: '#eef5df', back: ['#7bbf4a', '#6aae3e', '#7bbf4a', '#6aae3e'][k], intro: k ? 'The next piece the same way.' : 'Four sheets. Round off each one.', steps: octagon(0.24) })),
    join: [
      { place: 1, at: [-1.55, 0.18], under: true, text: 'Tuck the second piece behind the first.' },
      { place: 2, at: [-0.85, 0.0], under: true, text: 'And the third behind that.' },
      { place: 3, at: [-0.15, 0.18], under: true, text: 'And the last one. It wiggles.' },
    ],
    face: { eyes: [[-2.4, 0.08], [-2.16, 0.08]], nose: [-2.28, -0.08] },
  }),
  multi({
    id: 'lollipop', name: 'Lollipop', blurb: 'A round sweet on a stick. Two sheets.', level: 1, pattern: 'stripes',
    pieces: [
      { color: '#fbe7ef', back: '#e84f8a', intro: 'Two sheets. The sweet first.', steps: octagon(0.22) },
      { color: '#f4f0e6', back: '#ddd5c4', intro: 'Now the stick.', steps: stem(0.25) },
    ],
    join: [{ place: 1, at: [-0.76, -0.7], under: true, text: 'Slide the stick under the sweet.' }],
  }),
  multi({
    id: 'umbrella', name: 'Umbrella', blurb: 'A wide canopy and a handle. Two sheets.', level: 1,
    pieces: [
      { color: '#3b7fc0', back: '#e2ecf6', intro: 'Two sheets. The canopy first.', steps: dome() },
      { color: '#6b4a2e', back: '#d9c3a3', intro: 'Now the handle.', steps: stem(0.1) },
    ],
    join: [{ place: 1, at: [-0.76, -0.2], under: true, text: 'Slide the handle under the canopy.' }],
  }),
  multi({
    id: 'sheep', name: 'Sheep', blurb: 'A woolly round body and a dark face. Two sheets.', level: 1,
    pieces: [
      { color: '#f4f2ec', back: '#fbfaf6', intro: 'Two sheets. The woolly body first.', steps: octagon(0.2) },
      { color: '#2e2a2a', back: '#5a524e', intro: 'Now the face.', steps: foxHead() },
    ],
    join: [{ place: 1, at: [-1.2, 0.3], text: 'Put the face on the side of the body.' }],
  }),
  multi({
    id: 'car', name: 'Car', blurb: 'A long body with a round roof. Two sheets.', level: 1, xs: [-0.76, 0.66],
    pieces: [
      { color: '#e8eef5', back: '#3a7bc8', intro: 'Two sheets. The roof first.', steps: dome() },
      { color: '#3a7bc8', back: '#dfe9f4', rot: 0, intro: 'Now the body.', steps: [
        { fold: 'valley', from: [0, 0.5], to: [0, -0.5], text: 'Fold the top edge down to the bottom edge.' },
        { fold: 'mountain', from: [-0.5, -0.5], to: [-0.4, -0.4], text: 'Fold the bottom left corner behind.' },
        { fold: 'mountain', from: [0.5, -0.5], to: [0.4, -0.4], text: 'And the bottom right corner.' },
      ] },
    ],
    join: [{ place: 0, at: [0.66, -0.02], under: true, text: 'Slide the roof behind the body. Vroom.' }],
    face: { eyes: [[0.36, -0.5], [0.96, -0.5]] },
  }),
  multi({
    id: 'bee', name: 'Bee', blurb: 'A round striped body and two wings. Three sheets.', level: 2, pattern: 'stripes',
    pieces: [
      { color: '#fbf1cf', back: '#f2c230', intro: 'Three sheets. The body first.', steps: octagon(0.26) },
      { color: '#eef4f8', back: '#cfe0ea', intro: 'A wing.', steps: kite(false) },
      { color: '#eef4f8', back: '#cfe0ea', intro: 'The other wing.', steps: kite(false) },
    ],
    join: [
      { place: 1, at: [-1.85, 0.55], rot: 210, under: true, text: 'Tuck the first wing behind the body, pointing up and out.' },
      { place: 2, at: [-1.19, 0.55], rot: 150, under: true, text: 'And the second wing. Buzz.' },
    ],
    face: { eyes: [[-1.64, 0.02], [-1.4, 0.02]], nose: [-1.52, -0.12] },
  }),
  multi({
    id: 'dragonfly', name: 'Dragonfly', blurb: 'A long body and two pairs of wings. Three sheets.', level: 2,
    pieces: [
      { color: '#2f8f8a', back: '#d6efed', intro: 'Three sheets. The body first.', steps: stem(0.4) },
      { color: '#eef6f8', back: '#cfe7ee', rot: 0, intro: 'The front wings: a long strip.', steps: strip(false).slice(0, 2) },
      { color: '#eef6f8', back: '#cfe7ee', rot: 0, intro: 'The back wings: another strip.', steps: strip(false).slice(0, 2) },
    ],
    join: [
      { place: 1, at: [-1.52, 0.3], rot: 95, under: true, text: 'Lay the front wings across the top of the body.' },
      { place: 2, at: [-1.52, 0.08], rot: 80, under: true, text: 'And the back wings just below.' },
    ],
  }),
  multi({
    id: 'spider', name: 'Spider', blurb: 'A round body and eight thin legs. Five sheets.', level: 2, xs: [-2.6, -1.4, -0.3, 0.8, 1.9],
    pieces: [
      { color: '#2a262c', back: '#2a262c', rot: 0, intro: 'Five sheets. The body first.', steps: smallRound() },
      ...[0, 1, 2, 3].map((k) => ({ color: '#2a262c', back: '#3a353c', rot: 0, intro: k ? 'Another pair of legs.' : 'Now the legs: a thin stick for each pair.', steps: stick() })),
    ],
    join: [
      { place: 1, at: [-2.35, -0.13], rot: 65, under: true, text: 'Slide the first pair of legs under the body.' },
      { place: 2, at: [-2.35, -0.2], rot: 82, under: true, text: 'And the next.' },
      { place: 3, at: [-2.35, -0.28], rot: 98, under: true, text: 'And the next.' },
      { place: 4, at: [-2.35, -0.35], rot: 115, under: true, text: 'And the last pair. Eight legs.' },
    ],
  }),
  multi({
    id: 'jellyfish', name: 'Jellyfish', blurb: 'A round bell and two long tentacles. Three sheets.', level: 1,
    pieces: [
      { color: '#c99ad9', back: '#f2e6f6', intro: 'Three sheets. The bell first.', steps: dome() },
      { color: '#dcbde6', back: '#f2e6f6', intro: 'A tentacle.', steps: stem(0.3) },
      { color: '#dcbde6', back: '#f2e6f6', intro: 'The other tentacle.', steps: stem(0.3) },
    ],
    join: [
      { place: 1, at: [-1.7, -0.55], rot: 8, under: true, text: 'Hang the first tentacle under the bell.' },
      { place: 2, at: [-1.34, -0.55], rot: -8, under: true, text: 'And the second.' },
    ],
  }),
  multi({
    id: 'starfish', name: 'Starfish', blurb: 'Five kites put together into a five-arm star. Five sheets.', level: 2,
    pieces: [0, 1, 2, 3, 4].map((k) => ({ color: ['#e8754a', '#e06a3f'][k % 2], back: '#f8e4d8', intro: k ? 'The next arm the same way.' : 'Five sheets, one for each arm.', steps: kite(false) })),
    join: [0, 1, 2, 3, 4].map((k) => ({ place: k, ...ring(5, k, 0.55), text: ['Set the first arm pointing up.', 'Set the next one around the middle.', 'And the next.', 'And the next.', 'And the last arm. A starfish.'][k] })),
  }),
  multi({
    id: 'daisy', name: 'Daisy', blurb: 'Four petals and a round middle. Five sheets.', level: 2,
    pieces: [
      ...[0, 1, 2, 3].map((k) => ({ color: '#f7f6f0', back: '#e9e6d8', intro: k ? 'The next petal the same way.' : 'Five sheets. Four petals first.', steps: kite(false) })),
      { color: '#fbefcf', back: '#f2b630', intro: 'Now the middle.', steps: octagon(0.3) },
    ],
    join: [
      ...[0, 1, 2, 3].map((k) => ({ place: k, ...ring(4, k, 0.62), text: k ? 'And the next petal.' : 'Set the first petal pointing up.' })),
      { place: 4, at: [0, 0], text: 'Put the middle on top.' },
    ],
  }),
  multi({
    id: 'candle', name: 'Candle', blurb: 'A white candle and a flame. Two sheets.', level: 1, xs: [-0.6, 0.76],
    pieces: [
      { color: '#f6f3ec', back: '#e9e2d2', rot: 0, intro: 'Two sheets. The candle first.', steps: [
        { fold: 'valley', from: [-0.5, 0], to: [0.5, 0], text: 'Fold the left edge to the right edge.' },
        { fold: 'mountain', from: [0.25, 0.5], to: [0.25, 0.4], text: 'Fold the top edge behind a little.' },
      ] },
      { color: '#f6b733', back: '#e8742f', intro: 'Now the flame.', steps: stem(-0.3) },
    ],
    join: [{ place: 1, at: [-0.35, 0.72], rot: 180, under: true, text: 'Set the flame on top of the candle.' }],
  }),
  multi({
    id: 'pear', name: 'Pear', blurb: 'A big round bottom, a small top and a stalk. Three sheets.', level: 1,
    pieces: [
      { color: '#f2f2dc', back: '#a9c34a', intro: 'Three sheets. The bottom of the pear.', steps: octagon(0.2) },
      { color: '#b4cc55', back: '#a9c34a', rot: 0, intro: 'The top, small and round.', steps: smallRound() },
      { color: '#6b4a2e', back: '#5a3d26', rot: 0, intro: 'And the stalk.', steps: stick(true) },
    ],
    join: [
      { place: 1, at: [-1.52, 0.62], under: true, text: 'Tuck the top behind the bottom.' },
      { place: 2, at: [-1.48, 0.95], rot: -10, under: true, text: 'Tuck the stalk behind the top.' },
    ],
  }),
  multi({
    id: 'grapes', name: 'Grapes', blurb: 'A bunch of four grapes and a leaf. Five sheets.', level: 2,
    pieces: [
      ...[0, 1, 2, 3].map((k) => ({ color: '#ede3f2', back: ['#6b3f8f', '#7a4a9e'][k % 2], intro: k ? 'The next grape the same way.' : 'Five sheets. Round off four grapes.', steps: octagon(0.3) })),
      { color: '#4f9a3f', back: '#e3efd9', intro: 'Now the leaf.', steps: kite(false) },
    ],
    join: [
      { place: 0, at: [2.75, 0.2], text: 'Set the first grape at the top left.' },
      { place: 1, at: [3.35, 0.2], text: 'And one next to it.' },
      { place: 2, at: [3.05, -0.32], text: 'One under them.' },
      { place: 4, at: [3.05, 0.85], rot: 160, under: true, text: 'Tuck the leaf behind the top.' },
      { place: 3, at: [3.05, -0.8], under: true, text: 'And the last grape at the bottom.' },
    ],
  }),
  multi({
    id: 'cloud', name: 'Cloud', blurb: 'Three round puffs side by side. Three sheets.', level: 1,
    pieces: [0, 1, 2].map((k) => ({ color: '#dfe8f2', back: ['#f8fafc', '#ffffff', '#f8fafc'][k], intro: k ? 'The next puff the same way.' : 'Three sheets. Round off the first puff.', steps: octagon(0.24) })),
    join: [
      { place: 1, at: [-0.75, 0.3], text: 'Set the big middle puff above and between.' },
      { place: 2, at: [0, 0], under: true, text: 'Tuck the last puff behind, on the right.' },
    ],
  }),
  multi({
    id: 'roundtree', name: 'Round tree', blurb: 'A round green top on a trunk. Two sheets.', level: 1, xs: [-0.76, 0.66],
    pieces: [
      { color: '#e4efd9', back: '#4c9a4a', intro: 'Two sheets. The leafy top first.', steps: octagon(0.2) },
      { color: '#7a5233', back: '#d9c3a3', rot: 0, intro: 'Now the trunk.', steps: strip(false).slice(0, 2) },
    ],
    join: [{ place: 1, at: [-0.76, -0.75], under: true, text: 'Slide the trunk under the leaves.' }],
  }),
  multi({
    id: 'train', name: 'Train', blurb: 'An engine with a cab and a chimney. Three sheets.', level: 2, xs: [-1.2, 0, 1.1],
    pieces: [
      { color: '#cf3b33', back: '#f3dcd8', rot: 0, intro: 'Three sheets. The engine first.', steps: [{ fold: 'valley', from: [0, 0.5], to: [0, -0.5], text: 'Fold the top edge down to the bottom edge.' }] },
      { color: '#2f5f9a', back: '#dde7f3', rot: 0, intro: 'Now the cab.', steps: halfSquare() },
      { color: '#3a3334', back: '#5a5254', rot: 0, intro: 'And the chimney.', steps: stick(true) },
    ],
    join: [
      { place: 1, at: [-0.95, 0.25], text: 'Set the cab on the back of the engine.' },
      { place: 2, at: [-1.5, 0.2], under: true, text: 'Tuck the chimney behind the front. Choo choo.' },
    ],
    face: { eyes: [[-1.5, -0.5], [-1.2, -0.5], [-0.9, -0.5]] },
  }),
  multi({
    id: 'toyplane', name: 'Toy airplane', blurb: 'A body, wide wings and a tail, seen from above. Three sheets.', level: 2, xs: [-1.2, 0, 1.1],
    pieces: [
      { color: '#e9e4da', back: '#cfc7b8', rot: 0, intro: 'Three sheets. The body: a thin stick.', steps: stick() },
      { color: '#d9483b', back: '#f3dcd8', rot: 0, intro: 'Now the wings.', steps: strip(false).slice(0, 2) },
      { color: '#d9483b', back: '#f3dcd8', rot: 0, intro: 'And the tail.', steps: stick(true) },
    ],
    join: [
      { place: 1, at: [-0.76, 0.18], rot: 90, text: 'Lay the wings across the body, near the front.' },
      { place: 2, at: [-0.76, -0.4], rot: 90, text: 'And the tail across the back.' },
    ],
  }),
  multi({
    id: 'kitetoy', name: 'Kite', blurb: 'A kite with a long tail, ready for a windy day. Two sheets.', level: 1, xs: [-0.76, 0.66],
    pieces: [
      { color: '#e8a33a', back: '#3b7fc0', intro: 'Two sheets. The kite first.', steps: kite(true) },
      { color: '#d9483b', back: '#f3dcd8', rot: 0, intro: 'Now the tail.', steps: stick() },
    ],
    join: [{ place: 1, at: [-0.76, -1.0], rot: 15, under: true, text: 'Hang the tail from the bottom of the kite.' }],
  }),
  multi({
    id: 'crown', name: 'Crown', blurb: 'Three points on a wide band. Four sheets.', level: 2,
    pieces: [
      ...[0, 1, 2].map((k) => ({ color: '#e9b934', back: '#f7e9bf', intro: k ? 'The next point the same way.' : 'Four sheets. Three points first.', steps: triUp() })),
      { color: '#d9a52a', back: '#f7e9bf', intro: 'Now the band.', steps: hull() },
    ],
    join: [
      { place: 0, at: [1.8, 0.62], text: 'Set the first point on the left.' },
      { place: 1, at: [2.28, 0.7], under: true, text: 'Tuck the middle point behind, a little higher.' },
      { place: 2, at: [2.76, 0.62], text: 'Set the last point on the right.' },
      { place: 3, at: [2.28, 0.2], text: 'Lay the band across the bottom. Fit for a king.' },
    ],
  }),
  multi({
    id: 'bowtie', name: 'Bow tie', blurb: 'Two wings and a knot. Three sheets.', level: 1,
    pieces: [
      { color: '#2f3a6b', back: '#dfe3f0', intro: 'Three sheets. The left side.', steps: [{ fold: 'valley', from: [-a, 0], to: [a, 0], text: 'Fold the left corner over to the right corner.' }] },
      { color: '#2f3a6b', back: '#dfe3f0', intro: 'The right side.', steps: [{ fold: 'valley', from: [a, 0], to: [-a, 0], text: 'Fold the right corner over to the left corner.' }] },
      { color: '#3b4a85', back: '#dfe3f0', rot: 0, intro: 'And the knot.', steps: halfSquare() },
    ],
    join: [
      { place: 0, at: [-0.3, 0], text: 'Set the two sides point to point.' },
      { place: 2, at: [0, 0], rot: 45, text: 'Put the knot in the middle.' },
    ],
  }),
  multi({
    id: 'mountain', name: 'Snowy mountain', blurb: 'A mountain with a white peak. Two sheets.', level: 1,
    pieces: [
      { color: '#7d8a99', back: '#d5dde6', intro: 'Two sheets. The mountain first.', steps: triUp() },
      { color: '#ffffff', back: '#e6edf4', intro: 'Now the snow.', steps: triUp() },
    ],
    join: [{ place: 1, at: [-0.76, 0.6], under: true, text: 'Slide the snow behind, higher up. Only the peak shows.' }],
  }),
  multi({
    id: 'lighthouse', name: 'Lighthouse', blurb: 'A striped tower with a light on top. Two sheets.', level: 2, pattern: 'stripes', xs: [-0.76, 0.66],
    pieces: [
      { color: '#d9483b', back: '#f6f2ea', intro: 'Two sheets. The tower first.', steps: [...kite(true), { fold: 'mountain', from: [0, a], to: [0, 0.1], text: 'Fold the top point behind.' }, { fold: 'mountain', from: [0, -a], to: [0, -0.4], text: 'And the bottom point.' }] },
      { color: '#f4c430', back: '#f8e7a8', rot: 0, intro: 'Now the light.', steps: smallRound() },
    ],
    join: [{ place: 1, at: [-0.76, 0.5], under: true, text: 'Set the light on top of the tower.' }],
  }),
  multi({
    id: 'watermelon', name: 'Watermelon slice', blurb: 'Red fruit with a green rind and seeds. Two sheets.', level: 1,
    pieces: [
      { color: '#e2474b', back: '#f7dede', intro: 'Two sheets. The fruit first.', steps: triDown() },
      { color: '#4c8f3e', back: '#d9ecd2', intro: 'Now the rind.', steps: hull() },
    ],
    join: [{ place: 1, at: [-0.76, 0.0], under: true, text: 'Slide the rind behind the top edge of the fruit.' }],
    face: { eyes: [[-0.96, -0.18], [-0.56, -0.18], [-0.76, -0.32], [-0.86, -0.08], [-0.66, -0.4]] },
  }),
  multi({
    id: 'pizza', name: 'Pizza slice', blurb: 'A slice with a thick crust and toppings. Two sheets.', level: 1,
    pieces: [
      { color: '#f2c14e', back: '#f8e6b8', intro: 'Two sheets. The cheese first.', steps: triDown() },
      { color: '#b7773a', back: '#e9d0b0', intro: 'Now the crust.', steps: hull() },
    ],
    join: [{ place: 1, at: [-0.76, 0.02], under: true, text: 'Slide the crust behind the top edge.' }],
    face: { eyes: [[-0.98, -0.16], [-0.54, -0.16], [-0.76, -0.36]] },
  }),
  multi({
    id: 'hamburger', name: 'Hamburger', blurb: 'A bun, a patty and a bun. Three sheets.', level: 1, xs: [-1.4, 0, 1.2],
    pieces: [
      { color: '#d9a05a', back: '#f3dfbf', intro: 'Three sheets. The top bun.', steps: dome() },
      { color: '#6b3f26', back: '#a87a5a', rot: 0, intro: 'The patty.', steps: band() },
      { color: '#d9a05a', back: '#f3dfbf', rot: 0, intro: 'The bottom bun.', steps: band() },
    ],
    join: [
      { place: 1, at: [-1.4, -0.12], under: true, text: 'Slide the patty under the top bun.' },
      { place: 2, at: [-1.4, -0.32], under: true, text: 'And the bottom bun under that.' },
    ],
  }),
  multi({
    id: 'bell', name: 'Bell', blurb: 'A golden bell and its clapper. Two sheets.', level: 1, xs: [-0.76, 0.66],
    pieces: [
      { color: '#e9b934', back: '#f7e9bf', intro: 'Two sheets. The bell first.', steps: dome() },
      { color: '#b8862a', back: '#e9d39a', rot: 0, intro: 'Now the clapper.', steps: smallRound() },
    ],
    join: [{ place: 1, at: [-0.76, -0.05], under: true, text: 'Hang the clapper under the bell. Ding.' }],
  }),
  multi({
    id: 'acorn', name: 'Acorn', blurb: 'A round nut in a cap. Two sheets.', level: 1,
    pieces: [
      { color: '#8a5a33', back: '#d9bf9a', intro: 'Two sheets. The cap first.', steps: dome() },
      { color: '#f2e3cc', back: '#c4924f', intro: 'Now the nut.', steps: octagon(0.24) },
    ],
    join: [{ place: 1, at: [-0.76, -0.35], under: true, text: 'Slide the nut under the cap.' }],
  }),
  multi({
    id: 'chickegg', name: 'Chick in an egg', blurb: 'A chick peeking out of its shell. Two sheets.', level: 1, xs: [-0.76, 0.66],
    pieces: [
      { color: '#ece6da', back: '#fbf8f2', intro: 'Two sheets. The egg first.', steps: octagon(0.2) },
      { color: '#f4c430', back: '#f4c430', rot: 0, intro: 'Now the chick.', steps: smallRound() },
    ],
    join: [{ place: 1, at: [-0.76, 0.5], under: true, text: 'Slide the chick behind the top of the egg. Peep.' }],
    face: { eyes: [[-0.84, 0.62], [-0.68, 0.62]] },
  }),
  multi({
    id: 'twohearts', name: 'Two hearts', blurb: 'Two hearts side by side. Two sheets.', level: 2,
    pieces: [
      { color: '#d8344f', back: '#f9e7e7', intro: 'Two sheets. The first heart.', steps: heartSteps() },
      { color: '#e86a85', back: '#f9e7e7', intro: 'The second heart the same way.', steps: heartSteps() },
    ],
    join: [{ place: 1, at: [-0.4, -0.12], rot: -15, under: true, text: 'Tuck the second heart behind the first, tipped a little.' }],
  }),
  multi({
    id: 'ladybugleaf', name: 'Ladybug on a leaf', blurb: 'The ladybug sits on a green leaf. Two sheets.', level: 2,
    pieces: [
      { color: '#d23a33', back: '#2a2627', intro: 'Two sheets. The ladybug first.', steps: ladybugSteps() },
      { color: '#4f9a3f', back: '#d9ecd2', intro: 'Now the leaf.', steps: kite(false) },
    ],
    join: [{ place: 1, at: [-0.76, 0.3], rot: 30, under: true, text: 'Slide the leaf under the ladybug.' }],
  }),
  multi({
    id: 'heartballoon', name: 'Heart balloon', blurb: 'A heart on a string. Two sheets.', level: 2, xs: [-0.76, 0.66],
    pieces: [
      { color: '#d8344f', back: '#f9e7e7', intro: 'Two sheets. The heart first.', steps: heartSteps() },
      { color: '#e9e4da', back: '#cfc7b8', rot: 0, intro: 'Now the string.', steps: stick() },
    ],
    join: [{ place: 1, at: [-0.76, -0.55], rot: 10, under: true, text: 'Hang the string under the heart.' }],
  }),
  multi({
    id: 'bunnycarrot', name: 'Bunny with a carrot', blurb: 'The sitting rabbit holds a carrot. Three sheets.', level: 2,
    pieces: [
      { color: '#f1ece4', back: '#e9a3b0', intro: 'Three sheets. The head first.', steps: rabbitHead() },
      { color: '#e8e2d8', back: '#e9a3b0', intro: 'Now the body.', steps: body(0.5) },
      { color: '#e8762b', back: '#f8eadc', intro: 'And the carrot.', steps: stem(0.1) },
    ],
    join: [
      { place: 0, at: [0, 0.75], text: 'Put the head on top of the body.' },
      { place: 2, at: [-0.15, 0.1], rot: -30, text: 'Lay the carrot across the front. Crunch.' },
    ],
    face: { eyes: [[-0.09, 0.66], [0.09, 0.66]], nose: [0, 0.57] },
  }),
  multi({
    id: 'moon', name: 'Crescent moon', blurb: 'A yellow moon with a piece of night sky over it. Two sheets.', level: 1,
    pieces: [
      { color: '#fbf3cf', back: '#f2cf4a', intro: 'Two sheets. The moon first.', steps: octagon(0.24) },
      { color: '#e3e6f2', back: '#25304f', intro: 'Now the night sky.', steps: octagon(0.24) },
    ],
    join: [{ place: 1, at: [-0.45, 0.22], text: 'Lay the night over the moon, off to one side. A crescent is left.' }],
  }),
  multi({
    id: 'igloo', name: 'Igloo', blurb: 'A round snow house with a door. Two sheets.', level: 1, xs: [-0.76, 0.66],
    pieces: [
      { color: '#e8eef5', back: '#fbfdff', intro: 'Two sheets. The igloo first.', steps: dome() },
      { color: '#3b5a7a', back: '#3b5a7a', rot: 0, intro: 'Now the door.', steps: smallRound() },
    ],
    join: [{ place: 1, at: [-0.76, 0.02], text: 'Set the door at the bottom of the igloo.' }],
  }),
  multi({
    id: 'penguins', name: 'Two penguins', blurb: 'A big penguin and a little one. Two sheets.', level: 1,
    pieces: [
      { color: '#f7f5f0', back: '#26282e', intro: 'Two sheets, black side up. The first penguin.', steps: penguinSteps() },
      { color: '#f7f5f0', back: '#3a3d45', intro: 'The second penguin the same way.', steps: penguinSteps() },
    ],
    join: [{ place: 1, at: [-0.3, -0.15], text: 'Stand the second one next to the first, a little in front.' }],
    face: { eyes: [[-0.84, 0.4], [-0.68, 0.4], [-0.38, 0.25], [-0.22, 0.25]] },
  }),
  multi({
    id: 'bouquet', name: 'Tulip bouquet', blurb: 'Three tulips on one stem. Four sheets.', level: 2,
    pieces: [
      { color: '#d9435e', back: '#f8efe6', intro: 'Four sheets. The first tulip.', steps: tulipHead() },
      { color: '#e8a83c', back: '#f8efe6', intro: 'The second tulip.', steps: tulipHead() },
      { color: '#b65ac9', back: '#f8efe6', intro: 'The third tulip.', steps: tulipHead() },
      { color: '#5f9a4e', back: '#e6efd9', intro: 'Now the stem.', steps: stem(-0.13) },
    ],
    join: [
      { place: 1, at: [2.28, 0.42], under: true, text: 'Set the yellow tulip at the top of the stem.' },
      { place: 0, at: [1.75, 0.18], text: 'The red one to the left.' },
      { place: 2, at: [2.81, 0.18], text: 'And the purple one to the right. A bouquet.' },
    ],
  }),
];
