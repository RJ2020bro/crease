// Traditional models, batch 1: faces and simple shapes from a folded triangle. Same step language as models.js.
const r2 = Math.SQRT2;
const a = r2 / 2;
const aw = r2 / 4; // half width of an A-size sheet (w = 0.70711, h = 1)
const nb = Math.hypot(r2 - 1, 1); // where narrowed kite edges meet the center line

// Kite base folded in half: a bird in profile, body to the right of the fold, narrow point down.
const kiteHalf = (what) => [
  { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Fold in half side to side and open it.' },
  { fold: 'valley', from: [-a, 0], to: [0, 1 - a], text: 'Fold the lower left edge to the center crease.' },
  { fold: 'valley', from: [a, 0], to: [0, 1 - a], text: 'And the lower right edge. That is a kite.' },
  { fold: 'mountain', from: [-0.2, 0], to: [0.2, 0], text: `Fold in half backward. The narrow point will be the ${what}.` },
];
// Inside reverse folds for a neck (from y0 on the fold) and a head (at x = xh along the neck).
const neck = (y0, text, out) => ({ reverse: out ? 'outside' : 'inside', line: [[0, y0], [1, y0 - 1]], move: [0.01, -0.62], sel: { flap: [0.01, -0.62] }, text });
const head = (y0, xh, text, out) => ({ reverse: out ? 'outside' : 'inside', line: [[xh, y0], [xh + 1, y0 - 1]], move: [y0 + a - 0.02, y0 - 0.003], sel: { flap: [y0 + a - 0.02, y0 - 0.003] }, text });
// The paper plane start: a center crease and the top corners folded to it.
const planeTop = [
  { fold: 'valley', from: [-aw, 0], to: [aw, 0], unfold: true, text: 'Fold in half the long way and open it again.' },
  { fold: 'valley', from: [-aw, 0.5], to: [0, 0.5 - aw], text: 'Fold the top left corner down to the center line.' },
  { fold: 'valley', from: [aw, 0.5], to: [0, 0.5 - aw], text: 'And the top right corner.' },
];
const wings = (top, tilt, ang = 90) => [
  { fold: 'mountain', from: [-0.15, -0.3], to: [0.15, -0.3], text: 'Fold it in half backward.' },
  { fold: 'valley', line: [[0, top], [tilt, -0.5]], move: [0.3, -0.45], sel: { region: [[-1, -1], [0, -1], [0, 1], [-1, 1]] }, angle: ang, text: 'Fold the front wing down along the body.' },
  { fold: 'mountain', line: [[0, top], [tilt, -0.5]], move: [0.3, -0.45], sel: { region: [[0, -1], [1, -1], [1, 1], [0, 1]] }, angle: ang, text: 'And the back wing to match.' },
];

export const TRAD1 = [
  {
    id: 'bear', name: 'Bear', blurb: 'Round ears and a flat chin.', level: 1,
    color: '#8a5a3c', back: '#f3e6d4', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [0, -a], to: [0, a], text: 'Fold the bottom corner up to the top corner.' },
      { fold: 'mountain', from: [0, a], to: [0, 0.26], text: 'Fold the top point behind. That is the top of the head.' },
      { fold: 'valley', from: [-a, 0], to: [-0.4, 0.62], text: 'Fold the left corner up past the top. An ear.' },
      { fold: 'valley', from: [a, 0], to: [0.4, 0.62], text: 'And the right ear.' },
      { fold: 'mountain', from: [0, 0.62], to: [0, 0.42], text: 'Fold the ear tips behind so they look round.' },
      { fold: 'mountain', from: [0, 0], to: [0, 0.14], text: 'Fold the bottom edge behind for the chin.' },
    ],
    face: { eyes: [[-0.11, 0.3], [0.11, 0.3]], nose: [0, 0.2] },
  },
  {
    id: 'rabbit', name: 'Rabbit', blurb: 'Two tall ears standing straight up.', level: 1,
    color: '#f1ece4', back: '#e9a3b0', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [0, -a], to: [0, a], text: 'Pink side up. Fold the bottom corner up to the top corner.' },
      { fold: 'mountain', from: [0, a], to: [0, 0.2], text: 'Fold the top point behind. That is the top of the head.' },
      { fold: 'valley', from: [-a, 0], to: [-0.17, 0.82], text: 'Fold the left corner straight up, high above the head. A long ear.' },
      { fold: 'valley', from: [a, 0], to: [0.17, 0.82], text: 'And the right ear next to it.' },
    ],
    face: { eyes: [[-0.09, 0.3], [0.09, 0.3]], nose: [0, 0.21] },
  },
  {
    id: 'heart', name: 'Heart', blurb: 'Fold it for someone. Two lobes, one point.', level: 2,
    color: '#d8344f', back: '#f9e7e7', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Fold in half side to side and open it.' },
      { fold: 'valley', from: [0, a], to: [0, 0], text: 'Fold the top corner down to the middle.' },
      { fold: 'valley', from: [0, -a], to: [0, a / 2], text: 'Fold the bottom corner up to the top edge.' },
      { fold: 'valley', line: [[0, -a / 4], [1, 1 - a / 4]], move: [0.5, -0.2], text: 'Fold the lower right edge up along the center crease. Its corner sticks out the top.' },
      { fold: 'valley', line: [[0, -a / 4], [-1, 1 - a / 4]], move: [-0.5, -0.2], text: 'And the lower left edge. Now it has two points on top.' },
      { turn: true, text: 'Turn it over.' },
      { fold: 'mountain', from: [0, 0.56], to: [0, 0.4], text: 'Fold the two top points behind.' },
      { fold: 'mountain', line: [[-0.3, 0.36], [-0.5, 0.16]], move: [-0.5, 0.4], text: 'Fold the left corner behind to round it.' },
      { fold: 'mountain', line: [[0.3, 0.36], [0.5, 0.16]], move: [0.5, 0.4], text: 'And the right corner. A heart.' },
    ],
  },
  {
    id: 'house', name: 'House', blurb: 'A roof and two walls from one fold in half.', level: 1,
    color: '#c75b39', back: '#f4e3c8', pattern: 'plain', paper: { start: 'back' },
    steps: [
      { fold: 'valley', from: [-0.5, 0], to: [0.5, 0], text: 'Fold the left edge over to the right edge.' },
      { fold: 'valley', from: [0, 0.4], to: [0.5, 0.4], unfold: true, text: 'Fold it in half again and open it. That crease is the middle.' },
      { fold: 'valley', from: [0, 0.5], to: [0.25, 0.25], text: 'Fold the top left corner down to the middle crease.' },
      { fold: 'valley', from: [0.5, 0.5], to: [0.25, 0.25], text: 'And the top right corner. That is the roof.' },
      { fold: 'valley', from: [0.25, -0.5], to: [0.25, -0.38], text: 'Fold up a thin strip at the bottom for the doorstep.' },
    ],
  },
  {
    id: 'tree', name: 'Christmas tree', blurb: 'A kite, turned over, with tiers folded in.', level: 2,
    color: '#2f7d4f', back: '#e9f0e2', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Fold in half side to side and open it.' },
      { fold: 'valley', from: [-a, 0], to: [0, a - 1], text: 'Fold the upper left edge to the center crease.' },
      { fold: 'valley', from: [a, 0], to: [0, a - 1], text: 'And the upper right edge. A kite, point up.' },
      { turn: true, text: 'Turn it over.' },
      { fold: 'valley', from: [0, -a], to: [0, a - 1], text: 'Fold the bottom point up to the widest part.' },
      { fold: 'valley', from: [0, a - 1], to: [0, -0.62], sel: { flap: [0.02, -0.33] }, text: 'Fold its tip back down past the bottom edge. That is the trunk.' },
    ],
  },
  {
    id: 'icecream', name: 'Ice cream cone', blurb: 'Two colours: a scoop on top of a cone.', level: 1,
    color: '#d6a15e', back: '#f3a7bd', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Pink side up. Fold in half side to side and open it.' },
      { fold: 'valley', from: [-a, 0], to: [0, 1 - a], text: 'Fold the lower left edge to the crease. That is half the cone.' },
      { fold: 'valley', from: [a, 0], to: [0, 1 - a], text: 'And the lower right edge.' },
      { fold: 'mountain', from: [0, a], to: [0, 0.3], text: 'Fold the top point behind to round the scoop.' },
      { fold: 'mountain', line: [[-0.2, 0.5], [-0.5, 0.2]], move: [-0.5, 0.5], text: 'Fold the left corner of the scoop behind.' },
      { fold: 'mountain', line: [[0.2, 0.5], [0.5, 0.2]], move: [0.5, 0.5], text: 'And the right corner.' },
    ],
  },
  {
    id: 'duck', name: 'Duck', blurb: 'A kite folded in half, a neck and a head.', level: 2,
    color: '#f2ead8', back: '#7a9a5a', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      ...kiteHalf('neck'),
      neck(-0.15, 'Inside reverse fold the narrow point out to the side. That is the neck.'),
      head(-0.15, 0.45, 'Reverse fold the end of the neck. That is the head and beak.'),
      { rotate: 90, text: 'Turn it so it floats on the water.' },
      { pose: { x: 90, z: -20 }, text: 'Stand it up. Quack.' },
    ],
  },
  {
    id: 'goose', name: 'Goose', blurb: 'Like the duck, with a long proud neck.', level: 2,
    color: '#e9e7e1', back: '#8d8478', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      ...kiteHalf('neck'),
      neck(0.05, 'Inside reverse fold the narrow point out, high up the body. A long neck.'),
      head(0.05, 0.64, 'Reverse fold the tip down for the head.'),
      { rotate: 90, text: 'Turn it on its side.' },
      { pose: { x: 90, z: -20 }, text: 'Stand it up. A goose.' },
    ],
  },
  {
    id: 'bulldog', name: 'Bulldog dart', blurb: 'A paper plane with a blunt nose. Tougher in a crash.', level: 2,
    color: '#5a7d3a', back: '#f3efe4', pattern: 'stripes', paper: { w: 0.70711, h: 1, start: 'back' },
    steps: [
      ...planeTop,
      { fold: 'valley', from: [-aw, 0.5 - aw], to: [0, 0], text: 'Fold the long slanted edge to the center line.' },
      { fold: 'valley', from: [aw, 0.5 - aw], to: [0, 0], text: 'And the other side.' },
      { fold: 'mountain', from: [0, 0.5], to: [0, 0.28], text: 'Fold the sharp nose behind. Now it is blunt.' },
      ...wings(0.39, 0.085),
      { pose: { y: 90, x: -8 }, text: 'Throw it hard and level.' },
    ],
  },
  {
    id: 'delta', name: 'Delta glider', blurb: 'Wide triangle wings and a flat nose. Slow and floaty.', level: 1,
    color: '#d0643b', back: '#f6f0e6', pattern: 'stripes', paper: { w: 0.70711, h: 1, start: 'back' },
    steps: [
      ...planeTop,
      { fold: 'valley', from: [0, 0.5], to: [0, 0.5 - 2 * aw], text: 'Fold the top point down to the bottom of the triangle.' },
      ...wings(0.5 - aw, 0.16),
      { pose: { y: 90, x: -8 }, text: 'Let it go gently.' },
    ],
  },
  {
    id: 'necktie', name: 'Necktie', blurb: 'A narrow kite with a knot at the top.', level: 2,
    color: '#2f4f8a', back: '#e6eaf2', pattern: 'stripes', paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Fold in half side to side and open it.' },
      { fold: 'valley', from: [-a, 0], to: [0, a - 1], text: 'Fold the upper left edge to the center crease.' },
      { fold: 'valley', from: [a, 0], to: [0, a - 1], text: 'And the upper right edge.' },
      { fold: 'valley', from: [-(r2 - 1), a - 1], to: [0, a - nb], text: 'Fold the left edge to the middle again, so the top gets thin.' },
      { fold: 'valley', from: [r2 - 1, a - 1], to: [0, a - nb], text: 'And the right edge.' },
      { turn: true, text: 'Turn it over.' },
      { fold: 'valley', from: [0, a], to: [0, 0.3], text: 'Fold the thin top point down. That is the knot.' },
      { fold: 'mountain', from: [0, 0.505], to: [0, 0.4], text: 'Fold the top edge behind to square off the knot.' },
    ],
  },
  {
    id: 'penguin', name: 'Penguin', blurb: 'A black coat and a white front.', level: 1,
    color: '#26282e', back: '#f7f5f0', pattern: 'plain', paper: { rot: 45, start: 'front' },
    steps: [
      { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Black side up. Fold in half side to side and open it.' },
      { fold: 'valley', from: [0, -a], to: [0, 0.1], text: 'Fold the bottom corner up past the middle. The white is the tummy.' },
      { fold: 'mountain', line: [[-0.25, -1], [-0.25, 1]], move: [-0.5, 0], text: 'Fold the left side behind.' },
      { fold: 'mountain', line: [[0.25, -1], [0.25, 1]], move: [0.5, 0], text: 'And the right side.' },
      { fold: 'mountain', from: [0, a], to: [0, 0.42], text: 'Fold the top point behind for the head.' },
    ],
    face: { eyes: [[-0.08, 0.4], [0.08, 0.4]], nose: [0, 0.34] },
  },
  {
    id: 'crow', name: 'Crow', blurb: 'A short neck and a sharp beak.', level: 2,
    color: '#2b2a30', back: '#6e6c78', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      ...kiteHalf('head'),
      neck(-0.32, 'Inside reverse fold the narrow point out, low down. A short neck.'),
      head(-0.32, 0.27, 'Outside reverse fold the tip down. That is the head and the beak.', true),
      { rotate: 90, text: 'Turn it on its side.' },
      { pose: { x: 90, z: -20 }, text: 'Stand it up. Caw.' },
    ],
  },
  {
    id: 'flamingo', name: 'Flamingo', blurb: 'A pink bird with a very tall neck.', level: 2,
    color: '#f2a3b3', back: '#e9748f', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      ...kiteHalf('neck'),
      neck(0.16, 'Inside reverse fold the narrow point out, near the top. A very long neck.'),
      head(0.16, 0.76, 'Reverse fold the tip down. That is the head.'),
      { rotate: 90, text: 'Turn it on its side.' },
      { pose: { x: 90, z: -20 }, text: 'Stand it up. A flamingo.' },
    ],
  },
  {
    id: 'needledart', name: 'Needle dart', blurb: 'The thinnest, fastest paper plane. Narrow it three times.', level: 2,
    color: '#2a6f8f', back: '#f1f4f2', pattern: 'stripes', paper: { w: 0.70711, h: 1, start: 'back' },
    steps: [
      ...planeTop,
      { fold: 'valley', from: [-aw, 0.5 - aw], to: [0, 0], text: 'Fold the long slanted edge to the center line.' },
      { fold: 'valley', from: [aw, 0.5 - aw], to: [0, 0], text: 'And the other side.' },
      { fold: 'valley', line: [[0, 0.5], [-0.12, -0.5]], move: [-0.2, -0.3], text: 'Fold the left edge to the center once more. Very thin now.' },
      { fold: 'valley', line: [[0, 0.5], [0.12, -0.5]], move: [0.2, -0.3], text: 'And the right edge.' },
      ...wings(0.5, 0.05),
      { pose: { y: 90, x: -8 }, text: 'Throw it hard. It flies like an arrow.' },
    ],
  },
  {
    id: 'wallet', name: 'Wallet', blurb: 'A folded wallet with two pockets.', level: 1,
    color: '#8a5a3a', back: '#e6d3b8', pattern: 'plain', paper: { start: 'back' },
    steps: [
      { fold: 'valley', from: [0, 0.5], to: [0, 0], text: 'Fold the top edge down to the middle.' },
      { fold: 'valley', from: [0, -0.5], to: [0, 0], text: 'Fold the bottom edge up to the middle.' },
      { turn: true, text: 'Turn it over.' },
      { fold: 'valley', from: [-0.5, 0], to: [0, 0], text: 'Fold the left edge to the middle.' },
      { fold: 'valley', from: [0.5, 0], to: [0, 0], text: 'And the right edge.' },
      { fold: 'valley', from: [-0.2, 0.1], to: [0.2, 0.1], text: 'Fold it in half like a book. The pockets are inside.' },
    ],
  },
  {
    id: 'chick', name: 'Chick', blurb: 'A round little chick with a beak.', level: 1,
    color: '#f4c430', back: '#ecb21c', pattern: 'plain', paper: { rot: 45, start: 'front' },
    steps: [
      { fold: 'mountain', from: [-a, 0], to: [-0.3, 0], text: 'Fold the left corner behind.' },
      { fold: 'mountain', from: [a, 0], to: [0.3, 0], text: 'And the right corner.' },
      { fold: 'mountain', from: [0, -a], to: [0, -0.35], text: 'Fold the bottom corner behind. The chick sits flat.' },
      { fold: 'valley', from: [0, a], to: [0, 0.02], text: 'Fold the top corner down. That is the head.' },
      { fold: 'valley', from: [0, 0.02], to: [0, 0.16], sel: { top: 1, at: [0.01, 0.06] }, text: 'Fold the tip back up a little. A beak.' },
    ],
    face: { eyes: [[-0.1, 0.24], [0.1, 0.24]] },
  },
  {
    id: 'ghost', name: 'Ghost', blurb: 'A friendly ghost with a wavy hem.', level: 1,
    color: '#f7f7f4', back: '#d9dde3', pattern: 'plain', paper: { rot: 45, start: 'front' },
    steps: [
      { fold: 'mountain', from: [-a, 0], to: [-0.28, 0], text: 'Fold the left corner behind.' },
      { fold: 'mountain', from: [a, 0], to: [0.28, 0], text: 'And the right corner.' },
      { fold: 'mountain', from: [0, a], to: [0, 0.4], text: 'Fold the top corner behind. A round head.' },
      { fold: 'valley', from: [0, -a], to: [0, -0.3], text: 'Fold the bottom corner up.' },
      { fold: 'valley', from: [0, -0.3], to: [0, -0.62], sel: { top: 1, at: [0.01, -0.36] }, text: 'Fold its tip back down. The hem goes wavy.' },
    ],
    face: { eyes: [[-0.1, 0.2], [0.1, 0.2]], nose: [0, 0.06] },
  },
  {
    id: 'manta', name: 'Manta ray', blurb: 'Wide wings and a pointed tail, gliding through the sea.', level: 2,
    color: '#2f3d52', back: '#8b9bb0', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [0, a], to: [0, -a], text: 'Fold the top corner down to the bottom corner.' },
      { fold: 'valley', from: [0, -a], to: [0, 0.2], sel: { top: 1, at: [0.01, -0.62] }, text: 'Fold the front point up past the top edge. The light side is its belly.' },
      { fold: 'mountain', from: [0, 0.2], to: [0, 0.08], text: 'Fold the very tip behind. That is the head.' },
      { fold: 'mountain', from: [-a, 0], to: [-0.6, -0.1], text: 'Fold the tip of the left wing behind.' },
      { fold: 'mountain', from: [a, 0], to: [0.6, -0.1], text: 'And the right wing tip. The bottom point is the tail.' },
    ],
    face: { eyes: [[-0.05, 0.02], [0.05, 0.02]] },
  },
  {
    id: 'seal', name: 'Seal', blurb: 'A seal lying down with its head up and its tail flipped.', level: 2,
    color: '#5d6670', back: '#9aa3ad', pattern: 'plain', paper: { rot: 45, start: 'back' },
    steps: [
      ...kiteHalf('head'),
      neck(-0.42, 'Inside reverse fold the very end of the narrow point. That is the head, held up.'),
      { reverse: 'outside', line: [[0, 0.4], [1, 1.4]], move: [0.01, 0.64], sel: { flap: [0.01, 0.64] }, text: 'Outside reverse fold the wide end. Those are the back flippers.' },
      { rotate: 90, text: 'Turn it on its side.' },
      { pose: { x: 90, z: -20 }, text: 'Stand it up. Arf.' },
    ],
  },
  {
    id: 'leaf', name: 'Leaf', blurb: 'A leaf with a midrib and a little stalk.', level: 1,
    color: '#4f9a3f', back: '#cfe3c0', pattern: 'plain', paper: { rot: 45, start: 'front' },
    steps: [
      { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Fold in half side to side and open it. The crease is the midrib.' },
      { fold: 'mountain', from: [-a, 0], to: [-0.3, 0.1], text: 'Fold the left corner behind, a little slanted.' },
      { fold: 'mountain', from: [a, 0], to: [0.3, -0.1], text: 'Fold the right corner behind, slanted the other way.' },
      { fold: 'valley', from: [0, -a], to: [0.12, -0.5], text: 'Fold the bottom tip up to one side. That is the stalk.' },
    ],
  },
  {
    id: 'pencil', name: 'Pencil', blurb: 'A pointed pencil with an eraser at the end.', level: 1,
    color: '#f2c230', back: '#e9a0a6', pattern: 'plain', paper: { w: 0.70711, h: 1, start: 'front' },
    steps: [
      { fold: 'valley', from: [0, -0.5], to: [0, -0.4], text: 'Fold up a thin strip at the bottom. The pink is the eraser.' },
      { fold: 'mountain', line: [[-0.12, -1], [-0.12, 1]], move: [-0.3, 0], text: 'Fold the left side behind.' },
      { fold: 'mountain', line: [[0.12, -1], [0.12, 1]], move: [0.3, 0], text: 'And the right side. A long thin pencil.' },
      { fold: 'valley', line: [[-0.12, 0.3], [0, 0.5]], move: [-0.11, 0.49], text: 'Fold the top left corner in.' },
      { fold: 'valley', line: [[0.12, 0.3], [0, 0.5]], move: [0.11, 0.49], text: 'And the top right corner. Sharpened.' },
    ],
  },
];
