'use strict';
// Control Room rules, with no drawing, so node can test them. The park keeps breaking; workers run
// to each problem and fix it. +x is right on screen and +z is toward the camera.
(() => {
  const TICK = 1 / 60, SPEED = 6.5, DASH = 13, HALF_W = 30, HALF_D = 20, REACH = 2.1;

  // `solid` is what nobody walks through; `at` is the panel where repairs happen.
  const RIDES = [
    {key: 'ferris', name: 'Ferris Wheel', x: -19, z: -11, solid: 3.6},
    {key: 'coaster', name: 'Coaster', x: 19, z: -11, solid: 4},
    {key: 'carousel', name: 'Carousel', x: -19, z: 9, solid: 3.3},
    {key: 'splash', name: 'Splash Ride', x: 19, z: 9, solid: 3.9},
    {key: 'bumper', name: 'Bumper Cars', x: 0, z: -13, solid: 3.5},
    {key: 'snacks', name: 'Snack Stand', x: -8, z: 12, solid: 1.9},
  ].map(r => ({...r, at: {x: r.x, z: r.z + r.solid + 1.1}}));
  const ITEMS = {
    fuse: {name: 'Fuse', color: '#ffb02e', x: -5, z: -2},
    gear: {name: 'Gear', color: '#b9c4d6', x: 5, z: -2},
    water: {name: 'Water', color: '#39b7ff', x: -5, z: 3},
    corn: {name: 'Popcorn', color: '#fff1a8', x: 5, z: 3},
  };
  const SOLIDS = [...RIDES, ...Object.values(ITEMS).map(i => ({x: i.x, z: i.z, solid: .8}))];
  // Corners and edges, far apart on purpose: all-hands jobs spread the whole crew out.
  const BREAKERS = [[-27, -2], [27, -2], [-9, -5], [10, 17]].map(([x, z]) => ({x, z}));
  const TIEDOWNS = [[-27, -17], [-9, -8], [9, -8], [27, -17], [-27, 17], [27, 17], [0, 17], [-13, 1], [13, 1], [0, -5]].map(([x, z]) => ({x, z}));
  const LEVERS = ['RED', 'BLUE', 'YELLOW'];
  const LEVELS = {
    easy: {pace: 1.35, patience: 1.35, drain: .7},
    normal: {pace: 1, patience: 1, drain: 1},
    hard: {pace: .72, patience: .82, drain: 1.35},
  };

  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const near = (a, b, reach = REACH) => Math.hypot(a.x - b.x, a.z - b.z) <= reach;
  const pick = (state, list) => list[Math.floor(state.random() * list.length)];
  const emit = (state, type, extra) => state.events.push({type, ...extra});
  const crew = state => state.players.filter(p => !p.away);

  function create(ids, {random = Math.random, length = 360, level = 'normal'} = {}) {
    const state = {random, level: LEVELS[level], tick: 0, length: length * 60, left: length * 60, over: false, closed: false,
      rating: 80, money: 0, fixed: 0, failed: 0, events: [], players: [], jobs: [], seq: 0, nextJob: 3 * 60,
      // Long shifts get two all-hands emergencies, short ones get one.
      alarms: (length >= 300 ? [[.35, 'blackout'], [.72, 'storm']] : [[.5, 'blackout']]).map(([at, kind]) => ({at: Math.round(length * 60 * at), kind}))};
    ids.forEach(id => addPlayer(state, id));
    return state;
  }

  function addPlayer(state, id) {
    const n = state.players.length;
    const player = {id, x: (n % 4) * 1.8 - 2.7, z: 7 + Math.floor(n / 4) * 1.8, dir: 0, moving: false, carry: null, dash: 0, rest: 0,
      help: 0, working: false, away: false, held: {a: true, b: true, x: true, y: true}, stats: {fixes: 0, hauls: 0, wrong: 0, helps: 0}};
    state.players.push(player);
    return player;
  }

  // ---------- jobs ----------
  const spotsAt = list => list.map(s => ({x: s.x, z: s.z, progress: 0, done: false}));
  const fetch = (item, ride, count = 1) => ({type: 'fetch', item, spot: ride.at, count, need: count});
  // `need` workers per spot; `together` means every spot must be manned at the same moment.
  const hold = (spots, seconds, {need = 1, together = false, verb = 'Hold A'} = {}) => ({type: 'hold', spots: spotsAt(spots), need, together, verb, dur: seconds * 60});

  const KINDS = {
    fuse: {title: 'BLOWN FUSE', steps: (state, ride) => [fetch('fuse', ride)]},
    gear: {title: 'STRIPPED GEAR', steps: (state, ride) => [fetch('gear', ride), hold([ride.at], 2.5)]},
    fire: {title: 'ON FIRE', hot: true, steps: (state, ride, n) => [fetch('water', ride, clamp(Math.ceil(n / 2), 1, 3))]},
    jam: {title: 'JAMMED SOLID', steps: (state, ride, n) => [hold([ride.at], 3, {need: Math.min(2, n), verb: 'Heave together'})]},
    wobble: {title: 'DANGEROUSLY WOBBLY', steps: (state, ride, n) => [hold([{x: ride.x - ride.solid - 1.1, z: ride.z}, {x: ride.x + ride.solid + 1.1, z: ride.z}].slice(0, Math.min(2, n)), 2.5, {together: true, verb: 'Brace both sides'})]},
    code: {title: 'SAFETY LOCKOUT', steps: (state, ride, n) => {
      const code = Array.from({length: n > 3 ? 5 : 4}, () => Math.floor(state.random() * 3));
      // The code goes to whoever holds the fewest, so it gets shouted across the room.
      const load = p => state.jobs.filter(j => j.steps[j.at].reader === p.id).length;
      const least = Math.min(...crew(state).map(load));
      return [{type: 'code', spot: ride.at, code, entered: 0, reader: pick(state, crew(state).filter(p => load(p) === least))?.id}];
    }},
    escape: {title: 'ESCAPED ANIMALS', steps: (state, ride, n) => {
      const count = clamp(Math.ceil(n / 2), 1, 4);
      const critters = Array.from({length: count}, () => ({x: (state.random() - .5) * 40, z: (state.random() - .5) * 26, dir: state.random() * 6.3, holder: null, done: false}));
      return [{type: 'chase', spot: ride.at, critters}];
    }},
    popcorn: {title: 'OUT OF POPCORN', only: 'snacks', steps: (state, ride, n) => [fetch('corn', ride, clamp(Math.ceil(n / 2), 1, 3))]},
    blackout: {title: 'TOTAL BLACKOUT', alarm: true, steps: (state, ride, n) => [hold(BREAKERS.slice(0, clamp(n, 1, 4)), 2, {together: true, verb: 'Hold every breaker at once'})]},
    storm: {title: 'STORM WARNING', alarm: true, steps: (state, ride, n) => [hold(TIEDOWNS.slice(0, clamp(n + 3, 4, 10)), 1.5, {verb: 'Tie down the tents'})]},
  };

  function addJob(state, kind, ride) {
    const spec = KINDS[kind], n = crew(state).length || 1;
    const patience = Math.round((spec.alarm ? 45 : spec.hot ? 45 : 60) * state.level.patience * (n === 1 ? 1.3 : 1) * 60);
    const job = {id: ++state.seq, kind, title: spec.title, alarm: Boolean(spec.alarm), ride: ride?.key ?? null, steps: spec.steps(state, ride, n), at: 0, left: patience, patience};
    state.jobs.push(job);
    emit(state, spec.alarm ? 'alarm' : 'job', {job});
    return job;
  }

  function spawn(state) {
    const n = crew(state).length || 1;
    const free = RIDES.filter(r => !state.jobs.some(j => j.ride === r.key));
    if (!free.length || state.jobs.filter(j => !j.alarm).length >= Math.min(6, 1 + Math.ceil(n * .6))) return;
    const ride = pick(state, free);
    const running = new Set(state.jobs.map(j => j.kind));
    const kinds = Object.keys(KINDS).filter(k => !KINDS[k].alarm && (!KINDS[k].only || KINDS[k].only === ride.key) && !(k === 'escape' && running.has(k)));
    const fresh = kinds.filter(k => !running.has(k));
    addJob(state, pick(state, fresh.length ? fresh : kinds), ride);
  }

  function remove(state, job) {
    state.jobs = state.jobs.filter(j => j !== job);
    for (const p of state.players) if (p.carry?.job === job.id) p.carry = null;
  }
  function advance(state, job) {
    emit(state, 'step', {job});
    if (++job.at < job.steps.length) return;
    job.at = job.steps.length - 1;
    remove(state, job);
    state.fixed++;
    state.rating = clamp(state.rating + (job.alarm ? 12 : 4), 0, 100);
    state.money += job.alarm ? 500 : 120 + Math.round(job.left / 60) * 3;
    emit(state, 'done', {job});
  }

  // ---------- what a worker can do right here ----------
  // Returns {label, kind, job, spot, critter, item} for the thing under this worker's feet.
  function reachable(state, p) {
    for (const job of state.jobs) {
      const step = job.steps[job.at];
      if (step.type === 'code' && near(p, step.spot)) return {kind: 'code', job, label: `Pull the levers · ${step.entered}/${step.length ?? step.code.length}`};
    }
    if (p.carry) {
      for (const job of state.jobs) {
        const step = job.steps[job.at];
        if (step.type === 'fetch' && p.carry.item === step.item && near(p, step.spot)) return {kind: 'give', job, label: `A: use ${ITEMS[step.item].name}`};
        if (step.type === 'chase' && p.carry.job === job.id && near(p, step.spot)) return {kind: 'return', job, label: 'A: put it back'};
      }
    } else {
      for (const job of state.jobs) {
        const step = job.steps[job.at];
        if (step.type !== 'chase') continue;
        const critter = step.critters.find(c => !c.done && c.holder === null && near(p, c, 1.8));
        if (critter) return {kind: 'grab', job, critter, label: 'A: grab it'};
      }
    }
    for (const job of state.jobs) {
      const step = job.steps[job.at];
      if (step.type !== 'hold') continue;
      const spot = step.spots.find(s => !s.done && near(p, s));
      if (spot) return {kind: 'hold', job, spot, label: step.verb};
    }
    for (const [item, at] of Object.entries(ITEMS)) {
      if (near(p, at) && p.carry?.item !== item && !p.carry?.job) return {kind: 'take', item, label: `A: take ${at.name}`};
    }
    return null;
  }

  function move(state, p, input) {
    let x = input.x || 0, z = input.y || 0;
    const length = Math.hypot(x, z);
    if (length < .2) x = z = 0;
    else if (length > 1) { x /= length; z /= length; }
    p.moving = Boolean(x || z);
    if (p.moving) p.dir = Math.atan2(x, z);
    const speed = (p.dash > 0 ? DASH : SPEED) * (p.carry ? .88 : 1);
    if (p.dash > 0 && !p.moving) { x = Math.sin(p.dir); z = Math.cos(p.dir); }
    p.x = clamp(p.x + x * speed * TICK, -HALF_W, HALF_W);
    p.z = clamp(p.z + z * speed * TICK, -HALF_D, HALF_D);
    // Wind shoves everyone around until the storm is tied down.
    if (state.jobs.some(j => j.kind === 'storm')) p.x = clamp(p.x + Math.sin(state.tick / 90) * 1.8 * TICK, -HALF_W, HALF_W);
    for (const s of SOLIDS) {
      const d = Math.hypot(p.x - s.x, p.z - s.z), min = s.solid + .5;
      if (d < min) { p.x = s.x + (d ? (p.x - s.x) / d : 0) * min; p.z = s.z + (d ? (p.z - s.z) / d : 1) * min; }
    }
  }

  function act(state, p, input) {
    const is = {a: Boolean(input.a), b: Boolean(input.b), x: Boolean(input.dash), y: Boolean(input.help)};
    const pressed = k => is[k] && !p.held[k];
    p.rest = Math.max(0, p.rest - 1);
    p.help = Math.max(0, p.help - 1);
    p.dash = Math.max(0, p.dash - 1);
    p.working = false;
    if (pressed('y') && !p.help) { p.help = 4 * 60; p.stats.helps++; emit(state, 'help', {player: p}); }
    const here = reachable(state, p);
    if (here?.kind === 'code') {
      const step = here.job.steps[here.job.at];
      const lever = ['a', 'b', 'x'].findIndex(pressed);
      if (lever >= 0) {
        if (step.code[step.entered] === lever) {
          emit(state, 'lever', {player: p});
          if (++step.entered === step.code.length) { p.stats.fixes++; advance(state, here.job); }
        } else {
          step.entered = 0;
          here.job.left = Math.max(60, here.job.left - 4 * 60);
          p.stats.wrong++;
          emit(state, 'wrong', {player: p});
        }
      }
    } else {
      if (pressed('x') && !p.rest) { p.dash = 18; p.rest = 90; emit(state, 'dash', {player: p}); }
      if (pressed('b') && p.carry) drop(state, p);
      if (pressed('a') && here) {
        if (here.kind === 'take') { p.carry = {item: here.item}; emit(state, 'take', {player: p}); }
        if (here.kind === 'grab') { here.critter.holder = p.id; p.carry = {item: 'critter', job: here.job.id}; emit(state, 'grab', {player: p}); }
        if (here.kind === 'give') {
          const step = here.job.steps[here.job.at];
          p.carry = null;
          p.stats.hauls++;
          emit(state, 'give', {player: p});
          if (--step.need === 0) advance(state, here.job);
        }
        if (here.kind === 'return') {
          const step = here.job.steps[here.job.at];
          step.critters.find(c => c.holder === p.id).done = true;
          p.carry = null;
          p.stats.hauls++;
          emit(state, 'give', {player: p});
          if (step.critters.every(c => c.done)) advance(state, here.job);
        }
      }
      if (is.a && here?.kind === 'hold') p.working = here;
    }
    p.held = is;
  }

  function drop(state, p) {
    if (p.carry?.job) {
      const step = state.jobs.find(j => j.id === p.carry.job)?.steps[0];
      const critter = step?.critters.find(c => c.holder === p.id);
      if (critter) Object.assign(critter, {holder: null, x: p.x, z: p.z});
    }
    p.carry = null;
  }

  function work(state) {
    for (const job of [...state.jobs]) {
      const step = job.steps[job.at];
      if (step.type !== 'hold') continue;
      const open = step.spots.filter(s => !s.done);
      const at = open.map(s => state.players.filter(p => p.working?.spot === s));
      const all = at.every(list => list.length >= step.need);
      open.forEach((spot, i) => {
        const manned = step.together ? all : at[i].length >= step.need;
        // Extra hands speed things up; letting go slowly undoes the work.
        spot.progress = manned ? spot.progress + 1 + .5 * (at[i].length - step.need) : Math.max(0, spot.progress - .5);
        if (spot.progress >= step.dur) {
          spot.done = true;
          for (const p of at[i]) p.stats.fixes++;
        }
      });
      if (step.spots.every(s => s.done)) advance(state, job);
    }
  }

  function critters(state) {
    for (const job of state.jobs) {
      const step = job.steps[job.at];
      if (step.type !== 'chase') continue;
      for (const c of step.critters) {
        if (c.done) continue;
        const holder = state.players.find(p => p.id === c.holder);
        if (holder) { c.x = holder.x; c.z = holder.z; continue; }
        const chaser = crew(state).find(p => near(p, c, 5) && !p.carry);
        // Scamper away from the closest worker, slower than a worker runs.
        if (chaser) c.dir = Math.atan2(c.x - chaser.x, c.z - chaser.z) + Math.sin(state.tick / 20 + c.dir) * .5;
        else if (state.random() < .02) c.dir = state.random() * 6.3;
        const speed = chaser ? 4.4 : 1.6;
        const x = c.x + Math.sin(c.dir) * speed * TICK, z = c.z + Math.cos(c.dir) * speed * TICK;
        const blocked = Math.abs(x) > HALF_W - 1 || Math.abs(z) > HALF_D - 1 || SOLIDS.some(s => Math.hypot(x - s.x, z - s.z) < s.solid + .4);
        if (blocked) c.dir += 1.7;
        else { c.x = x; c.z = z; }
      }
    }
  }

  // One 60th of a second. `inputs` maps player id to {x, y, a, b, dash, help}; a missing player is away.
  function step(state, inputs) {
    state.events = [];
    if (state.over) return state.events;
    state.tick++;
    state.left--;
    for (const p of state.players) {
      const input = inputs[p.id];
      if (!input) {
        if (!p.away) { drop(state, p); p.away = true; p.working = false; }
        continue;
      }
      p.away = false;
      move(state, p, input);
      act(state, p, input);
    }
    work(state);
    critters(state);

    const n = crew(state).length;
    // A code nobody can read is handed to someone who is still here.
    for (const job of state.jobs) {
      const now = job.steps[job.at];
      if (now.type === 'code' && n && !crew(state).some(p => p.id === now.reader)) now.reader = pick(state, crew(state)).id;
    }
    const alarm = state.alarms[0];
    if (alarm && state.tick >= alarm.at) {
      state.alarms.shift();
      addJob(state, alarm.kind, null);
    }
    if (n && --state.nextJob <= 0 && !state.jobs.some(j => j.alarm)) {
      spawn(state);
      const rush = 1 - .35 * state.tick / state.length;
      state.nextJob = Math.round(Math.max(5, 24 / (.6 + .35 * n)) * state.level.pace * rush * 60);
    }
    // A bigger crew has more jobs open at once, so each one stings a little less.
    const sting = state.level.drain / Math.max(1, Math.sqrt(n / 2));
    for (const job of [...state.jobs]) {
      if (--job.left > 0) continue;
      remove(state, job);
      state.failed++;
      state.rating = clamp(state.rating - (job.alarm ? 20 : 11) * sting, 0, 100);
      emit(state, 'fail', {job});
    }
    const dark = state.jobs.some(j => j.kind === 'blackout');
    const open = dark ? 0 : RIDES.length - state.jobs.filter(j => j.ride).length;
    state.money += open * 4 * TICK;
    state.rating = clamp(state.rating + (state.jobs.length ? -.09 * state.jobs.length * sting : .4) * TICK, 0, 100);
    if (state.rating <= 0 || state.left <= 0) {
      state.over = true;
      state.closed = state.rating <= 0;
      emit(state, 'over');
    }
    return state.events;
  }

  const stars = state => state.closed ? 0 : state.rating >= 80 ? 3 : state.rating >= 55 ? 2 : 1;
  // Where a job wants people right now, for markers, maps and arrows.
  function targets(job) {
    const step = job.steps[job.at];
    if (step.type === 'hold') return step.spots.filter(s => !s.done);
    if (step.type === 'chase') return [step.spot, ...step.critters.filter(c => !c.done && c.holder === null)];
    return [step.spot];
  }
  // One line saying what to do next, shared by the TV and the phones.
  function task(job) {
    const step = job.steps[job.at];
    const where = RIDES.find(r => r.key === job.ride)?.name ?? 'the whole park';
    const what = step.type === 'fetch' ? `Bring ${ITEMS[step.item].name}${step.need > 1 ? ' ×' + step.need : ''}`
      : step.type === 'code' ? 'Pull levers in order'
      : step.type === 'chase' ? `Catch ${step.critters.filter(c => !c.done).length} and bring back`
      : step.need > 1 ? `${step.verb} (${step.need} people)` : step.verb;
    return {where, what};
  }

  // What one phone needs to draw the park: the same shape as the state, rounded, with only the
  // current step of each job and no lever code unless this worker is the one who reads it out.
  // It has to fit the relay's 8 KB frame.
  const r1 = n => Math.round(n * 10) / 10;
  const spot = s => ({x: r1(s.x), z: r1(s.z)});
  function snapshot(state, viewer) {
    return {
      tick: state.tick, left: state.left, rating: Math.round(state.rating), money: Math.round(state.money),
      players: state.players.filter(p => !p.away).map(p => ({id: p.id, name: p.name, color: p.color, ...spot(p), dir: r1(p.dir),
        moving: p.moving, carry: p.carry, help: p.help > 0, working: Boolean(p.working)})),
      jobs: state.jobs.map(job => {
        const s = job.steps[job.at], step = {type: s.type, item: s.item, need: s.need, verb: s.verb, together: s.together, entered: s.entered, reader: s.reader};
        if (s.spot) step.spot = spot(s.spot);
        if (s.spots) step.spots = s.spots.map(o => ({...spot(o), done: o.done, progress: Math.round(o.progress / s.dur * 100) / 100}));
        if (s.critters) step.critters = s.critters.map(c => ({...spot(c), dir: r1(c.dir), holder: c.holder, done: c.done}));
        if (s.code) Object.assign(step, {length: s.code.length, code: s.reader === viewer ? s.code : undefined});
        return {id: job.id, kind: job.kind, title: job.title, alarm: job.alarm, ride: job.ride, at: 0, left: job.left, patience: job.patience, steps: [step]};
      }),
    };
  }

  const sim = {TICK, HALF_W, HALF_D, RIDES, ITEMS, BREAKERS, TIEDOWNS, LEVERS, create, addPlayer, addJob, step, reachable, stars, targets, task, snapshot};
  if (typeof module !== 'undefined') module.exports = sim;
  else window.controlSim = sim;
})();
