'use strict';
// Which set piece kills CPU pairs most? Usage: node tests/deaths.js [seed] [stages]
const sim = require('../sim.js'), {mulberry} = require('./bots.js');
const seed = +process.argv[2] || 3;
const s = sim.create(Array.from({length: 12}, (_, i) => ({id: 'p' + i, cpu: true})), {random: mulberry(seed)});
const tally = {};
let c = s.course, stage = 0;
const nearest = x => {
  const feats = [...c.gates.map(g => ['gate', g.x]), ...c.movers.map(m => ['mover', m.x0]), ...c.crumbles.map(m => ['crumble', m.x]), ...c.pads.map(m => ['pad', m.x]), ...c.hazards.map(h => [h.kind, h.x ?? h.x0])];
  let best = ['start', 0], d = 1e9;
  for (const f of feats) if (f[1] <= x + 4 && x - f[1] < d) { d = x - f[1]; best = f; }
  return best[0] + '@' + Math.round(best[1]);
};
for (let i = 0; i < 60 * 80 && !s.over; i++) {
  for (const e of sim.step(s, 1 / 60)) {
    if (e.t === 'kill') { const p = s.players.find(q => q.id === e.id); const k = nearest(p.x) + ' ' + e.why; tally[k] = (tally[k] || 0) + 1; }
    if (e.t === 'stageEnd') { console.log('stage ended, finished', s.finishCount); i = 1e9; }
  }
}
console.log(Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${v}  ${k}`).join('\n'));
console.log('progress', s.pairs.map(p => Math.round(p.progress)).join(' '), 'finish', Math.round(s.course.finishX));
