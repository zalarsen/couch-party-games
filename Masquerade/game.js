'use strict';

// The flow of a night: menus, input, screens and what each phone is told. Rules live in sim.js,
// drawing in art.js and sound in audio.js.
//
// The rule for this file: nothing on the shared screen may tie a name to a guest. No tags, no
// live scores, no errand sounds or buzzes. Secrets only ever go to their owner's phone.
(() => {
  const sim = window.masquerade;
  const $ = selector => document.querySelector(selector);
  const palette = ['#65e7cb', '#ff90bd', '#ffda74', '#7abaff', '#b4ee78', '#ffab73', '#be99ff', '#f5f0e3'];
  const cpuNames = ['DUCHESS', 'BARON', 'VESPER', 'CORVO'];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sounds = window.masqueradeAudio();
  const REPLAY = 12000;

  const settings = [
    {key: 'length', label: 'Night', options: [[150, 'Soirée · 2½ min'], [210, 'Gala · 3½ min'], [100, 'Quick · 100 sec']]},
    {key: 'level', label: 'CPUs', options: [['normal', 'Normal'], ['hard', 'Ruthless'], ['easy', 'Gentle']]},
  ];
  for (const setting of settings) setting.at = 0;
  const chosen = key => { const s = settings.find(x => x.key === key); return s.options[s.at][0]; };

  let game = null, mode = 'menu', paused = false, keyboardJoined = false, row = 0, banner = 0;
  let last = performance.now(), owed = 0, rematchAt = 0, finishAt = 0, revealAt = 0, nights = 0, medals = [], popups = [], tags = [];
  let alone = null;   // the single player without a phone, if that is who is playing
  const keys = new Set();
  const held = new Map();      // previous button state per controller
  const seats = new Map();     // controller index -> {id, name, color, wins, note, noteUntil}
  const bots = new Map();      // cpu id -> the same shape

  let art;
  try {
    art = window.masqueradeArt($('#stage'), sim);
  } catch (error) {
    console.error(error);
    $('#pitch').textContent = 'This game needs WebGL (3D graphics), which this browser could not start.';
    $('#start').hidden = $('#options').hidden = true;
    return;
  }
  // A ballroom of strangers dances behind the menu.
  let crowd = sim.create([], {hunters: 2});
  art.dress(crowd.guests);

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
      const key = code => ({pressed: keys.has(code)});
      pads.push({index: 'keyboard', axes: [has('ArrowRight') - has('ArrowLeft'), has('ArrowDown') - has('ArrowUp')],
        buttons: {0: key('Space'), 1: key('KeyB'), 2: key('KeyX'), 9: {pressed: keys.has('KeyP') || keys.has('Escape')}}});
    }
    return pads;
  }

  const isPhone = index => typeof index === 'number' && window.couchJoinstick?.label(index) !== undefined;

  function seatFor(pad) {
    let seat = seats.get(pad.index);
    if (!seat) {
      seat = {id: 'p' + seats.size, wins: 0, color: palette[seats.size % 8], note: '', noteUntil: 0};
      seats.set(pad.index, seat);
    }
    const phone = typeof pad.index === 'number' ? window.couchJoinstick?.label(pad.index) : undefined;
    seat.name = phone ?? (pad.index === 'keyboard' ? 'KEYS' : 'PAD ' + (Number(pad.index) + 1));
    return seat;
  }

  // Who plays: every phone. Without any phone, one person may practise against the CPUs.
  function playing(pads) {
    const phones = pads.filter(p => isPhone(p.index));
    return phones.length ? phones : pads.slice(0, 1);
  }

  const seatOf = id => bots.get(id) ?? [...seats.values()].find(s => s.id === id);
  const nameOf = hunter => seatOf(hunter.id).name;
  const indexOf = id => [...seats].find(([, s]) => s.id === id)?.[0];
  const buzz = (id, pattern) => { const i = indexOf(id); if (typeof i === 'number') window.couchJoinstick?.haptic(i, pattern); };
  function tell(hunter, text) {
    const seat = seatOf(hunter.id);
    seat.note = text;
    seat.noteUntil = performance.now() + 4500;
  }

  // ---------- menus ----------
  function change(setting, direction) {
    setting.at = (setting.at + direction + setting.options.length) % setting.options.length;
    sounds.play('move');
    renderOptions();
  }
  function renderOptions() {
    settings.forEach((setting, i) => {
      const button = $('#options').children[i];
      button.classList.toggle('focus', i === row);
      button.querySelector('strong').textContent = setting.options[setting.at][1];
      // Lets player 1's phone list every choice.
      button.dataset.options = JSON.stringify(setting.options.map(option => String(option[1])));
      button.dataset.at = setting.at;
    });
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
    sounds.music(paused ? 'off' : game.midnight ? 'midnight' : 'play');
  }

  function clear() {
    for (const node of [...tags, ...popups.map(p => p.node)]) node.remove();
    tags = [];
    popups = [];
    art.clear();
  }

  function toMenu() {
    mode = 'menu';
    rematchAt = 0;
    paused = false;
    game = null;
    clear();
    crowd = sim.create([], {hunters: 2});
    for (const id of ['#hud', '#paused', '#results', '#card', '#secret']) $(id).hidden = true;
    $('#menu').hidden = false;
    say('');
    sounds.music('play');
  }

  // ---------- the night ----------
  function start() {
    if (mode === 'play' || performance.now() < rematchAt) return;
    const players = playing(controllers());
    if (!players.length) keyboardJoined = true;   // a mouse click on Play, with no controller at all
    const joined = (players.length ? players : controllers()).map(pad => [pad, seatFor(pad)]);
    sounds.resume();
    clear();
    game = sim.create(joined.map(([, s]) => ({id: s.id})), {length: chosen('length'), level: chosen('level')});
    alone = joined.length === 1 && !isPhone(joined[0][0].index) ? joined[0][1].id : null;
    bots.clear();
    game.hunters.filter(h => h.cpu).forEach((h, i) => bots.set(h.id, {id: h.id, name: cpuNames[i], color: palette[7 - i], wins: bots.get(h.id)?.wins ?? 0}));
    for (const seat of seats.values()) seat.note = '';
    art.dress(game.guests);
    mode = 'play';
    paused = false;
    owed = 0;
    for (const id of ['#menu', '#results', '#paused']) $(id).hidden = true;
    $('#hud').hidden = false;
    $('#secret').hidden = !alone;
    say('');
    $('#card').hidden = false;
    $('#kicker').textContent = alone ? 'Practice' : 'Eyes on your phone';
    $('#card-title').textContent = 'Find yourself';
    $('#card-text').textContent = alone ? 'The gold arrow is you. Phones keep this secret in a real game.'
      : 'Your phone shows your costume. Move and see who moves. Then hunt your target: errands reveal clues, walk up and strike with A.';
    sounds.music('play');
  }

  function say(text, seconds = 2.4) {
    const node = $('#banner');
    node.textContent = text;
    node.classList.toggle('long', text.length > 12);
    node.classList.remove('pop');
    void node.offsetWidth;   // restart the animation
    if (text) node.classList.add('pop');
    banner = seconds;
  }

  function popup(x, z, text, color) {
    const node = gameElement('span', {text, className: 'popup'});
    node.style.color = color;
    $('#labels').append(node);
    popups.push({node, x, z, born: performance.now()});
  }

  function handle(events) {
    for (const e of events) {
      switch (e.type) {
        case 'go': $('#card').hidden = true; say('Begin', 1.2); sounds.play('go'); break;
        case 'errand':
          tell(e.by, e.by.clues === 3 ? 'Errand done. You know their full costume!' : 'Errand done: new clue about your target!');
          break;
        case 'caught':
          // Only the victim is named. The attacker is whoever you saw lunge.
          art.burst(e.guest.x, 1.2, e.guest.z, '#ffffff', 40, 5);
          popup(e.guest.x, e.guest.z, 'UNMASKED', '#ffd166');
          say(`${nameOf(e.victim)} was unmasked!`);
          sounds.play('caught');
          buzz(e.victim.id, [120, 60, 200]);
          tell(e.victim, 'You were caught! You are someone new now.');
          tell(e.by, `You unmasked ${nameOf(e.victim)}! +${e.points}. New mark.`);
          buzz(e.by.id, [30, 40, 90]);
          break;
        case 'wrong':
          popup(e.guest.x, e.guest.z, 'INNOCENT!', '#ff3d5a');
          say(`${nameOf(e.by)} struck an innocent!`);
          sounds.play('wrong');
          tell(e.by, 'Wrong guest! Everyone can see you. -1');
          break;
        case 'lost': tell(e.by, 'Your mark changed disguise. Your clues are gone.'); break;
        case 'vanish': tell(e.by, 'You slipped away. Find your new costume.'); break;
        case 'midnight':
          say('Midnight strikes!', 3.5);
          sounds.play('bell');
          sounds.music('midnight');
          break;
        case 'over': say('Masks off!', 2); sounds.music('off'); finishAt = performance.now() + 2000; break;
      }
    }
  }

  // ---------- results: the reveal ----------
  function finish() {
    mode = 'results';
    rematchAt = performance.now() + 5000;   // let everyone see the reveal
    revealAt = performance.now();
    nights++;
    const ranked = [...game.hunters].sort((a, b) => b.score - a.score);
    const winners = ranked.filter(h => h.score === ranked[0].score);
    for (const w of winners) seatOf(w.id).wins++;
    medals = sim.awards(game);
    $('#winner').textContent = winners.length > 1 ? "IT'S A TIE!" : `${nameOf(ranked[0])} WINS!`;
    $('#winner').style.color = winners.length > 1 ? '#fff' : seatOf(ranked[0].id).color;
    $('#ranking').replaceChildren(...ranked.map((h, i) => {
      const li = gameElement('li');
      li.style.setProperty('--c', seatOf(h.id).color);
      li.append(gameElement('b', {text: `${i + 1}. ${nameOf(h)}`}),
        gameElement('span', {text: `${h.stats.strikes} unmasked · ${h.stats.errands} errand${h.stats.errands === 1 ? '' : 's'}`}), gameElement('b', {text: String(h.score)}));
      return li;
    }));
    $('#medals').replaceChildren(...medals.map(m => {
      const li = gameElement('li');
      li.style.setProperty('--c', seatOf(m.hunter.id).color);
      li.append(gameElement('b', {text: m.title}), gameElement('span', {text: `${nameOf(m.hunter)} · ${m.text}`}));
      return li;
    }));
    const crowns = [...new Set(game.hunters.map(h => seatOf(h.id)))].filter(s => s.wins);
    $('#series').textContent = nights > 1 ? 'Nights won: ' + crowns.map(s => `${s.name} ${s.wins}`).join(' · ') : '';
    $('#lobby').hidden = !window.couchJoinstick;
    $('#results').hidden = false;
    $('#hud').hidden = $('#secret').hidden = true;
    for (const p of popups) p.node.remove();
    popups = [];
    art.mark([]);
    for (const node of tags) node.remove();
    tags = [];
    for (const h of game.hunters) tag(nameOf(h), seatOf(h.id).color);
    say('');
    sounds.play('win');
    sounds.music('play');
  }

  function tag(text, color) {
    const node = gameElement('span', {text, className: 'tag'});
    node.style.color = color;
    $('#labels').append(node);
    tags.push(node);
    return node;
  }
  const place = (node, x, y, z) => {
    const screen = art.project(x, y, z);
    node.style.transform = `translate(${screen.x}px, ${screen.y}px) translate(-50%, -100%)`;
  };

  // ---------- drawing ----------
  const signs = sim.STATIONS.map(s => {
    const node = gameElement('span', {text: s.name, className: 'sign'});
    $('#labels').append(node);
    return [node, s];
  });

  function draw(now) {
    const state = game ?? crowd;
    art.pose(state.guests, now);
    for (const [node, s] of signs) {
      node.hidden = mode === 'menu';
      if (!node.hidden) place(node, s.x, s.x ? 3.1 : 3.4, s.z);
    }
    if (mode === 'play') {
      art.mark(game.hunters.filter(h => h.body.exposed).map(h => h.body));
      if (alone) {
        const me = game.hunters.find(h => h.id === alone);
        if (!tags.length) tag('▼ YOU', '#ffd166');
        place(tags[0], me.body.x, 2.5, me.body.z);
      }
    }
    if (mode === 'results') {
      const share = still ? 1 : Math.min(1, (now - revealAt) / REPLAY);
      art.paths(game.hunters.map(h => ({color: seatOf(h.id).color, points: h.trail})), share);
      game.hunters.forEach((h, i) => place(tags[i], h.body.x, 2.5, h.body.z));
      art.mark(game.hunters.map(h => ({x: h.body.x, z: h.body.z, color: seatOf(h.id).color})));
    }
    popups = popups.filter(p => {
      const age = (now - p.born) / 1000;
      if (age > 1.8) { p.node.remove(); return false; }
      place(p.node, p.x, 2 + age, p.z);
      p.node.style.opacity = Math.min(1, (1.8 - age) * 2);
      return true;
    });
  }

  function hud() {
    const seconds = game.phase === 'brief' ? Math.ceil((sim.BRIEF - game.tick) / 60) : Math.ceil(game.left / 60);
    updateGameText($('#seconds'), `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
    $('#seconds').classList.toggle('late', game.midnight && game.phase === 'play');
    if (alone) {
      const me = game.hunters.find(h => h.id === alone);
      const clues = Object.entries(sim.known(me)).map(([trait, v]) => trait === 'coat' ? sim.COATS[v][0] + ' coat' : trait === 'hat' ? sim.HATS[v] : sim.MASKS[v][0]);
      updateGameText($('#secret-self'), `You: ${sim.costumeText(me.body.costume)}`);
      updateGameText($('#secret-errand'), `Errand: ${sim.STATIONS[me.errand].name} · Score ${me.score}${me.charge ? '' : ' · A to strike'}`);
      updateGameText($('#secret-mark'), `Mark ${nameOf(me.mark)}: ${clues.join(', ') || 'no clues yet'}`);
    }
  }

  // ---------- phones ----------
  // Each phone holds its owner's secrets. It gets its own picture eight times a second.
  let lenses = {}, lensAt = 0;
  const round = n => Math.round(n * 10) / 10;
  const outfit = ({coat, hat, mask}, only) => ({
    ...(only && !('coat' in only) ? {} : {coat: sim.COATS[coat]}),
    ...(only && !('hat' in only) ? {} : {hat, hatName: sim.HATS[hat]}),
    ...(only && !('mask' in only) ? {} : {mask: sim.MASKS[mask]}),
  });
  function lens(seat, host, plays) {
    if (mode === 'menu') {
      return {phase: 'join', color: seat.color, host, row, rows: settings.map(s => [s.label, s.options[s.at][1]])};
    }
    const me = game.hunters.find(h => h.id === seat.id);
    if (!me) return {phase: 'watch', color: seat.color};
    const base = {color: seat.color, score: me.score, of: game.hunters.length, rank: 1 + game.hunters.filter(h => h.score > me.score).length};
    if (mode === 'results') return {...base, phase: 'over', medal: medals.find(m => m.hunter === me)?.title};
    const s = sim.STATIONS[me.errand];
    return {
      ...base, phase: game.phase, secs: Math.ceil((game.phase === 'brief' ? sim.BRIEF - game.tick : game.left) / 60), midnight: game.midnight,
      me: [round(me.body.x), round(me.body.z), round(me.body.dir)], self: outfit(me.body.costume),
      errand: {name: s.name, at: [s.x, s.z], r: s.r, done: round(me.dwell / (game.midnight ? sim.DWELL / 2 : sim.DWELL))},
      stations: sim.STATIONS.map(o => [o.x, o.z, o.name]),
      mark: nameOf(me.mark), ...sim.senses(game, me), clues: outfit(me.mark.body.costume, sim.known(me)),
      charge: Math.ceil(me.charge / 60), vanish: me.vanish, exposed: me.body.exposed > 0, down: me.body.down > 0,
      note: performance.now() < seat.noteUntil ? seat.note : '',
    };
  }
  function publish(now, pads) {
    if (now < lensAt) return;
    lensAt = now + 125;
    lenses = {};
    const host = pads[0]?.index;
    for (const [index, seat] of seats) if (typeof index === 'number') lenses[index] = lens(seat, index === host);
  }
  window.couchJoinstick?.describe(() => lenses);

  // ---------- loop ----------
  function lobbyRoster(pads) {
    const list = playing(pads).map(seatFor);
    pads.forEach(seatFor);
    const signature = JSON.stringify(list.map(s => [s.name, s.wins]));
    if ($('#roster').dataset.signature !== signature) {
      $('#roster').dataset.signature = signature;
      $('#roster').replaceChildren(...list.map(s => {
        const li = gameElement('li', {text: s.name + (s.wins ? ` 👑${s.wins}` : '')});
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
      const is = {a: button(0), b: button(1), x: button(2), pause: button(9), up: y < -.6, down: y > .6, left: x < -.6, right: x > .6};
      // A controller's first reading counts as already held, so joining never triggers anything.
      const was = held.get(pad.index) ?? Object.fromEntries(Object.keys(is).map(k => [k, true]));
      held.set(pad.index, is);
      const pressed = k => is[k] && !was[k];
      if (pad.index === 'keyboard' && onButton) continue;
      if (mode === 'menu') {
        // The first controller runs the menu.
        if (n === 0) {
          if (pressed('up') || pressed('down')) { row = (row + 1) % settings.length; sounds.play('move'); renderOptions(); }
          if (pressed('left') || pressed('right')) change(settings[row], is.right ? 1 : -1);
        }
        if (pressed('a')) start();
        else if (pressed('b')) window.couchJoinstick?.backToLobby();
      } else if (mode === 'results') {
        if (pressed('a')) start();
        else if (pressed('x') && now > rematchAt) toMenu();
        else if (pressed('b') && now > rematchAt) window.couchJoinstick?.backToLobby();
      } else {
        if (pressed('pause')) pause();
        else if (paused && pressed('a')) pause(false);
        else if (paused && pressed('x')) toMenu();
      }
    }

    if (mode === 'menu') lobbyRoster(pads);
    if (mode !== 'results') {
      const inputs = {};
      if (mode === 'play') {
        for (const pad of pads) {
          const seat = seatFor(pad);
          if (!game.hunters.some(h => h.id === seat.id)) {
            // A phone that joins mid-dance slips into the crowd.
            if (alone || !isPhone(pad.index) || game.phase === 'over') continue;
            sim.addHunter(game, {id: seat.id});
          }
          inputs[seat.id] = {x: pad.axes[0] || 0, y: pad.axes[1] || 0, strike: Boolean(pad.buttons[0]?.pressed),
            bow: Boolean(pad.buttons[1]?.pressed), vanish: Boolean(pad.buttons[2]?.pressed)};
        }
      }
      // Fixed steps keep everyone, player or not, moving at exactly the same pace.
      owed = paused ? 0 : owed + dt;
      while (owed >= sim.TICK) {
        owed -= sim.TICK;
        if (mode === 'play') handle(sim.step(game, inputs));
        else sim.step(crowd, {});
        if (crowd.phase === 'over') crowd = sim.create([], {hunters: 2});
      }
      if (mode === 'play') {
        hud();
        if (game.phase === 'over' && now > finishAt) finish();
      }
    }

    publish(now, pads);
    if (banner > 0 && !paused && (banner -= dt) <= 0) $('#banner').textContent = '';
    draw(now);
    art.render(paused ? 0 : dt, now, mode === 'menu' ? 'title' : mode === 'results' ? 'results' : 'play', game?.midnight);
    requestAnimationFrame(frame);
  }
  sounds.music('play');
  requestAnimationFrame(frame);
})();
