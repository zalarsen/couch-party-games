// Run: node "Paradox/tests/sim.test.js"
const assert = require('node:assert');
const sim = require('../sim.js');

let n = 0;
const random = () => (n = (n * 9301 + 49297) % 233280) / 233280;
const game = sim.create([{id: 'a', cpu: true}, {id: 'b', cpu: true}, {id: 'c', cpu: true}], random);
const first = [];
let loopStart = false;
for (let guard = 0; game.phase !== 'over' && guard < 10000; guard++) {
  const inputs = Object.fromEntries(game.players.map(p => [p.id, sim.think(game, p)]));
  sim.step(game, inputs);
  if (game.loop === 0 && game.phase === 'play') first.push([game.players[0].x, game.players[0].z]);
  if (game.loop === 1 && game.phase === 'play' && game.tick > 0) {
    // A ghost replays exactly where its owner ran.
    const f = first[game.tick - 1];
    assert.deepStrictEqual([game.ghosts[0].x, game.ghosts[0].z], f);
    loopStart = true;
  }
}
assert(loopStart);
// CPUs vary their routes, so ghosts are not hidden under their owners.
assert(game.ghosts.some(g => g.frames.length && Math.hypot(g.frames[300][0] - g.owner.track[300][0], g.frames[300][1] - g.owner.track[300][1]) > 2));
assert.strictEqual(game.phase, 'over');
assert.strictEqual(game.ghosts.length, 3 * (sim.LOOPS - 1));
assert(game.players.some(p => p.score > 0), 'CPUs can score');

// A dash into a loaded rival spills their gems.
const duel = sim.create([{id: 'a'}, {id: 'b'}], random);
const [a, b] = duel.players;
Object.assign(a, {x: 4, z: 4, safe: 0});
Object.assign(b, {x: 4, z: 5, safe: 0, carry: 3});
duel.gems = [];
sim.step(duel, {a: {x: 0, y: 1, dash: true}});
assert.strictEqual(b.carry, 0);
assert.strictEqual(duel.gems.length, 3);

// Running off the edge falls, then respawns.
Object.assign(a, {x: sim.R - .01, z: 0, stun: 0, dash: 0});
sim.step(duel, {a: {x: 1, y: 0}});
assert(a.y < 0);
for (let i = 0; i < 80; i++) sim.step(duel, {});
assert.strictEqual(a.y, 0);
// Phone players get a secret gem; blink jumps to your ghost and EMP stuns only rival ghosts.
const powers = sim.create([{id: 'a', phone: true}, {id: 'b'}], random);
const [me, rival] = powers.players;
assert(me.secret && !rival.secret);
Object.assign(me, {x: me.secret.x, z: me.secret.z});
sim.step(powers, {});
assert.strictEqual(me.score, 4);
assert.strictEqual(me.blinks, 0, 'no powers before the first ghost');
while (powers.loop === 0) sim.step(powers, {a: {x: 1, y: 0}});
for (let i = 0; i < 40; i++) sim.step(powers, {});
const mine = sim.newestGhost(powers, me);
sim.step(powers, {a: {x: 0, y: 0, blink: true, emp: true}});
assert(Math.hypot(me.x - mine.x, me.z - mine.z) < .2 && me.blinks === 0);
assert(powers.ghosts.find(g => g.owner === rival).stun > 0 && !mine.stun);

console.log('paradox sim ok; scores', game.players.map(p => p.score));
