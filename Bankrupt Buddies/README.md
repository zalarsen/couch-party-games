# Bankrupt Buddies

A silly card battler for 2-4 players, about 10 minutes. Everybody starts rich. Everybody is trying to make everybody else broke. Last solvent player wins.

The TV shows the board, everyone's cash and assets, the play-by-play and the attack/defense stage. Each phone is a private hand: pick a card, pick a target, and defend when the timer pops.

## Run it
- `python3 serve.py --game bankrupt` from the repo root, then open the TV page and join with phones (QR on the lobby screen).
- No phones? Press Enter in the lobby to start with CPUs. `?demo=1` starts a 4-CPU game, `?fast=4` runs it faster.

## Rules
- Everyone starts with $1,000-ish and 5 cards. Hit $0 and you are out.
- Your turn: payday (income, debts, audit), draw 2, then play up to 2 cards. Attacks cost cash to play.
- **Attacks** open a 9-second response window for the target: play a defense from your phone (block, reduce, reflect, redirect, counter-steal, dodge) or take it.
- **Assets** (3 slots) pay every payday and can be wrecked or seized. **Utilities** act right away.
- Escalation ends the game on time: inflation grows attack damage, living costs shrink income, a market event hits every round, and the Great Audit (sudden death) drains everyone every payday.
- A phone that misses two timers or disconnects goes on autopilot until the player taps again. Simultaneous bankruptcies: the least-negative cash wins; an exact tie is a shared win.

## Files
`cards.js` card data, `sim.js` rules engine (no DOM), `game.js` TV, `art.js`/`audio.js`/`style.css`, `tests/`. The phone UI is `phone-controllers/public/phone/bankrupt-controller.js`. `DESIGN.md` is the contract.

## Tests and balance
- `node --test "Bankrupt Buddies/tests/sim.test.js"` engine, data and hidden-info checks.
- `node "Bankrupt Buddies/tests/bots.js" 150` game length by player count (median about 9-11 minutes).
- `node "Bankrupt Buddies/tests/balance.js" 500` strategy win rates and per-card lift.
- `node "Bankrupt Buddies/tests/readme-cards.js"` regenerates the card list below.

## Cards

### Attacks (46)

| Card | Rarity | Cost | What it does |
|---|---|---|---|
| 🦈 Hostile Takeover (Polite) | legendary | $120 | They lose $300. Seize their best asset. |
| 🪙 Crypto Rug Pull | uncommon | $80 | Steal $220. |
| 📞 Margin Call | common | $60 | They lose $180. |
| 🧾 Surprise Tax Audit | common | $50 | They lose 15% of their cash (max $250). |
| 🍋 Short Squeeze | uncommon | $90 | They lose 20% of their cash (max $350). |
| 🔺 Totally Legal Pyramid | rare | $70 | They lose $90 each payday for 3 paydays. You gain $50. |
| 🥪 NFT of a Sandwich | common | $40 | They lose $140. |
| 📊 Synergy Workshop | common | $30 | They lose $80. One fewer play next turn. |
| 🤫 Hot Tip From a Guy | rare | $100 | 30% it backfires: you lose $200 instead. Steal $300. |
| 📉 Flash Crash | legendary | $150 | Everyone else: Each loses $250. You lose $100. |
| 🐋 Whale Dumps Everything | uncommon | $60 | Hits the richest rival: They lose 12% of their cash (max $300). |
| 🔁 Subscription Creep | common | $40 | They lose $50 each payday for 3 paydays. |
| 🏦 Leveraged Buyout | rare | $110 | Steal 20% of their cash (max $400). |
| 🐻 Bear Raid | uncommon | $70 | Everyone else: Each loses $110. |
| 🦝 Raccoon Repossesses Car | common | $60 | They lose $170. |
| 💒 Surprise Wedding You Fund | uncommon | $90 | Everyone else: Each loses $150. |
| 🍞 Sourdough Sues You | rare | $80 | They lose $60 each payday for 4 paydays. |
| 🪿 Goose Claims Your Lawn | common | $70 | Wreck an asset. |
| 🎙️ Cousin's Podcast Funding | common | $40 | Steal $130. |
| ☔ Roof Springs a Leak | common | $60 | They lose $200. |
| 🛋️ Roommate Sells Your Couch | common | $40 | Steal $140. |
| 🎱 Grandma's Bingo Debt | uncommon | $70 | Steal 12% of their cash (max $250). |
| 🐱 Flood of Kittens | common | $40 | Discard 2 random cards. |
| 📬 Strongly Worded HOA Letter | uncommon | $60 | They lose $40 each payday for 3 paydays. One fewer play next turn. |
| 🎟️ Rumor You Won the Lottery | rare | $70 | Hits the richest rival: They lose 15% of their cash (max $300). |
| 🪵 Termite Convention | uncommon | $70 | Wreck an asset. They lose $100. |
| 🏷️ Double-or-Nothing Garage | rare | $80 | 35% it backfires: you lose $150 instead. Steal $280. |
| 🏝️ Group Trip You Planned | rare | $100 | Everyone else: Each loses $180. You lose $60. |
| 🐐 Goat Takes Over the House | legendary | $130 | They lose $250. Wreck 2 assets. |
| 🥐 Free Timeshare Brunch | uncommon | $70 | They lose $160. Discard 1 random card. |
| 🪧 Goose Union Strike | common | $50 | They lose $120. One fewer play next turn. |
| 🤖 Haunted Roomba | common | $40 | They lose $90. Discard 1 random card. |
| 🤡 Mime Flash Mob | common | $70 | Everyone else: Each loses $90. |
| 🚁 Neighbor's Drone Bill | common | $50 | Steal $125. |
| 🏔️ Overdraft Fee Avalanche | common | $55 | They lose $165. |
| 🧦 Sock Thief Syndicate | common | $30 | Discard 2 random cards. |
| 🪴 Houseplant Emancipation | uncommon | $60 | They lose $45 each payday for 3 paydays. |
| 🛋️ Couch Takes You to Court | uncommon | $70 | Steal 12% of their cash (max $240). |
| 🧸 Toddler Hedge Fund | uncommon | $70 | Hits the richest rival: They lose 14% of their cash (max $280). |
| 🐕 $WOOF Meme Stock | uncommon | $40 | 25% it backfires: you lose $120 instead. Steal $190. |
| 🎂 Fruitcake Lawsuit | uncommon | $60 | Hits the richest rival: They lose $150. Discard 1 random card. |
| 🏚️ Cursed Timeshare | rare | $90 | They lose $80 each payday for 3 paydays. Wreck an asset. |
| 🧮 Sentient Spreadsheet | rare | $90 | They lose $200. Discard 1 random card. |
| 💃 Interpretive Dance Audit | rare | $80 | Everyone else: Each loses 8% of their cash (max $200). |
| 👻 Haunted Mortgage | legendary | $130 | Hits the richest rival: They lose 20% of their cash (max $450). Wreck an asset. |
| 🎪 Parade of Clowns Invoice | legendary | $140 | Everyone else: Each loses $190. Discard 1 random card. You lose $70. |

### Defenses (28)

| Card | Rarity | Cost | What it does |
|---|---|---|---|
| 🏝️ Cousin's Offshore Account | common | $20 | Block it. Answers finance attacks. |
| 🔍 Actually Read the Terms | common | $25 | Block it. Answers finance attacks. |
| 🗑️ Frantic Paper Shredder | common | $10 | 60% chance to block it. Answers finance attacks. |
| 🛑 Stop-Loss Order | common | $15 | Take 50% less. Answers finance attacks. |
| 🐚 Shell Company of Shells | uncommon | $40 | Pass it to another player. Answers finance attacks. |
| 🪞 Mirror Portfolio | rare | $50 | Bounce 60% of it back. Answers finance attacks. |
| 🪝 Clawback Clause | uncommon | $40 | Block it and steal $120. Answers finance attacks. |
| 🕵️ Suspiciously Good Alibi | common | $20 | Block it. Answers life attacks. |
| 🐍 Moat Full of Eels | uncommon | $40 | Block it. Draw 1. Answers life attacks. |
| 🔕 Ignore the Doorbell | common | $0 | 65% chance to block it. Answers life attacks. |
| 🏠 Sorry, Wrong Address | uncommon | $30 | Pass it to another player. Answers life attacks. |
| 🥘 Casserole Diplomacy | common | $10 | Take 50% less. You gain $30. Answers life attacks. |
| 🔄 Reverse Bingo Card | rare | $60 | Bounce it back at the attacker. Answers life attacks. |
| 🪃 Guilt Trip Boomerang | uncommon | $30 | Block it and steal $100. Answers life attacks. |
| ⚖️ Raccoon in a Lawyer Suit | uncommon | $60 | Block it. Answers any attack. |
| ⚰️ Fake Death Notice | uncommon | $50 | Take 75% less. Draw 1. Answers any attack. |
| 🏜️ Pocket Sand Pivot | rare | $70 | Block it and steal $150. Answers any attack. |
| ☯️ The Full Mirror of Karma | legendary | $90 | Bounce it back at the attacker. You gain $80. Answers any attack. |
| 🫧 Bubble-Wrap Fortress | common | $20 | Take 60% less. Answers life attacks. |
| 📟 I'm Not Here Machine | common | $10 | 55% chance to block it. Answers any attack. |
| 🦀 One-Crab Offshore Island | common | $10 | 65% chance to block it. Answers finance attacks. |
| 🧦 Audit-Proof Sock Drawer | common | $15 | Take 50% less. You gain $20. Answers finance attacks. |
| 👯 Decoy Twin | uncommon | $40 | Pass it to another player. Answers life attacks. |
| 🦙 Emotional-Support Llama | uncommon | $35 | Block it. Draw 1. Answers life attacks. |
| 🧑‍🤝‍🧑 Cloned Accountant | uncommon | $45 | Pass it to another player. Answers any attack. |
| 🦔 Hedgehog Hedge | rare | $50 | Block it and steal $160. Answers finance attacks. |
| 🦢 Bouncer Swan | rare | $55 | Bounce 80% of it back. Answers life attacks. |
| 🧖 Witness Protection Spa | legendary | $80 | Block it. You gain $60. Draw 1. Answers any attack. |

### Assets (15)

| Card | Rarity | Cost | What it does |
|---|---|---|---|
| 🍋 Lemonade Stand | common | $60 | Earns $48 each payday. |
| 🎰 Vending Machine of Mystery | common | $70 | Earns $58 each payday. |
| 📦 Storage Unit Auction Haul | common | $70 | Earns $62 each payday. |
| ⛳ Backyard Mini Golf | common | $80 | Earns $60 each payday. |
| 🚚 Haunted Food Truck | uncommon | $90 | Earns $65 each payday. Take 15% less money damage. |
| 🐝 Aggressive Bee Hotel | uncommon | $80 | Earns $55 each payday. Attackers pay $20 to target you. |
| 🧺 Laundromat of Secrets | uncommon | $90 | Earns $65 each payday. Draw 1 extra card each payday. |
| 🧑‍💼 Army of Unpaid Interns | rare | $110 | Earns $80 each payday. +1 play each turn. |
| 🕊️ Pigeon Stock Exchange | legendary | $130 | Earns $90 each payday. |
| 👻 Haunted Vending Machine | common | $75 | Earns $62 each payday. |
| 🏝️ Crab Island Resort | common | $80 | Earns $60 each payday. |
| 🪱 Competitive Worm Farm | common | $60 | Earns $45 each payday. |
| ⛵ Food Truck That Is a Boat | uncommon | $90 | Earns $65 each payday. |
| 🦙 Llama Car Wash | rare | $110 | Earns $75 each payday. Take 15% less money damage. |
| ☁️ Rent-a-Cloud Company | legendary | $150 | Earns $68 each payday. Draw 1 extra card each payday. |

### Utilities (16)

| Card | Rarity | Cost | What it does |
|---|---|---|---|
| 🧥 Cash in Old Coat | common | $0 | You gain $150. |
| 📚 Library Card Binge | common | $20 | Draw 2. |
| 🧼 Expense Report Laundry | common | $20 | Clear your debts and freeze. |
| 🥤 Questionable Energy Drink | uncommon | $40 | 1 extra play this turn. |
| 🔭 Binoculars From Dad | uncommon | $10 | Secretly see their hand. |
| 🍿 Bribe the Snack Guy | uncommon | $0 | Give them $100. Draw 2. |
| 💸 Totally Fair Payday Loan | rare | $0 | Get $400 now, then pay $110 each payday for 4 paydays. |
| 🛋️ Sofa Cushion Jackpot | common | $0 | You gain $130. |
| 😴 Productive Nap | common | $10 | Draw 1. You gain $40. |
| 🥤 Fresh Start Smoothie | common | $25 | Clear your debts and freeze. You gain $40. |
| ⌚ Borrowed Time Watch | uncommon | $30 | 1 extra play this turn. Draw 1. |
| ☎️ Gossip Hotline | uncommon | $10 | Secretly see their hand. Draw 1. |
| 🧁 Guilt-Trip Bake Sale | uncommon | $10 | Steal $70. |
| 🌧️ Cousin's Rainy Day Loan | rare | $0 | Get $300 now, then pay $85 each payday for 3 paydays. |
| 🚨 Fire Alarm Drill | rare | $20 | Discard 1 random card. Draw 1. |
| 👵 Eccentric Aunt's Will | legendary | $40 | You gain $260. Draw 2. |

### Market events (12)

| Card | Rarity | Cost | What it does |
|---|---|---|---|
| 📉 Market Crash | common | $0 | They lose 10% of their cash (max $200). |
| 🐂 Bull Run | common | $0 | You gain $150. |
| 🧮 Tax Day | common | $0 | The richest pays the poorest $200. |
| 🐦 Pigeon Plague | common | $0 | Discard 1 random card. |
| 📰 Tabloid Exposé | common | $0 | Richest player: They lose 10% of their cash (max $300). |
| 📺 Charity Telethon | common | $0 | Poorest player: You gain $300. |
| 🍞 Bread Costs a Yacht | common | $0 | Inflation +15%. |
| 🥞 Surprise Group Brunch | common | $0 | They lose $80. |
| 🚓 Parking Ticket Parade | common | $0 | They lose 6% of their cash (max $120). |
| 🍕 Free Pizza Friday | common | $0 | You gain $70. Discard 1 random card. |
| 🛥️ Yacht Stuck in a Canal | common | $0 | Richest player: They lose $220. |
| 🤸 Rates Do a Backflip | common | $0 | Inflation +10%. |
