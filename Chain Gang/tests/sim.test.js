'use strict';
// node tests/sim.test.js — engine sanity: pairing, determinism, a CPU game ends with a winner.
const assert = require('assert'), sim = require('../sim.js'), {mulberry} = require('./bots.js');
const seats = n => Array.from({length: n}, (_, i) => ({id: 'p' + i, cpu: true}));
const s = sim.create(seats(5), {random: mulberry(1)});
assert.strictEqual(s.pairs.length, 3, 'odd player gets a CPU partner');
assert(sim.create(seats(1), {random: mulberry(1)}).pairs.length >= 2, 'at least two pairs');
const c1 = sim.makeCourse(7, 1), c2 = sim.makeCourse(7, 1);
assert.deepStrictEqual(c1.solids, c2.solids, 'course is seeded');
const g = sim.create(seats(12), {random: mulberry(4)});
for (let i = 0; i < 60 * 900 && !g.over; i++) sim.step(g, 1 / 60);
assert(g.over, 'CPU game finishes within 15 minutes');
assert(sim.view(g).standings, 'standings exist');
console.log('chain gang ok');
