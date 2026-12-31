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
    for (let i = 0; i < 480 && !upright; i++) { sim.step(state, {}, 1 / 60); upright = i > 30 && body.parts.length === 5 && Math.cos(body.a) > .9; }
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
    for (const [n, {type}] of sim.deal(30, random, 3).entries()) {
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

test('every new gadget does its job', () => {
  const rig = (type, dir = 0) => {
    const g = grids();
    sim.place(g[0], 3, 2, type, dir, 'p');
    const state = sim.createFight(g);
    for (const p of state.parts) if (p.team === 1 && p.type === 'wheel') p.type = 'frame';   // hold still
    return state;
  };
  const press = state => sim.step(state, {p: {x: 0, fire: true}}, 1 / 60);
  let state = rig('cannon');
  press(state);
  assert.ok(state.parts.some(p => p.type === 'shot'), 'spud launched');
  for (let i = 0; i < 90; i++) sim.step(state, {}, 1 / 60);
  assert.ok(state.parts.some(p => p.team === 1 && p.hp < p.max), 'spud hit');
  state = rig('spring');
  const y = state.bodies[0].y;
  press(state);
  for (let i = 0; i < 20; i++) sim.step(state, {}, 1 / 60);
  assert.ok(state.bodies[0].y < y - 1.5, 'jumped');
  state = rig('shield');
  press(state);
  const guard = state.parts.find(p => p.team === 0 && p.type === 'core');
  assert.ok(guard.body.shield > state.time);
  for (const [type, check] of [['zapper', s => s.bodies[1].stun > s.time], ['harpoon', s => s.ropes.length === 1]]) {
    state = rig(type);
    state.bodies[1].x = state.bodies[0].x + 6;
    sim.step(state, {}, 1 / 60);   // let the parts catch up
    press(state);
    assert.ok(check(state), type);
  }
});

test('every arena and chaos event plays to a finish', () => {
  for (const arena of Object.keys(sim.ARENAS)) {
    for (const chaos of [null, ...Object.keys(sim.CHAOS)]) {
      const state = sim.createFight(grids(), {arena, chaos, random: seeded(5)});
      for (let t = 0; t < sim.LIMIT + 1 && !state.over; t += 1 / 60) sim.step(state, {}, 1 / 60);
      assert.ok(state.over, `${arena} ${chaos}`);
      for (const p of state.parts) assert.ok(Number.isFinite(p.x + p.y), `${arena} ${chaos}: ${p.type}`);
    }
  }
});

test('a bot that drives off the sumo platform melts', () => {
  const state = sim.createFight(grids(), {arena: 'sumo'});
  for (const p of state.parts) if (p.team === 1 && p.type === 'wheel') p.type = 'frame';
  for (let i = 0; i < 300 && !state.over; i++) { state.bodies[0].vx = -12; sim.step(state, {}, 1 / 60); }
  assert.equal(state.winner, 1);
});

test('every boss is one solid piece with a core', () => {
  for (const [n, boss] of sim.BOSSES.entries()) {
    const grid = sim.bossGrid(n), copy = [...grid];
    assert.equal(grid.length, sim.COLS * sim.ROWS, boss.name);
    assert.equal(grid.filter(c => c?.type === 'core').length, 1, boss.name);
    sim.prune(copy);
    assert.deepEqual(copy, grid, boss.name);
  }
});

test('pulling away from the start does not flip a plain bot, even on the moon', () => {
  for (const arena of Object.keys(sim.ARENAS)) {
    const state = sim.createFight(grids(), {arena});
    for (let i = 0; i < 60; i++) {
      sim.step(state, {}, 1 / 60);
      for (const body of state.bodies) assert.ok(Math.cos(body.a) > .7, `${arena} at ${(i / 60).toFixed(1)}s: ${body.a.toFixed(2)}`);
    }
  }
});

test('four machines: free-for-all and two against two both finish', () => {
  for (const sides of [[0, 1, 2, 3], [0, 0, 1, 1]]) {
    for (const arena of Object.keys(sim.ARENAS)) {
      const four = sides.map((side, i) => sim.newGrid(i < 2 ? 0 : 1));
      const state = sim.createFight(four, {sides, arena, chaos: 'meteors', random: seeded(3)});
      assert.equal(state.w, 48);
      for (let t = 0; t < sim.LIMIT + 1 && !state.over; t += 1 / 60) sim.step(state, {}, 1 / 60);
      assert.ok(state.over && [-1, ...sides].includes(state.winner), `${sides} ${arena}`);
      for (const p of state.parts) assert.ok(Number.isFinite(p.x + p.y), `${arena}: ${p.type}`);
    }
  }
});

test('team mates never hurt each other with crashes', () => {
  const four = [0, 0, 1, 1].map(sim.newGrid);
  const state = sim.createFight(four, {sides: [0, 0, 1, 1]});
  state.cores[2].hp = state.cores[3].hp = 1e9;
  for (const p of state.parts) if (p.team > 1 && p.type === 'wheel') p.type = 'frame';
  state.bodies[0].x = 24;
  state.bodies[1].x = 27.2;
  state.bodies[1].vx = -18;
  for (let i = 0; i < 20; i++) sim.step(state, {}, 1 / 60);
  for (const p of state.parts.filter(p => p.team < 2 && p.body.main)) assert.ok(p.hp > p.max - 3, `${p.team} ${p.type} ${p.hp}`);
});

test('a gadget only fires from the button it was assigned', () => {
  const g = grids();
  sim.place(g[0], 3, 2, 'spring', 0, 'p', 2);
  const state = sim.createFight(g);
  sim.step(state, {p: {x: 0, keys: {0: true}}}, 1 / 60);
  const spring = state.parts.find(p => p.type === 'spring');
  assert.equal(spring.ready, 0);
  sim.step(state, {p: {x: 0, keys: {2: true}}}, 1 / 60);
  assert.ok(spring.ready > 0);
});

test('the new parts do what their cards say', () => {
  const run = (type, setup, seconds) => {
    const g = grids();
    assert.ok(sim.place(g[0], 5, 3, type, 0, 'p'), type);
    const state = sim.createFight(g, {random: seeded(1)});
    const part = state.parts.find(p => p.type === type), target = state.cores[1];
    state.cores[1].hp = state.cores[1].max = 1e9;
    setup?.(state, part, target);
    for (let i = 0; i < seconds * 60; i++) sim.step(state, {p: {x: 0, keys: {0: true}}}, 1 / 60);
    return {state, part, target};
  };
  const close = gap => (state, part) => {
    const other = state.bodies[1], near = Math.min(...other.parts.map(p => p.x));
    other.x += part.x + gap - near;
    sim.step(state, {}, 1 / 180);
  };
  const hurt = state => state.parts.filter(p => p.team === 1).some(p => p.hp < p.max) || state.parts.filter(p => p.team === 1).length < state.total[1];   // or gone altogether
  assert.ok(hurt(run('flamer', close(2), .5).state), 'flamer');
  assert.ok(hurt(run('laser', close(6), .1).state), 'laser');
  assert.ok(hurt(run('boombox', close(2), .05).state), 'boombox');
  assert.ok(hurt(run('drill', close(1), .5).state), 'drill');
  assert.ok(run('mine', null, .1).state.parts.some(p => p.type === 'trap'), 'mine dropped');
  const lifted = run('propeller', null, 1).state;
  assert.ok(lifted.cores[0].y < sim.FLOOR - 3, 'propeller lifts');
  assert.equal(lifted.parts.filter(p => p.team === 0).length, lifted.total[0], 'and does not smash itself');
  const state = run('mine', null, 1.5).state;
  for (let i = 0; i < 6 * 60 && state.parts.some(p => p.type === 'trap'); i++) sim.step(state, {}, 1 / 60);
  for (const p of state.parts) assert.ok(Number.isFinite(p.x + p.y + p.hp), p.type);
  const g = grids();
  sim.place(g[0], 3, 2, 'spring', 0, 'p');
  sim.place(g[0], 4, 2, 'battery', 0, 'p');
  const charged = sim.createFight(g);
  sim.step(charged, {p: {x: 0, fire: true}}, 1 / 60);
  assert.ok(charged.parts.find(p => p.type === 'spring').ready < sim.PIECES.spring.fire * .8, 'battery');
  for (const [type, spec] of Object.entries(sim.PIECES)) if (spec.weight) assert.ok(sim.stats(type).use && sim.stats(type).bars.every(([, n]) => n >= 0 && n <= 5), type);
});

test('every part has one rarity, and switched-off parts never turn up', () => {
  const cards = sim.deal(4000, seeded(9));
  assert.ok(cards.every(card => card.tier === sim.PIECES[card.type].tier));
  const count = tier => cards.filter(card => card.tier === tier).length;
  assert.ok(count(0) > count(1) && count(1) > count(2) && count(2) > count(3) && count(3) > 0);
  for (const [id, spec] of Object.entries(sim.PIECES)) if (spec.weight) assert.ok(spec.tier >= 0 && spec.tier < sim.TIERS.length, id);
  const off = new Set(['wheel', 'frame', 'laser', 'duck']);
  assert.ok(sim.deal(2000, seeded(4), 3, off).every(card => !off.has(card.type)));
  assert.ok(sim.deal(200, seeded(4), 0, new Set(Object.keys(sim.PIECES).filter(id => id !== 'chicken'))).every(card => card.type === 'chicken'));
  assert.equal(sim.deal(5, seeded(4), 0, new Set(Object.keys(sim.PIECES))).length, 5);
});

test('the odd gadgets work', () => {
  const run = (type, seconds) => {
    const g = grids();
    assert.ok(sim.place(g[0], 3, 2, type, 0, 'p'), type);
    const state = sim.createFight(g, {random: seeded(2)});
    sim.step(state, {}, 1 / 60);
    for (const body of state.bodies) if (body.parts[0].team === 1) body.x = state.cores[0].x + 7;
    sim.step(state, {}, 1 / 60);
    const before = [state.cores[0].x, state.cores[1].x, state.parts.filter(p => p.team === 1).length];
    sim.step(state, {p: {x: 0, fire: true}}, 1 / 60);
    for (let i = 0; i < seconds * 60 && !state.over; i++) sim.step(state, {}, 1 / 60);
    for (const p of state.parts) assert.ok(Number.isFinite(p.x + p.y + p.hp), `${type}: ${p.type}`);
    return {state, before};
  };
  const swapped = run('swap', 0);
  assert.ok(swapped.state.cores[0].x > swapped.state.cores[1].x, 'swap');
  const robbed = run('raccoon', 0);
  assert.ok(robbed.state.parts.filter(p => p.team === 1 && p.body.main).length < robbed.before[2], 'raccoon');
  assert.ok(run('flip', 1).state.cores[1].y < sim.FLOOR - 3, 'flip');
  assert.ok(run('duck', 0).state.parts.some(p => p.type === 'bigduck'), 'duck');
  assert.ok(run('disco', 0).state.bodies.some(b => b.main && b.stun > 0), 'disco');
  assert.ok(run('bees', 1).state.parts.some(p => p.team === 1 && p.hp < p.max), 'bees');
  run('blackhole', 2);
});

test('fan power changes how hard a fan blows', () => {
  const blown = fan => {
    const g = grids();
    sim.place(g[0], 5, 3, 'fan', 0, 'p');
    const state = sim.createFight(g, {fan});
    for (let i = 0; i < 30; i++) sim.step(state, {}, 1 / 60);
    for (const body of state.bodies) if (body.parts[0].team === 1) body.x = state.cores[0].x + 6;
    const from = state.cores[1].x;
    for (let i = 0; i < 15; i++) sim.step(state, {}, 1 / 60);
    return state.cores[1].x - from;
  };
  assert.ok(blown(8) > blown(1) + .3, `${blown(1)} ${blown(8)}`);
});

test('wear never takes the core, drops what hung from a link, and hits links less often', () => {
  const random = seeded(7919), hits = {};
  for (let n = 0; n < 4000; n++) {
    const grid = sim.newGrid(0), before = grid.filter(Boolean).length;
    const [hit] = sim.wear(grid, 1, random), left = [...grid];
    sim.prune(left);
    assert.deepEqual(left, grid);
    assert.equal(grid.filter(Boolean).length, before - 1 - hit.fell.length);
    assert.ok(grid.some(c => c?.type === 'core'));
    hits[hit.fell.length ? 'link' : 'end'] = (hits[hit.fell.length ? 'link' : 'end'] ?? 0) + 1;
  }
  // A starter bot has two links (the side frames) and two ends (the wheels): 1 in 5 hits is a link.
  assert.ok(Math.abs(hits.link / 4000 - .2) < .03, `${hits.link}`);
});

test('mirror swaps left and right and keeps up and down', () => {
  const grid = sim.newGrid(0);
  sim.place(grid, 5, 3, 'spike', 0);
  sim.place(grid, 3, 2, 'spike', 3);
  const turned = sim.mirror(grid);
  assert.equal(turned[3 * sim.COLS + 1].dir, 2);
  assert.equal(turned[2 * sim.COLS + 3].dir, 3);
  assert.deepEqual(sim.mirror(turned), grid);
});
