'use strict';
// Labeled evaluation of the answer matcher. Usage: node tests/eval-matcher.js [--verbose]
// Cases are (question, guess, expected answer label or null = must NOT match).
//  - generated: from the real board data (labels, aliases, plurals, filler, typos, wrong-question answers), seeded and deterministic
//  - hand: hand-written hard cases (typos, phonetic, order, fillers, near-miss words, hypernyms, negations, lists)
// Precision = accepted guesses that were right / all accepted guesses. Recall = expected hits that were accepted.
// An ambiguous result counts as "not accepted" (a miss).
const sim = require('../sim.js');
const cards = require('../cards.js');
const matcher = require('../match.js');

const Q = cards.QUESTIONS;
const byText = frag => { const q = Q.find(x => x.text.toLowerCase().includes(frag.toLowerCase())); if (!q) throw new Error('no question: ' + frag); return q; };
const rng = (seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(20260101);
const pick = list => list[Math.floor(rng() * list.length)];

// ---------- generated ----------
const NEIGHBOR = {a: 's', e: 'r', i: 'o', o: 'p', u: 'y', s: 'd', t: 'r', n: 'm', m: 'n', l: 'k', r: 't', d: 's', c: 'v', p: 'o', b: 'v', g: 'f', h: 'j', k: 'l'};
function typo(word) {
  const i = 1 + Math.floor(rng() * (word.length - 2)), kind = Math.floor(rng() * 4);
  if (kind === 0) return word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2);             // transposition
  if (kind === 1) return word.slice(0, i) + word[i] + word.slice(i);                               // doubled letter
  if (kind === 2) return word.slice(0, i) + word.slice(i + 1);                                     // missing letter
  return word.slice(0, i) + (NEIGHBOR[word[i]] || word[i]) + word.slice(i + 1);                    // keyboard neighbour
}
const plural = w => /(s|x|z|ch|sh)$/.test(w) ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
const unplural = w => /ies$/.test(w) ? w.slice(0, -3) + 'y' : /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w;
function generated() {
  const cases = [];
  const add = (kind, q, guess, expect) => cases.push({kind, q, guess, expect});
  const labelsOf = q => new Set(q.answers.flatMap(a => [a.text, ...a.aliases]).map(matcher.ident));
  const tokensOf = q => new Set(q.answers.flatMap(a => [a.text, ...a.aliases]).flatMap(t => matcher.prep(t).toks));
  for (const q of Q) {
    for (const a of q.answers) {
      add('label', q, a.text, a.text);
      add('label-noise', q, pick(['THE ', 'i think ', 'maybe ', 'uh ', 'a ', 'my ']) + a.text.toUpperCase() + pick(['!!', '?', ' ', '...', ' please', ' lol']), a.text);
      for (const al of a.aliases.slice(0, 2)) add('alias', q, al, a.text);
      const words = a.text.split(' ');
      if (words.length === 1 && a.text.length >= 4) add('inflect', q, /s$/i.test(a.text) ? unplural(a.text) : plural(a.text), a.text);
      const longest = [...words].sort((x, y) => y.length - x.length)[0];
      if (longest.length >= 7 && /^[a-z]+$/i.test(longest)) add('typo', q, a.text.replace(longest, typo(longest.toLowerCase())), a.text);
      // a last letter dropped, or one wrong key (position 3) in a word of 5+ letters
      if (/^[a-z ]+$/i.test(a.text) && words[words.length - 1].length >= 5) add('lastdrop', q, a.text.toLowerCase().slice(0, -1), a.text);
      if (/^[a-z]+$/i.test(longest) && longest.length >= 5) { const l = longest.toLowerCase(); add('wrongkey', q, a.text.toLowerCase().replace(l, l.slice(0, 2) + (l[2] === 'a' ? 's' : 'a') + l.slice(3)), a.text); }
      if (words.length > 1 && words.length <= 3) add('reorder', q, [...words].reverse().join(' '), a.text);
    }
    // wrong-question answers: words that appear nowhere in this question must not match
    const own = labelsOf(q), tok = tokensOf(q);
    for (let k = 0; k < 2; k++) {
      const other = pick(Q), a = pick(other.answers);
      const t = matcher.prep(a.text);
      if (other === q || own.has(t.id) || t.toks.some(x => tok.has(x))) continue;
      add('wrong-question', q, a.text, null);
    }
  }
  return cases;
}

// ---------- hand-written ----------
// [question fragment, guess, expected label or null]
const HAND = [
  // typos, transpositions, doubled and missing letters
  ['pizza topping', 'pepperonni', 'Pepperoni'], ['pizza topping', 'peperoni', 'Pepperoni'], ['pizza topping', 'pepporoni', 'Pepperoni'], ['pizza topping', 'pepproni', 'Pepperoni'],
  ['pizza topping', 'mushrom', 'Mushrooms'], ['pizza topping', 'mushrooom', 'Mushrooms'], ['pizza topping', 'pinapple', 'Pineapple'], ['pizza topping', 'pineaple', 'Pineapple'], ['pizza topping', 'sausge', 'Sausage'], ['pizza topping', 'sasuage', 'Sausage'],
  ['pizza topping', 'chese', 'Cheese'], ['pizza topping', 'chesse', 'Cheese'], ['pizza topping', 'olivs', 'Olives'], ['pizza topping', 'onoin', 'Onions'], ['pizza topping', 'onios', 'Onions'],
  ['flavor of ice cream', 'chocalate', 'Chocolate'], ['flavor of ice cream', 'choclate', 'Chocolate'], ['flavor of ice cream', 'vanila', 'Vanilla'], ['flavor of ice cream', 'strawbery', 'Strawberry'], ['flavor of ice cream', 'strawberrry', 'Strawberry'],
  ['flavor of ice cream', 'cookies n cream', 'Cookies and cream'], ['flavor of ice cream', 'cookies and creme', 'Cookies and cream'], ['flavor of ice cream', 'mint choc chip', 'Mint chocolate chip'],
  ['vegetable kids', 'brocoli', 'Broccoli'], ['vegetable kids', 'brocolli', 'Broccoli'], ['vegetable kids', 'broccolli', 'Broccoli'], ['vegetable kids', 'brussel sprouts', 'Brussels sprouts'], ['vegetable kids', 'brussels sprout', 'Brussels sprouts'], ['vegetable kids', 'spinich', 'Spinach'],
  ['day of the week', 'wensday', 'Wednesday'], ['day of the week', 'wednsday', 'Wednesday'], ['day of the week', 'wendsday', 'Wednesday'], ['day of the week', 'thurday', 'Thursday'], ['day of the week', 'saterday', 'Saturday'], ['day of the week', 'fryday', 'Friday'], ['day of the week', 'tuesady', 'Tuesday'],
  ['Name a dinosaur', 'tyranosaurus rex', 'T-Rex'], ['Name a dinosaur', 'trex', 'T-Rex'], ['Name a dinosaur', 'tricerotops', 'Triceratops'], ['Name a dinosaur', 'velociraptors', 'Velociraptor'], ['Name a dinosaur', 'stegasaurus', 'Stegosaurus'],
  ['city in the United States', 'new yourk', 'New York'], ['city in the United States', 'chicargo', 'Chicago'], ['city in the United States', 'los angelos', 'Los Angeles'], ['city in the United States', 'vegas', 'Las Vegas'],
  ['continent', 'asia', 'Asia'], ['continent', 'austrailia', 'Australia'], ['continent', 'antartica', 'Antarctica'], ['continent', 'europ', 'Europe'], ['continent', 'afrika', 'Africa'],
  ['Name a flower', 'sunflour', 'Sunflower'], ['Name a flower', 'tulips', 'Tulip'], ['Name a flower', 'daisys', 'Daisy'], ['Name a flower', 'daffodill', 'Daffodil'],
  ['Name a superhero', 'spiderman', 'Spider-Man'], ['Name a superhero', 'spider man', 'Spider-Man'], ['Name a superhero', 'super man', 'Superman'], ['Name a superhero', 'batmann', 'Batman'], ['Name a superhero', 'captian america', 'Captain America'], ['Name a superhero', 'wonderwomen', 'Wonder Woman'],
  // regressions from the end-to-end QA: short plurals, diminutives, a misplaced space, a close typo must beat the head-of-phrase reading
  ['something that has a screen', 'TVs', 'TV'], ['something that has a screen', "tv's", 'TV'], ['Name a pet people keep', 'doggy', 'Dog'], ['Name a pet people keep', 'kitty', 'Cat'], ['something people steal from the office', 'staple', 'Stapler'],
  ['annoys the people you live with', 'leave clotheso n the floor', 'Leave clothes on the floor'], ['annoys the people you live with', 'leaveclothes on the floor', 'Leave clothes on the floor'],
  ['continent', 'soath america', 'South America'], ['continent', 'south amerca', 'South America'], ['number people consider lucky', 'twnty-one', 'Twenty-one'], ['something people steal from the office', 'staples', 'Stapler'],
  ['something you do on a Friday night', 'goto a game', 'Go to a game'], ['pizza topping', 'onios', 'Onions'], ['pizza topping', 'onion', 'Onions'], ['pizza topping', 'mushrom', 'Mushrooms'],
  // phonetic misspellings
  ['Name a dinosaur', 'pterodactal', 'Pterodactyl'], ['Name a Disney princess', 'rapunsel', 'Rapunzel'], ['Name a Disney princess', 'cinderela', 'Cinderella'], ['Name a Disney princess', 'jasmin', 'Jasmine'],
  ['famous duo', 'bonie and clyde', 'Bonnie and Clyde'], ['Name a tropical fruit', 'papaya', 'Papaya'], ['Name a tropical fruit', 'cocunut', 'Coconut'],
  // plurals, irregulars, singular/plural flips
  ['fruit that grows on a tree', 'apples', 'Apple'], ['fruit that grows on a tree', 'cherrys', 'Cherry'], ['fruit that grows on a tree', 'peaches', 'Peach'], ['fruit that grows on a tree', 'lemons', 'Lemon'],
  ['animal that lives on a farm', 'cows', 'Cow'], ['animal that lives on a farm', 'sheeps', 'Sheep'], ['animal that lives on a farm', 'geese', null], ['animal that lives on a farm', 'chickens', 'Chicken'], ['animal that lives on a farm', 'horses', 'Horse'],
  ['famous cartoon mouse', 'mice', null], ['animal known for being sneaky', 'wolves', 'Wolf'], ['animal known for being sneaky', 'foxes', 'Fox'], ['animal known for being sneaky', 'rats', 'Rat'],
  ['something that comes in pairs', 'a pair of gloves', 'Gloves'], ['something that comes in pairs', 'glove', 'Gloves'], ['something that comes in pairs', 'die', 'Dice'],
  // spaced vs joined, hyphens, order
  ['flavor of ice cream', 'ice cream', null], ['dessert', 'icecream', 'Ice cream'], ['dessert', 'ice-cream', 'Ice cream'], ['dessert', 'Ice Cream!', 'Ice cream'], ['dessert', 'cream ice', 'Ice cream'],
  ['something you put on a hot dog', 'hot dog relish', 'Relish'], ['Name something you do before going to bed', 'teeth brush', 'Brush teeth'], ['Name something you do before going to bed', 'brushing my teeth', 'Brush teeth'], ['Name something you do before going to bed', 'brush teeth', 'Brush teeth'],
  ['kind of sandwich', 'peanutbutter and jelly', 'Peanut butter and jelly'], ['kind of sandwich', 'pb and j', 'Peanut butter and jelly'], ['kind of sandwich', 'jelly and peanut butter', 'Peanut butter and jelly'], ['kind of sandwich', 'b.l.t.', 'BLT'], ['kind of sandwich', 'bacon lettuce and tomato', 'BLT'],
  // fillers, articles, punctuation, emoji, case, unicode
  ['pizza topping', 'I think pepperoni', 'Pepperoni'], ['pizza topping', 'uh... cheese?', 'Cheese'], ['pizza topping', 'maybe olives', 'Olives'], ['pizza topping', 'some mushrooms', 'Mushrooms'], ['pizza topping', 'THE PEPPERONI!!!', 'Pepperoni'], ['pizza topping', '  pepperoni  ', 'Pepperoni'],
  ['pizza topping', 'pepperoni 🍕', 'Pepperoni'], ['pizza topping', 'pépperoni', 'Pepperoni'], ['pizza topping', 'PEPPERONI \u{1F600}\u{1F600}', 'Pepperoni'], ['pizza topping', 'cheeeeese', 'Cheese'], ['pizza topping', 'a lot of cheese', 'Cheese'], ['pizza topping', 'olives please', 'Olives'], ['pizza topping', 'probably sausage', 'Sausage'],
  ['dessert', 'I would say cake', 'Cake'], ['dessert', 'cake!!!', 'Cake'], ['dessert', 'my favorite is pie', 'Pie'],
  // contractions and spelled numbers
  ['Name something people say when they stub', 'oh no', 'Oh no'], ['Name something a boss says', "you're fired", "You're fired"], ['Name something a boss says', 'you are fired', "You're fired"], ['Name something a boss says', 'youre fired', "You're fired"], ['Name something a boss says', 'i fire you', null],
  ['number people consider lucky', 'seven', 'Seven'], ['number people consider lucky', '7', 'Seven'], ['number people consider lucky', 'thirteen', 'Thirteen'], ['number people consider lucky', 'number 7', 'Seven'], ['number people consider lucky', 'eleven', 'Eleven'], ['number people consider lucky', '8', 'Eight'],
  // abbreviations and synonyms (global)
  ['something that has a screen', 'television', 'TV'], ['something that has a screen', 'tv', 'TV'], ['something that has a screen', 'telly', 'TV'], ['something that has a screen', 'cellphone', 'Phone'], ['something that has a screen', 'cell phone', 'Phone'], ['something that has a screen', 'smartphone', 'Phone'],
  ['a reason to call your mom', 'mum', null], ['something you find in a kitchen', 'fridge', 'Refrigerator'], ['something you find in a kitchen', 'refrigerator', 'Refrigerator'],
  // token containment: allowed
  ['pizza topping', 'pepperoni slices', 'Pepperoni'], ['pizza topping', 'green olives', 'Olives'], ['pizza topping', 'extra cheese please', 'Cheese'], ['pizza topping', 'sliced mushrooms', 'Mushrooms'], ['Name a vegetable kids', 'steamed broccoli', 'Broccoli'],
  ['something you eat at the movies', 'buttery popcorn', 'Popcorn'], ['something you eat at the movies', 'popcorn bucket', 'Popcorn'], ['something you do at the beach', 'go swimming', 'Swim'], ['something you do at the beach', 'sand castle', 'Build a sandcastle'],
  // containment guards: must NOT match
  ['pizza topping', 'pizza', null], ['pizza topping', 'pie', null], ['pizza topping', 'peppermint', null], ['pizza topping', 'pepper spray', null], ['pizza topping', 'olive oil', null], ['pizza topping', 'cheese cake', null], ['pizza topping', 'onion rings', null], ['pizza topping', 'mushroom soup', null],
  ['Name a fruit that is yellow', 'apple pie', null], ['Name a fruit that is yellow', 'lemonade', null], ['Name a fruit that is yellow', 'banana bread', null], ['fruit that grows on a tree', 'apple juice', null], ['fruit that grows on a tree', 'orange juice', null],
  // near-miss words (different words, similar spelling)
  ['Name a fruit that is yellow', 'melon', null], ['Name a fruit that is yellow', 'lime', null], ['Name a fruit that is yellow', 'lemon', 'Lemon'], ['Name a fruit that is yellow', 'lemin', 'Lemon'], ['Name a fruit that is yellow', 'pear', 'Pear'], ['Name a fruit that is yellow', 'peas', null], ['Name a fruit that is yellow', 'peer', null], ['Name a fruit that is yellow', 'pea', null],
  ['Name a pet people keep', 'dig', null], ['Name a pet people keep', 'dot', null], ['Name a pet people keep', 'cot', null], ['Name a pet people keep', 'car', null], ['Name a pet people keep', 'cap', null], ['Name a pet people keep', 'bat', null], ['Name a pet people keep', 'fist', null], ['Name a pet people keep', 'rabbi', null],
  ['pizza topping', 'ham', null], ['pizza topping', 'jam', null], ['pizza topping', 'tuna', null], ['pizza topping', 'tune', null], ['pizza topping', 'sausages and cheese', null], ['pizza topping', 'bacon', null], ['pizza topping', 'anchovies', null],
  ['something you eat at the movies', 'popcorn chicken', null], ['something you eat at the movies', 'pop', 'Soda'], ['something you eat at the movies', 'pork', null], ['something you eat at the movies', 'poker', null],
  ['Name an animal with a long neck', 'giraffe', 'Giraffe'], ['Name an animal with a long neck', 'giraff', 'Giraffe'], ['Name an animal with a long neck', 'graffe', 'Giraffe'], ['Name an animal with a long neck', 'horse', null], ['Name an animal with a long neck', 'goat', null], ['Name an animal with a long neck', 'moose', null],
  ['Name an animal that lives on a farm', 'mouse', null], ['Name an animal that lives on a farm', 'moose', null], ['Name an animal that lives on a farm', 'pug', null], ['Name an animal that lives on a farm', 'pigeon', null], ['Name an animal that lives on a farm', 'goal', null], ['Name an animal that lives on a farm', 'coat', null],
  // hypernyms and loose concepts must not match unless listed
  ['Name a kind of car', 'vehicle', null], ['Name a kind of car', 'automobile', null], ['Name a kind of car', 'truck', null], ['Name a vehicle with two wheels', 'vehicle', null], ['Name a vehicle with two wheels', 'car', null], ['Name a vehicle with two wheels', 'tricycle', null],
  ['Name a dessert', 'sweet', null], ['Name a dessert', 'food', null], ['Name a dessert', 'dessert', null], ['Name a fruit that is red', 'fruit', null], ['Name a fruit that is red', 'berries', 'Raspberry'], ['Name a berry', 'fruit', null], ['Name a berry', 'berry', null],
  ['Name a type of bird', 'animal', null], ['Name a type of bird', 'bird', null], ['Name a flower', 'plant', null], ['Name a flower', 'flower', null], ['Name a kind of tree', 'plant', null], ['Name a kind of tree', 'wood', null],
  ['Name a sport played with a ball', 'sport', null], ['Name a sport played with a ball', 'ball', null], ['Name a sport played with a ball', 'swimming', null], ['Name a sport played with a ball', 'chess', null],
  // negations and lists
  ['pizza topping', 'not pepperoni', null], ['pizza topping', 'no cheese', null], ['pizza topping', 'never olives', null], ['pizza topping', 'without mushrooms', null], ['pizza topping', "i don't like onions", null],
  ['pizza topping', 'pepperoni or cheese', null], ['pizza topping', 'cheese, olives', null], ['pizza topping', 'sausage / onions', null], ['pizza topping', 'pepperoni and pepperoni', 'Pepperoni'],
  // garbage
  ['pizza topping', '', null], ['pizza topping', '???', null], ['pizza topping', 'x', null], ['pizza topping', 'aaaaaaaa', null], ['pizza topping', 'asdf', null], ['pizza topping', 'idk', null], ['pizza topping', "i don't know", null], ['pizza topping', 'pass', null],
  ['pizza topping', 'my cousin', null], ['pizza topping', 'the moon', null], ['pizza topping', 'banana', null], ['pizza topping', 'a spoon', null],
];

function evaluate(opts = {}) {
  const rows = [];
  for (const c of generated()) rows.push({set: 'generated', kind: c.kind, q: c.q, guess: c.guess, expect: c.expect});
  for (const [frag, guess, expect] of HAND) rows.push({set: 'hand', kind: 'hand', q: byText(frag), guess, expect});
  const stats = {};
  const bump = (key, field) => { (stats[key] ||= {tp: 0, fp: 0, fn: 0, tn: 0, wrong: 0})[field]++; };
  const bad = [];
  for (const r of rows) {
    const m = sim.match(r.q, r.guess);
    const got = m && !m.ambiguous ? r.q.answers.find(a => a.id === m.id).text : null;
    r.got = got; r.ambiguous = Boolean(m?.ambiguous);
    const field = r.expect ? (got === r.expect ? 'tp' : got ? 'wrong' : 'fn') : (got ? 'fp' : 'tn');
    for (const key of ['all', r.set, r.set + ':' + r.kind]) bump(key, field);
    if (field === 'wrong' || field === 'fp' || field === 'fn') bad.push({field, ...r});
  }
  for (const [key, s] of Object.entries(stats)) {
    const accepted = s.tp + s.fp + s.wrong, positives = s.tp + s.fn + s.wrong;
    s.precision = accepted ? s.tp / accepted : 1; s.recall = positives ? s.tp / positives : 1; s.n = s.tp + s.fp + s.fn + s.tn + s.wrong;
  }
  return {stats, bad, total: rows.length};
}

module.exports = {evaluate, HAND};
if (require.main === module) {
  const {stats, bad, total} = evaluate();
  const pct = x => (x * 100).toFixed(2) + '%';
  console.log(`${total} labeled cases`);
  for (const [key, s] of Object.entries(stats).sort((a, b) => a[0].localeCompare(b[0]))) console.log(`${key.padEnd(24)} n=${String(s.n).padStart(5)}  precision ${pct(s.precision)}  recall ${pct(s.recall)}  (tp ${s.tp}, wrong ${s.wrong}, fp ${s.fp}, fn ${s.fn}, tn ${s.tn})`);
  const verbose = process.argv.includes('--verbose');
  const show = verbose ? bad : bad.filter(b => b.field !== 'fn' || b.set === 'hand').slice(0, 40);
  for (const b of show) console.log(`${b.field.toUpperCase().padEnd(5)} [${b.set}:${b.kind}] ${b.q.text.slice(0, 38)} | "${b.guess}" expected ${b.expect} got ${b.got}${b.ambiguous ? ' (ambiguous)' : ''}`);
  const ok = stats.all.precision >= .98 && stats.hand.precision >= .98;
  console.log(ok ? 'PASS (precision >= 98%)' : 'FAIL (precision under 98%)');
  process.exitCode = ok ? 0 : 1;
}
