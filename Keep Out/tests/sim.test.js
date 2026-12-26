// Run: node "Keep Out/tests/sim.test.js"
const assert = require('node:assert');
const sim = require('../sim.js');

let n = 1;
const random = () => (n = (n * 9301 + 49297) % 233280) / 233280;
const skip = (state, phase) => { while (state.phase !== phase && state.phase !== 'over') sim.step(state, {}); };

// Every layout is walkable: with its hazards switched off, CPU runners climb it without a fall and break the crystal.
for (const [map, {course}] of sim.MAPS.entries()) {
  for (let seed = 0; seed < 8; seed++) {
    sim.setCourse(map);
    sim.COURSE.hazards = [];
    const state = sim.create([], {random});
    state.defender.cpu = false;
    let falls = 0;
    while (state.phase !== 'over') falls += sim.step(state).filter(e => e.type === 'ko').length;
    assert.strictEqual(falls, 0, 'runners can walk ' + course.name);
    assert.strictEqual(state.winner, 'runners', course.name);
  }
  // Everything that should stand on a ledge does, and fits on the phone's map.
  const stands = p => [...course.solids, ...course.tiles].some(s => p.x >= s.x0 && p.x <= s.x1 && p.z >= s.z0 && p.z <= s.z1 && s.y === p.y);
  for (const pad of course.pads) if (pad.type !== 'side') assert(stands(pad), `${course.name} ${pad.type} pad ${pad.x},${pad.z}`);
  for (const p of [...course.checkpoints, course.crystal, ...course.hazards.filter(h => h.type !== 'gust')]) assert(stands(p), `${course.name} ${p.x},${p.z}`);
  for (const s of course.solids) assert(s.x0 >= -22 && s.x1 <= 22 && s.z0 >= -13 && s.z1 <= 13, course.name);
  assert(sim.LEVELS[course.level] && course.blurb && course.theme);
}
// With hazards on, the climb is harder but still possible on every map.
for (const [map, {course}] of sim.MAPS.entries()) {
  let hits = 0, hurt = 0;
  for (let seed = 0; seed < 8; seed++) {
    const state = sim.create([], {random, map});
    state.defender.cpu = false;
    for (let guard = 0; state.phase !== 'over' && guard < 60 * 300; guard++) for (const e of sim.step(state)) {
      if (e.type === 'strike') hits++;
      if (e.type === 'hurt' || (e.type === 'ko' && e.cause === 'fall')) hurt++;
    }
  }
  console.log(course.name, 'strikes', hits, 'knocks', hurt);
  assert(hits >= 8, 'runners still reach the crystal on ' + course.name);
}
// Every hazard type hurts or shoves, and a crumbling stone drops and returns.
for (const type of ['jet', 'bolt', 'saw', 'gust']) {
  const map = sim.MAPS.findIndex(m => m.course.hazards.some(h => h.type === type));
  const state = sim.create([{id: 'a'}], {random, cpuRunners: 1, map});
  state.defender.cpu = false;
  skip(state, 'raid');
  const r = state.runners[0], h = sim.COURSE.hazards.find(x => x.type === type);
  const x = type === 'gust' ? (h.x0 + h.x1) / 2 : h.x, z = type === 'gust' ? (h.z0 + h.z1) / 2 : h.z;
  let affected = false;
  for (let i = 0; i < 60 * 12 && !affected; i++) {
    Object.assign(r, {x, y: h.y, z: type === 'saw' ? sim.hazardAt(h, state.time + sim.TICK).z : z, safe: 0, vx: 0, vy: 0, vz: 0});
    const events = sim.step(state, {a: {x: 0, y: 0}});
    affected = events.some(e => e.type === 'hurt' && e.cause === type) || (type === 'gust' && r.vz * h.dir > .1);
  }
  assert(affected, type + ' does its job');
}
{
  const state = sim.create([{id: 'a'}], {random, cpuRunners: 1, map: sim.MAPS.findIndex(m => m.course.tiles.length)});
  skip(state, 'raid');
  const r = state.runners[0], t = state.tiles[0];
  Object.assign(r, {x: (t.x0 + t.x1) / 2, y: t.y, z: (t.z0 + t.z1) / 2, vx: 0, vz: 0, ground: t});
  for (let i = 0; i < 70; i++) sim.step(state, {a: {x: 0, y: 0}});
  assert(t.gone > 0 && r.y < t.y, 'the stone drops');
  for (let i = 0; i < 200; i++) sim.step(state, {a: {x: 0, y: 0}});
  assert(!t.gone, 'and comes back');
}
sim.setCourse(0);

// Orders are checked: money, pad type, occupancy, phase and junk.
{
  const state = sim.create([{id: 'd'}, {id: 'a'}], {random, defender: 'd'});
  const pad = type => sim.COURSE.pads.find(p => p.type === type).id;
  assert(!state.defender.cpu && state.runners.length === 3 && !state.runners.some(r => r.id === 'd'));
  assert(!sim.command(state, {type: 'build', pad: pad('floor'), kind: 'cannon'}), 'wrong pad type');
  assert(!sim.command(state, {type: 'build', pad: 999, kind: 'spikes'}));
  assert(!sim.command(state, {type: 'build', pad: pad('floor'), kind: 'toString'}));
  assert(!sim.command(state, null));
  assert(!sim.command(state, {type: 'meteor', x: 0, z: 0}), 'meteor only during a raid');
  const purse = state.defender.gold;
  assert(sim.command(state, {type: 'build', pad: pad('side'), kind: 'cannon'}));
  assert(!sim.command(state, {type: 'build', pad: pad('side'), kind: 'fan'}), 'occupied');
  assert.strictEqual(state.defender.gold, purse - 100);
  assert(sim.command(state, {type: 'upgrade', pad: pad('side')}));
  const left = state.defender.gold;
  assert(left < purse - 100);
  assert(sim.command(state, {type: 'sell', pad: pad('side')}));
  assert.strictEqual(state.defender.gold, left + Math.round((purse - left) * sim.SELL));
  // Banked gold earns interest between waves.
  skip(state, 'raid');
  const interest = [];
  while (!interest.length && state.phase !== 'over') for (const e of sim.step(state, {a: {x: 0, y: 0}})) if (e.type === 'build-phase') interest.push(e.interest);
  assert(interest[0] > 0);
}

// Physics: a jump rises and lands; walking off the edge falls and costs the runner a life.
{
  const state = sim.create([{id: 'a'}], {random, cpuRunners: 1});
  const r = state.runners[0];
  skip(state, 'raid');
  for (let i = 0; i < 30; i++) sim.step(state, {a: {x: 0, y: 0}});
  let top = 0;
  for (let i = 0; i < 70; i++) { sim.step(state, {a: {x: 0, y: 0, jump: i < 40}}); top = Math.max(top, r.y); }
  assert(top > 1.4 && top < 2.2, 'jump height ' + top);
  assert(r.ground && r.y === 0);
  for (let i = 0; i < 400 && r.down <= 0; i++) sim.step(state, {a: {x: 0, y: 1}});
  assert(r.down > 0 && r.stats.falls === 1);
}

// Every tower hurts or moves a runner who stands in its way.
for (const [kind, spec] of Object.entries(sim.TOWERS)) {
  if (kind === 'mine') continue;
  const state = sim.create([{id: 'a'}], {random, cpuRunners: 1});
  const r = state.runners[0];
  state.defender.cpu = false;
  state.defender.gold = 999;
  skip(state, 'build');
  const pad = kind === 'boulder' ? sim.COURSE.pads.find(p => p.type === 'drop' && p.y === 0)
    : spec.pad === 'side' ? sim.COURSE.pads.find(p => p.type === 'side' && p.y < 1 && p.x === 1) : sim.COURSE.pads.find(p => p.type === 'floor' && p.x === -2 && p.y === 0);
  assert(sim.command(state, {type: 'build', pad: pad.id, kind}), kind);
  skip(state, 'raid');
  const at = kind === 'boulder' ? {x: 14, z: 6.5} : spec.pad === 'side' ? {x: 1, z: 6.5} : {x: -2, z: 6.5};
  let affected = false;
  for (let i = 0; i < 60 * 12 && !affected; i++) {
    if (i === 0) Object.assign(r, {x: at.x, y: 0, z: at.z, vx: 0, vz: 0, safe: 0, check: 0});
    if (kind === 'ice') { for (let k = 0; k < 20; k++) sim.step(state, {a: {x: 0, y: 0}}); r.vx = 5; for (let k = 0; k < 10; k++) sim.step(state, {a: {x: 0, y: 0}}); affected = r.vx > 3; break; }
    const events = sim.step(state, {a: {x: 0, y: 0}});
    affected = events.some(e => (e.type === 'hurt' || e.type === 'ko') && e.runner === r) || (kind === 'fan' && r.z < at.z - 1);
  }
  assert(affected, kind + ' does its job');
}

// Gold mines pay while the round runs, and a raider who lingers wrecks one.
{
  const state = sim.create([{id: 'd'}, {id: 'a'}], {random, defender: 'd', cpuRunners: 1});
  const plot = sim.COURSE.pads.find(p => p.type === 'mine');
  assert(!sim.command(state, {type: 'build', pad: sim.COURSE.pads.find(p => p.type === 'floor').id, kind: 'mine'}), 'mines need a mine plot');
  assert(!sim.command(state, {type: 'build', pad: plot.id, kind: 'hammer'}), 'floor towers do not fit a mine plot');
  skip(state, 'build');
  assert(sim.command(state, {type: 'build', pad: plot.id, kind: 'mine'}));
  const gold = state.defender.gold;
  for (let i = 0; i < 120; i++) sim.step(state, {});
  assert(state.defender.gold > gold + 2 * sim.MINE.rate[1] * .9, 'a mine pays in the break');
  assert(sim.mineRate(state) === sim.MINE.rate[1]);
  skip(state, 'raid');
  const r = state.runners[0];
  Object.assign(r, {x: plot.x, y: plot.y, z: plot.z, vx: 0, vz: 0, ground: sim.COURSE.solids.find(s => plot.x > s.x0 && plot.x < s.x1 && plot.z > s.z0 && plot.z < s.z1 && s.y === plot.y), safe: 99});
  for (let i = 0; i < 60 * 2; i++) { Object.assign(r, {x: plot.x, y: plot.y, z: plot.z, vy: 0}); sim.step(state, {a: {x: 0, y: 0}}); }
  assert(!sim.towerAt(state, plot.id) && state.defender.stats.wrecked === 1, 'a raider can wreck it');
}

// A sprung spring throws the raider off the path, never up onto a higher tier, on every map.
for (const map of sim.MAPS.keys()) for (const pad of (sim.setCourse(map), sim.COURSE.pads).filter(p => p.type === 'floor' && p.y < 5)) {
  const state = sim.create([{id: 'a'}], {random, cpuRunners: 1, map});
  state.defender.cpu = false;
  state.defender.gold = 999;
  const r = state.runners[0];
  skip(state, 'build');
  assert(sim.command(state, {type: 'build', pad: sim.COURSE.pads[pad.id].id, kind: 'spring'}));
  skip(state, 'raid');
  const ground = sim.COURSE.solids.find(s => pad.x > s.x0 && pad.x < s.x1 && pad.z > s.z0 && pad.z < s.z1 && s.y === pad.y);
  Object.assign(r, {x: pad.x, y: pad.y, z: pad.z, vx: 3, vz: 0, ground, safe: 0, check: 0});
  let best = pad.y;
  for (let i = 0; i < 90; i++) { sim.step(state, {a: {x: 0, y: 0}}); best = Math.max(best, r.y); }
  assert(best < pad.y + 2.2, 'springs cannot launch past a tier step');
  assert(!r.ground || r.y <= pad.y + .01, 'and never land on higher ground');
  assert(Math.abs(r.x - pad.x) < 1.5, 'and carry no forward speed');
}
sim.setCourse(0);

// Jump plus dive must not climb a whole tier and skip the course.
for (const [y, z] of [[0, 4], [2.4, -2.5]]) for (let when = 14; when < 34; when++) for (let back = 0; back < 3; back += .1) {
  const state = sim.create([{id: 'a'}], {random, cpuRunners: 1});
  const r = state.runners[0];
  state.defender.cpu = false;
  skip(state, 'raid');
  Object.assign(r, {x: 0, y, z: z + back, ground: sim.COURSE.solids.find(s => s.y === y && s.x0 === -4)});
  for (let i = 0; i < 60; i++) {
    sim.step(state, {a: {x: 0, y: -1, jump: true, dive: i >= when}});
    assert(!(r.ground && r.y > y + 2), `climbed from ${y}`);
  }
}

// No camping a respawn, no strolling ahead during a break, and CPU runners find their way after a knock.
{
  const state = sim.create([{id: 'a'}], {random, cpuRunners: 1});
  const r = state.runners[0];
  state.defender.cpu = false;
  state.defender.gold = 999;
  skip(state, 'raid');
  const meteor = () => { state.defender.cooldown = 0; r.safe = 0; assert(sim.command(state, {type: 'meteor', x: r.x, y: r.y, z: r.z}));
    for (let i = 0; i < 80; i++) sim.step(state, {a: {x: 0, y: 0}}); };
  meteor();
  assert.strictEqual(r.hp, 3, 'safe on the checkpoint');
  Object.assign(r, {x: 0, z: 6.5});
  meteor();
  assert(r.hp < 3);
  // Thrown back behind a gap with a later route node: resync to the platform underfoot.
  Object.assign(r, {x: -14, y: 0, z: 6.5, node: 4, down: 0, stun: 0, vx: 0, vy: 0, vz: 0, ground: sim.COURSE.solids[0]});
  sim.think(state, r);
  assert.strictEqual(r.node, 0);
  skip(state, 'build');
  for (let i = 0; i < 300; i++) sim.step(state, {a: {x: 1, y: 0}});
  assert(Math.abs(r.x - sim.COURSE.checkpoints[r.check].x) <= 3.01, 'held at the checkpoint');
}

// Whole rounds with a CPU defender finish, spend money and never lose a runner out of bounds.
{
  const tally = {runners: 0, defender: 0};
  for (let i = 0; i < 12; i++) {
    const state = sim.create([], {random, cpuRunners: 3});
    for (let guard = 0; state.phase !== 'over' && guard < 60 * 300; guard++) {
      sim.step(state);
      for (const r of state.runners) assert([r.x, r.y, r.z, r.vx, r.vy, r.vz].every(Number.isFinite));
      assert(state.defender.gold >= 0);
    }
    assert(state.winner && state.defender.stats.spent > 0);
    tally[state.winner]++;
  }
  console.log('CPU rounds won', tally);
}
console.log('keep out sim ok');
