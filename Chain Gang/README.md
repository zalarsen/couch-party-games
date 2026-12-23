# Chain Gang

Co-op platformer race for 4–64 phones. Players are paired in join order and tied together by a stretchy rope. Every pair runs the same course. Each stage the slowest pairs are cut; cut and finished players "bonk" (drop an anvil on) the leaders. The first pair home in the final stage wins. An odd player gets a CPU buddy.

- Phone: left stick runs, button 0 jumps, button 2 bonks (generic Joinstick controller).
- Run: `python3 serve.py --game chain`. Test without phones: `?demo=12` (CPU players), `&fast=4`, `&stage=3`, `?lobby=40`. Keyboard: arrows/Space, A/D/W, Q bonk.
- Engine: `sim.js` (pure, deterministic). Tests: `node tests/sim.test.js`; CPU full games `node tests/bots.js [games] [players]`; what kills bots `node tests/deaths.js [seed]`.
- 40+ players: raise `maxPhoneConnections` in `phone-controllers/room-capacity.js` (set to 64), reinstall `joinstick`, and prefer a local relay on the venue network. See `phone-controllers/loadtest/README.md`.
