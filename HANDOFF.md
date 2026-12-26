# Crease handoff

State on 2026-12-25 (evening): 123 playable models + 4 bases (100 added today, 76 of them from 2 to 5 sheets),
Fold's craft-desk look (Gluten + Mali fonts, wood table, green cutting mat), Beethoven piano music (public domain),
steady camera, paper that bends like real paper while it folds.

## Where the models live
- `src/models.js`: the first 8, the bases, and the crane-based flapping bird plus the waterbomb butterfly and balloon base
  (they reuse crane and waterbomb steps).
- `src/models-more.js`: 15 earlier traditional models.
- `src/models-trad1.js`: single-sheet models added Dec 25 (faces, kite-base birds in profile, planes, objects).
  Helpers there: `kiteHalf`, `neck`, `head`, `planeTop`, `wings`.
- `src/models-multi.js`: multi-sheet models. `multi({ pieces, join })` lays sheets side by side, moves each piece's
  steps (written around 0,0) onto its sheet and adds `sel: { sheet: k }`. Ready pieces: `foxHead`, `bearHead`,
  `rabbitHead`, `owlHead`, `pigHead`, `body`, `triUp`, `triDown`, `octagon`, `hull`, `dome`, `kite`, `stem`, `strip`,
  `stick`, `band`, `halfSquare`, `smallRound`, `blintz`, `tulipHead`, `heartSteps`, `penguinSteps`, `ladybugSteps`.
  `ring(n, k, r)` places n pieces around a centre (starfish, daisy).

## What's left
- **Website cards.** The 100 new models are in the game but not on the website's model grid in `index.html`: the card
  images (`site/img/m-<id>.webp`) come from the game's own thumbnails, which need a browser to capture.
- **Known faults.** No sink or squash folds (collapses can do some: see `collapse.js`). The studio and import make plain
  folds only. Rigid panels leave a small gap on the crane's back when the wings spread. Folds on the flaps of a waterbomb
  base tear the paper (selection by `top` picks the wrong layers), so the waterbomb models stop at simple moves.
  Multi-sheet models slide pieces together; real "tuck into the pocket" steps are only described in the text.
  Pieces folded with mountain folds only (`octagon`) show the sheet's back colour, so those pieces set `back` to the
  colour you want to see.
- **Bending.** `src/bend.js`: the moving paper curls on a circular arc around lines parallel to the crease, so nothing
  stretches; the far edge stays under the finger and the paper near the crease trails. Works on plain folds, reverse
  folds and turn-overs, up to 64 moving faces on phones and 128 on desktop (a triangle budget of 1000 or 3000 sets the
  grid). It is off for collapses and compound moves.
- **Live site.** ry must make the repo public, then Settings > Pages > main / (root) -> https://rj2020bro.github.io/crease/

## How to add a model
1. Add an entry to `MORE` in `src/models-more.js`: `id, name, blurb, level (1-3), color, back, pattern, paper, steps`.
   Coordinates are on the table with the sheet centred at 0,0. `paper: { rot: 45 }` gives a diamond with corners
   at (0, ±a) and (±a, 0), where a = √2/2.
2. Step types:
   - `{ fold: 'valley'|'mountain', from, to }`: the side holding `from` folds onto `to`.
   - `{ fold, line: [p, q], move }`: folds the side of the line that holds `move`.
   - `sel` picks layers: `{ top: n, at }`, `{ bottom: n, at }`, `{ region: poly }` (in original paper coordinates),
     `{ flap: pt }` or `{ sheet: k }`. Keep `at` off crease lines, or nothing is found ("nothing to fold").
   - `unfold: true` makes a crease and opens it again. `angle` makes a part fold.
   - `{ turn: true }` turns the paper over. `{ rotate: deg }` turns it on the table.
   - `{ reverse: 'inside'|'outside', line, move, sel }` makes a reverse fold.
   - `{ creases: [...], fix, move: 'square'|'petal' }` collapses along creases.
   - `{ pose: { x, y, z } }` is the final display angle (Euler ZYX, degrees).
   - Multi-sheet: `paper: { sheets: [{ c: [x, y], rot, color, back }, ...] }`, then `sel: { sheet: k }` on each
     fold and `{ place: k, to: [dx, dy], rot, under }` to slide piece k onto the others. Sheets must not overlap:
     use c = ±0.76 for two diamonds.
   - `face: { eyes: [[x, y], ...], nose: [x, y] }` adds eyes and a nose, in final table coordinates.
3. A point closer to `from` than to `to` moves with the fold. That is the usual reason a later step finds nothing.
4. Check it: `node test/models.mjs <id>` (builds, no torn paper, every step moves something, face count under 140),
   and `node tools/check.mjs <id> --out /tmp/chk.html` for a top view of every state.
5. Bump `THUMB_V` in `src/main.js` (currently `crease-thumbs-13`) when existing models change, so cached
   thumbnails redraw.
6. To list it on the website, add a card to the model grid in `index.html`. Images are in `site/img/m-<id>.webp`,
   taken from the game's own thumbnails.

## Graphics and quality tiers
- `src/quality.js` holds the tiers. `LEVELS` lists every step, best first, and each step changes one thing only:
  high (pixel ratio 2, reflection at half size, 2048 shadows), smaller reflection, pixel ratio 1.5, medium (1024
  shadows, reflection at quarter size), reflection off, bloom off, pixel ratio 1, and low (the plain renderer: no post
  chain, room light, detail maps or dust, with the original neutral tone mapping). Every post level has colour grading,
  PMREM room light, normal/roughness maps and 60 dust motes. Low costs no more than the game did before.
- Start tier: phones medium, desktops high, 4-core or 4 GB desktops medium, 2-core or 2 GB devices low. `?quality=low`,
  `medium` or `high` forces one and turns the governor off.
- The governor (`Governor`, a pure class, tested in Node) first measures the display's frame interval: the median rAF
  delta over 1.5 s after a 3 s grace for shader compiles, using frames that drew nothing (they tick at the display's
  rate), or, if every frame drew, the nearest common display rate (144/120/90/60/30 Hz) at or below their pace. Idle
  frames and faster drawn frames keep it current. So an iPhone in Low Power Mode (30 fps), a 90/120/144 Hz screen or a
  frame cap is normal and sheds nothing. A drawn frame is slow when the smoothed time (median of three, then an average)
  is over 1.25 x max(display interval, frame cap), and never while it keeps 55 fps or better. After 1.5 s of slow
  drawing it drops one step (steps that change nothing on this screen are skipped, e.g. a pixel-ratio cut at ratio 1).
  It climbs back one step after 8 s of frames at the display's rate and 15 s after the last drop, never above the start
  tier. A step dropped twice, or dropped again right after climbing back, stays off for the session. Single long frames
  are ignored; `view.setPaper` (a new model) gives 3 s of grace, each level change 1.5 s.
- A lower level is kept for a day in `localStorage['crease-quality']` as `{"lv":n,"t":ms}` (older plain numbers are
  ignored) and the governor can climb back from it; back at the start tier the key is removed.
- `src/post.js`: the scene is drawn once into a 4x multisampled half-float target (2x above 3.5 M pixels); bloom
  (`UnrealBloomPass` without its final blend, half size, threshold 1.5, so only emissive parts glow) reads it into its
  own target, and one final pass (`GradeShader`) adds the bloom, tone-maps with the same Khronos PBR Neutral curve and
  exposure (1.12) as the plain renderer, grades in display space (small lift, an S-curve that keeps black and white,
  cool shadows, warm highlights, saturation 1.03, a soft shoulder, vignette) and writes sRGB to the screen. Nothing draws
  into the multisampled target after three has resolved it (that loses the scene on tile GPUs such as the iPhone's).
  `test/graphics.mjs` checks the draw order and that the palette stays within 8 levels of the plain look.
- The post buffers are capped at 6 M pixels (a lower pixel ratio, never below 1, on very large desktop screens).
- Half-float render targets are probed before use (`probeHDR`: a real framebuffer completeness check, multisampling
  separately); without them the game stays on the plain renderer and makes no PMREM. The canvas is created without its
  own antialiasing when the start level uses the post chain (its MSAA buffer would be wasted); if such a canvas later
  drops to low, the plain renderer goes through the multisampled target with `OutputPass` (Post's plain mode). A canvas
  that starts on low keeps its antialiasing and draws directly, as before.
- `src/mirror.js`: planar reflection on the cutting mat (Reflector's camera maths, but blended into the mat's own PBR
  material in `View`'s mat `onBeforeCompile`, with `USE_MIRROR`).
- `src/look.js`: `paperDetailMaps`, `woodDetailMaps`, `matNormalMap` make the normal and roughness maps at runtime.
- `src/props.js`: instanced paper offcuts on the wood (they take the paper's shadow, write no depth and draw after the
  desk in instance order, so overlapping ones never z-fight) and dust motes in the light (they hold still with reduced
  motion).
- Emissive: the light that runs along a fresh crease, and a short warm glow on the paper when a model is finished
  (`view.glow()`, from `Player.finish`).
- Thumbnails always use the plain renderer with the neutral look: no grade, bloom, reflection, room light, detail maps,
  glow or dust (the shadow map keeps the current tier's size), so cached ones still match (`THUMB_V` not bumped).
- `node test/graphics.mjs` checks the tiers, the governor, the grade, the post draw order, the reflection maths, the
  maps and the props in Node.

## Build and test
- `npm run build` bundles `src/` into `dist/` with esbuild. Top-level await is not allowed (target safari15).
- `npm run test:models` checks every model in Node, no browser, in a few seconds.
- `npm run test:graphics` checks the graphics helpers (tiers, governor, grade, post draw order, reflection maths, maps,
  props) in Node.
- `python3 -m http.server 8123` in the repo, then `npm run test:browser`. Playwright plays every model to the end plus
  one studio drag, about 12 minutes (longer now with 127 models). Hooks are on `window.__crease`. `npm test` runs both.
  The Dec 25 session had no browser, so the browser test and the phone timing were not run on the new models.
- To keep it fast on phones, keep draw+render under about 6 ms a frame at 4x CPU throttle on an iPhone 13 profile
  (crane steps 7, 15 and 18). The crane is still the heaviest model (100 faces); the new ones peak at 64.

## Phone copy (the Claude artifact)
- Artifact: https://claude.ai/artifact/R6nrTo7U2rDbZt5tNT6GKY (slug c32a4df2-39ed-4cd2-8460-e19ee9c55997).
- Build steps:
  1. `npx esbuild src/main.js --bundle --minify --format=iife --target=es2020,safari15 --outfile=/tmp/art/app.js`
  2. Make a 200 s music excerpt:
     `ffmpeg -i audio/beethoven-andante.mp3 -t 200 -ac 1 -b:a 48k -af "afade=t=out:st=194:d=6" /tmp/art/andante-short.mp3`
  3. Run `python3 tools/publish/phone-copy.py`. It inlines the fonts, the script and the music into
     `/home/user/crease-art/index.html` and keeps the `claude:search` meta tag from the previous copy.
  4. Publish that file over the artifact with publish_files. Files under /tmp are refused.
- The game page is `play.html`. `index.html` is the website.

## Music and credits
Beethoven, Sonata op. 28 "Pastoral", played by Karine Gilanyan (Musopen, public domain). The files came from
github.com/SoundSafari/CC0-1.0-Music; check each file's own copyright tag, because some files there are NC.
Composers are split between the games: Fold uses Debussy, Tiny Surgeon uses Bach, and BioShip and Symbiont use
Wagner, Mussorgsky, Grieg and Saint-Saëns. See CREDITS.md and THIRD_PARTY_NOTICES.md.
