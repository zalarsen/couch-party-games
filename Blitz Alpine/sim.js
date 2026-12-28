'use strict';

// Blitz Alpine rules and physics, with no drawing, so node can test them.
// Everyone skis one shared slope. x is metres across it (0 = the middle), y is metres down it.
// Every input is {left, right, act, yodel}: left / right are held, act is held (tuck) with a
// press flag for snowballs, yodel is a press.
(() => {
  const VIEW = 45;            // metres of slope the TV shows, top to bottom
  const LEAD = .62;           // how far down the screen the camera keeps the leader
  const HALF = 21;            // groomed half-width
  const WALL = 27;            // the forest: nobody gets further out than this
  const CRUISE = 13.2, TUCK = 17.6, POWDER = 7.5;
  const TURN = 3.4, TUCK_TURN = 1.15, MAX_ANGLE = 1.15;
  const RADIUS = .95;
  const FINISH = 480;
  const CRASH = 1.05, SAFE = 2;
  const YODEL_COOL = 5;
  const PLACE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

  // CPU difficulty. think = seconds between decisions, ahead = seconds they look down the hill,
  // tuck = how often a clear path gets a tuck, noise = aiming error in metres, band = how hard a CPU
  // that leads every human eases off (and when it starts to).
  const CPU_LEVELS = {
    easy: {id: 'easy', name: 'Easy', think: .5, ahead: .75, tuck: .15, noise: 3.2, band: .8, slack: 4, top: .94},
    normal: {id: 'normal', name: 'Normal', think: .34, ahead: 1, tuck: .4, noise: 1.9, band: .92, slack: 11, top: .975},
    hard: {id: 'hard', name: 'Hard', think: .16, ahead: 1.5, tuck: .9, noise: .6, band: 1, slack: 99, top: 1},
  };

  const EVENTS = {
    downhill: {
      id: 'downhill', name: 'Downhill Dash', kicker: 'MASS START', mult: 1, length: FINISH,
      how: ['Hold LEFT or RIGHT to carve. Let go to point downhill', 'Hold TUCK to go faster, but you barely turn', 'Shove people into trees. Tucked skiers shove harder'],
    },
    avalanche: {
      id: 'avalanche', name: 'Avalanche Run', kicker: 'GRAND FINALE · DOUBLE POINTS', mult: 2, length: Infinity,
      how: ['Outrun the avalanche. Last one skiing wins', 'YODEL makes it surge at everybody, but slows you down', 'Buried? Ride the avalanche and throw snowballs'],
    },
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const toward = (v, to, by) => v < to ? Math.min(to, v + by) : Math.max(to, v - by);

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // The run snakes a little; its middle is a function of y so nothing needs to be stored.
  const middle = y => (Math.sin(y * .021) * 5 + Math.sin(y * .047 + 1) * 2.5) * clamp((y - 20) / 60, 0, 1);

  function create(eventId, skiers, {seed = 1, cpu = 'normal', practice = false} = {}) {
    const event = EVENTS[eventId];
    const s = {
      event, practice, random: rng(seed), cpu: CPU_LEVELS[cpu] ?? CPU_LEVELS.normal, t: practice ? 0 : -3, go: practice,
      cam: -VIEW * .42, things: [], rowY: practice ? 30 : 42, balls: [], events: [], skiers: [], out: 0, over: false, overT: 0,
      front: -28, surge: 0, firstDone: null,
    };
    for (const base of skiers) add(s, base);
    line(s);
    spawn(s);
    return s;
  }

  function add(s, {id, human = false, skill} = {}) {
    const p = {
      id, human, skill: skill ?? s.random(), x: 0, y: 0, v: 0, angle: 0, push: 0, tuck: false, brake: false, crash: 0, safe: 0, slow: 0,
      air: 0, airMax: 0, boost: 0, draft: 0, rescue: 0, buried: false, buriedAt: 0, done: false, time: null, yodelT: 0, yodelCool: 0,
      ballCool: 0, offPiste: false, actHeld: false, think: s.random() * .3, aimX: 0, cpuTuck: false,
      in: {left: false, right: false, act: false, yodel: false},
      stats: {trees: 0, snowmen: 0, shoves: 0, yodels: 0, hits: 0, rescues: 0, air: 0, buries: 0},
    };
    s.skiers.push(p);
    return p;
  }

  function line(s) {
    const n = s.skiers.length;
    s.skiers.forEach((p, i) => { p.x = (i - (n - 1) / 2) * Math.min(5, 34 / Math.max(1, n - 1)); p.y = s.practice ? s.random() * 6 : 0; });
  }

  // Rows of obstacles, always with room to get through.
  function spawn(s) {
    while (s.rowY < s.cam + VIEW + 20) {
      const y = s.rowY;
      const end = s.practice ? Infinity : s.event.length;
      const hard = s.practice ? 0 : clamp(y / 420, 0, 1);
      if (y < end - 12) {
        const mid = middle(y);
        const count = s.practice ? 1 : 1 + Math.floor(s.random() * (1.7 + hard * 1.6));
        const used = [];
        for (let i = 0; i < count; i++) {
          const x = mid + (s.random() * 2 - 1) * (HALF - 3);
          if (used.some(u => Math.abs(u - x) < 6.5)) continue;
          used.push(x);
          const roll = s.random();
          const kind = roll < .5 ? 'tree' : roll < .68 ? 'snowman' : roll < .85 ? 'ramp' : 'ice';
          s.things.push({kind, x, y: y + (s.random() - .5) * 4, r: {tree: .85, snowman: 1, ramp: 2.1, ice: 2.4}[kind], gone: false, look: s.random()});
        }
      }
      s.rowY += 11 - hard * 2.5;
    }
    s.things = s.things.filter(o => o.y > s.cam - 14);
  }

  const emit = (s, type, p, extra) => s.events.push({type, p, ...extra});

  function crash(s, p, type) {
    if (p.crash > 0 || p.safe > 0) return false;
    p.crash = s.event.id === 'avalanche' ? .8 : CRASH;
    p.v *= .12;
    p.push = 0;
    p.boost = 0;
    emit(s, 'crash', p, {by: type});
    return true;
  }

  function active(p) { return !p.buried && !p.done && p.rescue <= 0; }

  function ski(s, p, dt) {
    const i = p.in;
    for (const key of ['crash', 'safe', 'slow', 'boost', 'yodelT', 'yodelCool']) {
      const was = p[key];
      p[key] = Math.max(0, was - dt);
      if (key === 'crash' && was > 0 && p.crash === 0) p.safe = SAFE;
    }
    if (p.crash > 0) {
      p.y += p.v * dt;
      p.v *= Math.exp(-2 * dt);
      return;
    }
    if (p.air > 0) {
      p.air = Math.max(0, p.air - dt);
      p.x += Math.sin(p.angle) * p.v * dt;
      p.y += Math.cos(p.angle) * p.v * dt;
      if (p.air === 0) emit(s, 'land', p);
      return;
    }
    p.brake = i.left && i.right;
    p.tuck = i.act && !p.brake;
    const steer = p.brake ? 0 : (i.right ? 1 : 0) - (i.left ? 1 : 0);
    const rate = p.tuck ? TUCK_TURN : TURN;
    if (steer) p.angle = clamp(p.angle + steer * rate * dt, -MAX_ANGLE, MAX_ANGLE);
    else p.angle = toward(p.angle, 0, 2.2 * dt);

    p.offPiste = Math.abs(p.x - middle(p.y)) > HALF;
    // A draft: tucked in behind somebody, out of the wind.
    p.draft = toward(p.draft, s.skiers.some(o => o !== p && active(o) && o.crash <= 0 && o.y - p.y > 1.2 && o.y - p.y < 9 && Math.abs(o.x - p.x) < 1.7) ? 1 : 0, dt * 3);
    let top = p.tuck ? TUCK : CRUISE;
    if (!p.human) top *= p.top ?? 1;
    top *= 1 + .1 * p.draft;
    if (p.boost > 0) top *= 1.28;
    // The avalanche pushes a blast of wind ahead of it, so stragglers get a chance. It fades as the run goes on.
    p.blast = s.event.id === 'avalanche' && !s.practice ? clamp((13 - (p.y - s.front)) / 9, 0, 1) * clamp(1.25 - s.t / 45, 0, 1) : 0;
    top *= 1 + (.34 + .36 * clamp(1 - s.t / 18, 0, 1)) * p.blast;
    if (p.slow > 0) top *= .72;
    if (p.yodelT > 0) top *= .72;
    if (p.offPiste) top = Math.min(top, POWDER);
    top *= .45 + .55 * Math.cos(p.angle);
    if (p.brake) p.v = Math.max(3, p.v - 15 * dt);
    else p.v += (top - p.v) * (1 - Math.exp(-(p.v > top ? 1.9 : 1.25) * dt));
    p.push *= Math.exp(-3.4 * dt);
    p.x += (Math.sin(p.angle) * p.v + p.push) * dt;
    p.y += Math.cos(p.angle) * p.v * dt;
    const edge = middle(p.y);
    if (Math.abs(p.x - edge) > WALL) {
      p.x = edge + Math.sign(p.x - edge) * WALL;
      p.angle *= .5;
      if (Math.abs(p.push) > 5) crash(s, p, 'forest');
      p.push = 0;
    }
  }

  function touch(s, p) {
    if (p.air > 0 || p.crash > 0) return;
    for (const o of s.things) {
      if (o.gone || Math.abs(o.y - p.y) > 4) continue;
      const d = Math.hypot(o.x - p.x, (o.y - p.y) * (o.kind === 'ramp' || o.kind === 'ice' ? 1.5 : 1));
      if (d > o.r + (o.kind === 'ramp' || o.kind === 'ice' ? 0 : RADIUS * .75)) continue;
      if (o.kind === 'tree') {
        if (p.safe > 0) continue;
        if (crash(s, p, 'tree')) {
          p.stats.trees++;
          p.y = Math.min(p.y, o.y - .9);
          o.shake = 1;
          return;
        }
      } else if (o.kind === 'snowman') {
        o.gone = true;
        p.v *= .6;
        p.stats.snowmen++;
        emit(s, 'snowman', p, {x: o.x, y: o.y});
      } else if (o.kind === 'ramp') {
        p.air = p.airMax = .55 + p.v * .028;
        p.v += 2.2;
        p.stats.air++;
        emit(s, 'jump', p);
        return;
      } else if (o.kind === 'ice' && p.boost < .5) {
        p.boost = 1.1;
        p.v += 3;
        emit(s, 'ice', p);
      }
    }
  }

  function bump(s) {
    const list = s.skiers.filter(p => active(p) && p.air <= 0 && p.crash <= 0);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01;
      if (d >= RADIUS * 2) continue;
      const nx = dx / d || .01;
      const wa = a.safe > 0 ? 3 : a.tuck ? 1.7 : 1, wb = b.safe > 0 ? 3 : b.tuck ? 1.7 : 1;
      const over = RADIUS * 2 - d;
      a.x -= nx * over * wb / (wa + wb);
      b.x += nx * over * wa / (wa + wb);
      const va = Math.sin(a.angle) * a.v + a.push, vb = Math.sin(b.angle) * b.v + b.push;
      const side = Math.sign(nx) || 1;
      const closing = Math.max(0, (va - vb) * side);
      const hit = 3.5 + closing * .95;
      if (a.safe <= 0) a.push = clamp(a.push - side * hit * wb / wa, -13, 13);
      if (b.safe <= 0) b.push = clamp(b.push + side * hit * wa / wb, -13, 13);
      if ((a.lastBump ?? -9) < s.t - .35) {
        const shover = va * side > -vb * side ? a : b;
        shover.stats.shoves++;
        emit(s, 'bump', shover, {other: shover === a ? b : a, hard: closing > 5});
      }
      a.lastBump = b.lastBump = s.t;
    }
  }

  function yodel(s, p) {
    if (p.yodelCool > 0 || !active(p) || p.crash > 0) return false;
    p.yodelCool = YODEL_COOL;
    p.yodelT = .8;
    p.stats.yodels++;
    if (s.event.id === 'avalanche' && s.go && !s.practice) s.surge = Math.min(12, s.surge + 5.5);
    emit(s, 'yodel', p);
    return true;
  }

  // Buried players ride the crest of the avalanche and throw snowballs down the hill.
  function ride(s, p, dt) {
    const i = p.in;
    const steer = (i.right ? 1 : 0) - (i.left ? 1 : 0);
    p.x = clamp(p.x + steer * 15 * dt, middle(s.front) - HALF, middle(s.front) + HALF);
    p.y = s.front;
    p.ballCool = Math.max(0, p.ballCool - dt);
    if ((i.act && !p.actHeld) && p.ballCool <= 0 && s.t - p.buriedAt > .8) {
      p.ballCool = 1.5;
      s.balls.push({x: p.x, y: s.front + 1, v: 34, by: p, life: 1.7});
      emit(s, 'throw', p);
    }
    p.actHeld = i.act;
  }

  function avalanche(s, dt) {
    const alive = s.skiers.filter(p => active(p));
    const lead = Math.max(...alive.map(p => p.y), s.front);
    // The gap it allows shrinks with time, so it is always on screen and always wins in the end.
    const gap = clamp(29 - s.t * .3, 9, 27);
    const speed = 9.5 + s.t * .2;
    const surge = Math.min(s.surge, 13 * dt);
    s.surge -= surge;
    s.front = Math.max(s.front + speed * dt + surge, Math.min(lead - gap, s.front + 24 * dt));
    for (const p of [...alive].sort((a, b) => a.y - b.y)) {
      if (p.y > s.front) continue;
      if (s.skiers.filter(active).length <= 1) break; // The last skier has already won.
      p.buried = true;
      p.buriedAt = s.t;
      p.place = s.skiers.filter(active).length + 1;
      p.crash = p.air = 0;
      p.stats.buries++;
      emit(s, 'buried', p);
    }
    for (const o of s.things) if (o.y < s.front + 1) o.gone = true;
    for (const b of s.balls) {
      b.y += b.v * dt;
      b.life -= dt;
      const hit = s.skiers.find(p => active(p) && p.air <= 0 && Math.hypot(p.x - b.x, p.y - b.y) < 1.7);
      if (hit) {
        b.life = 0;
        if (hit.safe <= 0) hit.slow = .9;
        b.by.stats.hits++;
        emit(s, 'splat', hit, {by: b.by});
      }
    }
    s.balls = s.balls.filter(b => b.life > 0);
  }

  // ---------------------------------------------------------------- CPU skiers

  function think(s, p, dt) {
    const level = s.cpu;
    const i = p.in;
    if (p.buried) {
      const targets = s.skiers.filter(active);
      const target = targets.sort((a, b) => a.y - b.y)[0];
      const dx = target ? target.x - p.x + p.aimX : 0;
      i.left = dx < -1;
      i.right = dx > 1;
      i.act = Boolean(target) && Math.abs(dx) < 1.4 && s.random() < dt * 1.2;
      if (s.random() < dt) p.aimX = (s.random() * 2 - 1) * (1 + level.noise);
      return;
    }
    p.think -= dt;
    if (p.think <= 0) {
      p.think = level.think * (.7 + s.random() * .6);
      const reach = Math.max(8, p.v * level.ahead) * (.85 + p.skill * .3);
      const near = s.things.filter(o => !o.gone && o.y > p.y && o.y < p.y + reach);
      const mid = middle(p.y + reach * .6);
      let best = null;
      for (let k = -4; k <= 4; k++) {
        const x = p.x + k * reach * .11;
        let cost = Math.abs(k) * .35 + Math.max(0, Math.abs(x - mid) - HALF + 4) * 1.2 + Math.abs(x - mid) * .03;
        for (const o of near) {
          const along = p.x + (x - p.x) * clamp((o.y - p.y) / (reach * .6), 0, 1);
          const miss = Math.abs(o.x - along);
          if (o.kind === 'tree' && miss < 2.4) cost += 9 * (1 - (o.y - p.y) / reach * .5);
          if (o.kind === 'snowman' && miss < 2.2) cost += 3;
          if (o.kind === 'ice' && miss < 1.6) cost -= 1.2;
          if (o.kind === 'ramp' && miss < 1.6) cost -= .5;
        }
        if (!best || cost < best.cost) best = {x, cost};
      }
      p.goal = best.x + (s.random() * 2 - 1) * level.noise;
      p.cpuTuck = best.cost < 1.2 && s.random() < level.tuck * (.7 + p.skill * .6);
      p.goalSteps = reach * .6;
    }
    const humans = s.skiers.filter(o => o.human && active(o) && !o.cpuControl);
    p.top = level.top * (.97 + p.skill * .05);
    if (humans.length && p.y > Math.max(...humans.map(o => o.y)) + level.slack) p.top *= level.band;
    const want = clamp(Math.atan2((p.goal ?? p.x) - p.x, p.goalSteps ?? 8), -.9, .9);
    i.left = p.angle > want + .13;
    i.right = p.angle < want - .13;
    i.act = p.cpuTuck && !i.left && !i.right;
    // CPUs yodel when they are comfortably ahead of the avalanche.
    i.yodel = s.event.id === 'avalanche' && p.yodelCool <= 0 && p.y - s.front > 17 && s.random() < dt * .06;
  }

  // ---------------------------------------------------------------- stepping

  function step(s, dt = 1 / 60) {
    s.t += dt;
    if (!s.go && s.t >= 0) {
      s.go = true;
      emit(s, 'go');
    }
    for (const p of s.skiers) if (!p.human || p.cpuControl) think(s, p, dt);
    if (s.go) {
      for (const p of s.skiers) {
        if (p.buried) { ride(s, p, dt); continue; }
        if (p.rescue > 0) {
          p.rescue -= dt;
          p.y = Math.max(p.y, s.cam + 5);
          p.x = toward(p.x, middle(p.y), 8 * dt);
          if (p.rescue <= 0) {
            p.rescue = 0;
            p.safe = SAFE;
            p.v = CRUISE;
            p.angle = 0;
          }
          continue;
        }
        if (p.done) {
          p.v *= Math.exp(-1.6 * dt);
          p.y += p.v * dt;
          continue;
        }
        ski(s, p, dt);
        touch(s, p);
        if (p.y >= s.event.length && !s.practice) {
          p.done = true;
          p.time = s.t;
          p.crash = p.air = 0;
          s.firstDone ??= s.t;
          emit(s, 'finish', p);
        }
      }
      bump(s);
      if (s.event.id === 'avalanche' && !s.practice) avalanche(s, dt);
    }
    for (const p of s.skiers) {
      if (p.in.yodel) yodel(s, p);
      p.in.yodel = false;
    }
    // Camera: the leader sits low on the screen. It never moves back up the hill.
    const racing = s.skiers.filter(p => active(p));
    if (s.skiers.length) {
      const lead = racing.length ? Math.max(...racing.map(p => p.y)) : s.cam + VIEW * LEAD;
      let to = Math.min(lead, s.event.length === Infinity || s.practice ? Infinity : s.event.length) - VIEW * (s.practice ? .45 : LEAD);
      if (s.firstDone !== null) to = s.event.length - VIEW * LEAD;
      s.cam = Math.max(s.cam, s.cam + (to - s.cam) * (1 - Math.exp(-4 * dt)));
    }
    // Off the top of the screen in a race: the St. Bernard brings you back.
    if (s.event.id !== 'avalanche' || s.practice) {
      for (const p of racing) if (p.y < s.cam - 1.5) {
        p.rescue = s.practice ? .7 : 1.3;
        p.crash = p.air = p.push = 0;
        p.stats.rescues++;
        emit(s, 'rescue', p);
      }
    }
    spawn(s);
    if (s.practice || !s.go) return;
    const left = s.skiers.filter(p => !p.buried && !p.done);
    const over = s.event.id === 'avalanche' ? left.length <= 1 : !left.length || (s.firstDone !== null && s.t - s.firstDone > 12);
    if (over) s.overT += dt;
    s.over = s.overT > 2.2;
  }

  // Best first. value ties share a place.
  function rank(s) {
    if (s.event.id === 'avalanche') {
      return [...s.skiers].sort((a, b) => (a.buried ? a.place : 0) - (b.buried ? b.place : 0))
        .map(p => ({p, value: p.buried ? p.place : 0, text: p.buried ? `Buried at ${p.buriedAt.toFixed(1)} s` : 'Survived!'}));
    }
    return [...s.skiers].sort((a, b) => (b.done - a.done) || (a.done ? a.time - b.time : b.y - a.y))
      .map((p, i) => ({p, value: p.done ? p.time : 1000 + i, text: p.done ? p.time.toFixed(2) + ' s' : 'Did not finish'}));
  }

  function award(ranked, mult = 1) {
    let place = 0;
    return ranked.map((r, i) => {
      if (i === 0 || r.value !== ranked[i - 1].value) place = i;
      return {...r, place: place + 1, points: (PLACE_POINTS[place] ?? 1) * mult};
    });
  }

  const livePlace = (s, p) => {
    const order = [...s.skiers].sort((a, b) => (b.done - a.done) || (a.done ? a.time - b.time : 0) || (a.buried - b.buried) || (a.buried ? a.place - b.place : b.y - a.y));
    return order.indexOf(p) + 1;
  };

  const api = {VIEW, LEAD, HALF, WALL, RADIUS, FINISH, YODEL_COOL, CPU_LEVELS, EVENTS, clamp, middle, create, add, step, rank, award, active, livePlace, think};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.Alpine = api;
})();
