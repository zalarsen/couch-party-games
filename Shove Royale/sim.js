'use strict';
// Shove Royale rules and physics, no drawing, so node can test them. 8-64 round blobs share one floating
// disc. Shove and dash knock rivals off, the outer rings of tiles crumble on a timer, and the last blob
// standing wins the round. Fallen players become ghosts who can drop meteors near the leaders.
// Units are metres and seconds; the world is centred on (0,0), y points down the screen.
(() => {
  const DT = 1 / 60, BR = .55, MAXV = 5.8, DASHV = 15, DASHT = .26, SHOVE_RANGE = 2.35, SHOVE_COS = .5;
  const CFG = {
    minPlayers: 8, maxPlayers: 64, rounds: 3, countdown: 3.2, firstShrink: 22, gap: 14, warn: 2.4, scatter: .9, rings: 6, sectors: 16,
    sdDelay: 7, sdTime: 30, roundEnd: 3.4, results: 10, shoveCd: .9, dashCd: 3, meteorCd: 6, meteorWarn: 1.2, meteorMax: 2, meteorGap: 2.2, meteorR: 3.6,
    fallTime: 1.4, edgeGrace: .12, hitWindow: 5,
  };
  const NAMES = 'BLOB-A BLOB-B BLOB-C BLOB-D BLOB-E BLOB-F BLOB-G BLOB-H'.split(' ');
  const STRATS = ['brawler', 'edger', 'survivor', 'dasher'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function mulberry(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const arenaRadius = n => 3.6 + 1.9 * Math.sqrt(n);
  // winner 5, top 10% 3, top 25% 1, plus 1 per kill
  function placePoints(place, n) {
    if (place === 1) return 5;
    if (place <= Math.max(1, Math.ceil(n * .1))) return 3;
    return place <= Math.ceil(n * .25) ? 1 : 0;
  }

  function create(seats, opts = {}) {
    const random = opts.random || mulberry(opts.seed ?? 1);
    const list = seats.slice(0, CFG.maxPlayers).map(x => ({...x}));
    for (let i = 0; list.length < CFG.minPlayers; i++) list.push({id: 'bot' + i, name: NAMES[i % NAMES.length], cpu: true, color: `hsl(${i * 47 + 20} 80% 62%)`});
    const n = list.length, R = arenaRadius(n), rc = Math.max(2.4, R * .26), K = CFG.rings, N = CFG.sectors;
    const s = {
      random, cfg: CFG, n, pace: clamp(2 - n / 32, 1, 1.75), R, rc, K, N, w: (R - rc) / K, BR, rounds: opts.rounds || CFG.rounds, round: 0, phase: 'countdown', timer: CFG.countdown,
      t: 0, clock: 0, acc: 0, stage: 0, sd: false, sdStart: 0, coreR: rc, doomR: R, tileState: new Uint8Array(K * N), tileDrop: new Float32Array(K * N),
      players: [], byId: new Map(), order: [], meteors: [], lastMeteor: -9, results: [], champion: null, over: false, bumpBudget: 0,
      times: [], fastStats: {},
    };
    list.forEach((x, i) => {
      const p = {
        id: x.id, idx: i, name: x.name || 'P' + (i + 1), color: x.color || '#fff', cpu: Boolean(x.cpu), auto: Boolean(x.cpu),
        x: 0, y: 0, vx: 0, vy: 0, kx: 0, ky: 0, fx: 1, fy: 0, alive: true, falling: false, fall: 0, off: 0, wobble: 0, stun: 0, shoveCd: 0, dashCd: 0, dashT: 0, dashHit: [],
        lastHitBy: -1, lastHitT: -99, lastMeteorT: -99, meteorCd: 0, ghostNext: 0, kills: 0, killsTotal: 0, wins: 0, points: 0, roundPts: 0, place: 0, bestPlace: 99, placeSum: 0,
        in: {x: 0, y: 0, shove: false, dash: false}, pin: {shove: false, dash: false}, deathT: 0, dx: 0, dy: 0, flash: 0,
        ai: {strat: STRATS[i % STRATS.length], skill: .55 + random() * .45, react: .14 + random() * .16, rim: .42 + random() * .25, aggro: .3 + random() * .4, next: 0},
      };
      s.players.push(p); s.byId.set(p.id, p);
    });
    newRound(s);
    return s;
  }

  function newRound(s) {
    s.round++; s.phase = 'countdown'; s.timer = CFG.countdown; s.t = 0; s.stage = 0; s.sd = false; s.coreR = s.rc; s.doomR = s.R;
    s.tileState.fill(0); s.tileDrop.fill(0); s.order = []; s.meteors = []; s.lastMeteor = -9; s.winner = null;
    const idx = s.players.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(s.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    idx.forEach((pi, i) => {
      const p = s.players[pi], a = i * 2.39996 + s.random() * .2, r = Math.sqrt((i + .5) / s.n) * s.R * .56;
      Object.assign(p, {x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0, kx: 0, ky: 0, alive: true, falling: false, fall: 0, off: 0, wobble: 0, stun: 0, shoveCd: 0, dashCd: 0, dashT: 0,
        lastHitBy: -1, lastHitT: -99, lastMeteorT: -99, kills: 0, place: 0, roundPts: 0, meteorCd: 0, flash: 0});
      p.dashHit.length = 0; p.fx = -Math.cos(a); p.fy = -Math.sin(a); p.in.shove = p.in.dash = false; p.pin.shove = p.pin.dash = false;
      p.ghostNext = s.clock + 4 + s.random() * 8; p.ai.next = 0;
    });
  }

  function setInput(s, id, input) {
    const p = s.byId.get(id);
    if (!p) return;
    const i = p.in;
    i.x = clamp(Number(input.x) || 0, -1, 1); i.y = clamp(Number(input.y) || 0, -1, 1); i.shove = Boolean(input.shove); i.dash = Boolean(input.dash);
  }
  function setAuto(s, id, value) {
    const p = s.byId.get(id);
    if (!p || p.cpu) return;
    p.auto = Boolean(value);
    if (!p.auto) { p.in.x = p.in.y = 0; p.in.shove = p.in.dash = false; }
  }

  // ---------- floor ----------
  function tileAt(s, x, y) {
    const r = Math.hypot(x, y);
    if (r >= s.R) return -1;
    if (r < s.rc) return -2;
    const k = Math.min(s.K - 1, Math.floor((r - s.rc) / s.w)), j = Math.floor((Math.atan2(y, x) + Math.PI) / (2 * Math.PI) * s.N) % s.N;
    return k * s.N + j;
  }
  function solid(s, x, y) {
    const t = tileAt(s, x, y);
    if (t === -1) return false;
    if (t === -2) return Math.hypot(x, y) < s.coreR;
    return s.tileState[t] !== 2;
  }

  function schedule(s, ev, spawn) {
    if (spawn) {
      const at = (CFG.firstShrink + s.stage * CFG.gap) * s.pace;
      if (s.stage < s.K && s.t >= at) {
        const k = s.K - 1 - s.stage;
        for (let j = 0; j < s.N; j++) { const i = k * s.N + j; s.tileState[i] = 1; s.tileDrop[i] = s.t + CFG.warn + s.random() * CFG.scatter; }
        s.doomR = s.rc + k * s.w; s.stage++;
        ev.push({t: 'warn', ring: k, stage: s.stage});
      }
      const sdAt = (CFG.firstShrink + (s.K - 1) * CFG.gap) * s.pace + CFG.warn + CFG.scatter + CFG.sdDelay;
      s.sdStart = sdAt;
      if (!s.sd && s.t >= sdAt) { s.sd = true; ev.push({t: 'sd'}); }
      if (s.sd) { s.coreR = Math.max(0, s.rc * (1 - (s.t - sdAt) / CFG.sdTime)); s.doomR = s.coreR; }
    }
    for (let i = 0; i < s.tileState.length; i++) {
      if (s.tileState[i] === 1 && s.t >= s.tileDrop[i]) { s.tileState[i] = 2; ev.push({t: 'drop', tile: i}); }
    }
  }
  // seconds until the next crumble starts (Infinity once only the sudden-death core is left)
  function nextShrink(s) {
    if (s.stage < s.K) return Math.max(0, (CFG.firstShrink + s.stage * CFG.gap) * s.pace - s.t);
    return s.sd ? Infinity : Math.max(0, s.sdStart - s.t);
  }

  // ---------- bots ----------
  function aliveOthers(s, p) { return s.players.filter(q => q !== p && q.alive); }
  function aim(p, tx, ty, slow) {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1, f = slow ? clamp(d / slow, .25, 1) : 1;
    p.in.x = dx / d * f; p.in.y = dy / d * f;
  }
  function ai(s, p) {
    const a = p.ai, inp = p.in;
    inp.shove = inp.dash = false;
    if (s.clock < a.next) return;
    a.next = s.clock + a.react * (.8 + .4 * s.random());
    const r = Math.hypot(p.x, p.y), doom = s.doomR, jitter = (1 - a.skill) * .5;
    if (r > doom - 1.1 - (1 - a.skill) * 1.6) { aim(p, -p.x * .3 + p.y * .15 * (s.random() - .5), -p.y * .3, 0); return; }
    let target = null, best = 1e9, near = 99;
    for (const q of s.players) {
      if (q === p || !q.alive) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      let score = d;
      if (d < near) near = d;
      if (a.strat === 'edger') score = d * .5 + Math.max(0, doom - Math.hypot(q.x, q.y)) * 1.3;
      if (score < best) { best = score; target = q; }
    }
    if (!target) { aim(p, 0, 0, 2); return; }
    // careful bots keep off the rim while rivals are close, so fights happen inland
    if (r > doom * a.rim && near < 7 && s.random() < a.skill) { aim(p, -p.x, -p.y); if (near < SHOVE_RANGE - .3 && p.shoveCd <= 0 && s.phase === 'play' && s.random() < .5) { aim(p, target.x, target.y); inp.shove = true; } return; }
    const dx = target.x - p.x, dy = target.y - p.y, d = Math.hypot(dx, dy) || 1, ready = p.shoveCd <= 0 && s.phase === 'play';
    const err = (s.random() - .5) * jitter, c = Math.cos(err), sn = Math.sin(err);
    if (d > SHOVE_RANGE + 1 && s.random() > a.aggro * clamp(s.n / 28, .5, 1) && a.strat !== 'survivor') { inp.x *= .3; inp.y *= .3; if (r > doom * .7) aim(p, 0, 0, 3); return; } // loiter
    if (a.strat === 'survivor') {
      const safe = doom * .5;
      if (d < SHOVE_RANGE + .6) {
        aim(p, target.x, target.y); if (ready && d < SHOVE_RANGE) inp.shove = true;
      } else if (d < 4.5 && r < safe * 1.6) { aim(p, p.x - dx, p.y - dy); }
      else if (r > safe) aim(p, p.x * .2, p.y * .2, 2);
      else { inp.x *= .4; inp.y *= .4; }
      return;
    }
    if (a.strat === 'edger') {
      const rt = Math.hypot(target.x, target.y) || 1, ux = target.x / rt, uy = target.y / rt;
      const behind = Math.hypot(p.x - (target.x - ux * 1.7), p.y - (target.y - uy * 1.7));
      if (d < SHOVE_RANGE - .2 && (dx * ux + dy * uy) / d > .1) { aim(p, target.x, target.y); if (ready) inp.shove = true; }
      else if (d > 4) aim(p, target.x, target.y);
      else aim(p, target.x - ux * 1.7, target.y - uy * 1.7, behind < 1 ? 1 : 0);
      return;
    }
    // brawler and dasher both charge the nearest rival
    aim(p, p.x + (dx * c - dy * sn), p.y + (dx * sn + dy * c));
    if (d < SHOVE_RANGE - .15 && ready) inp.shove = true;
    else if (p.dashCd <= 0 && s.phase === 'play' && d > 2.6 && d < (a.strat === 'dasher' ? 7.5 : 5) && s.random() < (a.strat === 'dasher' ? .55 : .25)) inp.dash = true;
  }
  function ghostAI(s, p) {
    p.in.shove = false;
    if (s.clock >= p.ghostNext) { p.in.shove = true; p.ghostNext = s.clock + 12 + s.random() * 20; }
  }

  // ---------- actions ----------
  function hit(s, from, q, dx, dy, power, ev) {
    q.kx += dx * power; q.ky += dy * power;
    q.wobble = Math.min(1, q.wobble + .65); q.stun = .28; q.flash = .25;
    if (from) { q.lastHitBy = from.idx; q.lastHitT = s.t; }
    ev.push({t: 'hit', id: q.id, by: from ? from.id : null, power});
  }
  function doShove(s, p, ev) {
    p.shoveCd = CFG.shoveCd; p.kx += p.fx * 2.4; p.ky += p.fy * 2.4;
    let hits = 0;
    for (const q of s.players) {
      if (q === p || !q.alive) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (d > SHOVE_RANGE || d < .01 || (dx * p.fx + dy * p.fy) / d < SHOVE_COS) continue;
      hit(s, p, q, dx / d, dy / d, 6.8 * (1 + 1.4 * q.wobble) * (1 - .3 * d / SHOVE_RANGE), ev); hits++;
    }
    ev.push({t: 'shove', id: p.id, x: p.x, y: p.y, fx: p.fx, fy: p.fy, hits});
  }
  function doDash(s, p, ev) {
    p.dashCd = CFG.dashCd; p.dashT = DASHT; p.dx = p.fx; p.dy = p.fy; p.dashHit.length = 0;
    ev.push({t: 'dash', id: p.id, x: p.x, y: p.y, fx: p.fx, fy: p.fy});
  }
  function aliveCount(s) { let c = 0; for (const p of s.players) if (p.alive) c++; return c; }
  function tryMeteor(s, p, ev) {
    if (s.phase !== 'play' || p.meteorCd > 0 || s.meteors.length >= CFG.meteorMax || s.clock - s.lastMeteor < CFG.meteorGap) return false;
    const alive = s.players.filter(q => q.alive);
    if (alive.length < 2) return false;
    alive.sort((a, b) => (b.points + b.kills * .5) - (a.points + a.kills * .5) || a.idx - b.idx);
    const lead = alive[Math.floor(s.random() * Math.min(3, alive.length))], a = s.random() * 6.283, r = Math.sqrt(s.random()) * 1.8;
    const m = {x: lead.x + Math.cos(a) * r, y: lead.y + Math.sin(a) * r, t: CFG.meteorWarn, by: p.id, r: CFG.meteorR};
    s.meteors.push(m); s.lastMeteor = s.clock; p.meteorCd = CFG.meteorCd;
    ev.push({t: 'meteorWarn', by: p.id, x: m.x, y: m.y, target: lead.id});
    return true;
  }

  // ---------- physics ----------
  function eliminate(s, p, ev) {
    p.alive = false; p.falling = true; p.fall = 0; p.deathT = s.t; p.meteorCd = 1.8; p.ghostNext = s.clock + 3 + s.random() * 5; p.in.shove = false; p.pin.shove = true;
    s.order.push(p.idx);
    const by = p.lastHitBy >= 0 && s.t - p.lastHitT < CFG.hitWindow ? s.players[p.lastHitBy] : null, meteor = !by && s.t - p.lastMeteorT < 3;
    if (by && by !== p) { by.kills++; by.killsTotal++; }
    const V = p.name, B = by ? by.name : '', pick = a => a[Math.floor(s.random() * a.length)];
    const line = by ? pick([`${B} yeeted ${V}`, `${B} sent ${V} to the void`, `${V} got launched by ${B}`, `${B} gave ${V} a one-way ticket`, `${V} was bonked off by ${B}`, `${B} shoved ${V} into orbit`])
      : meteor ? pick([`${V} got meteor'd`, `${V} met a space rock`, `${V} was flattened from above`])
      : pick([`${V} took a leap of faith`, `${V} forgot floors end`, `${V} fell for the crumble`, `${V} misjudged the edge`, `${V} went for a swim in nothing`, `${V} tripped over air`]);
    ev.push({t: 'fall', id: p.id, by: by ? by.id : null, meteor, line, left: aliveCount(s)});
  }

  function physics(s, ev) {
    const list = s.players, live = [];
    for (const p of list) {
      if (p.falling) { // already gone: coast and shrink
        p.fall += DT; p.x += (p.vx + p.kx) * DT; p.y += (p.vy + p.ky) * DT; p.kx *= 1 - 2 * DT; p.ky *= 1 - 2 * DT;
        if (p.fall > CFG.fallTime) p.falling = false;
        continue;
      }
      if (!p.alive) continue;
      p.shoveCd -= DT; p.dashCd -= DT; p.stun -= DT; p.wobble = Math.max(0, p.wobble - .45 * DT); p.flash -= DT;
      const i = p.in, len = Math.hypot(i.x, i.y), mx = len > .12 ? i.x / Math.max(1, len) : 0, my = len > .12 ? i.y / Math.max(1, len) : 0;
      if (len > .25) { p.fx = i.x / len; p.fy = i.y / len; }
      if (s.phase === 'play' || s.phase === 'countdown') {
        if (p.dashT > 0) { p.dashT -= DT; p.vx = p.dx * DASHV; p.vy = p.dy * DASHV; }
        else {
          const ctl = (p.stun > 0 ? .15 : 1) * (1 - .35 * p.wobble) * Math.min(1, 9 * DT);
          p.vx += (mx * MAXV - p.vx) * ctl; p.vy += (my * MAXV - p.vy) * ctl;
        }
      }
      const k = Math.max(0, 1 - 3.4 * DT);
      p.kx *= k; p.ky *= k;
      p.x += (p.vx + p.kx) * DT; p.y += (p.vy + p.ky) * DT;
      live.push(p);
    }
    // blob versus blob
    const min = 2 * BR, min2 = min * min;
    for (let a = 0; a < live.length; a++) {
      const A = live[a];
      for (let b = a + 1; b < live.length; b++) {
        const B = live[b], dx = B.x - A.x, dy = B.y - A.y, d2 = dx * dx + dy * dy;
        if (d2 >= min2) continue;
        const d = Math.sqrt(d2) || .001, nx = dx / d, ny = dy / d, over = (min - d) * .5;
        A.x -= nx * over; A.y -= ny * over; B.x += nx * over; B.y += ny * over;
        const vn = ((A.vx + A.kx) - (B.vx + B.kx)) * nx + ((A.vy + A.ky) - (B.vy + B.ky)) * ny;
        if (vn > 0) {
          const j = .775 * vn;
          A.kx -= nx * j * (1 + .5 * A.wobble); A.ky -= ny * j * (1 + .5 * A.wobble); B.kx += nx * j * (1 + .5 * B.wobble); B.ky += ny * j * (1 + .5 * B.wobble);
          if (vn > 4.5 && s.bumpBudget-- > 0) ev.push({t: 'bump', x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, v: vn});
        }
        if (A.dashT > 0 && !A.dashHit.includes(B.idx)) { A.dashHit.push(B.idx); hit(s, A, B, nx, ny, 9 * (1 + 1.4 * B.wobble), ev); A.kx -= nx * 3; A.ky -= ny * 3; A.dashT = Math.min(A.dashT, .08); }
        if (B.dashT > 0 && !B.dashHit.includes(A.idx)) { B.dashHit.push(A.idx); hit(s, B, A, -nx, -ny, 9 * (1 + 1.4 * A.wobble), ev); B.kx += nx * 3; B.ky += ny * 3; B.dashT = Math.min(B.dashT, .08); }
      }
    }
    // the floor
    for (const p of live) {
      if (solid(s, p.x, p.y)) p.off = 0;
      else if ((p.off += DT) > CFG.edgeGrace) eliminate(s, p, ev);
    }
  }

  function impact(s, m, ev) {
    ev.push({t: 'meteor', x: m.x, y: m.y, by: m.by});
    for (const q of s.players) {
      if (!q.alive) continue;
      let dx = q.x - m.x, dy = q.y - m.y, d = Math.hypot(dx, dy);
      if (d > m.r) continue;
      if (d < .05) { dx = 1; dy = 0; d = 1; }
      q.lastMeteorT = s.t;
      hit(s, null, q, dx / d, dy / d, 10 * (1.15 - .6 * d / m.r) * (1 + 1.2 * q.wobble), ev);
      q.stun = .4;
    }
  }

  function endRound(s, ev) {
    const n = s.n, m = s.order.length, survivor = s.players.find(p => p.alive);
    s.players.forEach(p => { p.place = 0; });
    s.order.forEach((pi, k) => { s.players[pi].place = n - k; });
    if (survivor) survivor.place = 1;
    const w = s.players.find(p => p.place === 1);
    s.winner = w.id; w.wins++;
    for (const p of s.players) {
      p.roundPts = placePoints(p.place, n) + p.kills; p.points += p.roundPts;
      p.bestPlace = Math.min(p.bestPlace, p.place); p.placeSum += p.place;
    }
    s.results = s.players.slice().sort((a, b) => a.place - b.place).map(p => ({id: p.id, name: p.name, color: p.color, place: p.place, kills: p.kills, pts: p.roundPts, total: p.points}));
    s.phase = 'roundEnd'; s.timer = CFG.roundEnd; s.times.push(Math.round(s.t * 10) / 10);
    ev.push({t: 'roundEnd', winner: w.id, round: s.round, secs: s.t, m});
  }

  function tick(s, ev) {
    s.clock += DT; s.bumpBudget = 5;
    const ph = s.phase;
    if (ph === 'results') {
      s.timer -= DT;
      if (s.timer <= 0) {
        if (s.round >= s.rounds) { s.phase = 'over'; s.over = true; s.champion = standings(s)[0].id; ev.push({t: 'over', champion: s.champion}); }
        else { newRound(s); ev.push({t: 'round', round: s.round}); }
      }
      return;
    }
    if (ph === 'over') return;
    if (ph === 'countdown') {
      s.timer -= DT;
      if (s.timer <= 0) { s.phase = 'play'; s.t = 0; ev.push({t: 'go'}); }
    } else s.t += ph === 'play' ? DT : 0;
    // controls
    for (const p of s.players) {
      if (p.alive) {
        if (p.auto) ai(s, p);
        const i = p.in;
        if (s.phase === 'play') {
          if (i.shove && !p.pin.shove && p.shoveCd <= 0) doShove(s, p, ev);
          if (i.dash && !p.pin.dash && p.dashCd <= 0 && p.dashT <= 0) doDash(s, p, ev);
        }
        p.pin.shove = i.shove; p.pin.dash = i.dash;
      } else {
        p.meteorCd -= DT;
        if (p.auto) ghostAI(s, p);
        if (p.in.shove && !p.pin.shove) tryMeteor(s, p, ev);
        p.pin.shove = p.in.shove;
      }
    }
    if (s.phase === 'play' || s.phase === 'roundEnd') schedule(s, ev, s.phase === 'play');
    physics(s, ev);
    for (let i = s.meteors.length - 1; i >= 0; i--) {
      const m = s.meteors[i];
      if ((m.t -= DT) <= 0) { s.meteors.splice(i, 1); impact(s, m, ev); }
    }
    if (s.phase === 'play' && aliveCount(s) <= 1) endRound(s, ev);
    else if (s.phase === 'roundEnd') {
      if ((s.timer -= DT) <= 0) { s.phase = 'results'; s.timer = CFG.results; s.meteors = []; ev.push({t: 'results', round: s.round}); }
    }
  }

  function step(s, dt) {
    const ev = [];
    s.acc += Math.min(dt, .25);
    while (s.acc >= DT - 1e-9) { s.acc -= DT; tick(s, ev); }
    return ev;
  }
  function skip(s) { if (s.phase === 'results') s.timer = 0; }

  function standings(s) {
    return s.players.slice().sort((a, b) => b.points - a.points || b.wins - a.wins || b.killsTotal - a.killsTotal || a.placeSum - b.placeSum || a.idx - b.idx);
  }
  function view(s) {
    const alive = aliveCount(s);
    return {phase: s.phase, round: s.round, rounds: s.rounds, total: s.n, alive, ghosts: s.n - alive, nextShrink: nextShrink(s), sd: s.sd, stage: s.stage, warning: s.doomR < s.R && s.tileState.includes(1),
      standings: standings(s).map((p, i) => ({id: p.id, name: p.name, color: p.color, rank: i + 1, points: p.points, roundPts: p.roundPts, place: p.place, kills: p.kills, killsTotal: p.killsTotal, wins: p.wins, cpu: p.cpu, alive: p.alive})),
      results: s.results, winner: s.winner, champion: s.champion, over: s.over, timer: s.timer};
  }

  const api = {CFG, DT, BR, arenaRadius, placePoints, mulberry, create, step, setInput, setAuto, view, skip, solid, tileAt, nextShrink, standings, aliveCount};
  if (typeof module !== 'undefined') module.exports = api; else window.shove = api;
})();
