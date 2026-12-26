'use strict';

// Match flow, input and screens. Rules and physics live in sim.js, painting in art.js, sound in audio.js.
(() => {
  const sim = window.brawl;
  const {PIECES, COLS, ROWS, W, FLOOR} = sim;
  const $ = selector => document.querySelector(selector);
  const canvas = $('#stage'), ctx = canvas.getContext('2d');
  const art = window.brawlArt(ctx), sounds = window.brawlAudio();
  const {TEAMS, KINDS, INK, circle, box, text, fx} = art;
  const S = 1600 / W, GROUND = FLOOR * S;
  const colors = ['#ff6b81', '#4fe0d0', '#ff9f43', '#5fb3ff', '#8ef06b', '#ff9ff3', '#ffe066', '#e8ecf5'];
  const NAMES = [['Sir', 'Lil', 'Captain', 'Old', 'Doctor', 'Big', 'Princess', 'Uncle'], ['Clanks', 'Rusty', 'Toaster', 'Wobbles', 'Crunch', 'Sprocket', 'Meatball', 'Kevin'], ['-a-Lot', ' Jr', ' 3000', ' the Dented', ' McBolt', ' of Doom', '', ' Supreme']];
  const BUILD_TIME = 40, CELL = 60, BENCH = [{x: 90, y: 535}, {x: 1090, y: 535}], PER_ROW = 8, CARD = {w: 138, h: 152, gap: 12, y: 132};
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const keys = new Set(), held = new Map(), players = new Map();   // players: controller index -> seat
  let mode = 'menu', paused = false, keyboardJoined = false, last = performance.now();
  let grids, wins, round, names, deck, builders, clock, fight, demo, delay, banner = '', bannerAt = 0;
  let shake = 0, wordAt = 0, flash = 0, freeze = 0, slow = 0, cam = {x: 800, zoom: 1}, seconds = 0, lastTick = 0;

  // Match settings. Each is a button in the menu, so Player 1's phone lists them too.
  const SETTINGS = [
    {key: 'mode', label: 'Mode', options: [['versus', 'Team Versus'], ['boss', 'Boss Rush (co-op)']]},
    {key: 'arena', label: 'Arena', options: [['tour', 'World tour'], ...Object.entries(sim.ARENAS).map(([id, a]) => [id, a.name])]},
    {key: 'chaos', label: 'Chaos', options: [['some', 'Sometimes'], ['always', 'Every round'], ['off', 'Off']]},
    {key: 'target', label: 'First to', options: [[3, '3 wins'], [5, '5 wins'], [1, '1 win']]},
  ];
  for (const setting of SETTINGS) setting.at = 0;
  const chosen = key => { const setting = SETTINGS.find(x => x.key === key); return setting.options[setting.at][0]; };
  let row = 0, boss = null, stage, lives, arena, chaos, TARGET = 3, totals, tour = [];

  const pick = list => list[Math.floor(Math.random() * list.length)];
  const announce = value => { if (value !== banner) { banner = value; bannerAt = seconds; } };

  addEventListener('keydown', event => {
    if (event.target.closest?.('button, summary') && ['Space', 'Enter'].includes(event.code)) return;
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    keys.add(event.code);
    sounds.wake();
    if (!['Tab', 'Enter'].includes(event.code)) keyboardJoined = true;
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', () => sounds.wake());

  function controllers() {
    const pads = gameControllerInputs();
    if (keyboardJoined) {
      const key = code => ({pressed: keys.has(code)}), axis = (plus, minus) => Number(keys.has(plus)) - Number(keys.has(minus));
      pads.push({index: 'keyboard', axes: [axis('ArrowRight', 'ArrowLeft'), axis('ArrowDown', 'ArrowUp')],
        buttons: {0: key('Space'), 1: key('KeyB'), 2: key('KeyX'), 9: {pressed: keys.has('KeyP') || keys.has('Escape')}}});
    }
    return pads;
  }

  function seatFor(pad) {
    let seat = players.get(pad.index);
    if (!seat) {
      const size = [0, 1].map(t => [...players.values()].filter(p => p.team === t).length);
      seat = {id: pad.index, team: size[0] <= size[1] ? 0 : 1, color: colors[players.size % colors.length]};
      players.set(pad.index, seat);
    }
    seat.name = (typeof pad.index === 'number' ? window.couchJoinstick?.label(pad.index) : 'Keys') ?? 'Pad ' + (pad.index + 1);
    return seat;
  }
  const buzz = (id, ms) => { if (typeof id === 'number') window.couchJoinstick?.haptic(id, ms); };

  // ---------- flow ----------
  function show(id) {
    for (const panel of ['menu', 'paused', 'results']) $('#' + panel).hidden = panel !== id;
    document.activeElement?.blur();
  }

  function toMenu() { mode = 'menu'; paused = false; fight = demo = null; fx.clear(); sounds.music('off'); show('menu'); }

  function start() {
    if (!players.size) { keyboardJoined = true; seatFor({index: 'keyboard'}); }
    sounds.wake();
    boss = chosen('mode') === 'boss';
    TARGET = chosen('target');
    stage = 0;
    lives = 3;
    totals = {dealt: {}, sabotage: {}, fired: {}};
    tour = ['yard'];
    grids = [sim.newGrid(0), boss ? sim.bossGrid(0) : sim.newGrid(1)];
    names = [0, 1].map(() => NAMES.map(pick).join(''));
    if (boss) names[1] = sim.BOSSES[0].name;
    wins = [0, 0];
    round = 0;
    demo = null;
    build();
  }

  function build() {
    mode = 'build';
    round++;
    clock = BUILD_TIME;
    fight = null;
    fx.clear();
    show();
    builders = [];
    // The next arena is announced now, so you can build for it.
    if (chosen('arena') !== 'tour') arena = chosen('arena');
    else {
      if (!tour.length) tour = Object.keys(sim.ARENAS).sort(() => Math.random() - .5);
      arena = tour.shift();
    }
    const odds = {some: round > 1 ? .5 : 0, always: 1, off: 0}[chosen('chaos')];
    chaos = Math.random() < odds ? pick(Object.keys(sim.CHAOS)) : null;
    for (const team of boss ? [0] : [0, 1]) {
      let crew = [...players.values()].filter(p => boss || p.team === team);
      if (!crew.length) crew = [{id: 'cpu' + team, team, color: '#b9b3cc', name: 'CPU', cpu: true}];
      if (boss) crew = crew.map(seat => Object.assign(seat, {team: 0}));
      // Every team gets at least three parts a round (five against a boss); whoever is behind gets one more.
      const each = Math.max(1, Math.ceil((boss ? 5 : 3) / crew.length));
      const behind = boss ? lives < 3 : wins[team] < wins[1 - team];
      crew.forEach((seat, i) => builders.push(makeBuilder(seat, each + (i === 0 && behind ? 1 : 0))));
    }
    deck = sim.deal(Math.min(PER_ROW * 2, builders.reduce((n, b) => n + b.left, 0) + 3));
    announce(boss ? `BOSS ${stage + 1}: ${names[1]}` : `ROUND ${round}`);
    sounds.music('build');
  }

  const makeBuilder = (seat, left) => ({seat, left, slot: 0, hand: null, dir: seat.team ? 2 : 0, x: 3, y: 2, side: seat.team, wait: 1.5 + Math.random(), repeat: 0});
  const free = () => deck.findIndex(Boolean);
  const cardAt = i => {
    const columns = Math.min(PER_ROW, deck.length);
    return {x: 800 - (columns * (CARD.w + CARD.gap) - CARD.gap) / 2 + (i % PER_ROW) * (CARD.w + CARD.gap), y: CARD.y + Math.floor(i / PER_ROW) * (CARD.h + CARD.gap)};
  };
  const cellAt = (side, x, y) => ({x: BENCH[side].x + (x + .5) * CELL, y: BENCH[side].y + (y + .5) * CELL});

  function spots(type, team) {
    const list = [];
    for (const side of PIECES[type].any ? [0, 1] : [team]) {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (sim.canPlace(grids[side], x, y, type)) list.push({side, x, y});
    }
    return list;
  }

  function grab(b, slot = b.slot) {
    if (!deck[slot]) return sounds.play('nope');
    b.hand = deck[slot];
    deck[slot] = null;
    b.side = b.seat.team;
    sounds.play(b.hand === 'chicken' ? 'squawk' : 'grab');
  }
  function done(b) {
    b.hand = null;
    b.left--;
    b.slot = Math.max(0, free());
    b.wait = .9;
  }
  function bolt(b) {
    const type = b.hand;
    if (!sim.place(grids[b.side], b.x, b.y, type, b.dir, b.seat.id)) { sounds.play('nope'); return buzz(b.seat.id, 80); }
    const {x, y} = cellAt(b.side, b.x, b.y);
    fx.sparks(x, y, 14, b.seat.color);
    fx.ring(x, y, 60, b.seat.color);
    if (type === 'wrench') { fx.debris(x, y, TEAMS[b.side].color, 10); fx.word('YOINK!', x, y - 30, '#ffa63d', 34); }
    else if (b.side !== b.seat.team) fx.word('SABOTAGE!', x, y - 30, '#ffa63d', 32);
    if (b.side !== b.seat.team) totals.sabotage[b.seat.id] = (totals.sabotage[b.seat.id] ?? 0) + 1;
    sounds.play(type === 'chicken' ? 'squawk' : 'bolt');
    buzz(b.seat.id, 30);
    done(b);
  }

  // CPUs and the clock use this: a sensible-ish spot for whatever is held.
  function autoBolt(b) {
    const enemy = 1 - b.seat.team, spec = PIECES[b.hand], junk = spec.any && b.hand !== 'wrench', wrench = b.hand === 'wrench';
    const front = b.seat.team ? -1 : 1;
    let list = spots(b.hand, b.seat.team);
    const wanted = list.filter(s => s.side === (spec.any ? enemy : b.seat.team));
    if (wanted.length) list = wanted;
    else if (junk || wrench) list = [];   // never sabotage ourselves
    const score = s => Math.random() * 3 + (['wheel', 'monster'].includes(b.hand) ? s.y * 3
      : ['balloon', 'hammer', 'flail', 'zapper'].includes(b.hand) ? -s.y * 2 + (b.hand === 'hammer' ? s.x * front : 0)
        : b.hand === 'spring' ? s.y * 2 : ['toolkit', 'shield'].includes(b.hand) ? -Math.abs(s.x - 3)
          : b.hand === 'bumper' || spec.turns && b.hand !== 'rocket' ? s.x * front * 2 : wrench ? 0 : s.y);
    const best = list.map(s => [score(s), s]).sort((p, q) => q[0] - p[0])[0]?.[1];
    if (!best) return done(b);
    Object.assign(b, best);
    bolt(b);
  }

  function steerBuilder(b, is, pressed, dt) {
    if (!b.left) return;
    const dx = is.left ? -1 : is.right ? 1 : 0, dy = is.up ? -1 : is.down ? 1 : 0;
    b.repeat -= dt;
    if (!dx && !dy) b.repeat = 0;
    else if (b.repeat <= 0) {
      b.repeat = pressed('left') || pressed('right') || pressed('up') || pressed('down') ? .3 : .13;
      if (!b.hand) b.slot = (b.slot + dx + dy * PER_ROW + deck.length * 2) % deck.length;
      else {
        b.x += dx;
        b.y = Math.max(0, Math.min(ROWS - 1, b.y + dy));
        // Junk can be carried across to the other workbench.
        if (PIECES[b.hand].any && (b.x < 0 || b.x >= COLS)) { b.side = 1 - b.side; b.x = (b.x + COLS) % COLS; }
        b.x = Math.max(0, Math.min(COLS - 1, b.x));
      }
      sounds.play('move');
    }
    if (!b.hand) { if (pressed('a')) grab(b); return; }
    if (pressed('x')) { b.dir = (b.dir + 1) % 4; sounds.play('turn'); }
    if (pressed('b')) done(b);
    else if (pressed('a')) bolt(b);
  }

  function think(b, dt) {
    if (!b.left || (b.wait -= dt) > 0) return;
    if (b.hand) return autoBolt(b);
    const options = deck.map((type, i) => type ? i : null).filter(i => i !== null);
    if (!options.length) { b.left = 0; return; }
    grab(b, pick(options));
    b.wait = .9;
  }

  function startFight() {
    for (const b of builders) {   // anything still held gets bolted on in a hurry
      while (b.left > 0 && (b.hand || free() >= 0)) { if (!b.hand) grab(b, free()); autoBolt(b); }
    }
    mode = 'fight';
    fight = sim.createFight(grids, {arena, chaos, ...(boss && {hp: [1, sim.BOSSES[stage].hp], core: [1, sim.BOSSES[stage].core]})});
    delay = 2.4;
    shake = freeze = slow = 0;
    cam = {x: 800, zoom: 1};
    fx.clear();
    announce(chaos ? sim.CHAOS[chaos].name.toUpperCase() + '!' : sim.ARENAS[arena].name.toUpperCase());
    sounds.music('off');
    sounds.play('ready');
  }

  function endFight() {
    const w = fight.winner;
    for (const [id, amount] of Object.entries(fight.dealt)) totals.dealt[id] = (totals.dealt[id] ?? 0) + amount;
    if (boss) { if (w === 0) wins[0]++; else lives--; }
    else if (w >= 0) wins[w]++;
    mode = 'over';
    delay = 3.6;
    announce(boss ? (w === 0 ? `${names[1]} IS SCRAP!` : lives ? `${lives} ${lives > 1 ? 'TRIES' : 'TRY'} LEFT` : 'SCRAPPED!')
      : w < 0 ? 'MUTUAL SCRAPPING!' : `${names[w]} WINS!`);
    sounds.music('off');
    const good = boss ? w === 0 : w >= 0;
    sounds.play(good ? 'win' : 'lose');
    if (good) fx.confetti(90);
  }

  // Bragging rights for the end of the match.
  function awards() {
    const best = (table, title, unit) => {
      const top = [...players.values()].map(p => [p, table[p.id] ?? 0]).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1])[0];
      return top && gameElement('li', {text: `${title}: ${top[0].name} (${Math.round(top[1])} ${unit})`});
    };
    $('#awards').replaceChildren(...[best(totals.dealt, 'Demolition Expert', 'damage'), best(totals.fired, 'Trigger Happy', 'gadgets fired'), best(totals.sabotage, 'Dirtiest Player', 'sabotages')].filter(Boolean));
  }

  function next() {
    const champion = boss ? (wins[0] >= sim.BOSSES.length ? 0 : lives ? -1 : 1) : wins.findIndex(n => n >= TARGET);
    if (boss && champion < 0 && wins[0] > stage) {   // on to the next boss, with a fresh set of sabotage targets
      stage = wins[0];
      grids[1] = sim.bossGrid(stage);
      names[1] = sim.BOSSES[stage].name;
    }
    if (champion < 0) return build();
    mode = 'results';
    delay = 1.5;
    announce('');
    show('results');
    awards();
    if (!boss || champion === 0) fx.confetti(220);
    $('#winner').textContent = boss ? (champion === 0 ? 'You scrapped every boss!' : `${names[1]} wins…`) : `${TEAMS[champion].name} takes the trophy!`;
    $('#series').textContent = boss ? `${wins[0]} of ${sim.BOSSES.length} bosses beaten, with ${lives} tries to spare.`
      : `${names[champion]} beat ${names[1 - champion]}, ${wins[champion]}–${wins[1 - champion]}.`;
    $('#lobby').hidden = !window.couchJoinstick;
  }

  // ---------- what the physics reports ----------
  const WORDS = ['BONK!', 'CLANG!', 'KRUNCH!', 'WHAM!', 'DOINK!', 'SMASH!'];
  function react(events, quiet) {
    for (const e of events) {
      if (e.type === 'over') { if (quiet) continue; endFight(); continue; }
      const x = e.x * S, y = e.y * S, say = name => { if (!quiet) sounds.play(name, e.amount); };
      if (e.type === 'hit') {
        fx.sparks(x, y, Math.min(16, 3 + e.amount / 4));
        say('clang');
        if (e.amount > 26 && seconds - wordAt > .7) { wordAt = seconds; fx.word(pick(WORDS), x, y - 30, '#ffe066'); fx.ring(x, y, 70); if (!quiet) { freeze = .06; shake = Math.max(shake, 12); } }
        if (!quiet) shake = Math.max(shake, Math.min(10, e.amount / 4));
        if (e.part.type === 'core' && !quiet) for (const p of players.values()) if (p.team === e.part.team) buzz(p.id, 60);
      } else if (e.type === 'break') {
        fx.debris(x, y, TEAMS[e.part.team].color, 9);
        fx.smoke(x, y, 7);
        say(e.part.type === 'chicken' ? 'squawk' : 'break');
        if (e.part.type === 'chicken') fx.feathers(x, y);
        if (e.part.type === 'balloon') fx.word('POP!', x, y, '#ff7ba8');
        if (e.part.type === 'core') {
          fx.ring(x, y, 220, TEAMS[e.part.team].color); fx.debris(x, y, TEAMS[e.part.team].color, 40); fx.smoke(x, y, 25, 30);
          if (!quiet) { slow = 1.5; flash = .6; shake = 30; sounds.play('boom'); fx.word('K.O.!', x, y - 60, '#ff5d5d', 90); }
        }
      } else if (e.type === 'boom') {
        const big = e.small ? .55 : 1;
        fx.ring(x, y, 3.2 * S * big, '#ffb347'); fx.sparks(x, y, 70 * big, '#ff8c42'); fx.smoke(x, y, 34 * big, 34 * big, '#6b5a72'); fx.debris(x, y, '#ff8c42', 16 * big);
        fx.word(e.small ? 'BOOM!' : 'KABOOM!', x, y - 40, '#ff8c42', 70 * big);
        if (!quiet) { shake = 34 * big; flash = .7 * big; freeze = .09 * big; sounds.play('boom'); }
      } else if (e.type === 'melt') {
        fx.sparks(x, y, 30, '#ffb02e'); fx.smoke(x, y - 10, 12, 22, '#5a3a44');
        say('melt');
        if (e.core) { fx.word('SIZZLE!', x, y - 70, '#ff8c42', 80); if (!quiet) { slow = 1.5; flash = .4; shake = 20; } }
      } else if (e.type === 'boing') { fx.ring(x, y, 46, '#ff9ff3'); say('boing'); }
      else if (e.type === 'miss') say('nope'); else if (e.type === 'thud') { fx.smoke(x, GROUND - 6, 3, 10, '#b9a9c4'); if (e.amount > 9) say('thud'); }
      else if (e.type === 'hop') { fx.smoke(x, GROUND - 6, 8); say('hop'); }
      else {
        say(e.type);
        if (!quiet && e.part.owner !== null) totals.fired[e.part.owner] = (totals.fired[e.part.owner] ?? 0) + 1;
        if (e.type === 'zapper') { fx.bolt(x, y, e.tx * S, e.ty * S); fx.sparks(e.tx * S, e.ty * S, 14, '#9ff0ff'); fx.word('ZZAP!', e.tx * S, e.ty * S - 30, '#9ff0ff', 34); }
        if (e.type === 'cannon') { fx.smoke(x, y, 8, 16); fx.sparks(x, y, 8, '#ffcf7a'); }
        if (e.type === 'spring') fx.smoke(x, GROUND - 6, 8);
        if (e.type === 'hammer' || e.type === 'glove') fx.smoke(x, y, 4);
      }
    }
  }

  // ---------- drawing the arena ----------
  function drawArena(state, dt, follow) {
    let xs = [800], top = GROUND - 200;
    if (state) {
      xs = state.parts.filter(p => p.body.main && p.y < FLOOR + 1).map(p => p.x * S);
      if (!xs.length) xs = [800];
      top = Math.min(...state.parts.filter(p => p.body.main || p.body.anchor).map(p => p.y * S), GROUND - 100);
    }
    const lo = Math.min(...xs), hi = Math.max(...xs);
    // The camera closes in on whatever is left, keeping the floor where it is.
    let zoom = follow ? Math.max(1, Math.min(1.9, 1600 / (hi - lo + 380), (GROUND - 170) / (GROUND - top + 80))) : 1;
    // In sumo both edges of the platform stay in shot.
    if (state?.arena === 'sumo') zoom = Math.min(zoom, 1600 / ((state.floor[1] - state.floor[0]) * S + 240));
    const ease = 1 - Math.pow(.03, dt);
    cam.zoom += (zoom - cam.zoom) * ease;
    const half = 800 / cam.zoom;
    cam.x += (Math.max(half, Math.min(1600 - half, follow ? (lo + hi) / 2 : 800)) - cam.x) * ease * 1.6;

    const place = state?.arena ?? 'yard';
    art.background(seconds, cam.zoom, cam.x, state?.over ? 1 : Math.min(1, shake / 20), place);
    ctx.save();
    ctx.translate(800, GROUND); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -GROUND);
    art.floor(GROUND, (state?.walls ?? [0, W]).map(w => w * S), 1600, place, (state?.floor ?? [0, W]).map(w => w * S),
      (state?.statics ?? []).map(k => ({x: k.x * S, y: k.y * S, r: k.r * S})), seconds);
    if (state) {
      // Shadows first, so the bots sit on the floor.
      ctx.fillStyle = '#0000004a';
      for (const p of state.parts) {
        if (p.x < state.floor[0] || p.x > state.floor[1]) continue;
        const height = Math.max(0, FLOOR - p.y);
        ctx.beginPath(); ctx.ellipse(p.x * S, GROUND + 4, Math.max(8, 32 - height * 3), Math.max(2, 9 - height), 0, 0, Math.PI * 2); ctx.fill();
      }
      for (const rope of state.ropes) (rope.to.type === 'ball' ? art.chain : art.cord)(rope.from.x * S, rope.from.y * S, rope.to.x * S, rope.to.y * S, S);
      for (const body of state.bodies) {
        ctx.globalAlpha = body.main || body.anchor ? 1 : .8;
        for (const p of body.parts) drawFightPart(state, p, dt);
        ctx.globalAlpha = 1;
        if (body.shield > state.time) for (const p of body.parts) circle(p.x * S, p.y * S, S * .72, '#7ef0ff2e');
        if (body.stun > state.time && Math.random() < .25) { const p = pick(body.parts); fx.sparks(p.x * S, p.y * S, 2, '#9ff0ff'); }
      }
    }
    fx.draw();
    if (state && follow) {
      // Name tags over the gadgets so you know which ones are yours.
      const named = new Set();
      for (const p of state.parts) {
        const seat = players.get(p.owner);
        if (!seat || !sim.attached(state, p) || !PIECES[p.type].fire) continue;
        const ready = p.ready <= state.time;
        if (!named.has(seat.id)) text(seat.name, p.x * S, p.y * S - 50, 16, seat.color);   // once each, or it gets crowded
        named.add(seat.id);
        if (ready && !state.over) { circle(p.x * S, p.y * S - 30, 9, seat.color, 3); text('A', p.x * S, p.y * S - 30, 11); }
      }
    }
    ctx.restore();
  }

  function drawFightPart(state, p, dt) {
    const x = p.x * S, y = p.y * S, thrust = p.thrust > state.time, main = p.body.main;
    art.part(p.type, x, y, S, p.team, p.body.a, p.dir, {turns: PIECES[p.type].turns, spin: p.spin, thrust, since: state.time - p.swung,
      wear: p.type === 'ball' ? 0 : 1 - p.hp / p.max, hurt: p.hurt > state.time || p.hp < p.max * .35, dead: !main,
      look: Math.sign(state.cores[1 - p.team].x - p.x)});
    if (!dt) return;
    if (thrust && Math.random() < .7) fx.smoke(x - Math.cos(p.dir * Math.PI / 2 + p.body.a) * S * .9, y - Math.sin(p.dir * Math.PI / 2 + p.body.a) * S * .9, 1, 11);
    if (p.hp < p.max * .4 && Math.random() < dt * 5) fx.smoke(x, y - 10, 1, 10, '#4a3f55');
    if (p.drive && p.ground > state.time && Math.random() < dt * 6) fx.smoke(x, GROUND - 4, 1, 7, '#b9a9c4');
  }

  function meter(team) {
    const h = sim.health(fight, team), {color, light, dark} = TEAMS[team], mirrored = team === 1;
    ctx.save();
    if (mirrored) { ctx.translate(1600, 0); ctx.scale(-1, 1); }
    box(30, 22, 610, 100, 24, '#1a1220dd', 4);
    art.part('core', 84, 78, 60, team, Math.sin(seconds * 3) * .06, 0, {hurt: h.core < .35, dead: h.core <= 0, look: 1});
    box(136, 60, 484, 30, 12, '#3a2b48', 3);
    if (h.core > 0) box(140, 64, 476 * h.core, 22, 9, art.fade(0, 64, 0, 86, light, color, dark));
    box(136, 98, 484, 12, 6, '#3a2b48');
    if (h.body > 0) box(136, 98, 484 * h.body, 12, 6, '#7ef0ff');
    ctx.restore();
    text(names[team], team ? 1462 : 138, 42, 26, color, team ? 'right' : 'left');
    pips(team, team ? 996 : 604, 42, team ? 30 : -30, 28);
    text(`CORE ${Math.ceil(h.core * 100)}%`, team ? 1220 : 378, 76, 17);
  }

  // Wins as stars; against bosses, your tries left and the bosses you have beaten.
  function pips(team, x, y, step, size) {
    const count = boss ? sim.BOSSES.length : TARGET, filled = boss ? (team ? wins[0] : lives) : wins[team];
    const [on, off] = boss && !team ? ['♥', '♡'] : ['★', '☆'];
    for (let i = 0; i < count; i++) text(i < filled ? on : off, x + i * step, y, size, i < filled ? (boss && !team ? '#ff6b81' : '#ffe066') : '#8d82a3');
  }

  function drawBanner(y = 300) {
    if (!banner) return;
    const age = seconds - bannerAt, size = 86 * (1 + Math.max(0, .5 - age * 3));
    const fit = Math.min(1, 24 / banner.length);
    text(banner, 800, y, size * fit, '#ffe066', 'center', -.025);
  }

  function drawFight(dt) {
    drawArena(fight, dt, true);
    meter(0); meter(1);
    const left = Math.max(0, Math.ceil(sim.LIMIT - fight.time));
    circle(800, 70, 52, '#1a1220dd', 4);
    ctx.strokeStyle = left <= sim.LIMIT - sim.SUDDEN ? '#ff5d5d' : '#7ef0ff'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(800, 70, 42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, 1 - fight.time / sim.LIMIT)); ctx.stroke();
    text(left, 800, 72, 40);
    drawBanner();
  }

  function stats(grid) {
    const cells = grid.filter(Boolean);
    return `${cells.reduce((n, c) => n + PIECES[c.type].mass, 0).toFixed(0)} kg  ·  ${cells.filter(c => c.type === 'wheel' || c.type === 'monster').length} wheels  ·  ${cells.filter(c => PIECES[c.type].kind === 'weapon').length} weapons`;
  }

  function drawBuild(dt) {
    ctx.fillStyle = art.fade(0, 0, 0, 900, '#2b2257', '#171230'); ctx.fillRect(-40, -40, 1680, 980);
    ctx.strokeStyle = '#ffffff0c'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 20; x < 1600; x += 60) { ctx.moveTo(x, 0); ctx.lineTo(x, 900); }
    for (let y = 30; y < 900; y += 60) { ctx.moveTo(0, y); ctx.lineTo(1600, y); }
    ctx.stroke();

    text(boss ? `BOSS ${stage + 1} OF ${sim.BOSSES.length}` : `ROUND ${round}`, 250, 56, 46, '#ffe066', 'center', -.03);
    text(`NEXT: ${sim.ARENAS[arena].name}`, 1330, 40, 30, '#fff6e0');
    text(chaos ? `⚠ ${sim.CHAOS[chaos].name}: ${sim.CHAOS[chaos].text}` : sim.ARENAS[arena].text, 1330, 80, 18, chaos ? '#ff8b8b' : '#c9bdf0');
    circle(800, 64, 50, '#1a1220', 4);
    ctx.strokeStyle = clock < 10 ? '#ff5d5d' : '#4fe0a0'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(800, 64, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, clock / BUILD_TIME)); ctx.stroke();
    text(Math.ceil(clock), 800, 66, 38, clock < 10 ? '#ff8b8b' : '#fff6e0');

    deck.forEach((type, i) => {
      const {x, y} = cardAt(i);
      if (!type) { box(x, y, CARD.w, CARD.h, 16, '#00000040'); return; }
      const [color, label] = KINDS[PIECES[type].kind];
      const lifted = builders.some(b => b.left && !b.hand && b.slot === i) ? 6 : 0;
      box(x, y - lifted + 6, CARD.w, CARD.h, 16, '#00000055');
      box(x, y - lifted, CARD.w, CARD.h, 16, art.fade(0, y, 0, y + CARD.h, '#4a3d74', '#2a2148'), 4);
      box(x + 8, y - lifted + 8, CARD.w - 16, 22, 8, color);
      text(label, x + CARD.w / 2, y - lifted + 20, 12);
      art.part(type, x + CARD.w / 2 - (PIECES[type].turns ? 8 : 0), y - lifted + 82, 56, -1, Math.sin(seconds * 2 + i) * .05, 0, {turns: PIECES[type].turns});
      const name = PIECES[type].name;
      text(name, x + CARD.w / 2, y - lifted + CARD.h - 18, name.length > 13 ? 12 : 14);
    });

    for (const team of [0, 1]) {
      const {x, y} = BENCH[team], {color, dark} = TEAMS[team], width = COLS * CELL;
      box(x - 16, y - 58, width + 32, ROWS * CELL + 100, 22, '#1a1220cc', 4);
      box(x - 16, y - 58, width + 32, 46, 22, dark);
      text(names[team], x, y - 35, 22, '#fff6e0', 'left');
      pips(team, x + width - 8, y - 35, -28, 26);
      for (let i = 0; i < COLS * ROWS; i++) box(x + (i % COLS) * CELL + 2, y + Math.floor(i / COLS) * CELL + 2, CELL - 4, CELL - 4, 9, (i + Math.floor(i / COLS)) % 2 ? '#2e2550' : '#332958');
      grids[team].forEach((cell, i) => {
        if (!cell) return;
        const at = cellAt(team, i % COLS, Math.floor(i / COLS));
        art.part(cell.type, at.x, at.y, CELL * .96, team, 0, cell.dir, {turns: PIECES[cell.type].turns, look: team ? -1 : 1});
      });
      text(boss && team ? 'THE BOSS. Scout it. Sabotage it.' : stats(grids[team]), x + width / 2, y + ROWS * CELL + 22, 15, color);
      const side = team ? x - 38 : x + width + 38, middle = y + ROWS * CELL / 2;
      text(team ? '◀' : '▶', side, middle, 30, color);
      text('FRONT', side, middle + 30, 13, '#c9bdf0');
    }

    // Who is doing what, between the benches.
    builders.forEach((b, i) => {
      const rows = builders.length, gap = Math.min(62, 300 / rows), y = 505 + i * gap + gap / 2;
      const type = b.hand ?? (b.left ? deck[b.slot] : null);
      circle(590, y, 9, b.seat.color, 3);
      text(`${b.seat.name}  ${b.left ? '●'.repeat(b.left) : '✓'}`, 610, y - (gap > 40 ? 9 : 0), Math.min(20, gap * .55), b.seat.color, 'left');
      if (gap > 40) text(!b.left ? 'Ready to brawl' : type ? `${b.hand ? 'Placing' : 'Looking at'} ${PIECES[type].name}: ${PIECES[type].text}` : 'Already taken', 610, y + 15, 12, '#c9bdf0', 'left');
    });

    builders.forEach((b, i) => {
      if (!b.left) return;
      const color = b.seat.color;
      ctx.lineWidth = 6; ctx.strokeStyle = color;
      if (!b.hand) {
        const {x, y} = cardAt(b.slot);
        ctx.beginPath(); ctx.roundRect(x - 5 - (i % 3) * 3, y - 11 - (i % 3) * 3, CARD.w + 10 + (i % 3) * 6, CARD.h + 10 + (i % 3) * 6, 20); ctx.stroke();
        text(b.seat.name, x + CARD.w / 2 + ((i % 3) - 1) * 30, y + CARD.h - 4 - (i % 4) * 2, 15, color);
      } else {
        const at = cellAt(b.side, b.x, b.y), ok = sim.canPlace(grids[b.side], b.x, b.y, b.hand);
        ctx.strokeStyle = ok ? color : '#ff5d5d';
        ctx.beginPath(); ctx.roundRect(at.x - CELL / 2 - 2, at.y - CELL / 2 - 2, CELL + 4, CELL + 4, 12); ctx.stroke();
        ctx.globalAlpha = ok ? .9 : .45;
        art.part(b.hand, at.x, at.y - 4 + Math.sin(seconds * 7) * 3, CELL, b.seat.team, 0, b.dir, {turns: PIECES[b.hand].turns});
        ctx.globalAlpha = 1;
        if (!ok) text('✕', at.x, at.y, 34, '#ff5d5d');
        text(b.seat.name, at.x, at.y - CELL / 2 - 14, 15, color);
      }
    });
    text('STICK move   ·   A grab / bolt   ·   X turn   ·   B toss', 800, 874, 18, '#c9bdf0');
    fx.draw();
    if (seconds - bannerAt < 1.3) drawBanner(440);
  }

  // Behind the menu, two random bots knock lumps off each other.
  function demoFight() {
    const bots = [sim.newGrid(0), sim.newGrid(1)];
    for (const [i, type] of sim.deal(18).entries()) {
      const team = i % 2, options = [];
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (type !== 'wrench' && sim.canPlace(bots[team], x, y, type)) options.push([x, y]);
      if (options.length) sim.place(bots[team], ...pick(options), type, team * 2, 'demo');
    }
    return Object.assign(sim.createFight(bots, {arena: pick(Object.keys(sim.ARENAS))}), {linger: 3});
  }

  // ---------- menu ----------
  function lobbyList() {
    for (const team of [0, 1]) {
      const list = $('#team' + team), crew = [...players.values()].filter(p => p.team === team);
      const shown = crew.length ? crew.map(p => p.name) : ['CPU'];
      const signature = shown.join('|');
      if (list.dataset.signature === signature) continue;
      list.dataset.signature = signature;
      list.replaceChildren(gameElement('li', {text: TEAMS[team].name}), ...shown.map(n => gameElement('li', {text: n})));
    }
    const invite = window.couchJoinstick?.invite();
    $('#invite').hidden = !invite;
    if (invite) {
      updateGameText($('#code'), invite.code);
      if (invite.qrImage && $('#qr').getAttribute('src') !== invite.qrImage) $('#qr').src = invite.qrImage;
    }
  }

  function change(setting) {
    setting.at = (setting.at + 1) % setting.options.length;
    sounds.play('turn');
    renderSettings();
  }
  function renderSettings() {
    SETTINGS.forEach((setting, i) => {
      const button = $('#settings').children[i];
      button.textContent = `${setting.label}: ${setting.options[setting.at][1]}`;
      button.classList.toggle('focus', i === row);
    });
    $('#teams').classList.toggle('coop', chosen('mode') === 'boss');
  }
  for (const [i, setting] of SETTINGS.entries()) {
    const button = gameElement('button');
    button.addEventListener('click', () => { row = i; sounds.wake(); change(setting); });
    $('#settings').append(button);
  }
  renderSettings();

  $('#start').addEventListener('click', start);
  $('#again').addEventListener('click', start);
  $('#resume').addEventListener('click', () => { paused = false; show(); });
  $('#quit').addEventListener('click', toMenu);
  $('#lobby').addEventListener('click', () => window.couchJoinstick?.backToLobby());
  $('#sound').addEventListener('click', event => {
    sounds.wake();
    const on = sounds.toggle();
    event.currentTarget.setAttribute('aria-pressed', on);
    event.currentTarget.textContent = `Sound: ${on ? 'on' : 'off'}`;
  });

  // ---------- loop ----------
  function readPads(dt) {
    const pads = controllers(), controls = {}, present = new Set();
    for (const pad of pads) {
      present.add(pad.index);
      const seat = seatFor(pad);
      const button = i => Boolean(pad.buttons[i]?.pressed), [x = 0, y = 0] = pad.axes;
      const is = {a: button(0), b: button(1), x: button(2), pause: button(9), left: x < -.55, right: x > .55, up: y < -.55, down: y > .55};
      // A controller's first reading counts as already held, so joining never triggers anything.
      const was = held.get(pad.index) ?? Object.fromEntries(Object.keys(is).map(k => [k, true]));
      held.set(pad.index, is);
      const pressed = k => is[k] && !was[k];
      if (pad.index === 'keyboard' && document.activeElement?.closest?.('button, summary') && is.a) continue;
      if (mode === 'menu') {
        if (pressed('up') || pressed('down')) { row = (row + (is.down ? 1 : SETTINGS.length - 1)) % SETTINGS.length; sounds.play('move'); renderSettings(); }
        if (pressed('x')) change(SETTINGS[row]);
        if (pressed('left')) seat.team = 0;
        if (pressed('right')) seat.team = 1;
        if (pressed('a')) start();
        else if (pressed('b')) window.couchJoinstick?.backToLobby();
      } else if (mode === 'results') {
        if (delay <= 0 && pressed('a')) start();
        else if (delay <= 0 && pressed('b')) toMenu();
      } else if (pressed('pause')) {
        paused = !paused;
        show(paused ? 'paused' : undefined);
      } else if (paused) {
        if (pressed('a')) { paused = false; show(); }
        else if (pressed('b')) toMenu();
      } else if (mode === 'build') {
        let b = builders.find(entry => entry.seat.id === pad.index);
        if (!b) {   // late arrivals get one part
          b = makeBuilder(seat, 1);
          builders.push(b);
        }
        steerBuilder(b, is, pressed, dt);
      } else {
        controls[pad.index] = {x, fire: pressed('a')};
      }
    }
    if (mode === 'menu') for (const index of players.keys()) if (!present.has(index)) { players.delete(index); held.delete(index); }
    return {controls, present};
  }

  function update(dt, controls, present) {
    const world = slow > 0 ? dt * .3 : dt;
    slow -= dt;
    if (mode === 'menu') {
      lobbyList();
      demo ??= demoFight();
      react(sim.step(demo, {demo: {x: 0, fire: Math.random() < dt}}, dt), true);
      if (demo.over && (demo.linger -= dt) <= 0) demo = null;
    } else if (mode === 'build') {
      for (const b of builders) {
        // Someone who dropped out is covered by the CPU.
        if (b.seat.cpu || !present.has(b.seat.id)) think(b, dt);
      }
      clock -= dt;
      if (builders.every(b => !b.left)) clock = Math.min(clock, 2);
      if (clock < 6 && Math.ceil(clock) !== lastTick) { lastTick = Math.ceil(clock); sounds.play('tick'); }
      if (clock <= 0) startFight();
    } else if (mode === 'fight') {
      if (delay > 0) {
        delay -= dt;
        if (delay <= 0) { announce('BRAWL!'); sounds.play('go'); sounds.music('fight'); }
      } else {
        for (const team of [0, 1]) if (![...players.values()].some(p => p.team === team) && Math.random() < dt * .8) controls['cpu' + team] = {x: 0, fire: true};
        if (boss && Math.random() < dt * .9) controls.boss = {x: 0, fire: true};
        react(sim.step(fight, controls, world));
        if (mode === 'fight' && fight.time > 1.2) announce(fight.time > sim.SUDDEN && fight.time < sim.SUDDEN + 1.6 ? 'THE WALLS ARE CLOSING!' : '');
      }
    } else if (mode === 'over') {
      react(sim.step(fight, {}, world).filter(e => e.type !== 'over'));
      if ((delay -= dt) <= 0) next();
    } else if (mode === 'results') delay -= dt;
  }

  function resize() {
    // Paint at the screen's own resolution so a big TV stays sharp.
    const width = Math.round(Math.min(2400, canvas.clientWidth * devicePixelRatio));
    if (width && width !== canvas.width) { canvas.width = width; canvas.height = Math.round(width * 9 / 16); }
  }

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    resize();
    const {controls, present} = readPads(dt);
    let moving = paused ? 0 : dt;
    seconds += moving;
    if (freeze > 0) { freeze -= dt; moving = 0; }   // a big hit holds the frame for a beat
    if (moving) update(moving, controls, present);
    if (!paused) sounds.tick(now);
    fx.update(slow > 0 ? moving * .4 : moving, fight || demo ? GROUND : 0);

    const k = canvas.width / 1600;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    shake *= Math.pow(.015, dt);
    flash = Math.max(0, flash - dt * 2.5);
    ctx.save();
    if (!calm.matches && shake > .5) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    if (fight) drawFight(moving);
    else if (mode === 'build') drawBuild(moving);
    else drawArena(demo, moving, false);
    ctx.restore();
    if (flash > 0 && !calm.matches) box(0, 0, 1600, 900, 0, `rgba(255,246,224,${flash * .7})`);
    requestAnimationFrame(frame);
  }
  window.couchBrawl = {debug: () => ({mode, round, wins, clock, grids, builders, fight, deck, arena, chaos, boss, stage, lives})};
  show('menu');
  requestAnimationFrame(frame);
})();
