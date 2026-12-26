'use strict';
const test = require('node:test');
const assert = require('node:assert');
const sim = require('../sim.js');

const run = (state, seconds) => {
  const events = [];
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...sim.step(state, 1 / 60));
  return events;
};
const solo = (options = {}) => {
  const state = sim.create([{id: 'me', name: 'Me', team: 0, ride: 'duck'}], {size: 1, ...options});
  state.cars = state.cars.filter(c => c.id === 'me');
  state.phase = 'play';
  return state;
};

test('bots fill both teams', () => {
  const state = sim.create([{id: 'a', team: 0}], {size: 3});
  assert.equal(state.cars.length, 6);
  assert.equal(state.cars.filter(c => c.team === 1 && c.bot).length, 3);
});

test('both steering styles drive the car, and jump then flip', () => {
  const state = solo();
  const car = state.cars[0];
  Object.assign(state.ball, {z: 20});
  sim.setInput(state, 'me', {throttle: 1, steer: 0});
  run(state, 1);
  assert.ok(car.x > -10, 'chase controls move forward');
  sim.setInput(state, 'me', {x: 0, z: 1});
  run(state, 1);
  assert.ok(Math.abs(car.dir - Math.PI / 2) < .1, 'point-to-drive faces the stick');
  sim.setInput(state, 'me', {jump: true});
  run(state, .2);
  assert.ok(car.y > 1);
  sim.setInput(state, 'me', {});
  run(state, .05);
  sim.setInput(state, 'me', {jump: true});
  assert.ok(run(state, .05).some(e => e.type === 'flip'));
});

test('a ball in the mouth scores, one beside it bounces', () => {
  const state = solo();
  Object.assign(state.ball, {x: 40, y: 3, z: 0, vx: 40});
  assert.equal(run(state, .5).find(e => e.type === 'goal').team, 0);
  assert.deepEqual(state.score, [1, 0]);
  const wide = solo();
  Object.assign(wide.ball, {x: 40, y: 3, z: 15, vx: 40});
  run(wide, .5);
  assert.deepEqual(wide.score, [0, 0]);
  assert.ok(wide.ball.vx < 0);
});

test('a draw goes to golden-goal overtime', () => {
  const state = solo();
  state.clock = .1;
  assert.ok(run(state, .5).some(e => e.type === 'overtime'));
  run(state, 4);
  Object.assign(state.ball, {x: -40, y: 3, z: 0, vx: -40});
  run(state, 5);
  assert.equal(state.phase, 'over');
});

test('full bot matches finish, stay inside the arena and score', () => {
  let goals = 0;
  for (const options of [{size: 1}, {size: 4, bots: 2}, {size: 2, ball: 'giant', gravity: 'moon'}]) {
    const state = sim.create([], {minutes: 4, ...options});
    for (let i = 0; i < 60 * 400 && state.phase !== 'over'; i++) {
      sim.step(state, 1 / 60);
      for (const o of [state.ball, ...state.cars]) {
        assert.ok(Number.isFinite(o.x + o.y + o.z));
        assert.ok(Math.abs(o.x) <= sim.ARENA.x + sim.ARENA.goalD && Math.abs(o.z) <= sim.ARENA.z && o.y <= sim.ARENA.h);
      }
    }
    goals += state.score[0] + state.score[1];
    assert.ok(state.phase === 'over' || state.overtime, 'match ends or is in overtime');
    assert.equal(sim.awards(state).length, state.cars.length);
  }
  assert.ok(goals >= 3, 'bots can actually score: ' + goals);
});

test('an 8-player snapshot fits the relay and restores', () => {
  const humans = Array.from({length: 8}, (_, i) => ({id: 'p' + (1000000 + i), name: 'WWWWWWWWWWWW', team: i % 2, ride: 'hotdog'}));
  const state = sim.create(humans, {size: 4});
  run(state, 8);
  const wire = JSON.stringify({wobble: {snap: sim.snapshot(state), me: humans[0].id}});
  assert.ok(wire.length < 4000, 'bytes: ' + wire.length);
  const back = sim.restore(JSON.parse(wire).wobble.snap);
  assert.equal(back.cars.length, 8);
  assert.ok(Math.abs(back.ball.x - state.ball.x) < .01 && back.pads.length === state.pads.length);
});

test('holding boost folds the ride, and it unfolds again', () => {
  const state = solo();
  const car = state.cars[0];
  Object.assign(state.ball, {z: 20});
  car.boost = 100; car.x = -30;
  sim.setInput(state, 'me', {throttle: 1, boost: true});
  const events = run(state, 2.6);
  assert.ok(events.some(e => e.type === 'fold'), 'folded');
  assert.ok(car.fold > .8 && !car.boosting);
  sim.setInput(state, 'me', {});
  assert.ok(run(state, 2.5).some(e => e.type === 'unfold'));
});

test('a hit dents the jelly ball and it springs back', () => {
  const state = solo();
  Object.assign(state.cars[0], {x: -4, z: 0, vx: 30, dir: 0});
  Object.assign(state.ball, {x: 0, y: state.ball.r, z: 0, vz: 0});
  run(state, .1);
  assert.ok(Math.min(...state.ball.dent) < -.2, 'dented: ' + Math.min(...state.ball.dent));
  state.cars[0].x = -40;
  Object.assign(state.ball, {x: 0, y: state.ball.r, z: 0, vx: 0, vy: 0, vz: 0});
  run(state, 3);
  assert.ok(Math.max(...state.ball.dent.map(Math.abs)) < .05);
});

test('every pitch and chaos card plays through without anything escaping', () => {
  let goals = 0;
  for (const map of Object.keys(sim.MAPS)) {
    const state = sim.create([], {map, chaos: 'lots', size: 4, bots: 2, minutes: 4});
    const seen = new Set();
    for (let i = 0; i < 60 * 280 && state.phase !== 'over'; i++) {
      // Force each card in turn so all of them get exercised.
      if (state.phase === 'play' && !state.mod) state.mod = {key: Object.keys(sim.MODS)[seen.size % Object.keys(sim.MODS).length], left: 5};
      if (state.mod) seen.add(state.mod.key);
      sim.step(state, 1 / 60);
      for (const o of [state.ball, ...state.cars]) {
        assert.ok(Number.isFinite(o.x + o.y + o.z), map + ' ' + state.mod?.key);
        assert.ok(Math.abs(o.x) <= sim.ARENA.x + sim.ARENA.goalD && Math.abs(o.z) <= sim.ARENA.z && o.y <= sim.ARENA.h && o.y > -.1, map + ' ' + state.mod?.key);
      }
      assert.ok(state.ball.dent.every(Number.isFinite));
    }
    assert.equal(seen.size, Object.keys(sim.MODS).length, map);
    goals += state.score[0] + state.score[1];
  }
  assert.ok(goals >= 2, 'bots still score through the chaos: ' + goals);
});

test('the stick is read from the camera, not the car', () => {
  const near = (got, x, z) => assert.ok(Math.abs(got.x - x) < 1e-9 && Math.abs(got.z - z) < 1e-9, JSON.stringify(got));
  near(sim.fromCamera(1, 0), 1, 0);             // shared camera: right is +x
  near(sim.fromCamera(0, -1), 0, -1);           // and up is away from the viewer
  near(sim.fromCamera(0, -1, 0), 1, 0);         // a camera facing +x: up drives +x
  near(sim.fromCamera(1, 0, Math.PI), 0, -1);   // a camera facing -x: right is -z
});

test('jump then hold boost flies', () => {
  const state = solo();
  const car = state.cars[0];
  Object.assign(state.ball, {z: 20});
  Object.assign(car, {x: -20, z: 0, boost: 100});
  sim.setInput(state, 'me', {jump: true, boost: true});
  let top = 0;
  for (let i = 0; i < 100; i++) { sim.step(state, 1 / 60); top = Math.max(top, car.y); }
  assert.ok(top > 8 && !car.folded, 'climbed to ' + top);
});

test('the sloshing middle changes where the ball goes', () => {
  const flight = shake => {
    const state = solo();
    Object.assign(state.cars[0], {x: -40, z: 20});
    Object.assign(state.ball, {x: 0, y: 12, z: 0, vx: 10, vy: 0, vz: 0, uz: shake});
    run(state, .8);
    return state.ball.z;
  };
  assert.ok(Math.abs(flight(20) - flight(0)) > .8, 'weaves ' + (flight(20) - flight(0)));
});
