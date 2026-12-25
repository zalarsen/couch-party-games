'use strict';

// Krillion answer matcher: pure, deterministic, no dependencies. Decides whether two typed answers are the same answer.
// compare(a, b) -> {score 0..1, level: 'same' | 'maybe' | 'distinct', why}. 'same' (score >= HIGH) merges automatically,
// 'maybe' (LOW <= score < HIGH) is scored as distinct but surfaced to the host as a one-key merge hint, 'distinct' is left alone.
// Layers, cheapest first: exact canonical form (case, accents, punctuation, fillers, articles, plural/verb stems, numbers, synonyms, known misspellings),
// word order, modifier-free core, then weighted Damerau-Levenshtein typo cost with length-scaled budgets, keyboard-adjacent and doubled-letter discounts,
// a vowel-preserving phonetic key, and hard guards (digits must agree, confusable pairs, two real words never typo-merge).
(() => {
  const HIGH = .85, LOW = .5;

  // ---------- folding ----------
  const SPECIAL = Object.assign(Object.create(null), {'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'đ': 'd', 'ł': 'l', 'ı': 'i', 'þ': 'th', 'ð': 'd'});
  function fold(text) {
    return String(text ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[ßæœøđłıþð]/g, c => SPECIAL[c])
      .replace(/[’‘`´]/g, "'").replace(/\bwon't\b/g, 'will not').replace(/\bcan't\b/g, 'can not').replace(/n't\b/g, ' not')
      .replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will').replace(/'m\b/g, ' am').replace(/'d\b/g, ' would')
      .replace(/'s\b/g, '').replace(/s'(?=\s|$)/g, 's').replace(/'/g, '')
      .replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/#/g, ' sharp ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  const LEAD = /^(?:(?:(?:i would|i will|i am|i do|i|we|id|ill|im) (?:say|think|guess|pick|choose|go with|going with|vote|put|bet|suppose|believe|would say)|maybe|perhaps|probably|possibly|prob|idk|um+|uh+|erm|hmm+|its|it is|it|that is|thats|my favorite|my favourite|favorite|favourite|my|your|our|their|his|her|some|any|kind of|type of|sort of|kinda|slice of|piece of|bowl of|cup of|glass of|pair of|bunch of|lot of|lots of|plate of|can of|bottle of|box of|bag of|a|an|the) )+/;
  const TRAIL = /(?: (?:please|lol|haha|hehe|i guess|i think|probably|maybe|or something|or whatever|tbh|imo|for sure|obviously|i would say|i say))+$/;
  const DROP = new Set(['a', 'an', 'the', 'and', 'n', 'of']);   // 'of' only matters inside "bowl of x"; kept out of the flat form so "lord of the rings" = "lord rings"
  const CONTR = Object.assign(Object.create(null), {dont: 'do not', doesnt: 'does not', didnt: 'did not', cant: 'can not', wont: 'will not', isnt: 'is not', arent: 'are not', wasnt: 'was not', couldnt: 'could not', wouldnt: 'would not', shouldnt: 'should not', im: 'i am', youre: 'you are', theyre: 'they are', ive: 'i have'});

  // ---------- numbers ----------
  const UNITS = 'zero one two three four five six seven eight nine'.split(' '), TEENS = 'ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = Object.assign(Object.create(null), {twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90});
  function numberize(words) {
    const out = [];
    for (let i = 0; i < words.length;) {
      let j = i, total = 0, cur = 0, last = '';
      for (; j < words.length; j++) {
        const t = words[j];
        let u;
        if ((u = UNITS.indexOf(t)) >= 0 && (last === '' || (u > 0 && ['tens', 'hund', 'thou'].includes(last)))) { cur += u; last = 'unit'; }
        else if ((u = TEENS.indexOf(t)) >= 0 && ['', 'hund', 'thou'].includes(last)) { cur += 10 + u; last = 'teen'; }
        else if (TENS[t] && ['', 'hund', 'thou'].includes(last)) { cur += TENS[t]; last = 'tens'; }
        else if (t === 'hundred' && (last === 'unit' || last === 'teen')) { cur *= 100; last = 'hund'; }
        else if (t === 'thousand' && last) { total += (cur || 1) * 1000; cur = 0; last = 'thou'; }
        else break;
      }
      if (j > i) { out.push(String(total + cur)); i = j; } else out.push(words[i++]);
    }
    return out;
  }

  // ---------- stemming ----------
  const IRREG = Object.assign(Object.create(null), {mice: 'mouse', lice: 'louse', men: 'man', women: 'woman', people: 'person', children: 'child', feet: 'foot', teeth: 'tooth', geese: 'goose', oxen: 'ox', wolves: 'wolf', leaves: 'leaf', knives: 'knife',
    lives: 'life', wives: 'wife', halves: 'half', shelves: 'shelf', loaves: 'loaf', thieves: 'thief', selves: 'self', hooves: 'hoof', scarves: 'scarf', calves: 'calf', elves: 'elf', dwarves: 'dwarf', cacti: 'cactus', fungi: 'fungus',
    nuclei: 'nucleus', octopi: 'octopus', alumni: 'alumnus', stimuli: 'stimulus', radii: 'radius', bacteria: 'bacterium', criteria: 'criterion', phenomena: 'phenomenon', analyses: 'analysis', crises: 'crisis', theses: 'thesis',
    indices: 'index', appendices: 'appendix', vertices: 'vertex', matrices: 'matrix', dice: 'die', ran: 'run', ate: 'eat', eaten: 'eat', swam: 'swim', flew: 'fly', flown: 'fly', sang: 'sing', sung: 'sing', slept: 'sleep',
    stood: 'stand', took: 'take', taken: 'take', gave: 'give', given: 'give', wrote: 'write', written: 'write', rode: 'ride', ridden: 'ride', drove: 'drive', driven: 'drive',
    went: 'go', gone: 'go', bought: 'buy', brought: 'bring', caught: 'catch', taught: 'teach', thought: 'think', spoke: 'speak'});
  const S_SING = new Set('bus gas lens bonus virus campus circus cactus status canvas atlas walrus octopus chorus focus genius census surplus radius iris pancreas bias alias citrus asparagus hippopotamus platypus apparatus nucleus fungus syllabus stimulus cosmos chaos news series species means christmas texas paris thomas james jesus lotus plus minus ass pass glass grass boss moss cross class mess dress kiss miss mass bass brass gloss floss'.split(' '));
  const O_ES = new Set('potato tomato hero echo mosquito volcano torpedo veto mango avocado buffalo tornado domino cargo zero'.split(' '));
  const KEEP_PL = 3;
  function strip(w) {
    if (IRREG[w]) return IRREG[w];
    if (w.length <= KEEP_PL || /\d/.test(w)) return w;
    if (S_SING.has(w)) return w;
    if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
    if (/ied$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
    if (/ie$/.test(w) && w.length > 4) return w.slice(0, -2) + 'y';
    if (/es$/.test(w) && S_SING.has(w.slice(0, -2))) return w.slice(0, -2);
    if (/zzes$/.test(w)) return w.slice(0, -3);
    if (/oes$/.test(w)) return O_ES.has(w.slice(0, -2)) ? w.slice(0, -2) : w.slice(0, -1);
    if (/(ch|sh|x|z|ss)es$/.test(w)) return w.slice(0, -2);
    if (/(ss|us|is)$/.test(w)) return w;
    if (/s$/.test(w)) return w.slice(0, -1);
    if (w.length > 5 && /ing$/.test(w) && /[aeiouy]/.test(w.slice(0, -3))) return undouble(w.slice(0, -3));
    if (w.length > 4 && /ed$/.test(w) && !/eed$/.test(w) && /[aeiouy]/.test(w.slice(0, -2))) return undouble(w.slice(0, -2));
    return w;
  }
  const undouble = w => /([^aeioulsfz])\1$/.test(w) ? w.slice(0, -1) : w;
  function stem(word) {
    let w = strip(word);
    if (w.length > 3 && /e$/.test(w) && !/[^aeiou]le$/.test(w)) w = w.slice(0, -1);
    return w;
  }

  // ---------- vocabulary of fixes ----------
  // commonly misspelled words that edit distance alone cannot pull together (wrong letter counts, silent letters): wrong -> right
  const MISSPELL = Object.create(null);
  for (const line of `wednesday: wensday wendsday wedensday wednsday wedsday wensdy
phoenix: pheonix phenix pheonix phoneix
february: febuary feburary
library: libary liberry
definitely: definately definitly definatly defiantly
separate: seperate seprate
receive: recieve receve
tomorrow: tommorow tomorow tomarrow tommorrow
restaurant: restaraunt restuarant resturant
calendar: calender
caribbean: carribean carribbean
mississippi: mississipi missisippi
broccoli: brocoli brocolli broccolli
spaghetti: spagetti spaghetti spagheti spagetty
lasagna: lasanga lasagne lasagnia
zucchini: zuchini zucchinni zuccini
pepperoni: peperoni pepporoni peperonni
cinnamon: cinamon cinnamin cinnamen
chocolate: choclate chocolat chocalate chocolete
strawberry: strawbery strawberrie strawbary
raspberry: rasberry rasperry
cantaloupe: cantaloup cantelope canteloupe
avocado: avacado avocato avacodo
guacamole: guacamoli guacomole guacamolee
quesadilla: quesadila quesidilla
mayonnaise: mayonaise mayonnase mayonnaisse
sandwich: sandwhich sanwich sandwitch
chihuahua: chihuaua chihuahuah chiwawa
rhinoceros: rhinocerous rhinoceris
hippopotamus: hippopotomus hipopotamus
giraffe: giraff jiraffe girafe
kangaroo: kangeroo kangaru kangarooo
squirrel: squirel squirrell squirl
porcupine: porcipine porkupine
dinosaur: dinasaur dinosor dinosuar
tyrannosaurus: tyrannosarus tyranosaurus
velociraptor: velocoraptor velociraptur
pterodactyl: pterodactle pterodactyle
alligator: aligator alagator
caterpillar: catepillar caterpiller catterpillar
mosquito: mosquitoe musquito
cockroach: cockroche cockroch
butterfly: buterfly butterfy
pineapple: pinapple pineaple
watermelon: watermellon watermelen
blueberry: bluberry blueberrie
cauliflower: cauliflour caulaflower
cucumber: cucumbur cucmber
artichoke: artichoke artechoke
eggplant: eggplant egplant
asparagus: asparagas asparagis
lettuce: lettice letuce
potato: potatoe potatoe
tomato: tomatoe
banana: bananna bananna
grapefruit: grapefuit grapfruit
mountain: mountian
language: langauge
beautiful: beutiful beautifull
because: becuase becasue
friend: freind
neighbor: nieghbor neigbor
bicycle: bycicle bicicle
television: televison telivision
refrigerator: refridgerator
umbrella: umbrela umbrela
elephant: elefant elephent
crocodile: crocadile
octopus: octapus
jellyfish: jelyfish
flamingo: flamingoe
penguin: pengiun
dolphin: dolfin
gorilla: gorrila
cheeseburger: cheeseberger
hamburger: hamberger
pizza: pizzza
macaroni: maccaroni macaronni
doughnut: donut
accommodation: accomodation
guitar: gitar guiter
saxophone: saxaphone
violin: viollin
piano: peano
harmonica: harmonika
trumpet: trumpit
xylophone: zylophone xylaphone
volleyball: volleybal
basketball: basketbal
baseball: basebal
football: footbal
badminton: badmitton
gymnastics: gymnastic gymnastic
skateboard: skatboard
snowboard: snowbord
halloween: haloween hallowe'en
christmas: chrismas christmass xmas
thanksgiving: thanksgivin
valentine: valentin
easter: eester
birthday: birthdy bday
superman: supermen
spiderman: spidermen
batman: batmen
scooby: scoobie
pikachu: pickachu pikchu
minecraft: minecrat mincraft
fortnite: fortnight
mario: marrio
zelda: zelta
tennessee: tenessee tennesee
massachusetts: massachussetts massachusets
connecticut: conneticut
arkansas: arkansaw
illinois: illinoise
oregon: orrigon
colorado: colerado
nevada: nevade
alaska: alaksa
hawaii: hawai hawaiii
new zealand: newzeland
switzerland: switzerlan
argentina: argentinia
australia: austrailia austrailia
vietnam: vietnom
thailand: thiland
philippines: phillipines filipines
egypt: egipt
turkey: turky
germany: germeny
france: frence
mexico: mexcio
canada: canda
brazil: brasil
jupiter: jupitor
saturn: saturne
uranus: urenus
neptune: neptoon
mercury: mercurey`.split('\n')) {
    const [right, wrongs] = line.split(': ');
    for (const w of wrongs.split(' ')) if (w !== right) MISSPELL[w] = right;
  }
  // equivalents: the first name is canonical. Stemmed on load, matched as whole words or short phrases.
  // words that do not change which answer it is (stemmed on load)
  const FLUFF = new Set('very really just super extra truly actually quite so too much such slice piece chunk type kind sort thing stuff flavor flavour flavored flavoured brand style variety version one'.split(' '));
  const SIZE = new Set('small tiny huge giant large good best favorite favourite regular plain'.split(' '));
  const COLOR = new Set('red orange yellow green blue purple pink brown black white gray grey gold golden silver'.split(' '));
  // multi-word aware table: [canonical, ...alternatives]
  const GROUPS = [
    ['television', 'tv', 'telly', 'tele', 'tv set', 'television set'], ['computer', 'pc', 'personal computer'], ['couch', 'sofa', 'settee'], ['refrigerator', 'fridge', 'icebox'],
    ['bicycle', 'bike', 'cycle'], ['car', 'automobile', 'auto'], ['phone', 'telephone', 'cell phone', 'cellphone', 'mobile phone', 'mobile', 'smartphone', 'smart phone'], ['doughnut', 'donut'], ['color', 'colour'],
    ['gray', 'grey'], ['mother', 'mom', 'mum', 'mommy', 'mummy', 'mama', 'mam'], ['father', 'dad', 'daddy', 'papa'], ['grandmother', 'grandma', 'granny', 'gran', 'nana'],
    ['grandfather', 'grandpa', 'granddad', 'grandad'], ['vegetable', 'veggie', 'veg'], ['okay', 'ok'], ['movie', 'film', 'flick'],
    ['united states', 'usa', 'us', 'america', 'united states of america', 'the states', 'u s a', 'u s'], ['united kingdom', 'uk', 'britain', 'great britain', 'u k'], ['new york', 'nyc', 'new york city'],
    ['los angeles', 'la', 'l a'], ['washington dc', 'dc', 'washington d c'], ['san francisco', 'sf'], 
    ['macaroni cheese', 'mac cheese', 'mac n cheese', 'mac and cheese', 'macaroni and cheese', 'mac & cheese'], ['peanut butter jelly', 'pbj', 'pb j', 'pb and j', 'pb&j', 'peanut butter and jelly', 'pbandj'],
    ['trash', 'garbage', 'rubbish'], ['sneaker', 'trainer', 'tennis shoe'], ['pants', 'trousers'], ['diaper', 'nappy'], ['elevator', 'lift'], ['cilantro', 'coriander'],
    ['eggplant', 'aubergine'], ['zucchini', 'courgette'], ['arugula', 'rocket'], ['bathroom', 'restroom', 'loo', 'washroom', 'lavatory'], ['flashlight', 'torch'],
    ['sweater', 'jumper', 'pullover'], ['vacation', 'holiday'], ['apartment', 'flat'], ['cinema', 'movie theater', 'movie theatre'], ['sunglasses', 'shades'], ['motorcycle', 'motorbike'],
    ['airplane', 'aeroplane', 'plane'], ['popsicle', 'ice lolly'], ['cotton candy', 'candy floss', 'fairy floss'], ['bell pepper', 'capsicum'], ['trash can', 'garbage can', 'bin', 'dustbin'],
    ['mailbox', 'post box'], ['truck', 'lorry'], ['taxi', 'cab'], ['basement', 'cellar'], ['sidewalk', 'pavement'], ['postcode', 'zip code'], ['checkers', 'draughts'], ['gas', 'petrol'], ['tshirt', 'tee shirt'], ['hot dog', 'frankfurter'], ['bandaid', 'plaster'], ['email', 'e mail'],
    ['lip balm', 'chapstick'], ['tissue', 'kleenex'], 
    ['playstation', 'ps'], ['mcdonald', 'mc donald'],
    ['kfc', 'kentucky fried chicken'], ['doctor', 'dr'], ['mister', 'mr'], ['saint', 'st'], ['versus', 'vs'], ['boyfriend', 'bf'], ['girlfriend', 'gf'], ['best friend', 'bff'], ['birthday', 'bday'],
    ['christmas', 'xmas'], ['pajama', 'pjs', 'pyjama'], ['remote', 'remote control', 'tv remote'], ['air conditioner', 'ac', 'a c', 'air conditioning'], ['usb drive', 'flash drive', 'thumb drive', 'usb stick'],
    ['ufo', 'flying saucer'], ['french fry', 'fries'], ['potato chip', 'crisp'], ['soda', 'soft drink'], ['jello', 'gelatin'],
    ['fall', 'autumn'], ['math', 'maths', 'mathematics'], ['gym', 'gymnasium'], ['lab', 'laboratory'], ['photo', 'photograph', 'picture'], ['bro', 'brother'], ['sis', 'sister'],
    ['rhino', 'rhinoceros'], ['hippo', 'hippopotamus'], ['croc', 'crocodile'], ['gator', 'alligator'], ['dino', 'dinosaur'], ['chimp', 'chimpanzee'], ['bunny', 'rabbit'], ['kitty', 'kitten'], ['puppy', 'pup'],
    ['t rex', 'trex', 'tyrannosaurus rex', 'tyrannosaurus'], ['limo', 'limousine'], ['ref', 'referee'], ['app', 'application'], ['info', 'information'], 
     ['chewing gum', 'gum'], ['microwave oven', 'microwave'], ['washing machine', 'washer'], 
    ['coca cola', 'coke'], ['hamburger', 'burger', 'ham burger'],
  ];
  // ---------- canonical form ----------
  const stemPhrase = p => p.split(' ').map(stem);
  const SYNMAP = new Map();   // stemmed phrase -> stemmed canonical tokens
  let SYN_MAX = 1;
  for (const [canon, ...alts] of GROUPS) {
    const c = numberize(canon.split(' ')).map(stem);
    for (const alt of alts) {
      const key = numberize(alt.split(' ')).map(stem);
      if (key.join(' ') === c.join(' ')) continue;
      SYNMAP.set(key.join(' '), c);
      SYN_MAX = Math.max(SYN_MAX, key.length);
    }
  }
  const fluff = new Set([...FLUFF].map(stem)), size = new Set([...SIZE].map(stem)), color = new Set([...COLOR].map(stem));

  const cache = new Map();
  function form(text) {
    const raw = String(text ?? '');
    let f = cache.get(raw);
    if (f) return f;
    f = build(raw);
    if (cache.size > 6000) cache.clear();
    cache.set(raw, f);
    return f;
  }
  function build(text) {
    let s = fold(text);
    for (let prev = ''; prev !== s;) {   // fillers only come off when something real is left
      prev = s;
      const lead = s.replace(LEAD, ''), trail = lead.replace(TRAIL, '');
      if (lead && lead !== s) s = lead;
      if (trail && trail !== s) s = trail;
    }
    let words = s.split(' ').filter(Boolean);
    const bare = words.filter(w => !DROP.has(w));
    if (bare.length) words = bare;
    words = words.flatMap(w => CONTR[w] ? CONTR[w].split(' ') : [w]);
    words = numberize(words).map(w => MISSPELL[w] || w);
    const rawKey = words.join(' ');
    let toks = words.map(stem);
    // synonyms: longest phrase first
    const out = [];
    for (let i = 0; i < toks.length;) {
      let hit = null, n = 0;
      for (let len = Math.min(SYN_MAX, toks.length - i); len >= 1 && !hit; len--) {
        const key = toks.slice(i, i + len).join(' '), c = SYNMAP.get(key);
        if (c && (len > 1 || toks.length === 1)) { hit = c; n = len; }   // a single word (tv, fries, burger) is only swapped when it is the whole answer
      }
      if (hit) { out.push(...hit); i += n; } else out.push(toks[i++]);
    }
    toks = out;
    const flat = toks.join('');
    const lean = toks.filter(t => !fluff.has(t)), core = (lean.length ? lean : toks), coreToks = core.filter(t => !size.has(t)), coreFinal = coreToks.length ? coreToks : core;
    const bareToks = coreFinal.filter(t => !color.has(t));
    const colors = coreFinal.filter(t => color.has(t));
    const sq = fold(text).replace(/ /g, '');   // spaces and articles kept as typed, only the spaces are gone: "th elion king" = "the lion king"
    return {sq, rflat: words.join(''), text: String(text ?? ''), toks, raw: words, rawKey, flat, len: flat.length, sorted: toks.slice().sort().join(''), core: coreFinal.join(''), bare: (bareToks.length ? bareToks : coreFinal).join(''), colors: colors.join(','),
      sound: toks.length ? sound(flat) : '', digits: flat.replace(/\D/g, ''), tokSet: new Set(toks)};
  }
  const normalize = text => form(text).toks.join(' ');

  // ---------- phonetic key (vowel-preserving, Metaphone-style consonant rules) ----------
  const soundMemo = new Map();
  function sound(w) {
    let r = soundMemo.get(w);
    if (r === undefined) { if (soundMemo.size > 5000) soundMemo.clear(); soundMemo.set(w, r = soundOf(w)); }
    return r;
  }
  function soundOf(w) {
    return w.replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/^ps/, 's').replace(/^gn/, 'n').replace(/^wh/, 'w').replace(/^x/, 'z')
      .replace(/ph/g, 'f').replace(/gh(?=t)/g, '').replace(/ck/g, 'k').replace(/tch/g, 'ch').replace(/dg/g, 'j').replace(/qu/g, 'kw').replace(/q/g, 'k').replace(/x/g, 'ks')
      .replace(/c(?=[eiy])/g, 's').replace(/c(?!h)/g, 'k').replace(/z/g, 's').replace(/ie|ei/g, 'i').replace(/y/g, 'i').replace(/([^aeiou])\1+/g, '$1');
  }

  // ---------- weighted Damerau-Levenshtein ----------
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const NEAR = new Map();
  ROWS.forEach((row, r) => [...row].forEach((c, i) => {
    const set = NEAR.get(c) || new Set();
    for (const [dr, dc] of [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, 0], [1, 1], [1, -1], [-1, 1]]) { const ch = ROWS[r + dr]?.[i + dc]; if (ch) set.add(ch); }
    NEAR.set(c, set);
  }));
  const VOWEL = c => 'aeiou'.includes(c);
  const subCost = (x, y) => NEAR.get(x)?.has(y) ? .8 : VOWEL(x) && VOWEL(y) ? 1.15 : 1.3;
  // plain optimal-string-alignment distance (kept for callers and tests)
  function distance(a, b, swaps = true) {
    const n = a.length, m = b.length, d = Array.from({length: n + 1}, (_, i) => [i, ...Array(m).fill(0)]);
    for (let j = 1; j <= m; j++) d[0][j] = j;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (swaps && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[n][m];
  }
  // Bag distance: letters that cannot be paired up. Every edit repairs at most one of them and costs at least .5, so .5 * bag is a lower bound
  // on typoCost; it lets the pairwise comparison skip the dynamic programming for words that are plainly different.
  const BAG = new Int16Array(128);
  function bag(a, b) {
    BAG.fill(0);
    for (let i = 0; i < a.length; i++) BAG[a.charCodeAt(i) & 127]++;   // non-ASCII letters share buckets, which only makes the bound smaller (still safe)
    let extra = 0;
    for (let i = 0; i < b.length; i++) { const k = b.charCodeAt(i) & 127; if (BAG[k] > 0) BAG[k]--; else extra++; }
    return Math.max(extra, a.length - (b.length - extra));
  }
  // typo cost: doubled-letter slips are cheap, swaps cheap, neighbouring keys cheaper than random substitutions
  function typoCost(a, b) {
    const n = a.length, m = b.length;
    if (Math.abs(n - m) > 3) return 9;
    const d = Array.from({length: n + 1}, () => new Array(m + 1).fill(0));
    for (let i = 1; i <= n; i++) d[i][0] = d[i - 1][0] + (a[i - 1] === a[i - 2] || a[i - 1] === a[i] ? .5 : 1);
    for (let j = 1; j <= m; j++) d[0][j] = d[0][j - 1] + (b[j - 1] === b[j - 2] || b[j - 1] === b[j] ? .5 : 1);
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      const x = a[i - 1], y = b[j - 1];
      let v = d[i - 1][j - 1] + (x === y ? 0 : subCost(x, y));
      v = Math.min(v, d[i - 1][j] + (x === a[i - 2] || x === a[i] ? .5 : 1), d[i][j - 1] + (y === b[j - 2] || y === b[j] ? .5 : 1));
      if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) v = Math.min(v, d[i - 2][j - 2] + .6);
      d[i][j] = v;
    }
    return d[n][m];
  }
  // budgets by the longer word's length: [auto-merge, uncertain]
  const budget = L => L <= 3 ? [0, 0] : L === 4 ? [.6, .85] : L === 5 ? [.6, 1.1] : L <= 7 ? [1.1, 1.4] : L <= 9 ? [1.4, 2.2] : L <= 12 ? [2.2, 2.7] : [2.7, 3.3];

  // two real words must never typo-merge: groups of look-alike words that are different answers
  const CONFUSABLE = new Map();
  `lemon melon;tuna tune tuna;pear peas peach pea;mercury mars;horse house hose;monkey donkey;bacon baton bason;grape graph;butter better batter bitter;sheep sleep sheet;coffee toffee;salad salsa salami;cheese chess chase;
  chicken chicken;mouse house;goat boat coat moat;bread break bread;soap soup soak;chair choir;table cable;sock rock lock;hand band land sand;love live lave;hate have;date data;rice ride rise;nice mice;mango tango;plum plug;
  cheddar cheater;coke cake;mars maps;bear beer bean;seven eleven;tiger timer;wolf wool;calf half;ship shop shot;fish dish wish;cloud clown;frog from;lion loin;crab drab;whale while wheel;owl own;duck deck dock;
  turkey turkish;march marsh;apple ample;pasta paste pasty;olive alive;onion union;ginger finger;parrot carrot;cabbage cottage;banana bandana;orange oranges range;candy handy dandy;stove store;peach beach teach;
  pizza pita;lamb limb lamp;boat bolt;ant and;car cat cap;ham jam;sail tail rail nail;tool pool cool fool;wine wind wise;dive dime;pig fig wig;jar jam;cup cap;hair hail;bird bind bard;city cite;train brain drain;
  march mach;sun son;king kind;kiwi kilo;lime line lame time;jazz jaws;rock rack rick;punk puck pink;metal medal mental;shark share sharp;snake snack snare;spoon spool;plate plane plant;glass class;brush crush;
  honey money;movie mouse;school scholar;sleep slept;paint pint point;story store;winter wonder;summer simmer;spring string sprint;autumn;thumb thump;knee need knew;ears eats;heart heard hearth;chest cheat;
  hello hallo;london lemon;paris pairs;china chin;india indie;chile chili chill;peru pure;cuba cube;iran iron;iraq;oman omen;mali male mall;niger tiger;turkey;wales whales;spain spin;malta;japan jaipur;
  ireland iceland;iceland ireland;austria australia;slovakia slovenia;guinea guyana;sweden swaziland;norway;niger nigeria;dominica dominican;mexico maxico;sydney sidney;georgia;jordan jordon;
  cousin cousins;aunt ant;uncle ankle;niece nice;sister sitter;brother bother;father farther feather;mother other;bat bad;pat pad;red bed;rat rot;`.split(';').forEach((g, gi) => {
    for (const w of g.trim().split(/\s+/)) if (w) { const key = stem(w); const set = CONFUSABLE.get(key) || new Set(); set.add(gi); CONFUSABLE.set(key, set); }
  });
  const confusable = (a, b) => { const x = CONFUSABLE.get(a), y = CONFUSABLE.get(b); if (!x || !y) return false; for (const g of x) if (y.has(g)) return true; return false; };

  // vocabulary of real words (raw lowercase tokens from the answer lists): two known different words never typo-merge
  let VOCAB = null;
  const setVocab = words => { VOCAB = words instanceof Set ? words : new Set(words); };
  const known = w => Boolean(VOCAB) && (VOCAB.has(w) || VOCAB.has(w + 's') || VOCAB.has(w + 'es') || (w.endsWith('s') && VOCAB.has(w.slice(0, -1))));
  // A typo must be clearly nearer to one candidate word than to any other: "ixeland" is one edit from both Ireland and Iceland, so it is only a 'maybe'.
  // cands: the single words in play (the prompt's answers plus this round's typed answers).
  function rival(x, partner, limit, cands) {
    const sp = stem(partner), dp = distance(x, partner);
    for (const w of cands) {
      if (w === x || w === partner || w.length < 4 || stem(w) === sp || Math.abs(w.length - x.length) > 1 || (w[0] !== x[0] && w[0] !== partner[0])) continue;
      if (.5 * bag(x, w) >= limit) continue;
      if (distance(x, w) <= dp && typoCost(x, w) < limit) return w;   // as close in plain edits and not much worse in weighted cost
    }
    return null;
  }
  let vocabLoader = null;
  const onVocab = fn => { vocabLoader = fn; };
  const wantVocab = () => { if (!VOCAB && vocabLoader) { const v = vocabLoader(); if (v) setVocab(v); } };

  // cost -> score for words of length L. soundEq: same phonetic key.
  function grade(cost, L, why) {
    const [hi, unc] = budget(L);
    if (cost <= hi) return {score: .98 - .12 * (cost / (hi || 1)), why};
    if (cost <= unc) return {score: .8 - .3 * ((cost - hi) / ((unc - hi) || 1)), why: 'close spelling'};
    return null;
  }
  // Typo cost between two stemmed words, or null when they must stay different (too short, digits differ, look-alike words, two real words).
  function wordCost(a, b, fa, fb, guard, limit = 4) {
    if (a === b) return {cost: 0, soundEq: false};
    const L = Math.max(a.length, b.length);
    if (L <= 3 || (/\d/.test(a + b) && a.replace(/\D/g, '') !== b.replace(/\D/g, '')) || confusable(a, b)) return null;
    const soundEq = L >= 5 && sound(a) === sound(b);
    if (!soundEq && .5 * bag(a, b) > limit) return null;
    let cost = typoCost(a, b);
    if (cost > 4 && !soundEq) return null;
    if (soundEq) cost = Math.min(cost, budget(L)[0] * .8);
    else if (a[0] !== b[0]) cost += .7;
    // two different real words are different answers (lemon/melon, coffee/toffee), however close
    if (guard && fa && fb && fa !== fb) { wantVocab(); if (known(fa) && known(fb)) return null; }
    return {cost, soundEq};
  }
  // Typo-level comparison of two joined letter strings; capped limits the budget when the answers have different word counts.
  function typo(a, b, fa, fb, guard, capped) {
    if (a === b) return {score: 1, why: 'exact'};
    const w = wordCost(a, b, fa, fb, guard, budget(Math.max(a.length, b.length))[1]);
    if (!w) return null;
    const L = Math.max(a.length, b.length);
    let [hi, unc] = budget(L), cost = w.cost;
    if (capped && cost > 1.3) return null;
    return grade(cost, L, w.soundEq ? 'sounds alike' : 'typo');
  }
  // Phrases with the same number of words, in any order: pair the words up; words that differ must be real typos (not different short words).
  function phraseTypo(a, b) {
    const left = b.toks.slice(), L = Math.max(a.flat.length, b.flat.length);
    let total = 0, weak = false;
    for (const t of a.toks) {
      let pick = -1, bestCost = Infinity;
      left.forEach((u, i) => {
        if (t === u) { if (0 < bestCost) { bestCost = 0; pick = i; } return; }
        const w = wordCost(t, u, t, u, true);
        if (w && w.cost < bestCost) { bestCost = w.cost; pick = i; }
      });
      if (pick < 0) return null;
      const u = left.splice(pick, 1)[0];
      if (t !== u && Math.max(t.length, u.length) < 4) weak = true;   // a three-letter word that differs is a different word (dog/dig); only a swap is worth a look
      total += bestCost;
    }
    if (weak && total > .6) return null;
    const g = grade(total, L, 'typo in a word');
    return g && weak ? {score: Math.min(g.score, .7), why: g.why} : g;
  }

  // ---------- compare ----------
  const NO = {score: 0, level: 'distinct', why: ''};
  const make = (score, why) => ({score, level: score >= HIGH ? 'same' : score >= LOW ? 'maybe' : 'distinct', why});
  const best = (...rs) => rs.reduce((x, y) => (y && y.score > (x?.score ?? -1) ? y : x), null);

  function compare(a, b, cands) {
    if (a === b) return make(1, 'identical');
    if (!a.flat || !b.flat) return NO;
    if (a.flat === b.flat) return make(1, 'same letters');
    if (a.digits !== b.digits) return NO;
    if (a.sq === b.sq && a.sq.length >= 5) return make(.95, 'spacing');
    if (a.toks.length >= 2 && b.toks.length >= 2 && a.sorted === b.sorted) return make(.97, 'word order');
    if (a.core === b.core && a.core.length >= 3) return make(.95, 'same without filler words');
    if (confusable(a.flat, b.flat)) return NO;
    // typos on the whole answer, on its core, or word by word
    let r = null;
    const single = a.toks.length === 1 && b.toks.length === 1;
    const rawOf = f => f.raw.length === 1 ? f.raw[0] : f.rawKey;
    const phrases = a.toks.length >= 2 && a.toks.length === b.toks.length;   // two phrases of equal length are compared word by word
    if (!phrases) r = best(typo(a.flat, b.flat, rawOf(a), rawOf(b), single || a.toks.length !== b.toks.length, a.toks.length !== b.toks.length), a.core !== a.flat || b.core !== b.flat ? typo(a.core, b.core, rawOf(a), rawOf(b), true) : null);
    if (phrases) r = best(r, phraseTypo(a, b));
    else if (single && (a.rflat !== a.flat || b.rflat !== b.flat)) r = best(r, typo(a.rflat, b.rflat, rawOf(a), rawOf(b), true, false));   // stemming can eat a misspelled ending ("ealge" -> "ealg"): compare as typed too
    if ((!r || r.score < HIGH) && (a.toks.length > 1 || b.toks.length > 1) && a.sq.length >= 6 && b.sq.length >= 6 && typoCost(a.sq, b.sq) <= .6) r = {score: .9, why: 'typo across spaces'};
    if (r && r.score >= LOW && single && r.why !== 'exact') r = vet(a, b, r, cands);
    if (r && r.score >= LOW) return make(r.score, r.why);
    // same thing with a colour or size added ("green apple" ~ "apple"): worth a look, never automatic
    if (a.bare === b.bare && a.bare.length >= 3 && (!a.colors || !b.colors || a.colors === b.colors)) return make(.72, 'colour or detail added');
    // one answer sits inside the other ("pizza" / "cheese pizza", "ice" / "ice cream"): worth a look
    const [s, l] = a.toks.length <= b.toks.length ? [a, b] : [b, a];
    if (s.toks.length < l.toks.length && l.toks.length - s.toks.length <= 2 && s.flat.length >= 4 && s.toks.every(t => l.tokSet.has(t))) return make(.6, 'one answer contains the other');
    return NO;
  }
  // A single-word typo is judged against ALL real words: a near tie with another word is only a 'maybe', and an unknown word with exactly one close real word is a merge.
  function vet(a, b, r, cands) {
    wantVocab();
    if (!VOCAB || !cands) return r;
    const fa = a.raw[0], fb = b.raw[0], ua = !known(fa), ub = !known(fb);
    for (const [u, p, unk] of [[fa, fb, ua], [fb, fa, ub]]) {
      if (!unk) continue;
      const cp = typoCost(u, p), rv = rival(u, p, cp + .6, cands);
      if (rv) return {score: Math.min(r.score, .7), why: 'also close to ' + rv};
    }
    if (r.score < HIGH && ua !== ub && Math.max(fa.length, fb.length) >= 5 && typoCost(fa, fb) <= 1.0) return {score: .86, why: 'only one close word'};
    return r;
  }
  const same = (a, b) => compare(a, b).level === 'same';

  // ---------- matching against a prompt's common list ----------
  const indexes = new WeakMap();
  function prep(prompt) {
    let ix = indexes.get(prompt);
    if (ix) return ix;
    const entries = prompt.common.map((c, i) => ({rank: i + 1, a: c.a, forms: [c.a, ...c.aliases].map(form)}));
    const sq = new Map(), flat = new Map(), sorted = new Map(), core = new Map(), byFirst = new Map();
    const put = (map, key, e, min = 1) => { if (key.length >= min && !map.has(key)) map.set(key, e); };
    for (const e of entries) for (const f of e.forms) {
      put(sq, f.sq, e, 5); put(flat, f.flat, e); if (f.toks.length > 1) put(sorted, f.sorted, e); put(core, f.core, e, 3);
      const k = f.flat[0] || '', list = byFirst.get(k) || []; list.push({f, e}); byFirst.set(k, list);
    }
    ix = {entries, sq, flat, sorted, core, byFirst, memo: new Map(), cands: [...new Set(entries.flatMap(e => e.forms).filter(f => f.raw.length === 1).map(f => f.raw[0]))]};
    indexes.set(prompt, ix);
    return ix;
  }
  // the best common answer a text matches: {entry, score, level}; exact beats fuzzy, 'maybe' hits are reported but not matched
  function lookup(prompt, f) {
    const ix = prep(prompt), memoKey = f.flat + '|' + f.sorted;
    if (ix.memo.has(memoKey)) return ix.memo.get(memoKey);
    let out = null;
    const exact = ix.flat.get(f.flat);
    if (exact) out = {entry: exact, score: 1, level: 'same', why: 'same letters'};
    else if (f.sq.length >= 5 && ix.sq.has(f.sq)) out = {entry: ix.sq.get(f.sq), score: .95, level: 'same', why: 'spacing'};
    else if (f.toks.length > 1 && ix.sorted.has(f.sorted)) out = {entry: ix.sorted.get(f.sorted), score: .97, level: 'same', why: 'word order'};
    else if (f.core.length >= 3 && ix.core.has(f.core)) out = {entry: ix.core.get(f.core), score: .95, level: 'same', why: 'same without filler words'};
    else {
      let bestHit = null;
      const firsts = new Set([f.flat[0], f.core[0], f.sound[0]]);
      for (const k of firsts) for (const {f: g, e} of ix.byFirst.get(k) || []) {
        if (Math.abs(g.len - f.len) > 3 && Math.abs(g.core.length - f.core.length) > 3) continue;
        const r = compare(f, g, ix.cands);
        if (r.level !== 'distinct' && (!bestHit || r.score > bestHit.score || (r.score === bestHit.score && e.rank < bestHit.entry.rank))) bestHit = {entry: e, score: r.score, level: r.level, why: r.why};
      }
      out = bestHit;
    }
    if (ix.memo.size > 500) ix.memo.clear();
    ix.memo.set(memoKey, out);
    return out;
  }
  const matchCommon = (prompt, f) => { const r = lookup(prompt, f); return r && r.level === 'same' ? r.entry : null; };

  // do the one-time work (prompt index, vocabulary) before it is needed, so a reveal never pauses for it
  const warm = prompt => { prep(prompt); wantVocab(); };

  const candidates = (prompt, forms = []) => [...new Set([...prep(prompt).cands, ...forms.filter(f => f.raw.length === 1).map(f => f.raw[0])])];
  const api = {candidates, warm, HIGH, LOW, fold, stem, form, normalize, compare, same, distance, typoCost, sound, lookup, matchCommon, prep, setVocab, onVocab, numberize, budget};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.krillionMatch = api;
})();
