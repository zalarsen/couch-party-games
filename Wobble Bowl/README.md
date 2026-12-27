# Wobble Bowl

Silly car soccer for 1–8: toasters, tubs, ducks, hot dogs, shoes, cheese wedges, cats, dogs, hamsters, frogs and pigs shove a jelly ball into two hungry goals.

| File | What it holds |
| --- | --- |
| `sim.js` | Rules, soft physics, pitches, chaos cards and CPU drivers. No DOM. `ARENA`, speeds and forces are the knobs to play with. |
| `art.js` | three.js scene, rides, cameras, effects. |
| `audio.js` | Synthesised sound effects, and the music player. |
| `run-amok.mp3` | Music: "Run Amok" by Kevin MacLeod (incompetech.com), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep the credit if you keep the track. |
| `game.js` | Controllers, menus, HUD. |

## Phones and the TV

Up to 8 drive (4 a side); extra phones watch. Phones are controllers only for now: a stick and the standard button diamond, with no 3D view of their own. The TV shows the whole pitch, or one chase view per driver with **Camera: Split screen**. The stick is always read from the camera the driver is looking at (`fromCamera` in `sim.js`). The phone code is `phone-controllers/public/phone/wobble-controller.js`; the TV side is `publishPhones()` in `game.js`.

Test: `node --test "Wobble Bowl/tests/sim.test.js"`

## Softness

- Each ride has loose springs for `squish`, `stretch`, `lean` and `fold`. `art.js` bends every vertex with them (`bend()`), so a new ride only needs parts with enough segments to bend.
- Collisions are deliberately mushy: things sink into each other and part over a few steps.
- Boosting builds `strain`; at 1 the ride folds. Pitches are height functions in `MAPS`; chaos cards are `MODS`.

- The goo balls (`goo: true`: Liquid goo and CHONK goo) have no hard middle. `ooze()` moves 162 loose points that keep a
  fixed volume; the ball's place and speed are only their average. Cars shove the points they touch, bog down as they
  sink in, and lose the speed the goo gains. Keep it that way: no `hit`, `bounce` or kick for goo, and no fake wobble in
  `art.js`. Knobs: `hold` (lower is runnier), `mass`, `thick`, `bog`, `grip`.
- Modes are the `BALLS` table in `sim.js`. The other balls are a skin of 162 sprung points round a middle that does the
  travelling: `jiggle()` moves the skin, `splat()` flattens it on floor and walls, `wrapRound()` folds it round cars.
  `sticky` glues to them, `hops` jumps by itself.
