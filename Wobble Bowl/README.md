# Wobble Bowl

Silly car soccer for 1–8: toasters, tubs, ducks, hot dogs, shoes and cheese wedges shove a jelly ball into two hungry goals.

| File | What it holds |
| --- | --- |
| `sim.js` | Rules, soft physics, pitches, chaos cards and CPU drivers. No DOM. `ARENA`, speeds and forces are the knobs to play with. |
| `art.js` | three.js scene, rides, cameras, effects. |
| `audio.js` | Synthesised sound and music. |
| `game.js` | Controllers, menus, HUD. |

## Phones and the TV

Up to 8 drive (4 a side); extra phones watch. With **Camera: Phone screens**, the TV shows the whole pitch and each phone shows a chase view behind its own ride. A player can switch their phone to "Watch the TV instead". The phone code is `phone-controllers/public/phone/wobble-controller.js`; the TV side is `publishPhones()` in `game.js`. A local relay must be restarted after changing `sim.js` or `art.js`, because it reads them once at start.

Test: `node --test "Wobble Bowl/tests/sim.test.js"`

## Softness

- The ball is twelve sprung points (`dent` in `sim.js`). Hits push them in, the far side bulges, and cars collide with the dented shape.
- Each ride has loose springs for `squish`, `stretch`, `lean` and `fold`. `art.js` bends every vertex with them (`bend()`), so a new ride only needs parts with enough segments to bend.
- Collisions are deliberately mushy: things sink into each other and part over a few steps.
- Boosting builds `strain`; at 1 the ride folds. Pitches are height functions in `MAPS`; chaos cards are `MODS`.
