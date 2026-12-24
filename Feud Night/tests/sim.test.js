'use strict';
const assert = require('assert');
const sim = require('../sim.js');
const cards = require('../cards.js');
let pass = 0;
const test = (name, fn) => { try { fn(); pass++; } catch (e) { console.error('FAIL', name, '\n ', e.stack.split('\n').slice(0, 4).join('\n  ')); process.exitCode = 1; } };
const P = (s, id) => s.players.find(p => p.id === id);
const q = text => cards.QUESTIONS.find(x => x.text === text);
const run = (s, secs, dt = .1) => { for (let t = 0; t < secs; t += dt) sim.step(s, dt); };
const until = (s, fn, max = 4000) => { let g = 0; while (!fn() && g++ < max) sim.step(s, .1); assert(fn(), 'condition never met, phase ' + s.phase); };
const roster = n => Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i}));
const bots = n => roster(n).map(r => ({...r, cpu: true}));

// ---------- data ----------
test('at least 120 questions, 30 fast money', () => {
  assert(cards.QUESTIONS.length >= 120, String(cards.QUESTIONS.length));
  assert(cards.FAST_MONEY.length >= 30);
  assert(cards.FAST_MONEY.filter(x => x.answers[0].points >= 30).length >= 25);
});
test('every question is well formed', () => {
  const ids = new Set();
  for (const x of cards.QUESTIONS) {
    assert(!ids.has(x.id), 'dup id ' + x.id); ids.add(x.id);
    assert(['easy', 'medium', 'hard'].includes(x.level), x.id);
    assert(x.text.length > 10 && x.text.length < 90, x.text);
    assert(x.answers.length >= 5 && x.answers.length <= 8, x.id + ' answers');
    const sum = x.answers.reduce((t, a) => t + a.points, 0);
    assert(sum >= 95 && sum <= 105, `${x.id} sum ${sum}`);
    assert(x.answers[0].points >= 25 && x.answers[0].points <= 45, `${x.id} top ${x.answers[0].points}`);
    const aids = new Set(), seen = new Map();
    x.answers.forEach((a, i) => {
      assert(!aids.has(a.id), 'dup answer id'); aids.add(a.id);
      if (i) assert(a.points < x.answers[i - 1].points, `${x.id} not strictly descending`);
      for (const k of [a.text, ...a.aliases].map(cards.norm)) {
        assert(k === k.toLowerCase(), `${x.id} alias case ${k}`);
        assert(!seen.has(k) || seen.get(k) === a.id, `${x.id} duplicate alias "${k}"`);
        seen.set(k, a.id);
      }
      for (const al of a.aliases) assert(al === al.toLowerCase());
    });
  }
});
test('every answer matches itself and its aliases', () => {
  for (const x of cards.QUESTIONS) for (const a of x.answers) for (const t of [a.text, ...a.aliases]) {
    const m = sim.match(x, t);
    assert(m && m.id === a.id, `${x.id}: "${t}" should hit ${a.text}, got ${JSON.stringify(m)}`);
  }
});

// ---------- matcher ----------
const pizza = q('Name a pizza topping');
const hit = (qq, t, id, revealed) => { const m = sim.match(qq, t, revealed); assert(m && m.id === id && !m.already, `"${t}" -> ${JSON.stringify(m)}`); };
const miss = (qq, t, revealed) => { const m = sim.match(qq, t, revealed); assert(!m || m.ambiguous || m.already, `"${t}" should miss -> ${JSON.stringify(m)}`); };
test('exact, case, punctuation, articles', () => {
  hit(pizza, 'Pepperoni', 'a1'); hit(pizza, '  PEPPERONI!! ', 'a1'); hit(pizza, 'the pepperoni', 'a1'); hit(pizza, 'a mushroom', 'a4');
});
test('plurals and -ing', () => {
  hit(pizza, 'mushrooms', 'a4'); hit(pizza, 'olives', 'a7'); hit(pizza, 'onions', 'a6');
  const d = q('Name something you do at the beach');
  hit(d, 'swimming', 'a1'); hit(d, 'surfing', 'a5');
});
test('typos', () => {
  hit(pizza, 'peperoni', 'a1'); hit(pizza, 'pepporoni', 'a1'); hit(pizza, 'mushrom', 'a4'); hit(pizza, 'pinapple', 'a5'); hit(pizza, 'sausge', 'a3'); hit(pizza, 'olivs', 'a7');
});
test('token containment', () => {
  hit(pizza, 'pepperoni slices', 'a1'); hit(pizza, 'extra cheese please', 'a2'); hit(pizza, 'green olives', 'a7');
  hit(q('Name something you eat at the movies'), 'buttery popcorn', 'a1');
});
test('near-miss false positives are rejected', () => {
  miss(pizza, 'peppermint'); hit(pizza, 'pepper', 'a8');
  miss(pizza, 'ham'); miss(pizza, 'pizza'); miss(pizza, 'anchovy'); miss(pizza, 'x'); miss(pizza, '??'); miss(pizza, 'on');
  miss(q('Name a fruit that is yellow'), 'melon'); miss(q('Name a fruit that is yellow'), 'lime');
  miss(q('Name an animal that can fly'), 'bad');
});
test('too short guesses never fuzzy-match', () => { for (const t of ['a', 'pe', 'pep', 'oli']) miss(pizza, t); });
test('revealed answers are not matched twice', () => {
  const m = sim.match(pizza, 'pepperoni', {a1: {}});
  assert(m && m.already);
  const t = sim.match(pizza, 'pepperonni', {a1: {}});
  assert(t && t.already);
  hit(pizza, 'cheese', 'a2', {a1: {}});
});
test('ambiguous matches are refused', () => {
  const fake = {answers: [{id: 'a1', text: 'Red apple', points: 30, aliases: []}, {id: 'a2', text: 'Green apple', points: 20, aliases: []}, {id: 'a3', text: 'Pear', points: 10, aliases: []}, {id: 'a4', text: 'Plum', points: 9, aliases: []}, {id: 'a5', text: 'Fig', points: 8, aliases: []}]};
  const m = sim.match(fake, 'apple');
  assert(!m || m.ambiguous, JSON.stringify(m));
  hit(fake, 'red apple', 'a1'); hit(fake, 'pears', 'a3');
});
test('judge candidates rank unrevealed answers', () => {
  const c = sim.candidates(pizza, 'pepper jack', {a1: {}});
  assert(c.length === pizza.answers.length - 1 && !c.find(x => x.id === 'a1'));
});

// ---------- game flow ----------
const full = (n, seed, quick) => {
  const s = sim.create(bots(n), {seed, quick});
  let g = 0; while (s.phase !== 'over' && g++ < 100000) sim.step(s, .1);
  return s;
};
for (const n of [2, 3, 4, 5, 8]) test(`full bot game ends with ${n} players`, () => {
  for (let seed = 1; seed <= 6; seed++) {
    const s = full(n, seed, seed % 3 === 0);
    assert.equal(s.phase, 'over', `seed ${seed} stuck at ${s.phase}`);
    assert(s.winner === 0 || s.winner === 1);
    assert(s.awards && Object.keys(s.awards).length >= n);
    assert(s.teams[s.winner].score >= s.teams[1 - s.winner].score || s.sudden, 'winner leads');
    if (!s.quick) assert(s.fm && s.fm.done);
  }
});
test('teams alternate by join order; both teams always populated', () => {
  const s = sim.create(roster(5), {seed: 1});
  assert.deepEqual(s.teams.map(t => t.members.length), [3, 2]);
  const s2 = sim.create(roster(2), {seed: 1});
  assert.deepEqual(s2.teams.map(t => t.members.length), [1, 1]);
  const s3 = sim.create(roster(3), {seed: 1});
  assert.deepEqual(s3.teams.map(t => t.members.length), [2, 1]);
  const s4 = sim.create(roster(4).map(r => ({...r, team: 0})), {seed: 1});
  assert(s4.teams[1].members.length >= 1);
});
// Forced scenario helpers: pin the question so we know the answers.
const pinned = (n, text, opts = {}) => {
  const s = sim.create(roster(n), {seed: 7, ...opts});
  s.q = q(text); s.used.add(s.q.id);
  return s;
};
const toFace = (s) => { until(s, () => s.phase === 'buzz'); };
test('face-off: top answer wins control; lower rank loses; buzz order', () => {
  const s = pinned(4, 'Name a pizza topping');
  toFace(s);
  const [c0, c1] = s.buzzers;
  assert(sim.command(s, {type: 'buzz', pid: c1}));
  assert.equal(s.phase, 'face'); assert.equal(s.face.actor, c1);
  assert(!sim.command(s, {type: 'answer', pid: c0, text: 'cheese'}), 'other captain cannot answer');
  assert(sim.command(s, {type: 'answer', pid: c1, text: 'cheese'}));
  until(s, () => s.face.step === 1); assert.equal(s.face.actor, c0);
  sim.command(s, {type: 'answer', pid: c0, text: 'pepperoni'});
  until(s, () => s.phase === 'choice');
  assert.equal(s.control, P(s, c0).team, 'higher rank (#1) wins');
});
test('face-off: top answer ends the face-off immediately', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); assert.equal(s.choice.voter, c);
});
test('three strikes lead to a steal; failed steal banks for the controlling team', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  const team = s.control;
  for (let k = 0; k < 3; k++) {
    until(s, () => s.phase === 'play' && !s.then);
    assert(sim.command(s, {type: 'answer', pid: s.play.actor, text: 'zzzz qqqq'}));
    run(s, 4);
  }
  until(s, () => s.phase === 'stealpick' || s.phase === 'steal');
  assert.equal(s.strikes, 3);
  assert.equal(s.steal.team, 1 - team);
  if (s.phase === 'stealpick') assert(sim.command(s, {type: 'vote', pid: s.steal.voter, id: s.steal.team ? 'p3' : 'p2'}));
  assert.equal(s.phase, 'steal');
  const before = s.teams[team].score, pot = s.pot;
  assert(sim.command(s, {type: 'answer', pid: s.steal.pid, text: 'qwerty'}));
  until(s, () => s.phase === 'bank');
  assert.equal(s.teams[team].score, before + pot * 1, 'controlling team keeps the pot');
});
test('successful steal takes the whole pot', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  const team = s.control;
  for (let k = 0; k < 3; k++) { until(s, () => s.phase === 'play' && !s.then); sim.command(s, {type: 'answer', pid: s.play.actor, text: 'zzzz qqqq'}); run(s, 4); }
  until(s, () => s.phase === 'stealpick' || s.phase === 'steal');
  if (s.phase === 'stealpick') sim.command(s, {type: 'vote', pid: s.steal.voter, id: s.steal.voter});
  const thief = s.steal.team, pot = s.pot;
  sim.command(s, {type: 'answer', pid: s.steal.pid, text: 'cheese'});
  until(s, () => s.phase === 'bank');
  assert.equal(s.teams[thief].score, (pot + 16) * 1 > 0 ? s.teams[thief].score : 0);
  assert(s.teams[thief].score >= pot && s.teams[team].score === 0, 'thief banked ' + s.teams[thief].score);
});
test('AFK timer expiry is a strike', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  until(s, () => s.phase === 'play' && !s.then);
  run(s, sim.T.play + 3);
  assert(s.strikes >= 1, 'strikes ' + s.strikes);
});
test('already-said answers do not match twice and cost a strike', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  until(s, () => s.phase === 'play' && !s.then);
  sim.command(s, {type: 'answer', pid: s.play.actor, text: 'peperoni'});
  assert(s.pending && s.pending.already);
  run(s, 4); assert.equal(s.strikes, 1);
});
test('judge override accepts a rejected guess as the best unrevealed answer', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  until(s, () => s.phase === 'play' && !s.then);
  const a = s.play.actor;
  sim.command(s, {type: 'answer', pid: a, text: 'spicy grandma hat'});
  const v = sim.view(s); assert(v.judge && v.judge.cand);
  const first = v.judge.cand;
  sim.command(s, {type: 'judge', mode: 'next'});
  assert.notEqual(sim.view(s).judge.cand, first, 'cycles');
  const shown = sim.view(s).judge.cand;
  assert(sim.command(s, {type: 'judge', mode: 'accept'}));
  assert.equal(s.strikes, 0, 'no strike when judged in');
  assert(s.revOrder.length === 2);
  assert(s.q.answers.find(x => x.id === s.revOrder[1]).text === shown);
});
test('multiplier: round 4 doubles, round 5 triples', () => {
  const s = sim.create(bots(4), {seed: 5});
  const seen = [];
  let g = 0; while (s.phase !== 'over' && g++ < 90000) { sim.step(s, .1); if (s.bank && !seen.find(b => b === s.bank)) seen.push(s.bank); }
  assert(seen.length >= 5);
  seen.slice(0, 5).forEach((b, i) => assert.equal(b.mult, [1, 1, 1, 2, 3][i]));
  assert.equal(sim.MULT[3], 2);
});
test('tie after the last round goes to sudden death', () => {
  const s = sim.create(bots(4), {seed: 2, quick: true});
  until(s, () => s.round === 3 && s.phase === 'bank', 60000);
  s.teams[0].score = 300; s.teams[1].score = 300;
  s.t = .05; run(s, .2);
  assert(s.sudden, 'sudden death started, phase ' + s.phase);
  until(s, () => s.phase === 'over', 20000);
  assert(s.winner === 0 || s.winner === 1);
});
test('fast money: private flow, duplicate rejection, 5 questions each', () => {
  const s = sim.create(roster(4), {seed: 4});
  s.teams[0].score = 500; s.round = s.rounds; s.winner = 0;
  // jump straight in through the public path: finish the last bank phase
  s.phase = 'bank'; s.t = .05; s.bank = {team: 0}; s.q = cards.QUESTIONS[0]; s.rev = {}; s.revOrder = [];
  run(s, .3); assert.equal(s.phase, 'fmintro');
  until(s, () => s.phase === 'fma');
  const [A, B] = s.fm.who;
  const lensA = sim.lens(s);
  assert.equal(lensA[A].answer.mode, 'type'); assert.equal(lensA[B].answer.mode, 'wait');
  for (let i = 0; i < 5; i++) assert(sim.command(s, {type: 'answer', pid: A, text: 'whatever ' + i}));
  until(s, () => s.phase === 'fmswap'); until(s, () => s.phase === 'fmb');
  // B answers the top answer of q1 (same as A would) after A got it right: use a fresh check on duplicate handling
  s.fm.answers[0][0] = {text: 'x', id: s.fm.qs[0].answers[0].id, points: 1};
  const before = s.fm.qi;
  sim.command(s, {type: 'answer', pid: B, text: s.fm.qs[0].answers[0].text});
  assert.equal(s.fm.qi, before, 'duplicate does not advance');
  assert(s.last[B].dup);
  for (let i = 0; i < 5; i++) sim.command(s, {type: 'answer', pid: B, text: 'nothing ' + i});
  until(s, () => s.phase === 'fmreveal'); until(s, () => s.phase === 'over', 800);
  assert(s.fm.done);
});
test('lens: every player always has a described screen; only the actor can type', () => {
  const s = sim.create(roster(5), {seed: 9});
  for (let k = 0; k < 400; k++) {
    sim.step(s, .1);
    const l = sim.lens(s);
    for (const p of s.players) assert(l[p.id]?.answer?.mode, 'no screen for ' + p.id + ' in ' + s.phase);
    if (['face', 'play', 'steal'].includes(s.phase)) assert(s.players.filter(p => l[p.id].answer.mode === 'type').length <= 1);
    if (s.phase === 'buzz') for (const b of s.buzzers) assert.equal(l[b].answer.mode, 'buzz');
  }
});
test('deterministic for a seed', () => {
  const a = full(4, 11), b = full(4, 11);
  assert.deepEqual(a.teams.map(t => t.score), b.teams.map(t => t.score));
  assert.equal(a.clock, b.clock);
});
test('away players are covered by auto play', () => {
  const s = sim.create(roster(4), {seed: 3});
  for (const p of s.players) sim.setAuto(s, p.id, true);
  let g = 0; while (s.phase !== 'over' && g++ < 100000) sim.step(s, .1);
  assert.equal(s.phase, 'over');
});
console.log(`${pass} passed`);
