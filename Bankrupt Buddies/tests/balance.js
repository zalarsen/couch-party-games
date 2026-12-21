'use strict';
// Strategy matchups and per-card win lift. Usage: node tests/balance.js [games]
const sim = require('../sim.js'), {play} = require('./bots.js');
const games = +process.argv[2] || 300;
const profs = ['balanced', 'aggro', 'turtle', 'greedy', 'random'];
for (const n of [3, 4]) {
  const w = {}, seat = {};
  for (let g = 0; g < games; g++) {
    // rotate the strategies through the seats so seat order does not bias the result
    const rot = Array.from({length: n}, (_, i) => profs[(i + g) % profs.length]);
    const s = play(5000 + g, n, rot);
    for (const id of s.winners) { const i = +id.slice(1); w[rot[i]] = (w[rot[i]] || 0) + 1 / s.winners.length; seat[i] = (seat[i] || 0) + 1; }
  }
  console.log(n + 'p wins by strategy', Object.fromEntries(Object.entries(w).map(([k, v]) => [k, +(v / games * 100).toFixed(1) + '%'])), 'by seat', seat);
}
// per-card: games where the card was played by the winner vs by anyone
const use = {}, won = {};
for (let g = 0; g < games; g++) {
  const s = play(9000 + g, 3 + g % 2);
  for (const p of s.players) for (const [k, v] of Object.entries(p.stats.cardsPlayed)) { use[k] = (use[k] || 0) + v; if (s.winners.includes(p.id)) won[k] = (won[k] || 0) + v; }
}
const base = Object.values(won).reduce((a, b) => a + b, 0) / Object.values(use).reduce((a, b) => a + b, 0);
const rows = sim.CARDS.map(c => ({id: c.id, type: c.type, uses: use[c.id] || 0, lift: +(((won[c.id] || 0) / (use[c.id] || 1)) / base).toFixed(2)})).filter(r => r.uses > 15);
rows.sort((a, b) => b.lift - a.lift);
console.log('top', rows.slice(0, 6).map(r => `${r.id} ${r.lift}`).join(', '));
console.log('bottom', rows.slice(-6).map(r => `${r.id} ${r.lift}`).join(', '));
console.log('never played', sim.CARDS.filter(c => !use[c.id]).map(c => c.id).join(', ') || 'none');
