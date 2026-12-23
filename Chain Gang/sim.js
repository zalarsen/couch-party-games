'use strict';
// Chain Gang rules and physics, no drawing, so node can test them. Every player is tied to a partner by a
// stretchy rope. All pairs run the SAME course side by side (they never collide), the slowest pairs are
// eliminated after each stage, and eliminated or finished players "bonk" the pairs still racing.
// Units are metres and seconds, y is up, a body's x is its centre and y is its feet.
(() => {
  const DT = 1 / 60, G = 24, RUN = 6.5, JUMP = 9.6, PW = .8, PH = 1.6, CHAIN = 4.2, SPRING = 260, PAD = 17;
  const CFG = {
    countdown: 3.2, results: 5, stageTime: 85, grace: 12, keepRatio: .6, finalMax: 3, smallStages: 3,
    bonkCooldown: 9, bonkGap: 1.4, immunity: 5, stun: 1.1, respawn: 1.3, maxLevel: 4,
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function mulberry(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const moverX = (m, t) => m.x0 + m.ax * Math.sin(t * 2 * Math.PI / m.per + m.ph);

  // ---------- the course ----------
  // Made from set pieces that all fit a 4.2 m rope: gaps, spikes, steps, two-plate gates, moving platforms,
  // crumbling stones, bounce pads and swinging saws. Harder levels have wider gaps and more hazards.
  function makeCourse(seed, level) {
    const rand = mulberry(seed * 7919 + level * 104729 + 17), R = (a, b) => a + rand() * (b - a);
    const c = {solids: [], hazards: [], pads: [], movers: [], crumbles: [], gates: [], checkpoints: [], level, finishX: 0, killY: 0};
    let x = 0, y = 0, minY = 0;
    const ground = w => { c.solids.push({x, y: y - 8, w, h: 8}); x += w; };
    ground(14);
    const pieces = ['gap', 'spikes', 'stairs', 'gate', 'mover', 'crumble', 'pad', 'saw'];
    let last = '';
    for (let i = 0; i < 11 + level * 2; i++) {
      if (y >= 4) { y -= 4.4; ground(5); } // a runway after every drop
      let kind;
      do kind = pieces[Math.floor(rand() * pieces.length)];
      while (kind === last || (level === 0 && ['mover', 'crumble', 'saw'].includes(kind) && rand() < .6));
      last = kind;
      if (kind === 'gap') x += R(2.6, 3.4 + level * .3);
      else if (kind === 'spikes') {
        const len = R(9, 12), x0 = x;
        ground(len);
        c.hazards.push({kind: 'spike', x: x0 + len * R(.35, .5), y, w: R(1.4, 2.2), h: .8});
      } else if (kind === 'stairs') {
        for (let k = 0, n = 2 + (rand() < .5 ? 1 : 0); k < n; k++) { y += 1.4; ground(R(3, 4)); }
      } else if (kind === 'gate') {
        const x0 = x;
        ground(6.5);
        c.gates.push({x, y, w: .7, h: 5, plates: [{x: x0 + 1, y, w: 1.5}, {x: x0 + 4.6, y, w: 1.5}]});
        ground(.7);
      } else if (kind === 'mover') {
        const w = R(9, 11);
        c.movers.push({x0: x + w / 2, ax: w / 2 - 2.5, y: y - .6, w: 3, h: .6, per: R(4.2, 5.2), ph: 0});
        x += w;
      } else if (kind === 'crumble') {
        for (let k = 0, n = 3 + (rand() < .5 ? 1 : 0); k < n; k++) { x += 1.3; c.crumbles.push({x, y: y - .5, w: 2.2, h: .5}); x += 2.2; }
        x += 1.6;
      } else if (kind === 'pad') {
        ground(5);
        c.pads.push({x: x - 3, y, w: 1.6});
        x += 1.4; y += 4.4;
      } else if (kind === 'saw') {
        ground(11);
        c.hazards.push({kind: 'saw', x0: x - 5.5, ax: 3.2, y: y + .15, w: 1.3, h: 1.3, per: R(2.6, 3.4), ph: R(0, 6)});
      }
      minY = Math.min(minY, y);
      if (i % 4 === 3) c.checkpoints.push({x: x + 2, y});
      ground(R(5, 8));
    }
    ground(12);
    c.finishX = x - 6;
    c.length = x;
    c.killY = minY - 10;
    return c;
  }

  // ---------- state ----------
  function create(seats, options = {}) {
    const random = options.random || Math.random;
    const s = {
      random, seed: Math.floor(random() * 1e6), t: 0, phase: 'countdown', clock: 0, stage: 0, stageIndex: -1, over: false, winners: [], events: [], log: [],
      players: [], pairs: [], course: null, finishCount: 0, graceLeft: null, bonkAt: -99, eliminated: [], options, tick: 0, stageTimeLeft: CFG.stageTime,
    };
    const humans = seats.slice();
    // Pairs go in join order. An odd one out gets a CPU partner, and there are always at least two pairs.
    const list = humans.map((seat, i) => ({id: seat.id, name: seat.name || 'P' + (i + 1), color: seat.color, cpu: Boolean(seat.cpu)}));
    if (list.length % 2) list.push({id: 'cpu' + list.length, name: 'CPU', color: '#c9ced6', cpu: true});
    while (list.length < 4) { list.push({id: 'cpu' + list.length, name: 'CPU', color: '#c9ced6', cpu: true}); }
    for (let i = 0; i < list.length; i += 2) {
      const pair = {id: s.pairs.length, players: [], out: false, finished: false, finishT: 0, rank: 0, points: 0, cp: {x: 1, y: 0}, gates: [], crumbles: [], elimStage: -1, bonkImmune: 0, hold: 0, progress: 0, totalT: 0};
      for (const seat of [list[i], list[i + 1]]) {
        const p = {...seat, pair: pair.id, x: 0, y: 0, vx: 0, vy: 0, grounded: false, coyote: 0, buf: 0, face: 1, in: {x: 0, jump: false, bonk: false}, prevJump: false, prevBonk: false,
          alive: true, respawn: 0, stun: 0, safe: {x: 1, y: 0}, ride: -1, fin: false, tension: 0, auto: false, skill: .88 + random() * .12, pace: .8 + random() * .2, bonkReady: 0, kills: 0, jumpCut: true, standing: -1, plate: -1};
        pair.players.push(p); s.players.push(p);
      }
      s.pairs.push(pair);
    }
    startStage(s);
    return s;
  }

  const active = s => s.pairs.filter(p => !p.out);
  const small = s => s.pairs.length <= 4;
  function isFinal(s) { return small(s) ? s.stageIndex >= CFG.smallStages - 1 : active(s).length <= CFG.finalMax; }

  function startStage(s) {
    s.stageIndex++;
    s.stage = s.stageIndex + 1;
    const level = Math.min(s.stageIndex, CFG.maxLevel);
    s.course = makeCourse(s.seed, s.stageIndex);
    s.course.level = level;
    s.phase = 'countdown';
    s.t = -CFG.countdown;
    s.finishCount = 0;
    s.graceLeft = null;
    s.stageTimeLeft = CFG.stageTime;
    s.final = isFinal(s);
    const act = active(s);
    s.keep = s.final || small(s) ? 0 : Math.max(CFG.finalMax, Math.ceil(act.length * CFG.keepRatio));
    for (const pc of act) {
      pc.finished = false; pc.finishT = 0; pc.rank = 0; pc.cp = {x: 1, y: 0}; pc.hold = 0; pc.bonkImmune = 0; pc.progress = 0;
      pc.gates = s.course.gates.map(() => ({open: false, hold: 0}));
      pc.crumbles = s.course.crumbles.map(() => ({stand: 0, fell: false, reset: 0}));
      pc.players.forEach((p, k) => {
        Object.assign(p, {x: 1 + k * 1.2, y: 0, vx: 0, vy: 0, grounded: false, alive: true, respawn: 0, stun: 0, fin: false, ride: -1, coyote: 0, buf: 0, safe: {x: 1 + k * 1.2, y: 0}, tension: 0, standing: -1, plate: -1, bonkReady: s.clock + 4});
      });
    }
    emit(s, {t: 'stage', n: s.stage, final: s.final, keep: s.keep, pairs: act.length}, s.final ? `FINAL STAGE. ${act.length} pairs, one winner.` : `Stage ${s.stage}: ${act.length} pairs, the slowest ${act.length - (s.keep || act.length)} get cut.`);
  }

  function emit(s, e, line) { if (line) { e.line = line; s.log.push(line); if (s.log.length > 40) s.log.shift(); } s.events.push(e); return e; }
  const pairOf = (s, p) => s.pairs[p.pair];
  const other = (pc, p) => pc.players[0] === p ? pc.players[1] : pc.players[0];

  // ---------- one fixed step ----------
  function solidsFor(s, pc, movers) {
    const c = s.course, list = c.solids.slice();
    for (const m of movers) list.push(m);
    c.crumbles.forEach((b, i) => { if (!pc.crumbles[i].fell) list.push({x: b.x, y: b.y, w: b.w, h: b.h, crumble: i}); });
    c.gates.forEach((g, i) => { if (!pc.gates[i].open) list.push({x: g.x, y: g.y, w: g.w, h: g.h}); });
    return list;
  }
  function sawBox(h, t) { return {x: h.x0 + h.ax * Math.sin(t * 2 * Math.PI / h.per + h.ph) - h.w / 2, y: h.y, w: h.w, h: h.h}; }
  const overlap = (px, py, b) => px + PW / 2 > b.x && px - PW / 2 < b.x + b.w && py + PH > b.y && py < b.y + b.h;

  function kill(s, pc, p, why) {
    if (!p.alive) return;
    p.alive = false; p.respawn = CFG.respawn; p.vx = p.vy = 0; p.kills++; p.in.x = 0;
    emit(s, {t: 'kill', id: p.id, pair: pc.id, why}, why === 'fall' ? `${p.name} takes the long way down.` : why === 'rope' ? `${p.name} dangles like a pendulum, then gets reeled in.` : `${p.name} meets the ${why}.`);
  }
  function respawn(s, pc, p) {
    const q = other(pc, p);
    if (q.alive && q.respawn <= 0) {
      const spot = q.grounded ? {x: q.x, y: q.y + .1} : q.safe;
      p.x = spot.x; p.y = spot.y + .2;
    } else { p.x = pc.cp.x; p.y = pc.cp.y + .2; }
    p.vx = p.vy = 0; p.alive = true; p.safe = {x: p.x, y: p.y};
    emit(s, {t: 'respawn', id: p.id, pair: pc.id});
  }

  function stepPlayer(s, pc, p, solids, movers, tt) {
    const c = s.course;
    if (p.respawn > 0) { p.respawn -= DT; if (p.respawn <= 0) respawn(s, pc, p); return; }
    if (!p.alive) return;
    const stunned = p.stun > 0; if (stunned) p.stun -= DT;
    const inx = stunned ? 0 : clamp(Math.abs(p.in.x) < .15 ? 0 : p.in.x, -1, 1), jumpDown = stunned ? false : p.in.jump;
    if (p.ride >= 0 && p.grounded && movers[p.ride]) p.x += movers[p.ride].dx;
    // run
    const target = inx * RUN;
    const acc = p.grounded ? (inx ? 46 : 25) : (inx ? 26 : 3);
    if (p.vx < target) p.vx = Math.min(target, p.vx + acc * (p.vx < 0 && inx > 0 ? 1.6 : 1) * DT);
    else if (p.vx > target) p.vx = Math.max(target, p.vx - acc * (p.vx > 0 && inx < 0 ? 1.6 : 1) * DT);
    if (inx) p.face = inx > 0 ? 1 : -1;
    // jump with a little forgiveness
    p.coyote = p.grounded ? .1 : p.coyote - DT;
    if (jumpDown && !p.prevJump) p.buf = .1; else p.buf -= DT;
    if (p.buf > 0 && p.coyote > 0) { p.vy = JUMP; p.buf = 0; p.coyote = 0; p.grounded = false; p.jumpCut = false; p.ride = -1; emit(s, {t: 'jump', id: p.id}); }
    if (!jumpDown && p.vy > 3.5 && !p.jumpCut) { p.vy *= .55; p.jumpCut = true; }
    p.prevJump = jumpDown;
    p.vy = Math.max(-30, p.vy - G * DT);
    // x then y, so walls stop you and floors catch you
    p.x += p.vx * DT;
    for (const b of solids) {
      if (!overlap(p.x, p.y, b)) continue;
      if (p.y + .25 >= b.y + b.h) continue; // standing on the top edge
      p.x = p.vx > 0 || (p.vx === 0 && p.x < b.x + b.w / 2) ? b.x - PW / 2 - .001 : b.x + b.w + PW / 2 + .001;
      p.vx = 0;
    }
    const y0 = p.y;
    p.y += p.vy * DT;
    p.grounded = false;
    let standing = -1;
    for (const b of solids) {
      if (!overlap(p.x, p.y, b)) continue;
      if (p.vy <= 0) {
        p.y = b.y + b.h; p.vy = 0; p.grounded = true;
        p.ride = b.mover !== undefined ? movers.indexOf(b) : -1;
        if (b.crumble !== undefined) standing = b.crumble;
      } else if (y0 + .3 >= b.y + b.h) p.y = b.y + b.h; // rose past the top edge: step up onto the ledge
      else { p.y = b.y - PH - .001; p.vy = 0; }
    }
    p.standing = standing;
    // hazards, pads and the long drop
    for (const h of c.hazards) {
      const box = h.kind === 'saw' ? sawBox(h, tt) : h;
      if (overlap(p.x, p.y, box)) { kill(s, pc, p, h.kind === 'saw' ? 'saw' : 'spikes'); return; }
    }
    if (p.y < c.killY) { kill(s, pc, p, 'fall'); return; }
    // The rope can catch a fall, but nobody dangles forever: after a moment they are reeled back in.
    const mate = other(pc, p);
    p.dangle = !p.grounded && mate.grounded && p.y < mate.y - 2.5 ? (p.dangle || 0) + DT : 0;
    if (p.dangle > 2) { p.dangle = 0; kill(s, pc, p, 'rope'); return; }
    if (p.vy <= 0) for (const pd of c.pads) if (p.x > pd.x && p.x < pd.x + pd.w && p.y <= pd.y + .15 && p.y >= pd.y - .4) { p.vy = PAD; p.grounded = false; p.jumpCut = true; p.coyote = 0; p.buf = 0; emit(s, {t: 'pad', id: p.id}); }
    p.plate = -1;
    if (p.grounded) {
      c.gates.forEach((g, i) => g.plates.forEach((pl, k) => { if (p.x > pl.x - .2 && p.x < pl.x + pl.w + .2 && Math.abs(p.y - pl.y) < .3) p.plate = i * 2 + k; }));
      const onStatic = c.solids.some(b => p.x > b.x && p.x < b.x + b.w && Math.abs(b.y + b.h - p.y) < .05);
      if (onStatic && !c.hazards.some(h => h.kind === 'spike' && Math.abs(p.x - (h.x + h.w / 2)) < h.w / 2 + 2)) p.safe = {x: p.x, y: p.y};
    }
  }

  function stepPair(s, pc, movers, tt) {
    const solids = solidsFor(s, pc, movers), [a, b] = pc.players;
    // the rope: a spring that only pulls, and the grounded partner is harder to drag
    if (a.alive && b.alive && a.respawn <= 0 && b.respawn <= 0) {
      const dx = b.x - a.x, dy = (b.y + .8) - (a.y + .8), d = Math.hypot(dx, dy);
      if (d > CHAIN) {
        const nx = dx / d, ny = dy / d, stretch = Math.min(d - CHAIN, 2.5), f = SPRING * stretch * DT;
        const wa = a.grounded ? .6 : 1, wb = b.grounded ? .6 : 1;
        a.vx += nx * f * wa; a.vy += ny * f * wa; b.vx -= nx * f * wb; b.vy -= ny * f * wb;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel > 0) { const k = rel * .25; a.vx += nx * k * wa; a.vy += ny * k * wa; b.vx -= nx * k * wb; b.vy -= ny * k * wb; }
        a.tension = b.tension = clamp(stretch / .8, 0, 1);
      } else a.tension = b.tension = clamp((d - CHAIN * .8) / (CHAIN * .2), 0, .4);
    } else a.tension = b.tension = 0;
    for (const p of pc.players) stepPlayer(s, pc, p, solids, movers, tt);
    // crumbling stones, two-plate gates, checkpoints
    pc.crumbles.forEach((cr, i) => {
      if (cr.fell) { cr.reset -= DT; if (cr.reset <= 0) { cr.fell = false; cr.stand = 0; } return; }
      if (pc.players.some(p => p.standing === i)) { cr.stand += DT; if (cr.stand > .65) { cr.fell = true; cr.reset = 3; emit(s, {t: 'crumble', pair: pc.id, i}); } }
      else cr.stand = Math.max(0, cr.stand - DT);
    });
    pc.gates.forEach((g, i) => {
      if (g.open) return;
      const both = pc.players.some(p => p.plate === i * 2) && pc.players.some(p => p.plate === i * 2 + 1);
      g.hold = both ? g.hold + DT : 0;
      if (g.hold > .3) { g.open = true; emit(s, {t: 'gate', pair: pc.id, i}, `${pc.players[0].name} and ${pc.players[1].name} open a gate. Teamwork!`); }
    });
    const mid = (a.x + b.x) / 2;
    pc.progress = mid;
    for (const cp of s.course.checkpoints) if (mid > cp.x && cp.x > pc.cp.x) { pc.cp = cp; emit(s, {t: 'checkpoint', pair: pc.id}); }
    a.fin = a.x >= s.course.finishX; b.fin = b.x >= s.course.finishX;
    if (a.fin && b.fin && !pc.finished) {
      pc.finished = true; pc.finishT = s.t; pc.rank = ++s.finishCount;
      emit(s, {t: 'finish', pair: pc.id, rank: pc.rank, time: s.t}, `${a.name} & ${b.name} finish #${pc.rank}!`);
      for (const p of pc.players) { p.vx = p.vy = 0; }
    }
  }

  // ---------- bonks: finished or knocked-out players drop an anvil on the leaders ----------
  function bonk(s, p) {
    const pc = pairOf(s, p);
    if (!(pc.out || pc.finished) || s.phase !== 'race' || s.clock < p.bonkReady || s.clock - s.bonkAt < CFG.bonkGap) return false;
    const racing = active(s).filter(q => !q.finished && q.bonkImmune <= 0 && q.players.every(x => x.alive));
    if (!racing.length) return false;
    const top = racing.reduce((x, y) => (y.progress > x.progress ? y : x));
    const victim = top.players[Math.floor(s.random() * 2)];
    victim.stun = CFG.stun; victim.vx = 0;
    top.bonkImmune = CFG.immunity;
    p.bonkReady = s.clock + CFG.bonkCooldown; s.bonkAt = s.clock;
    emit(s, {t: 'bonk', from: p.id, id: victim.id, pair: top.id}, `${p.name} drops an anvil on ${victim.name}. Ouch!`);
    return true;
  }

  function endStage(s) {
    const act = active(s), order = act.slice().sort((x, y) => (x.finished && y.finished ? x.finishT - y.finishT : x.finished ? -1 : y.finished ? 1 : y.progress - x.progress));
    order.forEach((pc, i) => { pc.lastRank = i + 1; pc.points += small(s) ? act.length - i : 0; pc.totalT += pc.finished ? pc.finishT : s.stageTimeLeft <= 0 ? CFG.stageTime : pc.finishT; });
    s.standings = order.map(pc => ({pair: pc.id, rank: pc.lastRank, finished: pc.finished, time: pc.finishT, progress: pc.progress, points: pc.points}));
    s.cut = [];
    if (s.final || small(s) && s.stageIndex >= CFG.smallStages - 1) {
      const win = small(s) ? order.slice().sort((x, y) => y.points - x.points || x.totalT - y.totalT)[0] : order[0];
      s.winners = win.players.map(p => p.id); s.winnerPair = win.id; s.over = true;
      emit(s, {t: 'over', pair: win.id, winners: s.winners}, `${win.players[0].name} & ${win.players[1].name} win Chain Gang!`);
    } else if (!small(s)) {
      for (const pc of order.slice(s.keep)) {
        pc.out = true; pc.elimStage = s.stage; s.cut.push(pc.id);
        emit(s, {t: 'elim', pair: pc.id}, `${pc.players[0].name} & ${pc.players[1].name} are cut.`);
      }
    }
    s.phase = 'results'; s.t = CFG.results;
    emit(s, {t: 'stageEnd', over: s.over, cut: s.cut});
  }

  function step(s, dt) {
    s.events = [];
    s.clock += dt;
    s.acc = (s.acc || 0) + Math.min(dt, .1);
    while (s.acc >= DT) { s.acc -= DT; tick(s); }
    return s.events;
  }

  function tick(s) {
    if (s.phase === 'over') return;
    if (s.phase === 'results') {
      s.t -= DT;
      if (s.t <= 0) { if (s.over) s.phase = 'over'; else startStage(s); }
      return;
    }
    const prev = s.t;
    s.t += DT;
    if (s.phase === 'countdown' && s.t >= 0) { s.phase = 'race'; s.t = 0; emit(s, {t: 'go'}, 'GO!'); }
    if (s.phase !== 'race') return;
    s.tick++;
    const c = s.course;
    const movers = c.movers.map(m => ({x: moverX(m, s.t) - m.w / 2, y: m.y, w: m.w, h: m.h, mover: m, dx: moverX(m, s.t) - moverX(m, s.t - DT)}));
    for (const pc of active(s)) {
      if (pc.bonkImmune > 0) pc.bonkImmune -= DT;
      if (pc.finished) continue;
      for (const p of pc.players) if (p.cpu || p.auto) p.in = think(s, pc, p, movers);
      stepPair(s, pc, movers, s.t);
    }
    for (const p of s.players) {
      const pcp = pairOf(s, p);
      if ((p.cpu || p.auto) && (pcp.out || pcp.finished)) p.in = thinkSpectator(s, p);
      if (p.in.bonk && !p.prevBonk) bonk(s, p);
      p.prevBonk = p.in.bonk;
    }
    const act = active(s);
    s.stageTimeLeft = CFG.stageTime - s.t;
    if (s.graceLeft === null && (s.final ? s.finishCount >= 1 : s.finishCount >= (s.keep || act.length))) s.graceLeft = s.final ? 0 : CFG.grace;
    if (s.graceLeft !== null) s.graceLeft -= DT;
    if (s.finishCount >= act.length || s.t >= CFG.stageTime || (s.graceLeft !== null && s.graceLeft <= 0)) endStage(s);
  }

  // ---------- CPU partners and AFK phones ----------
  function surface(c, x, maxTop, solids) {
    let best = null;
    for (const b of solids) if (x > b.x && x < b.x + b.w && b.y + b.h <= maxTop && (best === null || b.y + b.h > best)) best = b.y + b.h;
    return best;
  }
  function think(s, pc, p, movers) {
    const c = s.course, q = other(pc, p), solids = c.solids.concat(c.crumbles);
    const out = {x: p.pace, jump: false, bonk: false};
    const dir = 1, ax = p.x + dir * 1.3;
    // wait for a partner who is behind, dead or far away, so the rope never drags them
    const gap = Math.hypot(q.x - p.x, q.y - p.y);
    const danger = c.hazards.some(h => h.kind === 'spike' && h.x - p.x < 3.5 && h.x + h.w > p.x - .5) || c.crumbles.some(cr => cr.x - p.x < 3.5 && cr.x + cr.w > p.x - 1);
    if (p.grounded && !danger && (!q.alive || q.respawn > 0 || (q.x < p.x - .5 && gap > 3.1 && p.x > 3))) out.x = 0;
    if (q.x > p.x + 2.6 && p.grounded) out.x = p.pace;
    const mistakes = s.random() > p.skill + .08;
    if (p.grounded) {
      const here = surface(c, p.x, p.y + .3, solids), ahead = surface(c, ax, p.y + .3, solids);
      const rising = solids.some(b => b.x > p.x - .4 && b.x < p.x + 1.1 && b.y + b.h > p.y + .2 && b.y + b.h <= p.y + 2.05);
      if (rising && !mistakes) out.jump = true;
      if (ahead === null && here !== null && !mistakes) {
        const mover = movers.find(m => m.x + m.w > p.x + 1 && m.x < p.x + 5.5);
        const pit = c.movers.some(m => Math.abs(m.x0 - p.x) < m.ax + 7);
        if (mover && pit) { if (mover.x + mover.w * .5 < p.x + 1.4 || mover.x > p.x + 4.2) out.x = 0; else out.jump = true; }
        else if (!pit) out.jump = true;
        else out.x = 0;
        if (c.crumbles.some(cr => cr.x > p.x && cr.x < p.x + 8)) out.jump = true;
      }
      if (c.pads.some(pd => pd.x - p.x < 3.2 && pd.x + pd.w > p.x - .2)) { out.jump = false; out.x = p.pace; } // walk onto the pad, it does the jumping
      if (p.grounded && !mistakes && c.crumbles.some(cr => cr.x < p.x + 1.2 && cr.x + cr.w > p.x - 1.6)) out.jump = true; // hop across stones, never stand
      for (const h of c.hazards) {
        if (h.kind === 'spike') { const d = h.x - p.x, best = Math.max(.6, Math.abs(p.vx) * .7 - h.w - .5); if (d > 0 && d <= best + .1 && p.vx > 1) out.jump = !mistakes; }
        if (h.kind === 'saw') { const b = sawBox(h, s.t + .25); if (b.x - p.x < 2 && b.x - p.x > -.4) out.jump = !mistakes; if (b.x - p.x < 3.2 && b.x - p.x > 1.5 && Math.abs(b.x - sawBox(h, s.t).x) > .02 && sawBox(h, s.t).x > b.x) out.x = 0; }
      }
      c.gates.forEach((g, i) => {
        if (pc.gates[i].open || g.x < p.x - 1 || g.x - p.x > 16) return;
        const mine = pc.players[0] === p ? 0 : 1, pl = g.plates[mine];
        const tx = pl.x + pl.w / 2;
        out.x = Math.abs(p.x - tx) < .25 ? 0 : p.x < tx ? 1 : -1;
        if (g.x - p.x < 2.5) out.x = Math.min(out.x, 0);
      });
    } else if (p.ride >= 0 && movers[p.ride]) {
      const m = movers[p.ride], far = surface(c, p.x + 3.4, p.y + .3, solids);
      out.x = 0;
      if (far !== null && m.x + m.w - p.x < 1.8) { out.x = 1; out.jump = true; }
    }
    // hold the button while rising so jumps are full height, let go on the way down
    if (!p.grounded) out.jump = p.vy > 0;
    else if (p.prevJump) out.jump = false; // let go for a tick so the next press registers
    if (p.grounded && p.ride >= 0 && movers[p.ride]) {
      const far = surface(c, p.x + 3.4, p.y + .3, solids);
      out.x = 0; out.jump = false;
      if (far !== null && movers[p.ride].x + movers[p.ride].w - p.x < 1.9) { out.x = 1; out.jump = true; }
    }
    if ((pc.finished || pc.out) && s.phase === 'race') out.bonk = s.random() < .02;
    return out;
  }
  function thinkSpectator(s, p) { return {x: 0, jump: false, bonk: s.random() < .012}; }

  function setInput(s, id, input) {
    const p = s.players.find(x => x.id === id);
    if (!p || !input) return false;
    p.auto = false;
    p.in = {x: clamp(+input.x || 0, -1, 1), jump: Boolean(input.jump), bonk: Boolean(input.bonk)};
    return true;
  }
  function setAuto(s, id, on) { const p = s.players.find(x => x.id === id); if (p) p.auto = Boolean(on); }

  // ---------- views ----------
  function view(s) {
    return {
      phase: s.phase, stage: s.stage, final: s.final, keep: s.keep, t: Math.round(s.t * 100) / 100, over: s.over, winners: s.winners, winnerPair: s.winnerPair,
      stageTimeLeft: Math.max(0, Math.ceil(s.stageTimeLeft)), grace: s.graceLeft === null ? null : Math.max(0, Math.ceil(s.graceLeft)), finishCount: s.finishCount,
      players: s.players.map(p => ({id: p.id, name: p.name, color: p.color, cpu: p.cpu || p.auto, pair: p.pair, x: p.x, y: p.y, vx: p.vx, vy: p.vy, face: p.face, grounded: p.grounded, alive: p.alive, respawn: p.respawn > 0, stun: p.stun > 0, fin: p.fin, tension: p.tension})),
      pairs: s.pairs.map(pc => ({id: pc.id, ids: pc.players.map(p => p.id), out: pc.out, finished: pc.finished, rank: pc.rank, finishT: pc.finishT, progress: pc.progress, points: pc.points, elimStage: pc.elimStage,
        gates: pc.gates.map(g => g.open), crumbles: pc.crumbles.map(cr => cr.fell), immune: pc.bonkImmune > 0})),
      standings: s.standings || [], cut: s.cut || [], log: s.log.slice(-6),
    };
  }
  function lens(s, id) {
    const p = s.players.find(x => x.id === id);
    if (!p) return null;
    const pc = pairOf(s, p), q = other(pc, p);
    const racing = !pc.out && !pc.finished;
    return {id, phase: s.phase, stage: s.stage, over: s.over, won: s.winners.includes(id), role: pc.out ? 'out' : pc.finished ? 'finished' : 'racing', partner: {name: q.name, color: q.color},
      tension: Math.round(p.tension * 100) / 100, alive: p.alive, stunned: p.stun > 0, bonkIn: Math.max(0, Math.ceil(p.bonkReady - s.clock)), canBonk: !racing && s.phase === 'race', auto: p.auto, rank: pc.lastRank || 0, secs: Math.max(0, Math.ceil(s.stageTimeLeft))};
  }

  const api = {CFG, DT, CHAIN, RUN, JUMP, makeCourse, moverX, sawBox, create, step, setInput, setAuto, view, lens, active, thinkSpectator};
  if (typeof module !== 'undefined') module.exports = api; else window.chaingang = api;
})();
