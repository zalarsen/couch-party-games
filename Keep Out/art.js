'use strict';
// Everything three.js: the floating fortress, runners, towers, effects and the camera. Geometry is
// made once and shared (sized by mesh scale), so builds and rematches cost no extra GPU memory.
(() => {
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
    const camera = new THREE.PerspectiveCamera(32, 1, .5, 600);
    const sun = new THREE.DirectionalLight('#ffe6c2', 2.3);
    sun.position.set(-9, 30, 13);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -.0004;
    sun.shadow.normalBias = .03;
    Object.assign(sun.shadow.camera, {left: -26, right: 26, top: 20, bottom: -20, far: 80});
    scene.add(sun, new THREE.HemisphereLight('#c4ccff', '#3a2050', 1.35));

    const shape = {
      box: new THREE.BoxGeometry(1, 1, 1), tube: new THREE.CylinderGeometry(1, 1, 1, 20), cone: new THREE.ConeGeometry(1, 1, 10),
      keel: new THREE.ConeGeometry(1, 1, 6), ball: new THREE.SphereGeometry(1, 18, 14), rock: new THREE.IcosahedronGeometry(1, 0),
      gem: new THREE.OctahedronGeometry(1), body: new THREE.CapsuleGeometry(.3, .3, 6, 14), ring: new THREE.TorusGeometry(1, .08, 8, 32),
      disc: new THREE.CircleGeometry(1, 32), halo: new THREE.RingGeometry(.8, 1, 36),
      blast: new THREE.RingGeometry(sim.METEOR.radius - .2, sim.METEOR.radius, 48),
    };
    const solid = (color, extra) => new THREE.MeshStandardMaterial({color, roughness: .75, ...extra});
    const lit = (color, glow = .7) => solid(color, {emissive: color, emissiveIntensity: glow, roughness: .35});
    const glow = (color, opacity = 1, extra) => new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: THREE.DoubleSide, ...extra});
    // A shared shape, sized by [x, y, z] or one number.
    function mesh(geometry, material, parent = scene, at = [0, 0, 0], size = 1, shadows = !material.transparent) {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(...at);
      Array.isArray(size) ? m.scale.set(...size) : m.scale.setScalar(size);
      m.castShadow = m.receiveShadow = shadows;
      parent.add(m);
      return m;
    }
    const group = (parent = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const flat = (...args) => { const m = mesh(...args); m.rotation.x = -Math.PI / 2; m.castShadow = false; return m; };

    const stone = [solid('#a9a4c4'), solid('#9a94b8'), solid('#b7b0cc')], side = solid('#5b5378'), rock = solid('#3a3257', {flatShading: true});
    const iron = solid('#3b3f55', {metalness: .65, roughness: .35}), wood = solid('#8a5a3a'), gold = lit('#ffc84a', .35), dark = solid('#171326');
    const white = solid('#f4f1ff'), red = solid('#d8455f'), steel = solid('#dfe6ff', {metalness: .8, roughness: .25});
    // The lip colour tells which height a ledge is at.
    const lips = [lit('#35d0b0', .45), lit('#ffb03a', .45), lit('#c07bff', .45)];
    const lipFor = y => lips[y < 2 ? 0 : y < 4.4 ? 1 : 2];

    // ---------- the map: rebuilt whenever a different fortress is chosen ----------
    const heart = lit('#5ff2ff', .9), healthy = new THREE.Color('#5ff2ff'), dying = new THREE.Color('#ff2b4d');
    const bubble = glow('#7fd8ff', .26, {blending: THREE.AdditiveBlending});
    const padSkin = {floor: glow('#ffe08a', .4), side: glow('#8affc8', .4), drop: glow('#ff9a7a', .45), mine: glow('#ffd45c', .5)};
    let world, movers, flags, gate, C, crystal, aura, shards, shields, pads, builtFor = null;
    const FRAME = [];
    const towers = new Map();   // "pad:kind" -> parts, made on first sight and reused until the map changes
    function build() {
      if (world) scene.remove(world);
      for (const t of towers.values()) scene.remove(t.g);
      towers.clear();
      world = new THREE.Group();
      scene.add(world);
      builtFor = COURSE.name;
      const sx = COURSE.sx, sz = COURSE.sz;
      scene.background.set(COURSE.sky);
      scene.fog.color.set(COURSE.sky);
      FRAME.length = 0;
      for (const x of [-21.4, 21.4]) FRAME.push([x, -.5, 12.5 * sz], [x, 0, 4 * sz], [x, 4.8, -10 * sz], [x, 6, -4 * sz]);
      for (const x of [-12, 12.5, 20.5]) FRAME.push([x * sx, x < 0 ? 5 : 10, -10 * sz]);
      // ---------- the fortress ----------
      for (const s of COURSE.solids) {
        const w = s.x1 - s.x0, d = s.z1 - s.z0, x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2;
        mesh(shape.box, side, world, [x, s.y - .42, z], [w, .6, d]);
        const nx = Math.max(1, Math.round(w / 2)), nz = Math.max(1, Math.round(d / 2));
        for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++)
          mesh(shape.box, stone[(i * 2 + k + Math.round(s.y)) % 3], world, [s.x0 + (i + .5) * w / nx, s.y - .08, s.z0 + (k + .5) * d / nz], [w / nx - .06, .16, d / nz - .06]);
        mesh(shape.box, lipFor(s.y), world, [x, s.y - .2, s.z1 + .02], [w, .12, .08]);
        if (w < 6 || d < 4) continue;
        for (let i = 0, n = Math.round(w / 4); i < n; i++) {
          const h = 1.6 + (i * 7 + Math.round(w)) % 3 * .7;
          mesh(shape.keel, rock, world, [s.x0 + (i + .5) * w / n, s.y - .72 - h / 2, z], [w / n * .55, h, d * .42], false).rotation.x = Math.PI;
        }
      }
      // Perches for the side towers.
      for (const p of COURSE.pads) if (p.type === 'side') {
        mesh(shape.tube, side, world, [p.x, p.y - .25, p.z], [1.05, .5, 1.05]);
        mesh(shape.keel, rock, world, [p.x, p.y - 1.2, p.z], [.95, 1.4, .95], false).rotation.x = Math.PI;
      }
      // Drifting rubble and stars far below, so the fortress reads as floating.
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4;
        mesh(shape.rock, rock, world, [Math.cos(a) * (12 + i * 1.4), -12 - (i * 5) % 17, Math.sin(a) * (8 + i)], .5 + i % 4 * .45, false).rotation.set(a, i, 0);
      }
      const starAt = new Float32Array(350 * 3);
      for (let i = 0; i < 350; i++) starAt.set([(Math.random() - .5) * 160, -18 - Math.random() * 35, (Math.random() - .6) * 130], i * 3);
      const starGeometry = new THREE.BufferGeometry();
      starGeometry.setAttribute('position', new THREE.BufferAttribute(starAt, 3));
      world.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({color: '#9fb0ff', size: .3, fog: false})));

      movers = COURSE.movers.map(m => {
        const g = group(world), w = m.x1 - m.x0, d = m.z1 - m.z0, trim = lit(m.move.axis === 'y' ? '#ff7ad9' : '#55e6ff', .9);
        mesh(shape.box, wood, g, [0, -.2, 0], [w, .4, d]);
        for (const z of [-1, 1]) mesh(shape.box, trim, g, [0, -.02, z * (d / 2 - .08)], [w, .1, .16]);
        for (const x of [-1, 1]) mesh(shape.box, trim, g, [x * (w / 2 - .08), -.02, 0], [.16, .1, d]);
        mesh(shape.gem, trim, g, [0, -.7, 0], [.35, .55, .35]);
        return g;
      });

      flags = COURSE.checkpoints.map((c, i) => {
        const at = [c.x - 1.6, c.y, c.z - 1.8];
        mesh(shape.tube, iron, world, [at[0], at[1] + 1.1, at[2]], [.07, 2.2, .07]);
        return mesh(shape.box, i ? white : lips[0], world, [at[0] + .48, at[1] + 1.85, at[2]], [.9, .55, .06]);
      });

      gate = group(world, COURSE.gate.x + .5 * sx, 0, COURSE.gate.z);
      for (let z = -2.4; z <= 2.4; z += .6) {
        mesh(shape.tube, iron, gate, [0, 1.15, z], [.08, 2.3, .08]);
        mesh(shape.cone, gold, gate, [0, 2.45, z], [.13, .3, .13]);
      }
      for (const y of [.5, 1.7]) mesh(shape.box, iron, gate, [0, y, 0], [.14, .14, 5]);
      for (const z of [COURSE.gate.z - 2.6, COURSE.gate.z + 2.6]) {
        mesh(shape.box, side, world, [COURSE.gate.x + .5 * sx, 1.2, z], [.7, 2.8, .5]);
        mesh(shape.gem, lips[1], world, [COURSE.gate.x + .5 * sx, 3, z], [.25, .4, .25]);
      }

      // The keep and its crystal.
      C = COURSE.crystal;
      for (const [bx, bz, h] of [[12.5, -9.5, 3], [20.5, -9.5, 3], [20.5, -3.5, 1.4]]) {
        const x = bx * sx, z = bz * sz;
        mesh(shape.tube, side, world, [x, C.y + h / 2, z], [.55, h, .55]);
        mesh(shape.cone, red, world, [x, C.y + h + .55, z], [.8, 1.1, .8]);
      }
      mesh(shape.box, side, world, [16.5 * sx, C.y + .55, -9.8 * sz], [7, 1.1, .4]);
      for (let x = 13.5; x < 20; x += 1.5) mesh(shape.box, stone[2], world, [x * sx, C.y + 1.3, -9.8 * sz], [.7, .45, .45]);
      flat(shape.halo, lips[2], world, [C.x, C.y + .03, C.z], 1.4);
      crystal = mesh(shape.gem, heart, world, [C.x, C.y + 1.7, C.z], [.8, 1.3, .8]);
      aura = mesh(shape.ball, glow('#5ff2ff', .13, {blending: THREE.AdditiveBlending}), world, [C.x, C.y + 1.7, C.z], 1.6);
      shards = Array.from({length: 12}, () => mesh(shape.gem, heart, world, [0, 0, 0], [.14, .28, .14]));

      shields = COURSE.shields.map(s => {
        const g = group(world, s.x, s.y, s.z);
        mesh(shape.gem, lit('#6fc8ff', .8), g, [0, .9, 0], [.38, .5, .18]);
        mesh(shape.ring, gold, g, [0, .9, 0], .6, false);
        return g;
      });

      // ---------- pads ----------
      pads = COURSE.pads.map(p => {
        const g = group(world, p.x, p.y + .04, p.z);
        flat(shape.halo, padSkin[p.type], g, [0, 0, 0], .8);
        mesh(shape.box, padSkin[p.type], g, [0, 0, 0], [.5, .02, .1]);
        mesh(shape.box, padSkin[p.type], g, [0, 0, 0], [.1, .02, .5]);
        return g;
      });
    }
    build();

    const pick = group();
    const pickRing = flat(shape.halo, glow('#ffffff', .95), pick, [0, .08, 0], 1.2);
    const pickGem = mesh(shape.gem, lit('#ffffff', .8), pick, [0, 2, 0], [.3, .5, .3], false);
    const reach = flat(shape.halo, glow('#ffffff', .25), pick, [0, .1, 0]);
    const lane = mesh(shape.box, glow('#ffffff', .12), pick);
    let picked = null, pickedKind = null;

    // ---------- towers ----------
    const wind = glow('#cfefff', .35), frost = solid('#aee8ff', {transparent: true, opacity: .6, roughness: .05, metalness: .2, depthWrite: false});
    const MAKE = {
      cannon(g) {
        mesh(shape.tube, iron, g, [0, .3, 0], [.75, .6, .75]);
        const turret = group(g, 0, 1, 0), barrel = group(turret);
        mesh(shape.ball, dark, turret, [0, 0, 0], .55);
        mesh(shape.tube, dark, barrel, [0, .1, .65], [.3, 1.3, .3]).rotation.x = Math.PI / 2;
        mesh(shape.ring, gold, barrel, [0, .1, 1.3], .32);
        return {turret, barrel};
      },
      fan(g) {
        mesh(shape.box, iron, g, [0, .4, 0], [.35, .8, .35]);
        mesh(shape.ring, white, g, [0, 1.3, 0], .95);
        const blades = group(g, 0, 1.3, 0);
        for (let i = 0; i < 4; i++) {
          const arm = group(blades);
          arm.rotation.z = i / 4 * TAU;
          mesh(shape.box, lips[0], arm, [0, .45, 0], [.34, .8, .08]).rotation.y = .5;
        }
        mesh(shape.ball, gold, blades, [0, 0, .08], .18);
        const gusts = Array.from({length: 10}, () => mesh(shape.box, wind, g, [0, 0, 0], [.07, .07, .9]));
        return {blades, gusts};
      },
      hammer(g) {
        for (const x of [-1.5, 1.5]) mesh(shape.box, wood, g, [x, 2.25, 0], [.3, 4.5, .3]);
        mesh(shape.box, wood, g, [0, 4.55, 0], [3.5, .3, .4]);
        const arm = group(g, 0, 4.4, 0);
        mesh(shape.tube, iron, arm, [0, -1.75, 0], [.12, 3.5, .12]);
        mesh(shape.tube, dark, arm, [0, -3.5, 0], [.75, 1.5, .75]).rotation.x = Math.PI / 2;
        for (const z of [-.7, .7]) mesh(shape.ring, red, arm, [0, -3.5, z], .76);
        return {arm};
      },
      spikes(g) {
        mesh(shape.box, iron, g, [0, .04, 0], [1.9, .08, 1.9]);
        const teeth = group(g);
        for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) mesh(shape.cone, steel, teeth, [x * .6, .45, z * .6], [.18, .85, .18]);
        return {teeth};
      },
      spring(g) {
        mesh(shape.box, iron, g, [0, .03, 0], [1.9, .06, 1.9]);
        const coils = [0, 1, 2].map(() => { const c = mesh(shape.ring, steel, g, [0, .1, 0], .55); c.rotation.x = Math.PI / 2; return c; });
        const plate = mesh(shape.tube, red, g, [0, .16, 0], [.8, .12, .8]);
        return {coils, plate};
      },
      ice(g) {
        const sheet = group(g);
        flat(shape.disc, frost, sheet, [0, .03, 0]);
        for (let i = 0; i < 7; i++) mesh(shape.gem, frost, sheet, [Math.cos(i * 2.4) * .8, .06, Math.sin(i * 2.4) * .8], [.07, .14, .07]);
        return {sheet};
      },
      mine(g) {
        mesh(shape.box, side, g, [0, .12, 0], [1.7, .24, 1.7]);
        mesh(shape.box, wood, g, [-.45, .65, 0], [.12, 1.1, .12]);
        mesh(shape.box, wood, g, [.45, .65, 0], [.12, 1.1, .12]);
        mesh(shape.box, wood, g, [0, 1.25, 0], [1.1, .12, .14]);
        const wheel = group(g, 0, .75, 0);
        mesh(shape.ring, gold, wheel, [0, 0, 0], .42);
        for (let i = 0; i < 4; i++) mesh(shape.box, gold, wheel, [0, 0, 0], [.04, .8, .04]).rotation.z = i * Math.PI / 4;
        const nuggets = [[-.4, .36, .5], [.1, .36, .6], [.5, .36, .45], [0, .55, .55]].map(([x, y, z]) => mesh(shape.rock, gold, g, [x, y, z], .2));
        return {wheel, nuggets};
      },
      boulder(g) {
        const chute = group(g);
        for (const z of [-1.35, 1.35]) {
          mesh(shape.box, wood, chute, [-.5, 1.6, z], [.28, 3.2, .28]);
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
        parts.pips = [0, 1, 2].map(i => mesh(shape.gem, gold, g, [(i - 1) * .35, .2, t.kind === 'hammer' ? .3 : 1.05], [.13, .2, .13]));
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
      } else if (t.kind === 'fan') {
        p.g.rotation.y = t.dir < 0 ? Math.PI : 0;
        p.blades.rotation.z = clock * (6 + t.level * 3);
        const half = 1.2 + t.level * .45;
        p.gusts.forEach((gust, i) => gust.position.set(Math.sin(i * 7.3) * half, .5 + (i * .37) % 1.5, .5 + (clock * (.7 + t.level * .15) + i / 10) % 1 * 8));
      } else if (t.kind === 'hammer') p.arm.rotation.x = -t.angle;
      else if (t.kind === 'spikes') p.teeth.scale.y = t.armed > 0 ? 1 : t.fuse ? .35 : .08;
      else if (t.kind === 'spring') {
        const up = t.armed > 0 ? 1.1 : 0;
        p.plate.position.y = .16 + up;
        p.coils.forEach((coil, i) => { coil.position.y = .08 + (up + .06) * i / 3; });
      } else if (t.kind === 'ice') p.sheet.scale.set(1.8 + t.level * .5, 1, 1.8 + t.level * .5);
      else if (t.kind === 'mine') {
        p.wheel.rotation.z = clock * (1 + t.level);
        const shake = t.wreck ? Math.sin(clock * 60) * .06 * t.wreck : 0;
        p.g.position.x = t.x + shake;
        p.nuggets.forEach((n, i) => { n.visible = i <= t.level; });
      }
      else if (t.kind === 'boulder') {
        p.chute.rotation.y = t.dir < 0 ? Math.PI : 0;
        p.chute.position.y = still ? 0 : Math.sin(p.kick * 30) * p.kick * .12;
      }
    }

    // ---------- balls and meteors (pooled) ----------
    const pool = make => { const items = []; return {items, get: i => items[i] ??= make()}; };
    const balls = pool(() => { const m = mesh(shape.ball, dark, scene, [0, 0, 0], .42); mesh(shape.ring, gold, m, [0, 0, 0], .98); return m; });
    const boulders = pool(() => mesh(shape.rock, solid('#8d7566', {flatShading: true}), scene, [0, 0, 0], 1.1));
    const warn = glow('#ff4a3d', .9), scorch = glow('#ff7a2a', .28), ember = lit('#ff7a2a', .9);
    const meteors = pool(() => {
      const g = group();
      return {g, ring: flat(shape.blast, warn, g, [0, .09, 0]), core: flat(shape.disc, scorch, g, [0, .07, 0]), rock: mesh(shape.rock, ember, g, [0, 0, 0], .8)};
    });

    // ---------- runners ----------
    const paints = new Map(), shade = new THREE.MeshBasicMaterial({color: '#05030d', transparent: true, opacity: .45, depthWrite: false});
    const paint = color => {
      if (!paints.has(color)) paints.set(color, {skin: solid(color, {roughness: .4, emissive: color, emissiveIntensity: .28}), mark: glow(color, .85)});
      return paints.get(color);
    };
    const figures = new Map(), colours = new Map(), spare = ['#ff5d73', '#4fd1ff', '#ffd23f', '#7dff7a', '#c98bff', '#ff9a3d', '#ff7fd0', '#5cffd0'];
    function figure(color) {
      const {skin, mark} = paint(color);
      const g = group(), tumble = group(g, 0, .65, 0), body = group(tumble, 0, -.65, 0);
      mesh(shape.body, skin, body, [0, .72, 0]);
      mesh(shape.ball, white, body, [0, 1.3, 0], .28);
      mesh(shape.tube, skin, body, [0, 1.46, 0], [.29, .13, .29]);
      for (const x of [-.1, .1]) mesh(shape.ball, dark, body, [x, 1.31, .255], .05);
      const limb = (x, y, length) => { const j = group(body, x, y, 0); mesh(shape.box, skin, j, [0, -length / 2, 0], [.16, length, .18]); mesh(shape.ball, dark, j, [0, -length, .04], .11); return j; };
      const legs = [limb(-.16, .45, .38), limb(.16, .45, .38)], arms = [limb(-.4, .98, .45), limb(.4, .98, .45)];
      const guard = mesh(shape.ball, bubble, g, [0, .75, 0], 1, false);
      // Where they would land: the main cue for judging a jump.
      const drop = group();
      flat(shape.disc, shade, drop, [0, 0, 0], .45);
      flat(shape.halo, mark, drop, [0, .01, 0], .62);
      return {color, g, tumble, body, legs, arms, guard, drop, step: 0, squash: 0};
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
        arm.rotation.z = (i ? 1 : -1) * (down ? 2 : .15);
      });
      f.body.visible = down || !(r.safe > 0) || Math.floor(clock * 12) % 2 === 0;
      f.guard.visible = Boolean(r.shield);
      let floor = -Infinity;
      for (const list of [COURSE.solids, state.movers]) for (const s of list)
        if (r.x > s.x0 - .2 && r.x < s.x1 + .2 && r.z > s.z0 - .2 && r.z < s.z1 + .2 && s.y <= r.y + .15 && s.y > floor) floor = s.y;
      f.drop.visible = !down && floor > -Infinity;
      if (f.drop.visible) f.drop.position.set(r.x, floor + .05, r.z);
    }

    // ---------- sparks ----------
    const MAX = 600, positions = new Float32Array(MAX * 3).fill(-999), colors = new Float32Array(MAX * 3);
    const speeds = Array.from({length: MAX}, () => ({x: 0, y: 0, z: 0, life: 0}));
    const sparkGeometry = new THREE.BufferGeometry();
    sparkGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    sparkGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const sparks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({size: .32, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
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
      else if (e.type === 'wreck') { const p = COURSE.pads[e.pad]; burst(p.x, p.y + .8, p.z, '#ffc84a', 50, 6); jolt(.3); }
      else if (e.type === 'meteorCall') burst(e.x, e.y + .2, e.z, '#ff7a2a', 20, 3);
      else if (e.type === 'meteor') { burst(e.x, e.y + .3, e.z, '#ff7a2a', 90, 9); burst(e.x, e.y + .3, e.z, '#ffe08a', 30, 5); jolt(.7); }
      else if (e.type === 'over') { for (let i = 0; i < 5; i++) burst(C.x - i * 7, C.y + 2, C.z + i * 3, e.winner === 'runners' ? spare[i] : '#ffc84a', 60, 8); jolt(.5); }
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
    const HOME = [0, 2, 0], PITCH = .82;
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
      scene.fog.far = far * 2.2;
    }
    let snap = true;
    function resize() {
      width = innerWidth; height = innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      snap = true;
    }
    addEventListener('resize', resize);
    resize();

    // ---------- every frame ----------
    function draw(state, now, dt, view) {
      if (builtFor !== COURSE.name) { build(); snap = true; }
      clock += dt;
      if (state !== shown) {   // a new round: nothing from the last one carries over
        shown = state;
        positions.fill(-999);
        speeds.forEach(s => { s.life = 0; });
        shake = flash = 0;
        for (const f of figures.values()) f.squash = f.step = 0;
        for (const p of towers.values()) p.kick = 0;
      }

      frame(view === 'title' && !still ? Math.sin(clock * .12) * .55 : 0);
      const ease = snap || still ? 1 : Math.min(1, dt * 3);
      eye.lerp(wantEye, ease);
      look.lerp(wantLook, ease);
      snap = false;
      camera.position.copy(eye);
      if (dt && shake > .01) {
        camera.position.x += (Math.random() - .5) * shake;
        camera.position.y += (Math.random() - .5) * shake;
        shake *= Math.pow(.02, dt);
      }
      camera.lookAt(look);
      camera.updateMatrixWorld();

      movers.forEach((g, i) => {
        const m = state?.movers[i] ?? COURSE.movers[i];
        g.position.set((m.x0 + m.x1) / 2, m.y, (m.z0 + m.z1) / 2);
      });
      const closed = !state || state.phase === 'intro' || (state.phase === 'build' && state.wave === 0);
      gate.position.y = Math.max(-2.7, Math.min(0, gate.position.y + (closed ? 1 : -1) * (dt || 0) * 5));
      flags.forEach((flag, i) => {
        if (i) flag.material = state?.runners.some(r => r.check >= i) ? lipFor(COURSE.checkpoints[i].y) : white;
        flag.rotation.y = still ? 0 : Math.sin(clock * 3 + i) * .2;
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
      aura.scale.setScalar(1.1 + health * .6 + flash);
      shards.forEach((s, i) => {
        const a = i / shards.length * TAU + (still ? 0 : clock * .5);
        s.visible = i < Math.ceil(health * shards.length);
        s.position.set(C.x + Math.cos(a) * 2, C.y + 1.5 + Math.sin(a * 3) * .25, C.z + Math.sin(a) * 2);
      });

      shields.forEach((g, i) => {
        g.visible = !(state?.shields[i].back > 0);
        g.rotation.y = still ? 0 : clock * 1.6;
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
        const {g, core, rock: stoneMesh} = meteors.get(i);
        g.position.set(m.x, m.y, m.z);
        core.scale.setScalar(sim.METEOR.radius * Math.max(.05, 1 - m.fuse / sim.METEOR.delay));
        stoneMesh.position.set(m.fuse * 4, .8 + m.fuse * 16, -m.fuse * 3);
        stoneMesh.rotation.set(clock * 7, clock * 5, 0);
        if (dt) burst(m.x + stoneMesh.position.x, m.y + stoneMesh.position.y, m.z + stoneMesh.position.z, '#ff9a3d', 3, 1.5);
      });
      meteors.items.forEach((m, i) => { m.g.visible = i < falling.length; });

      const here = new Set();
      state?.runners.forEach((r, i) => {
        here.add(r.id);
        const color = colours.get(r.id) ?? spare[i % spare.length];
        let f = figures.get(r.id);
        if (f && f.color !== color) { removeFigure(f); f = null; }
        if (!f) figures.set(r.id, f = figure(color));
        poseRunner(f, r, state, dt);
      });
      for (const [id, f] of figures) if (!here.has(id)) { removeFigure(f); figures.delete(id); }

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
