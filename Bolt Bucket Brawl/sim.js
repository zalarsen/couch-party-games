'use strict';

// Rules and physics, with no DOM so node can test them.
// Each bot is one rigid body made of box and circle parts, solved with impulses. Parts that lose all
// their health break off and anything no longer bolted on becomes its own loose body.
// Units are grid cells; y points down.
(() => {
  const COLS = 7, ROWS = 5, W = 32, FLOOR = 16, GRAVITY = 24, SUB = 1 / 180, LIMIT = 30, SUDDEN = 15, HALF = .48, ROPE = 2.1;
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  // weight: how often the party box offers it (0 = never). any: may be bolted onto either bot. kind: card colour.
  const PIECES = {
    core:    {name: 'Core', hp: 170, mass: 2, weight: 0},
    frame:   {name: 'Scrap Block', kind: 'body', hp: 70, mass: 1, weight: 8, text: 'Cheap and cheerful'},
    armor:   {name: 'Fridge Door', kind: 'body', hp: 200, mass: 2.4, weight: 5, text: 'Tough but heavy'},
    wheel:   {name: 'Wheel', kind: 'move', hp: 80, mass: 1.1, r: .5, weight: 8, text: 'Your stick steers yours'},
    monster: {name: 'Monster Tyre', kind: 'move', hp: 120, mass: 2, r: .72, weight: 4, text: 'Big grip, big shove'},
    rocket:  {name: 'Soda Rocket', kind: 'move', hp: 55, mass: .8, turns: true, fire: 3.5, weight: 5, text: 'FIRE: thrust, arrow = where you go'},
    balloon: {name: 'Balloon', kind: 'move', hp: 25, mass: .3, r: .48, weight: 3, text: 'Floaty. Pops easily'},
    spike:   {name: 'Spike', kind: 'weapon', hp: 75, mass: 1, turns: true, weight: 6, text: 'Nasty when rammed, point first'},
    saw:     {name: 'Pizza Saw', kind: 'weapon', hp: 60, mass: 1.2, turns: true, weight: 4, text: 'Chews whatever it faces'},
    glove:   {name: 'Boxing Glove', kind: 'weapon', hp: 70, mass: 1.2, turns: true, fire: 2.5, weight: 4, text: 'FIRE: long-range punch'},
    flipper: {name: 'Toaster Flipper', kind: 'weapon', hp: 80, mass: 1.2, turns: true, fire: 3, weight: 4, text: 'FIRE: fling them skyward'},
    hammer:  {name: 'Big Mallet', kind: 'weapon', hp: 80, mass: 1.6, turns: true, fire: 2.8, weight: 4, text: 'FIRE: squash from above'},
    flail:   {name: 'Wrecking Ball', kind: 'weapon', hp: 90, mass: 1, fire: 3, weight: 3, text: 'Swings free. FIRE: fling it'},
    magnet:  {name: 'Fridge Magnet', kind: 'weapon', hp: 70, mass: 1.5, weight: 2, text: 'Drags the enemy closer'},
    bomb:    {name: 'Bad Idea', kind: 'junk', hp: 25, mass: 1, r: .45, any: true, weight: 3, text: 'Explodes! Either bot'},
    anvil:   {name: 'Anvil', kind: 'junk', hp: 90, mass: 7, any: true, weight: 2, text: 'So heavy. Either bot'},
    chicken: {name: 'Chicken', kind: 'junk', hp: 30, mass: .6, r: .45, any: true, weight: 3, text: 'Bwak. Does nothing. Either bot'},
    wrench:  {name: 'Wrench', kind: 'junk', hp: 0, mass: 0, any: true, weight: 4, text: 'Yank a part off either bot'},
    ball:    {name: 'Ball', hp: 9999, mass: 2, r: .55, weight: 0},
  };

  const at = (x, y) => y * COLS + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

  function newGrid(team) {
    const grid = Array(COLS * ROWS).fill(null), dir = team ? 2 : 0;
    const put = (x, y, type) => { grid[at(x, y)] = {type, dir, owner: null}; };
    put(3, 3, 'core'); put(2, 3, 'frame'); put(4, 3, 'frame'); put(2, 4, 'wheel'); put(4, 4, 'wheel');
    return grid;
  }

  function canPlace(grid, x, y, type) {
    if (!inside(x, y)) return false;
    const cell = grid[at(x, y)];
    if (type === 'wrench') return Boolean(cell) && cell.type !== 'core';
    return !cell && DIRS.some(([dx, dy]) => inside(x + dx, y + dy) && grid[at(x + dx, y + dy)]);
  }

  // Cells no longer bolted to the core fall off.
  function prune(grid) {
    const start = grid.findIndex(c => c?.type === 'core'), seen = new Set([start]), queue = [start];
    while (queue.length) {
      const i = queue.pop(), x = i % COLS, y = Math.floor(i / COLS);
      for (const [dx, dy] of DIRS) {
        const j = at(x + dx, y + dy);
        if (inside(x + dx, y + dy) && grid[j] && !seen.has(j)) { seen.add(j); queue.push(j); }
      }
    }
    grid.forEach((c, i) => { if (c && !seen.has(i)) grid[i] = null; });
  }

  function place(grid, x, y, type, dir = 0, owner = null) {
    if (!canPlace(grid, x, y, type)) return false;
    if (type === 'wrench') { grid[at(x, y)] = null; prune(grid); }
    else grid[at(x, y)] = {type, dir, owner};
    return true;
  }

  function deal(count, random = Math.random) {
    const bag = Object.entries(PIECES).flatMap(([id, p]) => Array(p.weight).fill(id));
    const box = Array.from({length: count}, () => bag[Math.floor(random() * bag.length)]);
    if (count > 1) { box[0] = 'wheel'; box[1] = 'frame'; }   // always something sensible to take
    return box;
  }

  // ---------- bodies ----------
  const makePart = (type, team, more) => {
    const spec = PIECES[type];
    return {type, team, dir: 0, owner: null, gx: 0, gy: 0, lx: 0, ly: 0, x: 0, y: 0, m: spec.mass, r: spec.r ?? HALF, round: spec.r !== undefined,
      hp: spec.hp, max: spec.hp, ready: 0, thrust: 0, hurt: 0, swung: -9, ground: 0, spin: 0, ...more};
  };

  // Recentres a body on its parts' centre of mass, keeping every part where it is.
  function weigh(body) {
    let mass = 0, cx = 0, cy = 0;
    for (const p of body.parts) { mass += p.m; cx += p.lx * p.m; cy += p.ly * p.m; }
    cx /= mass; cy /= mass;
    const c = Math.cos(body.a), s = Math.sin(body.a), rx = cx * c - cy * s, ry = cx * s + cy * c;
    body.x += rx; body.y += ry;
    body.vx -= body.w * ry; body.vy += body.w * rx;
    let inertia = 0;
    for (const p of body.parts) { p.lx -= cx; p.ly -= cy; p.body = body; inertia += p.m * (p.lx * p.lx + p.ly * p.ly + 1 / 6); }
    body.mass = mass; body.im = 1 / mass; body.ii = 1 / inertia;
    pose(body);
  }

  function pose(body) {
    const c = Math.cos(body.a), s = Math.sin(body.a);
    body.c = c; body.s = s;
    for (const p of body.parts) { p.x = body.x + p.lx * c - p.ly * s; p.y = body.y + p.lx * s + p.ly * c; }
  }

  const makeBody = (parts, more) => ({x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0, parts, main: false, team: parts[0].team, ...more});

  // Force-and-distance in one: change the velocity of whatever is at (x, y) on a body.
  function impulse(body, x, y, jx, jy) {
    body.vx += jx * body.im; body.vy += jy * body.im;
    body.w += ((x - body.x) * jy - (y - body.y) * jx) * body.ii;
  }

  // ---------- the fight ----------
  function createFight(grids) {
    const state = {time: 0, owed: 0, parts: [], bodies: [], ropes: [], walls: [0, W], wallSpeed: 0, winner: null, over: false, events: []};
    state.cores = [];
    grids.forEach((grid, team) => {
      const used = grid.map((c, i) => c ? i : null).filter(i => i !== null);
      const columns = used.map(i => i % COLS);
      const left = team ? W - 2 - Math.max(...columns) : 2 - Math.min(...columns);
      const top = FLOOR - Math.max(...used.map(i => Math.floor(i / COLS) + (PIECES[grid[i].type].r ?? HALF)));
      const parts = used.map(i => {
        const cell = grid[i], gx = i % COLS, gy = Math.floor(i / COLS);
        return makePart(cell.type, team, {dir: cell.dir, owner: cell.owner, gx, gy, lx: left + gx, ly: top + gy});
      });
      const body = makeBody(parts, {main: true});
      weigh(body);
      state.bodies.push(body);
      state.cores[team] = parts.find(p => p.type === 'core');
      for (const p of parts) {
        if (p.type !== 'flail') continue;
        const ball = makePart('ball', team, {lx: p.x, ly: p.y - .9, owner: p.owner});
        const swinging = makeBody([ball], {anchor: p});
        weigh(swinging);
        state.bodies.push(swinging);
        state.ropes.push({from: p, ball: swinging, length: ROPE});
      }
    });
    state.parts = state.bodies.flatMap(b => b.parts);
    state.total = [0, 1].map(t => state.parts.filter(p => p.team === t && p.type !== 'ball').length);
    return state;
  }

  // Still bolted to a living bot.
  const attached = (state, p) => p.body.main && state.cores[p.team].hp > 0 && p.hp > 0;
  const facing = p => p.dir * Math.PI / 2 + p.body.a;
  // How squarely p's business end points at (x, y): 1 dead on, 0 sideways or behind.
  const aimed = (p, x, y) => Math.max(0, (Math.cos(facing(p)) * (x - p.x) + Math.sin(facing(p)) * (y - p.y)) / (Math.hypot(x - p.x, y - p.y) || 1));

  function damage(state, part, amount, x = part.x, y = part.y) {
    if (part.hp <= 0 || amount <= 0 || state.over || part.type === 'ball') return;
    part.hp -= amount;
    if (amount > 4) state.events.push({type: 'hit', part, amount, x, y});
    if (part.hp > 0) return;
    state.dirty = true;
    state.events.push({type: part.type === 'bomb' ? 'boom' : 'break', part, x: part.x, y: part.y});
    if (part.type !== 'bomb') return;
    for (const body of state.bodies) {
      const dx = body.x - part.x, dy = body.y - part.y, d = Math.hypot(dx, dy) || 1;
      if (d < 5) impulse(body, body.x - dx * .3, body.y, dx / d * 11 * Math.min(body.mass, 10), (dy / d * 8 - 7) * Math.min(body.mass, 10));
    }
    for (const q of state.parts) {
      const d = Math.hypot(q.x - part.x, q.y - part.y);
      if (q !== part && d < 3) damage(state, q, 85 * (1 - d / 3.5));
    }
  }

  // Remove dead parts, then split every body that is no longer in one piece.
  function shatter(state) {
    state.dirty = false;
    state.ropes = state.ropes.filter(rope => rope.from.hp > 0);
    const bodies = [];
    for (const body of state.bodies) {
      if (body.parts.every(p => p.hp > 0)) { bodies.push(body); continue; }
      const alive = body.parts.filter(p => p.hp > 0), seen = new Set();
      const core = state.cores[body.team];
      for (const start of [core, ...alive]) {
        if (seen.has(start) || !alive.includes(start)) continue;
        const chunk = [start];
        seen.add(start);
        for (const p of chunk) {
          for (const q of alive) if (!seen.has(q) && Math.abs(p.gx - q.gx) + Math.abs(p.gy - q.gy) === 1) { seen.add(q); chunk.push(q); }
        }
        const piece = {...body, parts: chunk, main: body.main && chunk.includes(core)};
        weigh(piece);
        if (!piece.main) { piece.vx += (piece.x - body.x) * 2; piece.vy -= 3; piece.w += (piece.x - body.x) * 2; }
        bodies.push(piece);
      }
    }
    state.bodies = bodies;
    state.parts = bodies.flatMap(b => b.parts);
    const whole = new Set(state.parts);
    state.ropes = state.ropes.filter(rope => whole.has(rope.from));
  }

  function fire(state, p) {
    const spec = PIECES[p.type];
    if (!spec.fire || p.ready > state.time || !attached(state, p)) return;
    p.ready = state.time + spec.fire;
    p.swung = state.time;
    const angle = facing(p), ux = Math.cos(angle), uy = Math.sin(angle), body = p.body;
    state.events.push({type: p.type, part: p, x: p.x, y: p.y});
    if (p.type === 'rocket') { p.thrust = state.time + .9; return; }
    if (p.type === 'flail') {
      const toward = Math.sign(state.cores[1 - p.team].x - p.x) || 1;
      for (const rope of state.ropes) if (rope.from === p) { rope.ball.vx += toward * 15; rope.ball.vy -= 15; }
      return;
    }
    const reach = {glove: 3.8, flipper: 2.6, hammer: 3}[p.type], seen = new Set();
    for (const q of state.parts) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (q.body === body || q.team === p.team && q.body.main || d > reach) continue;
      // The mallet comes over the top, so it also catches things above and ahead.
      const lined = p.type === 'hammer' ? aimed(p, q.x, p.y) > .5 && q.y < p.y + 1.5 : aimed(p, q.x, q.y) > .6;
      if (!lined) continue;
      damage(state, q, {glove: 16, flipper: 8, hammer: 34}[p.type]);
      if (seen.has(q.body)) continue;
      seen.add(q.body);
      const heft = Math.min(q.body.mass, 16);
      if (p.type === 'glove') { impulse(q.body, q.x, q.y, ux * 13 * heft, (uy * 13 - 4) * heft); impulse(body, p.x, p.y, -ux * 3 * body.mass, 0); }
      else if (p.type === 'flipper') impulse(q.body, q.x, q.y, ux * 6 * heft, (uy * 6 - 15) * heft);
      else impulse(q.body, q.x, q.y, ux * 4 * heft, 11 * heft);
    }
    if (p.type === 'hammer') impulse(body, p.x, p.y, 0, -3 * body.mass);   // the swing makes it hop
  }

  // ---------- collision ----------
  // Every routine returns contacts [x, y, nx, ny, depth] with the normal pointing from a to b.
  function circles(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, depth = a.r + b.r - d;
    return depth <= 0 ? null : [[a.x + dx / d * a.r, a.y + dy / d * a.r, dx / d, dy / d, depth]];
  }
  function circleBox(a, b) {
    const {c, s} = b.body, dx = a.x - b.x, dy = a.y - b.y, lx = dx * c + dy * s, ly = dy * c - dx * s;
    let px = Math.max(-HALF, Math.min(HALF, lx)), py = Math.max(-HALF, Math.min(HALF, ly)), nx, ny, depth;
    if (px !== lx || py !== ly) {
      const d = Math.hypot(lx - px, ly - py);
      depth = a.r - d;
      if (depth <= 0) return null;
      nx = (px - lx) / d; ny = (py - ly) / d;
    } else if (HALF - Math.abs(lx) < HALF - Math.abs(ly)) {
      nx = -Math.sign(lx) || 1; ny = 0; depth = a.r + HALF - Math.abs(lx); px = -nx * HALF;
    } else {
      nx = 0; ny = -Math.sign(ly) || 1; depth = a.r + HALF - Math.abs(ly); py = -ny * HALF;
    }
    return [[b.x + px * c - py * s, b.y + px * s + py * c, nx * c - ny * s, nx * s + ny * c, depth]];
  }
  const corner = (p, i) => {
    const {c, s} = p.body, x = i & 1 ? HALF : -HALF, y = i & 2 ? HALF : -HALF;
    return [p.x + x * c - y * s, p.y + x * s + y * c];
  };
  function boxes(a, b) {
    let best = Infinity, nx = 0, ny = 0;
    const dx = b.x - a.x, dy = b.y - a.y;
    for (const [ax, ay] of [[a.body.c, a.body.s], [-a.body.s, a.body.c], [b.body.c, b.body.s], [-b.body.s, b.body.c]]) {
      const reach = p => HALF * (Math.abs(ax * p.body.c + ay * p.body.s) + Math.abs(ay * p.body.c - ax * p.body.s));
      const gap = dx * ax + dy * ay, overlap = reach(a) + reach(b) - Math.abs(gap);
      if (overlap <= 0) return null;
      if (overlap < best) { best = overlap; const sign = gap < 0 ? -1 : 1; nx = ax * sign; ny = ay * sign; }
    }
    const extent = p => HALF * (Math.abs(nx * p.body.c + ny * p.body.s) + Math.abs(ny * p.body.c - nx * p.body.s));
    const faceA = a.x * nx + a.y * ny + extent(a), faceB = b.x * nx + b.y * ny - extent(b);
    const found = [];
    for (const [from, into, sign, face] of [[b, a, -1, faceA], [a, b, 1, faceB]]) {
      for (let i = 0; i < 4; i++) {
        const [x, y] = corner(from, i), rx = x - into.x, ry = y - into.y, {c, s} = into.body;
        if (Math.abs(rx * c + ry * s) > HALF + .02 || Math.abs(ry * c - rx * s) > HALF + .02) continue;
        found.push([x, y, nx, ny, Math.min(best, Math.max(0, sign * (x * nx + y * ny - face)))]);
      }
    }
    if (!found.length) return [[a.x + dx / 2, a.y + dy / 2, nx, ny, best]];
    return found.sort((p, q) => q[4] - p[4]).slice(0, 2);
  }
  function touching(a, b) {
    if (a.round) return b.round ? circles(a, b) : circleBox(a, b);
    if (!b.round) return boxes(a, b);
    return circleBox(b, a)?.map(([x, y, nx, ny, depth]) => [x, y, -nx, -ny, depth]) ?? null;
  }
  // Against a flat edge of the arena: normal (nx, ny) points out of the arena, `limit` is where it is.
  function edge(p, nx, ny, limit) {
    if (p.x * nx + p.y * ny + p.r * 1.45 <= limit) return null;
    if (p.round) {
      const depth = p.x * nx + p.y * ny + p.r - limit;
      return depth > 0 ? [[p.x + nx * p.r, p.y + ny * p.r, nx, ny, depth]] : null;
    }
    const found = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = corner(p, i), depth = x * nx + y * ny - limit;
      if (depth > 0) found.push([x, y, nx, ny, depth]);
    }
    return found.length ? found : null;
  }

  // ---------- the step ----------
  // controls: {ownerId: {x, fire}}. Call with any dt; physics runs in fixed substeps.
  function step(state, controls, dt) {
    state.events = [];
    state.owed += Math.min(dt, .1);
    for (const p of state.parts) if (p.owner !== null && controls[p.owner]?.fire) fire(state, p);
    while (state.owed >= SUB) { state.owed -= SUB; substep(state, controls); }
    return state.events;
  }

  const wheelish = p => p.type === 'wheel' || p.type === 'monster';

  function forces(state, controls) {
    for (const body of state.bodies) {
      body.vy += GRAVITY * SUB;
      body.vx *= .9995; body.w *= .998;
    }
    for (const p of state.parts) {
      p.drive = 0;
      if (!attached(state, p)) continue;
      const body = p.body, foe = state.cores[1 - p.team];
      if (p.type === 'balloon') impulse(body, p.x, p.y, 0, -52 * SUB);
      if (p.thrust > state.time) impulse(body, p.x, p.y, Math.cos(facing(p)) * 260 * SUB, Math.sin(facing(p)) * 260 * SUB);
      if (p.type === 'magnet') {
        for (const other of state.bodies) {
          const dx = p.x - other.x, d = Math.hypot(dx, p.y - other.y);
          if (other.team !== p.team && other.main && d < 8 && d > 1) { other.vx += dx / d * 8 * SUB; body.vx -= dx / d * 3 * SUB; }
        }
      }
      if (!wheelish(p) || state.over) continue;
      const stick = controls[p.owner]?.x ?? 0;
      // Charge, then back off for another run-up.
      const auto = (Math.sign(foe.x - state.cores[p.team].x) || 1) * (state.time % 3.6 < 2.7 ? 1 : -.8);
      const want = Math.abs(stick) > .4 ? Math.sign(stick) : auto;
      p.drive = want * (p.type === 'monster' ? 9 : 10);
      p.spin += p.drive * SUB * 2;
      // Spinning wheels in the air tip the bot, which is how a flipped one rolls back.
      if (p.ground < state.time) body.w -= want * 1.4 * SUB;
    }
    // An upturned bot gets a kick after a moment, so nobody lies on their back all round.
    for (const body of state.bodies) {
      if (!body.main || state.over) continue;
      body.stuck = Math.cos(body.a) < .35 && Math.abs(body.w) < 2.5 ? (body.stuck ?? 0) + SUB : 0;
      if (body.stuck > 1.4) {
        body.stuck = 0;
        body.vy -= 11; body.w = -Math.atan2(body.s, body.c) / .85;   // just enough spin to land level
        state.events.push({type: 'hop', x: body.x, y: body.y});
      }
    }
  }

  function contacts(state) {
    const list = [];
    const add = (a, b, found) => {
      for (const [x, y, nx, ny, depth] of found) list.push({a, b, x, y, nx, ny, depth, jn: 0, jt: 0});
    };
    const {parts, walls} = state;
    for (let i = 0; i < parts.length; i++) {
      const a = parts[i];
      for (const [nx, ny, limit] of [[0, 1, FLOOR], [-1, 0, -walls[0]], [1, 0, walls[1]], [0, -1, 0]]) {
        const found = edge(a, nx, ny, limit);
        if (found) add(a, null, found);
      }
      for (let j = i + 1; j < parts.length; j++) {
        const b = parts[j];
        if (a.body === b.body || a.body.anchor?.body === b.body || b.body.anchor?.body === a.body) continue;
        if (Math.abs(a.x - b.x) > 1.45 || Math.abs(a.y - b.y) > 1.45) continue;
        const found = touching(a, b);
        if (found) add(a, b, found);
      }
    }
    return list;
  }

  // Sets up one contact and works out what the crash does.
  function prepare(state, k) {
    const {a, b, nx, ny} = k, A = a.body, B = b?.body;
    k.rax = k.x - A.x; k.ray = k.y - A.y;
    if (B) { k.rbx = k.x - B.x; k.rby = k.y - B.y; }
    const mass = (tx, ty) => {
      let total = A.im + (k.rax * ty - k.ray * tx) ** 2 * A.ii;
      if (B) total += B.im + (k.rbx * ty - k.rby * tx) ** 2 * B.ii;
      return 1 / total;
    };
    k.mn = mass(nx, ny); k.mt = mass(-ny, nx);
    let vx = -(A.vx - A.w * k.ray), vy = -(A.vy + A.w * k.rax);
    if (B) { vx += B.vx - B.w * k.rby; vy += B.vy + B.w * k.rbx; }
    else if (nx) vx -= state.wallSpeed * nx;
    const closing = -(vx * nx + vy * ny);
    // Push overlaps out gently and let hard hits bounce.
    k.target = Math.max(closing > 3 ? closing * .3 : 0, Math.min(3, .18 / SUB * Math.max(0, k.depth - .012)));
    const driver = a.drive && ny > .5 ? a : b?.drive && ny < -.5 ? b : null;
    k.drive = driver ? driver.drive : 0;
    k.mu = driver ? 1.5 : (wheelish(a) || b && wheelish(b)) ? (state.over ? .6 : .15) : B ? .35 : .28;
    k.cap = driver ? 95 * SUB : Infinity;
    if (driver) driver.ground = state.time + .1;

    if (!B) {
      if (ny > .5 && closing > 6) state.events.push({type: 'thud', x: k.x, y: k.y, amount: closing});
      if (closing > 13 && a.hurt <= state.time) { a.hurt = state.time + .25; damage(state, a, (closing - 13) * 3, k.x, k.y); }
      return;
    }
    if (state.over) return;
    const both = [a.hp > 0, b.hp > 0];   // a crash lands on both at once, so neither side goes first
    if (both[0]) strike(state, a, b, closing, k);
    if (both[1]) strike(state, b, a, closing, k);
  }

  // What a does to b on contact.
  function strike(state, a, b, closing, k) {
    const foes = a.team !== b.team || !b.body.main;
    if (!foes) return;
    const live = attached(state, a);
    if (live && a.type === 'saw') damage(state, b, 70 * aimed(a, k.x, k.y) * SUB, k.x, k.y);
    damage(state, b, (state.time > SUDDEN ? 26 : 3) * SUB, k.x, k.y);   // grinding
    if (closing < 3.5 || b.hurt > state.time) return;
    b.hurt = state.time + .2;
    const sharp = live && a.type === 'spike' ? 1 + 3.5 * aimed(a, k.x, k.y) : a.type === 'ball' ? 1.5 : 1;
    const weight = body => body.parts.reduce((mass, p) => mass - (p.type === 'anvil' ? p.m : 0), body.mass);   // dead weight adds no punch
    const heft = Math.max(.7, Math.min(1.5, .5 + .5 * weight(a.body) / weight(b.body)));
    damage(state, b, Math.min(closing - 3, 14) * 5 * sharp * heft, k.x, k.y);
  }

  function solve(state, k) {
    const {a, b, nx, ny, rax, ray, rbx, rby} = k, A = a.body, B = b?.body;
    const relative = (tx, ty) => {
      let vx = -(A.vx - A.w * ray), vy = -(A.vy + A.w * rax);
      if (B) { vx += B.vx - B.w * rby; vy += B.vy + B.w * rbx; }
      else if (nx) vx -= state.wallSpeed * nx;
      return vx * tx + vy * ty;
    };
    const apply = (jx, jy) => {
      A.vx -= jx * A.im; A.vy -= jy * A.im; A.w -= (rax * jy - ray * jx) * A.ii;
      if (B) { B.vx += jx * B.im; B.vy += jy * B.im; B.w += (rbx * jy - rby * jx) * B.ii; }
    };
    const vn = relative(nx, ny);   // against the floor and walls this is how fast a is leaving them
    const jn = Math.max(0, k.jn + (k.target - vn) * k.mn);
    apply(nx * (jn - k.jn), ny * (jn - k.jn));
    k.jn = jn;
    const tx = -ny, ty = nx, vt = relative(tx, ty);
    const limit = Math.min(k.mu * k.jn, k.cap);
    const jt = Math.max(-limit, Math.min(limit, k.jt + (k.drive - vt) * k.mt));
    apply(tx * (jt - k.jt), ty * (jt - k.jt));
    k.jt = jt;
  }

  // The flail's chain only pulls.
  function tether(rope) {
    const A = rope.from.body, B = rope.ball, p = rope.from;
    const dx = B.x - p.x, dy = B.y - p.y, d = Math.hypot(dx, dy);
    if (d <= rope.length || d === 0) return;
    const nx = dx / d, ny = dy / d, rax = p.x - A.x, ray = p.y - A.y;
    const vn = (B.vx - A.vx + A.w * ray) * nx + (B.vy - A.vy - A.w * rax) * ny;
    const mass = 1 / (B.im + A.im + (rax * ny - ray * nx) ** 2 * A.ii);
    const j = Math.max(0, (vn + Math.min(6, (d - rope.length) * 25)) * mass);
    B.vx -= nx * j * B.im; B.vy -= ny * j * B.im;
    impulse(A, p.x, p.y, nx * j, ny * j);
  }

  function substep(state, controls) {
    state.time += SUB;
    if (state.time > SUDDEN) {   // the walls close in so nobody can hide
      const inset = Math.min(11, (state.time - SUDDEN) * .9);
      state.wallSpeed = inset < 11 ? .9 : 0;
      state.walls = [inset, W - inset];
    }
    forces(state, controls);
    const list = contacts(state);
    for (const k of list) prepare(state, k);
    for (let i = 0; i < 8; i++) {
      // Back and forth, so the left-hand bot doesn't always get the first say.
      for (let n = 0; n < list.length; n++) solve(state, list[(i + Math.round(state.time / SUB)) % 2 ? list.length - 1 - n : n]);
      for (const rope of state.ropes) tether(rope);
    }
    for (const body of state.bodies) {
      const speed = Math.hypot(body.vx, body.vy);
      if (speed > 40) { body.vx *= 40 / speed; body.vy *= 40 / speed; }
      body.w = Math.max(-14, Math.min(14, body.w));
      body.x += body.vx * SUB; body.y += body.vy * SUB; body.a += body.w * SUB;
      pose(body);
    }
    if (state.dirty) shatter(state);
    if (!state.over) judge(state);
  }

  function health(state, team) {
    const mine = state.parts.filter(p => p.team === team && p.body.main);
    return {core: Math.max(0, state.cores[team].hp) / state.cores[team].max, body: mine.length / state.total[team]};
  }

  function judge(state) {
    const dead = state.cores.map(c => c.hp <= 0);
    let winner = null;
    if (dead[0] || dead[1]) winner = dead[0] && dead[1] ? -1 : dead[0] ? 1 : 0;
    else if (state.time >= LIMIT) {
      const [a, b] = [0, 1].map(t => { const h = health(state, t); return h.core * 2 + h.body; });
      winner = Math.abs(a - b) < .001 ? -1 : a > b ? 0 : 1;
    }
    if (winner === null) return;
    state.over = true;
    state.winner = winner;   // -1 is a draw
    state.events.push({type: 'over', winner});
  }

  const api = {COLS, ROWS, W, FLOOR, LIMIT, SUDDEN, PIECES, DIRS, newGrid, canPlace, place, prune, deal, createFight, step, health, attached};
  if (typeof module !== 'undefined') module.exports = api;
  else window.brawl = api;
})();
