# Control Room

A first-person 3D co-op game for 1–8 players: keep an amusement park running while it falls apart.

## Parks (menu: Park, or `?map=`)

- **Midnight Pier** (`pier`): moving walkways and open water.
- **Frostbite Peak** (`frost`): ice that keeps you sliding, cliff walls and chairlift pads.
- **Lost Temple** (`temple`): a maze, a river with three bridges and mud.
- **Starport Zero** (`orbit`): sealed sectors and color-matched teleporters.

The chosen park turns slowly on the TV behind the menu.

## Two ways to play (menu: Screens)

- **Phone screens** (default): first person on each phone (left stick walks, right stick or swipe looks). The TV is the command board: the whole park turning, pop-ups over every problem, and what each worker should do next. Keyboard and gamepad players get a first-person inset.
- **Split screen**: first person on the TV, one view per player, with the park turning in any spare tile. Phones are the sticks, and show the map, plan and lever codes. Without any phone this is always used. `?view=split` preselects it.

Every worker has a numbered plan, a yellow trail and pillar to the next spot, an arrow with the distance, and buttons that say what they will do.

## Testing

`node "Control Room/tests/sim.test.js"` checks the rules and runs simple bot crews of 1, 2, 4 and 8.

To try it on one computer: start the relay (`npm start --prefix phone-controllers`, restart it if it was already running) and `python3 serve.py --joinstick http://127.0.0.1:3000`. Open the invite link in another window to get a phone screen. WASD walks, arrows turn; Space, B, X, H and P play on the host window.

## Files

`maps.js` the four parks, `sim.js` rules and path finding (no drawing; also builds each phone's picture), `art.js` three.js drawing shared by the TV and phones, `game.js` screens and input, `audio.js` sound, and `phone-controllers/public/phone/control-controller.js` for the phone.

The phone picture goes through the relay about 12 times a second and must stay under its 8 KB frame limit (tested).
