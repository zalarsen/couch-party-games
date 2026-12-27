'use strict';
// Everything three.js. Reads the sim state and draws it; never changes it.
// The bundled three.js is trimmed (see ../Paradox/three.min.js): no planes, sprites or instancing.
(root => {
  const TEAMS = ['#ff6f9f', '#3fd0c9'];
  // lite: for phones - no shadows or antialiasing, one pixel per CSS pixel.
  function create(canvas, tagLayer, sim, {lite = false} = {}) {
    const A = sim.ARENA;
    const renderer = new THREE.WebGLRenderer({canvas, antialias: !lite, powerPreference: 'high-performance'});
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !lite;
    renderer.shadowMap.autoUpdate = false; // once per frame, not once per split view
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#9fd8ff');
    scene.fog = new THREE.Fog('#bfe6ff', 140, 320);
    scene.add(new THREE.HemisphereLight('#ffffff', '#5a9a50', 1.6));
    const sun = new THREE.DirectionalLight('#fff0d0', 1.8);
    sun.position.set(-25, 60, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {left: -62, right: 62, top: 45, bottom: -45, near: 10, far: 130});
    scene.add(sun);

    const materials = new Map();
    const solid = color => {
      if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({color, roughness: .75, flatShading: true}));
      return materials.get(color);
    };
    function mesh(geometry, color, parent, x = 0, y = 0, z = 0, shadow = true) {
      const m = new THREE.Mesh(geometry, typeof color === 'string' ? solid(color) : color);
      m.position.set(x, y, z);
      m.castShadow = shadow;
      parent.add(m);
      return m;
    }
    const box = (w, h, d, color, parent, x, y, z, shadow) => mesh(new THREE.BoxGeometry(w, h, d), color, parent, x, y, z, shadow);
    const tube = (top, bottom, h, color, parent, x, y, z, sides = 8) => mesh(new THREE.CylinderGeometry(top, bottom, h, sides), color, parent, x, y, z);
    const orb = (r, color, parent, x, y, z, detail = 0) => mesh(new THREE.IcosahedronGeometry(r, detail), color, parent, x, y, z);
    const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const flat = (color, opacity) => new THREE.MeshBasicMaterial({color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide});

    // ---------- the picnic meadow ----------
    box(400, 1, 300, '#79c25a', scene, 0, -1.02, 0, false).receiveShadow = true;
    for (const s of [-1, 1]) box(.5, .04, A.goalW * 2 + 8, '#fff8e6', scene, s * (A.x - 4), .03, 0, false);
    // The pitch is a grid draped over the map's bumps, with stripes and markings painted on.
    let ground, groundMap;
    function buildGround(map) {
      if (ground) { scene.remove(ground); ground.geometry.dispose(); }
      groundMap = map;
      const position = [], color = [], paint = new THREE.Color(), white = new THREE.Color('#fff8e6'), peak = new THREE.Color('#e6f28a');
      const nx = A.x * 2, nz = A.z * 2;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = -A.x + i, z = -A.z + j, cx = x + .5, cz = z + .5, ring = Math.hypot(cx, cz);
        const high = sim.heightAt(map, cx, cz);
        paint.set(Math.floor((cx + A.x) / (A.x / 6)) % 2 ? '#8fd16a' : '#82c860').lerp(peak, Math.min(.75, high / 4.5));
        if (Math.abs(cx) < .6 || (ring > 8 && ring < 9.2)) paint.copy(white);
        for (const [px, pz] of [[x, z], [x, z + 1], [x + 1, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]]) {
          position.push(px, sim.heightAt(map, px, pz), pz);
          color.push(paint.r, paint.g, paint.b);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(color), 3));
      geometry.computeVertexNormals();
      ground = mesh(geometry, new THREE.MeshStandardMaterial({vertexColors: true, roughness: .8, flatShading: true}), scene, 0, 0, 0, false);
      ground.receiveShadow = true;
    }

    // Low picket fence following the rounded walls, plus a see-through jelly wall above it.
    const wallGlass = flat('#ffffff', .09);
    const path = [];
    const cx = A.x - A.corner, cz = A.z - A.corner;
    [[cx, cz, 0], [-cx, cz, 1], [-cx, -cz, 2], [cx, -cz, 3]].forEach(([x, z, q]) => {
      for (let i = 0; i <= 6; i++) {
        const a = (q + i / 6) * Math.PI / 2;
        path.push([x + Math.cos(a) * A.corner, z + Math.sin(a) * A.corner]);
      }
    });
    function wall(x1, z1, x2, z2) {
      const len = Math.hypot(x2 - x1, z2 - z1), angle = -Math.atan2(z2 - z1, x2 - x1);
      const g = group(scene, (x1 + x2) / 2, 0, (z1 + z2) / 2);
      g.rotation.y = angle;
      const near = z1 > A.z - 3 && z2 > A.z - 3; // the camera side stays clear
      if (!near) box(len, A.goalH, .1, wallGlass, g, 0, A.goalH / 2, .15, false);
      box(len, .35, .4, '#fff1c9', g, 0, near ? .9 : 1.5, .3);
      for (let t = -len / 2 + .6; t < len / 2; t += 1.6) box(.7, near ? 1.2 : 2, .3, '#ffffff', g, t, near ? .6 : 1, .3);
    }
    path.forEach((p, i) => {
      const n = path[(i + 1) % path.length];
      if (Math.abs(p[0] - n[0]) < .01 && Math.abs(Math.abs(p[0]) - A.x) < .01) {
        for (const [a, b] of [[A.goalW, cz], [-cz, -A.goalW]]) wall(p[0], p[0] > 0 ? a : b, p[0], p[0] > 0 ? b : a);
      } else wall(p[0], p[1], n[0], n[1]);
    });

    // ---------- goals: two hungry monsters ----------
    const mouths = [0, 1].map(team => {
      // Team 0 scores in the +x mouth, so that mouth wears team 1's colour.
      const side = team === 0 ? 1 : -1, color = TEAMS[1 - team];
      const g = group(scene, side * A.x, 0, 0);
      box(A.goalD, .1, A.goalW * 2, '#7a2850', g, side * A.goalD / 2, .03, 0, false);
      box(.6, A.goalH, A.goalW * 2, '#4a1838', g, side * (A.goalD + .3), A.goalH / 2, 0);
      for (const t of [-1, 1]) {
        box(A.goalD, A.goalH, .8, color, g, side * A.goalD / 2, A.goalH / 2, t * (A.goalW + .4));
        const eye = group(g, side * 2, A.goalH + 3.4, t * 4.5);
        orb(1.9, '#ffffff', eye, 0, 0, 0, 1);
        orb(.8, '#1c1230', eye, -side * 1.5, -.1, 0, 1);
      }
      const jaw = group(g, side * A.goalD / 2, A.goalH + .9, 0);
      box(A.goalD + .4, 1.8, A.goalW * 2 + 1.6, color, jaw);
      for (let z = -A.goalW + 1.1; z < A.goalW; z += 2.2) {
        const tooth = mesh(new THREE.ConeGeometry(.75, 1.6, 4), '#fffdf2', jaw, -side * A.goalD / 2, -1.5, z);
        tooth.rotation.x = Math.PI;
      }
      return {jaw, chomp: 0};
    });

    // ---------- crowd, hills, clouds, balloons ----------
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const crowd = [];
    for (let row = 0; row < 3; row++) {
      const z = -A.z - 4 - row * 3.4, y = row * 1.9;
      box(A.x * 1.7, y + 1, 3.4, row % 2 ? '#f4c27a' : '#e9ad66', scene, 0, (y + 1) / 2 - .5, z);
      for (let x = -A.x * .8; x < A.x * .8; x += 2.6) {
        const color = ['#ff6f9f', '#3fd0c9', '#ffd35c', '#b58cff', '#ff9a5c'][Math.floor(rand() * 5)];
        const fan = group(scene, x + rand(), y + 1.2, z);
        orb(.8, color, fan);
        for (const t of [-.28, .28]) orb(.16, '#1c1230', fan, t, .2, .72);
        crowd.push({fan, base: y + 1.2, phase: rand() * 7});
      }
    }
    for (let i = 0; i < 22; i++) {
      const a = i / 22 * Math.PI * 2, r = 110 + rand() * 40;
      mesh(new THREE.ConeGeometry(14 + rand() * 16, 14 + rand() * 20, 6), i % 2 ? '#62ad55' : '#4f9b62', scene, Math.cos(a) * r, 5, Math.sin(a) * r, false);
    }
    for (const [x, z] of [[-55, -38], [55, -38], [-62, 20], [62, 22], [-30, -50], [30, -50]]) {
      tube(.6, .9, 4, '#8a5a3b', scene, x, 2, z);
      orb(3.6, '#4fae58', scene, x, 6.4, z);
      orb(2.4, '#62bf5e', scene, x + 2, 8.6, z);
    }
    const clouds = Array.from({length: 9}, (_, i) => {
      const g = group(scene, -130 + i * 32, 34 + rand() * 14, -80 - rand() * 40);
      for (let j = 0; j < 4; j++) orb(3 + rand() * 3, '#ffffff', g, j * 4 - 6, rand() * 2, rand() * 3).castShadow = false;
      return g;
    });
    const balloons = [['#ff6f9f', -48, -40], ['#ffd35c', 0, -52], ['#b58cff', 48, -40]].map(([color, x, z], i) => {
      const g = group(scene, x, 17, z);
      orb(3.4, color, g, 0, 0, 0, 1).scale.y = 1.2;
      box(.08, 6, .08, '#fff8e6', g, 0, -7, 0, false);
      return {g, phase: i * 2};
    });

    // ---------- boost pads: cupcakes and sprinkles ----------
    const pads = [];
    function padMesh(pad) {
      const g = group(scene, pad.x, 0, pad.z);
      const treat = group(g, 0, 0, 0);
      tube(pad.big ? 2 : .9, pad.big ? 2.2 : 1, .2, '#fff1c9', g, 0, .1, 0, 10);
      if (pad.big) {
        tube(1.2, .9, 1.1, '#d98a4e', treat, 0, 1, 0);
        orb(1.25, '#ff8fc0', treat, 0, 1.9, 0, 1).scale.y = .65;
        orb(.35, '#e8324f', treat, 0, 2.8, 0);
      } else orb(.55, '#ffd35c', treat, 0, .8, 0);
      return treat;
    }

    // ---------- the rides ----------
    function wheels(g, color = '#2b2440') {
      const list = [];
      for (const x of [-1, 1]) for (const z of [-1.05, 1.05]) {
        const w = group(g, x, .5, z);
        const tyre = tube(.55, .55, .45, color, w, 0, 0, 0, 10);
        tyre.rotation.x = Math.PI / 2;
        box(.6, .16, .5, '#fff1c9', w, 0, 0, 0);
        list.push(w);
      }
      return list;
    }
    function googly(g, x, y, z) {
      for (const t of [-z, z]) {
        orb(.34, '#ffffff', g, x, y, t, 1);
        orb(.15, '#1c1230', g, x + .27, y, t);
      }
    }
    // Animal rides face +x like the rest; the team colour is the collar, scarf or saddle.
    const RIDE = {
      cat(g, c) {
        box(2.6, 1, 1.5, '#f2a24b', g, -.2, 1.45, 0); orb(.9, '#f2a24b', g, 1.1, 2.35, 0, 1);
        for (const z of [-.5, .5]) mesh(new THREE.ConeGeometry(.3, .65, 4), '#f2a24b', g, 1, 3.25, z);
        box(.3, 2, .3, '#d9822b', g, -1.65, 2.5, 0).rotation.z = .4;
        box(.35, .9, 1.55, c, g, .65, 1.65, 0); orb(.14, '#ff6f9f', g, 1.98, 2.2, 0); googly(g, 1.75, 2.6, .36);
      },
      dog(g, c) {
        box(2.8, 1.15, 1.6, '#b98255', g, -.2, 1.5, 0); box(1.3, 1.2, 1.3, '#b98255', g, 1.1, 2.55, 0);
        box(.8, .55, .8, '#f3dcc0', g, 1.95, 2.3, 0); orb(.2, '#1c1230', g, 2.4, 2.5, 0);
        for (const z of [-.8, .8]) box(.5, 1.1, .2, '#6e4630', g, .9, 2.5, z);
        box(.25, 1.2, .25, '#6e4630', g, -1.7, 2.4, 0).rotation.z = .6;
        box(.3, .12, .4, '#ff6f9f', g, 2.25, 1.95, 0); box(.35, 1, 1.65, c, g, .55, 1.75, 0); googly(g, 1.75, 2.9, .34);
      },
      hamster(g, c) {
        orb(1.35, '#e9a75c', g, -.3, 1.7, 0, 1).scale.set(1.15, .95, 1.05);
        orb(.95, '#fff1dc', g, .35, 1.35, 0, 1);
        orb(.9, '#e9a75c', g, 1, 2.35, 0, 1);
        for (const z of [-.6, .6]) { orb(.5, '#fff1dc', g, 1.35, 1.95, z, 1); orb(.3, '#e9a75c', g, .75, 3.15, z, 1); orb(.17, '#ff9fc0', g, .9, 3.15, z, 1); orb(.25, '#ff9fc0', g, 1.6, 1.05, z * .8); }
        orb(.13, '#ff6f9f', g, 1.95, 2.25, 0); box(.12, .3, .3, '#ffffff', g, 1.95, 1.9, 0);
        orb(.22, c, g, -1.85, 1.6, 0); box(.35, .35, 2, c, g, .3, 2.15, 0); googly(g, 1.65, 2.6, .4);
      },
      frog(g, c) {
        orb(1.45, '#62c554', g, 0, 1.45, 0, 1).scale.set(1.15, .72, 1);
        box(.9, .14, 1.5, '#2f6f2a', g, 1.45, 1.3, 0);
        for (const z of [-.62, .62]) { orb(.6, '#62c554', g, .85, 2.4, z, 1); orb(.36, '#e9ffd8', g, -.6, 1.05, z * 1.9, 1); }
        box(1.1, .2, 1.6, c, g, -.45, 2.4, 0); googly(g, 1.25, 2.55, .62);
      },
      pig(g, c) {
        orb(1.4, '#ff9fc0', g, -.25, 1.6, 0, 1).scale.set(1.2, .85, .95); orb(.85, '#ff9fc0', g, 1.15, 2.2, 0, 1);
        tube(.45, .45, .35, '#ff7ba7', g, 2, 2.05, 0, 8).rotation.z = Math.PI / 2;
        for (const z of [-.55, .55]) mesh(new THREE.ConeGeometry(.32, .6, 4), '#ff7ba7', g, 1.05, 3.05, z);
        orb(.25, '#ff7ba7', g, -2, 2, 0); box(.9, .22, 1.9, c, g, -.3, 2.8, 0); googly(g, 1.8, 2.55, .34);
      },
      toaster(g, c) {
        box(2.7, 1.5, 1.8, '#dfe6f0', g, 0, 1.5, 0); box(2.8, .35, 1.9, c, g, 0, .95, 0);
        for (const z of [-.42, .42]) box(1.5, 1, .35, '#e0a45c', g, -.15, 2.4, z);
        box(.3, .2, .5, c, g, 1.5, 1.8, 0); googly(g, 1.3, 1.6, .5);
      },
      tub(g, c) {
        box(3, .9, 1.9, '#ffffff', g, 0, 1.3, 0); box(3.2, .25, 2.1, c, g, 0, 1.85, 0);
        for (const [x, y, z, r] of [[-.6, 2.1, .3, .55], [0, 2.15, -.3, .65], [.6, 2.05, .2, .45]]) orb(r, '#eaf8ff', g, x, y, z, 1);
        tube(.12, .12, .9, '#b9c4d6', g, -1.35, 2.3, 0); box(.5, .15, .15, '#b9c4d6', g, -1.15, 2.75, 0); googly(g, 1.5, 1.45, .45);
      },
      duck(g, c) {
        orb(1.35, '#ffd93d', g, -.2, 1.45, 0, 1).scale.set(1.15, .8, .85);
        orb(.85, '#ffd93d', g, .9, 2.45, 0, 1); box(.75, .28, .7, '#ff8a3d', g, 1.75, 2.3, 0);
        mesh(new THREE.ConeGeometry(.5, 1, 5), '#ffd93d', g, -1.75, 1.9, 0).rotation.z = .9;
        box(.7, .25, 1.5, c, g, .65, 1.85, 0); googly(g, 1.55, 2.75, .4);
      },
      hotdog(g, c) {
        // Segmented tubes with round ends, so the sausage can actually fold.
        for (const [r, len, color, y, z] of [[.62, 2, '#e8a85a', 1.4, -.6], [.62, 2, '#e8a85a', 1.4, .6], [.52, 2.7, '#c4472f', 1.95, 0]]) {
          mesh(new THREE.CylinderGeometry(r, r, len, 8, 9, true), color, g, 0, y, z).rotation.z = Math.PI / 2;
          for (const end of [-1, 1]) orb(r, color, g, end * len / 2, y, z, 1);
        }
        for (let i = -3; i <= 3; i++) box(.45, .14, .18, '#ffd93d', g, i * .4, 2.5, i % 2 ? .18 : -.18);
        box(.5, .9, 2.3, c, g, -.4, 1.25, 0); googly(g, 1.65, 2.1, .32);
      },
      shoe(g, c) {
        box(3.1, .45, 1.8, '#ffffff', g, 0, .95, 0); box(2.9, .8, 1.6, c, g, 0, 1.55, 0);
        box(1.2, 1.1, 1.5, c, g, -.8, 2.4, 0); orb(.85, c, g, 1.05, 1.55, 0, 1).scale.set(1.1, .8, 1);
        for (const x of [-.1, .25, .6]) box(.18, .12, 1.3, '#ffffff', g, x, 2.02, 0);
        tube(.65, .65, .2, '#2b2440', g, -.8, 3, 0); googly(g, 1.8, 1.9, .38);
      },
      cheese(g, c) {
        const wedge = tube(1.9, 1.9, 1.4, '#ffd35c', g, -.1, 1.6, 0, 3);
        wedge.rotation.y = Math.PI / 2;
        for (const [x, y, z, r] of [[-.6, 2.3, .4, .3], [.5, 2.3, -.2, .22], [-.2, 1.6, 1, .28], [-.2, 1.6, -1, .28]]) orb(r, '#e5a52e', g, x, y, z);
        box(.5, .3, 2.2, c, g, -.7, .95, 0); googly(g, 1.45, 2.25, .3);
      },
    };
    function carMesh(car) {
      const g = group(scene);
      const tilt = group(g); // flips and spins turn around the middle of the ride
      const body = group(tilt, 0, -1.4, 0);
      RIDE[car.ride] ? RIDE[car.ride](body, TEAMS[car.team]) : RIDE.toaster(body, TEAMS[car.team]);
      const spin = wheels(body).map(node => ({node, at: node.position.clone()}));
      // A tall team flag so sides are readable from the couch.
      box(.1, 1.8, .1, '#fff8e6', body, -1.3, 3, -.7);
      box(.9, .55, .08, TEAMS[car.team], body, -1.75, 3.6, -.7);
      // Bake every part into the body's own space, finely enough to bend.
      const soft = body.children.filter(part => part.isMesh).map(part => {
        const size = part.geometry.parameters;
        if (part.geometry.type === 'BoxGeometry' && size.width > .6) part.geometry = new THREE.BoxGeometry(size.width, size.height, size.depth, Math.ceil(size.width * 3), 2, 1);
        part.updateMatrix();
        part.geometry.applyMatrix4(part.matrix);
        part.position.set(0, 0, 0); part.rotation.set(0, 0, 0); part.scale.set(1, 1, 1);
        part.frustumCulled = false;
        const attribute = part.geometry.attributes.position;
        return {attribute, base: attribute.array.slice()};
      });
      const disc = mesh(new THREE.RingGeometry(1.7, 2.15, 20), flat(TEAMS[car.team], .85), scene, 0, .07, 0, false);
      disc.rotation.x = -Math.PI / 2;
      const tag = document.createElement('span');
      tag.textContent = car.bot ? car.name + ' · CPU' : car.name;
      tag.style.setProperty('--team', TEAMS[car.team]);
      tagLayer.append(tag);
      return {g, tilt, body, spin, soft, disc, tag, roll: 0, shout: 0};
    }
    // The jelly: stretch, squish, fold the ends up around the middle, then lean the top over.
    function bend(x, y, z, car, ripple, time) {
      const st = car.stretch, sq = car.squish;
      x *= (1 + st) * (1 + sq * .6); y *= (1 - st * .35) * (1 - sq * .7); z *= (1 - st * .3) * (1 + sq * .6);
      const angle = car.fold * Math.max(-1.3, Math.min(1.3, x / 1.6)), c = Math.cos(angle), s = Math.sin(angle), rise = y - 1;
      const fx = x * c - rise * s, fy = x * s + rise * c + 1;
      return [fx + Math.sin(fy * 2.6 + time * 15) * ripple * .6, fy + Math.sin(fx * 3 + z * 2 + time * 19) * ripple * .8, z + car.lean * fy * (.3 + fy * .12) + Math.sin(fx * 2.4 + fy * 2 + time * 23) * ripple];
    }
    let cars = new Map();

    // ---------- the jelly ball ----------
    const ballGroup = group(scene);
    let ballMesh, ballRadius = 0, ballStyle = '', sheet = null;
    // Goo is drawn with one Loop subdivision of the sim's 162 points, so dents and bulges read as wet and
    // rounded instead of faceted. Returns a function that fills the finer mesh from the points.
    function smoother(geometry, colors) {
      const count = sim.DIRS.length, near = sim.DIRS.map(() => new Set()), seen = new Map(), mids = [], index = [];
      const mid = (a, b, c) => {
        const key = Math.min(a, b) + ',' + Math.max(a, b);
        if (!seen.has(key)) { seen.set(key, mids.length); mids.push([a, b, c, c]); near[a].add(b); near[b].add(a); } else mids[seen.get(key)][3] = c;
        return count + seen.get(key);
      };
      for (const [a, b, c] of sim.FACES) { const ab = mid(a, b, c), bc = mid(b, c, a), ca = mid(c, a, b); index.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca); }
      const rings = near.map(set => [...set]), total = count + mids.length;
      const fill = (from, to) => {
        for (let k = 0; k < 3; k++) {
          for (let i = 0; i < count; i++) {
            let sum = 0;
            for (const j of rings[i]) sum += from[j * 3 + k];
            to[i * 3 + k] = from[i * 3 + k] * .625 + sum / rings[i].length * .375;
          }
          mids.forEach(([a, b, c, d], i) => { to[(count + i) * 3 + k] = (from[a * 3 + k] + from[b * 3 + k]) * .375 + (from[c * 3 + k] + from[d * 3 + k]) * .125; });
        }
      };
      const fine = new Float32Array(total * 3);
      fill(colors, fine);
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(fine, 3));
      geometry.setIndex(index);
      return {fill, points: new Float32Array(count * 3)};
    }
    // A bright rim where the surface turns away and a sky glint on top: the look of wet jelly.
    function wet(material) {
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          float edge = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.5);
          outgoingLight = outgoingLight * 1.08 + vec3(1., .85, .95) * edge * .55;
          vec3 glint = reflect(-normalize(vViewPosition), normal);
          outgoingLight += vec3(.55) * smoothstep(.72, .8, glint.y) * smoothstep(1., .9, glint.y);
          diffuseColor.a = mix(diffuseColor.a, 1., edge);
          #include <opaque_fragment>`);
      };
    }
    // Each kind of ball looks the part: stripes of colour, and how shiny or see-through it is.
    const STYLES = {
      jelly: [['#ff6f9f', '#ffd35c', '#7ee081', '#b58cff'], .08, .85],
      giant: [['#ff6f9f', '#ffd35c', '#7ee081', '#b58cff'], .08, .85],
      gum: [['#ff5cae', '#ff85c2', '#ff5cae', '#ff85c2'], .2, 1],
      bean: [['#b23a2e', '#d9583f', '#8f2a22', '#d9583f'], .35, 1],
      heavy: [['#3c3c52', '#2a2a3c', '#4a4a62', '#2a2a3c'], .3, 1],
      soap: [['#bdeaff', '#e9fbff', '#a5dcff', '#ffffff'], .05, .95],
      beach: [['#ff4d5e', '#ffffff', '#2f9bff', '#ffd35c'], .6, 1],
      super: [['#b6ff3d', '#ff3dd4', '#b6ff3d', '#ff3dd4'], .1, 1],
    };
    function buildBall(r, style) {
      const [stripes, roughness, opacity] = STYLES[style] ?? STYLES.jelly;
      ballStyle = style;
      ballGroup.clear();
      ballRadius = r;
      // One vertex per point of the sim's skin, so the mesh is exactly the shape cars collide with.
      const geometry = new THREE.BufferGeometry();
      const colors = new Float32Array(sim.DIRS.length * 3);
      const palette = stripes.map(c => new THREE.Color(c));
      sim.DIRS.forEach(([x, , z], i) => {
        const at = (Math.atan2(z, x) / Math.PI + 1) * 2 % 4, c = palette[at | 0].clone().lerp(palette[(at | 0) + 1 & 3], Math.max(0, at % 1 * 3 - 2));
        colors.set([c.r, c.g, c.b], i * 3);
      });
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sim.DIRS.length * 3), 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setIndex(sim.FACES.flat());
      sheet = sim.BALLS[style]?.goo ? smoother(geometry, colors) : null;
      ballMesh = mesh(geometry, new THREE.MeshStandardMaterial({vertexColors: true, roughness, flatShading: style === 'beach', transparent: true, opacity}), ballGroup);
      if (sheet) wet(ballMesh.material);
      ballMesh.frustumCulled = false;
    }
    const face = group(scene);
    for (const t of [-.7, .7]) {
      orb(.55, '#ffffff', face, t, .25, 0, 1);
      orb(.25, '#1c1230', face, t, .25, .48, 1);
    }
    box(.9, .18, .2, '#1c1230', face, 0, -.55, .15);
    const mouthO = orb(.35, '#1c1230', face, 0, -.6, .15, 1);
    const landing = mesh(new THREE.RingGeometry(1, 1.35, 24), flat('#ffffff', .8), scene, 0, .09, 0, false);
    landing.rotation.x = -Math.PI / 2;

    // ---------- bubbles and confetti ----------
    const bits = Array.from({length: 320}, () => {
      const m = mesh(new THREE.OctahedronGeometry(.3), '#ffffff', scene, 0, -5, 0, false);
      m.visible = false;
      return {m, life: 0, vx: 0, vy: 0, vz: 0, fall: 0};
    });
    let nextBit = 0;
    function puff(x, y, z, color, count, speed, fall = 14, life = .6, size = 1) {
      for (let i = 0; i < count; i++) {
        const b = bits[nextBit = (nextBit + 1) % bits.length];
        b.m.material = solid(color);
        b.m.position.set(x, y, z);
        b.m.visible = true;
        b.vx = (Math.random() - .5) * speed; b.vy = Math.random() * speed * .7; b.vz = (Math.random() - .5) * speed;
        b.fall = fall; b.size = size; b.life = life * (.6 + Math.random() * .8);
      }
    }

    // ---------- cameras ----------
    const cams = Array.from({length: 8}, () => new THREE.PerspectiveCamera(50, 16 / 9, 1, 500));
    const look = new THREE.Vector3(), want = new THREE.Vector3(), spot = new THREE.Vector3();
    const follow = cams.map(() => ({pos: new THREE.Vector3(0, 30, 50), look: new THREE.Vector3(), fresh: true}));
    let shake = 0, width = 0, height = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)');

    function partyCamera(cam, state, dt) {
      const b = state.ball;
      let minX = b.x, maxX = b.x, minZ = b.z, maxZ = b.z;
      for (const car of state.cars) if (!car.bot) {
        minX = Math.min(minX, car.x); maxX = Math.max(maxX, car.x); minZ = Math.min(minZ, car.z); maxZ = Math.max(maxZ, car.z);
      }
      const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
      const spread = Math.max((maxX - minX + 26) / Math.max(1, cam.aspect), (maxZ - minZ + 22) * 1.15, 34, Math.max(b.y, ...state.cars.filter(c => !c.bot).map(c => c.y)) * 2.4);
      const d = spread * .95;
      want.set(x * .85, d * .78 + 4, z * .4 + d * .82);
      const f = follow[0];
      if (f.fresh) { f.pos.copy(want); f.look.set(x, 1, z); f.fresh = false; }
      f.pos.lerp(want, 1 - Math.exp(-2.6 * dt));
      f.look.lerp(look.set(x, 1 + b.y * .25, z * .75), 1 - Math.exp(-4 * dt));
      cam.position.copy(f.pos);
      cam.lookAt(f.look);
    }

    function chaseCamera(cam, f, car, ball, ballCam, dt) {
      let fx = Math.cos(car.dir), fz = Math.sin(car.dir);
      if (car.spun) { fx = Math.sign(-car.x) || 1; fz = 0; }
      if (ballCam) {
        const dx = ball.x - car.x, dz = ball.z - car.z, d = Math.hypot(dx, dz);
        if (d > 2) { fx = dx / d; fz = dz / d; }
      }
      want.set(car.x - fx * 13, car.y + 7, car.z - fz * 13);
      want.z = Math.max(-A.z - 2, Math.min(A.z + 2, want.z));
      // Never back into a goal mouth: the jaw fills the screen.
      const back = Math.abs(want.z) < A.goalW + 3 ? A.x - 4 : A.x + 4;
      want.x = Math.max(-back, Math.min(back, want.x));
      look.set(car.x + fx * 9, car.y + 2 + (ballCam ? Math.min(8, ball.y * .5) : 0), car.z + fz * 9);
      if (f.fresh) { f.pos.copy(want); f.look.copy(look); f.fresh = false; }
      f.pos.lerp(want, 1 - Math.exp(-7 * dt));
      f.look.lerp(look, 1 - Math.exp(-10 * dt));
      cam.position.copy(f.pos);
      cam.lookAt(f.look);
    }

    function reset(state) {
      for (const view of cars.values()) { scene.remove(view.g, view.disc); view.tag.remove(); }
      cars = new Map(state.cars.map(car => [car.id, carMesh(car)]));
      if (state.map !== groundMap) buildGround(state.map);
      for (const g of pads.splice(0)) scene.remove(g.parent);
      for (const pad of state.pads) pads.push(padMesh(pad));
      if (ballStyle !== state.options.ball) buildBall(2.4, state.options.ball);
      for (const f of follow) f.fresh = true;
    }

    function events(list, state) {
      for (const e of list) {
        const view = cars.get(e.id), car = state.cars.find(c => c.id === e.id);
        if (e.type === 'goal') {
          shake = 1.4;
          mouths[e.team].chomp = 1.6;
          for (const color of ['#ff6f9f', '#ffd35c', '#3fd0c9', '#ffffff']) puff(e.x, e.y + 2, e.z, color, 45, 40, 18, 2);
        } else if (e.type === 'bonk') { shake = Math.max(shake, .6); puff(e.x, e.y + 2, e.z, '#ffd35c', 24, 18); }
        else if (e.type === 'honk' && view) { view.shout = .45; puff(car.x, car.y + 3.5, car.z, '#ffffff', 6, 8, -4); }
        else if (e.type === 'fold' && car) { shake = Math.max(shake, .7); puff(car.x, car.y + 2, car.z, '#ff9a5c', 30, 20); puff(car.x, car.y + 3, car.z, '#ffffff', 12, 12, -2); }
        else if (e.type === 'unfold' && car) puff(car.x, car.y + 2, car.z, '#7ee081', 18, 14);
        else if (e.type === 'trip' && car) puff(car.x, car.y + .5, car.z, '#b98a55', 20, 14);
        else if (e.type === 'mod') { shake = Math.max(shake, .9); for (const color of ['#ff6f9f', '#ffd35c', '#b58cff']) puff(0, 14, 0, color, 30, 45, 10, 1.6); }
        else if ((e.type === 'jump' || e.type === 'land' || e.type === 'flip') && car) puff(car.x, car.y + .3, car.z, '#fff1c9', 8, 9);
        else if (e.type === 'touch' && e.power > 14) puff(state.ball.x, state.ball.y, state.ball.z, '#ffffff', 14, 22);
        else if (e.type === 'burp') puff(state.ball.x, state.ball.y + 2, state.ball.z, '#ffd6ea', 40, 26);
        else if (e.type === 'pad' && car) puff(car.x, 1, car.z, '#ff8fc0', e.big ? 26 : 8, 10);
      }
    }

    function resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w === width && h === height) return;
      width = w; height = h;
      renderer.setPixelRatio(lite ? 1 : Math.min(devicePixelRatio, 1.75));
      renderer.setSize(w, h, false);
    }

    // views: [] for the shared camera, or [{id, ballCam}] for split screen. Returns the rectangles used.
    function render(state, views, dt, time) {
      resize();
      const b = state.ball;
      for (const car of state.cars) {
        const v = cars.get(car.id);
        if (!v) continue;
        const speed = car.vx * Math.cos(car.dir) + car.vz * Math.sin(car.dir);
        v.g.position.set(car.x, car.y + 1.4, car.z);
        v.g.rotation.y = -car.dir;
        const fx = Math.cos(car.dir), fz = Math.sin(car.dir), high = (dx, dz) => sim.heightAt(state.map, car.x + dx, car.z + dz);
        const pitch = car.ground ? Math.atan((high(fx * 1.5, fz * 1.5) - high(-fx * 1.5, -fz * 1.5)) / 3) : Math.max(-.6, Math.min(.6, car.vy * .035));
        v.tilt.rotation.z = car.flip ? -(1 - car.flip / .5) * Math.PI * 2 : pitch;
        v.tilt.rotation.x = car.ground ? -Math.atan((high(-fz, fx) - high(fz, -fx)) / 2) : 0;
        v.g.scale.setScalar(state.scale);
        v.g.position.y = car.y + 1.4 * state.scale;
        const bob = car.ground ? Math.sin(time * 18 + car.x) * Math.min(.035, Math.abs(speed) * .002) : 0;
        v.shout = Math.max(0, v.shout - dt);
        const shape = {squish: car.squish + bob - v.shout * .35, stretch: car.stretch, fold: car.fold, lean: car.lean};
        // A quiver warns that the ride is about to fold.
        // The faster it goes and the harder it was just shaken, the more it ripples.
        const slosh = Math.min(.45, .03 + Math.abs(speed) * .007 + (Math.abs(car.squishV) + Math.abs(car.stretchV) + Math.abs(car.leanV)) * .03);
        const ripple = slosh + (car.strain > .6 ? (car.strain - .6) * .3 : 0) + (car.folded ? .12 : 0) + ((state.mod?.key ?? state.mod) === 'noodle' ? .14 : 0);
        for (const part of v.soft) {
          const array = part.attribute.array, base = part.base;
          for (let i = 0; i < array.length; i += 3) {
            const p = bend(base[i], base[i + 1], base[i + 2], shape, ripple, time);
            array[i] = p[0]; array[i + 1] = p[1]; array[i + 2] = p[2];
          }
          part.attribute.needsUpdate = true;
        }
        v.roll -= speed * dt / .55;
        for (const {node, at} of v.spin) {
          const p = bend(at.x, at.y, at.z, shape, ripple, time);
          node.position.set(p[0], Math.max(.3, p[1]), p[2]);
          node.rotation.set(car.lean, 0, v.roll);
        }
        v.disc.position.set(car.x, sim.heightAt(state.map, car.x, car.z) + .25, car.z);
        v.disc.scale.setScalar(state.scale);
        if (car.boosting) puff(car.x - Math.cos(car.dir) * 2, car.y + 1.3, car.z - Math.sin(car.dir) * 2, Math.random() < .5 ? '#ffffff' : TEAMS[car.team], 1, 4, -3, .35, .55);
      }
      state.pads.forEach((pad, i) => {
        const treat = pads[i];
        if (!treat) return;
        treat.visible = pad.wait <= 0;
        treat.rotation.y = time * 1.6 + i;
        treat.position.y = Math.sin(time * 3 + i) * .18;
        treat.parent.position.y = sim.heightAt(state.map, pad.x, pad.z);
      });
      // Every vertex is a point of the sim's skin.
      const p = ballMesh.geometry.attributes.position, array = p.array;
      // Goo is drawn exactly as it is simulated: no fake wobble or stretch on top.
      if (sheet) {
        sim.DIRS.forEach((d, i) => { for (let k = 0; k < 3; k++) sheet.points[i * 3 + k] = d[k] * b.r + b.skin[i * 3 + k]; });
        sheet.fill(sheet.points, array);
      } else {
      const pace = Math.hypot(b.vx, b.vy, b.vz), soft = Math.min(1, 40 / b.kind.stiff);
      const wobble = Math.min(.12, b.squish * .08 + pace * .002) * soft;
      // A moving ball draws out into a droplet along the way it is going.
      const drawn = Math.min(.45, pace * .016) * soft, mx = pace ? b.vx / pace : 0, my = pace ? b.vy / pace : 0, mz = pace ? b.vz / pace : 0;
      sim.DIRS.forEach(([ux, uy, uz], i) => {
        const o = i * 3;
        const k = 1 + wobble * Math.sin(ux * 5 + time * 17) * Math.sin(uz * 4 + uy * 5 + time * 13);
        const bulge = 1 + Math.max(-.2, Math.min(.3, (ux * (b.sx || 0) + uy * (b.sy || 0) + uz * (b.sz || 0)) * .16));
        const x = (ux * b.r + b.skin[o]) * k * bulge, y = (uy * b.r + b.skin[o + 1]) * k * bulge, z = (uz * b.r + b.skin[o + 2]) * k * bulge;
        // The tail stretches out far more than the nose.
        const along = x * mx + y * my + z * mz, pull = along * drawn * (along < 0 ? 1.3 : .3);
        array[o] = x * (1 - drawn * .25) + mx * (pull + along * drawn * .25);
        array[o + 1] = Math.max(sim.heightAt(state.map, b.x, b.z) - b.y, y * (1 - drawn * .25) + my * (pull + along * drawn * .25));
        array[o + 2] = z * (1 - drawn * .25) + mz * (pull + along * drawn * .25);
      });
      }
      p.needsUpdate = true;
      ballMesh.geometry.computeVertexNormals();
      ballGroup.position.set(b.x, b.y, b.z);
      const speed = Math.hypot(b.vx, b.vy, b.vz);
      mouthO.visible = speed > 24 || b.squish > b.r * .3;
      const k = b.r / 2.4;
      face.scale.setScalar(k);
      landing.visible = b.y > b.r + 1.5;
      landing.position.set(b.x, sim.heightAt(state.map, b.x, b.z) + .2, b.z);
      landing.scale.setScalar(b.r * (.6 + Math.min(.6, b.y / 25)));

      for (const bit of bits) {
        if (!bit.m.visible) continue;
        bit.life -= dt;
        bit.vy -= bit.fall * dt;
        bit.m.position.x += bit.vx * dt; bit.m.position.y = Math.max(.15, bit.m.position.y + bit.vy * dt); bit.m.position.z += bit.vz * dt;
        bit.m.rotation.x += dt * 9;
        bit.m.scale.setScalar(Math.max(.01, Math.min(1, bit.life * 3)) * bit.size);
        if (bit.life <= 0) bit.m.visible = false;
      }
      mouths.forEach(m => {
        m.chomp = Math.max(0, m.chomp - dt);
        m.jaw.position.y = A.goalH + .9 + (m.chomp ? Math.abs(Math.sin(m.chomp * 11)) * 3 : Math.sin(time * 2) * .12);
      });
      const excited = state.phase === 'goal' ? 3 : 1;
      for (const f of crowd) f.fan.position.y = f.base + Math.max(0, Math.sin(time * 5 * (excited > 1 ? 2 : 1) + f.phase)) * .35 * excited;
      clouds.forEach(c => { c.position.x = c.position.x > 150 ? -150 : c.position.x + dt * 1.2; });
      for (const item of balloons) item.g.position.y = 17 + Math.sin(time + item.phase) * 1.4;
      shake = Math.max(0, shake - dt * 2);

      const rects = !views.length ? [{x: 0, y: 0, w: width, h: height}]
        : views.map((_, i) => {
          const cols = views.length > 4 ? 4 : views.length > 1 ? 2 : 1, rows = views.length > 2 ? 2 : 1;
          return {x: (i % cols) * width / cols, y: Math.floor(i / cols) * height / rows, w: width / cols, h: height / rows};
        });
      renderer.setScissorTest(true);
      renderer.shadowMap.needsUpdate = true;
      if (views.length % 2 && views.length > 1) { renderer.setViewport(0, 0, width, height); renderer.setScissor(0, 0, width, height); renderer.clear(); }
      rects.forEach((rect, i) => {
        const cam = cams[i], car = views[i] && state.cars.find(c => c.id === views[i].id);
        cam.aspect = rect.w / rect.h;
        cam.fov = car ? 62 : 46;
        cam.updateProjectionMatrix();
        if (car) chaseCamera(cam, follow[i], car, b, views[i].ballCam, dt);
        else partyCamera(cam, state, dt);
        if (shake && !still.matches) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; }
        // The ball's face sits on whichever side the camera is on.
        spot.copy(cam.position).sub(ballGroup.position).normalize();
        face.position.copy(ballGroup.position).addScaledVector(spot, b.r * 1.03 + sim.dentAt(b, spot.x, spot.y, spot.z));
        face.lookAt(cam.position);
        renderer.setViewport(rect.x, height - rect.y - rect.h, rect.w, rect.h);
        renderer.setScissor(rect.x, height - rect.y - rect.h, rect.w, rect.h);
        renderer.render(scene, cam);
      });
      for (const car of state.cars) {
        const v = cars.get(car.id);
        if (!v) continue;
        spot.set(car.x, car.y + 5.2, car.z).project(cams[0]);
        const show = !views.length && spot.z < 1 && Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1;
        v.tag.hidden = !show;
        if (show) v.tag.style.transform = `translate(${(spot.x + 1) / 2 * width}px, ${(1 - spot.y) / 2 * height}px) translate(-50%, -100%)`;
      }
      return rects;
    }

    // Which way a split-screen view's camera is looking, so its driver's stick can follow it.
    const heading = i => Math.atan2(follow[i].look.z - follow[i].pos.z, follow[i].look.x - follow[i].pos.x);
    return {reset, events, render, heading};
  }
  root.WobbleArt = {create, TEAMS};
})(this);
