'use strict';

// Screens, input, drawing and sound for Bedrock Rivals. All rules live in sim.js.
(() => {
  const sim = window.bedrock;
  const $ = selector => document.querySelector(selector);
  const canvas = $('#mine'), screen = canvas.getContext('2d');
  let ctx = screen;   // briefly points at the HUD's own canvas while it is repainted
  const TOP = 60, T = sim.TILE;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const names = ['Rocco', 'Pip', 'Marlo', 'Juniper', 'Tank', 'Sprout', 'Nova', 'Flint'];

  let state = null, mode = 'menu', paused = false, last = performance.now(), owed = 0, rematchAt = 0, shake = 0;
  let particles = [], floats = [], zaps = [], banner = null, audio, muted = false, keyboardJoined = false, matches = 0;
  const wins = [0, 0];
  const keys = new Set(), held = new Map();
  const seats = new Map();   // controller index -> {id, name, side}
  let cast = new Map();      // player id -> seat, for this match

  // The menu shows a CPU match playing behind it.
  const demo = () => sim.create([]);
  let backdrop = demo();

  // ---------- input ----------
  addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code) && !event.target.closest?.('button')) event.preventDefault();
    keys.add(event.code);
    wake();
    if (mode === 'menu' && !event.repeat && !['Tab', 'Enter', 'Escape'].includes(event.code)) keyboardJoined = true;
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', wake);

  function controllers() {
    const pads = gameControllerInputs().filter(p => p?.connected !== false);
    if (keyboardJoined) {
      const has = code => Number(keys.has(code)), key = code => ({pressed: keys.has(code)});
      pads.push({index: 'keyboard', axes: [has('ArrowRight') - has('ArrowLeft'), has('ArrowDown') - has('ArrowUp')],
        buttons: {0: key('Space'), 1: key('KeyZ'), 2: key('KeyX'), 9: key('KeyP'), 14: key('Digit1'), 12: key('Digit2'), 15: key('Digit3')}});
    }
    return pads;
  }
  const phoneName = index => typeof index === 'number' ? window.couchJoinstick?.label(index) : undefined;

  function seatFor(pad) {
    let seat = seats.get(pad.index);
    if (!seat) {
      const count = side => [...seats.values()].filter(s => s.side === side).length;
      seat = {id: 'p' + seats.size, side: Number(count(0) > count(1))};
      seats.set(pad.index, seat);
    }
    seat.name = phoneName(pad.index) ?? (pad.index === 'keyboard' ? 'Keys' : 'Pad ' + (Number(pad.index) + 1));
    return seat;
  }
  const indexOf = id => [...seats].find(([, s]) => s.id === id)?.[0];
  const buzz = (player, pattern) => { const i = indexOf(player.id); if (typeof i === 'number') window.couchJoinstick?.haptic(i, pattern); };
  const nameOf = p => cast.get(p.id)?.name ?? 'Rival';

  // ---------- sound ----------
  function wake() {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  }
  const tones = {dig: [150, 70, .05, 'triangle', .02], ore: [660, 990, .08, 'sine', .04], bank: [523, 1046, .22, 'triangle', .07], level: [440, 1320, .4, 'triangle', .08],
    swing: [300, 120, .07, 'square', .015], hit: [190, 60, .12, 'sawtooth', .05], ko: [300, 40, .45, 'sawtooth', .08], dash: [200, 640, .12, 'sine', .04],
    blast: [110, 30, .5, 'sawtooth', .12], core: [90, 45, .25, 'square', .07], golem: [130, 260, .5, 'square', .05], zap: [900, 300, .08, 'square', .02],
    start: [392, 784, .5, 'triangle', .09], win: [440, 880, .8, 'triangle', .1]};
  const heard = {};
  function sound(name) {
    const now = performance.now();
    if (muted || !audio || now - (heard[name] ?? 0) < 70) return;
    heard[name] = now;
    const [from, to, length, type, volume] = tones[name];
    playGameTone(audio, from, length, type, volume, 0, to);
  }

  // ---------- flow ----------
  const clicked = (selector, action) => $(selector).addEventListener('click', event => { event.currentTarget.blur(); wake(); action(); });
  clicked('#start', () => start());
  clicked('#again', () => start());
  clicked('#teams', () => toMenu());
  clicked('#lobby', () => window.couchJoinstick?.backToLobby());
  clicked('#resume', () => pause(false));
  clicked('#quit', () => toMenu());
  clicked('#sound', () => { muted = !muted; $('#sound').textContent = muted ? 'Sound off' : 'Sound on'; });

  function pause(value = !paused) {
    if (mode !== 'play') return;
    paused = value;
    $('#paused').hidden = !paused;
  }
  function toMenu() {
    mode = 'menu';
    paused = false;
    rematchAt = 0;
    state = null;
    backdrop = demo();
    particles = []; floats = []; zaps = []; banner = null;
    for (const id of ['#results', '#paused']) $(id).hidden = true;
    $('#menu').hidden = false;
  }
  function start() {
    if (mode === 'play' || performance.now() < rematchAt) return;
    let pads = controllers();
    if (!pads.length) { keyboardJoined = true; pads = controllers(); }
    const present = new Set(pads.map(p => p.index));
    for (const index of seats.keys()) if (!present.has(index)) seats.delete(index);
    const humans = pads.map(seatFor);
    humans.forEach((seat, i) => { seat.id = 'p' + i; });
    wake();
    state = sim.create(humans.map(s => ({id: s.id, side: s.side})));
    cast = new Map(humans.map(s => [s.id, s]));
    let n = Math.floor(Math.random() * 8);
    for (const p of state.players.filter(x => x.cpu)) cast.set(p.id, {id: p.id, name: names[n++ % 8] + ' (CPU)', side: p.side});
    mode = 'play';
    paused = false;
    owed = 0;
    particles = []; floats = []; zaps = [];
    for (const id of ['#menu', '#results', '#paused']) $(id).hidden = true;
    announce('Mine ore. Haul it home. Break their core.', '#fff', 4);
    sound('start');
  }

  function announce(text, color = '#fff', seconds = 2.5) { banner = {text, color, left: seconds}; }
  function float(x, y, text, color, size = 16) { floats.push({x, y, text, color, size, life: 1.1}); }
  function burst(x, y, color, count = 8, force = 120) {
    for (let i = 0; i < (still ? count / 3 : count) && particles.length < 500; i++) {
      const a = Math.random() * Math.PI * 2, v = (.3 + Math.random()) * force;
      particles.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .25 + Math.random() * .4, color, size: 2 + Math.random() * 3});
    }
  }
  const rock = ['', '#9a6b4f', '#8c8fa6', '#ff9f68', '#ffd45c', '#7ff6ff'];

  function handle(events, live) {
    for (const e of events) {
      const p = e.player;
      switch (e.type) {
        case 'break': {
          const c = sim.centre(e.cell);
          burst(c.x, c.y, rock[e.block], e.ore ? 14 : 7);
          if (live) sound(e.ore ? 'ore' : 'dig');
          if (e.ore && p) float(p.x, p.y - 20, '+' + e.ore, rock[e.block], 13 + Math.min(10, e.ore / 3));
          break;
        }
        case 'bank': if (live) { sound('bank'); buzz(p, 30); } burst(p.x, p.y, '#ffd45c', 20); float(p.x, p.y - 28, `BANKED ${e.amount}`, '#ffd45c', 18); break;
        case 'level': float(p.x, p.y - 44, 'LEVEL UP!', '#fff', 20); burst(p.x, p.y, '#fff', 24, 180); if (live) { sound('level'); buzz(p, [30, 40, 60]); } break;
        case 'perk': float(p.x, p.y - 30, sim.PERKS[e.perk].name, sim.TREES[sim.PERKS[e.perk].tree].color, 15); break;
        case 'power': float(p.x, p.y - 46, e.power[1] + ' unlocked!', '#fff', 17); break;
        case 'swing': p.swungAt = performance.now(); if (live && e.landed) sound('swing'); break;
        case 'hit': burst(e.x, e.y, sim.TEAMS[e.side].color, 5); float(e.x, e.y - 14, String(e.amount), '#fff', 12); if (live) sound('hit'); break;
        case 'ko':
          burst(p.x, p.y, sim.TEAMS[p.side].color, 30, 200);
          shake = 6;
          if (live) { sound('ko'); buzz(p, [100, 60, 160]); if (e.by?.id) buzz(e.by, 60); announce(e.by?.id ? `${nameOf(e.by)} took out ${nameOf(p)}` : `${nameOf(p)} went down`, sim.TEAMS[1 - p.side].color, 1.8); }
          break;
        case 'dash': burst(p.x, p.y, '#fff', 8, 60); if (live) sound('dash'); break;
        case 'blast': burst(e.x, e.y, '#ffab4a', 50, 260); burst(e.x, e.y, '#fff3c4', 20, 120); shake = 10; if (live) sound('blast'); break;
        case 'zap': zaps.push({...e, life: .12}); if (live) sound('zap'); break;
        case 'coreHit': shake = Math.max(shake, 3); if (live) sound('core'); break;
        case 'golem': if (live) { sound('golem'); announce(`${sim.TEAMS[e.side].name} forged a golem!`, sim.TEAMS[e.side].color); } break;
        case 'motherlode': if (live) { sound('level'); announce('A crystal motherlode surfaced!', '#7ff6ff', 3); } burst(e.x, e.y, '#7ff6ff', 60, 220); break;
        case 'use': if (live && e.kind === 'whirl') { p.whirlAt = performance.now(); sound('swing'); } break;
        case 'over': if (live) finish(); break;
      }
    }
  }

  function finish() {
    mode = 'results';
    rematchAt = performance.now() + 3500;
    matches++;
    if (state.winner !== null) wins[state.winner]++;
    const head = $('#winner');
    head.textContent = state.winner === null ? 'Dead heat!' : `${sim.TEAMS[state.winner].name} wins!`;
    head.style.color = state.winner === null ? '#fff' : sim.TEAMS[state.winner].color;
    const best = key => [...state.players].sort((a, b) => b.stats[key] - a.stats[key])[0];
    const awards = [[best('banked'), 'Tycoon', 'banked'], [best('kos'), 'Menace', 'kos'], [best('core'), 'Wrecker', 'core']];
    $('#scores').replaceChildren(...[...state.players].sort((a, b) => a.side - b.side || b.level - a.level).map(p => {
      const row = gameElement('li');
      row.style.setProperty('--c', sim.TEAMS[p.side].color);
      const medals = awards.filter(([who, , key]) => who === p && who.stats[key] > 0).map(([, title]) => title).join(' · ');
      row.append(gameElement('b', {text: nameOf(p)}), gameElement('i', {text: `Lv ${p.level} ${sim.title(p)}${medals ? ' · ' + medals : ''}`}),
        gameElement('span', {text: `${p.stats.banked} ore · ${p.stats.kos}/${p.stats.deaths} KO · ${Math.round(p.stats.core)} core`}));
      return row;
    }));
    $('#series').textContent = matches > 1 ? `Series  MINT ${wins[0]} : ${wins[1]} EMBER` : '';
    $('#lobby').hidden = !window.couchJoinstick;
    $('#results').hidden = false;
    sound('win');
  }

  // ---------- phones ----------
  window.couchJoinstick?.onBedrockMessage((index, data) => {
    if (mode !== 'play' || paused || !Number.isInteger(data?.pick)) return;
    const player = state.players.find(p => p.id === seats.get(index)?.id);
    // The level stops a stale tap from choosing out of the next set of cards.
    if (player && data.perk === player.offer?.[data.pick]) sim.choose(state, player, data.pick);
  });
  let lenses = {}, lensAt = 0;
  const cards = p => p.offer?.map(id => {
    const perk = sim.PERKS[id], tree = sim.TREES[perk.tree];
    return [id, perk.name, perk.text, tree.name, tree.color, p.perks.filter(x => sim.PERKS[x].tree === perk.tree).length];
  }) ?? null;
  function lens(seat, host) {
    const base = {version: 3, side: seat.side, team: sim.TEAMS[seat.side].name, color: sim.TEAMS[seat.side].color};
    if (mode === 'menu') return {...base, phase: 'join', host};
    const p = state.players.find(x => x.id === seat.id);
    if (!p) return {...base, phase: 'watch'};
    if (mode === 'results') {
      return {...base, phase: 'over', host, headline: state.winner === null ? 'Dead heat' : state.winner === p.side ? 'Victory!' : 'Defeated',
        detail: `Level ${p.level} ${sim.title(p)} · ${p.stats.banked} ore · ${p.stats.kos} KO`};
    }
    if (paused) return {...base, phase: 'paused'};
    const [kind, power, about] = sim.powerOf(p);
    return {...base, phase: 'play', hp: Math.ceil(p.hp), maxHp: Math.round(sim.maxHp(p)), bag: p.bag, cap: sim.capacity(p), level: p.level,
      xp: p.level < sim.MAX_LEVEL ? Math.round(p.xp / sim.nextXp(p) * 40) / 40 : 1, title: sim.title(p), down: Math.ceil(p.down),
      power: [kind, power, about, Math.ceil(p.power)], dash: Math.ceil(p.dash), offer: cards(p),
      builds: Object.entries(sim.TREES).map(([id, t]) => [t.name, t.color, p.perks.filter(x => sim.PERKS[x].tree === id).length, t.power[1]])};
  }
  function publish(now, pads) {
    if (now < lensAt) return;
    lensAt = now + 200;   // five updates a second is plenty for bars, and light on a slow connection
    lenses = {};
    const host = pads[0]?.index;
    for (const [index, seat] of seats) if (typeof index === 'number') lenses[index] = lens(seat, index === host);
  }
  window.couchJoinstick?.describe(() => lenses);

  // ---------- drawing ----------
  const ground = document.createElement('canvas');
  ground.width = sim.W; ground.height = sim.H;
  const gtx = ground.getContext('2d');
  let painted = new Uint8Array(sim.COLS * sim.ROWS).fill(255), paintedFor = null;
  const noise = (a, b) => ((Math.imul(a + 7, 374761393) ^ Math.imul(b + 3, 668265263)) >>> 0) % 1000 / 1000;

  function paint(map, i) {
    const x = (i % sim.COLS) * T, y = Math.floor(i / sim.COLS) * T, type = map.grid[i];
    const box = (color, inset = 0) => { gtx.fillStyle = color; gtx.fillRect(x + inset, y + inset, T - inset * 2, T - inset * 2); };
    box((i + Math.floor(i / sim.COLS)) % 2 ? '#1c1624' : '#201a29');
    for (let k = 0; k < 3; k++) { gtx.fillStyle = '#ffffff0a'; gtx.fillRect(x + noise(i, k) * 28, y + noise(k, i) * 28, 3, 3); }
    if (type === sim.OPEN) return;
    const faces = ['', ['#6e4a3a', '#8b5f48'], ['#585c72', '#767a92'], ['#6e4a3a', '#8b5f48'], ['#585c72', '#767a92'], ['#3a4566', '#4b5880'], ['#17131f', '#2c2739']][type];
    box(faces[0], 1);
    gtx.fillStyle = faces[1];
    gtx.beginPath(); gtx.roundRect(x + 3, y + 2, T - 6, T - 9, 6); gtx.fill();
    if (type === sim.BEDROCK) {
      gtx.strokeStyle = '#4a4360'; gtx.lineWidth = 2; gtx.beginPath();
      gtx.moveTo(x + 5, y + noise(i, 1) * 28); gtx.lineTo(x + 16, y + 16); gtx.lineTo(x + 28, y + noise(i, 2) * 28); gtx.stroke();
      return;
    }
    if (type >= sim.COPPER) {
      gtx.fillStyle = rock[type];
      for (let k = 0; k < (type === sim.CRYSTAL ? 3 : 4); k++) {
        const px = x + 7 + noise(i, k + 5) * 17, py = y + 6 + noise(k + 9, i) * 16, r = type === sim.CRYSTAL ? 6 : 3.5;
        gtx.beginPath(); gtx.moveTo(px, py - r); gtx.lineTo(px + r * .8, py); gtx.lineTo(px, py + r); gtx.lineTo(px - r * .8, py); gtx.fill();
      }
    }
  }
  function terrain(map) {
    if (paintedFor !== map) { paintedFor = map; painted.fill(255); }
    for (let i = 0; i < painted.length; i++) {
      if (painted[i] === map.grid[i]) continue;
      painted[i] = map.grid[i];
      paint(map, i);
    }
    ctx.drawImage(ground, 0, TOP);
    // Cracks show how close a block is to breaking.
    ctx.strokeStyle = '#000b'; ctx.lineWidth = 2;
    for (let i = 0; i < painted.length; i++) {
      if (!map.damage[i]) continue;
      const done = map.damage[i] / sim.BLOCKS[map.grid[i]]?.hp, c = sim.centre(i);
      for (let k = 0; k < Math.ceil(done * 4); k++) {
        const a = noise(i, k) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(c.x, c.y + TOP); ctx.lineTo(c.x + Math.cos(a) * 14, c.y + TOP + Math.sin(a) * 14); ctx.stroke();
      }
    }
  }

  const circle = (x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  const ring = (x, y, r, color, width = 2, share = 1) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * share); ctx.stroke(); };
  function text(value, x, y, size, color = '#fff', align = 'center') {
    ctx.font = `900 ${size}px ui-rounded, system-ui, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size / 5); ctx.strokeStyle = '#120d1acc'; ctx.lineJoin = 'round';
    ctx.strokeText(value, x, y); ctx.fillStyle = color; ctx.fillText(value, x, y);
  }
  // Glows are painted once per colour and size, then stamped; building a gradient every frame was the biggest cost.
  const glows = new Map();
  function glow(x, y, r, color) {
    const key = color + r;
    let sprite = glows.get(key);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = r * 2;
      const c = sprite.getContext('2d'), g = c.createRadialGradient(r, r, 0, r, r, r);
      g.addColorStop(0, color + '30'); g.addColorStop(1, color + '00');
      c.fillStyle = g; c.fillRect(0, 0, r * 2, r * 2);
      glows.set(key, sprite);
    }
    ctx.drawImage(sprite, x - r, y - r);
  }

  function drawBase(map, side, now) {
    const b = sim.BASES[side], y = b.y + TOP, color = sim.TEAMS[side].color, team = map.teams[side];
    glow(b.x, y, 100, color);
    ring(b.x, y, T * 2.4, color + '55', 2);
    const s = 20 + Math.sin(now / 300) * 2;
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(b.x, y - s * 1.3); ctx.lineTo(b.x + s, y); ctx.lineTo(b.x, y + s * 1.3); ctx.lineTo(b.x - s, y); ctx.fill();
    ctx.fillStyle = '#ffffff88'; ctx.beginPath(); ctx.moveTo(b.x, y - s * 1.3); ctx.lineTo(b.x + s * .35, y); ctx.lineTo(b.x, y + 4); ctx.lineTo(b.x - s * .35, y); ctx.fill();
    ring(b.x, y, 36, '#0008', 6);
    ring(b.x, y, 36, color, 6, Math.max(.001, team.core / sim.CORE_HP));
  }

  function drawMiner(p, now) {
    const x = p.x, y = p.y + TOP, color = sim.TEAMS[p.side].color, tree = p.perks.length ? sim.TREES[sim.topTree(p)].color : '#fff';
    glow(x, y, 56, color);
    ctx.globalAlpha = p.safe > 0 && Math.floor(now / 90) % 2 ? .45 : 1;
    circle(x, y + 9, 10, '#0006');
    const angle = Math.atan2(p.fy, p.fx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    // Pickaxe: swings on a strike, spins like a drill while mining.
    const swing = now - (p.swungAt ?? 0) < 160 ? -1.4 + (now - p.swungAt) / 160 * 2.8 : p.mining >= 0 ? Math.sin(now / 35) * .45 : .6;
    ctx.rotate(swing);
    ctx.fillStyle = '#b98a5a'; ctx.fillRect(4, -2, 17, 4);
    ctx.fillStyle = '#dfe6f5'; ctx.beginPath(); ctx.moveTo(20, -10); ctx.quadraticCurveTo(28, 0, 20, 10); ctx.lineTo(18, 0); ctx.fill();
    ctx.rotate(-swing);
    circle(0, 0, 11.5, color);
    circle(2, 0, 7.5, '#f2c9a1');
    circle(-1.5, 0, 8.5, tree);
    circle(6, 0, 3, '#fff6c4');
    ctx.restore();
    ctx.globalAlpha = 1;
    if (now - (p.whirlAt ?? 0) < 350) ring(x, y, 70, '#fff', 6, (now - p.whirlAt) / 350);
    const health = p.hp / sim.maxHp(p);
    ctx.fillStyle = '#000a'; ctx.fillRect(x - 16, y - 24, 32, 5);
    ctx.fillStyle = health > .4 ? color : '#ff4d6a'; ctx.fillRect(x - 16, y - 24, 32 * health, 5);
    for (let i = 0; i < Math.ceil(p.bag / sim.capacity(p) * 5); i++) circle(x - 10 + i * 5, y + 18, 2.6, '#ffd45c');
    if (p.bag >= sim.capacity(p)) text('FULL', x, y + 27, 10, '#ffd45c');
    text(String(p.level), x - 22, y - 21, 10, '#fff');
    if (mode === 'play' && !p.cpu) text(nameOf(p), x, y - 34, 13, color);
    // Players without a phone see their cards over their own head.
    if (mode === 'play' && p.offer && typeof indexOf(p.id) !== 'number') p.offer.forEach((id, i) => text(`${i + 1} ${sim.PERKS[id].name}`, x, y + 40 + i * 15, 12, sim.TREES[sim.PERKS[id].tree].color));
    else if (p.offer) text('▲', x + 20, y - 22, 14, '#ffd45c');
  }

  function draw(map, now, dt) {
    ctx.save();
    ctx.fillStyle = '#120d1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (shake > 0 && !still) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    shake = Math.max(0, shake - dt * 30);
    terrain(map);
    for (const side of [0, 1]) drawBase(map, side, now);
    for (const d of map.drops) {
      circle(d.x, d.y + TOP, 7 + Math.sin(now / 150) * 1.5, '#ffd45c');
      text(String(d.amount), d.x, d.y + TOP - 13, 11, '#ffd45c');
    }
    for (const r of map.rigs) {
      const y = r.y + TOP;
      ctx.save(); ctx.translate(r.x, y); ctx.rotate(now / 120);
      ctx.fillStyle = '#ffd45c'; for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(-2, 0, 4, 15); }
      ctx.restore();
      circle(r.x, y, 7, sim.TEAMS[r.side].color);
    }
    for (const t of map.turrets) {
      const y = t.y + TOP;
      circle(t.x, y, 13, '#2b3150'); ring(t.x, y, 13, sim.TEAMS[t.side].color, 3); circle(t.x, y, 5, sim.TEAMS[t.side].color);
      ring(t.x, y, 150, sim.TEAMS[t.side].color + '1c', 1);
    }
    for (const g of map.golems) {
      const y = g.y + TOP + Math.abs(Math.sin(now / 200 + g.id)) * -3, color = sim.TEAMS[g.side].color;
      glow(g.x, y, 44, color);
      ctx.fillStyle = '#6d7092'; ctx.beginPath(); ctx.roundRect(g.x - 15, y - 15, 30, 30, 8); ctx.fill();
      ctx.fillStyle = color; ctx.fillRect(g.x - 9, y - 6, 6, 5); ctx.fillRect(g.x + 3, y - 6, 6, 5); ctx.fillRect(g.x - 11, y + 5, 22, 3);
      ctx.fillStyle = '#000a'; ctx.fillRect(g.x - 16, y - 23, 32, 4);
      ctx.fillStyle = color; ctx.fillRect(g.x - 16, y - 23, 32 * Math.max(0, g.hp / g.maxHp), 4);
    }
    for (const p of map.players) if (!p.down) drawMiner(p, now);
    for (const b of map.bombs) {
      circle(b.x, b.y + TOP, 9, '#17131f');
      circle(b.x + 6, b.y + TOP - 8, 3 + Math.random() * 3, '#ffd45c');
      ring(b.x, b.y + TOP, b.radius, '#ff6d4a88', 2, 1 - b.fuse / 1.1);
    }
    zaps = zaps.filter(z => (z.life -= dt) > 0);
    for (const z of zaps) {
      ctx.strokeStyle = sim.TEAMS[z.side].color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(z.x, z.y + TOP);
      ctx.lineTo((z.x + z.tx) / 2 + Math.random() * 12 - 6, (z.y + z.ty) / 2 + TOP + Math.random() * 12 - 6); ctx.lineTo(z.tx, z.ty + TOP); ctx.stroke();
    }
    particles = particles.filter(p => (p.life -= dt) > 0);
    for (const p of particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .94; p.vy *= .94;
      ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size / 2, p.y + TOP - p.size / 2, p.size, p.size);
    }
    floats = floats.filter(f => (f.life -= dt) > 0);
    for (const f of floats) { ctx.globalAlpha = Math.min(1, f.life * 2); text(f.text, f.x, f.y + TOP - (1.1 - f.life) * 26, f.size, f.color); }
    ctx.globalAlpha = 1;
    ctx.restore();
    hud(map, dt);
  }

  // The top bar only changes a few times a second, so it is repainted when its numbers change and stamped otherwise.
  const bar = document.createElement('canvas');
  bar.width = sim.W; bar.height = TOP;
  const barCtx = bar.getContext('2d');
  let barKey = '';
  function hud(map, dt) {
    const lines = mode === 'play' && banner && (banner.left -= paused ? 0 : dt) > 0 ? banner : null;
    const key = [map.teams[0].core | 0, map.teams[1].core | 0, Math.round(map.teams[0].golem / sim.GOLEM_COST * 440), Math.round(map.teams[1].golem / sim.GOLEM_COST * 440), Math.ceil(map.left)].join();
    if (key !== barKey) {
      barKey = key;
      ctx = barCtx;
      barCtx.clearRect(0, 0, sim.W, TOP);
      paintHud(map);
      ctx = screen;
    }
    ctx.drawImage(bar, 0, 0);
    if (lines) text(lines.text, sim.W / 2, TOP + 26, 24, lines.color);
  }
  function paintHud(map) {
    ctx.fillStyle = '#1b1427'; ctx.fillRect(0, 0, sim.W, TOP);
    for (const side of [0, 1]) {
      const team = map.teams[side], color = sim.TEAMS[side].color, x = side ? sim.W - 16 : 16, to = side ? -1 : 1, width = 440;
      const bar = (y, h, share, fill) => { ctx.fillStyle = '#ffffff18'; ctx.fillRect(side ? x - width : x, y, width, h); ctx.fillStyle = fill; ctx.fillRect(side ? x - width * share : x, y, width * share, h); };
      text(`${sim.TEAMS[side].name} CORE`, x, 15, 18, color, side ? 'right' : 'left');
      text(String(Math.ceil(team.core)), x + to * width, 15, 16, '#fff', side ? 'left' : 'right');
      bar(28, 12, team.core / sim.CORE_HP, color);
      bar(45, 5, team.golem / sim.GOLEM_COST, '#ffd45c');
      text('next golem', x + to * (width + 8), 48, 10, '#b9a9d0', side ? 'right' : 'left');
    }
    const left = Math.ceil(map.left), overtime = left <= 60;
    text(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, sim.W / 2, 26, 34, overtime ? '#ff6178' : '#fff');
    if (overtime) text('OVERTIME · cores crack ×2', sim.W / 2, 50, 11, '#ff6178');
  }

  // ---------- loop ----------
  function roster(pads) {
    const list = pads.map(seatFor);
    const signature = JSON.stringify(list.map(s => [s.name, s.side]));
    if ($('#roster').dataset.signature !== signature) {
      $('#roster').dataset.signature = signature;
      $('#roster').replaceChildren(...[0, 1].map(side => {
        const column = gameElement('div');
        column.style.setProperty('--c', sim.TEAMS[side].color);
        const mine = list.filter(s => s.side === side).map(s => gameElement('li', {text: s.name}));
        while (mine.length < 2) mine.push(gameElement('li', {text: 'CPU', className: 'cpu'}));
        const ul = gameElement('ul');
        ul.append(...mine);
        column.append(gameElement('b', {text: sim.TEAMS[side].name}), ul);
        return column;
      }));
    }
    const invite = window.couchJoinstick?.invite();
    $('#invite').hidden = !invite;
    if (invite) {
      updateGameText($('#code'), invite.code);
      if (invite.qrImage && $('#qr').getAttribute('src') !== invite.qrImage) $('#qr').src = invite.qrImage;
    }
  }

  function frame(now) {
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    const pads = controllers(), inputs = {};
    const onButton = Boolean(document.activeElement?.closest?.('button'));
    for (const [n, pad] of pads.entries()) {
      const down = i => Boolean(pad.buttons[i]?.pressed), [x = 0, y = 0] = pad.axes;
      const is = {a: down(0), b: down(1), x: down(2), pause: down(9) || (typeof pad.index === 'number' && phoneName(pad.index) !== undefined && down(7)),
        one: down(14), two: down(12), three: down(15)};
      // A controller's first reading counts as already held, so joining never triggers anything.
      const was = held.get(pad.index) ?? Object.fromEntries(Object.keys(is).map(k => [k, true]));
      held.set(pad.index, is);
      const pressed = k => is[k] && !was[k];
      if (pad.index === 'keyboard' && onButton) continue;
      if (mode === 'menu') {
        if (pressed('x')) { const seat = seatFor(pad); seat.side = 1 - seat.side; }
        else if (pressed('a') && (n === 0 || pads.length === 1)) start();
        else if (pressed('b')) window.couchJoinstick?.backToLobby();
      } else if (mode === 'results') {
        if (pressed('a')) start();
        else if (pressed('x') && now > rematchAt) toMenu();
        else if (pressed('b') && now > rematchAt) window.couchJoinstick?.backToLobby();
      } else {
        if (pressed('pause')) pause();
        else if (paused && pressed('a')) pause(false);
        else if (paused && pressed('x')) toMenu();
        if (mode !== 'play' || paused) continue;
        const seat = seatFor(pad);
        if (!state.players.some(p => p.id === seat.id)) {
          // A late joiner takes over a CPU, on their own side if one is free there.
          const bot = state.players.find(p => p.cpu && p.side === seat.side) ?? state.players.find(p => p.cpu);
          if (bot) { bot.cpu = false; seat.id = bot.id; seat.side = bot.side; }
          else { sim.addPlayer(state, {id: seat.id}); seat.side = state.players.at(-1).side; }
          cast.set(seat.id, seat);
        }
        inputs[seat.id] = {x, y, strike: is.a, dash: is.b, power: is.x, pick: pressed('one') ? 0 : pressed('two') ? 1 : pressed('three') ? 2 : -1};
      }
    }

    if (mode === 'menu') roster(pads);
    owed = paused ? 0 : owed + dt;
    while (owed >= sim.TICK) {
      owed -= sim.TICK;
      if (mode === 'play') handle(sim.step(state, inputs), true);
      else if (mode === 'menu') {
        handle(sim.step(backdrop), false);
        if (backdrop.over) backdrop = demo();
      }
    }
    publish(now, pads);
    draw(state ?? backdrop, now, paused ? 0 : dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
