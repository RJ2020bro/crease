# Crease

Fold paper on your screen. Pick a model, drag the paper along the arrow, and it folds, one crease at a time. Works on phones and computers, no install.

**Play:** https://rj2020bro.github.io/crease/

## What's in it

- **Seven models:** paper plane, cup, puppy, fox, fortune teller, samurai helmet, swan.
- **Fold with your finger.** Each step shows the fold line (dashes for valley, dash-dot for mountain) and an arrow. Drag the paper and the fold follows you; let go past halfway and it finishes. "Fold it for me" plays the step.
- **Make your own.** Start a blank sheet, drag any corner or edge dot onto another dot, and it folds there. Pick valley or mountain, all layers or just the top flap, crease-only, turn over, rotate. Folds save on the device as you go. Share a link (the whole model lives in the link) or download a `.crease.json` file.
- **From a picture or written steps.** Add a photo of a diagram and/or paste the steps. Claude reads them and folds a sheet one step at a time, seeing the paper after every fold, so every step it keeps really folds. It needs your own Anthropic API key, which stays in your browser and is sent only to Anthropic. You can also just pin the picture next to a blank sheet and fold along by hand.

## Limits, plainly

The paper engine does flat folds: valley, mountain, fold-and-unfold, top-flap folds, turn over, rotate, and partial folds at the end (like plane wings). It does not do squash, petal, reverse or sink folds, so models that need them (the crane, the jumping frog) are not in the library, and imported instructions that use them come out as the closest flat fold, with a note saying which steps.

## How it works

`src/paper.js` keeps the sheet as convex faces in paper coordinates, each with a rigid transform onto the table. A fold splits the chosen faces along the crease and rotates one side 180 degrees about it; layer order is kept so stacks render correctly. `src/player.js` maps your drag onto the fold angle. `src/view.js` draws it with three.js and renders only when something moves, which keeps phones cool.

## Embedding

Add `?embed=1` to any link to hide the home button, for example
`https://rj2020bro.github.io/crease/?embed=1#/fold/cup` inside an `<iframe>`.

## Build and test

```
npm install
npm run build      # bundles src/ into dist/
python3 -m http.server 8123 &
npm test           # plays every model to the end in a headless phone browser
```

MIT licence. See THIRD_PARTY_NOTICES.md for bundled code and fonts.
