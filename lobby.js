'use strict';

// The lobby: a 3D plaza with a pad for every game, for one player or sixty-four. Every phone,
// gamepad or keyboard player is a runner: run, dash into friends, honk, kick the ball about, and
// stand on a pad to vote. Everyone split across pads spins a wheel. Clicking a pad starts it.
// three.js is the trimmed build in Paradox/three.min.js: no planes, sprites or raycaster, so the
// labels and click targets are HTML buttons laid over the projected pads.
(() => {
  const ALL_IN = 3, MAJORITY = 7, SPLIT = 6, SPIN = 3.2, LAND = 3, MAX_CPU = 16;
  const HONKS = ['HONK!', 'Hey!', 'Over here!', 'Woo!', 'Let’s go!', 'Beep!', 'Yo!', 'Ha!'];
  const RANDOM = 'random';

  // "2–8 players" -> [2, 8]; "4 players" -> [4, 4].
  function range(text) {
    const numbers = String(text).match(/\d+/g)?.map(Number) ?? [1, 64];
    return [numbers[0], numbers[1] ?? numbers[0]];
  }
  // With nobody joined yet everything looks available.
  const fits = (game, people) => !people || (people >= game.min && people <= game.max);

  // What the votes mean right now. `choices` is one entry per person: a game key, 'random' or null.
  // Returns null (keep waiting) or {key, wait}; key 'split' means spin between the voted games.
  function decide(choices) {
    const people = choices.length;
    const counts = new Map();
    for (const key of choices) if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    let best = null;
    for (const [key, n] of counts) if (!best || n > best[1]) best = [key, n];
    if (!best) return null;
    if (best[1] * 2 > people) return {key: best[0], wait: best[1] === people ? ALL_IN : MAJORITY};
    const voted = [...counts.values()].reduce((a, b) => a + b, 0);
    return voted === people ? {key: 'split', wait: SPLIT} : null;
  }

  // Where `count` pads go round the edge of the plaza: along the top, down both sides, along the bottom.
  const HALF_W = 32, HALF_D = 22, GAP = .8;
  function ring(count) {
    const cols = Math.max(3, Math.min(12, Math.ceil(count * .35)));
    const rows = Math.max(0, Math.ceil((count - cols * 2) / 2));
    const w = HALF_W * 2 / cols - GAP, d = w * .68;
    const spots = [];
    const across = z => { for (let i = 0; i < cols; i++) spots.push({x: -HALF_W + (w + GAP) * (i + .5), z, w, d}); };
    across(-HALF_D + d / 2);
    const space = rows ? (HALF_D * 2 - d * 2 - GAP * 2) / rows : 0;
    for (let i = 0; i < rows; i++) {
      for (const side of [-1, 1]) spots.push({x: side * (HALF_W - w / 2), z: -HALF_D + d + GAP + space * (i + .5), w, d: Math.min(d, space - GAP)});
    }
    across(HALF_D - d / 2);
    return spots.slice(0, count);
  }

  if (typeof module !== 'undefined') module.exports = {range, fits, decide, ring};
  if (typeof document === 'undefined') return;
  const section = document.querySelector('#lobby');
  if (!section) return;
  const $ = id => section.querySelector('#' + id);
  const stage = $('lobby-stage');
  const canvas = $('lobby-canvas');
  const overlay = $('lobby-pads');
  const tags = $('lobby-tags');
  const launcher = () => window.couchPartyLauncher;
  const phoneFirst = matchMedia('(pointer: coarse) and (max-width: 56rem)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const params = new URLSearchParams(location.search);
  const botCount = Math.min(64, Math.max(0, parseInt(params.get('bots'), 10) || 0));
  const COLORS = ['#65e7cb', '#7abaff', '#be99ff', '#ff90bd', '#ffab73', '#ffda74', '#b4ee78', '#f5f0e3'];

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
  } catch (error) {
    // No 3D here: leave the plain card list up.
    console.warn('Lobby needs WebGL:', error);
    return;
  }

  const games = [...document.querySelectorAll('nav .game')].map(link => {
    const data = window.couchGames.find(entry => entry.key === link.dataset.game);
    const [min, max] = range(data.players);
    const image = link.querySelector('img');
    return {...data, link, min, max, big: Boolean(data.big), image: image.currentSrc || image.src};
  });
  const surprise = {key: RANDOM, title: 'Surprise us', genre: 'The wheel picks a game that fits', players: '', details: '', accent: '#ffd166', min: 1, max: 64};
  const options = [...games, surprise];

  const people = new Map(); // id -> runner
  let active = false, raf = 0, last = 0, cpu = 0, pending = null, spin = null, shown = games[0]?.key ?? RANDOM;
  let lastPlayed = null, audio, launched = false, signature = '', held = null, keyboard = false;
  const keys = new Set();
  try { lastPlayed = sessionStorage.getItem('couch-last-game'); } catch {}

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };

  // ---------- the 3D plaza ----------
  const RUN = 13, DASH = 31, COOLDOWN = .75, R = 1.25, BALL_R = 1.5, GOAL = 4;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#151a2e');
  scene.add(new THREE.HemisphereLight('#ffffff', '#3a3f66', 1.9));
  const sun = new THREE.DirectionalLight('#ffe9c4', 1.6);
  sun.position.set(-18, 40, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {left: -36, right: 36, top: 28, bottom: -28, near: 5, far: 90});
  scene.add(sun);
  // 3D looks across the plaza; 2D is the same plaza seen flat from straight above.
  const deep = new THREE.PerspectiveCamera(32, 16 / 9, 1, 600);
  const overhead = new THREE.PerspectiveCamera(4, 16 / 9, 1, 3000); // so narrow a lens reads as flat
  let flat = false, camera = deep;
  try { flat = localStorage.getItem('couch-lobby-flat') === '1'; } catch {}
  const materials = new Map();
  const solid = color => {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({color, roughness: .7, flatShading: true}));
    return materials.get(color);
  };
  function mesh(geometry, material, parent, x = 0, y = 0, z = 0, cast = true) {
    const node = new THREE.Mesh(geometry, typeof material === 'string' ? solid(material) : material);
    node.position.set(x, y, z);
    node.castShadow = cast;
    parent.add(node);
    return node;
  }
  const box = (w, h, d, color, x, y, z, cast = true) => mesh(new THREE.BoxGeometry(w, h, d), color, scene, x, y, z, cast);

  const spots = ring(options.length);
  const tileW = spots[0].w, tileD = spots[0].d;
  const FIELD_W = HALF_W - tileW - .6, FIELD_D = HALF_D - tileD - .6;
  box(HALF_W * 2 + 3, 2, HALF_D * 2 + 3, '#2c3456', 0, -1.05, 0, false).receiveShadow = true;
  box(FIELD_W * 2, .1, FIELD_D * 2, '#38a878', 0, 0, 0, false).receiveShadow = true;
  for (const [w, d, x, z] of [[.25, FIELD_D * 2, 0, 0], [FIELD_W * 2, .25, 0, -FIELD_D], [FIELD_W * 2, .25, 0, FIELD_D]]) box(w, .04, d, '#eafff3', x, .08, z, false);
  const centre = mesh(new THREE.RingGeometry(4.2, 4.5, 32), '#eafff3', scene, 0, .09, 0, false);
  centre.rotation.x = -Math.PI / 2;
  for (const [side, color] of [[-1, '#ff90bd'], [1, '#7abaff']]) {
    for (const z of [-GOAL, GOAL]) box(.45, 2.6, .45, color, side * FIELD_W, 1.3, z);
    box(.45, .45, GOAL * 2 + .45, color, side * FIELD_W, 2.7, 0);
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    box(.4, 7, .4, '#59618a', x * (HALF_W + 1), 3.5, z * (HALF_D + 1));
    mesh(new THREE.IcosahedronGeometry(1.1, 0), new THREE.MeshBasicMaterial({color: '#ffda74'}), scene, x * (HALF_W + 1), 7.6, z * (HALF_D + 1), false);
  }

  // Cover art is drawn to a canvas first, which copes with the SVG covers.
  function artTexture(option) {
    const surface = document.createElement('canvas');
    surface.width = 512; surface.height = 296;
    const pen = surface.getContext('2d');
    pen.fillStyle = '#20263f';
    pen.fillRect(0, 0, 512, 296);
    const texture = new THREE.CanvasTexture(surface);
    texture.colorSpace = THREE.SRGBColorSpace;
    const shade = () => {
      const fade = pen.createLinearGradient(0, 90, 0, 296);
      fade.addColorStop(0, '#0b0d1400');
      fade.addColorStop(1, '#0b0d14ee');
      pen.fillStyle = fade;
      pen.fillRect(0, 0, 512, 296);
      texture.needsUpdate = true;
    };
    if (option.image) {
      const image = new Image();
      image.width = option.coverSize?.[0] ?? 960;
      image.height = option.coverSize?.[1] ?? 450;
      image.onload = () => {
        const scale = Math.max(512 / image.width, 296 / image.height);
        pen.drawImage(image, (512 - image.width * scale) / 2, (296 - image.height * scale) / 2, image.width * scale, image.height * scale);
        shade();
      };
      image.src = option.image;
    } else {
      pen.fillStyle = option.accent;
      pen.font = '900 190px system-ui, sans-serif';
      pen.textAlign = 'center';
      pen.fillText('?', 256, 190);
      shade();
    }
    return texture;
  }

  options.forEach((option, i) => {
    const spot = spots[i];
    const group = new THREE.Group();
    group.position.set(spot.x, 0, spot.z);
    scene.add(group);
    const top = new THREE.MeshBasicMaterial({map: artTexture(option)});
    const side = solid(option.accent);
    const slab = mesh(new THREE.BoxGeometry(spot.w, .6, spot.d), [side, side, top, side, side, side], group, 0, .3, 0);
    slab.receiveShadow = true;

    const button = element('button', 'tile');
    button.type = 'button';
    button.dataset.key = option.key;
    button.style.setProperty('--accent', option.accent);
    const badge = element('span', 'tile-badge');
    const chips = element('span', 'tile-chips');
    chips.setAttribute('aria-hidden', 'true');
    button.append(element('span', 'tile-title', option.title), element('span', 'tile-range', option.players.replace(' players', '')), badge, chips);
    button.addEventListener('click', () => pick(option.key));
    button.addEventListener('focus', () => { shown = option.key; });
    button.addEventListener('pointerenter', () => { shown = option.key; });
    overlay.append(button);
    Object.assign(option, {spot, group, top, button, badge, chips, lift: 0});
  });

  // Stand back just far enough for the whole plaza, at whatever shape the window is.
  const corner = new THREE.Vector3();
  let width = 0, height = 0;
  const toScreen = (x, y, z) => {
    corner.set(x, y, z).project(camera);
    return [(corner.x + 1) / 2 * width, (1 - corner.y) / 2 * height];
  };
  function frameCamera() {
    width = stage.clientWidth; height = stage.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(width, height, false);
    camera = flat ? overhead : deep;
    deep.aspect = width / height;
    const angle = 1.08; // radians above the floor
    let near = 20, far = 400;
    if (flat) {
      // Fit the plaza and a small margin, whichever side is tighter.
      const tall = Math.max(HALF_D + 1.5, (HALF_W + 1.5) * height / width);
      overhead.aspect = width / height;
      overhead.position.set(0, tall / Math.tan(overhead.fov * Math.PI / 360), 0);
      overhead.rotation.set(-Math.PI / 2, 0, 0);
      overhead.updateProjectionMatrix();
      overhead.updateMatrixWorld();
    } else for (let i = 0; i < 24; i++) {
      const distance = (near + far) / 2;
      camera.position.set(0, Math.sin(angle) * distance, Math.cos(angle) * distance);
      camera.lookAt(0, 0, .8);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const inside = [-1, 1].every(x => [-1, 1].every(z => {
        const [px, py] = toScreen(x * HALF_W, .6, z * HALF_D);
        return px >= 4 && px <= width - 4 && py >= 4 && py <= height - 4;
      }));
      if (inside) far = distance; else near = distance;
    }
    if (!flat) {
      camera.position.set(0, Math.sin(angle) * far, Math.cos(angle) * far);
      camera.lookAt(0, 0, .8);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    for (const {spot, button} of options) {
      const points = [-1, 1].flatMap(x => [-1, 1].map(z => toScreen(spot.x + x * spot.w / 2, .6, spot.z + z * spot.d / 2)));
      const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
      // The inner box of the slightly trapezoid pad, so labels stay on the art.
      xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
      Object.assign(button.style, {left: xs[1] + 'px', top: ys[0] + 'px', width: xs[2] - xs[1] + 'px', height: ys[3] - ys[0] + 'px'});
    }
    // Resizing wipes the canvas, so draw again now or the plaza flashes blank for a frame.
    renderer.render(scene, camera);
  }
  new ResizeObserver(frameCamera).observe(stage);

  // ---------- runners and the ball ----------
  const ball = {x: 0, z: 0, vx: 0, vz: 0};
  const score = [0, 0];
  const ballMesh = mesh(new THREE.IcosahedronGeometry(BALL_R, 1), '#f5f0e3', scene);
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    mesh(new THREE.IcosahedronGeometry(.42, 0), '#ff5d73', ballMesh, x * 1.05, y * 1.05, z * 1.05, false);
  }
  const bits = Array.from({length: 140}, () => {
    const node = mesh(new THREE.OctahedronGeometry(.28), '#ffffff', scene, 0, -5, 0, false);
    node.visible = false;
    return {node, life: 0, vx: 0, vy: 0, vz: 0};
  });
  let nextBit = 0;
  function burst(x, z, color, count = 10, speed = 12) {
    for (let i = 0; i < count; i++) {
      const bit = bits[nextBit = (nextBit + 1) % bits.length];
      bit.node.material = solid(color);
      bit.node.position.set(x, 1.2, z);
      bit.node.visible = true;
      bit.vx = (Math.random() - .5) * speed; bit.vz = (Math.random() - .5) * speed; bit.vy = 3 + Math.random() * speed * .5;
      bit.life = .6 + Math.random() * .4;
    }
  }
  const shouts = [];
  function shout(text, x, z, big) {
    const node = element('b', big ? 'big' : '', text);
    tags.append(node);
    shouts.push({node, x, z, age: 0});
  }

  function body(color) {
    const group = new THREE.Group();
    const lean = new THREE.Group();
    group.add(lean);
    mesh(new THREE.CapsuleGeometry(R * .8, .7, 4, 10), color, lean, 0, 1.25, 0);
    for (const x of [-.32, .32]) {
      mesh(new THREE.SphereGeometry(.25, 8, 6), '#ffffff', lean, x, 1.7, .62, false);
      mesh(new THREE.SphereGeometry(.12, 6, 5), '#14162b', lean, x, 1.7, .84, false);
      mesh(new THREE.SphereGeometry(.28, 8, 5), '#14162b', lean, x * 1.3, .22, .1);
    }
    group.scale.setScalar(1.4);
    scene.add(group);
    return {group, lean};
  }

  function tone(freq, duration = .1, volume = .04, end = freq) {
    try {
      audio ??= new AudioContext();
      if (audio.state !== 'running') { audio.resume(); return; }
      const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(end, t + duration);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(.001, t + duration);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + duration + .02);
    } catch {}
  }

  const headcount = () => people.size;
  const playable = () => games.filter(game => fits(game, headcount() + (game.big ? cpu : 0)));
  const byKey = key => options.find(option => option.key === key);

  function launch(key) {
    const game = byKey(key);
    if (!game?.link || launched || !active) return;
    launched = true;
    pending = spin = null;
    try { sessionStorage.setItem('couch-last-game', key); } catch {}
    lastPlayed = key;
    if (!launcher()?.lobbyLaunch?.(key)) game.link.click();
  }

  // The person at the computer: a click starts a game now, even if the headcount is off.
  function pick(key) {
    tone(660, .15, .05, 990);
    if (key === RANDOM) startSpin(playable().map(game => game.key));
    else launch(key);
  }

  function startSpin(keys) {
    if (spin || launched) return;
    const pool = (keys.length ? keys : playable().map(game => game.key)).filter(key => key !== RANDOM);
    if (!pool.length) return;
    pending = null;
    const winner = pool[Math.random() * pool.length | 0];
    // Hop round the fitting games and stop on the winner.
    const loop = playable().map(game => game.key);
    if (!loop.includes(winner)) loop.push(winner);
    const hops = loop.length * 2 + loop.indexOf(winner);
    spin = {loop, hops, winner, time: still.matches ? SPIN : 0, at: -1, land: LAND};
  }

  function cancel() {
    if (!pending && !spin) return;
    pending = spin = null;
    held = JSON.stringify([...people.values()].map(person => person.choice)); // wait until someone moves
    tone(330, .2, .04, 180);
  }

  function spawn(id, color) {
    const a = Math.random() * Math.PI * 2;
    const person = {id, color, x: Math.cos(a) * 4, z: Math.sin(a) * 3, vx: 0, vz: 0, dir: Math.PI / 2, cool: 0, dashT: 0, stun: 0,
      spin: 0, bob: Math.random() * 6, honkT: 0, choice: null, prev: {}, hint: '', ...body(color)};
    person.tag = element('span');
    person.tag.style.setProperty('--c', color);
    tags.append(person.tag);
    people.set(id, person);
    burst(person.x, person.z, color, 14);
    tone(520, .12, .05, 880);
    return person;
  }
  function leave(person) {
    scene.remove(person.group);
    person.tag.remove();
    people.delete(person.id);
    burst(person.x, person.z, person.color, 10);
  }

  // Everyone's controls this frame.
  function inputs() {
    const list = (launcher()?.lobbyPads?.() ?? []).map(pad => ({
      id: 'phone' + pad.slot, slot: pad.slot, name: pad.profile?.name || 'P' + pad.slot,
      color: window.couchProfiles?.colors?.[pad.profile?.color]?.[1] ?? COLORS[pad.slot % COLORS.length],
      x: pad.x, z: pad.y, dash: pad.dash, honk: pad.honk,
    }));
    let gamepads = [];
    try { gamepads = [...navigator.getGamepads?.() ?? []]; } catch {}
    for (const pad of gamepads) {
      if (!pad?.connected) continue;
      const id = 'pad' + pad.index;
      const down = n => Boolean(pad.buttons[n]?.pressed);
      const x = down(15) - down(14) || pad.axes[0] || 0, z = down(13) - down(12) || pad.axes[1] || 0;
      // A gamepad counts as a player once someone touches it.
      if (!people.has(id) && !pad.buttons.some(button => button.pressed) && Math.hypot(x, z) < .6) continue;
      list.push({id, name: 'Pad ' + (pad.index + 1), color: COLORS[(pad.index + 5) % COLORS.length], x, z, dash: down(0), honk: down(3), cancel: down(1)});
    }
    if (keyboard) {
      const has = (...codes) => Number(codes.some(code => keys.has(code)));
      list.push({id: 'kb', name: 'HOST', color: '#f5f0e3', x: has('ArrowRight', 'KeyD') - has('ArrowLeft', 'KeyA'),
        z: has('ArrowDown', 'KeyS') - has('ArrowUp', 'KeyW'), dash: keys.has('Space'), honk: keys.has('KeyH')});
    }
    for (let i = 0; i < botCount; i++) list.push({id: 'bot' + i, name: 'Bot ' + (i + 1), color: COLORS[i % COLORS.length], x: 0, z: 0});
    return list;
  }

  // Which pad a runner is standing on. Edge pads reach to the wall, so nobody overshoots.
  function padAt(person) {
    return options.find(({spot}) => {
      const edge = (at, half, limit) => [at - half <= -limit + .1 ? -99 : at - half, at + half >= limit - .1 ? 99 : at + half];
      const [left, right] = edge(spot.x, spot.w / 2, HALF_W), [top, bottom] = edge(spot.z, spot.d / 2, HALF_D);
      return person.x > left && person.x < right && person.z > top && person.z < bottom;
    });
  }

  function play(dt) {
    const seen = new Set();
    for (const input of inputs()) {
      seen.add(input.id);
      const p = people.get(input.id) ?? spawn(input.id, input.color);
      p.name = input.name;
      p.slot = input.slot;
      let {x, z} = input;
      const size = Math.hypot(x, z);
      if (size < .15) x = z = 0; else if (size > 1) { x /= size; z /= size; }
      if (size > .15) p.dir = Math.atan2(z, x);
      p.cool = Math.max(0, p.cool - dt); p.stun = Math.max(0, p.stun - dt); p.dashT = Math.max(0, p.dashT - dt);
      if (input.dash && !p.prev.dash && !p.cool && !p.stun) {
        p.vx = Math.cos(p.dir) * DASH; p.vz = Math.sin(p.dir) * DASH;
        p.dashT = .22; p.cool = COOLDOWN;
        burst(p.x, p.z, '#ffffff', 5, 6);
        tone(240, .1, .03, 120);
      }
      if (input.honk && !p.prev.honk) {
        p.honkT = 1.3;
        p.shout = HONKS[Math.random() * HONKS.length | 0];
        const base = 300 + ((p.slot || 9) * 47) % 260;
        tone(base, .18, .045, base * 1.25);
      }
      if (input.cancel && p.prev.cancel === false) cancel();
      p.prev = {dash: input.dash, honk: input.honk, cancel: Boolean(input.cancel)};
      const k = 1 - Math.exp(-12 * (p.stun ? .15 : p.dashT ? .05 : 1) * dt);
      p.vx += (x * RUN - p.vx) * k; p.vz += (z * RUN - p.vz) * k;
    }
    for (const p of [...people.values()]) if (!seen.has(p.id)) leave(p);

    const list = [...people.values()];
    for (const p of list) {
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.honkT = Math.max(0, p.honkT - dt);
      p.spin *= Math.exp(-4 * dt);
      p.bob += Math.hypot(p.vx, p.vz) * dt * .9;
      if (Math.abs(p.x) > HALF_W) { p.x = Math.sign(p.x) * HALF_W; p.vx *= -.4; }
      if (Math.abs(p.z) > HALF_D) { p.z = Math.sign(p.z) * HALF_D; p.vz *= -.4; }
    }
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .01;
        if (d >= R * 2) continue;
        const nx = d > .01 ? dx / d : 1, nz = dz / d, push = (R * 2 - d) / 2;
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
        for (const [hitter, target, way] of [[a, b, 1], [b, a, -1]]) {
          if (!hitter.dashT || target.stun) continue;
          target.vx = nx * way * 27; target.vz = nz * way * 27;
          target.stun = .7;
          target.spin = 16;
          hitter.vx *= .25; hitter.vz *= .25; hitter.dashT = 0;
          burst(target.x, target.z, '#ffe27a', 14);
          shout('BONK', target.x, target.z);
          tone(160, .16, .06, 70);
          if (target.slot !== undefined) launcher()?.lobbySend?.(target.slot, {couchLobbyBuzz: 60});
        }
      }
      const dx = ball.x - a.x, dz = ball.z - a.z, d = Math.hypot(dx, dz) || 1;
      if (d >= R + BALL_R) continue;
      const nx = dx / d, nz = dz / d;
      ball.x = a.x + nx * (R + BALL_R); ball.z = a.z + nz * (R + BALL_R);
      const closing = (a.vx - ball.vx) * nx + (a.vz - ball.vz) * nz;
      if (closing > 0) {
        const power = a.dashT ? 1.6 : 1.05;
        ball.vx += nx * closing * power + a.vx * .2; ball.vz += nz * closing * power + a.vz * .2;
        if (closing > 11) tone(200, .06, .04, 160);
      }
    }
    // The ball stays on the pitch, except through a goal.
    ball.x += ball.vx * dt; ball.z += ball.vz * dt;
    const drag = Math.exp(-1.1 * dt);
    ball.vx *= drag; ball.vz *= drag;
    if (Math.abs(ball.x) > FIELD_W && Math.abs(ball.z) < GOAL) {
      score[ball.x > 0 ? 0 : 1]++;
      burst(ball.x, ball.z, '#ffffff', 30, 20);
      shout(`GOAL! ${score[0]} – ${score[1]}`, 0, 0, true);
      tone(523, .14, .06); tone(784, .3, .05);
      Object.assign(ball, {x: 0, z: 0, vx: 0, vz: 0});
    } else {
      if (Math.abs(ball.x) > FIELD_W - BALL_R && Math.abs(ball.z) >= GOAL) { ball.x = Math.sign(ball.x) * (FIELD_W - BALL_R); ball.vx *= -.8; }
      if (Math.abs(ball.z) > FIELD_D - BALL_R) { ball.z = Math.sign(ball.z) * (FIELD_D - BALL_R); ball.vz *= -.8; }
    }
    // Standing on a game that fits is a vote for it.
    const size = headcount();
    for (const p of list) {
      if (p.id.startsWith('bot')) continue; // test bots vote through the debug hook
      const option = padAt(p);
      p.denied = option && option.key !== RANDOM && !fits(option, size + (option.big ? cpu : 0)) ? option : null;
      p.choice = option && !p.denied ? option.key : null;
    }
  }

  function resolve(dt) {
    if (launched) return;
    if (spin) {
      spin.time += dt;
      const t = Math.min(1, spin.time / SPIN);
      const at = Math.round(spin.hops * (1 - (1 - t) ** 3));
      if (at !== spin.at) { spin.at = at; shown = spin.loop[at % spin.loop.length]; tone(500 + at % 6 * 70, .06, .035); }
      if (t === 1) {
        if (spin.land === LAND) tone(880, .4, .06, 1320);
        shown = spin.winner;
        spin.land -= dt;
        if (spin.land <= 0) launch(spin.winner);
      }
      return;
    }
    const choices = [...people.values()].map(person => person.choice);
    if (held && held === JSON.stringify(choices)) return;
    held = null;
    const result = decide(choices);
    if (!result) { pending = null; return; }
    if (!pending || pending.key !== result.key) pending = {key: result.key, left: result.wait, total: result.wait, tick: Math.ceil(result.wait)};
    else if (pending.total !== result.wait) { pending.left = Math.min(pending.left, result.wait); pending.total = result.wait; }
    pending.left -= dt;
    const tick = Math.ceil(pending.left);
    if (tick !== pending.tick && tick > 0) { pending.tick = tick; tone(660, .08, .03); }
    if (pending.left > 0) return;
    const key = pending.key;
    pending = null;
    if (key === 'split') startSpin([...new Set([...people.values()].map(person => person.choice))].filter(k => k && k !== RANDOM));
    else if (key === RANDOM) startSpin([]);
    else launch(key);
  }

  function draw(dt, now) {
    const time = now / 1000;
    for (const option of options) {
      const lead = option.lead ? 1 : 0;
      option.lift += (lead - option.lift) * Math.min(1, dt * 9);
      // The pad in the running rises and tips up to face the room.
      option.group.position.y = option.lift * 2.4 + (option.key === shown ? .35 : 0);
      option.group.rotation.x = option.lift * .45;
      option.group.scale.setScalar(1 + option.lift * .18);
    }
    for (const p of people.values()) {
      p.group.position.set(p.x, padAt(p) ? .6 : 0, p.z);
      const moving = Math.min(1, Math.hypot(p.vx, p.vz) / RUN);
      p.group.rotation.y = -p.dir + Math.PI / 2 + p.spin * p.stun * 8;
      p.lean.position.y = Math.abs(Math.sin(p.bob)) * .5 * moving + (p.dashT ? .7 : 0);
      p.lean.rotation.x = moving * .2;
      const [x, y] = toScreen(p.x, 4.4, flat ? p.z - 1.8 : p.z); // from above, the name sits beside the head
      p.tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      setText(p.tag, p.honkT ? p.shout : p.name);
    }
    ballMesh.position.set(ball.x, BALL_R, ball.z);
    ballMesh.rotation.z -= ball.vx * dt / BALL_R;
    ballMesh.rotation.x += ball.vz * dt / BALL_R;
    for (const bit of bits) {
      if (!bit.node.visible) continue;
      bit.life -= dt;
      bit.vy -= 26 * dt;
      bit.node.position.x += bit.vx * dt; bit.node.position.y = Math.max(.2, bit.node.position.y + bit.vy * dt); bit.node.position.z += bit.vz * dt;
      bit.node.rotation.x += dt * 8;
      if (bit.life <= 0) bit.node.visible = false;
    }
    for (let i = shouts.length - 1; i >= 0; i--) {
      const s = shouts[i];
      s.age += dt;
      const [x, y] = toScreen(s.x, 4 + s.age * 3, s.z);
      s.node.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      if (s.age > 1.3) { s.node.remove(); shouts.splice(i, 1); }
    }
    renderer.render(scene, camera);
  }

  function render() {
    const count = headcount();
    const list = [...people.values()];
    const votes = new Map(options.map(option => [option.key, []]));
    for (const person of list) if (person.choice) votes.get(person.choice)?.push(person);

    // Pads stay where they are, so people learn where their favourites live; only the dimming changes.
    const state = count + ':' + cpu;
    if (state !== signature) {
      signature = state;
      const ok = new Set(playable().map(game => game.key));
      for (const game of games) {
        const good = ok.has(game.key);
        game.button.classList.toggle('unfit', !good);
        game.top.color.setScalar(good ? 1 : .22);
        setText(game.badge, good ? (game.key === lastPlayed ? 'Last played' : '') : count < game.min ? `Needs ${game.min}+` : `Up to ${game.max}`);
      }
      if (!ok.has(shown) && shown !== RANDOM) shown = games.find(game => ok.has(game.key))?.key ?? RANDOM;
    }
    const counting = pending && pending.key !== 'split' ? pending.key : null;
    if (counting) shown = counting;
    else if (!spin) {
      // Feature whichever pad has the most people on it.
      let most = 0;
      for (const [key, here] of votes) if (here.length > most) { most = here.length; shown = key; }
    }
    for (const option of options) {
      const here = votes.get(option.key);
      option.lead = option.key === counting || Boolean(spin && option.key === shown);
      option.button.classList.toggle('shown', option.key === shown);
      option.button.classList.toggle('lead', option.lead);
      setText(option.chips, here.length ? `${here.length}/${count}` : '');
    }

    const focus = byKey(shown) ?? games[0];
    const panel = $('lobby-spot');
    panel.style.setProperty('--accent', focus.accent);
    const art = $('lobby-art');
    art.hidden = !focus.image;
    if (focus.image && art.getAttribute('src') !== focus.image) art.src = focus.image;
    setText($('lobby-title'), focus.title);
    setText($('lobby-genre'), focus.genre);
    setText($('lobby-meta'), [focus.players, focus.details].filter(Boolean).join(' · '));
    $('lobby-start').hidden = focus.key === RANDOM || Boolean(spin);
    $('lobby-cpu').hidden = !focus.big;
    setText($('lobby-cpu-count'), String(cpu));
    $('lobby-cancel').hidden = !pending && !spin;

    let status;
    if (spin) status = spin.time < SPIN ? 'The wheel is spinning…' : `${byKey(spin.winner).title} in ${Math.ceil(spin.land)}…`;
    else if (pending) status = pending.key === 'split' ? `Split vote. Spinning in ${Math.ceil(pending.left)}…`
      : `${byKey(pending.key).title} in ${Math.ceil(pending.left)}…`;
    else if (!count) status = 'Scan the code to join, then run onto a game. Or click one.';
    else status = 'Run onto a game to vote. Dash to bump, honk to shout.';
    setText($('lobby-status'), status);
    section.classList.toggle('counting', Boolean(pending || spin));
    setText($('lobby-count'), count ? `${count} ${count === 1 ? 'player' : 'players'} · ${playable().length} games fit` : `${games.length} games`);

    // Each phone is told what its own runner is doing.
    for (const person of list) {
      if (person.slot === undefined) continue;
      let hint;
      if (counting) hint = `${byKey(counting).title} starts in ${Math.ceil(pending.left)}…`;
      else if (spin) hint = status;
      else if (person.denied) hint = `${person.denied.title} is for ${person.denied.players}.`;
      else if (person.choice) hint = `Voting ${byKey(person.choice).title} · ${votes.get(person.choice).length} of ${count} here.`;
      else hint = 'Run onto a game pad to vote. Dash to bump friends, Honk to shout.';
      if (hint !== person.hint) {
        person.hint = hint;
        launcher()?.lobbySend?.(person.slot, {couchLobby: hint});
      }
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    play(dt);
    resolve(dt);
    render();
    draw(dt, now);
  }

  function setFlat(value) {
    flat = value;
    try { localStorage.setItem('couch-lobby-flat', flat ? '1' : '0'); } catch {}
    $('lobby-view').textContent = flat ? 'View: 2D' : 'View: 3D';
    frameCamera();
  }
  $('lobby-view').addEventListener('click', () => setFlat(!flat));
  setFlat(flat);
  $('lobby-start').addEventListener('click', () => pick(shown));
  $('lobby-surprise').addEventListener('click', () => pick(RANDOM));
  $('lobby-cancel').addEventListener('click', cancel);
  function setCpu(value) {
    cpu = Math.max(0, Math.min(MAX_CPU, value));
    signature = '';
    // Crowd games read ?demo=N for CPU players, so their links carry it.
    for (const game of games) {
      if (!game.big) continue;
      const url = new URL(game.link.href);
      if (cpu) url.searchParams.set('demo', cpu); else url.searchParams.delete('demo');
      game.link.href = url.href;
    }
  }
  $('lobby-cpu-less').addEventListener('click', () => setCpu(cpu - 1));
  $('lobby-cpu-more').addEventListener('click', () => setCpu(cpu + 1));

  const MOVES = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyH'];
  document.addEventListener('keydown', event => {
    if (!active || event.altKey || event.metaKey || event.ctrlKey || event.target.closest?.('input')) return;
    if (event.code === 'Escape') return cancel();
    if (event.code === 'KeyR') return void pick(RANDOM);
    // Space on a focused button presses it; otherwise the keys drive the host's runner.
    if (!MOVES.includes(event.code) || (event.code === 'Space' && event.target.closest?.('button, a'))) return;
    event.preventDefault();
    keyboard = true;
    keys.add(event.code);
  });
  document.addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('pageshow', event => { if (event.persisted) { launched = false; pending = spin = null; } });

  window.couchLobbyWorld = {
    get active() { return active; },
    show(on) {
      if (on === active) return;
      active = on;
      document.body.classList.toggle('lobby-live', on);
      section.hidden = !on;
      cancelAnimationFrame(raf);
      if (!on) { keys.clear(); return; }
      for (const person of [...people.values()]) leave(person);
      held = null;
      pending = spin = null;
      launched = false;
      signature = '';
      last = performance.now();
      frameCamera();
      raf = requestAnimationFrame(frame);
    },
    focus() { if (active) stage.focus({preventScroll: true}); },
    // Test hooks.
    vote(id, key) { const person = people.get(id); if (person) person.choice = key; },
    debug: () => ({players: headcount(), shown, pending, spin: spin && {winner: spin.winner, time: spin.time},
      fit: playable().map(game => game.key), ball: {...ball}, score: [...score],
      runners: [...people.values()].map(({id, x, z, choice}) => ({id, x, z, choice})),
      pads: options.map(({key, spot}) => ({key, ...spot}))}),
  };

  // A TV or computer opens straight onto the plaza; a phone shows it once it hosts a room.
  if (botCount || !phoneFirst.matches) window.couchLobbyWorld.show(true);
})();
