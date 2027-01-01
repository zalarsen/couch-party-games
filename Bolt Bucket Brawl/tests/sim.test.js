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
  for (let i = 0; i < 180; i++) sim.step(state, {}, 1 / 60);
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
  for (const [type, check] of [['zapper', s => s.parts.filter(p => p.team === 1 && p.hp < p.max).length > 1], ['harpoon', s => s.ropes.length === 1]]) {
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
  assert.ok(run('disco', 0).state.bodies.some(b => b.main && b.jam > 0), 'disco');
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

test('the stick aims the weapons you placed, and nothing else', () => {
  const g = grids();
  sim.place(g[0], 3, 2, 'bowling', 0, 'p');
  sim.place(g[0], 2, 2, 'rocket', 0, 'p');
  const state = sim.createFight(g);
  sim.step(state, {p: {x: 0, aim: -Math.PI / 2}}, 1 / 60);
  const find = type => state.parts.find(p => p.type === type);
  assert.equal(sim.facing(find('bowling')), -Math.PI / 2);
  assert.equal(find('rocket').aim, undefined);
  sim.step(state, {p: {x: 0, aim: null, fire: true}}, 1 / 60);
  assert.ok(state.parts.filter(p => p.type === 'bowl').every(p => p.body.vy < -10), 'fired upwards');
});

test('each of the fifteen newer parts has its effect', () => {
  const rig = type => {
    const g = grids();
    sim.place(g[0], 3, 2, type, 0, 'p');
    const state = sim.createFight(g, {random: seeded(11)});
    for (const p of state.parts) if (p.type === 'wheel') p.type = 'frame';
    state.bodies[1].x = state.bodies[0].x + 5;
    sim.step(state, {}, 1 / 60);
    return state;
  };
  const press = state => sim.step(state, {p: {x: 0, fire: true}}, 1 / 60);
  const run = (state, seconds) => { for (let i = 0; i < seconds * 60; i++) sim.step(state, {}, 1 / 60); };
  const hurt = state => state.parts.some(p => p.team === 1 && p.hp < p.max) || state.parts.filter(p => p.team === 1).length < 5;
  for (const type of ['popcorn', 'banana', 'bowling', 'freezer', 'firework', 'goose', 'jackhammer', 'cloud', 'glasscannon']) {
    const state = rig(type);
    press(state);
    run(state, 2);
    assert.ok(hurt(state), type);
  }
  for (const [type, field] of [['butter', 'slip'], ['ghost', 'ghost'], ['reverse', 'reverse']]) {
    const state = rig(type);
    press(state);
    assert.ok(state.bodies[type === 'butter' ? 1 : 0][field] > state.time, type);
  }
  let state = rig('clock');
  run(state, .5);
  state.cores[0].hp = 50;
  press(state);
  assert.ok(state.cores[0].hp > 100, 'clock');
  for (const type of ['glue', 'fangs']) {
    state = rig(type);
    state.cores[0].hp = 80;
    const mine = state.parts.find(p => p.type === type);
    state.bodies[1].x += mine.x - state.parts.find(p => p.team === 1 && p.gx === 3).x;
    state.bodies[1].y -= .9;
    sim.step(state, {}, 1 / 60);
    if (type === 'glue') assert.ok(state.ropes.length === 1, 'stuck');
    else { run(state, .2); assert.ok(state.cores[0].hp > 80, 'healed'); }
  }
  state = rig('pinata');
  state.cores[0].hp = 80;
  const pinata = state.parts.find(p => p.type === 'pinata');
  pinata.hp = .001;
  state.bodies[1].x += pinata.x - state.parts.find(p => p.team === 1 && p.gx === 3).x;
  state.bodies[1].y -= .9;
  for (let i = 0; i < 60 && pinata.hp > 0; i++) sim.step(state, {}, 1 / 60);
  assert.ok(state.cores[0].hp > 80, 'candy');
});

test('random bots full of new parts, aiming and firing, fight to a clean finish', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const random = seeded(seed * 7919), bots = [sim.newGrid(0), sim.newGrid(1)];
    for (const [i, {type}] of sim.deal(24, random, 4).entries()) {
      const team = i % 2, open = [...bots[team].keys()].filter(c => type !== 'wrench' && sim.canPlace(bots[team], c % sim.COLS, Math.floor(c / sim.COLS), type));
      if (open.length) { const c = open[Math.floor(random() * open.length)]; sim.place(bots[team], c % sim.COLS, Math.floor(c / sim.COLS), type, team * 2, 'p' + team); }
    }
    const state = sim.createFight(bots, {random});
    for (let i = 0; i < (sim.LIMIT + 1) * 60 && !state.over; i++) {
      sim.step(state, {p0: {x: 0, fire: true, aim: i / 40}, p1: {x: 0, fire: true, aim: -i / 30}}, 1 / 60);
      for (const p of state.parts) assert.ok(Number.isFinite(p.x + p.y), `${seed}: ${p.type}`);
    }
    assert.ok(state.over, `${seed}`);
  }
});

test('tyres drive, and the slick is the quickest', () => {
  const far = type => {
    const g = grids();
    g[0].forEach(c => { if (c?.type === 'wheel') c.type = type; });
    const state = sim.createFight(g);
    for (const p of state.parts) if (p.team === 1 && p.type === 'wheel') p.type = 'frame';
    const from = state.cores[0].x;
    for (let i = 0; i < 45; i++) sim.step(state, {}, 1 / 60);
    return state.cores[0].x - from;
  };
  assert.ok(far('studded') > 2);
  assert.ok(far('slick') > far('wheel') + .5, `${far('slick')} ${far('wheel')}`);
});

test('a super rare turns up in about two rounds out of five, one at a time', () => {
  const random = seeded(99);
  let rounds = 0;
  for (let n = 0; n < 4000; n++) {
    const found = sim.deal(10, random, 0, new Set(), .4).filter(c => c.super).length;
    assert.ok(found <= 1);
    rounds += found;
  }
  assert.ok(Math.abs(rounds / 4000 - .4) < .03, `${rounds}`);
  assert.ok(sim.deal(10).every(c => !c.super));
});

test('every super part is juiced up and fights to a clean finish', () => {
  for (const [n, type] of Object.keys(sim.PIECES).filter(id => sim.PIECES[id].weight && id !== 'wrench' && id !== 'crate').entries()) {
    const bots = grids();
    assert.ok(sim.place(bots[0], 3, 2, type, 0, 'p', 0, true), type);
    const state = sim.createFight(bots, {random: seeded(n + 3)});
    const part = state.parts.find(p => p.type === type && p.super);
    assert.ok(part.max >= sim.PIECES[type].hp * 2, type);
    assert.ok(sim.stats(type, true).hp > sim.stats(type).hp, type);
    for (let i = 0; i < (sim.LIMIT + 1) * 60 && !state.over; i++) {
      sim.step(state, {p: {x: 0, fire: true}}, 1 / 60);
      for (const p of state.parts) assert.ok(Number.isFinite(p.x + p.y + p.hp), `${type}: ${p.type}`);
    }
    assert.ok(state.over, type);
    assert.equal(state.power, 1, type);
  }
  const three = grids();
  sim.place(three[0], 3, 2, 'cannon', 0, 'p', 0, true);
  const state = sim.createFight(three);
  sim.step(state, {p: {x: 0, fire: true}}, 1 / 60);
  assert.equal(state.parts.filter(p => p.type === 'shot').length, 3);
});

test('a step remembers where parts were one physics step ago, for smooth drawing', () => {
  const state = sim.createFight([sim.newGrid(0), sim.newGrid(1)]);
  sim.step(state, {}, 1 / 30);
  const part = state.parts[0], was = part.y;
  state.owed = 0;
  sim.step(state, {}, sim.SUB * 1.5);
  assert.strictEqual(part.py, was);
  assert.ok(state.owed > 0 && state.owed < sim.SUB);
});

// ---------- the fifty newer parts ----------
// Your part on a bot without wheels, a wheel-less dummy five cells away.
function lab(type, {boosted = false, seed = 11, x = 3, y = 2, apart = 5, mine = [], theirs = []} = {}) {
  const g = grids();
  assert.ok(sim.place(g[0], x, y, type, 0, 'p', 0, boosted), type);
  for (const [cx, cy, t] of mine) assert.ok(sim.place(g[0], cx, cy, t, 0, 'p'), t);
  for (const [cx, cy, t] of theirs) assert.ok(sim.place(g[1], cx, cy, t, 2, 'q'), t);
  const state = sim.createFight(g, {random: seeded(seed)});
  for (const p of state.parts) if (p.type === 'wheel') p.type = 'frame';
  state.bodies[1].x = state.bodies[0].x + apart;
  const seen = new Set(state.opening.map(e => e.type));
  const step = (controls = {}) => { sim.step(state, controls, 1 / 60); for (const e of state.events) seen.add(e.type); };
  step();
  const part = t => state.parts.find(p => p.type === t && p.team === 0), foePart = t => state.parts.find(p => p.type === t && p.team === 1);
  return {state, seen, step, part, foePart, me: state.cores[0].body, them: state.cores[1].body, mine: state.cores[0], theirs: state.cores[1],
    press: () => step({p: {x: 0, keys: {0: true}}}),   // a person's button; `fire` is what the CPU sends
    run: (seconds, controls) => { for (let i = 0; i < seconds * 60; i++) step(controls); },
    // Push the dummy's core up against one of your parts.
    touch(t, speed = 0) {
      const a = part(t), b = state.cores[1].body;
      b.x += a.x - state.cores[1].x + 1.9; b.y += a.y - state.cores[1].y; b.vx = -speed;
      step();
    }};
}

const NEW = {
  mattress() { const hit = type => { const g = lab(type, {x: 5, y: 3}); g.them.x = g.state.parts.find(q => q.team === 0 && q.gx === 5).x + 2.2; g.them.vx = -14; g.run(.6); const p = g.state.parts.find(q => q.team === 0 && q.gx === 5 && q.gy === 3); return p ? p.max - p.hp : 999; }; assert.ok(hit('mattress') < hit('frame') * .6); },
  bubblewrap() { const g = lab('bubblewrap'); const p = g.part('bubblewrap'); g.them.x = p.x + 1.5; g.them.y -= 3; const before = p.bubbles; for (let i = 0; i < 40; i++) { g.them.x = p.x + .9; g.them.y = p.y; g.them.vx = -9; g.step(); } assert.ok(p.bubbles < before); assert.equal(p.hp, p.max); },
  trolley() { const g = lab('trolley'); g.part('trolley').type; const seen = []; for (let i = 0; i < 600; i++) { g.step(); seen.push(g.part('trolley')?.drive ?? 0); } assert.ok(Math.min(...seen) < 0 && Math.max(...seen) > 0); assert.ok(g.seen.has('trolley')); },
  umbrella() { const fall = type => { const g = lab(type); g.me.y -= 8; g.run(.8); return g.me.vy; }; assert.ok(fall('umbrella') <= 6.5 && fall('frame') > 12); },
  stabiliser() { const tilt = type => { const g = lab(type); g.me.y -= 4; g.me.a = 1.2; g.run(.7); return Math.abs(Math.atan2(g.me.s, g.me.c)); }; assert.ok(tilt('stabiliser') < .35); assert.ok(tilt('frame') > tilt('stabiliser')); },
  paintballoon() { const g = lab('paintballoon'); g.press(); g.run(1); const p = g.state.parts.find(q => q.painted > g.state.time); assert.ok(p && p.team === 1); },
  lunch() { const g = lab('lunch'); g.mine.hp = 100; g.press(); assert.equal(g.mine.hp, 145); g.run(2); g.press(); assert.equal(g.mine.hp, 145, 'once'); assert.ok(g.part('lunch').used); },
  whoopee() { const g = lab('whoopee', {x: 5, y: 3}); g.them.x = g.part('whoopee').x + 2; g.them.vx = -10; g.run(.5); assert.ok(g.seen.has('whoopee')); assert.ok(g.state.zones.some(z => z.kind === 'stink')); },
  parkingboot() { const g = grids(); sim.place(g[0], 1, 4, 'parkingboot'); const s = sim.createFight(g); sim.step(s, {}, 1 / 60); const wheels = s.parts.filter(p => p.team === 0 && p.type === 'wheel'); assert.equal(wheels.find(w => w.gx === 2).drive, 0); assert.ok(wheels.find(w => w.gx === 4).drive); },
  boatanchor() { const g = lab('boatanchor'); g.press(); const x = g.me.x; g.them.x = g.me.x + 2.4; g.them.vx = -20; g.run(1); assert.ok(Math.abs(g.me.x - x) < .05); },
  gnome() { const g = lab('cannon', {theirs: [[4, 2, 'gnome']]}); g.them.x = g.me.x + 5; g.mine.body.x += 0; const s = lab('zapper', {theirs: [[5, 3, 'frame'], [6, 3, 'gnome']], apart: 5}); s.press(); const e = s.foePart('gnome'); assert.ok(e.hp < e.max); },
  extinguisher() { const g = lab('extinguisher'); g.me.jam = g.me.panic = g.state.time + 9; g.press(); assert.ok(!(g.me.jam > g.state.time) && !(g.me.panic > g.state.time)); },
  sandbag() { const g = lab('sandbag'); const heavy = g.me.mass; g.run(13); assert.ok(g.me.mass < heavy - 4); },
  tape() { const g = lab('tape'); const next = g.state.parts.find(p => p.team === 0 && p.gx === 3 && p.gy === 3); next.hp = next.max; const frame = g.state.parts.find(p => p.team === 0 && p.gx === 2 && p.gy === 3); const t = lab('tape', {x: 2, y: 2}); const f = t.state.parts.find(p => p.team === 0 && p.gx === 2 && p.gy === 3); f.hp = 1; t.them.x = f.x - 1.5; for (let i = 0; i < 30 && !t.seen.has('tape'); i++) { t.them.x = f.x - .9; t.them.y = f.y; t.them.vx = 12; t.step(); } assert.ok(t.seen.has('tape')); assert.ok(f.hp > 1); },
  crate() { const g = lab('crate'); const p = g.state.parts.find(q => q.team === 0 && q.gx === 3 && q.gy === 2); assert.notEqual(p.type, 'crate'); assert.ok(g.seen.has('crate')); const bench = grids()[0]; sim.place(bench, 3, 2, 'crate'); sim.createFight([bench, grids()[1]]); assert.equal(bench[2 * sim.COLS + 3].type, 'crate'); },
  airhorn() { const g = grids(); sim.place(g[0], 3, 2, 'airhorn', 0, 'p'); const s = sim.createFight(g); sim.step(s, {}, 1 / 60); sim.step(s, {p: {x: 0, fire: true}}, 1 / 60); sim.step(s, {}, 1 / 60); assert.ok(s.parts.filter(p => p.team === 1 && p.type === 'wheel').every(w => w.drive > 0), 'they drive backwards'); },
  hamster() { const g = lab('hamster', {apart: 12}); g.step(); const slow = Math.abs(g.part('hamster').drive); g.run(1.5); assert.ok(Math.abs(g.part('hamster').drive) > slow + 2); },
  racket() { const g = lab('racket', {theirs: [[3, 2, 'cannon']]}); g.them.x = g.me.x + 8; g.step({q: {x: 0, fire: true}}); let swatted = false; for (let i = 0; i < 90; i++) { g.step(i % 20 === 0 ? {p: {x: 0, fire: true}} : {}); swatted ||= g.seen.has('racket'); } assert.ok(swatted); assert.ok(g.state.parts.some(p => p.team === 1 && p.hp < p.max)); },
  espresso() { const g = lab('trolley', {mine: [[2, 2, 'espresso']], apart: 12}); g.step(); const was = Math.abs(g.part('trolley').drive); g.press(); g.step(); assert.ok(Math.abs(g.part('trolley').drive) > was * 1.4); g.run(3.2); assert.ok(Math.abs(g.part('trolley').drive) < was); },
  mousetrap() { const g = lab('mousetrap', {x: 5, y: 3}); g.touch('mousetrap'); assert.ok(g.state.parts.some(p => p.team === 1 && p.max - p.hp >= 45)); assert.ok(g.part('mousetrap').ready > g.state.time + 4); },
  vacuum() { const g = lab('vacuum', {x: 5, y: 3, theirs: [[3, 2, 'cannon']], apart: 9}); g.step({q: {x: 0, fire: true, aim: Math.PI}}); g.run(1.2); const got = g.part('vacuum').stored; assert.ok(got >= 1, 'swallowed'); g.press(); assert.ok(g.state.parts.filter(p => p.type === 'junk').length > got); },
  sock() { const g = lab('sock', {x: 5, y: 3}); g.part('sock').charge = 1; g.touch('sock'); assert.ok(g.state.parts.some(p => p.team === 1 && p.max - p.hp >= 39)); },
  trampoline() { const g = lab('trampoline'); g.press(); const z = g.state.zones[0]; g.them.x = z.x + (g.them.x - g.them.x); let up = 0; g.them.y -= 2; g.them.vy = 4; for (let i = 0; i < 60; i++) { g.step(); up = Math.min(up, g.them.vy); } assert.ok(up < -10); },
  recycler() { const g = lab('recycler'); const core = g.mine; core.hp = 100; const frame = g.state.parts.find(p => p.team === 0 && p.gx === 4 && p.gy === 3); frame.hp = .001; g.them.x = frame.x + 2; for (let i = 0; i < 40 && frame.hp > 0; i++) { g.them.x = frame.x + .9; g.them.y = frame.y; g.them.vx = -12; g.step(); } assert.ok(g.seen.has('recycler')); },
  pepper() { const g = lab('pepper', {theirs: [[3, 2, 'cannon']]}); g.press(); g.run(.2); assert.ok(g.seen.has('sneeze')); assert.ok(g.foePart('cannon').ready > g.state.time); assert.ok(g.them.vx > 2); },
  ejector() { const g = lab('ejector'); g.mine.hp = 40; g.step(); assert.ok(g.me.vy < -15); assert.ok(g.part('ejector').used); },
  windup() { const dash = wait => { const g = lab('windup', {apart: 12}); g.run(wait); g.press(); return g.me.vx; }; assert.ok(dash(5) > dash(.2) + 6); },
  kickme() { const fly = tag => { const g = grids(); if (tag) sim.place(g[1], 3, 2, 'kickme'); sim.place(g[0], 3, 2, 'airhorn'); const s = sim.createFight(g); const b = s.cores[1].body; s.over = true; b.y -= 5; b.vy = 0; b.kick = tag ? 2 : 0; s.bodies[0].y = b.y; s.bodies[0].x = b.x - 2.2; s.bodies[0].vx = 10; let most = 0; for (let i = 0; i < 20; i++) { sim.step(s, {}, 1 / 60); most = Math.max(most, b.vx); } return most; }; assert.ok(fly(true) > fly(false) * 1.3); },
  dice() { const rolls = new Set(); for (let seed = 1; seed < 30; seed++) { const g = lab('dice', {seed: seed * 7919 * 131}); g.press(); const e = g.state.events.find(q => q.type === 'dice'); rolls.add(e.roll); assert.ok(g.state.parts.some(p => p.team === (e.roll === 1 ? 0 : 1) && p.hp < p.max), `roll ${e.roll}`); } assert.ok(rolls.size >= 5); },
  gum() { const g = lab('gum'); const spare = g.state.parts.find(p => p.team === 0 && p.gx === 4 && p.gy === 3); spare.hp = .001; for (let i = 0; i < 40 && spare.hp > 0; i++) { g.them.x = spare.x + .9; g.them.y = spare.y; g.them.vx = -12; g.step(); } g.them.x += 8; g.run(.3); const count = g.state.parts.filter(p => p.team === 0).length; g.press(); assert.ok(g.state.parts.filter(p => p.team === 0).length > count); },
  helium() { const g = lab('helium'); const heavy = g.them.mass; g.press(); g.run(.6); assert.ok(g.them.mass < heavy * .5); g.run(4.5); assert.ok(Math.abs(g.them.mass - heavy) < .01, 'put back'); },
  voodoo() { const g = lab('voodoo'); g.press(); const other = g.state.parts.find(p => p.team === 1 && p.gx === 2 && p.gy === 3); g.me.x = other.x - 2; for (let i = 0; i < 20; i++) { g.me.x = other.x - .9; g.me.y = other.y + .2; g.me.vx = 11; g.step(); } assert.ok(other.hp < other.max && g.theirs.hp < g.theirs.max); },
  present() { const g = lab('present'); g.press(); g.run(.7); assert.ok(g.state.parts.some(p => p.gift && p.team === 1), 'stuck on'); g.run(4); assert.ok(g.theirs.hp < g.theirs.max); },
  bricks() { const g = lab('bricks', {apart: 9}); g.press(); g.run(.5); const wall = g.state.parts.filter(p => p.type === 'brick'); assert.equal(wall.length, 3); g.them.x = wall[0].x + 2; g.them.vx = -8; g.run(1); assert.ok(g.them.x > wall[0].x + .5, 'blocked'); g.run(5); assert.ok(!g.state.parts.some(p => p.type === 'brick')); },
  snowglobe() { const g = lab('snowglobe'); const {gravity, grip} = g.state; g.press(); assert.ok(g.state.gravity < gravity || g.state.grip < grip); g.run(5.5); assert.equal(g.state.gravity, gravity); assert.equal(g.state.grip, grip); },
  opera() { const g = lab('opera'); const frame = g.state.parts.find(p => p.team === 1 && p.gx === 2 && p.gy === 3); frame.hp = frame.max * .3; g.press(); assert.ok(frame.hp <= 0); g.theirs.hp = 30; g.run(8); g.press(); assert.ok(g.theirs.hp > 0, 'never the core'); },
  piggy() { const g = lab('piggy'); g.state.taken[1] = 150; g.step(); assert.ok(g.part('piggy').fat > .9); g.press(); assert.equal(g.state.parts.filter(p => p.type === 'coin').length, 3); g.run(1); assert.ok(g.theirs.hp < g.theirs.max || g.state.parts.some(p => p.team === 1 && p.hp < p.max)); assert.ok(g.part('piggy').fat < .5); },
  dryer() { const g = lab('dryer'); g.press(); g.run(.3); assert.ok(Math.abs(g.me.w) > 10); },
  porcupine() { const g = lab('porcupine'); const p = g.part('porcupine'); p.hp = p.max * .7; g.step(); assert.equal(g.state.parts.filter(q => q.type === 'quill').length, 8); },
  treadmill() { const g = lab('treadmill', {apart: 5}); g.press(); g.run(1.5); assert.ok(g.them.vx > 3); },
  crashdummy() { const hurt = type => { const g = lab(type, {x: 3, y: 2}); for (let i = 0; i < 20; i++) { g.them.x = g.mine.x + 1.9; g.them.y = g.mine.y; g.them.vx = -11; g.step(); } return g.mine.max - g.mine.hp; }; const bare = hurt('kickme'), padded = hurt('crashdummy'); assert.ok(bare > 0 && padded < bare * .7, `${padded} ${bare}`); },
  jackbox() { const g = lab('jackbox'); g.run(9); assert.ok(g.seen.has('jackbox')); assert.ok(g.state.parts.some(p => p.team === 1 && p.hp < p.max)); },
  copier() { const g = lab('copier', {theirs: [[3, 2, 'airhorn']]}); g.press(); assert.ok(!g.seen.has('copier'), 'nothing to copy yet'); g.step({q: {x: 0, fire: true}}); g.run(.8); g.press(); assert.ok(g.seen.has('copier')); assert.ok(g.them.panic > g.state.time); assert.equal(g.part('copier').type, 'copier'); },
  portals() { const g = lab('portals', {apart: 9}); g.press(); const z = g.state.zones[0]; g.me.x = z.x; g.me.y = z.y; g.step(); assert.ok(Math.abs(g.me.x - z.tx) < 1); },
  cat() { const g = lab('cat'); g.mine.hp = .001; for (let i = 0; i < 40 && !g.seen.has('cat'); i++) { g.them.x = g.mine.x + 1.9; g.them.y = g.mine.y; g.them.vx = -12; g.step(); } assert.ok(g.seen.has('cat')); assert.ok(!g.state.over && g.mine.hp > 0); assert.ok(!g.part('cat')); },
  remote() { const g = grids(); sim.place(g[0], 3, 2, 'remote', 0, 'p'); const s = sim.createFight(g); sim.step(s, {}, 1 / 60); sim.step(s, {p: {x: 0, fire: true}}, 1 / 60); sim.step(s, {p: {x: 1}}, 1 / 60); assert.ok(s.parts.filter(p => p.team === 1 && p.type === 'wheel').every(w => w.drive > 0)); },
  wand() { const g = lab('wand', {theirs: [[3, 2, 'cannon']]}); const gun = g.foePart('cannon'); gun.hp = 50; g.press(); assert.equal(gun.type, 'chicken'); g.run(5.5); assert.equal(gun.type, 'cannon'); assert.equal(gun.hp, 50); },
  pausebutton() { const g = lab('pausebutton', {theirs: [[3, 2, 'cannon']], apart: 9}); g.them.y -= 5; g.them.vx = 3; g.press(); const {x, y} = g.them; g.run(1); assert.equal(g.them.x, x); assert.equal(g.them.y, y); g.run(.5); assert.ok(g.them.y > y && g.them.im > 0); },
  scales() { const g = lab('scales'); g.mine.hp = g.mine.max * .2; g.press(); assert.ok(Math.abs(g.mine.hp / g.mine.max - .6) < .01 && Math.abs(g.theirs.hp / g.theirs.max - .6) < .01); g.run(2); g.mine.hp = 1; g.press(); assert.equal(g.mine.hp, 1, 'once'); },
  redbutton() { const rolls = new Set(); for (let seed = 1; seed < 40 && rolls.size < 6; seed++) { const g = lab('redbutton', {seed: seed * 7919 * 131}); g.press(); rolls.add(g.state.events.find(e => e.type === 'redbutton').roll); g.run(6); assert.ok(g.part('redbutton')?.used ?? true); } assert.equal(rolls.size, 6); },
};

for (const [id, check] of Object.entries(NEW)) test(`new part: ${id}`, check);

test('there are 108 draftable parts, 25 / 34 / 32 / 17, all with their own name and card', () => {
  const ids = Object.keys(sim.PIECES).filter(id => sim.PIECES[id].weight);
  assert.equal(ids.length, 108);
  assert.deepEqual([0, 1, 2, 3].map(t => ids.filter(id => sim.PIECES[id].tier === t).length), [25, 34, 32, 17]);
  for (const key of ['name', 'text']) assert.equal(new Set(ids.map(id => sim.PIECES[id][key])).size, 108, key);
  assert.ok(ids.every(id => sim.PIECES[id].text.length <= 46));
  assert.equal(Object.keys(NEW).length, 50);
});

test('super new parts fire and fight without breaking', () => {
  for (const id of Object.keys(NEW)) {
    const g = lab(id, {boosted: true, theirs: [[3, 2, 'cannon'], [4, 2, 'airhorn']]});
    for (let i = 0; i < 32 * 60 && !g.state.over; i++) {
      g.step({p: {x: 0, fire: i % 50 === 0}, q: {x: 0, fire: i % 70 === 0}});
      assert.ok(g.state.parts.every(p => Number.isFinite(p.x + p.y + p.hp)), id);
    }
    assert.equal(g.state.power, 1, id);
  }
});

test('random bots stacked with the newest parts finish on every arena', () => {
  const ids = Object.keys(NEW);
  for (const [a, arena] of Object.keys(sim.ARENAS).entries()) for (let seed = 1; seed <= 25; seed++) {
    const random = seeded(seed * 7919 + a * 131), bots = grids();
    for (let n = 0; n < 24; n++) {
      const team = n % 2, type = ids[Math.floor(random() * ids.length)];
      const open = [...bots[team].keys()].filter(c => sim.canPlace(bots[team], c % sim.COLS, Math.floor(c / sim.COLS), type));
      if (open.length) { const c = open[Math.floor(random() * open.length)]; sim.place(bots[team], c % sim.COLS, Math.floor(c / sim.COLS), type, team * 2, 'p' + team, 0, random() < .2); }
    }
    const state = sim.createFight(bots, {random, arena});
    for (let i = 0; i < 33 * 60 && !state.over; i++) {
      sim.step(state, {p0: {x: Math.sin(i / 90), fire: i % 30 === 0, aim: i / 40}, p1: {x: 0, fire: i % 40 === 0, aim: -i / 30}}, 1 / 60);
      for (const p of state.parts) assert.ok(Number.isFinite(p.x + p.y + p.hp), `${arena} ${seed}: ${p.type}`);
    }
    assert.ok(state.over, `${arena} ${seed}`);
    assert.ok(state.bodies.length < 400, 'shots are cleared up');
  }
});

// Loads art.js and audio.js against a canvas and a synth that only keep count, so a missing drawing or sound shows up here.
test('every draftable part draws, previews, and has a sound or a button or crash of its own', () => {
  const grad = {addColorStop() {}};
  const ctx = new Proxy({measureText: () => ({width: 10}), createLinearGradient: () => grad, createRadialGradient: () => grad, getTransform: () => ({a: 1, b: 0})},
    {get: (target, key) => key in target ? target[key] : () => {}, set: () => true});
  let notes = 0;
  global.window = {};
  global.document = {createElement: () => ({getContext: () => ctx})};
  global.playGameTone = () => notes++;
  global.AudioContext = class { resume() {} };
  require('../art.js');
  require('../audio.js');
  const art = window.brawlArt(ctx), audio = window.brawlAudio();
  audio.wake();
  for (const id of Object.keys(sim.PIECES)) art.part(id, 0, 0, 50, 0, 0, 0, {used: true, painted: true, gift: 2, copied: 'cannon', super: true, since: .1, charge: 1, stored: 3, fat: 1});
  for (const id of Object.keys(sim.PIECES).filter(id => sim.PIECES[id].weight)) for (let time = 0; time < 8; time += .05) art.demo(id, 0, 0, 300, 160, time, sim.PIECES[id].turns);
  for (const id of Object.keys(NEW)) { const before = notes; audio.play(id, 1); assert.ok(notes > before, `${id} has no sound`); }
});
