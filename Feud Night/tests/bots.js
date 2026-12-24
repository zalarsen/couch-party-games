'use strict';
// Plays whole games with CPU seats and reports length and fairness. Usage: node tests/bots.js [games] [players]
const sim = require('../sim.js');
function play(seed, n, quick) {
  const roster = Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, cpu: true}));
  const s = sim.create(roster, {seed, quick});
  let g = 0;
  while (s.phase !== 'over' && g++ < 200000) sim.step(s, .1);
  return s;
}
function run(games, n, quick) {
  const secs = [], wins = [0, 0], stuck = [];
  let fm = 0, fmWins = 0, sudden = 0;
  for (let g = 0; g < games; g++) {
    const s = play(g + 1, n, quick);
    if (s.phase !== 'over') { stuck.push(g + 1); continue; }
    secs.push(s.clock); wins[s.winner]++;
    if (s.fm) { fm++; if (s.fm.won) fmWins++; }
    if (s.sudden) sudden++;
  }
  secs.sort((a, b) => a - b);
  const q = f => Math.round((secs[Math.floor(f * (secs.length - 1))] || 0) / 60 * 10) / 10;
  const done = wins[0] + wins[1];
  return {n, quick: Boolean(quick), games, stuck, minutes: {p10: q(.1), median: q(.5), p90: q(.9), max: q(1)}, team0Share: +(wins[0] / (done || 1)).toFixed(2), fmWinRate: +(fmWins / (fm || 1)).toFixed(2), sudden};
}
if (require.main === module) {
  const games = +process.argv[2] || 200, only = +process.argv[3];
  let bad = false;
  for (const n of only ? [only] : [2, 4, 8]) {
    const r = run(games, n); console.log(JSON.stringify(r));
    if (r.stuck.length || r.team0Share > .58 || r.team0Share < .42) bad = true;
  }
  console.log(JSON.stringify(run(Math.min(games, 60), 4, true)));
  if (bad) { console.error('FAIL: stuck game or a team index dominates'); process.exitCode = 1; }
}
module.exports = {run, play};
