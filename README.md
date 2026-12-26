# Crease

Fold paper on your screen. The website is `index.html` (intro, lessons, models, classroom notes) and the game itself is `play.html`. Pick a model, drag the paper along the arrow, and it folds, one crease at a time. Works on phones and computers, no install.

**Play:** https://rj2020bro.github.io/crease/

## What's in it

- **Ten lessons**, one new move each, from a first valley fold to the crane: valley folds, folding to a line, top layer only, crease first, turn over, flaps, outside reverse fold, the square base, petal folds, inside reverse folds. The first time a model uses a move, the step names it and says what it does.
- **Stars, papers and a shelf.** Fold a model without "Fold it for me" for three stars. Stars unlock ten papers (kraft, sakura dots, indigo waves and more), and every finished model goes on your shelf in the paper you used. A different model and paper come up each day, with a streak for folding it.
- **Models:** 123 traditional models, from a paper plane, cup and crane to animals, flowers, food and toys, plus the square, bird, waterbomb and balloon bases as their own lessons. 79 of them are folded from two to five sheets and put together at the end.
- **Fold with your finger.** Each step shows the fold line (dashes for valley, dash-dot for mountain) and an arrow. Drag the paper and the fold follows you; let go past halfway and it finishes. "Fold it for me" plays the step.
- **Make your own.** Start a blank sheet, drag any corner or edge dot onto another dot, and it folds there. Pick valley or mountain, all layers or just the top flap, crease-only, turn over, rotate. Folds save on the device as you go. Share a link (the whole model lives in the link) or download a `.crease.json` file.
- **From a picture or written steps.** Add a photo of a diagram and/or paste the steps. Claude reads them and folds a sheet one step at a time, seeing the paper after every fold, so every step it keeps really folds. It needs your own Anthropic API key, which stays in your browser and is sent only to Anthropic. You can also just pin the picture next to a blank sheet and fold along by hand.

## Limits, plainly

Paper bends as it folds, the way a real sheet does, without stretching. The paper engine does valley, mountain, fold-and-unfold, top-flap folds, turn over, rotate, inside and outside reverse folds, crease-pattern collapses (square base, petal folds) and partial folds at the end (like plane and crane wings). Collapses work out the layer order with a small solver, so the paper never passes through itself. Sink folds are not supported. The blank-sheet editor and picture import still make only plain folds. When a crane spreads its wings, the paper on its back opens up; the app shows that as rigid panels, so there is a small gap on the back between the wings.

## How it works

`src/paper.js` keeps the sheet as convex faces in paper coordinates, each with a rigid transform onto the table. A fold splits the chosen faces along the crease and rotates one side 180 degrees about it; layer order is kept so stacks render correctly. `src/player.js` maps your drag onto the fold angle. `src/view.js` draws it with three.js and renders only when something moves, which keeps phones cool.

On computers and phones it draws the desk with PBR materials (paper fibre, wood grain and vinyl made on the fly, no image files), a soft reflection of the paper on the cutting mat, a gentle bloom on bright highlights and a soft colour grade that keeps the paper colours true. It picks a quality tier for the device (high, medium or low) and steps down by itself, one effect at a time, only if the GPU really can't keep up (a 30 fps Low Power Mode or a 120 Hz screen is fine); add `?quality=low`, `?quality=medium` or `?quality=high` to the link to choose one. Low looks and costs the way the game did before.

## Embedding

Add `?embed=1` to any link to hide the home button, for example
`https://rj2020bro.github.io/crease/play.html?embed=1#/fold/cup` inside an `<iframe>`.

## Build and test

```
npm install
npm run build      # bundles src/ into dist/
python3 -m http.server 8123 &
npm test           # plays every model to the end in a headless phone browser
```

MIT licence. See THIRD_PARTY_NOTICES.md for bundled code and fonts.
