// The fold library. Coordinates are on the table, sheet centred at 0,0, top edge at +y.
// A fold moves the side that holds `from` onto `to`, or the side of `line` that holds `move`.
const r2 = Math.SQRT2;
const a = r2 / 2; // half diagonal of a unit square

const airplaneW = 0.70711, aw = airplaneW / 2;


// Crane geometry (square sheet, white side up). k = where the petal creases meet the midlines.
const k = 0.5 - 0.5 * Math.tan(Math.PI / 8);
const cT = [-0.25, -0.10355];
const cLineL = [cT, [cT[0] - 0.3827, cT[1] + 1.9239]], cLineR = [cT, [cT[0] + 0.3827, cT[1] + 1.9239]];
const cSL = [-0.457, 0.396], cSR = [-0.043, 0.396];
const wedge = { L: [[0.01, 0], [-0.6, 0.61], [-0.6, -0.61]], B: [[0, 0.01], [-0.61, -0.6], [0.61, -0.6]], R: [[-0.01, 0], [0.6, 0.61], [0.6, -0.61]], T: [[0, -0.01], [-0.61, 0.6], [0.61, 0.6]] };
const quad = (sx, sy) => [[0.001 * sx, 0.001 * sy], [0.6 * sx, 0.001 * sy], [0.6 * sx, 0.6 * sy], [0.001 * sx, 0.6 * sy]];
const cP = [-0.25, 0.36];
const cTip = [-0.446, 0.780], cQ = [cTip[0] + 0.09 * 0.423, cTip[1] - 0.09 * 0.906];
const petal = (s) => [[s * 0.5, s * 0.5, s * k, 0, 'V'], [s * 0.5, s * 0.5, 0, s * k, 'V'], [s * k, 0, 0, s * k, 'V'], [s * k, 0, s * 0.5, -s * 0.5, 'V'], [0, s * k, -s * 0.5, s * 0.5, 'V'], [s * k, 0, s * 0.5, 0, 'F'], [0, s * k, 0, s * 0.5, 'F']];

import { MORE } from './models-more.js';
import { TRAD1 } from './models-trad1.js';
import { MULTI } from './models-multi.js';

export const MODELS = [
  {
    id: 'dart',
    name: 'Paper plane',
    blurb: 'The classic dart. Flies straight and fast.',
    level: 1,
    color: '#3f6fb5', back: '#f6f1e7', pattern: 'stripes',
    paper: { w: airplaneW, h: 1, start: 'back' },
    steps: [
      { fold: 'valley', from: [-aw, 0], to: [aw, 0], unfold: true, text: 'Fold in half the long way, then open it again. That crease is your center line.' },
      { fold: 'valley', from: [-aw, 0.5], to: [0, 0.5 - aw], text: 'Fold the top left corner down to the center line.' },
      { fold: 'valley', from: [aw, 0.5], to: [0, 0.5 - aw], text: 'Same on the right.' },
      { fold: 'valley', from: [-aw, 0.5 - aw], to: [0, 0], text: 'Fold the long slanted edge to the center line.' },
      { fold: 'valley', from: [aw, 0.5 - aw], to: [0, 0], text: 'And the other side.' },
      { fold: 'mountain', from: [-0.15, -0.3], to: [0.15, -0.3], text: 'Fold it in half backward, so the flaps end up outside.' },
      { fold: 'valley', line: [[0, 0.5], [0.085, -0.5]], move: [0.3, -0.45], sel: { region: [[-1, -1], [0, -1], [0, 1], [-1, 1]] }, angle: 90, text: 'Fold the front wing down along the body.' },
      { fold: 'mountain', line: [[0, 0.5], [0.085, -0.5]], move: [0.3, -0.45], sel: { region: [[0, -1], [1, -1], [1, 1], [0, 1]] }, angle: 90, text: 'Fold the back wing to match.' },
      { pose: { y: 90, x: -8 }, text: 'Hold it under the wings and throw it level.' },
    ],
  },
  {
    id: 'cup',
    name: 'Cup',
    blurb: 'Folds in a minute. It really holds water.',
    level: 1,
    color: '#2f8f83', back: '#f6f1e7', pattern: 'dots',
    paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [0, -a], to: [0, a], text: 'Fold the bottom corner up to the top corner.' },
      { fold: 'valley', from: [-a, 0], to: [a - (r2 - 1), r2 - 1], text: 'Fold the left corner across, so the top of the flap sits level.' },
      { fold: 'valley', from: [a, 0], to: [-(a - (r2 - 1)), r2 - 1], text: 'Fold the right corner across the same way.' },
      { fold: 'valley', from: [0, a], to: [0, 2 * (r2 - 1) - a], sel: { top: 1, at: [0, 0.62] }, text: 'Fold the front flap of the top point down.' },
      { fold: 'mountain', from: [0, a], to: [0, 2 * (r2 - 1) - a], sel: { bottom: 1, at: [0, 0.62] }, text: 'Fold the back flap down behind. Done.' },
    ],
  },
  {
    id: 'dog',
    name: 'Puppy',
    blurb: 'Two floppy ears and a nose.',
    level: 1,
    color: '#c98a4b', back: '#f6efe2', pattern: 'plain',
    paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [0, a], to: [0, -a], text: 'Fold the top corner down to the bottom corner.' },
      { fold: 'valley', line: [[-0.25, 0], [-0.683, -0.25]], move: [-0.68, -0.004], text: 'Fold the left corner down to make a floppy ear.' },
      { fold: 'valley', line: [[0.25, 0], [0.683, -0.25]], move: [0.68, -0.004], text: 'Fold the right ear down too.' },
      { fold: 'valley', from: [0, -a], to: [0, -0.44], sel: { top: 1, at: [0, -0.64] }, text: 'Fold the front layer of the bottom point up.' },
      { fold: 'mountain', from: [0, -a], to: [0, -0.44], text: 'Fold the last little point behind.' },
    ],
    face: { eyes: [[-0.12, -0.2], [0.12, -0.2]], nose: [0, -0.43] },
  },
  {
    id: 'fox',
    name: 'Fox',
    blurb: 'Pointy ears and a sly little face.',
    level: 1,
    color: '#e0773a', back: '#f7efe3', pattern: 'plain',
    paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [0, a], to: [0, -a], text: 'Fold the top corner down to the bottom corner.' },
      { fold: 'valley', line: [[-0.5, 0], [0, -0.5]], move: [-0.65, -0.03], text: 'Fold the left edge over so the corner pokes up. That is an ear.' },
      { fold: 'valley', line: [[0.5, 0], [0, -0.5]], move: [0.65, -0.03], text: 'Now the other ear.' },
      { fold: 'mountain', from: [0, -0.5], to: [0, -0.3], text: 'Fold the bottom point behind to square off the chin.' },
    ],
    face: { eyes: [[-0.12, -0.06], [0.12, -0.06]], nose: [0, -0.2] },
  },
  {
    id: 'teller',
    name: 'Fortune teller',
    blurb: 'Pick a colour, pick a number.',
    level: 2,
    color: '#d9553a', back: '#f7f0e4', pattern: 'checks',
    paper: { start: 'back' },
    steps: [
      { fold: 'valley', from: [-0.5, 0], to: [0.5, 0], unfold: true, text: 'Fold in half and open it again.' },
      { fold: 'valley', from: [0, -0.5], to: [0, 0.5], unfold: true, text: 'Fold in half the other way and open it.' },
      { fold: 'valley', from: [-0.5, 0.5], to: [0, 0], text: 'Fold a corner to the center.' },
      { fold: 'valley', from: [0.5, 0.5], to: [0, 0], text: 'Next corner to the center.' },
      { fold: 'valley', from: [0.5, -0.5], to: [0, 0], text: 'And the next.' },
      { fold: 'valley', from: [-0.5, -0.5], to: [0, 0], text: 'Last corner.' },
      { turn: true, text: 'Turn it over.' },
      { fold: 'valley', from: [0, 0.5], to: [0, 0], text: 'Fold the corners to the center again.' },
      { fold: 'valley', from: [0.5, 0], to: [0, 0], text: 'Keep going.' },
      { fold: 'valley', from: [0, -0.5], to: [0, 0], text: 'One more.' },
      { fold: 'valley', from: [-0.5, 0], to: [0, 0], text: 'Last one. Slip your fingers under the flaps and it opens.' },
    ],
  },
  {
    id: 'helmet',
    name: 'Samurai helmet',
    blurb: 'Big enough to wear if you start with newspaper.',
    level: 2,
    color: '#8d3b4a', back: '#f5eee3', pattern: 'waves',
    paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [0, a], to: [0, -a], text: 'Fold the top corner down to the bottom corner.' },
      { fold: 'valley', from: [-a, 0], to: [0, -a], text: 'Fold the left corner down to the bottom point.' },
      { fold: 'valley', from: [a, 0], to: [0, -a], text: 'Fold the right corner down to meet it.' },
      { fold: 'valley', from: [0, -a], to: [0, 0], sel: { top: 2, at: [-0.04, -0.63] }, text: 'Fold the left flap\u2019s bottom point up to the top.' },
      { fold: 'valley', from: [0, -a], to: [0, 0], sel: { top: 2, at: [0.04, -0.63] }, text: 'Now the right one.' },
      { fold: 'valley', line: [[-0.015, -0.33], [-0.2, -0.08]], move: [-0.03, -0.04], sel: { top: 2, at: [-0.03, -0.05] }, text: 'Fold the left point out to make a horn.' },
      { fold: 'valley', line: [[0.015, -0.33], [0.2, -0.08]], move: [0.03, -0.04], sel: { top: 2, at: [0.03, -0.05] }, text: 'And the right horn.' },
      { fold: 'valley', from: [0, -a], to: [0, -0.43], sel: { top: 1, at: [0, -0.66] }, text: 'Fold the front layer of the bottom point up.' },
      { fold: 'valley', line: [[-1, -a / 2], [1, -a / 2]], move: [0, -0.5], sel: { top: 2, at: [0, -0.5] }, text: 'Fold it up again along the bottom of the helmet.' },
      { fold: 'mountain', line: [[-1, -a / 2], [1, -a / 2]], move: [0, -0.6], sel: { bottom: 1, at: [0, -0.6] }, text: 'Fold the back point up behind.' },
    ],
  },
  {
    id: 'swan',
    name: 'Swan',
    blurb: 'Long neck, folded wings, floats on a desk.',
    level: 3,
    color: '#fbf8f2', back: '#e9b4aa', pattern: 'plain',
    paper: { rot: 45, start: 'back' },
    steps: [
      { fold: 'valley', from: [-a, 0], to: [a, 0], unfold: true, text: 'Fold in half side to side, then open it.' },
      { fold: 'valley', from: [-a, 0], to: [0, 1 - a], text: 'Fold the lower left edge to the center crease.' },
      { fold: 'valley', from: [a, 0], to: [0, 1 - a], text: 'Fold the lower right edge in too. That shape is a kite.' },
      { turn: true, text: 'Turn it over.' },
      { fold: 'valley', from: [-(r2 - 1), 1 - a], to: [0, -a + Math.hypot(r2 - 1, 1)], text: 'Fold the left edge to the center again, nice and narrow.' },
      { fold: 'valley', from: [r2 - 1, 1 - a], to: [0, -a + Math.hypot(r2 - 1, 1)], text: 'Same on the right.' },
      { fold: 'valley', from: [0, -a], to: [0, a], text: 'Fold the bottom point up to the top point.' },
      { fold: 'valley', from: [0, a], to: [0, 0.39], sel: { region: [[-1, -1], [1.2, -1], [-1, 1.2]] }, text: 'Fold the tip back down. That is the head.' },
      { fold: 'mountain', from: [-0.2, 0], to: [0.2, 0], text: 'Fold in half backward.' },
      { reverse: 'outside', line: [[0, 0.05], [1, 1.05]], move: [0.02, 0.6], sel: { flap: [0.01, 0.4] }, text: 'Outside reverse fold. Open the layers a little and wrap the neck around the outside so it points sideways.' },
      { reverse: 'outside', line: [[0.4, 0.066], [0.5, -0.034]], move: [0.48, 0.066], sel: { flap: [0.47, 0.066] }, text: 'One more outside reverse fold at the top of the neck makes the head.' },
      { pose: { x: 90, y: -90, z: -25 }, text: 'Stand it up. Hello, swan.' },
    ],
  },
  {
    id: 'crane',
    name: 'Crane',
    blurb: 'The classic. Square base, petal folds, reverse folds.',
    level: 3,
    color: '#de8a79', back: '#c8423a', pattern: 'plain', paperSide: 'back', duo: true,
    paper: { start: 'front' },
    steps: [
      { fold: 'valley', from: [-0.5, 0.5], to: [0.5, -0.5], unfold: true, text: 'Light side up. Fold corner to corner, then open it again.' },
      { fold: 'valley', from: [0.5, 0.5], to: [-0.5, -0.5], unfold: true, text: 'Fold the other two corners together and open.' },
      { turn: true, text: 'Turn it over.' },
      { fold: 'valley', from: [0, -0.5], to: [0, 0.5], unfold: true, text: 'Fold in half edge to edge, then open.' },
      { fold: 'valley', from: [-0.5, 0], to: [0.5, 0], unfold: true, text: 'Fold in half the other way and open.' },
      { creases: [[-0.5, 0, 0.5, 0, 'M'], [0, -0.5, 0, 0.5, 'M'], [-0.5, 0.5, 0.5, -0.5, 'V'], [-0.5, -0.5, 0.5, 0.5, 'F']], fix: [0.3, 0.1], move: 'square', text: 'Push the creases together and the paper collapses into a small square. That is the square base.' },
      { rotate: 135, text: 'Turn it so the open corners point down.' },
      { creases: petal(1), fix: [-0.3, -0.1], arrow: [[-0.25, -0.05], [-0.25, 0.85]], move: 'petal', text: 'Petal fold. Lift the bottom corner of the top layer all the way up. The sides fold in under it.' },
      { turn: true, text: 'Turn it over.' },
      { creases: petal(-1), fix: [0.3, 0.1], arrow: [[-0.25, -0.05], [-0.25, 0.85]], move: 'petal', text: 'Petal fold this side too. This long diamond is the bird base.' },
      { fold: 'valley', line: cLineL, move: cSL, sel: { region: wedge.R }, text: 'Fold the lower left edge of the top layer to the middle.' },
      { fold: 'valley', line: cLineR, move: cSR, sel: { region: wedge.T }, text: 'Same on the right. The legs get thin.' },
      { turn: true, text: 'Turn it over.' },
      { fold: 'valley', line: cLineL, move: cSL, sel: { region: wedge.L }, text: 'Thin this side the same way, left first.' },
      { fold: 'valley', line: cLineR, move: cSR, sel: { region: wedge.B }, text: 'And the right.' },
      { reverse: 'inside', line: [cP, [cP[0] - 0.976, cP[1] - 0.216]], move: [-0.27, 0], sel: { region: quad(-1, 1) }, text: 'Inside reverse fold. Push the left leg up between the layers. That is the neck.' },
      { reverse: 'inside', line: [cP, [cP[0] + 0.976, cP[1] - 0.216]], move: [-0.23, 0], sel: { region: quad(1, -1) }, text: 'Do the same with the right leg to make the tail.' },
      { reverse: 'inside', line: [cQ, [cQ[0] - 0.924, cQ[1] + 0.383]], move: cTip, sel: { region: quad(-1, 1) }, text: 'Reverse fold the tip of the neck down. That is the head.' },
      { fold: 'valley', line: [[-1, 0.42], [1, 0.42]], move: [-0.25, 0.8], sel: { region: [[-0.6, -0.6], [0.09, -0.6], [0.09, 0], [0, 0], [0, 0.09], [-0.6, 0.09]] }, angle: 80, text: 'Fold the front wing down.' },
      { fold: 'mountain', line: [[-1, 0.42], [1, 0.42]], move: [-0.25, 0.8], sel: { region: [[0.6, 0.6], [-0.09, 0.6], [-0.09, 0], [0, 0], [0, -0.09], [0.6, -0.09]] }, angle: 80, text: 'Fold the back wing down to match.' },
      { pose: { x: 90, z: -30 }, text: 'Stand it up. Your crane is done.' },
    ],
  },
];

// The two bases are the first part of the crane, folded as their own lessons.
const crane = MODELS.find((m) => m.id === 'crane');
MODELS.push(
  { id: 'squarebase', name: 'Square base', base: true, blurb: 'Half the models in origami start here.', level: 2, color: crane.color, back: crane.back, pattern: 'plain', paperSide: 'back', duo: true, paper: crane.paper,
    steps: [...crane.steps.slice(0, 6), { rotate: 135, text: 'Turn it so the open corners point down. That is a square base.' }] },
  { id: 'birdbase', name: 'Bird base', base: true, blurb: 'Two petal folds on a square base. Cranes and birds start here.', level: 3, color: crane.color, back: crane.back, pattern: 'plain', paperSide: 'back', duo: true, paper: crane.paper,
    steps: crane.steps.slice(0, 10) },
);

// The flapping bird: the crane before its wings come down. Pull the tail and the wings flap.
MODELS.push({ id: 'flappingbird', name: 'Flapping bird', blurb: 'The crane with its wings up. Pull its tail and the wings flap.', level: 3,
  color: '#7fb0d8', back: '#2f6ea5', pattern: 'plain', paperSide: 'back', duo: true, paper: crane.paper,
  steps: [...crane.steps.slice(0, 18), { pose: { x: 90, z: -30 }, text: 'Stand it up. Hold the neck, pull the tail gently, and the wings flap.' }] });

MODELS.push(...MORE, ...TRAD1, ...MULTI);

// From the waterbomb base: the butterfly. Front flaps up, turn over, top point down past the edge.
const wbSteps = MODELS.find((m) => m.id === 'waterbomb').steps;
const wbUp = [
  { rotate: 180, text: 'Turn it so the point is at the top.' },
  { fold: 'valley', from: [-0.5, 0], to: [0, 0.5], sel: { top: 2, at: [-0.3, 0.06] }, text: 'Fold the bottom corner of the front left flap up to the top point.' },
  { fold: 'valley', from: [0.5, 0], to: [0, 0.5], sel: { top: 2, at: [0.3, 0.06] }, text: 'And the front right flap. The front is a diamond now.' },
];
MODELS.push(
  { id: 'wbbutterfly', name: 'Waterbomb butterfly', blurb: 'A classic from the waterbomb base. Wide wings and a pointed body.', level: 3,
    color: '#e86b4f', back: '#f7e4d6', pattern: 'plain', paper: { start: 'front' },
    steps: [...wbSteps, ...wbUp,
      { turn: true, text: 'Turn it over.' },
      { fold: 'valley', from: [0, 0.5], to: [0, -0.16], text: 'Fold the top point down so it sticks out past the bottom edge. The wings spread.' },
      { fold: 'valley', from: [0, -0.16], to: [0, 0.06], sel: { flap: [0.02, -0.12] }, text: 'Fold the tip back up over the edge. That locks the body.' },
    ] },
  { id: 'balloonbase', name: 'Balloon base', base: true, blurb: 'The waterbomb base with all four flaps folded up. A diamond with pockets.', level: 2,
    color: '#d9435e', back: '#f8e6e6', pattern: 'plain', paper: { start: 'front' },
    steps: [...wbSteps, ...wbUp, { turn: true, text: 'Turn it over.' },
      { fold: 'valley', from: [-0.5, 0], to: [0, 0.5], sel: { top: 2, at: [-0.3, 0.06] }, text: 'Fold this front left flap up to the top too.' },
      { fold: 'valley', from: [0.5, 0], to: [0, 0.5], sel: { top: 2, at: [0.3, 0.06] }, text: 'And the right one. That is the balloon base.' },
    ] },
);

export function getModel(id) { return MODELS.find((m) => m.id === id); }

// Lessons: one new move at a time, from a first fold to the crane.
export const LESSONS = [
  { id: 'fox', title: 'Valley folds', learn: 'Fold the paper toward you. Every model starts here.' },
  { id: 'dog', title: 'Fold to a line', learn: 'Line a corner up with a crease before you press.' },
  { id: 'cup', title: 'One layer at a time', learn: 'Fold just the flap on top and leave the rest.' },
  { id: 'dart', title: 'Crease first', learn: 'Fold, open, and use the crease as a guide.' },
  { id: 'teller', title: 'Turn it over', learn: 'Flip the paper and keep folding the other side.' },
  { id: 'helmet', title: 'Flaps and points', learn: 'Fold points up, out and back to shape a model.' },
  { id: 'swan', title: 'Outside reverse fold', learn: 'Wrap a point around the outside to change its direction.' },
  { id: 'squarebase', title: 'The square base', learn: 'Make the creases, then collapse them all at once.' },
  { id: 'birdbase', title: 'Petal folds', learn: 'Lift a flap while its sides fold in under it.' },
  { id: 'crane', title: 'Inside reverse folds', learn: 'Push points up between the layers. Then it is a crane.' },
];

// What kind of move a step is, for the "new move" note.
export const MOVES = {
  valley: ['Valley fold', 'The paper folds toward you and makes a V.'],
  mountain: ['Mountain fold', 'The paper folds away from you, behind.'],
  crease: ['Crease', 'Fold, press it flat, then open it again. The line guides a later fold.'],
  layer: ['Top layer only', 'Fold just the flap on top. The layers under it stay put.'],
  turn: ['Turn over', 'Flip the paper over like a pancake.'],
  part: ['Part fold', 'Fold only part of the way, to give the model shape.'],
  square: ['Collapse', 'All the creases fold at once and the paper drops into shape.'],
  petal: ['Petal fold', 'A flap lifts up while both its sides fold in underneath.'],
  reverse: ['Inside reverse fold', 'The point turns inside out and slides up between the layers.'],
  join: ['Put pieces together', 'Some models use more than one sheet. Fold each piece, then slide one onto the other.'],
  outside: ['Outside reverse fold', 'The layers open and wrap around the point from the outside.'],
};

export function moveOf(step) {
  if (step.place != null) return 'join';
  if (step.reverse) return step.reverse === 'outside' ? 'outside' : 'reverse';
  if (step.creases) return step.move === 'petal' ? 'petal' : 'square';
  if (step.turn) return 'turn';
  if (!step.fold) return null;
  if (step.unfold) return 'crease';
  if ((step.angle ?? 180) < 180) return 'part';
  if (step.sel && (step.sel.top != null || step.sel.bottom != null)) return 'layer';
  return step.fold === 'mountain' ? 'mountain' : 'valley';
}
