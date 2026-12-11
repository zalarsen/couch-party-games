'use strict';
// Paradox rules, with no drawing, so node can test them. Every loop resets the same gems and
// power-ups and replays every earlier run as a ghost: recorded positions, so ghosts never drift.
(() => {
  const TICK = 1 / 60, LOOP_TICKS = 15 * 60, REWIND_TICKS = 150, READY_TICKS = 180, AGAIN_TICKS = 90;
  const R = 12, VAULT = 2.2, SPEED = 7.2, DASH_SPEED = 21, DASH_TICKS = 11, DASH_COOLDOWN = 66;
  const CARRY = 5, REACH = .95, HIT = 1.35, ARM_PERIOD = 6 * 60;

  const ring = (count, radius, turn, r) => Array.from({length: count}, (_, i) => {
    const a = i / count * Math.PI * 2 + turn;
    return {x: Math.cos(a) * radius, z: Math.sin(a) * radius, r};
  });

  const ARENAS = {
    clock: {name: 'Clock Tower', blurb: 'The original. Pure racing, no tricks.', grip: .3, pillars: [], arm: false},
    frost: {name: 'Frozen Hour', blurb: 'Black ice. Turn early and dash with care.', grip: .055, pillars: ring(3, 6.2, .3, .8), arm: false},
    gears: {name: 'Gear Works', blurb: 'Giant cogs block the way. Cut corners.', grip: .32, pillars: ring(5, 6.4, 0, 1.15), arm: false},
    swing: {name: 'Second Hand', blurb: 'The hand sweeps the floor. Dash through it!', grip: .3, pillars: [], arm: true},
  };

  const ANOMALIES = {
    turbo: {name: 'TIME SKIP', text: 'Everyone runs faster'},
    frenzy: {name: 'FRENZY', text: 'Dash almost without waiting'},
    shower: {name: 'GEM STORM', text: 'Gems rain all loop'},
  };

  const POWERUPS = {
    rush: {name: 'Rush', text: 'Speed boost', ticks: 300},
    magnet: {name: 'Magnet', text: 'Gems come to you', ticks: 360},
    bubble: {name: 'Bubble', text: 'Blocks one hit', ticks: LOOP_TICKS},
  };

  const LEVELS = {easy: {pace: .66, swipe: 48, powers: 0}, normal: {pace: .82, swipe: 24, powers: .35}, hard: {pace: 1, swipe: 12, powers: 1}};

  // The sweeping hand of the Second Hand arena. Depends only on the tick, so every loop matches.
  const armAngle = tick => (tick % ARM_PERIOD) / ARM_PERIOD * Math.PI * 2;

  function openSpot(state, min, max) {
    for (let tries = 0; ; tries++) {
      const a = state.random() * Math.PI * 2, d = min + Math.sqrt(state.random()) * (max - min);
      const spot = {x: Math.cos(a) * d, z: Math.sin(a) * d};
      if (tries > 30 || state.arena.pillars.every(c => Math.hypot(spot.x - c.x, spot.z - c.z) > c.r + .8)) return spot;
    }
  }

  // Spawns turn each loop, so nobody starts inside their own ghost.
  function spawnPoint(state, seat) {
    const a = seat / Math.max(3, state.players.length) * Math.PI * 2 + .4 + state.loop * 1.7;
    return {x: Math.cos(a) * 9, z: Math.sin(a) * 9, dir: a + Math.PI};
  }

  function create(entries, {random = Math.random, arena = 'clock', loops = 4, level = 'normal'} = {}) {
    const state = {random, arenaKey: arena, arena: ARENAS[arena], loops, level: LEVELS[level], loop: 0, tick: 0, clock: 0,
      phase: 'ready', ready: READY_TICKS, ghosts: [], gems: [], items: [], players: [], events: []};
    // Each loop keeps the old gems and adds some, so crowds of ghosts cannot starve the living.
    state.base = Math.min(30, 8 + 3 * entries.length);
    state.extra = 2 * Math.max(3, entries.length);
    state.layout = Array.from({length: state.base + state.extra * (loops - 1)}, (_, i) =>
      ({...openSpot(state, VAULT + 1.2, R - 1.2), at: i % 3 === 2 ? 6 * 60 : 0, worth: i % 11 === 10 ? 3 : 1}));
    state.drops = [3, 7, 11].map((second, i) =>
      ({...openSpot(state, VAULT + 1.5, R - 2), at: second * 60, kind: Object.keys(POWERUPS)[(i + Math.floor(random() * 3)) % 3]}));
    state.storm = Array.from({length: 24}, (_, i) => ({...openSpot(state, VAULT + 1, R - 1), at: 30 + i * 32, worth: 1}));
    // Middle loops each get one twist; the first teaches and the last is already double points.
    const bag = Object.keys(ANOMALIES);
    state.anomalies = Array.from({length: loops}, (_, i) =>
      i > 0 && i < loops - 1 && bag.length ? bag.splice(Math.floor(random() * bag.length), 1)[0] : null);
    entries.forEach(entry => addPlayer(state, entry));
    startLoop(state);
    return state;
  }

  const emptyStats = () => ({banked: 0, bestBank: 0, ghostPoints: 0, hits: 0, taken: 0, falls: 0, selfHits: 0, secrets: 0, gems: 0, powerups: 0});

  function addPlayer(state, {id, cpu = false, phone = false}) {
    const seat = state.players.length;
    const player = {id, seat, cpu, phone, score: 0, track: [], secret: null, blinks: 0, emps: 0, stats: emptyStats()};
    state.players.push(player);
    reset(player, spawnPoint(state, seat));
    return player;
  }

  function reset(p, at) {
    Object.assign(p, {x: at.x, z: at.z, y: 0, dir: at.dir, vx: 0, vz: 0, dash: 0, cooldown: 0, dashId: 0,
      stun: 0, safe: 90, carry: 0, held: false, hit: new Set(), power: null, powerTicks: 0});
  }

  // The secret gem is only ever drawn on its owner's phone.
  function hide(state, p) {
    p.secret = p.phone ? openSpot(state, VAULT + 2, R - 1.5) : null;
  }

  const newestGhost = (state, p) => state.ghosts.findLast(g => g.owner === p);
  const value = state => state.loop === state.loops - 1 ? 2 : 1;
  const anomaly = state => state.anomalies[state.loop];
  function emit(state, type, who, extra) { state.events.push({type, who, ...extra}); }

  function startLoop(state) {
    state.tick = 0;
    state.phase = 'ready';
    state.ready = state.loop ? AGAIN_TICKS : READY_TICKS;
    state.gems = state.layout.slice(0, state.base + state.extra * state.loop)
      .concat(anomaly(state) === 'shower' ? state.storm : []).map(g => ({...g, taken: false, wait: 0}));
    state.items = state.drops.map(item => ({...item, taken: false}));
    for (const p of state.players) {
      reset(p, spawnPoint(state, p.seat));
      p.track = [];
      // Powers need a past to work on, so they arrive with the first ghost.
      p.blinks = p.emps = state.loop ? 1 : 0;
      hide(state, p);
    }
    for (const g of state.ghosts) Object.assign(g, {carry: 0, stun: 0, live: false});
  }

  function spill(state, x, z, n) {
    const d = Math.hypot(x, z), pull = d > R - 1.2 ? (R - 1.2) / d : 1;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + state.tick;
      state.gems.push({x: x * pull + Math.cos(a) * 1.4, z: z * pull + Math.sin(a) * 1.4, at: state.tick, worth: 1, taken: false, wait: 36});
    }
  }

  function knock(state, p, angle, force) {
    p.vx = Math.sin(angle) * force;
    p.vz = Math.cos(angle) * force;
    p.stun = 22;
    p.dash = 0;
    spill(state, p.x, p.z, p.carry);
    p.carry = 0;
  }

  // One dash can hit each body once.
  function strike(state, attacker, dashKey, owner, ghost) {
    for (const p of state.players) {
      if (p.y < 0 || p.safe || attacker === p || Math.hypot(p.x - attacker.x, p.z - attacker.z) > HIT) continue;
      if (p.hit.has(dashKey)) continue;
      p.hit.add(dashKey);
      if (p.power === 'bubble') {
        p.power = null;
        p.safe = 45;
        emit(state, 'pop', p);
        continue;
      }
      knock(state, p, attacker.dir, 17);
      p.stats.taken++;
      if (owner === p) p.stats.selfHits++;
      else owner.stats.hits++;
      emit(state, 'hit', p, {by: owner, ghost});
    }
  }

  function collect(state, body, owner, ghost) {
    const magnet = !ghost && body.power === 'magnet';
    for (const gem of state.gems) {
      if (body.carry >= CARRY) break;
      if (gem.taken || gem.wait || gem.at > state.tick) continue;
      const d = Math.hypot(gem.x - body.x, gem.z - body.z);
      if (magnet && d < 3.6 && d > REACH) {
        gem.x += (body.x - gem.x) / d * .16;
        gem.z += (body.z - gem.z) / d * .16;
      }
      if (d > REACH) continue;
      gem.taken = true;
      // A golden gem fills three slots' worth of points.
      body.carry = Math.min(CARRY, body.carry + gem.worth);
      if (!ghost) body.stats.gems += gem.worth;
      emit(state, 'gem', body, {ghost, gold: gem.worth > 1});
    }
    for (const item of state.items) {
      if (item.taken || item.at > state.tick || Math.hypot(item.x - body.x, item.z - body.z) > 1.1) continue;
      item.taken = true;
      // A ghost cannot use a power-up, but it can still beat you to it.
      if (!ghost) {
        body.power = item.kind;
        body.powerTicks = POWERUPS[item.kind].ticks;
        body.stats.powerups++;
      }
      emit(state, 'powerup', body, {ghost, kind: item.kind});
    }
    if (body.carry && Math.hypot(body.x, body.z) < VAULT) {
      const points = body.carry * value(state);
      owner.score += points;
      owner.stats.banked += points;
      owner.stats.bestBank = Math.max(owner.stats.bestBank, points);
      if (ghost) owner.stats.ghostPoints += points;
      body.carry = 0;
      emit(state, 'bank', body, {owner, points, ghost});
    }
  }

  function powers(state, p, input) {
    if (p.y < 0 || p.stun) return;
    const ghost = input?.blink && p.blinks ? newestGhost(state, p) : null;
    if (ghost?.live && ghost.y >= 0) {
      p.blinks--;
      const from = {x: p.x, z: p.z};
      Object.assign(p, {x: ghost.x, z: ghost.z, vx: 0, vz: 0, safe: 30});
      emit(state, 'blink', p, {from});
    }
    if (input?.emp && p.emps) {
      p.emps--;
      for (const g of state.ghosts) {
        if (g.owner === p || !g.live) continue;
        g.stun = 180;
        spill(state, g.x, g.z, g.carry);
        g.carry = 0;
      }
      emit(state, 'emp', p);
    }
  }

  function movePlayer(state, p, input) {
    if (p.y < 0) {
      p.y -= .22;
      if (p.y < -12) reset(p, spawnPoint(state, p.seat));
      return;
    }
    let x = input?.x || 0, z = input?.y || 0;
    const length = Math.hypot(x, z);
    if (length < .2) x = z = 0;
    else if (length > 1) { x /= length; z /= length; }
    const press = Boolean(input?.dash);
    if (p.stun) p.stun--;
    else {
      if (x || z) p.dir = Math.atan2(x, z);
      if (press && !p.held && !p.cooldown) {
        p.dash = DASH_TICKS;
        p.cooldown = anomaly(state) === 'frenzy' ? 22 : DASH_COOLDOWN;
        p.dashId++;
        emit(state, 'dash', p);
      }
    }
    p.held = press;
    if (p.cooldown) p.cooldown--;
    if (p.safe) p.safe--;
    if (p.power && --p.powerTicks <= 0) p.power = null;
    const top = SPEED * (p.power === 'rush' ? 1.4 : 1) * (anomaly(state) === 'turbo' ? 1.3 : 1);
    if (p.dash) {
      p.dash--;
      p.vx = Math.sin(p.dir) * DASH_SPEED;
      p.vz = Math.cos(p.dir) * DASH_SPEED;
    } else {
      const grip = p.stun ? .06 : state.arena.grip;
      p.vx += ((p.stun ? 0 : x * top) - p.vx) * grip;
      p.vz += ((p.stun ? 0 : z * top) - p.vz) * grip;
    }
    p.x += p.vx * TICK;
    p.z += p.vz * TICK;
    for (const c of state.arena.pillars) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.r + .45;
      if (d < min && d) { p.x = c.x + dx / d * min; p.z = c.z + dz / d * min; }
    }
    const radius = Math.hypot(p.x, p.z);
    if (state.arena.arm && !p.dash && !p.safe && radius > VAULT + .3) {
      // The hand points along (sin, cos) of its angle and turns toward increasing angle.
      const angle = armAngle(state.tick);
      let gap = Math.atan2(p.x, p.z) - angle;
      gap = Math.atan2(Math.sin(gap), Math.cos(gap));
      if (Math.abs(gap) * radius < .55) {
        if (p.power === 'bubble') { p.power = null; p.safe = 45; emit(state, 'pop', p); }
        else { knock(state, p, angle + Math.PI / 2, 15); p.safe = 40; emit(state, 'swat', p); }
      }
    }
    if (radius > R) {
      p.y = -.01;
      spill(state, p.x, p.z, p.carry);
      p.carry = 0;
      p.stats.falls++;
      emit(state, 'fall', p);
    }
  }

  function step(state, inputs) {
    state.events = [];
    state.clock++;
    if (state.phase === 'over') return state.events;
    if (state.phase === 'rewind') {
      if (++state.tick >= REWIND_TICKS) {
        state.loop++;
        startLoop(state);
        emit(state, 'loop', null, {anomaly: anomaly(state)});
      }
      return state.events;
    }
    if (state.phase === 'ready') {
      if (state.ready % 60 === 0 && state.loop === 0) emit(state, 'count', null, {n: state.ready / 60});
      if (--state.ready <= 0) { state.phase = 'play'; emit(state, 'go'); }
      return state.events;
    }

    for (const g of state.ghosts) {
      const f = g.frames[state.tick];
      g.live = Boolean(f);
      if (!f) continue;
      [g.x, g.z, g.y, g.dir, g.dash] = f;
      if (g.stun) g.stun--;
    }
    for (const p of state.players) {
      movePlayer(state, p, inputs[p.id]);
      powers(state, p, inputs[p.id]);
      const s = p.secret;
      if (s && p.y >= 0 && Math.hypot(s.x - p.x, s.z - p.z) <= REACH) {
        p.secret = null;
        p.score += 4 * value(state);
        p.stats.secrets++;
        emit(state, 'secret', p, {points: 4 * value(state)});
      }
    }

    // Live dashes first, so reacting in time beats the recording.
    for (const p of state.players) {
      if (!p.dash || p.y < 0) continue;
      const key = p.id + ':' + p.dashId;
      strike(state, p, key, p, false);
      for (const g of state.ghosts) {
        if (!g.live || g.stun || Math.hypot(g.x - p.x, g.z - p.z) > HIT) continue;
        g.stun = 150;
        spill(state, g.x, g.z, g.carry);
        g.carry = 0;
        emit(state, 'zap', g, {by: p});
      }
    }
    for (let i = 0; i < state.ghosts.length; i++) {
      const g = state.ghosts[i];
      if (!g.live || g.stun || g.y < 0) continue;
      if (g.dash) strike(state, g, 'g' + i + ':' + g.dash, g.owner, true);
    }
    // Solid bodies: players split a shove, ghosts never move.
    const live = state.players.filter(p => p.y >= 0);
    live.forEach((p, i) => {
      for (const other of [...live.slice(i + 1), ...state.ghosts.filter(g => g.live && g.y >= 0)]) {
        const dx = p.x - other.x, dz = p.z - other.z, d = Math.hypot(dx, dz);
        if (d >= .9 || !d || p.safe) continue;
        const share = other.frames ? .12 : .5, push = (.9 - d) * share / d;
        p.x += dx * push; p.z += dz * push;
        if (!other.frames) { other.x -= dx * push; other.z -= dz * push; }
      }
    });

    for (const gem of state.gems) if (gem.wait) gem.wait--;
    for (const p of state.players) if (p.y >= 0 && !p.stun) collect(state, p, p, false);
    for (const g of state.ghosts) if (g.live && !g.stun && g.y >= 0) collect(state, g, g.owner, true);

    for (const p of state.players) p.track[state.tick] = [p.x, p.z, p.y, p.dir, p.dash ? p.dashId : 0];

    if (++state.tick >= LOOP_TICKS) {
      if (state.loop === state.loops - 1) { state.phase = 'over'; emit(state, 'over'); }
      else {
        for (const p of state.players) state.ghosts.push({owner: p, loop: state.loop, frames: p.track, x: p.x, z: p.z, y: p.y, dir: p.dir, dash: 0, carry: 0, stun: 0, live: false});
        state.phase = 'rewind';
        state.tick = 0;
        emit(state, 'rewind');
      }
    }
    return state.events;
  }

  // CPU racers: grab the nearest gem or power-up, bank when loaded or late, swipe at carriers.
  function think(state, p) {
    const level = state.level;
    const late = LOOP_TICKS - state.tick < 200;
    let tx = 0, tz = 0;
    if (!(p.carry >= 3 || (p.carry && late))) {
      let best = Infinity;
      for (const g of [...state.gems, ...state.items]) {
        if (g.taken || g.wait || g.at > state.tick) continue;
        const d = Math.hypot(g.x - p.x, g.z - p.z) + Math.abs(Math.sin(g.x * 12 + g.z * 7 + p.seat * 3 + state.loop * 5)) * 6
          - (g.kind ? 2 : (g.worth - 1) * 2);
        if (d < best) { best = d; tx = g.x; tz = g.z; }
      }
    }
    let dx = tx - p.x, dz = tz - p.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    // Slide around anything in the way: pillars, and the middle of the rim.
    for (const c of state.arena.pillars) {
      const px = c.x - p.x, pz = c.z - p.z, ahead = px * dx + pz * dz;
      if (ahead <= 0 || ahead > c.r + 2 || Math.abs(px * dz - pz * dx) > c.r + .6) continue;
      const side = px * dz - pz * dx > 0 ? -1 : 1;
      [dx, dz] = [dx * .3 + -side * dz, dz * .3 + side * dx];
      const n = Math.hypot(dx, dz);
      dx /= n; dz /= n;
    }
    const radius = Math.hypot(p.x, p.z);
    // On ice, steer against the slide so they stop where they mean to.
    if (state.arena.grip < .1) { dx = dx * Math.min(1, d / 3) - p.vx / SPEED * .8; dz = dz * Math.min(1, d / 3) - p.vz / SPEED * .8; }
    let swipe = false;
    if (state.arena.arm && !p.cooldown && radius > VAULT + .3) {
      let gap = Math.atan2(p.x, p.z) - armAngle(state.tick);
      gap = Math.atan2(Math.sin(gap), Math.cos(gap));
      swipe = gap > 0 && gap * radius < 1.2 && level.pace > .7;
    }
    // Whatever they want, braking before the edge comes first.
    const ax = p.x + p.vx * (state.arena.grip < .1 ? .7 : .1), az = p.z + p.vz * (state.arena.grip < .1 ? .7 : .1);
    const ahead = Math.hypot(ax, az);
    if (ahead > R - 1) { dx = -ax / ahead; dz = -az / ahead; swipe = false; }
    const act = {x: dx * level.pace, y: dz * level.pace, dash: swipe};
    const rival = state.players.find(o => o !== p && o.carry > 1 && o.y >= 0 && Math.hypot(o.x - p.x, o.z - p.z) < 2.2);
    if (rival && ahead <= R - 1.5) Object.assign(act, {x: (rival.x - p.x) / 2, y: (rival.z - p.z) / 2, dash: state.tick % level.swipe === p.seat % level.swipe});
    // Powers: freeze the crowd late in a loop, blink home when the ghost is closer to the vault.
    const keen = Math.abs(Math.sin(p.seat * 9 + state.loop * 4)) < level.powers;
    if (keen) {
      act.emp = state.tick === 420 + p.seat * 40;
      const ghost = newestGhost(state, p);
      act.blink = Boolean(p.carry >= 3 && ghost?.live && Math.hypot(ghost.x, ghost.z) < radius - 4);
    }
    return act;
  }

  // Up to three silly medals for the results screen, spread across different players.
  function awards(state) {
    const list = [
      ['Pickpocket', 'most dashes landed', 'hits'], ['Time Lord', 'most points from ghosts', 'ghostPoints'],
      ['Treasure Hunter', 'most secret gems', 'secrets'], ['Paradox', 'beaten up by their past self', 'selfHits'],
      ['Big Spender', 'biggest single deposit', 'bestBank'], ['Butterfingers', 'most falls', 'falls'],
      ['Punching Bag', 'knocked about the most', 'taken'], ['Collector', 'most gems grabbed', 'gems'],
    ];
    const won = new Set(), out = [];
    for (const [title, text, key] of list) {
      if (out.length >= 3) break;
      const best = [...state.players].filter(p => !won.has(p)).sort((a, b) => b.stats[key] - a.stats[key])[0];
      if (!best?.stats[key]) continue;
      won.add(best);
      out.push({title, text, player: best, count: best.stats[key]});
    }
    return out;
  }

  const api = {create, addPlayer, step, think, awards, value, newestGhost, armAngle, ARENAS, ANOMALIES, POWERUPS, LEVELS,
    TICK, LOOP_TICKS, REWIND_TICKS, R, VAULT, CARRY, DASH_COOLDOWN};
  if (typeof module !== 'undefined') module.exports = api;
  else window.paradox = api;
})();
