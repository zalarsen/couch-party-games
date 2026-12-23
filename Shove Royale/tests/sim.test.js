'use strict';
// node tests/sim.test.js: engine sanity (padding, scaling, shove, dash, meteors, scoring, determinism, full matches end).
const assert = require('assert'), sim = require('../sim.js');
const seats = n => Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, cpu: true}));
const run = (s, secs) => { const ev = []; for (let i = 0; i < secs * 60; i++) ev.push(...sim.step(s, 1 / 60)); return ev; };
const quiet = s => { for (const p of s.players) { p.auto = false; p.in.x = p.in.y = 0; } };
const go = s => { s.phase = 'play'; s.t = 0; quiet(s); };

assert.strictEqual(sim.create(seats(2), {}).n, 8, 'fewer than 8 players are padded with CPUs');
assert.strictEqual(sim.create(seats(90), {}).n, 64, 'capped at 64');
assert(sim.arenaRadius(64) > sim.arenaRadius(8) * 1.8 && sim.arenaRadius(64) < 20, 'arena scales with player count');
assert.deepStrictEqual([1, 2, 7, 8, 16, 17, 40].map(p => sim.placePoints(p, 64)), [5, 3, 3, 1, 1, 0, 0], 'placement points at 64');
assert.deepStrictEqual([1, 2, 3].map(p => sim.placePoints(p, 8)), [5, 1, 0], 'placement points at 8');

{ // shove: a blob in front is knocked away, one behind is not, cooldown holds
  const s = sim.create(seats(8), {seed: 2}); go(s);
  const [a, b, c] = s.players;
  s.players.forEach((p, i) => { p.x = 100; p.y = 100; p.alive = i < 3; });
  Object.assign(a, {x: 0, y: 0, fx: 1, fy: 0}); Object.assign(b, {x: 1.5, y: 0}); Object.assign(c, {x: -1.5, y: 0});
  s.tileState.fill(0); s.coreR = s.rc;
  sim.setInput(s, a.id, {shove: true}); sim.step(s, 1 / 60);
  assert(b.kx > 3 && b.wobble > 0, 'front blob is shoved and wobbles');
  assert(Math.abs(c.kx) < .01, 'blob behind is not');
  const before = b.kx; sim.setInput(s, a.id, {shove: false}); sim.step(s, 1 / 60); sim.setInput(s, a.id, {shove: true}); sim.step(s, 1 / 60);
  assert(b.kx <= before, 'shove cooldown blocks a second one');
  // wobble makes the next shove stronger
  const t = sim.create(seats(8), {seed: 2}); go(t);
  t.players.forEach((p, i) => { p.x = 100; p.alive = i < 2; });
  const hitPower = wob => { Object.assign(t.players[0], {x: 0, y: 0, fx: 1, fy: 0, shoveCd: 0}); Object.assign(t.players[1], {x: 1.5, y: 0, kx: 0, wobble: wob}); t.players[0].pin.shove = false; sim.setInput(t, t.players[0].id, {shove: true}); sim.step(t, 1 / 60); sim.setInput(t, t.players[0].id, {shove: false}); sim.step(t, 1 / 60); return t.players[1].kx; };
  assert(hitPower(1) > hitPower(0) * 1.8, 'wobbling blobs fly further');
}
{ // dash cooldown ~3s and dash collision hits
  const s = sim.create(seats(8), {seed: 3}); go(s);
  s.players.forEach((p, i) => { p.x = 100; p.alive = i < 2; });
  const [a, b] = s.players; Object.assign(a, {x: 0, y: 0, fx: 1, fy: 0}); Object.assign(b, {x: 2.4, y: 0});
  sim.setInput(s, a.id, {dash: true}); run(s, .4);
  assert(b.kx > 3, 'dash hits'); assert(a.dashCd > 2.4 && a.dashCd <= 3, 'dash cooldown about 3 s');
}
{ // a blob on a fallen tile is eliminated, becomes a ghost, and a ghost meteor warns 1.2 s then only pushes
  const s = sim.create(seats(8), {seed: 4}); go(s);
  const [a, b, c] = s.players;
  s.players.forEach((p, i) => { p.x = 100 + i; p.y = 0; p.alive = i < 3; });
  Object.assign(a, {x: 0, y: 0}); Object.assign(b, {x: 1, y: 0}); Object.assign(c, {x: s.R - .3, y: 0});
  const ev = run(s, 45);
  assert(ev.some(e => e.t === 'warn'), 'the outer ring warns'); assert(ev.some(e => e.t === 'drop'), 'then drops');
  assert(!c.alive && ev.some(e => e.t === 'fall' && e.id === c.id), 'edge blob fell');
  s.players.forEach(p => { if (p.id !== c.id && p.alive) { p.x = p.y = 0; p.kx = p.ky = 0; } });
  c.meteorCd = 0; c.in.shove = false; c.pin.shove = false; s.lastMeteor = -99;
  sim.setInput(s, c.id, {shove: true}); const w = sim.step(s, 1 / 60);
  assert(w.some(e => e.t === 'meteorWarn') && s.meteors.length === 1, 'ghost shove drops a meteor target');
  sim.setInput(s, c.id, {shove: false}); sim.step(s, 1 / 60); sim.setInput(s, c.id, {shove: true});
  const w2 = run(s, .3); assert(s.meteors.length === 1 && !w2.some(e => e.t === 'meteor'), 'warning ring lasts about 1.2 s and the global limit/cooldown hold');
  const m = s.meteors[0], alive = sim.aliveCount(s); Object.assign(a, {x: m.x, y: m.y}); // centre of the ring, far from any edge
  const w3 = run(s, 1.2); assert(w3.some(e => e.t === 'meteor'), 'impact after the warning');
  assert(sim.aliveCount(s) === alive, 'a meteor never kills instantly'); assert(Math.hypot(a.kx, a.ky) > 2, 'but it shoves');
}
{ // determinism
  const sig = seed => { const s = sim.create(seats(16), {random: sim.mulberry(seed)}); run(s, 40); return s.players.map(p => p.x.toFixed(3) + p.y.toFixed(3) + p.alive).join(); };
  assert.strictEqual(sig(7), sig(7), 'same seed, same game'); assert.notStrictEqual(sig(7), sig(8));
}
for (const n of [8, 24, 64]) { // whole matches end, standings are sane
  const s = sim.create(seats(n), {random: sim.mulberry(n)});
  let g = 0; const rounds = [];
  while (!s.over && g++ < 60 * 60 * 20) for (const e of sim.step(s, 1 / 60)) if (e.t === 'roundEnd') rounds.push(e.secs);
  assert(s.over && rounds.length === 3, n + ' players: three rounds then done');
  assert(rounds.every(t => t > 15 && t < 160), n + ' players: round lengths ' + rounds.map(Math.round));
  const v = sim.view(s); assert.strictEqual(v.standings[0].id, v.champion); assert(v.standings[0].points >= v.standings.at(-1).points);
  assert(s.players.every(p => p.place >= 1 && p.place <= s.n));
}
console.log('shove royale ok');
