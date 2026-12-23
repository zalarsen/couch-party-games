# Synergize (step 1: joining and movement)

A 4-player co-op platformer for a presentation on the 6th habit (Synergize). The laptop shows the game; four phones are the controllers through the Joinstick relay.

- `sim.js` pure engine (`window.synergize` / `module.exports`): movement, one-way character stomps, checkpoints, seat roster. `node tests/sim.test.js`.
- `art.js`, `audio.js`, `game.js`, `style.css`: drawing, sound, lobby and input.
- Phone pad: `phone-controllers/public/phone/synergize-controller.js` + `.css` (wired in `pad.js`, `profiles.js`, `joinstick-host.js`, `build-site.py`).

Phone to TV: stick x axis = left/right, button 0 = jump, button 2 = ability. TV to phone: `{synergize: {c: character}}`; phone to TV: `{synergize: {name}}`.

Keyboard test mode: `?keys=1`, or press any game key when no phone is connected. 1-4 pick a character, arrows or A/D run, W/Up/Space jump, E/Shift ability. `N` is reserved for skip-section. Esc pauses.

Open it from the launcher (phones need the room). Opening `/Synergize/` directly works with the keyboard only.
