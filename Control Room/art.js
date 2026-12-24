'use strict';
// Everything three.js: the pier, rides, workers, problem pop-ups and cameras. The TV and the phones
// both use this file, drawing either the real state or the snapshot a phone is sent.
(() => {
  window.controlArt = (canvas, sim, {lite = false} = {}) => {
    const renderer = new THREE.WebGLRenderer({canvas, antialias: !lite, powerPreference: 'high-performance'});
    renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.25 : 1.5));
    renderer.shadowMap.enabled = !lite;
    renderer.shadowMap.autoUpdate = false;   // one shadow pass serves every split-screen view
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scene = new THREE.Scene();
    const dusk = new THREE.Color('#3b3566'), night = new THREE.Color('#080a18'), gale = new THREE.Color('#2b3a4a');
    scene.background = dusk.clone();
    scene.fog = new THREE.Fog(dusk.clone(), 70, 150);
    const sky = new THREE.HemisphereLight('#ffe4cc', '#2c3a6b', 1.7);
    const sun = new THREE.DirectionalLight('#ffd0a0', 2);
    sun.position.set(-16, 30, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {left: -36, right: 36, top: 28, bottom: -28, far: 90});
    scene.add(sky, sun);

    const mesh = (geometry, material, parent = scene, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const materials = new Map();
    const solid = color => {
      if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({color, roughness: .65}));
      return materials.get(color);
    };
    const glow = color => new THREE.MeshBasicMaterial({color});
    const box = (w, h, d, color, parent, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), solid(color), parent, x, y, z);
    const tube = (top, bottom, h, color, parent, x, y, z, sides = 16) => mesh(new THREE.CylinderGeometry(top, bottom, h, sides), solid(color), parent, x, y, z);
    const ball = (r, color, parent, x, y, z) => mesh(new THREE.SphereGeometry(r, 12, 10), solid(color), parent, x, y, z);
    const group = (x = 0, y = 0, z = 0, parent = scene) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const casts = g => g.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });

    // ---------- ground ----------
    function ground() {
      const c = document.createElement('canvas');
      c.width = 1280; c.height = 880;
      const g = c.getContext('2d');
      const px = x => (x + 32) * 20, pz = z => (z + 22) * 20;
      for (let i = 0; i < 44; i++) { g.fillStyle = i % 2 ? '#8a6150' : '#966b57'; g.fillRect(0, i * 20, 1280, 20); }
      g.strokeStyle = '#d9b88f'; g.lineWidth = 56; g.lineCap = 'round';
      for (const r of sim.RIDES) { g.beginPath(); g.moveTo(px(0), pz(1)); g.lineTo(px(r.at.x), pz(r.at.z)); g.stroke(); }
      g.fillStyle = '#e7cda6'; g.beginPath(); g.ellipse(px(0), pz(.5), 170, 110, 0, 0, Math.PI * 2); g.fill();
      for (const r of sim.RIDES) { g.fillStyle = '#5d4a63'; g.beginPath(); g.arc(px(r.x), pz(r.z), (r.solid + .5) * 20, 0, Math.PI * 2); g.fill(); }
      const texture = new THREE.CanvasTexture(c);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      const floor = mesh(new THREE.BoxGeometry(64, 1, 44), new THREE.MeshStandardMaterial({map: texture, roughness: .9}), scene, 0, -.5, 0);
      floor.receiveShadow = true;
    }
    ground();
    box(400, .1, 400, '#1d4f73', scene, 0, -2.2, 0);
    for (let x = -31.5; x <= 31.5; x += 3) for (const z of [-21.7, 21.7]) { tube(.12, .12, 1.1, '#f2d9b0', scene, x, .5, z, 6); }
    for (const z of [-21.7, 21.7]) box(63, .12, .12, '#f2d9b0', scene, 0, 1.05, z);
    const bulbs = [];
    for (let i = 0; i < 40; i++) {
      const x = -31 + i * 62 / 39;
      for (const z of [-21.7, 21.7]) bulbs.push(mesh(new THREE.SphereGeometry(.14, 6, 6), glow(['#ffd166', '#ff7aa2', '#7ee8ff'][i % 3]), scene, x, 1.3, z));
    }

    // ---------- rides ----------
    // Each builder returns the function that animates it; `run` only advances while the ride works.
    const builders = {
      ferris(g) {
        for (const s of [-1, 1]) for (const d of [-1, 1]) { const leg = box(.3, 6.8, .3, '#e8e2ff', g, s * 1.6, 3, d * .9); leg.rotation.z = s * .48; }
        const wheel = group(0, 6.2, 0, g);
        mesh(new THREE.TorusGeometry(4.6, .16, 8, 48), solid('#ff7aa2'), wheel);
        mesh(new THREE.TorusGeometry(3.4, .08, 8, 40), solid('#7ee8ff'), wheel);
        const cars = [];
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * Math.PI * 2;
          const spoke = box(.08, 9.2, .08, '#e8e2ff', wheel, 0, 0, 0); spoke.rotation.z = a;
          const car = group(Math.cos(a) * 4.6, Math.sin(a) * 4.6, .4, wheel);
          box(.9, .75, .9, ['#ffd166', '#65e7cb', '#be99ff'][i % 3], car, 0, -.3, 0);
          cars.push(car);
        }
        return run => { wheel.rotation.z = run * .35; for (const car of cars) car.rotation.z = -wheel.rotation.z; };
      },
      coaster(g) {
        // A closed loop with two hills, laid as short straight pieces.
        const along = u => {
          const a = u * Math.PI * 2;
          return new THREE.Vector3(Math.cos(a) * 3.5, 2.6 + Math.sin(a * 3) * 1.5 + Math.sin(a) * 1.2, Math.sin(a) * 3.2);
        };
        for (let i = 0; i < 48; i++) {
          const from = along(i / 48), to = along((i + 1) / 48);
          const rail = box(.3, .2, from.distanceTo(to) + .1, '#ff5d5d', g, 0, 0, 0);
          rail.position.copy(from).lerp(to, .5);
          rail.lookAt(g.position.x + to.x, to.y, g.position.z + to.z);
          if (i % 2 === 0) tube(.09, .12, from.y, '#f2d9b0', g, from.x, from.y / 2, from.z, 6);
        }
        const cars = [0, 1, 2, 3].map(i => box(.9, .6, 1.1, i ? '#4d8dff' : '#ffd166', g, 0, 0, 0));
        return run => cars.forEach((car, i) => {
          const u = ((run * .09 - i * .045) % 1 + 1) % 1, next = along(u + .01);
          car.position.copy(along(u));
          car.lookAt(g.position.x + next.x, next.y, g.position.z + next.z);
          car.position.y += .45;
        });
      },
      carousel(g) {
        tube(3.2, 3.3, .5, '#f4ead2', g, 0, .25, 0, 32);
        const spin = group(0, 0, 0, g);
        tube(.45, .45, 4, '#e8c36a', spin, 0, 2.4, 0);
        mesh(new THREE.ConeGeometry(3.5, 1.8, 16), solid('#d63a7a'), spin, 0, 5, 0);
        ball(.35, '#ffd166', spin, 0, 6.1, 0);
        const horses = [];
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2;
          const horse = group(Math.cos(a) * 2.4, 1.4, Math.sin(a) * 2.4, spin);
          horse.rotation.y = -a;
          tube(.05, .05, 3.2, '#e8c36a', horse, 0, .9, 0, 6);
          box(.45, .5, 1.05, ['#ffffff', '#65e7cb', '#7abaff', '#ffab73'][i % 4], horse, 0, 0, 0);
          box(.3, .55, .3, '#ffffff', horse, 0, .4, .55);
          horses.push(horse);
        }
        return run => { spin.rotation.y = run * .7; horses.forEach((h, i) => { h.position.y = 1.4 + Math.sin(run * 3 + i * 1.7) * .3; }); };
      },
      splash(g) {
        tube(3.8, 3.9, .7, '#8fb4d9', g, 0, .35, 0, 32);
        tube(3.45, 3.45, .1, '#39c6e8', g, 0, .72, 0, 32);
        box(2.2, 4.6, 2, '#a9744f', g, 1.4, 2.3, -1.6);
        const slide = box(1.4, .25, 4.8, '#f2d9b0', g, .1, 2.7, .1);
        slide.rotation.set(.62, -.55, 0);
        const log = group(0, 0, 0, g);
        const trunk = tube(.45, .45, 1.6, '#7a4a2b', log, 0, 0, 0, 10);
        trunk.rotation.x = Math.PI / 2;
        const drops = Array.from({length: 16}, () => ball(.12, '#bdf0ff', g, 0, 0, 0));
        return run => {
          const u = (run * .25) % 1;
          if (u < .45) log.position.set(1.4 - u / .45 * 2.6, 4.6 - u / .45 * 3.6, -1.5 + u / .45 * 3);
          else { const a = (u - .45) / .55 * Math.PI * 1.5; log.position.set(-1.2 + Math.sin(a) * 2, 1, 1.5 - (1 - Math.cos(a))); }
          drops.forEach((d, i) => {
            const t = (run * 1.6 + i / 16) % 1;
            d.position.set(-1.2 + Math.cos(i) * t * 2, 1 + Math.sin(t * Math.PI) * 1.6, 1.6 + Math.sin(i) * t * 2);
          });
        };
      },
      bumper(g) {
        tube(3.5, 3.6, .35, '#3a3f66', g, 0, .17, 0, 32);
        mesh(new THREE.TorusGeometry(3.45, .2, 8, 40), solid('#ffd166'), g, 0, .55, 0).rotation.x = Math.PI / 2;
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; tube(.1, .1, 3.4, '#e8e2ff', g, Math.cos(a) * 3.3, 1.9, Math.sin(a) * 3.3, 8); }
        mesh(new THREE.TorusGeometry(3.3, .14, 8, 40), solid('#7abaff'), g, 0, 3.6, 0).rotation.x = Math.PI / 2;
        const cars = ['#ff5d73', '#65e7cb', '#ffd166', '#be99ff'].map(color => {
          const car = group(0, .65, 0, g);
          tube(.55, .65, .45, color, car, 0, 0, 0, 14);
          tube(.04, .04, 1, '#e8e2ff', car, 0, .6, -.3, 6);
          return car;
        });
        return run => cars.forEach((car, i) => {
          const a = run * (.7 + i * .17) + i * 1.7, r = 1.2 + Math.sin(run * .9 + i * 2) * 1.1;
          car.position.set(Math.cos(a) * r, .65, Math.sin(a) * r);
          car.rotation.y = -a;
        });
      },
      snacks(g) {
        box(3, 1.5, 1.8, '#f4ead2', g, 0, .75, 0);
        for (const x of [-1.4, 1.4]) tube(.08, .08, 2, '#e8c36a', g, x, 2.3, .8, 8);
        for (let i = 0; i < 6; i++) box(.56, .16, 2.4, i % 2 ? '#ffffff' : '#e8445a', g, -1.4 + i * .56, 3.35, .1).rotation.x = .18;
        const corn = Array.from({length: 14}, (_, i) => ball(.16, '#fff1a8', g, Math.cos(i * 2.4) * .5, 1.65, Math.sin(i * 2.4) * .3));
        return run => corn.forEach((c, i) => { c.position.y = 1.65 + Math.abs(Math.sin(run * 5 + i)) * .45; });
      },
    };
    const rides = sim.RIDES.map(r => {
      const g = group(r.x, 0, r.z);
      const animate = builders[r.key](g);
      box(.9, 1.1, .5, '#2b2f4a', scene, r.at.x + 1.3, .55, r.at.z - .9);   // the repair panel
      const lamp = mesh(new THREE.SphereGeometry(.2, 10, 8), glow('#4dff9a'), scene, r.at.x + 1.3, 1.35, r.at.z - .9);
      casts(g);
      return {key: r.key, at: r, animate, lamp, run: 0};
    });

    // ---------- parts, breakers and scenery ----------
    function itemModel(item, parent) {
      const g = group(0, 0, 0, parent), color = sim.ITEMS[item].color;
      if (item === 'fuse') { tube(.28, .28, .8, color, g, 0, 0, 0); for (const y of [-.45, .45]) tube(.3, .3, .14, '#cfd4e0', g, 0, y, 0); }
      if (item === 'gear') { mesh(new THREE.TorusGeometry(.4, .15, 6, 8), solid(color), g); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; box(.16, .16, .22, color, g, Math.cos(a) * .55, Math.sin(a) * .55, 0); } }
      if (item === 'water') { tube(.42, .3, .6, color, g, 0, 0, 0); mesh(new THREE.TorusGeometry(.4, .04, 6, 16, Math.PI), solid('#cfd4e0'), g, 0, .28, 0); }
      if (item === 'corn') { tube(.4, .26, .6, '#e8445a', g, 0, -.1, 0, 8); for (let i = 0; i < 6; i++) ball(.17, color, g, Math.cos(i) * .2, .28 + (i % 2) * .12, Math.sin(i) * .2); }
      return g;
    }
    // Flat cards that always face the camera drawing them.
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
    quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    const billboards = new Set();
    function textSprite(width, height, draw, scale) {
      const c = document.createElement('canvas');
      c.width = width; c.height = height;
      const texture = new THREE.CanvasTexture(c);
      texture.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({map: texture, transparent: true, depthTest: false, depthWrite: false, fog: false}));
      billboards.add(sprite);
      sprite.renderOrder = 10;
      sprite.scale.set(width / 100 * scale, height / 100 * scale, 1);
      let drawn;
      sprite.paint = (signature, ...args) => {
        if (signature === drawn) return;
        drawn = signature;
        const g = c.getContext('2d');
        g.clearRect(0, 0, width, height);
        draw(g, ...args);
        texture.needsUpdate = true;
      };
      scene.add(sprite);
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
    for (const [key, item] of Object.entries(sim.ITEMS)) {
      tube(.75, .85, .8, '#2b2f4a', scene, item.x, .4, item.z);
      const model = itemModel(key, scene);
      model.position.set(item.x, 1.35, item.z);
      casts(model);
      const label = textSprite(200, 64, g => { pill(g, 4, 4, 192, 56, 28, '#14162bdd', item.color); words(g, item.name.toUpperCase(), 100, 34, 30, '#fff', 170); }, 1.1);
      label.position.set(item.x, 2.5, item.z);
      label.paint('once');
    }
    const breakers = sim.BREAKERS.map(s => {
      box(.9, 1.4, .5, '#565d85', scene, s.x, .7, s.z - .9);
      return mesh(new THREE.SphereGeometry(.22, 10, 8), glow('#4dff9a'), scene, s.x, 1.6, s.z - .9);
    });
    const tents = sim.TIEDOWNS.map((s, i) => mesh(new THREE.ConeGeometry(.9, 1, 4), solid(i % 2 ? '#e8445a' : '#f4ead2'), scene, s.x, 1.5, s.z - 1.2));

    // ---------- the public ----------
    const guestShape = new THREE.CapsuleGeometry(.24, .5, 3, 8);
    const guestCoats = ['#d98c8c', '#d9c48c', '#a3d98c', '#8cd9c8', '#8ca9d9', '#b98cd9', '#d98cc0', '#eeeadd'];
    const guests = Array.from({length: lite ? 24 : 48}, (_, i) => ({
      body: mesh(guestShape, solid(guestCoats[i % guestCoats.length])),
      ride: sim.RIDES[i % sim.RIDES.length], phase: i * 2.39, speed: .12 + (i % 7) * .02, lane: (i % 5 - 2) * .5,
    }));
    function crowdWalk(time, scared) {
      guests.forEach((guest, i) => {
        // Stroll between the plaza and a ride and back; during an all-hands they huddle in the middle.
        const t = scared ? .1 : (Math.sin(time * guest.speed + guest.phase) + 1) / 2 * .82;
        guest.body.position.set(guest.ride.at.x * t + guest.lane, .5 + (still ? 0 : Math.abs(Math.sin(time * 6 + i)) * .08), 1 + (guest.ride.at.z - 1) * t + guest.lane * .7);
      });
    }

    // ---------- effects ----------
    const puffs = Array.from({length: lite ? 36 : 80}, () => mesh(new THREE.SphereGeometry(.45, 8, 6),
      new THREE.MeshBasicMaterial({transparent: true, depthWrite: false}), scene));
    function smoke(jobs, time) {
      let used = 0;
      const per = lite ? 6 : 12;
      for (const job of jobs) {
        const ride = sim.RIDES.find(r => r.key === job.ride);
        if (!ride) continue;
        const hot = job.kind === 'fire';
        for (let i = 0; i < per && used < puffs.length; i++, used++) {
          const t = (time * (hot ? .8 : .35) + i / per) % 1, p = puffs[used];
          p.visible = true;
          p.position.set(ride.x + Math.sin(i * 4.1) * ride.solid * .6 + Math.sin(time + i) * .3, 1 + t * (hot ? 6 : 5), ride.z + Math.cos(i * 2.7) * ride.solid * .4 + 1);
          p.scale.setScalar(.5 + t * (hot ? 1.3 : 2));
          p.material.color.set(hot && t < .5 ? (t < .25 ? '#ffd166' : '#ff6a2a') : '#8b86a0');
          p.material.opacity = (1 - t) * .85;
        }
      }
      for (; used < puffs.length; used++) puffs[used].visible = false;
    }
    const rain = new THREE.Points(new THREE.BufferGeometry().setFromPoints(Array.from({length: 700}, (_, i) =>
      new THREE.Vector3(Math.sin(i * 91.7) * 34, (i * .137) % 18, Math.cos(i * 47.3) * 24))), new THREE.PointsMaterial({color: '#cfe8ff', size: .12}));
    scene.add(rain);

    // ---------- workers ----------
    const workers = new Map();
    function worker(id) {
      let w = workers.get(id);
      if (w) return w;
      const g = group();
      const body = group(0, 0, 0, g);
      const shirt = new THREE.MeshStandardMaterial({color: '#ffffff', roughness: .5});
      mesh(new THREE.CapsuleGeometry(.45, .7, 6, 14), shirt, body, 0, .95);
      ball(.34, '#e9c3a0', body, 0, 1.85, 0);
      const cap = mesh(new THREE.SphereGeometry(.38, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), shirt, body, 0, 1.95);
      mesh(new THREE.BoxGeometry(.4, .07, .35), shirt, cap, 0, .02, .38);
      for (const x of [-.11, .11]) ball(.05, '#17121f', body, x, 1.87, .31);
      box(.95, .18, .7, '#f2e94e', body, 0, .8, 0);   // the hi-vis belt
      const feet = [-.2, .2].map(x => ball(.17, '#2b2f4a', g, x, .12, .05));
      casts(g);
      const ring = mesh(new THREE.RingGeometry(.65, .85, 28), new THREE.MeshBasicMaterial({color: '#fff', side: THREE.DoubleSide, transparent: true, opacity: .9}), g, 0, .05, 0);
      ring.rotation.x = -Math.PI / 2;
      const beam = mesh(new THREE.CylinderGeometry(.5, .5, 14, 12, 1, true), new THREE.MeshBasicMaterial({color: '#ffd166', transparent: true, opacity: .35, depthWrite: false, side: THREE.DoubleSide}), g, 0, 7, 0);
      const label = textSprite(220, 64, (c, name, color, help) => {
        pill(c, 4, 4, 212, 56, 28, help ? '#ffd166' : '#14162bcc', color);
        words(c, help ? name + ' · HELP!' : name, 110, 34, 30, help ? '#14162b' : '#fff', 190);
      }, 1);
      const carried = group(0, 2.9, 0, g);
      w = {g, body, feet, shirt, ring, beam, label, carried, holding: null};
      workers.set(id, w);
      return w;
    }
    function pose(players, time, big) {
      for (const w of workers.values()) w.g.visible = w.label.visible = false;
      players.forEach((p, i) => {
        if (p.away) return;
        const w = worker(p.id);
        w.g.visible = w.label.visible = true;
        w.g.position.set(p.x, 0, p.z);
        w.g.rotation.y = p.dir;
        w.shirt.color.set(p.color ?? '#fff');
        w.ring.material.color.copy(w.shirt.color);
        const phase = time * 11 + i;
        w.body.position.y = still ? 0 : p.moving ? Math.abs(Math.sin(phase)) * .18 : p.working ? Math.abs(Math.sin(time * 14)) * .12 : 0;
        w.body.rotation.x = p.working ? .25 : p.moving ? .1 : 0;
        w.feet.forEach((f, n) => { f.position.z = .05 + (p.moving && !still ? Math.sin(phase + n * Math.PI) * .25 : 0); });
        w.beam.visible = Boolean(p.help);
        w.label.position.set(p.x, p.carry ? 4 : 3, p.z);
        w.label.scale.set(2.2, .64, 1).multiplyScalar(big ? 1.9 : 1);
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
    const animals = [];
    function animal(i) {
      if (animals[i]) return animals[i];
      const g = group();
      box(.55, .55, .9, '#c98a54', g, 0, .65, 0);
      box(.38, .45, .38, '#f4ead2', g, 0, 1.05, .5);
      for (const x of [-.17, .17]) for (const z of [-.3, .3]) box(.13, .45, .13, '#6b4a33', g, x, .22, z);
      casts(g);
      return (animals[i] = g);
    }
    const cards = new Map(), pins = [];
    function card(job, big) {
      const key = job.id + (big ? 'b' : 's');
      if (!cards.has(key)) {
        cards.set(key, textSprite(big ? 420 : 300, big ? 170 : 110, (g, info) => {
          const w = big ? 420 : 300, h = big ? 170 : 110, edge = info.urgent ? '#ff5d73' : info.alarm ? '#ff9f43' : '#ffd166';
          pill(g, 4, 4, w - 8, h - 8, 22, '#14162bee', edge);
          words(g, info.title, w / 2, big ? 36 : 32, big ? 36 : 28, edge, w - 30);
          if (big) words(g, info.where, w / 2, 76, 24, '#c8c4ff', w - 30);
          words(g, info.what, w / 2, big ? 114 : 68, big ? 30 : 23, '#fff', w - 30);
          pill(g, 24, h - 26, w - 48, 10, 5, '#ffffff2e');
          if (info.bar > 0) pill(g, 24, h - 26, (w - 48) * info.bar, 10, 5, edge);
        }, big ? 2.1 : .85));
      }
      return cards.get(key);
    }
    function problems(state, time, big) {
      let critter = 0, pin = 0;
      const live = new Set();
      for (const job of state.jobs) {
        const step = job.steps[job.at], where = sim.targets(job), {where: place, what} = sim.task(job);
        if (step.type === 'chase') for (const c of step.critters) {
          if (c.done) continue;
          const g = animal(critter++), holder = state.players.find(p => p.id === c.holder);
          g.visible = true;
          if (holder) { g.position.set(holder.x, 2.6, holder.z); g.rotation.y = holder.dir; }
          else { g.position.set(c.x, still ? 0 : Math.abs(Math.sin(time * 9 + critter)) * .3, c.z); g.rotation.y = c.dir; }
        }
        for (const s of where) {
          if (pin >= pins.length) {
            const ring = mesh(new THREE.TorusGeometry(1.25, .11, 8, 32), glow('#ffd166'), scene);
            ring.rotation.x = Math.PI / 2;
            pins.push({ring, fill: mesh(new THREE.CylinderGeometry(1.15, 1.15, .1, 28), glow('#4dff9a'), scene)});
          }
          const {ring, fill} = pins[pin++];
          ring.visible = true;
          ring.position.set(s.x, .14, s.z);
          ring.scale.setScalar(1 + (still ? 0 : Math.sin(time * 6) * .12));
          const progress = step.type === 'hold' ? Math.min(1, step.dur ? s.progress / step.dur : s.progress) : 0;
          fill.visible = progress > .02;
          fill.position.set(s.x, .08, s.z);
          fill.scale.set(progress, 1, progress);
        }
        // One card per job, hung over its ride (or the middle of the pier for all-hands).
        const ride = sim.RIDES.find(r => r.key === job.ride);
        const bar = Math.max(0, job.left / job.patience), sprite = card(job, big);
        live.add(sprite);
        sprite.visible = true;
        sprite.position.set(ride?.x ?? 0, ride ? (big ? 10 : 7) : 9, ride ? ride.z + 1 : 2);
        sprite.paint(what + Math.ceil(bar * 40), {title: job.title, where: place, what, bar, urgent: bar < .3, alarm: job.alarm});
      }
      for (; critter < animals.length; critter++) animals[critter].visible = false;
      for (; pin < pins.length; pin++) pins[pin].ring.visible = pins[pin].fill.visible = false;
      for (const [key, sprite] of cards) {
        if (live.has(sprite)) continue;
        sprite.visible = false;
        if (!state.jobs.some(j => key === j.id + 'b' || key === j.id + 's')) {
          scene.remove(sprite); billboards.delete(sprite); sprite.material.map.dispose(); sprite.material.dispose(); cards.delete(key);
        }
      }
    }

    // ---------- frame ----------
    const camera = new THREE.PerspectiveCamera(45, 1, .5, 300);
    const follows = new Map();
    let last = 0, gloom = 0, windy = 0;

    function update(state, time, dt, big) {
      const dark = state.jobs.some(j => j.kind === 'blackout'), storm = state.jobs.some(j => j.kind === 'storm');
      gloom += ((dark ? 1 : 0) - gloom) * Math.min(1, dt * 4);
      windy += ((storm ? 1 : 0) - windy) * Math.min(1, dt * 2);
      scene.background.copy(dusk).lerp(gale, windy).lerp(night, gloom);
      scene.fog.color.copy(scene.background);
      sky.intensity = 1.7 - gloom * 1.35 - windy * .5;
      sun.intensity = 2 - gloom * 1.85 - windy * .9;
      rain.visible = windy > .05;
      rain.position.set(0, -((time * 16) % 6), 0);
      for (const bulb of bulbs) bulb.visible = !dark;
      for (const ride of rides) {
        const down = dark || state.jobs.some(j => j.ride === ride.key);
        if (!down) ride.run += dt;
        ride.animate(ride.run);
        ride.lamp.material.color.set(down ? (Math.sin(time * 8) > 0 ? '#ff3d5a' : '#5a1020') : '#4dff9a');
      }
      for (const b of breakers) b.material.color.set(dark ? (Math.sin(time * 8) > 0 ? '#ffd166' : '#ff3d5a') : '#4dff9a');
      const loose = state.jobs.find(j => j.kind === 'storm')?.steps[0].spots;
      tents.forEach((tent, i) => {
        const s = loose?.[i], flapping = s && !s.done;
        tent.position.y = 1.5 + (flapping && !still ? Math.abs(Math.sin(time * 7 + i)) * .8 : 0);
        tent.rotation.z = flapping ? Math.sin(time * 9 + i) * .25 : 0;
      });
      crowdWalk(time, dark || storm);
      smoke(state.jobs, time);
      pose(state.players, time, big);
      problems(state, time, big);
    }

    // views: [{x, y, w, h, follow}] in CSS pixels from the top left. No `follow` shows the whole pier.
    function render(state, views, now, {big = false} = {}) {
      const time = now / 1000, dt = Math.min(.1, time - last);
      last = time;
      const w = canvas.clientWidth, h = canvas.clientHeight, ratio = renderer.getPixelRatio();
      if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) renderer.setSize(w, h, false);
      update(state, time, dt, big);
      renderer.shadowMap.needsUpdate = true;
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);
      for (const view of views) {
        const me = view.follow !== undefined && state.players.find(p => p.id === view.follow);
        camera.aspect = view.w / view.h;
        if (me) {
          let eye = follows.get(me.id);
          if (!eye) follows.set(me.id, (eye = {x: me.x, z: me.z}));
          const ease = still ? 1 : Math.min(1, dt * 8);
          eye.x += (me.x - eye.x) * ease;
          eye.z += (me.z - eye.z) * ease;
          camera.fov = 48;
          camera.position.set(eye.x, 15, eye.z + 13.5);
          camera.lookAt(eye.x, .5, eye.z - 1.5);
        } else {
          // Pull back far enough that the whole pier fits, whatever shape the tile is.
          const back = Math.max(1, 1.65 / camera.aspect), sway = view.sway && !still ? Math.sin(time * .15) * .35 : 0;
          camera.fov = 40;
          camera.position.set(Math.sin(sway) * 46 * back, 47 * back, Math.cos(sway) * 40 * back);
          camera.lookAt(0, 0, 2);
        }
        camera.updateProjectionMatrix();
        for (const card of billboards) card.quaternion.copy(camera.quaternion);
        renderer.setViewport(view.x, h - view.y - view.h, view.w, view.h);
        renderer.setScissor(view.x, h - view.y - view.h, view.w, view.h);
        renderer.render(scene, camera);
      }
    }
    return {render};
  };
})();
