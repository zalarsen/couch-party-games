'use strict';
// Feud Night answer matcher: pure, deterministic, dependency-free. Typed guess -> board answer, fully automatic (no judge).
//
// Pipeline for one guess:
//   1. normalise (unicode, case, emoji/punctuation, contractions, spelled numbers, stopwords) and stem every word
//      (plurals with irregulars, -ing, -ed), then map spelling/abbreviation groups (tv=television, mom=mum, ...).
//   2. build variants of the guess without leading/trailing filler ("i think", "maybe", "uh", "please").
//   3. score every board key (answer text + aliases) against every variant:
//        1.00 same words, same order        0.97 same words reordered / spaced vs joined ("ice cream" = "icecream")
//        ~0.9 key words contained in a longer guess (only as the head of the phrase: "green olives" -> olives,
//             "pizza slice" -> pizza, but never "apple pie" -> apple, "olive oil" -> olives)
//        0.80-0.96 typos: weighted Damerau-Levenshtein (transposition, doubled/missing letter, keyboard-adjacent key)
//             with a length-scaled budget, or an equal/near-equal phonetic key ("pheonix", "wensday") for longer words
//   4. accept the best answer at >= 0.80 when it beats the runner-up by >= 0.06, otherwise it is AMBIGUOUS (a miss).
// Guards: words under 4 letters match only exactly (cat/car, ham/jam, dog/dig); a guess word that is itself a known
// word of the bank (lemon vs melon, tuna vs tune, pear vs peas) is never "corrected" into another answer; negations
// ("not pizza") and lists of different answers ("pizza or burger") are never accepted.
// Policy on categories: a hypernym or a looser concept (guess "vehicle" for board "Car", "dessert" for "Cake") does NOT
// match unless the data lists it as an alias. Synonyms are data (cards.js aliases); only spelling and abbreviation
// groups are global.
(() => {
  // ---------- normalising ----------
  const IRREG = {mice: 'mouse', geese: 'goose', feet: 'foot', teeth: 'tooth', men: 'man', women: 'woman', people: 'person', children: 'child',
    wolves: 'wolf', knives: 'knife', lives: 'life', leaves: 'leaf', shelves: 'shelf', loaves: 'loaf', halves: 'half', thieves: 'thief', wives: 'wife',
    scarves: 'scarf', calves: 'calf', elves: 'elf', selves: 'self', hooves: 'hoof', dwarves: 'dwarf', oxen: 'ox', lice: 'louse', cacti: 'cactus',
    fungi: 'fungus', radii: 'radius', dice: 'die', potatoes: 'potato', tomatoes: 'tomato', heroes: 'hero', echoes: 'echo', mangoes: 'mango', volcanoes: 'volcano',
    avocadoes: 'avocado', buffaloes: 'buffalo', mosquitoes: 'mosquito', dominoes: 'domino', tornadoes: 'tornado', zeroes: 'zero', noes: 'no', sheep: 'sheep',
    fish: 'fish', deer: 'deer', moose: 'moose', series: 'series', species: 'species', news: 'news', gas: 'gas', bus: 'bus', yes: 'yes', lens: 'lens', canvas: 'canvas'};
  // Spelling variants, abbreviations and slang for the same word. Applied after stemming, both to guess and key.
  const GROUPS = [
    ['tv', 'television', 'telly', 'tele'], ['pc', 'computer'], ['phone', 'telephone', 'cellphone', 'smartphone', 'mobilephone'],
    ['fridge', 'refrigerator'], ['pjs', 'pajamas', 'pyjamas', 'jammies'], ['mom', 'mum', 'mommy', 'mummy', 'mama', 'mother'],
    ['dad', 'daddy', 'papa', 'father'], ['grandma', 'grandmother', 'granny', 'nana', 'gran'], ['grandpa', 'grandfather', 'granddad', 'grandad', 'gramps'],
    ['bike', 'bicycle'], ['couch', 'sofa', 'settee'], ['doctor', 'dr', 'doc'], ['okay', 'ok'], ['gray', 'grey'], ['color', 'colour'], ['favorite', 'favourite'],
    ['flavor', 'flavour'], ['donut', 'doughnut'], ['theater', 'theatre', 'cinema'], ['tire', 'tyre'], ['jewelry', 'jewellery'], ['mustache', 'moustache'],
    ['yogurt', 'yoghurt', 'yoghourt'], ['ketchup', 'catsup'], ['aluminum', 'aluminium'], ['center', 'centre'], ['neighbor', 'neighbour'], ['humor', 'humour'],
    ['math', 'maths', 'mathematics'], ['pe', 'gym'], ['bf', 'boyfriend'], ['gf', 'girlfriend'], ['tshirt', 'tee'], ['sneaker', 'trainer'],
    ['photo', 'picture', 'pic', 'photograph'], ['info', 'information'], ['app', 'application'], ['ad', 'advert', 'advertisement', 'commercial'], ['lab', 'laboratory'],
    ['bro', 'brother'], ['sis', 'sister'], ['fam', 'family'], ['veggie', 'vegetable', 'veg'], ['burger', 'hamburger'], ['rv', 'camper'],
    ['xmas', 'christmas'], ['bday', 'birthday'], ['congrats', 'congratulation'], ['restroom', 'washroom'],
  ];
  const CONTRACT = [[/\bwon'?t\b/g, 'will not'], [/\bcan'?t\b/g, 'can not'], [/\bcannot\b/g, 'can not'], [/\bshan'?t\b/g, 'shall not'], [/n't\b/g, ' not'],
    [/\b(i|you|we|they|he|she|it|that|there|who|what)'?(re|ve|ll)\b/g, (m, a, b) => a + ' ' + ({re: 'are', ve: 'have', ll: 'will'})[b]],
    [/\bi'?m\b/g, 'i am'], [/\b(dont|doesnt|didnt|isnt|arent|wasnt|werent|havent|hasnt|hadnt|wouldnt|couldnt|shouldnt)\b/g, m => m.slice(0, -2) + ' not'],
    [/\b(youre|theyre|youve|ive|weve|theyve|thats|whats|lets)\b/g, m => ({youre: 'you are', theyre: 'they are', youve: 'you have', ive: 'i have', weve: 'we have', theyve: 'they have', thats: 'that is', whats: 'what is', lets: 'let us'})[m]],
    [/'d\b/g, ' would']];
  const NUM = {zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
    sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, million: 1000000};
  const STOP = new Set(['a', 'an', 'the', 'my', 'your', 'our', 'their', 'his', 'her', 'its', 'some', 'any', 'of', 'to', 'for', 'and', 'or', 'with', 'in', 'on', 'at', 'n', 'vs']);
  const NEGATORS = new Set(['no', 'not', 'never', 'without', 'none', 'nothing', 'non', 'nope', 'cannot', 'nobody', 'neither']);
  // 'and' 'or' 'with' 'in' 'on' 'at' only drop out of multi-word phrases; a guess made only of them is empty
  const LEAD = ['i think', 'i guess', 'i would say', 'i say', 'i believe', 'i suppose', 'maybe', 'perhaps', 'probably', 'possibly', 'uh', 'uhh', 'um', 'umm', 'er', 'erm', 'hmm', 'hmmm', 'hm', 'like',
    'well', 'so', 'oh', 'ah', 'ok', 'okay', 'hey', 'it', 'it is', 'that is', 'let us say', 'say', 'a lot of', 'lots of', 'tons of', 'lot of', 'loads of', 'many', 'much', 'more', 'most', 'all', 'just', 'really',
    'definitely', 'obviously', 'mostly', 'usually', 'they', 'people', 'someone', 'somebody', 'my favorite is', 'the answer is'];
  const TAIL = ['please', 'maybe', 'i guess', 'i think', 'lol', 'haha', 'hehe', 'right', 'or something', 'or whatever', 'or something like that', 'probably', 'thanks', 'thank you', 'too', 'also', 'ok', 'okay',
    'i suppose', 'perhaps', 'for sure', 'definitely', 'really', 'tho', 'though', 'ish', 'i say', 'is my answer', 'i think so', 'um', 'uh'];
  // words that may follow a key word without changing what it names ("pizza slice")
  const TAIL_OK = new Set(['slice', 'piece', 'part', 'bit', 'type', 'kind', 'style', 'thing', 'stuff', 'lover', 'time', 'one', 'ones', 'etc']);
  // (stemmed after stem() is defined, below)

  // QWERTY neighbours (same row +-1; adjacent rows when the keys overlap)
  const ADJ = {}, ROWS = [['qwertyuiop', 0], ['asdfghjkl', .25], ['zxcvbnm', .75]];
  ROWS.forEach(([row, off], r) => [...row].forEach((c, i) => {
    const set = ADJ[c] = new Set();
    ROWS.forEach(([row2, off2], r2) => { if (Math.abs(r2 - r) <= 1) [...row2].forEach((d, j) => { if (d !== c && (r2 === r ? Math.abs(j - i) === 1 : Math.abs(j + off2 - i - off) < 1)) set.add(d); }); });
  }));

  const PLURAL_US = new Set(['menus', 'emus', 'tofus', 'gnus', 'haikus', 'tutus', 'bayous', 'tatus']);
  const SING_IS = new Set(['this', 'tennis', 'analysis', 'crisis', 'basis', 'axis', 'iris', 'pelvis', 'oasis', 'emphasis', 'hypothesis', 'diagnosis', 'synopsis', 'chassis', 'paris', 'penis', 'christmas', 'lewis', 'chris', 'alexis', 'kris']);
  function base(w) {
    if (IRREG[w]) return IRREG[w];
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 3 && (/ss$/.test(w) || /us$/.test(w) && !PLURAL_US.has(w) || SING_IS.has(w))) return w;
    if (w.length > 4 && /(s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w)) return w.slice(0, -1);
    if (/^[^aeiou]{2}s$/.test(w)) return w.slice(0, -1);   // TVs, PCs, CDs
    return w;
  }
  const VOWEL = /[aeiouy]/;
  function stem(word) {
    let w = base(word);
    if (/\d/.test(w)) return w;
    if (w.length > 5 && /ing$/.test(w) && VOWEL.test(w.slice(0, -3))) w = w.slice(0, -3);
    else if (w.length > 5 && /ied$/.test(w)) w = w.slice(0, -3) + 'y';
    else if (w.length > 4 && /ed$/.test(w) && !/eed$/.test(w) && VOWEL.test(w.slice(0, -2))) w = w.slice(0, -2);
    if (w.length > 3 && /ie$/.test(w)) w = w.slice(0, -2) + 'y';
    else if (w.length > 3 && /e$/.test(w)) w = w.slice(0, -1);
    if (w.length > 3 && /([^aeiouylsfz])\1$/.test(w)) w = w.slice(0, -1);
    return w;
  }
  for (const w of [...TAIL_OK]) TAIL_OK.add(stem(w));
  const CANON = {};
  for (const g of GROUPS) { const head = stem(g[0]); for (const m of g) CANON[stem(m)] = CANON[stem(m)] || head; }
  const canon = w => CANON[w] || w;
  const stemCanon = w => canon(stem(w));

  // raw text -> lowercase word list (no stemming)
  function words(text) {
    let t = String(text ?? '').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase();
    t = t.replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ø/g, 'o').replace(/đ/g, 'd').replace(/ł/g, 'l');
    t = t.replace(/[’‘`´]/g, "'").replace(/&/g, ' and ').replace(/\+/g, ' and ');
    for (const [re, to] of CONTRACT) t = t.replace(re, to);
    t = t.replace(/'s\b/g, '').replace(/s'(?=\s|$)/g, 's').replace(/'/g, '');
    t = t.replace(/(?<=\p{L})\.(?=\p{L})/gu, '').replace(/(?<!\d)\.|\.(?!\d)/g, ' ');   // a.m. -> am, keep 3.5
    t = t.replace(/(\p{L})\1{2,}/gu, '$1$1');                                           // coooool -> cool
    t = t.replace(/[^\p{L}\p{N}.\s]/gu, ' ');
    return t.split(/\s+/).filter(Boolean);
  }
  const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  function numbers(list) {
    const out = [];
    for (let i = 0; i < list.length; i++) {
      let v = NUM[list[i]];
      // "twnty one": a typo'd tens word followed by a unit is still twenty-one
      if (v === undefined && list[i].length >= 5 && /^\d$|^(one|two|three|four|five|six|seven|eight|nine)$/.test(list[i + 1] ?? '')) { const t = TENS.find(x => x[0] === list[i][0] && plainDL(list[i], x) <= 1); if (t) v = NUM[t]; }
      if (v === undefined) { out.push(list[i]); continue; }
      let total = v;
      if (v >= 20 && v < 100 && NUM[list[i + 1]] >= 1 && NUM[list[i + 1]] <= 9) { total += NUM[list[i + 1]]; i++; }
      out.push(String(total));
    }
    return out;
  }
  function phraseStrip(list, phrases, fromStart) {
    // remove one known filler phrase from the start (or end) of list; returns the new list or null
    for (const p of phrases) {
      const parts = p.split(' ');
      if (list.length <= parts.length) continue;
      const seg = fromStart ? list.slice(0, parts.length) : list.slice(-parts.length);
      if (seg.join(' ') === p) return fromStart ? list.slice(parts.length) : list.slice(0, -parts.length);
    }
    return null;
  }
  // Prepared form of one text: stemmed canonical tokens, joined form, sorted identity.
  function prep(listOrText) {
    const list = Array.isArray(listOrText) ? listOrText : words(listOrText);
    const nums = numbers(list);
    let kept = nums.filter(w => !STOP.has(w));
    if (!kept.length) kept = nums;
    const toks = kept.map(stemCanon);
    const raw = kept, bas = kept.map(base);
    // connectors only matter inside phrases; "salt and pepper" == "pepper and salt" either way
    return {flat: list.join(''), toks, raw, bas, rawsq: kept.join(''), bsq: base(kept.join('')), sq: canon(stem(kept.join(''))), id: [...toks].sort().join(' '), neg: toks.some(t => NEGATORS.has(t))};
  }
  const norm = text => prep(text).toks.join(' ');
  const ident = text => prep(text).id;

  // ---------- phonetic key (compact Metaphone) ----------
  function phon(word) {
    let w = word.replace(/[^a-z]/g, '');
    if (!w) return '';
    w = w.replace(/^(kn|gn|pn)/, 'n').replace(/^wr/, 'r').replace(/^x/, 's').replace(/^wh/, 'w').replace(/^ae/, 'e').replace(/mb$/, 'm');
    const v = c => 'aeiou'.includes(c);
    let out = '';
    for (let i = 0; i < w.length; i++) {
      const c = w[i], p = w[i - 1], n = w[i + 1], n2 = w[i + 2];
      if (c === p && c !== 'c') continue;
      let code = '';
      switch (c) {
        case 'a': case 'e': case 'i': case 'o': case 'u': code = i === 0 ? 'a' : ''; break;
        case 'b': code = 'b'; break;
        case 'c': code = n === 'h' ? (i++, 'x') : n === 'k' ? '' : 'iey'.includes(n) ? (p === 's' ? '' : 's') : 'k'; break;
        case 'd': code = n === 'g' && 'iey'.includes(n2) ? (i++, 'j') : 't'; break;
        case 'g': code = n === 'h' && !v(n2 || 'a') ? (i++, '') : n === 'n' && !n2 ? '' : 'iey'.includes(n) ? 'j' : 'k'; break;
        case 'h': code = v(n || '') && !'cgpst'.includes(p || '') ? 'h' : ''; break;
        case 'k': code = p === 'c' ? '' : 'k'; break;
        case 'p': code = n === 'h' ? (i++, 'f') : 'p'; break;
        case 'q': code = 'k'; break;
        case 's': code = n === 'h' ? (i++, 'x') : (n === 'i' && (n2 === 'o' || n2 === 'a')) ? 'x' : 's'; break;
        case 't': code = n === 'h' ? (i++, '0') : (n === 'i' && (n2 === 'o' || n2 === 'a')) ? 'x' : n === 'c' && n2 === 'h' ? '' : 't'; break;
        case 'v': code = 'f'; break;
        case 'w': case 'y': code = v(n || '') ? c : ''; break;
        case 'x': code = 'ks'; break;
        case 'z': code = 's'; break;
        default: code = c;
      }
      if (code && out[out.length - 1] !== code) out += code;
    }
    return out;
  }

  // ---------- edit distance ----------
  const isVowel = c => 'aeiou'.includes(c);
  // Weighted Damerau-Levenshtein: cheap = typo-like edits (neighbour key, doubled or missing letter, swap), dear = a different letter.
  function wdl(a, b, cap, endc = 1) {
    if (Math.abs(a.length - b.length) > 2) return cap + 1;
    const d = Array.from({length: a.length + 1}, () => new Array(b.length + 1).fill(0));
    for (let i = 1; i <= a.length; i++) d[i][0] = d[i - 1][0] + (a[i - 1] === a[i - 2] ? .4 : .8);
    for (let j = 1; j <= b.length; j++) d[0][j] = d[0][j - 1] + (b[j - 1] === b[j - 2] ? .4 : .8);
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      const x = a[i - 1], y = b[j - 1];
      const sub = x === y ? 0 : ADJ[x]?.has(y) ? .5 : 1;
      // a letter missing/extra at the very end is more often a different word (rabbi/rabbit, pear/pearl)
      const del = a[i - 1] === a[i - 2] || a[i - 1] === a[i] ? .4 : i === a.length && j === b.length ? endc : .8;
      const ins = b[j - 1] === b[j - 2] || b[j - 1] === b[j] ? .4 : i === a.length && j === b.length ? endc : .8;
      d[i][j] = Math.min(d[i - 1][j] + del, d[i][j - 1] + ins, d[i - 1][j - 1] + sub);
      if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + .6);
    }
    return d[a.length][b.length];
  }
  function plainDL(a, b) {
    const d = Array.from({length: a.length + 1}, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  const budget = len => len < 4 ? 0 : len === 4 ? .8 : len <= 6 ? .9 : len <= 9 ? 1.5 : len <= 13 ? 2 : 2.5;

  // ---------- vocabulary guard ----------
  // Real words the bank knows (all answers and aliases) plus common confusables: a guess that IS one of them is a
  // different word, never a typo of a board answer.
  const COMMON = ('lemon melon tuna tune pear peas peak pearl bear beer deer dear near hear heat heal meat meal seal seat beat bean beans bark park cart card care core cure cute cub cup cap cop corn horn born barn burn turn tarn ' +
    'chess cheese chest chase chose horse house mouse moose mouth month north worth word work worm warm farm form from fork cork pork pond bond band hand sand land lend lamp lump pump dump jump bump ' +
    'coat goat boat boot book look hook cook cool pool tool wool fool food mood moon soon noon room roof hoof proof pizza piazza pasta pesto taco tuna salmon bacon baton beacon ' +
    'apple ample maple apply april angle ankle uncle oracle olive alive oliver onion union bunion grape grace grade grave shape shake share shave shade chair chain chalk chart cheer charm ' +
    'plane plate plant plain plan plum plus slum glue blue clue club clap clip chip chop shop ship shoe show shot shut sick silk sock soap soup soda sofa sore sort sort tart tent test text ' +
    'ghost host most post past pest best bust dust must rust gust just jest west vest nest rest wait weight eight height heart hurt shirt skirt shorts shots shoes socks sacks sticks stacks ' +
    'carpet carrot parrot parent patent pattern patter latter ladder letter lettuce butter batter better bitter bitten button mutton cotton kitten mitten written ' +
    'monkey donkey turkey turtle turkey tulip lilac lily daisy dairy diary dizzy fuzzy funny sunny bunny honey money mummy mommy tummy yummy ' +
    'water waiter wafer walker wanter winter wonder wander wonder under over ever never clever cleaner cleaver ' +
    'beach bench bunch brunch branch french trench wrench drench ' +
    'shower flower power tower lower slower mower blower grower glower ' +
    'ketchup catchup mustard custard mustang ' +
    'bread break bleed breed brand blend bland blond ' +
    'cream dream steam stream scream cheap cheat chat that than then thin thing think thank ' +
    'rabbi candy dandy handy sandy randy bandy brandy ' +
    'snack snake stake steak steam stem step stop shop chop crop drop prop plot slot slit slip skip ship whip ' +
    'lion loin line lime lice lace lake like lick lock luck duck deck dock dick pick pack back buck ' +
    'cat car cap can cab cut cot cow cry dog dig dug dot day dad did dim den die dye eat ear era egg eye fan fat fit fix fun gas gem get gum gun gym ham hat hit hot hug ice ink jam jar jet job joy key kid kit lab lap leg lid lip log lot mad man map mat men mix mom mud mug net nod now nut oak oil old one owl pad pan pat pen pet pig pin pit pot pun rag ran rat raw red rib rid rob rod row rub rug rum run sad sat saw say sea set she shy sin sip sir sit six sky sob son spy sub sum sun tag tan tap tar tea ten tie tin tip toe ton top toy try tub two use van vet wag war wax web wet who why win wit won yes yet zip zoo').split(/\s+/);
  let VOCAB = new Set();
  const addWord = w => { VOCAB.add(w); VOCAB.add(base(w)); };
  function setVocab(list) { VOCAB = new Set(); COMMON.forEach(addWord); for (const t of list) words(t).forEach(addWord); }
  const known = raw => VOCAB.has(raw) || VOCAB.has(base(raw));
  setVocab([]);

  // cost of treating guess word g as key word k (Infinity = not the same word)
  // g, k: stems (equality); gb, kb: plural-stripped forms (typo distance); graw: as typed (vocabulary guard)
  function tokCost(g, k, graw = g, gb = g, kb = k) {
    if (g === k) return 0;
    g = gb; k = kb;
    if (g === k) return 0;
    if (/\d/.test(g + k)) return Infinity;
    const len = Math.min(g.length, k.length);
    if (len < 4 || Math.abs(g.length - k.length) > 2) return Infinity;
    if (known(graw)) return Infinity;
    const lim = budget(len);
    const sameStart = g[0] === k[0] || (g[0] === k[1] && g[1] === k[0]);
    if (sameStart) {
      // a last letter dropped or added ("walle", "alar") is cheaper once the word has 5+ letters; the vocabulary guard above still protects pear/pearl
      const endc = Math.max(g.length, k.length) >= 5 ? .78 : 1;
      let c = wdl(g, k, lim, endc);
      // the guess as typed may have lost a letter next to its own final s ("onios" for onions): compare it with the plural form too
      if (c > lim && graw !== g && graw.length >= 5) c = Math.min(c, wdl(graw, k.endsWith('s') ? k : k + 's', lim, endc));
      // one wrong key in a 5-6 letter word ("phane"): same length, same first letter, one substitution
      if (c > lim && g.length === k.length && len >= 5 && len <= 6 && g[0] === k[0] && [...g].filter((ch, i) => ch !== k[i]).length === 1) c = lim;
      if (c <= lim) return c;
    }
    // phonetic: only for longer words, and the spelling must still be close
    if (len >= 6) {
      const pg = phon(g), pk = phon(k);
      if (pg.length >= 3 && g[0] === k[0] && (pg === pk && plainDL(g, k) <= Math.ceil(len * .34) || len >= 7 && Math.abs(pg.length - pk.length) <= 1 && plainDL(pg, pk) <= 1 && plainDL(g, k) <= 2)) return 1.1;
    }
    return Infinity;
  }

  // ---------- scoring one guess against one key ----------
  function perms(n) { if (n <= 1) return [[0]]; const r = []; const go = (a, rest) => { if (!rest.length) return r.push(a); rest.forEach((x, i) => go([...a, x], rest.filter((_, j) => j !== i))); }; go([], [...Array(n).keys()]); return r; }
  const PERMS = [null, perms(1), perms(2), perms(3), perms(4)];
  // best cost of covering all key tokens with the given guess tokens (same count), order-insensitive
  function assign(gt, kt, gr = gt, gb = gt, kb = kt) {
    if (kt.length > 4) return gt.every((t, i) => t === kt[i]) ? 0 : Infinity;
    let best = Infinity;
    for (const p of PERMS[kt.length]) {
      let sum = 0;
      for (let i = 0; i < kt.length && sum < Infinity; i++) sum += tokCost(gt[p[i]], kt[i], gr[p[i]], gb[p[i]], kb[i]);
      if (sum < best) best = sum;
    }
    return best;
  }
  const fuzzyScore = cost => cost === 0 ? .97 : .96 - .06 * cost;
  function score(g, k) {
    if (!k.toks.length || !g.toks.length) return [0, ''];
    if (g.neg && !k.neg) return [0, ''];
    const gs = g.toks.join(' '), ks = k.toks.join(' ');
    if (gs === ks) return [1, 'exact'];
    if (g.id === k.id || g.sq === k.sq) return [.97, 'exact'];
    let best = 0, kind = '';
    const up = (v, kd) => { if (v > best) { best = v; kind = kd; } };
    const kn = k.toks.length, gn = g.toks.length;
    // same number of words: reorder-insensitive, typo tolerant
    if (gn === kn) { const c = assign(g.toks, k.toks, g.raw, g.bas, k.bas); if (c < Infinity) up(fuzzyScore(c), c ? 'fuzzy' : 'exact'); }
    // spaced/joined typo: "pep peroni" vs "pepperoni", "icecrem" vs "ice cream"
    if (kn === 1 && gn > 1 && gn <= 3) { const c = tokCost(g.sq, k.sq, g.rawsq, g.bsq, k.bsq); if (c < Infinity) up(fuzzyScore(c) - .02, 'fuzzy'); }
    if (gn === 1 && kn > 1 && kn <= 3) { const c = tokCost(g.sq, k.sq, g.rawsq, g.bsq, k.bsq); if (c < Infinity) up(fuzzyScore(c) - .02, 'fuzzy'); }
    // guess longer than key: the key words appear as one block; anything before is a modifier ("green olives"), anything after
    // must be a harmless tail word ("pizza slice"), so "apple pie" is not "apple" and "olive oil" is not "olive"
    if (gn > kn && gn - kn <= 3) {
      for (let start = 0; start + kn <= gn; start++) {
        const after = g.toks.slice(start + kn);
        if (!after.every(t => TAIL_OK.has(t)) || g.toks.slice(0, start).some(m => STOP.has(m))) continue;
        const c = assign(g.toks.slice(start, start + kn), k.toks, g.raw.slice(start, start + kn), g.bas.slice(start, start + kn), k.bas);
        if (c < Infinity) up(fuzzyScore(c) - .06 - .03 * (gn - kn - 1), 'token');
      }
    }
    // spaces in the wrong place ("clotheso n the floor", "goto a game"): compare the guess and the key with every space removed
    if ((g.raw.length > 1 || k.raw.length > 1) && g.flat.length >= 5) {
      if (g.flat === k.flat) up(.95, 'flat');
      else if (k.flat.length >= 7 && g.flat[0] === k.flat[0] && g.raw.some(w => !known(w))) { const c = wdl(g.flat, k.flat, 1.5, .85); if (c <= (k.flat.length >= 12 ? 1.5 : 1)) up(fuzzyScore(c) - .02, 'flat'); }
    }
    // compound word whose last part is the key: "cheeseburger" -> burger
    if (gn === 1 && kn === 1 && k.toks[0].length >= 5 && g.toks[0].length >= k.toks[0].length + 3 && g.toks[0].endsWith(k.toks[0])) up(.82, 'token');
    return [best, kind];
  }

  // ---------- variants of a guess ----------
  function variants(list) {
    const out = [list];
    let cur = list;
    for (let k = 0; k < 4; k++) { const s = phraseStrip(cur, LEAD, true); if (!s) break; cur = s; out.push(cur); }
    const lead = cur;
    for (const start of [list, lead]) {
      let tail = start;
      for (let k = 0; k < 3; k++) { const s = phraseStrip(tail, TAIL, false); if (!s) break; tail = s; out.push(tail); }
    }
    return out.filter(v => v.length);
  }

  // ---------- per-question key cache ----------
  const cache = new WeakMap();
  function keysOf(q) {
    let k = cache.get(q);
    if (!k) {
      k = q.answers.map(a => [...new Set([a.text, ...a.aliases])].map(prep).filter(x => x.toks.length));
      cache.set(q, k);
    }
    return k;
  }
  const MIN_SCORE = .8, MARGIN = .06;
  function rank(q, list) {
    const keys = keysOf(q);
    let best = new Array(keys.length).fill(0), kind = new Array(keys.length).fill('');
    variants(list).forEach((v, vi) => {
      const g = prep(v), pen = vi ? .07 : 0;   // stripped-filler variants never outrank the guess as typed
      if (!g.toks.length || !/[a-z0-9\p{L}]/u.test(g.sq)) return;
      keys.forEach((ks, i) => { for (const k of ks) { const [s0, kd] = score(g, k), s = s0 && s0 - pen; if (s > best[i]) { best[i] = s; kind[i] = kd; } } });
    });
    // "soath america" is closest to South America; the head-of-phrase reading ("soath" as a modifier of America) only counts when no other tile matches the whole guess
    const flat = best.map((s, i) => (kind[i] === 'flat' || kind[i] === 'fuzzy') && s >= MIN_SCORE);
    if (flat.some(Boolean)) best = best.map((s, i) => kind[i] === 'token' && flat.some((f, j) => f && j !== i) ? s - .12 : s);
    return best.map((s, i) => ({i, s, kind: kind[i]})).filter(x => x.s >= MIN_SCORE).sort((a, b) => b.s - a.s);
  }
  // A list like "pizza or burger" never counts as either answer, unless the same answer is meant twice.
  function match(q, text, revealed = {}) {
    const raw = String(text ?? '').slice(0, 120);
    const list = words(raw);
    if (!list.length || list.join('').length < 2 && !/\d/.test(list.join(''))) return null;
    const done = (hit, extra = {}) => ({id: q.answers[hit.i].id, kind: hit.kind, score: +hit.s.toFixed(3), already: Boolean(revealed[q.answers[hit.i].id]), ...extra});
    const ranked = rank(q, list);
    if (ranked.length && ranked[0].s >= .97 && !(ranked[1] && ranked[0].s - ranked[1].s < MARGIN)) return done(ranked[0]);
    let found1;
    const parts = raw.split(/[,;/|]+|\s(?:or|and|&|\+|vs|versus)\s/i).map(s => s.trim()).filter(s => /[a-z0-9\p{L}]/iu.test(s));
    if (parts.length > 1) {
      const found = new Set();
      for (const part of parts) { const r = rank(q, words(part)); if (r.length) { found.add(r[0].i); if (!found1 || r[0].s > found1.s) found1 = r[0]; } }
      if (found.size > 1) return {ambiguous: true, reason: 'list'};
      if (found.size === 1 && found1.s < MIN_SCORE / .96) found1 = undefined;
    }
    if (!ranked.length) {
      // "pepperoni, yum": one part names an answer and the others add nothing
      if (parts.length > 1 && found1 !== undefined) return done({i: found1.i, s: found1.s * .96, kind: found1.kind});
      return null;
    }
    if (ranked[1] && ranked[0].s - ranked[1].s < MARGIN) return {ambiguous: true, reason: 'close', ids: ranked.slice(0, 2).map(r => q.answers[r.i].id)};
    return done(ranked[0]);
  }

  const api = {match, norm, ident, stem, phon, words, prep, setVocab, wdl, tokCost, score, MIN_SCORE, MARGIN};
  if (typeof module !== 'undefined') module.exports = api; else window.feudMatch = api;
})();
