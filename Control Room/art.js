'use strict';
// Everything three.js: the four parks, rides, workers, guidance and cameras. The TV and the phones
// both use this file, drawing either the real state or the snapshot a phone is sent.
// The bundled three.js is trimmed (see Paradox/three.min.js): no planes, sprites or instancing.
(() => {
  window.controlArt = (canvas, sim, {lite = false} = {}) => {
    const renderer = new THREE.WebGLRenderer({canvas, antialias: !lite, powerPreference: 'high-performance'});
    renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.25 : 1.5));
    renderer.shadowMap.enabled = !lite;
    renderer.shadowMap.autoUpdate = false;   // one shadow pass serves every split-screen view
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color();
    scene.fog = new THREE.Fog('#000000', 40, 140);
    const daylight = new THREE.Color(), night = new THREE.Color('#05060f'), gale = new THREE.Color('#2b3a4a');
    const sky = new THREE.HemisphereLight('#fff0e0', '#3a4a7a', 1.7);
    const sun = new THREE.DirectionalLight('#ffe0b8', 2);
    sun.position.set(-30, 55, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {left: -62, right: 62, top: 50, bottom: -50, far: 160});
    scene.add(sky, sun);
    const camera = new THREE.PerspectiveCamera(68, 1, .3, 700);

    // ---------- small tools ----------
    const materials = new Map();
    const solid = color => {
      if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({color, roughness: .7}));
      return materials.get(color);
    };
    const glow = (color, extra) => new THREE.MeshBasicMaterial({color, ...extra});
    let world;   // everything belonging to the current map, rebuilt when it changes
    const mesh = (geometry, material, parent = world, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const boxG = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const tubeG = (top, bottom, h, sides = 12) => new THREE.CylinderGeometry(top, bottom, h, sides);
    const box = (w, h, d, color, parent, x, y, z) => mesh(boxG(w, h, d), solid(color), parent, x, y, z);
    const tube = (top, bottom, h, color, parent, x, y, z, sides) => mesh(tubeG(top, bottom, h, sides), solid(color), parent, x, y, z);
    const ball = (r, color, parent, x, y, z) => mesh(new THREE.SphereGeometry(r, 10, 8), solid(color), parent, x, y, z);
    const group = (x = 0, y = 0, z = 0, parent = world) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

    // Scenery that never moves is melted into one mesh, so a huge park still draws quickly.
    let baked;
    const stamp = new THREE.Mesh(), tint = new THREE.Color();
    function bake(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      stamp.position.set(x, y, z);
      stamp.rotation.set(rx, ry, rz);
      stamp.updateMatrix();
      g.applyMatrix4(stamp.matrix);
      tint.set(color);
      const points = g.attributes.position.array, normals = g.attributes.normal.array;
      for (let i = 0; i < points.length; i += 3) {
        baked.position.push(points[i], points[i + 1], points[i + 2]);
        baked.normal.push(normals[i], normals[i + 1], normals[i + 2]);
        baked.color.push(tint.r, tint.g, tint.b);
      }
    }
    const slab = (w, h, d, color, x, y, z, ry) => bake(boxG(w, h, d), color, x, y, z, 0, ry);
    const post = (top, bottom, h, color, x, y, z, sides) => bake(tubeG(top, bottom, h, sides), color, x, y, z);
    const spike = (r, h, color, x, y, z, sides = 7) => bake(new THREE.ConeGeometry(r, h, sides), color, x, y, z);

    // Flat cards that always face the camera drawing them.
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
    quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    const billboards = new Set();
    function textSprite(width, height, draw, scale, parent = world) {
      const c = document.createElement('canvas');
      c.width = width; c.height = height;
      const texture = new THREE.CanvasTexture(c);
      texture.colorSpace = THREE.SRGBColorSpace;
      const sprite = mesh(quad, glow('#ffffff', {map: texture, transparent: true, depthTest: false, depthWrite: false, fog: false}), parent);
      sprite.renderOrder = 10;
      sprite.scale.set(width / 100 * scale, height / 100 * scale, 1);
      billboards.add(sprite);
      let drawn;
      sprite.paint = (signature, ...args) => {
        if (signature === drawn) return;
        drawn = signature;
        const g = c.getContext('2d');
        g.clearRect(0, 0, width, height);
        draw(g, ...args);
        texture.needsUpdate = true;
      };
      return sprite;
    }
    const pill = (g, x, y, w, h, r, fill, stroke) => {
      g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill();
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = 6; g.stroke(); }
    };
    const words = (g, text, x, y, size, color, width) => {
      g.font = `900 ${size}px ui-rounded, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = color; g.fillText(text, x, y, width);
    };
    const sign = (text, color, x, y, z, scale = 1.4) => {
      const s = textSprite(300, 70, g => { pill(g, 4, 4, 292, 62, 31, '#14162be6', color); words(g, text, 150, 36, 32, '#fff', 270); }, scale);
      s.position.set(x, y, z);
      s.paint('once');
      return s;
    };

    // ---------- rides ----------
    // Each builder returns the function that animates it; `run` only advances while the ride works.
    // They are drawn at `size` units of radius and scaled to the map's footprint.
    const builders = {
      ferris: {size: 3.6, build(g, a) {
        for (const s of [-1, 1]) for (const d of [-1, 1]) { const leg = box(.3, 6.8, .3, '#e8e2ff', g, s * 1.6, 3, d * .9); leg.rotation.z = s * .48; }
        const wheel = group(0, 6.2, 0, g);
        mesh(new THREE.TorusGeometry(4.6, .16, 8, 40), solid(a[0]), wheel);
        mesh(new THREE.TorusGeometry(3.4, .08, 8, 32), solid(a[3]), wheel);
        const cars = [];
        for (let i = 0; i < 10; i++) {
          const t = i / 10 * Math.PI * 2;
          box(.08, 9.2, .08, '#e8e2ff', wheel, 0, 0, 0).rotation.z = t;
          const car = group(Math.cos(t) * 4.6, Math.sin(t) * 4.6, .4, wheel);
          box(.9, .75, .9, a[i % 3], car, 0, -.3, 0);
          cars.push(car);
        }
        return run => { wheel.rotation.z = run * .35; for (const car of cars) car.rotation.z = -wheel.rotation.z; };
      }},
      coaster: {size: 4, build(g, a) {
        const along = u => { const t = u * Math.PI * 2; return new THREE.Vector3(Math.cos(t) * 3.5, 3.4 + Math.sin(t * 3) * 1.9 + Math.sin(t) * 1.4, Math.sin(t) * 3.2); };
        for (let i = 0; i < 48; i++) {
          const from = along(i / 48), to = along((i + 1) / 48), rail = box(.3, .2, from.distanceTo(to) + .1, a[0], g, 0, 0, 0);
          rail.position.copy(from).lerp(to, .5);
          rail.lookAt(g.position.x + to.x * g.scale.x, to.y * g.scale.x, g.position.z + to.z * g.scale.x);
          if (i % 2 === 0) tube(.09, .12, from.y, '#f2e9d8', g, from.x, from.y / 2, from.z, 6);
        }
        const cars = [0, 1, 2, 3, 4].map(i => box(.9, .6, 1.1, i ? a[3] : a[1], g, 0, 0, 0));
        return run => cars.forEach((car, i) => {
          const u = ((run * .11 - i * .045) % 1 + 1) % 1, next = along(u + .01), s = g.scale.x;
          car.position.copy(along(u));
          car.lookAt(g.position.x + next.x * s, next.y * s, g.position.z + next.z * s);
          car.position.y += .45;
        });
      }},
      carousel: {size: 3.3, build(g, a) {
        tube(3.2, 3.3, .5, '#f4ead2', g, 0, .25, 0, 28);
        const spin = group(0, 0, 0, g);
        tube(.45, .45, 4, a[1], spin, 0, 2.4, 0);
        mesh(new THREE.ConeGeometry(3.5, 1.8, 16), solid(a[0]), spin, 0, 5, 0);
        ball(.35, a[1], spin, 0, 6.1, 0);
        const beasts = Array.from({length: 8}, (_, i) => {
          const t = i / 8 * Math.PI * 2, beast = group(Math.cos(t) * 2.4, 1.4, Math.sin(t) * 2.4, spin);
          beast.rotation.y = -t;
          tube(.05, .05, 3.2, a[1], beast, 0, .9, 0, 6);
          box(.45, .5, 1.05, ['#ffffff', a[2], a[3], a[1]][i % 4], beast, 0, 0, 0);
          box(.3, .55, .3, '#ffffff', beast, 0, .4, .55);
          return beast;
        });
        return run => { spin.rotation.y = run * .7; beasts.forEach((b, i) => { b.position.y = 1.4 + Math.sin(run * 3 + i * 1.7) * .3; }); };
      }},
      splash: {size: 3.9, build(g, a, theme) {
        tube(3.8, 3.9, .7, '#8fa4b9', g, 0, .35, 0, 28);
        tube(3.45, 3.45, .1, theme.water === '#04040f' ? '#b06bff' : '#39c6e8', g, 0, .72, 0, 28);
        box(2.2, 5.6, 2, '#a9744f', g, 1.4, 2.8, -1.6);
        box(1.4, .25, 5.6, a[1], g, .1, 3.2, .1).rotation.set(.68, -.55, 0);
        const log = group(0, 0, 0, g);
        tube(.45, .45, 1.6, a[0], log, 0, 0, 0, 10).rotation.x = Math.PI / 2;
        const drops = Array.from({length: 16}, () => ball(.12, '#dff6ff', g, 0, 0, 0));
        return run => {
          const u = (run * .25) % 1;
          if (u < .45) log.position.set(1.4 - u / .45 * 2.6, 5.6 - u / .45 * 4.6, -1.5 + u / .45 * 3);
          else { const t = (u - .45) / .55 * Math.PI * 1.5; log.position.set(-1.2 + Math.sin(t) * 2, 1, 1.5 - (1 - Math.cos(t))); }
          drops.forEach((d, i) => {
            const t = (run * 1.6 + i / 16) % 1;
            d.position.set(-1.2 + Math.cos(i) * t * 2, 1 + Math.sin(t * Math.PI) * 1.8, 1.6 + Math.sin(i) * t * 2);
          });
        };
      }},
      bumper: {size: 3.5, build(g, a) {
        tube(3.5, 3.6, .35, '#3a3f66', g, 0, .17, 0, 28);
        mesh(new THREE.TorusGeometry(3.45, .2, 8, 32), solid(a[1]), g, 0, .55, 0).rotation.x = Math.PI / 2;
        for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; tube(.1, .1, 3.4, '#e8e2ff', g, Math.cos(t) * 3.3, 1.9, Math.sin(t) * 3.3, 6); }
        mesh(new THREE.TorusGeometry(3.3, .14, 8, 32), solid(a[3]), g, 0, 3.6, 0).rotation.x = Math.PI / 2;
        const cars = a.map(color => {
          const car = group(0, .65, 0, g);
          tube(.55, .65, .45, color, car, 0, 0, 0, 12);
          tube(.04, .04, 1, '#e8e2ff', car, 0, .6, -.3, 5);
          return car;
        });
        return run => cars.forEach((car, i) => {
          const t = run * (.7 + i * .17) + i * 1.7, r = 1.2 + Math.sin(run * .9 + i * 2) * 1.1;
          car.position.set(Math.cos(t) * r, .65, Math.sin(t) * r);
          car.rotation.y = -t;
        });
      }},
      stand: {size: 1.9, build(g, a) {
        box(3, 1.5, 1.8, '#f4ead2', g, 0, .75, 0);
        for (const x of [-1.4, 1.4]) tube(.08, .08, 2, a[1], g, x, 2.3, .8, 8);
        for (let i = 0; i < 6; i++) box(.56, .16, 2.4, i % 2 ? '#ffffff' : a[0], g, -1.4 + i * .56, 3.35, .1).rotation.x = .18;
        const treats = Array.from({length: 14}, (_, i) => ball(.16, '#fff1a8', g, Math.cos(i * 2.4) * .5, 1.65, Math.sin(i * 2.4) * .3));
        return run => treats.forEach((c, i) => { c.position.y = 1.65 + Math.abs(Math.sin(run * 5 + i)) * .45; });
      }},
      drop: {size: 3, build(g, a) {
        tube(2.7, 2.9, .5, '#4a4f74', g, 0, .25, 0, 20);
        tube(.55, .8, 15, '#e8e2ff', g, 0, 7.5, 0, 10);
        for (let y = 2; y < 15; y += 2.6) mesh(new THREE.TorusGeometry(.85, .12, 6, 16), solid(a[1]), g, 0, y, 0).rotation.x = Math.PI / 2;
        ball(1.1, a[0], g, 0, 15.6, 0);
        const car = group(0, 1.4, 0, g);
        mesh(new THREE.TorusGeometry(1.6, .45, 8, 20), solid(a[2]), car).rotation.x = Math.PI / 2;
        for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2; box(.35, .7, .35, a[3], car, Math.cos(t) * 1.7, .55, Math.sin(t) * 1.7); }
        return run => { const u = (run * .16) % 1; car.position.y = 1.4 + (u < .75 ? u / .75 * 12 : (1 - (u - .75) / .25) ** 2 * 12); };
      }},
      swing: {size: 4, build(g, a) {
        for (const x of [-2.6, 2.6]) for (const s of [-1, 1]) box(.35, 8, .35, '#e8e2ff', g, x, 3.5, s * 1.6).rotation.x = -s * .42;
        tube(.3, .3, 6, a[1], g, 0, 6.9, 0, 8).rotation.z = Math.PI / 2;
        const arm = group(0, 6.9, 0, g);
        for (const x of [-1.6, 1.6]) box(.2, 5.2, .2, '#cfd4e0', arm, x, -2.6, 0);
        box(5.4, 1, 1.9, a[0], arm, 0, -5.4, 0);
        for (const x of [-2.9, 2.9]) mesh(new THREE.ConeGeometry(.9, 2, 4), solid(a[1]), arm, x, -5, 0).rotation.z = x > 0 ? -1.2 : 1.2;
        tube(.1, .1, 3, '#8a5a3a', arm, 0, -3.6, 0, 6);
        box(2, 1.3, .08, a[2], arm, 0, -3, 0);
        return run => { arm.rotation.x = Math.sin(run * 1.5) * .9; };
      }},
    };

    // ---------- landscapes ----------
    const scatter = (count, fn) => { for (let i = 0; i < count; i++) fn(i, i * 2.39996, (i * .6180339) % 1); };
    function points(count, place, color, size) {
      const p = new THREE.Points(new THREE.BufferGeometry().setFromPoints(Array.from({length: count}, (_, i) => place(i))), new THREE.PointsMaterial({color, size}));
      p.frustumCulled = false;
      world.add(p);
      return p;
    }
    // Each returns what needs to move every frame.
    const landscapes = {
      pier(map) {
        const [W, H] = map.half;
        for (let x = -W; x <= W; x += 5) for (const z of [-H - .3, H + .3]) { post(.14, .14, 1.4, '#f2d9b0', x, .7, z, 6); slab(.5, .5, .5, map.theme.accent[Math.abs(x / 5) % 4], x, 1.6, z); }
        for (let z = -H; z <= H; z += 5) for (const x of [-W - .3, W + .3]) post(.14, .14, 1.4, '#f2d9b0', x, .7, z, 6);
        for (const x of [-W, -W / 2, 0, W / 2, W]) for (const z of [-H + 2, 0, H - 2]) post(.8, .8, 8, '#4f3a36', x, -5, z, 8);
        // A lighthouse on its rock, with a sweeping beam.
        post(6, 9, 4, '#5a5f6e', -W - 18, -1, -H + 6);
        for (let i = 0; i < 6; i++) post(2.6 - i * .2, 2.8 - i * .2, 3.4, i % 2 ? '#e8445a' : '#f4ead2', -W - 18, 2.6 + i * 3.4, -H + 6);
        const beam = group(-W - 18, 23, -H + 6);
        ball(1.3, '#fff3b0', beam, 0, 0, 0);
        mesh(new THREE.ConeGeometry(3.5, 34, 12, 1, true), glow('#fff3b0', {transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide}), beam, 17, 0, 0).rotation.z = Math.PI / 2;
        const boats = [[W + 14, 10, '#e8445a'], [-W - 12, 24, '#4aa8ff'], [12, H + 14, '#ffd166'], [-20, -H - 16, '#65e7cb']].map(([x, z, color]) => {
          const boat = group(x, -1.4, z);
          box(5, 1.2, 2.4, color, boat, 0, 0, 0);
          tube(.12, .12, 5, '#f4ead2', boat, 0, 3, 0, 6);
          mesh(new THREE.ConeGeometry(1.8, 4, 3), solid('#fff7e8'), boat, .6, 3.2, 0);
          return boat;
        });
        return time => { beam.rotation.y = time * .7; boats.forEach((b, i) => { b.position.y = -1.4 + Math.sin(time * 1.3 + i) * .35; b.rotation.z = Math.sin(time + i) * .07; }); };
      },
      frost(map) {
        const [W, H] = map.half;
        scatter(46, (i, a, u) => {
          const d = 1.18 + u * .5, x = Math.cos(a) * W * d * 1.15, z = Math.sin(a) * H * d * 1.2, tall = 14 + u * 22;
          spike(tall * .62, tall, '#7f93b4', x, tall / 2 - 4, z, 6);
          spike(tall * .25, tall * .4, '#ffffff', x, tall * .8 - 4, z, 6);
        });
        for (const [x, z, w, d] of map.walls) for (let i = 0; i < Math.max(w, d) / 3; i++) {
          const along = -Math.max(w, d) / 2 + 1.5 + i * 3;
          spike(1, .7 + (i % 3) * .3, '#b8c9e0', x + (w > d ? along : 0), 2.3, z + (w > d ? 0 : along), 5);
        }
        const snow = points(900, i => new THREE.Vector3(Math.sin(i * 91.7) * W, (i * .37) % 24, Math.cos(i * 47.3) * H), '#ffffff', .18);
        const aurora = [['#4dffb0', 0], ['#7aa8ff', 1], ['#c58cff', 2]].map(([color, i]) => {
          const band = mesh(new THREE.TorusGeometry(85 + i * 9, 2.2, 3, 48, Math.PI * .8), glow(color, {transparent: true, opacity: .28, depthWrite: false, fog: false}), world, 0, 4 + i * 4, -30);
          band.rotation.z = .3;
          return band;
        });
        return time => { snow.position.y = -((time * 2.4) % 8); aurora.forEach((b, i) => { b.material.opacity = .2 + Math.sin(time * .6 + i * 2) * .12; }); };
      },
      temple(map) {
        const [W, H] = map.half;
        for (const x of [-32, 0, 32]) {   // rope bridges over the river
          for (let z = .5; z <= 7.5; z += 1) slab(7, .12, .8, '#8a5a32', x, .1, z);
          for (const side of [-3.6, 3.6]) { for (const z of [.5, 4, 7.5]) post(.15, .15, 1.6, '#6a4326', x + side, .8, z, 6); slab(.12, .12, 7, '#e0c088', x + side, 1.5, 4); }
        }
        for (let i = 0; i < 6; i++) slab(34 - i * 5, 3.4, 22 - i * 3.2, i % 2 ? '#a39775' : '#8d8266', 0, 1.7 + i * 3.4, -H - 18);
        slab(5, 4, 5, '#ffb627', 0, 24, -H - 18);
        scatter(110, (i, a, u) => {
          const d = 1.12 + u * .45, x = Math.cos(a) * W * d, z = Math.sin(a) * H * d * 1.08, tall = 5 + u * 8;
          if (Math.abs(x) < 22 && z < 0) return;
          post(.4, .6, tall, '#6a4a2c', x, tall / 2, z, 6);
          spike(3 + u * 2, 4, i % 2 ? '#2f7a3a' : '#3f8f44', x, tall + 1, z);
        });
        const flames = [];
        for (const [x, z, w, d] of map.walls) for (const end of [-1, 1]) {
          const fx = x + (w > d ? end * (w / 2 - .5) : 0), fz = z + (w > d ? 0 : end * (d / 2 - .5));
          post(.18, .12, .9, '#5a3a1a', fx, 2.3, fz, 6);
          if (flames.length < (lite ? 14 : 44)) flames.push(mesh(new THREE.SphereGeometry(.32, 8, 6), glow('#ffb13d'), world, fx, 3, fz));
        }
        const falls = points(500, i => new THREE.Vector3(-W - 2 - Math.random(), (i * .29) % 16, (i % 40) * .2), '#c9f4ff', .35);
        slab(6, 18, 12, '#6d7a5a', -W - 7, 8, 4);
        return time => { falls.position.y = -((time * 9) % 4) + 1; flames.forEach((f, i) => f.scale.setScalar(.85 + Math.sin(time * 11 + i * 3) * .2)); };
      },
      orbit(map) {
        const [W, H] = map.half;
        points(1400, i => {
          const a = i * 2.39996, y = 1 - (i + .5) / 700, r = Math.sqrt(Math.max(0, 1 - y * y));
          return new THREE.Vector3(Math.cos(a) * r * 320, y * 320, Math.sin(a) * r * 320);
        }, '#dfe6ff', 1.1);
        const planet = mesh(new THREE.SphereGeometry(90, 32, 24), new THREE.MeshStandardMaterial({color: '#3f7fd9', roughness: .9, fog: false}), world, 90, -130, -150);
        const halo = mesh(new THREE.TorusGeometry(130, 3, 4, 64), glow('#c9a0ff', {fog: false}), world, 90, -130, -150);
        halo.rotation.x = 1.9;
        for (const x of [-W, W]) for (const z of [-H, H]) {
          post(3, 4, 2, '#8d97c9', x * 1.14, 0, z * 1.14);
          bake(new THREE.SphereGeometry(3, 12, 8), '#59f0ff', x * 1.14, 2.6, z * 1.14);
        }
        for (let x = -W; x <= W; x += 4) for (const z of [-H - .4, H + .4]) slab(2.6, .5, .5, map.theme.accent[0], x, .3, z);
        for (let z = -H; z <= H; z += 4) for (const x of [-W - .4, W + .4]) slab(.5, .5, 2.6, map.theme.accent[1], x, .3, z);
        for (const x of [-30, 0, 30]) slab(8, 1.4, H * 2.3, '#2a2f55', x, -4, 0);
        const moons = [[55, '#ffd166', .14], [70, '#ff8ac4', -.09]].map(([r, color, speed]) => ({m: ball(4, color, world, r, 20, 0), r, speed}));
        return time => { planet.rotation.y = time * .02; for (const {m, r, speed} of moons) m.position.set(Math.cos(time * speed) * r, 22, Math.sin(time * speed) * r); };
      },
    };

    // ---------- building a map ----------
    let level;
    function ground(map) {
      const [W, H] = map.half, scale = 10, c = document.createElement('canvas');
      c.width = W * 2 * scale; c.height = H * 2 * scale;
      const g = c.getContext('2d'), px = x => (x + W) * scale, pz = z => (z + H) * scale, t = map.theme;
      g.fillStyle = t.ground; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = t.alt;
      if (map.key === 'pier') for (let y = 0; y < c.height; y += 24) g.fillRect(0, y, c.width, 12);
      else if (map.key === 'orbit') { for (let x = 0; x < W * 2; x += 4) for (let z = 0; z < H * 2; z += 4) if ((x + z) % 8) g.fillRect(x * scale, z * scale, 4 * scale, 4 * scale); }
      else scatter(900, (i, a, u) => { g.beginPath(); g.arc((i * 137.5) % c.width, (i * 71.3) % c.height, 5 + u * 22, 0, Math.PI * 2); g.fill(); });
      // Painted footpaths follow the real walking routes, so they never run into a wall.
      g.strokeStyle = t.path; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 26;
      for (const r of map.rides) {
        const path = sim.route(map, map.spawn, r.at) ?? [];
        g.beginPath(); g.moveTo(px(map.spawn.x), pz(map.spawn.z));
        path.forEach((p, i) => {
          const before = path[i - 1] ?? map.spawn;
          if (Math.hypot(p.x - before.x, p.z - before.z) > 3) g.moveTo(px(p.x), pz(p.z));   // a teleport
          else if (i % 3 === 0 || i === path.length - 1) g.lineTo(px(p.x), pz(p.z));
        });
        g.stroke();
      }
      for (const r of map.rides) { g.fillStyle = t.pad; g.beginPath(); g.arc(px(r.x), pz(r.z), (r.solid + .8) * scale, 0, Math.PI * 2); g.fill(); }
      const texture = new THREE.CanvasTexture(c);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      mesh(boxG(W * 2, 1, H * 2), new THREE.MeshStandardMaterial({map: texture, roughness: .9}), world, 0, -.5, 0).receiveShadow = true;
    }

    function itemModel(item, parent) {
      const g = group(0, 0, 0, parent), color = sim.ITEMS[item];
      if (item === 'fuse') { tube(.28, .28, .8, color, g, 0, 0, 0); for (const y of [-.45, .45]) tube(.3, .3, .14, '#cfd4e0', g, 0, y, 0); }
      if (item === 'gear') { mesh(new THREE.TorusGeometry(.4, .15, 6, 8), solid(color), g); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; box(.16, .16, .22, color, g, Math.cos(a) * .55, Math.sin(a) * .55, 0); } }
      if (item === 'water') { tube(.42, .3, .6, color, g, 0, 0, 0); mesh(new THREE.TorusGeometry(.4, .04, 6, 16, Math.PI), solid('#cfd4e0'), g, 0, .28, 0); }
      if (item === 'corn') { tube(.4, .26, .6, '#e8445a', g, 0, -.1, 0, 8); for (let i = 0; i < 6; i++) ball(.17, color, g, Math.cos(i) * .2, .28 + (i % 2) * .12, Math.sin(i) * .2); }
      return g;
    }

    function load(key) {
      if (level?.key === key) return;
      if (world) {
        scene.remove(world);
        world.traverse(o => {
          o.geometry?.dispose();
          if (o.material?.map) { o.material.map.dispose(); o.material.dispose(); }
        });
        billboards.clear();
      }
      world = new THREE.Group();
      scene.add(world);
      const map = sim.maps[key], t = map.theme, [W, H] = map.half;
      level = {key, map};
      daylight.set(t.sky);
      baked = {position: [], normal: [], color: []};
      ground(map);
      mesh(boxG(900, .1, 900), solid(t.sea), world, 0, key === 'orbit' ? -200 : -7, 0).visible = key !== 'orbit';

      const wallTall = 1.8;   // low enough to see the park over, too high to walk through
      for (const [x, z, w, d] of map.walls) {
        slab(w, wallTall, d, t.wall, x, wallTall / 2, z);
        slab(w + .2, .35, d + .2, key === 'orbit' ? t.accent[0] : key === 'frost' ? '#ffffff' : key === 'temple' ? '#6f8a4a' : t.path, x, wallTall + .1, z);
      }
      const bridged = key === 'temple';
      for (const [x, z, w, d] of map.water) {
        slab(w, .12, d, t.water, x, .04, z);
        if (bridged) continue;
        for (const s of [-1, 1]) { slab(w + .6, .4, .5, t.path, x, .2, z + s * d / 2); slab(.5, .4, d + .6, t.path, x + s * w / 2, .2, z); }
      }
      for (const [i, tree] of map.trees.entries()) {
        if (map.tree === 'pine') {
          post(.25, .35, 1.4, '#6a4a2c', tree.x, .7, tree.z, 6);
          for (let k = 0; k < 3; k++) spike(1.15 - k * .28, 1.8, k === 2 ? '#dcecf6' : '#2f6b4f', tree.x, 1.9 + k * 1.05 + (i % 3) * .2, tree.z);
        } else {
          post(.22, .34, 4, '#7a5530', tree.x, 2, tree.z, 6);
          for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; bake(boxG(2.4, .08, .6), i % 2 ? '#3f9a3f' : '#57b043', tree.x + Math.cos(a) * 1.1, 4 - .2, tree.z + Math.sin(a) * 1.1, 0, -a, -.35); }
        }
      }

      level.zones = [];
      for (const zone of map.zones) {
        const look = {ice: ['#9fe0ff', .55], mud: ['#5a3d22', .85], belt: ['#22263f', .9]}[zone.kind];
        mesh(boxG(zone.w, .1, zone.d), glow(look[0], {transparent: true, opacity: look[1], depthWrite: false}), world, zone.x, zone.kind === 'belt' ? .09 : .06, zone.z);
        if (zone.kind !== 'belt') continue;
        const length = zone.dx ? zone.w : zone.d, arrows = [];
        const shape = new THREE.CircleGeometry(1.2, 3);
        for (let at = 0; at < length - 2; at += 3.5) {
          const arrow = mesh(shape, glow('#ffd166', {side: THREE.DoubleSide}), world, zone.x, .16, zone.z);
          arrow.rotation.set(-Math.PI / 2, 0, Math.atan2(-zone.dz, zone.dx));
          arrows.push(arrow);
        }
        level.zones.push({zone, length, arrows});
      }

      level.portals = map.portals.flatMap((pair, i) => pair.map(pad => {
        const color = ['#59f0ff', '#ff5fd2', '#a8ff5f'][i % 3];
        const ring = mesh(new THREE.TorusGeometry(1.5, .2, 8, 28), glow(color), world, pad.x, .25, pad.z);
        ring.rotation.x = Math.PI / 2;
        mesh(tubeG(1.3, 1.3, 4, 20), glow(color, {transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide}), world, pad.x, 2, pad.z);
        return ring;
      }));

      level.rides = map.rides.map(r => {
        const {size, build} = builders[r.type], scale = r.solid / size;
        const g = group(r.x, 0, r.z);
        g.scale.setScalar(scale);
        const animate = build(g, t.accent, t);
        if (!lite) g.traverse(m => { if (m.isMesh) m.castShadow = true; });
        slab(1, 1.2, .5, '#2b2f4a', r.at.x + 1.5, .6, r.at.z - 1.2);   // the repair panel
        const lamp = mesh(new THREE.SphereGeometry(.24, 10, 8), glow('#4dff9a'), world, r.at.x + 1.5, 1.45, r.at.z - 1.2);
        sign(r.name, t.accent[0], r.x, r.type === 'drop' ? 19 * scale : r.type === 'stand' ? 5.5 : 11.5 * Math.min(1.2, scale), r.z, 1.5);
        return {key: r.key, animate, lamp, run: 0};
      });
      for (const [item, at] of Object.entries(map.items)) {
        post(.75, .85, .8, '#2b2f4a', at.x, .4, at.z);
        itemModel(item, world).position.set(at.x, 1.4, at.z);
        sign(map.itemNames[item].toUpperCase(), sim.ITEMS[item], at.x, 2.9, at.z, 1.1);
      }
      level.breakers = map.breakers.map(s => {
        slab(.9, 1.4, .5, '#565d85', s.x, .7, s.z - 1);
        return mesh(new THREE.SphereGeometry(.26, 10, 8), glow('#4dff9a'), world, s.x, 1.65, s.z - 1);
      });
      level.ties = map.tiedowns.map((s, i) => mesh(new THREE.ConeGeometry(.9, 1.1, 4), solid(t.accent[i % 4]), world, s.x, 1.5, s.z - 1.4));
      const animate = landscapes[key](map);

      const geometry = new THREE.BufferGeometry();
      for (const [name, values] of Object.entries(baked)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
      const still3d = mesh(geometry, new THREE.MeshStandardMaterial({vertexColors: true, roughness: .8}), world);
      still3d.castShadow = still3d.receiveShadow = !lite;
      still3d.material.userData.own = true;
      level.animate = animate;

      // ---------- the public, strolling the footpaths ----------
      const shape = new THREE.CapsuleGeometry(.22, .4, 3, 8), head = new THREE.SphereGeometry(.18, 8, 6);
      const paths = map.rides.map(r => [map.spawn, ...(sim.route(map, map.spawn, r.at) ?? [])]);
      level.guests = Array.from({length: lite ? 20 : 56}, (_, i) => ({
        body: mesh(shape, solid(['#d98c8c', '#d9c48c', '#a3d98c', '#8cd9c8', '#8ca9d9', '#b98cd9', '#eeeadd'][i % 7])),
        path: paths[i % paths.length], phase: i * 2.39, speed: .05 + (i % 7) * .008, lane: (i % 5 - 2) * .35,
      }));
      for (const guest of level.guests) mesh(head, solid('#e9c3a0'), guest.body, 0, .58);

      // ---------- things that come and go ----------
      level.workers = new Map();
      level.animals = [];
      level.cards = new Map();
      level.pins = [];
      level.puffs = Array.from({length: lite ? 30 : 72}, () => mesh(new THREE.SphereGeometry(.5, 8, 6), new THREE.MeshBasicMaterial({transparent: true, depthWrite: false})));
      level.rain = points(800, i => new THREE.Vector3(Math.sin(i * 91.7) * W, (i * .137) % 20, Math.cos(i * 47.3) * H), '#cfe8ff', .16);
      // Guidance: a trail on the ground, a pillar of light on the goal and a part held in view.
      const chevron = new THREE.CircleGeometry(.55, 3);
      level.trail = Array.from({length: 28}, () => {
        const m = mesh(chevron, glow('#ffe066', {transparent: true, depthWrite: false, side: THREE.DoubleSide}));
        m.renderOrder = 3;
        return m;
      });
      level.beacon = group();
      mesh(tubeG(1, 1, 30, 16), glow('#ffe066', {transparent: true, opacity: .28, depthWrite: false, side: THREE.DoubleSide}), level.beacon, 0, 15, 0);
      level.pointer = mesh(new THREE.ConeGeometry(.7, 1.4, 4), glow('#ffe066', {depthTest: false, transparent: true}), level.beacon, 0, 4.6, 0);
      level.pointer.rotation.x = Math.PI;
      level.pointer.renderOrder = 9;
      level.held = group();
      level.paths = new Map();
    }

    // ---------- workers ----------
    function worker(id) {
      let w = level.workers.get(id);
      if (w) return w;
      const g = group(), body = group(0, 0, 0, g);
      const shirt = new THREE.MeshStandardMaterial({color: '#ffffff', roughness: .5});
      mesh(new THREE.CapsuleGeometry(.45, .7, 6, 14), shirt, body, 0, .95);
      ball(.34, '#e9c3a0', body, 0, 1.85, 0);
      const cap = mesh(new THREE.SphereGeometry(.38, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), shirt, body, 0, 1.95);
      mesh(boxG(.4, .07, .35), shirt, cap, 0, .02, .38);
      for (const x of [-.11, .11]) ball(.05, '#17121f', body, x, 1.87, .31);
      box(.95, .18, .7, '#f2e94e', body, 0, .8, 0);
      const feet = [-.2, .2].map(x => ball(.17, '#2b2f4a', g, x, .12, .05));
      const ring = mesh(new THREE.RingGeometry(.65, .85, 28), glow('#ffffff', {side: THREE.DoubleSide}), g, 0, .08, 0);
      ring.rotation.x = -Math.PI / 2;
      const beam = mesh(tubeG(.5, .5, 18, 12), glow('#ff8a3d', {transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide}), g, 0, 9, 0);
      const label = textSprite(220, 64, (c, name, color, help) => {
        pill(c, 4, 4, 212, 56, 28, help ? '#ffd166' : '#14162bcc', color);
        words(c, help ? name + ' · HELP!' : name, 110, 34, 30, help ? '#14162b' : '#fff', 190);
      }, 1);
      w = {g, body, feet, shirt, ring, beam, label, carried: group(0, 2.9, 0, g), holding: null};
      level.workers.set(id, w);
      return w;
    }
    function pose(players, time, big) {
      for (const w of level.workers.values()) w.g.visible = w.label.visible = false;
      players.forEach((p, i) => {
        if (p.away) return;
        const w = worker(p.id), phase = time * 11 + i;
        w.g.visible = w.label.visible = true;
        w.g.position.set(p.x, 0, p.z);
        w.g.rotation.y = p.yaw;
        w.g.scale.setScalar(big ? 1.6 : 1);
        w.shirt.color.set(p.color ?? '#fff');
        w.ring.material.color.copy(w.shirt.color);
        w.body.position.y = still ? 0 : p.moving ? Math.abs(Math.sin(phase)) * .18 : p.working ? Math.abs(Math.sin(time * 14)) * .12 : 0;
        w.body.rotation.x = p.working ? .25 : p.moving ? .1 : 0;
        w.feet.forEach((f, n) => { f.position.z = .05 + (p.moving && !still ? Math.sin(phase + n * Math.PI) * .25 : 0); });
        w.beam.visible = Boolean(p.help);
        w.label.position.set(p.x, big ? 5 : p.carry ? 4 : 3, p.z);
        w.label.scale.set(2.2, .64, 1).multiplyScalar(big ? 2.2 : 1);
        w.label.paint(p.name + p.color + p.help, p.name ?? '', p.color ?? '#fff', p.help);
        const item = p.carry?.item ?? null;
        if (item !== w.holding) {
          w.holding = item;
          w.carried.clear();
          if (item && item !== 'critter') itemModel(item, w.carried);
        }
        w.carried.rotation.y = time * 2;
      });
    }

    // ---------- problems ----------
    function animal(i) {
      if (level.animals[i]) return level.animals[i];
      const coat = {pier: '#c98a54', frost: '#f4f8ff', temple: '#8a5a32', orbit: '#7dff8a'}[level.key];
      const g = group();
      box(.7, .7, 1.1, coat, g, 0, .8, 0);
      box(.5, .55, .5, '#f4ead2', g, 0, 1.3, .6);
      for (const x of [-.13, .13]) ball(.07, '#17121f', g, x, 1.4, .87);
      for (const x of [-.22, .22]) for (const z of [-.35, .35]) box(.17, .55, .17, '#4a3628', g, x, .28, z);
      return (level.animals[i] = g);
    }
    function card(job) {
      if (!level.cards.has(job.id)) {
        level.cards.set(job.id, textSprite(420, 170, (g, info) => {
          const edge = info.urgent ? '#ff5d73' : info.alarm ? '#ff9f43' : '#ffd166';
          pill(g, 4, 4, 412, 162, 22, '#14162bee', edge);
          words(g, info.title, 210, 36, 36, edge, 390);
          words(g, info.where, 210, 76, 24, '#c8c4ff', 390);
          words(g, info.what, 210, 114, 30, '#fff', 390);
          pill(g, 24, 144, 372, 10, 5, '#ffffff2e');
          if (info.bar > 0) pill(g, 24, 144, 372 * info.bar, 10, 5, edge);
        }, 1));
      }
      return level.cards.get(job.id);
    }
    function problems(state, time) {
      let critter = 0, pin = 0;
      for (const job of state.jobs) {
        const step = job.steps[job.at], {where, what} = sim.task(job, level.key);
        if (step.type === 'chase') for (const c of step.critters) {
          if (c.done) continue;
          const g = animal(critter++), holder = state.players.find(p => p.id === c.holder);
          g.visible = true;
          if (holder) { g.position.set(holder.x, 2.8, holder.z); g.rotation.y = holder.yaw; }
          else { g.position.set(c.x, still ? 0 : Math.abs(Math.sin(time * 9 + critter)) * .35, c.z); g.rotation.y = c.dir; }
        }
        for (const s of sim.targets(job)) {
          if (pin >= level.pins.length) {
            const ring = mesh(new THREE.TorusGeometry(1.5, .14, 8, 28), glow('#ffd166'));
            ring.rotation.x = Math.PI / 2;
            level.pins.push({ring, fill: mesh(tubeG(1.4, 1.4, .1, 28), glow('#4dff9a'))});
          }
          const {ring, fill} = level.pins[pin++];
          ring.visible = true;
          ring.position.set(s.x, .18, s.z);
          ring.scale.setScalar(1 + (still ? 0 : Math.sin(time * 6) * .12));
          const progress = step.type === 'hold' ? Math.min(1, step.dur ? s.progress / step.dur : s.progress) : 0;
          fill.visible = progress > .02;
          fill.position.set(s.x, .12, s.z);
          fill.scale.set(progress, 1, progress);
        }
        const ride = level.map.rides.find(r => r.key === job.ride), bar = Math.max(0, job.left / job.patience), sprite = card(job);
        sprite.position.set(ride?.x ?? 0, 13, ride?.z ?? 0);
        sprite.paint(what + Math.ceil(bar * 40), {title: job.title, where, what, bar, urgent: bar < .3, alarm: job.alarm});
      }
      for (; critter < level.animals.length; critter++) level.animals[critter].visible = false;
      for (; pin < level.pins.length; pin++) level.pins[pin].ring.visible = level.pins[pin].fill.visible = false;
      for (const [id, sprite] of level.cards) {
        if (state.jobs.some(j => j.id === id)) continue;
        world.remove(sprite); billboards.delete(sprite); sprite.material.map.dispose(); sprite.material.dispose(); level.cards.delete(id);
      }
    }
    function smoke(jobs, time) {
      let used = 0;
      for (const job of jobs) {
        const ride = level.map.rides.find(r => r.key === job.ride);
        if (!ride) continue;
        const hot = job.kind === 'fire', per = lite ? 5 : 12;
        for (let i = 0; i < per && used < level.puffs.length; i++, used++) {
          const t = (time * (hot ? .8 : .35) + i / per) % 1, p = level.puffs[used];
          p.visible = true;
          p.position.set(ride.x + Math.sin(i * 4.1) * ride.solid * .7 + Math.sin(time + i) * .3, 1 + t * (hot ? 9 : 7), ride.z + Math.cos(i * 2.7) * ride.solid * .5 + 1);
          p.scale.setScalar(.6 + t * (hot ? 1.8 : 2.6));
          p.material.color.set(hot && t < .5 ? (t < .25 ? '#ffd166' : '#ff6a2a') : '#8b86a0');
          p.material.opacity = (1 - t) * .85;
        }
      }
      for (; used < level.puffs.length; used++) level.puffs[used].visible = false;
    }
    function stroll(time, scared) {
      level.guests.forEach((guest, i) => {
        const {path} = guest, t = scared ? .03 : (Math.sin(time * guest.speed + guest.phase) + 1) / 2 * .93;
        const at = t * (path.length - 1), a = path[Math.floor(at)], b = path[Math.ceil(at)], f = at % 1;
        const jump = Math.hypot(b.x - a.x, b.z - a.z) > 3;
        guest.body.position.set((jump ? a.x : a.x + (b.x - a.x) * f) + guest.lane, .5 + (still ? 0 : Math.abs(Math.sin(time * 6 + i)) * .08), (jump ? a.z : a.z + (b.z - a.z) * f) + guest.lane);
      });
    }

    // ---------- the trail for one first-person view ----------
    function guide(state, me, time, now) {
      const plan = sim.objective(state, me);
      for (const m of level.trail) m.visible = false;
      level.beacon.visible = Boolean(plan?.target);
      for (const [id, sprite] of level.cards) sprite.visible = id === plan?.job.id;
      if (!plan?.target) return;
      const {target} = plan;
      level.beacon.position.set(target.x, 0, target.z);
      level.pointer.position.y = 4.6 + (still ? 0 : Math.sin(time * 4) * .4);
      level.pointer.rotation.y = time * 2;
      const card = level.cards.get(plan.job.id);
      if (card) { card.scale.set(5, 2.02, 1); card.position.set(target.x, 7.6, target.z); card.visible = Math.hypot(target.x - me.x, target.z - me.z) > 6; }
      let cache = level.paths.get(me.id);
      if (!cache || now - cache.at > 250) level.paths.set(me.id, (cache = {at: now, path: sim.route(level.map, me, target) ?? [target]}));
      // Drop a chevron every couple of steps along the path.
      let from = me, travelled = 0, next = 2.5 + (still ? 0 : (time * 4) % 2.2), used = 0;
      for (const to of cache.path) {
        const length = Math.hypot(to.x - from.x, to.z - from.z);
        if (length > 4 && from !== me) { from = to; continue; }   // a teleport: the trail jumps with you
        while (next <= travelled + length && used < level.trail.length) {
          const f = (next - travelled) / length, m = level.trail[used++];
          m.visible = true;
          m.position.set(from.x + (to.x - from.x) * f, .22, from.z + (to.z - from.z) * f);
          m.rotation.set(-Math.PI / 2, 0, Math.atan2(-(to.z - from.z), to.x - from.x));
          m.material.opacity = Math.max(.25, 1 - used / 32);
          next += 2.2;
        }
        travelled += length;
        from = to;
      }
    }

    // ---------- frame ----------
    let last = 0, gloom = 0, windy = 0;
    function update(state, time, dt, big) {
      const dark = state.jobs.some(j => j.kind === 'blackout'), storm = state.jobs.some(j => j.kind === 'storm');
      gloom += ((dark ? 1 : 0) - gloom) * Math.min(1, dt * 4);
      windy += ((storm ? 1 : 0) - windy) * Math.min(1, dt * 2);
      scene.background.copy(daylight).lerp(gale, windy).lerp(night, gloom);
      scene.fog.color.copy(scene.background);
      sky.intensity = 1.7 - gloom * 1.3 - windy * .5;
      sun.intensity = 2 - gloom * 1.85 - windy * .9;
      level.rain.visible = windy > .05;
      level.rain.position.y = -((time * 18) % 6);
      for (const ride of level.rides) {
        const down = dark || state.jobs.some(j => j.ride === ride.key);
        if (!down) ride.run += dt;
        ride.animate(ride.run);
        ride.lamp.material.color.set(down ? (Math.sin(time * 8) > 0 ? '#ff3d5a' : '#5a1020') : '#4dff9a');
      }
      for (const b of level.breakers) b.material.color.set(dark ? (Math.sin(time * 8) > 0 ? '#ffd166' : '#ff3d5a') : '#4dff9a');
      const loose = state.jobs.find(j => j.kind === 'storm')?.steps.at(-1).spots;
      level.ties.forEach((tie, i) => {
        const flapping = loose?.[i] && !loose[i].done;
        tie.position.y = 1.5 + (flapping && !still ? Math.abs(Math.sin(time * 7 + i)) * .8 : 0);
        tie.rotation.z = flapping ? Math.sin(time * 9 + i) * .25 : 0;
      });
      for (const {zone, length, arrows} of level.zones) arrows.forEach((arrow, i) => {
        const along = ((i * 3.5 + time * 5) % (arrows.length * 3.5)) - length / 2 + .5;
        arrow.position.set(zone.x + zone.dx * along, .16, zone.z + zone.dz * along);
      });
      level.portals.forEach((ring, i) => { ring.scale.setScalar(1 + Math.sin(time * 3 + i) * .1); });
      level.animate(time);
      stroll(time, dark || storm);
      smoke(state.jobs, time);
      pose(state.players, time, big);
      problems(state, time);
    }

    // views: [{x, y, w, h, me, yaw}] in CSS pixels from the top left. With `me` it is that worker's
    // eyes; without, the whole park slowly turning.
    function render(state, views, now) {
      load(state.map);
      const time = now / 1000, dt = Math.min(.1, time - last);
      last = time;
      const w = canvas.clientWidth, h = canvas.clientHeight, ratio = renderer.getPixelRatio();
      if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) renderer.setSize(w, h, false);
      const overview = views.some(v => v.me === undefined);
      update(state, time, dt, overview && views.length === 1);
      renderer.shadowMap.needsUpdate = true;
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);
      for (const view of views) {
        const me = view.me !== undefined && state.players.find(p => p.id === view.me);
        camera.aspect = view.w / view.h;
        const mine = me && level.workers.get(me.id);
        level.held.visible = false;
        if (me) {
          const yaw = view.yaw ?? me.yaw, sin = Math.sin(yaw), cos = Math.cos(yaw);
          const bob = me.moving && !still ? Math.sin(time * 11) * .07 : 0;
          camera.fov = camera.aspect < 1 ? 82 : 68;
          camera.position.set(me.x, 2.5 + bob, me.z);
          camera.lookAt(me.x + sin * 10, 1.5 + bob, me.z + cos * 10);
          scene.fog.near = 35; scene.fog.far = 130;
          mine.g.visible = mine.label.visible = false;
          // Crewmates' names shrink up close so they never fill the screen.
          for (const [id, w] of level.workers) if (id !== me.id) {
            const size = Math.max(.35, Math.min(1.6, Math.hypot(w.g.position.x - me.x, w.g.position.z - me.z) / 9));
            w.label.scale.set(2.2 * size, .64 * size, 1);
          }
          guide(state, me, time, now);
          const item = me.carry?.item;
          if (item) {   // what you carry, held where you can see it
            level.held.visible = true;
            if (level.held.userData.item !== item) {
              level.held.userData.item = item;
              level.held.clear();
              if (item === 'critter') box(.5, .5, .7, '#c98a54', level.held, 0, 0, 0);
              else itemModel(item, level.held);
            }
            level.held.scale.setScalar(.17);
            level.held.position.set(me.x + sin * .56 - cos * .23, 2.26 + bob, me.z + cos * .56 + sin * .23);
            level.held.rotation.y = yaw + .5;
          }
        } else {
          // Slowly circle the whole park, far enough back that its long side always fits.
          const [W, H] = level.map.half, turn = still ? .35 : time * .09;
          const back = Math.hypot(W, H) * 1.55 * Math.max(1, 1.5 / camera.aspect);
          camera.fov = 40;
          camera.position.set(Math.sin(turn) * back * .78, back * .66, Math.cos(turn) * back * .78);
          camera.lookAt(0, -2, 0);
          scene.fog.near = back; scene.fog.far = back * 2.6;
          for (const m of level.trail) m.visible = false;
          level.beacon.visible = false;
          for (const [id, sprite] of level.cards) { sprite.visible = true; sprite.scale.set(12, 4.86, 1); const job = state.jobs.find(j => j.id === id), r = level.map.rides.find(x => x.key === job?.ride); sprite.position.set(r?.x ?? 0, 13, r?.z ?? 0); }
        }
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        for (const face of billboards) face.quaternion.copy(camera.quaternion);
        renderer.setViewport(view.x, h - view.y - view.h, view.w, view.h);
        renderer.setScissor(view.x, h - view.y - view.h, view.w, view.h);
        renderer.render(scene, camera);
        if (mine) mine.g.visible = mine.label.visible = true;
      }
    }
    return {render};
  };
})();
