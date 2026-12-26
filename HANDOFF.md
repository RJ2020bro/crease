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
- `src/quality.js` holds the tiers. `LEVELS` lists every step, best first: high (pixel ratio 2, reflection at half size,
  bloom, colour grading, PMREM room light, normal/roughness maps, 90 dust motes, 2048 shadows), medium (1.5, reflection
  at quarter size, 45 motes, 1024 shadows), medium without the reflection, medium without bloom, and low (pixel ratio 1,
  the plain renderer with the original neutral tone mapping, no env light, no detail maps, no motes): low costs no more
  than the game did before.
- Start tier: phones medium, desktops high, 4-core or 4 GB desktops medium, 2-core or 2 GB devices low. `?quality=low`,
  `medium` or `high` forces one and turns the governor off. The governor drops a step when the smoothed time between two
  drawn frames stays over 20 ms for 2 s of drawing (reflection first, then bloom, then resolution), climbs back one step
  after 8 s of frames at the display's rate (never above the start tier, never back to a step that failed right after
  climbing) and keeps the last level in `localStorage['crease-quality']`.
- `src/post.js`: EffectComposer. Scene into a 4x multisampled half-float target, UnrealBloomPass (half size, threshold
  1.5, so only emissive parts glow), then `GradeShader` (ACES, then lift/gamma/gain, contrast, saturation, cool shadows
  and warm highlights, vignette; fitted to stay close to the old neutral palette) and OutputPass last. It only runs when
  the render loop renders (on demand, as before).
- `src/mirror.js`: planar reflection on the cutting mat (Reflector's camera maths, but blended into the mat's own PBR
  material in `View`'s mat `onBeforeCompile`, with `USE_MIRROR`).
- `src/look.js`: `paperDetailMaps`, `woodDetailMaps`, `matNormalMap` make the normal and roughness maps at runtime.
- `src/props.js`: instanced paper offcuts on the wood and dust motes in the light (motes hold still with reduced motion).
- Emissive: the light that runs along a fresh crease, and a short warm glow on the paper when a model is finished
  (`view.glow()`, from `Player.finish`).
- Thumbnails always use the plain renderer with the neutral look, so cached ones still match (`THUMB_V` not bumped).
- `node test/graphics.mjs` checks the tiers, the governor, the reflection maths, the maps and the props in Node.

## Build and test
- `npm run build` bundles `src/` into `dist/` with esbuild. Top-level await is not allowed (target safari15).
- `npm run test:models` checks every model in Node, no browser, in a few seconds.
- `npm run test:graphics` checks the graphics helpers (tiers, governor, reflection maths, maps, props) in Node.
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
