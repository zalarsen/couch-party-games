const test = require('node:test');
const assert = require('node:assert');
const sim = require('../sim.js');

function fight(grids, controls = {}, seconds = sim.LIMIT + 1) {
  const state = sim.createFight(grids);
  for (let t = 0; t < seconds && !state.over; t += 1 / 60) sim.step(state, controls, 1 / 60);
  return state;
}
const grids = () => [sim.newGrid(0), sim.newGrid(1)];
function seeded(n) { return () => (n = (n * 16807) % 2147483647) / 2147483647; }

test('parts must bolt on to the bot; the wrench drops whatever it cuts off', () => {
  const grid = sim.newGrid(0);
  assert.ok(!sim.place(grid, 0, 0, 'frame'));
  assert.ok(sim.place(grid, 5, 3, 'frame'));
  assert.ok(sim.place(grid, 6, 3, 'spike'));
  assert.ok(!sim.place(grid, 3, 3, 'wrench'), 'the core stays');
  assert.ok(sim.place(grid, 5, 3, 'wrench'));
  assert.equal(grid[3 * sim.COLS + 6], null);
});

test('a parked bot sits still on the floor', () => {
  const state = sim.createFight(grids());
  state.over = true;   // wheels off
  for (let i = 0; i < 120; i++) sim.step(state, {}, 1 / 60);
  for (const body of state.bodies) {
    assert.ok(Math.hypot(body.vx, body.vy) < .2 && Math.abs(body.a) < .05, `drifting ${body.vx} ${body.vy} ${body.a}`);
  }
  for (const p of state.parts) assert.ok(p.y < sim.FLOOR - .4 && p.y > sim.FLOOR - 2, `${p.type} at ${p.y}`);
});

test('wheels drive the bots into each other and somebody takes damage', () => {
  const state = sim.createFight(grids());
  const start = Math.abs(state.cores[1].x - state.cores[0].x);
  for (let i = 0; i < 90; i++) sim.step(state, {}, 1 / 60);
  assert.ok(Math.abs(state.cores[1].x - state.cores[0].x) < start - 5, 'they closed in');
  for (let t = 0; t < sim.LIMIT && !state.over; t += 1 / 60) sim.step(state, {}, 1 / 60);
  assert.ok(state.over);
  assert.ok(state.parts.length < 10 || state.parts.some(p => p.hp < p.max));
});

test('a broken link splits the bot and the loose end is no longer driven', () => {
  const g = grids();
  sim.place(g[0], 5, 3, 'frame');
  sim.place(g[0], 6, 3, 'spike');
  const state = sim.createFight(g);
  state.parts.find(p => p.team === 0 && p.gx === 5 && p.gy === 3).hp = 0;
  state.dirty = true;
  sim.step(state, {}, 1 / 60);
  const spike = state.parts.find(p => p.type === 'spike');
  assert.ok(!spike.body.main && !sim.attached(state, spike));
  assert.equal(sim.health(state, 0).body, 5 / 7);
});

test('a bot left on its side or back gets back on its wheels', () => {
  for (const tilt of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const state = sim.createFight(grids()), body = state.bodies[0];
    body.a = tilt;
    body.y -= 1.5;
    let upright = false;
    for (let i = 0; i < 360 && !upright; i++) { sim.step(state, {}, 1 / 60); upright = i > 30 && body.parts.length === 5 && Math.cos(body.a) > .9; }
    assert.ok(upright || body.parts.length < 5, `stuck at ${body.a} from ${tilt}`);
  }
});

test('a weapon-heavy bot beats a bare one from either side', () => {
  for (const team of [0, 1]) {
    const g = grids(), [front, dir, end] = team ? [1, 2, 0] : [5, 0, 6];
    sim.place(g[team], front, 3, 'armor', dir);
    sim.place(g[team], end, 3, 'saw', dir);
    sim.place(g[team], front, 4, 'wheel', dir);
    sim.place(g[team], front, 2, 'spike', dir);
    assert.equal(fight(g).winner, team);
  }
});

test('random bots with every gadget firing always finish cleanly', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const random = seeded(seed), g = grids();
    for (const [n, type] of sim.deal(30, random).entries()) {
      const grid = g[n % 2], open = [];
      for (let y = 0; y < sim.ROWS; y++) for (let x = 0; x < sim.COLS; x++) if (sim.canPlace(grid, x, y, type)) open.push([x, y]);
      if (open.length) sim.place(grid, ...open[Math.floor(random() * open.length)], type, (n % 2) * 2, 'p');
    }
    const state = fight(g, {p: {fire: true, x: 0}});
    assert.ok(state.over, `seed ${seed}`);
    for (const p of state.parts) {
      assert.ok(Number.isFinite(p.x + p.y) && p.x > -2 && p.x < sim.W + 2 && p.y < sim.FLOOR + 1.5, `seed ${seed}: ${p.type} at ${p.x}, ${p.y}`);
    }
  }
});
