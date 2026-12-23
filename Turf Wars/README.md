# Turf Wars

Team paint rush for 8–64 phones. Players are split by join order into 2 teams (under 12 players), 3 (under 32) or 4, each with a funny name, an icon, a colour and a pattern. Everyone runs a tiny painter over one big tile grid; the tiles under you (and a small brush that grows with a streak) turn your team colour, flipping other teams' tiles instantly. Rounds are 75 s with a 10 s Frenzy at the end (bomb cooldowns recharge twice as fast). Best of 3 on three layouts (open, pillars, rivers with bridges, shuffled per match). Gold power tiles give the grabbing team a 6 s speed bonus. The champion team's top painter is MVP, and the player with the most bombs is "most chaotic".

- Phone: left stick runs, button 0 boosts (about 4 s cooldown, wide trail), button 2 bombs (radius 4, about 14 s cooldown, 0.6 s warning ring). Different teams bump each other, nobody dies.
- Run: `python3 serve.py --game turf`. Test without phones: `?demo=N` (N CPU painters, up to 64), `&fast=4`, `&secs=20` (shorter rounds), `&intro=1`, `?lobby=40` (fake lobby). Keyboard: arrows + Space + Q, or WASD + F + E.
- Teams are padded with CPU buddies so they are even. A phone that disconnects or sends no input for 15 s is played by a CPU until it moves again.
- Engine: `sim.js` (pure, deterministic, fixed 1/60 step; tiles changed since the last draw are listed in `s.dirty`). Tests: `node tests/sim.test.js`; full CPU games `node tests/bots.js [games] [players...]` (default 8, 24, 64; checks termination, 75 s rounds and that no team wins over 40% of 3-team games).
