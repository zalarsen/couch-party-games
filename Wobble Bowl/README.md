# Wobble Bowl

Silly car soccer for 1–8: toasters, tubs, ducks, hot dogs, shoes, cheese wedges, cats, dogs, frogs and pigs shove a jelly ball into two hungry goals.

| File | What it holds |
| --- | --- |
| `sim.js` | Rules, soft physics, pitches, chaos cards and CPU drivers. No DOM. `ARENA`, speeds and forces are the knobs to play with. |
| `art.js` | three.js scene, rides, cameras, effects. |
| `audio.js` | Synthesised sound and music. |
| `game.js` | Controllers, menus, HUD. |

## Phones and the TV

Up to 8 drive (4 a side); extra phones watch. Phones are controllers only for now: a stick and the standard button diamond, with no 3D view of their own. The TV shows the whole pitch, or one chase view per driver with **Camera: Split screen**. The stick is always read from the camera the driver is looking at (`fromCamera` in `sim.js`). The phone code is `phone-controllers/public/phone/wobble-controller.js`; the TV side is `publishPhones()` in `game.js`.

Test: `node --test "Wobble Bowl/tests/sim.test.js"`

## Softness

- The ball is twelve sprung points (`dent` in `sim.js`). Hits push them in, the far side bulges, and cars collide with the dented shape.
- Each ride has loose springs for `squish`, `stretch`, `lean` and `fold`. `art.js` bends every vertex with them (`bend()`), so a new ride only needs parts with enough segments to bend.
- Collisions are deliberately mushy: things sink into each other and part over a few steps.
- Boosting builds `strain`; at 1 the ride folds. Pitches are height functions in `MAPS`; chaos cards are `MODS`.
