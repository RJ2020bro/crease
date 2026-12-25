// Plays every model to the end in a headless phone browser and fails on any page error.
// Run: npx http-server or python3 -m http.server 8123, then `npm test`.
import { createRequire } from 'module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const url = process.env.URL || 'http://localhost:8123/play.html';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(url);
await p.waitForTimeout(2500);
const ids = await p.evaluate(() => __crease.MODELS.map((m) => m.id));
let bad = 0;
for (const id of ids) {
  await p.evaluate((id) => __crease.go('#/fold/' + id), id);
  await p.waitForTimeout(500);
  const n = await p.evaluate(() => __crease.player.n);
  for (let i = 0; i < n; i++) {
    await p.evaluate(() => { const pl = __crease.player; pl.anim = null; pl.play(); });
    await p.waitForFunction((k) => __crease.player.i > k, i, { timeout: 8000 }).catch(() => {});
  }
  const end = await p.evaluate(() => __crease.player.i);
  const ok = end === n;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} ${end}/${n}`);
}
// studio: one fold by drag
await p.evaluate(() => __crease.go('#/make'));
await p.waitForTimeout(1200);
const pts = await p.evaluate(() => { const s = __crease.studio, v = __crease.view, z = s.topZ(), V = v.camera.position.constructor; return [v.toScreen(new V(-0.5, -0.5, z)), v.toScreen(new V(0.5, 0.5, z))]; });
await p.mouse.move(pts[0].x, pts[0].y); await p.mouse.down();
for (let k = 1; k <= 10; k++) await p.mouse.move(pts[0].x + (pts[1].x - pts[0].x) * k / 10, pts[0].y + (pts[1].y - pts[0].y) * k / 10);
await p.mouse.up(); await p.waitForFunction(() => !__crease.studio.anim, null, { timeout: 8000 }).catch(() => {});
const folds = await p.evaluate(() => __crease.studio.def.steps.length);
console.log(`${folds === 1 ? 'ok  ' : 'FAIL'} studio drag fold`);
if (folds !== 1) bad++;
if (errs.length) { console.log('page errors:\n' + errs.join('\n')); bad++; }
await b.close();
process.exit(bad ? 1 : 0);
