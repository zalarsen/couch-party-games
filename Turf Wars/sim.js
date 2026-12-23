'use strict';
// Turf Wars rules and physics, no drawing, so node can test them. Painters run on a grid of floor tiles and paint
// whatever they touch in their team colour (painting over another team flips the tile). Boost = speed burst with a
// wide trail, bomb = a radius-4 splash after a short warning. Gold power tiles give a whole team a speed bonus.
// Units are tiles and seconds. Fixed step 1/60. All randomness comes from options.random so games are replayable.
(() => {
  const DT = 1 / 60;
  const CFG = {
    countdown: 3, roundTime: 75, frenzy: 10, hold: 8, rounds: 3, speed: 6.2, boostMul: 1.75, boostTime: .9, boostCd: 4,
    bombCd: 14, bombFuse: .6, bombR: 4, powerBuff: 6, powerMul: 1.3, powerFirst: 12, powerMin: 11, powerMax: 16, powerLife: 16,
    bumpTime: .4, bumpDist: 1.05, idle: 15, brush: 1.05, minPerTeam: 3,
  };
  const TEAMS = [
    {color: '#ff4f9a', pattern: 'dots', names: [['Pink Pandas', '🐼'], ['Pink Flamingos', '🦩'], ['Pink Piglets', '🐷']]},
    {color: '#2fa0ff', pattern: 'stripes', names: [['Blue Llamas', '🦙'], ['Blue Whales', '🐳'], ['Blue Jellies', '🪼']]},
    {color: '#7be03a', pattern: 'checks', names: [['Lime Lizards', '🦎'], ['Green Gators', '🐊'], ['Lime Frogs', '🐸']]},
    {color: '#a875ff', pattern: 'diamonds', names: [['Grape Gorillas', '🦍'], ['Purple Pugs', '🐶'], ['Violet Vultures', '🦄']]},
  ];
  const LAYOUTS = ['open', 'pillars', 'rivers'];
  const CPU_NAMES = 'ZED BOB MAX LUNA PIP ROOK SABLE MOTH ACE BEA CAL DEX EVA FLO GUS HAL IVY JAX KAI LEO MIA NED OLA PAX QUIN RAY SKY TED UMA VIC WES'.split(' ');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function mulberry(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // 8-11 players: 2 teams, up to 31: 3 teams, more: 4. Teams are padded with CPU buddies so they are the same size.
  function plan(n) {
    const T = n < 12 ? 2 : n < 32 ? 3 : 4, size = Math.max(CFG.minPerTeam, Math.ceil(n / T)), total = T * size;
    const [W, H] = total <= 16 ? [48, 27] : total <= 36 ? [56, 32] : [64, 36];
    return {teams: T, size, total, cpus: total - n, W, H};
  }
  const SPAWNS = {2: [[.13, .5], [.87, .5]], 3: [[.5, .17], [.17, .8], [.83, .8]], 4: [[.14, .2], [.86, .2], [.14, .8], [.86, .8]]};

  // ---------- state ----------
  function create(seats, options = {}) {
    const random = options.random || Math.random, cfg = {...CFG, ...(options.cfg || {})};
    const pl = plan(seats.length);
    const s = {
      random, cfg, seed: Math.floor(random() * 1e6), T: pl.teams, size: pl.size, W: pl.W, H: pl.H, acc: 0, tick: 0, events: [], round: 0, gen: 0,
      phase: 'countdown', over: false, players: [], teams: [], results: [], wins: [], cum: [], layouts: [], options,
      own: null, solid: null, count: [], open: 0, dirty: null, dirtyN: 0, dflag: null, powers: [], buff: [], cd: 0, pt: 0, hold: 0, timeLeft: cfg.roundTime,
      frenzy: false, powerIn: 0, champion: -1, awards: null, bq: null, last: false, bseen: null, bprev: null, stamp: 0,
    };
    const pick = i => (options.names && options.names[i]) || TEAMS[i].names[Math.floor(random() * TEAMS[i].names.length)];
    for (let k = 0; k < pl.teams; k++) {
      const [name, icon] = pick(k);
      s.teams.push({id: k, name, icon, color: TEAMS[k].color, pattern: TEAMS[k].pattern});
      s.wins.push(0); s.cum.push(0); s.count.push(0); s.buff.push(0);
    }
    const members = s.teams.map(() => []);
    seats.forEach((seat, i) => members[i % pl.teams].push(seat));
    let cpuN = 0;
    for (let k = 0; k < pl.teams; k++) for (let j = 0; j < pl.size; j++) {
      const seat = members[k][j] || {id: 'cpu' + k + '_' + j, name: CPU_NAMES[cpuN++ % CPU_NAMES.length], color: TEAMS[k].color, cpu: true, buddy: true};
      s.players.push({
        id: seat.id, name: seat.name || 'P' + (s.players.length + 1), color: seat.color, cpu: Boolean(seat.cpu), buddy: Boolean(seat.buddy), team: k, slot: j,
        x: 0, y: 0, vx: 0, vy: 0, fx: 1, fy: 0, in: {x: 0, y: 0, boost: false, bomb: false}, boostReq: false, bombReq: false, boostT: 0, boostCd: 0, bombCd: 0, bombFuse: 0, bombX: 0, bombY: 0,
        bumpT: 0, bumpEv: 0, streak: 0, painted: 0, roundPainted: 0, bombs: 0, boosts: 0, powers: 0, bumps: 0, idle: 0, auto: false, skill: .88 + random() * .12,
        ai: {t: 0, wx: 0, wy: 0, hx: 1, hy: 0, minD: 3, depth: 0, bombT: 0, x: 0, y: 0, boostReq: false, bombReq: false},
      });
    }
    s.players.sort((a, b) => a.slot - b.slot || a.team - b.team); // interleave teams so nobody always paints last
    s.layouts = shuffle(LAYOUTS, mulberry(s.seed + 3));
    s.dirty = new Int32Array(pl.W * pl.H); s.dflag = new Uint8Array(pl.W * pl.H);
    s.bq = new Int32Array(pl.W * pl.H); s.bprev = new Int32Array(pl.W * pl.H); s.bseen = new Uint32Array(pl.W * pl.H);
    startRound(s);
    return s;
  }
  function shuffle(list, rand) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function emit(s, e) { s.events.push(e); return e; }

  // ---------- layouts ----------
  function buildLayout(s, kind) {
    const {W, H} = s, solid = new Uint8Array(W * H), rnd = mulberry(s.seed * 7 + s.round * 131 + 5);
    const set = (x, y, k) => { if (x >= 0 && y >= 0 && x < W && y < H) solid[y * W + x] = k; };
    if (kind === 'pillars') {
      for (let gy = 3, row = 0; gy < H - 3; gy += 7, row++) for (let gx = 4 + (row % 2) * 4; gx < W - 4; gx += 8) {
        const jx = Math.floor(rnd() * 3) - 1, jy = Math.floor(rnd() * 3) - 1;
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) set(gx + jx + a, gy + jy + b, 1);
      }
    } else if (kind === 'rivers') {
      const phase = rnd() * 6, bridges = 3;
      for (let r = 1; r <= 2; r++) {
        const cx = Math.round(W * r / 3);
        for (let y = 0; y < H; y++) {
          const off = Math.round(Math.sin(y * .33 + phase + r * 2) * 1.6);
          for (let w = -1; w <= 1; w++) set(cx + off + w, y, 2);
        }
        const rows = Array.from({length: bridges}, (_, j) => Math.round(H * (j + .5) / bridges + (rnd() - .5) * 3));
        for (const by of rows) for (let y = by - 1; y <= by + 1; y++) for (let x = cx - 5; x <= cx + 5; x++) if (solid[y * W + x] === 2 && y >= 0 && y < H) solid[y * W + x] = 0;
      }
    }
    return solid;
  }
  const spawnCenter = (s, team) => {
    const list = SPAWNS[s.T], [fx, fy] = list[(team + s.round - 1) % s.T];
    return [Math.round(fx * s.W) + .5, Math.round(fy * s.H) + .5];
  };

  function startRound(s) {
    s.round++; s.gen++;
    const {W, H} = s, cfg = s.cfg, kind = s.layouts[(s.round - 1) % s.layouts.length];
    s.layout = kind;
    s.solid = buildLayout(s, kind);
    for (let k = 0; k < s.T; k++) { // keep home turf clear of obstacles
      const [cx, cy] = spawnCenter(s, k);
      for (let y = Math.floor(cy - 4); y <= cy + 4; y++) for (let x = Math.floor(cx - 4); x <= cx + 4; x++) if (x >= 0 && y >= 0 && x < W && y < H) s.solid[y * W + x] = 0;
    }
    s.own = new Uint8Array(W * H);
    s.open = 0; for (let i = 0; i < W * H; i++) if (!s.solid[i]) s.open++;
    s.count.fill(0); s.buff.fill(0); s.dirtyN = 0; s.dflag.fill(0);
    s.powers = []; s.pt = 0; s.timeLeft = cfg.roundTime; s.frenzy = false; s.phase = 'countdown'; s.cd = cfg.countdown; s.powerIn = cfg.powerFirst;
    for (let k = 0; k < s.T; k++) {
      const [cx, cy] = spawnCenter(s, k);
      paintDisc(s, null, k, cx, cy, 3.3);
      for (const p of s.players) if (p.team === k) {
        let x = cx + Math.cos(p.slot * 2.4) * Math.sqrt(p.slot + .5) * 1.15, y = cy + Math.sin(p.slot * 2.4) * Math.sqrt(p.slot + .5) * 1.15;
        if (solidAt(s, x, y)) { x = cx; y = cy; }
        Object.assign(p, {x: clamp(x, .6, W - .6), y: clamp(y, .6, H - .6), vx: 0, vy: 0, boostT: 0, boostCd: 0, bombCd: 0, bombFuse: 0, bumpT: 0, bumpEv: 0, streak: 0, roundPainted: 0, idle: 0, fx: k % 2 ? -1 : 1, fy: 0});
        p.ai.t = s.random() * .3; p.ai.bombT = 1 + s.random() * 4;
      }
    }
    emit(s, {t: 'round', round: s.round, layout: kind});
  }

  const solidAt = (s, x, y) => x < 0 || y < 0 || x >= s.W || y >= s.H || s.solid[(y | 0) * s.W + (x | 0)] !== 0;

  // ---------- painting ----------
  function paintTile(s, idx, team, p) {
    const old = s.own[idx];
    if (old === team + 1 || s.solid[idx]) return 0;
    if (old) s.count[old - 1]--;
    s.own[idx] = team + 1; s.count[team]++;
    if (!s.dflag[idx]) { s.dflag[idx] = 1; s.dirty[s.dirtyN++] = idx; }
    if (p) { p.painted++; p.roundPainted++; }
    return 1;
  }
  function paintDisc(s, p, team, cx, cy, r) {
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(s.W - 1, Math.floor(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(s.H - 1, Math.floor(cy + r)), r2 = r * r;
    let n = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + .5 - cx, dy = y + .5 - cy;
      if (dx * dx + dy * dy <= r2) n += paintTile(s, y * s.W + x, team, p);
    }
    return n;
  }

  // ---------- CPU painters ----------
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  // Breadth-first walk over open tiles from the painter to the nearest tile that is not their colour (or to a given tile).
  function think(s, p) {
    const a = p.ai, W = s.W, H = s.H, rnd = s.random;
    const sx = clamp(p.x | 0, 0, W - 1), sy = clamp(p.y | 0, 0, H - 1), start = sy * W + sx;
    let goal = -1;
    if (s.powers.length) {
      let best = 14;
      for (const pw of s.powers) { const d = Math.hypot(pw.x - p.x, pw.y - p.y); if (d < best) { best = d; goal = (pw.y | 0) * W + (pw.x | 0); } }
    }
    let b = 0, bd = -9;
    for (let i = 0; i < 4; i++) { const d = DIRS[i][0] * a.hx + DIRS[i][1] * a.hy; if (d > bd) { bd = d; b = i; } }
    const order = rnd() < .5 ? [b, (b + 1) % 4, (b + 3) % 4, (b + 2) % 4] : [b, (b + 3) % 4, (b + 1) % 4, (b + 2) % 4];
    const stamp = ++s.stamp, q = s.bq, seen = s.bseen, prev = s.bprev, mark = p.team + 1;
    let head = 0, tail = 0, found = -1, fallback = -1;
    q[tail++] = start; seen[start] = stamp; prev[start] = -1;
    let levelEnd = tail, depth = 0;
    while (head < tail) {
      if (head === levelEnd) { depth++; levelEnd = tail; }
      const cur = q[head++], cx = cur % W, cy = (cur / W) | 0;
      if (goal >= 0 ? cur === goal : (s.own[cur] !== mark && cur !== start)) {
        if (goal >= 0 || depth >= a.minD) { found = cur; break; }
        if (fallback < 0) fallback = cur;
      }
      for (let k = 0; k < 4; k++) {
        const d = DIRS[order[k]], nx = cx + d[0], ny = cy + d[1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = ny * W + nx;
        if (seen[ni] === stamp || s.solid[ni]) continue;
        seen[ni] = stamp; prev[ni] = cur; q[tail++] = ni;
      }
    }
    if (found < 0) found = fallback;
    if (found < 0) { // nothing left to paint: wander
      a.wx = clamp(p.x + (rnd() - .5) * 12, 1, W - 1); a.wy = clamp(p.y + (rnd() - .5) * 12, 1, H - 1); a.depth = 0;
    } else {
      let node = found, len = 0, wp;
      const chain = [];
      while (node !== -1 && node !== start) { chain.push(node); node = prev[node]; len++; }
      wp = chain.length ? chain[Math.max(0, chain.length - 3)] : found;
      a.wx = wp % W + .5; a.wy = ((wp / W) | 0) + .5; a.depth = len;
    }
    a.minD = 2 + Math.floor(rnd() * 5);
  }
  function aiInput(s, p) {
    const a = p.ai;
    a.t -= DT;
    if (a.t <= 0) { think(s, p); a.t = .3 + s.random() * .35; }
    let dx = a.wx - p.x, dy = a.wy - p.y; const d = Math.hypot(dx, dy) || 1;
    if (d < .35) { a.t = Math.min(a.t, .05); }
    dx /= d; dy /= d;
    a.hx = dx || a.hx; a.hy = dy || a.hy;
    a.x = dx * p.skill; a.y = dy * p.skill;
    a.boostReq = a.depth >= 5 && p.boostCd <= 0 && s.random() < DT * .7;
    a.bombT -= DT;
    a.bombReq = false;
    if (a.bombT <= 0 && p.bombCd <= 0 && p.bombFuse <= 0) {
      a.bombT = .5 + s.random() * .8;
      let fresh = 0;
      for (let i = 0; i < 14; i++) {
        const ang = s.random() * 6.283, rr = Math.sqrt(s.random()) * s.cfg.bombR, x = p.x + Math.cos(ang) * rr, y = p.y + Math.sin(ang) * rr;
        if (!solidAt(s, x, y) && s.own[(y | 0) * s.W + (x | 0)] !== p.team + 1) fresh++;
      }
      if (fresh >= (s.frenzy ? 4 : 7) || (s.frenzy && s.random() < .3)) a.bombReq = true;
    }
  }

  // ---------- one fixed tick of play ----------
  function movePlayer(s, p, inp) {
    const cfg = s.cfg;
    let ix = inp.x, iy = inp.y, mag = Math.hypot(ix, iy);
    if (mag < .15) { ix = iy = 0; mag = 0; } else if (mag > 1) { ix /= mag; iy /= mag; mag = 1; }
    if (mag) { p.fx = ix / mag; p.fy = iy / mag; }
    const boosting = p.boostT > 0;
    const sp = cfg.speed * (boosting ? cfg.boostMul : 1) * (s.buff[p.team] > 0 ? cfg.powerMul : 1) * (p.bumpT > 0 ? .6 : 1);
    if (boosting && !mag) { ix = p.fx; iy = p.fy; }
    const k = 1 - Math.exp(-(p.bumpT > 0 ? 4 : 14) * DT);
    p.vx += (ix * sp - p.vx) * k; p.vy += (iy * sp - p.vy) * k;
    const R = .32;
    let nx = p.x + p.vx * DT;
    if (solidAt(s, nx + (p.vx > 0 ? R : -R), p.y - R) || solidAt(s, nx + (p.vx > 0 ? R : -R), p.y + R)) p.vx = 0; else p.x = nx;
    let ny = p.y + p.vy * DT;
    if (solidAt(s, p.x - R, ny + (p.vy > 0 ? R : -R)) || solidAt(s, p.x + R, ny + (p.vy > 0 ? R : -R))) p.vy = 0; else p.y = ny;
    p.x = clamp(p.x, .4, s.W - .4); p.y = clamp(p.y, .4, s.H - .4);
  }

  function playTick(s) {
    const cfg = s.cfg;
    s.pt++;
    s.timeLeft = Math.max(0, cfg.roundTime - s.pt * DT);
    if (!s.frenzy && s.timeLeft <= cfg.frenzy) { s.frenzy = true; emit(s, {t: 'frenzy'}); }
    for (let k = 0; k < s.T; k++) if (s.buff[k] > 0) s.buff[k] = Math.max(0, s.buff[k] - DT);
    // gold power tiles
    s.powerIn -= DT;
    if (s.powerIn <= 0 && s.timeLeft > 6) {
      s.powerIn = cfg.powerMin + s.random() * (cfg.powerMax - cfg.powerMin);
      let x = 0, y = 0;
      for (let tries = 0; tries < 40; tries++) {
        x = 3 + Math.floor(s.random() * (s.W - 6)) + .5; y = 3 + Math.floor(s.random() * (s.H - 6)) + .5;
        if (!solidAt(s, x, y)) break;
      }
      s.powers.push({x, y, life: cfg.powerLife});
      emit(s, {t: 'powerSpawn', x, y});
    }
    for (let i = s.powers.length - 1; i >= 0; i--) if ((s.powers[i].life -= DT) <= 0) { emit(s, {t: 'powerGone'}); s.powers.splice(i, 1); }
    const rate = s.frenzy ? 2 : 1, P = s.players, off = (s.pt * 7) % P.length;
    for (let pi = 0; pi < P.length; pi++) {
      const p = P[(pi + off) % P.length];
      const robot = p.cpu || p.auto;
      if (!robot) { p.idle += DT; if (p.idle >= cfg.idle) { p.auto = true; emit(s, {t: 'afk', id: p.id}); } }
      let inp = p.in, wantBoost = p.boostReq, wantBomb = p.bombReq;
      if (robot) { aiInput(s, p); inp = p.ai; wantBoost = p.ai.boostReq; wantBomb = p.ai.bombReq; }
      p.boostReq = p.bombReq = false;
      if (p.boostCd > 0) p.boostCd -= DT;
      if (p.bombCd > 0) p.bombCd -= DT * rate;
      if (p.bumpT > 0) p.bumpT -= DT;
      if (p.bumpEv > 0) p.bumpEv -= DT;
      if (p.boostT > 0) p.boostT -= DT;
      if (wantBoost && p.boostCd <= 0) { p.boostT = cfg.boostTime; p.boostCd = cfg.boostCd; p.boosts++; emit(s, {t: 'boost', id: p.id, team: p.team}); }
      if (wantBomb && p.bombCd <= 0 && p.bombFuse <= 0) {
        p.bombFuse = cfg.bombFuse; p.bombX = p.x; p.bombY = p.y; p.bombCd = cfg.bombCd;
        emit(s, {t: 'bombWarn', id: p.id, team: p.team, x: p.x, y: p.y});
      }
      if (p.bombFuse > 0 && (p.bombFuse -= DT) <= 0) {
        p.bombFuse = 0; p.bombs++;
        const flipped = paintDisc(s, p, p.team, p.bombX, p.bombY, cfg.bombR);
        emit(s, {t: 'bomb', id: p.id, team: p.team, x: p.bombX, y: p.bombY, flipped});
      }
      movePlayer(s, p, inp);
      // brush: the tile underfoot plus a small radius that grows with a streak of fresh tiles, and a wide trail while boosting
      const r = cfg.brush + Math.min(.6, p.streak * .12) + (p.boostT > 0 ? .75 : 0);
      const n = paintDisc(s, p, p.team, p.x, p.y, r);
      p.streak = clamp(p.streak + n * .5 - 2.5 * DT, 0, 5);
    }
    // bumps: different teams shove each other apart, nobody dies
    const D = cfg.bumpDist, D2 = D * D;
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      for (let j = i + 1; j < P.length; j++) {
        const b = P[j];
        if (a.team === b.team) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        if (dx > D || dx < -D || dy > D || dy < -D) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 >= D2) continue;
        const d = Math.sqrt(d2) || .01, nx = d2 > 1e-6 ? dx / d : 1, ny = d2 > 1e-6 ? dy / d : 0;
        a.vx -= nx * 9; a.vy -= ny * 9; b.vx += nx * 9; b.vy += ny * 9;
        a.bumpT = b.bumpT = cfg.bumpTime;
        if (a.bumpEv <= 0 && b.bumpEv <= 0) { a.bumpEv = b.bumpEv = .8; a.bumps++; b.bumps++; emit(s, {t: 'bump', a: a.id, b: b.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}); }
      }
    }
    // power pickups: the whole team gets the bonus
    for (let i = s.powers.length - 1; i >= 0; i--) {
      const pw = s.powers[i];
      const who = P.find(p => Math.abs(p.x - pw.x) < .9 && Math.abs(p.y - pw.y) < .9);
      if (!who) continue;
      s.buff[who.team] = cfg.powerBuff; who.powers++;
      emit(s, {t: 'power', id: who.id, team: who.team, x: pw.x, y: pw.y});
      s.powers.splice(i, 1);
    }
    if (s.pt >= cfg.roundTime * 60) endRound(s);
  }

  function endRound(s) {
    const counts = s.count.slice(), pct = counts.map(c => c / s.open);
    let top = -1, winners = [];
    for (let k = 0; k < s.T; k++) { if (counts[k] > top) { top = counts[k]; winners = [k]; } else if (counts[k] === top) winners.push(k); }
    const winner = winners[Math.floor(s.random() * winners.length)];
    s.wins[winner]++; pct.forEach((v, k) => { s.cum[k] += v; });
    s.results.push({round: s.round, layout: s.layout, winner, pct, counts});
    s.last = s.round >= s.cfg.rounds || s.wins.some(w => w >= Math.floor(s.cfg.rounds / 2) + 1);
    s.phase = 'roundEnd'; s.hold = s.cfg.hold; s.powers = [];
    for (const p of s.players) { p.bombFuse = 0; p.boostT = 0; }
    emit(s, {t: 'roundEnd', round: s.round, winner, pct, last: s.last});
  }

  function finish(s) {
    let champ = 0;
    for (let k = 1; k < s.T; k++) if (s.wins[k] > s.wins[champ] || (s.wins[k] === s.wins[champ] && s.cum[k] > s.cum[champ])) champ = k;
    s.champion = champ;
    const best = (list, key) => list.reduce((a, p) => (!a || p[key] > a[key] || (p[key] === a[key] && p.painted > a.painted) ? p : a), null);
    const mvp = best(s.players.filter(p => p.team === champ && !p.buddy), 'painted') || best(s.players.filter(p => p.team === champ), 'painted');
    const wild = best(s.players.filter(p => !p.buddy), 'bombs') || best(s.players, 'bombs');
    s.awards = {mvp: mvp && {id: mvp.id, name: mvp.name, team: mvp.team, painted: mvp.painted}, chaotic: wild && wild.bombs > 0 ? {id: wild.id, name: wild.name, team: wild.team, bombs: wild.bombs} : null};
    s.phase = 'over'; s.over = true;
    emit(s, {t: 'over', champion: champ});
  }

  function tick(s) {
    s.tick++;
    if (s.phase === 'countdown') {
      s.cd -= DT;
      for (const p of s.players) if (p.cpu || p.auto) aiInput(s, p);
      if (s.cd <= 0) { s.phase = 'play'; emit(s, {t: 'go'}); }
    } else if (s.phase === 'play') playTick(s);
    else if (s.phase === 'roundEnd') {
      if ((s.hold -= DT) <= 0) { if (s.last) finish(s); else startRound(s); }
    }
  }

  function step(s, dt) {
    s.events = [];
    s.acc = Math.min(s.acc + dt, .25);
    while (s.acc >= DT - 1e-9 && s.phase !== 'over') { tick(s); s.acc -= DT; }
    return s.events;
  }

  // ---------- input ----------
  function setInput(s, id, input) {
    const p = s.players.find(x => x.id === id);
    if (!p || !input) return false;
    const x = clamp(+input.x || 0, -1, 1), y = clamp(+input.y || 0, -1, 1), boost = Boolean(input.boost), bomb = Boolean(input.bomb);
    if (boost && !p.in.boost) p.boostReq = true;
    if (bomb && !p.in.bomb) p.bombReq = true;
    p.in.x = x; p.in.y = y; p.in.boost = boost; p.in.bomb = bomb;
    if (Math.abs(x) > .25 || Math.abs(y) > .25 || boost || bomb) { p.idle = 0; p.auto = false; }
    return true;
  }
  function setAuto(s, id, on) { const p = s.players.find(x => x.id === id); if (p) { p.auto = Boolean(on); if (!on) p.idle = 0; } }

  // ---------- views ----------
  function view(s) {
    const tm = s.teams.map(t => ({...t, count: s.count[t.id], pct: s.open ? s.count[t.id] / s.open : 0, wins: s.wins[t.id], buff: s.buff[t.id], n: s.players.filter(p => p.team === t.id).length}));
    return {
      phase: s.phase, round: s.round, rounds: s.cfg.rounds, layout: s.layout, over: s.over, last: s.last, cd: Math.max(0, s.cd), timeLeft: s.timeLeft, frenzy: s.frenzy,
      teams: tm, results: s.results.slice(), champion: s.champion, awards: s.awards, W: s.W, H: s.H, open: s.open,
      leader: tm.reduce((a, t) => (t.count > a.count ? t : a), tm[0]).id,
    };
  }
  // what a human's phone could show about their painter
  function lens(s, id) {
    const p = s.players.find(x => x.id === id);
    if (!p) return null;
    const t = s.teams[p.team];
    return {id, phase: s.phase, round: s.round, team: t.name, icon: t.icon, color: t.color, boostIn: Math.max(0, Math.ceil(p.boostCd)), bombIn: Math.max(0, Math.ceil(p.bombCd)), secs: Math.ceil(s.timeLeft), buff: s.buff[p.team] > 0, auto: p.auto, over: s.over, won: s.over && s.champion === p.team};
  }

  const api = {CFG, DT, TEAMS, LAYOUTS, plan, create, step, setInput, setAuto, view, lens, solidAt, mulberry};
  if (typeof module !== 'undefined') module.exports = api; else window.turf = api;
})();
