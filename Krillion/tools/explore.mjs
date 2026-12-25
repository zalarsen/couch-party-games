import {pool} from './wd.mjs';
const P = JSON.parse(process.argv[2]);
for (const [name, pat] of Object.entries(P)) {
  try { const r = await pool(pat, 120); console.log('\n## ' + name + ' (' + r.length + ')\n' + r.slice(0, 40).map(x => x.label + (x.aliases.length ? ' [' + x.aliases.slice(0, 2).join('/') + ']' : '') + ' ' + x.sl).join(' | ')); }
  catch (e) { console.log('\n## ' + name + ' ERR ' + e.message.slice(0, 100)); }
}
