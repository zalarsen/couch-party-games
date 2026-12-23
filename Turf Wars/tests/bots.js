'use strict';
// Plays whole CPU games. Usage: node tests/bots.js [games] [players...]  (default: 8, 24, 64 players)
const sim = require('../sim.js');
const {mulberry} = sim;
function play(seed, n) {
  const seats = Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, cpu: true}));
  const s = sim.create(seats, {random: mulberry(seed)});
  const t0 = Date.now(), playTicks = [];
  let ticks = 0, cur = 0;
  while (!s.over && ticks++ < 60 * 60 * 20) {
    const was = s.phase === 'play';
    sim.step(s, 1 / 60);
    if (s.phase === 'play') cur++;
    else if (was) { playTicks.push(cur); cur = 0; }
  }
  return {s, wall: Date.now() - t0, playTicks};
}
if (require.main === module) {
  const games = +process.argv[2] || 4, sizes = process.argv.slice(3).map(Number);
  let bad = 0;
  for (const n of sizes.length ? sizes : [8, 24, 64]) {
    const champs = [], roundWins = [], walls = [];
    for (let g = 1; g <= games; g++) {
      const r = play(g, n);
      if (!r.s.over) { console.log(n + 'p game', g, 'DID NOT TERMINATE'); bad++; continue; }
      if (r.playTicks.some(t => Math.abs(t - 4500) > 1)) { console.log('round length off', r.playTicks); bad++; }
      champs[r.s.champion] = (champs[r.s.champion] || 0) + 1;
      r.s.wins.forEach((w, k) => { roundWins[k] = (roundWins[k] || 0) + w; });
      walls.push(r.wall);
    }
    const T = sim.plan(n).teams, tot = champs.reduce((a, b) => a + (b || 0), 0), share = Array.from({length: T}, (_, k) => ((champs[k] || 0) / tot));
    console.log(`${n}p teams=${T} champions=${share.map(v => Math.round(v * 100) + '%').join('/')} roundWins=${Array.from({length: T}, (_, k) => roundWins[k] || 0).join('/')} wall ms/game=${Math.round(walls.reduce((a, b) => a + b, 0) / walls.length)}`);
    if (Math.max(...share) > .4 && T === 3) { console.log('  BIASED'); bad++; }
  }
  process.exit(bad ? 1 : 0);
}
module.exports = {play, mulberry};
