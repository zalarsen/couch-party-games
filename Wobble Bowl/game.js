'use strict';
// Glue: controllers in, sim forward, art, sound and menus out.
(() => {
  const Sim = window.WobbleSim;
  const $ = selector => document.querySelector(selector);
  const CHOICES = {
    size: {label: 'Teams', values: [1, 2, 3, 4], names: ['1 v 1', '2 v 2', '3 v 3', '4 v 4']},
    minutes: {label: 'Time', values: [2, 3, 5], names: ['2 min', '3 min', '5 min']},
    bots: {label: 'CPUs', values: [0, 1, 2], names: ['Sleepy', 'Keen', 'Ferocious']},
    view: {label: 'Camera', values: ['party', 'split'], names: ['Shared TV', 'Split screen']},
    gravity: {label: 'Gravity', values: ['normal', 'moon'], names: ['Earth', 'Moon']},
    ball: {label: 'Mode', values: Object.keys(Sim.BALLS), names: ['Liquid goo', 'Cannonball', 'Soap bar', 'Beach ball', 'Super ball', 'CHONK goo', 'Bubblegum', 'Jumping bean']},
    map: {label: 'Pitch', values: ['random', ...Object.keys(Sim.MAPS)], names: ['Surprise', ...Object.values(Sim.MAPS).map(m => m.name)]},
    chaos: {label: 'Chaos', values: ['some', 'lots', 'off'], names: ['Some', 'MAYHEM', 'Off']},
  };
  const settings = {size: 2, minutes: 3, bots: 1, view: 'party', gravity: 'normal', ball: 'jelly', map: 'random', chaos: 'some', sound: true, music: true};
  try {
    const saved = JSON.parse(localStorage.getItem('wobble-bowl')) ?? {};
    for (const [key, choice] of Object.entries(CHOICES)) if (choice.values.includes(saved[key])) settings[key] = saved[key];
    for (const key of ['sound', 'music']) if (typeof saved[key] === 'boolean') settings[key] = saved[key];
  } catch {
    // Private windows may block storage; defaults are fine.
  }
  const save = () => { try { localStorage.setItem('wobble-bowl', JSON.stringify(settings)); } catch {} };

  const audio = window.WobbleAudio.create(settings);
  let art;
  try {
    art = window.WobbleArt.create($('#stage'), $('#tags'), Sim);
  } catch (error) {
    console.error(error);
    $('#menu').replaceChildren(gameElement('h1', {text: 'This game needs 3D graphics (WebGL). Try another browser or turn on hardware acceleration.'}));
    return;
  }

  const seats = new Map(); // controller index -> player
  const keys = new Set();
  const tapped = new Set(); // presses not yet seen by a frame, so a quick tap is never lost
  let state, screen, resultsAt = 0, views = [], huds = [], last = performance.now(), banner = 0, shownCount;

  // ---------- controllers ----------
  const KEYBOARDS = [
    {index: 'keys1', name: 'Keys 1', left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', 0: 'Space', 1: 'ShiftLeft', 2: 'KeyF', 3: 'KeyH', 5: 'KeyC', ride: 'KeyR'},
    {index: 'keys2', name: 'Keys 2', left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', 0: 'Enter', 1: 'ShiftRight', 2: 'Slash', 3: 'Period', 5: 'Comma'},
  ];
  function keyboardPads() {
    const held = new Set([...keys, ...tapped]);
    tapped.clear();
    return KEYBOARDS.filter(map => seats.has(map.index) || Object.values(map).some(code => held.has(code))).map(map => {
      const buttons = [];
      for (const n of [0, 1, 2, 3, 5]) buttons[n] = {pressed: held.has(map[n])};
      buttons[1] = {pressed: held.has(map[1]) || held.has(map.ride)};
      buttons[9] = {pressed: false};
      return {index: map.index, name: map.name, axes: [held.has(map.right) - held.has(map.left), held.has(map.down) - held.has(map.up)], buttons};
    });
  }
  function nameOf(pad) {
    if (pad.name) return pad.name;
    return window.couchJoinstick?.label(pad.index) ?? 'Pad ' + (pad.index + 1);
  }
  const isPhone = index => typeof index === 'number' && window.couchJoinstick?.label(index) !== undefined;
  const present = () => [...seats.values()].filter(s => !s.gone);
  const teamSize = team => present().filter(s => s.team === team).length;
  const haptic = (id, ms) => {
    const seat = [...seats.values()].find(s => s.id === id);
    if (seat && typeof seat.index === 'number') window.couchJoinstick?.haptic(seat.index, ms);
  };

  // Eight drivers, four a side. Anyone after that watches until a seat opens.
  function join(pad) {
    if (present().length >= 8) return null;
    const team = teamSize(0) <= teamSize(1) ? 0 : 1;
    const seat = {index: pad.index, id: 'p' + pad.index, name: nameOf(pad), team,
      ride: Sim.RIDES[seats.size % Sim.RIDES.length], ballCam: true, held: {}, gone: false,
      phone: isPhone(pad.index)};
    // Count the joining press as already held, so it does not also click a menu button.
    pad.buttons.forEach((b, n) => { seat.held[n] = b?.pressed; });
    seats.set(pad.index, seat);
    if (state && screen !== 'menu') {
      // Join a match in progress by taking over a CPU.
      const car = state.cars.find(c => c.bot && c.team === seat.team) ?? state.cars.find(c => c.bot);
      if (car) {
        seat.team = car.team;
        Object.assign(car, {id: seat.id, name: seat.name, bot: false, ride: seat.ride, input: {}, held: {}});
        art.reset(state);
        makeHuds();
      }
    } else if (screen === 'menu') preview();
    return seat;
  }

  // ---------- screens ----------
  function preview() {
    // The menu backdrop is a CPU match, already showing the chosen mutators.
    state = Sim.create([], {...settings, size: Math.max(2, settings.size), minutes: 5});
    art.reset(state);
    drawRoster();
  }

  function showMenu() {
    screen = 'menu';
    for (const id of ['#paused', '#results']) $(id).close();
    $('#menu').hidden = false;
    $('#scoreboard').hidden = $('#pause').hidden = true;
    $('#mod').textContent = '';
    $('#banner').textContent = '';
    views = [];
    for (const [index, seat] of seats) if (seat.gone) seats.delete(index);
    preview();
    makeHuds();
    $('#start').focus();
  }

  function drawRoster() {
    for (const team of [0, 1]) {
      const people = [...seats.values()].filter(s => s.team === team && !s.gone);
      // Each driver's row is a button: the host (or Player 1's phone) can change anyone's ride.
      const rows = people.map(s => {
        const swap = gameElement('button', {text: `${s.name}: ${s.ride === 'hotdog' ? 'hot dog' : s.ride} ↻`});
        swap.type = 'button';
        swap.onclick = () => { nextRide(s); $(`#roster${team} [data-seat="${s.id}"]`)?.focus(); };
        swap.dataset.seat = s.id;
        const row = gameElement('li');
        row.append(swap);
        return row;
      });
      const spare = settings.size - people.length;
      if (spare > 0) rows.push(gameElement('li', {text: `+ ${spare} CPU`}));
      $('#roster' + team).replaceChildren(...rows);
    }
  }

  function start() {
    audio.unlock();
    const humans = [...seats.values()].filter(s => !s.gone).map(({id, name, team, ride}) => ({id, name, team, ride}));
    // A side with more humans than seats gets a bigger team.
    const size = Math.max(settings.size, ...[0, 1].map(t => humans.filter(h => h.team === t).length));
    state = Sim.create(humans, {...settings, size: Math.min(4, size)});
    art.reset(state);
    screen = 'match';
    shownCount = undefined;
    banner = 0;
    for (const id of ['#paused', '#results']) $(id).close();
    $('#menu').hidden = true;
    $('#scoreboard').hidden = $('#pause').hidden = false;
    document.activeElement?.blur();
    makeHuds();
  }

  function makeHuds() {
    const humans = screen === 'menu' ? [] : [...seats.values()].filter(s => state.cars.some(c => c.id === s.id));
    const split = settings.view === 'split' && humans.length >= 1;
    views = split ? humans.slice(0, 8).map(s => ({id: s.id, seat: s, ballCam: s.ballCam})) : [];
    $('#huds').className = split ? '' : 'shared';
    huds = (split ? views.map(v => v.seat) : humans).map(seat => {
      const car = state.cars.find(c => c.id === seat.id);
      const node = gameElement('div', {className: split ? 'hud' : 'hud shared'});
      const card = gameElement('p', {text: seat.name});
      card.style.setProperty('--team', window.WobbleArt.TEAMS[car.team]);
      const meter = document.createElement('meter');
      meter.max = 100;
      card.append(meter);
      node.append(card);
      return {id: seat.id, node, meter};
    });
    $('#huds').replaceChildren(...huds.map(h => h.node));
  }

  function pause() {
    if (screen !== 'match') return;
    screen = 'paused';
    $('#paused').showModal();
    $('#resume').focus();
  }
  function results() {
    screen = 'results';
    resultsAt = performance.now();
    $('#banner').textContent = '';
    const [a, b] = state.score;
    updateGameText($('#winner'), a === b ? 'A perfectly silly draw' : `Team ${a > b ? 'Pink' : 'Teal'} wins!`);
    updateGameText($('#final'), `${a} – ${b}${state.overtime ? ' after overtime' : ''}`);
    $('#awards').replaceChildren(...Sim.awards(state).map(row => {
      const tr = document.createElement('tr');
      const award = gameElement('td', {text: row.title});
      award.append(gameElement('small', {text: row.detail}));
      const cells = gameTableCells([row.name, '', row.goals, row.saves]);
      cells[1] = award;
      tr.append(...cells);
      return tr;
    }));
    $('#lobby').hidden = !window.couchJoinstick;
    $('#pause').hidden = true;
    $('#results').showModal();
    $('#again').focus();
  }

  // ---------- menu buttons ----------
  for (const [key, choice] of Object.entries(CHOICES)) {
    const button = gameElement('button');
    const label = () => { button.textContent = `${choice.label}: ${choice.names[choice.values.indexOf(settings[key])]}`; };
    button.onclick = () => {
      settings[key] = choice.values[(choice.values.indexOf(settings[key]) + 1) % choice.values.length];
      label(); save(); preview();
    };
    label();
    $('#options').append(button);
  }
  for (const key of ['sound', 'music']) {
    const button = $('#' + key);
    const label = () => {
      button.textContent = `${key === 'sound' ? 'Sound' : 'Music'} ${settings[key] ? 'on' : 'off'}`;
      button.setAttribute('aria-pressed', settings[key]);
    };
    button.onclick = () => { settings[key] = !settings[key]; audio.unlock(); label(); save(); };
    label();
  }
  $('#start').onclick = start;
  $('#pause').onclick = pause;
  $('#resume').onclick = () => $('#paused').close();
  $('#restart').onclick = start;
  $('#again').onclick = start;
  $('#quit').onclick = showMenu;
  $('#setup').onclick = showMenu;
  $('#lobby').onclick = () => window.couchJoinstick?.backToLobby();
  // Escape closes the pause dialog natively; on the results it goes back to setup.
  $('#paused').addEventListener('close', () => { if (screen === 'paused') screen = 'match'; });
  $('#results').addEventListener('cancel', event => { event.preventDefault(); showMenu(); });

  addEventListener('keydown', event => {
    audio.unlock();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (screen === 'match' && (event.code === 'Escape' || event.code === 'KeyP')) { event.preventDefault(); pause(); return; }
    // Joining with Space or Enter must not also press the focused button, and a held key must not press the next screen's.
    const joining = screen === 'menu' && KEYBOARDS.some(map => map[0] === event.code && !seats.has(map.index));
    if (joining || (event.repeat && screen !== 'match')) event.preventDefault();
    keys.add(event.code);
    if (!event.repeat) tapped.add(event.code);
    // In a match the game keys must not scroll or press a focused button.
    if (screen === 'match' && event.code !== 'Tab') event.preventDefault();
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => { keys.clear(); tapped.clear(); });
  addEventListener('pointerdown', () => audio.unlock());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { keys.clear(); pause(); } });

  // Controllers move focus between the visible buttons of the open menu.
  function moveFocus(step) {
    const panel = screen === 'menu' ? $('#menu') : screen === 'paused' ? $('#paused') : $('#results');
    const buttons = [...panel.querySelectorAll('button')].filter(b => !b.hidden);
    const at = buttons.indexOf(document.activeElement);
    buttons[at < 0 ? 0 : (at + step + buttons.length) % buttons.length].focus();
  }

  function control(pad) {
    let seat = seats.get(pad.index);
    const [x = 0, y = 0] = pad.axes;
    const down = n => Boolean(pad.buttons[n]?.pressed);
    if (!seat) {
      // Phones are already in the party, so they are in straight away.
      if (!isPhone(pad.index) && !pad.buttons.some(b => b?.pressed) && Math.hypot(x, y) < .6) return;
      seat = join(pad);
      if (!seat || screen !== 'match') return;
    }
    if (seat.gone) {
      seat.gone = false;
      const car = state.cars.find(c => c.id === seat.id);
      if (car) car.bot = false;
    }
    const tap = n => down(n) && !seat.held[n];
    const flick = {left: x < -.6, right: x > .6, up: y < -.6, down: y > .6};
    const flicked = k => flick[k] && !seat.held[k];
    const keyboard = typeof pad.index === 'string';
    const actions = {start: tap(9), a: tap(0), b: tap(1), cam: tap(5),
      up: flicked('up'), down: flicked('down'), left: flicked('left'), right: flicked('right')};
    seat.held = {0: down(0), 1: down(1), 5: down(5), 9: down(9), ...flick};

    if (screen === 'menu') {
      if (actions.left || actions.right) pickTeam(seat, actions.left ? 0 : 1);
      if (actions.b) nextRide(seat);
    }
    if (screen !== 'match') {
      // On the menu a phone's stick and buttons pick its own team and ride; only the first player drives the menu.
      if (seat.phone && present().find(s => s.phone) !== seat) return;
      // Someone still mashing Jump must not skip the awards.
      if (screen === 'results' && performance.now() - resultsAt < 1500) return;
      // Keyboard players use Tab and the mouse, or the browser's own Enter and Space on a button.
      if (keyboard) return;
      if (actions.up) moveFocus(-1);
      if (actions.down) moveFocus(1);
      if (actions.a) { if (document.activeElement?.tagName === 'BUTTON') document.activeElement.click(); else moveFocus(0); }
      else if (actions.start) screen === 'menu' ? start() : screen === 'paused' ? $('#paused').close() : start();
      return;
    }
    if (actions.start) { pause(); return; }
    if (actions.cam) {
      seat.ballCam = !seat.ballCam;
      for (const view of views) if (view.id === seat.id) view.ballCam = seat.ballCam;
    }
    // The stick points where to go as seen on your screen: your split view, or the shared camera.
    const at = views.findIndex(v => v.id === seat.id);
    Sim.setInput(state, seat.id, {...Sim.fromCamera(x, y, at < 0 ? undefined : art.heading(at)),
      jump: down(0), boost: down(1), drift: down(2), honk: down(3)});
  }

  function pickTeam(seat, team) {
    if (seat.team === team || teamSize(team) >= 4) return;
    seat.team = team;
    drawRoster();
  }
  function nextRide(seat) {
    seat.ride = Sim.RIDES[(Sim.RIDES.indexOf(seat.ride) + 1) % Sim.RIDES.length];
    drawRoster();
  }

  // ---------- phones ----------
  let lenses = {}, lensAt = 0;
  function publishPhones(now) {
    if (now < lensAt) return;
    lensAt = now + 80;
    const phase = screen === 'menu' ? 'menu' : screen === 'results' ? 'over' : screen === 'paused' ? 'paused' : 'play';
    const awards = phase === 'over' ? Sim.awards(state) : null;
    lenses = {_default: {phase: 'full'}};
    for (const seat of present()) {
      if (!seat.phone) continue;
      const car = state.cars.find(c => c.id === seat.id);
      const lens = lenses[seat.index] = {phase, me: seat.id, team: seat.team, ride: seat.ride, split: settings.view === 'split'};
      if (phase === 'menu') continue;
      Object.assign(lens, {boost: Math.round(car?.boost ?? 0), score: state.score, clock: Math.ceil(state.clock), overtime: state.overtime});
      if (phase === 'play') lens.warn = car?.folded ? 'FOLDED! Hang on…' : car?.strain > .6 ? 'EASE OFF the boost!' : Sim.MODS[state.mod?.key] ?? '';
      if (awards) lens.award = awards.find(a => a.id === seat.id);
    }
  }
  window.couchJoinstick?.describe(() => lenses);
  window.couchJoinstick?.onStudioMessage((index, message) => {
    const seat = seats.get(index);
    if (!seat) return;
    if (screen !== 'menu') return;
    if (message.team === 0 || message.team === 1) pickTeam(seat, message.team);
    if (message.ride === true) nextRide(seat);
  });

  function say(text, seconds) {
    updateGameText($('#banner'), text);
    banner = seconds;
  }

  function react(events) {
    for (const e of events) {
      const car = state.cars.find(c => c.id === e.id);
      if (e.type === 'honk') e.voice = state.cars.indexOf(car);
      if (screen === 'menu') continue;
      if (e.type === 'goal') {
        say(e.own ? `Own goal! Oh, ${car.name}…` : car ? `CHOMP! ${car.name}` : 'CHOMP!', 3);
        for (const seat of seats.values()) if (typeof seat.index === 'number') window.couchJoinstick?.haptic(seat.index, [120, 60, 160]);
      } else if (e.type === 'save') say(`${car.name} says NOPE`, 1.4);
      else if (e.type === 'bonk') { say('BONK!', .9); haptic(e.id, 180); }
      else if (e.type === 'fold') { say(`${car.name} FOLDED!`, 1.3); haptic(e.id, 250); }
      else if (e.type === 'trip') haptic(e.id, 120);
      else if (e.type === 'mod') say(e.name + '!', 2.2);
      else if (e.type === 'touch') haptic(e.id, 35);
      else if (e.type === 'gulp') { say('GLOOP!', .7); haptic(e.id, 300); }
      else if (e.type === 'spit') haptic(e.id, 150);
      else if (e.type === 'stick') { say('STUCK!', .6); haptic(e.id, 120); }
      else if (e.type === 'fling') haptic(e.id, 60);
      else if (e.type === 'go') say('GO!', .8);
      else if (e.type === 'overtime') say('Golden goal!', 2);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000));
    last = now;

    const pads = [...gameControllerInputs(), ...keyboardPads()];
    for (const pad of pads) control(pad);
    // A dropped controller's ride is driven by the CPU until it comes back.
    for (const [index, seat] of seats) {
      if (seat.gone || pads.some(p => p.index === index)) continue;
      seat.gone = true;
      const car = state.cars.find(c => c.id === seat.id);
      if (car) car.bot = true;
      if (screen === 'menu') { seats.delete(index); drawRoster(); }
    }

    const running = screen === 'match' || screen === 'menu';
    const events = running ? Sim.step(state, dt) : [];
    react(events);
    art.events(events, state);
    if (screen !== 'menu') audio.play(events);
    if (state.phase === 'over') {
      if (screen === 'menu') preview();
      else if (screen === 'match') results();
    }

    if (screen === 'match') {
      if (state.phase === 'kickoff') {
        const count = Math.ceil(state.wait - .5);
        if (count !== shownCount && count > 0) { say(String(count), 1); audio.count(count); }
        shownCount = count;
      } else shownCount = undefined;
      if (banner > 0 && (banner -= dt) <= 0) $('#banner').textContent = '';
    }
    if (screen !== 'menu') {
      updateGameText($('#score0'), state.score[0]);
      updateGameText($('#score1'), state.score[1]);
      updateGameText($('#mod'), state.mod ? Sim.MODS[state.mod.key] : '');
      const left = Math.ceil(state.clock);
      updateGameText($('#clock'), state.overtime ? '+ GOLD' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    }
    const rects = art.render(state, views, running ? dt : 0, now / 1000);
    huds.forEach((hud, i) => {
      const car = state.cars.find(c => c.id === hud.id);
      if (car) {
        hud.meter.value = Math.round(car.boost);
        hud.meter.classList.toggle('hot', car.strain > .6 || car.folded > 0);
      }
      if (views.length) {
        const r = rects[i];
        Object.assign(hud.node.style, {left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px'});
      }
    });
    const fastest = Math.max(0, ...state.cars.filter(c => !c.bot).map(c => Math.hypot(c.vx, c.vz)));
    audio.update(Math.min(1, fastest / 38), screen === 'match');

    publishPhones(now);

    if (screen === 'menu') {
      const invite = window.couchJoinstick?.invite();
      $('#invite').hidden = !invite?.qrImage;
      if (invite?.qrImage && $('#qr').getAttribute('src') !== invite.qrImage) $('#qr').src = invite.qrImage;
      updateGameText($('#code'), invite?.code ?? '');
    }
  }

  showMenu();
  requestAnimationFrame(frame);
})();
