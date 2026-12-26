# Bolt Bucket Brawl

Two teams bolt junk onto robots, then the robots crash into each other. First to three rounds.

- **Build (40 s):** grab a part from the shared party box, then bolt it next to another part on your 7×5 bench.
  Each team gets at least three parts a round; the team that is behind gets one extra. Bots keep growing between rounds.
- **Modes:** Team Versus, or co-op Boss Rush (three bosses, three tries). First to 1, 3 or 5.
- **Arenas:** Junkyard, The Moon, Ice Rink, Mount Scrap, Pinball Alley, Lava Sumo. The next one is shown while you build.
- **Chaos:** meteor shower, chicken rain, beach ball, turbo fuel or glass bots.
- **Sabotage:** anvils, chickens, bombs and the wrench can go on either bot.
- **Fight (30 s):** rigid-body crashes with real momentum, grip and tumbling. Bots charge, back off and charge again. Your stick steers the wheels you placed; A fires your gadgets.
  The walls close in at 15 s. Lose your core and you lose; otherwise more core and body left wins.
- An empty team is run by a CPU, so one person can play.

`sim.js` is the rules and physics (no DOM), `art.js` the painting and effects, `audio.js` the synthesised sound, `game.js` the flow, input and screens. Test: `node --test "Bolt Bucket Brawl/tests/sim.test.js"`.
