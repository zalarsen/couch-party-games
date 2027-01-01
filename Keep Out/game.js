'use strict';

// The flow of a match: menus, drawing the defender, input, scores and what each phone is told.
// Rules and physics live in sim.js, drawing in art.js and sound in audio.js.
(() => {
  const sim = window.keepout;
  const $ = selector => document.querySelector(selector);
  const palette = ['#65e7cb', '#ff90bd', '#ffda74', '#7abaff', '#b4ee78', '#ffab73', '#be99ff', '#f5f0e3'];
  const cpuNames = ['PIP', 'ROOK', 'SABLE', 'MOTH'];
  const sounds = window.keepoutAudio();
  const HAZARDS = {jet: 'Fire jets', saw: 'Buzzsaws', bolt: 'Lightning', gust: 'Crosswinds', crumble: 'Crumbling stones', ice: 'Ice'};
  const hazardsOf = c => [...new Set([...c.hazards.map(h => h.type), ...(c.tiles.length ? ['crumble'] : []), ...(c.solids.some(s => s.ice) ? ['ice'] : [])])];
  // How hard the climb is for the raiders, in words and stars.
  const rating = c => `${sim.LEVELS[c.level]} ${'★'.repeat(c.level)}${'☆'.repeat(4 - c.level)}`;

  const settings = [
    {key: 'defender', label: 'Defender', options: [['random', 'Drawn at random'], ['cpu', 'CPU (everyone raids)']]},
    {key: 'map', label: 'Map', options: [['random', 'Random'], ...sim.MAPS.map((m, i) => [i, `${m.course.name} · ${sim.LEVELS[m.course.level]}`])]},
    {key: 'crew', label: 'CPU raiders', options: [[3, 'Fill to three'], [1, 'Only if needed'], [5, 'Fill to five']]},
  ];
  for (const setting of settings) setting.at = 0;
  const chosen = key => { const s = settings.find(x => x.key === key); return s.options[s.at][0]; };

  // Anyone who has joined can be picked to defend by name.
  function syncDefenders(list) {
    const setting = settings[0], current = setting.options[setting.at][0];
    setting.options = [...setting.options.slice(0, 2), ...list.map(s => [s.id, s.name + ' defends'])];
    setting.at = Math.max(0, setting.options.findIndex(o => o[0] === current));
    renderOptions();
  }
  let game = null, mode = 'menu', paused = false, keyboardJoined = false, row = 0, banner = 0;
  let last = performance.now(), owed = 0, rematchAt = 0, finishAt = 0, rounds = 0, popups = [], note = '', noteUntil = 0;
  let cursor = 0, kind = 'cannon', soloDefends = false;
  const keys = new Set();
  const held = new Map();      // previous button state per controller
  const seats = new Map();     // controller index -> {id, name, color, score, turns}
  let cast = new Map();        // runner or defender id -> seat, for this round

  let art;
  try {
    art = window.keepoutArt($('#stage'), sim);
  } catch (error) {
    console.error(error);
    $('#pitch').textContent = 'This game needs WebGL (3D graphics), which this browser could not start.';
    $('#start').hidden = $('#options').hidden = true;
    return;
  }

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
        buttons: {0: key('Space'), 1: key('KeyB'), 2: key('KeyX'), 3: key('KeyC'), 5: key('KeyR'), 9: {pressed: keys.has('KeyP') || keys.has('Escape')}}});
    }
    return pads;
  }

  const phoneLabel = index => typeof index === 'number' ? window.couchJoinstick?.label(index) : undefined;

  function seatFor(pad) {
    let seat = seats.get(pad.index);
    if (!seat) {
      seat = {id: 'p' + seats.size, score: 0, turns: 0, color: palette[seats.size % 8]};
      seats.set(pad.index, seat);
    }
    seat.name = phoneLabel(pad.index) ?? (pad.index === 'keyboard' ? 'KEYS' : 'PAD ' + (Number(pad.index) + 1));
    return seat;
  }

  const indexOf = id => [...seats].find(([, s]) => s.id === id)?.[0];
  const buzz = (id, pattern) => { const i = indexOf(id); if (typeof i === 'number') window.couchJoinstick?.haptic(i, pattern); };
  const seatOf = id => cast.get(id);
  const defenderName = () => seatOf(game.defender.id).name;

  // ---------- menus ----------
  function change(setting, direction) {
    setting.at = (setting.at + direction + setting.options.length) % setting.options.length;
    sounds.play('click');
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
    const pick = chosen('map');
    [...$('#maps').children].forEach((card, i) => card.setAttribute('aria-pressed', String(settings[1].at === i)));
    const course = pick === 'random' ? null : sim.MAPS[pick].course;
    $('#about').textContent = course ? `${course.blurb} Raiders: ${rating(course)}` : 'A different fortress every round.';
    // The chosen fortress turns slowly behind the menu.
    if (course && !game) sim.setCourse(pick);
  }
  // A small top-down picture of a fortress ("?" for a random one).
  function preview(canvas, pick) {
    const c = canvas.getContext('2d'), k = canvas.width / 44;
    const course = pick === 'random' ? null : sim.MAPS[pick].course;
    const [back, ground, trim] = course ? sim.SKINS[course.theme] : ['#2a2350', '#7a72a8', '#ffd166'];
    const fade = c.createLinearGradient(0, 0, 0, canvas.height);
    fade.addColorStop(0, back); fade.addColorStop(1, '#07060f');
    c.fillStyle = fade; c.fillRect(0, 0, canvas.width, canvas.height);
    if (!course) {
      c.fillStyle = trim; c.font = `900 ${canvas.height * .7}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('?', canvas.width / 2, canvas.height / 2 + 4);
      return;
    }
    const at = (x, z) => [(x + 22) * k, (z + 13) * k];
    const block = (o, color, lip) => {
      const [x, z] = at(o.x0, o.z0), w = (o.x1 - o.x0) * k, h = (o.z1 - o.z0) * k;
      c.fillStyle = color; c.fillRect(x, z, w, h);
      c.fillStyle = lip; c.fillRect(x, z + h - 2, w, 2);
    };
    const shade = y => `color-mix(in srgb, ${ground} ${Math.min(100, 62 + y * 7)}%, #000)`;
    for (const o of [...course.solids].sort((a, b) => a.y - b.y)) block(o, o.ice ? '#d8f6ff' : shade(o.y), trim);
    for (const o of course.tiles) block({...o, x0: o.x0 + .2, x1: o.x1 - .2}, shade(o.y), '#000a');
    for (const o of course.movers) block(o, '#a8744a', '#55e6ff');
    for (const h of course.hazards) {
      c.strokeStyle = c.fillStyle = h.type === 'bolt' ? '#d8b4ff' : h.type === 'gust' ? '#e8fbff' : '#ff6a3d';
      c.lineWidth = 2;
      if (h.type === 'gust') {
        const [x, z] = at((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2);
        c.font = `900 ${5 * k}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(h.dir > 0 ? '⇊' : '⇈', x, z);
      } else { const [x, z] = at(h.x, h.z); c.beginPath(); c.arc(x, z, h.r * k, 0, Math.PI * 2); h.type === 'saw' ? c.fill() : c.stroke(); }
    }
    const [x, z] = at(course.crystal.x, course.crystal.z), u = canvas.width / 130;
    c.fillStyle = '#6fe6ff'; c.beginPath(); c.moveTo(x, z - 6 * u); c.lineTo(x + 4 * u, z); c.lineTo(x, z + 6 * u); c.lineTo(x - 4 * u, z); c.fill();
    const [gx, gz] = at(course.spawn.x, course.spawn.z);
    c.fillStyle = '#7dffb0'; c.beginPath(); c.arc(gx, gz, 3 * u, 0, Math.PI * 2); c.fill();
  }
  for (const [i, setting] of settings.entries()) {
    const button = gameElement('button');
    button.append(gameElement('span', {text: setting.label}), gameElement('strong'));
    button.addEventListener('click', () => { row = i; change(setting, 1); });
    $('#options').append(button);
  }
  for (const [i, [pick]] of settings[1].options.entries()) {
    const card = gameElement('button', {className: 'map'}), thumb = gameElement('canvas'), course = pick === 'random' ? null : sim.MAPS[pick].course;
    thumb.width = 264; thumb.height = 156;
    thumb.setAttribute('aria-hidden', 'true');
    preview(thumb, pick);
    card.append(thumb, gameElement('strong', {text: course?.name ?? 'Random'}),
      gameElement('span', {text: course ? rating(course) : 'Surprise me', className: `level l${course?.level ?? 0}`}),
      gameElement('small', {text: course ? hazardsOf(course).map(h => HAZARDS[h]).join(' · ') || 'No hazards' : 'Any of the six'}));
    card.addEventListener('click', () => { settings[1].at = i; row = 1; sounds.play('click'); renderOptions(); });
    $('#maps').append(card);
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

  const tune = () => game.phase === 'raid' ? 'raid' : 'build';
  function pause(value = !paused) {
    if (mode !== 'play') return;
    paused = value;
    $('#paused').hidden = !paused;
    sounds.music(paused ? 'off' : tune());
  }

  function clearPopups() {
    for (const p of popups) p.node.remove();
    popups = [];
  }

  function toMenu() {
    mode = 'menu';
    rematchAt = 0;
    paused = false;
    game = null;
    clearPopups();
    for (const tag of tags.values()) tag.remove();
    tags.clear();
    art.cursor(null);
    for (const id of ['#hud', '#paused', '#results', '#card', '#help']) $(id).hidden = true;
    $('#menu').hidden = false;
    say('');
    sounds.music('menu');
  }

  // ---------- the round ----------
  // Whoever has defended least goes next; ties are drawn from a hat.
  function drawDefender(humans) {
    const wanted = chosen('defender');
    if (wanted === 'cpu') return null;
    const named = humans.find(s => s.id === wanted);
    if (named) return named;
    if (humans.length === 1) {   // alone, you take turns raiding and defending
      soloDefends = !soloDefends;
      return soloDefends ? null : humans[0];
    }
    const fewest = Math.min(...humans.map(s => s.turns));
    const pool = humans.filter(s => s.turns === fewest);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function start() {
    if (mode === 'play' || performance.now() < rematchAt) return;
    let pads = controllers();
    if (!pads.length) { keyboardJoined = true; pads = controllers(); }   // a mouse click on Play
    const humans = pads.map(seatFor);
    mapKey++;
    sounds.resume();
    clearPopups();
    for (const tag of tags.values()) tag.remove();
    tags.clear();
    const keeper = drawDefender(humans);
    if (keeper) keeper.turns++;
    const players = humans.map(s => ({id: s.id}));
    const map = chosen('map') === 'random' ? Math.floor(Math.random() * sim.MAPS.length) : chosen('map');
    game = sim.create(players, {defender: keeper?.id, cpuRunners: chosen('crew'), map});
    cast = new Map(humans.map(s => [s.id, s]));
    game.runners.filter(r => r.cpu).forEach((r, i) => cast.set(r.id, {id: r.id, name: cpuNames[i % 4] + (i > 3 ? ' 2' : ''), color: palette[7 - i % 8], score: 0}));
    if (!keeper) cast.set(game.defender.id, {id: game.defender.id, name: 'THE WARDEN', color: '#ff5a5a', score: 0});
    art.looks(new Map([...cast].map(([id, s]) => [id, s.color])));
    mode = 'play';
    paused = false;
    owed = 0;
    cursor = 0;
    for (const id of ['#menu', '#results', '#paused']) $(id).hidden = true;
    $('#hud').hidden = false;
    say('');
    const course = sim.COURSE;
    updateGameText($('#where'), `${course.name} · ${rating(course)}`);
    $('#where').className = `level l${course.level}`;
    card(`${course.name} · ${rating(course)}`, `${defenderName()} defends!`, `${course.blurb} ${keeper ? 'Everyone else: raid the keep and smash the crystal.' : 'Raiders: smash the crystal.'}`);
    sounds.play('wave');
    sounds.music('build');
  }

  function say(text, seconds = 2.2) {
    const node = $('#banner');
    node.textContent = text;
    node.classList.toggle('long', text.length > 12);
    node.classList.remove('pop');
    void node.offsetWidth;   // restart the animation
    if (text) node.classList.add('pop');
    banner = seconds;
  }
  function card(kicker, title, text) {
    $('#card').hidden = false;
    $('#kicker').textContent = kicker;
    $('#card-title').textContent = title;
    $('#card-text').textContent = text;
  }
  function popup(x, y, z, text, color) {
    const node = gameElement('span', {text, className: 'popup'});
    node.style.color = color;
    $('#labels').append(node);
    popups.push({node, x, y, z, born: performance.now()});
  }
  function tell(text) {
    note = text;
    noteUntil = performance.now() + 3500;
  }

  function handle(events) {
    for (const e of events) {
      const who = e.runner && seatOf(e.runner.id);
      art.fx(e, game);
      switch (e.type) {
        case 'build-phase':
          card(`Wave ${e.wave + 1} of ${sim.WAVES}`, `${defenderName()}, build!`,
            e.interest ? `Banked gold earned ${e.interest} interest.` : 'Raiders wait at the gate. Defender: press Ready when set.');
          sounds.music('build');
          break;
        case 'raid':
          $('#card').hidden = true;
          say(e.wave === sim.WAVES - 1 ? 'Final wave!' : 'Raid!');
          sounds.play('raid');
          sounds.music('raid');
          break;
        case 'jump': case 'dive': case 'land': case 'fire': case 'click': case 'snap': case 'boulder': case 'block': sounds.play(e.type); break;
        case 'build': case 'upgrade': case 'sell':
          if (!e.hidden) sounds.play(e.type);   // hidden traps stay silent
          break;
        case 'jet': if (game.phase === 'raid') sounds.play('fire'); break;
        case 'bolt': if (game.phase === 'raid') sounds.play('meteor'); break;
        case 'crumble': sounds.play('boulder'); break;
        case 'wreck': sounds.play('snap'); say('A raider wrecked a gold mine!', 1.8); break;
        case 'meteorCall': sounds.play('meteorCall'); break;
        case 'meteor': sounds.play('meteor'); break;
        case 'hurt': sounds.play('hurt'); buzz(e.runner.id, 90); break;
        case 'ko':
          sounds.play('ko');
          buzz(e.runner.id, [100, 50, 160]);
          popup(e.x, e.y + 1.5, e.z, e.cause === 'fall' ? `${who.name} fell!` : `${who.name} is out!`, who.color);
          if (game.phase === 'raid') tell(`Bounty! ${who.name} is out.`);
          break;
        case 'shield': sounds.play('shield'); buzz(e.runner.id, 30); break;
        case 'checkpoint': sounds.play('checkpoint'); buzz(e.runner.id, [20, 30, 20]); break;
        case 'strike': {
          sounds.play('strike');
          buzz(e.runner.id, [60, 40, 60, 40, 120]);
          buzz(game.defender.id, 200);
          const c = sim.COURSE.crystal;
          popup(c.x, c.y + 3, c.z, `${who.name} hit the crystal!`, who.color);
          say(game.hp > 0 ? `Crystal ${game.hp} of ${game.maxHp}` : 'SHATTERED!');
          break;
        }
        case 'over': sounds.music('off'); finishAt = performance.now() + 2200; say(e.winner === 'defender' ? 'The keep holds!' : 'Shattered!', 3); break;
      }
    }
  }

  // ---------- results ----------
  function finish() {
    mode = 'results';
    rematchAt = performance.now() + 3500;
    rounds++;
    art.cursor(null);
    const held = game.winner === 'defender';
    const keeper = seatOf(game.defender.id);
    const earned = new Map(game.runners.map(r => [r.id, r.stats.hits * 3 + r.check + (held ? 0 : 3)]));
    earned.set(keeper.id, game.defender.stats.kos + (held ? 8 : 0));
    for (const [id, points] of earned) seatOf(id).score += points;
    const table = [...earned.keys()].map(seatOf).sort((a, b) => b.score - a.score);
    $('#winner').textContent = held ? `${keeper.name} holds the keep!` : 'The raiders win!';
    $('#winner').style.color = held ? keeper.color : '#ffd166';
    $('#ranking').replaceChildren(...table.map(seat => {
      const runner = game.runners.find(r => r.id === seat.id);
      const li = gameElement('li');
      li.style.setProperty('--c', seat.color);
      li.append(gameElement('b', {text: seat.name}),
        gameElement('span', {text: runner ? `${runner.stats.hits} hits · out ${runner.stats.kos + runner.stats.falls}` : `Defended · ${game.defender.stats.kos} knockouts`}),
        gameElement('b', {text: `+${earned.get(seat.id)}`}));
      return li;
    }));
    const humans = [...seats.values()].filter(s => s.score);
    $('#series').textContent = `Round ${rounds} · ` + humans.sort((a, b) => b.score - a.score).map(s => `${s.name} ${s.score}`).join(' · ');
    $('#lobby').hidden = !window.couchJoinstick;
    $('#results').hidden = false;
    $('#hud').hidden = $('#card').hidden = $('#help').hidden = true;
    clearPopups();
    say('');
    sounds.play(held === !keeper.id.startsWith('cpu') ? 'win' : 'lose');
    sounds.music('menu');
  }

  // ---------- the defender with a gamepad or keyboard ----------
  const kindsFor = type => Object.keys(sim.TOWERS).filter(k => sim.TOWERS[k].pad === type);
  function aim(dx, dy) {
    const at = pad => art.project(pad.x, pad.y, pad.z);
    const here = at(sim.COURSE.pads[cursor]);
    let best = null, score = Infinity;
    for (const pad of sim.COURSE.pads) {
      const p = at(pad), along = (p.x - here.x) * dx + (p.y - here.y) * dy, across = Math.abs((p.x - here.x) * dy - (p.y - here.y) * dx);
      if (along > 8 && along + across * 2 < score) { best = pad; score = along + across * 2; }
    }
    if (best) { cursor = best.id; sounds.play('click'); }
  }
  function steerDefender(pressed) {
    if (pressed('left')) aim(-1, 0);
    if (pressed('right')) aim(1, 0);
    if (pressed('up')) aim(0, -1);
    if (pressed('down')) aim(0, 1);
    const pad = sim.COURSE.pads[cursor];
    const options = kindsFor(pad.type);
    if (!options.includes(kind)) kind = options[0];
    if (pressed('y')) { kind = options[(options.indexOf(kind) + 1) % options.length]; sounds.play('click'); }
    const tower = sim.towerAt(game, cursor);
    if (pressed('a')) sim.command(game, tower ? {type: 'upgrade', pad: cursor} : {type: 'build', pad: cursor, kind});
    if (pressed('x')) sim.command(game, {type: 'sell', pad: cursor});
    if (pressed('b')) sim.command(game, {type: 'meteor', x: pad.x, y: pad.y, z: pad.z});
    if (pressed('ready')) sim.command(game, {type: 'ready'});
  }
  window.couchJoinstick?.onStudioMessage((index, order) => {
    if (order?.need === 'map') { sentMap.delete(index); return; }   // a phone that missed the fixed map asks again
    if (mode === 'play' && !paused && seats.get(index)?.id === game.defender.id) sim.command(game, order);
  });

  // ---------- drawing ----------
  const tags = new Map();
  function labels(now) {
    for (const r of game.runners) {
      let tag = tags.get(r.id);
      if (!tag) {
        const seat = seatOf(r.id);
        tag = gameElement('span', {text: seat.name, className: 'tag'});
        tag.style.color = seat.color;
        $('#labels').append(tag);
        tags.set(r.id, tag);
      }
      tag.hidden = r.down > 0 || mode === 'results';
      const screen = art.project(r.x, r.y + 2, r.z);
      tag.style.transform = `translate(${screen.x}px, ${screen.y}px) translate(-50%, -100%)`;
    }
    popups = popups.filter(p => {
      const age = (now - p.born) / 1000;
      if (age > 1.5) { p.node.remove(); return false; }
      const screen = art.project(p.x, p.y + age * 2, p.z);
      p.node.style.transform = `translate(${screen.x}px, ${screen.y}px) translate(-50%, -50%)`;
      p.node.style.opacity = Math.min(1, (1.5 - age) * 2.5);
      return true;
    });
  }

  function hud(gamepadDefender) {
    updateGameText($('#clock'), String(Math.max(0, Math.ceil(game.left))));
    updateGameText($('#phase'), `Wave ${game.wave + 1}/${sim.WAVES} · ${game.phase === 'raid' ? 'Raid' : 'Build'}`);
    updateGameText($('#gold'), `${defenderName()} · ${Math.floor(game.defender.gold)} gold`);
    updateGameText($('#hp'), '◆'.repeat(Math.max(0, game.hp)) + '◇'.repeat(Math.max(0, game.maxHp - game.hp)));
    const total = game.phase === 'raid' ? sim.RAID : game.phase === 'build' ? sim.BUILD[game.wave] : 3;
    $('#clock').style.setProperty('--left', Math.max(0, Math.min(1, game.left / total)));
    $('#hud').dataset.phase = game.phase;
    const show = gamepadDefender && (game.phase === 'build' || game.phase === 'raid');
    $('#help').hidden = !show;
    if (show) {
      const tower = sim.towerAt(game, cursor);
      const spec = sim.TOWERS[tower ? tower.kind : kind];
      const action = !spec ? '' : !tower ? `A build ${spec.name} (${spec.cost}) · Y change`
        : `${spec.name} level ${tower.level}${tower.level < 3 ? ` · A upgrade (${sim.upgradeCost(tower)})` : ''} · X sell`;
      updateGameText($('#help'), `${action} · B meteor (${sim.METEOR.cost})${game.phase === 'build' ? ' · R ready' : ''}`);
    }
    art.cursor(show ? cursor : null, kind);
  }

  // ---------- phones ----------
  const round = n => Math.round(n * 10) / 10;
  const half = n => Math.round(n * 2) / 2;   // positions on a small map: half a unit is under 3 pixels
  const flat = list => list.map(s => [s.x0, s.x1, s.z0, s.z1, s.y].map(round));
  const spot = (r, color) => [half(r.x), round(r.y), half(r.z), color];
  function lens(seat, host, index) {
    if (mode === 'menu') {
      return {phase: 'join', color: seat.color, host, row, rows: settings.map(s => [s.label, s.options[s.at][1]])};
    }
    const defends = seat.id === game.defender.id;
    const runner = game.runners.find(r => r.id === seat.id);
    if (!defends && !runner) return {phase: 'watch', color: seat.color};
    const base = {role: defends ? 'defender' : 'runner', phase: game.phase, color: seat.color};
    if (mode === 'results') {
      const won = defends === (game.winner === 'defender');
      return {...base, phase: 'over', won, headline: won ? 'Victory!' : 'Defeated', score: seat.score,
        detail: defends ? `${game.defender.stats.kos} knockouts, ${game.defender.stats.spent} gold spent` : `${runner.stats.hits} crystal hits`};
    }
    // Everything that never changes during a round is sent once (and again if the phone asks), so a slow connection
    // only carries what moved.
    const needsMap = sentMap.get(index) !== mapKey;
    const course = sim.COURSE;
    const fixed = {solids: flat(course.solids), crystal: [course.crystal.x, course.crystal.y, course.crystal.z],
      place: course.name, level: course.level, rating: rating(course), skin: sim.SKINS[course.theme],
      tiles: flat(course.tiles), ice: course.solids.flatMap((s, i) => s.ice ? [i] : []),
      // Gusts are stretches of ledge; everything else is a spot.
      hazards: course.hazards.map(h => h.type === 'gust' ? [h.type, h.x0, h.x1, h.z0, h.z1, h.dir] : [h.type, h.x, h.z, h.r])};
    if (defends) {
      fixed.pads = sim.COURSE.pads.map(p => [p.id, p.type, p.x, p.y, p.z]);
      fixed.shop = Object.entries(sim.TOWERS).map(([id, t]) => [id, t.name, t.pad, t.cost, t.text]);
      fixed.fx = Object.fromEntries(Object.keys(sim.TOWERS).map(id => [id, [1, 2, 3].map(level => sim.effect(id, level))]));
    }
    if (needsMap) sentMap.set(index, mapKey);
    const shared = {...base, m: mapKey, ...(needsMap && {map: fixed}),
      left: Math.max(0, Math.ceil(game.left)), wave: game.wave + 1, waves: sim.WAVES, hp: game.hp, maxHp: game.maxHp,
      movers: flat(game.movers),
      // Each hazard's state: 0 quiet, 1 warning, 2 live; a saw sends where it is instead. Then the fallen stones.
      hz: game.hazards.map(h => h.type === 'saw' ? round(h.z) : ['idle', 'warn', 'on'].indexOf(h.stage)),
      gone: game.tiles.flatMap((t, i) => t.gone ? [i] : []),
      runners: game.runners.filter(r => r.down <= 0 && r !== runner).map(r => spot(r, seatOf(r.id).color)),
      note: performance.now() < noteUntil && defends ? note : ''};
    if (defends) {
      const d = game.defender;
      return {...shared, gold: Math.floor(d.gold), income: Math.round((sim.INCOME + game.wave + sim.mineRate(game)) * 10) / 10, interest: Math.min(sim.INTEREST_CAP, Math.round(d.gold * sim.INTEREST)),
        meteorCost: sim.METEOR.cost, meteorWait: Math.ceil(d.cooldown),
        towers: game.towers.map(t => [t.pad, t.kind, t.level, t.level < 3 ? sim.upgradeCost(t) : 0, Math.round(t.paid * sim.SELL)])};
    }
    const trap = game.towers.find(t => t.pad === runner.intel && !t.seen);
    return {...shared, health: runner.hp, shield: runner.shield, down: runner.down > 0, me: [half(runner.x), round(runner.y), half(runner.z)],
      intel: trap ? [trap.x, trap.y, trap.z, sim.TOWERS[trap.kind].name] : null};
  }
  let lenses = {}, lensAt = 0, mapKey = 0;
  const sentMap = new Map();   // controller index -> the round whose fixed map it already has
  function publish(now, pads) {
    if (now < lensAt) return;
    lensAt = now + 200;   // five a second is plenty for a small map, and kind to slow wifi
    lenses = {};
    const host = pads[0]?.index;
    for (const [index, seat] of seats) if (typeof index === 'number') lenses[index] = lens(seat, index === host, index);
  }
  window.couchJoinstick?.describe(() => lenses);

  // ---------- loop ----------
  function lobbyRoster(pads) {
    const list = pads.map(seatFor);
    const signature = JSON.stringify(list.map(s => [s.name, s.score]));
    if ($('#roster').dataset.signature !== signature) {
      $('#roster').dataset.signature = signature;
      syncDefenders(list);
      $('#roster').replaceChildren(...list.map(s => {
        const li = gameElement('li', {text: s.name + (s.score ? ` · ${s.score}` : '')});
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
    const inputs = {};
    let gamepadDefender = false;
    for (const [n, pad] of pads.entries()) {
      const button = i => Boolean(pad.buttons[i]?.pressed), [x = 0, y = 0] = pad.axes;
      const is = {a: button(0), b: button(1), x: button(2), y: button(3), ready: button(5), pause: button(9),
        up: y < -.6, down: y > .6, left: x < -.6, right: x > .6};
      // A controller's first reading counts as already held, so joining never triggers anything.
      const was = held.get(pad.index) ?? Object.fromEntries(Object.keys(is).map(k => [k, true]));
      held.set(pad.index, is);
      const pressed = k => is[k] && !was[k];
      if (pad.index === 'keyboard' && onButton) continue;
      if (mode === 'menu') {
        // The first controller runs the menu.
        if (n === 0) {
          if (pressed('up') || pressed('down')) { row = (row + 1) % settings.length; sounds.play('click'); renderOptions(); }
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
        if (mode !== 'play' || paused) continue;
        const seat = seatFor(pad);
        if (seat.id === game.defender.id) {
          if (phoneLabel(pad.index) !== undefined) { if (pressed('ready')) sim.command(game, {type: 'ready'}); }
          else { gamepadDefender = true; steerDefender(pressed); }
          continue;
        }
        if (!game.runners.some(r => r.id === seat.id)) {
          // Late arrivals join the raid, and the crystal toughens to match.
          cast.set(seat.id, seat);
          sim.addRunner(game, {id: seat.id});
          const hp = sim.crystalHp(game.runners.length);
          game.hp += hp - game.maxHp;
          game.maxHp = hp;
          art.looks(new Map([...cast].map(([id, s]) => [id, s.color])));
        }
        inputs[seat.id] = {x, y, jump: button(0), dive: button(2) || button(1)};
      }
    }

    if (mode === 'menu') {
      lobbyRoster(pads);
      if (chosen('map') === 'random') sim.setCourse(Math.floor(now / 9000) % sim.MAPS.length);
    }
    if (mode === 'play') {
      // A defender who drops out is covered by the CPU until they return.
      const keeper = indexOf(game.defender.id);
      if (keeper !== undefined) game.defender.cpu = !pads.some(p => p.index === keeper);
      owed = paused ? 0 : owed + dt;
      while (owed >= sim.TICK) {
        owed -= sim.TICK;
        handle(sim.step(game, inputs));
      }
      hud(gamepadDefender);
      if (game.phase === 'over' && now > finishAt) finish();
    }

    publish(now, pads);
    if (banner > 0 && !paused && (banner -= dt) <= 0) $('#banner').textContent = '';
    art.draw(game, now, paused ? 0 : dt, mode === 'menu' ? 'title' : mode === 'results' ? 'results' : 'play');
    if (game) labels(now);
    requestAnimationFrame(frame);
  }
  sounds.music('menu');
  requestAnimationFrame(frame);
})();
