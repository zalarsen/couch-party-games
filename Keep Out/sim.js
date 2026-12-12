'use strict';
// Keep Out! rules and physics, with no drawing, so node can test them. One defender builds towers
// with gold; everyone else platforms up the fortress to break the crystal. y is up. A body's y is
// the height of its feet (runners) or its centre (balls and boulders).
(() => {
  const TICK = 1 / 60, GRAVITY = 24, SPEED = 6.5, JUMP = 9.6, RADIUS = .45, FALL = -7;
  const WAVES = 3, INTRO = 3, BUILD = [20, 12, 12], RAID = 45;
  // A bigger party gives the defender a bigger purse.
  const startGold = n => n < 2 ? 140 : 190 + 10 * n, waveGold = n => n < 2 ? 40 : 60 + 10 * n;
  const INCOME = 3, BOUNTY = 15, INTEREST = .25, INTEREST_CAP = 100, SELL = .6;
  const SANCTUARY = 2.5, HOLD = 3;
  const METEOR = {cost: 60, cooldown: 6, delay: 1.2, radius: 2.6};
  // Gold mines pay by the second, in breaks and raids. A raider who stands by one for a moment wrecks it.
  const MINE = {rate: [0, .8, 1.4, 2.1], wreck: 1.2, radius: 1.3};

  const TOWERS = {
    cannon: {name: 'Cannon', pad: 'side', cost: 100, text: 'Lobs bouncing iron balls ahead of runners.'},
    fan: {name: 'Gale Fan', pad: 'side', cost: 70, text: 'Blows runners off the ledge.'},
    hammer: {name: 'Hammer', pad: 'floor', cost: 100, text: 'A swinging pendulum across the path.'},
    spikes: {name: 'Spikes', pad: 'floor', cost: 80, hidden: true, text: 'Hidden. Hurts whoever steps on it.'},
    spring: {name: 'Spring Trap', pad: 'floor', cost: 50, hidden: true, text: 'Hidden. Flings runners into the void.'},
    ice: {name: 'Ice Slick', pad: 'floor', cost: 40, text: 'No grip. Great before a gap.'},
    boulder: {name: 'Boulder Chute', pad: 'drop', cost: 160, text: 'Rolls a boulder down the whole tier.'},
    mine: {name: 'Gold Mine', pad: 'mine', cost: 90, text: 'Pays gold every second. Raiders can wreck it.'},
  };

  // ---------- the fortress ----------
  const box = (x0, x1, z0, z1, y, extra) => ({x0, x1, z0, z1, y, ...extra});
  const mover = (x, w, z0, z1, y, axis, amp, period, phase = 0) => box(x - w / 2, x + w / 2, z0, z1, y, {move: {axis, amp, period, phase}});
  const BASE = {
    name: 'Skyfort', sky: '#141033', sx: 1, sz: 1, gate: {x: -14, z: 6.5},
    // A checkpoint is reached on a ledge at this height, and (optionally) on this side of the fortress.
    cp: [null, {y0: 2.3, y1: 2.5}, {y0: 4.7, y1: 9, z0: -99, z1: -3}],
    solids: [
      // bottom tier, left to right
      box(-21, -9, 4, 9, 0), box(-4, 5, 4, 9, 0), box(10, 21, 4, 9, 0),
      // stairs up on the right
      box(15, 21, 2.5, 4, 1.2),
      // middle tier, right to left
      box(10, 21, -2.5, 2.5, 2.4), box(-4, 5, -2.5, 2.5, 2.4), box(-21, -9, -2.5, 2.5, 2.4),
      // stairs up on the left
      box(-21, -15, -4, -2.5, 3.6),
      // top tier, left to right, then the keep
      box(-21, -10, -9, -4, 4.8), box(-6, 2, -9, -4, 4.8), box(5.5, 8, -9, -4, 4.8), box(12, 21, -10, -3, 6),
      // risky ledges that hold shields
      box(-8, -6, 11, 12.5, 1.2), box(1, 3, -.9, .9, 5), box(-8.8, -7.2, -11.5, -10, 6),
      // plots for gold mines (kept last, so the CPU routes still index the solids above)
      box(-1.5, .9, 10.3, 12.1, 0), box(0, 2.2, 2.5, 4, 2.4), box(-4.5, -1.5, -11.5, -9, 4.8),
    ],
    movers: [
      mover(-6.5, 2.4, 5, 8, 0, 'x', 1.3, 4), mover(7.5, 2.4, 5, 8, 0, 'x', 1.3, 3.6, .5),
      mover(7.5, 2.4, -1.5, 1.5, 2.4, 'x', 1.3, 3.8, .25), mover(-6.5, 2.4, -1.5, 1.5, 2.4, 'x', 1.3, 3.2, .75),
      mover(-8, 2.4, -8, -5, 4.8, 'x', .8, 3), mover(10, 2.4, -8, -5, 5.4, 'y', .6, 3.4),
    ],
    spawn: {x: -18.5, y: 0, z: 6.5},
    checkpoints: [{x: -18.5, y: 0, z: 6.5}, {x: 17.5, y: 2.4, z: 0}, {x: -17.5, y: 4.8, z: -6.5}],
    crystal: {x: 17.5, y: 6, z: -6.5},
    shields: [{x: -7, y: 1.2, z: 11.7}, {x: 2, y: 5, z: 0}, {x: -8, y: 6, z: -10.7}],
    pads: [
      // floor traps, on the path itself
      ['floor', -12, 0, 6.5], ['floor', -2, 0, 6.5], ['floor', 3, 0, 6.5], ['floor', 13, 0, 6.5],
      ['floor', 13, 2.4, 0], ['floor', 2, 2.4, 0], ['floor', -2, 2.4, 0], ['floor', -12, 2.4, 0],
      ['floor', -13, 4.8, -6.5], ['floor', -4, 4.8, -6.5], ['floor', 0, 4.8, -6.5], ['floor', 14, 6, -6.5],
      // perches beside the path; dir is which way they face along z
      ['side', -13, .5, 10.5, -1], ['side', 1, .5, 10.5, -1], ['side', 14, .5, 10.5, -1],
      ['side', 13, 2.9, -3.3, 1], ['side', 0, 2.9, -3.3, 1], ['side', -12, 2.9, -3.3, 1],
      ['side', -12, 5.3, -10.5, 1], ['side', -2, 5.3, -10.5, 1], ['side', 7, 5.3, -10.5, 1],
      // chutes at the far end of a tier; dir is which way along x they roll
      ['drop', 19.8, 0, 6.5, -1], ['drop', -19.8, 2.4, 0, 1], ['drop', 1.6, 4.8, -6.5, -1],
      // gold mine plots: one past the edge of the bottom path, two on the rims of higher tiers
      ['mine', -.3, 0, 11.2], ['mine', 1.1, 2.4, 3.3], ['mine', -3, 4.8, -10.3],
    ].map(([type, x, y, z, dir = 0], id) => ({id, type, x, y, z, dir})),
  };

  // The route a CPU runner follows. {to} is a walk, {jump} a leap from the previous point,
  // {ride} waits for a mover, hops on, and hops off to the point.
  const BASE_ROUTE = [
    {to: [-10, 6.5]}, {ride: 0, from: -9, to: [-2.5, 6.5]}, {to: [4, 6.5]}, {ride: 1, from: 5, to: [11.5, 6.5]},
    {to: [18, 6.2]}, {jump: [18, 3.2]}, {jump: [18, 1]}, {to: [16, 0]},
    {to: [11, 0]}, {ride: 2, from: 10, to: [3.5, 0]}, {to: [-3, 0]}, {ride: 3, from: -4, to: [-10.5, 0]},
    {to: [-18, -1.2]}, {jump: [-18, -3.3]}, {jump: [-18, -5]}, {to: [-16, -6.5]},
    {to: [-10.7, -6.5]}, {ride: 4, from: -10, to: [-5, -6.5]}, {to: [1.4, -6.5]}, {jump: [6.3, -6.5], from: 2},
    {to: [7.4, -6.5]}, {ride: 5, from: 8, to: [13, -6.5]}, {to: [17.5, -6.5]},
  ];
  // The map in play. These objects are shared with the drawing code, so a new map is swapped in place.
  const COURSE = {}, ROUTE = [];
  // A variant is the same fortress turned around, with its own sky and mover tempo.
  function variant(name, sky, sx, sz, tempo) {
    const flipX = (a, b) => sx < 0 ? [-b, -a] : [a, b], flipZ = (a, b) => sz < 0 ? [-b, -a] : [a, b];
    const box = o => { const [x0, x1] = flipX(o.x0, o.x1), [z0, z1] = flipZ(o.z0, o.z1); return {...o, x0, x1, z0, z1}; };
    const at = c => ({...c, x: c.x * sx, z: c.z * sz});
    const course = {...BASE, name, sky, sx, sz,
      solids: BASE.solids.map(box),
      movers: BASE.movers.map(m => ({...box(m), move: {...m.move, period: m.move.period * tempo}})),
      pads: BASE.pads.map(p => ({...at(p), dir: p.type === 'side' ? p.dir * sz : p.type === 'drop' ? p.dir * sx : 0})),
      checkpoints: BASE.checkpoints.map(at), shields: BASE.shields.map(at), crystal: at(BASE.crystal), spawn: at(BASE.spawn),
      gate: {x: BASE.gate.x * sx, z: BASE.gate.z * sz},
      cp: BASE.cp.map(c => c && ({y0: c.y0, y1: c.y1, ...(c.z1 !== undefined && Object.fromEntries(['z0', 'z1'].map((k, i) => [k, flipZ(c.z0, c.z1)[i]])))}))};
    const route = BASE_ROUTE.map(n => {
      const out = {...n};
      if (n.to) out.to = [n.to[0] * sx, n.to[1] * sz];
      if (n.jump) out.jump = [n.jump[0] * sx, n.jump[1] * sz];
      if (n.from !== undefined) out.from = n.from * sx;
      return out;
    });
    return {course, route};
  }
  const MAPS = [variant('Skyfort', '#141033', 1, 1, 1), variant('Mirror Keep', '#2c1233', -1, 1, .8), variant('Southside', '#0c2a33', 1, -1, .9)];
  function setCourse(index) {
    const map = MAPS[index] ?? MAPS[0];
    for (const key of Object.keys(COURSE)) delete COURSE[key];
    Object.assign(COURSE, map.course);
    ROUTE.splice(0, ROUTE.length, ...map.route);
    return COURSE;
  }
  setCourse(0);
  const checkpointRoute = [0, 8, 16];
  // The first and last route node that make sense while standing on each of the first solids.
  const LEGS = [[0, 1], [2, 3], [4, 5], [6, 6], [7, 9], [10, 11], [12, 13], [14, 14], [15, 17], [18, 19], [20, 21], [22, 23]];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const emit = (state, type, extra) => state.events.push({type, ...extra});
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  // Where a mover is right now.
  function moverAt(m, time) {
    const o = Math.sin((time / m.move.period + m.move.phase) * Math.PI * 2) * m.move.amp, axis = m.move.axis;
    return {x0: m.x0 + (axis === 'x' ? o : 0), x1: m.x1 + (axis === 'x' ? o : 0), z0: m.z0, z1: m.z1, y: m.y + (axis === 'y' ? o : 0)};
  }
  const solidsAt = state => [...COURSE.solids, ...state.movers];
  const inside = (s, x, z, margin) => x > s.x0 - margin && x < s.x1 + margin && z > s.z0 - margin && z < s.z1 + margin;

  function create(players, {random = Math.random, defender, cpuRunners = 3, map} = {}) {
    if (map !== undefined) setCourse(map);
    // players: [{id, cpu}]. The defender is one of their ids; everyone else runs.
    const state = {random, tick: 0, time: 0, phase: 'intro', left: INTRO, wave: 0, events: [], towers: [], balls: [], meteors: [],
      movers: COURSE.movers.map(m => moverAt(m, 0)), shields: COURSE.shields.map(s => ({...s, back: 0})), runners: [], winner: null};
    state.defender = {id: defender ?? 'cpu-defender', cpu: !players.some(p => p.id === defender && !p.cpu), gold: 0,
      cooldown: 0, think: 1, stats: {kos: 0, spent: 0, interest: 0, built: 0, mined: 0, wrecked: 0}};
    for (const p of players) if (p.id !== defender) addRunner(state, p);
    for (let i = 0; state.runners.length < cpuRunners; i++) addRunner(state, {id: 'cpu' + i, cpu: true});
    state.maxHp = state.hp = crystalHp(state.runners.length);
    state.defender.gold = startGold(state.runners.length);
    return state;
  }
  const crystalHp = runners => runners + 1;

  function addRunner(state, {id, cpu = false}) {
    const n = state.runners.length;
    const runner = {id, cpu, x: COURSE.spawn.x + (n % 3) * .9, y: 0, z: COURSE.spawn.z + (Math.floor(n / 3) - 1) * 1.1,
      vx: 0, vy: 0, vz: 0, dir: Math.PI / 2, ground: null, coyote: 0, buffer: 0, held: {}, hp: 3, down: 0, safe: 0, stun: 0,
      diving: false, shield: false, check: 0, node: 0, wait: 0, lane: (state.random() - .5) * 1.6, intel: null,
      stats: {hits: 0, kos: 0, falls: 0, shields: 0}};
    state.runners.push(runner);
    return runner;
  }

  // ---------- the defender's choices ----------
  const towerAt = (state, pad) => state.towers.find(t => t.pad === pad);
  const upgradeCost = tower => Math.round(TOWERS[tower.kind].cost * .8 * tower.level);

  // Returns true if the order was carried out. Everything from a phone or controller goes through here.
  function command(state, order) {
    const d = state.defender;
    if (state.phase === 'over' || !order) return false;
    if (order.type === 'ready') {
      if (state.phase !== 'build') return false;
      state.left = Math.min(state.left, 1);
      return true;
    }
    if (order.type === 'meteor') {
      if (state.phase !== 'raid' || d.gold < METEOR.cost || d.cooldown > 0 || !Number.isFinite(order.x) || !Number.isFinite(order.z)) return false;
      const x = clamp(order.x, -21, 21), z = clamp(order.z, -12, 12);
      const under = solidsAt(state).filter(s => inside(s, x, z, 0));
      const y = Number.isFinite(order.y) ? order.y : under.length ? Math.max(...under.map(s => s.y)) : 0;
      spend(state, METEOR.cost);
      d.cooldown = METEOR.cooldown;
      state.meteors.push({x, y, z, fuse: METEOR.delay});
      emit(state, 'meteorCall', {x, y, z});
      return true;
    }
    const pad = COURSE.pads[order.pad];
    if (!pad) return false;
    const tower = towerAt(state, pad.id);
    if (order.type === 'build') {
      const spec = Object.hasOwn(TOWERS, order.kind) ? TOWERS[order.kind] : null;
      if (!spec || tower || spec.pad !== pad.type || d.gold < spec.cost) return false;
      spend(state, spec.cost);
      d.stats.built++;
      state.towers.push({pad: pad.id, kind: order.kind, level: 1, x: pad.x, y: pad.y, z: pad.z, dir: pad.dir, timer: 1, armed: 0, fuse: 0,
        seen: !spec.hidden, angle: 0, paid: spec.cost});
      // Hidden traps make no fuss: the shared screen must not give them away.
      emit(state, 'build', {pad: pad.id, kind: order.kind, hidden: Boolean(spec.hidden)});
      return true;
    }
    if (!tower) return false;
    if (order.type === 'upgrade') {
      const cost = upgradeCost(tower);
      if (tower.level >= 3 || d.gold < cost) return false;
      spend(state, cost);
      tower.level++;
      tower.paid += cost;
      emit(state, 'upgrade', {pad: pad.id, hidden: !tower.seen});
      return true;
    }
    if (order.type === 'sell') {
      d.gold += Math.round(tower.paid * SELL);
      state.towers.splice(state.towers.indexOf(tower), 1);
      emit(state, 'sell', {pad: pad.id, hidden: !tower.seen});
      return true;
    }
    return false;
  }
  function spend(state, amount) {
    state.defender.gold -= amount;
    state.defender.stats.spent += amount;
  }

  // ---------- harm ----------
  function respawn(state, r) {
    const c = COURSE.checkpoints[r.check];
    Object.assign(r, {x: c.x + (state.random() - .5), y: c.y, z: c.z + (state.random() - .5) * 2, vx: 0, vy: 0, vz: 0, ground: null,
      hp: 3, safe: 1.5, stun: 0, diving: false, node: checkpointRoute[r.check], wait: 0});
  }
  function knockOut(state, r, cause) {
    if (r.down > 0) return;
    r.down = 2;
    r.stats[cause === 'fall' ? 'falls' : 'kos']++;
    if (state.phase === 'raid') {
      state.defender.gold += BOUNTY;
      state.defender.stats.kos++;
    }
    emit(state, 'ko', {runner: r, cause, x: r.x, y: Math.max(r.y, FALL + 2), z: r.z});
  }
  function hurt(state, r, damage, vx, vy, vz, cause) {
    // Nobody can be hurt on their own checkpoint, so towers and meteors can't camp a respawn.
    const home = COURSE.checkpoints[r.check];
    if (r.down > 0 || r.safe > 0 || (dist(r, home) < SANCTUARY && Math.abs(r.y - home.y) < 1)) return false;
    r.safe = .8;
    if (r.shield) {
      r.shield = false;
      emit(state, 'block', {runner: r});
      return false;
    }
    r.vx = vx; r.vy = vy; r.vz = vz;
    r.ground = null;
    r.stun = .45;
    r.diving = false;
    r.hp -= damage;
    emit(state, 'hurt', {runner: r, cause});
    if (r.hp <= 0) knockOut(state, r, cause);
    return true;
  }

  // ---------- movement ----------
  function moveRunner(state, r, input) {
    const pressed = {jump: input.jump && !r.held.jump, dive: input.dive && !r.held.dive};
    r.held = {jump: Boolean(input.jump), dive: Boolean(input.dive)};
    if (pressed.jump) r.buffer = .12;
    const ice = r.ground && state.towers.some(t => t.kind === 'ice' && Math.abs(t.y - r.y) < .3 && dist(t, r) < 1.8 + t.level * .5);
    let x = clamp(input.x || 0, -1, 1), z = clamp(input.y || 0, -1, 1);
    const length = Math.hypot(x, z);
    if (length > 1) { x /= length; z /= length; }
    if (r.stun <= 0 && !r.diving) {
      const grip = ice ? .025 : r.ground ? .3 : .1;
      if (length > .15 || !ice) {
        r.vx += (x * SPEED - r.vx) * (length > .15 ? grip : r.ground ? .3 : .02);
        r.vz += (z * SPEED - r.vz) * (length > .15 ? grip : r.ground ? .3 : .02);
      }
      if (length > .15) r.dir = Math.atan2(x, z);
    }
    if (r.buffer > 0 && (r.ground || r.coyote > 0) && r.stun <= 0) {
      r.vy = JUMP;
      r.ground = null;
      r.coyote = r.buffer = 0;
      emit(state, 'jump', {runner: r});
    }
    // Letting go early makes a short hop.
    if (!input.jump && r.vy > 4 && r.stun <= 0 && !r.diving && !r.flung) r.vy = 4;
    if (pressed.dive && !r.ground && !r.diving && r.stun <= 0) {
      r.diving = true;
      r.vx = Math.sin(r.dir) * 9.5;
      r.vz = Math.cos(r.dir) * 9.5;
      // Only a small hop: any more and jump + dive climbs a whole tier.
      r.vy = Math.max(r.vy, 1.5);
      emit(state, 'dive', {runner: r});
    }
  }

  // Fall, collide with the fortress, ride movers. Shared by runners, balls and boulders.
  function physics(state, b, solids, radius, centred) {
    const foot = centred ? radius : 0;
    b.vy -= GRAVITY * TICK;
    let nx = b.x + b.vx * TICK, nz = b.z + b.vz * TICK;
    let ny = b.y + b.vy * TICK;
    let ground = null;
    for (const s of solids) {
      // A wall: moving sideways into a block taller than a small step.
      if (s.y - (b.y - foot) > .4 && b.y - foot > s.y - 1.4 && inside(s, nx, nz, radius * .8)) {
        if (!inside(s, b.x, nz, radius * .8)) { nx = b.x; b.vx *= centred ? -.6 : 0; }
        else if (!inside(s, nx, b.z, radius * .8)) { nz = b.z; b.vz *= centred ? -.6 : 0; }
      }
    }
    for (const s of solids) {
      if (!inside(s, nx, nz, radius * .5)) continue;
      const before = b.y - foot, after = ny - foot;
      if (b.vy <= 0 && before >= s.y - .4 && after <= s.y) { ny = s.y + foot; ground = s; }
    }
    b.x = nx; b.y = ny; b.z = nz;
    return ground;
  }

  function stepRunner(state, r, input, solids) {
    if (r.down > 0) {
      r.down -= TICK;
      if (r.down <= 0) respawn(state, r);
      return;
    }
    moveRunner(state, r, input);
    for (const key of ['safe', 'stun', 'coyote', 'buffer']) r[key] = Math.max(0, r[key] - TICK);
    // A mover carries whoever stands on it.
    const rode = state.movers.indexOf(r.ground);
    if (rode >= 0) {
      const next = moverAt(COURSE.movers[rode], state.time);
      r.x += next.x0 - r.ground.x0;
      r.y = next.y;
      r.ground = next;
      state.movers[rode] = next;
      solids = solidsAt(state);
    }
    const falling = r.vy, was = r.ground;
    const ground = physics(state, r, solids, RADIUS, false);
    if (ground) {
      if (!was && falling < -6) emit(state, 'land', {runner: r});
      r.vy = 0;
      r.coyote = .1;
      r.flung = false;
      if (r.diving) { r.diving = false; r.stun = .22; r.vx *= .4; r.vz *= .4; }
    }
    r.ground = ground;
    r.x = clamp(r.x, -22, 22);
    r.z = clamp(r.z, -13, 13);
    // The gate keeps everyone at the start while the defender builds.
    const gate = COURSE.gate;
    if (state.phase === 'build' && state.wave === 0 && (r.x - gate.x) * COURSE.sx > 0 && r.y < 2) { r.x = gate.x; r.vx = 0; }
    // Later breaks hold them at their checkpoint, or they could stroll to the crystal while nothing fires.
    if (state.phase === 'build' && state.wave > 0) {
      const c = COURSE.checkpoints[r.check];
      r.x = clamp(r.x, c.x - HOLD, c.x + HOLD);
      r.z = clamp(r.z, c.z - HOLD, c.z + HOLD);
    }
    if (r.y < FALL) { knockOut(state, r, 'fall'); return; }
    for (let i = r.check + 1; i < COURSE.cp.length; i++) {
      const c = COURSE.cp[i];
      if (r.ground && r.y > c.y0 && r.y < c.y1 && (c.z0 === undefined || (r.z > c.z0 && r.z < c.z1))) { r.check = i; emit(state, 'checkpoint', {runner: r}); }
    }
    for (const s of state.shields) {
      if (!s.back && !r.shield && dist(s, r) < 1 && Math.abs(r.y - s.y) < 1) {
        r.shield = true;
        s.back = 15;
        r.stats.shields++;
        emit(state, 'shield', {runner: r});
      }
    }
    const c = COURSE.crystal;
    if (state.phase === 'raid' && dist(r, c) < 1.4 && Math.abs(r.y - c.y) < 1.5) {
      state.hp--;
      r.stats.hits++;
      emit(state, 'strike', {runner: r});
      r.check = 0;
      respawn(state, r);
      if (state.hp <= 0) finish(state, 'runners');
    }
  }

  // ---------- towers ----------
  const live = state => state.runners.filter(r => r.down <= 0);
  // Which way (along z) the ground falls away from a trap: the side with the lower ledge, or no ledge at all.
  function lowerSide(state, t, r) {
    const top = side => Math.max(-Infinity, ...solidsAt(state).filter(s => inside(s, t.x, t.z + side * 5.5, .3)).map(s => s.y));
    const up = top(1), down = top(-1);
    return up === down ? (r.z >= t.z ? 1 : -1) : up < down ? 1 : -1;
  }
  // What a tower does at a level, in words, so the defender can see what an upgrade buys.
  const f1 = n => (Math.round(n * 10) / 10).toString();
  function effect(kind, level) {
    const power = 1 + (level - 1) * .3;
    switch (kind) {
      case 'cannon': return `Fires every ${f1(2.6 / power)}s, range ${9 + level}, hits ${Math.round(power * 100)}% as hard`;
      case 'fan': return `Gust ${f1(2 * (1.2 + level * .45))} wide, pushes ${Math.round(power * 100)}% as hard`;
      case 'hammer': return `Swings ${Math.round((1.9 + level * .35) / 2.25 * 100)}% speed, hits ${Math.round(power * 100)}% as hard`;
      case 'spikes': return `Re-arms every ${f1(5 / power)}s, trigger size ${f1(1.15 + level * .15)}`;
      case 'spring': return `Throws ${f1(6.5 + level)} out, stuns ${f1(.8 + level * .1)}s, re-arms every ${f1(3.5 / power)}s`;
      case 'ice': return `Slick patch ${f1(1.8 + level * .5)} wide`;
      case 'boulder': return `Rolls at speed ${f1(5.5 + level)}, one every ${f1(8.5 - level * 1.3)}s`;
      case 'mine': return `Pays ${MINE.rate[level]} gold a second`;
      default: return '';
    }
  }
  const mineRate = state => state.towers.reduce((sum, t) => sum + (t.kind === 'mine' ? MINE.rate[t.level] : 0), 0);

  function stepTower(state, t) {
    t.timer -= TICK;
    t.armed = Math.max(0, t.armed - TICK);
    const power = 1 + (t.level - 1) * .3;
    if (t.kind === 'cannon' && t.timer <= 0 && state.phase === 'raid') {
      const from = {x: t.x, y: t.y + 1.1, z: t.z};
      const target = live(state).filter(r => Math.abs(r.y - t.y) < 2.5 && dist(r, t) < 9 + t.level).sort((a, b) => dist(a, t) - dist(b, t))[0];
      if (!target) return;
      const flight = .55, aimX = target.x + target.vx * flight * .8, aimZ = target.z + target.vz * flight * .8;
      state.balls.push({kind: 'ball', ...from, r: .42, vx: (aimX - from.x) / flight, vz: (aimZ - from.z) / flight,
        vy: (target.y + .6 - from.y) / flight + GRAVITY * flight / 2, life: 3.5, power});
      t.angle = Math.atan2(aimX - t.x, aimZ - t.z);
      t.timer = 2.6 / power;
      emit(state, 'fire', {pad: t.pad});
    } else if (t.kind === 'fan') {
      const half = 1.2 + t.level * .45;
      for (const body of [...live(state), ...state.balls.filter(b => b.kind === 'ball')]) {
        const ahead = (body.z - t.z) * t.dir;
        if (ahead < 0 || ahead > 8.5 || Math.abs(body.x - t.x) > half || body.y < t.y - 1.5 || body.y > t.y + 3) continue;
        body.vz += t.dir * (body.ground ? 60 : 30) * power * TICK;
      }
    } else if (t.kind === 'hammer') {
      const rate = 1.9 + t.level * .35;
      const phase = state.time * rate + t.pad;
      t.angle = Math.sin(phase) * 1.15;
      const head = {x: t.x, y: t.y + 4.4 - Math.cos(t.angle) * 3.5, z: t.z + Math.sin(t.angle) * 3.5};
      const speed = Math.cos(phase) * 1.15 * rate * 3.5;
      for (const r of live(state)) {
        if (Math.hypot(r.x - head.x, r.y + .6 - head.y, r.z - head.z) > 1.35) continue;
        hurt(state, r, 2, (r.x - head.x) * 4, 6, (Math.sign(speed) || 1) * (8 + Math.abs(speed) * .5) * power, 'hammer');
      }
    } else if (t.kind === 'spikes' || t.kind === 'spring') {
      const stepped = !t.armed && live(state).find(r => r.ground && Math.abs(r.y - t.y) < .3 && dist(r, t) < 1.15 + t.level * .15);
      if (stepped && !t.fuse && state.phase === 'raid') {
        t.fuse = t.kind === 'spikes' ? .28 : .08;
        t.seen = true;
        emit(state, 'click', {pad: t.pad});
      }
      if (t.fuse && (t.fuse -= TICK) <= 0) {
        t.fuse = 0;
        t.armed = (t.kind === 'spikes' ? 5 : 3.5) / power;
        emit(state, 'snap', {pad: t.pad, kind: t.kind});
        for (const r of live(state)) {
          if (Math.abs(r.y - t.y) > 1 || dist(r, t) > 1.45 + t.level * .2) continue;
          if (t.kind === 'spikes') hurt(state, r, 3, r.vx * .3, 8, r.vz * .3, 'spikes');
          else {
            // Straight off the path toward lower ground or the void, and never high enough to reach the next tier,
            // so it cannot be used to skip ahead.
            if (hurt(state, r, 0, 0, 9.5, lowerSide(state, t, r) * (6.5 + t.level) , 'spring')) { r.flung = true; r.stun = .8 + t.level * .1; }
          }
        }
      }
    } else if (t.kind === 'mine') {
      const live_ = state.phase === 'build' || state.phase === 'raid';
      if (live_) { state.defender.gold += MINE.rate[t.level] * TICK; state.defender.stats.mined += MINE.rate[t.level] * TICK; }
      const raider = state.phase === 'raid' && live(state).some(r => r.ground && Math.abs(r.y - t.y) < .7 && dist(r, t) < MINE.radius);
      t.wreck = raider ? (t.wreck || 0) + TICK : Math.max(0, (t.wreck || 0) - TICK);
      if (t.wreck >= MINE.wreck) { t.dead = true; state.defender.stats.wrecked++; emit(state, 'wreck', {pad: t.pad}); }
    } else if (t.kind === 'boulder' && t.timer <= 0 && state.phase === 'raid') {
      state.balls.push({kind: 'boulder', x: t.x - t.dir * .3, y: t.y + 3, z: t.z, r: 1.05, vx: t.dir * (5.5 + t.level), vy: 0, vz: 0, life: 9, power});
      t.timer = 8.5 - t.level * 1.3;
      emit(state, 'boulder', {pad: t.pad});
    }
  }

  function stepBall(state, b, solids) {
    b.life -= TICK;
    const falling = b.vy;
    if (physics(state, b, b.kind === 'boulder' ? solids.filter(s => !s.move) : solids, b.r, true)) {
      if (b.kind === 'boulder') { b.vy = falling < -5 ? -falling * .35 : 0; }
      else { b.vy = falling < -3 ? -falling * .55 : 0; b.vx *= .96; b.vz *= .96; }
    }
    const speed = Math.hypot(b.vx, b.vz);
    for (const r of live(state)) {
      const dx = r.x - b.x, dy = r.y + .6 - b.y, dz = r.z - b.z;
      if (Math.hypot(dx, dy, dz) > b.r + .5) continue;
      // Heavy things shove hard; a resting ball only gets in the way.
      if (b.kind === 'boulder') hurt(state, r, 2, b.vx * 1.4, 8, (dz >= 0 ? 1 : -1) * 5, 'boulder');
      else if (speed + Math.abs(b.vy) > 4 && hurt(state, r, 1, b.vx * .8 * b.power, 6.5, b.vz * .8 * b.power, 'ball')) b.life = Math.min(b.life, .4);
    }
  }

  function stepMeteor(state, m) {
    if ((m.fuse -= TICK) > 0) return;
    emit(state, 'meteor', {x: m.x, y: m.y, z: m.z});
    for (const r of live(state)) {
      const d = Math.hypot(r.x - m.x, r.z - m.z);
      if (d > METEOR.radius || Math.abs(r.y - m.y) > 2.5) continue;
      const away = d > .1 ? 1 / d : 0;
      hurt(state, r, 3, (r.x - m.x) * away * 9, 10, (r.z - m.z) * away * 9, 'meteor');
    }
  }

  // ---------- CPU players ----------
  function think(state, r) {
    const out = decide(state, r);
    // A jump only counts on a fresh press, so let go for a frame after landing.
    if (r.ground && r.held.jump) out.jump = false;
    return out;
  }

  function decide(state, r) {
    const none = {x: 0, y: 0, jump: false, dive: false};
    if (r.down > 0 || r.stun > 0) return none;
    if (state.phase !== 'raid') return none;
    // Knocked or fallen somewhere else: pick the route up again from where they landed.
    const leg = LEGS[COURSE.solids.indexOf(r.ground)];
    if (leg && (r.node < leg[0] || r.node > leg[1])) { r.node = leg[0]; r.wait = 0; }
    const node = ROUTE[Math.min(r.node, ROUTE.length - 1)];
    const advance = () => { r.node++; r.wait = 0; };
    const head = (tx, tz, jump = false) => {
      const dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz);
      return {x: d > .25 ? dx / d : dx, y: d > .25 ? dz / d : dz, jump, dive: false};
    };
    if (node.ride !== undefined) {
      const m = state.movers[node.ride], way = Math.sign(node.to[0] - node.from);
      const middle = (m.x0 + m.x1) / 2, mz = (m.z0 + m.z1) / 2;
      // wait: 0 still heading for the mover, 1 leaving it.
      if (r.ground === m) {
        const far = way > 0 ? m.x1 : m.x0;
        const edge = node.to[0] - way * 1.5;
        if ((edge - far) * way < 2.2) {
          r.wait = 1;
          return head(node.to[0], mz, true);
        }
        r.wait = 0;
        return Math.abs(r.x - middle) < .25 ? none : head(middle, mz);
      }
      if (!r.ground) return head(r.wait ? node.to[0] : middle, r.wait ? node.to[1] : mz, true);
      if ((r.x - node.to[0]) * way > -1.8 && Math.abs(r.z - node.to[1]) < 2.6) { advance(); return none; }
      const gap = (way > 0 ? m.x0 - node.from : node.from - m.x1);
      const lined = Math.abs(r.x - (node.from - way * .35)) < .5;
      if (lined && gap < 1.7 && m.y - r.y < 1) return head(middle, mz, true);
      return head(node.from - way * .35, mz);
    }
    const point = node.to ?? node.jump;
    const last = r.node >= ROUTE.length - 1;
    const tz = point[1] + (last || node.jump ? 0 : r.lane);
    if (Math.hypot(point[0] - r.x, tz - r.z) < (node.jump ? .9 : .7) && r.ground && !last) { advance(); return none; }
    if (node.jump) {
      const takeoff = node.from === undefined || (r.x - node.from) * Math.sign(point[0] - node.from) > -.3;
      return head(point[0], tz, takeoff);
    }
    const move = head(point[0], tz);
    // Hop a trap they know about (someone sprang it, or it is their intel), if they spot it in time.
    if (r.ground && state.towers.some(t => TOWERS[t.kind].hidden && (t.seen || t.pad === r.intel) && !t.armed &&
      Math.abs(t.y - r.y) < .3 && dist(t, r) > 1.3 && dist(t, r) < 2.3 && (t.x - r.x) * move.x + (t.z - r.z) * move.y > 0) &&
      state.random() < .15) move.jump = true;
    // A rolling boulder or a sprung hammer is worth a hop.
    if (r.ground && state.balls.some(b => b.kind === 'boulder' && Math.abs(b.y - r.y - 1) < 1.2 && dist(b, r) < 3.2) && state.random() < .06) move.jump = true;
    return move;
  }

  // How much the CPU defender likes each tower.
  const TASTE = {cannon: 3, boulder: 3, hammer: 2, spring: 2, spikes: 1.5, fan: .5, ice: .5};
  // Mines only pay off early, so the CPU buys at most one, in the first two breaks.
  const taste = (state, kind) => kind === 'mine' ? (state.wave < 2 && state.towers.filter(t => t.kind === 'mine').length < 1 ? .8 : 0) : TASTE[kind];
  const tierOf = p => p.y > 4.5 ? 2 : p.y > 2 ? 1 : 0;
  function thinkDefender(state) {
    const d = state.defender;
    d.think -= TICK;
    if (d.think > 0) return;
    d.think = .7 + state.random() * .7;
    const runners = live(state);
    // Meteor a cluster, or anyone close to the crystal, leading their run.
    const open = runners.filter(r => r.ground && !r.safe && dist(r, COURSE.checkpoints[r.check]) > SANCTUARY + 1);
    const hot = open.find(r => r.check === 2 && r.x * COURSE.sx > 2) ?? open.find(r => open.filter(o => dist(o, r) < 2.5).length > 1);
    if (hot && state.random() < .5 && command(state, {type: 'meteor', x: hot.x + hot.vx * .8, y: hot.y, z: hot.z + hot.vz * .8})) return;
    // Otherwise build where the runners are still to go. Keep a meteor in hand during raids and a
    // little for interest between them; after the last break there is nothing to save for.
    const keep = state.phase === 'raid' && d.cooldown < 2 ? METEOR.cost : state.phase === 'build' && state.wave && state.wave < WAVES - 1 ? 40 : 0;
    const spare = d.gold - keep;
    const back = Math.min(2, ...state.runners.map(r => r.check));
    const free = COURSE.pads.filter(p => !towerAt(state, p.id) && tierOf(p) >= back);
    const better = state.towers.find(t => t.level < 3 && tierOf(t) >= back);
    // Settle on a purchase and save up for it, rather than always taking whatever is cheapest.
    if (!d.plan || towerAt(state, d.plan.pad) || !free.some(p => p.id === d.plan.pad)) {
      const options = free.flatMap(p => Object.keys(TOWERS).filter(k => TOWERS[k].pad === p.type).map(k => ({pad: p.id, kind: k})));
      let roll = state.random() * options.reduce((sum, o) => sum + taste(state, o.kind), 0);
      d.plan = options.find(o => (roll -= taste(state, o.kind)) <= 0) ?? null;
    }
    if (better && (!d.plan || (state.towers.length > 5 && state.random() < .35))) {
      if (upgradeCost(better) <= spare) command(state, {type: 'upgrade', pad: better.pad});
    } else if (d.plan && TOWERS[d.plan.kind].cost <= spare && command(state, {type: 'build', ...d.plan})) d.plan = null;
  }

  // ---------- the round ----------
  function finish(state, winner) {
    state.phase = 'over';
    state.winner = winner;
    emit(state, 'over', {winner});
  }
  function newIntel(state) {
    const traps = state.towers.filter(t => TOWERS[t.kind].hidden);
    for (const [i, r] of state.runners.entries()) r.intel = traps.length ? traps[(i + state.wave) % traps.length].pad : null;
  }

  function step(state, inputs = {}) {
    state.events = [];
    if (state.phase === 'over') return state.events;
    state.tick++;
    state.time += TICK;
    state.movers = state.movers.map((old, i) => state.runners.some(r => r.ground === old && r.down <= 0) ? old : moverAt(COURSE.movers[i], state.time));
    const d = state.defender;
    d.cooldown = Math.max(0, d.cooldown - TICK);
    state.left -= TICK;
    if (state.left <= 0) {
      if (state.phase === 'intro') { state.phase = 'build'; state.left = BUILD[0]; emit(state, 'build-phase', {wave: 0}); }
      else if (state.phase === 'build') { state.phase = 'raid'; state.left = RAID; newIntel(state); emit(state, 'raid', {wave: state.wave}); }
      else if (state.wave + 1 >= WAVES) { finish(state, 'defender'); return state.events; }
      else {
        const interest = Math.min(INTEREST_CAP, Math.round(d.gold * INTEREST));
        d.gold += interest + waveGold(state.runners.length);
        d.stats.interest += interest;
        state.wave++;
        state.phase = 'build';
        state.left = BUILD[state.wave];
        state.balls = [];
        state.meteors = [];
        for (const r of state.runners) { r.down = 0; respawn(state, r); }
        emit(state, 'build-phase', {wave: state.wave, interest});
      }
    }
    if (state.phase === 'raid' && state.tick % 60 === 0) d.gold += INCOME + state.wave;
    if (d.cpu && (state.phase === 'build' || state.phase === 'raid')) thinkDefender(state);
    const solids = solidsAt(state);
    for (const r of state.runners) stepRunner(state, r, inputs[r.id] ?? think(state, r), solids);
    if (state.phase === 'over') return state.events;
    for (const t of state.towers) stepTower(state, t);
    state.towers = state.towers.filter(t => !t.dead);
    const now = solidsAt(state);
    for (const b of state.balls) stepBall(state, b, now);
    state.balls = state.balls.filter(b => b.life > 0 && b.y > FALL);
    for (const m of state.meteors) stepMeteor(state, m);
    state.meteors = state.meteors.filter(m => m.fuse > 0);
    for (const s of state.shields) s.back = Math.max(0, s.back - TICK);
    return state.events;
  }

  const api = {effect, INCOME, INTEREST, INTEREST_CAP, MINE, MAPS, setCourse, mineRate, create, addRunner, step, think, command, upgradeCost, towerAt, crystalHp, moverAt, COURSE, ROUTE, TOWERS, METEOR,
    TICK, RADIUS, WAVES, RAID, BUILD, SELL, FALL};
  if (typeof module !== 'undefined') module.exports = api;
  else window.keepout = api;
})();
