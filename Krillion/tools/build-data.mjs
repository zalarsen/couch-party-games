// Builds ../cards.js from hand-written prompt files plus Wikidata pools (CC0). Run: node Krillion/tools/build-data.mjs [--dropped] [--heads]
// Every shipped prompt must have at least MIN distinct common answers (aliases do not count); prompts that cannot reach it are dropped and logged.
// Wikidata answers are cached in $KRILLION_CACHE (default: the session scratchpad), never in the repo. See ../DATA-SOURCES.md.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {pool as fetchPool} from './wd.mjs';
import {POOLS} from './pools.mjs';
import {unsafe} from './safety.mjs';
import {SETS as base} from './hand-base.mjs';
import {SETS as setA} from './hand-a.mjs';
import {SETS as setB} from './hand-b.mjs';
import {SETS as setC} from './hand-c.mjs';
import {SETS as setD} from './hand-d.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const match = createRequire(import.meta.url)('../match.js');
const {form, compare} = match;
const log = [];
const note = s => log.push(s);

// ---------- rules ----------
const MIN = 100, MAX = 300, POOL_MAX = 125, ALIASES = 4, FLOOR = Number(process.env.FLOOR || 35), PROPER_FLOOR = 28;
const DROP_PROMPTS = new Set(['A famous superhero', 'A famous Mary', 'A famous Jennifer', 'A social media influencer type', 'A part of the body that starts with H', 'A thing a baseball player does', 'Something that is round and flat', 'Something with strings', 'Something with keys', 'A thing a coach yells']);
const CATEGORY_RENAME = {school2: 'school', tv: 'movies', creatures: 'nature'};
const POLITICAL = /\b(stalin|mao|mussolini|saddam|gaddafi|bin laden|osama|pol pot|kim jong|lenin|franco|mugabe|duterte|erdogan|netanyahu|assad|khomeini|khamenei|castro|maduro|xi jinping|goebbels|himmler|mengele|eichmann|pinochet|marx|engels)\b/i;
const bad = s => unsafe(s) || POLITICAL.test(s);

// ---------- parsing ----------
// a name with a question mark is an unfinished note, never an answer
const parseList = text => text.split(',').map(chunk => chunk.split('=').map(s => s.trim()).filter(Boolean)).filter(n => n.length && !/\?/.test(n[0])).map(n => n.filter(a => !/\?/.test(a)));
function parseTxt(file) {
  const out = [];
  if (!fs.existsSync(path.join(here, file))) return out;
  for (const line of fs.readFileSync(path.join(here, file), 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#') || line.startsWith('@')) continue;
    const [cat, text, list, opts = ''] = line.split(' | ').map(s => s.trim());
    out.push({cat, text, list, opts});
  }
  return out;
}

// ---------- the sources, merged by prompt text ----------
const defs = new Map();   // lowercase prompt -> {cat, text, entries, pools, block, max, split}
function register(cat, text, {entries = [], pools = '', block = [], max, split = true, cap, stop} = {}) {
  cat = CATEGORY_RENAME[cat] || cat;
  const key = text.toLowerCase();
  if (DROP_PROMPTS.has(text)) return;
  if (bad(text)) { note('DROPPED prompt (safety): ' + text); return; }
  const d = defs.get(key) || {cat, text, entries: [], pools: [], block: [], split, max, cap};
  d.entries.push(...entries);
  if (pools) d.pools.push(pools);
  d.block.push(...block);
  d.max = d.max || max; d.cap = d.cap || cap; d.stop = d.stop || stop;
  defs.set(key, d);
}
const optList = (opts, name) => (new RegExp(name + '=([^|]*)').exec(opts)?.[1] || '').split(';').map(s => s.trim()).filter(Boolean);
// Review pass (tools/rev-*.txt): hand-ranked heads that win over every older source, plus removals, renames and category moves.
const revRemove = new Map(), revRename = new Map();   // prompt (lowercase) -> Set(flat) / {text, cat}
const revFiles = fs.readdirSync(here).filter(f => /^rev-.*\.txt$/.test(f) && !/^rev-(remove|rename|specs)/.test(f)).sort();
for (const f of revFiles) for (const r of parseTxt(f)) register(r.cat, r.text, {entries: parseList(r.list), block: optList(r.opts, 'block'), cap: Number(optList(r.opts, 'cap')[0]) || undefined, stop: optList(r.opts, 'stop')[0]});
for (const r of parseTxt('rev-remove.txt')) for (const e of r.list.split(';')) { const k = r.text.toLowerCase(); if (!revRemove.has(k)) revRemove.set(k, new Set()); revRemove.get(k).add(form(e.trim()).flat); }
for (const r of parseTxt('rev-rename.txt')) revRename.set(r.text.toLowerCase(), {text: r.list, cat: r.opts});   // old prompt | new prompt | new category (blank keeps)
for (const [cat, rows] of Object.entries(base)) for (const [text, list, max] of rows) register(cat, text, {entries: parseList(list), max, split: false});
for (const group of [setA, setB, setC, setD]) for (const [cat, rows] of Object.entries(group)) for (const [text, list] of rows) register(cat, text, {entries: parseList(list)});
for (const f of ['hand-e.txt', 'hand-f.txt', 'hand-g.txt', 'hand-h.txt']) for (const r of parseTxt(f)) register(r.cat, r.text, {entries: parseList(r.list), block: optList(r.opts, 'block')});

// data-driven specs: cat | text | pools (a+b+@named) | seed | opts (block=a;b)
const namedSeeds = {};
const specLines = [];
for (const f of ['data-specs.txt', 'deep-specs.txt', 'rev-specs.txt']) {
  if (!fs.existsSync(path.join(here, f))) continue;
  for (const line of fs.readFileSync(path.join(here, f), 'utf8').split('\n')) if (line.trim() && !line.startsWith('#')) specLines.push(line);
}
for (const line of specLines) if (line.startsWith('@')) { const [name, list] = line.split(' = '); namedSeeds[name.trim()] = parseList(list); }
for (const line of specLines) {
  if (line.startsWith('@')) continue;
  const [cat, text, pools, seed = '', opts = ''] = line.split(' | ').map(s => s.trim());
  if (/\{L\}/.test(text)) continue;   // "starts with" prompts cannot reach 100 per letter
  register(cat, text, {pools, entries: seed ? seed.split('+').flatMap(part => part.startsWith('@') ? (namedSeeds[part.trim()] || (note('UNRESOLVED seed ' + part), [])) : parseList(part)) : [], block: optList(opts, 'block'), cap: Number(optList(opts, 'cap')[0]) || undefined});
}
// deep hand-written lists, in popularity order: cat | prompt | list | block=a;b
for (const f of fs.readdirSync(here).filter(f => /^deep-.*\.txt$/.test(f) && f !== 'deep-specs.txt').sort()) for (const r of parseTxt(f)) register(r.cat, r.text, {entries: parseList(r.list), block: optList(r.opts, 'block')});

// Review pass top-ups (tools/top-*.txt): extra tail answers appended after every other source.
for (const f of fs.readdirSync(here).filter(f => /^top-.*\.txt$/.test(f)).sort()) for (const r of parseTxt(f)) register(r.cat, r.text, {entries: parseList(r.list), block: optList(r.opts, 'block')});

// ---------- Wikidata pools ----------
const TAXON = new Set(['bird', 'mammal', 'reptile', 'insect', 'dinosaur', 'amphibian', 'fish']);
const looksLatin = s => /^[A-Z][a-z]+( [a-z]+){1,2}$/.test(s) || /^[A-Z][a-z]+ [A-Z]\. /.test(s);
const ascii = s => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[ßđłø]/g, c => ({'ß': 'ss', 'đ': 'd', 'ł': 'l', 'ø': 'o'}[c]));
const simpleName = (s, words = 3) => /^[A-Za-z0-9][A-Za-z0-9 '\-\.&:!,]{1,34}$/.test(s) && !/[,:!]/.test(s) && s.split(' ').length <= words && !/\b(family|genus|species|order|list|disambiguation|group|class)\b/i.test(s);
// Geographic and named-thing pools take no Wikidata aliases (they are mostly codes, historic names and translations); the hand seeds carry the nicknames.
const NO_ALIAS = new Set(['cheese', 'country', 'countryEurope', 'countryAsia', 'countryAfrica', 'countrySAmerica', 'capital', 'usstate', 'canprov', 'river', 'mountain', 'island', 'nationalpark', 'constellation', 'continent', 'ocean', 'sea', 'language', 'currency', 'color', 'element']
  .concat(Object.keys(POOLS).filter(k => k.startsWith('city') || (POOLS[k].proper && !POOLS[k].human))));
// Systematic Wikidata junk filters (tail quality). Applied to every pool item before it can become a candidate.
const CATEGORY_WORD = {fruit: 'fruit', vegetable: 'vegetable', nut: 'nut', herb: 'herb', spice: 'spice', cheese: 'cheese', pasta: 'pasta', bread: 'bread', dessert: 'dessert', cake: 'cake', soup: 'soup', sandwich: 'sandwich', candy: 'candy', cereal: 'cereal', pastry: 'pastry', biscuit: 'biscuit', sauce: 'sauce', meat: 'meat', mushroom: 'mushroom', berry: 'berry', dog: 'dog', cat: 'cat', bird: 'bird', mammal: 'mammal', reptile: 'reptile', insect: 'insect', fish: 'fish', gem: 'gem', mineral: 'mineral', dance: 'dance', instrument: 'instrument', toy: 'toy', hat: 'hat', shoe: 'shoe', furniture: 'furniture', vehicle: 'vehicle', color: 'color', sport: 'sport', genre: 'music'};
const GENERIC = /^(homely|inedible|edible|winter|summer|spring|autumn|wild|common|local|garden|domestic|dried|fresh|raw|cooked|sweet|sour|bitter|small|large|big|little|giant|red|green|yellow|blue|black|white|brown|orange|pink|purple|grey|gray|early|late|old|new|ancient|traditional|regional|national|native|minor|major|various|other|mixed|generic|processed|tropical|exotic|cultivated|heirloom|hybrid|medicinal|ornamental|culinary|industrial|commercial|nutritional|artificial|natural|synthetic|solid|liquid|hard|soft|fried|baked|boiled|grilled|roasted|smoked|canned|frozen|filled|stuffed|flavored|flavoured|plain|simple|special|popular|famous|typical|standard|basic|classic|modern|western|eastern|northern|southern|asian|african|european|american|chinese|japanese|indian|french|german|italian|spanish|british|english|russian|mexican|turkish|greek|korean|thai)$/i;
const FOR_PHRASE = /\b(for|of|in|with|from|and|or|on|to|by)\b/i;
const NONWORD = /[^aeiouy]{6,}|^[^aeiouy]+$|(.)\1\1/i;   // no vowel structure, long consonant runs, triple letters
// true when this Wikidata label is a descriptive phrase / class / odd token instead of a thing
function junkLabel(label, poolName, def, sl, proper) {
  const w = label.toLowerCase().split(' '), cat = CATEGORY_WORD[poolName];
  if (/[^A-Za-z0-9 '\-\.&]/.test(label)) return true;          // non-ASCII leftovers, brackets, punctuation
  if (proper) return false;                                       // proper nouns (places, people, titles) keep their digits and acronyms
  if (/\d/.test(label) && !def.human) return true;                 // digits are rarely meaningful in a common-noun name
  if (NONWORD.test(label.replace(/[ '\-\.]/g, ''))) return true;
  if (w.length > 1 && FOR_PHRASE.test(label) && !proper && !def.human) return true;   // "fruit for processing", "bread of the day"
  if (cat && w.length > 1 && w.includes(cat) && (GENERIC.test(w[0]) || w[0] === cat) && sl < 90) return true;   // "winter fruit", "inedible fruit"
  if (cat && w.length === 1 && w[0] === cat) return true;                                                  // the class itself
  if (!proper && !def.human && w.length > 1 && GENERIC.test(w[0]) && GENERIC.test(w[1])) return true;
  if (!proper && !def.human && w.length === 1 && /(idae|inae|ales|aceae|oidea|ini|phyta|mycota|ota|opsis|odon|saurus|ites)$/i.test(label)) return true;   // taxon ranks and genus names
  return false;
}
const junkAlias = s => s.length < 4 || / of /i.test(s) || /(\bfruit|\btree|\bplant|as food|PDO|PGI|AOC|\bDOP)$/i.test(s) || /^[A-Z0-9 ]+$/.test(s) || /^the /i.test(s);
function itemNames(item, name, def) {
  const proper = def.proper, human = def.human;
  const label = ascii(item.label);
  if (/\(.*\)/.test(label) || /\d{3,}/.test(label)) return null;
  if (item.en === false) return null;   // no English Wikipedia article: not a thing English speakers know
  if (junkLabel(label, name, def, item.sl, proper)) return null;
  const aliases = [];   // review pass: Wikidata aliases were mostly noise (translations, 'as food' glosses); real aliases are hand-written
  const names = [label, ...aliases].filter(s => simpleName(s, human ? 4 : 3) && !looksLatin(s) && !/\b(PDO|PGI|AOC|DOP)\b/.test(s));
  if (!names.length || names[0] !== label) return null;
  if (TAXON.has(name) && /-/.test(names[0])) return null;
  if (TAXON.has(name) && looksLatin(item.label)) return null;
  const fix = s => proper ? s : s.toLowerCase();
  const out = names.slice(0, 3).map(fix);
  if (human) { const parts = label.split(' '), last = parts.at(-1); if (parts.length > 1 && last.length >= 4 && /^[A-Z]/.test(last)) out.splice(1, 0, last); }
  return out.slice(0, 3);
}
// Person pools whose occupation tags pull in actors, politicians and writers (a basketball pool with Michael Crichton): hand lists only.
const NO_POOL = new Set(['basketballer', 'tennisplayer', 'nflplayer', 'baseballer', 'footballer', 'hockeyplayer', 'golfer', 'painter', 'scientist', 'writer', 'director', 'racer', 'inventor', 'mathematician', 'composer', 'singer', 'actor', 'rapper', 'comedian', 'landmark', 'museum']);
const poolCache = new Map();
async function getPool(name) {
  if (poolCache.has(name)) return poolCache.get(name);
  const def = POOLS[name];
  if (NO_POOL.has(name)) { poolCache.set(name, []); return []; }
  if (!def) { note('UNKNOWN POOL ' + name + ' (ignored)'); poolCache.set(name, []); return []; }
  let items = [];
  try { items = await fetchPool(def.p, name.startsWith('city') ? 150 : name === 'country' ? 230 : 500); } catch (e) { note('POOL FAILED ' + name + ': ' + e.message.slice(0, 80)); }
  const out = items.map(it => ({sl: it.sl, proper: !!def.proper, names: itemNames(it, name, def)})).filter(x => x.names);
  poolCache.set(name, out);
  return out;
}

// ---------- dedupe with the real matcher, fast ----------
class Seen {
  constructor() { this.flat = new Set(); this.sorted = new Set(); this.core = new Set(); this.by = new Map(); }
  has(f) {
    if (this.flat.has(f.flat) || (f.toks.length > 1 && this.sorted.has(f.sorted)) || (f.core.length >= 3 && this.core.has(f.core))) return true;
    for (const g of this.by.get(f.flat[0]) || []) if (Math.abs(g.len - f.len) <= 3 && compare(f, g).level === 'same') return true;
    return false;
  }
  add(f) {
    this.flat.add(f.flat); this.sorted.add(f.sorted); if (f.core.length >= 3) this.core.add(f.core);
    const list = this.by.get(f.flat[0]) || []; list.push(f); this.by.set(f.flat[0], list);
  }
}
// Unsafe names, duplicates and aliases that collide with another answer are dropped; the safety rejects are returned so they ship as the prompt's block list.
function clean(entries, {split = true, limit = MAX, block = []} = {}) {
  const seen = new Seen(), out = [], rejected = new Set();
  const blocked = block.map(b => form(b).flat);
  const queue = [];
  for (const names of entries) {
    if (split && names.length > 3) { queue.push(names.slice(0, 3)); for (const extra of names.slice(3)) queue.push([extra]); } else queue.push(names);
  }
  for (const names of queue) {
    const ok = n => {
      if (n.length > 30 || /[,<>@#$%^*_=|\\\[\]{}~`]/.test(n) || /^[^a-z0-9]/i.test(n) || !form(n).flat) return false;
      if (bad(n) || blocked.includes(form(n).flat)) { rejected.add(n.toLowerCase()); return false; }
      return true;
    };
    const good = names.filter(ok);
    if (!good.length || good[0] !== names[0]) continue;
    const f0 = form(good[0]);
    if (seen.has(f0)) continue;
    seen.add(f0);
    const kept = [good[0]], flats = [f0.flat];
    for (let i = 1; i < good.length && kept.length <= ALIASES; i++) {
      const f = form(good[i]);
      if (flats.includes(f.flat) || seen.has(f)) continue;
      seen.add(f); flats.push(f.flat); kept.push(good[i]);
    }
    out.push(kept);
    if (out.length >= limit) break;
  }
  return {out, rejected: [...rejected]};
}

// Seed entries (hand-ranked) first, then pool items by sitelink count; pool items also lend aliases to seeds that name the same thing.
const POOLDUMP = !!process.env.POOLDUMP; let poolDump = [];
async function candidates(poolSpec, seeds) {
  const items = [];
  for (const part of poolSpec.split('+').filter(Boolean)) {
    if (part.startsWith('@')) { for (const e of namedSeeds[part] || []) items.push({sl: 0, names: e}); continue; }
    items.push(...await getPool(part));
  }
  items.sort((a, b) => b.sl - a.sl);
  const entries = seeds.map(s => s.slice());
  const byFlat = new Map();
  for (const it of items) for (const n of it.names) if (it.sl > 0 && !byFlat.has(form(n).flat)) byFlat.set(form(n).flat, it);
  for (const e of entries) {
    const hit = byFlat.get(form(e[0]).flat);
    void hit;   // review pass: pool items no longer lend aliases to seeds
  }
  const seedFlats = new Set(entries.flat().map(n => form(n).flat));
  for (const it of items) {
    if (it.sl > 0 && it.sl < (it.proper ? PROPER_FLOOR : FLOOR)) continue;   // obscure tail items are noise
    if (it.names.some(n => seedFlats.has(form(n).flat))) continue;
    entries.push(it.names.slice(0, 2));
    if (POOLDUMP) poolDump.push(it.names[0]);
  }
  return entries;
}

const GENERIC_ALIAS = new Set('food animal bug insect fish candy drink thing stuff bird fruit vegetable meat dessert snack toy car vehicle sport game place person music song movie pet creature plant tree flower candy sweets treat meal'.split(' ').map(w => form(w).flat));
const STRICT_ALIAS = new Set(['silly', 'worst', 'life', 'everyday', 'words']);
const trueSynonym = (a, b) => { const A = form(a), B = form(b); return A.toks.some(t => B.tokSet.has(t)) || compare(A, B).level !== 'distinct'; };
// ---------- assemble ----------
const sets = {};   // category -> [[text, entries, max, block]]
const dropped = [], tails = [];
const GLOBAL_JUNK = /\bas food\b|\bpat$|\bflesh\b|\bmeat\b.*\bmeat\b/i;
for (const d of defs.values()) {
  const ren = revRename.get(d.text.toLowerCase());
  if (ren) { d.text = ren.text; if (ren.cat) d.cat = ren.cat; }
  let entries = d.entries;
  if (d.pools.length) { poolDump = []; entries = await candidates(d.pools.join('+'), entries); if (POOLDUMP) fs.appendFileSync(process.env.POOLDUMP, `## ${d.text} (${poolDump.length}) :: ${poolDump.join(', ')}\n`); }
  if (d.stop) { const at = entries.findIndex(e => form(e[0]).flat === form(d.stop).flat); if (at > 0) entries = entries.slice(0, at); }
  const gone = revRemove.get(d.text.toLowerCase()), goneAll = revRemove.get('*');
  const dead = n => GLOBAL_JUNK.test(n) || gone?.has(form(n).flat) || goneAll?.has(form(n).flat);
  entries = entries.map(e => e.filter((n, i) => i === 0 || !dead(n))).filter(e => !dead(e[0]));
  // aliases must be true synonyms or spelling variants, never a category member (spider=bug, pizza=food): generic category words are never aliases,
  // and in the loose silly/worst/life lists an alias must share a word with its answer or be a synonym the matcher knows
  entries = entries.map(e => [e[0], ...e.slice(1).filter(a => !GENERIC_ALIAS.has(form(a).flat) && (!STRICT_ALIAS.has(d.cat) || trueSynonym(e[0], a)))]);
  const {out, rejected} = clean(entries, {split: d.split, block: d.block, limit: d.cap || (d.pools.length ? POOL_MAX : MAX)});
  if (out.length < MIN) { dropped.push(`${d.cat} | ${d.text} (${out.length})`); continue; }
  if (process.env.TAILS) tails.push(`## ${d.cat} | ${d.text} (${out.length}) :: ${out.slice(-40).map(e => e[0]).join(', ')}`);
  (sets[d.cat] ||= []).push([d.text, out, d.max, [...new Set([...d.block, ...rejected])].filter(b => b.length <= 30).slice(0, 40)]);
}

if (process.env.TAILS) fs.writeFileSync(process.env.TAILS, tails.join('\n') + '\n');
// Cross-prompt alias audit: an alias that is a popular answer of its own in 3+ other prompts and is not a spelling/short form of its answer is a category member
// or a neighbour (turtle=tortoise, mouse=rat, washing machine=dryer), never a synonym. Real synonyms share a word, a prefix, or are known to the matcher.
{
  const mains = new Map();
  for (const rows of Object.values(sets)) for (const [, entries] of rows) for (const e of entries) { const k = form(e[0]).flat; mains.set(k, (mains.get(k) || 0) + 1); }
  const KEEP = new Set(['soccer|football', 'bbq|barbecue', 'barbecue|bbq', 'jello|jelly', 'jelly|jello', 'jam|jelly']);
  const related = (a, b) => { const A = form(a), B = form(b); return A.toks.some(t => B.tokSet.has(t)) || compare(A, B).level !== 'distinct' || (A.flat.length >= 3 && B.flat.startsWith(A.flat)) || (B.flat.length >= 3 && A.flat.startsWith(B.flat)) || KEEP.has(a + '|' + b); };
  let cut = 0;
  for (const rows of Object.values(sets)) for (const row of rows) row[1] = row[1].map(e => [e[0], ...e.slice(1).filter(a => { const bad = !related(e[0], a) && (mains.get(form(a).flat) || 0) >= 3; if (bad) { cut++; note('ALIAS CUT ' + row[0] + ' | ' + e[0] + '=' + a); } return !bad; })]);
  note('aliases cut by the cross-prompt audit: ' + cut);
}
// ---------- write ----------
const lines = [];
for (const [cat, rows] of Object.entries(sets)) {
  lines.push(`    ${cat}: [`);
  for (const [text, entries, max, block] of rows) {
    const longest = Math.max(...entries.flat().map(n => n.length));
    const m = max || (longest > 28 ? 40 : 0);
    lines.push(`      [${JSON.stringify(text)}, ${JSON.stringify(entries.map(e => e.join('=')).join(','))}, ${m}${block.length ? ', ' + JSON.stringify(block.join(',')) : ''}],`);
  }
  lines.push('    ],');
}
const out = `'use strict';

// GENERATED by tools/build-data.mjs from tools/*.txt|mjs (hand-written) and Wikidata (CC0). Do not edit by hand; see DATA-SOURCES.md.
// Each prompt ships its common answers, best first: "pop=soda=cola" means the answer "pop" also accepts "soda" and "cola".
// Every prompt has at least ${MIN} distinct answers. The third field is the max answer length (0 = default), the fourth the prompt's block list: strings that were rejected
// by the safety filter or by hand and must never be a common answer. Lists are decoded on first use so the lobby loads fast.
// Family-safe and global-friendly. Answers must not contain commas.
(() => {
  const SETS = {
${lines.join('\n')}
  };
  const decode = list => list.split(',').map(entry => {
    const names = entry.split('=');
    return {a: names[0], aliases: names.slice(1)};
  });
  const PROMPTS = [];
  let n = 0;
  for (const [category, rows] of Object.entries(SETS)) {
    for (const [text, list, max, block] of rows) {
      const p = {id: 'p' + String(++n).padStart(3, '0'), text, category, max: max || 32, list, block: block ? block.split(',') : []};
      Object.defineProperty(p, 'common', {enumerable: true, configurable: true, get() { const v = decode(list); Object.defineProperty(p, 'common', {value: v, enumerable: true}); return v; }});
      PROMPTS.push(p);
    }
  }

  const api = {PROMPTS, CATEGORIES: Object.keys(SETS), CREDITS: 'Prompts and answer lists: hand-written, plus Wikidata (CC0) for names, aliases and ranking. Details in DATA-SOURCES.md.'};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.krillionCards = api;
})();
`;
fs.writeFileSync(path.join(here, '..', 'cards.js'), out);
const total = Object.values(sets).reduce((a, r) => a + r.length, 0);
console.log(log.join('\n'));
console.log('\nDROPPED (fewer than ' + MIN + ' answers): ' + dropped.length + (process.argv.includes('--dropped') ? '\n' + dropped.join('\n') : ''));
console.log(`\n${total} prompts, ${(out.length / 1024).toFixed(0)} KB`);
for (const [cat, rows] of Object.entries(sets)) console.log(cat.padEnd(12), rows.length);
if (process.argv.includes('--heads')) {
  const heads = Object.entries(sets).flatMap(([cat, rows]) => rows.map(([text, entries]) => `${cat} | ${text} (${entries.length}) | ${entries.slice(0, 20).map(e => e[0]).join(', ')}`));
  fs.writeFileSync(process.env.KRILLION_HEADS || path.join(process.env.KRILLION_CACHE || '/private/tmp/claude-501/s/744803059063/scratchpad/krillion-data', 'heads.txt'), heads.join('\n'));
}
