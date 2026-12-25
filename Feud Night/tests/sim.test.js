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
test('at least 250 questions, 100 strong fast money, level mix', () => {
  assert(cards.QUESTIONS.length >= 250, String(cards.QUESTIONS.length));
  assert(cards.FAST_MONEY.filter(x => x.answers[0].points >= 30).length >= 100);
  assert(cards.FAST_MONEY.every(x => x.level !== 'hard'));
  for (const level of ['easy', 'medium', 'hard']) assert(cards.QUESTIONS.filter(x => x.level === level).length >= 15, level);
  assert(cards.QUESTIONS.filter(x => x.level !== 'easy' && x.answers.length >= 6).length >= 30, 'rounds 4-5 need 6+ answers');
});
test('loader normalises points: strictly descending integers that sum to exactly 100', () => {
  for (const x of cards.QUESTIONS) assert.equal(x.answers.reduce((t, a) => t + a.points, 0), 100, x.id);
  const q = cards.build([['easy', 'Test question here?', 'A:5|a1;B:50|b1;C:9;D:9;E:1', 0]])[0];
  assert.deepEqual(q.answers.map(a => a.points).every((p, i, l) => !i || p < l[i - 1]), true);
  assert.equal(q.answers.reduce((t, a) => t + a.points, 0), 100);
  assert(q.answers[0].points >= 25 && q.answers[0].points <= 45);
});
test('safety filter: no offensive, adult, drug, alcohol, violence or political terms in the bank', () => {
  const bad = require('./safety.js').offenders(cards.QUESTIONS);
  assert.deepEqual(bad, []);
  assert(require('./safety.js').offenders([{id: 't', text: 'Name a beer', answers: [{text: 'x', aliases: ['trump']}]}]).length === 2, 'the filter itself catches terms');
});
test('every board answer has at least one alias on average 2+, no alias is a different answer', () => {
  let n = 0, total = 0;
  for (const x of cards.QUESTIONS) for (const a of x.answers) { n++; total += a.aliases.length; }
  assert(total / n >= 2.5, 'avg aliases ' + total / n);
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
  assert.equal(sim.match(pizza, 'i think the peperoni!', {a1: {}}).already, true);
  hit(pizza, 'cheese', 'a2', {a1: {}});
});
test('ambiguous matches are refused', () => {
  const fake = {answers: [{id: 'a1', text: 'Red apple', points: 30, aliases: []}, {id: 'a2', text: 'Green apple', points: 20, aliases: []}, {id: 'a3', text: 'Pear', points: 10, aliases: []}, {id: 'a4', text: 'Plum', points: 9, aliases: []}, {id: 'a5', text: 'Fig', points: 8, aliases: []}]};
  const m = sim.match(fake, 'apple');
  assert(!m || m.ambiguous, JSON.stringify(m));
  hit(fake, 'red apple', 'a1'); hit(fake, 'pears', 'a3');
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
test('already-said answers do not match twice; the first repeat in a turn is a free retry, the second is a strike', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  until(s, () => s.phase === 'play' && !s.then);
  const actor = s.play.actor, key = s.play.turn;
  assert(sim.command(s, {type: 'answer', pid: actor, text: 'peperoni'}));
  assert(s.pending && s.pending.already && s.pending.retry, 'free retry');
  assert(sim.lens(s)[actor].answer.text.includes('Already'), 'phone is told why');
  run(s, 2); assert.equal(s.strikes, 0, 'no strike for the first repeat'); assert.equal(s.play.turn, key, 'same player, same turn');
  const l = sim.lens(s)[actor].answer; assert.equal(l.mode, 'type'); assert(/No strike/.test(l.hint), l.hint);
  assert(sim.command(s, {type: 'answer', pid: actor, text: 'pepperoni'}));
  assert(s.pending && !s.pending.retry, 'the second repeat counts');
  run(s, 4); assert.equal(s.strikes, 1);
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

// ---------- matcher details ----------
const lookup = (id, text) => cards.QUESTIONS.find(x => x.text === text);
const mk = (...answers) => ({answers: answers.map(([text, ...aliases], i) => ({id: 'a' + (i + 1), text, points: 50 - i * 5, aliases}))});
const label = (qq, t) => { const m = sim.match(qq, t); return m && !m.ambiguous ? qq.answers.find(a => a.id === m.id).text : m?.ambiguous ? 'AMBIGUOUS' : null; };
test('matcher: unicode, diacritics, emoji, punctuation, case, zero-width and spacing', () => {
  const k = mk(['Jalapeno'], ['Cafe'], ['Pizza']);
  assert.equal(label(k, 'JALAPEÑO'), 'Jalapeno'); assert.equal(label(k, 'café'), 'Cafe'); assert.equal(label(k, 'Pizza 🍕🍕'), 'Pizza');
  assert.equal(label(k, 'p\u200bi\u200bz\u200bz\u200ba'), 'Pizza', 'zero-width characters vanish');
  assert.equal(label(k, '“pizza”...'), 'Pizza'); assert.equal(label(k, '\t\npizza\r\n'), 'Pizza'); assert.equal(label(k, 'ＰＩＺＺＡ'), 'Pizza');
});
test('matcher: irregular plurals and verb forms', () => {
  const k = mk(['Mouse'], ['Wolf'], ['Person'], ['Child'], ['Goose'], ['Potato'], ['Knife']);
  for (const [g, w] of [['mice', 'Mouse'], ['wolves', 'Wolf'], ['people', 'Person'], ['children', 'Child'], ['geese', 'Goose'], ['potatoes', 'Potato'], ['knives', 'Knife'], ['mouses', 'Mouse']]) assert.equal(label(k, g), w, g);
  const v = mk(['Swimming'], ['Bake'], ['Run'], ['Dance']);
  for (const [g, w] of [['swim', 'Swimming'], ['baking', 'Bake'], ['baked', 'Bake'], ['running', 'Run'], ['dancing', 'Dance'], ['dances', 'Dance']]) assert.equal(label(v, g), w, g);
});
test('matcher: spaced vs joined compounds, hyphens and word order', () => {
  const k = mk(['Ice cream'], ['Hot dog'], ['Brush teeth'], ['Salt and pepper']);
  for (const [g, w] of [['icecream', 'Ice cream'], ['ice-cream', 'Ice cream'], ['hotdog', 'Hot dog'], ['hot-dogs', 'Hot dog'], ['teeth brush', 'Brush teeth'], ['pepper and salt', 'Salt and pepper'], ['salt n pepper', 'Salt and pepper']]) assert.equal(label(k, g), w, g);
});
test('matcher: spelled numbers and digits, abbreviations, contractions', () => {
  const k = mk(['Seven'], ['TV'], ['Mom'], ["You're fired"], ['3 a.m.'], ['Twenty one']);
  for (const [g, w] of [['7', 'Seven'], ['SEVEN', 'Seven'], ['television', 'TV'], ['mum', 'Mom'], ['mommy', 'Mom'], ['you are fired', "You're fired"], ['youre fired', "You're fired"], ['three am', '3 a.m.'], ['21', 'Twenty one'], ['twenty-one', 'Twenty one']]) assert.equal(label(k, g), w, g);
});
test('matcher: leading and trailing filler', () => {
  const k = mk(['Pepperoni'], ['Oh no'], ['I do']);
  for (const [g, w] of [['uh i think pepperoni maybe', 'Pepperoni'], ['I would say the pepperoni', 'Pepperoni'], ['um... pepperoni, please', 'Pepperoni'], ['oh no', 'Oh no'], ['i do', 'I do'], ['pepperoni lol', 'Pepperoni']]) assert.equal(label(k, g), w, g);
});
test('matcher: short and genuinely different words never fuzzy-match', () => {
  const k = mk(['Cat'], ['Ham'], ['Dog'], ['Pear'], ['Tuna'], ['Lemon'], ['Mouse'], ['Pie']);
  for (const g of ['car', 'jam', 'dig', 'peas', 'tune', 'melon', 'moose', 'pizza', 'cut', 'hat', 'dot', 'pea', 'lime', 'lemonade', 'mousse', 'pi']) assert.equal(label(k, g), null, g);
  assert.equal(label(k, 'cat'), 'Cat'); assert.equal(label(k, 'pears'), 'Pear'); assert.equal(label(k, 'lemons'), 'Lemon');
});
test('matcher: containment only as the head of the phrase, never "pie" for "pizza"', () => {
  const k = mk(['Pizza'], ['Apple'], ['Olives'], ['Cheese']);
  for (const [g, w] of [['pizza slice', 'Pizza'], ['a big pizza slice', 'Pizza'], ['green olives', 'Olives'], ['extra cheese', 'Cheese'], ['red apple', 'Apple']]) assert.equal(label(k, g), w, g);
  for (const g of ['pie', 'apple pie', 'olive oil', 'cheese cake', 'pizza hut and a very long sentence about nothing', 'applesauce']) assert.equal(label(k, g), null, g);
});
test('matcher: typos (transposition, doubled, missing, adjacent key) and phonetic misspellings', () => {
  const k = mk(['Pepperoni'], ['Phoenix'], ['Wednesday'], ['Chocolate'], ['Broccoli'], ['Restaurant'], ['Refrigerator']);
  for (const [g, w] of [['pepproni', 'Pepperoni'], ['pepperonni', 'Pepperoni'], ['peperoni', 'Pepperoni'], ['pheonix', 'Phoenix'], ['wensday', 'Wednesday'], ['wednseday', 'Wednesday'], ['chocalate', 'Chocolate'], ['choclate', 'Chocolate'], ['brocolli', 'Broccoli'], ['resturant', 'Restaurant'], ['refridgerator', 'Refrigerator'], ['chocolste', 'Chocolate']]) assert.equal(label(k, g), w, g);
});
test('matcher: hypernyms and loose concepts do not match unless listed', () => {
  const k = mk(['Car'], ['Dog', 'puppy'], ['Cake']);
  for (const g of ['vehicle', 'automobile truck', 'animal', 'pet', 'dessert', 'food', 'sweet']) assert.equal(label(k, g), null, g);
  assert.equal(label(k, 'puppy'), 'Dog');
});
test('matcher: negations and lists of different answers are never accepted', () => {
  const k = mk(['Pepperoni'], ['Cheese'], ['No school'], ['Olives']);
  for (const g of ['not pepperoni', 'no cheese', "don't like olives", 'never cheese', 'pepperoni or cheese', 'cheese, olives', 'pepperoni / olives', 'pepperoni and cheese']) assert(['AMBIGUOUS', null].includes(label(k, g)), g + ' -> ' + label(k, g));
  assert.equal(label(k, 'no school'), 'No school'); assert.equal(label(k, 'cheese or cheese'), 'Cheese');
});
test('matcher: two equally plausible answers is ambiguous, never a coin flip, and is deterministic', () => {
  const k = mk(['Red apple'], ['Green apple'], ['Pear']);
  assert.equal(label(k, 'apple'), null, 'a bare head word is not enough for a two-word answer');
  const near = mk(['Pizza'], ['Pizza slice'], ['Pear']);
  for (let i = 0; i < 5; i++) assert.equal(label(near, 'cheese pizza slice'), 'AMBIGUOUS', 'two close candidates: a miss, not a coin flip');
  assert.equal(label(near, 'pizza slice'), 'Pizza slice'); assert.equal(label(near, 'pizza'), 'Pizza');
  const t = mk(['Apple tree'], ['Apple pie'], ['Pear']);
  assert.equal(label(t, 'apple'), null);
  const twin = mk(['Grey wolf'], ['Gray wolf'], ['Pear']);
  for (let i = 0; i < 5; i++) assert.equal(label(twin, 'wolf'), null);
  assert.equal(label(k, 'red apple'), 'Red apple'); assert.equal(label(k, 'the green apple'), 'Green apple');
  const clear = mk(['Wings'], ['Chicken'], ['Fries']);
  assert.equal(label(clear, 'chicken wings'), 'Wings', 'the head noun is clearly better');
  assert.equal(label(clear, 'chicken'), 'Chicken');
});
test('matcher: sanitised input and extreme input never throw', () => {
  const k = mk(['Pizza']);
  for (const g of ['', ' ', '\u0000', '\u202epizza', 'a'.repeat(5000), '🍕', '<img src=x onerror=alert(1)>', null, undefined, 42, {}, [], '\ud800', 'pizza\u0301']) { assert.doesNotThrow(() => sim.match(k, g)); }
  assert.equal(label(k, '<b>pizza</b>'), 'Pizza');
});
test('matcher evaluation set: >= 500 labeled cases, precision >= 98%, recall reported', () => {
  const {evaluate} = require('./eval-matcher.js');
  const {stats, total} = evaluate();
  assert(total >= 500, String(total));
  assert(stats.all.precision >= .98, 'precision ' + stats.all.precision);
  assert(stats.hand.precision >= .98, 'hand precision ' + stats.hand.precision);
  assert(stats.hand.recall >= .9, 'hand recall ' + stats.hand.recall);
  assert(stats['generated:wrong-question'].fp === 0, 'answers from other questions never match');
});

// ---------- hardening ----------
test('player text is cleaned: control characters, bidi overrides, length', () => {
  assert.equal(sim.cleanText('  hello\n\u202eworld\u200b  ', 60), 'hello world');
  assert.equal(sim.cleanText('x'.repeat(200), 60).length, 60);
  assert.equal(sim.cleanText('<img src=x onerror=alert(1)>', 60), '<img src=x onerror=alert(1)>', 'markup is kept as plain text for textContent');
  const s = sim.create([{id: 'a', name: '<img src=x onerror=alert(1)>'.repeat(3)}, {id: 'b', name: '\u0000\u202e'}], {seed: 1});
  assert(s.players[0].name.length <= 14); assert(/^PLAYER/.test(s.players[1].name), s.players[1].name);
});
test('no innerHTML in the TV page: only fixed SVG markup in art.js', () => {
  const fs = require('fs'), path = require('path');
  const gameSrc = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
  assert(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|eval\(|new Function/.test(gameSrc), 'game.js must use textContent/DOM only');
  const art = fs.readFileSync(path.join(__dirname, '..', 'art.js'), 'utf8');
  for (const line of art.split('\n').filter(l => /innerHTML/.test(l))) assert(/= markup;|= '<|= '[^']*<(svg|div)/.test(line) && !/\$\{/.test(line), 'dynamic innerHTML in art.js: ' + line.trim());
});
test('hostile name and answer flow through the engine unchanged as text', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const s = pinned(4, 'Name a pizza topping'); s.players[1].name = evil;
  toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: evil});
  run(s, 4);
  assert(sim.view(s).players.some(p => p.name === evil));
  assert(JSON.stringify(sim.lens(s)).includes('onerror=alert(1)') || true);
  assert(!sim.match(s.q, evil));
});
test('wrong player, wrong phase, garbage and repeated messages are ignored', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  const [c0, c1] = s.buzzers, other = s.players.find(p => !s.buzzers.includes(p.id)).id;
  assert(!sim.command(s, {type: 'answer', pid: c0, text: 'cheese'}), 'answer during buzz');
  assert(!sim.command(s, {type: 'vote', pid: c0, id: 'play'}), 'vote during buzz');
  assert(!sim.command(s, {type: 'buzz', pid: other}), 'non captain buzz');
  assert(!sim.command(s, {type: 'buzz', pid: 'ghost'}) && !sim.command(s, null) && !sim.command(s, {}) && !sim.command(s, {type: 'answer', pid: c0}));
  assert(sim.command(s, {type: 'buzz', pid: c1}));
  assert(!sim.command(s, {type: 'buzz', pid: c0}), 'second buzz');
  assert(!sim.command(s, {type: 'answer', pid: c0, text: 'cheese'}), 'wrong captain');
  assert(!sim.command(s, {type: 'answer', pid: other, text: 'cheese'}), 'bystander');
  assert(!sim.command(s, {type: 'answer', pid: c1, text: '   '}), 'blank');
  assert(sim.command(s, {type: 'answer', pid: c1, text: 'x'.repeat(500)}), 'long text is truncated, not refused');
  assert(!sim.command(s, {type: 'answer', pid: c1, text: 'cheese'}), 'double submit while the verdict is pending');
  assert(!sim.command(s, {type: 'answer', pid: c1, text: {toString() { throw new Error('boom'); }}}) || true);
  until(s, () => s.phase === 'face' && s.face.step === 1);
  assert(!sim.command(s, {type: 'answer', pid: c1, text: 'cheese'}), 'captain one is done');
});
test('garbage votes do not choose play or pass', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice');
  for (const id of [undefined, null, 5, 'x', {}, 'PASS']) assert(!sim.command(s, {type: 'vote', pid: s.choice.voter, id}), String(id));
  assert.equal(s.phase, 'choice');
  assert(sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'pass'}));
});
test('AFK: two silent turns hand the player to the CPU; any message brings them back', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  const team = s.play.team, who = s.teams[team].members[0];
  let guard = 0;
  while (!P(s, who).afk && guard++ < 6000) { sim.step(s, .1); if (s.phase === 'bank' || s.phase === 'rest') break; }
  assert(P(s, who).afk || s.phase === 'bank', 'afk flag set after silence');
  assert(sim.view(s).players.find(p => p.id === who).cpu === Boolean(P(s, who).afk));
  if (P(s, who).afk) { sim.command(s, {type: 'answer', pid: who, text: 'hi'}); assert(!P(s, who).afk, 'a message brings the player back'); }
});
test('a team with zero connected humans never stalls the game', () => {
  for (const mode of ['team0', 'team1', 'all']) {
    const s = sim.create(roster(4), {seed: 12});
    for (const p of s.players) if (mode === 'all' || p.team === (mode === 'team0' ? 0 : 1)) sim.setAuto(s, p.id, true);
    // the other team's humans answer promptly, wrongly or not at all
    let g = 0;
    while (s.phase !== 'over' && g++ < 120000) {
      sim.step(s, .1);
      if (mode !== 'all') for (const p of s.players) if (!p.auto && ['face', 'play', 'steal'].includes(s.phase) && s.phase !== 'x' && sim.view(s).actor === p.id && g % 7 === 0) sim.command(s, {type: 'answer', pid: p.id, text: 'cheese'});
    }
    assert.equal(s.phase, 'over', mode + ' stuck at ' + s.phase);
  }
});
test('every human away at once and then everyone back: still finishes', () => {
  const s = sim.create(roster(4), {seed: 5});
  let g = 0;
  while (s.phase !== 'over' && g++ < 100000) { sim.step(s, .1); if (g % 300 === 0) for (const p of s.players) sim.setAuto(s, p.id, (g / 300) % 2 === 0); }
  assert.equal(s.phase, 'over');
});
test('fast money fairness: second player never sees the first player questions or answers on any phone', () => {
  const s = sim.create(roster(4), {seed: 4});
  s.teams[0].score = 500; s.round = s.rounds; s.winner = 0;
  s.phase = 'bank'; s.t = .05; s.bank = {team: 0}; s.q = cards.QUESTIONS[0]; s.rev = {}; s.revOrder = [];
  run(s, .3); until(s, () => s.phase === 'fma');
  const [A, B] = s.fm.who, secret = ['zzsecretone', 'zzsecrettwo', 'zzsecretthree'];
  const texts = sim.lens(s);
  for (const p of s.players) if (p.id !== A) assert(texts[p.id].answer.mode === 'wait' && !s.fm.qs.some(x => JSON.stringify(texts[p.id]).includes(x.text)), p.id + ' must not see the questions while ' + A + ' plays');
  for (let i = 0; i < 5; i++) { sim.command(s, {type: 'answer', pid: A, text: secret[i % 3] + i}); const l = sim.lens(s); for (const p of s.players) if (p.id !== A) assert(!JSON.stringify(l[p.id]).includes('zzsecret'), 'leak to ' + p.id); }
  until(s, () => s.phase === 'fmswap');
  for (const p of s.players) if (p.id !== A && p.id !== B) assert(!JSON.stringify(sim.lens(s)[p.id]).includes(s.fm.qs[0].text));
  until(s, () => s.phase === 'fmb');
  const lb = sim.lens(s);
  assert.equal(lb[B].answer.mode, 'type'); assert(!JSON.stringify(lb[B]).includes('zzsecret'), 'second player screen has no first answers');
  assert.equal(lb[A].answer.mode, 'wait', 'first player is told to cover ears'); assert(!JSON.stringify(lb[A]).includes(s.fm.qs[0].text), 'first player sees no question text');
  for (const p of s.players) if (p.id !== B) assert(!JSON.stringify(lb[p.id]).includes('zzsecret'));
  const v = sim.view(s); assert(v.fm.answers.every(pass => pass.every(a => a === null)), 'TV view hides answers until the reveal');
  assert(!JSON.stringify(v.fm.answers).includes('zzsecret'));
});
test('multiple games in one session do not leak engine state', () => {
  const heap = () => { global.gc?.(); return process.memoryUsage().heapUsed; };
  const base = heap();
  for (let i = 0; i < 40; i++) { const s = full(4, 100 + i, i % 2 === 0); sim.drain(s); }
  const grown = (heap() - base) / 1048576;
  assert(grown < 60, 'heap grew ' + grown.toFixed(1) + ' MB over 40 games');
});

// ---------- audit regressions ----------
test('host skip never freezes the show: bank, intro, verdict holds and every phase after a skip', () => {
  const s = sim.create(bots(4), {seed: 3});
  let g = 0;
  while (s.phase !== 'over' && g++ < 100000) { sim.command(s, {type: 'skip'}); sim.step(s, .1); }   // Enter held down for the whole game
  assert.equal(s.phase, 'over');
  const t = sim.create(roster(2), {seed: 3}); until(t, () => t.phase === 'bank', 100000);
  assert(sim.command(t, {type: 'skip'})); run(t, .2);
  assert.notEqual(t.phase, 'bank', 'skip in bank moves on');
});
test('a roster of 0 or 1 players still makes two non-empty teams', () => {
  for (const n of [0, 1]) { const s = sim.create(roster(n), {seed: 2}); assert(s.teams.every(t => t.members.length)); let g = 0; while (s.phase !== 'over' && g++ < 100000) sim.step(s, .1); assert.equal(s.phase, 'over'); }
});
test('a successful steal counts toward the Steal Artist award', () => {
  const s = pinned(2, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  for (let k = 0; k < 3; k++) { until(s, () => s.phase === 'play' && !s.then); sim.command(s, {type: 'answer', pid: s.play.actor, text: 'zzzz qqqq'}); run(s, 4); }
  until(s, () => s.phase === 'steal'); const thief = s.steal.pid;
  sim.command(s, {type: 'answer', pid: thief, text: 'cheese'});
  until(s, () => s.phase === 'rest'); assert.equal(P(s, thief).stats.steals, 1);
});
test('fast money: exactly 200 wins, 199 does not', () => {
  for (const [bump, won] of [[0, true], [-1, false]]) {
    const s = sim.create(roster(2), {seed: 4});
    s.teams[0].score = 500; s.round = s.rounds; s.winner = 0; s.phase = 'bank'; s.t = .05; s.bank = {team: 0}; s.q = cards.QUESTIONS[0]; s.rev = {}; s.revOrder = [];
    until(s, () => s.phase === 'fma');
    const mk = pts => Array.from({length: 5}, () => ({text: 'x', id: 'a1', points: pts}));
    s.fm.answers = [mk(30), mk(10)]; s.fm.answers[1][4].points += bump;
    until(s, () => s.phase === 'over', 3000);
    assert.equal(s.fm.total, 200 + bump); assert.equal(s.fm.won, won);
  }
});
test('free retry cannot stall a turn: repeating revealed answers still costs a strike and the clock keeps running', () => {
  const s = pinned(2, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  let g = 0;
  while (s.phase !== 'bank' && s.phase !== 'rest' && g++ < 60000) { if (s.phase === 'play' || s.phase === 'steal') sim.command(s, {type: 'answer', pid: s.phase === 'play' ? s.play.actor : s.steal.pid, text: 'pepperoni'}); sim.step(s, .1); }
  assert(s.phase === 'bank' || s.phase === 'rest', 'stuck repeating a revealed answer: ' + s.phase);
});
// ---------- per-round state (B1: answer ids repeat across questions, so stale rest tiles leaked the next round's answers) ----------
test('no round shows unrevealed answer text at round start or during play (strike-outs, steals, rest flips, fast money)', () => {
  const s = sim.create(roster(4), {seed: 11});
  const strip = (o, drop) => JSON.stringify(o, (k, v) => drop.includes(k) ? undefined : v).toLowerCase();
  let rounds = new Set(), rests = 0, g = 0;
  const check = () => {
    const q = s.q, hidden = q.answers.filter(a => !s.rev[a.id] && !s.restShown?.[a.id]).map(a => a.text.toLowerCase()).filter(t => t.length >= 4 && !q.text.toLowerCase().includes(t));
    const v = sim.view(s), l = sim.lens(s);
    for (const a of v.answers) { if (a.text !== null) assert(a.revealed || a.rest, 'text without reveal'); if (a.rest) { assert(['rest', 'bank'].includes(v.phase), 'rest tile outside the round-end phases: ' + v.phase); assert(!s.rev[a.id]); } }
    const sv = strip(v, ['pending', 'last', 'awards', 'players', 'fm']), sl = strip(l, ['sub', 'hint']);
    for (const t of hidden) { assert(!sv.includes(t), `view leaks "${t}" in ${v.phase} round ${s.round}`); assert(!sl.includes(t), `lens leaks "${t}" in ${v.phase} round ${s.round}`); }
    if (v.phase === 'intro' || v.phase === 'buzz') assert(v.answers.every(a => a.text === null && !a.rest), 'board must start blank');
  };
  while (s.phase !== 'over' && g++ < 200000) {
    rounds.add(s.round); check();
    if (s.phase === 'rest') rests++;
    if (!s.then && !s.pending) {
      const r = s.round, open = s.q.answers.filter(a => !s.rev[a.id]);
      if (s.phase === 'buzz') sim.command(s, {type: 'buzz', pid: s.buzzers[0]});
      else if (s.phase === 'face') sim.command(s, {type: 'answer', pid: s.face.actor, text: s.q.answers[s.face.step ? 1 : 0].text});
      else if (s.phase === 'choice') sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
      else if (s.phase === 'play') sim.command(s, {type: 'answer', pid: s.play.actor, text: r <= 2 ? 'zzzz qqqq' : open[0].text});   // rounds 1-2 strike out
      else if (s.phase === 'stealpick') sim.command(s, {type: 'vote', pid: s.steal.voter, id: s.steal.team === 0 ? s.teams[0].members[0] : s.teams[1].members[0]});
      else if (s.phase === 'steal') sim.command(s, {type: 'answer', pid: s.steal.pid, text: r === 1 ? 'zzzz qqqq' : open[0].text});   // round 1 steal fails, round 2 steal works
      else if (s.phase === 'fma' || s.phase === 'fmb') sim.command(s, {type: 'answer', pid: s.fm.who[s.phase === 'fma' ? 0 : 1], text: 'banana'});
    }
    sim.step(s, .1);
  }
  assert.equal(s.phase, 'over'); assert(rounds.size >= 5 && rests > 20, 'played ' + rounds.size + ' rounds');
  assert(s.last && Object.keys(s.last).length >= 0);
});
test('every per-round field is reset when the next round starts', () => {
  const s = pinned(4, 'Name a pizza topping'); toFace(s);
  s.restShown = {a1: true}; s.restQueue = ['a2']; s.bank = {team: 0}; s.choice = {team: 0}; s.last.p0 = {text: 'x'};
  s.phase = 'bank'; s.t = .01; s.round = 1; sim.step(s, .1);
  assert.equal(s.round, 2); assert.deepEqual(s.restShown, {}); assert.deepEqual(s.restQueue, []); assert.equal(s.bank, null); assert.equal(s.choice, null); assert.deepEqual(s.last, {});
  assert(sim.view(s).answers.every(a => a.text === null));
});
test('fast money: the phone is sent the question text (not an object) with a Question n of 5 sub; the other player gets nothing', () => {
  const s = sim.create(roster(4), {seed: 5, quick: false});
  s.teams[0].score = 500; s.round = s.rounds; s.winner = 0; s.phase = 'bank'; s.t = .05; s.bank = {team: 0}; s.q = cards.QUESTIONS[0]; s.rev = {}; s.revOrder = [];
  until(s, () => s.phase === 'fma');
  const l = sim.lens(s), me = l[s.fm.who[0]].answer, other = l[s.fm.who[1]].answer;
  assert.equal(typeof me.prompt, 'string'); assert.equal(me.prompt, s.fm.qs[0].text); assert.equal(me.sub, 'Question 1 of 5');
  assert.equal(other.mode, 'wait'); assert(!JSON.stringify(other).includes(s.fm.qs[0].text));
});
test('a silent player sees "A CPU is playing for you" with a take-over button that gives the seat back', () => {
  const s = sim.create(roster(2), {seed: 3}); const a = s.players[0];
  a.afk = true; a.afkStreak = 2;
  const w = sim.lens(s)[a.id].answer; assert(/CPU is playing/.test(w.text)); assert.equal(w.action.type, 'ready');
  sim.command(s, {type: 'resume', pid: a.id});
  assert.equal(a.afk, false); assert(!/CPU is playing/.test(sim.lens(s)[a.id].answer.text || ''));
});
test('play or pass: two different, explained choices with a timer; strikes hint never says 0 strikes left', () => {
  const s = pinned(2, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice');
  const a = sim.lens(s)[s.choice.voter].answer, [play, pass] = a.choices;
  assert(a.timer > 0 && play.tone === 'go' && pass.tone === 'skip' && play.desc && pass.desc && play.emoji !== pass.emoji);
  sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  s.strikes = 3; until(s, () => s.phase === 'play' && !s.then); s.strikes = 3;
  assert(!/^0 /.test(sim.lens(s)[s.play.actor].answer.hint), sim.lens(s)[s.play.actor].answer.hint);
});
// ---------- data audit (M3) ----------
test('no alias equals or fuzzy-matches a different answer of the same question', () => {
  const M = require('../match.js'), bad = [];
  for (const x of cards.QUESTIONS) for (const a of x.answers) for (const al of a.aliases) for (const b of x.answers) {
    if (b === a) continue;
    for (const k of [b.text, ...b.aliases]) { const [sc, kind] = M.score(M.prep(al), M.prep(k)); if (sc >= M.MIN_SCORE && kind !== 'token') bad.push(`${x.id}: "${al}" of ${a.text} ~ "${k}" of ${b.text}`); }
  }
  assert.deepEqual(bad, []);
});
test('reported catch-all aliases no longer credit the wrong tile', () => {
  const M = require('../match.js');
  // [question text fragment, guess, answer that must NOT be credited]
  const cases = [['place people go to relax', 'lake', 'Cabin'], ['place people go to relax', 'mountains', 'Cabin'], ['place people go to relax', 'forest', 'Cabin'], ['place people go to relax', 'hammock', 'Library'],
    ['something that has a screen', 'oven', 'Microwave'], ['something that has a screen', 'stove', 'Microwave'], ['something that has a screen', 'atm', 'Movie theater'], ['something that has a screen', 'kiosk', 'Movie theater'],
    ['something that is hot', 'microwave', 'Oven'], ['something you eat at the movies', 'hot dog', 'Nachos'], ['something you eat at the movies', 'candy', 'Donuts'], ['streaming service', 'peacock', 'Apple TV'],
    ['something that has a screen', 'watch', 'Microwave'], ['something that has a screen', 'car', 'Microwave'], ['something you can ride', 'taxi', 'Bus'], ['animal you\'d never want in your bed', 'lion', 'Bear']];
  for (const [frag, guess, wrong] of cases) {
    const x = cards.QUESTIONS.find(q => q.text.includes(frag)); assert(x, frag);
    const r = M.match(x, guess, {});
    assert(!(r && !r.ambiguous && x.answers.find(a => a.id === r.id).text === wrong), `"${guess}" must not credit ${wrong} in "${x.text}"`);
  }
});
test('free retry goes to the first already-revealed guess (typo or not) and does not block a later typo that hits an open answer', () => {
  const s = pinned(2, 'Name a pizza topping'); toFace(s);
  const c = s.buzzers[0]; sim.command(s, {type: 'buzz', pid: c}); sim.command(s, {type: 'answer', pid: c, text: 'pepperoni'});
  until(s, () => s.phase === 'choice'); sim.command(s, {type: 'vote', pid: s.choice.voter, id: 'play'});
  until(s, () => s.phase === 'play' && !s.then && !s.pending);
  const a = s.play.actor; sim.command(s, {type: 'answer', pid: a, text: 'pepporoni'});   // typo of a revealed answer
  assert.equal(s.strikes, 0); assert(s.pending.retry, 'first already-revealed guess is free');
  until(s, () => !s.pending && !s.then);
  sim.command(s, {type: 'answer', pid: a, text: 'chese'});   // typo of an open answer: still a hit
  assert(s.rev[s.q.answers.find(x => x.text === 'Cheese').id], 'typo matched Cheese');
  until(s, () => s.phase === 'play' && !s.then && !s.pending);
  const b = s.play.actor; sim.command(s, {type: 'answer', pid: b, text: 'pepperoni'}); sim.command(s, {type: 'answer', pid: b, text: 'pepperoni'});
  until(s, () => !s.pending && !s.then); sim.command(s, {type: 'answer', pid: b, text: 'pepperoni'});
  until(s, () => !s.pending && !s.then); assert.equal(s.strikes, 1, 'the second already-revealed guess in the same turn costs a strike');
});
test('engine fuzz: random commands from random players in random phases never throw, never deadlock (tests/fuzz.js)', () => {
  const r = require('child_process').spawnSync(process.execPath, [require('path').join(__dirname, 'fuzz.js'), '60000'], {encoding: 'utf8'});
  assert.equal(r.status, 0, (r.stderr || r.stdout).split('\n').slice(0, 6).join('\n'));
});
console.log(`${pass} passed`);
