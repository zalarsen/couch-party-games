// Run: node "Masquerade/tests/sim.test.js"
const assert = require('node:assert');
const sim = require('../sim.js');

let n = 1;
const random = () => (n = (n * 9301 + 49297) % 233280) / 233280;
const solids = [...sim.STATIONS, ...sim.PILLARS].filter(o => o.solid);

// Forty guests, forty different costumes.
const game = sim.create([{id: 'a'}], {random});
assert.strictEqual(game.guests.length, 40);
assert.strictEqual(new Set(game.guests.map(g => sim.costumeText(g.costume))).size, 40);
assert.strictEqual(game.hunters.length, 4);

// Whole all-CPU rounds at every difficulty: errands get run, marks get struck, nobody escapes.
for (const level of Object.keys(sim.LEVELS)) {
  const totals = {errands: 0, strikes: 0, wrong: 0};
  for (let round = 0; round < 4; round++) {
    const state = sim.create([], {random, level, hunters: 6, length: 150});
    for (let guard = 0; state.phase !== 'over' && guard < 20000; guard++) {
      sim.step(state, {});
      for (const h of state.hunters) {
        assert(h.mark !== h, 'nobody hunts themselves');
        assert.strictEqual(h.body.owner, h);
      }
      if (guard % 60 === 0) {
        assert.strictEqual(state.guests.filter(g => g.owner).length, state.hunters.length);
        for (const g of state.guests) {
          assert(Math.abs(g.x) < sim.HALF_W && Math.abs(g.z) < sim.HALF_D);
          for (const o of solids) assert(Math.hypot(g.x - o.x, g.z - o.z) > o.solid, 'nobody walks through furniture');
        }
      }
    }
    assert.strictEqual(state.phase, 'over');
    for (const h of state.hunters) for (const key of Object.keys(totals)) totals[key] += h.stats[key];
    assert(sim.awards(state).length > 0);
  }
  console.log(level, 'per round', Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, v / 4])));
  assert(totals.errands > 20 && totals.strikes > 3, level + ' CPUs play the game');
}

// A wrong strike exposes you; a right one scores and moves your victim to another guest.
const duel = sim.create([{id: 'a'}, {id: 'b'}], {random, hunters: 2});
const [a, b] = duel.hunters;
const still = {x: 0, y: 0};
for (let i = 0; i < sim.BRIEF + 1; i++) sim.step(duel, {a: still, b: still});
assert.strictEqual(duel.phase, 'play');
const place = (g, x, z) => Object.assign(g, {x, z, vx: 0, vz: 0, down: 0, goal: null, wait: 999});
duel.guests.forEach((g, i) => place(g, -12 + (i % 20) * 1.2, i < 20 ? 7 : -7.8));
const bystander = duel.guests.find(g => !g.owner);
place(a.body, 2.5, 3); place(bystander, 2.5, 3.9);
a.score = 3;
sim.step(duel, {a: {x: 0, y: 0, strike: true}, b: still});
assert(a.body.exposed > 0 && bystander.down > 0 && a.score === 2);
for (let i = 0; i < sim.CHARGE; i++) sim.step(duel, {a: still, b: still});
duel.guests.forEach((g, i) => place(g, -12 + (i % 20) * 1.2, i < 20 ? 7 : -7.8));
const old = b.body;
place(a.body, 2.5, 3); place(old, 2.5, 3.9);
a.clues = 1;
sim.step(duel, {a: {x: 0, y: 0, strike: true}, b: still});
assert.strictEqual(a.stats.strikes, 1);
assert.strictEqual(a.score, 2 + sim.POINTS[1]);
assert(b.body !== old && !old.owner);

// Vanish hands you a different guest, once.
const before = b.body;
a.clues = 2;
sim.step(duel, {a: still, b: {x: 0, y: 0, vanish: true}});
assert(b.body !== before && b.vanish === 0);
assert.strictEqual(a.clues, 1, 'vanishing wipes everything but the free coat clue');

// Phones can tell how close the mark is, and when the hunter behind you is near.
assert(a.mark === b && b.mark === a);
place(a.body, -10, 0); place(b.body, 10, 0);
assert(sim.senses(duel, a).heat === 0 && !sim.senses(duel, a).watched);
place(b.body, -9, 0);
assert(sim.senses(duel, a).heat === 3 && sim.senses(duel, a).watched);

console.log('masquerade sim ok');
