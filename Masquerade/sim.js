'use strict';
// Masquerade rules, with no drawing, so node can test them. There are always exactly 40 guests,
// each in a unique costume. Players are hunters who secretly steer one of them; everyone else
// (and every CPU hunter) walks with the same movement code, so nothing gives a player away.
(() => {
  const TICK = 1 / 60, SPEED = 1.7, HALF_W = 13, HALF_D = 8.5;
  const REACH = 1.45, CHARGE = 8 * 60, BRIEF = 15 * 60, MIDNIGHT = 45 * 60, DWELL = 100, EXPOSED = 5 * 60, FAINT = 4 * 60;
  // You always know your mark's coat to start, and each errand adds a clue.
  const POINTS = [8, 7, 6, 5];   // for striking your mark with 0, 1, 2 or 3 clues
  const COATS = [['Crimson', '#d63a52'], ['Teal', '#1fb5a6'], ['Gold', '#e8b33a'], ['Violet', '#8a5cf0'], ['Ivory', '#efe6d2']];
  const HATS = ['Top hat', 'Plume', 'Tiara', 'Tricorn'];
  const MASKS = [['White mask', '#ffffff'], ['Black mask', '#17121f']];

  // Errand spots. `solid` is the furniture nobody walks through; errands count anywhere within `r`.
  const STATIONS = [
    {name: 'Fountain', x: 0, z: 0, solid: 1.7, r: 3.1},
    {name: 'Piano', x: -10, z: -5.6, solid: 1.25, r: 2.7},
    {name: 'Banquet', x: 10, z: -5.6, solid: 1.4, r: 2.8},
    {name: 'Fortune Teller', x: -10, z: 5.4, solid: 1.1, r: 2.6},
    {name: 'Portrait', x: 10, z: 5.4, solid: .8, r: 2.5},
    {name: 'Dance Floor', x: 0, z: -5.8, solid: 0, r: 2.4},
  ];
  const PILLARS = [{x: -5.2, z: 0, solid: .6}, {x: 5.2, z: 0, solid: .6}, {x: -4, z: 5.8, solid: .6}, {x: 4, z: 5.8, solid: .6}];
  const SOLIDS = [...STATIONS, ...PILLARS].filter(o => o.solid);

  const LEVELS = {
    easy: {nerve: .25, wait: 120, need: 3, grace: 40},
    normal: {nerve: .4, wait: 80, need: 2, grace: 25},
    hard: {nerve: .9, wait: 20, need: 1, grace: 5},
  };

  const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));
  const pick = (state, list) => list[Math.floor(state.random() * list.length)];
  const between = (state, a, b) => a + Math.floor(state.random() * (b - a));
  function emit(state, type, extra) { state.events.push({type, ...extra}); }
  const costumeText = c => `${COATS[c.coat][0]} coat, ${HATS[c.hat].toLowerCase()}, ${MASKS[c.mask][0].toLowerCase()}`;

  function openSpot(state) {
    for (let tries = 0; ; tries++) {
      const x = (state.random() * 2 - 1) * (HALF_W - 1), z = (state.random() * 2 - 1) * (HALF_D - 1);
      if (tries > 40 || (SOLIDS.every(o => Math.hypot(x - o.x, z - o.z) > o.solid + .7)
        && (state.guests ?? []).every(g => Math.hypot(x - g.x, z - g.z) > .9))) return {x, z};
    }
  }

  const stationSpot = (state, i) => {
    const s = STATIONS[i], a = state.random() * Math.PI * 2, d = s.solid + .6 + state.random() * (s.r - s.solid - .8);
    return {x: clamp(s.x + Math.cos(a) * d, HALF_W - .5), z: clamp(s.z + Math.sin(a) * d, HALF_D - .5)};
  };

  function create(players, {random = Math.random, length = 150, level = 'normal', hunters = 4} = {}) {
    const state = {random, level: LEVELS[level], tick: 0, phase: 'brief', left: length * 60, began: length * 60, midnight: false, events: [], hunters: []};
    const costumes = [];
    for (let coat = 0; coat < COATS.length; coat++) for (let hat = 0; hat < HATS.length; hat++) for (let mask = 0; mask < MASKS.length; mask++) costumes.push({coat, hat, mask});
    state.guests = [];
    for (const [id, costume] of costumes.entries()) {
      const at = openSpot(state);
      state.guests.push({id, ...at, dir: state.random() * Math.PI * 2, vx: 0, vz: 0, costume, owner: null,
        goal: null, wait: between(state, 0, 90), patience: 0, bow: 0, down: 0, lunge: 0, exposed: 0});
    }
    players.forEach(p => addHunter(state, p));
    const wanted = Math.max(hunters, players.length);
    for (let i = state.hunters.length; i < wanted; i++) addHunter(state, {id: 'cpu' + i, cpu: true});
    state.hunters.forEach(h => newMark(state, h));
    return state;
  }

  function freeBody(state, not) {
    const free = state.guests.filter(g => !g.owner && !g.down && g !== not);
    return free.length ? pick(state, free) : state.guests.find(g => !g.owner && g !== not);
  }

  function addHunter(state, {id, cpu = false}) {
    const body = freeBody(state);
    const hunter = {id, cpu, body, mark: null, clues: 0, order: ['coat', 'hat', 'mask'], errand: 0, dwell: 0, score: 0,
      charge: 0, vanish: 1, held: {}, trail: [], react: 0, stats: {strikes: 0, wrong: 0, errands: 0, caught: 0, blind: 0}};
    body.owner = hunter;
    body.goal = null;
    state.hunters.push(hunter);
    newErrand(state, hunter);
    if (state.tick) newMark(state, hunter);
    return hunter;
  }

  function newErrand(state, h) {
    const near = STATIONS.findIndex(s => Math.hypot(h.body.x - s.x, h.body.z - s.z) < s.r + .5);
    do h.errand = Math.floor(state.random() * STATIONS.length); while (h.errand === near || h.errand === h.last);
    h.last = h.errand;
    h.dwell = 0;
    h.body.goal = null;
  }

  function newMark(state, h) {
    const others = state.hunters.filter(o => o !== h && o !== h.mark);
    // Prefer someone nobody else is chasing.
    const free = others.filter(o => state.hunters.every(x => x === h || x.mark !== o));
    h.mark = pick(state, free.length ? free : others.length ? others : state.hunters.filter(o => o !== h));
    h.order = ['coat', ...['hat', 'mask'].sort(() => state.random() - .5)];
    h.clues = 1;
  }

  // The mark's traits this hunter has learned so far.
  function known(h) {
    return Object.fromEntries(h.order.slice(0, h.clues).map(trait => [trait, h.mark.body.costume[trait]]));
  }
  const matches = (h, guest) => Object.entries(known(h)).every(([trait, value]) => guest.costume[trait] === value);

  // Move control to another guest, so nobody on the shared screen sees anything change.
  function swapBody(state, h) {
    const next = freeBody(state, h.body);
    h.body.owner = null;
    h.body.exposed = 0;
    h.body.goal = null;
    next.owner = h;
    next.goal = null;
    h.body = next;
    h.trail.push(null);
    // Whoever was hunting them starts again: the costume they were learning is gone.
    for (const other of state.hunters) {
      if (other.mark !== h || other.clues <= 1) continue;
      other.clues = 1;
      emit(state, 'lost', {by: other});
    }
  }

  // Steering shared by everyone who walks on their own: head for a goal, round the furniture.
  function steer(g) {
    if (!g.goal) return {x: 0, z: 0};
    let dx = g.goal.x - g.x, dz = g.goal.z - g.z;
    const d = Math.hypot(dx, dz);
    if (d < .35) { g.goal = null; return {x: 0, z: 0}; }
    dx /= d; dz /= d;
    for (const o of SOLIDS) {
      const px = o.x - g.x, pz = o.z - g.z, ahead = px * dx + pz * dz;
      if (ahead <= 0 || ahead > o.solid + 1.6 || Math.abs(px * dz - pz * dx) > o.solid + .45) continue;
      const side = px * dz - pz * dx > 0 ? 1 : -1;   // keep going the way we already lean
      [dx, dz] = [dx * .25 - side * dz, dz * .25 + side * dx];
      const n = Math.hypot(dx, dz);
      dx /= n; dz /= n;
    }
    return {x: dx, z: dz};
  }

  // What a guest without a person at the stick does next.
  function wander(state, g) {
    const h = g.owner;
    if (g.wait) {
      g.wait--;
      if (!g.bow && state.random() < .0012) g.bow = 70;
      return {x: 0, z: 0};
    }
    if (g.goal && --g.patience <= 0) g.goal = null;
    if (!g.goal) {
      const roll = state.random();
      // Hunters head for their errand; the crowd visits the same places just as often.
      g.goal = h && roll < .85 ? stationSpot(state, h.errand)
        : roll < .75 ? stationSpot(state, Math.floor(state.random() * STATIONS.length)) : openSpot({random: state.random});
      g.patience = 60 * 14;
    }
    const move = steer(g);
    if (!g.goal) g.wait = between(state, h ? 30 : 60, h ? 200 : 330);
    else if (state.random() < .002) g.wait = between(state, 20, 80);   // a second thought
    return move;
  }

  // A CPU hunter walks like anyone, but chases a guest that fits its clues and sometimes strikes.
  function hunt(state, h) {
    const g = h.body, level = state.level;
    // CPUs hold off for a while at the start, so players get to learn the room first.
    if (h.clues >= level.need && !h.charge && state.began - state.left >= level.grace * 60) {
      const suspects = state.guests.filter(o => o !== g && !o.down && matches(h, o))
        .sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z));
      // With every clue there is exactly one suspect; with fewer it has to guess.
      const suspect = suspects[0];
      if (suspect && Math.hypot(suspect.x - g.x, suspect.z - g.z) < REACH) {
        if (++h.react > level.wait) {
          h.react = 0;
          if (h.clues === 3 || state.random() < level.nerve / suspects.length) return {x: 0, z: 0, strike: true, at: suspect};
          h.charge = 120;
        }
      } else if (suspect && h.clues === 3) { g.goal = {x: suspect.x, z: suspect.z}; g.wait = 0; g.patience = 90; }
    }
    // Linger at an errand spot until it counts.
    const s = STATIONS[h.errand];
    if (Math.hypot(g.x - s.x, g.z - s.z) < s.r && !g.goal && !g.wait) g.wait = DWELL + 20;
    return wander(state, g);
  }

  function strike(state, h, target) {
    const g = h.body;
    const near = target ?? state.guests.filter(o => o !== g && !o.down && Math.hypot(o.x - g.x, o.z - g.z) < REACH)
      .sort((a, b) => {
        const front = o => Math.hypot(o.x - g.x, o.z - g.z) - ((o.x - g.x) * Math.sin(g.dir) + (o.z - g.z) * Math.cos(g.dir)) * .5;
        return front(a) - front(b);
      })[0];
    if (!near) return;
    g.dir = Math.atan2(near.x - g.x, near.z - g.z);
    g.lunge = 24;
    h.charge = state.midnight ? CHARGE / 2 : CHARGE;
    near.down = FAINT;
    near.goal = null;
    const victim = near.owner;
    if (victim && victim === h.mark) {
      const points = POINTS[h.clues];
      h.score += points;
      h.stats.strikes++;
      if (h.clues <= 1) h.stats.blind++;
      victim.stats.caught++;
      swapBody(state, victim);
      newMark(state, h);
      emit(state, 'caught', {victim, by: h, points, guest: near});
    } else {
      h.score = Math.max(0, h.score - 1);
      h.stats.wrong++;
      g.exposed = EXPOSED;
      emit(state, 'wrong', {by: h, guest: near});
    }
  }

  function walk(g, move) {
    let tx = 0, tz = 0;
    if (!g.down && !g.bow && !g.lunge && Math.hypot(move.x, move.z) > .4) {
      // Sixteen headings for everyone, so a smooth analog stick cannot stand out.
      const step = Math.PI / 8, a = Math.round(Math.atan2(move.x, move.z) / step) * step;
      tx = Math.sin(a) * SPEED;
      tz = Math.cos(a) * SPEED;
      let turn = a - g.dir;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      g.dir += clamp(turn, .14);
    }
    g.vx += (tx - g.vx) * .2;
    g.vz += (tz - g.vz) * .2;
    g.x = clamp(g.x + g.vx * TICK, HALF_W - .45);
    g.z = clamp(g.z + g.vz * TICK, HALF_D - .45);
  }

  function separate(state) {
    const list = state.guests;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j], dx = a.x - b.x, dz = a.z - b.z, d2 = dx * dx + dz * dz;
        if (d2 >= .56 || !d2) continue;
        const d = Math.sqrt(d2), push = (.75 - d) * .25 / d;
        a.x += dx * push; a.z += dz * push;
        b.x -= dx * push; b.z -= dz * push;
      }
      for (const o of SOLIDS) {
        const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz), min = o.solid + .38;
        if (d < min && d) { a.x = o.x + dx / d * min; a.z = o.z + dz / d * min; }
      }
      a.x = clamp(a.x, HALF_W - .45);
      a.z = clamp(a.z, HALF_D - .45);
    }
  }

  function step(state, inputs) {
    state.events = [];
    if (state.phase === 'over') return state.events;
    state.tick++;
    if (state.phase === 'brief' && state.tick >= BRIEF) { state.phase = 'play'; emit(state, 'go'); }
    const moves = new Map();
    for (const h of state.hunters) {
      const input = inputs[h.id];
      let move;
      if (input) {
        move = {x: input.x || 0, z: input.y || 0, strike: input.strike && !h.held.strike, bow: input.bow && !h.held.bow, vanish: input.vanish && !h.held.vanish};
        h.held = {strike: Boolean(input.strike), bow: Boolean(input.bow), vanish: Boolean(input.vanish)};
        h.body.goal = null;
      } else move = hunt(state, h);
      if (h.charge) h.charge--;
      if (move.bow && !h.body.bow && !h.body.down) h.body.bow = 70;
      if (move.vanish && h.vanish && !h.body.down) {
        h.vanish--;
        swapBody(state, h);
        emit(state, 'vanish', {by: h});
        continue;
      }
      if (move.strike && state.phase === 'play' && !h.charge && !h.body.down) strike(state, h, move.at);
      moves.set(h.body, move);
    }
    for (const g of state.guests) {
      const move = moves.get(g) ?? (g.owner ? {x: 0, z: 0} : wander(state, g));
      walk(g, move);
      for (const key of ['bow', 'down', 'lunge', 'exposed']) if (g[key]) g[key]--;
    }
    separate(state);

    for (const h of state.hunters) {
      const s = STATIONS[h.errand], g = h.body;
      if (state.phase === 'play' && !g.down && Math.hypot(g.x - s.x, g.z - s.z) < s.r) {
        if (++h.dwell >= (state.midnight ? DWELL / 2 : DWELL)) {
          h.score++;
          h.stats.errands++;
          if (h.clues < 3) h.clues++;
          emit(state, 'errand', {by: h, station: h.errand});
          newErrand(state, h);
        }
      } else if (h.dwell) h.dwell--;
      if (state.tick % 30 === 0) h.trail.push([Math.round(g.x * 10) / 10, Math.round(g.z * 10) / 10]);
    }

    if (state.phase === 'play') {
      state.left--;
      if (!state.midnight && state.left <= MIDNIGHT) {
        state.midnight = true;
        for (const h of state.hunters) h.charge = 0;
        emit(state, 'midnight');
      }
      if (state.left <= 0) {
        state.phase = 'over';
        // Anyone who was never caught keeps their secret and a bonus.
        for (const h of state.hunters) if (!h.stats.caught) h.score += 3;
        emit(state, 'over');
      }
    }
    return state.events;
  }

  // What a phone may tell its own player: how close their mark is, and whether a hunter is near.
  function senses(state, h) {
    const near = o => Math.hypot(o.body.x - h.body.x, o.body.z - h.body.z);
    const d = near(h.mark);
    return {heat: d < 2.5 ? 3 : d < 5 ? 2 : d < 9 ? 1 : 0,
      watched: state.hunters.some(o => o.mark === h && near(o) < 4)};
  }

  function awards(state) {
    const list = [
      ['Sixth Sense', 'struck on a hunch', 'blind'], ['Master Assassin', 'most marks struck', 'strikes'],
      ['Social Butterfly', 'most errands run', 'errands'], ['Loose Cannon', 'most innocent guests floored', 'wrong'],
      ['Easy Target', 'caught the most', 'caught'],
    ];
    const won = new Set(), out = [];
    const ghost = state.hunters.find(h => !h.stats.caught);
    if (ghost) { won.add(ghost); out.push({title: 'The Phantom', text: 'never caught', hunter: ghost}); }
    for (const [title, text, key] of list) {
      if (out.length >= 3) break;
      const best = state.hunters.filter(h => !won.has(h)).sort((a, b) => b.stats[key] - a.stats[key])[0];
      if (!best?.stats[key]) continue;
      won.add(best);
      out.push({title, text, hunter: best});
    }
    return out;
  }

  const api = {create, addHunter, step, known, senses, awards, BRIEF, costumeText, STATIONS, PILLARS, COATS, HATS, MASKS, LEVELS,
    HALF_W, HALF_D, TICK, REACH, DWELL, CHARGE, POINTS};
  if (typeof module !== 'undefined') module.exports = api;
  else window.masquerade = api;
})();
