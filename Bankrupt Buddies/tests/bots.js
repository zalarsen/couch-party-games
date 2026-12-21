'use strict';
// Plays whole games with CPU seats and reports length and fairness. Usage: node tests/bots.js [games] [players]
const sim = require('../sim.js');
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function play(seed, n, profiles) {
  const seats = Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, cpu: true, profile: profiles ? profiles[i % profiles.length] : undefined}));
  const s = sim.create(seats, {random: mulberry(seed)});
  let guard = 0;
  while (!(s.over && s.phase === 'over') && s.clock < 1800) { sim.step(s, 0.1); if (++guard > 40000) break; }
  return s;
}
function run(games, n, profiles) {
  const wins = {}, secs = [], rounds = [], stuck = [], played = {}, firstWins = [];
  for (let g = 0; g < games; g++) {
    const s = play(g + 1, n, profiles);
    if (!s.over) { stuck.push(g + 1); continue; }
    secs.push(s.clock); rounds.push(s.round);
    for (const w of s.winners) wins[w] = (wins[w] || 0) + 1 / s.winners.length;
    for (const p of s.players) for (const [k, v] of Object.entries(p.stats.cardsPlayed)) played[k] = (played[k] || 0) + v;
    firstWins.push(s.winners.includes(s.order[0]) ? 1 : 0);
  }
  secs.sort((a, b) => a - b);
  const q = f => Math.round(secs[Math.floor(f * (secs.length - 1))] || 0);
  return {n, games, stuck, wins, p10: q(.1), median: q(.5), p90: q(.9), max: q(1), rounds: Math.round(rounds.reduce((a, b) => a + b, 0) / (rounds.length || 1)), firstSeat: (firstWins.reduce((a, b) => a + b, 0) / (firstWins.length || 1)).toFixed(2), played};
}
if (require.main === module) {
  const games = +process.argv[2] || 100, only = +process.argv[3];
  for (const n of only ? [only] : [2, 3, 4]) { const r = run(games, n); delete r.played; console.log(JSON.stringify(r)); }
}
module.exports = {run, play, mulberry};
