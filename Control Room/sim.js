'use strict';
// Control Room rules, with no drawing, so node can test them. The park keeps breaking; workers run
// to each problem and fix it. A worker's `yaw` is where they face: forward is (sin yaw, cos yaw).
(() => {
  const maps = typeof module !== 'undefined' ? require('./maps.js') : window.controlMaps;
  const TICK = 1 / 60, SPEED = 8.5, DASH = 17, REACH = 2.4, TURN = 2.8, BELT = 5;
  const ITEMS = {fuse: '#ffb02e', gear: '#b9c4d6', water: '#39b7ff', corn: '#fff1a8'};
  const LEVERS = ['RED', 'BLUE', 'YELLOW'];
  const LEVER_COLORS = ['#ff6b6b', '#6bb6ff', '#ffd93d'];
  const LEVELS = {
    easy: {pace: 1.35, patience: 1.35, drain: .7},
    normal: {pace: 1, patience: 1, drain: 1},
    hard: {pace: .75, patience: .85, drain: 1.3},
  };

  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const near = (a, b, reach = REACH) => Math.hypot(a.x - b.x, a.z - b.z) <= reach;
  const pick = (state, list) => list[Math.floor(state.random() * list.length)];
  const emit = (state, type, extra) => state.events.push({type, ...extra});
  const crew = state => state.players.filter(p => !p.away);
  const mapOf = state => maps[state.map];
  const inRect = (p, x, z, w, d, pad = 0) => Math.abs(p.x - x) < w / 2 + pad && Math.abs(p.z - z) < d / 2 + pad;

  // ---------- walking around ----------
  const circles = map => map.circles ??= [...map.rides, ...Object.values(map.items).map(i => ({x: i.x, z: i.z, solid: .8})), ...map.trees.map(t => ({x: t.x, z: t.z, solid: t.r}))];
  const rects = map => map.rects ??= [...map.walls, ...map.water];
  function blocked(map, x, z, radius = .5) {
    if (Math.abs(x) > map.half[0] - radius || Math.abs(z) > map.half[1] - radius) return true;
    return rects(map).some(([rx, rz, w, d]) => Math.abs(x - rx) < w / 2 + radius && Math.abs(z - rz) < d / 2 + radius)
      || circles(map).some(c => Math.hypot(x - c.x, z - c.z) < c.solid + radius);
  }
  function collide(map, p) {
    p.x = clamp(p.x, -map.half[0] + .6, map.half[0] - .6);
    p.z = clamp(p.z, -map.half[1] + .6, map.half[1] - .6);
    for (const [rx, rz, w, d] of rects(map)) {
      const ox = w / 2 + .6 - Math.abs(p.x - rx), oz = d / 2 + .6 - Math.abs(p.z - rz);
      if (ox <= 0 || oz <= 0) continue;
      if (ox < oz) p.x += p.x < rx ? -ox : ox;
      else p.z += p.z < rz ? -oz : oz;
    }
    for (const s of circles(map)) {
      const d = Math.hypot(p.x - s.x, p.z - s.z), min = s.solid + .5;
      if (d < min) { p.x = s.x + (d ? (p.x - s.x) / d : 0) * min; p.z = s.z + (d ? (p.z - s.z) / d : 1) * min; }
    }
  }

  // One step of movement. The phone runs this too, so first person answers the stick at once.
  // input: x strafes, y is back(+)/forward(-); p.yaw is already set.
  function walk(map, p, input, {windy = false, tick = 0} = {}) {
    let side = input.x || 0, ahead = -(input.y || 0);
    const length = Math.hypot(side, ahead);
    if (length < .18) side = ahead = 0;
    else if (length > 1) { side /= length; ahead /= length; }
    p.moving = Boolean(side || ahead);
    if (p.dash > 0 && !p.moving) ahead = 1;
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    const zone = map.zones.find(z => inRect(p, z.x, z.z, z.w, z.d));
    const speed = (p.dash > 0 ? DASH : SPEED) * (p.carry ? .9 : 1) * (zone?.kind === 'mud' ? .55 : 1);
    let vx = (sin * ahead - cos * side) * speed, vz = (cos * ahead + sin * side) * speed;
    if (zone?.kind === 'ice') {   // momentum: you steer slowly and stop slower
      const grip = TICK * 1.7;
      vx = (p.vx ?? 0) + (vx - (p.vx ?? 0)) * grip;
      vz = (p.vz ?? 0) + (vz - (p.vz ?? 0)) * grip;
    }
    p.vx = vx; p.vz = vz;
    if (zone?.kind === 'belt') { vx += zone.dx * BELT; vz += zone.dz * BELT; }
    if (windy) vx += Math.sin(tick / 90) * 2.5;
    p.x += vx * TICK;
    p.z += vz * TICK;
    collide(map, p);
    p.warp = Math.max(0, (p.warp ?? 0) - 1);
    if (!p.warp) map.portals.some(pair => pair.some((pad, end) => {
      if (!near(p, pad, 1.4)) return false;
      const out = pair[1 - end];
      Object.assign(p, {x: out.x, z: out.z, vx: 0, vz: 0, warp: 90});
      return true;
    }));
  }

  // ---------- finding the way ----------
  // A grid of one-unit cells; route() searches it from the goal so the path reads forward from you.
  function grid(map) {
    if (map.grid) return map.grid;
    const w = map.half[0] * 2, h = map.half[1] * 2, open = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) open[j * w + i] = blocked(map, i - w / 2 + .5, j - h / 2 + .5, .55) ? 0 : 1;
    const cell = p => clamp(Math.floor(p.z + h / 2), 0, h - 1) * w + clamp(Math.floor(p.x + w / 2), 0, w - 1);
    const jumps = new Map();
    for (const [a, b] of map.portals) { jumps.set(cell(a), cell(b)); jumps.set(cell(b), cell(a)); }
    return (map.grid = {w, open, cell, jumps, point: c => ({x: c % w - w / 2 + .5, z: Math.floor(c / w) - h / 2 + .5}),
      from: new Int32Array(w * h), queue: new Int32Array(w * h)});
  }
  // The nearest open cell, for goals that sit against furniture.
  function openCell(g, start) {
    if (g.open[start]) return start;
    for (let r = 1; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const c = start + dz * g.w + dx;
      if (g.open[c]) return c;
    }
    return start;
  }
  // The walking path from a to b as a list of points, or null if there is none.
  function route(map, a, b) {
    const g = grid(map), start = openCell(g, g.cell(a)), goal = openCell(g, g.cell(b));
    const {w, open, from, queue} = g;
    from.fill(-1);
    from[goal] = goal;
    queue[0] = goal;
    for (let head = 0, tail = 1; head < tail && from[start] < 0; head++) {
      const c = queue[head], x = c % w;
      const visit = n => { if (n >= 0 && n < open.length && from[n] < 0 && open[n]) { from[n] = c; queue[tail++] = n; } };
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dz) || x + dx < 0 || x + dx >= w) continue;
        if (dx && dz && !(open[c + dx] && open[c + dz * w])) continue;   // no cutting corners
        visit(c + dz * w + dx);
      }
      if (g.jumps.has(c)) visit(g.jumps.get(c));
    }
    if (from[start] < 0) return null;
    const path = [];
    for (let c = start; c !== goal; c = from[c]) path.push(g.point(from[c]));
    path.push({x: b.x, z: b.z});
    return path;
  }

  // ---------- the shift ----------
  function create(ids, {random = Math.random, length = 360, level = 'normal', map = 'pier'} = {}) {
    const state = {random, map, level: LEVELS[level], tick: 0, length: length * 60, left: length * 60, over: false, closed: false,
      rating: 80, money: 0, fixed: 0, failed: 0, events: [], players: [], jobs: [], seq: 0, nextJob: 6 * 60,
      alarms: (length >= 300 ? [[.35, 'blackout'], [.72, 'storm']] : [[.5, 'blackout']]).map(([at, kind]) => ({at: Math.round(length * 60 * at), kind}))};
    ids.forEach(id => addPlayer(state, id));
    return state;
  }

  function addPlayer(state, id) {
    const n = state.players.length, {spawn} = mapOf(state);
    const player = {id, x: spawn.x + (n % 4) * 1.8 - 2.7, z: spawn.z + Math.floor(n / 4) * 1.8, yaw: Math.PI, moving: false, carry: null, dash: 0, rest: 0,
      help: 0, working: false, away: false, focus: null, held: {a: true, b: true, x: true, y: true}, stats: {fixes: 0, hauls: 0, wrong: 0, helps: 0}};
    state.players.push(player);
    return player;
  }

  // ---------- jobs ----------
  const spotsAt = list => list.map(s => ({x: s.x, z: s.z, progress: 0, done: false}));
  const fetch = (item, ride, count = 1) => ({type: 'fetch', item, spot: ride.at, count, need: count});
  // `need` workers per spot; `together` means every spot must be manned at the same moment.
  const hold = (spots, seconds, {need = 1, together = false, verb = 'REPAIR'} = {}) => ({type: 'hold', spots: spotsAt(spots), need, together, verb, dur: seconds * 60});

  const KINDS = {
    fuse: {title: 'BLOWN FUSE', steps: (state, ride) => [fetch('fuse', ride)]},
    gear: {title: 'STRIPPED GEAR', steps: (state, ride) => [fetch('gear', ride), hold([ride.at], 2.5, {verb: 'BOLT IT ON'})]},
    fire: {title: 'ON FIRE', hot: true, steps: (state, ride, n) => [fetch('water', ride, clamp(Math.ceil(n / 2), 1, 3))]},
    jam: {title: 'JAMMED SOLID', steps: (state, ride, n) => [hold([ride.at], 3, {need: Math.min(2, n), verb: 'HEAVE'})]},
    wobble: {title: 'DANGEROUSLY WOBBLY', steps: (state, ride, n) => {
      const sides = [-1, 1].map(s => ({x: ride.x + s * (ride.solid + 1.4), z: ride.z}));
      return [hold(sides.slice(0, Math.min(2, n)), 2.5, {together: true, verb: 'BRACE'})];
    }},
    code: {title: 'SAFETY LOCKOUT', steps: (state, ride, n) => {
      const code = Array.from({length: n > 3 ? 5 : 4}, () => Math.floor(state.random() * 3));
      // The code goes to whoever holds the fewest, so it gets shouted across the room.
      const load = p => state.jobs.filter(j => j.steps[j.at].reader === p.id).length;
      const least = Math.min(...crew(state).map(load));
      return [{type: 'code', spot: ride.at, code, entered: 0, reader: pick(state, crew(state).filter(p => load(p) === least))?.id}];
    }},
    escape: {title: 'ESCAPED ANIMALS', steps: (state, ride, n) => {
      const map = mapOf(state);
      const critters = Array.from({length: clamp(Math.ceil(n / 2), 1, 4)}, () => {
        // Somewhere open and not too far from the ride they came from.
        let x = ride.at.x, z = ride.at.z;
        for (let tries = 0; tries < 30; tries++) {
          const a = state.random() * 6.3, d = 8 + state.random() * 14, tx = ride.x + Math.cos(a) * d, tz = ride.z + Math.sin(a) * d;
          if (!blocked(map, tx, tz, 1) && route(map, ride.at, {x: tx, z: tz})) { x = tx; z = tz; break; }
        }
        return {x, z, dir: state.random() * 6.3, holder: null, done: false};
      });
      return [{type: 'chase', spot: ride.at, critters}];
    }},
    popcorn: {title: 'OUT OF STOCK', only: 'snacks', steps: (state, ride, n) => [fetch('corn', ride, clamp(Math.ceil(n / 2), 1, 3))]},
    blackout: {alarm: true, steps: (state, ride, n) => [hold(mapOf(state).breakers.slice(0, clamp(n, 1, 4)), 2, {together: true, verb: 'THROW BREAKER'})]},
    storm: {alarm: true, steps: (state, ride, n) => [hold(mapOf(state).tiedowns.slice(0, clamp(n + 3, 4, 10)), 1.5, {verb: 'SECURE IT'})]},
  };

  function addJob(state, kind, ride) {
    const spec = KINDS[kind], n = crew(state).length || 1;
    const patience = Math.round((spec.alarm ? 75 : spec.hot ? 70 : 90) * state.level.patience * (n === 1 ? 1.25 : 1) * 60);
    const job = {id: ++state.seq, kind, title: spec.title ?? mapOf(state).alarms[kind], alarm: Boolean(spec.alarm), ride: ride?.key ?? null,
      steps: spec.steps(state, ride, n), at: 0, left: patience, patience};
    state.jobs.push(job);
    emit(state, spec.alarm ? 'alarm' : 'job', {job});
    return job;
  }

  function spawn(state) {
    const n = crew(state).length || 1;
    const free = mapOf(state).rides.filter(r => !state.jobs.some(j => j.ride === r.key));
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
    const names = maps[state.map].itemNames;
    for (const job of state.jobs) {
      const step = job.steps[job.at];
      if (step.type === 'code' && near(p, step.spot)) return {kind: 'code', job, label: `LEVER ${step.entered + 1} OF ${step.length ?? step.code.length}`};
    }
    if (p.carry) {
      for (const job of state.jobs) {
        const step = job.steps[job.at];
        if (step.type === 'fetch' && p.carry.item === step.item && near(p, step.spot)) return {kind: 'give', job, label: `FIT ${names[step.item].toUpperCase()}`};
        if (step.type === 'chase' && p.carry.job === job.id && near(p, step.spot)) return {kind: 'return', job, label: 'PUT IT BACK'};
      }
    } else {
      for (const job of state.jobs) {
        const step = job.steps[job.at];
        if (step.type !== 'chase') continue;
        const critter = step.critters.find(c => !c.done && c.holder === null && near(p, c, 2.2));
        if (critter) return {kind: 'grab', job, critter, label: 'GRAB IT'};
      }
    }
    for (const job of state.jobs) {
      const step = job.steps[job.at];
      if (step.type !== 'hold') continue;
      const spot = step.spots.find(s => !s.done && near(p, s));
      if (spot) return {kind: 'hold', job, spot, label: `HOLD: ${step.verb}`};
    }
    for (const [item, at] of Object.entries(maps[state.map].items)) {
      if (near(p, at) && p.carry?.item !== item && !p.carry?.job) return {kind: 'take', item, label: `GRAB ${names[item].toUpperCase()}`};
    }
    return null;
  }

  // ---------- what a worker should do next ----------
  const byUrgency = state => [...state.jobs].sort((a, b) => b.alarm - a.alarm || a.left - b.left);
  function goals(state, p, job) {
    const step = job.steps[job.at], map = maps[state.map];
    if (step.type === 'fetch') return p.carry?.item === step.item ? [step.spot] : [map.items[step.item]];
    if (step.type === 'chase') return p.carry?.job === job.id ? [step.spot] : step.critters.filter(c => !c.done && c.holder === null);
    if (step.type === 'code') return [step.spot];
    return ringFor(state, p, job);
  }
  // Jobs with several rings hand each worker their own: shortest worker-to-ring pairs first.
  function ringFor(state, p, job) {
    const open = job.steps[job.at].spots.filter(s => !s.done);
    if (open.length < 2) return open;
    const team = crew(state).filter(q => q === p || q.focus === job.id);
    const pairs = team.flatMap(q => open.map(s => ({q, s, d: Math.hypot(q.x - s.x, q.z - s.z)}))).sort((a, b) => a.d - b.d);
    const load = new Map(open.map(s => [s, 0])), mine = new Map();
    // Everyone gets a ring before any ring gets a second worker.
    for (let round = 1; mine.size < team.length; round++) {
      for (const {q, s} of pairs) if (!mine.has(q) && load.get(s) < round) { mine.set(q, s); load.set(s, round); }
    }
    return [mine.get(p)];
  }
  const closest = (p, list) => [...list].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];

  // Which job each worker is on. Hands full decides it; otherwise spread the crew out.
  function assign(state, p) {
    if (p.carry?.job) return (p.focus = p.carry.job);
    if (p.carry) {
      const wants = state.jobs.filter(j => j.steps[j.at].item === p.carry.item);
      if (wants.length) return (p.focus = wants.some(j => j.id === p.focus) ? p.focus : wants[0].id);
    }
    const alarm = state.jobs.find(j => j.alarm);
    if (alarm) return (p.focus = alarm.id);
    if (state.jobs.some(j => j.id === p.focus)) return p.focus;
    const score = job => {
      const goal = closest(p, goals(state, p, job)) ?? p;
      const taken = crew(state).filter(q => q !== p && q.focus === job.id).length;
      const now = job.steps[job.at], hands = now.type === 'hold' ? Math.max(now.need, now.together ? now.spots.length : 1) : 1;
      // Join a job that is short of hands; leave a covered one alone.
      const crowd = taken >= hands ? taken * 45 : taken ? -40 : 0;
      const mineToRead = job.steps[job.at].reader === p.id && crew(state).length > 1;
      return Math.hypot(goal.x - p.x, goal.z - p.z) + crowd + (mineToRead ? 80 : 0) + job.left / 180;
    };
    return (p.focus = [...state.jobs].sort((a, b) => score(a) - score(b))[0]?.id ?? null);
  }

  // The plain-language plan for a worker's current job, shared by the TV and the phones.
  function objective(state, p) {
    const job = state.jobs.find(j => j.id === p.focus) ?? byUrgency(state)[0];
    if (!job) return null;
    const map = maps[state.map], step = job.steps[job.at], first = job.steps[0];
    const where = map.rides.find(r => r.key === job.ride)?.name ?? 'the whole park';
    let steps, now = 0;
    const target = closest(p, goals(state, p, job)) ?? null;
    if (first.type === 'fetch') {
      const item = map.itemNames[first.item];
      steps = [`Grab ${item} at ${map.places[first.item]}`, `Carry it to ${where}`];
      if (job.kind === 'gear') steps.push('Stand in the ring and HOLD A');
      if (step.need > 1) steps[1] += ` (${step.need} still needed)`;
      now = step.type === 'hold' ? 2 : p.carry?.item === step.item ? 1 : 0;
    } else if (step.type === 'chase') {
      const left = step.critters.filter(c => !c.done).length;
      steps = [`Chase down an animal (${left} loose)`, 'Press A to grab it', `Run it back to ${where}`];
      now = p.carry?.job === job.id ? 2 : target && near(p, target, 2.2) ? 1 : 0;
    } else if (step.type === 'code') {
      const reader = state.players.find(q => q.id === step.reader);
      steps = [`Go to the ${where} panel`, step.reader === p.id ? 'YOU have the colors: shout them' : `Ask ${reader?.name ?? 'the reader'} for the colors`, 'Press them in order: A, B, X'];
      now = target && near(p, target) ? 2 : 0;
    } else if (job.alarm) {
      const left = step.spots.filter(s => !s.done).length;
      steps = step.together ? [`Split up, one per ring (${left} rings)`, 'Everyone HOLD A at the same time'] : [`Run to a ring (${left} left)`, `HOLD A to ${step.verb.toLowerCase()}`];
      now = target && near(p, target) ? 1 : 0;
    } else {
      steps = [`Go to ${where}`, step.need > 1 ? 'Wait for a partner, then both HOLD A' : step.together && step.spots.length > 1 ? 'One on each side: HOLD A together' : 'HOLD A until the ring fills'];
      now = target && near(p, target) ? 1 : 0;
    }
    return {job, title: job.title, where, steps, now, target};
  }

  // Which way to turn for the next stretch of the walk: 0 is straight ahead, positive is to the right.
  function heading(state, p, target, yaw = p.yaw) {
    const path = route(maps[state.map], p, target) ?? [target];
    const next = path.find((s, i) => i === path.length - 1 || Math.hypot(s.x - p.x, s.z - p.z) > 4);
    let angle = yaw - Math.atan2(next.x - p.x, next.z - p.z);
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    return {angle, meters: Math.round(Math.hypot(target.x - p.x, target.z - p.z))};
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
      if (pressed('x') && !p.rest) { p.dash = 18; p.rest = 75; emit(state, 'dash', {player: p}); }
      if (pressed('b')) {
        if (p.carry) drop(state, p);
        else if (state.jobs.length > 1) {   // empty hands: look at the next job
          const list = byUrgency(state);
          p.focus = list[(list.findIndex(j => j.id === p.focus) + 1) % list.length].id;
          emit(state, 'next', {player: p});
        }
      }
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
    const map = mapOf(state);
    for (const job of state.jobs) {
      const step = job.steps[job.at];
      if (step.type !== 'chase') continue;
      for (const c of step.critters) {
        if (c.done) continue;
        const holder = state.players.find(p => p.id === c.holder);
        if (holder) { c.x = holder.x; c.z = holder.z; continue; }
        const chaser = crew(state).find(p => near(p, c, 6) && !p.carry);
        // Scamper away from the closest worker, slower than a worker runs.
        if (chaser) c.dir = Math.atan2(c.x - chaser.x, c.z - chaser.z) + Math.sin(state.tick / 20 + c.dir) * .5;
        else if (state.random() < .02) c.dir = state.random() * 6.3;
        const speed = chaser ? 5 : 1.6;
        const x = c.x + Math.sin(c.dir) * speed * TICK, z = c.z + Math.cos(c.dir) * speed * TICK;
        if (blocked(map, x, z)) c.dir += 1.7;
        else { c.x = x; c.z = z; }
      }
    }
  }

  // One 60th of a second. `inputs` maps player id to {x, y, turn, yaw, a, b, dash, help}; a missing
  // player is away. `yaw` sets the facing outright (a phone that looks for itself); `turn` is a rate.
  function step(state, inputs) {
    state.events = [];
    if (state.over) return state.events;
    state.tick++;
    state.left--;
    const map = mapOf(state), windy = state.jobs.some(j => j.kind === 'storm');
    for (const p of state.players) {
      const input = inputs[p.id];
      if (!input) {
        if (!p.away) { drop(state, p); p.away = true; p.working = false; }
        continue;
      }
      p.away = false;
      if (Number.isFinite(input.yaw)) p.yaw = input.yaw;
      else if (Math.abs(input.turn ?? 0) > .15) p.yaw -= input.turn * TURN * TICK;
      walk(map, p, input, {windy, tick: state.tick});
      act(state, p, input);
      assign(state, p);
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
      state.nextJob = Math.round(Math.max(6, 28 / (.6 + .35 * n)) * state.level.pace * rush * 60);
    }
    // A bigger crew has more jobs open at once, so each one stings a little less.
    const sting = state.level.drain / Math.max(1, Math.sqrt(n / 2));
    for (const job of [...state.jobs]) {
      if (--job.left > 0) continue;
      remove(state, job);
      state.failed++;
      state.rating = clamp(state.rating - (job.alarm ? 18 : 10) * sting, 0, 100);
      emit(state, 'fail', {job});
    }
    const dark = state.jobs.some(j => j.kind === 'blackout');
    const open = dark ? 0 : map.rides.length - state.jobs.filter(j => j.ride).length;
    state.money += open * 3 * TICK;
    state.rating = clamp(state.rating + (state.jobs.length ? -.07 * state.jobs.length * sting : .4) * TICK, 0, 100);
    if (state.rating <= 0 || state.left <= 0) {
      state.over = true;
      state.closed = state.rating <= 0;
      emit(state, 'over');
    }
    return state.events;
  }

  const stars = state => state.closed ? 0 : state.rating >= 80 ? 3 : state.rating >= 55 ? 2 : 1;
  // Where a job wants people right now, for markers and maps.
  function targets(job) {
    const step = job.steps[job.at];
    if (step.type === 'hold') return step.spots.filter(s => !s.done);
    if (step.type === 'chase') return [step.spot, ...step.critters.filter(c => !c.done && c.holder === null)];
    return [step.spot];
  }
  // One line saying what a job needs, for alert lists and pop-ups.
  function task(job, key) {
    const step = job.steps[job.at], map = maps[key];
    const where = map.rides.find(r => r.key === job.ride)?.name ?? 'the whole park';
    const what = step.type === 'fetch' ? `Bring ${map.itemNames[step.item]}${step.need > 1 ? ' ×' + step.need : ''}`
      : step.type === 'code' ? 'Pull levers in color order'
      : step.type === 'chase' ? `Catch ${step.critters.filter(c => !c.done).length} and bring back`
      : job.kind === 'storm' ? map.tie
      : step.together && step.spots.length > 1 ? `${step.spots.length} people HOLD at once`
      : step.need > 1 ? `${step.need} people HOLD together` : 'Hold A to repair';
    return {where, what};
  }

  // What one phone needs to draw the park: the same shape as the state, rounded, with only the
  // current step of each job and no lever code unless this worker is the one who reads it out.
  // It has to fit the relay's 8 KB frame.
  const r1 = n => Math.round(n * 10) / 10;
  const spot = s => ({x: r1(s.x), z: r1(s.z)});
  function snapshot(state, viewer) {
    return {
      map: state.map, tick: state.tick, left: state.left, rating: Math.round(state.rating), money: Math.round(state.money),
      players: state.players.filter(p => !p.away).map(p => ({id: p.id, name: p.name, color: p.color, ...spot(p), yaw: Math.round(p.yaw * 100) / 100,
        moving: p.moving, carry: p.carry, help: p.help > 0, working: Boolean(p.working), focus: p.focus, dash: p.dash})),
      jobs: state.jobs.map(job => {
        const s = job.steps[job.at], step = {type: s.type, item: s.item, need: s.need, verb: s.verb, together: s.together, entered: s.entered, reader: s.reader};
        if (s.spot) step.spot = spot(s.spot);
        if (s.spots) step.spots = s.spots.map(o => ({...spot(o), done: o.done, progress: Math.round(o.progress / s.dur * 100) / 100}));
        if (s.critters) step.critters = s.critters.map(c => ({...spot(c), dir: r1(c.dir), holder: c.holder, done: c.done}));
        if (s.code) Object.assign(step, {length: s.code.length, code: s.reader === viewer ? s.code : undefined});
        const first = job.steps[0];
        return {id: job.id, kind: job.kind, title: job.title, alarm: job.alarm, ride: job.ride, at: job.at, left: job.left, patience: job.patience,
          steps: job.at ? [{type: first.type, item: first.item}, step] : [step]};
      }),
    };
  }

  const sim = {TICK, TURN, ITEMS, LEVERS, LEVER_COLORS, maps, create, addPlayer, addJob, step, walk, route, blocked, reachable, objective, heading, stars, targets, task, snapshot};
  if (typeof module !== 'undefined') module.exports = sim;
  else window.controlSim = sim;
})();
