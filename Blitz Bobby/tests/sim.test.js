'use strict';
// node tests/sim.test.js: course reachability, shoving, lava, stomps, scoring, and bot matches that finish.
const assert = require('assert'), sim = require('../sim.js');
const {CFG} = sim;
const seats = n => Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, cpu: true}));
const run = (s, secs) => { const ev = []; for (let i = 0; i < secs * 60; i++) ev.push(...sim.step(s, 1 / 60)); return ev; };
// A still test bench: humans with no input, everyone else dead, the round already running.
function bench(n, seed = 2) {
  const s = sim.create(seats(6), {seed});
  s.phase = 'play'; s.t = 0; s.events.length = 0;
  s.players.forEach((p, i) => { p.auto = false; p.alive = i < n; p.x = -10 + i * 4; });
  return s;
}

assert.strictEqual(sim.create(seats(1)).players.length, CFG.minBobbies, 'a lone player gets bots');
assert.strictEqual(sim.create(seats(50)).players.length, CFG.maxPlayers, 'capped');

// every platform is within one jump of something a tier below
for (let seed = 1; seed <= 300; seed++) {
  const plats = sim.course(sim.mulberry(seed), seed % 2 ? 6 : 24);
  for (const pl of plats.slice(1)) {
    const reach = plats.some(low => low.tier === pl.tier - 1 && Math.max(0, Math.abs(pl.x - low.x) - (pl.w + low.w) / 2) < 3.5);
    assert(reach, `seed ${seed} tier ${pl.tier} is reachable`);
    assert(Math.abs(pl.x) <= CFG.halfW, 'inside the canyon');
  }
}

{ // shove: the one in front flies, the one behind does not, the cooldown holds, a shield blocks
  const s = bench(3), [a, b, c] = s.players;
  Object.assign(a, {x: 0, z: 0, fx: 1, fz: 0}); Object.assign(b, {x: 1.5, z: 0}); Object.assign(c, {x: -2.2, z: 0});
  sim.setInput(s, a.id, {shove: true}); run(s, 1 / 60);
  assert(b.kx > 10 && b.vy > 0, 'front Bobby is launched');
  assert.strictEqual(c.kx, 0, 'Bobby behind is not');
  assert.strictEqual(b.hitBy, a.id);
  const before = b.kx;
  sim.setInput(s, a.id, {shove: false}); run(s, 1 / 60); sim.setInput(s, a.id, {shove: true}); run(s, 1 / 60);
  assert(b.kx < before, 'cooldown blocks a second shove');
  const t = bench(2);
  Object.assign(t.players[0], {x: 0, z: 0}); Object.assign(t.players[1], {x: 1.5, z: 0, power: 'shield', powerT: 5});
  sim.setInput(t, 'p0', {shove: true}); run(t, 1 / 60);
  assert.strictEqual(t.players[1].kx, 0, 'shield');
}

{ // one hot-foot rescue, then death, with the KO credited to whoever shoved
  const s = bench(3), [a, b] = s.players;
  s.lava = .5; b.hitBy = a.id; b.hitAt = 0; a.y = s.players[2].y = 30; a.vy = s.players[2].vy = 30;
  assert(run(s, 1 / 60).some(e => e.t === 'burn' && e.id === b.id) && b.alive, 'first touch bounces');
  s.lava = b.y + 1;
  assert(run(s, 1 / 60).some(e => e.t === 'die' && e.by === a.id), 'second touch kills');
  assert.strictEqual(a.kos, 1);
}

{ // stomping squashes the one underneath
  const s = bench(2), [a, b] = s.players;
  Object.assign(b, {x: 0, z: 0}); Object.assign(a, {x: 0, z: 0, y: 1.5, vy: -10, ground: -1});
  assert(run(s, 1 / 60).some(e => e.t === 'stomp' && e.id === b.id) && a.vy > 0 && b.stun > 0);
}

{ // jumping reaches the next tier
  const s = bench(2), p = s.players[0];
  const low = s.plats.find(pl => pl.tier === 1);
  s.players[1].y = 0;
  Object.assign(p, {x: low.x, z: low.z});
  sim.setInput(s, p.id, {jump: true}); run(s, .8);
  assert.strictEqual(p.ground, low.id, 'landed on tier 1 from underneath');
}

{ // whole bot matches finish, bots climb, the crown gets taken, and it is repeatable
  let summits = 0, rounds = 0, best = 0, stomps = 0, kos = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const s = sim.create(seats(seed < 4 ? 8 : 24), {seed});
    for (let i = 0; i < 400 * 60 && s.phase !== 'over'; i++) {
      for (const e of sim.step(s, 1 / 60)) {
        if (e.t === 'roundEnd') { rounds++; summits += e.summit; best += Math.max(...s.players.map(p => p.best)); }
        if (e.t === 'stomp') stomps++;
        if (e.t === 'die' && e.by) kos++;
      }
    }
    assert.strictEqual(s.phase, 'over', `seed ${seed} finished`);
    assert(s.champion);
    for (const p of s.players) assert([p.x, p.y, p.z].every(Number.isFinite));
  }
  console.log(`rounds ${rounds}, summit wins ${summits}, mean best height ${(best / rounds).toFixed(1)} of ${(CFG.tiers * CFG.rise).toFixed(1)}, KOs ${kos}, stomps ${stomps}`);
  assert(summits >= rounds / 4, 'bots can reach the crown');
  assert(kos >= rounds / 2, 'shoves put Bobbies in the lava');
  const a = sim.create(seats(8), {seed: 9}), b = sim.create(seats(8), {seed: 9});
  run(a, 40); run(b, 40);
  assert.deepStrictEqual(a.players.map(p => [p.x, p.y, p.alive]), b.players.map(p => [p.x, p.y, p.alive]), 'deterministic');
}
console.log('blitz bobby sim: ok');
