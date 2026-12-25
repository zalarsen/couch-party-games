// Fetches (and caches) each pool and prints its size and head. node tools/probe.mjs name1 name2 ... | node tools/probe.mjs all
import {POOLS} from './pools.mjs';
import {pool} from './wd.mjs';
const names = process.argv[2] === 'all' ? Object.keys(POOLS) : process.argv.slice(2);
for (const n of names) {
  try {
    const items = await pool(POOLS[n].p, 500);
    console.log(`${n}: ${items.length} items, sl>=20: ${items.filter(i => i.sl >= 20).length} | ${items.slice(0, 24).map(i => i.label).join(', ')}`);
  } catch (e) { console.log(`${n}: FAILED ${e.message.slice(0, 80)}`); }
}
