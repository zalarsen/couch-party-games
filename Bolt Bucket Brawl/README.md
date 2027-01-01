# Bolt Bucket Brawl

Two teams bolt junk onto robots, then the robots crash into each other. First to three rounds.

- **Draft (15 s a turn):** take turns picking parts from a shared table, in snake order. The side that is behind picks first and gets one extra.
- **Rarity:** every part has one rarity (Common, Rare, Epic or Legendary). There are 108 draftable parts: 25 Common, 34 Rare, 32 Epic and 17 Legendary. The odd ones are Legendary: Death Ray, Pocket Black Hole, Upside-Down Button, Swap-o-Tron, Duck Call, Trash Panda, Pet Storm Cloud, Bedsheet Ghost, Reverse Card, Photocopier, Pair of Portals, Nine Lives Cat, Stolen Remote, Magic Wand, Pause Button, Scales of Justice and Big Red Button.
- **Once a fight:** Packed Lunch, Scales of Justice and Big Red Button fire once; Duct Tape, Ejector Seat and Nine Lives Cat save you once. Super versions get two. A used-up part is faded and crossed out.
- **Only for now:** a Mystery Crate becomes a random part, and a Magic Wand turns a gadget into a chicken, for that fight only. Your bench keeps what you bolted on.
- **Super rare:** in 40% of rounds one card on the table is a super version of its part: at least double health, double damage and reload speed, and many go further (launchers fire three at once). It glows through the rainbow and wears a star.
- **Stats:** the draft shows health, weight, damage, reload and speed.
- **Party box:** the Parts button in the menu switches any part in or out of the draft. The screen remembers it.
- **Fan power:** add `?fan=5` to the game's or lobby's address (0 to 25, normally 1).
- **Know your junk:** the highlighted part plays a short cartoon of what it does, with Tough, Punch and Weight bars. On a phone, tap a card to see it and tap again to take it.
- **Build (45 s):** click or tap one of your parts, then a square next to another part on a 7×5 bench (or drag it there), on your phone or with the mouse on the TV. The phone has buttons to choose which of A, B, X or Y fires it, to turn it and to toss it. With a gamepad: stick and A, Y for the fire button, X to turn, B to toss.
- **Modes:** Team Versus, Double Trouble (two bots a side), 4-Bot Free-for-All, or co-op Boss Rush (three bosses, three tries). First to 1, 3 or 5.
- **Phones:** tap a card to draft it; in the brawl each button shows the picture and name of what it fires.
- **Wear and tear:** after round 2 each player bot takes one random hit (never the core) before the draft, and two from then on. A part holding others on is a quarter as likely to be picked, and takes them with it. Bot by bot, a highlight circles the parts, locks on, and blows them off. In Free-for-All the bots also move one spot along every round.
- **Arenas:** Junkyard, The Moon, Ice Rink, Mount Scrap, Pinball Alley, Lava Sumo. The next one is shown while you build.
- **Chaos:** meteor shower, chicken rain, beach ball, turbo fuel or glass bots.
- **Sabotage:** anvils, chickens, bombs, the wrench, the Parking Boot and the Kick Me Sign can go on either bot.
- **Fight (30 s):** rigid-body crashes with real momentum, grip and tumbling. Bots charge, back off and charge again. Your stick steers the wheels you placed and swivels your guns, cannons and throwers to point where you push (melee weapons stay as you bolted them) (a gamepad's right stick aims on its own); A, B, X and Y fire the gadgets you put on them.
  The walls close in at 15 s. Lose your core and you lose; otherwise more core and body left wins.
- An empty team is run by a CPU, so one person can play.

`sim.js` is the rules and physics (no DOM), `art.js` the painting and effects, `audio.js` the synthesised sound, `game.js` the flow, input and screens. The phone screen is `phone-controllers/public/phone/bots-controller.js`. Test: `node --test "Bolt Bucket Brawl/tests/sim.test.js"`.
