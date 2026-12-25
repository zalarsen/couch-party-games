// Prints the English label of Wikidata ids so pool definitions can be checked. node tools/verify-q.mjs Q11424 Q8261 ...
import {sparql} from './wd.mjs';
const ids = process.argv.slice(2).map(q => 'wd:' + q).join(' ');
const r = await sparql(`SELECT ?q ?l ?d WHERE { VALUES ?q { ${ids} } ?q rdfs:label ?l . FILTER(lang(?l)="en") OPTIONAL { ?q schema:description ?d . FILTER(lang(?d)="en") } }`);
for (const b of r.results.bindings) console.log(b.q.value.split('/').pop(), b.l.value, '-', (b.d?.value || '').slice(0, 60));
