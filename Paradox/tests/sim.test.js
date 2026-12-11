// Run: node "Paradox/tests/sim.test.js"
const assert = require('node:assert');
const sim = require('../sim.js');

let n = 0;
const random = () => (n = (n * 9301 + 49297) % 233280) / 233280;
const play = (game, inputs = {}) => {
  do sim.step(game, inputs); while (game.phase === 'ready');
};

// A whole CPU match on every arena and length ends, scores, and hands out medals.
for (const [arena, loops, level] of [['clock', 4, 'normal'], ['frost', 3, 'easy'], ['gears', 5, 'hard'], ['swing', 4, 'hard']]) {
  const game = sim.create([{id: 'a', cpu: true}, {id: 'b', cpu: true}, {id: 'c', cpu: true}], {random, arena, loops, level});
  const first = [];
  let replayed = false;
  for (let guard = 0; game.phase !== 'over' && guard < 20000; guard++) {
    sim.step(game, Object.fromEntries(game.players.map(p => [p.id, sim.think(game, p)])));
    if (game.loop === 0 && game.phase === 'play') first[game.tick - 1] = [game.players[0].x, game.players[0].z];
    if (game.loop === 1 && game.phase === 'play' && game.tick > 0) {
      assert.deepStrictEqual([game.ghosts[0].x, game.ghosts[0].z], first[game.tick - 1] ?? [game.ghosts[0].x, game.ghosts[0].z]);
      replayed = true;
    }
    for (const p of game.players) for (const c of game.arena.pillars) {
      if (p.y >= 0) assert(Math.hypot(p.x - c.x, p.z - c.z) > c.r, 'nobody walks through pillars');
    }
  }
  assert(replayed);
  assert.strictEqual(game.phase, 'over', arena);
  assert.strictEqual(game.ghosts.length, 3 * (loops - 1));
  assert(game.players.every(p => p.score > 0), 'every CPU scores on ' + arena);
  assert(sim.awards(game).length > 0);
  assert(game.players.every(p => p.stats.falls <= loops), 'CPUs mostly stay on ' + arena);
  console.log(arena, loops, level, 'scores', game.players.map(p => p.score).join(' '));
}

// A dash into a loaded rival spills their gems; a bubble absorbs it instead.
const duel = sim.create([{id: 'a'}, {id: 'b'}], {random});
const [a, b] = duel.players;
play(duel);
duel.gems = []; duel.items = [];
Object.assign(a, {x: 4, z: 4, safe: 0, cooldown: 0, held: false});
Object.assign(b, {x: 4, z: 5, safe: 0, carry: 3});
sim.step(duel, {a: {x: 0, y: 1, dash: true}});
assert.strictEqual(b.carry, 0);
assert.strictEqual(duel.gems.length, 3);
Object.assign(a, {x: -4, z: 4, cooldown: 0, held: false, dash: 0});
Object.assign(b, {x: -4, z: 5, safe: 0, stun: 0, carry: 2, power: 'bubble', powerTicks: 100});
sim.step(duel, {a: {x: 0, y: 1, dash: true}});
assert.strictEqual(b.carry, 2);
assert.strictEqual(b.power, null);

// Running off the edge falls, then respawns.
Object.assign(a, {x: sim.R - .01, z: 0, stun: 0, dash: 0, vx: 0, vz: 0});
for (let i = 0; i < 5; i++) sim.step(duel, {a: {x: 1, y: 0}});
assert(a.y < 0);
for (let i = 0; i < 80; i++) sim.step(duel, {});
assert.strictEqual(a.y, 0);

// Phone players get a secret gem; blink jumps to your ghost and EMP stuns only rival ghosts.
const powers = sim.create([{id: 'a', phone: true}, {id: 'b'}], {random});
const [me, rival] = powers.players;
assert(me.secret && !rival.secret);
play(powers);
Object.assign(me, {x: me.secret.x, z: me.secret.z});
sim.step(powers, {});
assert.strictEqual(me.score, 4);
assert.strictEqual(me.blinks, 0, 'no powers before the first ghost');
while (powers.loop === 0) sim.step(powers, {a: {x: 1, y: 0}});
play(powers);
for (let i = 0; i < 40; i++) sim.step(powers, {});
const mine = sim.newestGhost(powers, me);
sim.step(powers, {a: {x: 0, y: 0, blink: true, emp: true}});
assert(Math.hypot(me.x - mine.x, me.z - mine.z) < .2 && me.blinks === 0);
assert(powers.ghosts.find(g => g.owner === rival).stun > 0 && !mine.stun);

// Every mode finishes on every arena with CPUs scoring.
for (const mode of Object.keys(sim.MODES)) for (const arena of Object.keys(sim.ARENAS)) {
  const game = sim.create(['a', 'b', 'c', 'd'].map(id => ({id, cpu: true})), {random, arena, mode, loops: 3});
  const seen = new Set();
  for (let guard = 0; game.phase !== 'over' && guard < 20000; guard++) {
    for (const e of sim.step(game, Object.fromEntries(game.players.map(p => [p.id, sim.think(game, p)])))) seen.add(e.type);
  }
  assert.strictEqual(game.phase, 'over', mode + ' ' + arena);
  assert(game.players.some(p => p.score > 0), mode + ' scores on ' + arena);
  if (mode === 'crown') assert(seen.has('crown') && seen.has('drop'), 'crown changes hands on ' + arena);
  if (mode === 'bomb') assert(seen.has('pass') && seen.has('boom'), 'bomb passes and blows on ' + arena);
  if (arena === 'warp') assert(seen.has('warp'));
  if (mode === 'teams') assert.strictEqual(sim.teamScore(game, 0) + sim.teamScore(game, 1), game.players.reduce((n, p) => n + p.score, 0));
}

// Teammates cannot hit each other.
const team = sim.create(['a', 'b', 'c'].map(id => ({id})), {random, mode: 'teams'});
play(team);
const [lead, foe, mate] = team.players;
team.items = [];
Object.assign(lead, {x: 4, z: 4, safe: 0});
Object.assign(mate, {x: 4, z: 5, safe: 0, carry: 2});
Object.assign(foe, {x: -4, z: -4});
sim.step(team, {a: {x: 0, y: 1, dash: true}});
assert.strictEqual(mate.carry, 2);

console.log('paradox sim ok');
