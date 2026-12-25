// Turn a picture of a diagram, or written steps, into folds, using Claude with the person's own key.
// Claude folds one step at a time and sees the paper after every fold, so every step it keeps is a real fold.
import Anthropic from '@anthropic-ai/sdk';
import { Sheet, applyStep } from './paper.js';

const MODEL = 'claude-opus-5-6';
const MAX_TURNS = 45;

const SYSTEM = `You turn origami instructions into folds on a virtual sheet of paper.

The sheet lies flat on a table, seen from above. x points right, y points up (toward the top of the paper). A square sheet is 1 unit wide and centred on (0,0), so its corners start at (+-0.5, +-0.5). Every fold you make changes the shape, and after each fold you get the new outline and a picture of it with numbered points P1, P2, ... at corners and edge midpoints. Always use the newest labels: they change after every fold.

Tools:
- setup: call once first. Pick the sheet (square, diamond = square turned 45 degrees, or a4 for planes) and which side faces up.
- fold: brings point "from" onto point "to". The crease is halfway between them. kind "valley" folds the moving part up toward the viewer, on top. kind "mountain" folds it down behind. layers "all" folds every layer on that side of the crease; layers "top" folds only the top flap under the "from" point. unfold: true makes a crease and opens it again.
- fold_through: folds along the line through points a and b; the side holding point "move" moves.
- turn_over: flips the paper left to right.
- rotate: turns the paper in place by some degrees.
- finish: call when done.
Points can be labels like "P4" or coordinates like "0.12,-0.3".

The sheet can only do flat folds of the kinds above. Squash folds, petal folds, sinks, reverse folds and 3D shaping cannot be done exactly. When a step needs one, use the closest flat fold that gives the same outline, or skip it, and say so in finish. Never invent steps that are not in the instructions. Write each step's text as a short, plain instruction a child could follow, like "Fold the top corner down to the bottom corner."`;

const pt = { type: 'string', description: 'A point label like "P3", or "x,y" coordinates.' };
const textField = { type: 'string', description: 'Short instruction shown to the person for this step.' };

const TOOLS = [
  {
    name: 'setup', description: 'Choose the paper. Call once, before any fold.', strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['sheet', 'colour_side_up', 'colour'],
      properties: { sheet: { type: 'string', enum: ['square', 'diamond', 'a4'] }, colour_side_up: { type: 'boolean' }, colour: { type: 'string', description: 'Paper colour as #rrggbb.' } } },
  },
  {
    name: 'fold', description: 'Fold one point onto another.', strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['from', 'to', 'kind', 'layers', 'unfold', 'text'],
      properties: { from: pt, to: pt, kind: { type: 'string', enum: ['valley', 'mountain'] }, layers: { type: 'string', enum: ['all', 'top'] }, unfold: { type: 'boolean' }, text: textField } },
  },
  {
    name: 'fold_through', description: 'Fold along the line through two points.', strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['a', 'b', 'move', 'kind', 'layers', 'unfold', 'text'],
      properties: { a: pt, b: pt, move: pt, kind: { type: 'string', enum: ['valley', 'mountain'] }, layers: { type: 'string', enum: ['all', 'top'] }, unfold: { type: 'boolean' }, text: textField } },
  },
  { name: 'turn_over', description: 'Flip the paper over, left to right.', strict: true, input_schema: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: textField } } },
  { name: 'rotate', description: 'Turn the paper in place.', strict: true, input_schema: { type: 'object', additionalProperties: false, required: ['degrees', 'text'], properties: { degrees: { type: 'number' }, text: textField } } },
  {
    name: 'finish', description: 'Call when every step is done.', strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['name', 'notes'], properties: { name: { type: 'string', description: 'What the model is called.' }, notes: { type: 'string', description: 'Plain note on anything that could not be folded exactly. Empty if none.' } } },
  },
];

// Labelled snapshot of the sheet for Claude: outline, layers and point names.
export function describe(sheet) {
  const pts = sheet.snapPoints().sort((a, b) => b.p[1] - a.p[1] || a.p[0] - b.p[0]);
  const labels = pts.map((s, i) => ({ name: 'P' + (i + 1), p: s.p, kind: s.kind }));
  const b = sheet.bounds();
  const lines = labels.map((l) => `${l.name} (${l.p[0].toFixed(3)}, ${l.p[1].toFixed(3)}) ${l.kind}`);
  const text = `Paper now spans x ${b.x0.toFixed(3)} to ${b.x1.toFixed(3)}, y ${b.y0.toFixed(3)} to ${b.y1.toFixed(3)}. ${sheet.faces.length} face pieces. Points:\n${lines.join('\n')}`;
  return { text, labels, image: snapshot(sheet, labels) };
}

function snapshot(sheet, labels) {
  const N = 640;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, N, N);
  const b = sheet.bounds();
  const span = Math.max(b.x1 - b.x0, b.y1 - b.y0, 0.2) * 1.25;
  const sx = (x) => N / 2 + ((x - b.cx) / span) * N;
  const sy = (y) => N / 2 - ((y - b.cy) / span) * N;
  for (const f of sheet.faces) {
    const wp = sheet.wpoly(f);
    g.beginPath();
    wp.forEach((p, i) => (i ? g.lineTo(sx(p[0]), sy(p[1])) : g.moveTo(sx(p[0]), sy(p[1]))));
    g.closePath();
    g.fillStyle = sheet.faceUp(f) ? 'rgba(220,90,60,0.55)' : 'rgba(235,225,205,0.8)';
    g.fill();
    g.strokeStyle = '#222'; g.lineWidth = 1.5; g.stroke();
  }
  g.font = 'bold 15px sans-serif';
  for (const l of labels) {
    const x = sx(l.p[0]), y = sy(l.p[1]);
    g.fillStyle = '#1a4fd6'; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#000'; g.fillText(l.name, x + 5, y - 5);
  }
  return c.toDataURL('image/png').split(',')[1];
}

function resolve(ref, labels) {
  if (typeof ref !== 'string') throw new Error('point must be a string');
  const m = ref.trim().match(/^P(\d+)$/i);
  if (m) {
    const l = labels[Number(m[1]) - 1];
    if (!l) throw new Error(`there is no point ${ref}`);
    return l.p;
  }
  const xy = ref.split(',').map(Number);
  if (xy.length === 2 && xy.every(isFinite)) return xy;
  throw new Error(`could not read point "${ref}"`);
}

export async function shrinkImage(file, max = 1400) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.88).split(',')[1];
  } finally { URL.revokeObjectURL(url); }
}

// source: { images: [base64 jpeg], text }. onStep(def) after every accepted fold. Returns { def, notes }.
export async function convert({ apiKey, source, onStep, signal }) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const def = { id: 'ai' + Date.now(), name: 'New fold', color: '#d9553a', back: '#f6f1e7', pattern: 'plain', paper: { w: 1, h: 1, rot: 0, start: 'front' }, steps: [], custom: true };
  let sheet = new Sheet(def.paper);
  let state = describe(sheet);
  const content = [];
  for (const im of source.images || []) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: im } });
  content.push({ type: 'text', text: `Here are the instructions to fold${source.images?.length ? ' (the picture above)' : ''}:\n${source.text || '(see picture)'}\n\nStart with setup, then fold step by step.` });
  const messages = [{ role: 'user', content }];
  let notes = '';
  let setupDone = false;

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    if (signal?.aborted) throw new Error('Stopped.');
    const res = await client.beta.messages.create({
      model: MODEL, max_tokens: 16000, system: SYSTEM, tools: TOOLS, messages,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'medium' },
    }, { signal });
    messages.push({ role: 'assistant', content: res.content });
    if (res.stop_reason === 'refusal') throw new Error('Claude would not read these instructions.');
    if (res.stop_reason !== 'tool_use') break;
    const results = [];
    let finished = false;
    for (const block of res.content) {
      if (block.type !== 'tool_use') continue;
      const inp = block.input || {};
      let out;
      try {
        if (block.name === 'setup') {
          const look = /^#[0-9a-f]{6}$/i.test(inp.colour) ? inp.colour : '#d9553a';
          def.color = look;
          def.paper = inp.sheet === 'a4' ? { w: 0.70711, h: 1, rot: 0 } : { w: 1, h: 1, rot: inp.sheet === 'diamond' ? 45 : 0 };
          def.paper.start = inp.colour_side_up ? 'front' : 'back';
          def.steps = [];
          sheet = new Sheet(def.paper);
          setupDone = true;
        } else if (block.name === 'finish') {
          def.name = String(inp.name || def.name).slice(0, 40);
          notes = String(inp.notes || '');
          finished = true;
        } else {
          if (!setupDone) throw new Error('call setup first');
          let step;
          if (block.name === 'fold') {
            step = { fold: inp.kind, from: resolve(inp.from, state.labels), to: resolve(inp.to, state.labels), text: String(inp.text || '') };
          } else if (block.name === 'fold_through') {
            step = { fold: inp.kind, line: [resolve(inp.a, state.labels), resolve(inp.b, state.labels)], move: resolve(inp.move, state.labels), text: String(inp.text || '') };
          } else if (block.name === 'turn_over') step = { turn: true, text: String(inp.text || 'Turn it over.') };
          else if (block.name === 'rotate') {
            if (typeof inp.degrees !== 'number' || !isFinite(inp.degrees)) throw new Error('degrees must be a number');
            step = { rotate: inp.degrees, text: String(inp.text || '') };
          } else throw new Error('unknown tool');
          if (step.fold) {
            if (step.fold !== 'valley' && step.fold !== 'mountain') throw new Error('kind must be valley or mountain');
            if (inp.layers === 'top') step.sel = { top: 1, at: step.from || step.move };
            if (inp.unfold === true) step.unfold = true;
          }
          const m = applyStep(sheet, step);
          sheet = m.post;
          def.steps.push(step);
          onStep && onStep(def);
        }
        state = describe(sheet);
        out = [{ type: 'text', text: finished ? 'Done.' : `OK. ${state.text}` }, ...(finished ? [] : [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: state.image } }])];
        results.push({ type: 'tool_result', tool_use_id: block.id, content: out });
      } catch (e) {
        results.push({ type: 'tool_result', tool_use_id: block.id, is_error: true, content: `That did not work: ${e.message}. ${state.text}` });
      }
    }
    messages.push({ role: 'user', content: results });
    if (finished) break;
  }
  if (!def.steps.length) throw new Error('No folds came out of that. Try a clearer picture or write the steps out.');
  return { def, notes };
}

export function explainError(e) {
  if (e instanceof Anthropic.AuthenticationError) return 'That API key did not work. Check it and try again.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'That key is not allowed to use this model.';
  if (e instanceof Anthropic.RateLimitError) return 'Too many requests right now. Wait a minute and try again.';
  if (e instanceof Anthropic.APIConnectionError) return 'Could not reach the API. Check your connection.';
  if (e instanceof Anthropic.APIError) return `The API returned an error (${e.status}).`;
  return e.message || String(e);
}
