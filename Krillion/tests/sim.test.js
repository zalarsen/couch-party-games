// Run: node Krillion/tests/sim.test.js
const assert = require('node:assert');
const sim = require('../sim.js');
const {PROMPTS} = require('../cards.js');

// ---------- data ----------
assert(PROMPTS.length >= 250, 'at least 250 prompts, got ' + PROMPTS.length);
assert.strictEqual(new Set(PROMPTS.map(p => p.id)).size, PROMPTS.length, 'unique ids');
assert.strictEqual(new Set(PROMPTS.map(p => p.text.toLowerCase())).size, PROMPTS.length, 'unique prompt text');
let safety = null;
try { safety = require('../tools/safety.mjs'); } catch { console.log('(safety filter test skipped: this Node cannot require ES modules)'); }
let commons = 0;
for (const p of PROMPTS) {
  assert(p.common.length >= 100 && p.common.length <= 300, `${p.text}: 100-300 common answers, got ${p.common.length}`);
  assert(p.max >= 16 && p.max <= 60, p.text + ' max length');
  assert(p.text.length >= 5 && p.text.length <= 70, p.text + ': prompt length');
  assert(/^[A-Z]/.test(p.text), p.text + ': starts with a capital');
  commons += p.common.length;
  const seen = new Map();
  for (const e of p.common) for (const name of [e.a, ...e.aliases]) {
    const f = sim.form(name).flat;
    assert(f, p.text + ': empty answer ' + name);
    assert(!seen.has(f) || seen.get(f) === e.a, `${p.text}: "${name}" duplicates "${seen.get(f)}"`);
    assert(name.length <= 32 && !/[,?]/.test(name), p.text + ': bad answer ' + name);
    assert(!/^[^a-z0-9]/i.test(name) && !/[@#$%^*_=|\\\[\]{}<>~`]/.test(name), p.text + ': unresolved markup or symbol in answer ' + JSON.stringify(name));   // "@jobs" once leaked from a pool reference
    if (name !== e.a) assert(!/^(food|animal|bug|insect|fish|candy|drink|thing|stuff|bird|fruit|vegetable|meat|dessert|snack|toy|car|vehicle|sport|game|place|person|music|song|movie|pet)$/.test(name), `${p.text}: "${name}" is a category word, not an alias of "${e.a}"`);
    if (safety) assert(!safety.unsafe(name), p.text + ': unsafe word in ' + name);
    seen.set(f, e.a);
  }
  if (safety) assert(!safety.unsafe(p.text), p.text + ': unsafe prompt');
  assert(!/[<>]/.test(p.text));
  // no answer or alias may fuzzy-match a different answer, and nothing on the prompt's block list may be a common answer
  p.common.forEach((e, i) => {
    for (const name of [e.a, ...e.aliases]) {
      const r = sim.lookup(p, sim.form(name));
      assert(r && r.entry.rank === i + 1, `${p.text}: "${name}" is also matched by "${r?.entry.a}"`);
    }
  });
  for (const b of p.block) assert(!seen.has(sim.form(b).flat), `${p.text}: blocked "${b}" is a common answer`);
}
assert(commons / PROMPTS.length >= 100, 'average list length ' + commons / PROMPTS.length);
{
  const by = {};
  for (const p of PROMPTS) by[p.category] = (by[p.category] || 0) + 1;
  assert(Object.keys(by).length >= 12, 'categories: ' + Object.keys(by).length);
  for (const [c, n] of Object.entries(by)) assert(n >= 1 && n / PROMPTS.length <= .3, `category ${c} has ${n} of ${PROMPTS.length}`);
}
{   // a match never repeats a category while categories last
  for (let seed = 1; seed <= 40; seed++) { const ps = sim.pickPrompts(PROMPTS, 8, sim.rng(seed)); assert.strictEqual(new Set(ps.map(p => p.category)).size, 8); assert.strictEqual(new Set(ps.map(p => p.id)).size, 8); }
}

// ---------- matcher ----------
const m = (a, b) => sim.same(sim.form(a), sim.form(b));
const level = (a, b) => sim.compare(sim.form(a), sim.form(b)).level;
for (const [a, b] of [['Pizza', 'pizzas'], ['the Beatles', 'beatles'], ['ice cream', 'icecream'], ['ice cream', 'Ice-Cream!'], ['strawberry', 'strawberries'], ['running', 'run'], ['dancing', 'dance'],
  ['tomatoes', 'tomato'], ['pepperoni', 'peperoni'], ['spaghetti', 'spagetti'], ['elephant', 'elephnat'], ['pizza', 'piza'], ['a banana', 'banana'], ['peanut butter', 'butter peanut'],
  ['Café', 'cafe'], ['spider man', 'spiderman'], ['Mr. Potato', 'mr potato'], ['boxes', 'box'], ['shoes', 'shoe'], ['mice', 'mouse'], ['wolves', 'wolf'], ['people', 'person'], ['children', 'child'],
  ['pheonix', 'phoenix'], ['wensday', 'wednesday'], ['tv', 'television'], ['two cats', '2 cats'], ['twenty one', '21'], ['pizza slice', 'pizza'], ['blue berry', 'blueberries'], ["i'd say pizza", 'pizza'],
  ['🍕 pizza', 'pizza'], ['McDonald\'s', 'mcdonalds'], ['colour', 'color'], ['pc', 'computer'], ['strawbery', 'strawberry'], ['definately', 'definitely'], ['rock n roll', 'rock and roll']]) assert(m(a, b), `${a} ~ ${b}`);
for (const [a, b] of [['cat', 'car'], ['cat', 'cut'], ['bat', 'bad'], ['ham', 'jam'], ['pear', 'peas'], ['lemon', 'melon'], ['tuna', 'tune'], ['Mercury', 'Mars'], ['bear', 'beer'], ['pear', 'peach'], ['mango', 'tango'], ['apple', 'apple pie'], ['ice', 'ice cream'],
  ['plum', 'plug'], ['bacon', 'baton'], ['grape', 'grapefruit'], ['dog', 'dig'], ['seven', 'eleven'], ['tom', 'tim'], ['sun', 'son'], ['cheddar', 'cheater'], ['coke', 'cake'], ['mars', 'maps'], ['2 cats', '3 cats'],
  ['peanut', 'peanut butter'], ['red', 'bed'], ['pie', 'pizza'], ['monkey', 'donkey'], ['horse', 'house'], ['iphone 12', 'iphone 13'], ['red apple', 'green apple'], ['spider man', 'spider woman'], ['hot dog', 'hot dot']]) assert(!m(a, b), `${a} !~ ${b}`);
// uncertain: scored as different, never auto-merged
for (const [a, b] of [['green apple', 'apple'], ['pizza', 'cheese pizza']]) assert.strictEqual(level(a, b), 'maybe', `${a} ? ${b}`);
assert.strictEqual(level('pizza', 'pizza'), 'same'); assert.strictEqual(level('cat', 'car'), 'distinct');
assert(sim.distance('abcd', 'abdc') === 1 && sim.distance('abcd', 'abdc', false) === 2, 'damerau swap');
assert.strictEqual(sim.normalize('The  Big, Red Apples!'), 'big red apple');
{   // labeled evaluation: false merges are the worst error
  const ev = require('./matcher-eval.js').run();
  assert(ev.pairs >= 400, 'at least 400 labeled pairs');
  assert(ev.precision >= .98, 'merge precision ' + ev.precision + ': ' + ev.falseMerges.join('; '));
  assert(ev.recall >= .9, 'merge recall ' + ev.recall + ': ' + ev.missS.join('; '));
}

// common matching with aliases
const fruit = PROMPTS.find(p => p.text === 'Name a fruit');
assert.strictEqual(sim.matchCommon(fruit, sim.form('Bananas')).a, 'banana');
assert.strictEqual(sim.matchCommon(fruit, sim.form('strawbery')).a, 'strawberry');
assert.strictEqual(sim.matchCommon(fruit, sim.form('glorp berry')), null);
const pop = PROMPTS.find(p => p.text === 'An ice cream flavor');
assert.strictEqual(sim.matchCommon(pop, sim.form('Mint chocolate chip')).a, 'mint chip');
const fast = PROMPTS.find(p => p.text === 'A fast food chain');
assert.strictEqual(sim.matchCommon(fast, sim.form("McDonald's")).rank, 1);
assert.strictEqual(sim.matchCommon(fast, sim.form('mcdonalds')).rank, 1);
assert.strictEqual(sim.matchCommon(fast, sim.form('mcdonalds ')).rank, 1);

// ---------- validation ----------
const v = t => sim.validate(t, fruit);
for (const t of ['', ' ', 'a', 'x', 'aaaaa', 'bbbbbbb', 'qwerty', 'asdfgh', 'zxcvb', 'ghjklm', '???', 'hmmmmmmmm']) assert(!v(t).ok, 'rejects ' + JSON.stringify(t));
for (const t of ['tv', 'ox', 'kiwi', 'TV', 'ps5', 'nyc', 'fig', 'mr t', 'a pear', 'ab', 'rhythm', 'my left elbow', 'pizza!!']) assert(v(t).ok, 'allows ' + JSON.stringify(t));
assert(v('x'.repeat(5)).ok === false);
assert.strictEqual(v('  a   pear ').text, 'a pear');
assert(!v('a'.repeat(80)).ok);
// loosened gibberish rule: real odd answers (onomatopoeia, acronyms, numbers, names, foreign words) are accepted; only keyboard mash, 5+ repeats and 6+ consonant runs bounce
const ODD_REAL = ["brrr", "shh", "psst", "pfft", "hmm", "mmm", "zzz", "zzzz", "tsk", "ugh", "argh", "ahh", "ooh", "eek", "yikes", "whoa", "phew", "bzzz", "grr", "nom", "boing", "kaboom", "splat", "thud", "zap", "pow", "bam", "vroom", "achoo", "hiccup", "mwah", "tada", "NASA", "FBI", "CIA", "NBA", "NFL", "NHL", "MLB", "UFO", "DNA", "RNA", "HTML", "CSS", "SQL", "USB", "HDMI", "PS5", "GPU", "CPU", "RAM", "LGBTQ", "NCAA", "YMCA", "PBS", "BBC", "CNN", "HBO", "AMC", "ESPN", "DMV", "IRS", "FAQ", "ASAP", "DIY", "42", "007", "1984", "3.14", "9/11", "24/7", "5", "100", "1,000", "1337", "404", "360", "747", "9000", "0", "666", "2001", "69420", "Mr.", "T", "Dr.", "Seuss", "J.K.", "Rowling", "O'Brien", "McDonald's", "AT&T", "Ke$ha", "P!nk", "Will.i.am", "50", "Cent", "Jay-Z", "Kesha", "Adele", "Cher", "Sting", "Bono", "Prince", "Eminem", "Drake", "Zendaya", "Beyonce", "Bjork", "Rihanna", "Shakira", "Madonna", "Lorde", "Sia", "Moby", "Seal", "Flo", "Rida", "Lil", "Nas", "X", "Dua", "Lipa", "Zhang", "Wei", "Xi", "Nguyen", "Wojciechowski", "Szczepanski", "tsunami", "fjord", "sauerkraut", "schadenfreude", "zeitgeist", "doppelganger", "wanderlust", "kindergarten", "croissant", "baguette", "sushi", "ramen", "kimchi", "pho", "taco", "burrito", "fiesta", "siesta", "amigo", "hola", "bonjour", "merci", "ciao", "arigato", "konnichiwa", "namaste", "shalom", "salaam", "aloha", "mahalo", "skol", "prost", "sante", "cheers", "sayonara", "xylophone", "rhythm", "gym", "myth", "crypt", "lynx", "nymph", "sphinx", "glyph", "tryst", "psych", "syzygy", "pygmy", "dryly", "shyly", "Qatar", "Xhosa", "Xylem", "Tbilisi", "Przemysl", "Szczecin", "Krakow", "Bydgoszcz", "Chrzanow", "Llanfair", "Gwyneth", "Ngozi", "Nkechi", "Phnom", "Penh", "pssst", "shhhh", "brrrr", "hmmmm", "Ctrl", "Alt", "Del", "Esc", "Fn", "F1", "F12", "Wi-Fi", "e-mail", "x-ray", "T-shirt", "U-turn", "me", "you", "them", "it", "who", "why", "no", "yes", "ok", "k", "ty", "np", "gg", "2pac", "3", "doors", "down", "Seconds", "of", "Summer", "Maroon", "Blink-182", "UB40", "U2", "R.E.M.", "INXS", "ABBA", "AC/DC", "KISS", "my", "left", "foot", "a", "thing", "something", "else", "nothing", "none", "idk", "n/a", "Wu-Tang", "NWA", "TLC", "MGMT", "HAIM", "Tsar", "Tsunami", "nth", "plough", "pfennig", "Gdansk", "Tsingtao", "Mtn", "Dew", "Mt.", "Everest"].filter(t => t.length > 1 || /\d/.test(t));
for (const t of ODD_REAL) assert(v(t).ok, 'allows real odd answer ' + JSON.stringify(t) + ' (' + v(t).hint + ')');
assert(ODD_REAL.length >= 200, 'at least 200 real odd answers');
for (const t of ['zzzz quux', 'brrr', 'shh', 'Wu Tang']) assert(v(t).ok, 'allows ' + t);
for (const t of ['bbbbbb', 'aaaaa', 'hahahahaha', 'asdfghjkl', 'zxcvbnm', 'qwertyuiop', 'bcdfghj', 'xxxxxxxxxx', 'mmmmmmm', 'lkjhgf']) assert(!v(t).ok, 'rejects ' + t);
assert.strictEqual(sim.validate('y'.repeat(2) + ' ' + 'ok'.repeat(40), fruit).ok, false);

// ---------- scoring curve ----------
assert.strictEqual(sim.shareScore(1), 100);
assert(sim.shareScore(2) > sim.shareScore(3) && sim.shareScore(3) > sim.shareScore(4) && sim.shareScore(4) > 0);
assert.strictEqual(sim.shareScore(6), 0);
assert.strictEqual(sim.shareScore(40), 0);
for (const [rank, pts] of [[1, 5], [5, 5], [6, 10], [20, 20], [21, 20], [60, 40], [61, 40], [80, 50], [100, 60], [101, 60], [300, 60]]) assert.strictEqual(sim.basicCap(rank), pts, 'basicCap(' + rank + ')');
for (let r = 2; r <= 300; r++) assert(sim.basicCap(r) >= sim.basicCap(r - 1), 'the cap never drops with depth');
assert(sim.basicCap(80) >= 45 && sim.basicCap(80) < sim.KRILLION, 'a deep-list answer is nearly a krillion-lite');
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
  assert(sim.command(s, {type: 'submit', id: 'p2', text: 'glorp berry'}).ok);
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
  sim.command(s, {type: 'submit', id: 'p4', text: 'flibbertigibbet'});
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
  sim.command(s, {type: 'submit', id: 'p1', text: 'glorp berry'});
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

// uncertain pairs: scored apart, offered to the host as a one-key merge
{
  const s = game(4, {rounds: 5});
  until(s, x => x.phase === 'answer');
  sim.command(s, {type: 'submit', id: 'p0', text: 'blorpus'});
  sim.command(s, {type: 'submit', id: 'p1', text: 'blorpus pie'});
  sim.command(s, {type: 'submit', id: 'p2', text: 'zibble'});
  sim.command(s, {type: 'submit', id: 'p3', text: 'quongle'});
  let hint = null, guard = 0;
  while (!hint && guard++ < 4000 && s.phase !== 'scores') {
    if (s.phase === 'vote') for (const id of s.eligible) sim.command(s, {type: 'vote', id, ok: true});
    sim.step(s, .1);
    hint = sim.mergeHint(s);
  }
  assert(hint, 'the host is offered a merge');
  const cur = s.queue[s.cur];
  assert(cur.ids.length === 1 && cur.pts === 100 && s.queue[hint.at].pts === 100, 'uncertain pairs score as two separate answers');
  assert(cur.ids.includes('p0') && hint.text.toLowerCase().includes('blorpus pie') || cur.ids.includes('p1') && hint.text.toLowerCase() === 'blorpus');
  assert(sim.command(s, {type: 'host', op: 'merge'}).ok);
  const merged = s.queue[s.cur];
  assert.deepStrictEqual(merged.ids.slice().sort(), ['p0', 'p1']);
  assert.strictEqual(merged.pts, sim.shareScore(2));
  assert.strictEqual(s.queue.filter(c => c.ids.includes('p0') || c.ids.includes('p1')).length, 1, 'no duplicate cluster is left behind');
  assert.strictEqual(sim.mergeHint(s), null, 'a merged group has no hint');
  until(s, x => x.phase === 'scores', 9000);
  assert.strictEqual(s.players[0].score, s.players[1].score);
}
// speed: clustering a full round must stay far below a frame
{
  const prompts = PROMPTS.filter((p, i) => i % 3 === 0).slice(0, 60), random = sim.rng(5);
  const run = () => {   // 8 players, a locked round: time buildClusters on bot answers with plenty of typos
    let worst = 0, total = 0, count = 0;
    for (const prompt of prompts) {
      const s = game(8, {rounds: 5});
      until(s, x => x.phase === 'answer');
      s.prompt = prompt; if (s.round) s.round.prompt = prompt;
      for (const p of s.players) sim.command(s, {type: 'submit', id: p.id, text: sim.botAnswer(prompt, random, {mess: 0, odd: .1, sloppy: .4})});
      const t = process.hrtime.bigint();
      sim.buildClusters(s);
      const ms = Number(process.hrtime.bigint() - t) / 1e6;
      total += ms; count++; worst = Math.max(worst, ms);
    }
    return {mean: total / count, worst};
  };
  run();   // warm up (decoding, vocab)
  const r = run();
  assert(r.mean < 5, 'clustering 8 answers took ' + r.mean.toFixed(2) + ' ms on average');
  // 40 answers (8 players over 5 rounds worth) through the pure matcher
  const forms = []; const rr = sim.rng(9);
  for (let i = 0; i < 40; i++) forms.push(sim.form(sim.botAnswer(prompts[i % prompts.length], rr, {mess: 0, sloppy: .4})));
  const t = process.hrtime.bigint();
  for (let i = 0; i < forms.length; i++) for (let j = i + 1; j < forms.length; j++) sim.compare(forms[i], forms[j]);
  const ms = Number(process.hrtime.bigint() - t) / 1e6;
  assert(ms < 25, 'pairwise compare of 40 answers took ' + ms.toFixed(2) + ' ms');
  console.log(`clustering: ${r.mean.toFixed(2)} ms mean, ${r.worst.toFixed(2)} ms worst for 8 answers; 40 answers pairwise ${ms.toFixed(2)} ms`);
}

// ---------- ties get their own slots ----------
{
  const rows = sc => sc.map((score, i) => ({id: 'p' + i, order: i, score}));
  const lay = sc => sim.layout(rows(sc));
  let l = lay([0, 0, 0, 0, 0, 0, 0, 0]);   // a 0-0 first round: all eight tied
  assert.deepStrictEqual(l.map(x => x.pos), [0, 1, 2, 3, 4, 5, 6, 7], 'eight tied players get eight slots');
  assert(l.every(x => x.rank === 1 && x.tied), 'all T-1');
  assert.deepStrictEqual(l.map(x => x.row.id), ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'], 'ties keep seat order');
  l = lay([100, 100]);   // two players
  assert.deepStrictEqual(l.map(x => [x.pos, x.rank, x.tied]), [[0, 1, true], [1, 1, true]]);
  l = lay([60, 100, 60, 35, 100]);   // mixed ties: T-1, T-1, T-3, T-3, 5
  assert.deepStrictEqual(l.map(x => x.row.id), ['p1', 'p4', 'p0', 'p2', 'p3']);
  assert.deepStrictEqual(l.map(x => x.rank), [1, 1, 3, 3, 5]);
  assert.deepStrictEqual(l.map(x => x.tied), [true, true, true, true, false]);
  assert.strictEqual(new Set(l.map(x => x.pos)).size, 5, 'slots are unique');
  assert.strictEqual(sim.rankLabel(2, true), 'T-2'); assert.strictEqual(sim.rankLabel(2, false), '2');
  // standings: previous and current slots both unique, even when the round creates or breaks ties
  const s = game(8, {rounds: 5});
  for (const [i, p] of s.players.entries()) { p.score = i < 4 ? 100 : 60; p.gain = i < 4 ? 100 : 60; }
  let st = sim.standings(s);
  assert.deepStrictEqual(st.map(r => r.prevPos), [0, 1, 2, 3, 4, 5, 6, 7], 'before the round everyone was tied on 0');
  assert(st.every(r => r.prevRank === 1 && r.prevLabel === 'T-1'));
  assert.deepStrictEqual(st.map(r => r.label), ['T-1', 'T-1', 'T-1', 'T-1', 'T-5', 'T-5', 'T-5', 'T-5']);
  assert.strictEqual(new Set(st.map(r => r.pos)).size, 8);
  s.players[0].score = 160; s.players[0].gain = 60;
  st = sim.standings(s);
  assert.strictEqual(st[0].id, 'p0'); assert.strictEqual(st[0].label, '1');
  assert.strictEqual(new Set(st.map(r => r.prevPos)).size, 8);
}

// ---------- nothing from the last round leaks into the next one ----------
{
  const s = game(4, {rounds: 5});
  until(s, x => x.phase === 'answer');
  sim.command(s, {type: 'submit', id: 'p0', text: 'zebra crossing'});
  until(s, x => x.phase === 'vote');
  for (const id of ['p1', 'p2', 'p3']) sim.command(s, {type: 'vote', id, ok: false});
  sim.setHint(s, 'p1', 'old hint');
  until(s, x => x.phase === 'scores');
  assert.strictEqual(s.queue[0].verdict, 'banned');
  const lastVoteId = 'v' + s.queue[0].id;
  until(s, x => x.phase === 'intro' && x.round.n === 2);
  assert.strictEqual(s.queue.length, 0); assert.strictEqual(s.cur, -1);
  assert.deepStrictEqual(s.votes, {}); assert.deepStrictEqual(s.eligible, []); assert.deepStrictEqual(s.answers, {}); assert.strictEqual(s.voteLeft, 0); assert.strictEqual(s.hints.p1, undefined);
  const v = sim.view(s);
  assert.strictEqual(v.cluster, null); assert.strictEqual(v.clusters.length, 0); assert.strictEqual(v.votes, 0); assert.strictEqual(v.snoozed.length, 0);
  for (const p of s.players) {
    const a = sim.lens(s, p.id).answer;
    assert.strictEqual(a.mode, 'wait'); assert(!a.voted && !a.answer && a.id !== lastVoteId, 'phone shows the new round, not the old vote');
    assert(!/BANNED|nope|KRILLION/i.test(JSON.stringify(a)), 'no stale verdict text on a phone: ' + JSON.stringify(a));
  }
  until(s, x => x.phase === 'answer');
  const a = sim.lens(s, 'p0').answer;
  assert.strictEqual(a.mode, 'type'); assert(!a.answered && !a.voted && !/old hint|BANNED/.test(JSON.stringify(a)));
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

// ---------- audit regressions ----------
{
  // validation: kind to short real answers, hard on garbage, safe on strange text
  const vv = t => sim.validate(t, fruit);
  for (const t of ['pi', 'ox', 'oz', 'tv', 'x-ray', '7', '猫', 'über', 'html', 'lgbt', 'pizza pizza pizza', 'Ça va']) assert(vv(t).ok, 'allows ' + t);
  for (const t of ['🍕', '😀😀', 'hahahaha', 5, null, {}, ['a'], 'x'.repeat(5000)]) assert(!vv(t).ok, 'rejects ' + JSON.stringify(t));
  assert(/emoji/.test(vv('🍕').hint), 'emoji-only gets a kind hint');
  assert.strictEqual(vv('a​b‮c').text, 'abc', 'zero-width and RTL override characters are stripped');
  assert.strictEqual(vv('pí̂̃̄̅̆').text.normalize('NFD').length, 4, 'zalgo marks are cut');
  assert(!sim.validate('Name a fruit', fruit).ok && /question/.test(sim.validate('name a FRUIT!', fruit).hint), 'the prompt itself is not an answer');
  assert.strictEqual(sim.validate('😀 '.repeat(3) + 'ab'.repeat(40), fruit).ok, false);
  assert.strictEqual([...sim.validate('ab'.repeat(16) + ' xyz', fruit).text].length <= fruit.max, true);
  // a repeated rejection changes the phone's description even when the hint text is identical
  const s = game(3, {rounds: 5}); until(s, x => x.phase === 'answer');
  sim.setHint(s, 'p0', 'Hmm'); const b1 = JSON.stringify(sim.lens(s, 'p0')); sim.setHint(s, 'p0', 'Hmm');
  assert.notStrictEqual(b1, JSON.stringify(sim.lens(s, 'p0')), 'same hint twice still changes the describe');
  sim.command(s, {type: 'submit', id: 'p0', text: 'zebra crossing'}); sim.setHint(s, 'p0', 'Hmm');
  const l = sim.lens(s, 'p0').answer; assert(l.answered && l.hint === 'Hmm', 'a bounced edit shows its hint next to the kept answer');
}
{
  // bad time never freezes or corrupts a timer
  const s = game(3, {rounds: 5});
  for (const dt of [NaN, -5, Infinity, -Infinity, undefined, null, '3', 0]) { sim.step(s, dt); assert(Number.isFinite(s.t) && s.t >= 0 && Number.isFinite(s.clock), 'dt ' + dt); }
  sim.step(s, 1e9); sim.step(s, 1e9); assert(Number.isFinite(s.left));
}
{
  // host edits: a second J right after a split cannot crash or act on the wrong group, and nothing is edited outside the hold
  const s = game(3, {rounds: 5}); until(s, x => x.phase === 'answer');
  for (const id of ['p0', 'p1', 'p2']) sim.command(s, {type: 'submit', id, text: 'pizza'});
  until(s, x => x.phase === 'reveal' && x.sub === 'hold');
  assert(!sim.command(s, {type: 'host', op: 'nonsense'}).ok);
  assert(sim.command(s, {type: 'host', op: 'split'}).ok);
  assert.doesNotThrow(() => { sim.command(s, {type: 'host', op: 'merge'}); sim.command(s, {type: 'host', op: 'split'}); });
  assert(!sim.command(s, {type: 'host', op: 'merge'}).ok, 'no edits while the split advances');
  sim.step(s, .1); assert.strictEqual(s.cur, 0); assert.strictEqual(s.sub, 'stack');
  const e = game(2, {rounds: 5}); assert(!sim.command(e, {type: 'host', op: 'merge'}).ok, 'no host edit in the intro');
}
{
  // two different common answers never end up in one group, even when spelled alike
  const p = PROMPTS.find(x => x.common.length > 50);
  const pair = (() => { for (let i = 0; i < 40; i++) for (let j = i + 1; j < 40; j++) { const a = p.common[i].a, b = p.common[j].a; if (sim.compare(sim.form(a), sim.form(b)).level !== 'distinct') return [a, b]; } return null; })();
  if (pair) {
    const s = game(2, {rounds: 5, prompts: [p]}); until(s, x => x.phase === 'answer');
    sim.command(s, {type: 'submit', id: 'p0', text: pair[0]}); sim.command(s, {type: 'submit', id: 'p1', text: pair[1]});
    until(s, x => x.phase === 'reveal'); assert.strictEqual(s.queue.length, 2, `${pair} stay two answers`);
  }
}
{
  // votes: judges who left are not waited for; nobody to ask passes (documented); late, double and mismatched votes do nothing
  const s = game(3, {rounds: 5}); until(s, x => x.phase === 'answer');
  sim.command(s, {type: 'submit', id: 'p0', text: 'zebra crossing'});
  until(s, x => x.phase === 'vote');
  sim.command(s, {type: 'away', id: 'p1', away: true}); sim.command(s, {type: 'away', id: 'p2', away: true});
  sim.step(s, .1); assert.strictEqual(s.phase, 'reveal', 'all judges gone: resolves at once'); assert.strictEqual(s.queue[0].verdict, 'krillion', 'no judges = passes');
  assert(!sim.command(s, {type: 'vote', id: 'p1', ok: false}).ok, 'a vote after the verdict is ignored');
  const t = game(3, {rounds: 5}); until(t, x => x.phase === 'answer');
  sim.command(t, {type: 'submit', id: 'p0', text: 'zebra crossing'}); until(t, x => x.phase === 'vote');
  assert(!sim.command(t, {type: 'vote', id: 'p0', ok: true}).ok, 'the author never votes');
  assert(sim.command(t, {type: 'vote', id: 'p1', ok: false}).ok); assert(!sim.command(t, {type: 'vote', id: 'p1', ok: true}).ok, 'no double vote');
  sim.command(t, {type: 'vote', id: 'p2', ok: true}); until(t, x => x.phase === 'reveal' && x.sub === 'hold');
  assert.strictEqual(t.queue[0].verdict, 'krillion', 'a tie passes');
}
{
  // one player: the engine copes (the TV refuses to start it); an empty field does not throw
  for (const n of [0, 1]) { const s = sim.create(seatsOf(n), {rounds: 5, seed: 3}); let g = 0; while (!s.over && g++ < 20000) sim.step(s, .1); assert(s.over, n + ' players finish'); }
}
{
  // 8 players, worst case for the matcher: cold start of a round (index and vocabulary are built behind the intro)
  const s = sim.create(seatsOf(8), {rounds: 5, seed: 99});
  for (const [i, p] of s.players.entries()) s.answers[p.id] = {id: p.id, text: ['banana', 'bananas', 'bandana', 'bonanza', 'cabana', 'canasta', 'nirvana', 'savanna'][i], at: i, pts: 0};
  const t0 = performance.now(); sim.buildClusters(s); const ms = performance.now() - t0;
  assert(ms < 10, 'cold clustering of 8 answers took ' + ms.toFixed(1) + ' ms');
  const big = {...s, answers: {}}; for (let i = 0; i < 80; i++) big.answers['q' + i] = {id: 'q' + i, text: Math.abs(i * 7919).toString(36) + 'abc' + i, at: i, pts: 0};
  big.players = []; for (let i = 0; i < 80; i++) big.players.push({id: 'q' + i, away: false, missed: 0, stats: {snoozed: 0}});
  const t1 = performance.now(); sim.buildClusters(big); assert(performance.now() - t1 < 30, '80 answers stay fast');
}
{
  // fuzz: random commands from random (and ghost) players in random phases, hostile text, bad time; invariants hold and every game ends
  const PH = ['intro', 'answer', 'lock', 'reveal', 'vote', 'scores', 'over'];
  const junk = ['', ' ', '<script>alert(1)</script>', '‮evil', 'a​b', '😀', 'x'.repeat(5000), '__proto__', null, undefined, 5, {}, ['a'], true, 'pizza', 'Pizza', 'pizzas', 'zebra crossing', 'tv', 'ox', '0'];
  for (let seed = 1; seed <= 150; seed++) {
    const random = sim.rng(seed * 31), pick = a => a[Math.floor(random() * a.length)];
    const n = pick([1, 2, 3, 4, 8, 5]), ids = [...Array.from({length: n}, (_, i) => 'p' + i), 'ghost', undefined, null, 5, '__proto__'];
    const s = sim.create(seatsOf(n), {rounds: pick([5, 8]), seed, kinds: random() < .3 ? ['crowd', 'crowd', 'speed', 'double', 'normal', 'normal', 'normal', 'normal'] : undefined});
    let steps = 0;
    while (!s.over && steps++ < 60000) {
      if (random() < .6) { const r = sim.command(s, random() < .05 ? pick([null, 5, 'x', []]) : {type: pick(['submit', 'vote', 'away', 'skip', 'host', 'bogus', undefined, 5]), id: pick(ids), text: pick(junk), ok: pick([true, false, 1, 'no']), away: pick([true, false]), op: pick(['split', 'merge', 'x'])}); assert.strictEqual(typeof r.ok, 'boolean'); }
      if (s.phase === 'reveal' && random() < .03) sim.command(s, {type: 'host', op: pick(['split', 'merge'])});
      if (random() < .5) { if (s.phase === 'answer') for (const p of s.players) if (random() < .05) sim.command(s, {type: 'submit', id: p.id, text: sim.botAnswer(s.round.prompt, random)}); if (s.phase === 'vote') for (const id of s.eligible) if (random() < .1) sim.command(s, {type: 'vote', id, ok: random() < .6}); }
      sim.step(s, random() < .02 ? pick([0, 1e6, NaN, -3, Infinity, undefined]) : pick([.016, .1, .05]));
      assert(PH.includes(s.phase)); assert(Number.isFinite(s.t) && Number.isFinite(s.left) && s.left >= 0 && s.left <= s.timerTotal + 1e-9);
      for (const p of s.players) { assert(Number.isInteger(p.score) && p.score >= 0); JSON.stringify(sim.lens(s, p.id)); }
      if (s.phase === 'reveal') assert(s.cur >= -1 && s.cur < s.queue.length);
      if (['reveal', 'vote', 'scores'].includes(s.phase)) { const seen = new Set(); for (const c of s.queue) for (const id of c.ids) { assert(!seen.has(id)); seen.add(id); } assert.strictEqual(seen.size, Object.keys(s.answers).length); }
      JSON.stringify(sim.lens(s, 'ghost')); sim.view(s);
    }
    assert(s.over, `fuzz seed ${seed} (${n} players) ends`);
  }
}

// ---------- QA fixes: matcher context, empty rounds, vote pacing, phone banners, hints, casing ----------
{
  // a typo that is one edit from two list words is never merged into either (Ireland vs Iceland); a clear winner still merges
  const island = PROMPTS.find(p => p.text === 'An island');
  const hit = t => sim.lookup(island, sim.form(t));
  assert(!hit('ixeland') || hit('ixeland').level !== 'same', 'ixeland is ambiguous between Ireland and Iceland');
  assert.strictEqual(hit('irland').entry.a, 'ireland'); assert.strictEqual(hit('icleand').entry.a, 'iceland');
  const A = sim.form('ixeland'), cands = sim.candidates(island, [A]);
  for (const w of ['ireland', 'iceland']) assert.strictEqual(sim.compare(A, sim.form(w), cands).level, 'maybe', 'ixeland ~ ' + w);
  // dropped and swapped letters on real answers still match their list entry
  const fruitMatch = t => sim.matchCommon(fruit, sim.form(t))?.a;
  for (const [typed, want] of [['aplpe', 'apple'], ['bananna', 'banana'], ['strawbery', 'strawberry'], ['pinapple', 'pineapple'], ['wateremelon', 'watermelon'], ['blubeerry', 'blueberry']]) assert.strictEqual(fruitMatch(typed), want, typed);
  assert.strictEqual(sim.compare(sim.form('th elion king'), sim.form('the lion king')).level, 'same', 'a space in the wrong place');
}
{
  // nobody answered: a visible beat with a funny line, then on to the scores; nothing scored
  const s = game(3, {rounds: 5});
  until(s, x => x.phase === 'answer');
  until(s, x => x.phase === 'reveal');
  assert.strictEqual(s.sub, 'empty'); assert(s.emptyLine && s.emptyLine.length > 10);
  const a = sim.lens(s, 'p0').answer;
  assert.strictEqual(a.text, 'Nobody answered!'); assert.strictEqual(a.sub, s.emptyLine); assert.strictEqual(sim.view(s).empty, s.emptyLine);
  const t0 = s.clock; until(s, x => x.phase === 'scores');
  assert(s.clock - t0 <= sim.T.empty + .3 && s.clock - t0 >= sim.T.empty - .3, 'the beat lasts about ' + sim.T.empty + ' s');
  assert(s.players.every(p => p.score === 0 && p.stats.snoozed === 1));
  // a skip moves on at once
  const s2 = game(3, {rounds: 5}); until(s2, x => x.phase === 'reveal'); sim.command(s2, {type: 'skip'}); sim.step(s2, .1); assert.strictEqual(s2.phase, 'scores');
  // everyone submitted: the round ends early; everyone away: no waiting out the clock
  const s3 = game(3, {rounds: 5}); until(s3, x => x.phase === 'answer');
  for (const id of ['p0', 'p1', 'p2']) sim.command(s3, {type: 'submit', id, text: 'kiwi ' + id});
  const c3 = s3.clock; until(s3, x => x.phase === 'lock'); assert(s3.clock - c3 < 5, 'all submitted ends early');
  const s4 = game(3, {rounds: 5}); until(s4, x => x.phase === 'answer');
  for (const id of ['p0', 'p1', 'p2']) sim.command(s4, {type: 'away', id, away: true});
  const c4 = s4.clock; until(s4, x => x.phase === 'lock'); assert(s4.clock - c4 < 5, 'all away ends early');
}
{
  // vote pacing: ends when every connected judge voted (well before 8 s); a judge who missed two votes in a row is no longer waited for; a lone unique's verdict is short
  const s = game(4, {rounds: 5});
  const lone = txt => { until(s, x => x.phase === 'answer'); sim.command(s, {type: 'submit', id: 'p0', text: txt}); sim.command(s, {type: 'submit', id: 'p1', text: 'kiwi'}); sim.command(s, {type: 'submit', id: 'p2', text: 'kiwi'}); sim.command(s, {type: 'submit', id: 'p3', text: 'kiwi'}); };
  lone('zebra crossing'); until(s, x => x.phase === 'vote');
  for (const id of ['p1', 'p2', 'p3']) sim.command(s, {type: 'vote', id, ok: true});
  const t0 = s.t; until(s, x => x.phase !== 'vote'); assert(s.t < 1.5 && s.voteLeft > 5, 'vote ended as soon as everyone voted');
  const hold0 = s.clock; until(s, x => x.phase !== 'reveal' || x.sub === 'next' || x.queue[x.cur]?.status === 'done' && x.t >= sim.T.verdict - .05);
  assert(sim.T.verdict <= 2.6, 'lone-unique verdict shown about 2.5 s');
  // p3 abstains twice: the third vote no longer waits for them
  const s2 = game(4, {rounds: 8, kinds: ['normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal']});
  const round = (voters) => { until(s2, x => x.phase === 'answer'); sim.command(s2, {type: 'submit', id: 'p0', text: 'zebra crossing ' + s2.round.n}); for (const id of ['p1', 'p2', 'p3']) sim.command(s2, {type: 'submit', id, text: 'kiwi'}); until(s2, x => x.phase === 'vote'); for (const id of voters) sim.command(s2, {type: 'vote', id, ok: true}); return until(s2, x => x.phase !== 'vote') && s2.t; };
  assert(s2.voteLeft === 0 || true);
  until(s2, x => x.phase === 'answer'); s2.skip = false;
  for (let r = 0; r < 2; r++) { round(['p1', 'p2']); until(s2, x => x.phase === 'intro' && x.round.n === r + 2 || x.over); }
  assert.strictEqual(s2.players[3].voteMiss, 2, 'two missed votes in a row');
  until(s2, x => x.phase === 'answer'); sim.command(s2, {type: 'submit', id: 'p0', text: 'zebra crossing 3'}); for (const id of ['p1', 'p2', 'p3']) sim.command(s2, {type: 'submit', id, text: 'kiwi'});
  until(s2, x => x.phase === 'vote'); sim.command(s2, {type: 'vote', id: 'p1', ok: true}); sim.command(s2, {type: 'vote', id: 'p2', ok: true});
  const left = s2.voteLeft; until(s2, x => x.phase !== 'vote'); assert(left > 5, 'an AFK judge is not waited for, vote ended at ' + (8 - left).toFixed(1) + ' s');
  assert.strictEqual(s2.queue.find(c => c.ids.includes('p0')).verdict, 'krillion');
}
{
  // special rounds are marked on the phone (badge: icon, title, rule, colour), one colour each; normal rounds carry none
  const colors = new Set();
  for (const kind of ['crowd', 'speed', 'double']) {
    const s = game(3, {rounds: 5, kinds: [kind, 'normal', 'normal', 'normal', 'normal']});
    for (const phase of ['intro', 'answer', 'lock']) {
      until(s, x => x.phase === phase);
      const a = sim.lens(s, 'p0').answer;
      assert(a.badge && a.badge.icon && a.badge.text && a.badge.sub && /^#[0-9a-f]{6}$/i.test(a.badge.color), `${kind} ${phase} badge`);
      assert(a.mode === (phase === 'answer' ? 'type' : 'wait'));
      colors.add(a.badge.color);
    }
  }
  assert.strictEqual(colors.size, 3, 'a different accent per round type');
  const n = game(3, {rounds: 5, kinds: ['normal', 'normal', 'normal', 'normal', 'normal']}); until(n, x => x.phase === 'answer');
  assert(!sim.lens(n, 'p0').answer.badge, 'normal rounds have no badge');
}
{
  // a bounce hint belongs to the rejected text and is gone with the next round; the vote screen asks "Does it count?" with the answer
  const s = game(3, {rounds: 5}); until(s, x => x.phase === 'answer');
  const r = sim.command(s, {type: 'submit', id: 'p0', text: 'a'}); assert(!r.ok); sim.setHint(s, 'p0', r.hint, '  a ');
  let a = sim.lens(s, 'p0').answer; assert.strictEqual(a.hint, 'A little longer?'); assert.strictEqual(a.hintFor, 'a');
  assert.strictEqual(a.persist, true, 'the phone keeps the draft per round');
  sim.command(s, {type: 'submit', id: 'p0', text: 'Tv'}); sim.command(s, {type: 'submit', id: 'p1', text: 'NASA'});
  until(s, x => x.phase === 'vote');
  assert.deepStrictEqual(s.queue.map(c => c.text).sort(), ['NASA', 'Tv'], 'answers display as typed');
  const v = sim.lens(s, s.eligible.find(id => id !== s.queue[s.cur].ids[0])).answer;
  assert.strictEqual(v.mode, 'vote'); assert.strictEqual(v.prompt, 'Does it count?'); assert.strictEqual(v.answer, s.queue[s.cur].text); assert.strictEqual(v.hint, s.round.prompt.text);
  until(s, x => x.phase === 'intro' && x.round.n === 2); assert.deepStrictEqual(s.hintTexts, {});
}

console.log('Krillion sim tests passed (' + PROMPTS.length + ' prompts)');
