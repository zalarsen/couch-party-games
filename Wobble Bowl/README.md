# Wobble Bowl

Silly car soccer for 1–8: toasters, tubs, ducks, hot dogs, shoes and cheese wedges shove a jelly ball into two hungry goals.

| File | What it holds |
| --- | --- |
| `sim.js` | Rules, physics and CPU drivers. No DOM. `ARENA`, speeds and forces are the knobs to play with. |
| `art.js` | three.js scene, rides, cameras, effects. |
| `audio.js` | Synthesised sound and music. |
| `game.js` | Controllers, menus, HUD. |

## Phones and the TV

Up to 8 drive (4 a side); extra phones watch. With **Camera: Phone screens**, the TV shows the whole pitch and each phone shows a chase view behind its own ride. A player can switch their phone to "Watch the TV instead". The phone code is `phone-controllers/public/phone/wobble-controller.js`; the TV side is `publishPhones()` in `game.js`. A local relay must be restarted after changing `sim.js` or `art.js`, because it reads them once at start.

Test: `node --test "Wobble Bowl/tests/sim.test.js"`

## The soft-body plan

Today the ball and rides collide as rigid spheres. The jelly look is a damped spring (`squish`, `squishV`) that `sim.js` kicks on impact and `art.js` turns into squash and ripple. To make it really soft:

1. Give the ball a mass-spring (or position-based) particle shell in `sim.js`, and collide cars with its particles instead of `b.r`.
2. Have `art.js` copy particle positions into the ball's vertices in place of the squash maths.
3. Repeat for rides with a few particles each. `substep` already runs at a fixed 120 Hz, which soft bodies need.
