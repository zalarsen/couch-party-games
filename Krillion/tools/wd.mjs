// Cached Wikidata SPARQL fetches (CC0 data). Cache lives outside the repo.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
export const CACHE = process.env.KRILLION_CACHE || '/private/tmp/claude-501/s/744803059063/scratchpad/krillion-data';
fs.mkdirSync(CACHE, {recursive: true});
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function sparql(query) {
  const file = path.join(CACHE, 'wd-' + crypto.createHash('sha1').update(query).digest('hex').slice(0, 16) + '.json');
  if (fs.existsSync(file)) { const cached = JSON.parse(fs.readFileSync(file, 'utf8')); if (cached.failed) throw new Error('cached failure (delete ' + file + ' to retry)'); return cached; }
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query), {headers: {'User-Agent': 'KrillionGameDataBuilder/1.0 (hobby party game list builder)', Accept: 'application/sparql-results+json'}});
    const text = await res.text();
    if (res.ok && text.startsWith('{')) { fs.writeFileSync(file, text); await sleep(600); return JSON.parse(text); }
    if (res.status === 429 || res.status >= 500) { await sleep(4000 * (attempt + 1)); continue; }
    throw new Error('SPARQL ' + res.status + ': ' + text.slice(0, 200));
  }
  fs.writeFileSync(file, '{"failed":true}');
  throw new Error('SPARQL failed: ' + query.slice(0, 120));
}

// Items matching a SPARQL fragment that binds ?item, best known first (sitelink count). Two cheap queries (rank, then labels and aliases) beat one clever one.
export async function pool(pattern, limit = 300) {
  const ranked = await sparql(`SELECT ?item ?sl WHERE { ${pattern} ?item wikibase:sitelinks ?sl . } ORDER BY DESC(?sl) LIMIT ${limit}`);
  const rows = ranked.results.bindings.map(b => ({qid: b.item.value.split('/').pop(), sl: Number(b.sl.value)}));
  const info = new Map();
  for (let i = 0; i < rows.length; i += 100) {
    const ids = rows.slice(i, i + 100).map(r => 'wd:' + r.qid).join(' ');
    const data = await sparql(`SELECT ?item ?l (GROUP_CONCAT(DISTINCT ?al; separator="|") AS ?als) WHERE { VALUES ?item { ${ids} } ?item rdfs:label ?l . FILTER(lang(?l) = "en") OPTIONAL { ?item skos:altLabel ?al . FILTER(lang(?al) = "en") } } GROUP BY ?item ?l`);
    for (const b of data.results.bindings) info.set(b.item.value.split('/').pop(), {label: b.l.value, aliases: (b.als?.value || '').split('|').filter(Boolean)});
  }
  // English Wikipedia article present? (only for items popular enough to matter; the rest never ship)
  const en = new Set();
  const cand = rows.filter(r => r.sl >= 12);
  for (let i = 0; i < cand.length; i += 150) {
    const ids = cand.slice(i, i + 150).map(r => 'wd:' + r.qid).join(' ');
    try {
      const data = await sparql(`SELECT ?item WHERE { VALUES ?item { ${ids} } ?s schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> . }`);
      for (const b of data.results.bindings) en.add(b.item.value.split('/').pop());
    } catch (e) { for (const r of cand.slice(i, i + 150)) en.add(r.qid); }   // endpoint trouble: do not punish items
  }
  return rows.filter(r => info.has(r.qid)).map(r => ({...r, ...info.get(r.qid), en: en.has(r.qid)}));
}
