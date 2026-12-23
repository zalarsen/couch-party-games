'use strict';
// Plays whole CPU matches and reports round lengths and which bot strategy wins. Usage: node tests/bots.js [games] [players]
const sim = require('../sim.js');
function play(seed, n) {
  const seats = Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, cpu: true}));
  const s = sim.create(seats, {random: sim.mulberry(seed)});
  const wins = {}, t0 = Date.now();
  let guard = 0, fell = 0, meteors = 0;
  while (!s.over && guard++ < 60 * 60 * 20) {
    for (const e of sim.step(s, 1 / 60)) {
      if (e.t === 'roundEnd') { const w = s.byId.get(e.winner); wins[w.ai.strat] = (wins[w.ai.strat] || 0) + 1; }
      if (e.t === 'fall') fell++;
      if (e.t === 'meteor') meteors++;
    }
  }
  return {s, wins, fell, meteors, wall: Date.now() - t0};
}
if (require.main === module) {
  const games = +process.argv[2] || 6, only = +process.argv[3], total = {};
  for (const n of only ? [only] : [8, 24, 64]) {
    const times = [], wins = {}; let wall = 0, ok = 0, met = 0;
    for (let g = 1; g <= games; g++) {
      const r = play(g, n); if (r.s.over) ok++;
      times.push(...r.s.times); wall += r.wall; met += r.meteors;
      for (const k in r.wins) { wins[k] = (wins[k] || 0) + r.wins[k]; total[k] = (total[k] || 0) + r.wins[k]; }
    }
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    console.log(`${n}p terminated ${ok}/${games} avg round ${avg.toFixed(1)}s min ${Math.min(...times)} max ${Math.max(...times)} meteors/match ${(met / games).toFixed(1)} wall/match ${Math.round(wall / games)}ms wins`, JSON.stringify(wins));
  }
  console.log('all wins', JSON.stringify(total));
}
module.exports = {play};
