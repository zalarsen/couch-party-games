const test = require('node:test');
const assert = require('node:assert');
const sim = require('../sim.js');

const table = (n, opts) => sim.create(Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i})), {seed: 7, ...opts});
const run = s => { const events = []; for (let e; (e = sim.next(s));) { events.push(e); if (s.pending) sim.choose(s, s.pending.id, -1); } return events; };
// Reveals with exactly these bids (everyone else bids nothing) and returns the events by fixer.
function round(s, bids) {
  for (const p of s.players) { s.bids[p.id] = bids[p.id] ?? {}; s.locked[p.id] = true; }
  sim.reveal(s);
  return Object.fromEntries(run(s).map(e => [e.fixer, e]));
}

test('start: 1 muscle, 1 dirt, 3 cash; 11 fixers; 33 spaces', () => {
  const s = table(3);
  assert.deepStrictEqual(s.players[0].res, [1, 1, 3]);
  assert.strictEqual(sim.FIXERS.length, 11);
  assert.strictEqual(sim.DISTRICTS.reduce((t, d) => t + d.spaces, 0), 33);
});

test('muscle beats any dirt, dirt beats any cash', () => {
  const s = table(3);
  const e = round(s, {p0: {reporter: [0, 0, 3]}, p1: {reporter: [0, 1, 0]}});
  assert.strictEqual(e.reporter.winner, 'p1');
  const t = table(3);
  assert.strictEqual(round(t, {p0: {reporter: [0, 1, 3]}, p1: {reporter: [1, 0, 0]}}).reporter.winner, 'p1');
});

test('exact ties win nothing and the resources are still spent', () => {
  const s = table(3);
  const e = round(s, {p0: {reporter: [1, 1, 3]}, p1: {reporter: [1, 1, 3]}});
  assert.strictEqual(e.reporter.winner, null);
  assert.deepStrictEqual(e.reporter.tie, ['p0', 'p1']);
  assert.deepStrictEqual(s.players.map(p => p.rep), [0, 0, 0]);
  assert.deepStrictEqual(s.players[0].res, [0, 0, 5], 'spent, then topped up with cash');
});

test('winnings arrive next round and cash tops the total up to 5, never trimming', () => {
  const s = table(3);
  round(s, {p0: {fence: [0, 0, 3], bouncer: [0, 1, 0]}});
  assert.deepStrictEqual(s.players[0].res, [1, 0, 4]);   // 1 muscle + 4 cash, no top up needed
  assert.strictEqual(s.players[0].rep, 4);
  assert.deepStrictEqual(s.board.casino, ['p0']);
  assert.deepStrictEqual(s.board.market, ['p0']);
  assert.strictEqual(s.round, 2);
});

test('illegal bids are refused', () => {
  const s = table(3);
  const no = (bid, lock) => assert.strictEqual(sim.setBid(s, 'p0', bid, lock), false, JSON.stringify(bid));
  no({bouncer: [1, 0, 0]});
  no({cop: [0, 1, 0]});
  no({shark: [0, 1, 0]});
  no({enforcer: [1, 0, 0]});
  no({reporter: [2, 0, 0]});
  no({reporter: [-1, 0, 0]});
  no({reporter: [0, 0, .5]});
  no({nobody: [1, 0, 0]});
  no({constructor: [1, 0, 0]});
  no({dockmaster: [1, 0, 0], fence: [0, 1, 0], conductor: [0, 0, 1], reporter: [0, 0, 1], shark: [0, 0, 1], council: [0, 0, 0], cop: [0, 0, 1]});
  no({reporter: [1, 1, 2]}, true);
  assert.ok(sim.setBid(s, 'p0', {reporter: [1, 1, 3]}, true));
});

test('at most five fixers', () => {
  const s = table(3);
  s.players[0].res = [0, 0, 6];
  assert.strictEqual(sim.setBid(s, 'p0', Object.fromEntries(['bouncer', 'dockmaster', 'cop', 'council', 'fence', 'conductor'].map(f => [f, [0, 0, 1]]))), false);
});

test('fill places every leftover legally, even when all five picks refuse a resource', () => {
  const s = table(3);
  s.players[0].res = [1, 1, 5];
  s.bids.p0 = {shark: [0, 0, 1], enforcer: [0, 0, 1], bouncer: [0, 0, 1], cop: [0, 0, 1], burglar: [0, 0, 1]};
  s.bids.p0.cop = [0, 0, 1];
  sim.fill(s, 'p0');
  assert.ok(sim.checkBid(s, 'p0', s.bids.p0, true));
  const t = table(3);
  t.players[0].res = [2, 0, 3];
  t.bids.p0 = {shark: [0, 0, 1], enforcer: [0, 0, 1], bouncer: [0, 0, 1]};
  sim.fill(t, 'p0');
  assert.ok(sim.checkBid(t, 'p0', t.bids.p0, true));
});

test('a full district takes no marker but still pays', () => {
  const s = table(3);
  s.board.market = ['p1', 'p1', 'p1', 'p1'];
  const e = round(s, {p0: {fence: [0, 0, 3]}});
  assert.strictEqual(e.fence.marker, 'full');
  assert.strictEqual(s.players[0].rep, 2);
  assert.strictEqual(s.board.market.length, 4);
});

test('cat burglar replaces a rival marker; driver swaps two', () => {
  const s = table(3);
  s.board.docks = ['p1'];
  s.board.rail = ['p2'];
  s.bids = {p0: {burglar: [1, 0, 3], driver: [0, 1, 0]}, p1: {}, p2: {}};
  s.locked = {p0: true, p1: true, p2: true};
  sim.reveal(s);
  while (!s.pending) sim.next(s);
  assert.strictEqual(sim.next(s), null, 'waits for the winner');
  assert.strictEqual(sim.choose(s, 'p1', 0), null, 'only the winner may choose');
  sim.choose(s, 'p0', s.pending.options.findIndex(o => o[0].district === 'docks'));
  assert.deepStrictEqual(s.board.docks, ['p0']);
  while (!s.pending) sim.next(s);
  assert.strictEqual(sim.optionIndex(s, [['docks', 'p0'], ['market', 'p1']]), null, 'no such marker');
  sim.choose(s, 'p0', sim.optionIndex(s, [['rail', 'p2'], ['docks', 'p0']]));
  assert.deepStrictEqual([s.board.docks, s.board.rail], [['p2'], ['p0']]);
});

test('the game ends after the round that fills the city, and scores bonuses and leftovers', () => {
  const s = table(3);
  for (const d of sim.DISTRICTS) s.board[d.id] = Array(d.spaces).fill('p1');
  s.board.market = ['p0', 'p0', 'p1', 'p1'];   // tie: nobody
  s.board.docks.pop();
  const e = round(s, {p0: {dockmaster: [0, 0, 3]}, p2: {fence: [1, 0, 0]}});
  assert.strictEqual(e.dockmaster.marker, 'placed');
  assert.strictEqual(s.phase, 'over');
  const rows = Object.fromEntries(s.result.rows.map(r => [r.id, r]));
  assert.strictEqual(rows.p1.bonus, 45 + 40 + 35 + 30 + 25);
  assert.strictEqual(rows.p0.bonus, 0);
  assert.strictEqual(rows.p0.leftover, 3);   // 3 cash, no top up at the end
  assert.strictEqual(rows.p2.leftover, 4);
  assert.deepStrictEqual(s.result.winners, ['p1']);
});

test('a phone never sees another player\'s bid before the reveal', () => {
  const s = table(3);
  sim.setBid(s, 'p1', {reporter: [1, 1, 3]}, true);
  sim.setBid(s, 'p0', {fence: [0, 0, 1]});
  const seen = sim.lens(s, 'p0');
  assert.deepStrictEqual(seen.bid, {fence: [0, 0, 1]});
  const text = JSON.stringify(seen);
  assert.ok(!text.includes('reporter'), text);
  assert.ok(seen.players[1].locked, 'only the fact that they locked');
  // The same lens whatever the rival bid: nothing about it can leak.
  const other = table(3);
  sim.setBid(other, 'p1', {council: [0, 1, 3], reporter: [1, 0, 0]}, true);
  sim.setBid(other, 'p0', {fence: [0, 0, 1]});
  assert.strictEqual(JSON.stringify(sim.lens(other, 'p0')), text);
});

test('bot games finish at every table size, both lengths, within the relay frame', () => {
  for (const length of ['full', 'short']) for (let n = 3; n <= 6; n++) {
    const s = table(n, {length, seed: n * 31});
    while (s.phase !== 'over') {
      for (const p of s.players) sim.botBid(s, p.id);
      sim.reveal(s);
      while (s.phase === 'reveal') {
        if (s.pending) sim.choose(s, s.pending.id, sim.botChoice(s));
        else sim.next(s);
      }
      for (const p of s.players) assert.ok(JSON.stringify(sim.lens(s, p.id)).length < 4000);
    }
    assert.ok(s.round < 30, `${n} ${length} ran ${s.round} rounds`);
  }
});

test('the phone\'s fixer list matches the rules', () => {
  const source = require('node:fs').readFileSync(__dirname + '/../../phone-controllers/public/phone/inside-controller.js', 'utf8');
  const rows = [...source.matchAll(/^    \['(\w+)', '([^']+)', \[(\d, \d, \d, \d)\], '([^']*)', \[(\d, \d, \d)\]\],$/gm)];
  assert.deepStrictEqual(rows.map(r => [r[1], r[2], JSON.parse(`[${r[5]}]`)]), sim.FIXERS.map(f => [f.id, f.name, f.ban]));
  rows.forEach((r, i) => {
    const f = sim.FIXERS[i];
    assert.deepStrictEqual(JSON.parse(`[${r[3]}]`), [f.rep, ...f.gain], f.id);
  });
});

test('the show scales with how contested a bid is', () => {
  const b = (...list) => list.map((v, i) => ({id: 'p' + i, v}));
  assert.strictEqual(sim.drama(b()).tier, 'none');
  assert.strictEqual(sim.drama(b([0, 0, 5])).tier, 'solo');
  assert.strictEqual(sim.drama(b([0, 0, 2], [0, 1, 0])).tier, 'duel');
  assert.strictEqual(sim.drama(b([0, 0, 4], [0, 0, 5])).tier, 'war', 'a big pile between two');
  assert.strictEqual(sim.drama(b([0, 0, 1], [0, 0, 2], [0, 1, 0])).tier, 'war');
  assert.ok(sim.drama(b([0, 0, 4], [1, 0, 0])).upset);
  assert.ok(!sim.drama(b([0, 0, 2], [1, 0, 0])).upset, 'two cash is not a big pile');
  assert.ok(!sim.drama(b([1, 0, 0])).upset, 'nobody to upset');
  assert.ok(!sim.drama(b([0, 0, 4], [1, 0, 0], [1, 0, 0]), true).upset, 'a tie is not an upset');
});

test('leaders, the round\'s biggest swing and the awards', () => {
  const s = table(3);
  s.board.docks = ['p0'];
  const before = sim.snapshot(s);
  assert.deepStrictEqual(sim.leaders(s.board).docks, {id: 'p0', count: 1});
  assert.deepStrictEqual(sim.leaders(s.board).rail, {});
  assert.strictEqual(sim.swing(s, before), null);
  s.players[2].rep = 8;
  assert.deepStrictEqual(sim.swing(s, before), {type: 'rep', id: 'p2', n: 8});
  s.board.docks.push('p1', 'p1');
  assert.deepStrictEqual(sim.swing(s, before), {type: 'lead', district: 'docks', id: 'p1', from: 'p0', n: 35});
  assert.deepStrictEqual(sim.awards(table(3)), []);
  const t = table(3);
  round(t, {p0: {reporter: [1, 0, 0]}, p1: {reporter: [0, 0, 3]}});
  assert.deepStrictEqual(sim.awards(t).map(a => [a.title, a.id]), [['Most Wanted', 'p0'], ['Big Spender', 'p0'], ['Leg Breaker', 'p0'], ['Giant Slayer', 'p0']]);
});
