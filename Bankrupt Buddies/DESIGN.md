# Bankrupt Buddies: design contract

A silly, strategic card battler for 2-4 players. Everybody starts rich. Everybody is trying to make everybody else broke. Last solvent player wins. Target length is about 10 minutes.

Key: `bankrupt`. Folder: `Bankrupt Buddies/`. Shared screen (TV) is the board. Each phone is a private hand.

## Rules

**Setup.** 2-4 seats, humans on phones, CPUs fill empty seats (at least 3 seats by default). Everyone starts with **$1,000** and 5 cards (always at least one attack and one defense). One shared draw pile; the discard pile reshuffles when the pile runs out. Seat order is random.

**Bankrupt** means cash is $0 or less once an attack/effect has fully resolved. A bankrupt player is out. Last solvent player wins. If everyone left goes bankrupt at the same resolution, the one with the least negative cash wins; an exact tie is a shared win.

**A turn.**
1. *Payday.* Collect income: base income plus each asset's income. Pay any debts (dot statuses) that tick. Draw 2 cards (3 if you are the poorest player after round 2). Hand limit 7: extra cards are sold for scraps ($40 each).
2. *Main phase.* Play up to **2 cards** (a few cards change this). Each card costs cash when played ("legal fees"). 30 seconds (40 in rounds 1-2). Pass any time.
   - **Attack** cards pick a target (or hit everyone, or auto-target the richest). Playing one opens a **response window**.
   - **Asset** cards go onto your table (max 3). They earn income each payday and can be wrecked or seized.
   - **Utility** cards do something right now to you (gain, draw, cleanse, peek, an extra play, a loan).
3. *Response window.* The target's phone shows the incoming attack and only the defense cards that can answer it. They pick one or take it on the chin. 9 seconds (bots answer in 1-3). One defense per attack. Area attacks open one window for all targets at once. If nobody holds a valid defense the window still lasts about a second so it leaks nothing.
4. *Resolve.* Defense applies, damage lands, the TV shows it and the log gets a joke. Then the attacker continues until their plays run out or they pass.

**Defense** cards are played from the hand in response, never on your turn. They cost cash when played too (some cost nothing).

**Escalation (this is what ends games on time).**
- **Inflation:** from round 4, all attack money amounts are multiplied by `1 + 0.12 x (round - 3)`, capped at 2.5. Public on the TV.
- **Cost of living:** from round 7, base income drops $10 per round, down to $0.
- **Market events:** at the start of every round from round 3, one public event card is revealed (crash, bull run, tax day...).
- **The Great Audit (sudden death):** from round 11, every payday also costs $150 x (round - 10).

**AFK and disconnects.** A phone that misses two timers in a row, or disconnects, goes on *autopilot*: a CPU plays that seat until the player taps their phone again.

## Economy numbers (start values; balance work tunes them in `sim.js` `CONFIG`)
Start cash 1000. Base income 120. Asset income 40-90. Attacks mostly 100-350 (times inflation), cost 0-120 to play.

## Card model (`cards.js`)

```js
{
  id: 'rug-pull',                 // unique kebab-case
  name: 'Crypto Rug Pull',        // max 26 chars, funny
  type: 'attack',                 // attack | defense | asset | utility | event
  rarity: 'uncommon',             // common | uncommon | rare | legendary
  cost: 80,                       // cash paid when played (0 allowed)
  tags: ['finance'],              // attacks: 'finance' and/or 'life'. Defenses use `answers`.
  target: 'one',                  // attacks: one | all | richest. utility: self | one | all. asset/defense/event: omit
  fx: [ ... ],                    // see the op list below, applied in order
  icon: '🪙',                     // one emoji (shown huge on the card)
  flavor: 'It was always a pile of rocks.', // max 70 chars, funny, one line
  quip: '{t} is now the proud owner of a very expensive JPEG.', // log line when it lands. Placeholders {a} {t} {n} (n = main $ amount)
  // defenses only:
  answers: ['finance'],           // or ['any'] or ['life'] (what kind of attack it can answer)
  // assets only: income, perk
  income: 60, perk: 'armor15',    // perk optional: draw1 | thorns20 | armor15 | play1
  copies: 2,                      // optional override of copies in the deck
}
```

Rules text is generated from `fx` by `sim.rulesText(card)` so it never lies. Do not write rules text in the data.

### Effect ops
Attack `fx` (applied to the defender `t`; for `target:'all'` once per defender; `scale` means multiplied by inflation):
- `{op:'dmg', n:200}` t loses n (scaled)
- `{op:'pct', pct:15, max:300}` t loses pct% of their cash, at most max (scaled)
- `{op:'steal', n:150}` t loses n (scaled), attacker gains what was actually lost
- `{op:'stealPct', pct:10, max:250}` as above using a percentage
- `{op:'dot', n:60, turns:3}` t loses n (scaled when applied) at the start of each of their next `turns` paydays
- `{op:'wreck', n:1}` destroy n of t's assets (random). `{op:'seize'}` take one asset (best) if the attacker has room, else it is destroyed
- `{op:'discard', n:2}` t discards n random cards
- `{op:'freeze'}` t has one fewer play on their next turn (minimum 1)
- `{op:'gamble', chance:0.4, n:150}` with that chance the attacker loses n instead of the rest of the fx landing (backfire)
- `{op:'recoil', n:60}` attacker also loses n
- `{op:'gainSelf', n:50}` attacker gains n (a sweetener, not scaled)
- `{op:'drawSelf', n:1}` attacker draws n

Defense `fx` (one of these primary ops plus optional extras):
- `{op:'block'}` the attack does nothing
- `{op:'reduce', pct:50}` all money loss from the attack is reduced by pct%
- `{op:'reflect', pct:100}` the attack's effects hit the attacker instead (at pct% for money amounts); attacker gets no defense
- `{op:'redirect'}` defender picks another player (not themselves); that player takes it (no defense). Needs a target
- `{op:'counter', n:120}` block, and steal n from the attacker
- `{op:'dodge', chance:0.6}` that chance to block, otherwise nothing happens
- extras: `{op:'gainSelf', n:}` and `{op:'drawSelf', n:}` (the defender is "self")

Utility `fx` (played on your turn, `target:'self'` unless it hits someone):
`gainSelf`, `drawSelf`, `{op:'cleanse'}` (removes your debts and freeze), `{op:'plays', n:1}` (extra plays this turn), `{op:'peek'}` (privately see one opponent's hand on your phone, needs `target:'one'`), `{op:'loan', n:400, repay:120, turns:4}` (gain n now, then lose `repay` at each of your next `turns` paydays), `{op:'give', n:100}` (you give n to the target; for politics and bribery: pair with `drawSelf`), and any attack op with `target:'one'`/`'all'` (a utility may be a mild attack but it opens no response window and cannot be defended).

Event `fx` (public, hits every living player unless `scope` says otherwise): `{op:'dmg', n}`, `{op:'pct', pct, max}`, `{op:'gainSelf', n}` (everyone gains), `{op:'discard', n}`, `{op:'transfer', from:'richest', to:'poorest', n}`, `{op:'inflate', n:0.1}` (extra inflation), plus `scope:'richest'` or `scope:'poorest'` on the card to restrict the other ops.

### Balance targets (the QA pass checks these)
- About 72 unique cards: ~30 attack, ~18 defense, ~9 asset, ~9 utility, ~8 event (events are in their own deck and do not count toward the draw deck).
- Money attacks average 150-250 dmg before inflation and about 70 cost.
- A defense should answer about 40% of attacks a player faces. A hand has about 1.5 defenses.
- Rarities: common copies 3, uncommon 2, rare 1, legendary 1. Rare/legendary are stronger but not game-winning alone.
- No card in the top 5 by win-rate contribution may exceed 1.4x the average.

## Engine API (`sim.js`, plain JS that runs in node and in the browser, no DOM)

```js
const sim = require('./sim.js');            // browser: window.bankrupt
const state = sim.create([{id:'p0', name:'ZACH', color:'#ffd166', cpu:false}, ...], {random, deck?});
const events = sim.step(state, dt);         // seconds; runs timers, CPU decisions, resolution beats. Returns new events
sim.command(state, 'p0', {t:'play', uid, target?}) // {ok, error}
sim.command(state, 'p0', {t:'respond', uid?, target?}) // uid omitted = take it
sim.command(state, 'p0', {t:'end'})                   // pass the rest of the turn
sim.setAuto(state, 'p0', true)              // autopilot (AFK / disconnect)
sim.lens(state, 'p0')    // private view for that phone: hand, window, etc. (JSON)
sim.view(state)          // public view for the TV (JSON-safe)
sim.rulesText(card), sim.CONFIG, sim.CARDS
```

`state.phase`: `'deal' | 'payday' | 'main' | 'window' | 'resolve' | 'bankrupt' | 'endturn' | 'over'`.
`state.log` is the play-by-play (strings, newest last); each event also carries `line` (the same text).

Event kinds (all have `t`, many have `id`): `round`, `inflation`, `event`, `turn`, `payday`, `draw`, `play`, `window`, `defend`, `hit`, `steal`, `gain`, `block`, `reflect`, `redirect`, `asset`, `wreck`, `status`, `scraps`, `bankrupt`, `over`.

## Phone messages (`{bankrupt: {...}}` from the phone, `bankrupt` describe payload to the phone)
Phone to TV: `{t:'play', uid, target}`, `{t:'respond', uid, target}`, `{t:'end'}`, `{t:'ready'}` (lobby/rematch), `{t:'back'}` (return to lobby when over). Phone to phone: nothing.
TV to phone: `sim.lens(...)` for each seat, plus `{phase:'lobby'|'rules'|'play'|'over', ...}` wrappers around it.

## Files and owners
- `cards.js` (card writer). `sim.js` + `tests/` (engine + QA). `index.html`, `game.js`, `art.js`, `audio.js`, `style.css` (TV). `../phone-controllers/public/phone/bankrupt-controller.js` (+ small hooks in `pad.js`, `pad.css`, `profiles.js`) (phone). `README.md`.
