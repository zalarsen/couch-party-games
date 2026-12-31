'use strict';
// Blitz Bobby rules and physics, no drawing, so node can test them. Bobbies climb a lava canyon while the
// lava rises, shoving, tackling and stomping each other. Platforms are one-way: jump up through them,
// land on top. Units are metres and seconds; x runs across the screen, y is up, z points at the camera.
(() => {
  const DT = 1 / 60;
  const CFG = {
    minBobbies: 6, maxPlayers: 32, rounds: 3,
    halfW: 13, halfD: 4.5, tiers: 42, rise: 2.3, deckEvery: 8,
    speed: 8.5, gravity: 40, jumpV: 15, airJumpV: 13.5, bounceV: 24, coyote: .12, buffer: .15, maxFall: -26,
    shoveCd: .55, shoveRange: 2.6, shoveKnock: 17, shovePop: 8,
    dashCd: 2.2, dashTime: .22, dashV: 22, dashKnock: 21,
    stun: .3, hitWindow: 6, lavaStart: -7, lavaDelay: 4,
    powerTime: 8, bombCd: 7, bombGap: 1.4, bombFuse: 1.1, bombR: 2.6,
    countdown: 3.2, roundEnd: 3.6, results: 9,
  };
  const HEAT = {chill: .75, hot: 1, inferno: 1.35};
  const POWERS = ['glove', 'boots', 'shield'];
  const NAMES = ['BOBBY', 'BOBBI', 'BIG BOB', 'ROBERTA', 'BOBO', 'SKY BOB', 'BOBCAT', 'SHOVIN BOB', 'LIL BOB', 'BOBZILLA', 'BOBSLED', 'BOB ROSS-ISH'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mulberry(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  const platX = (pl, t) => pl.amp ? pl.x + pl.amp * Math.sin(t * pl.speed + pl.phase) : pl.x;

  // Two (or three, for a crowd) wandering routes up, meeting on a wide brawl deck every few tiers.
  function course(random, crowd) {
    const {halfW: W, rise, tiers, deckEvery} = CFG;
    const rand = (a, b) => a + random() * (b - a);
    const list = [{x: 0, y: 0, z: 0, w: W * 2, d: CFG.halfD * 2, type: 'deck', tier: 0}];
    const lanes = crowd > 12 ? [-7, 0, 7] : [-5, 5];
    const extra = Math.min(1.6, Math.max(0, crowd - 6) * .08);
    const route = lanes.map(x => ({x, z: 0, dir: x < 0 ? 1 : -1}));
    for (let k = 1; k < tiers; k++) {
      const y = k * rise;
      if (k % deckEvery === 0) {
        list.push({x: 0, y, z: 0, w: 17 + extra * 2, d: 7, type: 'deck', tier: k, sweep: {speed: (random() < .5 ? -1 : 1) * rand(1.3, 1.9), phase: rand(0, 6.3), len: 6}});
        continue;
      }
      let shaky = 0;
      for (const r of route) {
        if (random() < .3) r.dir *= -1;
        let x = r.x + r.dir * rand(2.5, 5.5);
        if (Math.abs(x) > W - 3) { r.dir *= -1; x = clamp(x, -(W - 3), W - 3); }
        r.x = x;
        r.z = clamp(r.z + rand(-2, 2), -2.2, 2.2);
        const roll = random();
        let type = k < 3 ? 'solid' : roll < .16 ? 'move' : roll < .27 ? 'crumble' : roll < .34 ? 'bounce' : 'solid';
        if (type === 'crumble' && ++shaky === route.length) type = 'solid';
        const pl = {x, y, z: r.z, w: rand(3.8, 5.2) + extra, d: rand(3.2, 4), type, tier: k};
        if (type === 'move') Object.assign(pl, {amp: rand(1.4, 2.4), speed: rand(.8, 1.4), phase: rand(0, 6.3)});
        if (type === 'solid' && k > 3 && random() < .14) pl.item = POWERS[Math.floor(random() * POWERS.length)];
        list.push(pl);
      }
    }
    list.push({x: 0, y: tiers * rise, z: 0, w: 15, d: 8, type: 'summit', tier: tiers});
    list.forEach((pl, i) => Object.assign(pl, {id: i, shake: 0, gone: 0}));
    return list;
  }

  function create(seats, opts = {}) {
    const random = opts.random || mulberry(opts.seed ?? 1);
    const list = seats.slice(0, CFG.maxPlayers).map(x => ({...x}));
    for (let i = 0; list.length < CFG.minBobbies; i++) list.push({id: 'bot' + i, name: NAMES[i % NAMES.length], cpu: true, color: `hsl(${(i * 67 + 25) % 360} 78% 58%)`});
    const s = {
      random, rounds: opts.rounds || CFG.rounds, heat: HEAT[opts.heat] || 1, round: 0, phase: 'countdown', timer: CFG.countdown,
      t: 0, clock: 0, acc: 0, lava: CFG.lavaStart, lavaV: 0, plats: [], players: [], byId: new Map(), bombs: [], lastBomb: -9,
      winner: null, champion: null, results: [], events: [],
    };
    list.forEach((x, idx) => {
      const p = {id: x.id, idx, name: x.name || 'P' + (idx + 1), color: x.color || '#ffffff', cpu: Boolean(x.cpu), auto: Boolean(x.cpu), points: 0, wins: 0, kosTotal: 0,
        in: {x: 0, y: 0, jump: false, shove: false, dash: false}, pin: {}};
      s.players.push(p);
      s.byId.set(p.id, p);
    });
    startRound(s);
    return s;
  }

  function startRound(s) {
    const n = s.players.length;
    Object.assign(s, {round: s.round + 1, phase: 'countdown', timer: CFG.countdown, t: 0, lava: CFG.lavaStart, lavaV: 0, bombs: [], lastBomb: -9, winner: null});
    s.plats = course(s.random, n);
    const order = s.players.map(p => [s.random(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const cols = Math.min(n, 12);
    order.forEach((p, i) => {
      Object.assign(p, {x: ((i % cols) - (cols - 1) / 2) * 2, y: 0, z: (Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * 2.2,
        vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, fx: 0, fz: 1, ground: 0, coyote: 0, buffer: 0, airJumps: 1, airDash: 1, shoveCd: 0, dashCd: 0, dashT: 0, shoveT: 0,
        stun: 0, power: null, powerT: 0, alive: true, burned: false, hitBy: null, hitAt: -99, kos: 0, roundPts: 0, deathT: 0, best: 0, swept: 0, bombCd: 3,
        ai: {target: null, on: null, think: 0, slow: .25 + s.random() * .7, bored: .5 + s.random(), aggro: .6 + s.random() * .4}});
    });
    s.events.push({t: 'round', round: s.round});
  }

  function setInput(s, id, input) { const p = s.byId.get(id); if (p) Object.assign(p.in, input); }
  function setAuto(s, id, auto) {
    const p = s.byId.get(id);
    if (!p) return;
    p.auto = auto;
    Object.assign(p.in, {x: 0, y: 0, jump: false, shove: false, dash: false});
  }

  const onTop = (pl, x, z, t, pad = .35) => Math.abs(x - platX(pl, t)) <= pl.w / 2 + pad && Math.abs(z - pl.z) <= pl.d / 2 + pad;
  // The highest solid top at or below y under this spot (for bot sense and drop shadows).
  function floorUnder(s, x, y, z) {
    let best = null;
    for (const pl of s.plats) if (!pl.gone && pl.y <= y + .05 && (!best || pl.y > best.y) && onTop(pl, x, z, s.t)) best = pl;
    return best;
  }

  function knock(s, victim, by, dx, dz, power, pop) {
    if (victim.power === 'shield') { s.events.push({t: 'block', id: victim.id}); return; }
    const d = Math.hypot(dx, dz) || 1;
    victim.kx = dx / d * power;
    victim.kz = dz / d * power * .7;
    victim.vy = Math.max(victim.vy, pop);
    victim.ground = -1;
    victim.coyote = 0;
    victim.dashT = 0;
    victim.stun = CFG.stun;
    victim.airJumps = 1; // a fighting chance to recover
    if (by) { victim.hitBy = by.id; victim.hitAt = s.t; }
    s.events.push({t: 'hit', id: victim.id, by: by?.id});
  }

  const near = (p, q, range, dy = 1.8) => q !== p && q.alive && Math.abs(q.y - p.y) < dy && Math.hypot(q.x - p.x, q.z - p.z) < range;

  function shove(s, p) {
    const glove = p.power === 'glove';
    const range = CFG.shoveRange + (glove ? 1.2 : 0);
    let closest = null, best = range;
    for (const q of s.players) {
      if (!near(p, q, range)) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < best) { best = d; closest = q; }
    }
    // Thumb sticks are blunt, so a shove turns to face whoever is closest.
    if (closest) { const d = best || 1; p.fx = (closest.x - p.x) / d; p.fz = (closest.z - p.z) / d; }
    p.shoveCd = CFG.shoveCd;
    p.shoveT = .25;
    s.events.push({t: 'shove', id: p.id});
    for (const q of s.players) {
      if (!near(p, q, range)) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (d > .6 && (dx * p.fx + dz * p.fz) / d < .35) continue;
      knock(s, q, p, dx || p.fx, dz || p.fz, CFG.shoveKnock * (glove ? 1.7 : 1), CFG.shovePop * (glove ? 1.3 : 1));
    }
  }

  function die(s, p) {
    p.alive = false;
    p.deathT = s.t;
    p.power = null;
    const killer = p.hitBy && s.t - p.hitAt < CFG.hitWindow ? s.byId.get(p.hitBy) : null;
    if (killer) { killer.kos++; killer.kosTotal++; }
    s.events.push({t: 'die', id: p.id, by: killer?.id});
  }

  function move(s, p, dt) {
    const c = CFG, i = p.in, pin = p.pin;
    const jumpNow = i.jump && !pin.jump, shoveNow = i.shove && !pin.shove, dashNow = i.dash && !pin.dash;
    pin.jump = i.jump; pin.shove = i.shove; pin.dash = i.dash;
    let ix = clamp(i.x || 0, -1, 1), iz = clamp(i.y || 0, -1, 1);
    const len = Math.hypot(ix, iz);
    if (len < .18) ix = iz = 0; else if (len > 1) { ix /= len; iz /= len; }

    for (const key of ['shoveCd', 'dashCd', 'shoveT', 'stun', 'swept', 'coyote', 'buffer']) p[key] = Math.max(0, p[key] - dt);
    if (p.power && (p.powerT -= dt) <= 0) p.power = null;

    const stunned = p.stun > 0;
    if (jumpNow) p.buffer = c.buffer;
    if ((ix || iz) && !stunned && p.dashT <= 0) { const d = Math.hypot(ix, iz); p.fx = ix / d; p.fz = iz / d; }
    if (shoveNow && !stunned && p.shoveCd <= 0) shove(s, p);
    if (dashNow && !stunned && p.dashCd <= 0 && (p.ground >= 0 || p.airDash > 0)) {
      p.dashCd = c.dashCd;
      p.dashT = c.dashTime;
      p.tackled = new Set();
      if (p.ground < 0) p.airDash--;
      s.events.push({t: 'dash', id: p.id});
    }

    const accel = (p.ground >= 0 ? 70 : 38) * (stunned ? .15 : 1) * dt;
    p.vx += clamp(ix * c.speed - p.vx, -accel, accel);
    p.vz += clamp(iz * c.speed - p.vz, -accel, accel);
    const decay = Math.exp(-(p.ground >= 0 ? 6 : 2.6) * dt);
    p.kx *= decay;
    p.kz *= decay;

    if (p.buffer > 0 && !stunned) {
      const boost = p.power === 'boots' ? 1.25 : 1;
      if (p.ground >= 0 || p.coyote > 0) {
        p.vy = c.jumpV * boost; p.ground = -1; p.coyote = 0; p.buffer = 0;
        s.events.push({t: 'jump', id: p.id});
      } else if (p.airJumps > 0) {
        p.vy = c.airJumpV * boost; p.airJumps--; p.buffer = 0;
        s.events.push({t: 'jump', id: p.id, air: true});
      }
    }

    let vx = p.vx + p.kx, vz = p.vz + p.kz;
    if (p.dashT > 0) {
      p.dashT -= dt;
      vx = p.fx * c.dashV; vz = p.fz * c.dashV;
      p.vy = Math.max(p.vy, 0);
      for (const q of s.players) {
        if (!near(p, q, 1.4, 1.5) || p.tackled.has(q.id)) continue;
        p.tackled.add(q.id);
        knock(s, q, p, p.fx, p.fz, c.dashKnock * (p.power === 'glove' ? 1.4 : 1), 9);
      }
    }
    p.x = clamp(p.x + vx * dt, -c.halfW, c.halfW);
    p.z = clamp(p.z + vz * dt, -c.halfD, c.halfD);

    if (p.ground >= 0) {
      const pl = s.plats[p.ground];
      if (pl.amp) p.x = clamp(p.x + platX(pl, s.t) - platX(pl, s.t - dt), -c.halfW, c.halfW);
      if (pl.gone || !onTop(pl, p.x, p.z, s.t)) { p.ground = -1; p.coyote = c.coyote; p.vy = 0; }
      else { p.y = pl.y; p.vy = 0; return; }
    }
    const was = p.y;
    p.vy = Math.max(c.maxFall, p.vy - c.gravity * dt);
    p.y += p.vy * dt;
    if (p.vy > 0) return;
    let land = null;
    for (const pl of s.plats) if (!pl.gone && was >= pl.y - .02 && p.y <= pl.y && (!land || pl.y > land.y) && onTop(pl, p.x, p.z, s.t)) land = pl;
    if (!land) return;
    p.y = land.y;
    p.airJumps = 1;
    p.airDash = 1;
    if (land.type === 'bounce') {
      p.vy = c.bounceV;
      s.events.push({t: 'bounce', id: p.id, plat: land.id});
      return;
    }
    if (p.vy < -12) s.events.push({t: 'land', id: p.id});
    p.vy = 0;
    p.ground = land.id;
    if (land.type === 'crumble' && !land.shake) { land.shake = .75; s.events.push({t: 'crack', plat: land.id}); }
  }

  // Bobbies are solid to each other, and landing on a head squashes its owner.
  function bump(s) {
    const list = s.players.filter(p => p.alive);
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      let p = list[a], q = list[b];
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), dy = q.y - p.y;
      if (d > 1.1 || Math.abs(dy) > 1.7) continue;
      if (dy > 0) [p, q] = [q, p]; // p is the one on top
      if (p.vy < -5 && p.y - q.y > .7 && d < .95) {
        p.vy = 13; p.airJumps = 1;
        if (q.power !== 'shield') { q.stun = .55; q.vy = Math.min(q.vy, -6); q.hitBy = p.id; q.hitAt = s.t; }
        s.events.push({t: 'stomp', id: q.id, by: p.id});
        continue;
      }
      const push = (1.1 - d) / 2, nx = d ? (list[b].x - list[a].x) / d : 1, nz = d ? (list[b].z - list[a].z) / d : 0;
      list[a].x = clamp(list[a].x - nx * push, -CFG.halfW, CFG.halfW); list[a].z = clamp(list[a].z - nz * push, -CFG.halfD, CFG.halfD);
      list[b].x = clamp(list[b].x + nx * push, -CFG.halfW, CFG.halfW); list[b].z = clamp(list[b].z + nz * push, -CFG.halfD, CFG.halfD);
    }
  }

  function hazards(s, dt) {
    for (const pl of s.plats) {
      if (pl.gone) { if ((pl.gone -= dt) <= 0) pl.gone = 0; }
      else if (pl.shake && (pl.shake -= dt) <= 0) { pl.shake = 0; pl.gone = 4; s.events.push({t: 'crumble', plat: pl.id}); }
      if (pl.sweep) {
        const a = pl.sweep.phase + s.t * pl.sweep.speed, ux = Math.cos(a), uz = Math.sin(a), turn = Math.sign(pl.sweep.speed);
        for (const p of s.players) {
          if (!p.alive || p.swept > 0 || p.y < pl.y - .1 || p.y > pl.y + 1) continue;
          const dx = p.x - pl.x, dz = p.z - pl.z, along = dx * ux + dz * uz;
          if (Math.abs(along) > pl.sweep.len || Math.abs(dz * ux - dx * uz) > .75) continue;
          p.swept = .6;
          const side = Math.sign(along) || 1;
          knock(s, p, null, -uz * turn * side, ux * turn * side, 16, 9);
        }
      }
      if (pl.item) for (const p of s.players) {
        if (!p.alive || Math.abs(p.y - pl.y) > 1.6 || Math.hypot(p.x - pl.x, p.z - pl.z) > 1.2) continue;
        p.power = pl.item; p.powerT = CFG.powerTime;
        s.events.push({t: 'power', id: p.id, power: pl.item, plat: pl.id});
        pl.item = null;
        break;
      }
    }
    for (const bomb of s.bombs) {
      if ((bomb.fuse -= dt) > 0) continue;
      const by = s.byId.get(bomb.by);
      s.events.push({t: 'boom', x: bomb.x, y: bomb.y, z: bomb.z});
      for (const q of s.players) {
        const dx = q.x - bomb.x, dz = q.z - bomb.z;
        if (q.alive && Math.abs(q.y - bomb.y) < 2.5 && Math.hypot(dx, dz) < CFG.bombR) knock(s, q, by, dx || .1, dz, 18, 11);
      }
    }
    s.bombs = s.bombs.filter(b => b.fuse > 0);
  }

  // Fallen Bobbies haunt the climb: a lava bomb on whoever is highest.
  function haunt(s, p, dt) {
    p.bombCd = Math.max(0, p.bombCd - dt);
    const press = (p.in.shove && !p.pin.shove) || (p.in.jump && !p.pin.jump);
    p.pin.shove = p.in.shove; p.pin.jump = p.in.jump;
    if (!(press || (p.auto && s.random() < dt * .4)) || p.bombCd > 0 || s.t - s.lastBomb < CFG.bombGap) return;
    let leader = null;
    for (const q of s.players) if (q.alive && (!leader || q.y > leader.y)) leader = q;
    if (!leader) return;
    p.bombCd = CFG.bombCd;
    s.lastBomb = s.t;
    const bomb = {x: leader.x, y: floorUnder(s, leader.x, leader.y, leader.z)?.y ?? leader.y, z: leader.z, fuse: CFG.bombFuse, by: p.id};
    s.bombs.push(bomb);
    s.events.push({t: 'bombWarn', by: p.id, target: leader.id});
  }

  // Bot brain: climb to the next platform, and pick a fight with anyone in reach.
  function think(s, p, dt) {
    const ai = p.ai, i = p.in;
    i.jump = i.shove = i.dash = false;
    ai.think -= dt;
    ai.bored -= dt;
    const here = p.ground >= 0 ? s.plats[p.ground] : null;
    // A beat on each landing, or bots climb far faster than anyone with thumbs.
    if (here && ai.on !== here.id) ai.think = Math.max(ai.think, .15 + s.random() * ai.slow);
    ai.on = here?.id ?? null;
    let target = ai.target == null ? null : s.plats[ai.target];
    const feet = here ? here.y : p.y;
    if (!target || target.gone || target.y <= feet - (here ? -.5 : 3) || target.y > feet + 2.9) {
      let best = 1e9;
      target = null;
      for (const pl of s.plats) {
        if (pl.gone || pl.y <= feet + .5 || pl.y > feet + 2.9) continue;
        const score = Math.abs(platX(pl, s.t) - p.x) + Math.abs(pl.z - p.z) + s.random() * 5;
        if (score < best) { best = score; target = pl; }
      }
      ai.target = target?.id ?? null;
    }
    // Aim for the nearest safe spot on the target, or the crown once on top.
    let tx = 0, tz = 0;
    if (target) {
      const cx = platX(target, s.t);
      tx = clamp(p.x, cx - target.w * .3, cx + target.w * .3);
      tz = clamp(p.z, target.z - target.d * .25, target.z + target.d * .25);
    } else if (!here) {
      const under = floorUnder(s, p.x, p.y, p.z);
      if (!under) { let best = 1e9; for (const pl of s.plats) { const d = Math.hypot(platX(pl, s.t) - p.x, pl.y - p.y); if (!pl.gone && pl.y <= p.y + 2 && d < best) { best = d; tx = platX(pl, s.t); tz = pl.z; } } }
      else { tx = p.x; tz = p.z; }
    }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    i.x = d > .25 ? dx / d * .85 : 0;
    i.y = d > .25 ? dz / d * .85 : 0;

    if (here) {
      if (target && ai.think <= 0) {
        const edge = !onTop(here, p.x + i.x * .9, p.z + i.y * .9, s.t, 0);
        if (d < 3.6 || edge) { i.jump = true; ai.think = .18 + s.random() * .12; }
      }
      // Hop the sweeper bar.
      if (here.sweep) {
        const a = here.sweep.phase + (s.t + .22) * here.sweep.speed, ux = Math.cos(a), uz = Math.sin(a);
        if (Math.abs((p.z - here.z) * ux - (p.x - here.x) * uz) < 1 && s.random() < .6) i.jump = true;
      }
    } else if (p.vy < 1 && p.airJumps > 0 && ai.think <= 0 && (target ? p.y < target.y + .4 : !floorUnder(s, p.x, p.y, p.z))) {
      i.jump = true;
      ai.think = .2;
    }

    for (const q of s.players) {
      if (!near(p, q, 5.5, 1.4)) continue;
      const qx = q.x - p.x, qz = q.z - p.z, qd = Math.hypot(qx, qz) || 1;
      if (qd < CFG.shoveRange * .85 && p.shoveCd <= 0 && s.random() < dt * 5 * ai.aggro) i.shove = true;
      else if (p.dashCd <= 0 && here && here.w > 6 && s.random() < dt * 1.2 * ai.aggro) { i.x = qx / qd; i.y = qz / qd; i.dash = true; p.fx = i.x; p.fz = i.y; }
    }
    // A moment of hesitation before each round's sprint, so bots do not move as one.
    if (s.t < ai.bored && s.t < 1.5) i.x = i.y = 0;
  }

  function finishRound(s, winner) {
    s.phase = 'roundEnd';
    s.timer = CFG.roundEnd;
    s.winner = winner.id;
    winner.wins++;
    const ranked = s.players.slice().sort((a, b) => Number(b === winner) - Number(a === winner) || Number(b.alive) - Number(a.alive)
      || (a.alive ? b.y - a.y : b.deathT - a.deathT));
    const award = [5, 3, 2];
    ranked.forEach((p, i) => {
      p.roundPts = (award[i] || 0) + p.kos * 2;
      p.points += p.roundPts;
    });
    s.results = ranked.map(p => p.id);
    s.events.push({t: 'roundEnd', winner: winner.id, round: s.round, summit: winner.alive && winner.y >= CFG.tiers * CFG.rise - .1});
  }

  function tick(s, dt) {
    s.clock += dt;
    if (s.phase === 'countdown') {
      if ((s.timer -= dt) <= 0) { s.phase = 'play'; s.events.push({t: 'go'}); }
      return;
    }
    if (s.phase === 'roundEnd') {
      if ((s.timer -= dt) <= 0) {
        if (s.round >= s.rounds) {
          s.phase = 'over';
          s.champion = standings(s)[0].id;
          s.events.push({t: 'over'});
        } else { s.phase = 'results'; s.timer = CFG.results; s.events.push({t: 'results'}); }
      }
      return;
    }
    if (s.phase === 'results') {
      if ((s.timer -= dt) <= 0) startRound(s);
      return;
    }
    if (s.phase !== 'play') return;
    s.t += dt;
    if (s.t > CFG.lavaDelay) {
      let lowest = 1e9;
      for (const p of s.players) if (p.alive) lowest = Math.min(lowest, p.y);
      // Steady build-up, with a surge when everyone has left the lava far behind.
      s.lavaV = Math.min(3, 1.15 + (s.t - CFG.lavaDelay) * .034) * s.heat * (lowest - s.lava > 14 ? 2.4 : 1);
      s.lava += s.lavaV * dt;
    }
    hazards(s, dt);
    for (const p of s.players) {
      if (p.auto) think(s, p, dt);
      if (p.alive) move(s, p, dt); else haunt(s, p, dt);
    }
    bump(s);
    const top = CFG.tiers * CFG.rise;
    let crowned = null;
    for (const p of s.players) {
      if (!p.alive) continue;
      p.best = Math.max(p.best, p.y);
      if (p.y < s.lava) {
        if (p.burned) die(s, p);
        else { // one hot-foot rescue a round
          p.burned = true; p.vy = CFG.bounceV * 1.15; p.ground = -1; p.airJumps = 1; p.airDash = 1; p.stun = 0;
          s.events.push({t: 'burn', id: p.id});
        }
      } else if (p.y >= top - .05 && p.ground >= 0 && Math.hypot(p.x, p.z) < 1.6) crowned = p;
    }
    if (crowned) return finishRound(s, crowned);
    const alive = s.players.filter(p => p.alive);
    if (alive.length <= 1) finishRound(s, alive[0] ?? s.players.reduce((a, b) => b.deathT > a.deathT ? b : a));
  }

  // Fixed steps, so the game feels the same on every screen. Returns what happened.
  function step(s, dt) {
    s.acc += Math.min(dt, .1);
    while (s.acc >= DT - 1e-9) { s.acc -= DT; tick(s, DT); }
    return s.events.splice(0);
  }

  function standings(s) {
    return s.players.slice().sort((a, b) => b.points - a.points || b.wins - a.wins || b.kosTotal - a.kosTotal || a.idx - b.idx);
  }

  const api = {CFG, DT, platX, mulberry, course, create, step, setInput, setAuto, standings, floorUnder};
  if (typeof module !== 'undefined') module.exports = api; else window.bobby = api;
})();
