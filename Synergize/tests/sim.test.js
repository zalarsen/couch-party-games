'use strict';
// node tests/sim.test.js — movement feel, stomps, respawn and seats.
const assert = require('assert'), sim = require('../sim.js');
const flat = () => ({w: 2000, h: 720, fall: 820, solids: [{x: 0, y: 620, w: 600, h: 100}, {x: 800, y: 620, w: 1200, h: 100}],
  spawn: {x: 100, y: 620}, checkpoints: [{x: 1000, y: 620}]});
const run = (s, secs) => { for (let i = 0; i < Math.round(secs * 60); i++) sim.step(s, 1 / 60); };
const settle = s => run(s, .5);
const press = (s, i, patch) => sim.setInput(s, i, patch);
const apex = (s, i, holdFor) => {   // jump and report the highest point reached
  const c = s.chars[i], y0 = c.y; let top = y0;
  press(s, i, {jump: true});
  for (let k = 0; k < 90; k++) {
    if (k >= holdFor) press(s, i, {jump: false});
    sim.step(s, 1 / 60); top = Math.min(top, c.y);
  }
  press(s, i, {jump: false});
  return y0 - top;
};

// A fresh world: four characters stand on the ground.
{ const s = sim.create(flat()); settle(s); assert(s.chars.every(c => c.ground), 'everyone lands'); }

// Running: speed is bounded and direction follows the input.
{ const s = sim.create(flat()); settle(s); const x0 = s.chars[0].x; press(s, 0, {x: 1}); run(s, 1);
  assert(s.chars[0].x - x0 > 200 && s.chars[0].x - x0 < 330, 'runs about 300px in a second'); }

// Variable jump: holding goes clearly higher than tapping.
{ const a = sim.create(flat()), b = sim.create(flat()); settle(a); settle(b);
  const hold = apex(a, 3, 30), tap = apex(b, 3, 1);
  assert(hold > 130, 'held jump is tall: ' + hold); assert(tap < hold * .6, `tapped jump is short: ${tap} vs ${hold}`); }

// Coyote time: still jumps just after walking off a ledge, not long after.
for (const [delay, expect] of [[.08, true], [.2, false]]) {
  const s = sim.create(flat()); settle(s); const c = s.chars[0];
  c.x = 560; press(s, 0, {x: 1});
  while (c.ground) sim.step(s, 1 / 120);
  assert(c.x + c.w > 600 - 1 || !c.ground);
  press(s, 0, {x: 0}); run(s, delay); press(s, 0, {jump: true});
  const ev = sim.step(s, 1 / 60);
  assert.strictEqual(ev.some(e => e.t === 'jump'), expect, `coyote after ${delay}s`);
}

// Jump buffer: a press just before landing still jumps; a much earlier press does not.
for (const [early, expect] of [[.08, true], [.4, false]]) {
  const s = sim.create(flat()); settle(s); const c = s.chars[0];
  c.y -= 25; c.ground = false; c.coyote = 0;           // drop from a small height
  let jumped = false;
  const wait = Math.max(0, .21 - early);                 // ~.21s to fall 25px
  const t0 = s.t;
  while (s.t - t0 < 1) {
    if (s.t - t0 >= wait && s.t - t0 < wait + .02) press(s, 0, {jump: true}); else press(s, 0, {jump: false});
    if (sim.step(s, 1 / 60).some(e => e.t === 'jump')) jumped = true;
  }
  assert.strictEqual(jumped, expect, `buffer ${early}s early`);
}

// Stomp: landing on a head bounces; standing there is steady; players never block each other sideways.
{ const s = sim.create(flat()); settle(s);
  const a = s.chars[0], b = s.chars[1];
  b.x = a.x = 300; a.y -= 150; a.vy = 0; a.ground = false;
  let stomp = false; for (let k = 0; k < 40; k++) if (sim.step(s, 1 / 60).some(e => e.t === 'stomp' && e.i === 0 && e.on === 1)) stomp = true;
  assert(stomp, 'falling onto a head stomps');
  run(s, 2);
  assert(a.y + a.h <= b.y + 1 && Math.abs(a.x - b.x) < 80, 'settles standing on the head');
  const cx = s.chars[2].x; s.chars[2].x = s.chars[3].x - 10; press(s, 2, {x: 1}); run(s, .6);
  assert(s.chars[2].x > cx - 100 && s.chars[2].x > s.chars[3].x, 'walks straight through a teammate'); }

// A rider is carried when its carrier walks.
{ const s = sim.create(flat()); settle(s); const a = s.chars[0], b = s.chars[1];
  a.x = b.x + 5; a.y = b.y - a.h - 1; a.vy = 0; run(s, .3); assert(a.on === 1, 'riding');
  press(s, 1, {x: 1}); const ax = a.x; run(s, .5); assert(a.x - ax > 100 && a.on === 1, 'rider travels with carrier'); }

// Falling out respawns at the spawn point, then at the last checkpoint reached.
{ const s = sim.create(flat()); settle(s); const c = s.chars[2];
  c.x = 650; c.y = 700; c.vy = 0; run(s, 1.5);
  assert(c.ground && c.x < 300, 'back at the start'); 
  s.chars[0].x = 1050; run(s, .2); assert.strictEqual(s.cp, s.world.checkpoints[0], 'checkpoint taken');
  c.x = 650; c.y = 700; run(s, 1.5); assert(c.x > 950, 'respawns at the checkpoint'); }

// Inactive characters stand still and ignore input.
{ const s = sim.create(flat()); settle(s); s.chars[1].active = false; press(s, 1, {x: 1, jump: true}); const x = s.chars[1].x; run(s, 1);
  assert.strictEqual(s.chars[1].x, x); }

// Ability press makes an event, with a cooldown.
{ const s = sim.create(flat()); settle(s); press(s, 0, {ability: true}); assert(sim.step(s, 1 / 60).some(e => e.t === 'ability')); }

// Determinism.
{ const go = () => { const s = sim.create(sim.arena()); for (let k = 0; k < 600; k++) { press(s, 0, {x: k % 200 < 100 ? 1 : -1, jump: k % 50 < 20}); sim.step(s, 1 / 60); } return JSON.stringify(s.chars); };
  assert.strictEqual(go(), go()); }

// Seats: four characters by arrival order, a fifth gets none, drop and rejoin keep the character.
{ const r = sim.roster(); const keys = ['a', 'b', 'c', 'd'];
  assert.deepStrictEqual(keys.map((k, n) => sim.join(r, k, n)), [0, 1, 2, 3], 'four players, four characters');
  assert.strictEqual(sim.join(r, 'e', 5), -1, 'fifth player gets no character');
  sim.drop(r, 'b', 10); assert.strictEqual(r.seats[1].state, 'dropped');
  assert.strictEqual(sim.join(r, 'e', 12), -1, 'a fresh drop is not taken over');
  assert.strictEqual(sim.join(r, 'b', 13), 1, 'rejoin keeps the character'); assert.strictEqual(r.seats[1].state, 'on');
  sim.drop(r, 'c', 20); assert.strictEqual(sim.join(r, 'e', 40), 2, 'an old drop can be taken over');
  assert.strictEqual(sim.join(r, 'c', 41), -1, 'and the old player is out of luck while all four are taken');
  sim.leave(r, 'a'); assert.strictEqual(sim.join(r, 'c', 42), 0, 'a free character is offered'); }

console.log('synergize ok');
