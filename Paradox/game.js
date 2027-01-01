'use strict';

// The flow of a match: menus, input, screens and what each phone is told. Rules live in sim.js,
// drawing in art.js and sound in audio.js.
(() => {
  const sim = window.paradox;
  const $ = selector => document.querySelector(selector);
  const palette = ['#65e7cb', '#ff90bd', '#ffda74', '#7abaff', '#b4ee78', '#ffab73', '#be99ff', '#f5f0e3'];
  const cpuNames = ['TICK', 'TOCK', 'ECHO'];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sounds = window.paradoxAudio();

  const modeNames = Object.entries(sim.MODES).map(([id, m]) => [id, m.name]);
  const cupRounds = ['gems', 'crown', 'bomb'], cupPoints = [6, 4, 3, 2, 1, 1, 1, 1];
  const settings = [
    {key: 'mode', label: 'Mode', options: [...modeNames, ['cup', 'Paradox Cup']]},
    {key: 'arena', label: 'Arena', options: [['random', 'Surprise me'], ...Object.entries(sim.ARENAS).map(([id, a]) => [id, a.name])]},
    {key: 'loops', label: 'Match', options: [[4, 'Classic · 4 loops'], [5, 'Marathon · 5 loops'], [3, 'Quick · 3 loops']]},
    {key: 'level', label: 'CPUs', options: [['normal', 'Normal'], ['hard', 'Ruthless'], ['easy', 'Gentle']]},
  ];
  for (const setting of settings) setting.at = 0;
  const chosen = key => { const s = settings.find(x => x.key === key); return s.options[s.at][0]; };

  let game = null, mode = 'menu', paused = false, keyboardJoined = false, row = 0, banner = 0, freeze = 0;
  let last = performance.now(), owed = 0, rematchAt = 0, finishAt = 0, lastArena = '', medals = [], series = new Map(), matches = 0, cup = null;
  let actors = [], ghostActors = [], popups = [];
  const keys = new Set();
  const held = new Map();      // previous button state per controller
  const seats = new Map();     // controller index -> {id, name, color, hat, wins}

  let art;
  try {
    art = window.paradoxArt($('#stage'), sim);
  } catch (error) {
    console.error(error);
    $('#pitch').textContent = 'This game needs WebGL (3D graphics), which this browser could not start.';
    $('#start').hidden = $('#options').hidden = true;
    return;
  }
  art.setArena('clock');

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
        buttons: {0: key('Space'), 1: key('KeyB'), 2: key('KeyX'), 3: key('KeyC'), 9: {pressed: keys.has('KeyP') || keys.has('Escape')}}});
    }
    return pads;
  }

  const isPhone = index => typeof index === 'number' && window.couchJoinstick?.label(index) !== undefined;

  function seatFor(pad) {
    let seat = seats.get(pad.index);
    if (!seat) {
      const used = new Set([...seats.values()].map(s => s.color));
      seat = {id: 'p' + seats.size, hat: seats.size, wins: 0, color: palette.find(c => !used.has(c)) ?? palette[seats.size % 8]};
      seats.set(pad.index, seat);
      if (mode === 'play') {
        sim.addPlayer(game, {id: seat.id, phone: isPhone(pad.index)});
        addActor(game.players.at(-1), seat);
      }
    }
    const phone = typeof pad.index === 'number' ? window.couchJoinstick?.label(pad.index) : undefined;
    seat.name = phone ?? (pad.index === 'keyboard' ? 'KEYS' : 'PAD ' + (Number(pad.index) + 1));
    return seat;
  }

  const buzz = (id, ms) => {
    for (const [index, seat] of seats) if (seat.id === id && typeof index === 'number') window.couchJoinstick?.haptic(index, ms);
  };

  // ---------- menus ----------
  function change(setting, direction) {
    setting.at = (setting.at + direction + setting.options.length) % setting.options.length;
    sounds.play('move');
    if (setting.key === 'arena' && chosen('arena') !== 'random') art.setArena(chosen('arena'));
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
    const arena = sim.ARENAS[chosen('arena')];
    const rules = chosen('mode') === 'cup' ? 'Three rounds: Gem Rush, Crown Keeper, Time Bomb. Best total wins.' : sim.MODES[chosen('mode')].text;
    $('#blurb').textContent = rules + ' ' + (arena ? arena.blurb : 'A different arena every match.');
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
    sounds.music(paused ? 'off' : 'play', game.loop);
  }

  function clearActors() {
    for (const a of [...actors, ...ghostActors]) { art.remove(a.parts); a.tag?.remove(); }
    for (const p of popups) p.node.remove();
    actors = [];
    ghostActors = [];
    popups = [];
  }

  function toMenu() {
    mode = 'menu';
    rematchAt = 0;
    paused = false;
    game = null;
    cup = null;
    $('#again').firstChild.textContent = 'Rematch ';
    clearActors();
    art.drawLoot(null);
    art.drawMode(null);
    art.podium.visible = false;
    for (const id of ['#hud', '#paused', '#results', '#card']) $(id).hidden = true;
    $('#menu').hidden = false;
    document.body.classList.remove('rewinding');
    say('');
    sounds.music('menu');
  }

  function addActor(player, seat) {
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.style.color = seat.color;
    $('#labels').append(tag);
    // In team play everyone wears the team colour; hats tell teammates apart.
    const color = player.team === null ? seat.color : sim.TEAMS[player.team].color;
    tag.style.color = color;
    actors.push({parts: art.figure(color, false, seat.hat), player, seat, tag, color});
  }

  // ---------- match ----------
  function start() {
    if (mode === 'play' || performance.now() < rematchAt) return;
    sounds.resume();
    const humans = controllers().map(seatFor);
    const phones = new Set([...seats].filter(([index]) => isPhone(index)).map(([, s]) => s.id));
    const entries = humans.map(s => ({id: s.id, phone: phones.has(s.id)}));
    let kind = chosen('mode');
    if (kind === 'cup') {
      if (!cup || cup.round >= cupRounds.length) cup = {round: 0, points: new Map()};
      kind = cupRounds[cup.round];
    } else cup = null;
    // Teams need an even crowd of four or more; everything else needs three.
    const crowd = kind === 'teams' ? Math.max(4, entries.length + entries.length % 2) : 3;
    const bots = [...cpuNames, 'CHIME'].slice(0, Math.max(0, crowd - entries.length)).map((name, i) => ({
      id: 'cpu' + i, name, hat: 7 - i, wins: series.get(name) ?? 0, color: palette.filter(c => !humans.some(s => s.color === c))[i],
    }));
    let arena = chosen('arena');
    if (arena === 'random') {
      const pool = Object.keys(sim.ARENAS).filter(id => id !== lastArena);
      arena = pool[Math.floor(Math.random() * pool.length)];
    }
    lastArena = arena;
    clearActors();
    art.setArena(arena);
    art.podium.visible = false;
    game = sim.create([...entries, ...bots.map(b => ({id: b.id, cpu: true}))], {arena, mode: kind, loops: chosen('loops'), level: chosen('level')});
    game.players.forEach(p => addActor(p, p.cpu ? bots.find(b => b.id === p.id) : humans.find(s => s.id === p.id)));
    mode = 'play';
    paused = false;
    owed = freeze = 0;
    for (const id of ['#menu', '#results', '#paused']) $(id).hidden = true;
    $('#hud').hidden = false;
    $('#loops').replaceChildren(...Array.from({length: game.loops}, () => gameElement('i')));
    say('');
    card(game.rules.name, `${game.rules.text} ${game.arena.blurb}`, cup ? `Cup round ${cup.round + 1} of ${cupRounds.length} · ${game.arena.name}` : game.arena.name);
    sounds.music('play', 0);
  }

  function say(text, seconds = 1.8) {
    const node = $('#banner');
    node.textContent = text;
    // Sentences sit low and small so they never hide the action; shouts stay big in the middle.
    node.classList.toggle('long', text.length > 12);
    node.classList.remove('pop');
    void node.offsetWidth;   // restart the animation
    if (text) node.classList.add('pop');
    banner = seconds;
  }
  function card(title, text, kicker = '') {
    $('#card').hidden = false;
    $('#kicker').textContent = kicker;
    $('#card-title').textContent = title;
    $('#card-text').textContent = text;
  }

  const actorOf = player => actors.find(a => a.player === player);
  const nameOf = body => actorOf(body.owner ?? body).seat.name;

  function popup(x, z, text, color, small = false) {
    const node = gameElement('span', {text, className: small ? 'popup echo' : 'popup'});
    node.style.color = color;
    $('#labels').append(node);
    popups.push({node, x, z, born: performance.now()});
  }

  function handle(events) {
    for (const e of events) {
      const who = e.who, color = who?.owner ? actorOf(who.owner)?.color : who && actorOf(who)?.color;
      switch (e.type) {
        case 'count': say(String(e.n), .8); sounds.play('count'); break;
        case 'go': $('#card').hidden = true; say('GO!', .7); sounds.play('go'); break;
        case 'gem':
          art.burst(who.x, .8, who.z, e.gold ? '#ffd166' : '#4de8ff', e.ghost ? 4 : e.gold ? 40 : 12);
          if (e.ghost) sounds.play('ghostGem');
          else { sounds.play(e.gold ? 'gold' : 'gem'); buzz(who.id, e.gold ? [30, 30, 30] : 20); }
          break;
        case 'bank': {
          const owner = actorOf(e.owner);
          art.burst(0, .5, 0, owner.color, e.ghost ? 14 : 40, 6);
          popup(who.x, who.z, `+${e.points}`, owner.color, e.ghost);
          if (e.ghost) sounds.play('ghostBank');
          else { sounds.play('bank'); buzz(e.owner.id, [30, 40, 60]); }
          break;
        }
        case 'dash': art.burst(who.x, .4, who.z, color, 10, 2, 2); sounds.play('dash'); break;
        case 'hit':
          art.burst(who.x, 1, who.z, '#ffffff', 28, 7);
          art.shake(.35); freeze = .07;
          sounds.play('hit'); buzz(who.id, 140);
          if (e.by === who) popup(who.x, who.z, 'PARADOX!', '#ff90bd');
          else if (e.ghost) popup(who.x, who.z, `past ${nameOf(e.by)}!`, actorOf(e.by).color);
          break;
        case 'swat': art.burst(who.x, 1, who.z, '#4de8ff', 30, 7); art.shake(.4); sounds.play('hit'); buzz(who.id, 160); popup(who.x, who.z, 'SWAT!', '#4de8ff'); break;
        case 'zap': art.burst(who.x, 1, who.z, color, 20, 5); art.shake(.15); sounds.play('zap'); break;
        case 'pop': art.burst(who.x, 1, who.z, '#8ff0ff', 36, 6); sounds.play('pop'); popup(who.x, who.z, 'BLOCKED', '#8ff0ff'); break;
        case 'fall': art.burst(who.x * .96, 0, who.z * .96, color, 30, 4); sounds.play('fall'); buzz(who.id, 200); break;
        case 'blink':
          art.burst(e.from.x, .8, e.from.z, color, 24, 3, -2); art.burst(who.x, .8, who.z, color, 40, 5);
          say(`${nameOf(who)} blinked into the past!`, 1.2); sounds.play('blink'); buzz(who.id, [20, 30, 20]);
          break;
        case 'emp': art.shockwave(who.x, who.z, '#8ff0ff'); art.shake(.25); say(`${nameOf(who)} froze the other ghosts!`, 1.6); sounds.play('emp'); break;
        case 'secret':
          art.burst(who.x, .5, who.z, '#ffd166', 70, 8);
          popup(who.x, who.z, `+${e.points} SECRET`, '#ffd166');
          sounds.play('secret'); buzz(who.id, [40, 40, 120]);
          break;
        case 'powerup':
          art.burst(who.x, .8, who.z, '#b4ee78', 24, 4);
          sounds.play('powerup');
          if (e.ghost) popup(who.x, who.z, `past self took ${sim.POWERUPS[e.kind].name}`, color);
          else { popup(who.x, who.z, sim.POWERUPS[e.kind].name.toUpperCase(), color); buzz(who.id, [20, 20, 40]); }
          break;
        case 'crown': art.burst(who.x, 2.4, who.z, '#ffd166', 30, 5); sounds.play('powerup'); if (!who.owner) { buzz(who.id, [30, 30, 60]); say(`${nameOf(who)} has the crown!`, 1.2); } break;
        case 'drop': art.burst(who.x, 2, who.z, '#ffd166', 20, 4); sounds.play('pop'); break;
        case 'bomb': sounds.play('count'); buzz(who.id, [80, 60, 80]); say(`${nameOf(who)} has the bomb!`, 1.4); break;
        case 'pass': art.burst(who.x, 2, who.z, '#ff4d5e', 16, 4); sounds.play('zap'); if (!who.owner) buzz(who.id, [60, 40, 60]); break;
        case 'boom': {
          art.burst(who.x, 1, who.z, '#ffab4a', 160, 12); art.burst(who.x, 1.4, who.z, '#ff4d5e', 90, 7); art.shockwave(who.x, who.z, '#ffd166');
          art.shake(.8); freeze = .12; sounds.play('boom'); buzz(e.victim.id, 200);
          say(who.owner ? `${nameOf(e.victim)}'s ghost went boom!` : `${nameOf(e.victim)} went BOOM!`, 1.8);
          for (const a of actors) if (a.player !== e.victim) popup(a.player.x, a.player.z, `+${3 * sim.value(game)}`, a.color);
          break;
        }
        case 'warp': art.burst(e.from.x, .5, e.from.z, '#b78cff', 20, 3, -3); art.burst(who.x, .5, who.z, '#b78cff', 20, 3, -3); sounds.play('blink'); break;
        case 'rewind':
          document.body.classList.add('rewinding');
          say('⏪ REWIND', 2.4); sounds.music('off'); sounds.play('rewind');
          break;
        case 'loop': {
          document.body.classList.remove('rewinding');
          const twist = sim.ANOMALIES[e.anomaly];
          const final = game.loop === game.loops - 1;
          card(final ? 'DOUBLE POINTS' : twist ? twist.name : `Loop ${game.loop + 1}`,
            final ? 'Last loop. Everything banked is worth twice.' : twist ? twist.text : 'Your past is doing that again.',
            `Loop ${game.loop + 1} of ${game.loops}`);
          say('');
          sounds.music('play', game.loop);
          break;
        }
        case 'over': say("TIME'S UP", 2); sounds.music('off'); finishAt = performance.now() + 1500; break;
      }
    }
  }

  // ---------- results ----------
  function finish() {
    mode = 'results';
    rematchAt = performance.now() + 4000;   // a mashed Dash must not skip the scores
    matches++;
    const teams = game.rules.teams ? sim.TEAMS.map((t, i) => ({...t, score: sim.teamScore(game, i)})) : null;
    const best = teams && (teams[0].score === teams[1].score ? null : teams[0].score > teams[1].score ? 0 : 1);
    // The winning team ranks first, so they take the podium.
    const ranked = [...actors].sort((a, b) => (teams && best !== null ? (b.player.team === best) - (a.player.team === best) : 0) || b.player.score - a.player.score);
    const winners = teams ? ranked.filter(a => a.player.team === best) : ranked.filter(a => a.player.score === ranked[0].player.score);
    for (const a of actors) a.won = winners.includes(a);
    medals = sim.awards(game);
    for (const w of winners) {
      w.seat.wins++;
      if (w.player.cpu) series.set(w.seat.name, w.seat.wins);
    }
    const tie = teams ? best === null : winners.length > 1;
    let headline = tie ? "IT'S A TIE!" : teams ? `${teams[best].name} WINS ${teams[best].score}–${teams[1 - best].score}` : `${ranked[0].seat.name} WINS!`;
    let color = tie ? '#fff' : ranked[0].color;
    let standings = matches > 1 ? 'Crowns: ' + actors.filter(a => a.seat.wins).map(a => `${a.seat.name} ${a.seat.wins}`).join(' · ') : '';
    if (cup) {
      for (const [i, a] of ranked.entries()) {
        // Equal scores earn equal cup points.
        const place = ranked.findIndex(o => o.player.score === a.player.score);
        cup.points.set(a.seat.name, (cup.points.get(a.seat.name) ?? 0) + cupPoints[Math.min(i, place)]);
      }
      const table = [...cup.points].sort((a, b) => b[1] - a[1]);
      standings = 'Cup: ' + table.map(([name, points]) => `${name} ${points}`).join(' · ');
      cup.round++;
      if (cup.round === cupRounds.length) {
        const champs = table.filter(([, points]) => points === table[0][1]).map(([name]) => name);
        headline = champs.length > 1 ? 'THE CUP IS SHARED!' : `${champs[0]} TAKES THE CUP!`;
        color = '#ffd166';
      }
    }
    $('#again').firstChild.textContent = !cup ? 'Rematch ' : cup.round < cupRounds.length ? `Next: ${sim.MODES[cupRounds[cup.round]].name} ` : 'New cup ';
    $('#winner').textContent = headline;
    $('#winner').style.color = color;
    $('#ranking').replaceChildren(...ranked.map((a, i) => {
      const li = gameElement('li');
      li.style.setProperty('--c', a.color);
      li.append(gameElement('b', {text: `${i + 1}. ${a.seat.name}`}), gameElement('span', {text: game.mode === 'bomb' ? `blown up ${a.player.stats.blasts}×` : `${a.player.stats.ghostPoints} from ghosts`}),
        gameElement('b', {text: String(a.player.score)}));
      return li;
    }));
    $('#medals').replaceChildren(...medals.map(m => {
      const li = gameElement('li');
      li.style.setProperty('--c', actorOf(m.player).color);
      li.append(gameElement('b', {text: m.title}), gameElement('span', {text: `${nameOf(m.player)} · ${m.text} (${m.count})`}));
      return li;
    }));
    $('#series').textContent = standings;
    $('#lobby').hidden = !window.couchJoinstick;
    $('#results').hidden = false;
    $('#hud').hidden = true;
    for (const p of popups) p.node.remove();
    popups = [];
    for (const g of ghostActors) g.parts.group.visible = false;
    art.drawLoot(null);
    art.drawMode(null);
    art.podium.visible = true;
    say('');
    document.body.classList.remove('rewinding');
    sounds.play('win');
    sounds.music('menu');
    ranked.forEach((a, i) => {
      a.spot = art.spots[i] ?? [(i - 3) * 1.25 - (ranked.length - 4) * .625, 0, 2.8];   // everyone else lines up in front
      a.tag.textContent = a.seat.name;
    });
  }

  // ---------- drawing ----------
  function draw(now, dt) {
    if (!game) return;
    const results = mode === 'results';
    const leader = Math.max(...actors.map(a => a.seat.wins));
    for (const [i, a] of actors.entries()) {
      const p = a.player;
      a.parts.crown.visible = leader > 0 && a.seat.wins === leader;
      let at = p;
      if (results) {
        const [x, y, z] = a.spot;
        const cheer = a.won;
        at = {x, y: y + (cheer && !still ? Math.abs(Math.sin(now / 220)) * .5 : 0), z, dir: cheer && !still ? Math.sin(now / 500) * .5 : 0, dash: 0};
        if (cheer && Math.random() < dt * 9) art.burst(x + Math.random() * 6 - 3, 6, Math.random() * 3 - 1, palette[Math.floor(Math.random() * 8)], 6, 2, 3);
      }
      const moving = !results && game.phase === 'play' && Math.hypot(p.vx, p.vz) > 1.5;
      art.pose(a.parts, at, now, {carry: results ? 0 : p.carry, power: results ? null : p.power, moving});
      a.parts.group.visible = results || game.phase !== 'rewind';
      // A blinking ring marks the moment of spawn protection.
      a.parts.halo.visible = !results && !(game.phase === 'play' && p.safe > 30 && Math.floor(now / 90) % 2);
      if (!results && p.power === 'rush' && moving && Math.random() < dt * 30) art.burst(p.x, .3, p.z, '#b4ee78', 2, 1, 1);
      const holding = !results && (game.crown?.holder === p ? 1.2 : game.bomb?.holder === p ? 1.5 : 0);   // clear of the prize overhead
      const screen = art.project(at.x, at.y + 2.2 + (results ? 0 : p.carry * .32) + holding, at.z);
      if (!results) a.tag.textContent = a.seat.name;
      a.tag.hidden = !results && (game.phase === 'rewind' || p.y < 0);
      a.tag.style.transform = `translate(${screen.x}px, ${screen.y}px) translate(-50%, -100%)`;
    }
    if (results) return;
    while (ghostActors.length < game.ghosts.length) {
      const ghost = game.ghosts[ghostActors.length];
      ghostActors.push({parts: art.figure(actorOf(ghost.owner).color, true, 0), ghost});
    }
    const rewinding = game.phase === 'rewind';
    const back = rewinding ? Math.floor((1 - game.tick / sim.REWIND_TICKS) * (sim.LOOP_TICKS - 1)) : 0;
    for (const {ghost, parts} of ghostActors) {
      const frame = rewinding ? ghost.frames[back] : null;
      const body = frame ? {x: frame[0], z: frame[1], y: frame[2], dir: frame[3], dash: frame[4]} : ghost;
      art.pose(parts, body, now, {carry: rewinding ? 0 : ghost.carry});
      parts.group.visible = rewinding ? Boolean(frame) : game.phase === 'play' && ghost.live;
      // Older recordings fade, a frozen ghost flickers, a dashing one flashes.
      parts.skin.opacity = body.dash ? .75 : ghost.stun ? .08 + .06 * Math.sin(now / 40) : Math.max(.16, .38 - .06 * (game.loop - 1 - ghost.loop));
    }
    art.drawLoot(rewinding ? null : game, now);
    art.drawMode(rewinding ? null : game, now);
    popups = popups.filter(p => {
      const age = (now - p.born) / 1000;
      if (age > 1.1) { p.node.remove(); return false; }
      const screen = art.project(p.x, 2 + age * 2, p.z);
      p.node.style.transform = `translate(${screen.x}px, ${screen.y}px) translate(-50%, -50%) scale(${1 + Math.max(0, .2 - age) * 2})`;
      p.node.style.opacity = Math.min(1, (1.1 - age) * 3);
      return true;
    });
  }

  function hud() {
    const seconds = game.phase === 'rewind' ? '⏪' : Math.ceil((sim.LOOP_TICKS - (game.phase === 'ready' ? 0 : game.tick)) / 60);
    updateGameText($('#seconds'), seconds);
    $('#seconds').classList.toggle('late', game.phase === 'play' && seconds <= 3);
    [...$('#loops').children].forEach((pip, i) => { pip.className = i < game.loop ? 'done' : i === game.loop ? 'now' : ''; });
    const list = $('#scores');
    while (list.children.length < actors.length) list.append(gameElement('li'));
    while (list.children.length > actors.length) list.lastChild.remove();
    $('#teams').hidden = !game.rules.teams;
    if (game.rules.teams) sim.TEAMS.forEach((team, i) => updateGameText($('#teams').children[i], `${team.name} ${sim.teamScore(game, i)}`));
    actors.forEach((a, i) => {
      list.children[i].style.setProperty('--c', a.color);
      const power = a.player.power ? ' · ' + sim.POWERUPS[a.player.power].name : '';
      updateGameText(list.children[i], `${a.seat.name} ${a.player.score}${power}`);
    });
  }

  // ---------- phones ----------
  // Each phone is that player's private "time lens". It gets its own picture eight times a second.
  let lenses = {}, lensAt = 0;
  const at = (x, z) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10];
  function lens(seat, host) {
    if (mode === 'menu') {
      return {phase: 'join', color: seat.color, host, row, rows: settings.map(s => [s.label, s.options[s.at][1]])};
    }
    const actor = actors.find(a => a.seat === seat), me = actor?.player;
    if (!me) return {phase: 'join', color: seat.color};
    const base = {
      color: actor.color, kind: game.mode, team: me.team === null ? null : sim.TEAMS[me.team].name, loop: game.loop + 1, loops: game.loops, score: me.score,
      rank: 1 + game.players.filter(p => p.score > me.score).length, of: game.players.length,
    };
    if (mode === 'results') return {...base, phase: 'over', medal: medals.find(m => m.player === me)?.title};
    const mine = game.ghosts.filter(g => g.owner === me && g.live);
    return {
      ...base, phase: game.phase, secs: Math.ceil((sim.LOOP_TICKS - game.tick) / 60),
      carry: me.carry, cap: sim.CARRY, me: at(me.x, me.z), secret: me.secret && at(me.secret.x, me.secret.z),
      power: me.power && `${sim.POWERUPS[me.power].name}: ${sim.POWERUPS[me.power].text}`,
      twist: sim.ANOMALIES[game.anomalies[game.loop]]?.name,
      crown: game.crown && at(game.crown.x, game.crown.z), mine: game.crown?.holder === me,
      bomb: game.bomb?.holder ? at(game.bomb.holder.x, game.bomb.holder.z) : null,
      // The fuse is only ever sent to whoever is holding it.
      fuse: game.bomb?.holder === me ? Math.ceil(game.bomb.fuse / 60) : null,
      portals: (game.arena.portals ?? []).flat().map(c => at(c.x, c.z)),
      dash: !me.cooldown, blink: Boolean(me.blinks && sim.newestGhost(game, me)?.live), emp: me.emps > 0,
      rivals: game.players.filter(p => p !== me && p.y >= 0).map(p => at(p.x, p.z)),
      pillars: game.arena.pillars.map(c => [...at(c.x, c.z), c.r]),
      arm: game.arena.arm && game.phase === 'play' ? Math.round(sim.armAngle(game.tick) * 100) / 100 : null,
      // Where your own ghosts are, and where they are about to go: only you can see this.
      ghosts: game.phase === 'play' ? mine.map(g => [0, 30, 60, 90, 120].map(ahead => g.frames[Math.min(game.tick + ahead, g.frames.length - 1)])
        .map(frame => at(frame[0], frame[1]))) : [],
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
  function lobbyRoster(list) {
    const signature = JSON.stringify(list);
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
          if (pressed('up') || pressed('down')) { row = (row + (is.down ? 1 : settings.length - 1)) % settings.length; sounds.play('move'); renderOptions(); }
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

    if (mode === 'menu') lobbyRoster(pads.map(seatFor));
    if (mode === 'play') {
      const inputs = {};
      for (const pad of pads) {
        const seat = seatFor(pad);
        inputs[seat.id] = {x: pad.axes[0] || 0, y: pad.axes[1] || 0, dash: Boolean(pad.buttons[0]?.pressed),
          blink: Boolean(pad.buttons[2]?.pressed), emp: Boolean(pad.buttons[3]?.pressed)};
      }
      // Fixed steps keep every recording the same speed on any screen.
      freeze = Math.max(0, freeze - dt);
      owed = paused || freeze ? 0 : owed + dt;
      while (owed >= sim.TICK) {
        owed -= sim.TICK;
        // Disconnected players hand over to the CPU until they return.
        for (const p of game.players) if (p.cpu || !inputs[p.id]) inputs[p.id] = sim.think(game, p);
        handle(sim.step(game, inputs));
      }
      hud();
      if (game.phase === 'over' && now > finishAt) finish();
    }

    publish(now, pads);
    if (banner > 0 && !paused && (banner -= dt) <= 0) $('#banner').textContent = '';
    draw(now, dt);
    const view = mode === 'menu' ? 'title' : mode === 'results' ? 'podium' : game.phase === 'rewind' ? 'rewind' : 'play';
    art.render(paused ? 0 : dt, now, view, game);
    requestAnimationFrame(frame);
  }
  sounds.music('menu');
  requestAnimationFrame(frame);
})();
