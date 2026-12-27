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

test('every mode can score in either mouth', () => {
  for (const ball of Object.keys(sim.BALLS)) for (const side of [1, -1]) {
    const state = solo({ball});
    Object.assign(state.cars[0], {x: -side * 40, z: 20});
    Object.assign(state.ball, {x: side * 38, y: 3, z: 0, vx: side * 45});
    assert.ok(run(state, 1.5).some(e => e.type === 'goal'), ball + ' ' + side);
  }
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
  for (const options of [{size: 1}, {size: 4, bots: 2}, {size: 2, ball: 'giant', gravity: 'moon'}, {size: 2, ball: 'gum'}, {size: 2, ball: 'bean'}]) {
    const state = sim.create([], {minutes: 4, ...options});
    for (let i = 0; i < 60 * 700 && state.phase !== 'over'; i++) {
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

// The skin point that has strayed furthest from a perfect sphere.
const strayed = ball => Math.max(...sim.DIRS.map((d, i) => Math.hypot(...ball.skin.slice(i * 3, i * 3 + 3))));

test('a hit sloshes the goo far out of shape and it settles again', () => {
  const state = solo();
  Object.assign(state.cars[0], {x: -5, z: 0, vx: 11, dir: 0});
  Object.assign(state.ball, {x: 0, y: state.ball.r, z: 0, vz: 0});
  let most = 0;
  for (let i = 0; i < 40; i++) { sim.step(state, 1 / 60); most = Math.max(most, strayed(state.ball)); }
  assert.ok(most > state.ball.r * .5, 'very liquid: ' + most);
  state.cars[0].x = -40;
  state.cars[0].vx = 0;
  Object.assign(state.ball, {x: 0, y: state.ball.r, z: 0, vx: 0, vy: 0, vz: 0});
  run(state, 6);
  const flow = Math.max(...state.ball.flow.map(Math.abs));
  assert.ok(flow < 1, 'settled: ' + flow);
});

test('the skin splats on the floor and never goes through it or a wall', () => {
  const state = solo();
  Object.assign(state.cars[0], {x: -40, z: 20});
  Object.assign(state.ball, {x: 0, y: 14, z: 22, vz: 30, vy: -10});
  let lowest = 9, widest = 0;
  for (let i = 0; i < 180; i++) {
    sim.step(state, 1 / 60);
    const b = state.ball;
    sim.DIRS.forEach((d, j) => {
      lowest = Math.min(lowest, b.y + d[1] * b.r + b.skin[j * 3 + 1]);
      widest = Math.max(widest, Math.abs(b.z + d[2] * b.r + b.skin[j * 3 + 2]));
    });
  }
  assert.ok(lowest > -.01 && widest < sim.ARENA.z + .01, lowest + ' ' + widest);
});

test('bubblegum sticks to the car and a jump flings it', () => {
  const {state, car} = smack('gum', 12);
  assert.ok(run(state, .3).some(e => e.type === 'stick'));
  run(state, .5);
  assert.ok(Math.hypot(state.ball.x - car.x, state.ball.z - car.z) < state.ball.r + 2, 'carried along');
  sim.setInput(state, 'me', {jump: true});
  assert.ok(run(state, .3).some(e => e.type === 'fling'));
  assert.ok(state.ball.vx > car.vx + 8 && !state.ball.stuck);
});

test('a jumping bean hops by itself', () => {
  const state = solo({ball: 'bean'});
  Object.assign(state.cars[0], {x: -40, z: 20});
  assert.ok(run(state, 6).filter(e => e.type === 'hop').length >= 2);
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
      assert.ok(state.ball.skin.every(Number.isFinite));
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

test('boost never lifts a car off into the air', () => {
  const state = solo();
  const car = state.cars[0];
  Object.assign(state.ball, {z: 20});
  Object.assign(car, {x: -20, z: 0, boost: 100});
  sim.setInput(state, 'me', {jump: true, boost: true});
  let top = 0;
  for (let i = 0; i < 100; i++) { sim.step(state, 1 / 60); top = Math.max(top, car.y); }
  assert.ok(top < 4, 'only a jump: ' + top);
});

// Drive the car into a resting ball at a given speed.
function smack(ball, speed) {
  const state = solo({ball});
  const car = state.cars[0];
  Object.assign(state.ball, {x: 0, y: state.ball.r, z: 0, vx: 0, vy: 0, vz: 0});
  Object.assign(car, {x: -(state.ball.r + 2), z: 0, vx: speed, dir: 0});
  return {state, car};
}

// The blob as it really is: its box and its volume.
const blob = b => {
  const p = sim.DIRS.map((d, i) => d.map((n, k) => n * b.r + b.skin[i * 3 + k]));
  const span = k => Math.max(...p.map(q => q[k])) - Math.min(...p.map(q => q[k]));
  const volume = sim.FACES.reduce((sum, [i, j, k]) => { const [a, c, e] = [p[i], p[j], p[k]];
    return sum + (a[0] * (c[1] * e[2] - c[2] * e[1]) + a[1] * (c[2] * e[0] - c[0] * e[2]) + a[2] * (c[0] * e[1] - c[1] * e[0])) / 6; }, 0);
  return {long: span(0), high: span(1), volume};
};

test('goo slumps under its own weight', () => {
  const state = solo();
  Object.assign(state.cars[0], {x: -40, z: 20});
  run(state, 5);
  const {long, high} = blob(state.ball);
  assert.ok(long > high * 1.5, long + ' wide, ' + high + ' high');
});

test('goo is pushed, never kicked: it dents, keeps pace with the car and slows it down', () => {
  const {state, car} = smack('jelly', 18);
  // Let it slump first, with the car out of the way.
  Object.assign(car, {x: -40, vx: 0});
  run(state, 4);
  const full = blob(state.ball).volume;
  Object.assign(car, {x: state.ball.x - 7, z: state.ball.z, vx: 18});
  sim.setInput(state, 'me', {throttle: 1});
  let fastest = 0, thinnest = 99, bogged = 99;
  for (let i = 0; i < 90; i++) {
    sim.step(state, 1 / 60);
    const now = blob(state.ball);
    fastest = Math.max(fastest, state.ball.vx); thinnest = Math.min(thinnest, now.long); bogged = Math.min(bogged, car.vx);
    assert.ok(Math.abs(now.volume / full - 1) < .15, 'keeps its volume: ' + now.volume / full);
  }
  assert.ok(fastest < 18, 'never faster than the car that hit it: ' + fastest);
  assert.ok(fastest > 9, 'but it does move: ' + fastest);
  assert.ok(thinnest < state.ball.r * 2.1, 'squashes front to back: ' + thinnest);
  assert.ok(bogged < 14, 'heavy to push: ' + bogged);
  assert.ok(state.ball.x > car.x, 'the car does not drive through it');
});

test('jammed goo burps itself loose', () => {
  const state = sim.create([{id: 'a', team: 0}, {id: 'b', team: 1}], {size: 1});
  state.phase = 'play';
  Object.assign(state.ball, {x: 0, z: 0, vz: 0});
  Object.assign(state.cars[0], {x: -6, z: 0}); Object.assign(state.cars[1], {x: 6, z: 0});
  sim.setInput(state, 'a', {throttle: 1}); sim.setInput(state, 'b', {throttle: 1});
  assert.ok(run(state, 12).some(e => e.type === 'burp') || Math.hypot(state.ball.x, state.ball.z) > 3);
});

test('the balls play very differently', () => {
  const results = {};
  for (const ball of Object.keys(sim.BALLS)) {
    const {state, car} = smack(ball, 20);
    run(state, 2);
    results[ball] = {x: state.ball.x, car: car.x};
  }
  assert.ok(results.soap.x > results.heavy.x * 2 + 5, 'soap slides, cannonball stays: ' + JSON.stringify(results));
});

test('the sloshing middle changes where the ball goes', () => {
  const flight = shake => {
    const state = solo({ball: 'gum'});
    Object.assign(state.cars[0], {x: -40, z: 20});
    Object.assign(state.ball, {x: 0, y: 12, z: 0, vx: 10, vy: 0, vz: 0, uz: shake});
    run(state, .8);
    return state.ball.z;
  };
  assert.ok(Math.abs(flight(20) - flight(0)) > .8, 'weaves ' + (flight(20) - flight(0)));
});
