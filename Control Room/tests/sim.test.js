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
const stand = (player, at) => Object.assign(player, {x: at.x, z: at.z});
const ride = sim.RIDES[0];

{ // Fetching the right part fixes a ride; the wrong part does nothing.
  const state = quiet(sim.create(['a'], {random: seeded(1)}));
  const [p] = state.players;
  sim.addJob(state, 'fuse', ride);
  stand(p, {x: sim.ITEMS.gear.x, z: sim.ITEMS.gear.z + 1.4});
  tap(state, 'a', 'a');
  stand(p, ride.at);
  tap(state, 'a', 'a');
  assert.equal(state.jobs.length, 1, 'a gear is not a fuse');
  tap(state, 'a', 'b');
  assert.equal(p.carry, null);
  stand(p, {x: sim.ITEMS.fuse.x, z: sim.ITEMS.fuse.z + 1.4});
  tap(state, 'a', 'a');
  stand(p, ride.at);
  tap(state, 'a', 'a');
  assert.equal(state.jobs.length, 0);
  assert.equal(state.fixed, 1);
}

{ // A jam needs two pairs of hands, and the code goes to somebody's phone.
  const state = quiet(sim.create(['a', 'b'], {random: seeded(2)}));
  const [a, b] = state.players;
  sim.addJob(state, 'jam', ride);
  stand(a, ride.at);
  run(state, 400, p => p.id === 'a' ? {a: true} : idle);
  assert.equal(state.jobs.length, 1, 'one worker cannot heave alone');
  stand(b, ride.at);
  run(state, 200, () => ({a: true}));
  assert.equal(state.jobs.length, 0);

  const job = sim.addJob(state, 'code', ride);
  const step = job.steps[0];
  assert.ok(['a', 'b'].includes(step.reader));
  stand(a, ride.at);
  tap(state, 'a', ['a', 'b', 'dash'][(step.code[0] + 1) % 3]);
  assert.equal(step.entered, 0);
  assert.equal(a.stats.wrong, 1);
  for (const lever of [...step.code]) tap(state, 'a', ['a', 'b', 'dash'][lever]);
  assert.equal(state.jobs.length, 0);
}

{ // The blackout needs every breaker held at the same moment.
  const state = quiet(sim.create(['a', 'b', 'c', 'd'], {random: seeded(3)}));
  const job = sim.addJob(state, 'blackout', null);
  const {spots} = job.steps[0];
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
  const chase = sim.addJob(state, 'escape', ride);
  const [critter] = chase.steps[0].critters;
  stand(a, critter);
  tap(state, 'a', 'a');
  assert.equal(critter.holder, 'a');
  const code = sim.addJob(state, 'code', sim.RIDES[1]);
  code.steps[0].reader = 'a';
  sim.step(state, {b: idle});
  assert.equal(critter.holder, null);
  assert.equal(code.steps[0].reader, 'b');
}

// A crew of simple bots: each one takes a job and does the obvious thing. It proves every kind of
// job can be finished and that a whole shift is winnable.
function bot(state, p, memory) {
  const at = state.players.indexOf(p);
  // Hand out places job by job: all-hands first, then whatever runs out soonest, as many bots as it needs.
  const seats = [...state.jobs].sort((a, b) => b.alarm - a.alarm || a.left - b.left).flatMap(j => {
    const s = j.steps[j.at];
    return Array(j.alarm ? state.players.length : s.type === 'hold' ? Math.max(s.need, s.together ? s.spots.length : 1) : 1).fill(j);
  });
  if (!seats.length) return idle;
  const team = seats[at % seats.length];
  const step = team.steps[team.at];
  let goal, press = {};
  if (step.type === 'fetch') {
    if (p.carry && p.carry.item !== step.item) press = {b: true};
    goal = p.carry?.item === step.item ? step.spot : sim.ITEMS[step.item];
    press.a = true;
  } else if (step.type === 'chase') {
    goal = p.carry ? step.spot : step.critters.find(c => !c.done && c.holder === null) ?? step.spot;
    press = {a: true};
  } else if (step.type === 'code') {
    goal = step.spot;
    press = {[['a', 'b', 'dash'][step.code[step.entered]]]: true};
  } else {
    const open = step.spots.filter(s => !s.done);
    const rank = seats.slice(0, at % seats.length).filter(j => j === team).length;
    goal = open[Math.floor(rank / step.need) % open.length];
    press = {a: true};
  }
  const dx = goal.x - p.x, dz = goal.z - p.z, far = Math.hypot(dx, dz) > 1.2;
  // Taps must be released between presses; holds stay down.
  memory.beat = !memory.beat;
  if (step.type !== 'hold' && !memory.beat) press = {};
  if (!far) return {x: 0, y: 0, ...press};
  // Sidestep furniture that sits between the bot and its goal.
  const last = memory.last ?? {x: 0, z: 0};
  memory.stuck = Math.hypot(p.x - last.x, p.z - last.z) < .05 ? (memory.stuck ?? 0) + 1 : Math.max(0, (memory.stuck ?? 0) - .2);
  memory.last = {x: p.x, z: p.z};
  const turn = memory.stuck > 4 ? 1.3 : 0, angle = Math.atan2(dz, dx) + turn;
  return {x: Math.cos(angle), y: Math.sin(angle)};
}

for (const n of [1, 2, 4, 8]) {
  const state = sim.create(Array.from({length: n}, (_, i) => 'p' + i), {random: seeded(10 + n)});
  const memory = state.players.map(() => ({}));
  let ticks = 0;
  while (!state.over && ticks++ < 30000) {
    run(state, 1, p => bot(state, p, memory[state.players.indexOf(p)]));
  }
  console.log(`${n} bot(s): fixed ${state.fixed}, failed ${state.failed}, rating ${Math.round(state.rating)}, $${Math.round(state.money)}, stars ${sim.stars(state)}`);
  assert.ok(state.over);
  assert.ok(state.fixed >= 5, `${n} bots should fix things`);
}

{ // A phone's picture of the worst moment fits one relay frame and keeps other people's codes secret.
  const ids = Array.from({length: 8}, (_, i) => 'p' + i);
  const state = quiet(sim.create(ids, {random: seeded(6)}));
  state.players.forEach(p => Object.assign(p, {name: 'WWWWWWWWWWWW', color: '#ffffff', x: -27.35, z: -17.35}));
  sim.addJob(state, 'storm', null);
  for (const r of sim.RIDES) sim.addJob(state, r.key === 'snacks' ? 'escape' : 'code', r);
  const picture = sim.snapshot(state, 'p0');
  const bytes = Buffer.byteLength(JSON.stringify({control: {state: picture, color: '#ffffff', me: 'p0', phase: 'play', view: 'phones'}}));
  console.log(`worst phone picture: ${bytes} bytes`);
  assert.ok(bytes < 7500);
  for (const job of picture.jobs) if (job.steps[0].code) assert.equal(job.steps[0].reader, 'p0');
}

{ // Doing nothing closes the park.
  const state = sim.create(['a'], {random: seeded(5)});
  run(state, 360 * 60);
  assert.ok(state.closed);
  assert.equal(sim.stars(state), 0);
}
console.log('Control Room rules: ok');
