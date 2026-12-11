'use strict';
// Everything three.js: the ballroom, the forty guests, effects and the camera. All geometry is
// built once and reused for every round, so rematches cost no extra memory.
(() => {
  window.masqueradeArt = (canvas, sim) => {
    const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#120a18');
    scene.fog = new THREE.Fog('#120a18', 45, 90);
    const camera = new THREE.PerspectiveCamera(36, 1, .1, 200);
    const sun = new THREE.DirectionalLight('#ffe3bd', 2.1);
    sun.position.set(-7, 18, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {left: -17, right: 17, top: 14, bottom: -14});
    const sky = new THREE.HemisphereLight('#ffe9d0', '#3a1c4a', 1.5);
    scene.add(sun, sky);

    const mesh = (geometry, material, parent = scene, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const solid = (color, extra) => new THREE.MeshStandardMaterial({color, roughness: .6, ...extra});
    const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: THREE.DoubleSide});
    const flat = (geometry, material, parent, x, y, z) => { const m = mesh(geometry, material, parent, x, y, z); m.rotation.x = -Math.PI / 2; return m; };
    const box = (w, h, d, material, parent, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), material, parent, x, y, z);
    const tube = (top, bottom, h, material, parent, x, y, z, sides = 24) => mesh(new THREE.CylinderGeometry(top, bottom, h, sides), material, parent, x, y, z);
    const casts = group => { group.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return group; };

    // ---------- the room ----------
    const W = sim.HALF_W, D = sim.HALF_D;
    function floorTexture() {
      const c = document.createElement('canvas');
      c.width = 1040; c.height = 680;
      const g = c.getContext('2d');
      for (let x = 0; x < 26; x++) for (let z = 0; z < 17; z++) {
        g.fillStyle = (x + z) % 2 ? '#4a2540' : '#6d3a52';
        g.fillRect(x * 40, z * 40, 40, 40);
      }
      g.strokeStyle = '#e8c36a'; g.lineWidth = 6; g.strokeRect(20, 20, 1000, 640);
      g.lineWidth = 3; g.globalAlpha = .5;
      for (const r of [150, 175, 290]) { g.beginPath(); g.arc(520, 340, r, 0, Math.PI * 2); g.stroke(); }
      const texture = new THREE.CanvasTexture(c);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      return texture;
    }
    const floor = box(W * 2, .4, D * 2, solid('#ffffff', {map: floorTexture(), roughness: .35, metalness: .15}), scene, 0, -.2, 0);
    floor.receiveShadow = true;

    const wall = solid('#2c1535'), trim = solid('#c9a24b', {metalness: .7, roughness: .3}), night = glow('#7b8fe0'), flameSkin = glow('#ffc65a');
    const drape = solid('#7a1f3d');
    box(W * 2 + 1, 5, .5, wall, scene, 0, 2.3, -D - .5);
    for (const side of [-1, 1]) box(.5, 2.6, D * 2 + 1, wall, scene, side * (W + .4), 1.1, 0);
    box(W * 2 + 1, .35, .5, trim, scene, 0, .1, D + .4);
    for (let x = -10; x <= 10; x += 5) {   // tall moonlit windows
      box(1.6, 2.6, .1, night, scene, x, 2.2, -D - .2);
      const arch = mesh(new THREE.CircleGeometry(.8, 24, 0, Math.PI), night, scene, x, 3.5, -D - .15);
      for (const side of [-1, 1]) box(.42, 3.4, .22, drape, scene, x + side * 1.05, 2.3, -D - .1);
      box(.07, 3.2, .06, wall, scene, x, 2.5, -D - .12);
      arch.position.z = -D - .18;
    }

    const flames = [];
    function candle(parent, x, y, z) {
      tube(.05, .05, .3, solid('#f4ead2'), parent, x, y, z, 8);
      flames.push(mesh(new THREE.SphereGeometry(.08, 8, 8), flameSkin, parent, x, y + .24, z));
    }
    for (const p of sim.PILLARS) {
      const group = new THREE.Group();
      group.position.set(p.x, 0, p.z);
      tube(p.solid * .7, p.solid, .3, trim, group, 0, .15, 0);
      tube(.12, .16, 2.2, trim, group, 0, 1.35, 0, 12);
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2;
        candle(group, Math.cos(a) * .42, 2.5, Math.sin(a) * .42);
      }
      mesh(new THREE.TorusGeometry(.42, .05, 8, 24), trim, group, 0, 2.35, 0).rotation.x = Math.PI / 2;
      scene.add(casts(group));
    }

    const stations = sim.STATIONS.map(s => {
      const group = new THREE.Group();
      group.position.set(s.x, 0, s.z);
      scene.add(group);
      return group;
    });
    const [fountain, piano, banquet, teller, portrait, dance] = stations;

    const stone = solid('#d9d2e8', {roughness: .3}), water = solid('#5fd0e8', {emissive: '#1d7f96', roughness: .1, transparent: true, opacity: .85});
    tube(1.7, 1.8, .55, stone, fountain, 0, .27, 0, 32);
    tube(1.5, 1.5, .12, water, fountain, 0, .56, 0, 32);
    tube(.2, .3, 1.3, stone, fountain, 0, 1.1, 0);
    tube(.7, .35, .25, stone, fountain, 0, 1.8, 0);
    const drops = Array.from({length: 26}, () => mesh(new THREE.SphereGeometry(.07, 6, 6), water, fountain));

    const lacquer = solid('#14101c', {roughness: .15, metalness: .3});
    box(2, .35, 1.5, lacquer, piano, 0, .95, -.15);
    box(1.8, .08, .42, solid('#f6f1e4'), piano, 0, .86, .8);
    for (let i = -6; i <= 6; i++) box(.07, .06, .22, lacquer, piano, i * .13, .92, .72);
    for (const [x, z] of [[-.8, -.7], [.8, -.7], [0, .5]]) tube(.07, .07, .8, lacquer, piano, x, .4, z, 10);
    box(1.8, .06, 1.1, lacquer, piano, 0, 1.55, -.4).rotation.x = -.55;

    box(2.7, .12, 1.3, solid('#f4ead2'), banquet, 0, .85, 0);
    box(2.5, .8, 1.1, drape, banquet, 0, .4, 0);
    for (const [x, color] of [[-.9, '#e8b33a'], [-.35, '#d63a52'], [.35, '#7bbf5a'], [.9, '#e88a3a']]) {
      tube(.26, .2, .08, trim, banquet, x, .95, 0);
      mesh(new THREE.SphereGeometry(.19, 12, 10), solid(color), banquet, x, 1.14, 0);
    }
    candle(banquet, 0, 1.1, -.35);

    const cloth = solid('#4b2a86');
    mesh(new THREE.ConeGeometry(1.15, 1.5, 8, 1, true), solid('#4b2a86', {side: THREE.DoubleSide}), teller, 0, 2.35, 0);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + Math.PI / 4;
      tube(.05, .05, 1.6, trim, teller, Math.cos(a) * .85, .8, Math.sin(a) * .85, 8);
    }
    tube(.55, .45, .75, cloth, teller, 0, .38, 0);
    const orb = mesh(new THREE.SphereGeometry(.3, 20, 16), solid('#b9f1ff', {emissive: '#4fb8d8', roughness: .1}), teller, 0, 1.08, 0);

    box(1.5, 1.9, .14, trim, portrait, 0, 1.6, 0);
    box(1.2, 1.6, .16, solid('#23304f'), portrait, 0, 1.6, 0);
    mesh(new THREE.SphereGeometry(.3, 16, 12), solid('#e9c3a0'), portrait, 0, 1.85, .1).scale.z = .25;
    mesh(new THREE.CapsuleGeometry(.34, .2, 6, 14), drape, portrait, 0, 1.2, .1).scale.z = .25;
    for (const x of [-.45, .45]) tube(.05, .07, 1.3, trim, portrait, x, .55, -.15, 8);

    const tiles = [];
    for (let i = 0; i < 24; i++) {
      const x = (i % 6 - 2.5) * .75, z = (Math.floor(i / 6) - 1.5) * .75;
      tiles.push(flat(new THREE.CircleGeometry(.34, 4, Math.PI / 4), glow('#ff90bd', .3), dance, x, .02, z));
    }
    for (const group of stations) casts(group);
    tiles.forEach(t => { t.castShadow = false; });

    const chandeliers = [[-7, -2.5], [7, -2.5], [0, -7]].map(([x, z]) => {
      const group = new THREE.Group();
      group.position.set(x, 6.2, z);
      mesh(new THREE.TorusGeometry(1, .06, 8, 32), trim, group).rotation.x = Math.PI / 2;
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        candle(group, Math.cos(a), .15, Math.sin(a));
      }
      tube(.02, .02, 3, trim, group, 0, 1.5, 0, 6);
      scene.add(group);
      return group;
    });

    // ---------- guests ----------
    const shape = {
      body: new THREE.CapsuleGeometry(.34, .55, 6, 16), head: new THREE.SphereGeometry(.27, 16, 12),
      mask: new THREE.BoxGeometry(.42, .15, .1), eye: new THREE.SphereGeometry(.035, 6, 6),
      brim: new THREE.CylinderGeometry(.34, .34, .04, 20), crown: new THREE.CylinderGeometry(.2, .22, .38, 20),
      band: new THREE.CylinderGeometry(.23, .23, .07, 20), feather: new THREE.ConeGeometry(.12, .6, 8),
      tiara: new THREE.TorusGeometry(.2, .035, 8, 20, Math.PI), point: new THREE.ConeGeometry(.05, .17, 4),
      tricorn: new THREE.CylinderGeometry(.44, .24, .16, 3), shoe: new THREE.SphereGeometry(.12, 8, 6),
    };
    const coats = sim.COATS.map(([, color]) => solid(color, {roughness: .45, emissive: color, emissiveIntensity: .12}));
    const masks = sim.MASKS.map(([, color]) => solid(color, {roughness: .25, metalness: .2}));
    const skin = solid('#e9c3a0'), black = solid('#17121f'), silver = solid('#e8ecff', {metalness: .8, roughness: .2});
    const HATS = [
      head => { mesh(shape.brim, black, head); mesh(shape.crown, black, head, 0, .2); mesh(shape.band, trim, head, 0, .08); },
      head => { mesh(shape.brim, black, head).scale.setScalar(.75); const f = mesh(shape.feather, glow('#ff7ab0'), head, .08, .32, -.08); f.rotation.x = -.5; },
      head => { mesh(shape.tiara, silver, head, 0, -.02, .05).rotation.x = -.35; for (const x of [-.13, 0, .13]) mesh(shape.point, silver, head, x, x ? .2 : .26, -.02); },
      head => { mesh(shape.tricorn, solid('#2b1d14'), head, 0, .07).rotation.y = Math.PI; mesh(shape.band, trim, head, 0, .14).scale.setScalar(.8); },
    ];

    function figure({coat, hat, mask}) {
      const group = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
      group.add(body);
      mesh(shape.body, coats[coat], body, 0, .68);
      mesh(shape.head, skin, body, 0, 1.36);
      mesh(shape.mask, masks[mask], body, 0, 1.4, .23);
      for (const x of [-.09, .09]) mesh(shape.eye, mask ? silver : black, body, x, 1.4, .285);
      head.position.y = 1.62;
      body.add(head);
      HATS[hat](head);
      const feet = [-.13, .13].map(x => mesh(shape.shoe, black, group, x, .09, .06));
      casts(group);
      scene.add(group);
      return {group, body, feet};
    }
    let figures = [];
    // Costumes are the same forty every round, listed by guest id, so figures are made only once.
    function dress(guests) {
      if (!figures.length) figures = guests.map(g => figure(g.costume));
    }
    function pose(guests, time) {
      guests.forEach((g, i) => {
        const {group, body, feet} = figures[i];
        const moving = Math.hypot(g.vx, g.vz) > .4;
        const phase = time / 130 + i;
        group.position.set(g.x, 0, g.z);
        group.rotation.y = g.dir;
        body.position.y = moving && !still ? Math.abs(Math.sin(phase)) * .07 : 0;
        // A bow dips forward, a lunge dips further, a fainting guest lies down.
        body.rotation.x = g.bow ? Math.sin((70 - g.bow) / 70 * Math.PI) * .75 : g.lunge ? .6 : 0;
        group.rotation.x = 0;
        body.rotation.z = g.down ? Math.min(1, (240 - g.down) / 18, g.down / 30) * 1.45 : 0;
        feet.forEach((foot, k) => { foot.position.z = moving ? Math.sin(phase + k * Math.PI) * .2 : .06; });
      });
    }

    // Red rings that mark someone who attacked an innocent.
    const rings = Array.from({length: 8}, () => flat(new THREE.RingGeometry(.55, .72, 28), glow('#ff3d5a'), scene, 0, .04, 0));
    function mark(spots) {
      rings.forEach((ring, i) => {
        ring.visible = Boolean(spots[i]);
        if (!spots[i]) return;
        ring.position.set(spots[i].x, .04, spots[i].z);
        ring.material.color.set(spots[i].color ?? '#ff3d5a');
      });
    }

    // ---------- sparks and the reveal trails ----------
    const MAX = 500, positions = new Float32Array(MAX * 3).fill(-999), colors = new Float32Array(MAX * 3);
    const speeds = Array.from({length: MAX}, () => ({x: 0, y: 0, z: 0, life: 0}));
    function cloudOf(position, color, size) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
      const points = new THREE.Points(geometry, new THREE.PointsMaterial({size, vertexColors: true, transparent: true, depthWrite: false}));
      points.frustumCulled = false;
      scene.add(points);
      return points;
    }
    const sparks = cloudOf(positions, colors, .2);
    const DOTS = 6000, trail = new Float32Array(DOTS * 3).fill(-999), tint = new Float32Array(DOTS * 3);
    const trails = cloudOf(trail, tint, .16);
    const color = new THREE.Color();
    let cursor = 0;
    function burst(x, y, z, hue, count = 20, force = 3) {
      color.set(hue);
      for (let i = 0; i < (still ? count / 3 : count); i++) {
        const k = cursor = (cursor + 1) % MAX, a = Math.random() * Math.PI * 2, v = Math.random() * force;
        positions.set([x, y, z], k * 3);
        colors.set([color.r, color.g, color.b], k * 3);
        Object.assign(speeds[k], {x: Math.cos(a) * v, z: Math.sin(a) * v, y: Math.random() * force, life: .4 + Math.random() * .7});
      }
    }
    // Draw everyone's path up to `share` of the night. Lists are [{color, points}], null breaks a path.
    function paths(list, share = 1) {
      trail.fill(-999);
      let n = 0;
      for (const {color: hue, points} of list) {
        color.set(hue);
        const upto = Math.floor(points.length * share);
        for (let i = 1; i < upto && n < DOTS - 3; i++) {
          const a = points[i - 1], b = points[i];
          if (!a || !b) continue;
          for (const t of [0, .5]) {
            trail.set([a[0] + (b[0] - a[0]) * t, .08 + n % 7 * .001, a[1] + (b[1] - a[1]) * t], n * 3);
            tint.set([color.r, color.g, color.b], n * 3);
            n++;
          }
        }
      }
      trails.geometry.attributes.position.needsUpdate = trails.geometry.attributes.color.needsUpdate = true;
    }

    // ---------- camera ----------
    const eye = new THREE.Vector3(0, 20, 20), look = new THREE.Vector3(), wantEye = new THREE.Vector3(), wantLook = new THREE.Vector3();
    function resize() {
      const w = innerWidth, h = innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = Math.max(34, 2 * Math.atan(Math.tan(22 * Math.PI / 180) * 1.65 / camera.aspect) * 180 / Math.PI);
      camera.updateProjectionMatrix();
    }
    addEventListener('resize', resize);
    resize();

    function render(dt, time, view, midnight) {
      const t = still ? 0 : time / 1000;
      // The camera is fixed during play: following anyone would give them away.
      if (view === 'title') { wantEye.set(Math.sin(t * .12) * 13, 13, 21); wantLook.set(0, 0, -1); }
      else if (view === 'results') { wantEye.set(camera.aspect > 1.15 ? 6 : 0, 27, 15); wantLook.set(camera.aspect > 1.15 ? 6 : 0, 0, .5); }
      else { wantEye.set(0, 23, 18.5); wantLook.set(0, 0, .2); }
      const ease = dt ? Math.min(1, dt * 2.5) : 0;
      eye.lerp(wantEye, ease);
      look.lerp(wantLook, ease);
      camera.position.copy(eye);
      camera.lookAt(look);

      flames.forEach((f, i) => f.scale.set(1, still ? 1.3 : 1.2 + Math.sin(time / 90 + i * 2.1) * .35, 1));
      chandeliers.forEach((c, i) => { c.rotation.z = still ? 0 : Math.sin(t * .7 + i) * .03; });
      drops.forEach((drop, i) => {
        const p = (t * .8 + i / drops.length) % 1, a = i * 2.4;
        drop.position.set(Math.cos(a) * p * 1.2, 1.9 + p * (1 - p) * 2.4 - p * 1.3, Math.sin(a) * p * 1.2);
      });
      tiles.forEach((tile, i) => { tile.material.color.setHSL(((Math.floor(t * 1.5) + i * 5) % 12) / 12, .8, .62); });
      orb.material.emissiveIntensity = 1 + Math.sin(t * 2) * .35;
      sun.color.set(midnight ? '#9db4ff' : '#ffe3bd');
      sky.intensity = midnight ? 1.15 : 1.5;

      for (let k = 0; k < MAX; k++) {
        const s = speeds[k];
        if (s.life <= 0) continue;
        s.life -= dt;
        s.y -= 6 * dt;
        positions[k * 3] += s.x * dt;
        positions[k * 3 + 1] = s.life > 0 ? Math.max(.05, positions[k * 3 + 1] + s.y * dt) : -999;
        positions[k * 3 + 2] += s.z * dt;
      }
      sparks.geometry.attributes.position.needsUpdate = sparks.geometry.attributes.color.needsUpdate = true;
      renderer.render(scene, camera);
    }

    const projected = new THREE.Vector3();
    function project(x, y, z) {
      projected.set(x, y, z).project(camera);
      return {x: (projected.x + 1) / 2 * innerWidth, y: (1 - projected.y) / 2 * innerHeight};
    }
    function clear() { paths([]); mark([]); positions.fill(-999); speeds.forEach(s => { s.life = 0; }); }

    return {dress, pose, mark, burst, paths, render, project, clear};
  };
})();
