import { View } from './view.js';
import { Player } from './player.js';
import { Studio } from './studio.js';
import { MODELS, getModel, LESSONS, MOVES, moveOf } from './models.js';
import { store, encodeModel, decodeModel, validate } from './store.js';
import { build, paperSize } from './paper.js';
import { unlock, soundOn, setSound, sfx, music } from './sound.js';
import { PAPERS, getPaper, withPaper, daily, dayKey } from './papers.js';
import { woodCanvas } from './look.js';

const $ = (id) => document.getElementById(id);
const LEVEL = ['', 'Easy', 'Medium', 'Tricky'];
const SWATCHES = ['#d9553a', '#e0773a', '#e8b443', '#7fa36d', '#2f8f83', '#3f6fb5', '#6b5aa8', '#c4587d', '#454b57', '#f2ede4'];
const PATTERNS = ['plain', 'stripes', 'dots', 'checks', 'waves'];
const embed = new URLSearchParams(location.search).has('embed');
if (embed) document.body.classList.add('embed');

const view = new View($('gl'));
// the same wooden table behind the menus
try { document.documentElement.style.setProperty('--wood', `url(${woodCanvas(512).toDataURL('image/jpeg', 0.82)})`); } catch {}
let screen = null;
let current = null; // model being folded

// ---------- small ui helpers ----------
let toastT;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2400);
}

function sheetModal(html, onMount) {
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(scrim);
  requestAnimationFrame(() => scrim.classList.add('show'));
  const close = () => { scrim.classList.remove('show'); setTimeout(() => scrim.remove(), 220); removeEventListener('hashchange', close); };
  addEventListener('hashchange', close);
  scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) close(); });
  onMount && onMount(scrim.querySelector('.sheet'), close);
  return close;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const outColor = (m) => (m.paperSide === 'back' || m.color === '#fbf8f2' ? m.back : m.color);
const starStr = (n) => '\u2605'.repeat(n) + '\u2606'.repeat(3 - n);
function tint(hex, k = 0.82) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const m = (c) => Math.round(c + (246 - c) * k);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

const SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function paintSound() { $('soundBtn').innerHTML = soundOn() ? SOUND_ON : SOUND_OFF; }
$('soundBtn').onclick = () => { setSound(!soundOn()); paintSound(); if (soundOn()) { unlock(); sfx.crease(); } };
paintSound();
addEventListener('pointerdown', unlock, { once: true });
function paintMusic() { $('musicBtn').textContent = 'Music: ' + (music.on() ? 'on' : 'off'); }
$('musicBtn').onclick = () => { music.set(!music.on()); paintMusic(); };
paintMusic();

// ---------- thumbnails ----------
const THUMB_V = 'crease-thumbs-13';
let thumbs = {};
try { thumbs = JSON.parse(localStorage.getItem(THUMB_V)) || {}; } catch {}
function makeThumbs() {
  let made = false;
  for (const m of MODELS) {
    if (thumbs[m.id]) continue;
    const { states, motions } = build(m);
    const s = states[states.length - 1];
    view.setSheetSize(...paperSize(m.paper));
    view.setPaper(m);
    const player = { motions, n: motions.length };
    const P = Player.prototype.poseMatrix.call(player, motions.length, 1);
    view.draw(s.faces, new Map(s.faces.map((f) => [f.id, f.W])), { pose: P });
    if (m.face) view.addFace(m.face), view.decals.children.forEach((d) => d.scale.setScalar(1));
    thumbs[m.id] = view.thumbnail(300);
    view.clearDecals();
    made = true;
  }
  if (made) {
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('crease-thumbs-') && k !== THUMB_V) localStorage.removeItem(k); } } catch {}
    try { localStorage.setItem(THUMB_V, JSON.stringify(thumbs)); } catch {}
  }
}

// ---------- stars, daily fold and shelf ----------
const GO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const playable = () => MODELS.filter((m) => !m.base);
function yesterdayKey() { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); }

function renderExtras() {
  $('starTotal').textContent = store.totalStars();
  const d = daily(playable());
  const st = store.streak();
  const doneToday = st.last === d.key;
  const live = st.last === d.key || st.last === yesterdayKey();
  const el = $('daily');
  el.classList.toggle('done', doneToday);
  el.style.setProperty('--tint', tint(d.paper.a, 0.55));
  el.innerHTML = `<span class="dp">${thumbs[d.model.id] ? `<img src="${thumbs[d.model.id]}" alt="">` : ''}</span>
    <span class="dt"><small>Today\u2019s fold</small><b>${esc(d.model.name)} in ${esc(d.paper.name)}</b>
    <span>${doneToday ? `Done for today. ${st.count}-day streak.` : live && st.count ? `Keep your ${st.count}-day streak going.` : 'Fold it today to start a streak.'}</span></span>
    <span class="go">${doneToday ? TICK : GO}</span>`;
  el.onclick = () => { store.setPaper(d.model.id, d.paper.id); go('#/fold/' + d.model.id); };
  const shelf = store.shelf();
  $('shelfSec').classList.toggle('hide', !shelf.length);
  $('shelfCount').textContent = shelf.length ? `${shelf.length} folded` : '';
  $('shelf').innerHTML = shelf.map((x) => `<button class="shelf-item" data-id="${esc(x.id)}"><img src="${x.img}" alt=""><b>${esc(x.name)}</b><span class="ss" aria-label="${x.stars} of 3 stars">${starStr(x.stars || 0)}</span></button>`).join('');
  $('shelf').querySelectorAll('.shelf-item').forEach((b) => (b.onclick = () => getModel(b.dataset.id) && go('#/fold/' + b.dataset.id)));
}

function paperUnlocked(p, total = store.totalStars()) { return total >= p.stars; }

function openPapers() {
  if (!current || current.custom) { toast('Your own folds keep the paper you picked'); return; }
  const total = store.totalStars();
  const d = daily(playable());
  const sel = current.paperId || 'own';
  const sw = (p) => { const m = p.id === 'own' ? getModel(current.id) : null; const a = m ? outColor(m) : p.a; const b = m ? (outColor(m) === m.color ? m.back : m.color) : p.b; return `background:linear-gradient(135deg, ${a} 50%, ${b} 50%)`; };
  sheetModal(`<h2>Pick your paper</h2>
    <p>Earn stars by folding without help to unlock more. ${total} star${total === 1 ? '' : 's'} so far.${player.i > 0 ? ' Changing paper starts this model again.' : ''}</p>
    <div class="papers">${PAPERS.map((p) => {
      const free = p.id === d.paper.id;
      const ok = paperUnlocked(p, total) || free;
      return `<button class="pp ${p.id === sel ? 'on' : ''} ${ok ? '' : 'locked'}" data-p="${p.id}" ${ok ? '' : 'aria-disabled="true"'}>
        ${free && !paperUnlocked(p, total) ? '<span class="free">Today</span>' : ''}<span class="sw" style="${sw(p)}"></span>${esc(p.name)}
        ${ok ? '' : `<small>${LOCK} ${p.stars} ${STAR}</small>`}</button>`;
    }).join('')}</div>`, (el, close) => {
    el.querySelectorAll('.pp').forEach((b) => (b.onclick = () => {
      if (b.classList.contains('locked')) { const p = getPaper(b.dataset.p); toast(`${p.stars - total} more star${p.stars - total === 1 ? '' : 's'} to unlock ${p.name}`); return; }
      sfx.tap();
      store.setPaper(current.id, b.dataset.p);
      close();
      startFold(getModel(current.id));
    }));
  });
}
$('foldPaperBtn').onclick = () => openPapers();

// paper confetti, drawn on a 2D canvas for a second and a half
function confetti(colors) {
  const c = $('confetti');
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const N = matchMedia('(pointer: coarse)').matches ? 46 : 80;
  const ps = Array.from({ length: N }, () => ({
    x: innerWidth * (0.2 + Math.random() * 0.6), y: innerHeight * 0.32,
    vx: (Math.random() - 0.5) * 520, vy: -260 - Math.random() * 420,
    s: 6 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, f: Math.random() * 6,
    col: colors[Math.floor(Math.random() * colors.length)],
  }));
  let last = performance.now(), life = 0;
  const step = (t) => {
    const dt = Math.min(0.033, (t - last) / 1000); last = t; life += dt;
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) {
      p.vy += 900 * dt; p.vx *= 0.985; p.vy *= 0.985;
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.f += dt * 9;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.f));
      g.globalAlpha = Math.max(0, 1 - Math.max(0, life - 1.1) / 0.5);
      g.fillStyle = p.col; g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.7);
      g.restore();
    }
    if (life < 1.6) requestAnimationFrame(step); else g.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(step);
}

// ---------- home ----------
let modelFilter = 'all';
function renderHome() {
  const done = store.done();
  const stars = store.stars();
  renderExtras();
  $('heroArt').innerHTML = ['dart', 'fox', 'cup'].map((id, k) => thumbs[id] ? `<img src="${thumbs[id]}" alt="" style="--k:${k}">` : '').join('');
  const all = MODELS.filter((m) => !m.base);
  const FILTERS = [['all', 'All'], ['new', 'New'], ['1', 'Easy'], ['2', 'Medium'], ['3', 'Tricky'], ['base', 'Bases']];
  const grid = MODELS.filter((m) => modelFilter === 'all' ? !m.base : modelFilter === 'base' ? m.base : modelFilter === 'new' ? !m.base && !done.has(m.id) : !m.base && String(m.level) === modelFilter)
    .sort((x, y) => (modelFilter === 'all' ? x.level - y.level : 0));
  $('chips').innerHTML = FILTERS.map(([k, t]) => `<button class="chip ${k === modelFilter ? 'on' : ''}" data-k="${k}" role="tab" aria-selected="${k === modelFilter}">${t}</button>`).join('');
  $('chips').querySelectorAll('.chip').forEach((c) => (c.onclick = () => { modelFilter = c.dataset.k; renderHome(); }));
  $('doneCount').textContent = done.size ? `${[...done].filter((id) => all.some((m) => m.id === id)).length} of ${all.length} folded` : `${all.length} to fold`;
  // lesson path
  const nextLesson = LESSONS.findIndex((l) => !done.has(l.id));
  $('lessonCount').textContent = nextLesson < 0 ? 'All done' : `${LESSONS.filter((l) => done.has(l.id)).length} of ${LESSONS.length}`;
  $('lessons').innerHTML = LESSONS.map((l, k) => {
    const m = getModel(l.id);
    const state = done.has(l.id) ? 'done' : k === nextLesson ? 'now' : '';
    return `<button class="lesson ${state}" data-id="${l.id}">
      <span class="num">${state === 'done' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : k + 1}</span>
      <span class="lt"><b>${esc(l.title)}</b><small>${esc(l.learn)}</small><em>${esc(m.name)}${stars[l.id] ? `<span class="mini-stars" aria-label="${stars[l.id]} of 3 stars">${starStr(stars[l.id])}</span>` : ''}</em></span>
      <span class="lp" style="--tint:${tint(outColor(m))}">${thumbs[m.id] ? `<img src="${thumbs[m.id]}" alt="" loading="lazy">` : ''}</span>
    </button>`;
  }).join('');
  $('lessons').querySelectorAll('.lesson').forEach((c) => (c.onclick = () => go('#/fold/' + c.dataset.id)));
  $('grid').innerHTML = (grid.length ? "" : `<p class="empty">Every model here is folded. Nice.</p>`) + grid.map((m) => `
    <button class="card" data-id="${m.id}" style="--tint:${tint(outColor(m))}">
      <div class="pic">${thumbs[m.id] ? `<img src="${thumbs[m.id]}" alt="" loading="lazy">` : ''}</div>
      ${done.has(m.id) ? '<span class="badge">Folded</span>' : ''}
      <div class="txt"><h3>${esc(m.name)}</h3>
      <div class="meta"><span class="dots">${[1, 2, 3].map((k) => `<i class="${k <= m.level ? 'on' : ''}"></i>`).join('')}</span>${m.steps.filter((s) => !s.pose).length} folds${stars[m.id] ? `<span class="mini-stars" aria-label="${stars[m.id]} of 3 stars">${starStr(stars[m.id])}</span>` : ''}</div></div>
    </button>`).join('');
  $('grid').querySelectorAll('.card').forEach((c) => (c.onclick = () => go('#/fold/' + c.dataset.id)));
  const mine = store.mine();
  $('mine').innerHTML = mine.map((m) => `
    <div class="mine-row" data-id="${esc(m.id)}"><span class="sw" style="background:${m.color}"></span><b>${esc(m.name)}</b>
    <button data-a="play">Fold</button><button data-a="edit">Edit</button><button data-a="del" aria-label="Delete">&times;</button></div>`).join('');
  $('mine').querySelectorAll('.mine-row').forEach((row) => {
    const id = row.dataset.id;
    row.querySelectorAll('button').forEach((b) => (b.onclick = () => {
      if (b.dataset.a === 'play') go('#/mine/' + encodeURIComponent(id));
      else if (b.dataset.a === 'edit') go('#/make/' + encodeURIComponent(id));
      else { store.removeMine(id); renderHome(); toast('Deleted'); }
    }));
  });
}

$('startBtn').onclick = () => {
  const done = store.done();
  const next = LESSONS.find((l) => !done.has(l.id)) || LESSONS[0];
  go('#/fold/' + next.id);
};
$('makeBtn').onclick = $('makeBtn2').onclick = () => go('#/make');
$('importBtn').onclick = () => openImport();

// ---------- fold screen ----------
const player = new Player(view, {
  onStep(i, n, step, m) {
    $('stepBox').classList.remove('hide');
    $('doneBox').classList.add('hide');
    $('stepNum').textContent = `Step ${i + 1} of ${n}`;
    $('prog').innerHTML = Array.from({ length: n }, (_, k) => `<i class="${k < i ? 'on' : ''}"></i>`).join('');
    $('say').textContent = step.text || (m.kind === 'turn' ? 'Turn it over.' : 'Fold along the dashed line.');
    // name a move the first time it shows up in this model
    const mv = moveOf(step);
    const first = mv && current && !current.custom && current.steps.findIndex((x) => moveOf(x) === mv) === i;
    const showMove = first && (mv !== 'valley' || i === 0);
    $('moveTag').classList.toggle('hide', !showMove);
    if (showMove) { $('moveName').textContent = MOVES[mv][0]; $('moveWhat').textContent = MOVES[mv][1]; }
    const drag = m.kind === 'fold' || m.kind === 'turn' || m.kind === 'place';
    $('hint').classList.toggle('hide', !drag || i > 2);
    $('hintText').textContent = m.kind === 'place' ? 'Drag the piece along the arrow onto the other one.' : m.kind === 'turn' ? 'Swipe sideways to turn the paper over.' : step.fold === 'mountain' ? 'Drag along the arrow. This one folds behind.' : 'Drag the paper along the arrow.';
    $('autoBtn').textContent = drag ? 'Fold it for me' : 'Next';
    $('prevBtn').disabled = i === 0;
    fitPanel();
  },
  onDone(info = {}) {
    document.body.classList.remove('replaying'); fitPanel(true);
    $('stepBox').classList.add('hide');
    $('doneBox').classList.remove('hide');
    const m = current;
    if (info.replay) { endRecording(); setTimeout(() => confetti([m.color, m.back, '#e8a73a', '#ffffff']), 120); fitPanel(); return; }
    $('recBtn').classList.toggle('hide', !canRecord());
    if (!m.custom) store.markDone(m.id);
    celebrate(m);
    $('doneTitle').textContent = `Your ${m.name.toLowerCase()} is folded.`;
    $('doneSub').textContent = m.custom ? 'Nice work. Drag to look around it.' : m.blurb;
    const li = LESSONS.findIndex((x) => x.id === m.id);
    const grid = MODELS.filter((x) => !x.base);
    const idx = grid.findIndex((x) => x.id === m.id);
    const next = li >= 0 && li < LESSONS.length - 1 ? getModel(LESSONS[li + 1].id) : idx >= 0 ? grid[(idx + 1) % grid.length] : null;
    $('nextBtn').textContent = next && !m.custom ? `Next: ${next.name}` : 'All models';
    $('nextBtn').onclick = () => (next && !m.custom ? go('#/fold/' + next.id) : go('#/'));
    fitPanel();
  },
});

function celebrate(m) {
  const starsEl = $('stars'), note = $('doneNote');
  starsEl.classList.remove('show'); starsEl.querySelectorAll('svg').forEach((x) => x.classList.remove('on'));
  note.classList.add('hide');
  starsEl.classList.toggle('hide', !!m.custom);
  const colors = [m.color, m.back, '#e8a73a', '#ffffff'].filter((c, i, a) => a.indexOf(c) === i);
  setTimeout(() => confetti(colors), 120);
  if (m.custom) return;
  const foldable = player.motions.filter((x) => x.kind === 'fold' || x.kind === 'turn' || x.kind === 'place').length;
  const got = assists === 0 ? 3 : assists <= Math.ceil(foldable / 4) ? 2 : 1;
  const before = store.totalStars();
  store.setStars(m.id, got);
  const after = store.totalStars();
  const unlocked = PAPERS.filter((p) => p.stars > before && p.stars <= after);
  // daily fold
  const d = daily(playable());
  let streakMsg = '';
  if (m.id === d.model.id && m.paperId === d.paper.id) {
    const was = store.streak().last === d.key;
    const st = store.markDaily(d.key, yesterdayKey());
    if (!was) streakMsg = st.count > 1 ? `Today\u2019s fold done. ${st.count}-day streak.` : 'Today\u2019s fold done. Streak started.';
  }
  requestAnimationFrame(() => starsEl.classList.add('show'));
  starsEl.querySelectorAll('svg').forEach((x, i) => {
    if (i < got) setTimeout(() => { x.classList.add('on'); sfx.star(i); }, 450 + i * 260);
  });
  const msg = unlocked.length
    ? `<span class="sw" style="background:${unlocked[0].a}"></span>New paper: ${esc(unlocked[0].name)}. Tap the paper button to use it.`
    : streakMsg ? esc(streakMsg)
    : got < 3 ? 'Fold every step yourself, without \u201cFold it for me\u201d, for three stars.' : '';
  if (msg) setTimeout(() => { note.innerHTML = msg; note.classList.remove('hide'); fitPanel(true); }, 450 + got * 260);
  // put a picture of this one on the shelf, in the paper it was folded in
  setTimeout(() => {
    if (screen !== 'fold' || current !== m || player.i < player.n) return;
    try {
      view.controls.autoRotate = false;
      const img = view.thumbnail(200);
      store.addShelf({ id: m.id, name: m.name, img, paper: m.paperId || 'own', stars: store.stars()[m.id] || got });
      view.controls.autoRotate = true;
    } catch {}
  }, 350);
}

$('autoBtn').onclick = () => {
  unlock();
  const m = player.motions[player.i];
  if (m && (m.kind === 'fold' || m.kind === 'turn' || m.kind === 'place') && !player.anim && !player.drag) assists += 1;
  player.play();
};
$('prevBtn').onclick = () => player.back();
$('againBtn').onclick = () => { player.load(current); };
// ---------- replay: watch the whole fold again, and optionally save it as a video to share ----------
let rec = null;
const canRecord = () => typeof MediaRecorder !== 'undefined' && !!view.renderer.domElement.captureStream;
function startReplay(record) {
  if (!current) return;
  unlock(); document.body.classList.add('replaying'); fitPanel();
  $('doneBox').classList.add('hide'); $('stepBox').classList.add('hide');
  if (record && canRecord()) {
    try {
      const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const mr = new MediaRecorder(view.renderer.domElement.captureStream(60), type ? { mimeType: type, videoBitsPerSecond: 8e6 } : undefined);
      const chunks = []; mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        const blob = new Blob(chunks, { type: mr.mimeType || 'video/webm' }), ext = /mp4/.test(blob.type) ? 'mp4' : 'webm';
        const name = `crease-${(current.name || 'fold').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${ext}`, file = new File([blob], name, { type: blob.type });
        if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
        toast('Replay video saved');
      };
      mr.start(); rec = mr;
    } catch { rec = null; }
  }
  player.replay();
}
function endRecording() { if (!rec) return; const mr = rec; rec = null; setTimeout(() => { try { mr.stop(); } catch {} }, 1600); }
$('replayBtn').onclick = () => startReplay(false);
$('recBtn').onclick = () => startReplay(true);
$('backBtn').onclick = () => go(current?.custom && current.id !== 'shared' ? '#/' : '#/');
$('viewBtn').onclick = () => { view.resetView(); view.frameTo(player.frameBox(player.i)); };

let panelReserve = 0; // the most room the step card has needed in this model, so the paper doesn't hop
function fitPanel(smooth) {
  requestAnimationFrame(() => {
    if (document.body.classList.contains('replaying')) { view.setInset({ left: 0, bottom: 24, top: 60 }, smooth); return; }
    const el = screen === 'studio' ? $('studioPanel') : $('foldPanel');
    const r = el.getBoundingClientRect();
    const wide = innerWidth >= 900;
    if (!wide) panelReserve = Math.max(panelReserve, innerHeight - r.top + 6);
    view.setInset(wide ? { left: Math.round(r.right + 12), bottom: 0, top: 56 } : { left: 0, bottom: panelReserve, top: 60 }, smooth);
  });
}
addEventListener('resize', () => { if (screen && screen !== 'home') { panelReserve = Math.round(innerHeight * 0.4); fitPanel(); } });
// the panel grows and shrinks with each step's text, so keep the paper clear of it
if (window.ResizeObserver) {
  let lastB = -1;
  const ro = new ResizeObserver(() => {
    if (!screen || screen === 'home') return;
    const el = screen === 'studio' ? $('studioPanel') : $('foldPanel');
    const b = Math.round(innerHeight - el.getBoundingClientRect().top);
    if (b > panelReserve + 4) { lastB = b; fitPanel(true); }
  });
  ro.observe($('foldPanel')); ro.observe($('studioPanel'));
}

let assists = 0;
function startFold(model) {
  if (!model.custom) model = withPaper(model, store.paperFor(model.id));
  current = model;
  assists = 0;
  panelReserve = Math.round(innerHeight * 0.4);
  const pa = model.paperSide === 'back' ? model.back : model.color, pb = model.paperSide === 'back' ? model.color : model.back;
  $('paperSw').style.setProperty('--pa', pa); $('paperSw').style.setProperty('--pb', pb);
  $('foldPaperBtn').classList.toggle('hide', !!model.custom);
  studio.stop();
  showScreen('fold');
  $('foldTitle').textContent = model.name;
  player.load(model);
  fitPanel();
  setTimeout(() => player.goto(player.i, true), 30);
}

// ---------- studio ----------
const studio = new Studio(view, {
  onChange(def, step) {
    const n = def.steps.length;
    $('sCount').textContent = n ? `${n} fold${n === 1 ? '' : 's'}` : 'No folds yet';
    $('sHint').textContent = !studio.sheet?.flatNow ? '' : n ? 'Keep going, or tap Try it' : 'Drag a dot onto another dot';
    $('sTitle').textContent = def.name || 'New fold';
    const txt = $('stepText');
    if (step) { txt.classList.remove('hide'); txt.value = step.text || ''; }
    else if (!n) txt.classList.add('hide');
    else txt.value = def.steps[n - 1].text || '';
    $('undoBtn').disabled = !n;
    $('playBtn').disabled = !n;
    autosave(def);
    fitPanel();
  },
});
let saveT;
function autosave(def) {
  clearTimeout(saveT);
  saveT = setTimeout(() => { if (def.steps.length) { store.saveMine(def); } }, 400);
}
$('stepText').addEventListener('input', (e) => {
  const d = studio.def;
  if (d && d.steps.length) { d.steps[d.steps.length - 1].text = e.target.value; autosave(d); }
});
$('kindSeg').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  studio.opts.fold = b.dataset.k;
  $('kindSeg').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
};
$('layerSeg').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  studio.opts.layers = b.dataset.l;
  $('layerSeg').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
};
$('creaseBtn').onclick = () => { studio.opts.unfold = !studio.opts.unfold; $('creaseBtn').classList.toggle('on', studio.opts.unfold); };
$('turnBtn').onclick = () => studio.turn();
$('rotBtn').onclick = () => studio.rotate();
$('undoBtn').onclick = () => studio.undo();
$('playBtn').onclick = () => { store.saveMine(studio.def); go('#/mine/' + encodeURIComponent(studio.def.id)); };
$('sBackBtn').onclick = () => { if (studio.def?.steps.length) store.saveMine(studio.def); go('#/'); };
$('paperBtn').onclick = () => openPaper();
$('picBtn').onclick = () => $('picFile').click();
$('picFile').onchange = (e) => {
  const f = e.target.files[0]; if (!f) return;
  $('refImg').src = URL.createObjectURL(f);
  $('ref').classList.remove('hide');
  e.target.value = '';
};
$('ref').onclick = (e) => { if (e.target.id !== 'refClose') $('ref').classList.toggle('big'); };
$('refClose').onclick = () => $('ref').classList.add('hide');
$('sSaveBtn').onclick = () => openSave();

function newDef() {
  return { id: 'm' + Date.now().toString(36), name: 'My fold', color: '#d9553a', back: '#f6f1e7', pattern: 'plain', paper: { w: 1, h: 1, rot: 0, start: 'front' }, steps: [], custom: true };
}

function startStudio(def) {
  panelReserve = Math.round(innerHeight * 0.3);
  player.stop();
  current = null;
  showScreen('studio');
  fitPanel();
  studio.load(def);
  setTimeout(() => { fitPanel(); setTimeout(() => studio.view.frameTo(studio.box(), { tilt: 0.12, azimuth: -Math.PI / 2 }), 40); }, 30);
}

function openPaper() {
  const d = studio.def;
  const shape = d.paper.h !== d.paper.w ? 'tall' : d.paper.rot ? 'diamond' : 'square';
  sheetModal(`
    <h2>Paper</h2>
    <p>Changing the shape starts the sheet over.</p>
    <label>Shape</label>
    <div class="seg" id="pShape"><button data-s="square">Square</button><button data-s="diamond">Diamond</button><button data-s="tall">Letter</button></div>
    <label>Colour</label>
    <div class="swatches" id="pCol">${SWATCHES.map((c) => `<button data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
    <label>Print</label>
    <div class="seg" id="pPat">${PATTERNS.map((p) => `<button data-p="${p}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}</div>
    <label>Start with</label>
    <div class="seg" id="pSide"><button data-v="front">Colour up</button><button data-v="back">White up</button></div>
    <div class="acts"><button class="btn main" id="pDone">Done</button></div>`, (el, close) => {
    const mark = (sel, attr, val) => el.querySelectorAll(`#${sel} button`).forEach((b) => b.classList.toggle('on', b.dataset[attr] === val));
    mark('pShape', 's', shape); mark('pCol', 'c', d.color); mark('pPat', 'p', d.pattern); mark('pSide', 'v', d.paper.start);
    el.querySelector('#pShape').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const s = b.dataset.s;
      studio.setPaper({ paper: s === 'tall' ? { w: 0.70711, h: 1, rot: 0 } : { w: 1, h: 1, rot: s === 'diamond' ? 45 : 0 } });
      mark('pShape', 's', s);
    };
    el.querySelector('#pCol').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; studio.setPaper({ look: { color: b.dataset.c } }); mark('pCol', 'c', b.dataset.c); };
    el.querySelector('#pPat').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; studio.setPaper({ look: { pattern: b.dataset.p } }); mark('pPat', 'p', b.dataset.p); };
    el.querySelector('#pSide').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; studio.setPaper({ paper: { start: b.dataset.v } }); mark('pSide', 'v', b.dataset.v); };
    el.querySelector('#pDone').onclick = close;
  });
}

function shareUrl(def) {
  return `${location.origin}${location.pathname}#/m/${encodeModel(def)}`;
}

function openSave() {
  const d = studio.def;
  sheetModal(`
    <h2>Save and share</h2>
    <p>Your folds save on this device as you go. Anyone with the link can fold along.</p>
    <label for="sName">Name</label>
    <input type="text" id="sName" maxlength="40" value="${esc(d.name)}">
    <div class="acts">
      <button class="btn main" id="sLink">Copy link</button>
      <button class="btn" id="sFile">Download file</button>
    </div>
    <div class="acts"><button class="btn" id="sOpen">Open a file</button><button class="btn" id="sClear">Start over</button></div>`, (el, close) => {
    const nm = el.querySelector('#sName');
    nm.oninput = () => { d.name = nm.value || 'My fold'; $('sTitle').textContent = d.name; store.saveMine(d); };
    el.querySelector('#sLink').onclick = async () => {
      if (!d.steps.length) return toast('Fold something first');
      const url = shareUrl(d);
      try {
        if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: d.name, url });
        else { await navigator.clipboard.writeText(url); toast('Link copied'); }
      } catch { prompt('Copy this link', url); }
    };
    el.querySelector('#sFile').onclick = () => {
      const { custom, ...clean } = d;
      const blob = new Blob([JSON.stringify(clean, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (d.name || 'fold').replace(/[^\w-]+/g, '-').toLowerCase() + '.crease.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    el.querySelector('#sOpen').onclick = () => { close(); $('jsonFile').click(); };
    el.querySelector('#sClear').onclick = () => { studio.clear(); close(); };
  });
}

$('jsonFile').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  e.target.value = '';
  try {
    const def = validate(JSON.parse(await f.text()));
    def.id = 'm' + Date.now().toString(36);
    build(def);
    store.saveMine(def);
    go('#/make/' + encodeURIComponent(def.id));
    toast(`Opened ${def.name}`);
  } catch (err) { toast('That file is not a Crease fold'); }
};

// ---------- import (picture or written steps) ----------
// Inside a Claude artifact the page can ask Claude itself, so no key is needed there.
let askClaude = null, askImages = false;
if (window.claude && typeof window.claude.use === 'function') {
  window.claude.use('sample').then(async (s) => {
    if (!s) return;
    askClaude = s;
    try { askImages = !!(await s.limits()).images; } catch { askImages = false; }
  }).catch(() => {});
}

function openImport() {
  const viaClaude = !!askClaude;
  let images = [];
  sheetModal(`
    <h2>From a picture or written steps</h2>
    <p>Add a photo of a diagram, paste the steps, or both. Claude reads them and folds a sheet one step at a time, so every step you get really folds. You can edit any step afterwards.</p>
    <label class="drop" id="iDrop"><input type="file" id="iFile" accept="image/*" multiple class="hide"><span id="iDropTxt">Tap to add pictures of the diagram</span></label>
    <label for="iText">Written steps</label>
    <textarea id="iText" placeholder="1. Fold the square in half diagonally.&#10;2. Fold the left and right corners down to the bottom point..."></textarea>
    ${viaClaude ? `<div class="small">Claude reads it with your Claude account. No key needed. It may ask you to allow this the first time.${askImages ? '' : ' Pictures are not available here right now, so write the steps out.'}</div>` : `<label for="iKey">Anthropic API key</label>
    <input type="password" id="iKey" autocomplete="off" placeholder="sk-ant-..." value="${esc(store.apiKey())}">
    <div class="small">Reading needs your own key from console.anthropic.com. It stays in this browser and is sent only to Anthropic. Each import costs a few cents.</div>`}
    <div class="small">Works best for flat folds (valley, mountain, turn over). Squash, petal and reverse folds come out as the closest flat fold, and Claude tells you which ones.</div>
    <div class="status hide" id="iStatus"><span class="spin"></span><span id="iStatusTxt">Reading</span></div>
    <div class="acts"><button class="btn main" id="iGo">Read and fold</button></div>
    <div class="acts"><button class="btn" id="iTrace">Just show the picture while I fold</button><button class="btn" id="iJson">Open a .json file</button></div>`, (el, close) => {
    const file = el.querySelector('#iFile');
    file.onchange = async () => {
      const { shrinkImage } = await import('./ai.js');
      images = [];
      const files = [...file.files].slice(0, 4);
      for (const f of files) images.push(await shrinkImage(f));
      el.querySelector('#iDropTxt').textContent = `${images.length} picture${images.length === 1 ? '' : 's'} added. Tap to change.`;
      const old = el.querySelector('#iDrop img'); if (old) old.remove();
      if (files[0]) { const img = document.createElement('img'); img.src = URL.createObjectURL(files[0]); el.querySelector('#iDrop').prepend(img); el._first = files[0]; }
    };
    el.querySelector('#iJson').onclick = () => { close(); $('jsonFile').click(); };
    el.querySelector('#iTrace').onclick = () => {
      close();
      go('#/make');
      setTimeout(() => {
        if (el._first) { $('refImg').src = URL.createObjectURL(el._first); $('ref').classList.remove('hide'); }
        else $('picBtn').click();
      }, 120);
    };
    let ctrl = null;
    el.querySelector('#iGo').onclick = async () => {
      const key = viaClaude ? '' : el.querySelector('#iKey').value.trim();
      const text = el.querySelector('#iText').value.trim();
      if (ctrl) { ctrl.abort(); return; }
      if (viaClaude && !askImages && !text) return toast('Write the steps out here');
      if (!images.length && !text) return toast('Add a picture or some steps');
      if (!viaClaude && !key) return toast('Add your API key first');
      if (!viaClaude) store.setApiKey(key);
      const status = el.querySelector('#iStatus'), stxt = el.querySelector('#iStatusTxt'), go_ = el.querySelector('#iGo');
      status.classList.remove('hide');
      stxt.textContent = 'Reading the instructions';
      go_.textContent = 'Stop';
      ctrl = new AbortController();
      try {
        const ai = await import('./ai.js');
        const onStep = (d) => { stxt.textContent = `Folded step ${d.steps.length}`; };
        const source = { images: viaClaude && !askImages ? [] : images, text };
        const { def, notes } = viaClaude
          ? await ai.convertWithSample({ sample: askClaude, source, signal: ctrl.signal, onStep })
          : await ai.convert({ apiKey: key, source, signal: ctrl.signal, onStep });
        store.saveMine(def);
        close();
        go('#/make/' + encodeURIComponent(def.id));
        if (notes) setTimeout(() => sheetModal(`<h2>${esc(def.name)}</h2><p>${esc(notes)}</p><div class="acts"><button class="btn main" id="nOk">OK</button></div>`, (e2, c2) => (e2.querySelector('#nOk').onclick = c2)), 500);
        else toast(`${def.steps.length} folds ready`);
      } catch (err) {
        const ai = await import('./ai.js');
        stxt.textContent = ai.explainError(err);
        status.querySelector('.spin').classList.add('hide');
        setTimeout(() => status.querySelector('.spin').classList.remove('hide'), 4000);
      } finally { ctrl = null; go_.textContent = 'Read and fold'; }
    };
  });
}

// ---------- routing ----------
function showScreen(name) {
  screen = name;
  $('home').classList.toggle('hide', name !== 'home');
  $('foldUI').classList.toggle('hide', name !== 'fold');
  $('studioUI').classList.toggle('hide', name !== 'studio');
  view.paused = name === 'home';
  if (name !== 'studio') $('ref').classList.add('hide');
}

function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [kind, ...rest] = h.split('/');
  const arg = decodeURIComponent(rest.join('/'));
  if (kind === 'fold' && getModel(arg)) return startFold(getModel(arg));
  if (kind === 'mine') {
    const m = store.mine().find((x) => x.id === arg);
    if (m) return startFold({ ...m, custom: true });
  }
  if (kind === 'm' && arg) {
    try { const m = decodeModel(rest.join('/')); build(m); return startFold(m); } catch { toast('That link is broken'); }
  }
  if (kind === 'make') {
    const m = arg && store.mine().find((x) => x.id === arg);
    return startStudio(m ? JSON.parse(JSON.stringify(m)) : newDef());
  }
  player.stop(); studio.stop();
  showScreen('home');
  renderHome();
}
addEventListener('hashchange', route);

// ---------- boot ----------
document.fonts?.ready.finally?.(() => {});
requestAnimationFrame(() => {
  try { makeThumbs(); } catch (e) { console.warn(e); }
  route();
  setTimeout(() => $('loader').classList.add('out'), 250);
});

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// test hook
window.__crease = { view, player, studio, MODELS, go, music };
