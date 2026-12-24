// Full bot games with human-ish timing. Run: node Krillion/tests/bots.js [games=30] [players=2,4,8] [rounds=8]
const sim = require('../sim.js');
const games = Number(process.argv[2]) || 30, sizes = (process.argv[3] || '2,4,8').split(',').map(Number), rounds = Number(process.argv[4]) || 8;

function play(n, seed) {
  const s = sim.create(Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i, color: '#fff'})), {seed, rounds});
  const random = sim.rng(seed * 31 + 5), due = new Map();
  let steps = 0;
  while (!s.over && steps++ < 400000) {
    if (s.phase === 'answer') for (const p of s.players) {
      const key = p.id + s.round.n;
      if (!due.has(key)) due.set(key, sim.botDelay(random, s.round.timer));
      if (s.t >= due.get(key) && !s.answers[p.id] && s.left > 0 && !(p.id === 'p0' && random() < .02)) {
        if (!sim.command(s, {type: 'submit', id: p.id, text: sim.botAnswer(s.round.prompt, random)}).ok) due.set(key, s.t + 2);
      }
    }
    if (s.phase === 'vote') for (const id of s.eligible) if (!(id in s.votes) && s.t > 1 + random() * 4) sim.command(s, {type: 'vote', id, ok: random() < .8});
    sim.step(s, .1);
  }
  return s;
}

for (const n of sizes) {
  const wins = Array(n).fill(0), tot = {k: 0, b: 0, x: 0}, times = [];
  for (let g = 0; g < games; g++) {
    const s = play(n, g + 1);
    if (!s.over) throw new Error('game did not end');
    times.push(s.clock / 60);
    for (const id of s.champions) wins[Number(id.slice(1))] += 1 / s.champions.length;
    for (const p of s.players) { tot.k += p.stats.krillions; tot.b += p.stats.basics; tot.x += p.stats.banned; }
  }
  const mean = times.reduce((a, b) => a + b) / games, share = Math.max(...wins) / games;
  console.log(`${n} players x ${rounds} rounds: ${mean.toFixed(1)} min game time (${Math.min(...times).toFixed(1)}-${Math.max(...times).toFixed(1)}), top seat won ${(share * 100).toFixed(0)}% (fair ${(100 / n).toFixed(0)}%), per game: ${(tot.k / games).toFixed(1)} krillions, ${(tot.b / games).toFixed(1)} basic, ${(tot.x / games).toFixed(1)} banned`);
  if (n >= 4 && share > 2.2 / n + .1) throw new Error('one seat dominates');
}
