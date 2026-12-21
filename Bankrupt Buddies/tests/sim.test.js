'use strict';
// Run: node --test "Bankrupt Buddies/tests/sim.test.js"
const test = require('node:test'), assert = require('node:assert');
const sim = require('../sim.js'), {play, mulberry} = require('./bots.js');

test('card data is sane', () => {
  const ids = new Set();
  for (const c of sim.CARDS.concat(sim.EVENTS)) {
    assert.ok(!ids.has(c.id), 'duplicate ' + c.id); ids.add(c.id);
    assert.ok(c.name.length <= 26 && c.flavor.length <= 70 && c.icon && c.quip, c.id);
    assert.ok(!/undefined|NaN/.test(sim.rulesText(c)), c.id);
  }
  assert.ok(sim.CARDS.length >= 60);
});

test('bot games always finish, in about ten minutes, with no NaN cash', () => {
  for (const n of [2, 3, 4]) for (let g = 1; g <= 120; g++) {
    const s = play(g, n);
    assert.ok(s.over, `${n}p game ${g} did not end`);
    assert.ok(s.clock < 1000, `${n}p game ${g} ran ${s.clock}s`);
    assert.ok(s.winners.length >= 1);
    for (const p of s.players) assert.ok(Number.isFinite(p.cash));
  }
});

test('same seed, same game', () => {
  assert.deepStrictEqual(play(7, 3).log, play(7, 3).log);
});

test('a phone only sees its own hand', () => {
  const s = sim.create([{id: 'a', name: 'A'}, {id: 'b', name: 'B', cpu: true}, {id: 'c', name: 'C', cpu: true}], {random: mulberry(2)});
  for (let i = 0; i < 100; i++) sim.step(s, .1);
  const text = JSON.stringify(sim.lens(s, 'a')), other = s.players[1].hand.map(c => c.uid);
  const mine = new Set(s.players[0].hand.map(c => c.uid));
  for (const u of other) if (!mine.has(u)) assert.ok(!text.includes(`"uid":${u},`), 'leaked uid ' + u);
  assert.ok(!JSON.stringify(sim.view(s)).includes('"hand":['), 'TV view must only carry hand counts');
});

test('human commands are validated', () => {
  const s = sim.create([{id: 'a', name: 'A'}, {id: 'b', name: 'B', cpu: true}], {random: mulberry(4)});
  assert.equal(sim.command(s, 'a', {t: 'play', uid: 1}).ok, false);
  assert.equal(sim.command(s, 'zzz', {t: 'end'}).ok, false);
  assert.equal(sim.command(s, 'a', {t: 'respond'}).ok, false);
});

test('an AFK human goes to autopilot and the game still ends', () => {
  const s = sim.create([{id: 'a', name: 'A'}, {id: 'b', name: 'B', cpu: true}, {id: 'c', name: 'C', cpu: true}], {random: mulberry(9)});
  let guard = 0;
  while (s.phase !== 'over' && guard++ < 20000) sim.step(s, .1);
  assert.ok(s.over);
  assert.ok(s.players[0].auto || s.players[0].out || s.winners.includes('a'));
});
