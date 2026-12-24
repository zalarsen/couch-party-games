// Run: node Krillion/tests/sim.test.js
const assert = require('node:assert');
const sim = require('../sim.js');
const {PROMPTS} = require('../cards.js');

// ---------- data ----------
assert(PROMPTS.length >= 150, 'at least 150 prompts, got ' + PROMPTS.length);
assert.strictEqual(new Set(PROMPTS.map(p => p.id)).size, PROMPTS.length, 'unique ids');
assert.strictEqual(new Set(PROMPTS.map(p => p.text.toLowerCase())).size, PROMPTS.length, 'unique prompt text');
for (const p of PROMPTS) {
  assert(p.common.length >= 12 && p.common.length <= 20, p.text + ': 12-20 common answers, got ' + p.common.length);
  assert(p.max >= 16 && p.max <= 60, p.text + ' max length');
  const seen = new Map();
  for (const e of p.common) for (const name of [e.a, ...e.aliases]) {
    const f = sim.form(name).flat;
    assert(f, p.text + ': empty answer ' + name);
    assert(!seen.has(f) || seen.get(f) === e.a, `${p.text}: "${name}" duplicates "${seen.get(f)}"`);
    seen.set(f, e.a);
  }
  assert(!/[<>]/.test(p.text));
}
assert(new Set(PROMPTS.map(p => p.category)).size >= 7, 'categories');

// ---------- matcher ----------
const m = (a, b) => sim.same(sim.form(a), sim.form(b));
for (const [a, b] of [['Pizza', 'pizzas'], ['the Beatles', 'beatles'], ['ice cream', 'icecream'], ['ice cream', 'Ice-Cream!'], ['strawberry', 'strawberries'], ['running', 'run'], ['dancing', 'dance'],
  ['tomatoes', 'tomato'], ['pepperoni', 'peperoni'], ['spaghetti', 'spagetti'], ['elephant', 'elephnat'], ['pizza', 'piza'], ['a banana', 'banana'], ['peanut butter', 'butter peanut'],
  ['big red apple', 'red apple'], ['green apple', 'apple'], ['Café', 'cafe'], ['spider man', 'spiderman'], ['Mr. Potato', 'mr potato'], ['boxes', 'box'], ['shoes', 'shoe']]) assert(m(a, b), `${a} ~ ${b}`);
for (const [a, b] of [['cat', 'car'], ['cat', 'cut'], ['bear', 'beer'], ['pear', 'peach'], ['lemon', 'melon'], ['mango', 'tango'], ['apple', 'apple pie'], ['ice', 'ice cream'], ['plum', 'plug'], ['bacon', 'baton'],
  ['grape', 'grapefruit'], ['dog', 'dig'], ['seven', 'eleven'], ['tom', 'tim'], ['ham', 'jam'], ['sun', 'son'], ['cheddar', 'cheater'], ['coke', 'cake'], ['mars', 'maps'], ['2 cats', '3 cats'],
  ['peanut', 'peanut butter'], ['red', 'bed']]) assert(!m(a, b), `${a} !~ ${b}`);
assert(sim.distance('abcd', 'abdc') === 1 && sim.distance('abcd', 'abdc', false) === 2, 'damerau swap');
assert.strictEqual(sim.normalize('The  Big, Red Apples!'), 'big red appl');

// common matching with aliases
const fruit = PROMPTS.find(p => p.text === 'Name a fruit');
assert.strictEqual(sim.matchCommon(fruit, sim.form('Bananas')).a, 'banana');
assert.strictEqual(sim.matchCommon(fruit, sim.form('strawbery')).a, 'strawberry');
assert.strictEqual(sim.matchCommon(fruit, sim.form('dragonfruit')), null);
const pop = PROMPTS.find(p => p.text === 'An ice cream flavor');
assert.strictEqual(sim.matchCommon(pop, sim.form('Mint chocolate chip')).a, 'mint chip');
const fast = PROMPTS.find(p => p.text === 'A fast food chain');
assert.strictEqual(sim.matchCommon(fast, sim.form("McDonald's")).rank, 1);
assert.strictEqual(sim.matchCommon(fast, sim.form('mcdonalds')).rank, 1);
assert.strictEqual(sim.matchCommon(fast, sim.form('mcdonalds ')).rank, 1);

// ---------- validation ----------
const v = t => sim.validate(t, fruit);
for (const t of ['', ' ', 'a', 'x', 'aaaa', 'bbbbbbb', 'qwerty', 'asdfgh', 'zxcvb', 'ghjklm', '???', 'hmmmmmmmm']) assert(!v(t).ok, 'rejects ' + JSON.stringify(t));
for (const t of ['tv', 'ox', 'kiwi', 'TV', 'ps5', 'nyc', 'fig', 'mr t', 'a pear', 'ab', 'rhythm', 'my left elbow', 'pizza!!']) assert(v(t).ok, 'allows ' + JSON.stringify(t));
assert(v('x'.repeat(2)).ok === false);
assert.strictEqual(v('  a   pear ').text, 'a pear');
assert(!v('a'.repeat(80)).ok);
assert.strictEqual(sim.validate('y'.repeat(2) + ' ' + 'ok'.repeat(40), fruit).ok, false);

// ---------- scoring curve ----------
assert.strictEqual(sim.shareScore(1), 100);
assert(sim.shareScore(2) > sim.shareScore(3) && sim.shareScore(3) > sim.shareScore(4) && sim.shareScore(4) > 0);
assert.strictEqual(sim.shareScore(6), 0);
assert.strictEqual(sim.shareScore(40), 0);
assert(sim.basicCap(1) < sim.basicCap(5) && sim.basicCap(5) < sim.basicCap(12) && sim.basicCap(12) <= 20);
assert(sim.crowdScore(1, 2, 1) > sim.crowdScore(1, 2, 10), 'crowd: common rank carries 2-player games');
assert.strictEqual(sim.crowdScore(8, 8, null), 100);
assert(sim.crowdScore(4, 8, null) < sim.crowdScore(6, 8, null));
assert.strictEqual(sim.crowdScore(1, 8, null), 0);

// ---------- one scripted round ----------
const seatsOf = n => Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, color: '#fff'}));
function until(s, pred, limit = 4000) { const log = []; for (let i = 0; i < limit && !pred(s); i++) log.push(...sim.step(s, .1)); assert(pred(s), 'reached ' + s.phase); return log; }
function game(n, opts = {}) {
  const s = sim.create(seatsOf(n), {seed: 7, prompts: [fruit, PROMPTS.find(p => p.text === 'Worst superpower'), fruit, fruit, fruit, fruit, fruit, fruit].map((p, i) => ({...p, id: 'x' + i})), ...opts});
  return s;
}
{
  const s = game(4, {rounds: 5});
  until(s, x => x.phase === 'answer');
  assert(!sim.command(s, {type: 'submit', id: 'p0', text: 'asdfgh'}).ok, 'garbage bounced');
  assert(sim.command(s, {type: 'submit', id: 'p0', text: 'Banana'}).ok);
  assert(sim.command(s, {type: 'submit', id: 'p1', text: 'bananas'}).ok);
  assert(sim.command(s, {type: 'submit', id: 'p2', text: 'dragonfruit'}).ok);
  assert.strictEqual(sim.lens(s, 'p3').answer.mode, 'type');
  assert.strictEqual(sim.lens(s, 'p0').answer.answered, 'Banana');
  // p3 is snoozing: the timer ends the phase
  const log = until(s, x => x.phase === 'vote');
  const c = s.queue[s.cur];
  assert.deepStrictEqual(c.ids, ['p2'], 'the unique answer goes to a vote');
  assert.deepStrictEqual(s.queue[0].ids.sort(), ['p0', 'p1']);
  assert.strictEqual(s.queue[0].verdict, 'basic');
  assert.strictEqual(s.queue[0].pts, sim.basicCap(2), 'banana is rank 2 so it is capped');
  assert(!sim.command(s, {type: 'vote', id: 'p2', ok: false}).ok, 'author never votes');
  assert.strictEqual(sim.lens(s, 'p2').answer.mode, 'wait');
  assert.strictEqual(sim.lens(s, 'p0').answer.mode, 'vote');
  assert(sim.command(s, {type: 'vote', id: 'p0', ok: true}).ok);
  assert(!sim.command(s, {type: 'vote', id: 'p0', ok: false}).ok, 'one vote each');
  sim.command(s, {type: 'vote', id: 'p1', ok: true});
  sim.command(s, {type: 'vote', id: 'p3', ok: false});
  until(s, x => x.phase !== 'vote');
  assert.strictEqual(c.verdict, 'krillion');
  assert.strictEqual(c.pts, 100);
  assert(s.snoozed.includes('p3') && s.players[3].stats.snoozed === 1);
  until(s, x => x.phase === 'scores');
  assert.strictEqual(s.players[2].score, 100);
  assert.strictEqual(s.players[2].rank, 1);
  assert.strictEqual(s.players[3].score, 0);
  assert(log.some(e => e.t === 'reveal') );
}
// banned and ties
for (const [yes, no, verdict] of [[0, 2, 'banned'], [1, 2, 'banned'], [1, 1, 'krillion'], [2, 1, 'krillion'], [0, 0, 'krillion']]) {
  const s = game(4, {rounds: 5});
  until(s, x => x.phase === 'answer');
  sim.command(s, {type: 'submit', id: 'p0', text: 'zebra crossing'});
  until(s, x => x.phase === 'vote');
  [['p1', yes > 0], ['p2', no > 0 && yes === 0 ? false : yes > 1], ['p3', false]].slice(0, 0);
  const votes = [...Array(yes).fill(true), ...Array(no).fill(false)];
  votes.forEach((ok, i) => sim.command(s, {type: 'vote', id: 'p' + (i + 1), ok}));
  until(s, x => x.phase !== 'vote');
  assert.strictEqual(s.queue[0].verdict, verdict, `${yes} yes ${no} no`);
  assert.strictEqual(s.queue[0].pts, verdict === 'banned' ? 0 : 100);
}
// two players: the common list carries it; a lone voter decides
{
  const s = game(2, {rounds: 5});
  until(s, x => x.phase === 'answer');
  sim.command(s, {type: 'submit', id: 'p0', text: 'apple'});
  sim.command(s, {type: 'submit', id: 'p1', text: 'a fuzzy purple wug'});
  until(s, x => x.phase === 'vote');
  assert.strictEqual(s.eligible.length, 1);
  assert.strictEqual(s.queue[0].ids[0], 'p0');
  assert.strictEqual(s.queue[0].common.rank, 1);
  assert.strictEqual(s.queue[0].pts, sim.basicCap(1));
  sim.command(s, {type: 'vote', id: 'p0', ok: false});
  until(s, x => x.phase !== 'vote');
  assert.strictEqual(s.queue[1].verdict, 'banned');
}
// everyone in agreement scores nothing; a blank round just moves on; early finish when all submit
{
  const s = game(6, {rounds: 5});
  until(s, x => x.phase === 'answer');
  for (const p of s.players) sim.command(s, {type: 'submit', id: p.id, text: 'Pizza?'.slice(0, 0) + 'grape'});
  const before = s.left;
  until(s, x => x.phase !== 'answer');
  assert(s.left === 0 && before > 20);
  until(s, x => x.phase === 'scores');
  assert(s.players.every(p => p.score === sim.shareScore(6)));
  const blank = game(3, {rounds: 5});
  until(blank, x => x.phase === 'scores');
  assert(blank.players.every(p => p.score === 0 && p.stats.snoozed === 1));
}
// away players do not stall the round or vote
{
  const s = game(3, {rounds: 5});
  sim.command(s, {type: 'away', id: 'p2', away: true});
  until(s, x => x.phase === 'answer');
  sim.command(s, {type: 'submit', id: 'p0', text: 'zebra'});
  sim.command(s, {type: 'submit', id: 'p1', text: 'wombat'});
  const t0 = s.t;
  until(s, x => x.phase === 'vote');
  assert(s.clock < 12 + sim.T.intro, 'early finish without the away player');
  assert(!s.eligible.includes('p2'));
}
// round kinds: 5 rounds is speed, crowd, double; 8 rounds ends on double weird
{
  const five = sim.create(seatsOf(3), {rounds: 5}), eight = sim.create(seatsOf(3), {rounds: 8});
  assert.deepStrictEqual(five.kinds.slice().sort(), ['crowd', 'double', 'normal', 'normal', 'speed']);
  assert(eight.kinds.includes('crowd') && eight.kinds.includes('speed') && eight.kinds.includes('double'));
  assert.strictEqual(new Set(eight.prompts.map(p => p.id)).size, 8);
  const speed = sim.create(seatsOf(3), {rounds: 5}); speed.roundNo = 1;
  assert.strictEqual(sim.KINDS.speed.mult, 1);
  const dbl = game(3, {rounds: 5});
  dbl.kinds = ['double', 'normal', 'normal', 'normal', 'normal'];
  // restart round with the new kind
  const again = sim.create(seatsOf(3), {rounds: 5, prompts: dbl.prompts}); again.kinds[0] = 'double';
  Object.assign(again.round, {kind: 'double', mult: 2});
  until(again, x => x.phase === 'answer');
  sim.command(again, {type: 'submit', id: 'p0', text: 'zebra crossing'});
  until(again, x => x.phase === 'vote');
  sim.command(again, {type: 'vote', id: 'p1', ok: true});
  until(again, x => x.phase !== 'vote');
  assert.strictEqual(again.queue[0].pts, 200, 'double weird doubles it');
}
// crowd pleaser: the biggest crowd wins, lone odd answers get nothing
{
  const s = game(5, {rounds: 5});
  s.round.kind = 'crowd';
  until(s, x => x.phase === 'answer');
  for (const id of ['p0', 'p1', 'p2']) sim.command(s, {type: 'submit', id, text: 'apple'});
  sim.command(s, {type: 'submit', id: 'p3', text: 'banana'});
  sim.command(s, {type: 'submit', id: 'p4', text: 'quince'});
  until(s, x => x.phase === 'scores');
  assert.strictEqual(s.players[0].score, 90);
  assert(s.players[3].score > 0 && s.players[3].score < s.players[0].score + 100);
  assert.strictEqual(s.players[4].score, 0);
  assert(s.queue.every(c => c.verdict !== 'krillion'), 'no vote in crowd rounds');
}
// host merge and split of the last revealed cluster
{
  const s = game(4, {rounds: 5});
  until(s, x => x.phase === 'answer');
  sim.command(s, {type: 'submit', id: 'p0', text: 'zorblax'});
  sim.command(s, {type: 'submit', id: 'p1', text: 'zorbolax'});
  sim.command(s, {type: 'submit', id: 'p2', text: 'vegetable'});
  sim.command(s, {type: 'submit', id: 'p3', text: 'vegetable'});
  until(s, x => x.phase === 'reveal' && x.sub === 'hold');
  const first = s.queue[s.cur];
  assert(first.ids.length >= 2);
  const kept = s.queue.length;
  assert(sim.command(s, {type: 'host', op: 'split'}).ok);
  sim.step(s, .1);
  assert.strictEqual(s.queue.length, kept + first.ids.length - 1);
  assert(s.answers[first.ids[0]].pts === 0, 'split clusters are re-scored');
  until(s, x => x.phase === 'scores', 9000);
}
{
  const s = game(3, {rounds: 5});
  until(s, x => x.phase === 'answer');
  sim.command(s, {type: 'submit', id: 'p0', text: 'pineapple'});
  sim.command(s, {type: 'submit', id: 'p1', text: 'durian'});
  sim.command(s, {type: 'submit', id: 'p2', text: 'pineapple'});
  until(s, x => x.phase === 'vote');
  sim.command(s, {type: 'vote', id: 'p0', ok: true}); sim.command(s, {type: 'vote', id: 'p2', ok: true});
  until(s, x => x.phase === 'reveal' && x.sub === 'hold');
  assert.strictEqual(s.queue[s.cur].verdict, 'krillion');
  const before = s.players.map(p => p.id), idx = s.cur;
  assert(idx >= 1);
  assert(sim.command(s, {type: 'host', op: 'merge'}).ok);
  const merged = s.queue[s.cur];
  assert.deepStrictEqual(merged.ids.slice().sort(), ['p0', 'p1', 'p2']);
  assert(merged.pts <= 35 && merged.pts >= 0 && merged.host);
}

// ---------- bot games end, at several sizes ----------
for (const [n, rounds, seed] of [[2, 5, 11], [4, 8, 12], [8, 8, 13], [3, 5, 14], [8, 5, 15]]) {
  const s = sim.create(seatsOf(n), {rounds, seed});
  const random = sim.rng(seed * 7 + 1);
  let guard = 0, tAnswer = new Map();
  while (!s.over && guard++ < 200000) {
    const dt = .1;
    if (s.phase === 'answer') for (const p of s.players) {
      if (!tAnswer.has(p.id + s.round.n)) tAnswer.set(p.id + s.round.n, sim.botDelay(random, s.round.timer));
      if (s.t >= tAnswer.get(p.id + s.round.n) && !s.answers[p.id] && s.left > 0) {
        const r = sim.command(s, {type: 'submit', id: p.id, text: sim.botAnswer(s.round.prompt, random)});
        if (!r.ok) tAnswer.set(p.id + s.round.n, s.t + 1.5);
      }
    }
    if (s.phase === 'vote' && s.t > 2) for (const id of s.eligible) sim.command(s, {type: 'vote', id, ok: random() < .85});
    sim.step(s, dt);
  }
  assert(s.over, `game with ${n} players ends`);
  assert(s.champions.length >= 1 && s.awards);
  assert(s.clock > rounds * 25 && s.clock < rounds * 130, `${n}p x ${rounds} rounds took ${Math.round(s.clock)}s`);
  const total = s.players.reduce((a, p) => a + p.score, 0);
  assert(total > 0 && s.players.every(p => p.score >= 0));
  for (const id of s.champions) assert.strictEqual(s.players.find(p => p.id === id).score, Math.max(...s.players.map(p => p.score)));
}

console.log('Krillion sim tests passed (' + PROMPTS.length + ' prompts)');
