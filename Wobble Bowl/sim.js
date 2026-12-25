'use strict';
// Wobble Bowl rules and physics. No DOM, no three.js, so Node can test it.
// Units are metres and seconds; x runs goal to goal, y is up, z is across the pitch.
// `squish` on the ball and cars is a damped spring kicked by impacts. art.js only reads it, so a true
// soft body can later replace squash() and the ball's collision shape without touching the drawing code.
(root => {
  const ARENA = {x: 46, z: 30, h: 20, corner: 9, goalW: 9, goalH: 7, goalD: 6};
  const STEP = 1 / 120;
  const CAR_R = 1.5, BALL_R = 2.4;
  const BOTS = ['Sir Honks', 'Butterbean', 'Captain Crumb', 'Noodle', 'Grandma Turbo', 'Pickles', 'Wiggles', 'Dr. Toot'];
  const RIDES = ['toaster', 'tub', 'duck', 'hotdog', 'shoe', 'cheese'];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  const PADS = [];
  for (const x of [-36, 36]) for (const z of [-21, 21]) PADS.push({x, z, big: true, wait: 0});
  for (const [x, z] of [[0, -22], [0, 22], [-20, -10], [-20, 10], [20, -10], [20, 10], [-27, 0], [27, 0], [-9, 0], [9, 0]]) PADS.push({x, z, big: false, wait: 0});

  function newStats() { return {goals: 0, saves: 0, touches: 0, honks: 0, bonks: 0, air: 0, boost: 0, backwards: 0}; }

  // humans: [{id, name, team, ride}]. Bots fill each side up to `size`.
  function create(humans = [], options = {}) {
    const opt = {size: 2, minutes: 3, bots: 1, gravity: 'normal', ball: 'normal', ...options};
    const cars = humans.slice(0, 8).map(h => ({...h, bot: false}));
    let spare = 0;
    for (const team of [0, 1]) {
      while (cars.filter(c => c.team === team).length < opt.size) {
        cars.push({id: 'bot' + spare, name: BOTS[spare % BOTS.length], team, ride: RIDES[(spare + 2) % RIDES.length], bot: true});
        spare++;
      }
    }
    const state = {
      options: opt, cars, score: [0, 0], clock: opt.minutes * 60, overtime: false, phase: 'kickoff', wait: 3.5,
      events: [], time: 0, carry: 0, lastTouch: null,
      pads: PADS.map(p => ({...p})),
      ball: {r: opt.ball === 'giant' ? 4 : BALL_R, squish: 0, squishV: 0},
    };
    for (const car of cars) Object.assign(car, {stats: newStats(), input: {}, held: {}});
    kickoff(state);
    return state;
  }

  function kickoff(state) {
    const b = state.ball;
    // A nudge so no two kickoffs play out the same.
    Object.assign(b, {x: 0, y: b.r, z: 0, vx: 0, vy: 0, vz: (Math.random() - .5) * 4, spin: 0, squish: 0, squishV: 0});
    const spots = [[18, 0], [24, -12], [24, 12], [34, 0]];
    const seen = [0, 0];
    for (const car of state.cars) {
      const [x, z] = spots[seen[car.team]++ % spots.length];
      const side = car.team ? 1 : -1;
      Object.assign(car, {x: x * side, y: 0, z: z * -side, vx: 0, vy: 0, vz: 0, dir: car.team ? Math.PI : 0,
        boost: 34, jumps: 0, flip: 0, spun: 0, ground: true, squish: 0, squishV: 0, honk: 0, boosting: false});
    }
    for (const pad of state.pads) pad.wait = 0;
    state.lastTouch = null;
    state.phase = 'kickoff';
    state.wait = 3.5;
  }

  // input: {steer, throttle} (chase) or {x, z} (shared camera: the direction to drive), plus jump, boost, drift, honk.
  function setInput(state, id, input) {
    const car = state.cars.find(c => c.id === id);
    if (car) car.input = input;
  }

  function squash(thing, hit) { thing.squishV += Math.min(hit, 45) * .16; }
  function spring(thing, dt) {
    thing.squishV += (-thing.squish * 190 - thing.squishV * 9) * dt;
    thing.squish = clamp(thing.squish + thing.squishV * dt, -.55, .55);
  }

  // Walls, rounded corners, floor, ceiling and goal pockets. Returns the hardest impact speed.
  function bounds(o, r, bounce) {
    let hit = 0;
    const reflect = (nx, ny, nz) => {
      const v = o.vx * nx + o.vy * ny + o.vz * nz;
      if (v < 0) {
        o.vx -= (1 + bounce) * v * nx; o.vy -= (1 + bounce) * v * ny; o.vz -= (1 + bounce) * v * nz;
        hit = Math.max(hit, -v);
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

  const gravity = state => state.options.gravity === 'moon' ? 11 : 28;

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
        steer = clamp(turn * 2.5, -1, 1) * (reverse ? -1 : 1);
        throttle = (reverse ? -1 : 1) * m;
      }
    }
    const fx = Math.cos(car.dir), fz = Math.sin(car.dir);
    let forward = car.vx * fx + car.vz * fz, side = -car.vx * fz + car.vz * fx;
    car.boosting = Boolean(input.boost) && car.boost > 0;
    if (car.boosting) { car.boost = Math.max(0, car.boost - 30 * dt); car.stats.boost += dt; }

    car.spun = Math.max(0, car.spun - dt);
    if (car.spun) { car.dir = wrap(car.dir + 13 * car.spun * dt); steer = 0; throttle = 0; }

    if (car.ground) {
      const grip = input.drift ? 1.6 : 9;
      const turnRate = (input.drift ? 3.9 : 2.8) * clamp(Math.abs(forward) / 9 + .25, 0, 1);
      car.dir = wrap(car.dir + steer * turnRate * dt * (forward < -.5 ? -1 : 1));
      const top = car.boosting ? 38 : 24;
      if (car.boosting) forward = Math.min(top, forward + 34 * dt);
      else if (throttle > 0 && forward < top * throttle) forward = Math.min(top * throttle, forward + 30 * dt);
      else if (throttle < 0 && forward > 15 * throttle) forward = Math.max(15 * throttle, forward - (forward > 0 ? 55 : 22) * dt);
      else forward -= forward * (throttle && Math.abs(forward) > top ? .6 : throttle ? .2 : 1.2) * dt;
      side -= side * Math.min(1, grip * dt);
      car.vx = fx * forward - fz * side;
      car.vz = fz * forward + fx * side;
      if (forward < -5) car.stats.backwards += dt;
    } else {
      car.stats.air += dt;
      car.dir = wrap(car.dir + steer * 3 * dt);
      if (car.boosting) { car.vx += fx * 24 * dt; car.vz += fz * 24 * dt; car.vy += gravity(state) * .85 * dt; }
    }

    if (input.jump && !was.jump && !car.spun) {
      if (car.ground) { car.vy = 11.5; car.ground = false; car.jumps = 1; squash(car, 14); state.events.push({type: 'jump', id: car.id}); }
      else if (car.jumps === 1) {
        car.jumps = 2; car.flip = .5; car.vy = Math.max(car.vy, 7);
        const kick = throttle < 0 ? -11 : 11;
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
    if (speed > 42) { car.vx *= 42 / speed; car.vz *= 42 / speed; }
    car.x += car.vx * dt; car.y += car.vy * dt; car.z += car.vz * dt;
    if (car.y <= 0) {
      if (car.vy < -6) { squash(car, -car.vy); state.events.push({type: 'land', id: car.id}); }
      car.y = 0; car.vy = 0; car.ground = true; car.jumps = 0; car.flip = 0;
    } else car.ground = false;
    // bounds() works on sphere centres; lift the car's centre to match.
    car.y += CAR_R; car.ySurface = false;
    bounds(car, CAR_R, .15);
    car.y -= CAR_R;
    spring(car, dt);
  }

  function bump(state) {
    const cars = state.cars;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const d = Math.hypot(dx, dy, dz);
        if (d >= CAR_R * 2 || d < 1e-6) continue;
        const nx = dx / d, ny = dy / d, nz = dz / d, push = (CAR_R * 2 - d) / 2;
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
        const aIn = a.vx * nx + a.vy * ny + a.vz * nz, bIn = -(b.vx * nx + b.vy * ny + b.vz * nz);
        const closing = aIn + bIn;
        if (closing <= 0) continue;
        const k = closing * .8;
        a.vx -= nx * k; a.vz -= nz * k; b.vx += nx * k; b.vz += nz * k;
        squash(a, closing); squash(b, closing);
        if (closing > 24 && a.team !== b.team) {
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
    const dx = b.x - car.x, dy = b.y - (car.y + CAR_R * .6), dz = b.z - car.z;
    const d = Math.hypot(dx, dy, dz), reach = b.r + CAR_R;
    if (d >= reach || d < 1e-6) return;
    const nx = dx / d, ny = dy / d, nz = dz / d;
    b.x += nx * (reach - d); b.y += ny * (reach - d); b.z += nz * (reach - d);
    const closing = (car.vx - b.vx) * nx + (car.vy - b.vy) * ny + (car.vz - b.vz) * nz;
    if (closing <= 0) return;
    // A save: the ball was heading fast into this car's own goal and no longer is.
    const own = car.team ? 1 : -1;
    const danger = b.vx * own > 10 && b.x * own > ARENA.x * .5;
    const power = closing * (car.flip ? 1.75 : 1.4) * (state.options.ball === 'giant' ? .85 : 1);
    b.vx += nx * power; b.vy += ny * power + closing * .22; b.vz += nz * power;
    b.spin += closing * .1;
    car.vx -= nx * closing * .2; car.vz -= nz * closing * .2;
    squash(b, closing); squash(car, closing * .5);
    if (danger && b.vx * own <= 2) { car.stats.saves++; state.events.push({type: 'save', id: car.id}); }
    if (closing > 3) { car.stats.touches++; state.events.push({type: 'touch', id: car.id, power: closing}); }
    state.lastTouch = car.id;
  }

  function moveBall(state, dt) {
    const b = state.ball;
    b.vy -= gravity(state) * .8 * dt;
    const drag = 1 - .18 * dt;
    b.vx *= drag; b.vy *= drag; b.vz *= drag;
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    if (speed > 62) { b.vx *= 62 / speed; b.vy *= 62 / speed; b.vz *= 62 / speed; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const hit = bounds(b, b.r, .72);
    if (hit > 4) { squash(b, hit); state.events.push({type: 'bounce', power: hit}); }
    if (b.y <= b.r + .02 && Math.abs(b.vy) < 1.5) { b.vy = 0; b.vx *= 1 - .25 * dt; b.vz *= 1 - .25 * dt; }
    b.spin *= 1 - .5 * dt;
    spring(b, dt);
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
      boost: skill > 0 && first && d > (skill > 1 ? 14 : 24) && Math.abs(wrap(Math.atan2(dz, dx) - car.dir)) < .3,
      jump: skill > 0 && near && b.y > b.r + 1.2 && b.y < 9 && car.ground,
      honk: (state.time * 7 + car.x) % 41 < .1,
    };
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
      if (state.clock === 0 && state.ball.y <= state.ball.r + .3) {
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
      ['boost', 'Gas Guzzler', 'seconds of boost'], ['touches', 'Ball Hugger', 'touches'],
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
  const BALL_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'r', 'squish', 'squishV', 'spin'];
  const CAR_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'dir', 'flip', 'spun', 'squish'];
  function snapshot(state) {
    return {phase: state.phase, wait: round(state.wait), score: state.score, clock: Math.ceil(state.clock), overtime: state.overtime,
      pads: state.pads.map(p => p.wait > 0 ? '0' : '1').join(''),
      ball: BALL_KEYS.map(k => round(state.ball[k])),
      cars: state.cars.map(c => [c.id, c.name, c.team, c.ride, Number(c.bot), Number(c.ground), Number(c.boosting), ...CAR_KEYS.map(k => round(c[k]))])};
  }
  function restore(snap) {
    const cars = snap.cars.map(([id, name, team, ride, bot, ground, boosting, ...values]) =>
      Object.assign({id, name, team, ride, bot: Boolean(bot), ground: Boolean(ground), boosting: Boolean(boosting)},
        Object.fromEntries(CAR_KEYS.map((k, i) => [k, values[i]]))));
    return {...snap, cars, ball: Object.fromEntries(BALL_KEYS.map((k, i) => [k, snap.ball[i]])),
      pads: PADS.map((p, i) => ({...p, wait: snap.pads[i] === '1' ? 0 : 1}))};
  }

  const api = {ARENA, RIDES, create, step, setInput, awards, kickoff, snapshot, restore};
  if (typeof module !== 'undefined') module.exports = api;
  else root.WobbleSim = api;
})(this);
