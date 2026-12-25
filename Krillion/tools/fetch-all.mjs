import {pool} from './wd.mjs';
import {POOLS} from './pools.mjs';
for (const [k, v] of Object.entries(POOLS)) { try { const r = await pool(v.p, k.startsWith('city') || k === 'country' || k==='dog' || k==='cat' ? 150 : 200); console.log(k, r.length); } catch (e) { console.log(k, 'ERR', e.message.slice(0, 90)); } }
