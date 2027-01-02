// Bot games by the thousand: node "Inside Job/tests/balance.js" [games per table size]
const sim = require('../sim.js');
const GAMES = Number(process.argv[2] || 1000);

for (const length of ['full', 'short']) {
  console.log(`\n== ${length} (${GAMES} games per table size)`);
  console.log('crews rounds(p50/p90) minutes  capped  winner  margin  rep/bonus/left%  bonusDecides%  noBid%  tie%  seat win%');
  const perFixer = {};
  for (let n = 3; n <= 6; n++) {
    const rounds = [], seat = Array(n).fill(0);
    let winner = 0, margin = 0, capped = 0, rep = 0, bonus = 0, left = 0, flips = 0, empty = 0, ties = 0, auctions = 0, choices = 0;
    for (let g = 0; g < GAMES; g++) {
      const s = sim.create(Array.from({length: n}, (_, i) => ({id: 'p' + i})), {length, seed: g * 977 + n});
      while (s.phase !== 'over') {
        for (const p of s.players) sim.botBid(s, p.id);
        sim.reveal(s);
        while (s.phase === 'reveal') {
          if (s.pending) { sim.choose(s, s.pending.id, sim.botChoice(s)); choices++; continue; }
          const e = sim.next(s);
          if (!e) continue;
          auctions++;
          const f = (perFixer[e.fixer] ??= {bids: 0, seen: 0});
          f.seen++; f.bids += e.bids.length;
          if (!e.bids.length) empty++;
          if (e.tie.length) ties++;
        }
      }
      const {rows, winners} = s.result;
      rounds.push(s.round);
      if (s.round >= 30) capped++;
      winner += rows[0].total; margin += rows[0].total - rows[1].total;
      for (const r of rows) { rep += r.rep; bonus += r.bonus; left += r.leftover; }
      for (const id of winners) seat[Number(id.slice(1))] += 1 / winners.length;
      const repLeader = Math.max(...rows.map(r => r.rep + r.leftover));
      if (!winners.some(id => { const r = rows.find(x => x.id === id); return r.rep + r.leftover === repLeader; })) flips++;
    }
    rounds.sort((a, b) => a - b);
    const p50 = rounds[GAMES >> 1], p90 = rounds[Math.floor(GAMES * .9)], all = rep + bonus + left;
    // Timing model for people: 75 s to bid (more crews, slower) plus ~4 s per fixer reveal.
    const minutes = p50 * (55 + 7 * n + 11 * (2.6 + n * .35)) / 60;
    const pct = (a, b) => (100 * a / b).toFixed(0);
    console.log([n, `${p50}/${p90}`, minutes.toFixed(0), capped, (winner / GAMES).toFixed(0), (margin / GAMES).toFixed(0),
      `${pct(rep, all)}/${pct(bonus, all)}/${pct(left, all)}`, pct(flips, GAMES), pct(empty, auctions), pct(ties, auctions),
      seat.map(w => pct(w, GAMES)).join(' ')].join('\t'));
  }
  console.log('avg bidders per fixer: ' + Object.entries(perFixer).map(([k, v]) => `${k} ${(v.bids / v.seen).toFixed(2)}`).join(', '));
}
