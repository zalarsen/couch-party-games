'use strict';
// Plays whole CPU games and reports how the stages go. Usage: node tests/bots.js [games] [players]
const sim = require('../sim.js');
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function play(seed, n, opts = {}) {
  const seats = Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, cpu: true}));
  const s = sim.create(seats, {random: mulberry(seed)});
  const stages = [], t0 = Date.now();
  let guard = 0;
  while (s.phase !== 'over' && guard++ < 400000) {
    const ev = sim.step(s, 1 / 30);
    for (const e of ev) if (e.t === 'stageEnd') stages.push({stage: s.stage, secs: Math.round(s.t), finished: s.finishCount, pairs: s.pairs.filter(p => !p.out || p.elimStage === s.stage).length, cut: s.cut.length});
    if (s.clock > 3000) break;
  }
  return {s, stages, wall: Date.now() - t0};
}
if (require.main === module) {
  const games = +process.argv[2] || 5, only = +process.argv[3];
  for (const n of only ? [only] : [4, 12, 40]) {
    const rows = [];
    for (let g = 1; g <= games; g++) { const r = play(g, n); rows.push({over: r.s.over, clock: Math.round(r.s.clock), stages: r.stages.length, wall: r.wall, detail: r.stages.map(x => `${x.finished}/${x.pairs}f@${x.secs}s`).join(' ')}); }
    console.log(n + 'p', 'finished', rows.filter(r => r.over).length + '/' + rows.length, 'clock', rows.map(r => r.clock).join(','), 'wall ms', rows.map(r => r.wall).join(','));
    console.log('  ', rows[0].detail);
  }
}
module.exports = {play, mulberry};
