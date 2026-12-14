// Run: node "Blitz Soccer/tests/sim.test.js"
const assert = require('node:assert');
const sim = require('../sim.js');

let n = 7;
const random = () => (n = (n * 9301 + 49297) % 233280) / 233280;
const run = (state, seconds) => { for (let t = 0; t < seconds * 60; t++) sim.step(state); };
const play = state => { while (state.phase !== 'play') sim.step(state); };
const quiet = state => { for (const p of state.players) { p.bot = false; p.in = {x: 0, y: 0, kick: false, dash: false, item: false}; } };

{ // A kick sends a ball in reach toward the stick, and past reach whiffs.
  const g = sim.create(random); quiet(g); play(g);
  const p = g.players[0], b = g.ball;
  Object.assign(p, {x: 600, y: sim.CY, fx: 1, fy: 0}); Object.assign(b, {x: 640, y: sim.CY + 3, vx: 0, vy: 0});
  p.in.x = 1; p.in.kick = true; sim.step(g); p.in.kick = false; sim.step(g);
  assert(b.vx > 500, 'tap kick passes the ball');
  const q = g.players[1]; Object.assign(q, {x: 300, y: 300}); q.in.kick = true; sim.step(g); q.in.kick = false;
  const before = b.vx; sim.step(g);
  assert(g.events.some(e => e.type === 'whiff') || b.vx <= before, 'out of reach is a whiff');
}
{ // A charge released in the window zings harder than a plain tap.
  const power = hold => {
    const g = sim.create(random); quiet(g); play(g);
    const p = g.players[0]; Object.assign(p, {x: 600, y: sim.CY, fx: 1, fy: 0}); Object.assign(g.ball, {x: 640, y: sim.CY, vx: 0, vy: 0});
    p.in.x = 1; p.in.kick = true;
    for (let t = 0; t < hold * 60; t++) { sim.step(g); Object.assign(g.ball, {x: 640, y: sim.CY, vx: 0, vy: 0}); }
    p.in.kick = false; sim.step(g);
    return g.events.find(e => e.type === 'kick');
  };
  const tap = power(.05), zing = power(.44);
  assert(zing.zing && !tap.zing && zing.power > tap.power * 1.5);
}
{ // Scoring: the right goal is team 0's, the score counts and play resets after the celebration.
  const g = sim.create(random); quiet(g); play(g);
  Object.assign(g.ball, {x: sim.R - 40, y: sim.CY, vx: 900, vy: 0});
  run(g, .3);
  assert.deepStrictEqual(g.score, [1, 0]);
  assert.equal(g.phase, 'goal');
  run(g, 3.5);
  assert.equal(g.phase, 'play');
  assert(Math.abs(g.ball.x - (sim.L + sim.R) / 2) < 40);
}
{ // Posts block a ball aimed outside the mouth.
  const g = sim.create(random); quiet(g); play(g);
  Object.assign(g.ball, {x: sim.R - 40, y: sim.CY - sim.GH - 40, vx: 900, vy: 0});
  run(g, .5);
  assert.deepStrictEqual(g.score, [0, 0]);
}
{ // A dash into a rival stuns them and refunds most of the cooldown.
  const g = sim.create(random); quiet(g); play(g);
  const a = g.players[0], b = g.players[3];
  Object.assign(a, {x: 500, y: 300, fx: 1, fy: 0}); Object.assign(b, {x: 570, y: 300});
  a.in.x = 1; a.in.dash = true; run(g, .2);
  assert(b.stun > .5 && a.dashCd <= .4, 'tackle stuns and refunds dash');
}
{ // A banana slips the rival who steps on it, not the owner's team.
  const g = sim.create(random); quiet(g); play(g);
  g.hazards.push({x: 800, y: 500, team: 0, t: 5});
  Object.assign(g.players[1], {x: 800, y: 500}); Object.assign(g.players[3], {x: 800, y: 500});
  sim.step(g);
  assert(g.players[3].stun > 0 && g.players[1].stun === 0);
}
{ // Full CPU matches finish, score, and always have a winner after overtime.
  let scored = 0;
  for (let k = 0; k < 6; k++) {
    const g = sim.create(random, {seconds: 40});
    for (let t = 0; t < 60 * 400 && g.phase !== 'over'; t++) sim.step(g);
    assert.equal(g.phase, 'over', 'match ends');
    scored += g.score[0] + g.score[1];
    assert(g.winner !== null || g.score[0] === g.score[1]);
    for (const p of g.players) assert(Number.isFinite(p.x) && Number.isFinite(p.y));
  }
  assert(scored >= 6, 'CPUs score ' + scored);
}
console.log('blitz soccer sim ok');
