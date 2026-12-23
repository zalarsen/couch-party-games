'use strict';
// node tests/sim.test.js: team plan, layouts, boost/bomb rules, power tiles, AFK, determinism, a CPU game ends.
const assert = require('assert'), sim = require('../sim.js');
const {mulberry} = sim;
const seats = (n, cpu = false) => Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, cpu}));
const run = (s, secs) => { for (let i = 0; i < secs * 60; i++) sim.step(s, 1 / 60); };
const toPlay = s => { while (s.phase !== 'play') sim.step(s, 1 / 60); };

assert.deepStrictEqual([8, 11, 12, 31, 32, 64].map(n => sim.plan(n).teams), [2, 2, 3, 3, 4, 4], 'team count by player count');
assert(sim.plan(64).W * sim.plan(64).H >= 2300 && sim.plan(8).W * sim.plan(8).H < sim.plan(64).W * sim.plan(64).H, 'grid scales');
let s = sim.create(seats(10), {random: mulberry(1)});
assert.strictEqual(s.players.length, 10); assert.strictEqual(s.players.filter(p => p.team === 0).length, 5);
s = sim.create(seats(13), {random: mulberry(1)});
assert.strictEqual(s.players.length, 15, 'CPU buddies even the teams'); assert.strictEqual(s.players.filter(p => p.buddy).length, 2);
assert.strictEqual(s.players.find(p => p.id === 'p4').team, 1, 'round robin by join order');

// every layout is one connected floor
for (const n of [8, 24, 64]) {
  const g = sim.create(seats(n, true), {random: mulberry(n), cfg: {roundTime: 2, hold: .1}});
  const kinds = new Set();
  for (let r = 0; r < 3; r++) {
    kinds.add(g.layout);
    const first = g.solid.findIndex(v => v === 0), seen = new Uint8Array(g.W * g.H), q = [first]; seen[first] = 1;
    while (q.length) { const c = q.pop(); for (const d of [1, -1, g.W, -g.W]) { const nx = c + d; if (nx >= 0 && nx < seen.length && !seen[nx] && !g.solid[nx] && Math.abs((nx % g.W) - (c % g.W)) <= 1) { seen[nx] = 1; q.push(nx); } } }
    let open = 0; for (let i = 0; i < seen.length; i++) if (!g.solid[i]) open++;
    assert.strictEqual(seen.reduce((a, b) => a + b, 0), open, `${g.layout} floor is connected`);
    for (const p of g.players) assert(!sim.solidAt(g, p.x, p.y), 'spawn is on floor');
    while (g.phase !== 'roundEnd') sim.step(g, 1 / 60);
    while (g.phase === 'roundEnd') sim.step(g, 1 / 60);
    if (g.over) break;
  }
  assert(kinds.size >= 2, 'rounds use different layouts');
}

// painting, boost and bomb
s = sim.create(seats(8), {random: mulberry(2)}); toPlay(s);
const me = s.players[0]; me.auto = false;
const before = s.count[me.team];
sim.setInput(s, me.id, {x: 1, y: 0, boost: true, bomb: false}); run(s, .1);
assert(me.boostT > 0 && me.boostCd > 3, 'boost fires with a ~4s cooldown');
me.idle = 0; sim.setInput(s, me.id, {x: 0, y: 0, boost: false, bomb: true}); run(s, 1);
assert.strictEqual(me.bombs, 1, 'bomb detonates after its warning'); assert(me.bombCd > 12 && me.bombCd <= 14);
assert(s.count[me.team] > before, 'painting adds tiles');
const enemy = s.players.find(p => p.team !== me.team);
const owned = s.count[enemy.team];
me.x = enemy.x; me.y = enemy.y; me.bombCd = 0; me.bombFuse = 0; me.in.bomb = false; me.idle = 0;
sim.setInput(s, me.id, {x: 0, y: 0, boost: false, bomb: true}); run(s, 1);
assert(s.count[enemy.team] < owned, 'bomb flips the other team\'s tiles');
assert.strictEqual(s.count.reduce((a, b) => a + b, 0), s.own.filter(v => v).length, 'tile counts stay consistent');

// bump pushes, never kills
s = sim.create(seats(8), {random: mulberry(3)}); toPlay(s);
const [a, b] = [s.players.find(p => p.team === 0), s.players.find(p => p.team === 1)];
for (const p of s.players) { p.cpu = false; p.auto = false; p.idle = -1e9; }
a.x = 20; a.y = 10; b.x = 20.5; b.y = 10; a.vx = a.vy = b.vx = b.vy = 0;
const ev = []; for (let i = 0; i < 10; i++) ev.push(...sim.step(s, 1 / 60));
assert(ev.some(e => e.t === 'bump') && a.bumpT > 0 && Math.abs(a.x - b.x) > .5, 'different teams bump');

// power tile: whole team speed bonus
s = sim.create(seats(8), {random: mulberry(4)}); toPlay(s);
s.powers.push({x: s.players[0].x, y: s.players[0].y, life: 5});
const evp = sim.step(s, 1 / 60); assert(evp.some(e => e.t === 'power') && s.buff[s.players[0].team] > 5.9, 'power tile gives a team buff');
assert.strictEqual(s.buff[1 - s.players[0].team], 0);

// AFK humans become CPU after 15 s, input brings them back
s = sim.create(seats(8), {random: mulberry(5)}); toPlay(s);
run(s, 14); assert(!s.players[0].auto); run(s, 2); assert(s.players[0].auto, 'idle phone is set auto');
sim.setInput(s, 'p0', {x: 1, y: 0}); assert(!s.players[0].auto, 'input takes control back');

// determinism and a whole game
const sig = seed => { const g = sim.create(seats(24, true), {random: mulberry(seed)}); for (let i = 0; i < 60 * 40; i++) sim.step(g, 1 / 60); return g.count.join(',') + '|' + g.players.map(p => p.painted).join(','); };
assert.strictEqual(sig(9), sig(9), 'deterministic'); assert.notStrictEqual(sig(9), sig(10));
s = sim.create(seats(24, true), {random: mulberry(6)});
let play = 0, guard = 0;
while (!s.over && guard++ < 60 * 60 * 15) { sim.step(s, 1 / 60); if (s.phase === 'play') play++; }
assert(s.over && s.awards.mvp && s.awards.mvp.team === s.champion, 'a CPU game ends with a champion and MVP');
assert(Math.abs(play - 4500 * s.results.length) <= s.results.length, 'rounds last 75 s');
assert(s.results.length >= 2 && s.results.length <= 3);
assert(sim.view(s).results.length === s.results.length);
console.log('turf wars ok');
