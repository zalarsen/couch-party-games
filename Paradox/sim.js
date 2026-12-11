'use strict';
// Paradox rules, with no drawing, so node can test them. Every loop resets the same gems and
// replays every earlier run as a ghost: recorded positions only, so ghosts never drift.
(() => {
  const TICK = 1 / 60, LOOPS = 4, LOOP_TICKS = 15 * 60, REWIND_TICKS = 150;
  const R = 12, VAULT = 2.2, SPEED = 7.2, DASH_SPEED = 21, DASH_TICKS = 11, DASH_COOLDOWN = 66;
  const CARRY = 5, REACH = .95, HIT = 1.35;

  // Spawns turn each loop, so nobody starts inside their own ghost.
  function spawnPoint(state, seat) {
    const a = seat / Math.max(3, state.players.length) * Math.PI * 2 + .4 + state.loop * 1.7;
    return {x: Math.cos(a) * 9, z: Math.sin(a) * 9, dir: a + Math.PI};
  }

  function create(entries, random = Math.random) {
    // Each loop keeps the old gems and adds some, so crowds of ghosts cannot starve the living.
    const base = Math.min(30, 8 + 3 * entries.length), extra = 2 * Math.max(3, entries.length);
    const count = base + extra * (LOOPS - 1);
    const layout = Array.from({length: count}, (_, i) => {
      const a = random() * Math.PI * 2, d = VAULT + 1.2 + Math.sqrt(random()) * (R - VAULT - 2.4);
      return {x: Math.cos(a) * d, z: Math.sin(a) * d, at: i % 3 === 2 ? 6 * 60 : 0};
    });
    const state = {base, extra, random, loop: 0, tick: 0, phase: 'play', layout, ghosts: [], gems: [], players: [], events: []};
    entries.forEach(entry => addPlayer(state, entry));
    startLoop(state);
    return state;
  }

  function addPlayer(state, {id, cpu = false, phone = false}) {
    const seat = state.players.length;
    const player = {id, seat, cpu, phone, score: 0, track: [], secret: null, blinks: 0, emps: 0};
    state.players.push(player);
    reset(player, spawnPoint(state, seat));
    return player;
  }

  function reset(p, at) {
    Object.assign(p, {x: at.x, z: at.z, y: 0, dir: at.dir, vx: 0, vz: 0, dash: 0, cooldown: 0, dashId: 0,
      stun: 0, safe: 90, carry: 0, held: false, hit: new Set()});
  }

  // The secret gem is only ever drawn on its owner's phone.
  function hide(state, p) {
    const a = state.random() * Math.PI * 2, d = VAULT + 2 + state.random() * (R - VAULT - 3.5);
    p.secret = p.phone ? {x: Math.cos(a) * d, z: Math.sin(a) * d} : null;
  }

  const newestGhost = (state, p) => state.ghosts.findLast(g => g.owner === p);

  function powers(state, p, input) {
    if (p.y < 0 || p.stun) return;
    const ghost = input?.blink && p.blinks ? newestGhost(state, p) : null;
    if (ghost?.live && ghost.y >= 0) {
      p.blinks--;
      Object.assign(p, {x: ghost.x, z: ghost.z, vx: 0, vz: 0, safe: 30});
      emit(state, 'blink', p);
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

  function startLoop(state) {
    state.tick = 0;
    state.phase = 'play';
    state.gems = state.layout.slice(0, state.base + state.extra * state.loop).map(g => ({...g, taken: false, wait: 0}));
    for (const p of state.players) {
      reset(p, spawnPoint(state, p.seat));
      p.track = [];
      // Powers need a past to work on, so they arrive with the first ghost.
      p.blinks = p.emps = state.loop ? 1 : 0;
      hide(state, p);
    }
    for (const g of state.ghosts) Object.assign(g, {carry: 0, stun: 0});
  }

  const value = state => state.loop === LOOPS - 1 ? 2 : 1;

  function emit(state, type, who, extra) { state.events.push({type, who, ...extra}); }

  function spill(state, x, z, n) {
    const d = Math.hypot(x, z), pull = d > R - 1.2 ? (R - 1.2) / d : 1;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + state.tick;
      state.gems.push({x: x * pull + Math.cos(a) * 1.4, z: z * pull + Math.sin(a) * 1.4, at: state.tick, taken: false, wait: 36});
    }
  }

  // One dash can hit each body once.
  function strike(state, attacker, dashKey, owner, ghost) {
    for (const p of state.players) {
      if (p.y < 0 || p.safe || attacker === p || Math.hypot(p.x - attacker.x, p.z - attacker.z) > HIT) continue;
      if (p.hit.has(dashKey)) continue;
      p.hit.add(dashKey);
      p.vx = Math.sin(attacker.dir) * 17;
      p.vz = Math.cos(attacker.dir) * 17;
      p.stun = 22;
      p.dash = 0;
      spill(state, p.x, p.z, p.carry);
      p.carry = 0;
      emit(state, 'hit', p, {by: owner, ghost});
    }
  }

  function collect(state, body, owner, ghost) {
    for (const gem of state.gems) {
      if (body.carry >= CARRY) break;
      if (gem.taken || gem.wait || gem.at > state.tick || Math.hypot(gem.x - body.x, gem.z - body.z) > REACH) continue;
      gem.taken = true;
      body.carry++;
      emit(state, 'gem', body, {ghost});
    }
    if (body.carry && Math.hypot(body.x, body.z) < VAULT) {
      const points = body.carry * value(state);
      owner.score += points;
      body.carry = 0;
      emit(state, 'bank', body, {owner, points, ghost});
    }
  }

  function movePlayer(state, p, input) {
    if (p.y < 0) {
      p.y -= .22;
      if (p.y < -12) {
        reset(p, spawnPoint(state, p.seat));
      }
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
        p.cooldown = DASH_COOLDOWN;
        p.dashId++;
        emit(state, 'dash', p);
      }
    }
    p.held = press;
    if (p.cooldown) p.cooldown--;
    if (p.safe) p.safe--;
    if (p.dash) {
      p.dash--;
      p.vx = Math.sin(p.dir) * DASH_SPEED;
      p.vz = Math.cos(p.dir) * DASH_SPEED;
    } else {
      const grip = p.stun ? .06 : .3;
      p.vx += ((p.stun ? 0 : x * SPEED) - p.vx) * grip;
      p.vz += ((p.stun ? 0 : z * SPEED) - p.vz) * grip;
    }
    p.x += p.vx * TICK;
    p.z += p.vz * TICK;
    if (Math.hypot(p.x, p.z) > R) {
      p.y = -.01;
      spill(state, p.x, p.z, p.carry);
      p.carry = 0;
      emit(state, 'fall', p);
    }
  }

  function step(state, inputs) {
    state.events = [];
    if (state.phase === 'over') return state.events;
    if (state.phase === 'rewind') {
      if (++state.tick >= REWIND_TICKS) { state.loop++; startLoop(state); emit(state, 'loop'); }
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
      if (state.loop === LOOPS - 1) { state.phase = 'over'; emit(state, 'over'); }
      else {
        for (const p of state.players) state.ghosts.push({owner: p, loop: state.loop, frames: p.track, x: p.x, z: p.z, y: p.y, dir: p.dir, dash: 0, carry: 0, stun: 0, live: false});
        state.phase = 'rewind';
        state.tick = 0;
        emit(state, 'rewind');
      }
    }
    return state.events;
  }

  // CPU racers: grab the nearest gem, bank when loaded or late, swipe at anyone carrying.
  function think(state, p) {
    const late = LOOP_TICKS - state.tick < 200;
    let tx = 0, tz = 0;
    if (!(p.carry >= 3 || (p.carry && late))) {
      let best = Infinity;
      for (const g of state.gems) {
        if (g.taken || g.wait || g.at > state.tick) continue;
        const d = Math.hypot(g.x - p.x, g.z - p.z) + Math.abs(Math.sin(g.x * 12 + g.z * 7 + p.seat * 3 + state.loop * 5)) * 6;
        if (d < best) { best = d; tx = g.x; tz = g.z; }
      }
    }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
    const rival = state.players.find(o => o !== p && o.carry > 1 && o.y >= 0 && Math.hypot(o.x - p.x, o.z - p.z) < 2.2);
    if (rival) return {x: (rival.x - p.x) / 2, y: (rival.z - p.z) / 2, dash: state.tick % 24 === p.seat % 24};
    return {x: dx / d * .82, y: dz / d * .82, dash: false};
  }

  const api = {create, addPlayer, step, think, value, newestGhost, TICK, LOOPS, LOOP_TICKS, REWIND_TICKS, R, VAULT, CARRY, DASH_COOLDOWN};
  if (typeof module !== 'undefined') module.exports = api;
  else window.paradox = api;
})();
