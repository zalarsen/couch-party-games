'use strict';
// Blitz Soccer rules and physics, with no drawing, so node can test them.
// Two teams of three on a walled pitch. Humans take a seat; bots fill the rest. Every input is
// {x, y, kick, dash, item}: stick plus three held buttons. Kick: tap to pass, hold to charge, release
// in the glowing window for a ZING. Dash: shoulder-charge a rival to send them spinning.
(() => {
  const TICK = 1 / 60;
  const L = 110, R = 1490, T = 140, B = 860, CY = (T + B) / 2, GH = 112, GD = 74;
  const PR = 30, BR = 17, CHARGE = .55, ZING = [.4, .49];
  const MATCH = 120, KICKOFF = .9, CELEBRATE = 2.4;
  const ITEMS = ['rocket', 'mega', 'magnet', 'banana', 'turbo'];
  const SPEED = 330, ACCEL = 2600, DASH_SPEED = 860, DASH_TIME = .2, DASH_COOL = 1;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const len = (x, y) => Math.hypot(x, y);
  const side = team => team === 0 ? 1 : -1;                  // team 0 attacks the right goal
  const goalX = team => team === 0 ? R : L;
  const home = (team, i) => {
    const s = side(team), mid = (L + R) / 2;
    return [[mid - s * 130, CY], [mid - s * 420, CY - 200], [mid - s * 560 - 60 * s, CY + 170]][i].slice();
  };

  function create(random = Math.random, {cpu = .8, seconds = MATCH} = {}) {
    const state = {random, cpu, seconds, phase: 'kickoff', clock: seconds, hold: 3.2, score: [0, 0], overtime: false,
      winner: null, time: 0, events: [], crates: [], hazards: [], crateT: 5, ball: {x: 0, y: 0, vx: 0, vy: 0, spin: 0, fire: 0, last: null, trail: []}, players: []};
    for (const team of [0, 1]) for (let i = 0; i < 3; i++) {
      const p = {team, i, id: team * 3 + i, x: 0, y: 0, vx: 0, vy: 0, fx: side(team), fy: 0, stun: 0, dashT: 0, dashCd: 0, charge: -1, kickCd: 0,
        item: null, mega: 0, magnet: 0, turbo: 0, fire: false, bot: true, slot: null, name: '', in: {x: 0, y: 0, kick: false, dash: false, item: false},
        prev: {kick: false, dash: false, item: false}, think: 0, bk: 0, squash: 0};
      state.players.push(p);
    }
    resetPositions(state);
    return state;
  }

  function resetPositions(state) {
    for (const p of state.players) {
      const [x, y] = home(p.team, p.i);
      Object.assign(p, {x, y, vx: 0, vy: 0, fx: side(p.team), fy: 0, stun: 0, dashT: 0, charge: -1, mega: 0, magnet: 0, turbo: 0, fire: false, item: p.item});
    }
    Object.assign(state.ball, {x: (L + R) / 2, y: CY, vx: 0, vy: 0, spin: 0, fire: 0, last: null, trail: []});
    state.hazards.length = 0;
  }

  // Seat a human on the side with fewer humans; the seat's bot steps aside.
  function join(state, slot, name = '') {
    const old = state.players.find(p => p.slot === slot);
    if (old) { old.name = name || old.name; return old; }
    const humans = team => state.players.filter(p => p.team === team && !p.bot).length;
    const team = humans(0) <= humans(1) ? 0 : 1;
    if (humans(team) >= 3) return null;
    const p = state.players.filter(q => q.team === team && q.bot).sort((a, b) => a.i - b.i)[0];
    if (!p) return null;
    Object.assign(p, {bot: false, slot, name});
    return p;
  }
  function leave(state, slot) {
    const p = state.players.find(q => q.slot === slot);
    if (p) Object.assign(p, {bot: true, slot: null, name: '', in: {x: 0, y: 0, kick: false, dash: false, item: false}, charge: -1});
  }

  const ev = (state, type, data) => state.events.push({type, ...data});

  function step(state, dt = TICK) {
    state.time += dt;
    const {players} = state;
    state.events.length = 0;
    if (state.phase === 'over') return;
    if (state.phase === 'goal') {
      state.hold -= dt;
      move(state, dt * .35, true);                                          // slow-motion celebration
      if (state.hold <= 0) {
        if (state.overtime) return finish(state);
        resetPositions(state); state.phase = 'kickoff'; state.hold = KICKOFF; ev(state, 'whistle', {});
      }
      return;
    }
    if (state.phase === 'kickoff') {
      state.hold -= dt;
      if (state.hold <= 0) { state.phase = 'play'; ev(state, 'whistle', {}); }
      return;
    }
    if (!state.overtime) {
      state.clock -= dt;
      if (state.clock <= 0) {
        state.clock = 0;
        if (state.score[0] !== state.score[1]) return finish(state);
        state.overtime = true;
        ev(state, 'overtime', {});
      }
    }
    for (const p of players) if (p.bot) think(state, p, dt);
    move(state, dt);
    crates(state, dt);
  }

  function finish(state) {
    state.phase = 'over';
    state.winner = state.score[0] === state.score[1] ? null : state.score[0] > state.score[1] ? 0 : 1;
    ev(state, 'final', {winner: state.winner});
  }

  function move(state, dt, celebrating = false) {
    const {ball, players} = state;
    for (const p of players) {
      const i = celebrating ? {x: 0, y: 0, kick: false, dash: false, item: false} : p.in;
      const edge = name => i[name] && !p.prev[name];
      p.stun = Math.max(0, p.stun - dt);
      p.dashCd = Math.max(0, p.dashCd - dt * (p.turbo > 0 ? 2 : 1));
      p.kickCd = Math.max(0, p.kickCd - dt);
      p.mega = Math.max(0, p.mega - dt); p.magnet = Math.max(0, p.magnet - dt); p.turbo = Math.max(0, p.turbo - dt);
      p.squash = Math.max(0, p.squash - dt * 5);
      p.r = p.mega > 0 ? 44 : PR;
      const mag = len(i.x, i.y), dir = mag > .18 ? [i.x / Math.max(1, mag), i.y / Math.max(1, mag)] : [0, 0];
      if (mag > .18) { const fa = Math.atan2(p.fy, p.fx), ta = Math.atan2(i.y, i.x); let d = ta - fa; d = Math.atan2(Math.sin(d), Math.cos(d));
        const na = fa + clamp(d, -dt * 16, dt * 16); p.fx = Math.cos(na); p.fy = Math.sin(na); }
      if (p.stun > 0) { p.vx *= Math.exp(-2 * dt); p.vy *= Math.exp(-2 * dt); p.charge = -1; }
      else if (p.dashT > 0) {
        p.dashT -= dt;
      } else {
        const top = SPEED * (p.turbo > 0 ? 1.3 : 1) * (p.mega > 0 ? .86 : 1) * (p.charge >= 0 ? .72 : 1);
        const tx = dir[0] * top, ty = dir[1] * top, dx = tx - p.vx, dy = ty - p.vy, d = len(dx, dy);
        const a = Math.min(d, ACCEL * dt);
        if (d > 0) { p.vx += dx / d * a; p.vy += dy / d * a; }
        if (edge('dash') && p.dashCd <= 0) {
          const dd = mag > .18 ? dir : [p.fx, p.fy];
          p.vx = dd[0] * DASH_SPEED; p.vy = dd[1] * DASH_SPEED; p.dashT = DASH_TIME; p.dashCd = DASH_COOL; p.squash = 1;
          ev(state, 'dash', {x: p.x, y: p.y, id: p.id});
        }
        if (edge('item') && p.item) useItem(state, p);
        // Kick: press to start charging, release to strike.
        if (edge('kick') && p.kickCd <= 0) p.charge = 0;
        if (p.charge >= 0) {
          p.charge = Math.min(CHARGE + .12, p.charge + dt);
          if (!i.kick) strike(state, p);
        }
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.x = clamp(p.x, L + p.r, R - p.r); p.y = clamp(p.y, T + p.r, B - p.r);
      for (const k of ['kick', 'dash', 'item']) p.prev[k] = !!i[k];
      if (p.magnet > 0 && p.stun <= 0 && p.charge < 0) {
        const tx = p.x + p.fx * (p.r + BR + 4), ty = p.y + p.fy * (p.r + BR + 4), d = len(tx - ball.x, ty - ball.y);
        if (d < 170) { ball.vx += (tx - ball.x) * 22 * dt; ball.vy += (ty - ball.y) * 22 * dt; ball.vx *= .92; ball.vy *= .92; }
      }
    }
    // Players shove each other; a dash is a tackle.
    for (let a = 0; a < players.length; a++) for (let b = a + 1; b < players.length; b++) bump(state, players[a], players[b]);
    for (const h of state.hazards) {
      h.t -= dt;
      for (const p of players) if (h.t > 0 && p.team !== h.team && p.stun <= 0 && len(p.x - h.x, p.y - h.y) < p.r + 16) {
        h.t = 0; p.stun = 1; p.vx *= 1.4; p.vy *= 1.4; ev(state, 'slip', {x: h.x, y: h.y, id: p.id});
      }
    }
    state.hazards = state.hazards.filter(h => h.t > 0);
    ball_(state, dt);
  }

  function useItem(state, p) {
    const kind = p.item; p.item = null;
    if (kind === 'banana') state.hazards.push({x: p.x - p.fx * 50, y: p.y - p.fy * 50, team: p.team, t: 10});
    else if (kind === 'rocket') p.fire = true;
    else if (kind === 'mega') p.mega = 7;
    else if (kind === 'magnet') p.magnet = 5;
    else if (kind === 'turbo') p.turbo = 5;
    ev(state, 'item', {kind, x: p.x, y: p.y, id: p.id});
  }

  function strike(state, p) {
    const {ball} = state, charge = p.charge;
    p.charge = -1; p.kickCd = .16;
    const reach = p.r + BR + 30, dx = ball.x - p.x, dy = ball.y - p.y, d = len(dx, dy);
    if (d > reach) { p.kickCd = .3; p.squash = .6; ev(state, 'whiff', {x: p.x, y: p.y}); return; }
    const zing = charge >= ZING[0] && charge <= ZING[1];
    const t = clamp(charge / CHARGE, 0, 1);
    let power = charge < .12 ? 640 : 560 + 700 * t;
    if (zing) power = Math.max(power, 1100) * 1.12;
    if (p.fire) { power = Math.max(power, 1000) * 1.3; ball.fire = 4; p.fire = false; }
    // Aim where the stick points (or where the ball is), and lean toward the goal if it is close to that line.
    const mag = len(p.in.x, p.in.y);
    let ax = mag > .3 ? p.in.x / mag : dx / (d || 1), ay = mag > .3 ? p.in.y / mag : dy / (d || 1);
    if (d < 6) { ax = p.fx; ay = p.fy; }
    const gx = goalX(p.team) - ball.x, gy = CY - ball.y, gd = len(gx, gy) || 1;
    let diff = Math.atan2(gy, gx) - Math.atan2(ay, ax); diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) < .5) { const a = Math.atan2(ay, ax) + diff * .65; ax = Math.cos(a); ay = Math.sin(a); }
    ball.vx = ax * power; ball.vy = ay * power;
    // Running across the ball bends it.
    ball.spin = clamp((ax * p.vy - ay * p.vx) / 360, -1.2, 1.2) * (zing ? 1.3 : 1);
    ball.last = p.id;
    p.squash = 1;
    ev(state, 'kick', {x: ball.x, y: ball.y, power, zing, id: p.id, ax, ay});
  }

  function bump(state, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, d = len(dx, dy), min = a.r + b.r;
    if (d >= min || d === 0) return;
    const nx = dx / d, ny = dy / d;
    if (a.team !== b.team) {
      const hit = (x, y) => {
        if (x.dashT <= 0 || y.stun > 0 || (y.dashT > 0 && y.dashT >= x.dashT)) return false;
        y.stun = x.mega > 0 ? 1.4 : y.mega > 0 ? .5 : 1; y.vx = x.vx * .9; y.vy = x.vy * .9; y.charge = -1; y.fire = false;
        x.dashT = 0; x.dashCd = Math.min(x.dashCd, .35); x.vx *= .25; x.vy *= .25; x.squash = 1;
        const {ball} = state;
        if (len(ball.x - y.x, ball.y - y.y) < y.r + BR + 36) { ball.vx += x.fx * 520 + (state.random() - .5) * 260; ball.vy += x.fy * 520 + (state.random() - .5) * 260; ball.last = x.id; }
        ev(state, 'bonk', {x: (x.x + y.x) / 2, y: (x.y + y.y) / 2, id: y.id, by: x.id});
        return true;
      };
      if (hit(a, b) || hit(b, a)) return;
      if (a.dashT > 0 && b.dashT > 0) { a.stun = b.stun = .4; a.dashT = b.dashT = 0; ev(state, 'bonk', {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, id: -1}); }
    }
    const push = (min - d) / 2;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
  }

  function ball_(state, dt) {
    const b = state.ball;
    // Curve, then friction.
    if (b.spin) { const s = Math.hypot(b.vx, b.vy), r = b.spin * 2.4 * dt * Math.min(1, s / 600); const c = Math.cos(r), n = Math.sin(r);
      [b.vx, b.vy] = [b.vx * c - b.vy * n, b.vx * n + b.vy * c]; b.spin *= Math.exp(-1.1 * dt); }
    const drag = Math.exp(-(b.fire > 0 ? .25 : .6) * dt);
    b.vx *= drag; b.vy *= drag; b.fire = Math.max(0, b.fire - dt);
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 1700) { b.vx *= 1700 / sp; b.vy *= 1700 / sp; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    for (const p of state.players) {
      const dx = b.x - p.x, dy = b.y - p.y, d = len(dx, dy), min = p.r + BR;
      if (d >= min) continue;
      const nx = d ? dx / d : p.fx, ny = d ? dy / d : p.fy;
      b.x = p.x + nx * min; b.y = p.y + ny * min;
      const rel = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
      if (rel < 0) {
        const j = -(1 + .5) * rel * .82;
        b.vx += nx * j; b.vy += ny * j;
        if (b.fire > 0 && p.team !== (state.players[b.last]?.team ?? -1) && sp > 800 && p.stun <= 0) {
          p.stun = .8; p.vx = b.vx * .5; p.vy = b.vy * .5; p.charge = -1; ev(state, 'bonk', {x: p.x, y: p.y, id: p.id, by: b.last});
        }
        if (p.stun <= 0) { b.last = p.id; p.squash = Math.max(p.squash, Math.min(.7, -rel / 900)); }
        if (-rel > 160) ev(state, 'touch', {x: b.x, y: b.y, power: -rel});
      }
    }
    // Walls and goals.
    const gate = Math.abs(b.y - CY) < GH - BR * .35;
    const e = .86;
    if (b.y < T + BR) { b.y = T + BR; b.vy = Math.abs(b.vy) * e; wall(state, b); }
    if (b.y > B - BR) { b.y = B - BR; b.vy = -Math.abs(b.vy) * e; wall(state, b); }
    for (const team of [0, 1]) {
      const left = team === 0;                                   // team 0 defends the left goal
      const x = left ? b.x : R + L - b.x;                        // mirror the right wall onto the left
      const inGoal = x < L - 6 && gate;
      if (inGoal && state.phase === 'play') return score(state, team);
      if (x < L + BR && !gate) { b.x = left ? L + BR : R - BR; b.vx = (left ? 1 : -1) * Math.abs(b.vx) * e; wall(state, b); }
      else if (x < L) {                                       // inside the net
        const back = left ? L - GD + BR : R + GD - BR;
        if (left ? b.x < back : b.x > back) { b.x = back; b.vx *= -.4; }
        const lo = CY - GH + BR, hi = CY + GH - BR;
        if (b.y < lo) { b.y = lo; b.vy = Math.abs(b.vy); } else if (b.y > hi) { b.y = hi; b.vy = -Math.abs(b.vy); }
      }
    }
    b.trail.push(b.x, b.y);
    if (b.trail.length > 20) b.trail.splice(0, 2);
  }

  const wall = (state, b) => { const s = Math.hypot(b.vx, b.vy); if (s > 260) ev(state, 'wall', {x: b.x, y: b.y, speed: s}); };

  function score(state, team) {                                  // team = whose goal was entered
    const b = state.ball, scorer = 1 - team;
    state.score[scorer]++;
    state.phase = 'goal'; state.hold = CELEBRATE;
    const maker = state.players[b.last];
    ev(state, 'goal', {team: scorer, x: b.x, y: b.y, by: maker?.id ?? null, own: maker ? maker.team === team : false, speed: Math.hypot(b.vx, b.vy)});
    b.fire = 0;
  }

  function crates(state, dt) {
    state.crateT -= dt;
    if (state.crateT <= 0 && state.crates.length < 2) {
      state.crateT = 7;
      const r = state.random;
      state.crates.push({x: L + 380 + r() * (R - L - 760), y: T + 90 + r() * (B - T - 180), spin: r() * 6, age: 0});
      state.events.push({type: 'crate', x: state.crates.at(-1).x, y: state.crates.at(-1).y});
    }
    for (const c of state.crates) c.age += dt;
    for (const p of state.players) {
      if (p.item || p.stun > 0) continue;
      const c = state.crates.find(q => len(q.x - p.x, q.y - p.y) < p.r + 26);
      if (!c) continue;
      state.crates.splice(state.crates.indexOf(c), 1);
      p.item = ITEMS[Math.floor(state.random() * ITEMS.length)];
      ev(state, 'pick', {x: c.x, y: c.y, id: p.id, kind: p.item});
    }
  }

  // Bots: the nearest player to the ball goes for it; one hangs forward; one guards the goal.
  function think(state, p, dt) {
    p.think -= dt;
    const {ball, players} = state, r = state.random, skill = state.cpu;
    const mates = players.filter(q => q.team === p.team), foes = players.filter(q => q.team !== p.team);
    const dist = q => len(q.x - ball.x, q.y - ball.y);
    const chaser = mates.filter(q => q.stun <= 0).sort((a, b) => dist(a) - dist(b))[0];
    const goal = goalX(p.team), s = side(p.team), own = goalX(1 - p.team);
    let tx, ty, kick = false, dash = false;
    if (p === chaser) {
      const aimY = CY + (p.i - 1) * 40;
      const gx = goal - ball.x, gy = aimY - ball.y, gd = len(gx, gy) || 1;
      const behind = [ball.x - gx / gd * (p.r + BR + 6), ball.y - gy / gd * (p.r + BR + 6)];
      const near = len(ball.x - p.x, ball.y - p.y) < p.r + BR + 40;
      const lined = Math.cos(Math.atan2(gy, gx) - Math.atan2(ball.y - p.y, ball.x - p.x)) > .5;
      if (near && lined) { tx = ball.x; ty = ball.y; } else { tx = behind[0]; ty = behind[1]; }
      if (near && p.charge < 0 && p.kickCd <= 0 && (lined || state.time % 1 < .2)) { p.bk = Math.min(CHARGE, .1 + gd / 2600) * (.8 + .3 * r()); p.charge = 0; kick = true; p.botKick = true; }
      if (p.charge >= 0 && p.botKick) { kick = p.charge < p.bk; if (!kick) p.botKick = false; tx = ball.x; ty = ball.y; }
      const holder = foes.find(q => dist(q) < q.r + BR + 24);
      if (holder && p.dashCd <= 0 && len(holder.x - p.x, holder.y - p.y) < 230 && r() < dt * 3 * skill) { dash = true; tx = holder.x; ty = holder.y; }
    } else if (p.i === 0 || (p.i === 1 && mates.some(q => q !== p && !q.bot))) {
      tx = clamp(ball.x + s * 260, L + 200, R - 200); ty = clamp(CY + (ball.y - CY) * -.4 + (p.i - 1) * 180, T + 90, B - 90);
    } else {
      tx = own + s * 190; ty = clamp(CY + (ball.y - CY) * .45, CY - GH + 20, CY + GH - 20);
      if (dist(p) < 150 && len(ball.vx, ball.vy) < 500) { tx = ball.x - s * 10; ty = ball.y; }
    }
    if (p.item && p.think <= 0 && r() < .25 * skill) {
      const k = p.item;
      if (k === 'banana' ? foes.some(q => len(q.x - p.x, q.y - p.y) < 160) : k === 'rocket' ? p === chaser && Math.abs(p.x - goal) < 650 : p === chaser) p.in.item = true;
    } else p.in.item = false;
    if (p.think <= 0) p.think = .06 + (1 - skill) * .2;
    const dx = tx - p.x, dy = ty - p.y, d = len(dx, dy);
    const want = Math.min(1, d / 40) * (.78 + .22 * skill);
    p.in.x = d > 4 ? dx / d * want : 0; p.in.y = d > 4 ? dy / d * want : 0;
    p.in.kick = kick; p.in.dash = dash;
  }

  const api = {create, join, leave, step, resetPositions, TICK, L, R, T, B, CY, GH, GD, PR, BR, CHARGE, ZING, MATCH, ITEMS, KICKOFF, CELEBRATE, DASH_COOL, goalX, side, home};
  if (typeof module !== 'undefined') module.exports = api;
  else window.blitzSoccer = api;
})();
