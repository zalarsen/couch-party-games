// Run: node --test Bedrock/tests/game.test.cjs
const assert = require('node:assert/strict');
const {test} = require('node:test');
const sim = require('../sim.js');

const seeded = (n = 1) => () => (n = (n * 9301 + 49297) % 233280) / 233280;
const still = {x: 0, y: 0, pick: -1};
const quiet = state => Object.fromEntries(state.players.map(p => [p.id, still]));
function duel(seed) {
  const state = sim.create([{id: 'a', side: 0}, {id: 'b', side: 1}], {random: seeded(seed)});
  const [a, b] = state.players;
  return {state, a, b, run: (input, ticks = 1) => { for (let i = 0; i < ticks; i++) sim.step(state, {...quiet(state), ...input}); }};
}

test('both halves of the mine match, teams are even, and bases are open', () => {
  const state = sim.create([{id: 'a'}], {random: seeded()});
  for (let r = 0; r < sim.ROWS; r++) for (let c = 0; c < sim.COLS; c++) assert.equal(state.grid[r * sim.COLS + c], state.grid[r * sim.COLS + sim.COLS - 1 - c]);
  assert.deepEqual([0, 1].map(side => state.players.filter(p => p.side === side).length), [2, 2]);
  for (const p of state.players) assert.equal(state.grid[sim.cellAt(p.x, p.y)], sim.OPEN);
});

test('walking into ore drills it, and only banking turns it into levels and golems', () => {
  const {state, a, run} = duel();
  const cell = sim.cellAt(10.5 * sim.TILE, 3.5 * sim.TILE);
  state.grid[cell - 1] = sim.OPEN;
  state.grid[cell] = sim.GOLD;
  Object.assign(a, {x: 9.5 * sim.TILE, y: 3.5 * sim.TILE});
  run({a: {x: 1, y: 0, pick: -1}}, 150);
  assert.equal(a.bag, 10);
  assert.equal(a.level, 1);
  a.bag = 100;
  Object.assign(a, {x: sim.BASES[0].x + 40, y: sim.BASES[0].y});
  run({});
  assert.equal(a.bag, 0);
  assert(a.level > 1 && a.offer.length === 3);
  assert.equal(state.golems.filter(g => g.side === 0).length, 1);
});

test('three picks in a tree shape an archetype and change the power', () => {
  const {state, a} = duel();
  for (const perk of ['bag', 'drill', 'fortune']) { a.offer = [perk]; a.picks = 1; assert(sim.choose(state, a, 0)); }
  assert.equal(sim.title(a), 'Prospector');
  assert.equal(sim.powerOf(a)[0], 'autodrill');
  assert.equal(sim.capacity(a), 55);
  assert(!sim.choose(state, a, 0), 'nothing left to choose');
});

test('a takedown drops the whole bag, which the winner can take', () => {
  const {state, a, b, run} = duel();
  for (const p of [a, b]) p.safe = 0;
  Object.assign(a, {x: 400, y: 100}); Object.assign(b, {x: 430, y: 100, bag: 20});
  state.grid.fill(sim.OPEN);
  for (let i = 0; i < 400 && !b.down; i++) { Object.assign(b, {x: 430, y: 100}); run({a: {x: 0, y: 0, strike: true, pick: -1}}); }
  assert(b.down > 0 && a.stats.kos === 1);
  run({a: {x: 1, y: 0, pick: -1}}, 20);
  assert.equal(a.bag, 20);
});

test('a destroyed core ends the match', () => {
  const {state, a, run} = duel();
  state.teams[1].core = 1;
  Object.assign(a, {x: sim.BASES[1].x - 30, y: sim.BASES[1].y, safe: 99});
  run({a: {x: 0, y: 0, strike: true, pick: -1}});
  assert(state.over && state.winner === 0);
});

test('CPU matches farm, level, fight, build golems and finish', () => {
  const total = {level: 0, kos: 0, banked: 0, golems: 0, early: 0, time: 0};
  for (let seed = 1; seed <= 4; seed++) {
    const state = sim.create([], {random: seeded(seed * 17)});
    while (!state.over) {
      for (const e of sim.step(state)) if (e.type === 'golem') total.golems++;
      for (const p of state.players) assert([p.x, p.y, p.hp, p.bag].every(Number.isFinite) && p.x > 0 && p.x < sim.W && p.y > 0 && p.y < sim.H);
    }
    total.time += state.time;
    if (state.left > 0) total.early++;
    for (const p of state.players) { total.level += p.level / 4; total.kos += p.stats.kos; total.banked += p.stats.banked; }
  }
  console.log('per match', {level: +(total.level / 4).toFixed(1), kos: total.kos / 4, banked: total.banked / 4, golems: total.golems / 4, seconds: Math.round(total.time / 4), coreKills: total.early});
  assert(total.level / 4 >= 4, 'players level up');
  assert(total.kos >= 8, 'players fight');
  assert(total.golems >= 8, 'golems march');
});
