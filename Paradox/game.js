'use strict';

// Drawing, input, menus and sound. The rules live in sim.js.
(() => {
  const sim = window.paradox;
  const $ = selector => document.querySelector(selector);
  const palette = ['#65e7cb', '#ff90bd', '#ffda74', '#7abaff', '#b4ee78', '#ffab73', '#be99ff', '#f5f0e3'];
  const cpuNames = ['TICK', 'TOCK', 'ECHO'];
  const keys = new Set();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let game = null, mode = 'join', paused = false, keyboardJoined = false, shake = 0, banner = 0, last = performance.now(), owed = 0;
  let audio, sound = true, rematchAt = 0;
  const held = new Map();      // previous button state per controller, for menu presses
  const seats = new Map();     // controller index -> {id, name, color}

  addEventListener('keydown', event => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code) && event.target.tagName !== 'BUTTON') event.preventDefault();
    keys.add(event.code);
    if (event.code === 'KeyP' && mode === 'play') pause();
    if (mode === 'join' && !event.repeat) keyboardJoined = true;
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());

  function pause() { paused = !paused; say(paused ? 'Paused' : '', paused ? Infinity : 0); }
  function say(text, seconds = 2.2) { $('#banner').textContent = text; banner = seconds; }

  function tone(frequency, duration, type = 'triangle', end = frequency) {
    if (sound) playGameTone(audio, frequency, duration, type, .08, 0, end);
  }
  $('#sound').addEventListener('click', () => {
    sound = !sound;
    $('#sound').textContent = sound ? 'Sound on' : 'Sound off';
    $('#sound').setAttribute('aria-pressed', sound);
  });

  function controllers() {
    const pads = gameControllerInputs();
    if (keyboardJoined) {
      const has = code => Number(keys.has(code));
      pads.push({index: 'keyboard', axes: [has('ArrowRight') - has('ArrowLeft'), has('ArrowDown') - has('ArrowUp')],
        buttons: {0: {pressed: keys.has('Space')}, 2: {pressed: keys.has('KeyX')}, 3: {pressed: keys.has('KeyC')}, 9: {pressed: false}}});
    }
    return pads;
  }

  function seatFor(pad) {
    let seat = seats.get(pad.index);
    if (!seat) {
      const used = new Set([...seats.values()].map(s => s.color));
      seat = {id: 'p' + seats.size, color: palette.find(c => !used.has(c)) ?? palette[seats.size % 8]};
      seats.set(pad.index, seat);
      if (game) { sim.addPlayer(game, {id: seat.id, phone: isPhone(pad.index)}); addActor(game.players.at(-1), seat); }
    }
    const phone = typeof pad.index === 'number' ? window.couchJoinstick?.label(pad.index) : undefined;
    seat.name = phone ?? (pad.index === 'keyboard' ? 'KEYS' : 'PAD ' + (Number(pad.index) + 1));
    return seat;
  }

  const isPhone = index => typeof index === 'number' && window.couchJoinstick?.label(index) !== undefined;

  // ---------- phones ----------
  // Each phone is that player's private "time lens". It gets its own picture eight times a second.
  let lenses = {}, lensAt = 0;
  const at = (x, z) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10];
  function lens(seat) {
    const phase = mode === 'play' ? game.phase : mode === 'results' ? 'over' : 'join';
    const me = game && actors.find(a => a.seat === seat)?.player;
    if (!me) return {phase: 'join', color: seat.color};
    const mine = game.ghosts.filter(g => g.owner === me && g.live);
    return {
      phase, color: seat.color, loop: game.loop + 1, loops: sim.LOOPS,
      secs: Math.ceil((sim.LOOP_TICKS - game.tick) / 60), score: me.score,
      rank: 1 + game.players.filter(p => p.score > me.score).length, of: game.players.length,
      carry: me.carry, cap: sim.CARRY, me: at(me.x, me.z), secret: me.secret && at(me.secret.x, me.secret.z),
      dash: !me.cooldown, blink: Boolean(me.blinks && sim.newestGhost(game, me)?.live), emp: me.emps > 0,
      rivals: game.players.filter(p => p !== me && p.y >= 0).map(p => at(p.x, p.z)),
      // Where your own ghosts are, and where they are about to go: only you can see this.
      ghosts: mine.map(g => [0, 30, 60, 90, 120].map(ahead => g.frames[Math.min(game.tick + ahead, g.frames.length - 1)])
        .map(frame => at(frame[0], frame[1]))),
    };
  }
  function publish(now) {
    if (now < lensAt) return;
    lensAt = now + 125;
    lenses = {};
    for (const [index, seat] of seats) if (typeof index === 'number') lenses[index] = lens(seat);
  }
  window.couchJoinstick?.describe(() => lenses);

  const buzz = (id, ms) => {
    for (const [index, seat] of seats) if (seat.id === id && typeof index === 'number') window.couchJoinstick?.haptic(index, ms);
  };

  // ---------- 3D ----------
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas: $('#stage'), antialias: true});
  } catch {
    $('#pitch').textContent = 'This game needs WebGL (3D graphics), which this browser could not start.';
    $('#start').hidden = true;
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0a1f');
  scene.fog = new THREE.Fog('#0b0a1f', 40, 90);
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 200);
  const sun = new THREE.DirectionalLight('#fff0dd', 2.2);
  sun.position.set(8, 18, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, {left: -15, right: 15, top: 15, bottom: -15});
  scene.add(sun, new THREE.HemisphereLight('#a9b8ff', '#2a1650', 1.4));

  const mesh = (geometry, material, parent = scene, y = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.y = y;
    parent.add(m);
    return m;
  };
  const solid = (color, extra) => new THREE.MeshStandardMaterial({color, roughness: .55, ...extra});
  const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: THREE.DoubleSide});
  const flat = (geometry, material, y, parent) => { const m = mesh(geometry, material, parent, y); m.rotation.x = -Math.PI / 2; return m; };

  const island = mesh(new THREE.CylinderGeometry(sim.R, sim.R - .5, .8, 72), solid('#2b2663'), scene, -.4);
  island.receiveShadow = true;
  mesh(new THREE.ConeGeometry(sim.R - .5, 7, 72), solid('#1b1745', {flatShading: true}), scene, -4.3).rotation.x = Math.PI;
  flat(new THREE.RingGeometry(sim.R - .28, sim.R, 96), glow('#ff5fa2'), .01);
  for (let n = 0; n < 12; n++) {   // clock-face ticks
    const a = n / 12 * Math.PI * 2, tick = flat(new THREE.CircleGeometry(n % 3 ? .12 : .26, 16), glow('#6f66c9'), .012);
    tick.position.x = Math.cos(a) * 10.6;
    tick.position.z = Math.sin(a) * 10.6;
  }
  flat(new THREE.CircleGeometry(sim.VAULT, 48), glow('#ffd166', .28), .015);
  const vaultRing = flat(new THREE.RingGeometry(sim.VAULT - .15, sim.VAULT, 64), glow('#ffd166'), .02);
  const hand = new THREE.Group();   // sweeps once per loop
  scene.add(hand);
  flat(new THREE.CircleGeometry(.16, 12), glow('#4de8ff'), .03, hand);
  for (let d = sim.VAULT + .4; d < sim.R - 1.4; d += .55) {
    const dot = flat(new THREE.CircleGeometry(.09, 8), glow('#4de8ff', .55), .025, hand);
    dot.position.z = -d;
  }

  const stars = new THREE.BufferGeometry();
  stars.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({length: 1500}, (_, i) =>
    (Math.random() - .5) * (i % 3 === 1 ? 60 : 130) - (i % 3 === 1 ? 34 : 0)), 3));
  const starfield = new THREE.Points(stars, new THREE.PointsMaterial({color: '#c8c4ff', size: .22}));
  scene.add(starfield);

  const gemShape = new THREE.OctahedronGeometry(.38);
  const gemSkin = solid('#4de8ff', {emissive: '#1a8fb0', metalness: .3, roughness: .2});
  const goldSkin = solid('#ffd166', {emissive: '#a06b00', metalness: .3, roughness: .2});
  const gemPool = [];
  const bodyShape = new THREE.CapsuleGeometry(.42, .55, 6, 16);
  const eyeShape = new THREE.SphereGeometry(.09, 8, 8);
  let actors = [], ghostActors = [];

  function figure(color, ghost) {
    const group = new THREE.Group();
    const skin = ghost ? new THREE.MeshBasicMaterial({color, transparent: true, opacity: .3, depthWrite: false})
      : solid(color, {emissive: color, emissiveIntensity: .18});
    const body = mesh(bodyShape, skin, group, .72);
    body.castShadow = !ghost;
    if (!ghost) {
      for (const x of [-.15, .15]) {
        const eye = mesh(eyeShape, glow('#17143a'), group, .95);
        eye.position.set(x, .95, .39);
      }
      flat(new THREE.RingGeometry(.62, .78, 32), glow(color), .035, group);
    }
    const stack = Array.from({length: sim.CARRY}, (_, i) => {
      const gem = mesh(gemShape, gemSkin, group, 1.65 + i * .34);
      gem.scale.setScalar(.55);
      return gem;
    });
    scene.add(group);
    return {group, skin, stack};
  }

  function addActor(player, seat) {
    const tag = document.createElement('span');
    tag.style.color = seat.color;
    $('#labels').append(tag);
    actors.push({...figure(seat.color, false), player, seat, tag});
  }

  function place(actor, body, carry) {
    actor.group.position.set(body.x, body.y, body.z);
    actor.group.rotation.y = body.dir;
    actor.group.scale.set(body.dash ? .8 : 1, body.dash ? .8 : 1, body.dash ? 1.5 : 1);
    actor.stack.forEach((gem, i) => { gem.visible = i < carry; });
  }

  function clearActors() {
    for (const a of [...actors, ...ghostActors]) { scene.remove(a.group); a.tag?.remove(); }
    actors = [];
    ghostActors = [];
  }

  function draw(time) {
    while (ghostActors.length < game.ghosts.length) {
      const ghost = game.ghosts[ghostActors.length];
      ghostActors.push({...figure(actors.find(a => a.player === ghost.owner).seat.color, true), ghost});
    }
    const rewinding = game.phase === 'rewind';
    const back = rewinding ? Math.floor((1 - game.tick / sim.REWIND_TICKS) * (sim.LOOP_TICKS - 1)) : 0;
    for (const {ghost, group, skin, stack} of ghostActors) {
      const frame = rewinding ? ghost.frames[back] : null;
      const body = frame ? {x: frame[0], z: frame[1], y: frame[2], dir: frame[3], dash: frame[4]} : ghost;
      group.visible = rewinding ? Boolean(frame) : ghost.live;
      place({group, stack}, body, rewinding ? 0 : ghost.carry);
      // Older recordings fade, a zapped ghost flickers grey-faint, a dashing one flashes.
      skin.opacity = body.dash ? .75 : ghost.stun ? .08 + .06 * Math.sin(time / 40) : .36 - .07 * (game.loop - 1 - ghost.loop);
    }
    for (const actor of actors) {
      const p = actor.player;
      place(actor, p, p.carry);
      actor.group.visible = !rewinding && !(p.safe && Math.floor(time / 90) % 2);
      const at = new THREE.Vector3(p.x, p.y + 2 + p.carry * .34, p.z).project(camera);
      actor.tag.textContent = actor.seat.name;
      actor.tag.hidden = rewinding || p.y < 0;
      actor.tag.style.transform = `translate(${(at.x + 1) / 2 * innerWidth}px, ${(1 - at.y) / 2 * innerHeight}px) translate(-50%, -100%)`;
    }
    const gems = rewinding ? [] : game.gems.filter(g => !g.taken && g.at <= game.tick);
    while (gemPool.length < gems.length) { const m = mesh(gemShape, gemSkin); m.castShadow = true; gemPool.push(m); }
    gemPool.forEach((m, i) => {
      const gem = gems[i];
      m.visible = Boolean(gem);
      if (!gem) return;
      m.position.set(gem.x, .6 + Math.sin(time / 280 + gem.x) * .12, gem.z);
      m.rotation.y = time / 600 + gem.z;
      m.material = sim.value(game) > 1 ? goldSkin : gemSkin;
    });
    hand.rotation.y = -(rewinding ? back : game.tick) / sim.LOOP_TICKS * Math.PI * 2;
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Fit the whole island, leaving room above for the clock and scores.
    camera.fov = Math.max(38, 2 * Math.atan(Math.tan(25 * Math.PI / 180) * 1.6 / camera.aspect) * 180 / Math.PI);
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  // ---------- flow ----------
  function start() {
    // The pause after results stops a mashed Dash from skipping the scores.
    if (mode === 'play' || performance.now() < rematchAt) return;
    audio ??= new AudioContext();
    audio.resume();
    const humans = controllers().map(seatFor);
    const phones = new Set([...seats].filter(([index]) => isPhone(index)).map(([, s]) => s.id));
    const entries = humans.map(s => ({id: s.id, phone: phones.has(s.id)}));
    const bots = cpuNames.slice(0, Math.max(0, 3 - entries.length)).map((name, i) =>
      ({id: 'cpu' + i, cpu: true, name, color: palette.filter(c => !humans.some(s => s.color === c))[i]}));
    clearActors();
    game = sim.create([...entries, ...bots]);
    game.players.forEach(p => addActor(p, p.cpu ? bots.find(b => b.id === p.id) : humans.find(s => s.id === p.id)));
    mode = 'play';
    paused = false;
    $('#menu').hidden = true;
    $('#hud').hidden = false;
    say('Grab gems. Bank them in the middle!', 3);
    tone(220, .5, 'sawtooth', 660);
  }
  $('#start').addEventListener('click', event => { event.currentTarget.blur(); start(); });

  function finish() {
    mode = 'results';
    rematchAt = performance.now() + 2000;
    const ranked = [...actors].sort((a, b) => b.player.score - a.player.score);
    const top = ranked[0].player.score;
    const winners = ranked.filter(a => a.player.score === top).map(a => a.seat.name);
    $('#menu-title').textContent = winners.length > 1 ? 'TIE!' : winners[0] + ' WINS';
    $('#pitch').textContent = 'Final scores across all four timelines';
    $('#results').replaceChildren(...ranked.map(a => {
      const li = gameElement('li', {text: `${a.seat.name} · ${a.player.score}`});
      li.style.setProperty('--c', a.seat.color);
      return li;
    }));
    $('#results').hidden = false;
    $('#roster').hidden = $('#invite').hidden = $('#hud').hidden = true;
    $('#labels').replaceChildren();
    $('#start').textContent = 'Play again';
    $('#how').textContent = 'A or Space: play again. B: back to the lobby.';
    $('#menu').hidden = false;
    say('');
    tone(523, .6, 'triangle', 1046);
  }

  let overAt = 0;
  function handle(events) {
    for (const e of events) {
      if (e.type === 'gem' && !e.ghost) { tone(880, .08, 'sine', 1320); buzz(e.who.id, 20); }
      if (e.type === 'bank') {
        if (!e.ghost) { tone(520, .22, 'triangle', 1040); buzz(e.owner.id, [30, 40, 60]); }
        else tone(330, .12, 'sine', 495);
        pop(e.owner, e.ghost ? `+${e.points} from past you` : `+${e.points}`);
      }
      if (e.type === 'dash') tone(240, .12, 'square', 90);
      if (e.type === 'hit') { tone(130, .25, 'sawtooth', 50); buzz(e.who.id, 140); shake = .35; }
      if (e.type === 'blink') { say(`${nameOf(e.who)} blinked into the past!`, 1.2); tone(300, .25, 'sine', 1500); buzz(e.who.id, [20, 30, 20]); }
      if (e.type === 'emp') { say(`${nameOf(e.who)} froze the other ghosts!`, 1.6); tone(1200, .5, 'square', 80); shake = .25; }
      if (e.type === 'secret') { pop(e.who, `+${e.points} SECRET`); say(`${nameOf(e.who)} dug up a secret gem!`, 1.4); tone(660, .35, 'triangle', 1980); buzz(e.who.id, [40, 40, 120]); }
      if (e.type === 'zap') { tone(700, .2, 'square', 200); shake = .15; }
      if (e.type === 'fall') { tone(400, .6, 'sine', 60); buzz(e.who.id, 200); }
      if (e.type === 'rewind') { say('⏪ REWIND', 2.4); tone(900, 2.3, 'sawtooth', 110); }
      if (e.type === 'loop') {
        say(game.loop === sim.LOOPS - 1 ? 'Last loop. Gems are worth DOUBLE!' : game.loop === 1 ? 'Your past is doing that again…' : `Loop ${game.loop + 1}`);
        tone(220, .4, 'sawtooth', 660);
      }
      if (e.type === 'over') { say("TIME'S UP", 2); overAt = performance.now() + 1600; }
    }
  }

  const nameOf = player => actors.find(a => a.player === player).seat.name;

  function pop(player, text) {
    const actor = actors.find(a => a.player === player);
    actor.pop = {text, until: performance.now() + 900};
  }

  function hud() {
    $('#seconds').textContent = game.phase === 'rewind' ? '⏪' : Math.ceil((sim.LOOP_TICKS - game.tick) / 60);
    updateGameText($('#loop'), `Loop ${game.loop + 1} of ${sim.LOOPS}`);
    const list = $('#scores');
    while (list.children.length < actors.length) list.append(gameElement('li'));
    while (list.children.length > actors.length) list.lastChild.remove();
    const now = performance.now();
    actors.forEach((a, i) => {
      list.children[i].style.setProperty('--c', a.seat.color);
      updateGameText(list.children[i], `${a.seat.name} ${a.player.score}${a.pop?.until > now ? '  ' + a.pop.text : ''}`);
    });
  }

  function lobbyRoster(pads) {
    const list = pads.map(seatFor);
    const signature = JSON.stringify(list);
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
    for (const pad of pads) {
      const was = held.get(pad.index) ?? {a: true, b: true, pause: true};
      const is = {a: Boolean(pad.buttons[0]?.pressed), b: Boolean(pad.buttons[1]?.pressed), pause: Boolean(pad.buttons[9]?.pressed)};
      held.set(pad.index, is);
      if (mode !== 'play' && is.a && !was.a && pad.index !== 'keyboard') start();
      if (mode === 'results' && is.b && !was.b) window.couchJoinstick?.backToLobby();
      if (mode === 'play' && is.pause && !was.pause) pause();
    }
    if (mode !== 'play' && keys.has('Space') && document.activeElement?.tagName !== 'BUTTON' && !held.get('space')) start();
    held.set('space', keys.has('Space'));

    if (mode === 'join') lobbyRoster(pads);
    if (mode === 'play') {
      const inputs = {};
      for (const pad of pads) {
        const seat = seatFor(pad);
        inputs[seat.id] = {x: pad.axes[0] || 0, y: pad.axes[1] || 0, dash: Boolean(pad.buttons[0]?.pressed),
          blink: Boolean(pad.buttons[2]?.pressed), emp: Boolean(pad.buttons[3]?.pressed)};
      }
      // Fixed steps keep every recording the same speed on any screen.
      owed = paused ? 0 : owed + dt;
      while (owed >= sim.TICK) {
        owed -= sim.TICK;
        // Disconnected players hand over to the CPU until they return.
        for (const p of game.players) if (p.cpu || !inputs[p.id]) inputs[p.id] = sim.think(game, p);
        handle(sim.step(game, inputs));
      }
      hud();
      if (game.phase === 'over' && now > overAt) finish();
    }

    publish(now);
    if (banner > 0 && !paused && (banner -= dt) <= 0) $('#banner').textContent = '';
    shake = Math.max(0, shake - dt);
    const wobble = still ? 0 : shake * .8;
    camera.position.set((Math.random() - .5) * wobble, 24 + (Math.random() - .5) * wobble, 21);
    camera.lookAt(0, 0, .6);
    camera.updateMatrixWorld();
    if (game) draw(now);
    vaultRing.scale.setScalar(1 + Math.sin(now / 300) * .02);
    starfield.rotation.y = still ? 0 : now / 90000;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
