'use strict';
// Wobble Bowl rules and physics. No DOM, no three.js, so Node can test it.
// Units are metres and seconds; x runs goal to goal, y is up, z is across the pitch.
// Everything is soft. The ball is twelve sprung points that dent where it is hit, and collides with its
// dented shape. Cars have springs for squish, stretch, lean and fold that the physics kicks and art.js bends
// the model with. Bumpy pitches and chaos cards make it worse.
(root => {
  const ARENA = {x: 46, z: 30, h: 20, corner: 9, goalW: 9, goalH: 7, goalD: 6};
  const STEP = 1 / 120;
  const CAR_R = 1.5, BALL_R = 2.4;
  const BOTS = ['Sir Honks', 'Butterbean', 'Captain Crumb', 'Noodle', 'Grandma Turbo', 'Pickles', 'Wiggles', 'Dr. Toot'];
  const RIDES = ['toaster', 'cat', 'tub', 'dog', 'duck', 'frog', 'hotdog', 'pig', 'shoe', 'cheese'];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // Pitches: height of the ground. Mounds come in mirrored pairs so neither side is favoured.
  const MOUNDS = [[14, 9, 8, 3], [14, -13, 6, 2.2], [27, 3, 7, 2.6], [5, 19, 7, 2.4], [31, 19, 6, 2], [6, -5, 5, 1.4]]
    .flatMap(([x, z, r, h]) => [[x, z, r, h], [-x, -z, r, h]]);
  const MAPS = {
    picnic: {name: 'Flat picnic', at: () => 0},
    pudding: {name: 'Lumpy pudding', at: (x, z) => MOUNDS.reduce((h, [mx, mz, r, top]) => {
      const d = Math.hypot(x - mx, z - mz);
      return d < r ? h + top * Math.cos(d / r * Math.PI / 2) ** 2 : h;
    }, 0)},
    ripples: {name: 'Speed bump hell', at: (x, z) => 1.3 * Math.sin((x + Math.sin(z * .18) * 3) * Math.PI / 7) ** 4},
    volcano: {name: 'Volcano cake', at: (x, z) => 4 * Math.exp(-(((Math.hypot(x, z) - 14) / 4.5) ** 2))},
  };
  // Flat by the walls and goals, so nothing gets wedged and the mouths stay honest.
  function heightAt(map, x, z) {
    const edge = clamp((ARENA.x - 6 - Math.abs(x)) / 7, 0, 1) * clamp((ARENA.z - 1 - Math.abs(z)) / 5, 0, 1);
    return edge ? MAPS[map].at(x, z) * edge : 0;
  }

  // Chaos cards: one at a time, for a while.
  const MODS = {
    butter: 'BUTTER FLOOR', moon: 'MOON SNACK', balloon: 'BALLOON BALL', pea: 'PEA BALL', chonk: 'CHONKY RIDES',
    tiny: 'TINY RIDES', noodle: 'WET NOODLES', quake: 'BELLY RUMBLE', beans: 'INFINITE BEANS', backwards: 'BACKWARDS DAY', bouncy: 'BOUNCY CASTLE',
  };

  // The ball's twelve soft points (an icosahedron).
  const P = 1.618, DIRS = [[0, 1, P], [0, -1, P], [0, 1, -P], [0, -1, -P], [1, P, 0], [-1, P, 0], [1, -P, 0], [-1, -P, 0], [P, 0, 1], [-P, 0, 1], [P, 0, -1], [-P, 0, -1]]
    .map(v => v.map(n => n / Math.hypot(1, P)));
  // How far the ball's skin in direction (x, y, z) has moved from a perfect sphere.
  function dentAt(ball, x, y, z) {
    let sum = 0, total = 0;
    for (let i = 0; i < 12; i++) {
      const d = DIRS[i], w = Math.max(0, d[0] * x + d[1] * y + d[2] * z) ** 4;
      sum += w * ball.dent[i]; total += w;
    }
    return total ? sum / total : 0;
  }
  function press(ball, x, y, z, amount) {
    for (let i = 0; i < 12; i++) {
      const d = DIRS[i], along = d[0] * x + d[1] * y + d[2] * z;
      // Push the near side in; the far side bulges out.
      ball.dentV[i] -= amount * 1.5 * (Math.max(0, along) ** 3 - .25 * Math.max(0, -along) ** 2);
    }
  }
  // The ball's jelly middle is a weight on a spring. A hit leaves it behind, and as it catches up it
  // tugs the whole ball about, so shots surge, sag and weave.
  function slosh(ball, dvx, dvy, dvz) {
    ball.ux = clamp(ball.ux - dvx * .8, -30, 30); ball.uy = clamp(ball.uy - dvy * .8, -30, 30); ball.uz = clamp(ball.uz - dvz * .8, -30, 30);
  }
  function swill(ball, dt) {
    for (const [s, u, v] of [['sx', 'ux', 'vx'], ['sy', 'uy', 'vy'], ['sz', 'uz', 'vz']]) {
      const pull = -ball[s] * 48 - ball[u] * 2;
      ball[u] += pull * dt;
      ball[s] = clamp(ball[s] + ball[u] * dt, -2.5, 2.5);
      ball[v] -= pull * .42 * dt;
    }
  }
  function jiggle(ball, dt) {
    for (let i = 0; i < 12; i++) {
      ball.dentV[i] += (-ball.dent[i] * 70 - ball.dentV[i] * 2.8) * dt;
      ball.dent[i] = clamp(ball.dent[i] + ball.dentV[i] * dt, -ball.r * .6, ball.r * .55);
    }
  }

  const PADS = [];
  for (const x of [-36, 36]) for (const z of [-21, 21]) PADS.push({x, z, big: true, wait: 0});
  for (const [x, z] of [[0, -22], [0, 22], [-20, -10], [-20, 10], [20, -10], [20, 10], [-27, 0], [27, 0], [-9, 0], [9, 0]]) PADS.push({x, z, big: false, wait: 0});

  function newStats() { return {goals: 0, saves: 0, touches: 0, honks: 0, bonks: 0, folds: 0, air: 0, boost: 0, backwards: 0}; }

  // humans: [{id, name, team, ride}]. Bots fill each side up to `size`.
  function create(humans = [], options = {}) {
    const opt = {size: 2, minutes: 3, bots: 1, gravity: 'normal', ball: 'normal', map: 'picnic', chaos: 'off', ...options};
    const maps = Object.keys(MAPS);
    const map = MAPS[opt.map] ? opt.map : maps[Math.random() * maps.length | 0];
    const cars = humans.slice(0, 8).map(h => ({...h, bot: false}));
    let spare = 0;
    for (const team of [0, 1]) {
      while (cars.filter(c => c.team === team).length < opt.size) {
        cars.push({id: 'bot' + spare, name: BOTS[spare % BOTS.length], team, ride: RIDES[(spare + 2) % RIDES.length], bot: true});
        spare++;
      }
    }
    const state = {
      options: opt, map, mod: null, nextMod: 8, scale: 1, cars, score: [0, 0], clock: opt.minutes * 60, overtime: false, phase: 'kickoff', wait: 3.5,
      events: [], time: 0, carry: 0, lastTouch: null,
      pads: PADS.map(p => ({...p})),
      ball: {r: opt.ball === 'giant' ? 4 : BALL_R, dent: Array(12).fill(0), dentV: Array(12).fill(0)},
    };
    for (const car of cars) Object.assign(car, {stats: newStats(), input: {}, held: {}});
    kickoff(state);
    return state;
  }

  function kickoff(state) {
    const b = state.ball;
    // A nudge so no two kickoffs play out the same.
    Object.assign(b, {x: 0, y: b.r + heightAt(state.map, 0, 0) + 3, z: 0, vx: 0, vy: 0, vz: (Math.random() - .5) * 4, spin: 0, sx: 0, sy: 0, sz: 0, ux: 0, uy: 0, uz: 0});
    b.dent.fill(0); b.dentV.fill(0);
    const spots = [[18, 0], [24, -12], [24, 12], [34, 0]];
    const seen = [0, 0];
    for (const car of state.cars) {
      const [x, z] = spots[seen[car.team]++ % spots.length];
      const side = car.team ? 1 : -1;
      Object.assign(car, {x: x * side, y: heightAt(state.map, x * side, z * -side), z: z * -side, strain: 0, folded: 0, fold: 0, foldV: 0, lean: 0, leanV: 0, stretch: 0, stretchV: 0, vx: 0, vy: 0, vz: 0, dir: car.team ? Math.PI : 0,
        boost: 34, jumps: 0, flip: 0, spun: 0, ground: true, squish: 0, squishV: 0, honk: 0, boosting: false});
    }
    for (const pad of state.pads) pad.wait = 0;
    state.lastTouch = null;
    state.phase = 'kickoff';
    state.wait = 3.5;
  }

  // A stick is read from the camera: up is away from it. heading is the camera's direction in the x/z plane.
  function fromCamera(x, y, heading = -Math.PI / 2) {
    const c = Math.cos(heading), s = Math.sin(heading);
    return {x: -s * x - c * y, z: c * x - s * y};
  }

  // input: {steer, throttle} (bots) or {x, z} (shared camera: the direction to drive), plus jump, boost, drift, honk.
  function setInput(state, id, input) {
    const car = state.cars.find(c => c.id === id);
    if (car) car.input = input;
  }

  function squash(thing, hit) { thing.squishV += Math.min(hit, 45) * .32; }
  // Loose, under-damped springs: k is stiffness, c is damping. Low numbers flop for longer.
  function springTo(o, key, target, k, c, limit, dt) {
    const v = key + 'V';
    o[v] += ((target - o[key]) * k - o[v] * c) * dt;
    o[key] = clamp(o[key] + o[v] * dt, -limit, limit);
  }

  // Walls, rounded corners, floor, ceiling and goal pockets. Returns the hardest impact speed.
  function bounds(o, r, bounce) {
    let hit = 0;
    const reflect = (nx, ny, nz) => {
      const v = o.vx * nx + o.vy * ny + o.vz * nz;
      if (v < 0) {
        o.vx -= (1 + bounce) * v * nx; o.vy -= (1 + bounce) * v * ny; o.vz -= (1 + bounce) * v * nz;
        if (-v > hit) { hit = -v; o.hitN = [-nx, -ny, -nz]; }
      }
    };
    if (o.y < r && o.ySurface !== false) { o.y = r; reflect(0, 1, 0); }
    if (o.y > ARENA.h - r) { o.y = ARENA.h - r; reflect(0, -1, 0); }
    const sx = Math.sign(o.x) || 1;
    const mouth = Math.abs(o.z) < ARENA.goalW - r * .6 && o.y < ARENA.goalH - r * .4;
    if (Math.abs(o.x) > ARENA.x - r && (mouth || Math.abs(o.x) > ARENA.x + .01)) {
      // Inside the goal pocket.
      if (Math.abs(o.x) > ARENA.x + ARENA.goalD - r) { o.x = sx * (ARENA.x + ARENA.goalD - r); reflect(-sx, 0, 0); }
      const lz = Math.max(0, ARENA.goalW - r), sz = Math.sign(o.z) || 1;
      if (Math.abs(o.z) > lz) { o.z = sz * lz; reflect(0, 0, -sz); }
      const top = Math.max(r, ARENA.goalH - r);
      if (o.y > top) { o.y = top; reflect(0, -1, 0); }
      return hit;
    }
    if (Math.abs(o.z) > ARENA.z - r) { const s = Math.sign(o.z); o.z = s * (ARENA.z - r); reflect(0, 0, -s); }
    if (Math.abs(o.x) > ARENA.x - r) { o.x = sx * (ARENA.x - r); reflect(-sx, 0, 0); }
    const cx = ARENA.x - ARENA.corner, cz = ARENA.z - ARENA.corner;
    const dx = Math.abs(o.x) - cx, dz = Math.abs(o.z) - cz;
    if (dx > 0 && dz > 0) {
      const d = Math.hypot(dx, dz), limit = ARENA.corner - r;
      if (d > limit) {
        const nx = dx / d * sx, nz = dz / d * Math.sign(o.z);
        o.x = sx * cx + nx * limit; o.z = Math.sign(o.z) * cz + nz * limit;
        reflect(-nx, 0, -nz);
      }
    }
    return hit;
  }

  const active = (state, key) => state.mod?.key === key;
  const gravity = state => active(state, 'moon') ? 8 : state.options.gravity === 'moon' ? 11 : 28;
  const carR = state => CAR_R * state.scale;

  function crumple(state, car, seconds) {
    if (car.folded) return;
    car.folded = seconds; car.strain = 0; car.stats.folds++;
    car.foldV += 14; car.vy = Math.max(car.vy, 8); car.ground = false;
    state.events.push({type: 'fold', id: car.id});
  }

  function drive(state, car, dt) {
    const input = car.input, was = car.held;
    let steer = clamp(input.steer || 0, -1, 1), throttle = clamp(input.throttle || 0, -1, 1);
    if (input.x !== undefined) {
      // Point-to-drive: turn towards the stick; a stick pointing behind a slow car reverses.
      const m = Math.min(1, Math.hypot(input.x, input.z));
      steer = 0; throttle = 0;
      if (m > .2) {
        let turn = wrap(Math.atan2(input.z, input.x) - car.dir);
        const forward = car.vx * Math.cos(car.dir) + car.vz * Math.sin(car.dir);
        const reverse = Math.abs(turn) > 2.5 && forward < 8 && !input.boost;
        if (reverse) turn = wrap(turn + Math.PI);
        steer = clamp(turn * 3.2, -1, 1) * (reverse ? -1 : 1);
        throttle = (reverse ? -1 : 1) * m;
      }
    }
    const fx = Math.cos(car.dir), fz = Math.sin(car.dir);
    let forward = car.vx * fx + car.vz * fz, side = -car.vx * fz + car.vz * fx;
    if (active(state, 'beans')) car.boost = 100;
    car.boosting = Boolean(input.boost) && car.boost > 0 && !car.folded;
    if (car.boosting) { car.boost = Math.max(0, car.boost - 30 * dt); car.stats.boost += dt; }
    // Boost too hard (worse while turning) and the ride folds in half.
    car.strain = car.boosting ? car.strain + dt * (.42 + .45 * Math.abs(steer)) * (car.ground ? 1 : .3) : Math.max(0, car.strain - dt * .7);
    if (car.strain >= 1) crumple(state, car, 2.2);
    if (car.folded) {
      car.folded = Math.max(0, car.folded - dt);
      steer = clamp(steer + Math.sin(state.time * 9) * .9, -1, 1);
      throttle *= .4;
      if (!car.folded) { car.foldV -= 9; car.vy = Math.max(car.vy, 6); car.ground = false; state.events.push({type: 'unfold', id: car.id}); }
    }
    if (active(state, 'backwards')) steer = -steer;

    car.spun = Math.max(0, car.spun - dt);
    if (car.spun) { car.dir = wrap(car.dir + 13 * car.spun * dt); steer = 0; throttle = 0; }

    if (car.ground) {
      const grip = active(state, 'butter') ? .35 : input.drift ? 1.1 : 11;
      const turnRate = (input.drift ? 3.9 : 3.4) * clamp(Math.abs(forward) / 6 + .4, 0, 1);
      const before = forward;
      car.dir = wrap(car.dir + steer * turnRate * dt * (forward < -.5 ? -1 : 1));
      const top = car.folded ? 8 : car.boosting ? 30 : 18;
      if (car.boosting) forward = Math.min(top, forward + 28 * dt);
      else if (throttle > 0 && forward < top * throttle) forward = Math.min(top * throttle, forward + 34 * dt);
      else if (throttle < 0 && forward > 12 * throttle) forward = Math.max(12 * throttle, forward - (forward > 0 ? 55 : 24) * dt);
      else forward -= forward * (car.folded ? 2 : throttle && Math.abs(forward) > top ? .6 : throttle ? .2 : active(state, 'butter') ? .2 : 1.2) * dt;
      side -= side * Math.min(1, grip * dt);
      // Speeding up and braking slosh the ride front to back.
      car.stretchV += (forward - before) * .45;
      car.vx = fx * forward - fz * side;
      car.vz = fz * forward + fx * side;
      if (forward < -5) car.stats.backwards += dt;
    } else {
      car.stats.air += dt;
      car.dir = wrap(car.dir + steer * 3 * dt);
      if (car.boosting) {
        car.vx += fx * 20 * dt; car.vz += fz * 20 * dt;
        // Rocket upwards: jump, then hold boost to fly.
        if (car.vy < 13) car.vy = Math.min(13, car.vy + gravity(state) * 1.75 * dt);
      }
      // A wobbling ride weaves and bobs through the air.
      car.vx -= fz * car.lean * 7 * dt; car.vz += fx * car.lean * 7 * dt;
      car.vy += car.stretchV * 1.2 * dt;
    }

    if (input.jump && !was.jump && !car.spun) {
      if (car.ground) { car.vy += 11.5; car.ground = false; car.jumps = 1; squash(car, 14); state.events.push({type: 'jump', id: car.id}); }
      else if (car.jumps === 1) {
        car.jumps = 2; car.flip = .5; car.vy = Math.max(car.vy, 7);
        const kick = throttle < 0 ? -9 : 9;
        car.vx += Math.cos(car.dir) * kick; car.vz += Math.sin(car.dir) * kick;
        state.events.push({type: 'flip', id: car.id});
      }
    }
    car.honk = Math.max(0, car.honk - dt);
    if (input.honk && !was.honk && car.honk === 0) { car.honk = .45; car.stats.honks++; state.events.push({type: 'honk', id: car.id}); }
    car.held = {jump: Boolean(input.jump), honk: Boolean(input.honk)};

    car.flip = Math.max(0, car.flip - dt);
    car.vy -= gravity(state) * dt;
    const speed = Math.hypot(car.vx, car.vz);
    if (speed > 34) { car.vx *= 34 / speed; car.vz *= 34 / speed; }
    const wasGround = car.ground, under = heightAt(state.map, car.x, car.z);
    car.x += car.vx * dt; car.y += car.vy * dt; car.z += car.vz * dt;
    const floor = heightAt(state.map, car.x, car.z);
    // How fast the ground is rising under the wheels.
    const rise = (floor - under) / dt;
    if (car.y <= floor) {
      const impact = rise - car.vy;
      if (impact > 4) { squash(car, impact * 1.8); car.leanV += (Math.random() - .5) * impact * .35; state.events.push({type: 'land', id: car.id}); }
      car.y = floor;
      // Jelly boings back off a hard landing.
      car.vy = active(state, 'bouncy') && impact > 5 ? impact * .75 : Math.max(0, rise, impact > 9 ? impact * .3 : 0);
      car.jumps = 0; car.flip = 0;
      // Hitting a bump flat out trips the ride over its own nose.
      if (wasGround && rise > 8.5 && speed > 23 && !car.spun) { car.spun = .55; car.vy += 5; state.events.push({type: 'trip', id: car.id}); }
    }
    car.ground = car.y - floor < .4 && car.vy <= Math.max(0, rise) + 2;
    if (wasGround && !car.ground) car.stretchV += 4; // stretch off the lip of a ramp
    if (car.ground) {
      // Slopes roll you, and every change in them shakes the jelly.
      car.vx -= (heightAt(state.map, car.x + .5, car.z) - heightAt(state.map, car.x - .5, car.z)) * gravity(state) * .45 * dt;
      car.vz -= (heightAt(state.map, car.x, car.z + .5) - heightAt(state.map, car.x, car.z - .5)) * gravity(state) * .45 * dt;
      car.stretchV += Math.abs(rise) * dt * (Math.sin(car.x * 2.3 + car.z) * 9);
      car.leanV += rise * dt * Math.sin(car.z * 1.9) * 7;
      car.squishV += Math.abs(rise) * dt * Math.sin(car.x * 1.7) * 6;
    }
    // bounds() works on sphere centres; lift the car's centre to match.
    const r = carR(state);
    car.y += r; car.ySurface = false;
    const hit = bounds(car, r, .45);
    car.y -= r;
    if (hit > 8) { squash(car, hit); car.stretchV -= hit * .2; }
    if (hit > 22) crumple(state, car, 1.6);

    const loose = active(state, 'noodle') ? .3 : 1;
    const turning = car.ground ? clamp(-steer * forward * .016, -.45, .45) : 0;
    springTo(car, 'squish', 0, 95 * loose, 3 * loose, .75, dt);
    springTo(car, 'lean', turning, 45 * loose, 2.2 * loose, 1.15, dt);
    springTo(car, 'stretch', car.boosting ? .22 + car.strain * .4 : 0, 60 * loose, 2.4 * loose, .85, dt);
    springTo(car, 'fold', car.folded ? 1.35 : car.strain * car.strain * .5, 70 * loose, 3.4 * loose, 1.8, dt);
    if (active(state, 'noodle')) { car.leanV += Math.sin(state.time * 11 + car.x) * 9 * dt; car.foldV += Math.sin(state.time * 7 + car.z) * 8 * dt; }
  }

  function bump(state) {
    const cars = state.cars;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const d = Math.hypot(dx, dy, dz);
        const reach = carR(state) * 2;
        if (d >= reach || d < 1e-6) continue;
        // Soft: rides sink into each other and ooze apart over a few steps.
        const nx = dx / d, ny = dy / d, nz = dz / d, push = (reach - d) / 2 * (d < reach * .55 ? 1 : .12);
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
        const aIn = a.vx * nx + a.vy * ny + a.vz * nz, bIn = -(b.vx * nx + b.vy * ny + b.vz * nz);
        const closing = aIn + bIn;
        if (closing <= 0) continue;
        const k = closing * .8;
        a.vx -= nx * k; a.vz -= nz * k; b.vx += nx * k; b.vz += nz * k;
        squash(a, closing); squash(b, closing);
        a.leanV += (nz * Math.cos(a.dir) - nx * Math.sin(a.dir)) * closing * -.25;
        b.leanV += (nz * Math.cos(b.dir) - nx * Math.sin(b.dir)) * closing * .25;
        a.stretchV -= closing * .12; b.stretchV -= closing * .12;
        if (closing > 19 && a.team !== b.team) {
          const [hitter, victim] = aIn > bIn ? [a, b] : [b, a];
          if (!victim.spun) {
            victim.spun = .9; victim.vy = 11; victim.ground = false; victim.y += .05; hitter.stats.bonks++;
            state.events.push({type: 'bonk', id: victim.id, by: hitter.id, x: victim.x, y: victim.y, z: victim.z});
          }
        }
      }
    }
  }

  function touch(state, car) {
    const b = state.ball;
    const r = carR(state);
    const dx = b.x - car.x, dy = b.y - (car.y + r * .6), dz = b.z - car.z;
    const d = Math.hypot(dx, dy, dz);
    if (d >= b.r * 1.4 + r || d < 1e-6) return;
    const nx = dx / d, ny = dy / d, nz = dz / d;
    const reach = b.r + dentAt(b, -nx, -ny, -nz) + r;
    if (d >= reach) return;
    // Soft: the car sinks in, the skin dents, and they part over a few steps.
    const out = (reach - d) * (d < reach * .6 ? 1 : .15);
    b.x += nx * out; b.y += ny * out; b.z += nz * out;
    press(b, -nx, -ny, -nz, (reach - d) * 2);
    const closing = (car.vx - b.vx) * nx + (car.vy - b.vy) * ny + (car.vz - b.vz) * nz;
    if (closing <= 0) return;
    // A save: the ball was heading fast into this car's own goal and no longer is.
    const own = car.team ? 1 : -1;
    const danger = b.vx * own > 10 && b.x * own > ARENA.x * .5;
    const power = closing * (car.flip ? 1.6 : 1.3) * (state.options.ball === 'giant' ? .85 : 1);
    b.vx += nx * power; b.vy += ny * power + closing * .22; b.vz += nz * power;
    slosh(b, nx * power, ny * power + closing * .22, nz * power);
    // A glancing hit spins the ball, and spin curves its flight.
    b.spin = clamp(b.spin + (nx * car.vz - nz * car.vx) * .12, -6, 6);
    car.vx -= nx * closing * .2; car.vz -= nz * closing * .2;
    press(b, -nx, -ny, -nz, closing * .75); squash(car, closing * .6);
    car.stretchV -= closing * .12; car.foldV -= closing * .06;
    if (danger && b.vx * own <= 2) { car.stats.saves++; state.events.push({type: 'save', id: car.id}); }
    if (closing > 3) { car.stats.touches++; state.events.push({type: 'touch', id: car.id, power: closing}); }
    state.lastTouch = car.id;
  }

  function moveBall(state, dt) {
    const b = state.ball;
    b.vy -= gravity(state) * (active(state, 'balloon') ? .3 : .8) * dt;
    // A badly bent ball catches more air.
    const drag = 1 - (.22 + Math.min(.45, b.dent.reduce((sum, d) => sum + Math.abs(d), 0) * .05)) * dt;
    b.vx *= drag; b.vy *= drag; b.vz *= drag;
    if (b.y > b.r + .5) {
      const curve = b.spin * .09 * dt, vx = b.vx;
      b.vx -= b.vz * curve; b.vz += vx * curve;
    }
    swill(b, dt);
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    if (speed > 48) { b.vx *= 48 / speed; b.vy *= 48 / speed; b.vz *= 48 / speed; }
    const under = heightAt(state.map, b.x, b.z);
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const bounce = active(state, 'bouncy') ? .98 : .72;
    const floor = heightAt(state.map, b.x, b.z);
    const vx = b.vx, vy = b.vy, vz = b.vz;
    // Rolling over a ramp sloshes the underside.
    if (floor !== under && b.y - b.r < floor + .5) press(b, 0, -1, 0, Math.abs(floor - under) * 9);
    if (floor > 0 && b.y - b.r < floor) {
      // Bounce off the slope, not just straight up.
      const gx = heightAt(state.map, b.x + .5, b.z) - heightAt(state.map, b.x - .5, b.z), gz = heightAt(state.map, b.x, b.z + .5) - heightAt(state.map, b.x, b.z - .5);
      const len = Math.hypot(gx, 1, gz), nx = -gx / len, ny = 1 / len, nz = -gz / len;
      const v = b.vx * nx + b.vy * ny + b.vz * nz;
      b.y = floor + b.r;
      if (v < 0) {
        const e = v < -2 ? bounce : 0;
        b.vx -= (1 + e) * v * nx; b.vy -= (1 + e) * v * ny; b.vz -= (1 + e) * v * nz;
        if (-v > 2.5) { press(b, -nx, -ny, -nz, -v * .7); state.events.push({type: 'bounce', power: -v}); }
      }
    }
    const hit = bounds(b, b.r, bounce);
    if (hit > 4) { press(b, ...b.hitN, hit * .7); state.events.push({type: 'bounce', power: hit}); }
    if (Math.hypot(b.vx - vx, b.vy - vy, b.vz - vz) > 3) slosh(b, b.vx - vx, b.vy - vy, b.vz - vz);
    if (b.y <= b.r + .02 && Math.abs(b.vy) < 1.5) { b.vy = 0; b.vx *= 1 - .25 * dt; b.vz *= 1 - .25 * dt; }
    b.spin *= 1 - .5 * dt;
    jiggle(b, dt);
  }

  function goal(state) {
    const b = state.ball, team = b.x > 0 ? 0 : 1;
    state.score[team]++;
    const car = state.cars.find(c => c.id === state.lastTouch);
    const own = car && car.team !== team;
    if (car && !own) car.stats.goals++;
    state.events.push({type: 'goal', team, id: car?.id, own: Boolean(own), x: b.x, y: b.y, z: b.z});
    for (const c of state.cars) {
      const dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz) || 1;
      const force = Math.max(0, 36 - d);
      if (force) { c.vx += dx / d * force; c.vz += dz / d * force; c.vy += force * .5; c.spun = .9; c.ground = false; c.y += .05; }
    }
    state.phase = 'goal';
    state.wait = 3.2;
  }

  function botInput(state, car) {
    const b = state.ball, side = car.team ? -1 : 1; // side: direction of the goal we attack
    const mates = state.cars.filter(c => c.team === car.team);
    const chase = c => Math.hypot(b.x - c.x, b.z - c.z) + ((b.x - c.x) * side < 0 ? 18 : 0);
    const first = mates.every(c => c === car || chase(c) >= chase(car));
    const skill = state.options.bots; // 0 sleepy, 1 keen, 2 ferocious
    const ahead = [0, .25, .45][skill];
    let tx = b.x + b.vx * ahead, tz = b.z + b.vz * ahead;
    if (first) {
      // Line up behind the ball, on the far side from the goal we attack.
      const gx = side * ARENA.x - tx, gz = -tz, gl = Math.hypot(gx, gz) || 1;
      const back = Math.min(8, Math.hypot(tx - car.x, tz - car.z) * .35);
      tx -= gx / gl * back; tz -= gz / gl * back;
    } else {
      const slot = mates.indexOf(car);
      tx = clamp(tx - side * 20, -ARENA.x + 6, ARENA.x - 6);
      tz = clamp(tz * .4 + (slot % 2 ? 9 : -9), -ARENA.z + 4, ARENA.z - 4);
    }
    const dx = tx - car.x, dz = tz - car.z, d = Math.hypot(dx, dz);
    const near = Math.hypot(b.x - car.x, b.z - car.z) < b.r + 5;
    const still = !first && d < 4;
    const pace = [.6, .85, 1][skill];
    return {
      x: still ? 0 : dx / (d || 1) * pace, z: still ? 0 : dz / (d || 1) * pace,
      boost: skill > 0 && first && car.strain < (skill > 1 ? .7 : .95) && (car.ground ? d > (skill > 1 ? 14 : 24) && Math.abs(wrap(Math.atan2(dz, dx) - car.dir)) < .3 : b.y > car.y + 3 && d < 18),
      jump: skill > 0 && near && b.y > b.r + 1.2 && b.y < 9 && car.ground,
      honk: (state.time * 7 + car.x) % 41 < .1,
    };
  }

  function chaos(state, dt) {
    const every = {off: 0, some: 14, lots: 4}[state.options.chaos];
    if (every && state.phase === 'play') {
      if (state.mod) {
        state.mod.left -= dt;
        if (state.mod.left <= 0) { state.mod = null; state.nextMod = every * (.7 + Math.random() * .6); }
      } else if ((state.nextMod -= dt) <= 0) {
        const keys = Object.keys(MODS).filter(k => k !== state.lastMod);
        const key = state.lastMod = keys[Math.random() * keys.length | 0];
        state.mod = {key, left: 11};
        state.events.push({type: 'mod', key, name: MODS[key]});
      }
    }
    // Sizes inflate and shrink rather than popping.
    const scale = active(state, 'chonk') ? 1.7 : active(state, 'tiny') ? .65 : 1;
    state.scale += clamp(scale - state.scale, -dt * 1.5, dt * 1.5);
    const size = active(state, 'balloon') ? 4.8 : active(state, 'pea') ? 1.2 : state.options.ball === 'giant' ? 4 : BALL_R;
    state.ball.r += clamp(size - state.ball.r, -dt * 4, dt * 4);
    if (active(state, 'quake') && state.phase === 'play' && Math.random() < dt * 5) {
      const car = state.cars[Math.random() * state.cars.length | 0];
      if (car.ground) { car.vy = 7 + Math.random() * 6; car.ground = false; car.y += .05; car.leanV += (Math.random() - .5) * 12; squash(car, 14); }
      if (state.ball.y < state.ball.r + 4) state.ball.vy += 6;
      press(state.ball, ...DIRS[Math.random() * 12 | 0], 9);
    }
  }

  function substep(state, dt) {
    state.time += dt;
    if (state.phase === 'over') return;
    if (state.phase === 'kickoff') {
      state.wait -= dt;
      // Honking during the countdown is essential.
      for (const car of state.cars) {
        car.honk = Math.max(0, car.honk - dt);
        const honk = Boolean(car.input.honk);
        if (honk && !car.held.honk && car.honk === 0) { car.honk = .45; car.stats.honks++; state.events.push({type: 'honk', id: car.id}); }
        car.held = {jump: Boolean(car.input.jump), honk};
      }
      if (state.wait <= 0) { state.phase = 'play'; state.events.push({type: 'go'}); }
      return;
    }
    if (state.phase === 'goal') {
      state.wait -= dt;
    }
    chaos(state, dt);
    for (const car of state.cars) {
      if (car.bot) car.input = botInput(state, car);
      drive(state, car, dt);
    }
    bump(state);
    for (const pad of state.pads) {
      if (pad.wait > 0) { pad.wait -= dt; continue; }
      const taker = state.cars.find(c => c.boost < 100 && c.y < 2.5 && Math.hypot(c.x - pad.x, c.z - pad.z) < (pad.big ? 3.2 : 2.4));
      if (taker) {
        taker.boost = Math.min(100, taker.boost + (pad.big ? 100 : 20));
        pad.wait = pad.big ? 9 : 4;
        state.events.push({type: 'pad', id: taker.id, big: pad.big});
      }
    }
    if (state.phase === 'goal') {
      moveBall(state, dt);
      if (state.wait <= 0) {
        if (state.overtime || state.clock <= 0 && state.score[0] !== state.score[1]) finish(state);
        else {
          if (state.clock <= 0) state.overtime = true;
          kickoff(state);
        }
      }
      return;
    }
    for (const car of state.cars) touch(state, car);
    moveBall(state, dt);
    if (Math.abs(state.ball.x) > ARENA.x + state.ball.r * .6) { goal(state); return; }
    if (!state.overtime) {
      state.clock = Math.max(0, state.clock - dt);
      // Time is up once the ball lands.
      if (state.clock === 0 && state.ball.y <= state.ball.r + heightAt(state.map, state.ball.x, state.ball.z) + .3) {
        if (state.score[0] !== state.score[1]) finish(state);
        else { state.overtime = true; state.events.push({type: 'overtime'}); kickoff(state); }
      }
    }
  }

  function finish(state) {
    state.phase = 'over';
    state.events.push({type: 'over'});
  }

  // One silly award per car, each car's best claim first.
  function awards(state) {
    const list = [
      ['goals', 'Professional Ball Bully', 'goals'], ['saves', 'Human Fridge Door', 'saves'], ['bonks', 'Menace to Society', 'bonks'],
      ['honks', 'Honk Laureate', 'honks'], ['air', 'Frequent Flyer', 'seconds airborne'], ['backwards', 'Thinks Reverse Is Forward', 'seconds backwards'],
      ['folds', 'Human Origami', 'times folded'], ['boost', 'Gas Guzzler', 'seconds of boost'], ['touches', 'Ball Hugger', 'touches'],
    ];
    const given = new Map();
    for (const [key, title, unit] of list) {
      let best;
      for (const car of state.cars) if (!given.has(car.id) && car.stats[key] >= 1 && (!best || car.stats[key] > best.stats[key])) best = car;
      if (best) given.set(best.id, {title, detail: `${Math.floor(best.stats[key])} ${unit}`});
    }
    return state.cars.map(car => ({id: car.id, name: car.name, team: car.team, goals: car.stats.goals, saves: car.stats.saves,
      ...(given.get(car.id) ?? {title: 'Was Definitely Here', detail: 'moral support'})}));
  }

  function step(state, dt) {
    state.carry += Math.min(.1, Math.max(0, dt));
    while (state.carry >= STEP) { substep(state, STEP); state.carry -= STEP; }
    return state.events.splice(0);
  }

  // A compact picture for a phone to draw. The relay caps messages at 8 KB.
  const round = v => Math.round(v * 100) / 100;
  const BALL_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'r', 'spin'];
  const CAR_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'dir', 'flip', 'spun', 'squish', 'fold', 'lean', 'stretch', 'strain', 'folded'];
  function snapshot(state) {
    return {phase: state.phase, wait: round(state.wait), score: state.score, clock: Math.ceil(state.clock), overtime: state.overtime,
      map: state.map, mod: state.mod?.key ?? '', scale: round(state.scale), dent: state.ball.dent.map(round),
      pads: state.pads.map(p => p.wait > 0 ? '0' : '1').join(''),
      ball: BALL_KEYS.map(k => round(state.ball[k])),
      cars: state.cars.map(c => [c.id, c.name, c.team, c.ride, Number(c.bot), Number(c.ground), Number(c.boosting), ...CAR_KEYS.map(k => round(c[k]))])};
  }
  function restore(snap) {
    const cars = snap.cars.map(([id, name, team, ride, bot, ground, boosting, ...values]) =>
      Object.assign({id, name, team, ride, bot: Boolean(bot), ground: Boolean(ground), boosting: Boolean(boosting)},
        Object.fromEntries(CAR_KEYS.map((k, i) => [k, values[i]]))));
    return {...snap, cars, ball: {...Object.fromEntries(BALL_KEYS.map((k, i) => [k, snap.ball[i]])), dent: [...snap.dent]},
      pads: PADS.map((p, i) => ({...p, wait: snap.pads[i] === '1' ? 0 : 1}))};
  }

  const api = {fromCamera, ARENA, RIDES, MAPS, MODS, heightAt, dentAt, create, step, setInput, awards, kickoff, snapshot, restore};
  if (typeof module !== 'undefined') module.exports = api;
  else root.WobbleSim = api;
})(this);
