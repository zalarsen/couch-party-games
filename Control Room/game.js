'use strict';
// The flow of a shift: menus, input, screens and what each phone is told. Rules live in sim.js,
// drawing in art.js and sound in audio.js.
(() => {
  const sim = window.controlSim;
  const $ = selector => document.querySelector(selector);
  const palette = ['#65e7cb', '#ff90bd', '#ffda74', '#7abaff', '#b4ee78', '#ffab73', '#be99ff', '#f5f0e3'];
  const sounds = window.controlAudio();

  const settings = [
    {key: 'map', label: 'Park', options: Object.values(sim.maps).map(m => [m.key, m.name])},
    {key: 'view', label: 'Screens', options: [['phones', 'Phone screens'], ['split', 'Split screen']]},
    {key: 'length', label: 'Shift', options: [[360, 'Full · 6 min'], [480, 'Double · 8 min'], [180, 'Quick · 3 min']]},
    {key: 'level', label: 'Crowd', options: [['normal', 'Busy'], ['hard', 'Meltdown'], ['easy', 'Off-season']]},
  ];
  for (const setting of settings) setting.at = 0;
  const chosen = key => { const s = settings.find(x => x.key === key); return s.options[s.at][0]; };
  try {
    const query = new URLSearchParams(location.search);
    if (query.get('view') === 'split') settings[1].at = 1;
    settings[0].at = Math.max(0, settings[0].options.findIndex(([key]) => key === query.get('map')));
  } catch {}

  let game = null, mode = 'menu', paused = false, keyboardJoined = false, row = 0, rematchAt = 0;
  let last = performance.now(), owed = 0, feed = [], tiles = new Map(), hudAt = 0, guides = new Map();
  const keys = new Set();
  const held = new Map();    // previous button state per controller, for menus
  const seats = new Map();   // controller index -> {id, name, color, phone}

  let art;
  try {
    art = window.controlArt($('#stage'), sim);
  } catch (error) {
    console.error(error);
    $('#pitch').textContent = 'This game needs WebGL (3D graphics), which this browser could not start.';
    $('#start').hidden = $('#options').hidden = true;
    return;
  }
  let idle = sim.create([], {map: chosen('map')});   // the empty park turning behind the menu

  // ---------- input ----------
  addEventListener('keydown', event => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code) && !event.target.closest?.('button, summary')) event.preventDefault();
    keys.add(event.code);
    sounds.resume();
    if (mode === 'menu' && !event.repeat && !['Tab', 'Enter'].includes(event.code)) keyboardJoined = true;
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', () => sounds.resume());

  function controllers() {
    const pads = gameControllerInputs();
    if (keyboardJoined) {
      const has = code => Number(keys.has(code));
      const key = (...codes) => ({pressed: codes.some(code => keys.has(code))});
      // WASD walks and the arrows turn; up and down arrows walk too. In menus either set steers.
      const clamp = v => Math.max(-1, Math.min(1, v));
      pads.push({index: 'keyboard', axes: [has('KeyD') - has('KeyA'), clamp(has('KeyS') + has('ArrowDown') - has('KeyW') - has('ArrowUp')),
        clamp(has('ArrowRight') + has('KeyE') - has('ArrowLeft') - has('KeyQ')), 0],
        buttons: {0: key('Space'), 1: key('KeyB'), 2: key('KeyX', 'ShiftLeft'), 3: key('KeyH'), 9: key('KeyP', 'Escape')}});
    }
    return pads;
  }

  const isPhone = index => typeof index === 'number' && window.couchJoinstick?.label(index) !== undefined;

  function seatFor(pad) {
    let seat = seats.get(pad.index);
    if (!seat) {
      if (seats.size >= 8) return null;
      seat = {id: 'p' + seats.size, color: palette[seats.size]};
      seats.set(pad.index, seat);
    }
    seat.phone = isPhone(pad.index);
    seat.name = (seat.phone ? window.couchJoinstick.label(pad.index) : pad.index === 'keyboard' ? 'KEYS' : 'PAD ' + (Number(pad.index) + 1));
    return seat;
  }
  const seatOf = id => [...seats.values()].find(s => s.id === id);
  const indexOf = id => [...seats].find(([, s]) => s.id === id)?.[0];
  const buzz = (id, pattern) => { const i = indexOf(id); if (typeof i === 'number') window.couchJoinstick?.haptic(i, pattern); };
  const buzzAll = pattern => { for (const p of game.players) buzz(p.id, pattern); };
  // Phones only draw the park if somebody actually has a phone.
  const view = () => chosen('view') === 'phones' && [...seats.values()].some(s => s.phone) ? 'phones' : 'split';

  // ---------- menus ----------
  function change(setting, direction) {
    setting.at = (setting.at + direction + setting.options.length) % setting.options.length;
    sounds.play('move');
    renderOptions();
  }
  function renderOptions() {
    const map = sim.maps[chosen('map')];
    if (idle.map !== map.key) idle = sim.create([], {map: map.key});
    $('#where').textContent = `${map.blurb} ${map.twist}`;
    settings.forEach((setting, i) => {
      const button = $('#options').children[i];
      button.classList.toggle('focus', i === row);
      button.querySelector('strong').textContent = setting.options[setting.at][1];
      // Lets player 1's phone list every choice.
      button.dataset.options = JSON.stringify(setting.options.map(option => String(option[1])));
      button.dataset.at = setting.at;
    });
    $('#blurb').textContent = chosen('view') === 'phones'
      ? 'First person on your phone. The TV is the command board.'
      : 'First person on the TV, split screen. Your phone is your controller, map and lever codes.';
  }
  for (const [i, setting] of settings.entries()) {
    const button = gameElement('button');
    button.append(gameElement('span', {text: setting.label}), gameElement('strong'));
    button.addEventListener('click', () => { row = i; change(setting, 1); });
    $('#options').append(button);
  }
  renderOptions();

  $('#sound').addEventListener('click', event => {
    const on = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', on);
    event.currentTarget.textContent = on ? 'Sound on' : 'Sound off';
    sounds.mute(!on);
  });
  const clicked = (selector, action) => $(selector).addEventListener('click', event => { event.currentTarget.blur(); action(); });
  clicked('#start', () => start());
  clicked('#again', () => start());
  clicked('#settings', () => toMenu());
  clicked('#lobby', () => window.couchJoinstick?.backToLobby());
  clicked('#resume', () => pause(false));
  clicked('#quit', () => toMenu());

  function pause(value = !paused) {
    if (mode !== 'play') return;
    paused = value;
    $('#paused').hidden = !paused;
    if (paused) sounds.music('off');
  }

  function toMenu() {
    mode = 'menu';
    rematchAt = 0;
    paused = false;
    game = null;
    for (const id of ['#hud', '#board', '#paused', '#results']) $(id).hidden = true;
    $('#tiles').replaceChildren();
    tiles.clear();
    $('#menu').hidden = false;
    say('');
    sounds.music('play');
  }

  function start() {
    if (mode === 'play' || performance.now() < rematchAt) return;
    let pads = controllers();
    if (!pads.length) { keyboardJoined = true; pads = controllers(); }   // a mouse click on Start
    const joined = pads.map(seatFor).filter(Boolean);
    sounds.resume();
    game = sim.create(joined.map(s => s.id), {map: chosen('map'), length: chosen('length'), level: chosen('level')});
    dress();
    feed = [];
    mode = 'play';
    paused = false;
    owed = 0;
    for (const id of ['#menu', '#results', '#paused']) $(id).hidden = true;
    guides.clear();
    say(sim.maps[game.map].twist, 4.5);
    sounds.music('play');
  }

  function dress() {
    for (const p of game.players) {
      const seat = seatOf(p.id);
      p.name = seat.name;
      p.color = seat.color;
    }
  }

  function say(text, seconds = 2.2) {
    const node = $('#banner');
    node.textContent = text;
    node.classList.toggle('long', text.length > 22);
    node.classList.remove('pop');
    void node.offsetWidth;   // restart the animation
    if (text) node.classList.add('pop');
    clearTimeout(say.timer);
    say.timer = setTimeout(() => { node.textContent = ''; node.classList.remove('pop'); }, seconds * 1000);
  }
  function log(text) {
    feed.unshift(text);
    feed.length = Math.min(feed.length, 5);
  }

  function handle(events) {
    for (const e of events) {
      const who = e.player && seatOf(e.player.id);
      const where = e.job && sim.task(e.job, game.map).where;
      switch (e.type) {
        case 'job': sounds.play('job'); log(`${e.job.title} · ${where}`); buzzAll(40); break;
        case 'alarm': sounds.play('alarm'); say(e.job.title + '!', 3); log(`ALL HANDS · ${e.job.title}`); buzzAll([120, 60, 120, 60, 200]); break;
        case 'done': sounds.play('done'); log(`Fixed: ${e.job.title} · ${where}`); buzzAll(30); if (e.job.alarm) say('Crisis averted!'); break;
        case 'fail': sounds.play('fail'); say(`${e.job.title} got away`, 2); log(`LOST: ${e.job.title} · ${where}`); buzzAll(180); break;
        case 'help': sounds.play('help'); say(`${who.name} needs help!`, 1.8); buzzAll([30, 40, 30]); break;
        case 'wrong': sounds.play('wrong'); buzz(e.player.id, [150, 60, 150]); break;
        case 'take': case 'grab': case 'give': case 'lever': case 'dash': sounds.play(e.type); buzz(e.player.id, 20); break;
        case 'over': finish(); break;
      }
    }
  }

  // ---------- results ----------
  function finish() {
    mode = 'results';
    rematchAt = performance.now() + 2500;
    const stars = sim.stars(game);
    $('#winner').textContent = game.closed ? 'PARK CLOSED EARLY' : ['', 'WE SURVIVED', 'SOLID SHIFT', 'LEGENDARY SHIFT'][stars];
    $('#stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('#stars').setAttribute('aria-label', `${stars} of 3 stars`);
    $('#takings').textContent = `$${Math.round(game.money).toLocaleString('en-US')} earned · ${game.fixed} fixed · ${game.failed} lost`;
    const ranked = [...game.players].sort((a, b) => (b.stats.fixes + b.stats.hauls) - (a.stats.fixes + a.stats.hauls));
    $('#ranking').replaceChildren(...ranked.map(p => {
      const li = gameElement('li');
      li.style.setProperty('--c', p.color);
      li.append(gameElement('b', {text: p.name}), gameElement('span', {text: `${p.stats.fixes} repairs · ${p.stats.hauls} deliveries · ${p.stats.wrong} wrong levers`}));
      return li;
    }));
    $('#lobby').hidden = !window.couchJoinstick;
    $('#results').hidden = false;
    for (const id of ['#hud', '#board']) $(id).hidden = true;
    $('#tiles').replaceChildren();
    tiles.clear();
    say('');
    sounds.play('win');
    sounds.music('play');
  }

  // ---------- layout: which views are drawn where ----------
  function layout() {
    const w = innerWidth, h = innerHeight;
    if (mode !== 'play' && mode !== 'results') {
      // The menu sits on the left, so the model turns in the space beside it.
      const left = mode === 'menu' && w > 900 ? $('#menu').offsetWidth : 0;
      return [{x: left, y: 0, w: w - left, h}];
    }
    const mine = game.players.filter(p => !p.away);
    if (view() === 'phones' && mode === 'play') {
      const side = $('#board').offsetWidth;
      const views = [{x: 0, y: 0, w: w - side, h}];
      // Anyone playing without a phone still needs to see where they are.
      const insets = mine.filter(p => !seatOf(p.id).phone);
      insets.forEach((p, i) => {
        const tw = Math.min(420, (w - side) / insets.length), th = Math.min(tw * .65, h * .4);
        views.push({x: i * tw, y: h - th, w: tw, h: th, me: p.id});
      });
      return views;
    }
    if (mode === 'results') return [{x: 0, y: 0, w, h}];
    const top = $('#hud').offsetHeight;
    const n = Math.max(1, mine.length);
    const cols = n === 1 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4, rows = Math.ceil(n / cols);
    const tw = w / cols, th = (h - top) / rows;
    // A spare tile shows the whole park turning.
    return Array.from({length: cols * rows}, (_, i) => ({x: (i % cols) * tw, y: top + Math.floor(i / cols) * th, w: tw, h: th, me: mine[i]?.id}));
  }

  const itemName = item => item === 'critter' ? 'an animal' : sim.maps[game.map].itemNames[item];

  // Over each first-person view: who, the numbered plan, which way to go and what the buttons do.
  function overlay(views, now) {
    const seen = new Set();
    for (const v of views) {
      const p = v.me !== undefined && mode === 'play' && game.players.find(x => x.id === v.me);
      if (!p) continue;
      seen.add(p.id);
      let tile = tiles.get(p.id);
      if (!tile) {
        const node = gameElement('div', {className: 'tile'}), name = gameElement('b'), job = gameElement('h4'), steps = gameElement('ol'),
          arrow = gameElement('span', {className: 'compass'}), far = gameElement('small'), code = gameElement('div', {className: 'code'}),
          prompt = gameElement('p'), meter = gameElement('i');
        const plan = gameElement('div', {className: 'plan'});
        plan.append(job, steps);
        node.append(name, plan, arrow, far, code, prompt, meter);
        $('#tiles').append(node);
        tiles.set(p.id, (tile = {node, name, job, steps, arrow, far, code, prompt, meter}));
      }
      tile.node.style.cssText = `left:${v.x}px;top:${v.y}px;width:${v.w}px;height:${v.h}px;--c:${p.color}`;
      tile.node.classList.toggle('small', v.w < 560 || v.h < 380);
      updateGameText(tile.name, p.name + (p.carry ? ' · carrying ' + itemName(p.carry.item) : ''));

      let guide = guides.get(p.id);
      if (!guide || now > guide.at) {
        const plan = sim.objective(game, p);
        guide = {at: now + 150, plan, way: plan?.target && sim.heading(game, p, plan.target)};
        guides.set(p.id, guide);
        updateGameText(tile.job, plan ? `${plan.title} · ${plan.where}` : 'All rides running');
        const signature = plan ? plan.now + plan.steps.join() : '';
        if (tile.steps.dataset.signature !== signature) {
          tile.steps.dataset.signature = signature;
          tile.steps.replaceChildren(...(plan?.steps ?? []).map((text, i) => gameElement('li', {text, className: i < plan.now ? 'done' : i === plan.now ? 'now' : ''})));
        }
      }
      const close = !guide.way || guide.way.meters < 3;
      tile.arrow.hidden = tile.far.hidden = close;
      if (!close) {
        tile.arrow.style.transform = `translateX(-50%) rotate(${guide.way.angle}rad)`;
        updateGameText(tile.far, guide.way.meters + ' m');
      }
      const here = sim.reachable(game, p);
      updateGameText(tile.prompt, !here ? '' : here.kind === 'code' ? `A RED · B BLUE · X YELLOW  (${here.label})`
        : here.kind === 'hold' ? here.label.replace('HOLD:', 'HOLD A:') : `PRESS A: ${here.label}`);
      tile.meter.hidden = here?.kind !== 'hold';
      if (here?.kind === 'hold') tile.meter.style.setProperty('--done', Math.min(100, here.spot.progress / here.job.steps[here.job.at].dur * 100) + '%');
      // A reader without a phone has nowhere private to look, so the colors go on their own view.
      const read = !seatOf(p.id).phone && game.jobs.find(j => j.steps[j.at].type === 'code' && j.steps[j.at].reader === p.id);
      const signature = read ? `${read.id}:${read.steps[read.at].entered}` : '';
      if (tile.code.dataset.signature !== signature) {
        tile.code.dataset.signature = signature;
        tile.code.replaceChildren();
        if (read) tile.code.append(gameElement('span', {text: `SHOUT for ${sim.task(read, game.map).where}:`}), ...read.steps[read.at].code.map((lever, i) => {
          const chip = gameElement('b', {text: sim.LEVERS[lever]});
          chip.style.background = sim.LEVER_COLORS[lever];
          chip.style.opacity = i < read.steps[read.at].entered ? '.35' : '1';
          return chip;
        }));
      }
    }
    for (const [id, tile] of tiles) if (!seen.has(id)) { tile.node.remove(); tiles.delete(id); guides.delete(id); }
  }

  // ---------- the data around the picture ----------
  function hud() {
    const seconds = Math.ceil(game.left / 60);
    const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const money = '$' + Math.round(game.money).toLocaleString('en-US');
    const phones = view() === 'phones';
    $('#board').hidden = !phones;
    $('#hud').hidden = phones;
    for (const node of document.querySelectorAll('.clock')) updateGameText(node, clock);
    for (const node of document.querySelectorAll('.money')) updateGameText(node, money);
    for (const node of document.querySelectorAll('.rating')) {
      node.value = game.rating;
      node.classList.toggle('low', game.rating < 35);
    }
    const jobs = [...game.jobs].sort((a, b) => b.alarm - a.alarm || a.left - b.left);
    const cards = jobs.map(job => {
      const {where, what} = sim.task(job, game.map), li = gameElement('li', {className: job.left < job.patience * .3 ? 'urgent' : ''});
      const bar = gameElement('i');
      bar.style.width = job.left / job.patience * 100 + '%';
      li.append(gameElement('b', {text: job.title}), gameElement('span', {text: `${where} · ${what}`}), bar);
      return li;
    });
    $(phones ? '#alerts' : '#chips').replaceChildren(...cards);
    if (!phones) return;
    $('#calm').hidden = jobs.length > 0;
    $('#crew').replaceChildren(...game.players.filter(p => !p.away).map(p => {
      const li = gameElement('li');
      li.style.setProperty('--c', p.color);
      const plan = sim.objective(game, p);
      const doing = p.help ? 'NEEDS HELP' : p.working ? 'Working on it' : plan ? plan.steps[plan.now] : p.carry ? 'Carrying ' + itemName(p.carry.item) : 'Standing by';
      li.append(gameElement('b', {text: p.name}), gameElement('span', {text: doing}));
      return li;
    }));
    $('#feed').replaceChildren(...feed.map(text => gameElement('li', {text})));
  }

  // ---------- phones ----------
  // Each phone gets its own picture: the park as it stands, plus only its own lever codes.
  let lenses = {}, lensAt = 0;
  function lens(seat, host) {
    if (mode === 'menu') return {phase: 'menu', color: seat.color, name: seat.name, host, row, rows: settings.map(s => [s.label, s.options[s.at][1]])};
    const me = game.players.find(p => p.id === seat.id);
    if (!me) return {phase: 'watch', color: seat.color};
    if (mode === 'results') return {phase: 'over', color: seat.color, stars: sim.stars(game), money: Math.round(game.money), fixes: me.stats.fixes, hauls: me.stats.hauls};
    return {phase: 'play', view: view(), color: seat.color, me: seat.id, paused, state: sim.snapshot(game, seat.id)};
  }
  function publish(now, pads) {
    if (now < lensAt) return;
    // shortcut: whole pictures through the relay; send changes only if phones lag on the hosted relay.
    lensAt = now + (mode === 'play' && view() === 'phones' ? 80 : 125);
    lenses = {};
    const host = pads[0]?.index;
    for (const [index, seat] of seats) if (typeof index === 'number') lenses[index] = lens(seat, index === host);
  }
  window.couchJoinstick?.describe(() => lenses);

  // ---------- loop ----------
  function lobbyRoster(pads) {
    const list = pads.map(seatFor).filter(Boolean);
    const signature = JSON.stringify(list.map(s => s.name));
    if ($('#roster').dataset.signature !== signature) {
      $('#roster').dataset.signature = signature;
      $('#roster').replaceChildren(...list.map(s => {
        const li = gameElement('li', {text: s.name});
        li.style.setProperty('--c', s.color);
        return li;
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
    const pads = controllers();
    const onButton = Boolean(document.activeElement?.closest?.('button, summary'));
    for (const [n, pad] of pads.entries()) {
      const button = i => Boolean(pad.buttons[i]?.pressed), [x = 0, y = 0] = pad.axes;
      const turn = pad.index === 'keyboard' ? pad.axes[2] : 0;
      const is = {a: button(0), b: button(1), x: button(2), pause: button(9), up: y < -.6, down: y > .6, left: x < -.6 || turn < -.6, right: x > .6 || turn > .6};
      // A controller's first reading counts as already held, so joining never triggers anything.
      const was = held.get(pad.index) ?? Object.fromEntries(Object.keys(is).map(k => [k, true]));
      held.set(pad.index, is);
      const pressed = k => is[k] && !was[k];
      if (pad.index === 'keyboard' && onButton) continue;
      if (mode === 'menu') {
        if (n === 0) {   // the first controller runs the menu
          if (pressed('up')) { row = (row + settings.length - 1) % settings.length; sounds.play('move'); renderOptions(); }
          if (pressed('down')) { row = (row + 1) % settings.length; sounds.play('move'); renderOptions(); }
          if (pressed('left') || pressed('right')) change(settings[row], is.right ? 1 : -1);
        }
        if (pressed('a')) start();
      } else if (mode === 'results') {
        if (pressed('a')) start();
        else if (pressed('x')) toMenu();
        else if (pressed('b')) window.couchJoinstick?.backToLobby();
      } else if (pressed('pause')) pause();
      else if (paused && pressed('a')) pause(false);
      else if (paused && pressed('x')) toMenu();
    }
    if (mode === 'menu') lobbyRoster(pads);

    if (mode === 'play' && !paused) {
      // Latecomers clock in mid-shift.
      for (const pad of pads) {
        const seat = seatFor(pad);
        if (seat && !game.players.some(p => p.id === seat.id)) { sim.addPlayer(game, seat.id); dress(); log(`${seat.name} clocked in`); }
      }
      owed += dt;
      while (owed >= sim.TICK && mode === 'play') {
        owed -= sim.TICK;
        const inputs = {};
        for (const pad of pads) {
          const seat = seats.get(pad.index);
          if (!seat) continue;
          const [x = 0, y = 0, lookX = 0, lookY = 0] = pad.axes, down = i => Boolean(pad.buttons[i]?.pressed);
          // A phone looking around in its own first person sends where it faces: [yaw / π, 1].
          const facing = seat.phone && lookY > .99, own = facing && view() === 'phones';
          inputs[seat.id] = {x, y, turn: facing ? 0 : lookX, yaw: own ? lookX * Math.PI : undefined, a: down(0), b: down(1), dash: down(2), help: down(3)};
        }
        handle(sim.step(game, inputs));
      }
      if (mode === 'play') {
        dress();
        sounds.music(game.jobs.some(j => j.alarm) ? 'alarm' : game.jobs.length > 2 ? 'busy' : 'play');
        if (now > hudAt) { hudAt = now + 150; hud(); }
      }
    }
    publish(now, pads);
    const state = game ?? idle, views = layout();
    art.render(state, views, now);
    if (mode === 'play') overlay(views, now);
    requestAnimationFrame(frame);
  }
  sounds.music('play');
  requestAnimationFrame(frame);
})();
