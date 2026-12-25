// Matcher evaluation on the hand-labeled pairs in matcher-eval.txt (S same, D different, M debatable). Run: node Krillion/tests/matcher-eval.js [-v]
// Exports run() for sim.test.js. Precision is measured on automatic merges only: a false merge (a D or M pair that merges) is the worst error.
const fs = require('node:fs');
const path = require('node:path');
const sim = require('../sim.js');

function load() {
  return fs.readFileSync(path.join(__dirname, 'matcher-eval.txt'), 'utf8').split('\n').filter(l => /^[SDM] \|/.test(l)).map(l => { const [label, a, b, prompt] = l.split(' | ').map(x => x.trim()); return {label, a, b, prompt}; });
}
function run() {
  const pairs = load(), out = {pairs: pairs.length, S: 0, D: 0, M: 0, tp: 0, fp: 0, maybeS: 0, missS: [], falseMerges: [], maybeOnD: 0, maybeOnM: 0};
  for (const p of pairs) {
    const P = p.prompt && sim.cards.PROMPTS.find(x => x.text === p.prompt), A = sim.form(p.a), B = sim.form(p.b);
    if (p.prompt && !P) throw new Error('unknown prompt in eval: ' + p.prompt);
    const r = sim.compare(A, B, P ? sim.candidates(P, [A, B]) : undefined);
    out[p.label]++;
    if (p.label === 'S') { if (r.level === 'same') out.tp++; else { if (r.level === 'maybe') out.maybeS++; out.missS.push(`${p.a} | ${p.b} (${r.level} ${r.score.toFixed(2)})`); } }
    else { if (r.level === 'same') { out.fp++; out.falseMerges.push(`${p.label} ${p.a} | ${p.b} (${r.why})`); } else if (r.level === 'maybe') out['maybeOn' + p.label]++; }
  }
  out.precision = out.tp / (out.tp + out.fp);
  out.recall = out.tp / out.S;
  return out;
}
module.exports = {run, load};
if (require.main === module) {
  const r = run();
  console.log(`${r.pairs} labeled pairs (${r.S} same, ${r.D} different, ${r.M} debatable)`);
  console.log(`auto-merge precision ${(r.precision * 100).toFixed(2)}% (${r.tp} correct merges, ${r.fp} false merges), recall ${(r.recall * 100).toFixed(1)}% (${r.maybeS} more flagged "maybe")`);
  console.log(`"maybe" hints on different pairs: ${r.maybeOnD}, on debatable pairs: ${r.maybeOnM}`);
  if (process.argv.includes('-v')) { console.log('FALSE MERGES:\n' + r.falseMerges.join('\n')); console.log('MISSED:\n' + r.missS.join('\n')); }
}
