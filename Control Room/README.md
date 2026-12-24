# Control Room

A 3D co-op game for 1–8 players: keep an amusement pier running while it falls apart.

## Two ways to play (menu: Screens)

- **Phone screens** (default): the TV is the command board (whole pier, pop-ups over every problem, rating, crew and radio log). Each phone shows the park around its own worker, under see-through controls. Anyone on a keyboard or gamepad gets a small view in the board's lower left.
- **Split screen**: the TV has one follow camera per player, and a spare tile shows the whole pier. Phones hold the map and lever codes. Without any phone this is always used. `?view=split` preselects it.

## Testing

`node "Control Room/tests/sim.test.js"` checks the rules and runs simple bot crews of 1, 2, 4 and 8.

To try it on one computer: start the relay (`npm start --prefix phone-controllers`, restart it if it was already running) and `python3 serve.py --joinstick http://127.0.0.1:3000`. Open the invite link in another window to get a phone screen. Arrows, Space, B, X, H and P play on the host window.

## Files

`sim.js` rules (no drawing; also builds each phone's picture), `art.js` three.js drawing shared by the TV and phones, `game.js` screens and input, `audio.js` sound, and `phone-controllers/public/phone/control-controller.js` for the phone.

The phone picture goes through the relay about 12 times a second and must stay under its 8 KB frame limit (tested).
