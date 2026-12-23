# Shove Royale

Top-down last-blob-standing battle royale for 8-64 phones on one TV. Everyone is a round blob on a floating disc; the outer rings crumble on a timer; fallen players become ghosts who drop meteors near the leaders. Three rounds, points for placement (winner 5, top 10% 3, top 25% 1) plus 1 per kill.

Controls: stick rolls, A (button 0) shoves in a cone (wobbling blobs fly farther), X (button 2) dashes (3 s cooldown, ramming hits harder). Ghosts press A to call a meteor (warning ring 1.2 s, then a shockwave that never kills by itself). Keyboard: arrows + Space + Shift, or WASD + F + G.

Files: `sim.js` (deterministic engine, `window.shove` / `module.exports`), `art.js` (canvas), `audio.js`, `game.js` (UI and flow), `style.css`.

URL flags: `?demo=N` runs N CPU bots (skips the lobby), `?lobby=N` previews a roster, `?fast=2..8` speeds the sim, `?seed=N`, `?intro` shows the intro in demo mode.

Tests: `node tests/sim.test.js`, and `node tests/bots.js [games] [players]` plays full CPU matches (8, 24, 64 by default) and prints round lengths and bot-strategy win counts.
