'use strict';
// Engine fuzz: random commands from random pids in random phases, plus "nobody ever answers" runs. Usage: node tests/fuzz.js [steps]
const assert = require('assert');
const sim = require('../sim.js');
const steps = +process.argv[2] || 30000;
const TEXTS = ['', ' ', 'pizza', 'PEPPERONI', 'x'.repeat(500), '😀', '​​', 'שלום', '‮abc', '42', 'cheese', 'a', 'pepperoni or cheese', null, undefined, 5, {}, ['a']];
const TYPES = ['buzz', 'answer', 'vote', 'skip', 'nope', undefined, null, 7];
const IDS = ['play', 'pass', 'p0', 'p1', 'p2', 'zz', 5, null, undefined];
let seedN = 1;
function rnd(seed) { return sim.mulberry(seed); }
function check(s, prev) {
  assert(s.strikes >= 0 && s.strikes <= 3, 'strikes ' + s.strikes);
  assert.equal(new Set(s.revOrder).size, s.revOrder.length, 'dup reveal');
  for (const t of s.teams) assert(Number.isFinite(t.score) && t.score >= 0);
  for (let i = 0; i < 2; i++) assert(s.teams[i].score >= prev[i], 'score dropped');
  assert(Number.isFinite(s.t) && s.t >= 0 || s.phase === 'over', 'bad t ' + s.t);
  JSON.stringify(sim.view(s)); sim.lens(s);
}
function fuzzGame(seed, n, quick) {
  const r = rnd(seed);
  const roster = Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, cpu: r() < .3, team: r() < .5 ? 0 : 1}));
  const s = sim.create(roster, {seed, quick});
  let prev = [0, 0], g = 0;
  while (s.phase !== 'over' && g++ < 200000) {
    for (let k = 0, m = Math.floor(r() * 3); k < m; k++) {
      const pids = s.players.map(p => p.id); pids.push('ghost', undefined, 3);
      const pick = a => a[Math.floor(r() * a.length)];
      const c = {type: pick(TYPES), pid: pick(pids), text: pick(TEXTS), id: pick(IDS)};
      if (r() < .15 && s.q) c.text = pick(s.q.answers).text;
      if (r() < .3) { const a = sim.view(s).actor; if (a) c.pid = a; }
      if (r() < .1) delete c.pid;
      sim.command(s, r() < .02 ? null : c);
    }
    sim.step(s, r() < .05 ? 5 + r() * 60 : r() * .3);
    check(s, prev); prev = s.teams.map(t => t.score); sim.drain(s);
  }
  assert.equal(s.phase, 'over', `seed ${seed} stuck in ${s.phase}`);
  return s;
}
function idle(seed, n, quick) {   // humans who never type: every phase must time out by itself
  const roster = Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, cpu: false, team: i % 2}));
  const s = sim.create(roster, {seed, quick});
  let g = 0;
  while (s.phase !== 'over' && g++ < 400000) sim.step(s, .1);
  assert.equal(s.phase, 'over', `idle seed ${seed} n ${n} stuck in ${s.phase}`);
}
for (let i = 0, done = 0; done < steps; i++) { const s = fuzzGame(++seedN, [1, 2, 3, 4, 5, 8][i % 6] + (i % 6 === 0 ? 1 : 0), i % 3 === 0); done += s.clock * 10; }
for (const n of [2, 3, 5, 8]) for (const quick of [true, false]) for (let k = 0; k < 4; k++) idle(100 + k, n, quick);
// uneven teams, including 1v7 and everyone on one side
for (const sizes of [[1, 1], [1, 2], [2, 3], [1, 7], [0, 5], [5, 0]]) {
  const roster = sizes.flatMap((c, t) => Array.from({length: c}, (_, i) => ({id: `t${t}_${i}`, name: 'N', team: t, cpu: true})));
  for (let k = 0; k < 6; k++) { const s = sim.create(roster, {seed: k + 1, quick: k % 2}); let g = 0; while (s.phase !== 'over' && g++ < 200000) sim.step(s, .1); assert.equal(s.phase, 'over', JSON.stringify(sizes)); }
}
console.log('fuzz ok');
