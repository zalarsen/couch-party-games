'use strict';
// Everything three.js, plus the name tags over the canvas. Reads the sim and draws it; never changes it.
// The bundled three.js is trimmed (see ../Paradox/three.min.js): no planes, sprites or instancing.
(() => {
  const TIER = ['#ff5d73', '#ff9f43', '#ffd93d', '#6ee06e', '#3fd0c9', '#5aa9ff', '#a98bff', '#ff85d0'];
  const POWER = {glove: {color: '#ff4d4d', icon: '🥊'}, boots: {color: '#4dff9a', icon: '👟'}, shield: {color: '#62c8ff', icon: '🛡️'}};
  const SKIN = ['#ffd2a8', '#e8b088', '#c68a62', '#94603f', '#ffe0bd'];
  const FOV = 40, TAN = Math.tan(FOV * Math.PI / 360);

  window.bobbyArt = (canvas, tagLayer, sim) => {
    const {CFG} = sim;
    const top = CFG.tiers * CFG.rise;
    const renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#23103a');
    scene.fog = new THREE.Fog('#3a1238', 55, 120);
    scene.add(new THREE.HemisphereLight('#cfd6ff', '#ff6a2a', 1.5));
    const sun = new THREE.DirectionalLight('#fff1dc', 1.7);
    sun.position.set(-8, 14, 20);
    scene.add(sun);
    const glow = new THREE.DirectionalLight('#ff5a1f', 1.4); // the lava lights everyone from below
    glow.position.set(3, -20, 6);
    scene.add(glow);
    const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 1, 250);

    const materials = new Map();
    const solid = color => {
      if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({color, roughness: .72, flatShading: true}));
      return materials.get(color);
    };
    const flats = new Map();
    const flat = (color, opacity = 1) => {
      const key = color + opacity;
      if (!flats.has(key)) flats.set(key, new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: THREE.DoubleSide}));
      return flats.get(key);
    };
    const geometries = new Map();
    const shape = (Type, ...args) => {
      const key = Type + args.join();
      if (!geometries.has(key)) geometries.set(key, new THREE[Type](...args));
      return geometries.get(key);
    };
    const mesh = (geometry, material, parent, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geometry, typeof material === 'string' ? solid(material) : material);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    // One unit cube, scaled, covers almost every block in the game.
    const box = (w, h, d, material, parent, x, y, z) => {
      const m = mesh(shape('BoxGeometry', 1, 1, 1), material, parent, x, y, z);
      m.scale.set(w, h, d);
      return m;
    };
    const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

    // ---------- the canyon ----------
    const rock = sim.mulberry(7);
    const walls = group(scene);
    for (let y = -20; y < top + 40; y += 4.2) {
      for (const side of [-1, 1]) {
        const w = 3 + rock() * 3;
        box(w, 4.4, 7 + rock() * 4, rock() < .5 ? '#4a2440' : '#3b1c38', walls, side * (CFG.halfW + 1.2 + w / 2 + rock()), y, -2 - rock() * 2);
      }
      for (const side of [-1, 1]) box(30, 4.4, 2, rock() < .5 ? '#2c1533' : '#251029', walls, side * (CFG.halfW + 21), y + rock(), -8);
      for (let x = -28; x <= 28; x += 7) box(7.2, 4.3, 3, ['#2c1533', '#33173a', '#28122f'][Math.floor(rock() * 3)], walls, x + rock() * 2, y + rock(), -11 - rock() * 3);
      if (rock() < .45) box(.22, 1.5 + rock() * 2.5, .2, flat('#ff6b2b'), walls, -22 + rock() * 44, y, -8.6).rotation.z = rock() - .5;
    }

    // ---------- lava ----------
    const lava = group(scene);
    const NX = 36, NZ = 10, X0 = -34, X1 = 34, Z0 = -10, Z1 = 7;
    const grid = [];
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      const q = (a, b) => [X0 + (X1 - X0) * a / NX, Z0 + (Z1 - Z0) * b / NZ];
      grid.push(q(i, j), q(i, j + 1), q(i + 1, j), q(i + 1, j), q(i, j + 1), q(i + 1, j + 1));
    }
    const lavaPos = new THREE.BufferAttribute(new Float32Array(grid.length * 3), 3);
    const lavaCol = new THREE.BufferAttribute(new Float32Array(grid.length * 3), 3);
    const lavaGeo = new THREE.BufferGeometry();
    lavaGeo.setAttribute('position', lavaPos);
    lavaGeo.setAttribute('color', lavaCol);
    const surface = new THREE.Mesh(lavaGeo, new THREE.MeshBasicMaterial({vertexColors: true}));
    surface.frustumCulled = false;
    lava.add(surface);
    box(X1 - X0, 60, .2, flat('#c92a0c'), lava, 0, -30.4, Z1);
    box(X1 - X0, .55, .3, flat('#ffd04a'), lava, 0, -.2, Z1 + .05);
    for (let i = 0; i < 46; i++) box(1 + rock() * 4, .25 + rock() * .5, .1, flat(rock() < .5 ? '#ff6a14' : '#8d1606'), lava, X0 + rock() * (X1 - X0), -1.5 - rock() * 14, Z1 + .15);
    const cool = new THREE.Color('#d8300a'), hot = new THREE.Color('#ffcf3a'), tint = new THREE.Color();
    function boil(t) {
      for (let i = 0; i < grid.length; i++) {
        const [x, z] = grid[i];
        const h = Math.sin(x * .55 + t * 1.7) * Math.cos(z * .8 - t * 1.3) + Math.sin((x + z) * .29 - t * .9);
        lavaPos.array.set([x, h * .28, z], i * 3);
        tint.copy(cool).lerp(hot, Math.max(0, Math.min(1, .45 + h * .38)));
        lavaCol.array.set([tint.r, tint.g, tint.b], i * 3);
      }
      lavaPos.needsUpdate = lavaCol.needsUpdate = true;
    }

    // ---------- embers and debris ----------
    const emberPos = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) emberPos.set([(rock() - .5) * 40, rock() * 40, (rock() - .5) * 14], i * 3);
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({color: '#ffb04a', size: .18, transparent: true, opacity: .85}));
    embers.frustumCulled = false;
    scene.add(embers);
    const bits = Array.from({length: 320}, () => { const m = box(.22, .22, .22, '#ffffff', scene, 0, -999, 0); m.visible = false; return {m, life: 0, v: new THREE.Vector3()}; });
    let nextBit = 0;
    function burst(x, y, z, color, count = 10, speed = 6) {
      for (let i = 0; i < count; i++) {
        const bit = bits[nextBit++ % bits.length], a = Math.random() * 6.3;
        bit.m.material = flat(Array.isArray(color) ? color[i % color.length] : color);
        bit.m.position.set(x, y, z);
        bit.v.set(Math.cos(a) * speed * Math.random(), speed * (.3 + Math.random()), Math.sin(a) * speed * Math.random() * .6);
        bit.life = .45 + Math.random() * .5;
        bit.m.visible = true;
      }
    }

    // ---------- platforms ----------
    let course = null, plats = [], crown = null;
    function platform(pl) {
      const g = group(scene, pl.x, pl.y, pl.z);
      const view = {pl, g};
      const slab = (color, side, h = .55) => {
        box(pl.w, .18, pl.d, color, g, 0, -.09, 0);
        box(pl.w - .25, h, pl.d - .25, side, g, 0, -.18 - h / 2, 0);
      };
      if (pl.type === 'solid') slab(TIER[pl.tier % TIER.length], '#3d2a63');
      else if (pl.type === 'move') {
        slab('#35e0ff', '#14637d');
        for (const s of [-1, 1]) { const tip = mesh(shape('ConeGeometry', .35, .6, 3), flat('#ffffff'), g, s * (pl.w / 2 - .7), .06, 0); tip.rotation.z = -s * Math.PI / 2; tip.scale.z = .2; }
      } else if (pl.type === 'crumble') {
        slab('#c9a37a', '#6e4a32', .4);
        for (let i = 0; i < 5; i++) box(.09, .02, pl.d * .7, flat('#4a2f1f'), g, -pl.w / 2 + (i + .7) * pl.w / 5.5, .012, 0).rotation.y = (i % 2 ? .6 : -.5);
      } else if (pl.type === 'bounce') {
        slab('#ff4fb4', '#7a1d58', .45);
        const ring = mesh(shape('TorusGeometry', 1, .14, 6, 24), flat('#ffffff'), g, 0, .05, 0);
        ring.rotation.x = Math.PI / 2;
        view.ring = ring;
      } else {
        const gold = pl.type === 'summit';
        slab(gold ? '#ffd24a' : '#8b86a8', gold ? '#a86d12' : '#4a4668', 1);
        for (let x = -pl.w / 2 + 1; x < pl.w / 2 - .5; x += 2) for (let z = -pl.d / 2 + 1; z < pl.d / 2 - .3; z += 2)
          if ((Math.round(x + z) / 2) % 2) box(1.9, .02, 1.9, gold ? '#fff0a8' : '#a5a0c4', g, x, .012, z);
        for (let x = -pl.w / 2 + .6; x < pl.w / 2; x += 1.6) box(.8, .3, .1, gold ? '#fff0a8' : '#ffd93d', g, x, -.7, pl.d / 2);
      }
      if (pl.sweep) {
        view.bar = group(g, 0, .45, 0);
        box(pl.sweep.len * 2, .42, .42, '#ff3b3b', view.bar, 0, 0, 0);
        for (let x = -pl.sweep.len + .5; x < pl.sweep.len; x += 1.5) box(.5, .46, .46, '#ffffff', view.bar, x, 0, 0);
        mesh(shape('CylinderGeometry', .5, .6, .7, 10), '#3b3656', g, 0, .35, 0);
      }
      if (pl.item) {
        view.item = group(g, 0, 1.15, 0);
        box(.75, .75, .75, POWER[pl.item].color, view.item);
        box(.85, .16, .85, flat('#ffffff'), view.item);
      }
      if (pl.type === 'summit') {
        crown = group(g, 0, 1.4, 0);
        const band = mesh(shape('CylinderGeometry', 1, .85, .6, 10, 1, true), new THREE.MeshStandardMaterial({color: '#ffd24a', emissive: '#b97b00', side: THREE.DoubleSide, roughness: .35}), crown);
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2;
          mesh(shape('ConeGeometry', .26, .7, 6), band.material, crown, Math.cos(a) * .88, .6, Math.sin(a) * .88);
          mesh(shape('IcosahedronGeometry', .15, 0), flat(TIER[i]), crown, Math.cos(a) * .88, 1, Math.sin(a) * .88);
        }
        mesh(shape('TorusGeometry', 1.6, .08, 6, 32), flat('#fff3b0'), g, 0, .06, 0).rotation.x = Math.PI / 2;
      }
      return view;
    }
    function build(s) {
      for (const view of plats) scene.remove(view.g);
      course = s.plats;
      plats = s.plats.map(platform);
    }

    // ---------- Bobbies ----------
    const bobbies = new Map(), bombs = [];
    const chip = (parent, color, extra = '') => {
      const span = document.createElement('span');
      span.className = extra;
      span.style.setProperty('--c', color);
      parent.append(span);
      return span;
    };
    function bobby(p) {
      const color = new THREE.Color().setStyle(p.color);
      const shirt = new THREE.MeshStandardMaterial({color, roughness: .6, flatShading: true});
      const dark = new THREE.MeshStandardMaterial({color: color.clone().multiplyScalar(.45), roughness: .7, flatShading: true});
      const skin = SKIN[p.idx % SKIN.length];
      const root = group(scene), body = group(root);
      const legs = [-.2, .2].map(x => { const hip = group(body, x, .48, 0); box(.3, .48, .34, dark, hip, 0, -.24, 0); return hip; });
      box(.82, .66, .48, shirt, body, 0, .81, 0);
      const arms = [-.54, .54].map(x => {
        const joint = group(body, x, 1.04, 0);
        box(.23, .5, .26, shirt, joint, 0, -.2, 0);
        const fist = box(.27, .24, .3, skin, joint, 0, -.55, 0);
        return {joint, fist};
      });
      const head = group(body, 0, 1.47, 0);
      box(.7, .62, .62, skin, head);
      for (const x of [-.16, .16]) {
        box(.17, .17, .04, flat('#ffffff'), head, x, .02, .32);
        box(.08, .1, .05, flat('#1a1030'), head, x * .9, 0, .34);
        box(.23, .065, .05, flat('#1a1030'), head, x, .16, .34).rotation.z = x < 0 ? -.38 : .38; // permanently furious
      }
      box(.28, .07, .04, flat('#1a1030'), head, 0, -.18, .32);
      box(.76, .2, .68, shirt, head, 0, .37, 0);
      box(.6, .08, .35, shirt, head, 0, .3, .42);
      const shield = mesh(shape('IcosahedronGeometry', 1.15, 1), flat('#8fdcff', .28), root, 0, .9, 0);
      const stars = group(root, 0, 2.3, 0);
      for (let i = 0; i < 3; i++) mesh(shape('OctahedronGeometry', .16), flat('#ffe94a'), stars, Math.cos(i * 2.1) * .55, 0, Math.sin(i * 2.1) * .55);
      const shadow = mesh(shape('CircleGeometry', .62, 16), flat('#000000', .35), scene);
      shadow.rotation.x = -Math.PI / 2;
      const ring = mesh(shape('RingGeometry', .62, .84, 20), flat(p.color, .95), scene);
      ring.rotation.x = -Math.PI / 2;
      const ghost = group(scene);
      const sheet = flat(p.color, .45);
      mesh(shape('SphereGeometry', .55, 10, 8), sheet, ghost, 0, .2, 0);
      mesh(shape('ConeGeometry', .55, .9, 10), sheet, ghost, 0, -.35, 0).rotation.x = Math.PI;
      for (const x of [-.18, .18]) box(.13, .2, .05, flat('#1a1030'), ghost, x, .28, .53);
      const tag = chip(tagLayer, p.color, p.cpu ? 'cpu' : '');
      return {root, body, legs, arms, head, shield, stars, shadow, ring, ghost, tag, run: 0, squash: 0, text: ''};
    }
    function clear() {
      for (const b of bobbies.values()) { scene.remove(b.root, b.shadow, b.ring, b.ghost); b.tag.remove(); }
      bobbies.clear();
    }

    // ---------- the camera ----------
    const cam = {y: 6, d: 34};
    let shake = 0, size = '';
    function fit() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (size === w + 'x' + h) return;
      size = w + 'x' + h;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    function frameAll(s, dt) {
      let lo = 1e9, hi = -1e9;
      for (const p of s.players) if (p.alive) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
      if (lo > hi) { lo = Math.max(0, s.lava); hi = lo + 6; }
      if (lo - s.lava < 9) lo = Math.min(lo, s.lava - .5); // keep a close lava in shot
      lo -= 2.5; hi += 5;
      const tall = Math.max(17, hi - lo);
      const d = Math.min(52, Math.max(tall / (2 * TAN), 31 / (2 * TAN * camera.aspect)));
      const seen = d * 2 * TAN;
      // When the field is too spread out to fit, stay with the leaders.
      const y = hi - lo > seen ? hi - seen / 2 : (lo + hi) / 2 + Math.max(0, seen - (hi - lo)) * .08;
      const k = 1 - Math.exp(-dt * 3.2);
      cam.y += (y - cam.y) * k;
      cam.d += (d - cam.d) * k * .7;
      shake = Math.max(0, shake - dt * 2.5);
      const jx = (Math.random() - .5) * shake, jy = (Math.random() - .5) * shake;
      camera.position.set(jx, cam.y + cam.d * .24 + jy, cam.d);
      camera.lookAt(jx, cam.y, 0);
      camera.updateMatrixWorld();
    }

    const at = new THREE.Vector3();
    function screen(x, y, z) {
      at.set(x, y, z).project(camera);
      return {x: (at.x + 1) / 2 * canvas.clientWidth, y: (1 - at.y) / 2 * canvas.clientHeight};
    }
    function popup(x, y, z, text, color = '#fff') {
      const where = screen(x, y, z), node = chip(tagLayer, color, 'popup');
      node.textContent = text;
      node.style.left = where.x + 'px';
      node.style.top = where.y + 'px';
      node.addEventListener('animationend', () => node.remove());
    }

    function event(e, s) {
      const p = e.id != null && s.byId.get(e.id);
      switch (e.t) {
        case 'jump': if (e.air) burst(p.x, p.y, p.z, '#ffffff', 6, 2.5); bobbies.get(e.id) && (bobbies.get(e.id).squash = -.25); break;
        case 'land': burst(p.x, p.y + .1, p.z, '#e8dcff', 6, 2.5); if (bobbies.get(e.id)) bobbies.get(e.id).squash = .35; break;
        case 'hit': burst(p.x, p.y + 1, p.z, ['#ffffff', '#ffd93d', p.color], 9, 6); shake = Math.min(.55, shake + .12); if (e.by && Math.random() < .5) popup(p.x, p.y + 2.4, p.z, ['POW!', 'BONK!', 'WHAM!', 'OOF!', 'BAM!'][Math.floor(Math.random() * 5)], '#ffe94a'); break;
        case 'block': burst(p.x, p.y + 1, p.z, '#8fdcff', 8, 4); break;
        case 'stomp': burst(p.x, p.y + 1.6, p.z, '#ffffff', 10, 4); popup(p.x, p.y + 2.4, p.z, 'SQUASH!', '#7df0ff'); if (bobbies.get(e.id)) bobbies.get(e.id).squash = .6; break;
        case 'bounce': burst(p.x, p.y, p.z, '#ff4fb4', 8, 4); break;
        case 'burn': burst(p.x, p.y, p.z, ['#ff4d1a', '#ffd93d'], 26, 9); popup(p.x, p.y + 2, p.z, 'HOT HOT HOT!', '#ff9f43'); break;
        case 'die': burst(p.x, s.lava + .3, p.z, ['#ff4d1a', '#ffd93d', p.color], 34, 11); popup(p.x, s.lava + 2.5, p.z, p.name + ' MELTED', p.color); shake = .6; break;
        case 'power': burst(p.x, p.y + 1, p.z, POWER[e.power].color, 16, 6); popup(p.x, p.y + 2.6, p.z, POWER[e.power].icon + ' ' + e.power.toUpperCase() + '!', POWER[e.power].color); break;
        case 'crumble': { const pl = s.plats[e.plat]; burst(pl.x, pl.y, pl.z, ['#c9a37a', '#6e4a32'], 22, 4); break; }
        case 'boom': burst(e.x, e.y + .6, e.z, ['#ff4d1a', '#ffd93d', '#3b1c38'], 36, 11); shake = .8; break;
        case 'roundEnd': { const w = s.byId.get(e.winner); burst(w.x, w.y + 2, w.z, TIER, 90, 12); break; }
      }
    }

    function draw(s, dt, time) {
      fit();
      if (course !== s.plats) { build(s); cam.y = 8; cam.d = 40; }
      frameAll(s, dt || .016);
      boil(time);
      lava.position.y = s.lava;
      for (const view of plats) {
        const {pl, g} = view;
        g.visible = !pl.gone;
        const wobble = pl.shake ? Math.sin(time * 70) * .09 : 0;
        g.position.set(sim.platX(pl, s.t) + wobble, pl.y, pl.z);
        if (view.bar) view.bar.rotation.y = -(pl.sweep.phase + s.t * pl.sweep.speed);
        if (view.ring) view.ring.scale.setScalar(1 + Math.sin(time * 7) * .12);
        if (view.item) { view.item.visible = Boolean(pl.item); view.item.rotation.y = time * 2.4; view.item.position.y = 1.15 + Math.sin(time * 3 + pl.id) * .18; }
      }
      if (crown) { crown.rotation.y = time * 1.3; crown.position.y = 1.6 + Math.sin(time * 2.2) * .25; }

      const width = canvas.clientWidth, height = canvas.clientHeight;
      for (const p of s.players) {
        let b = bobbies.get(p.id);
        if (!b) bobbies.set(p.id, b = bobby(p));
        b.root.visible = b.ring.visible = b.shadow.visible = p.alive;
        b.ghost.visible = !p.alive;
        let tx, ty, tz, label = p.name;
        if (p.alive) {
          const speed = Math.hypot(p.vx, p.vz), air = p.ground < 0;
          b.run += speed * dt * 1.5;
          b.squash *= Math.exp(-dt * 9);
          b.root.position.set(p.x, p.y, p.z);
          const facing = Math.atan2(p.fx, p.fz);
          let turn = facing - b.root.rotation.y;
          turn = Math.atan2(Math.sin(turn), Math.cos(turn));
          b.root.rotation.y += turn * Math.min(1, dt * 18);
          b.body.scale.set(1.12 * (1 + b.squash * .5), 1.12 * (1 - b.squash), 1.12 * (1 + b.squash * .5));
          b.body.rotation.x = p.dashT > 0 ? .9 : p.stun > 0 ? -.45 : speed * .018;
          b.body.rotation.z = p.stun > 0 ? Math.sin(time * 25) * .25 : 0;
          const swing = air ? .7 : Math.sin(b.run) * Math.min(1, speed / 6);
          b.legs[0].rotation.x = swing;
          b.legs[1].rotation.x = air ? -.5 : -swing;
          const punch = p.shoveT > 0 || p.dashT > 0;
          b.arms.forEach((arm, i) => {
            arm.joint.rotation.x = punch ? -1.55 : air ? -2.6 : (i ? swing : -swing) * .9;
            arm.joint.scale.y = p.shoveT > .12 ? 1.45 : 1;
            arm.fist.scale.setScalar(1);
            const big = p.power === 'glove' ? 2.2 : 1;
            arm.fist.scale.set(.27 * big, .24 * big, .3 * big);
            arm.fist.material = solid(p.power === 'glove' ? '#e8262c' : SKIN[p.idx % SKIN.length]);
          });
          b.shield.visible = p.power === 'shield';
          b.stars.visible = p.stun > .25;
          b.stars.rotation.y = time * 8;
          const floor = sim.floorUnder(s, p.x, p.y, p.z);
          b.shadow.visible = b.ring.visible = Boolean(floor);
          if (floor) {
            b.shadow.position.set(p.x, floor.y + .03, p.z);
            b.ring.position.set(p.x, floor.y + .045, p.z);
            b.shadow.scale.setScalar(Math.max(.45, 1 - (p.y - floor.y) * .08));
          }
          if (p.burned && s.lava > p.y - 12 && Math.random() < dt * 14) burst(p.x, p.y + .3, p.z, ['#ff6a14', '#5a4a5a'], 1, 1.5);
          if (p.dashT > 0) burst(p.x, p.y + .8, p.z, p.color, 1, 1);
          [tx, ty, tz] = [p.x, p.y + 2.35, p.z];
          if (p.power) label = POWER[p.power].icon + ' ' + p.name;
        } else {
          const side = p.idx % 2 ? 1 : -1;
          b.ghost.position.set(side * (CFG.halfW - .3 - (p.idx % 3) * .9), cam.y + 3 - (p.idx % 8) * 1.5 + Math.sin(time * 2 + p.idx) * .4, 3);
          b.ghost.rotation.y = -side * .4;
          [tx, ty, tz] = [b.ghost.position.x, b.ghost.position.y + 1.2, 3];
          label = '👻 ' + p.name;
        }
        const where = screen(tx, ty, tz);
        const off = p.alive && where.y > height - 8;
        const text = off ? '▼ ' + p.name : label;
        if (b.text !== text) b.tag.textContent = b.text = text;
        b.tag.style.transform = `translate(${Math.max(40, Math.min(width - 40, where.x))}px, ${Math.max(10, Math.min(height - 14, where.y))}px) translate(-50%, -50%)`;
      }

      while (bombs.length < s.bombs.length) {
        const g = group(scene);
        const mark = mesh(shape('RingGeometry', CFG.bombR - .3, CFG.bombR, 32), flat('#ff2b2b', .9), g, 0, .08, 0);
        mark.rotation.x = -Math.PI / 2;
        const ball = mesh(shape('IcosahedronGeometry', .7, 1), flat('#ff7a1a'), g);
        bombs.push({g, mark, ball});
      }
      bombs.forEach((view, i) => {
        const bomb = s.bombs[i];
        view.g.visible = Boolean(bomb);
        if (!bomb) return;
        view.g.position.set(bomb.x, bomb.y, bomb.z);
        view.ball.position.y = .5 + bomb.fuse * 16;
        view.mark.scale.setScalar(1 - bomb.fuse * .25);
      });

      for (let i = 0; i < 220; i++) {
        emberPos[i * 3 + 1] += dt * (1.2 + i % 5 * .5);
        const rel = emberPos[i * 3 + 1] - (cam.y - 16);
        if (rel > 36 || rel < -4) emberPos[i * 3 + 1] = cam.y - 16 + Math.random() * (rel < -4 ? 34 : 3);
      }
      emberGeo.attributes.position.needsUpdate = true;
      for (const bit of bits) {
        if (!bit.m.visible) continue;
        bit.life -= dt;
        bit.v.y -= 18 * dt;
        bit.m.position.addScaledVector(bit.v, dt);
        bit.m.rotation.x += dt * 9;
        if (bit.life <= 0) bit.m.visible = false;
      }
      renderer.render(scene, camera);
    }

    return {draw, event, clear};
  };
})();
