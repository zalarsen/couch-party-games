'use strict';
// Everything three.js: the six floating fortresses, runners, towers, hazards, effects and the camera.
// Geometry is made once and shared (sized by mesh scale), so builds and rematches cost little GPU memory.
// The bundled three.js is trimmed: no sprites or shaders, so glows are camera-facing cards with canvas textures.
(() => {
  // sky: top, horizon, nadir. sea: what churns far below (trough and crest colours).
  const THEMES = {
    sky: {sky: ['#120f3d', '#ff8f7a', '#2b1b55'], fog: '#5b3f7a', sun: ['#ffd9a8', 2.2], hemi: ['#b9c4ff', '#5a2f5e'],
      stone: ['#c9c2e6', '#b9b2da', '#d8d1f0'], wall: '#6d6296', rock: '#453a6b', lips: ['#2fe0bd', '#ffb42e', '#c47dff'],
      plank: '#a86b42', accent: '#ffd166', sea: ['#4a3578', '#e99ab0'], mote: ['#ffe9c4', .2, .4], orb: ['#ffe4b5', 30], stars: 320},
    grove: {sky: ['#06222b', '#8fd6a0', '#04140f'], fog: '#2c6458', sun: ['#fff0c2', 2.1], hemi: ['#bfffe0', '#1f3a22'],
      stone: ['#b7c29a', '#a6b48c', '#c6cfa8'], wall: '#5f6e4e', rock: '#35432f', lips: ['#9dff5a', '#ffd23f', '#5ef2ff'],
      plank: '#8b6a3e', accent: '#b6ff6a', sea: ['#0c3b33', '#2f9a7a'], mote: ['#e8ff7a', .15, .45], orb: ['#fff6c8', 24], stars: 60},
    frost: {sky: ['#0a1c46', '#9fe0ff', '#1b3560'], fog: '#5f8fc0', sun: ['#e8f6ff', 2], hemi: ['#d6ecff', '#33466e'],
      stone: ['#e4f4ff', '#cfe6f7', '#f4fbff'], wall: '#6f9bc4', rock: '#3f6490', lips: ['#5ef2ff', '#8fb8ff', '#ff9ad5'],
      plank: '#8d7f8c', accent: '#bdf4ff', sea: ['#3b6a9e', '#dff4ff'], mote: ['#ffffff', -2.2, .32], orb: ['#eaf8ff', 22], stars: 200},
    ember: {sky: ['#1a0508', '#ff5a1f', '#2a0500'], fog: '#5a1a10', sun: ['#ffb08a', 1.8], hemi: ['#ffb0a0', '#5a1500'],
      stone: ['#a58c8c', '#927a7c', '#b69c98'], wall: '#4d3538', rock: '#2b181c', lips: ['#ff6a1a', '#ffc21a', '#ff3d6a'],
      plank: '#6b4034', accent: '#ff8a2a', sea: ['#220300', '#d9620a'], mote: ['#ff9a3d', 2.4, .34], orb: ['#ff6a3a', 26], stars: 0},
    brass: {sky: ['#1b120a', '#e8a85a', '#140c05'], fog: '#6a4a2a', sun: ['#ffe0ae', 2.2], hemi: ['#ffe2bd', '#3a2410'],
      stone: ['#c8ab78', '#b79a6a', '#d6bb86'], wall: '#6e5334', rock: '#3d2c1c', lips: ['#3fe0c8', '#ffd27a', '#ff7a4a'],
      plank: '#7a4a2a', accent: '#ffd27a', sea: ['#2a1a0c', '#7a5426'], mote: ['#ffd9a0', .5, .2], orb: ['#ffdca0', 34], stars: 0},
    storm: {sky: ['#05060f', '#4b527a', '#090a14'], fog: '#2a3050', sun: ['#c7d2ff', 1.7], hemi: ['#aab8ff', '#1a1430'],
      stone: ['#9aa3c4', '#858fb2', '#aab3d2'], wall: '#454d6e', rock: '#252a42', lips: ['#6af0ff', '#c9a2ff', '#ff6ad0'],
      plank: '#5a5468', accent: '#c9a2ff', sea: ['#0d1020', '#56608c'], mote: ['#9fc4ff', -16, .14], orb: ['#dfe6ff', 16], stars: 0},
  };

  // ---------- canvas textures ----------
  function paintTexture(size, draw, color = true) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    draw(canvas.getContext('2d'), size);
    const texture = new THREE.CanvasTexture(canvas);
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
  let grain = 7;
  const rand = () => (grain = (grain * 16807) % 2147483647) / 2147483647;
  function speckle(c, s, count, alpha) {
    for (let i = 0; i < count; i++) {
      c.fillStyle = rand() < .5 ? `rgba(0,0,0,${rand() * alpha})` : `rgba(255,255,255,${rand() * alpha})`;
      const r = 1 + rand() * 3;
      c.fillRect(rand() * s, rand() * s, r, r);
    }
  }
  const flagstone = () => paintTexture(128, (c, s) => {
    c.fillStyle = '#e6e6e6'; c.fillRect(0, 0, s, s);
    speckle(c, s, 500, .22);
    c.lineWidth = 7; c.strokeStyle = 'rgba(255,255,255,.75)'; c.strokeRect(5, 5, s - 10, s - 10);
    c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,.35)'; c.strokeRect(1, 1, s - 2, s - 2);
    c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      let x = rand() * s, y = rand() * s;
      c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 4; k++) c.lineTo(x += (rand() - .5) * 30, y += (rand() - .5) * 30);
      c.stroke();
    }
  });
  const bricks = () => paintTexture(128, (c, s) => {
    c.fillStyle = '#6a6a6a'; c.fillRect(0, 0, s, s);
    for (let row = 0; row < 4; row++) for (let i = -1; i < 3; i++) {
      const x = i * 64 + (row % 2) * 32, v = 200 + rand() * 55 | 0;
      c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x + 3, row * 32 + 3, 58, 26);
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 3, row * 32 + 3, 58, 4);
    }
    speckle(c, s, 350, .2);
  });
  const planks = () => paintTexture(128, (c, s) => {
    for (let i = 0; i < 4; i++) {
      const v = 185 + rand() * 60 | 0;
      c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(i * 32, 0, 32, s);
      c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(i * 32, 0, 3, s);
      c.fillStyle = 'rgba(0,0,0,.55)';
      for (const y of [10, s - 14]) c.fillRect(i * 32 + 14, y, 5, 5);
    }
    speckle(c, s, 300, .18);
  });
  const radial = () => paintTexture(128, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  });

  window.keepoutArt = (canvas, sim) => {
    const COURSE = sim.COURSE, TAU = Math.PI * 2;
    const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#141033');
    scene.fog = new THREE.Fog('#141033', 60, 130);
    const camera = new THREE.PerspectiveCamera(32, 1, .5, 900);
    const sun = new THREE.DirectionalLight('#ffe6c2', 2.2);
    sun.position.set(-12, 30, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -.0004;
    sun.shadow.normalBias = .03;
    Object.assign(sun.shadow.camera, {left: -28, right: 28, top: 22, bottom: -22, far: 90});
    const hemi = new THREE.HemisphereLight('#c4ccff', '#3a2050', 1.3);
    const rim = new THREE.DirectionalLight('#8fb4ff', .7);   // from behind, so silhouettes separate from the sky
    rim.position.set(14, 10, -24);
    scene.add(sun, hemi, rim);

    const shape = {
      box: new THREE.BoxGeometry(1, 1, 1), tube: new THREE.CylinderGeometry(1, 1, 1, 20), cone: new THREE.ConeGeometry(1, 1, 12),
      keel: new THREE.ConeGeometry(1, 1, 6), ball: new THREE.SphereGeometry(1, 20, 16), rock: new THREE.IcosahedronGeometry(1, 0),
      gem: new THREE.OctahedronGeometry(1), body: new THREE.CapsuleGeometry(.32, .26, 6, 16), ring: new THREE.TorusGeometry(1, .08, 8, 36),
      disc: new THREE.CircleGeometry(1, 32), halo: new THREE.RingGeometry(.8, 1, 36),
      blast: new THREE.RingGeometry(sim.METEOR.radius - .2, sim.METEOR.radius, 48),
    };
    const solid = (color, extra) => new THREE.MeshStandardMaterial({color, roughness: .75, ...extra});
    const lit = (color, glow = .7) => solid(color, {emissive: color, emissiveIntensity: glow, roughness: .35});
    const glow = (color, opacity = 1, extra) => new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: THREE.DoubleSide, ...extra});
    const light = (color, opacity = 1, extra) => glow(color, Math.min(.999, opacity), {blending: THREE.AdditiveBlending, ...extra});
    // A shared shape, sized by [x, y, z] or one number.
    function mesh(geometry, material, parent = scene, at = [0, 0, 0], size = 1, shadows = !material.transparent && !material.isMeshBasicMaterial) {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(...at);
      Array.isArray(size) ? m.scale.set(...size) : m.scale.setScalar(size);
      m.castShadow = m.receiveShadow = shadows;
      parent.add(m);
      return m;
    }
    const group = (parent = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const flat = (...args) => { const m = mesh(...args); m.rotation.x = -Math.PI / 2; m.castShadow = false; return m; };

    const texture = {stone: flagstone(), brick: bricks(), plank: planks(), dot: radial()};
    // A soft glow that always faces the camera. Only for parents that never rotate.
    const haloes = new Map(), cards = new Set();
    function halo(parent, at, color, size, opacity = .8) {
      const key = color + opacity;
      if (!haloes.has(key)) haloes.set(key, light(color, opacity, {map: texture.dot}));
      const m = mesh(shape.disc, haloes.get(key), parent, at, size);
      cards.add(m);
      return m;
    }
    const dot = color => new THREE.PointsMaterial({color, map: texture.dot, size: 1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending});
    function points(count, material, parent, place) {
      const at = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) at.set(place(i), i * 3);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
      const p = new THREE.Points(geometry, material);
      p.frustumCulled = false;
      parent.add(p);
      return p;
    }

    // ---------- shared materials ----------
    const iron = solid('#454a66', {metalness: .65, roughness: .35}), wood = solid('#9a6540', {map: texture.plank}), gold = lit('#ffc84a', .35), dark = solid('#1a1430');
    const white = solid('#f7f4ff'), red = solid('#e0485f'), steel = solid('#e4ebff', {metalness: .8, roughness: .25});
    const ink = new THREE.MeshBasicMaterial({color: '#140b24', side: 1});   // back faces only: a cartoon outline
    const ledge = color => solid(color, {map: texture.stone, roughness: .85});

    // ---------- the sky and the sea, far behind and far below ----------
    const dome = new THREE.SphereGeometry(400, 32, 24);
    const domeColors = new Float32Array(dome.attributes.position.count * 3);
    dome.setAttribute('color', new THREE.BufferAttribute(domeColors, 3));
    const skydome = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({vertexColors: true, side: 1, fog: false, depthWrite: false}));
    skydome.renderOrder = -2;
    skydome.frustumCulled = false;
    scene.add(skydome);
    function paintSky([top, horizon, nadir]) {
      const a = new THREE.Color(top), b = new THREE.Color(horizon), c = new THREE.Color(nadir), mix = new THREE.Color();
      const at = dome.attributes.position;
      for (let i = 0; i < at.count; i++) {
        // The camera looks down, so the bright band sits well below the true horizon.
        const h = at.getY(i) / 400 + .42;
        mix.copy(b).lerp(h > 0 ? a : c, Math.min(1, Math.pow(Math.abs(h) * (h > 0 ? 1.9 : 2.4), .8)));
        domeColors.set([mix.r, mix.g, mix.b], i * 3);
      }
      dome.attributes.color.needsUpdate = true;
    }

    const COLS = 56, ROWS = 36, seaGeometry = new THREE.BufferGeometry();
    const seaAt = new Float32Array((COLS + 1) * (ROWS + 1) * 3), seaTint = new Float32Array(seaAt.length), index = [];
    for (let k = 0; k <= ROWS; k++) for (let i = 0; i <= COLS; i++) {
      seaAt.set([(i / COLS - .5) * 320, 0, (k / ROWS - .5) * 220], (k * (COLS + 1) + i) * 3);
      if (i < COLS && k < ROWS) { const a = k * (COLS + 1) + i, b = a + COLS + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    seaGeometry.setIndex(index);
    seaGeometry.setAttribute('position', new THREE.BufferAttribute(seaAt, 3));
    seaGeometry.setAttribute('color', new THREE.BufferAttribute(seaTint, 3));
    const sea = new THREE.Mesh(seaGeometry, new THREE.MeshBasicMaterial({vertexColors: true}));
    sea.position.y = -22;
    sea.frustumCulled = false;
    scene.add(sea);
    const deep = new THREE.Color(), crest = new THREE.Color();
    function churn(time) {
      for (let v = 0; v < (COLS + 1) * (ROWS + 1); v++) {
        const x = seaAt[v * 3], z = seaAt[v * 3 + 2];
        const wave = Math.sin(x * .11 + time * .7) + Math.sin(z * .17 - time * .5) + Math.sin((x + z) * .071 + time * .9) + Math.sin((x - z * 1.7) * .13 - time * .4);
        const t = Math.pow(Math.max(0, Math.min(1, .5 + wave / 5)), 2.2);
        seaAt[v * 3 + 1] = wave * .9;
        seaTint.set([deep.r + (crest.r - deep.r) * t, deep.g + (crest.g - deep.g) * t, deep.b + (crest.b - deep.b) * t], v * 3);
      }
      seaGeometry.attributes.position.needsUpdate = seaGeometry.attributes.color.needsUpdate = true;
    }

    // ---------- the map: rebuilt whenever a different fortress is chosen ----------
    const heart = lit('#5ff2ff', .9), healthy = new THREE.Color('#5ff2ff'), dying = new THREE.Color('#ff2b4d');
    const bubble = light('#7fd8ff', .26);
    const padSkin = {floor: light('#ffe08a', .55), side: light('#8affc8', .55), drop: light('#ff9a7a', .6), mine: light('#ffd45c', .65)};
    const frost = solid('#c4f2ff', {transparent: true, opacity: .5, roughness: .03, metalness: .35, depthWrite: false});
    const wind = light('#d8f4ff', .45);
    const warnRed = light('#ff4a3d', .85), warnViolet = light('#c9a2ff', .85), fire = light('#ff7a1a', .75), core = light('#ffe27a', .9), zap = light('#efe6ff', .95);
    let world, movers, tiles, hazards, flags, gate, C, crystal, aura, shards, shields, pads, motes, spinners, flames, theme, warden, builtFor = null;
    const FRAME = [];
    const towers = new Map();   // "pad:kind" -> parts, made on first sight and reused until the map changes
    let materials = [];

    // One walkable slab: flagstones on top, brickwork under them, a glowing lip and rock hanging below.
    function slab(parent, s, look, decorate) {
      const w = s.x1 - s.x0, d = s.z1 - s.z0, x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2;
      mesh(shape.box, look.wall, parent, [x, s.y - .5, z], [w - .06, .72, d - .06]);
      const nx = Math.max(1, Math.round(w / 2.2)), nz = Math.max(1, Math.round(d / 2.2));
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++)
        mesh(shape.box, look.stone[(i * 2 + k + Math.round(s.y)) % 3], parent, [s.x0 + (i + .5) * w / nx, s.y - .09, s.z0 + (k + .5) * d / nz], [w / nx - .05, .18, d / nz - .05]);
      const lip = look.lips[s.y < 2 ? 0 : s.y < 4.4 ? 1 : 2];
      mesh(shape.box, lip, parent, [x, s.y - .22, s.z1], [w + .04, .13, .1]);
      for (const side of [s.x0, s.x1]) mesh(shape.box, lip, parent, [side, s.y - .22, z], [.1, .13, d + .04]);
      if (!decorate) return;
      // Hanging rock, a cluster of spikes per few units.
      const n = Math.max(1, Math.round(w / 2.6));
      for (let i = 0; i < n && w > 1.5; i++) {
        const h = .9 + (i * 7 + Math.round(w)) % 3 * .65;
        mesh(shape.keel, look.rock, parent, [s.x0 + (i + .5) * w / n, s.y - .86 - h / 2, z - .2], [w / n * .62, h, d * .36], false).rotation.x = Math.PI;
      }
      dress(parent, s, look, x, z, w, d);
    }
    // What makes each place itself.
    function dress(g, s, look, x, z, w, d) {
      const name = COURSE.theme, odd = i => (i * 13 + Math.round(s.x0 * 3 + s.z0)) % 7;
      const post = (px, color) => {
        mesh(shape.tube, iron, g, [px, s.y + .55, s.z0 + .22], [.07, 1.1, .07]);
        flames.push(mesh(shape.gem, lit(color, 1.4), g, [px, s.y + 1.25, s.z0 + .22], [.15, .26, .15], false));
        halo(g, [px, s.y + 1.25, s.z0 + .3], color, .9, .55);
      };
      if (w < 3 || s.y > 6.5) return;
      if (w >= 5) { post(s.x0 + .35, theme.accent); post(s.x1 - .35, theme.accent); }
      if (name === 'sky' && w >= 5) for (let px = s.x0 + 2.2; px < s.x1 - 1.5; px += 4.4) {
        mesh(shape.box, red, g, [px, s.y - .95, s.z1 + .02], [.8, 1.1, .06]);
        mesh(shape.cone, red, g, [px, s.y - 1.68, s.z1 + .02], [.4, .36, .05]).rotation.x = Math.PI;
        mesh(shape.gem, gold, g, [px, s.y - .9, s.z1 + .09], [.18, .24, .05]);
      }
      if (name === 'grove') for (let px = s.x0 + .5, i = 0; px < s.x1; px += .9, i++) {
        const len = .5 + odd(i) * .28;
        mesh(shape.box, look.leaf, g, [px, s.y - .25 - len / 2, s.z1 + .07], [.09, len, .05]);
        mesh(shape.gem, odd(i) === 3 ? lit('#ff8ad0', .7) : look.leaf, g, [px, s.y - .25 - len, s.z1 + .09], [.14, .2, .07]);
        if (odd(i) > 3) mesh(shape.rock, look.leaf, g, [px, s.y + .02, s.z0 + .25], [.28, .16, .22], false).rotation.y = i;
      }
      if (name === 'frost') {
        mesh(shape.box, white, g, [x, s.y + .03, s.z0 + .2], [w, .14, .42]);
        for (let px = s.x0 + .35, i = 0; px < s.x1; px += .55, i++)
          mesh(shape.cone, frost, g, [px, s.y - .34 - odd(i) * .06, s.z1 + .05], [.11, .2 + odd(i) * .13, .11]).rotation.x = Math.PI;
      }
      if (name === 'ember') for (let px = s.x0 + 1, i = 0; px < s.x1 - .5; px += 1.7, i++) {
        mesh(shape.box, fire, g, [px, s.y - .55 - odd(i) * .04, s.z1 - .01], [.07, .6, .04]).rotation.z = (odd(i) - 3) * .22;
        halo(g, [px, s.y - .6, s.z1 + .1], '#ff6a1a', .65, .35);
      }
      if (name === 'brass') {
        mesh(shape.tube, look.pipe, g, [x, s.y - .68, s.z1 + .02], [.14, w, .14]).rotation.z = Math.PI / 2;
        for (let px = s.x0 + 1.6, i = 0; px < s.x1 - 1; px += 4.2, i++) spinners.push({node: cog(g, px, s.y - 1.15, s.z1 + .05, .7, look.pipe), speed: i % 2 ? .7 : -.7});
      }
      if (name === 'storm' && w >= 5) for (const px of [s.x0 + 1.4, s.x1 - 1.4]) {
        mesh(shape.tube, steel, g, [px, s.y + 1, s.z0 + .15], [.04, 2, .04]);
        for (let i = 0; i < 3; i++) mesh(shape.ring, steel, g, [px, s.y + .9 + i * .32, s.z0 + .15], .2 - i * .04).rotation.x = Math.PI / 2;
        halo(g, [px, s.y + 2.05, s.z0 + .2], theme.lips[1], .55, .8);
      }
    }
    function cog(parent, x, y, z, size, material) {
      const g = group(parent, x, y, z);
      mesh(shape.ring, material, g, [0, 0, 0], size * .72);
      mesh(shape.tube, material, g, [0, 0, 0], [size * .2, .16, size * .2]).rotation.x = Math.PI / 2;
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU;
        mesh(shape.box, material, g, [Math.cos(a) * size * .86, Math.sin(a) * size * .86, 0], [size * .24, size * .22, .14]).rotation.z = a;
        if (i % 2) mesh(shape.box, material, g, [Math.cos(a) * size * .4, Math.sin(a) * size * .4, 0], [size * .66, size * .09, .1]).rotation.z = a;
      }
      return g;
    }
    // Far scenery: drifting islands and what grows on them.
    function island(g, x, y, z, size, look, i) {
      mesh(shape.keel, look.rock, g, [x, y - size, z], [size, size * 2, size], false).rotation.x = Math.PI;
      mesh(shape.tube, look.wall, g, [x, y + .2, z], [size, .4, size], false);
      const name = COURSE.theme;
      for (let k = 0; k < 3; k++) {
        const a = k * 2.3 + i, px = x + Math.cos(a) * size * .5, pz = z + Math.sin(a) * size * .5, h = size * (.5 + k * .2);
        if (name === 'grove' || name === 'frost') {
          mesh(shape.tube, wood, g, [px, y + .4 + h * .2, pz], [size * .07, h * .5, size * .07], false);
          for (let j = 0; j < 3; j++) mesh(shape.cone, j === 2 && name === 'frost' ? white : look.leaf, g, [px, y + .4 + h * (.45 + j * .35), pz], [size * (.34 - j * .08), h * .6, size * (.34 - j * .08)], false);
        } else if (name === 'brass') spinners.push({node: cog(g, px, y + h, pz, size * .5, look.pipe), speed: k % 2 ? .25 : -.3});
        else {
          mesh(shape.tube, look.wall, g, [px, y + .4 + h / 2, pz], [size * .14, h, size * .14], false);
          mesh(shape.cone, name === 'ember' ? look.rock : red, g, [px, y + .4 + h + size * .18, pz], [size * .22, size * .36, size * .22], false);
          halo(g, [px, y + .4 + h * .7, pz + size * .2], theme.accent, size * .25, .7);
        }
      }
    }

    function build() {
      if (world) scene.remove(world);
      for (const t of towers.values()) scene.remove(t.g);
      towers.clear();
      cards.clear();
      for (const material of materials) material.dispose();
      if (warden?.figure) removeFigure(warden.figure);
      world = new THREE.Group();
      scene.add(world);
      builtFor = COURSE.name;
      theme = THEMES[COURSE.theme] ?? THEMES.sky;
      flames = [];
      spinners = [];
      const look = {stone: theme.stone.map(ledge), wall: solid(theme.wall, {map: texture.brick}), rock: solid(theme.rock, {flatShading: true}),
        lips: theme.lips.map(c => lit(c, .65)), leaf: solid(COURSE.theme === 'frost' ? '#3f7a78' : '#4f9a3c'), pipe: solid('#d29a4a', {metalness: .55, roughness: .4}),
        plank: solid(theme.plank, {map: texture.plank})};
      materials = [...look.stone, look.wall, look.rock, ...look.lips, look.leaf, look.pipe, look.plank];

      scene.background.set(theme.fog);
      scene.fog.color.set(theme.fog);
      sun.color.set(theme.sun[0]);
      sun.intensity = theme.sun[1];
      hemi.color.set(theme.hemi[0]);
      hemi.groundColor.set(theme.hemi[1]);
      rim.color.set(theme.lips[2]);
      paintSky(theme.sky);
      deep.set(theme.sea[0]);
      crest.set(theme.sea[1]);
      churn(0);

      // Sun or moon, and stars.
      halo(world, [-70, -2, -190], theme.orb[0], theme.orb[1] * 2.4, .55);
      halo(world, [-70, -2, -189], theme.orb[0], theme.orb[1] * .55, .99);
      for (const m of cards) m.material.fog = false;
      if (theme.stars) points(theme.stars, Object.assign(dot('#e8ecff'), {size: 1.6, fog: false}), world,
        () => [(rand() - .5) * 520, rand() * 80 - 25, -150 - rand() * 120]);

      // ---------- the fortress ----------
      for (const s of COURSE.solids) slab(world, s, look, true);
      for (const s of COURSE.solids) if (s.ice) {
        mesh(shape.box, frost, world, [(s.x0 + s.x1) / 2, s.y + .02, (s.z0 + s.z1) / 2], [s.x1 - s.x0 - .2, .04, s.z1 - s.z0 - .2]);
        for (let x = s.x0 + 1; x < s.x1 - .5; x += 1.6) mesh(shape.box, wind, world, [x, s.y + .06, (s.z0 + s.z1) / 2], [.1, .01, (s.z1 - s.z0) * .5]).rotation.y = .8;
      }
      // Perches for the side towers.
      for (const p of COURSE.pads) if (p.type === 'side') {
        mesh(shape.tube, look.wall, world, [p.x, p.y - .25, p.z], [1.05, .5, 1.05]);
        mesh(shape.ring, look.lips[p.y < 2 ? 0 : p.y < 4.4 ? 1 : 2], world, [p.x, p.y - .06, p.z], 1.02).rotation.x = Math.PI / 2;
        mesh(shape.keel, look.rock, world, [p.x, p.y - 1.3, p.z], [.95, 1.6, .95], false).rotation.x = Math.PI;
      }
      // Scenery: islands near and far, loose rubble, low cloud.
      [[-44, -9, -26, 5.5], [43, -6, -34, 6.5], [-22, -12, -52, 8], [16, -10, -60, 7], [-52, -16, 10, 6], [53, -15, 4, 5], [1, -18, -44, 4]]
        .forEach(([x, y, z, size], i) => island(world, x, y, z, size, look, i));
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4;
        mesh(shape.rock, look.rock, world, [Math.cos(a) * (14 + i * 1.5), -10 - (i * 5) % 11, Math.sin(a) * (9 + i)], .5 + i % 4 * .4, false).rotation.set(a, i, 0);
      }
      for (let i = 0; i < 18; i++) halo(world, [(i % 6 - 2.5) * 22 + rand() * 10, -15 - rand() * 4, -48 + (i / 6 | 0) * 26 + rand() * 8], theme.sea[1], 9 + rand() * 8, .16);

      // Motes drifting through the air: embers, snow, rain, fireflies.
      motes = points(COURSE.theme === 'storm' ? 500 : 260, Object.assign(dot(theme.mote[0]), {size: theme.mote[2]}), world,
        () => [(rand() - .5) * 60, rand() * 24 - 6, (rand() - .5) * 40]);

      movers = COURSE.movers.map(m => {
        const g = group(world), w = m.x1 - m.x0, d = m.z1 - m.z0, color = m.move.axis === 'y' ? '#ff7ad9' : '#55e6ff', trim = lit(color, 1);
        mesh(shape.box, look.plank, g, [0, -.2, 0], [w, .4, d]);
        for (const z of [-1, 1]) mesh(shape.box, iron, g, [0, -.2, z * (d / 2 - .25)], [w + .08, .46, .18]);
        for (const z of [-1, 1]) mesh(shape.box, trim, g, [0, -.02, z * (d / 2 - .06)], [w, .1, .14]);
        for (const x of [-1, 1]) mesh(shape.box, trim, g, [x * (w / 2 - .06), -.02, 0], [.14, .1, d]);
        mesh(shape.gem, trim, g, [0, -.85, 0], [.4, .65, .4]);
        mesh(shape.ring, iron, g, [0, -.85, 0], .55).rotation.x = Math.PI / 2;
        halo(g, [0, -.85, 0], color, 1.5, .6);
        return g;
      });

      tiles = COURSE.tiles.map(t => {
        const w = t.x1 - t.x0, d = t.z1 - t.z0, g = group(world);
        slab(g, {x0: -w / 2 + .04, x1: w / 2 - .04, z0: -d / 2, z1: d / 2, y: 0}, look, false);
        for (const [x, turn, len] of [[-.4, .5, .9], [.3, -.7, 1.2], [.1, 1.4, .7]]) mesh(shape.box, dark, g, [x, .005, x], [len, .02, .06]).rotation.y = turn;
        mesh(shape.keel, look.rock, g, [0, -1.1, 0], [w * .28, .9, d * .22], false).rotation.x = Math.PI;
        return g;
      });

      hazards = COURSE.hazards.map(h => {
        if (h.type === 'gust') {
          const g = group(world, (h.x0 + h.x1) / 2, h.y, (h.z0 + h.z1) / 2);
          for (let x = h.x0 + 1; x < h.x1; x += 2.4) {
            const vane = group(world, x, h.y, h.dir > 0 ? h.z0 + .2 : h.z1 - .2);
            mesh(shape.tube, iron, vane, [0, .5, 0], [.05, 1, .05]);
            mesh(shape.cone, red, vane, [0, 1.05, h.dir * .35], [.16, .7, .16]).rotation.x = h.dir * Math.PI / 2;
          }
          return {g, streaks: Array.from({length: 26}, () => mesh(shape.box, wind, g, [0, 0, 0], [.06, .06, 1.1]))};
        }
        const g = group(world, h.x, h.y, h.z);
        if (h.type === 'saw') {
          mesh(shape.box, dark, world, [h.x, h.y + .02, h.z], [.3, .04, h.amp * 2 + 1]);
          const blade = group(g, 0, .45, 0);
          blade.scale.setScalar(1.15);
          const wheel = group(blade);
          mesh(shape.tube, steel, wheel, [0, 0, 0], [.62, .09, .62]).rotation.x = Math.PI / 2;
          mesh(shape.tube, red, wheel, [0, 0, 0], [.2, .14, .2]).rotation.x = Math.PI / 2;
          for (let i = 0; i < 12; i++) {
            const a = i / 12 * TAU, tooth = mesh(shape.cone, steel, wheel, [Math.cos(a) * .74, Math.sin(a) * .74, 0], [.13, .3, .05]);
            tooth.rotation.z = a - Math.PI / 2 - .5;
          }
          halo(g, [0, .4, 0], '#ff5a3d', 1.2, .45);
          return {g, wheel};
        }
        const bolts = h.type === 'bolt', mark = bolts ? warnViolet : warnRed;
        flat(shape.disc, dark, g, [0, .025, 0], h.r * .8);
        const rest = flat(shape.halo, bolts ? look.lips[2] : look.lips[0], g, [0, .05, 0], h.r * .8);
        const ring = flat(shape.halo, mark, g, [0, .09, 0], h.r);
        const fill = flat(shape.disc, light(bolts ? '#c9a2ff' : '#ff7a1a', .35), g, [0, .07, 0], h.r);
        const strike = group(g);
        if (bolts) {
          let x = 0, y = 0;
          for (let i = 0; i < 9; i++) {
            const nx = i === 8 ? 0 : (rand() - .5) * 2.2, ny = y + 2.4, seg = mesh(shape.box, zap, strike, [(x + nx) / 2, (y + ny) / 2, 0], [.16, Math.hypot(nx - x, 2.4), .16]);
            seg.rotation.z = Math.atan2(x - nx, 2.4);
            x = nx; y = ny;
          }
          mesh(shape.tube, light('#c9a2ff', .45), strike, [0, 6, 0], [h.r * .45, 12, h.r * .45]);
        } else {
          mesh(shape.cone, fire, strike, [0, 1.5, 0], [h.r * .8, 3, h.r * .8]);
          mesh(shape.cone, core, strike, [0, 1.05, 0], [h.r * .42, 2.1, h.r * .42]);
          mesh(shape.tube, iron, g, [0, .05, 0], [h.r * .5, .1, h.r * .5]);
        }
        const flare = halo(g, [0, 1.2, .3], bolts ? '#c9a2ff' : '#ff8a2a', 3.2, .8);
        return {g, rest, ring, fill, strike, flare};
      });

      flags = COURSE.checkpoints.map((c, i) => {
        const at = [c.x - 1.6 * COURSE.face, c.y, c.z - 1.3];
        mesh(shape.tube, iron, world, [at[0], at[1] + 1.2, at[2]], [.07, 2.4, .07]);
        mesh(shape.ball, gold, world, [at[0], at[1] + 2.45, at[2]], .14);
        const flag = group(world, at[0], at[1] + 2, at[2]);
        return {flag, cloth: [mesh(shape.box, white, flag, [.45, 0, 0], [.85, .55, .06]), mesh(shape.cone, white, flag, [1.02, 0, 0], [.27, .35, .04])], lip: look.lips[c.y < 2 ? 0 : c.y < 4.4 ? 1 : 2], home: i === 0};
      });
      for (const f of flags) f.cloth[1].rotation.z = -Math.PI / 2;

      gate = group(world, COURSE.gate.x + .5 * COURSE.face, 0, COURSE.gate.z);
      for (let z = -2.4; z <= 2.4; z += .6) {
        mesh(shape.tube, iron, gate, [0, 1.15, z], [.08, 2.3, .08]);
        mesh(shape.cone, gold, gate, [0, 2.45, z], [.13, .3, .13]);
      }
      for (const y of [.5, 1.7]) mesh(shape.box, iron, gate, [0, y, 0], [.14, .14, 5]);
      for (const z of [COURSE.gate.z - 2.7, COURSE.gate.z + 2.7]) {
        mesh(shape.box, look.wall, world, [gate.position.x, 1.3, z], [.8, 3, .6]);
        mesh(shape.box, look.stone[2], world, [gate.position.x, 2.9, z], [1, .24, .8]);
        flames.push(mesh(shape.gem, look.lips[1], world, [gate.position.x, 3.35, z], [.25, .4, .25]));
        halo(world, [gate.position.x, 3.35, z + .1], theme.lips[1], 1, .6);
      }

      // ---------- the keep, its crystal and whoever is defending it ----------
      C = COURSE.crystal;
      const keep = COURSE.solids.find(s => s.y === C.y && C.x > s.x0 && C.x < s.x1) ?? COURSE.solids[0];
      const back = keep.z0 + .5, mid = (keep.x0 + keep.x1) / 2, wide = keep.x1 - keep.x0;
      for (const [x, z, h] of [[keep.x0 + .5, back, 3.4], [keep.x1 - .5, back, 3.4]]) {
        mesh(shape.tube, look.wall, world, [x, C.y + h / 2, z], [.65, h, .65]);
        mesh(shape.tube, look.stone[2], world, [x, C.y + h, z], [.8, .24, .8]);
        mesh(shape.cone, red, world, [x, C.y + h + .85, z], [.95, 1.5, .95]);
        mesh(shape.ball, gold, world, [x, C.y + h + 1.65, z], .14);
        mesh(shape.box, lit('#ffd98a', 1.2), world, [x, C.y + h - .9, z + .65], [.22, .5, .05]);
        halo(world, [x, C.y + h - .9, z + .75], '#ffd98a', .8, .5);
      }
      mesh(shape.box, look.wall, world, [mid, C.y + .65, back - .25], [wide - 1.6, 1.3, .4]);
      for (let x = keep.x0 + 1.6; x < keep.x1 - 1.3; x += 1.2) mesh(shape.box, look.stone[2], world, [x, C.y + 1.5, back - .25], [.65, .42, .5]);
      warden = {at: [C.x, C.y + 1.72, back - .25], figure: null};
      mesh(shape.tube, look.stone[0], world, [C.x, C.y + .12, C.z], [1.25, .24, 1.25]);
      flat(shape.halo, look.lips[2], world, [C.x, C.y + .26, C.z], 1.5);
      crystal = mesh(shape.gem, heart, world, [C.x, C.y + 1.7, C.z], [.8, 1.3, .8]);
      aura = halo(world, [C.x, C.y + 1.7, C.z], '#5ff2ff', 3.4, .5);
      aura.material = light('#5ff2ff', .5, {map: texture.dot});
      materials.push(aura.material);
      shards = Array.from({length: 12}, () => mesh(shape.gem, heart, world, [0, 0, 0], [.14, .28, .14]));

      shields = COURSE.shields.map(s => {
        const g = group(world, s.x, s.y, s.z), spin = group(g);
        mesh(shape.gem, lit('#6fc8ff', .9), spin, [0, .9, 0], [.38, .5, .18]);
        mesh(shape.ring, gold, spin, [0, .9, 0], .6, false);
        halo(g, [0, .9, 0], '#6fc8ff', 1.2, .55);
        return {g, spin};
      });

      // ---------- pads ----------
      pads = COURSE.pads.map(p => {
        const g = group(world, p.x, p.y + .05, p.z);
        flat(shape.halo, padSkin[p.type], g, [0, 0, 0], .85);
        mesh(shape.box, padSkin[p.type], g, [0, 0, 0], [.55, .02, .11]);
        mesh(shape.box, padSkin[p.type], g, [0, 0, 0], [.11, .02, .55]);
        return g;
      });

      FRAME.length = 0;
      for (const x of [-21.4, 21.4]) FRAME.push([x, -.5, 12.5], [x, 0, 4], [x, 4.8, -10], [x, 6, -4]);
      for (const x of [keep.x0, keep.x1]) FRAME.push([x, C.y + 4.4, keep.z0]);
    }

    const pick = group();
    const pickRing = flat(shape.halo, glow('#ffffff', .95), pick, [0, .08, 0], 1.2);
    const pickGem = mesh(shape.gem, lit('#ffffff', .8), pick, [0, 2, 0], [.3, .5, .3], false);
    const reach = flat(shape.halo, glow('#ffffff', .25), pick, [0, .1, 0]);
    const lane = mesh(shape.box, glow('#ffffff', .12), pick);
    let picked = null, pickedKind = null;

    // ---------- towers ----------
    const slick = solid('#aee8ff', {transparent: true, opacity: .65, roughness: .05, metalness: .2, depthWrite: false});
    const plinth = solid('#77708f'), muzzle = light('#ffb45a', .8);
    const MAKE = {
      cannon(g) {
        mesh(shape.tube, plinth, g, [0, .15, 0], [.9, .3, .9]);
        mesh(shape.tube, iron, g, [0, .5, 0], [.65, .45, .65]);
        mesh(shape.ring, gold, g, [0, .72, 0], .66).rotation.x = Math.PI / 2;
        const turret = group(g, 0, 1.05, 0), barrel = group(turret);
        mesh(shape.ball, dark, turret, [0, 0, 0], .56);
        mesh(shape.ball, ink, turret, [0, 0, 0], .61, false);
        for (const x of [-.55, .55]) mesh(shape.ring, wood, turret, [x, -.2, -.1], .36).rotation.y = Math.PI / 2;
        mesh(shape.tube, dark, barrel, [0, .1, .7], [.3, 1.35, .3]).rotation.x = Math.PI / 2;
        for (const z of [.6, 1.36]) mesh(shape.ring, gold, barrel, [0, .1, z], .32);
        const flare = mesh(shape.ball, muzzle, barrel, [0, .1, 1.55], .3, false);
        return {turret, barrel, flare};
      },
      fan(g) {
        mesh(shape.tube, plinth, g, [0, .12, 0], [.6, .24, .6]);
        mesh(shape.box, iron, g, [0, .5, 0], [.35, .8, .35]);
        mesh(shape.ring, white, g, [0, 1.35, 0], .98);
        mesh(shape.ring, gold, g, [0, 1.35, -.12], .86);
        const blades = group(g, 0, 1.35, 0);
        for (let i = 0; i < 5; i++) {
          const arm = group(blades);
          arm.rotation.z = i / 5 * TAU;
          mesh(shape.box, lit('#35d0b0', .4), arm, [0, .47, 0], [.36, .8, .07]).rotation.y = .55;
        }
        mesh(shape.ball, gold, blades, [0, 0, .1], .2);
        const gusts = Array.from({length: 12}, () => mesh(shape.box, wind, g, [0, 0, 0], [.07, .07, .9]));
        return {blades, gusts};
      },
      hammer(g) {
        for (const x of [-1.5, 1.5]) {
          mesh(shape.box, plinth, g, [x, .2, 0], [.6, .4, .7]);
          mesh(shape.box, wood, g, [x, 2.35, 0], [.3, 4.4, .3]);
          mesh(shape.cone, gold, g, [x, 4.9, 0], [.22, .45, .22]);
        }
        mesh(shape.box, wood, g, [0, 4.55, 0], [3.5, .34, .42]);
        const arm = group(g, 0, 4.4, 0);
        mesh(shape.tube, iron, arm, [0, -1.75, 0], [.12, 3.5, .12]);
        mesh(shape.tube, dark, arm, [0, -3.5, 0], [.75, 1.6, .75]).rotation.x = Math.PI / 2;
        mesh(shape.tube, ink, arm, [0, -3.5, 0], [.81, 1.66, .81], false).rotation.x = Math.PI / 2;
        for (const z of [-.6, .6]) mesh(shape.ring, red, arm, [0, -3.5, z], .77);
        for (const z of [-.95, .95]) mesh(shape.cone, steel, arm, [0, -3.5, z], [.45, .4, .45]).rotation.x = Math.sign(z) * Math.PI / 2;
        return {arm};
      },
      spikes(g) {
        mesh(shape.box, iron, g, [0, .04, 0], [1.95, .08, 1.95]);
        for (const [x, z, w, d] of [[0, .92, 1.95, .1], [0, -.92, 1.95, .1], [.92, 0, .1, 1.95], [-.92, 0, .1, 1.95]]) mesh(shape.box, red, g, [x, .11, z], [w, .08, d]);
        const teeth = group(g);
        for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) mesh(shape.cone, steel, teeth, [x * .55, .48, z * .55], [.19, .9, .19]);
        return {teeth};
      },
      spring(g) {
        mesh(shape.box, iron, g, [0, .03, 0], [1.9, .06, 1.9]);
        const coils = [0, 1, 2].map(() => { const c = mesh(shape.ring, steel, g, [0, .1, 0], .55); c.rotation.x = Math.PI / 2; return c; });
        const plate = group(g, 0, .16, 0);
        mesh(shape.tube, red, plate, [0, 0, 0], [.8, .12, .8]);
        mesh(shape.ring, white, plate, [0, .07, 0], .5).rotation.x = Math.PI / 2;
        return {coils, plate};
      },
      ice(g) {
        const sheet = group(g);
        flat(shape.disc, slick, sheet, [0, .03, 0]);
        flat(shape.halo, wind, sheet, [0, .045, 0], .9);
        for (let i = 0; i < 9; i++) mesh(shape.gem, slick, sheet, [Math.cos(i * 2.4) * .82, .08, Math.sin(i * 2.4) * .82], [.08, .2 + i % 3 * .05, .08]);
        return {sheet};
      },
      mine(g) {
        mesh(shape.box, plinth, g, [0, .12, 0], [1.75, .24, 1.75]);
        mesh(shape.box, wood, g, [-.5, .68, 0], [.13, 1.15, .13]);
        mesh(shape.box, wood, g, [.5, .68, 0], [.13, 1.15, .13]);
        mesh(shape.box, wood, g, [0, 1.3, 0], [1.2, .13, .16]);
        mesh(shape.cone, red, g, [0, 1.6, 0], [.85, .4, .5]);
        const wheel = group(g, 0, .78, 0);
        mesh(shape.ring, gold, wheel, [0, 0, 0], .42);
        for (let i = 0; i < 4; i++) mesh(shape.box, gold, wheel, [0, 0, 0], [.05, .8, .05]).rotation.z = i * Math.PI / 4;
        const nuggets = [[-.42, .38, .52], [.1, .38, .62], [.52, .38, .45], [0, .58, .55]].map(([x, y, z]) => mesh(shape.gem, gold, g, [x, y, z], [.2, .26, .2]));
        return {wheel, nuggets};
      },
      boulder(g) {
        const chute = group(g);
        for (const z of [-1.35, 1.35]) {
          mesh(shape.box, wood, chute, [-.5, 1.6, z], [.28, 3.2, .28]);
          mesh(shape.cone, red, chute, [-.5, 3.45, z], [.26, .5, .26]);
          mesh(shape.box, iron, chute, [-.2, 2.15, z * .85], [2.4, .5, .14]).rotation.z = -.28;
        }
        mesh(shape.box, wood, chute, [-.2, 1.9, 0], [2.4, .16, 2.3]).rotation.z = -.28;
        return {chute};
      },
    };
    function tower(t) {
      const key = t.pad + ':' + t.kind;
      let parts = towers.get(key);
      if (!parts) {
        const g = group(scene, t.x, t.y, t.z);
        parts = {g, kick: 0, ...MAKE[t.kind](g)};
        parts.pips = [0, 1, 2].map(i => mesh(shape.gem, gold, g, [(i - 1) * .38, .24, t.kind === 'hammer' ? .5 : 1.1], [.14, .22, .14]));
        towers.set(key, parts);
      }
      return parts;
    }
    function poseTower(t, p, dt) {
      p.g.visible = true;
      p.pips.forEach((pip, i) => { pip.visible = i < t.level; });
      p.kick = Math.max(0, p.kick - dt * 3);
      if (t.kind === 'cannon') {
        p.turret.rotation.y = t.angle || (t.dir < 0 ? Math.PI : 0);
        p.barrel.position.z = -p.kick * .4;
        p.flare.visible = p.kick > .6;
      } else if (t.kind === 'fan') {
        p.g.rotation.y = t.dir < 0 ? Math.PI : 0;
        p.blades.rotation.z = clock * (6 + t.level * 3);
        const half = 1.2 + t.level * .45;
        p.gusts.forEach((gust, i) => gust.position.set(Math.sin(i * 7.3) * half, .5 + (i * .37) % 1.5, .5 + (clock * (.7 + t.level * .15) + i / 12) % 1 * 8));
      } else if (t.kind === 'hammer') p.arm.rotation.x = -t.angle;
      else if (t.kind === 'spikes') p.teeth.scale.y = t.armed > 0 ? 1 : t.fuse ? .35 : .08;
      else if (t.kind === 'spring') {
        const up = t.armed > 0 ? 1.1 : 0;
        p.plate.position.y = .16 + up;
        p.coils.forEach((coil, i) => { coil.position.y = .08 + (up + .06) * i / 3; });
      } else if (t.kind === 'ice') p.sheet.scale.set(1.8 + t.level * .5, 1, 1.8 + t.level * .5);
      else if (t.kind === 'mine') {
        p.wheel.rotation.z = clock * (1 + t.level);
        p.g.position.x = t.x + (t.wreck ? Math.sin(clock * 60) * .06 * t.wreck : 0);
        p.nuggets.forEach((n, i) => { n.visible = i <= t.level; });
      } else if (t.kind === 'boulder') {
        p.chute.rotation.y = t.dir < 0 ? Math.PI : 0;
        p.chute.position.y = still ? 0 : Math.sin(p.kick * 30) * p.kick * .12;
      }
    }

    // ---------- balls and meteors (pooled) ----------
    const pool = make => { const items = []; return {items, get: i => items[i] ??= make()}; };
    const balls = pool(() => { const m = mesh(shape.ball, dark, scene, [0, 0, 0], .42); mesh(shape.ring, gold, m, [0, 0, 0], .98); mesh(shape.ball, ink, m, [0, 0, 0], 1.14, false); return m; });
    const boulders = pool(() => { const m = mesh(shape.rock, solid('#a08674', {flatShading: true}), scene, [0, 0, 0], 1.1); mesh(shape.rock, ink, m, [0, 0, 0], 1.08, false); return m; });
    const scorch = light('#ff7a2a', .35), ember = lit('#ff7a2a', 1.1);
    const meteors = pool(() => {
      const g = group();
      return {g, ring: flat(shape.blast, warnRed, g, [0, .11, 0]), core: flat(shape.disc, scorch, g, [0, .09, 0]), rock: mesh(shape.rock, ember, g, [0, 0, 0], .8),
        fire: mesh(shape.ball, fire, g, [0, 0, 0], 1.2, false)};
    });

    // ---------- runners ----------
    const paints = new Map(), shade = new THREE.MeshBasicMaterial({color: '#05030d', transparent: true, opacity: .45, depthWrite: false});
    const paint = color => {
      if (!paints.has(color)) paints.set(color, {skin: solid(color, {roughness: .45, emissive: color, emissiveIntensity: .25}), deep: solid(new THREE.Color(color).multiplyScalar(.45)), mark: glow(color, .9)});
      return paints.get(color);
    };
    const face = solid('#ffd9b8', {emissive: '#ffd9b8', emissiveIntensity: .18});
    const figures = new Map(), colours = new Map(), spare = ['#ff5d73', '#4fd1ff', '#ffd23f', '#7dff7a', '#c98bff', '#ff9a3d', '#ff7fd0', '#5cffd0'];
    // A part with its outline.
    const inked = (geometry, material, parent, at, size, edge = 1.14) => {
      const m = mesh(geometry, material, parent, at, size);
      mesh(geometry, ink, m, [0, 0, 0], edge, false);
      return m;
    };
    const HATS = [
      (g, p) => { for (const x of [-1, 1]) mesh(shape.cone, white, g, [x * .27, .24, 0], [.08, .28, .08]).rotation.z = -x * .7; },   // horns
      (g, p) => { mesh(shape.box, red, g, [0, .34, -.04], [.07, .34, .3]); },                                                        // crest
      (g, p) => { mesh(shape.cone, p.deep, g, [0, .47, 0], [.27, .46, .27]); mesh(shape.ball, gold, g, [0, .72, 0], .07); },       // pointed cap
      (g, p) => { mesh(shape.tube, gold, g, [0, .27, 0], [.24, .08, .24]); for (let i = 0; i < 4; i++) mesh(shape.cone, gold, g, [Math.cos(i * 1.57) * .2, .37, Math.sin(i * 1.57) * .2], [.07, .16, .07]); },  // circlet
    ];
    function figure(color, style = 0) {
      const colors = paint(color), {skin, deep, mark} = colors;
      const g = group(), tumble = group(g, 0, .65, 0), body = group(tumble, 0, -.65, 0);
      inked(shape.body, skin, body, [0, .66, 0], 1);
      mesh(shape.tube, dark, body, [0, .54, 0], [.34, .09, .34]);
      mesh(shape.gem, gold, body, [0, .54, .34], [.09, .1, .05]);
      const head = group(body, 0, 1.28, 0);
      inked(shape.ball, face, head, [0, 0, 0], .34);
      inked(shape.ball, skin, head, [0, .07, -.05], [.37, .33, .36], 1.1);
      mesh(shape.ball, face, head, [0, -.04, .07], [.29, .25, .29]);
      for (const x of [-.11, .11]) {
        mesh(shape.ball, white, head, [x, .01, .31], [.085, .1, .05]);
        mesh(shape.ball, dark, head, [x, 0, .355], [.048, .062, .03]);
        mesh(shape.ball, white, head, [x + .018, .025, .385], .016);
      }
      HATS[style % HATS.length](head, colors);
      const cape = group(body, 0, .98, -.3);
      mesh(shape.box, deep, cape, [0, -.34, -.02], [.56, .72, .05]);
      const limb = (x, y, length, end, size) => { const j = group(body, x, y, 0); mesh(shape.box, skin, j, [0, -length / 2, 0], [.15, length, .17]); inked(shape.ball, end, j, [0, -length, .04], size, 1.2); return j; };
      const legs = [limb(-.17, .4, .32, dark, [.13, .11, .18]), limb(.17, .4, .32, dark, [.13, .11, .18])];
      const arms = [limb(-.42, .94, .4, face, .11), limb(.42, .94, .4, face, .11)];
      const guard = mesh(shape.ball, bubble, g, [0, .8, 0], 1.05, false);
      // Where they would land: the main cue for judging a jump.
      const drop = group();
      flat(shape.disc, shade, drop, [0, 0, 0], .45);
      flat(shape.halo, mark, drop, [0, .01, 0], .68);
      return {color, style, g, tumble, body, legs, arms, cape, guard, drop, step: 0, squash: 0};
    }
    function removeFigure(f) { scene.remove(f.g, f.drop); }
    function poseRunner(f, r, state, dt) {
      const down = r.down > 0, speed = Math.hypot(r.vx, r.vz), air = !r.ground;
      f.g.visible = !down || r.down > 1.2;
      f.g.position.set(r.x, r.y, r.z);
      f.g.rotation.y = r.dir;
      f.step += speed * dt * 1.7;
      f.squash = Math.max(0, f.squash - dt * 5);
      f.tumble.rotation.x = down ? (2 - r.down) * 12 : r.diving ? 1.4 : r.stun > 0 ? -.5 : speed > 1 ? .12 : 0;
      f.tumble.rotation.z = down ? (2 - r.down) * 7 : 0;
      f.body.scale.set(1 + f.squash * .25, 1 - f.squash * .35, 1 + f.squash * .25);
      f.body.position.y = -.65 - f.squash * .1;
      const swing = !air && speed > .6 ? Math.sin(f.step) * .9 : 0;
      f.legs.forEach((leg, i) => { leg.rotation.x = r.diving ? .2 : air ? (i ? .7 : -.4) : i ? swing : -swing; });
      f.arms.forEach((arm, i) => {
        arm.rotation.x = r.diving ? -2.9 : air ? -2.2 : i ? -swing : swing;
        arm.rotation.z = (i ? 1 : -1) * (down ? 2 : .18);
      });
      f.cape.rotation.x = Math.min(1.3, speed * .14 + (air ? .35 : 0)) + (still ? 0 : Math.sin(clock * 9 + f.step) * .09 * Math.min(1, speed));
      f.body.visible = down || !(r.safe > 0) || Math.floor(clock * 12) % 2 === 0;
      f.guard.visible = Boolean(r.shield);
      let floor = -Infinity;
      for (const list of [COURSE.solids, state.movers, state.tiles]) for (const s of list)
        if (!s.gone && r.x > s.x0 - .2 && r.x < s.x1 + .2 && r.z > s.z0 - .2 && r.z < s.z1 + .2 && s.y <= r.y + .15 && s.y > floor) floor = s.y;
      f.drop.visible = !down && floor > -Infinity;
      if (f.drop.visible) f.drop.position.set(r.x, floor + .06, r.z);
    }

    // ---------- sparks ----------
    const MAX = 900, positions = new Float32Array(MAX * 3).fill(-999), colors = new Float32Array(MAX * 3);
    const speeds = Array.from({length: MAX}, () => ({x: 0, y: 0, z: 0, life: 0}));
    const sparkGeometry = new THREE.BufferGeometry();
    sparkGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    sparkGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const sparks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({size: .55, map: texture.dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
    sparks.frustumCulled = false;
    scene.add(sparks);
    const tint = new THREE.Color();
    let next = 0, shake = 0, flash = 0, clock = 0, shown = null;
    function burst(x, y, z, hue, count = 20, force = 4) {
      tint.set(hue);
      for (let i = 0; i < (still ? count / 3 : count); i++) {
        const k = next = (next + 1) % MAX, a = Math.random() * TAU, v = Math.random() * force;
        positions.set([x, y, z], k * 3);
        colors.set([tint.r, tint.g, tint.b], k * 3);
        Object.assign(speeds[k], {x: Math.cos(a) * v, z: Math.sin(a) * v, y: Math.random() * force * 1.2, life: .35 + Math.random() * .7});
      }
    }
    const jolt = amount => { if (!still) shake = Math.max(shake, amount); };

    function fx(e, state) {
      const r = e.runner, f = r && figures.get(r.id), color = f?.color ?? '#ffffff';
      if (e.type === 'jump') burst(r.x, r.y + .1, r.z, '#8a86b0', 8, 2);
      else if (e.type === 'dive') burst(r.x, r.y + .7, r.z, color, 12, 2.5);
      else if (e.type === 'land') { if (f) f.squash = 1; burst(r.x, r.y + .1, r.z, '#b8b0d8', 14, 3); }
      else if (e.type === 'hurt') { burst(r.x, r.y + .8, r.z, color, 24, 5); jolt(.2); }
      else if (e.type === 'ko') { burst(e.x, e.y + .8, e.z, color, 60, 7); burst(e.x, e.y + .8, e.z, '#ffffff', 20, 4); jolt(.35); }
      else if (e.type === 'block') burst(r.x, r.y + .8, r.z, '#7fd8ff', 40, 5);
      else if (e.type === 'shield') burst(r.x, r.y + 1, r.z, '#7fd8ff', 30, 3);
      else if (e.type === 'checkpoint') burst(r.x, r.y + 1.2, r.z, '#ffe27a', 40, 4);
      else if (e.type === 'strike') { burst(C.x, C.y + 1.7, C.z, '#5ff2ff', 90, 9); burst(C.x, C.y + 1.7, C.z, '#ff4a6a', 40, 6); flash = 1; jolt(.6); }
      else if (e.type === 'jet') burst(e.x, e.y + .5, e.z, '#ff9a2a', 34, 4);
      else if (e.type === 'bolt') { burst(e.x, e.y + .3, e.z, '#d8c4ff', 50, 7); jolt(.22); }
      else if (e.type === 'crumble') { burst(e.x, e.y - .2, e.z, theme.stone[0], 34, 3); jolt(.1); }
      else if (e.type === 'wreck') { const p = COURSE.pads[e.pad]; burst(p.x, p.y + .8, p.z, '#ffc84a', 50, 6); jolt(.3); }
      else if (e.type === 'meteorCall') burst(e.x, e.y + .2, e.z, '#ff7a2a', 20, 3);
      else if (e.type === 'meteor') { burst(e.x, e.y + .3, e.z, '#ff7a2a', 90, 9); burst(e.x, e.y + .3, e.z, '#ffe08a', 30, 5); jolt(.7); }
      else if (e.type === 'over') { for (let i = 0; i < 6; i++) burst(C.x - Math.sign(C.x) * i * 6, C.y + 2, C.z + i * 3, e.winner === 'runners' ? spare[i] : '#ffc84a', 80, 9); jolt(.5); }
      else if (e.pad !== undefined && !e.hidden) {
        const p = COURSE.pads[e.pad], t = state && sim.towerAt(state, e.pad);
        if (t && !t.seen) return;
        const parts = t && tower(t);
        if (parts && (e.type === 'fire' || e.type === 'boulder')) parts.kick = 1;
        if (e.type === 'fire') burst(p.x, p.y + 1.2, p.z, '#ffb45a', 18, 3);
        else if (e.type === 'boulder') { burst(p.x, p.y + 2.5, p.z, '#b09580', 30, 4); jolt(.25); }
        else if (e.type === 'snap') { burst(p.x, p.y + .5, p.z, '#ff6a6a', 26, 4); jolt(.2); }
        else if (e.type === 'click') burst(p.x, p.y + .2, p.z, '#ffffff', 8, 2);
        else burst(p.x, p.y + .6, p.z, e.type === 'sell' ? '#ffc84a' : e.type === 'upgrade' ? '#8affc8' : '#d8d0ff', 30, 3.5);
      }
    }

    // ---------- camera ----------
    // Points that must stay on screen: path edges, side perches, the keep's roofs.
    const eye = new THREE.Vector3(), look = new THREE.Vector3(), wantEye = new THREE.Vector3(), wantLook = new THREE.Vector3();
    const HOME = [0, 2, 0], PITCH = .78;
    let width = 1, height = 1;
    // The closest distance, seen from `yaw`, that fits FRAME and leaves headroom for the HUD.
    function frame(yaw) {
      const s = Math.sin(yaw), c = Math.cos(yaw), sp = Math.sin(PITCH), cp = Math.cos(PITCH);
      const tanV = Math.tan(camera.fov * Math.PI / 360), tanH = tanV * camera.aspect;
      const seen = FRAME.map(([px, py, pz]) => {
        const x = px - HOME[0], y = py - HOME[1], z = pz - HOME[2];
        return {x: x * c - z * s, y: y * cp - (x * s + z * c) * sp, deep: -y * sp - (x * s + z * c) * cp};
      });
      let near = 10, far = 800, lift = 0;
      for (let i = 0; i < 30; i++) {
        const d = (near + far) / 2;
        let low = -Infinity, high = Infinity, fits = true;
        for (const p of seen) {
          const depth = p.deep + d;
          if (depth <= 0 || Math.abs(p.x) > depth * tanH * .97) fits = false;
          low = Math.max(low, p.y - depth * tanV * .74);
          high = Math.min(high, p.y + depth * tanV * .95);
        }
        if (fits && low <= high) { far = d; lift = (low + high) / 2; } else near = d;
      }
      wantLook.set(HOME[0] + lift * -s * sp, HOME[1] + lift * cp, HOME[2] + lift * -c * sp);
      wantEye.set(wantLook.x + s * cp * far, wantLook.y + sp * far, wantLook.z + c * cp * far);
      scene.fog.near = far * 1.05;
      scene.fog.far = far * 2.6;
    }
    let snap = true, sought = 0;
    function resize() {
      width = innerWidth; height = innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      snap = true;
    }
    addEventListener('resize', resize);
    resize();
    build();

    // ---------- every frame ----------
    function draw(state, now, dt, view) {
      if (builtFor !== COURSE.name) { build(); snap = true; }
      // The menu keeps moving even though no round is running.
      const tick = dt || (state ? 0 : Math.min(.05, (now - sought) / 1000 || 0));
      sought = now;
      clock += still ? 0 : tick;
      if (state !== shown) {   // a new round: nothing from the last one carries over
        shown = state;
        positions.fill(-999);
        speeds.forEach(s => { s.life = 0; });
        shake = flash = 0;
        for (const f of figures.values()) f.squash = f.step = 0;
        for (const p of towers.values()) p.kick = 0;
      }

      frame(view === 'title' && !still ? Math.sin(clock * .12) * .5 : 0);
      const ease = snap || still ? 1 : Math.min(1, tick * 3);
      eye.lerp(wantEye, ease);
      look.lerp(wantLook, ease);
      snap = false;
      // On the title screen the menu fills the lower half, so the fortress is raised above it.
      if (view === 'title') camera.setViewOffset(width, height, 0, height * .2, width, height);
      else camera.clearViewOffset();
      camera.position.copy(eye);
      if (dt && shake > .01) {
        camera.position.x += (Math.random() - .5) * shake;
        camera.position.y += (Math.random() - .5) * shake;
        shake *= Math.pow(.02, dt);
      }
      camera.lookAt(look);
      camera.updateMatrixWorld();
      skydome.position.copy(camera.position);
      if (tick && !still) churn(clock);

      const fall = theme.mote[1], drift = motes.geometry.attributes.position;
      if (!still) for (let i = 0; i < drift.count; i++) {
        let y = drift.getY(i) + fall * tick;
        if (y > 18) y -= 24; else if (y < -6) y += 24;
        drift.setXY(i, drift.getX(i) + Math.sin(clock + i) * tick * .6, y);
      }
      drift.needsUpdate = true;
      for (const s of spinners) s.node.rotation.z = clock * s.speed;
      flames.forEach((flame, i) => { flame.scale.y = .28 * (1 + (still ? 0 : Math.sin(clock * 9 + i * 2) * .18)); flame.rotation.y = clock * 2 + i; });

      movers.forEach((g, i) => {
        const m = state?.movers[i] ?? COURSE.movers[i];
        g.position.set((m.x0 + m.x1) / 2, m.y, (m.z0 + m.z1) / 2);
      });
      tiles.forEach((g, i) => {
        const t = state?.tiles[i] ?? COURSE.tiles[i], shaking = t.stood > 0 && !still;
        // Drops away, then rises back into place.
        const sunk = t.gone > 0 ? Math.min(18, (3 - t.gone) ** 2 * 14, t.gone * 30) : 0;
        g.position.set((t.x0 + t.x1) / 2 + (shaking ? Math.sin(clock * 55 + i) * .06 : 0), t.y - sunk - (shaking ? t.stood * .12 : 0), (t.z0 + t.z1) / 2);
        g.rotation.z = sunk ? Math.min(.6, sunk * .05) * (i % 2 ? 1 : -1) : 0;
      });
      hazards.forEach((parts, i) => {
        const h = state?.hazards[i] ?? sim.hazardAt(COURSE.hazards[i], clock);
        if (h.type === 'saw') {
          parts.g.position.z = h.z;
          parts.wheel.rotation.z = clock * 14;
          if (tick && Math.random() < .25) burst(h.x, h.y + .06, h.z, '#ffd27a', 1, 2);
        } else if (h.type === 'gust') {
          const w = h.x1 - h.x0, d = h.z1 - h.z0, pace = h.stage === 'on' ? 2.2 : .35;
          parts.streaks.forEach((s, k) => {
            s.visible = h.stage === 'on' || (h.stage === 'warn' && k % 3 === 0);
            s.position.set(-w / 2 + (k * .618) % 1 * w, .3 + (k * .37) % 1.6, h.dir * (((clock * pace + k * .29) % 1) - .5) * (d + 1.5));
          });
        } else {
          const warning = h.stage === 'warn', on = h.stage === 'on';
          parts.ring.visible = parts.fill.visible = warning || on;
          parts.ring.scale.setScalar(h.r * (warning && !still ? 1 + Math.sin(clock * 16) * .1 : 1));
          parts.strike.visible = parts.flare.visible = on;
          if (on && !still) parts.strike.scale.set(1 + Math.sin(clock * 40) * .12, 1 + Math.sin(clock * 27) * .1, 1);
          if (on && h.type === 'jet' && tick) burst(h.x, h.y + 2, h.z, '#ffb02a', 2, 2);
          if (warning && tick && Math.random() < .5) burst(h.x, h.y + .15, h.z, h.type === 'bolt' ? '#c9a2ff' : '#ff8a2a', 1, 1.4);
        }
      });

      const closed = !state || state.phase === 'intro' || (state.phase === 'build' && state.wave === 0);
      gate.position.y = Math.max(-2.7, Math.min(0, gate.position.y + (closed ? 1 : -1) * (dt || 0) * 5));
      flags.forEach((f, i) => {
        if (!f.home) {
          const skin = state?.runners.some(r => r.check >= i) ? f.lip : white;
          for (const part of f.cloth) part.material = skin;
        }
        f.flag.rotation.y = still ? 0 : Math.sin(clock * 3 + i) * .25;
      });

      const health = state ? Math.max(0, state.hp / state.maxHp) : 1;
      flash = Math.max(0, flash - dt * 2);
      heart.color.lerpColors(dying, healthy, health);
      heart.emissive.copy(heart.color);
      heart.emissiveIntensity = .5 + health * .5 + flash * 2 + (still ? 0 : Math.sin(clock * (3 + (1 - health) * 9)) * .2);
      aura.material.color.copy(heart.color);
      crystal.visible = aura.visible = health > 0;
      crystal.scale.set(.5 + health * .3, .8 + health * .5, .5 + health * .3);
      crystal.rotation.set(0, still ? .4 : clock * .8, (1 - health) * .35);
      aura.scale.setScalar(2.2 + health * 1.4 + flash * 3);
      shards.forEach((s, i) => {
        const a = i / shards.length * TAU + (still ? 0 : clock * .5);
        s.visible = i < Math.ceil(health * shards.length);
        s.position.set(C.x + Math.cos(a) * 2, C.y + 1.5 + Math.sin(a * 3) * .25, C.z + Math.sin(a) * 2);
      });

      // The defender stands on the back wall, in their colour, watching.
      const boss = state && (colours.get(state.defender.id) ?? '#ff5a5a');
      if (warden.figure && warden.figure.color !== boss) { removeFigure(warden.figure); warden.figure = null; }
      if (boss && !warden.figure) {
        warden.figure = figure(boss, 3);
        warden.figure.drop.visible = warden.figure.guard.visible = false;
      }
      if (warden.figure) {
        const f = warden.figure, cheer = state.winner === 'defender', angry = state.meteors.length > 0;
        f.g.position.set(warden.at[0], warden.at[1] + (cheer && !still ? Math.abs(Math.sin(clock * 6)) * .5 : 0), warden.at[2]);
        f.g.scale.setScalar(1.25);
        f.arms.forEach((arm, i) => { arm.rotation.x = cheer || angry ? -2.6 + Math.sin(clock * 8 + i * 3) * .3 : -.15; arm.rotation.z = (i ? 1 : -1) * .35; });
      }

      shields.forEach(({g, spin}, i) => {
        g.visible = !(state?.shields[i].back > 0);
        spin.rotation.y = still ? 0 : clock * 1.6;
      });

      // An unseen trap leaves its pad looking exactly as empty as before.
      const open = state?.phase === 'build';
      pads.forEach((g, i) => { g.visible = open && !state.towers.some(t => t.pad === i && t.seen); });
      const pad = state ? COURSE.pads[picked] : undefined;
      pick.visible = Boolean(pad);
      if (pad) {
        pick.position.set(pad.x, pad.y, pad.z);
        pickRing.scale.setScalar(1.2 + (still ? 0 : Math.sin(clock * 5) * .12));
        pickGem.position.y = (pickedKind === 'hammer' ? 5.6 : 2.4) + (still ? 0 : Math.sin(clock * 4) * .15);
        const range = pickedKind === 'cannon' ? 10 : pickedKind === 'ice' ? 2.3 : 0;
        reach.visible = range > 0;
        reach.scale.setScalar(range || 1);
        lane.visible = pickedKind === 'fan';
        lane.position.set(0, .1, pad.dir * 4.25);
        lane.scale.set(3.3, .05, 8.5);
      }

      for (const p of towers.values()) p.g.visible = false;
      for (const t of state?.towers ?? []) if (t.seen) poseTower(t, tower(t), dt);

      let small = 0, big = 0;
      for (const b of state?.balls ?? []) {
        const m = b.kind === 'boulder' ? boulders.get(big++) : balls.get(small++);
        m.visible = true;
        m.position.set(b.x, b.y, b.z);
        m.rotation.set(b.z / b.r, 0, -b.x / b.r);   // rolls with the ground covered
      }
      balls.items.forEach((m, i) => { m.visible = i < small; });
      boulders.items.forEach((m, i) => { m.visible = i < big; });

      const falling = state?.meteors ?? [];
      falling.forEach((m, i) => {
        const {g, core: patch, rock: stoneMesh, fire: blaze} = meteors.get(i);
        g.position.set(m.x, m.y, m.z);
        patch.scale.setScalar(sim.METEOR.radius * Math.max(.05, 1 - m.fuse / sim.METEOR.delay));
        stoneMesh.position.set(m.fuse * 4, .8 + m.fuse * 16, -m.fuse * 3);
        stoneMesh.rotation.set(clock * 7, clock * 5, 0);
        blaze.position.copy(stoneMesh.position);
        if (dt) burst(m.x + stoneMesh.position.x, m.y + stoneMesh.position.y, m.z + stoneMesh.position.z, '#ff9a3d', 3, 1.5);
      });
      meteors.items.forEach((m, i) => { m.g.visible = i < falling.length; });

      const here = new Set();
      state?.runners.forEach((r, i) => {
        here.add(r.id);
        const color = colours.get(r.id) ?? spare[i % spare.length];
        let f = figures.get(r.id);
        if (f && f.color !== color) { removeFigure(f); f = null; }
        if (!f) figures.set(r.id, f = figure(color, i));
        poseRunner(f, r, state, dt);
      });
      for (const [id, f] of figures) if (!here.has(id)) { removeFigure(f); figures.delete(id); }
      if (!state && warden.figure) { removeFigure(warden.figure); warden.figure = null; }

      for (let k = 0; k < MAX; k++) {
        const s = speeds[k];
        if (s.life <= 0) continue;
        s.life -= dt;
        s.y -= 9 * dt;
        positions[k * 3] += s.x * dt;
        positions[k * 3 + 1] = s.life > 0 ? positions[k * 3 + 1] + s.y * dt : -999;
        positions[k * 3 + 2] += s.z * dt;
      }
      sparkGeometry.attributes.position.needsUpdate = sparkGeometry.attributes.color.needsUpdate = true;
      for (const m of cards) m.quaternion.copy(camera.quaternion);
      renderer.render(scene, camera);
    }

    const projected = new THREE.Vector3();
    function project(x, y, z) {
      projected.set(x, y, z).project(camera);
      return {x: (projected.x + 1) / 2 * width, y: (1 - projected.y) / 2 * height};
    }
    function looks(map) {
      colours.clear();
      for (const [id, color] of map instanceof Map ? map : Object.entries(map ?? {})) colours.set(id, color);
    }
    function cursor(padId, kind) { picked = padId; pickedKind = kind; }

    return {looks, draw, fx, cursor, project};
  };
})();
