# Crease handoff

State on 2026-12-25: 23 playable models + 4 bases, multi-sheet models, Fold's craft-desk look
(Gluten + Mali fonts, wood table, green cutting mat), Beethoven piano music (public domain),
steady camera, paper that bends while it folds.

## What's left
- **Models toward 100.** 23 playable now (8 in `src/models.js`, 15 in `src/models-more.js`). Add the rest
  in batches. Traditional models only: no modern designer-owned designs.
- **More multi-sheet models.** Engine supports them (below). Ideas: a stem with leaves for other flowers,
  animals with bodies (fox, bunny), a two-piece ninja star (needs a "tuck" step).
- **Bending paper.** Done for plain folds and reverse folds (`Player.bendFor`, the `bend` option in `View.draw`).
  It switches off for collapses, compound moves and stacks over 24 moving faces (for speed). A next step is
  bending on turn-overs and finer bending on desktop.
- **Known faults.** No sink or squash folds. The studio and import make plain folds only. Rigid panels leave a
  small gap on the crane's back when the wings spread. The whale's tail is barely visible after its outside
  reverse fold. The bunny design was dropped: ears can't go high enough with simple folds, so it became the owl.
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
4. Check it: `node tools/check.mjs <id> --out /tmp/chk.html`, then open or screenshot the HTML (a top view of every
   state). It also reports torn edges.
5. Bump `THUMB_V` in `src/main.js` (currently `crease-thumbs-13`) when existing models change, so cached
   thumbnails redraw.
6. To list it on the website, add a card to the model grid in `index.html`. Images are in `site/img/m-<id>.webp`,
   taken from the game's own thumbnails.

## Build and test
- `npm run build` bundles `src/` into `dist/` with esbuild. Top-level await is not allowed (target safari15).
- `python3 -m http.server 8123` in the repo, then `npm test`. Playwright plays every model to the end plus one
  studio drag, about 12 minutes. Hooks are on `window.__crease`.
- To keep it fast on phones, keep draw+render under about 6 ms a frame at 4x CPU throttle on an iPhone 13 profile
  (crane steps 7, 15 and 18).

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
