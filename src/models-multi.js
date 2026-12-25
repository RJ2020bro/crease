// Traditional models folded from more than one sheet. Each piece is folded on its own sheet,
// then the pieces are put together. Piece steps are written around (0, 0) and moved to their sheet.
const r2 = Math.SQRT2;
const a = r2 / 2;
const nb = Math.hypot(r2 - 1, 1);

// sheet centres for n diamonds side by side (they must not overlap)
const XS = [[0], [-0.76, 0.76], [-1.52, 0, 1.52], [-2.28, -0.76, 0.76, 2.28]];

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
];
