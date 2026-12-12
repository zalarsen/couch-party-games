'use strict';
// Bedrock Rivals rules, with no drawing, so node can test them. Top-down mine, two teams.
// Walk into rock to drill it, carry ore home to level up, wreck the other team's core.
(() => {
  const TILE = 32, COLS = 39, ROWS = 20, W = COLS * TILE, H = ROWS * TILE, TICK = 1 / 60;
  const MATCH = 300, CORE_HP = 550, GOLEM_COST = 90, MAX_LEVEL = 9, PICK_TIME = 20;
  const OPEN = 0, DIRT = 1, STONE = 2, COPPER = 3, GOLD = 4, CRYSTAL = 5, BEDROCK = 6;
  const BLOCKS = [null, {hp: 30, ore: 0}, {hp: 90, ore: 0}, {hp: 55, ore: 4}, {hp: 110, ore: 10}, {hp: 200, ore: 25}, {hp: Infinity, ore: 0}];
  const BASES = [{x: 2.5 * TILE, y: H / 2}, {x: W - 2.5 * TILE, y: H / 2}];
  const TEAMS = [{name: 'MINT', color: '#67f2d3'}, {name: 'EMBER', color: '#ff9d5c'}];

  const TREES = {
    prospector: {name: 'Prospector', color: '#ffd45c', role: 'Farm faster, carry more',
      perks: [['bag', 'Deep Pockets', 'Carry 25 more ore'], ['drill', 'Diamond Bit', 'Drill 50% faster'], ['fortune', 'Fortune', '+30% ore from rock'], ['courier', 'Courier', 'Faster while carrying']],
      power: ['autodrill', 'Auto Drill', 'Plant a rig that mines for you']},
    raider: {name: 'Raider', color: '#ff6178', role: 'Hunt rivals and smash cores',
      perks: [['edge', 'Honed Pick', '+35% strike damage'], ['lust', 'Second Wind', 'Heal 35 on a takedown'], ['siege', 'Siegebreaker', 'Double damage to cores'], ['fleet', 'Fleetfoot', 'Run 12% faster']],
      power: ['whirl', 'Whirlwind', 'Spin: heavy damage all around']},
    warden: {name: 'Warden', color: '#7abaff', role: 'Outlast and protect',
      perks: [['skin', 'Iron Skin', '+45 health'], ['thorns', 'Thorns', 'Attackers take 30% back'], ['mason', 'Mason', 'Banking ore repairs your core'], ['forge', 'Golemsmith', 'Your golems are much tougher']],
      power: ['turret', 'Turret', 'Build a sentry (two at once)']},
    sapper: {name: 'Sapper', color: '#c58cff', role: 'Blow open new routes',
      perks: [['blast', 'Packed Charge', 'Bigger, harder blasts'], ['quick', 'Quickstep', 'Dash recharges faster'], ['ram', 'Battering Ram', 'Dash smashes through rock'], ['salvage', 'Salvage', 'Blasted ore goes in your bag']],
      power: ['mega', 'Mega Bomb', 'A huge blast that levels rock']},
  };
  const PERKS = Object.fromEntries(Object.entries(TREES).flatMap(([tree, t]) => t.perks.map(([id, name, text]) => [id, {id, name, text, tree}])));

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const emit = (state, type, extra) => state.events.push({type, ...extra});
  const cellAt = (x, y) => Math.floor(y / TILE) * COLS + Math.floor(x / TILE);
  const centre = i => ({x: (i % COLS + .5) * TILE, y: (Math.floor(i / COLS) + .5) * TILE});

  // The left half is rolled and mirrored, so both teams get the same mine.
  function makeMap(random) {
    const grid = new Uint8Array(COLS * ROWS), half = (COLS - 1) / 2;
    const ridges = [6, 13], gapA = 6 + Math.floor(random() * 3), gapB = 13 + Math.floor(random() * 3);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c <= half; c++) {
      const depth = c / half, roll = random();
      let t = roll < .14 ? OPEN : DIRT;
      if (roll > .80 - depth * .06) t = STONE;
      if (random() < .07 + depth * .07) t = COPPER;
      if (depth > .45 && random() < .06 * depth) t = GOLD;
      if (depth > .85 && random() < .16) t = CRYSTAL;
      // Bedrock ridges make three lanes, with a way through near each end.
      if (ridges.includes(r) && c > 7 && c < half - 1 && c !== gapA && c !== gapB) t = BEDROCK;
      if (r === 0 || r === ROWS - 1 || c === 0) t = BEDROCK;
      if (c < 6 && Math.abs(r - (ROWS - 1) / 2) < 3.6 && c > 0) t = OPEN;
      // A starter seam by each base.
      if (c === 7 && (r === 8 || r === 11)) t = COPPER;
      grid[r * COLS + c] = grid[r * COLS + COLS - 1 - c] = t;
    }
    return grid;
  }

  function create(players, {random = Math.random} = {}) {
    const state = {random, time: 0, left: MATCH, over: false, winner: null, events: [], grid: makeMap(random), damage: new Float32Array(COLS * ROWS),
      regrow: new Map(), players: [], golems: [], rigs: [], turrets: [], bombs: [], drops: [], motherlode: 75, nextId: 1,
      teams: [0, 1].map(() => ({core: CORE_HP, banked: 0, golem: 0, shot: 0, golemHp: 0}))};
    state.original = state.grid.slice();
    players.forEach(p => addPlayer(state, p));
    // At least two a side, and even teams.
    const size = () => [0, 1].map(s => state.players.filter(p => p.side === s).length);
    while (size()[0] !== size()[1] || size()[0] < 2) {
      const [a, b] = size();
      addPlayer(state, {id: 'cpu' + state.players.length, cpu: true, side: a <= b ? 0 : 1});
    }
    return state;
  }

  function addPlayer(state, {id, cpu = false, side}) {
    if (side === undefined) side = Number(state.players.filter(p => p.side === 0).length > state.players.filter(p => p.side === 1).length);
    const slot = state.players.filter(p => p.side === side).length;
    const bias = Object.keys(TREES)[(slot + side * 0 + Math.floor((state.mapBias ??= state.random() * 4))) % 4];
    const p = {id, cpu, side, slot, x: 0, y: 0, vx: 0, vy: 0, fx: side ? -1 : 1, fy: 0, hp: 100, bag: 0, xp: 0, level: 1, perks: [], offer: null, offerAt: 0, picks: 0,
      down: 0, safe: 0, swing: 0, dash: 0, dashing: 0, power: 0, held: {}, mining: -1, stall: 0, bias, plan: null, path: [], think: 0,
      stats: {mined: 0, banked: 0, kos: 0, deaths: 0, core: 0}};
    place(p);
    state.players.push(p);
    return p;
  }

  function place(p) {
    const base = BASES[p.side];
    p.x = base.x + (p.side ? -1 : 1) * TILE * 1.6;
    p.y = base.y + ((p.slot % 4) - 1.5) * TILE * 1.1;
    p.vx = p.vy = 0;
    p.safe = 2;
  }

  // ---------- builds ----------
  const has = (p, perk) => p.perks.includes(perk);
  const treeCount = (p, tree) => p.perks.filter(id => PERKS[id].tree === tree).length;
  const topTree = p => {   // first tree with the most picks; no sort, this runs every frame
    let best = null, most = -1;
    for (const id in TREES) { const n = treeCount(p, id); if (n > most) { best = id; most = n; } }
    return best;
  };
  const title = p => p.perks.length ? TREES[topTree(p)].name : 'Rookie';
  // Three picks in one tree swaps the basic bomb for that tree's power.
  const powerOf = p => {
    const tree = topTree(p);
    return treeCount(p, tree) >= 3 ? TREES[tree].power : ['bomb', 'Bomb', 'Blow up rock and rivals'];
  };
  const maxHp = p => 100 + (p.level - 1) * 6 + (has(p, 'skin') ? 45 : 0);
  const capacity = p => 30 + (has(p, 'bag') ? 25 : 0);
  const nextXp = p => 18 + (p.level - 1) * 12;
  const speed = p => 138 * (has(p, 'fleet') ? 1.12 : 1) * (p.bag ? (has(p, 'courier') ? 1.18 : 1 - Math.min(.18, p.bag / capacity(p) * .18)) : 1);
  const drillPower = p => 80 * (has(p, 'drill') ? 1.5 : 1) * (1 + (p.level - 1) * .06);
  const strikeDamage = p => 20 * (has(p, 'edge') ? 1.35 : 1) * (1 + (p.level - 1) * .07);

  function offer(state, p) {
    if (p.offer || !p.picks) return;
    const open = Object.values(PERKS).filter(k => !p.perks.includes(k.id));
    const cards = [];
    const draw = pool => {
      const weighted = pool.filter(k => !cards.some(c => c.tree === k.tree)).flatMap(k => Array(1 + treeCount(p, k.tree) * 2).fill(k));
      if (weighted.length) cards.push(weighted[Math.floor(state.random() * weighted.length)]);
    };
    // Always offer the next step on the path you have started.
    if (p.perks.length) draw(open.filter(k => k.tree === topTree(p)));
    while (cards.length < 3 && open.some(k => !cards.some(c => c.tree === k.tree))) draw(open);
    p.offer = cards.map(k => k.id);
    p.offerAt = state.time + PICK_TIME;
  }

  function choose(state, p, index) {
    const id = p.offer?.[index];
    if (!id) return false;
    const before = powerOf(p)[0];
    p.perks.push(id);
    p.offer = null;
    p.picks--;
    if (id === 'skin') p.hp += 45;
    emit(state, 'perk', {player: p, perk: id});
    if (powerOf(p)[0] !== before) { p.power = 0; emit(state, 'power', {player: p, power: powerOf(p)}); }
    offer(state, p);
    return true;
  }

  function bank(state, p) {
    if (!p.bag) return;
    const team = state.teams[p.side], amount = p.bag;
    p.bag = 0;
    p.stats.banked += amount;
    team.banked += amount;
    team.golem += amount;
    if (has(p, 'mason')) team.core = Math.min(CORE_HP, team.core + amount * .6);
    p.xp += amount;
    emit(state, 'bank', {player: p, amount});
    while (p.level < MAX_LEVEL && p.xp >= nextXp(p)) {
      p.xp -= nextXp(p);
      p.level++;
      p.picks++;
      p.hp = Math.min(maxHp(p), p.hp + 25);
      emit(state, 'level', {player: p});
    }
    offer(state, p);
    while (team.golem >= GOLEM_COST) {
      team.golem -= GOLEM_COST;
      const base = BASES[p.side];
      const hp = 140 * (state.players.some(o => o.side === p.side && has(o, 'forge')) ? 1.8 : 1) + state.time * .5;
      state.golems.push({id: state.nextId++, side: p.side, x: base.x + (p.side ? -1 : 1) * TILE * 2.4, y: base.y, hp, maxHp: hp, swing: 0, path: [], think: 0});
      emit(state, 'golem', {side: p.side});
    }
  }

  // ---------- the rock ----------
  const solid = (state, x, y) => x < 0 || y < 0 || x >= W || y >= H || state.grid[cellAt(x, y)] !== OPEN;

  // Returns true if the block broke.
  function drill(state, cell, amount, p, quiet) {
    const type = state.grid[cell];
    if (type === OPEN || type === BEDROCK) return false;
    state.damage[cell] += amount;
    if (state.damage[cell] < BLOCKS[type].hp) return false;
    state.damage[cell] = 0;
    state.grid[cell] = OPEN;
    let ore = BLOCKS[type].ore;
    if (ore && p) ore = Math.round(ore * (has(p, 'fortune') ? 1.3 : 1));
    if (ore) {
      const taken = p ? Math.min(ore, capacity(p) - p.bag) : 0;
      if (p) { p.bag += taken; p.stats.mined += taken; }
      if (ore - taken > 0) dropOre(state, centre(cell), ore - taken);
    }
    // Veins come back, so there is always something to farm.
    if (state.original[cell] >= COPPER) state.regrow.set(cell, state.time + (state.original[cell] === CRYSTAL ? 50 : 32));
    emit(state, 'break', {cell, block: type, ore, player: p, quiet});
    return true;
  }
  function dropOre(state, at, amount) {
    state.drops.push({id: state.nextId++, x: at.x, y: at.y, amount, life: 30});
  }

  function walk(state, body, dx, dy, radius) {
    let blocked = -1;
    for (const [axis, amount] of [['x', dx], ['y', dy]]) {
      if (!amount) continue;
      const next = body[axis] + amount, lead = next + Math.sign(amount) * radius;
      const probes = [-radius * .75, 0, radius * .75].map(side => axis === 'x' ? [lead, body.y + side] : [body.x + side, lead]);
      const hit = probes.filter(([x, y]) => solid(state, x, y));
      if (!hit.length) { body[axis] = next; continue; }
      const middle = hit.length > 1 || hit[0] === probes[1];
      if (hit[0][0] >= 0 && hit[0][0] < W && hit[0][1] >= 0 && hit[0][1] < H) blocked = cellAt(...(hit.find(h => h === probes[1]) ?? hit[0]));
      // Only a corner is catching: slide round it, so one-tile tunnels are easy to enter.
      if (!middle) {
        const other = axis === 'x' ? 'y' : 'x', away = hit[0] === probes[0] ? 1 : -1;
        const slid = {x: body.x, y: body.y};
        slid[other] += away * Math.abs(amount) * .8;
        if (!solid(state, slid.x, slid.y)) body[other] = slid[other];
      }
    }
    return blocked;
  }

  // ---------- fighting ----------
  const foes = (state, side) => [...state.players.filter(p => p.side !== side && !p.down), ...state.golems.filter(g => g.side !== side),
    ...state.turrets.filter(t => t.side !== side), ...state.rigs.filter(r => r.side !== side)];

  function hurt(state, target, amount, by, from) {
    if (target.hp <= 0 || target.down || target.safe > 0) return;
    if (has(target.perks ? target : {perks: []}, 'thorns') && by?.perks && by !== target) {
      by.hp -= amount * .3;
      if (by.hp <= 0) kill(state, by, target);
    }
    target.hp -= amount;
    emit(state, 'hit', {x: target.x, y: target.y, amount: Math.round(amount), side: target.side});
    if (from && target.perks) {
      const d = Math.max(1, dist(target, from));
      walk(state, target, (target.x - from.x) / d * 9, (target.y - from.y) / d * 9, 11);
    }
    if (target.hp <= 0 && target.perks) kill(state, target, by);
  }

  function kill(state, p, by) {
    if (p.down) return;
    if (p.bag) { dropOre(state, p, p.bag); p.bag = 0; }
    p.down = 4 + p.level * .35;
    p.hp = 0;
    p.stats.deaths++;
    p.mining = -1;
    if (by?.stats) {
      by.stats.kos++;
      by.xp += 6;
      if (has(by, 'lust')) by.hp = Math.min(maxHp(by), by.hp + 35);
    }
    emit(state, 'ko', {player: p, by});
  }

  function hurtCore(state, side, amount, by) {
    if (state.over) return;
    // The last minute is overtime: cores crack twice as fast.
    if (state.left <= 60) amount *= 2;
    state.teams[side].core -= amount;
    if (by) by.stats.core += amount;
    emit(state, 'coreHit', {side, amount});
    if (state.teams[side].core <= 0) { state.teams[side].core = 0; finish(state, 1 - side); }
  }

  function swing(state, p, damage, reach, arc) {
    let landed = false;
    for (const target of foes(state, p.side)) {
      const d = dist(p, target);
      if (d > reach + 10) continue;
      if (arc < Math.PI && d > 14 && ((target.x - p.x) * p.fx + (target.y - p.y) * p.fy) / d < Math.cos(arc)) continue;
      hurt(state, target, damage, p, p);
      landed = true;
    }
    const core = BASES[1 - p.side];
    if (dist(p, core) < reach + 30) {
      hurtCore(state, 1 - p.side, damage * (has(p, 'siege') ? 1 : .5), p);
      landed = true;
    }
    return landed;
  }

  function blast(state, x, y, radius, damage, side, owner) {
    emit(state, 'blast', {x, y, radius});
    for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) {
      if (Math.hypot((c + .5) * TILE - x, (r + .5) * TILE - y) < radius) drill(state, r * COLS + c, 120, owner && has(owner, 'salvage') ? owner : null, true);
    }
    for (const target of foes(state, side)) if (dist(target, {x, y}) < radius + 8) hurt(state, target, damage, owner, {x, y});
    if (dist({x, y}, BASES[1 - side]) < radius + 26) hurtCore(state, 1 - side, damage * (owner && has(owner, 'siege') ? 1.4 : .7), owner);
  }

  function usePower(state, p) {
    if (p.power > 0) return false;
    const [kind] = powerOf(p);
    const big = has(p, 'blast') ? 1.3 : 1;
    if (kind === 'bomb' || kind === 'mega') {
      const mega = kind === 'mega';
      state.bombs.push({x: p.x + p.fx * 20, y: p.y + p.fy * 20, fuse: 1.1, side: p.side, owner: p, radius: (mega ? 110 : 62) * big, damage: (mega ? 95 : 45) * big});
      p.power = mega ? 14 : 9;
    } else if (kind === 'whirl') {
      swing(state, p, strikeDamage(p) * 2.4, 74, Math.PI);
      p.power = 8;
    } else if (kind === 'turret') {
      const mine = state.turrets.filter(t => t.owner === p);
      if (mine.length >= 2) state.turrets.splice(state.turrets.indexOf(mine[0]), 1);
      state.turrets.push({x: p.x, y: p.y, side: p.side, owner: p, hp: 90, shot: 0});
      p.power = 10;
    } else {
      state.rigs = state.rigs.filter(r => r.owner !== p);
      state.rigs.push({x: p.x, y: p.y, side: p.side, owner: p, hp: 70, life: 25, tick: 0});
      p.power = 18;
    }
    emit(state, 'use', {player: p, kind});
    return true;
  }

  // ---------- one player ----------
  function stepPlayer(state, p, input) {
    if (p.down) {
      p.down -= TICK;
      if (p.down <= 0) { p.down = 0; p.hp = maxHp(p); place(p); emit(state, 'respawn', {player: p}); }
      return;
    }
    for (const key of ['safe', 'swing', 'dash', 'dashing', 'power']) p[key] = Math.max(0, p[key] - TICK);
    const pressed = key => input[key] && !p.held[key];
    const press = {dash: pressed('dash'), power: pressed('power')};
    p.held = {dash: Boolean(input.dash), power: Boolean(input.power)};
    if (input.pick >= 0) choose(state, p, input.pick);
    let x = clamp(input.x || 0, -1, 1), y = clamp(input.y || 0, -1, 1);
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    if (length > .2) { const n = Math.hypot(x, y); p.fx = x / n; p.fy = y / n; }
    else x = y = 0;

    if (press.dash && !p.dash) {
      p.dashing = .16;
      p.dash = has(p, 'quick') ? 1.8 : 3;
      emit(state, 'dash', {player: p});
    }
    const pace = p.dashing ? 470 : speed(p);
    const mx = p.dashing ? p.fx : x, my = p.dashing ? p.fy : y;
    const blocked = walk(state, p, mx * pace * TICK, my * pace * TICK, 11);
    if (p.dashing && blocked >= 0 && has(p, 'ram')) drill(state, blocked, 999, p);
    // Walking into rock drills it. Whatever you face is the target, so there is no dig button.
    p.mining = -1;
    if ((x || y) && !p.dashing) {
      const ahead = cellAt(clamp(p.x + p.fx * 19, 0, W - 1), clamp(p.y + p.fy * 19, 0, H - 1));
      const target = blocked >= 0 ? blocked : state.grid[ahead] !== OPEN ? ahead : -1;
      if (target >= 0 && state.grid[target] !== BEDROCK) {
        p.mining = target;
        drill(state, target, drillPower(p) * TICK, p);
      }
    }
    if (input.strike && !p.swing) {
      // Strikes turn toward the nearest thing in reach, so thumbs do not have to aim.
      const near = [...foes(state, p.side), BASES[1 - p.side]].filter(t => dist(t, p) < 62).sort((a, b) => dist(a, p) - dist(b, p))[0];
      if (near) { const d = Math.max(1, dist(near, p)); p.fx = (near.x - p.x) / d; p.fy = (near.y - p.y) / d; }
      p.swing = .45;
      const landed = swing(state, p, strikeDamage(p), 38, 1.25);
      emit(state, 'swing', {player: p, landed});
    }
    if (press.power) usePower(state, p);

    const home = BASES[p.side];
    if (dist(p, home) < TILE * 2.4) {
      p.hp = Math.min(maxHp(p), p.hp + 30 * TICK);
      bank(state, p);
    }
    for (const d of state.drops) {
      if (d.amount > 0 && dist(d, p) < 20 && p.bag < capacity(p)) {
        const take = Math.min(d.amount, capacity(p) - p.bag);
        d.amount -= take;
        p.bag += take;
        emit(state, 'pickup', {player: p, amount: take});
      }
    }
    if (p.offer && state.time >= p.offerAt) choose(state, p, 0);
  }

  // ---------- paths and CPU players ----------
  // Cheapest route to a cell, counting rock as slow rather than closed.
  const cost = new Float32Array(COLS * ROWS), back = new Int16Array(COLS * ROWS);
  function route(state, from, to) {
    cost.fill(Infinity); back.fill(-1);
    // Binary min-heap of [price, cell]: the old linear scan made every path search quadratic.
    const heap = [[0, from]];
    const push = item => { let i = heap.push(item) - 1; while (i) { const up = (i - 1) >> 1; if (heap[up][0] <= item[0]) break; heap[i] = heap[up]; i = up; } heap[i] = item; };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let child = 2 * i + 1;
          if (child >= heap.length) break;
          if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++;
          if (heap[child][0] >= last[0]) break;
          heap[i] = heap[child]; i = child;
        }
        heap[i] = last;
      }
      return top;
    };
    cost[from] = 0;
    while (heap.length) {
      const [c, cell] = pop();
      if (cell === to) break;
      if (c > cost[cell]) continue;
      for (const next of [cell - 1, cell + 1, cell - COLS, cell + COLS]) {
        if (next < 0 || next >= COLS * ROWS || state.grid[next] === BEDROCK) continue;
        const price = c + 1 + (state.grid[next] ? BLOCKS[state.grid[next]].hp / 30 : 0);
        if (price < cost[next]) { cost[next] = price; back[next] = cell; push([price, next]); }
      }
    }
    const path = [];
    for (let at = to; at !== from && at >= 0; at = back[at]) path.push(at);
    return path.reverse();
  }

  function follow(state, body, goal) {
    if (body.think <= 0 || !body.path.length) {
      body.think = .5 + state.random() * .3;
      const to = cellAt(clamp(goal.x, TILE, W - TILE), clamp(goal.y, TILE, H - TILE));
      body.path = route(state, cellAt(body.x, body.y), to);
    }
    while (body.path.length && dist(centre(body.path[0]), body) < 9) body.path.shift();
    const next = body.path.length ? centre(body.path[0]) : goal;
    const d = Math.max(1, dist(next, body));
    return {x: (next.x - body.x) / d, y: (next.y - body.y) / d};
  }

  function nearestOre(state, p) {
    let best = null, score = Infinity;
    for (let i = 0; i < state.grid.length; i++) {
      const type = state.grid[i];
      if (type < COPPER || type > CRYSTAL) continue;
      const at = centre(i);
      // Stay on your own side unless built to roam.
      const deep = (at.x - W / 2) * (p.side ? -1 : 1);
      const value = (dist(at, p) + (deep > 40 ? 260 : 0)) / Math.sqrt(BLOCKS[type].ore) * (.8 + (i * 7 % 11) / 25 + p.slot * .02);
      if (value < score) { score = value; best = at; }
    }
    return best;
  }

  function think(state, p) {
    const idle = {x: 0, y: 0, strike: false, dash: false, power: false, pick: -1};
    if (p.down) return idle;
    p.think -= TICK;
    const out = {...idle};
    if (p.offer && state.time > p.offerAt - PICK_TIME + 1) {
      const liked = p.offer.findIndex(id => PERKS[id].tree === p.bias);
      out.pick = liked >= 0 ? liked : 0;
    }
    const home = BASES[p.side], theirs = BASES[1 - p.side];
    const near = foes(state, p.side).filter(t => dist(t, p) < 120).sort((a, b) => dist(a, p) - dist(b, p))[0];
    const raiders = state.players.some(o => o.side !== p.side && !o.down && dist(o, home) < 260) || state.golems.some(g => g.side !== p.side && dist(g, home) < 300);
    const full = p.bag >= capacity(p) * ({prospector: .85, raider: .45, warden: .6, sapper: .6}[p.bias]);
    const wantsFight = p.bias === 'raider' ? p.level >= 2 : state.time > (p.bias === 'sapper' ? 90 : 160) && p.level >= 3;
    let goal;
    if (full || p.hp < maxHp(p) * .3) goal = home;
    else if (raiders && (p.bias === 'warden' || p.slot === 1)) goal = near ?? {x: home.x + (p.side ? -3 : 3) * TILE, y: home.y};
    else if (wantsFight) goal = near && dist(near, p) < 90 ? near : theirs;
    else {
      const drop = state.drops.find(d => dist(d, p) < 150);
      if (!p.plan || state.random() < .02 || state.grid[cellAt(p.plan.x, p.plan.y)] === OPEN) p.plan = nearestOre(state, p);
      goal = drop ?? p.plan ?? theirs;
    }
    const move = follow(state, p, goal);
    out.x = move.x; out.y = move.y;
    const target = near && dist(near, p) < 46 ? near : dist(p, theirs) < 60 ? theirs : null;
    out.strike = Boolean(target);
    const [kind] = powerOf(p);
    if (!p.power) {
      out.power = kind === 'autodrill' ? Boolean(goal === p.plan && dist(p, goal) < 60)
        : kind === 'turret' ? dist(p, home) < 220 && raiders || Boolean(near)
          : Boolean(near && dist(near, p) < 55) || dist(p, theirs) < 80;
    }
    out.dash = !p.dash && ((near && dist(near, p) < 90 && p.hp < maxHp(p) * .4) || (wantsFight && near && dist(near, p) > 55));
    return out;
  }

  // ---------- everything else ----------
  function stepWorld(state) {
    for (const g of state.golems) {
      g.swing -= TICK;
      g.think -= TICK;
      const theirs = BASES[1 - g.side];
      const victim = foes(state, g.side).find(t => dist(t, g) < 36);
      const atCore = dist(g, theirs) < 52;
      if (victim || atCore) {
        if (g.swing <= 0) {
          g.swing = 1;
          if (victim) hurt(state, victim, 16, null, g);
          else hurtCore(state, 1 - g.side, 14);
        }
        continue;
      }
      const move = follow(state, g, theirs);
      const blocked = walk(state, g, move.x * 40 * TICK, move.y * 40 * TICK, 12);
      if (blocked >= 0) drill(state, blocked, 55 * TICK, null, true);
    }
    state.golems = state.golems.filter(g => g.hp > 0);
    for (const t of state.turrets) {
      t.shot -= TICK;
      if (t.shot > 0) continue;
      const target = foes(state, t.side).find(o => dist(o, t) < 150);
      if (target) { t.shot = .7; emit(state, 'zap', {x: t.x, y: t.y, tx: target.x, ty: target.y, side: t.side}); hurt(state, target, 11, t.owner); }
    }
    state.turrets = state.turrets.filter(t => t.hp > 0);
    for (const r of state.rigs) {
      r.life -= TICK;
      r.tick -= TICK;
      if (r.tick > 0) continue;
      r.tick = 2;
      state.teams[r.side].golem += 4;
      r.owner.stats.banked += 4;
      r.owner.xp += 4;
      if (r.owner.level < MAX_LEVEL && r.owner.xp >= nextXp(r.owner)) {
        r.owner.xp -= nextXp(r.owner);
        r.owner.level++;
        r.owner.picks++;
        emit(state, 'level', {player: r.owner});
        offer(state, r.owner);
      }
      emit(state, 'rig', {x: r.x, y: r.y});
    }
    state.rigs = state.rigs.filter(r => r.hp > 0 && r.life > 0);
    for (const [side, team] of state.teams.entries()) {
      team.shot -= TICK;
      if (team.shot > 0) continue;
      const target = foes(state, side).find(o => dist(o, BASES[side]) < 150);
      if (target) { team.shot = .6; emit(state, 'zap', {x: BASES[side].x, y: BASES[side].y, tx: target.x, ty: target.y, side}); hurt(state, target, 10); }
    }
    for (const b of state.bombs) if ((b.fuse -= TICK) <= 0) blast(state, b.x, b.y, b.radius, b.damage, b.side, b.owner);
    state.bombs = state.bombs.filter(b => b.fuse > 0);
    for (const d of state.drops) d.life -= TICK;
    state.drops = state.drops.filter(d => d.amount > 0 && d.life > 0);
    for (const [cell, at] of state.regrow) {
      if (state.time < at) continue;
      const c = centre(cell);
      if (state.players.some(p => dist(p, c) < 40) || state.golems.some(g => dist(g, c) < 40)) continue;
      state.grid[cell] = state.original[cell];
      state.damage[cell] = 0;
      state.regrow.delete(cell);
    }
    // Every so often a crystal motherlode surfaces in the middle and both teams get told.
    if ((state.motherlode -= TICK) <= 0) {
      state.motherlode = 75;
      const row = 3 + Math.floor(state.random() * (ROWS - 6)), mid = (COLS - 1) / 2;
      for (const [dc, dr] of [[0, 0], [-1, 0], [1, 0], [0, 1], [0, -1]]) {
        const cell = (row + dr) * COLS + mid + dc;
        if (state.grid[cell] !== BEDROCK && !state.players.some(p => dist(p, centre(cell)) < 30)) { state.grid[cell] = CRYSTAL; state.damage[cell] = 0; }
      }
      emit(state, 'motherlode', {x: (mid + .5) * TILE, y: (row + .5) * TILE});
    }
  }

  function finish(state, winner) {
    if (state.over) return;
    state.over = true;
    state.winner = winner;
    emit(state, 'over', {winner});
  }

  function step(state, inputs = {}) {
    state.events = [];
    if (state.over) return state.events;
    state.time += TICK;
    state.left = Math.max(0, MATCH - state.time);
    for (const p of state.players) stepPlayer(state, p, inputs[p.id] ?? think(state, p));
    stepWorld(state);
    if (!state.over && state.left <= 0) {
      const [a, b] = state.teams;
      finish(state, a.core !== b.core ? Number(b.core > a.core) : a.banked !== b.banked ? Number(b.banked > a.banked) : null);
    }
    return state.events;
  }

  const api = {create, addPlayer, step, think, choose, bank, drill, blast, usePower, kill, route, TREES, PERKS, BASES, TEAMS, BLOCKS,
    TILE, COLS, ROWS, W, H, TICK, MATCH, CORE_HP, GOLEM_COST, MAX_LEVEL, OPEN, DIRT, STONE, COPPER, GOLD, CRYSTAL, BEDROCK,
    maxHp, capacity, nextXp, powerOf, title, topTree, cellAt, centre};
  if (typeof module !== 'undefined') module.exports = api;
  else window.bedrock = api;
})();
