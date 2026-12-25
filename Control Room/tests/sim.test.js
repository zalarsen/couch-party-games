// Run: node "Control Room/tests/sim.test.js"
const assert = require('node:assert');
const sim = require('../sim.js');

function seeded(seed) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}
const idle = {x: 0, y: 0};
const quiet = state => { state.nextJob = 1e9; state.alarms = []; return state; };
function run(state, ticks, input = () => idle) {
  for (let i = 0; i < ticks; i++) sim.step(state, Object.fromEntries(state.players.map(p => [p.id, input(p)])));
}
function tap(state, id, button) {
  run(state, 1);
  run(state, 1, p => p.id === id ? {[button]: true} : idle);
}
const stand = (player, at) => Object.assign(player, {x: at.x, z: at.z, vx: 0, vz: 0, warp: 999});
const pier = sim.maps.pier, ride = pier.rides[0];

{ // Every map is large, and every place a job can send you can be walked to.
  for (const map of Object.values(sim.maps)) {
    assert.ok(map.half[0] * map.half[1] >= 1700, map.key + ' is large');
    const goals = [...map.rides.map(r => r.at), ...map.breakers, ...map.tiedowns, ...Object.values(map.items).map(i => ({x: i.x, z: i.z + 1.6})), ...map.portals.flat(),
      ...map.rides.flatMap(r => [-1, 1].map(s => ({x: r.x + s * (r.solid + 1.4), z: r.z})))];
    for (const goal of goals) {
      assert.ok(!sim.blocked(map, goal.x, goal.z, .5), `${map.key}: ${JSON.stringify(goal)} is inside something`);
      assert.ok(sim.route(map, map.spawn, goal), `${map.key}: cannot walk to ${JSON.stringify(goal)}`);
    }
  }
}

{ // Forward is where you face; right is right.
  const state = quiet(sim.create(['a'], {random: seeded(1)}));
  const [p] = state.players, x = p.x, z = p.z;
  run(state, 20, () => ({x: 0, y: -1}));
  assert.ok(p.z < z - 2 && Math.abs(p.x - x) < .1, 'forward goes north to begin with');
  run(state, 20, () => ({x: 1, y: 0}));
  assert.ok(p.x > x + 2);
  run(state, 30, () => ({x: 0, y: 0, turn: 1}));
  assert.ok(p.yaw < Math.PI - 1, 'turning right lowers yaw');
}

{ // Fetching the right part fixes a ride, and the plan walks you through it.
  const state = quiet(sim.create(['a'], {random: seeded(1)}));
  const [p] = state.players;
  sim.addJob(state, 'fuse', ride);
  run(state, 1);
  let plan = sim.objective(state, p);
  assert.match(plan.steps[plan.now], /Grab Fuse/);
  assert.deepEqual(plan.target, pier.items.fuse);
  stand(p, {x: pier.items.gear.x, z: pier.items.gear.z + 1.4});
  tap(state, 'a', 'a');
  stand(p, ride.at);
  tap(state, 'a', 'a');
  assert.equal(state.jobs.length, 1, 'a gear is not a fuse');
  tap(state, 'a', 'b');
  stand(p, {x: pier.items.fuse.x, z: pier.items.fuse.z + 1.4});
  tap(state, 'a', 'a');
  plan = sim.objective(state, p);
  assert.match(plan.steps[plan.now], /Carry it to Ferris/);
  stand(p, ride.at);
  tap(state, 'a', 'a');
  assert.equal(state.jobs.length, 0);
  assert.equal(state.fixed, 1);
}

{ // A jam needs two pairs of hands; codes go to a phone; B looks at the next job.
  const state = quiet(sim.create(['a', 'b'], {random: seeded(2)}));
  const [a, b] = state.players;
  sim.addJob(state, 'jam', ride);
  stand(a, ride.at);
  run(state, 400, p => p.id === 'a' ? {a: true} : idle);
  assert.equal(state.jobs.length, 1, 'one worker cannot heave alone');
  stand(b, ride.at);
  run(state, 200, () => ({a: true}));
  assert.equal(state.jobs.length, 0);

  const job = sim.addJob(state, 'code', ride), step = job.steps[0];
  stand(a, ride.at);
  tap(state, 'a', ['a', 'b', 'dash'][(step.code[0] + 1) % 3]);
  assert.equal(a.stats.wrong, 1);
  for (const lever of [...step.code]) tap(state, 'a', ['a', 'b', 'dash'][lever]);
  assert.equal(state.jobs.length, 0);

  sim.addJob(state, 'fuse', pier.rides[1]);
  sim.addJob(state, 'gear', pier.rides[2]);
  stand(a, pier.spawn);
  run(state, 1);
  const before = a.focus;
  tap(state, 'a', 'b');
  assert.notEqual(a.focus, before);
}

{ // The blackout needs every breaker held at the same moment.
  const state = quiet(sim.create(['a', 'b', 'c', 'd'], {random: seeded(3)}));
  const job = sim.addJob(state, 'blackout', null), {spots} = job.steps[0];
  assert.equal(spots.length, 4);
  state.players.forEach((p, i) => stand(p, spots[i]));
  run(state, 300, p => p.id === 'd' ? idle : {a: true});
  assert.equal(state.jobs.length, 1);
  run(state, 200, () => ({a: true}));
  assert.equal(state.jobs.length, 0);
}

{ // A phone that leaves drops its animal and hands its code to someone else.
  const state = quiet(sim.create(['a', 'b'], {random: seeded(4)}));
  const [a] = state.players;
  const chase = sim.addJob(state, 'escape', ride), [critter] = chase.steps[0].critters;
  stand(a, critter);
  tap(state, 'a', 'a');
  assert.equal(critter.holder, 'a');
  const code = sim.addJob(state, 'code', pier.rides[1]);
  code.steps[0].reader = 'a';
  sim.step(state, {b: idle});
  assert.equal(critter.holder, null);
  assert.equal(code.steps[0].reader, 'b');
}

{ // Ice slides, belts carry, teleporters jump.
  const frost = quiet(sim.create(['a'], {map: 'frost', random: seeded(7)}));
  const [p] = frost.players;
  stand(p, {x: -12, z: 8});
  run(frost, 40, () => ({x: 0, y: -1}));
  const z = p.z;
  run(frost, 20);
  assert.ok(p.z < z - 1, 'you keep sliding on ice');
  const belt = quiet(sim.create(['a'], {random: seeded(7)})), q = belt.players[0];
  stand(q, {x: 0, z: -2});
  run(belt, 30);
  assert.ok(q.x > 2);
  const space = quiet(sim.create(['a'], {map: 'orbit', random: seeded(7)})), s = space.players[0];
  const [from, to] = sim.maps.orbit.portals[0];
  Object.assign(s, {x: from.x, z: from.z, warp: 0});
  run(space, 1);
  assert.ok(Math.hypot(s.x - to.x, s.z - to.z) < 1);
}

// A crew of simple bots: each follows the plan the game itself shows them.
function bot(state, p, memory) {
  const plan = sim.objective(state, p);
  if (!plan?.target) return idle;
  memory.beat = !memory.beat;
  const step = plan.job.steps[plan.job.at];
  const here = sim.reachable(state, p);
  let press = {};
  if (step.type === 'code' && here?.kind === 'code') press = {[['a', 'b', 'dash'][step.code[step.entered]]]: true};
  else if (here && here.kind !== 'code') press = {a: true};
  if (p.carry?.item && step.type === 'fetch' && p.carry.item !== step.item) press = {b: true};
  if (here?.kind !== 'hold' && !memory.beat) press = {};
  if (Math.hypot(plan.target.x - p.x, plan.target.z - p.z) < 1.7) return {x: 0, y: 0, ...press};
  const goal = `${plan.target.x},${plan.target.z}`;
  if (memory.goal !== goal || !(memory.age-- > 0)) {
    memory.path = sim.route(sim.maps[state.map], p, plan.target) ?? [plan.target];
    memory.goal = goal;
    memory.age = 20;
  }
  while (memory.path.length > 1 && Math.hypot(memory.path[0].x - p.x, memory.path[0].z - p.z) < .7) memory.path.shift();
  const next = memory.path[0];
  return {x: 0, y: -1, yaw: Math.atan2(next.x - p.x, next.z - p.z), ...press};
}

for (const map of Object.keys(sim.maps)) {
  const results = [1, 2, 4, 8].map(n => {
    const state = sim.create(Array.from({length: n}, (_, i) => 'p' + i), {map, random: seeded(10 + n)});
    const memory = state.players.map(() => ({}));
    let ticks = 0;
    while (!state.over && ticks++ < 30000) run(state, 1, p => bot(state, p, memory[state.players.indexOf(p)]));
    assert.ok(state.over);
    assert.ok(state.fixed >= 4, `${map}: ${n} bots should fix things, fixed ${state.fixed}`);
    return `${n}p ${state.fixed}/${state.failed} r${Math.round(state.rating)}`;
  });
  console.log(map.padEnd(7), 'fixed/lost rating:', results.join('  '));
}

{ // A phone's picture of the worst moment fits one relay frame and keeps other people's codes secret.
  for (const map of Object.values(sim.maps)) {
    const state = quiet(sim.create(Array.from({length: 8}, (_, i) => 'p' + i), {map: map.key, random: seeded(6)}));
    state.players.forEach(p => Object.assign(p, {name: 'WWWWWWWWWWWW', color: '#ffffff', x: -47.35, z: -37.35, carry: {item: 'critter', job: 99}}));
    sim.addJob(state, 'storm', null);
    for (const r of map.rides) sim.addJob(state, r.key === 'snacks' ? 'escape' : 'code', r);
    const picture = sim.snapshot(state, 'p0');
    const bytes = Buffer.byteLength(JSON.stringify({control: {state: picture, color: '#ffffff', me: 'p0', phase: 'play', view: 'phones', paused: false}}));
    assert.ok(bytes < 7500, `${map.key}: ${bytes} bytes`);
    for (const job of picture.jobs) if (job.steps.at(-1).code) assert.equal(job.steps.at(-1).reader, 'p0');
  }
}

{ // Doing nothing closes the park.
  const state = sim.create(['a'], {random: seeded(5)});
  run(state, 360 * 60);
  assert.ok(state.closed);
  assert.equal(sim.stars(state), 0);
}
console.log('Control Room rules: ok');
