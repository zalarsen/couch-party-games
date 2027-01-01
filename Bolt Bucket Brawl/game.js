'use strict';

// Match flow, input and screens: draft, build, brawl. Rules and physics live in sim.js, painting in art.js,
// sound in audio.js, and the phone screen in phone-controllers/public/phone/bots-controller.js.
(() => {
  const sim = window.brawl;
  const {PIECES, TIERS, COLS, ROWS, FLOOR} = sim;
  const $ = selector => document.querySelector(selector);
  const canvas = $('#stage'), ctx = canvas.getContext('2d');
  const art = window.brawlArt(ctx), sounds = window.brawlAudio();
  const {TEAMS, KINDS, TIER_COLORS, BUTTONS, circle, box, text, fx} = art;
  const S = 50, GROUND = FLOOR * S;   // arena pixels to a cell
  const colors = ['#ff6b81', '#4fe0d0', '#ff9f43', '#5fb3ff', '#8ef06b', '#ff9ff3', '#ffe066', '#e8ecf5'];
  const NAMES = [['Sir', 'Lil', 'Captain', 'Old', 'Doctor', 'Big', 'Princess', 'Uncle'], ['Clanks', 'Rusty', 'Toaster', 'Wobbles', 'Crunch', 'Sprocket', 'Meatball', 'Kevin'], ['-a-Lot', ' Jr', ' 3000', ' the Dented', ' McBolt', ' of Doom', '', ' Supreme']];
  const WRECK = {lead: .9, spin: 1.7, lock: .5, after: .9, tail: .8, drop: 140};   // seconds, and how far down the benches sit
  const TURN_TIME = 15, BUILD_TIME = 45, PER_ROW = 10, CARD = {w: 138, h: 152, gap: 12, y: 118};
  const MODES = {versus: [0, 1], squads: [0, 0, 1, 1], ffa: [0, 1, 2, 3], boss: [0, 1]};   // the side of each machine
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // ?fan=5 on the game's or the lobby's address changes how hard Box Fans blow (0 to 25, normally 1).
  const fanPower = (() => {
    const addresses = [location.search];
    try { if (window.parent !== window) addresses.push(window.parent.location.search); } catch {}
    const value = addresses.map(search => new URLSearchParams(search).get('fan')).find(v => v !== null && v !== '');
    return Number.isFinite(Number(value)) && value !== undefined ? Math.max(0, Math.min(25, Number(value))) : 1;
  })();
  // Parts switched out of the party box, remembered on this screen.
  const PARTS = Object.keys(PIECES).filter(id => PIECES[id].weight);
  const off = new Set();
  try { for (const id of JSON.parse(localStorage.getItem('bots-parts-off') ?? '[]')) if (PARTS.includes(id)) off.add(id); } catch {}

  // Match settings. Each is a button in the menu, so Player 1's phone lists them too.
  const SETTINGS = [
    {key: 'mode', label: 'Mode', options: [['versus', 'Team Versus'], ['squads', 'Double Trouble (2 bots each)'], ['ffa', '4-Bot Free-for-All'], ['boss', 'Boss Rush (co-op)']]},
    {key: 'arena', label: 'Arena', options: [['tour', 'World tour'], ...Object.entries(sim.ARENAS).map(([id, a]) => [id, a.name])]},
    {key: 'chaos', label: 'Chaos', options: [['some', 'Sometimes'], ['always', 'Every round'], ['off', 'Off']]},
    {key: 'target', label: 'First to', options: [[3, '3 wins'], [5, '5 wins'], [1, '1 win']]},
    {key: 'parts', label: 'Parts', options: [[0, '']]},
  ];
  for (const setting of SETTINGS) setting.at = 0;
  const chosen = key => { const setting = SETTINGS.find(x => x.key === key); return setting.options[setting.at][0]; };

  const keys = new Set(), held = new Map(), players = new Map();   // players: controller index -> seat
  let mode = 'menu', paused = false, keyboardJoined = false, last = performance.now();
  let game = 'versus', machines = [], wins, round, deck, pilots, queue, clock, fight, demo, delay, banner = '', bannerAt = 0;
  let wreck, row = 0, stage, lives, arena, chaos, TARGET = 3, totals, tour = [];
  let shake = 0, wordAt = 0, flash = 0, freeze = 0, slow = 0, cam = {x: 800, zoom: 1}, seconds = 0, lastTick = 0;

  const pick = list => list[Math.floor(Math.random() * list.length)];
  const announce = value => { if (value !== banner) { banner = value; bannerAt = seconds; } };
  const boss = () => game === 'boss';
  const sides = () => [...new Set(machines.map(m => m.side))];
  const facesLeft = m => m >= machines.length / 2;
  const sideName = side => game === 'squads' ? TEAMS[side].name : machines.find(m => m.side === side).name;
  const isGadget = type => Boolean(PIECES[type].fire);
  const nameOf = card => (card.super ? 'Super ' : '') + PIECES[card.type].name;
  const SUPER_CHANCE = .4;   // of a super rare card being on the table in any one round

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
        buttons: {0: key('Space'), 1: key('KeyB'), 2: key('KeyX'), 3: key('KeyC'), 9: {pressed: keys.has('KeyP') || keys.has('Escape')}}});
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
  const pilotOf = id => pilots?.find(p => p.seat.id === id);

  // ---------- flow ----------
  function show(id) {
    for (const panel of ['menu', 'paused', 'results', 'parts-menu']) $('#' + panel).hidden = panel !== id;
    document.activeElement?.blur();
  }

  function toMenu() { mode = 'menu'; paused = false; fight = demo = null; fx.clear(); sounds.music('off'); show('menu'); }

  const silly = () => NAMES.map(pick).join('');

  function start() {
    // Nobody who has left gets a seat in the new match.
    const present = new Set(controllers().map(pad => pad.index));
    for (const index of players.keys()) if (!present.has(index)) players.delete(index);
    if (!players.size) { keyboardJoined = true; seatFor({index: 'keyboard'}); }
    sounds.wake();
    game = chosen('mode');
    TARGET = chosen('target');
    stage = 0;
    lives = 3;
    totals = {dealt: {}, sabotage: {}, fired: {}};
    tour = ['yard'];
    machines = MODES[game].map((side, m) => ({side, name: silly(), grid: sim.newGrid(m >= MODES[game].length / 2 ? 1 : 0)}));
    if (boss()) Object.assign(machines[1], {name: sim.BOSSES[0].name, grid: sim.bossGrid(0)});
    wins = [0, 0, 0, 0];
    round = 0;
    demo = null;
    startDraft();
  }

  // Who is building for which side. A side with nobody on it gets a CPU.
  function crews() {
    const humans = [...players.values()];
    return sides().filter(side => !(boss() && side === 1)).map(side => {
      const crew = game === 'ffa' ? humans.filter((p, i) => i % machines.length === side) : boss() ? humans : humans.filter(p => p.team === side);
      return {side, crew: crew.length ? crew : [{id: 'cpu' + side, color: '#b9b3cc', name: 'CPU', cpu: true}]};
    });
  }

  const makePilot = (seat, side, left) => ({seat, side, left, tray: [], hand: null, key: 0, dir: 0, x: 3, y: 2, bench: machines.findIndex(m => m.side === side), slot: 0, wait: 1, repeat: 0});

  function startDraft() {
    mode = 'draft';
    round++;
    fight = null;
    fx.clear();
    show();
    // Free-for-all: everyone moves one spot along each round.
    if (game === 'ffa' && round > 1) {
      const facing = machines.map((m, i) => facesLeft(i));
      const moved = machines.map((m, i) => ({m, was: facing[i]}));
      moved.unshift(moved.pop());
      machines = moved.map(({m, was}, i) => (was === facesLeft(i) ? m : {...m, grid: sim.mirror(m.grid)}));
    }
    // The next arena is announced now, so you can draft for it.
    if (chosen('arena') !== 'tour') arena = chosen('arena');
    else {
      if (!tour.length) tour = Object.keys(sim.ARENAS).sort(() => Math.random() - .5);
      arena = tour.shift();
    }
    const odds = {some: round > 1 ? .5 : 0, always: 1, off: 0}[chosen('chaos')];
    chaos = Math.random() < odds ? pick(Object.keys(sim.CHAOS)) : null;

    const best = Math.max(...wins), signed = [];
    const teams = crews().sort((a, b) => wins[a.side] - wins[b.side]);   // whoever is behind picks first
    for (const {side, crew} of teams) {
      // Three parts for each machine (five against a boss), never fewer than two each; the side that is behind gets one more.
      const parts = boss() ? 5 : machines.filter(m => m.side === side).length * 3;
      const each = Math.max(2, Math.ceil(parts / crew.length));
      const behind = boss() ? lives < 3 : wins[side] < best;
      crew.forEach((seat, rank) => signed.push({rank, pilot: makePilot(seat, side, each + (rank === 0 && behind ? 1 : 0))}));
    }
    pilots = signed.sort((a, b) => a.rank - b.rank).map(x => x.pilot);   // one from each side in turn
    // Snake order: down the list, back up, until everybody has their picks.
    queue = [];
    const owed = new Map(pilots.map(p => [p, p.left]));
    for (let lap = 0; [...owed.values()].some(Boolean); lap++) {
      for (const p of lap % 2 ? [...pilots].reverse() : pilots) if (owed.get(p)) { queue.push(p); owed.set(p, owed.get(p) - 1); }
    }
    deck = sim.deal(Math.min(PER_ROW * 3, queue.length + 4), Math.random, boss() ? stage : (round - 1) * .6, off, SUPER_CHANCE);
    if (round > 2) startWreck();
    else openDraft();
  }

  function openDraft() {
    mode = 'draft';
    announce(boss() ? `BOSS ${stage + 1}: ${machines[1].name}` : `ROUND ${round}`);
    sounds.music('build');
    nextTurn();
  }

  // Before round 3 every player bot takes one hit, and two from then on. Bot by bot, a highlight circles the parts
  // and stops on each victim, then that bot's victims blow off together.
  function startWreck() {
    const count = round === 3 ? 1 : 2, list = [];
    let t = WRECK.lead;
    machines.forEach((machine, m) => {
      if (boss() && m === 1) return;
      const left = [...machine.grid], core = left.findIndex(c => c?.type === 'core');
      const angle = i => Math.atan2(Math.floor(i / COLS) - Math.floor(core / COLS), i % COLS - core % COLS);
      const mine = sim.wear([...left], count).map(part => {
        const cells = [part, ...part.fell], at = part.y * COLS + part.x;
        const ring = left.map((c, i) => i).filter(i => left[i] && i !== core).sort((a, b) => angle(a) - angle(b));
        const hops = ring.length * Math.max(2, Math.ceil(14 / ring.length)) + ring.indexOf(at);
        for (const c of cells) left[c.y * COLS + c.x] = null;
        const hit = {m, part, cells, ring, hops, hop: -1, start: t, lock: t + WRECK.spin};
        t += WRECK.spin + WRECK.lock;
        return hit;
      });
      for (const hit of mine) list.push(Object.assign(hit, {boom: t}));
      if (mine.length) t += WRECK.after;
    });
    wreck = {count, list, end: t + WRECK.tail, time: 0};
    mode = 'wreck';
    announce('WEAR AND TEAR!');
    sounds.music('off');
    sounds.play('tick');
  }

  function stepWreck(dt) {
    wreck.time += dt;
    for (const hit of wreck.list) {
      if (hit.gone || wreck.time < hit.start) continue;
      // The highlight slows down as it comes to rest.
      const u = Math.min(1, (wreck.time - hit.start) / WRECK.spin), hop = Math.floor(hit.hops * (1 - (1 - u) ** 2));
      if (hop !== hit.hop) { hit.hop = hop; sounds.play(u < 1 ? 'tick' : 'grab'); }
      if (wreck.time < hit.boom) continue;
      hit.gone = true;
      const machine = machines[hit.m], {cell} = bench(hit.m);
      for (const part of hit.cells) {
        const at = cellAt(hit.m, part.x, part.y), y = at.y + WRECK.drop;
        machine.grid[part.y * COLS + part.x] = null;
        fx.debris(at.x, y, TEAMS[machine.side].color, 18);
        fx.sparks(at.x, y, 30, '#ffb347');
        fx.smoke(at.x, y, 8, cell * .3);
        fx.ring(at.x, y, cell * 1.3, '#ff8b8b');
      }
      shake = Math.max(shake, 14);
      sounds.play('break');
    }
    if (wreck.time >= wreck.end) openDraft();
  }

  const freeSlot = from => { for (let n = 0; n < deck.length; n++) { const i = (from + n) % deck.length; if (deck[i]) return i; } return -1; };

  function nextTurn() {
    if (!queue.length) return startBuild();
    const p = queue[0];
    clock = TURN_TIME;
    p.wait = p.seat.cpu ? 1.1 : .25;
    p.slot = Math.max(0, freeSlot(p.slot));
    buzz(p.seat.id, [40, 40, 80]);
    sounds.play('tick');
  }

  function draft(slot) {
    const p = queue[0], card = deck[slot];
    if (!p || !card) return sounds.play('nope');
    deck[slot] = null;
    p.tray.push(card);
    p.left--;
    queue.shift();
    const {x, y} = cardAt(slot);
    fx.ring(x + CARD.w / 2, y + CARD.h / 2, 90, p.seat.color);
    fx.sparks(x + CARD.w / 2, y + CARD.h / 2, 10 + card.tier * 14, TIER_COLORS[card.tier]);
    if (card.super) { fx.word('SUPER RARE!', x + CARD.w / 2, y, '#ff5d73', 52); fx.confetti(80); sounds.play('win'); }
    else if (card.tier === 3) { fx.word('LEGENDARY!', x + CARD.w / 2, y, TIER_COLORS[3], 44); sounds.play('win'); }
    else sounds.play(card.type === 'chicken' ? 'squawk' : 'grab');
    buzz(p.seat.id, 40);
    nextTurn();
  }

  // The CPU (and the turn timer) goes for the rarest thing on the table.
  const bestCard = () => deck.map((card, i) => card && [card.tier * 2 + (card.super ? 20 : 0) + Math.random() * 3, i]).filter(Boolean).sort((a, b) => b[0] - a[0])[0]?.[1];

  // ---------- building ----------
  function startBuild() {
    mode = 'build';
    clock = BUILD_TIME;
    lastTick = 0;
    for (const p of pilots) takeNext(p);
    announce('BOLT IT ON!');
  }

  // The button with the fewest of this player's gadgets on it.
  function freeKey(owner) {
    const used = [0, 0, 0, 0];
    for (const m of machines) for (const cell of m.grid) if (cell && cell.owner === owner && isGadget(cell.type)) used[cell.key]++;
    return used.indexOf(Math.min(...used));
  }

  const benchesFor = p => machines.map((m, i) => i).filter(i => PIECES[p.hand.type].any || machines[i].side === p.side);
  const partsOn = i => machines[i].grid.filter(Boolean).length;

  function takeNext(p) {
    p.hand = p.tray.shift() ?? null;
    p.wait = 1;
    if (!p.hand) return;
    // Start on your own emptiest machine.
    p.bench = machines.map((m, i) => i).filter(i => machines[i].side === p.side).sort((a, b) => partsOn(a) - partsOn(b))[0];
    p.dir = facesLeft(p.bench) ? 2 : 0;
    p.key = freeKey(p.seat.id);
    p.x = 3; p.y = 2;
  }

  // Swap the part in hand for one still waiting, so you can place them in any order.
  function choose(p, n) {
    const card = p.tray[n], held = p.hand;
    if (!card || !held) return;
    p.tray[n] = held;
    p.hand = card;
    if (!benchesFor(p).includes(p.bench)) p.bench = benchesFor(p)[0];
    p.dir = facesLeft(p.bench) ? 2 : 0;
    p.key = freeKey(p.seat.id);
    sounds.play('move');
  }

  function spots(p) {
    const list = [];
    for (const bench of benchesFor(p)) {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (sim.canPlace(machines[bench].grid, x, y, p.hand.type)) list.push({bench, x, y});
    }
    return list;
  }

  function bolt(p) {
    const {type} = p.hand, machine = machines[p.bench];
    if (!sim.place(machine.grid, p.x, p.y, type, p.dir, p.seat.id, p.key, p.hand.super)) { sounds.play('nope'); return buzz(p.seat.id, 80); }
    const {x, y} = cellAt(p.bench, p.x, p.y);
    fx.sparks(x, y, 14, p.seat.color);
    fx.ring(x, y, 60, p.seat.color);
    if (machine.side !== p.side) {
      totals.sabotage[p.seat.id] = (totals.sabotage[p.seat.id] ?? 0) + 1;
      fx.word(type === 'wrench' ? 'YOINK!' : 'SABOTAGE!', x, y - 30, '#ffa63d', 32);
    }
    if (type === 'wrench') fx.debris(x, y, TEAMS[machine.side].color, 10);
    sounds.play(type === 'chicken' ? 'squawk' : 'bolt');
    buzz(p.seat.id, 30);
    takeNext(p);
  }

  // CPUs and the clock use this: a sensible-ish spot for whatever is held.
  function autoBolt(p) {
    const {type} = p.hand, spec = PIECES[type];
    let list = spots(p);
    const wanted = list.filter(s => (machines[s.bench].side === p.side) !== Boolean(spec.any));
    if (wanted.length) list = wanted;
    else if (spec.any) list = [];   // never sabotage ourselves
    const score = s => {
      const front = facesLeft(s.bench) ? -1 : 1;
      return Math.random() * 3 + (PIECES[type].speed ? s.y * 3
        : ['balloon', 'hammer', 'flail', 'zapper', 'propeller', 'cloud', 'umbrella', 'copier', 'snowglobe', 'opera'].includes(type) ? -s.y * 2 + (type === 'hammer' ? s.x * front : 0)
          : type === 'spring' ? s.y * 2 : ['toolkit', 'shield', 'mattress', 'tape', 'recycler', 'crashdummy', 'cat', 'lunch', 'extinguisher', 'ejector', 'sandbag'].includes(type) ? -Math.abs(s.x - 3) - Math.abs(s.y - 3)
            : ['bumper', 'cactus', 'glue', 'fangs', 'mousetrap', 'sock', 'whoopee', 'gnome', 'bubblewrap'].includes(type) || spec.turns && type !== 'rocket' ? s.x * front * 2 : type === 'wrench' ? 0 : s.y);
    };
    const best = list.map(s => [score(s), s]).sort((a, b) => b[0] - a[0])[0]?.[1];
    if (!best) return takeNext(p);
    Object.assign(p, best);
    p.dir = facesLeft(p.bench) ? 2 : 0;
    bolt(p);
  }

  // Stick movement with a short delay before it repeats.
  function steps(p, is, pressed, dt) {
    const dx = is.left ? -1 : is.right ? 1 : 0, dy = is.up ? -1 : is.down ? 1 : 0;
    p.repeat -= dt;
    if (!dx && !dy) { p.repeat = 0; return null; }
    if (p.repeat > 0) return null;
    p.repeat = pressed('left') || pressed('right') || pressed('up') || pressed('down') ? .3 : .13;
    sounds.play('move');
    return [dx, dy];
  }

  function steerDraft(p, is, pressed, dt) {
    if (p !== queue[0]) return;
    const step = steps(p, is, pressed, dt);
    if (step) p.slot = (p.slot + step[0] + step[1] * PER_ROW + deck.length * 3) % deck.length;
    if (pressed('a')) draft(p.slot);
  }

  function steerBuild(p, is, pressed, dt) {
    if (!p.hand) return;
    const step = steps(p, is, pressed, dt);
    if (step) {
      p.x += step[0];
      p.y = Math.max(0, Math.min(ROWS - 1, p.y + step[1]));
      if (p.x < 0 || p.x >= COLS) {   // walk across to the next bench you are allowed to touch
        const allowed = benchesFor(p), at = allowed.indexOf(p.bench), to = allowed[at + (p.x < 0 ? -1 : 1)];
        if (to === undefined) p.x = Math.max(0, Math.min(COLS - 1, p.x));
        else {
          if (facesLeft(to) !== facesLeft(p.bench)) p.dir = (p.dir + 2) % 4;
          p.bench = to;
          p.x = (p.x + COLS) % COLS;
        }
      }
    }
    if (pressed('x')) { p.dir = (p.dir + 1) % 4; sounds.play('turn'); }
    if (pressed('y') && isGadget(p.hand.type)) { p.key = (p.key + 1) % 4; sounds.play('turn'); }
    if (pressed('b')) { sounds.play('nope'); takeNext(p); }
    else if (pressed('a')) bolt(p);
  }

  // CPU turns, and cover for anyone who has dropped out.
  function think(p, dt) {
    if ((p.wait -= dt) > 0) return;
    if (mode === 'draft') draft(bestCard());
    else if (p.hand) autoBolt(p);
  }

  function startFight() {
    for (const p of pilots) while (p.hand) autoBolt(p);   // anything still held gets bolted on in a hurry
    mode = 'fight';
    fight = sim.createFight(machines.map(m => m.grid), {arena, chaos, fan: fanPower, sides: machines.map(m => m.side),
      ...(boss() && {hp: [1, sim.BOSSES[stage].hp], core: [1, sim.BOSSES[stage].core]})});
    delay = 2.6;
    shake = freeze = slow = 0;
    cam = {x: fight.w * S / 2, zoom: 1600 / (fight.w * S)};
    fx.clear();
    announce(chaos ? sim.CHAOS[chaos].name.toUpperCase() + '!' : sim.ARENAS[arena].name.toUpperCase());
    sounds.music('off');
    sounds.play('ready');
  }

  function endFight() {
    const w = fight.winner;
    for (const [id, amount] of Object.entries(fight.dealt)) totals.dealt[id] = (totals.dealt[id] ?? 0) + amount;
    if (boss()) { if (w === 0) wins[0]++; else lives--; }
    else if (w >= 0) wins[w]++;
    mode = 'over';
    delay = 3.6;
    announce(boss() ? (w === 0 ? `${machines[1].name} IS SCRAP!` : lives ? `${lives} ${lives > 1 ? 'TRIES' : 'TRY'} LEFT` : 'SCRAPPED!')
      : w < 0 ? 'MUTUAL SCRAPPING!' : `${sideName(w)} WINS!`);
    sounds.music('off');
    const good = boss() ? w === 0 : w >= 0;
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
    const champion = boss() ? (wins[0] >= sim.BOSSES.length ? 0 : lives ? -1 : 1) : wins.findIndex(n => n >= TARGET);
    if (boss() && champion < 0 && wins[0] > stage) {   // on to the next boss
      stage = wins[0];
      Object.assign(machines[1], {name: sim.BOSSES[stage].name, grid: sim.bossGrid(stage)});
    }
    if (champion < 0) return startDraft();
    mode = 'results';
    delay = 1.5;
    announce('');
    show('results');
    awards();
    if (!boss() || champion === 0) fx.confetti(220);
    $('#winner').textContent = boss() ? (champion === 0 ? 'You scrapped every boss!' : `${machines[1].name} wins…`)
      : game === 'ffa' ? `${sideName(champion)} is the last bot standing!` : `${TEAMS[champion].name} takes the trophy!`;
    $('#series').textContent = boss() ? `${wins[0]} of ${sim.BOSSES.length} bosses beaten, with ${lives} tries to spare.`
      : sides().map(side => `${sideName(side)}: ${wins[side]}`).join(' · ');
    $('#lobby').hidden = !window.couchJoinstick;
  }

  // ---------- phones ----------
  const brief = card => card && [card.type, card.tier, card.super ? 1 : 0];
  function lens(seat) {
    const p = pilotOf(seat.id);
    const base = {color: seat.color, name: seat.name, side: p?.side ?? seat.team};
    if (mode === 'menu' || mode === 'parts') return {...base, phase: 'menu'};
    if (mode === 'results') return {...base, phase: 'over'};
    if (!p || mode === 'wreck') return {...base, phase: 'watch'};
    if (mode === 'draft') {
      return {...base, phase: 'draft', turn: queue[0] === p, who: queue[0]?.seat.name ?? '', picks: p.left,
        cursor: p.slot, cards: deck.map(brief), tray: p.tray.map(brief)};
    }
    if (mode === 'build') {
      const benches = !p.hand ? [] : benchesFor(p).map(m => ({m, side: machines[m].side, name: machines[m].name,
        cells: machines[m].grid.flatMap((c, i) => c ? [[i, c.type, c.dir, c.super ? 1 : 0]] : []),
        ok: [...machines[m].grid.keys()].filter(i => sim.canPlace(machines[m].grid, i % COLS, Math.floor(i / COLS), p.hand.type))}));
      return {...base, phase: 'place', held: brief(p.hand), key: p.key, dir: p.dir, at: p.bench, benches, queue: p.tray.map(brief)};
    }
    // In the brawl each button lists the gadgets this player hung on it.
    const buttons = [[], [], [], []];
    let wheels = 0, aims = 0;
    for (const part of fight.parts) {
      if (part.owner !== seat.id || !sim.attached(fight, part)) continue;
      if (sim.aimable(part.type)) aims++;
      if (PIECES[part.type].speed) wheels++;
      else if (isGadget(part.type)) buttons[part.key].push([part.type, part.tier, part.ready <= fight.time && !part.used ? 1 : 0, part.used ? 1 : 0]);
    }
    return {...base, phase: 'fight', buttons, wheels, aims};
  }
  let lenses = {}, lensAt = 0;
  function publish(now) {
    if (now < lensAt) return;
    lensAt = now + 120;
    lenses = {};
    for (const [index, seat] of players) if (typeof index === 'number') lenses[index] = lens(seat);
  }
  window.couchJoinstick?.describe(() => lenses);
  // A tap on the phone: draft a card, or move the gadget being held to another button.
  window.couchJoinstick?.onStudioMessage((index, message) => {
    const p = pilotOf(index);
    if (!p || paused) return;
    if (mode === 'draft' && queue[0] === p && Number.isInteger(message.pick) && deck[message.pick]) draft(message.pick);
    else if (mode === 'draft' && queue[0] === p && Number.isInteger(message.look) && deck[message.look]) p.slot = message.look;
    else if (mode === 'build' && p.hand && Array.isArray(message.drop)) {
      const [m, i] = message.drop;
      if (benchesFor(p).includes(m) && Number.isInteger(i) && i >= 0 && i < COLS * ROWS) {
        if (facesLeft(m) !== facesLeft(p.bench)) p.dir = (p.dir + 2) % 4;
        Object.assign(p, {bench: m, x: i % COLS, y: Math.floor(i / COLS)});
        bolt(p);
      }
    }
    else if (mode === 'build' && p.hand && Number.isInteger(message.take)) choose(p, message.take);
    else if (mode === 'build' && p.hand && message.turn && PIECES[p.hand.type].turns) { p.dir = (p.dir + 1) % 4; sounds.play('turn'); }
    else if (mode === 'build' && p.hand && message.toss) { sounds.play('nope'); takeNext(p); }
    else if (mode === 'build' && p.hand && [0, 1, 2, 3].includes(message.key) && isGadget(p.hand.type)) { p.key = message.key; sounds.play('turn'); }
  });

  // ---------- what the physics reports ----------
  const WORDS = ['BONK!', 'CLANG!', 'KRUNCH!', 'WHAM!', 'DOINK!', 'SMASH!'];
  function react(events, quiet) {
    for (const e of events) {
      if (e.type === 'over') { if (!quiet) endFight(); continue; }
      const x = e.x * S, y = e.y * S, say = name => { if (!quiet) sounds.play(name, e.amount); };
      const color = () => TEAMS[(fight ?? demo).sides[e.part.team]].color;
      if (e.type === 'hit') {
        fx.sparks(x, y, Math.min(16, 3 + e.amount / 4));
        say('clang');
        if (e.amount > 26 && seconds - wordAt > .7) { wordAt = seconds; fx.word(pick(WORDS), x, y - 30, '#ffe066'); fx.ring(x, y, 70); if (!quiet) shake = Math.max(shake, 12); }
        if (!quiet) shake = Math.max(shake, Math.min(10, e.amount / 4));
        if (e.part.type === 'core' && !quiet) buzz(e.part.owner, 60);
      } else if (e.type === 'break') {
        fx.debris(x, y, color(), 9);
        fx.smoke(x, y, 7);
        say(e.part.type === 'chicken' ? 'squawk' : 'break');
        if (e.part.type === 'chicken') fx.feathers(x, y);
        if (e.part.type === 'balloon') fx.word('POP!', x, y, '#ff7ba8');
        if (e.part.type === 'core') {
          fx.ring(x, y, 220, color()); fx.debris(x, y, color(), 40); fx.smoke(x, y, 25, 30);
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
      } else if (e.type === 'candy') { fx.confetti(90); fx.ring(x, y, 4 * S, '#ff9ff3'); fx.word('CANDY!', x, y - 50, '#ff9ff3', 60); say('candy'); }
      else if (e.type === 'thunder') { fx.bolt(x, y - 6 * S, x, y); fx.sparks(x, y, 18, '#ffe066'); say('thunder'); if (!quiet) { flash = Math.max(flash, .25); shake = Math.max(shake, 10); } }
      else if (e.type === 'paint') { fx.sparks(x, y, 30, '#ff4fa3'); fx.word('SPLAT!', x, y - 40, '#ff4fa3', 38); say('paint'); }
      else if (e.type === 'squeak') { fx.ring(x, y, 70, '#bff4ff'); fx.word('SQUEAK!', x, y - 50, '#bff4ff', 34); say('squeak'); }
      else if (e.type === 'stuck') { fx.word('FOR YOU!', x, y - 50, '#d5bcff', 34); say('stuck'); }
      else if (e.type === 'sneeze') { fx.smoke(x, y - 10, 10, 16, '#e9edf7'); fx.word('ACHOO!', x, y - 60, '#fff6e0', 40); say('sneeze'); }
      else if (e.type === 'warp') { fx.ring(x, y, 90, '#7ef0ff'); fx.sparks(x, y, 20, '#3fa9ff'); say('warp'); }
      else if (e.type === 'bounce') { fx.ring(x, y, 60, '#fff6e0'); say('bounce'); }
      else if (e.type === 'boing') { fx.ring(x, y, 46, '#ff9ff3'); say('boing'); }
      else if (e.type === 'miss') say('nope');
      else if (e.type === 'arc') { fx.bolt(x, y, e.tx * S, e.ty * S); fx.sparks(e.tx * S, e.ty * S, 10, '#9ff0ff'); }
      else if (e.type === 'glue') { fx.ring(x, y, 50, '#fff6e0'); fx.word('STUCK!', x, y - 30, '#fff6e0', 34); say('glue'); }
      else if (e.type === 'thud') { fx.smoke(x, GROUND - 6, 3, 10, '#b9a9c4'); if (e.amount > 9) say('thud'); }
      else if (e.type === 'hop') { fx.smoke(x, GROUND - 6, 8); say('hop'); }
      else if (e.passive) { say(e.type); passive(e, x, y); }
      else {
        say(e.type);
        const more = SHOUTS[e.type];
        if (more) fx.word(more[0], x, y - 50, more[1], 38);
        if (PRESSED[e.type]) PRESSED[e.type](e, x, y, quiet);
        if (!quiet && e.part.owner !== null) totals.fired[e.part.owner] = (totals.fired[e.part.owner] ?? 0) + 1;
        if (e.type === 'zapper') { fx.bolt(x, y, e.tx * S, e.ty * S); fx.sparks(e.tx * S, e.ty * S, 14, '#9ff0ff'); fx.word('ZZAP!', e.tx * S, e.ty * S - 30, '#9ff0ff', 34); }
        if (e.type === 'laser') { fx.beam(x, y, e.tx * S, e.ty * S); fx.sparks(x, y, 12, '#ff3d7f'); }
        if (e.type === 'boombox') { fx.ring(x, y, 5 * S, '#ffe066'); fx.ring(x, y, 3 * S, '#ff9ff3'); fx.word('BOOM BOOM!', x, y - 50, '#ffe066', 36); if (!quiet) shake = Math.max(shake, 14); }
        if (e.type === 'duck') fx.word('QUACK!', e.tx * S, e.ty * S - 120, '#ffe066', 60);
        if (e.type === 'raccoon') { fx.word('YOINK!', e.tx * S, e.ty * S - 30, '#c9bdf0', 40); fx.bolt(x, y, e.tx * S, e.ty * S); }
        if (e.type === 'disco') { fx.word('DANCE!', x, y - 60, '#ff9ff3', 54); fx.confetti(40); }
        if (e.type === 'flip') { fx.word('UPSIDE DOWN!', x, y - 60, '#ff7b7b', 44); if (!quiet) shake = Math.max(shake, 14); }
        if (e.type === 'swap') { fx.ring(x, y, 120, '#7ef0ff'); fx.ring(e.tx * S, e.ty * S, 120, '#7ef0ff'); fx.word('SWAP!', (x + e.tx * S) / 2, y - 60, '#7ef0ff', 50); }
        if (e.type === 'bees') fx.word('BZZZ!', e.tx * S, e.ty * S - 40, '#ffe066', 36);
        if (e.type === 'cannon') { fx.smoke(x, y, 8, 16); fx.sparks(x, y, 8, '#ffcf7a'); }
        if (e.type === 'spring') fx.smoke(x, GROUND - 6, 8);
        if (e.type === 'hammer' || e.type === 'glove') fx.smoke(x, y, 4);
        const shout = {popcorn: ['POP POP POP!', '#ffe68a'], banana: ['BANANA!', '#ffe135'], bowling: ['STRIKE!', '#5fb3ff'], firework: ['WHEEE!', '#ff9ff3'],
          butter: ['SLIPPERY!', '#ffe066'], clock: ['REWIND!', '#7dffb0'], drill: ['BZZZRT!', '#ffc933'], goose: ['HONK!', '#fff6e0'], jackhammer: ['QUAKE!', '#ffb347'],
          cloud: ['STORMY!', '#9ff0ff'], glasscannon: ['MISSILES!', '#ff7b7b'], ghost: ['BOO!', '#f4f6ff'], reverse: ['NO U!', '#ff7b7b'], freezer: ['CHILL!', '#7ef0ff']}[e.type];
        if (shout) fx.word(shout[0], x, y - 50, shout[1], 38);
        if (e.type === 'freezer') { fx.beam(x, y, e.tx * S, e.ty * S, '#7ef0ff'); fx.sparks(e.tx * S, e.ty * S, 16, '#bff4ff'); }
        if (e.type === 'popcorn' || e.type === 'bowling' || e.type === 'firework' || e.type === 'glasscannon') fx.smoke(x, y, 6, 14);
        if (e.type === 'jackhammer') { for (let n = 0; n < 12; n++) fx.smoke(n / 11 * (fight ?? demo).w * S, GROUND - 6, 3, 18, '#b9a9c4'); if (!quiet) shake = 30; }
      }
    }
  }

  // The newer parts: a shout each, and something to see.
  const SHOUTS = {
    paintballoon: ['LOB!', '#ff4fa3'], lunch: ['NOM NOM!', '#8ef06b'], extinguisher: ['PSSSHHH!', '#fff6e0'], boatanchor: ['ANCHORED!', '#5fb3ff'],
    airhorn: ['PAAARP!', '#ffe066'], racket: ['SWING!', '#a5f5df'], espresso: ['WIRED!', '#c98b4a'], vacuum: ['PTOOEY!', '#cfd5e6'], trampoline: ['SPROING!', '#ff9ff3'],
    pepper: ['PEPPER!', '#e9edf7'], windup: ['ZOOOM!', '#ffc933'], gum: ['STUCK BACK!', '#ff8fd0'], helium: ['PFFFT!', '#bff4ff'], voodoo: ['HEX!', '#d273ff'],
    present: ['CATCH!', '#d5bcff'], bricks: ['WALL!', '#ff8c6a'], snowglobe: ['SHAKE!', '#bfe9ff'], opera: ['LAAAAA!', '#ffe066'], piggy: ['KA-CHING!', '#ffc933'],
    dryer: ['TUMBLE!', '#e9edf7'], treadmill: ['KEEP UP!', '#ffc933'], copier: ['COPY!', '#8ef06b'], portals: ['PORTALS!', '#ff9a2e'], remote: ['MINE NOW!', '#ff5d73'],
    wand: ['ABRACADABRA!', '#ff9ff3'], pausebutton: ['TIME STOP!', '#8fd0ff'], scales: ['FAIR IS FAIR!', '#ffc933'],
  };
  const DISASTERS = ['TRIPLE SPEED!', 'EVERYTHING FIRES!', 'GRAVITY HICCUPS!', 'RUBBER WORLD!', 'THE ROOM SHRINKS!', 'CORE TAX!'];
  const line = (e, x, y, color) => { if (e.tx !== undefined) { fx.bolt(x, y, e.tx * S, e.ty * S); fx.sparks(e.tx * S, e.ty * S, 14, color); } };
  const PRESSED = {
    lunch: (e, x, y) => fx.sparks(x, y, 20, '#8ef06b'),
    extinguisher: (e, x, y) => fx.smoke(x, y, 24, 30, '#f4f6ff'),
    airhorn: (e, x, y, quiet) => { for (const r of [2, 4, 6]) fx.ring(x, y, r * S, '#ffe066'); if (!quiet) shake = Math.max(shake, 14); },
    pepper: (e, x, y) => line(e, x, y, '#b9a9c4'),
    voodoo: (e, x, y) => line(e, x, y, '#d273ff'),
    gum: (e, x, y) => line(e, x, y, '#ff8fd0'),
    remote: (e, x, y) => line(e, x, y, '#ff5d73'),
    wand: (e, x, y) => { line(e, x, y, '#ff9ff3'); fx.confetti(25); if (e.tx !== undefined) fx.feathers(e.tx * S, e.ty * S); },
    portals: (e, x, y) => fx.ring(x, y, 100, '#ff9a2e'),
    opera: (e, x, y, quiet) => { for (const r of [3, 6, 9]) fx.ring(x, y, r * S, '#ff9ff3'); if (e.broke) fx.word('SHATTER!', x, y - 100, '#bff4ff', 52); if (!quiet) shake = Math.max(shake, 12); },
    snowglobe: (e, x, y) => { fx.word(e.ice ? 'ICE AGE!' : 'MOON WALK!', x, y - 100, '#bfe9ff', 60); fx.confetti(60); },
    copier: (e, x, y) => { if (e.copied) fx.word(PIECES[e.copied].name.toUpperCase(), x, y - 90, '#8ef06b', 30); },
    pausebutton: (e, x, y, quiet) => { fx.ring(x, y, 12 * S, '#8fd0ff'); if (!quiet) flash = Math.max(flash, .3); },
    scales: (e, x, y) => { line(e, x, y, '#ffc933'); fx.ring(x, y, 90, '#ffc933'); },
    dice: (e, x, y) => { fx.word(`ROLLED ${e.roll}!`, x, y - 70, e.roll === 1 ? '#ff5d5d' : '#fff6e0', e.roll === 6 ? 70 : 42); line(e, x, y, '#fff6e0'); },
    redbutton: (e, x, y, quiet) => {
      fx.word('DO NOT PRESS!', x, y - 120, '#ff4d5e', 56); fx.word(DISASTERS[e.roll], x, y - 50, '#ffe066', 64); fx.ring(x, y, 14 * S, '#ff4d5e'); fx.confetti(70);
      if (!quiet) { shake = 30; flash = Math.max(flash, .4); }
    },
  };
  function passive(e, x, y) {
    const shout = {mattress: ['FLUMP!', '#eadfc8'], bubblewrap: ['POP!', '#bff4ff'], trolley: ['SQUEEEAK!', '#ffe066'], umbrella: ['BOINK!', '#a5f5df'], stabiliser: ['WOBBLE!', '#ffc933'],
      whoopee: ['PFFFFT!', '#9ad14b'], parkingboot: ['CLAMPED!', '#ffc933'], gnome: ['OI! OVER HERE!', '#ff8a80'], tape: ['TAPED!', '#cfd5e6'], crate: ['SURPRISE!', '#ffe066'],
      hamster: ['SQUEAK SQUEAK!', '#e8a85a'], racket: ['RETURN!', '#a5f5df'], mousetrap: ['SNAP!', '#ff5d5d'], vacuum: ['SLURP!', '#cfd5e6'], sock: ['ZAP!', '#ffe066'],
      recycler: ['+30', '#7dffb0'], ejector: ['EJECT!', '#ff8c42'], kickme: ['KICKED!', '#fff6a8'], porcupine: ['QUILLS!', '#f2d3a0'], crashdummy: ['👍', '#ffc933'],
      jackbox: ['SURPRISE!', '#ff9ff3'], cat: ['ONE LIFE LEFT!', '#ffe066'], present: ['TAG!', '#d5bcff']}[e.type];
    if (shout) fx.word(shout[0], x, y - 45, shout[1], e.type === 'crate' || e.type === 'cat' ? 56 : 32);
    if (e.type === 'crate') { fx.confetti(40); fx.debris(x, y, '#c98b4a', 14); fx.word(PIECES[e.into].name.toUpperCase(), x, y - 100, '#fff6e0', 34); }
    if (e.type === 'cat') { fx.feathers(x, y); fx.ring(x, y - 60, 60, '#ffe066'); fx.word('😇', x, y - 130, '#fff6e0', 60); }
    if (e.type === 'sock') line(e, x, y, '#ffe066');
    if (e.type === 'jackbox') line(e, x, y, '#ff9ff3');
    if (e.type === 'recycler' && e.tx !== undefined) fx.sparks(e.tx * S, e.ty * S, 12, '#7dffb0');
    if (e.type === 'sandbag') fx.smoke(x, y + 14, 1, 7, '#e0c48a');
    if (e.type === 'mousetrap' || e.type === 'porcupine') fx.sparks(x, y, 16, '#fff6e0');
    if (e.type === 'ejector') fx.smoke(x, y + 20, 14, 18);
    if (e.type === 'bubblewrap') fx.sparks(x, y, 8, '#e8fdff');
  }

  // ---------- drawing the arena ----------
  // Draws the fight part-way between its last two physics steps, then puts the real positions back.
  function drawArena(state, dt, follow) {
    if (!state) return paintArena(state, dt, follow);
    const t = state.owed / sim.SUB, mix = (a, b) => a === undefined ? b : a + (b - a) * t;
    const parts = state.parts.map(p => [p, p.x, p.y]), bodies = state.bodies.map(b => [b, b.a]);
    for (const [p, x, y] of parts) { p.x = mix(p.px, x); p.y = mix(p.py, y); }
    for (const [b, a] of bodies) b.a = mix(b.pa, a);
    try { paintArena(state, dt, follow); }
    finally { for (const [p, x, y] of parts) { p.x = x; p.y = y; } for (const [b, a] of bodies) b.a = a; }
  }

  function paintArena(state, dt, follow) {
    const width = (state?.w ?? sim.W) * S, widest = 1600 / width;
    let xs = [width / 2], top = GROUND - 200;
    if (state) {
      xs = state.parts.filter(p => p.body.main && p.y < FLOOR + 1 && state.cores[p.team].hp > 0).map(p => p.x * S);
      if (!xs.length) xs = [width / 2];
      top = Math.min(...state.parts.filter(p => p.body.main || p.body.anchor).map(p => p.y * S), GROUND - 100);
    }
    const lo = Math.min(...xs), hi = Math.max(...xs);
    // The camera closes in on whatever is left, keeping the floor where it is.
    let zoom = follow ? Math.max(widest, Math.min(1.9, 1600 / (hi - lo + 380), (GROUND - 170) / (GROUND - top + 80))) : widest;
    // In sumo both edges of the platform stay in shot.
    if (state?.arena === 'sumo') zoom = Math.max(widest, Math.min(zoom, 1600 / ((state.floor[1] - state.floor[0]) * S + 240)));
    const ease = 1 - Math.pow(.03, dt);
    cam.zoom += (zoom - cam.zoom) * ease;
    const half = 800 / cam.zoom;
    cam.x += (Math.max(half, Math.min(width - half, follow ? (lo + hi) / 2 : width / 2)) - cam.x) * ease * 1.6;

    const place = state?.arena ?? 'yard';
    art.background(seconds, Math.max(1, cam.zoom), 800 + (cam.x - width / 2) * Math.min(1, cam.zoom), state?.over ? 1 : Math.min(1, shake / 20), place);
    ctx.save();
    ctx.translate(800, GROUND); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -GROUND);
    art.floor(GROUND, (state?.walls ?? [0, sim.W]).map(w => w * S), width, place, (state?.floor ?? [0, sim.W]).map(w => w * S),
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
        ctx.globalAlpha = body.ghost > state.time ? .3 : body.main || body.anchor ? 1 : .8;
        for (const p of body.parts) drawFightPart(state, p, dt);
        ctx.globalAlpha = 1;
        if (body.bees?.until > state.time) for (const [i, p] of body.parts.entries()) { const a = seconds * 9 + i * 2.4; circle(p.x * S + Math.cos(a) * S * .8, p.y * S + Math.sin(a * 1.3) * S * .8, 5, '#ffe066', 2.5); }
        for (const p of body.parts) if (p.hole?.until > state.time) {
          const hx = p.hole.x * S, hy = p.hole.y * S;
          art.glow(hx, hy, S * 3.4, '#a874ff77');
          circle(hx, hy, S * 1.1, '#05030a', 4);
          ctx.lineWidth = 6;
          for (let i = 0; i < 3; i++) { ctx.strokeStyle = ['#d5bcff', '#7ef0ff', '#ff9ff3'][i]; ctx.beginPath(); ctx.arc(hx, hy, S * (1.4 + i * .45), seconds * (7 - i) + i, seconds * (7 - i) + i + 3.4); ctx.stroke(); }
        }
        if (body.frozen > state.time) for (const p of body.parts) box(p.x * S - S * .6, p.y * S - S * .6, S * 1.2, S * 1.2, 10, '#bff4ff66');
        if (body.reverse > state.time) for (const p of body.parts) circle(p.x * S, p.y * S, S * .72, '#ff5d5d30');
        if (body.shield > state.time) for (const p of body.parts) circle(p.x * S, p.y * S, S * .72, '#7ef0ff2e');
        // A coloured haze says what is wrong with a whole bot.
        for (const [key, color] of [['panic', '#ff8c4233'], ['wired', '#c98b4a44'], ['stink', '#9ad14b55'], ['voodoo', '#d273ff44'], ['remote', '#ff5d7344']]) {
          if ((body[key]?.until ?? body[key]) > state.time) for (const p of body.parts) circle(p.x * S, p.y * S, S * .74, color);
        }
        if (body.main && (body.sneeze?.left && body.sneeze.next > state.time)) text('ah… ah…', body.x * S, body.y * S - 70, 20, '#fff6e0');
        if (body.stun > state.time && !body.paused && Math.random() < .25) { const p = pick(body.parts); fx.sparks(p.x * S, p.y * S, 2, '#9ff0ff'); }
      }
    }
    if (state) paintZones(state);
    fx.draw();
    if (state && follow) {
      // Name tags, and the button for each of your gadgets.
      const named = new Set();
      for (const p of state.parts) {
        const seat = players.get(p.owner);
        if (!seat || !sim.attached(state, p) || !isGadget(p.type)) continue;
        if (!named.has(seat.id)) text(seat.name, p.x * S, p.y * S - 54, 17, seat.color);   // once each, or it gets crowded
        named.add(seat.id);
        if (p.ready <= state.time && !state.over) art.button(p.key, p.x * S, p.y * S - 32, 10, seat.color);
      }
    }
    ctx.restore();
  }

  // Things lying about or hanging in the air: stink, trampolines, belts, portals and frozen time.
  function paintZones(state) {
    for (const z of state.zones) {
      const x = z.x * S;
      if (z.kind === 'stink') {
        for (let i = 0; i < 7; i++) circle(x + Math.cos(i * 2.3 + seconds) * z.r * S * .55, z.y * S + Math.sin(i * 1.7 + seconds * 1.4) * z.r * S * .35, S * (.7 + (i % 3) * .25), '#9ad14b3d');
      } else if (z.kind === 'bounce') {
        ctx.save(); ctx.translate(x, GROUND - 12); ctx.scale(z.w * S / 66, .6); art.part('trampoline', 0, 0, 62, -1); ctx.restore();
      } else if (z.kind === 'belt') {
        box(x - z.w * S / 2, GROUND - 14, z.w * S, 18, 9, '#2d2736', 3);
        ctx.strokeStyle = '#ffc933'; ctx.lineWidth = 5;
        for (let u = (seconds * 140 * z.dir % 44 + 44) % 44; u < z.w * S - 20; u += 44) { const ax = x - z.w * S / 2 + u + 10; ctx.beginPath(); ctx.moveTo(ax - z.dir * 6, GROUND - 11); ctx.lineTo(ax + z.dir * 6, GROUND - 5); ctx.lineTo(ax - z.dir * 6, GROUND + 1); ctx.stroke(); }
      } else {
        for (const [px, py, color] of [[z.x, z.y, '#ff9a2e'], [z.tx, z.ty, '#3fa9ff']]) {
          art.glow(px * S, py * S, S * 2, color + '77');
          ctx.beginPath(); ctx.ellipse(px * S, py * S, S * .7, S * 1.4, 0, 0, Math.PI * 2); ctx.fillStyle = '#0b0714dd'; ctx.fill();
          ctx.strokeStyle = color; ctx.lineWidth = 9; ctx.beginPath(); ctx.ellipse(px * S, py * S, S * .7, S * 1.4, 0, seconds * 5 % 6.28, seconds * 5 % 6.28 + 4.6); ctx.stroke();
        }
      }
    }
    if (state.bodies.some(b => b.paused)) { ctx.fillStyle = '#8fd0ff22'; ctx.fillRect(0, 0, state.w * S, GROUND); }
  }

  function drawFightPart(state, p, dt) {
    const x = p.x * S, y = p.y * S, thrust = p.thrust > state.time, main = p.body.main;
    const swivel = main && p.aim !== undefined;
    if (swivel && !state.over) {   // a dotted sight line in the owner's colour
      ctx.setLineDash([6, 12]); ctx.lineWidth = 4; ctx.strokeStyle = players.get(p.owner)?.color ?? '#ffffff88';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(p.aim) * S * 2.6, y + Math.sin(p.aim) * S * 2.6); ctx.stroke(); ctx.setLineDash([]);
    }
    art.part(p.type, x, y, S, state.sides[p.team], swivel ? p.aim : p.body.a, swivel ? 0 : p.dir, {turns: PIECES[p.type].turns, super: p.super, flip: swivel && Math.cos(p.aim) < 0, spin: p.spin, thrust, burn: p.burn > state.time, hover: p.hover > state.time, since: state.time - p.swung,
      wear: p.type === 'ball' ? 0 : 1 - p.hp / p.max, hurt: p.hurt > state.time || p.hp < p.max * .35, dead: !main,
      look: Math.sign(sim.foe(state, p.team).x - p.x),
      // What the newer parts show about themselves.
      bubbles: p.bubbles, used: p.used, stored: p.stored, charge: p.charge, full: p.full, fat: p.fat, wound: p.wound, shed: p.shed, copied: p.copied, roll: p.roll,
      cooling: p.ready - state.time, swat: p.swat > state.time, thumbed: p.thumbed - state.time, painted: p.painted > state.time, gift: p.gift && p.gift.at - state.time,
      anchored: p.body.anchored > state.time, spinning: p.body.dryer > state.time});
    if (p.tier && main && p.type !== 'ball') art.gem(x, y, S, p.tier);
    if (!dt) return;
    if (thrust && Math.random() < .7) fx.smoke(x - Math.cos(p.dir * Math.PI / 2 + p.body.a) * S * .9, y - Math.sin(p.dir * Math.PI / 2 + p.body.a) * S * .9, 1, 11);
    if (p.hp < p.max * .4 && Math.random() < dt * 5) fx.smoke(x, y - 10, 1, 10, '#4a3f55');
    if (p.drive && p.ground > state.time && Math.random() < dt * 6) fx.smoke(x, GROUND - 4, 1, 7, '#b9a9c4');
  }

  // Wins as stars; against bosses, your tries left and the bosses you have beaten.
  function pips(side, x, y, step, size) {
    const count = boss() ? sim.BOSSES.length : TARGET, filled = boss() ? (side ? wins[0] : lives) : wins[side];
    const [on, off] = boss() && !side ? ['♥', '♡'] : ['★', '☆'];
    for (let i = 0; i < count; i++) text(i < filled ? on : off, x + i * step, y, size, i < filled ? (boss() && !side ? '#ff6b81' : '#ffe066') : '#8d82a3');
  }

  // One health card. Big ones for a duel; four little ones when the arena is full.
  function meter(m, x, width, mirrored) {
    const machine = machines[m], h = sim.health(fight, m), {color, light, dark} = TEAMS[machine.side], small = width < 500;
    const face = mirrored ? x + width - 46 : x + 46, bar = mirrored ? x + 16 : x + 90, long = width - 106;
    box(x, 14, width, small ? 92 : 108, 22, '#1a1220dd', 4);
    art.part('core', face, small ? 66 : 74, small ? 46 : 60, machine.side, Math.sin(seconds * 3 + m) * .06, 0, {hurt: h.core < .35, dead: h.core <= 0, look: mirrored ? -1 : 1});
    text(machine.name, mirrored ? bar + long : bar, 34, small ? 17 : 26, color, mirrored ? 'right' : 'left');
    box(bar, 52, long, 28, 11, '#3a2b48', 3);
    if (h.core > 0) box(mirrored ? bar + 4 + (long - 8) * (1 - h.core) : bar + 4, 56, (long - 8) * h.core, 20, 8, art.fade(0, 56, 0, 76, light, color, dark));
    text(`${Math.ceil(h.core * 100)}%`, bar + long / 2, 67, 16);
    box(bar, 88, long, 9, 4, '#3a2b48');
    if (h.body > 0) box(mirrored ? bar + long * (1 - h.body) : bar, 88, long * h.body, 9, 4, '#7ef0ff');
    if (!small) pips(machine.side, mirrored ? x + 26 : x + width - 26, 34, mirrored ? 30 : -30, 28);
  }

  function drawBanner(y = 300) {
    if (!banner) return;
    const age = seconds - bannerAt, size = 86 * (1 + Math.max(0, .5 - age * 3));
    text(banner, 800, y, size * Math.min(1, 24 / banner.length), '#ffe066', 'center', -.025);
  }

  function drawFight(dt) {
    drawArena(fight, dt, true);
    const four = machines.length > 2;
    if (four) machines.forEach((m, i) => meter(i, 12 + i * 396, 388, i >= 2));
    else { meter(0, 30, 610, false); meter(1, 960, 610, true); }
    const left = Math.max(0, Math.ceil(sim.LIMIT - fight.time)), cy = four ? 160 : 70;
    circle(800, cy, 46, '#1a1220dd', 4);
    ctx.strokeStyle = left <= sim.LIMIT - sim.SUDDEN ? '#ff5d5d' : '#7ef0ff'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(800, cy, 37, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, 1 - fight.time / sim.LIMIT)); ctx.stroke();
    text(left, 800, cy + 2, 36);
    drawBanner();
  }

  // ---------- the workshop screens ----------
  const cardAt = i => {
    const columns = Math.min(PER_ROW, deck.length);
    return {x: 800 - (columns * (CARD.w + CARD.gap) - CARD.gap) / 2 + (i % PER_ROW) * (CARD.w + CARD.gap), y: CARD.y + Math.floor(i / PER_ROW) * (CARD.h + CARD.gap)};
  };
  // Where each machine's bench sits while building.
  const roomy = () => machines.length < 3 && pilots.length < 5;
  const bench = m => machines.length > 2 ? {x: 35 + m * 390, y: 190, cell: 50} : roomy() ? {x: m ? 910 : 60, y: 190, cell: 90} : {x: m ? 1036 : 60, y: 190, cell: 72};
  const cellAt = (m, x, y) => { const b = bench(m); return {x: b.x + (x + .5) * b.cell, y: b.y + (y + .5) * b.cell}; };

  function backdrop() {
    ctx.fillStyle = art.fade(0, 0, 0, 900, '#2b2257', '#171230'); ctx.fillRect(-40, -40, 1680, 980);
    ctx.strokeStyle = '#ffffff0c'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 20; x < 1600; x += 60) { ctx.moveTo(x, 0); ctx.lineTo(x, 900); }
    for (let y = 30; y < 900; y += 60) { ctx.moveTo(0, y); ctx.lineTo(1600, y); }
    ctx.stroke();
  }

  function header(title, time, total) {
    text(title, 270, 52, 42, '#ffe066', 'center', -.03);
    text(`NEXT: ${sim.ARENAS[arena].name}`, 1330, 36, 28, '#fff6e0');
    text(chaos ? `⚠ ${sim.CHAOS[chaos].name}: ${sim.CHAOS[chaos].text}` : sim.ARENAS[arena].text, 1330, 74, 17, chaos ? '#ff8b8b' : '#c9bdf0');
    circle(800, 56, 46, '#1a1220', 4);
    ctx.strokeStyle = time < 6 ? '#ff5d5d' : '#4fe0a0'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(800, 56, 37, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, time / total)); ctx.stroke();
    text(Math.ceil(time), 800, 58, 34, time < 6 ? '#ff8b8b' : '#fff6e0');
  }

  // A part as a little picture, ringed in its rarity colour.
  function chip(card, x, y, size) {
    box(x - size / 2, y - size / 2, size, size, size * .2, '#1a1220cc');
    ctx.lineWidth = 3; ctx.strokeStyle = TIER_COLORS[card.tier]; ctx.stroke();
    art.part(card.type, x - (PIECES[card.type].turns ? size * .08 : 0), y, size * .55, -1, 0, 0, {turns: PIECES[card.type].turns, super: card.super});
  }

  function drawCard(card, x, y, i) {
    const [color, label] = KINDS[PIECES[card.type].kind], tier = TIER_COLORS[card.tier];
    box(x, y + 6, CARD.w, CARD.h, 16, '#00000055');
    if (card.super) art.glow(x + CARD.w / 2, y + CARD.h / 2, CARD.w * (1.15 + Math.sin(seconds * 8) * .1), ['#ff5d73cc', '#ffc933cc', '#4fe0a0cc', '#5fb3ffcc', '#d273ffcc'][Math.floor(seconds * 6) % 5]);
    else if (card.tier > 1) art.glow(x + CARD.w / 2, y + CARD.h / 2, CARD.w * (card.tier === 3 ? .95 + Math.sin(seconds * 5) * .08 : .75), tier + '88');
    box(x, y, CARD.w, CARD.h, 16, art.fade(0, y, 0, y + CARD.h, '#4a3d74', '#2a2148'));
    ctx.lineWidth = card.tier ? 6 : 4; ctx.strokeStyle = card.tier ? tier : '#1a1220'; ctx.stroke();
    box(x + 8, y + 8, CARD.w - 16, 22, 8, color);
    text(label, x + CARD.w / 2, y + 20, 12);
    art.part(card.type, x + CARD.w / 2 - (PIECES[card.type].turns ? 8 : 0), y + 74, 52, -1, Math.sin(seconds * 2 + i) * .05, 0, {turns: PIECES[card.type].turns, super: card.super});
    const name = nameOf(card);
    text(name, x + CARD.w / 2, y + CARD.h - 34, name.length > 18 ? 10 : name.length > 13 ? 12 : 14);
    text(card.super ? '★ SUPER RARE ★' : TIERS[card.tier].name.toUpperCase(), x + CARD.w / 2, y + CARD.h - 14, 11, card.super ? '#ffe066' : tier);
  }

  // What the highlighted part does: a looping cartoon beside its numbers.
  function preview(card, seat) {
    const spec = PIECES[card.type], {bars, use, facts} = sim.stats(card.type, card.super), tier = TIER_COLORS[card.tier];
    box(250, 456, 1100, 220, 22, '#1a1220dd');
    ctx.lineWidth = 4; ctx.strokeStyle = seat.color; ctx.stroke();
    art.demo(card.type, 490, 566, 440, 196, calm.matches ? 1.1 : seconds, spec.turns, card.super);
    text(`${seat.name} is looking at`, 740, 482, 18, seat.color, 'left');
    text(nameOf(card), 740, 514, 34, card.super ? '#ffe066' : '#fff6e0', 'left');
    text(card.super ? '★ SUPER RARE ★' : TIERS[card.tier].name.toUpperCase(), 1320, 482, 20, card.super ? '#ffe066' : tier, 'right');
    text(card.super ? `${spec.text}. JUICED UP!` : spec.text, 740, 546, 19, '#c9bdf0', 'left');
    bars.forEach(([label, value], i) => art.pipbar(label, value, 740, 576 + i * 22, 16));
    facts.forEach((line, i) => text(line, 1320, 576 + i * 22, 16, '#fff6e0', 'right'));
    text(use, 1320, 660, 16, '#7ef0ff', 'right');
  }

  // Where each machine's little bench sits under the draft.
  const miniAt = m => {
    const cell = machines.length > 2 ? 24 : 26, pitch = 1600 / machines.length;
    return {x: pitch * m + (pitch - COLS * cell) / 2, y: 772, cell};
  };

  function miniBench(m) {
    const {x, y, cell} = miniAt(m);
    const machine = machines[m], {color, dark} = TEAMS[machine.side];
    box(x - 8, y - 26, COLS * cell + 16, ROWS * cell + 34, 14, '#1a1220cc', 3);
    text(machine.name, x + COLS * cell / 2, y - 12, 14, color);
    for (let i = 0; i < COLS * ROWS; i++) box(x + (i % COLS) * cell + 1, y + Math.floor(i / COLS) * cell + 1, cell - 2, cell - 2, 5, dark + '33');
    machine.grid.forEach((c, i) => {
      if (c) art.part(c.type, x + (i % COLS + .5) * cell, y + (Math.floor(i / COLS) + .5) * cell, cell * .96, machine.side, 0, c.dir, {turns: PIECES[c.type].turns, super: c.super});
    });
  }

  function drawDraft() {
    backdrop();
    const current = queue[0];
    header(boss() ? `BOSS ${stage + 1} DRAFT` : `ROUND ${round} DRAFT`, clock, TURN_TIME);
    deck.forEach((card, i) => {
      const {x, y} = cardAt(i);
      if (!card) return box(x, y, CARD.w, CARD.h, 16, '#00000040');
      drawCard(card, x, y - (current?.slot === i ? 8 : 0), i);
    });
    const shown = current && deck[current.slot];
    if (shown) preview(shown, current.seat);
    if (current) {
      const {x, y} = cardAt(current.slot);
      ctx.lineWidth = 7; ctx.strokeStyle = current.seat.color;
      ctx.beginPath(); ctx.roundRect(x - 7, y - 15, CARD.w + 14, CARD.h + 14, 22); ctx.stroke();
    }
    // Each drafter's haul so far.
    const gap = Math.min(230, 1540 / pilots.length), from = 800 - gap * pilots.length / 2;
    pilots.forEach((p, i) => {
      const x = from + i * gap + gap / 2;
      text(`${p.seat.name} ${p.left ? '·'.repeat(p.left) : '✓'}`, x, 696, 17, p.seat.color);
      const size = Math.min(34, (gap - 10) / Math.max(1, p.tray.length));
      p.tray.forEach((card, n) => chip(card, x + (n - (p.tray.length - 1) / 2) * size, 724, size - 3));
    });
    machines.forEach((m, i) => miniBench(i));
    fx.draw();
  }

  function stats(grid) {
    const cells = grid.filter(Boolean);
    return `${cells.reduce((n, c) => n + PIECES[c.type].mass, 0).toFixed(0)} kg  ·  ${cells.filter(c => PIECES[c.type].speed).length} wheels  ·  ${cells.filter(c => PIECES[c.type].kind === 'weapon').length} weapons`;
  }

  function drawBench(m) {
    const machine = machines[m];
    const {x, y, cell} = bench(m), {color, dark} = TEAMS[machine.side], width = COLS * cell;
    box(x - 14, y - 52, width + 28, ROWS * cell + 90, 20, '#1a1220cc', 4);
    box(x - 14, y - 52, width + 28, 42, 20, dark);
    text(machine.name, x - 2, y - 31, cell > 60 ? 22 : 15, '#fff6e0', 'left');
    pips(machine.side, x + width - 6, y - 31, -(cell > 60 ? 28 : 18), cell > 60 ? 26 : 18);
    for (let i = 0; i < COLS * ROWS; i++) box(x + (i % COLS) * cell + 2, y + Math.floor(i / COLS) * cell + 2, cell - 4, cell - 4, 9, (i + Math.floor(i / COLS)) % 2 ? '#2e2550' : '#332958');
    machine.grid.forEach((c, i) => {
      if (!c) return;
      const at = cellAt(m, i % COLS, Math.floor(i / COLS));
      art.part(c.type, at.x, at.y, cell * .94, machine.side, 0, c.dir, {turns: PIECES[c.type].turns, super: c.super, look: facesLeft(m) ? -1 : 1});
      if (c.tier) art.gem(at.x, at.y, cell, c.tier);
      if (isGadget(c.type) && players.has(c.owner)) art.button(c.key, at.x + cell * .3, at.y + cell * .3, cell * .17, players.get(c.owner).color);
    });
    text(boss() && m ? 'THE BOSS. Scout it. Sabotage it.' : stats(machine.grid), x + width / 2, y + ROWS * cell + 18, 14, color);
    text(facesLeft(m) ? '◀ FRONT' : 'FRONT ▶', facesLeft(m) ? x : x + width, y + ROWS * cell + 50, 15, '#c9bdf0', facesLeft(m) ? 'left' : 'right');
  }

  function drawWreck() {
    backdrop();
    drawBanner(120);
    ctx.save();
    ctx.translate(0, WRECK.drop);
    machines.forEach((m, i) => drawBench(i));
    const box = (m, x, y, color, width, grow = 0, dash = []) => {
      const {cell} = bench(m), at = cellAt(m, x, y), size = cell + grow * 2;
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.setLineDash(dash);
      ctx.beginPath(); ctx.roundRect(at.x - size / 2, at.y - size / 2, size, size, 10); ctx.stroke();
      ctx.setLineDash([]);
    };
    for (const hit of wreck.list) {
      const {m, part} = hit;
      // A dashed hole where each lost part was, so you can see what went.
      if (hit.gone) for (const c of hit.cells) box(m, c.x, c.y, '#ff5d5d', 3, 0, [8, 6]);
      else if (wreck.time >= hit.lock) {
        box(m, part.x, part.y, '#ff5d5d', 6, calm.matches ? 0 : Math.abs(Math.sin(wreck.time * 14)) * 6);
        for (const c of part.fell) box(m, c.x, c.y, '#ffb347', 4, 0, [8, 6]);
      } else if (wreck.time >= hit.start) {
        const i = hit.ring[hit.hop % hit.ring.length];
        if (i >= 0) box(m, i % COLS, Math.floor(i / COLS), '#ffd23f', 7, 4);
      }
    }
    ctx.restore();
    machines.forEach((m, i) => {
      const count = wreck.list.filter(hit => hit.m === i && hit.gone).reduce((n, hit) => n + hit.cells.length, 0);
      const {x, y, cell} = bench(i);
      if (count) text(`-${count}`, x + COLS * cell / 2, y + WRECK.drop + ROWS * cell + 82, 46, '#ff8b8b');
    });
    if (wreck.list.length) text(wreck.count === 1 ? 'Every bot takes one hit' : 'Every bot takes two hits', 800, 200, 26, '#c9bdf0');
    fx.draw();
  }

  // Where each builder's panel sits under the benches.
  const panelAt = i => {
    const perRow = Math.min(4, pilots.length), w = 384;
    return {x: 800 - perRow * (w + 8) / 2 + (i % perRow) * (w + 8), y: (machines.length > 2 ? 562 : roomy() ? 712 : 640) + Math.floor(i / 4) * 128, w, h: 120};
  };

  // Mouse or finger on the TV: drag a part from its builder's panel (or its ghost on a bench) onto a cell.
  let drag = null;
  const pointAt = event => { const r = canvas.getBoundingClientRect(); return {x: (event.clientX - r.left) * 1600 / r.width, y: (event.clientY - r.top) * 900 / r.height}; };
  function cellUnder({x, y}) {
    for (const m of benchesFor(drag.p)) {
      const b = bench(m), cx = Math.floor((x - b.x) / b.cell), cy = Math.floor((y - b.y) / b.cell);
      if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) return {bench: m, x: cx, y: cy};
    }
    return null;
  }
  function dragTo(point) {
    const spot = cellUnder(point);
    Object.assign(drag, point, {over: Boolean(spot)});
    if (!spot) return;
    if (facesLeft(spot.bench) !== facesLeft(drag.p.bench)) drag.p.dir = (drag.p.dir + 2) % 4;
    Object.assign(drag.p, spot);
  }
  canvas.addEventListener('pointerdown', event => {
    if (mode !== 'build' || paused || event.button !== 0) return;
    const {x, y} = pointAt(event);
    if (drag?.armed) {   // the second click: put it here, or let go
      if (drag.p.hand === drag.hand) { dragTo({x, y}); if (drag.over) { bolt(drag.p); drag = null; return; } }
      drag = null;
    }
    const p = pilots.find((p, i) => {
      if (p.seat.cpu || !p.hand) return false;
      const box = panelAt(i), ghost = cellAt(p.bench, p.x, p.y), half = bench(p.bench).cell / 2;
      return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h || Math.abs(x - ghost.x) <= half && Math.abs(y - ghost.y) <= half;
    });
    if (!p) return;
    const box = panelAt(pilots.indexOf(p)), waiting = p.tray.findIndex((card, n) => Math.abs(x - (box.x + box.w - 24 - n * 34)) <= 17 && Math.abs(y - (box.y + 22)) <= 17);
    if (waiting >= 0) choose(p, waiting);
    drag = {p, hand: p.hand, from: {x, y}};
    canvas.setPointerCapture(event.pointerId);
    dragTo({x, y});
  });
  canvas.addEventListener('pointermove', event => { if (drag) dragTo(pointAt(event)); });
  canvas.addEventListener('pointerup', event => {
    if (!drag) return;
    // Only if that part is still in hand: a button or the clock may have placed it meanwhile.
    if (mode === 'build' && !paused && drag.p.hand === drag.hand) {
      const point = pointAt(event);
      // A click that never moved keeps the part picked up until the next click.
      if (Math.hypot(point.x - drag.from.x, point.y - drag.from.y) < 12) { drag.armed = true; return; }
      dragTo(point);
      if (drag.over) bolt(drag.p);
    }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  function drawBuild() {
    backdrop();
    header('BUILD!', clock, BUILD_TIME);
    machines.forEach((m, i) => drawBench(i));

    // One panel per builder: what is in hand, what is next and which button it will use.
    pilots.forEach((p, i) => {
      const {x, y, w} = panelAt(i);
      box(x, y, w, 120, 16, '#1a1220cc'); ctx.lineWidth = 4; ctx.strokeStyle = p.seat.color; ctx.stroke();
      text(p.seat.name, x + 14, y + 20, 18, p.seat.color, 'left');
      p.tray.forEach((card, n) => chip(card, x + w - 24 - n * 34, y + 22, 30));
      if (!p.hand) return text('All bolted on!', x + w / 2, y + 74, 22, '#4fe0a0');
      const spec = PIECES[p.hand.type];
      chip(p.hand, x + 46, y + 76, 66);
      text(`${nameOf(p.hand)}  ·  ${sim.stats(p.hand.type, p.hand.super).hp} HP`, x + 90, y + 50, 15, p.hand.super ? '#ffe066' : TIER_COLORS[p.hand.tier], 'left');
      text(spec.text, x + 90, y + 72, 11, '#c9bdf0', 'left');
      if (spec.fire) { art.button(p.key, x + 102, y + 98, 13); text('fires it · Y to change', x + 122, y + 99, 12, '#fff6e0', 'left'); }
    });

    pilots.forEach(p => {
      if (!p.hand) return;
      const {cell} = bench(p.bench), at = cellAt(p.bench, p.x, p.y), ok = sim.canPlace(machines[p.bench].grid, p.x, p.y, p.hand.type);
      ctx.lineWidth = 5; ctx.strokeStyle = ok ? p.seat.color : '#ff5d5d';
      ctx.beginPath(); ctx.roundRect(at.x - cell / 2 - 2, at.y - cell / 2 - 2, cell + 4, cell + 4, 12); ctx.stroke();
      ctx.globalAlpha = ok ? .9 : .45;
      art.part(p.hand.type, at.x, at.y - 4 + Math.sin(seconds * 7) * 3, cell, machines[p.bench].side, 0, p.dir, {turns: PIECES[p.hand.type].turns, super: p.hand.super});
      ctx.globalAlpha = 1;
      if (isGadget(p.hand.type)) art.button(p.key, at.x + cell * .34, at.y + cell * .3, cell * .18, p.seat.color);
      if (!ok) text('✕', at.x, at.y, cell * .6, '#ff5d5d');
      text(p.seat.name, at.x, at.y - cell / 2 - 13, 14, p.seat.color);
    });
    if (drag && !drag.over && drag.p.hand === drag.hand) chip(drag.hand, drag.x, drag.y, 66);
    text('CLICK a part, then a square (or drag it)  ·  gamepad: STICK + A, X turn, Y button, B toss', 800, 884, 17, '#c9bdf0');
    fx.draw();
    if (seconds - bannerAt < 1.2) drawBanner(440);
  }

  // Behind the menu, two random bots knock lumps off each other.
  function demoFight() {
    const bots = [sim.newGrid(0), sim.newGrid(1)];
    for (const [i, {type}] of sim.deal(18).entries()) {
      const team = i % 2, options = [];
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (type !== 'wrench' && sim.canPlace(bots[team], x, y, type)) options.push([x, y]);
      if (options.length) sim.place(bots[team], ...pick(options), type, team * 2, 'demo');
    }
    // The menu's backdrop is the arena you have chosen; World tour shows them all in turn.
    const shown = chosen('arena') === 'tour' ? pick(Object.keys(sim.ARENAS)) : chosen('arena');
    return Object.assign(sim.createFight(bots, {arena: shown, fan: fanPower}), {linger: 3});
  }

  // ---------- menu ----------
  function lobbyList() {
    const solo = chosen('mode') === 'ffa' || chosen('mode') === 'boss';
    for (const team of [0, 1]) {
      const list = $('#team' + team), crew = [...players.values()].filter(p => solo || p.team === team);
      const shown = crew.length ? crew.map(p => p.name) : ['CPU'];
      const title = chosen('mode') === 'ffa' ? 'Every bot for itself' : chosen('mode') === 'boss' ? 'All on one team' : TEAMS[team].name;
      const signature = [title, ...shown].join('|');
      if (list.dataset.signature === signature) continue;
      list.dataset.signature = signature;
      list.replaceChildren(gameElement('li', {text: title}), ...shown.map(n => gameElement('li', {text: n})));
    }
    const invite = window.couchJoinstick?.invite();
    $('#invite').hidden = !invite;
    if (invite) {
      updateGameText($('#code'), invite.code);
      if (invite.qrImage && $('#qr').getAttribute('src') !== invite.qrImage) $('#qr').src = invite.qrImage;
    }
  }

  function change(setting) {
    if (setting.key === 'parts') return openParts();
    setting.at = (setting.at + 1) % setting.options.length;
    if (setting.key === 'arena') demo = null;   // a fresh backdrop
    sounds.play('turn');
    renderSettings();
  }
  function renderSettings() {
    SETTINGS.forEach((setting, i) => {
      const button = $('#settings').children[i];
      button.textContent = `${setting.label}: ${setting.key === 'parts' ? `${PARTS.length - off.size} of ${PARTS.length} on` : setting.options[setting.at][1]}`;
      button.classList.toggle('focus', i === row);
      if (setting.key === 'parts') return;   // it opens a screen, not a list
      // Lets player 1's phone list every choice.
      button.dataset.options = JSON.stringify(setting.options.map(option => String(option[1])));
      button.dataset.at = setting.at;
    });
    $('#teams').classList.toggle('coop', ['boss', 'ffa'].includes(chosen('mode')));
  }
  for (const [i, setting] of SETTINGS.entries()) {
    const button = gameElement('button');
    button.addEventListener('click', () => { row = i; sounds.wake(); change(setting); });
    $('#settings').append(button);
  }
  renderSettings();

  // ---------- the parts screen ----------
  // One rarity at a time, so it fits the TV and Player 1's phone menu.
  let shownTier = 0, spot = 0;
  const partButtons = () => [...document.querySelectorAll('#parts-menu button')];
  function focusPart(n) {
    const list = partButtons();
    spot = (n + list.length) % list.length;
    list.forEach((button, i) => button.classList.toggle('focus', i === spot));
    list[spot].scrollIntoView({block: 'nearest'});
  }
  function saveParts() {
    try { localStorage.setItem('bots-parts-off', JSON.stringify([...off])); } catch {}
    renderParts();
    renderSettings();
  }
  function renderParts() {
    $('#tabs').querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', i === shownTier));
    for (const button of $('#partlist').children) {
      button.hidden = PIECES[button.dataset.part].tier !== shownTier;
      button.setAttribute('aria-pressed', !off.has(button.dataset.part));
    }
  }
  function openParts() {
    mode = 'parts';
    show('parts-menu');
    renderParts();
    spot = 0;
  }
  function closeParts() { mode = 'menu'; show('menu'); }
  // Moves between the buttons on screen, going by where they are drawn.
  function steerParts(is, pressed) {
    const list = partButtons();
    const step = pressed('left') ? -1 : pressed('right') ? 1 : 0;
    if (step) {
      let next = spot;
      do next = (next + step + list.length) % list.length; while (list[next].hidden);
      focusPart(next);
    } else if (pressed('up') || pressed('down')) {
      const from = list[spot].getBoundingClientRect(), way = is.down ? 1 : -1;
      const under = list.map((button, i) => ({i, box: button.getBoundingClientRect(), hidden: button.hidden}))
        .filter(o => !o.hidden && (o.box.top - from.top) * way > 4)
        .sort((a, b) => Math.abs(a.box.top - from.top) - Math.abs(b.box.top - from.top) || Math.abs(a.box.left - from.left) - Math.abs(b.box.left - from.left))[0];
      if (under) focusPart(under.i);
    } else if (pressed('a') || pressed('x')) list[spot].click();
    else if (pressed('b')) closeParts();
    if (step || pressed('up') || pressed('down')) sounds.play('move');
  }
  for (const [tier, {name}] of TIERS.entries()) {
    const tab = gameElement('button', {text: name});
    tab.style.setProperty('--tier', TIER_COLORS[tier]);
    tab.addEventListener('click', () => { shownTier = tier; renderParts(); });
    $('#tabs').append(tab);
  }
  const thumb = document.createElement('canvas');
  thumb.width = thumb.height = 96;
  const thumbArt = window.brawlArt(thumb.getContext('2d'));
  for (const id of PARTS) {
    const button = gameElement('button'), picture = document.createElement('img'), name = document.createElement('span');
    thumb.getContext('2d').clearRect(0, 0, 96, 96);
    thumbArt.part(id, PIECES[id].turns ? 36 : 48, 52, 62, -1, 0, 0, {turns: PIECES[id].turns});
    picture.src = thumb.toDataURL();
    picture.alt = '';
    name.textContent = PIECES[id].name;
    button.dataset.part = id;
    button.title = PIECES[id].text;
    button.style.setProperty('--tier', TIER_COLORS[PIECES[id].tier]);
    button.append(picture, name);
    button.addEventListener('click', () => { if (!off.delete(id)) off.add(id); sounds.play('turn'); saveParts(); });
    $('#partlist').append(button);
  }
  $('#allparts').addEventListener('click', () => { off.clear(); saveParts(); });
  $('#partsdone').addEventListener('click', closeParts);
  if (fanPower !== 1) {
    $('#fan').hidden = false;
    $('#fan').textContent = `Fan power ×${fanPower}`;
  }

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
  // Someone joining mid-round gets one surprise part to bolt on.
  function latecomer(seat) {
    const side = game === 'ffa' ? [...players.keys()].indexOf(seat.id) % machines.length : boss() ? 0 : seat.team;
    const p = makePilot(seat, side, 0);
    p.tray = sim.deal(3, Math.random, 0, off).slice(2);
    pilots.push(p);
    if (mode === 'build') takeNext(p);
    return p;
  }

  function readPads(dt) {
    const pads = controllers(), controls = {}, present = new Set();
    for (const pad of pads) {
      present.add(pad.index);
      const seat = seatFor(pad);
      const button = i => Boolean(pad.buttons[i]?.pressed), [x = 0, y = 0] = pad.axes;
      const is = {a: button(0), b: button(1), x: button(2), y: button(3), pause: button(9), left: x < -.55, right: x > .55, up: y < -.55, down: y > .55};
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
      } else if (mode === 'parts') {
        steerParts(is, pressed);
      } else if (mode === 'results') {
        if (delay <= 0 && pressed('a')) start();
        else if (delay <= 0 && pressed('b')) toMenu();
      } else if (pressed('pause')) {
        paused = !paused;
        show(paused ? 'paused' : undefined);
      } else if (paused) {
        if (pressed('a')) { paused = false; show(); }
        else if (pressed('b')) toMenu();
      } else if (mode === 'draft') {
        steerDraft(pilotOf(pad.index) ?? latecomer(seat), is, pressed, dt);
      } else if (mode === 'build') {
        steerBuild(pilotOf(pad.index) ?? latecomer(seat), is, pressed, dt);
      } else {
        // A gamepad's right stick aims; otherwise the one stick both drives and aims.
        const [, , ax = 0, ay = 0] = pad.axes, [aimX, aimY] = Math.hypot(ax, ay) > .4 ? [ax, ay] : [x, y];
        controls[pad.index] = {x, aim: Math.hypot(aimX, aimY) > .4 ? Math.atan2(aimY, aimX) : null, keys: {0: pressed('a'), 1: pressed('b'), 2: pressed('x'), 3: pressed('y')}};
      }
    }
    if (mode === 'menu') for (const index of players.keys()) if (!present.has(index)) { players.delete(index); held.delete(index); }
    return {controls, present};
  }

  function update(dt, controls, present) {
    const world = slow > 0 ? dt * .3 : dt;
    slow -= dt;
    const away = p => p.seat.cpu || !present.has(p.seat.id);
    if (mode === 'menu' || mode === 'parts') {
      lobbyList();
      demo ??= demoFight();
      react(sim.step(demo, {demo: {x: 0, fire: Math.random() < dt}}, dt), true);
      if (demo.over && (demo.linger -= dt) <= 0) demo = null;
    } else if (mode === 'wreck') stepWreck(dt);
    else if (mode === 'draft') {
      clock -= dt;
      if (queue[0] && away(queue[0])) think(queue[0], dt);
      else if (clock <= 0) draft(bestCard());
      else if (clock < 6 && Math.ceil(clock) !== lastTick) { lastTick = Math.ceil(clock); sounds.play('tick'); }
    } else if (mode === 'build') {
      for (const p of pilots) if (away(p)) think(p, dt);   // someone who dropped out is covered by the CPU
      clock -= dt;
      if (pilots.every(p => !p.hand)) clock = Math.min(clock, 2);
      if (clock < 6 && Math.ceil(clock) !== lastTick) { lastTick = Math.ceil(clock); sounds.play('tick'); }
      if (clock <= 0) startFight();
    } else if (mode === 'fight') {
      if (delay > 0) {
        delay -= dt;
        if (delay <= 0) { announce('BRAWL!'); sounds.play('go'); sounds.music('fight'); }
      } else {
        for (const p of pilots) if (p.seat.cpu) {   // CPUs keep their sights on the other side
          const me = machines.findIndex(m => m.side === p.side), target = sim.foe(fight, me);
          controls[p.seat.id] = {x: 0, fire: Math.random() < dt * .8, aim: Math.atan2(target.y - fight.cores[me].y, target.x - fight.cores[me].x)};
        }
        if (boss() && Math.random() < dt * .9) controls.boss = {x: 0, fire: true};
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
    requestAnimationFrame(frame);   // first, so one bad frame can never freeze the game
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    resize();
    const {controls, present} = readPads(dt);
    let moving = paused ? 0 : dt;
    seconds += moving;
    if (freeze > 0) { freeze -= dt; moving = 0; }   // a big hit holds the frame for a beat
    if (moving) update(moving, controls, present);
    publish(now);
    if (!paused) sounds.tick(now);
    fx.update(slow > 0 ? moving * .4 : moving, fight || demo && (mode === 'menu' || mode === 'parts') ? GROUND : 0);

    const k = canvas.width / 1600;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    shake *= Math.pow(.015, dt);
    flash = Math.max(0, flash - dt * 2.5);
    ctx.save();
    if (!calm.matches && shake > .5) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    if (fight) drawFight(moving);
    else if (mode === 'draft') drawDraft();
    else if (mode === 'wreck') drawWreck();
    else if (mode === 'build') drawBuild();
    else drawArena(demo, moving, false);
    ctx.restore();
    if (flash > 0 && !calm.matches) box(0, 0, 1600, 900, 0, `rgba(255,246,224,${flash * .7})`);
  }
  window.couchBrawl = {debug: () => ({mode, round, wins, clock, machines, pilots, queue, deck, fight, arena, chaos, game, stage, lives, draft, lenses})};
  show('menu');
  requestAnimationFrame(frame);
})();
