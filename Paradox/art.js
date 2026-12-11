'use strict';
// Everything three.js: the arenas, the runners and their hats, gems, particles and the camera.
(() => {
  const THEMES = {
    clock: {bg: '#0b0a1f', floor: '#2f2a6e', edge: '#1b1745', rim: '#ff5fa2', line: '#8f86ee', dot: '#c8c4ff'},
    frost: {bg: '#06182b', floor: '#3b7aa8', edge: '#16405f', rim: '#e4f8ff', line: '#c4ecff', dot: '#ffffff'},
    gears: {bg: '#180d06', floor: '#5a3d24', edge: '#2e1d0f', rim: '#ffb347', line: '#d99a52', dot: '#ffcf8a'},
    warp: {bg: '#04140f', floor: '#12594a', edge: '#08291f', rim: '#6dffb0', line: '#7fe9c4', dot: '#b6ffd9'},
    swing: {bg: '#150620', floor: '#47205e', edge: '#240d33', rim: '#4de8ff', line: '#c77dff', dot: '#ff9df5'},
  };

  window.paradoxArt = (canvas, sim) => {
    const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b0a1f');
    scene.fog = new THREE.Fog('#0b0a1f', 42, 100);
    const camera = new THREE.PerspectiveCamera(40, 1, .1, 220);
    const sun = new THREE.DirectionalLight('#fff0dd', 2.2);
    sun.position.set(8, 18, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {left: -15, right: 15, top: 15, bottom: -15});
    scene.add(sun, new THREE.HemisphereLight('#b9c4ff', '#2a1650', 1.4));

    const mesh = (geometry, material, parent = scene, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const solid = (color, extra) => new THREE.MeshStandardMaterial({color, roughness: .55, ...extra});
    const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: THREE.DoubleSide});
    const flat = (geometry, material, parent, y) => { const m = mesh(geometry, material, parent, 0, y); m.rotation.x = -Math.PI / 2; return m; };

    // ---------- arena ----------
    let stage = new THREE.Group(), spinners = [], arm = null, vaultRing = null, vaultDisc = null, beam = null, props = [], key = '';
    scene.add(stage);

    function floorTexture(name, theme) {
      const c = document.createElement('canvas'), S = 1024, M = S / 2, unit = M / sim.R;
      c.width = c.height = S;
      const g = c.getContext('2d');
      const fill = g.createRadialGradient(M, M, 40, M, M, M);
      fill.addColorStop(0, theme.floor); fill.addColorStop(1, theme.edge);
      g.fillStyle = fill; g.fillRect(0, 0, S, S);
      g.strokeStyle = theme.line; g.fillStyle = theme.line;
      const circle = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); };
      g.globalAlpha = .28; g.lineWidth = 3;
      for (const r of [3.2, 6.4, 9.6]) circle(M, M, r * unit);
      for (let i = 0; i < 60; i++) {
        const a = i / 60 * Math.PI * 2, from = i % 5 ? 11.1 : 10.5;
        g.beginPath(); g.moveTo(M + Math.cos(a) * from * unit, M + Math.sin(a) * from * unit);
        g.lineTo(M + Math.cos(a) * 11.5 * unit, M + Math.sin(a) * 11.5 * unit); g.stroke();
      }
      g.font = `700 ${unit * 1.1}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      'XII I II III IV V VI VII VIII IX X XI'.split(' ').forEach((numeral, i) => {
        const a = i / 12 * Math.PI * 2 - Math.PI / 2;
        g.fillText(numeral, M + Math.cos(a) * 9.4 * unit, M + Math.sin(a) * 9.4 * unit);
      });
      let n = 7;
      const random = () => (n = (n * 9301 + 49297) % 233280) / 233280;
      g.globalAlpha = .2; g.lineWidth = 4;
      for (let i = 0; i < 46; i++) {
        let x = random() * S, y = random() * S;
        if (name === 'frost') {   // cracks in the ice
          g.beginPath(); g.moveTo(x, y);
          for (let k = 0; k < 4; k++) g.lineTo(x += (random() - .5) * 120, y += (random() - .5) * 120);
          g.stroke();
        } else if (name === 'gears' && i < 14) {
          const r = 30 + random() * 60;
          circle(x, y, r); circle(x, y, r * .35);
          for (let t = 0; t < 10; t++) {
            const a = t / 10 * Math.PI * 2;
            g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a) * (r + 16), y + Math.sin(a) * (r + 16)); g.stroke();
          }
        } else { g.beginPath(); g.arc(x, y, random() * 5 + 1, 0, Math.PI * 2); g.fill(); }
      }
      const texture = new THREE.CanvasTexture(c);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      return texture;
    }

    function cog(radius, color, parent) {
      const group = new THREE.Group(), material = solid(color, {metalness: .55, roughness: .35});
      mesh(new THREE.TorusGeometry(radius, radius * .16, 8, 40), material, group);
      mesh(new THREE.TorusGeometry(radius * .3, radius * .1, 8, 24), material, group);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        const tooth = mesh(new THREE.BoxGeometry(radius * .28, radius * .22, radius * .2), material, group, Math.cos(a) * radius * 1.2, Math.sin(a) * radius * 1.2);
        tooth.rotation.z = a;
        if (i % 3 === 0) {
          const spoke = mesh(new THREE.BoxGeometry(radius * .8, radius * .08, radius * .08), material, group, Math.cos(a) * radius * .65, Math.sin(a) * radius * .65);
          spoke.rotation.z = a;
        }
      }
      parent.add(group);
      return group;
    }

    function setArena(name) {
      if (name === key) return;
      key = name;
      scene.remove(stage);
      stage.traverse(m => { m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose(); });
      stage = new THREE.Group();
      scene.add(stage);
      spinners = [];
      arm = null;
      props = [];
      const theme = THEMES[name], arena = sim.ARENAS[name];
      scene.background.set(theme.bg);
      scene.fog.color.set(theme.bg);
      mesh(new THREE.CylinderGeometry(sim.R, sim.R - .5, .8, 72), solid(theme.edge), stage, 0, -.41);
      const top = flat(new THREE.CircleGeometry(sim.R, 72), solid('#ffffff', {map: floorTexture(name, theme), roughness: name === 'frost' ? .15 : .7, metalness: name === 'frost' ? .25 : 0}), stage, 0);
      top.receiveShadow = true;
      mesh(new THREE.ConeGeometry(sim.R - .5, 8, 18), solid(theme.edge, {flatShading: true}), stage, 0, -4.8).rotation.x = Math.PI;
      flat(new THREE.RingGeometry(sim.R - .3, sim.R, 96), glow(theme.rim), stage, .012);
      const outer = flat(new THREE.TorusGeometry(sim.R + .9, .06, 8, 128), glow(theme.rim, .45), stage, -.5);
      outer.rotation.x = Math.PI / 2;
      vaultDisc = flat(new THREE.CircleGeometry(sim.VAULT, 48), glow('#ffd166', .28), stage, .018);
      vaultRing = flat(new THREE.RingGeometry(sim.VAULT - .18, sim.VAULT, 64), glow('#ffd166'), stage, .025);
      beam = mesh(new THREE.CylinderGeometry(sim.VAULT - .1, sim.VAULT - .1, 5, 48, 1, true), glow('#ffd166', .07), stage, 0, 2.5);
      beam.material.blending = THREE.AdditiveBlending;

      for (const c of arena.pillars) {
        const ice = name === 'frost';
        const post = mesh(ice ? new THREE.ConeGeometry(c.r, 2.6, 6) : new THREE.CylinderGeometry(c.r * .85, c.r, 1.3, 24),
          solid(ice ? '#cfefff' : '#8a5a2b', ice ? {roughness: .1, metalness: .3, flatShading: true} : {metalness: .6, roughness: .35}), stage, c.x, ice ? 1.3 : .65, c.z);
        post.castShadow = true;
        props.push(post);
        if (!ice) {
          const crown = cog(c.r * .78, '#ffb347', stage);
          crown.position.set(c.x, 1.45, c.z);
          crown.rotation.x = Math.PI / 2;
          spinners.push([crown, 'z', c.x > 0 ? .9 : -.9]);
          props.push(crown);
        }
      }
      (arena.portals ?? []).forEach((pair, n) => {
        const color = n ? '#ffab4a' : '#b78cff';
        for (const c of pair) {
          flat(new THREE.CircleGeometry(c.r, 32), glow(color, .35), stage, .02).position.set(c.x, .02, c.z);
          for (const [size, speed] of [[1, 1.6], [.62, -2.6]]) {
            const swirl = flat(new THREE.TorusGeometry(c.r * size, .08, 8, 36, Math.PI * 1.5), glow(color), stage, .06);
            swirl.position.set(c.x, .06 + (1 - size) * .3, c.z);
            spinners.push([swirl, 'z', speed]);
          }
        }
      });
      if (arena.arm) {
        arm = new THREE.Group();
        stage.add(arm);
        const length = sim.R - sim.VAULT - .3;
        mesh(new THREE.BoxGeometry(.35, .35, length), solid('#4de8ff', {emissive: '#1aa6c9'}), arm, 0, .55, sim.VAULT + .3 + length / 2).castShadow = true;
        mesh(new THREE.ConeGeometry(.55, 1.1, 4), solid('#ff5fa2', {emissive: '#a8245f'}), arm, 0, .55, sim.R + .2).rotation.x = Math.PI / 2;
      }
      if (name === 'gears' || name === 'clock') {
        for (const [x, y, z, r, speed] of [[-24, -3, -22, 7, .12], [-13.5, -8, -30, 4.5, -.19], [25, -5, -18, 6, -.14], [19, 2, -38, 8, .08]]) {
          const wheel = cog(r, name === 'gears' ? '#9c6a34' : '#3b348a', stage);
          wheel.position.set(x, y, z);
          spinners.push([wheel, 'z', speed]);
        }
      }
      for (let i = 0; i < 22; i++) {   // floating debris
        const a = i * 2.39, d = 17 + (i * 7) % 13;
        const rock = mesh(name === 'swing' ? new THREE.BoxGeometry(1, 1, 1) : new THREE.IcosahedronGeometry(.8, 0),
          solid(theme.edge, {flatShading: true, emissive: theme.rim, emissiveIntensity: .08}), stage,
          Math.cos(a) * d, -3 - (i * 5) % 9, Math.sin(a) * d - 6);
        rock.scale.setScalar(.5 + (i % 5) * .3);
        spinners.push([rock, 'y', .2 + (i % 3) * .15, rock.position.y, i]);
      }
      const dots = new THREE.BufferGeometry();
      dots.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({length: 1800}, (_, i) =>
        (Math.random() - .5) * (i % 3 === 1 ? 70 : 150) - (i % 3 === 1 ? 36 : 0)), 3));
      const sky = new THREE.Points(dots, new THREE.PointsMaterial({color: theme.dot, size: .24}));
      stage.add(sky);
      spinners.push([sky, 'y', name === 'frost' ? .03 : .008]);
    }

    // ---------- runners ----------
    const bodyShape = new THREE.CapsuleGeometry(.42, .55, 6, 20), eyeShape = new THREE.SphereGeometry(.12, 10, 8);
    const pupilShape = new THREE.SphereGeometry(.06, 8, 8), footShape = new THREE.SphereGeometry(.17, 10, 8);
    const gemShape = new THREE.OctahedronGeometry(.38);
    const gemSkin = solid('#4de8ff', {emissive: '#1a8fb0', metalness: .3, roughness: .2});
    const goldSkin = solid('#ffd166', {emissive: '#a06b00', metalness: .3, roughness: .2});
    const gold = solid('#ffd166', {emissive: '#6b4a00', metalness: .7, roughness: .25});

    const shared = new Set([bodyShape, eyeShape, pupilShape, footShape, gemShape, gemSkin, goldSkin, gold]);
    function discard(object) {
      scene.remove(object);
      object.traverse(m => { for (const part of [m.geometry, m.material]) if (part && !shared.has(part)) part.dispose(); });
    }

    const HATS = [
      (g, c) => { mesh(new THREE.ConeGeometry(.28, .55, 16), solid('#ff5fa2'), g, 0, .26); mesh(pupilShape, solid('#fff'), g, 0, .58).scale.setScalar(1.8); },
      (g, c) => { mesh(new THREE.CylinderGeometry(.46, .46, .06, 20), solid('#17143a'), g, 0, .03); mesh(new THREE.CylinderGeometry(.28, .28, .46, 20), solid('#17143a'), g, 0, .28); mesh(new THREE.CylinderGeometry(.29, .29, .09, 20), solid(c), g, 0, .13); },
      (g, c) => { for (const x of [-.17, .17]) { mesh(new THREE.CylinderGeometry(.025, .025, .4, 6), solid('#17143a'), g, x, .2).rotation.z = -x; mesh(pupilShape, solid(c, {emissive: c}), g, x * 1.5, .44).scale.setScalar(1.8); } },
      (g) => { mesh(new THREE.TorusGeometry(.32, .05, 8, 28), glow('#fff2a8'), g, 0, .32).rotation.x = Math.PI / 2; },
      (g, c) => { mesh(new THREE.SphereGeometry(.36, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), solid('#3b82f6'), g, 0, -.04); mesh(new THREE.BoxGeometry(.4, .05, .34), solid('#3b82f6'), g, 0, -.02, .38); },
      (g) => { for (const x of [-.24, .24]) mesh(new THREE.ConeGeometry(.15, .36, 4), solid('#fff'), g, x, .14).rotation.z = -x * 1.4; },
      (g, c) => { for (let i = 0; i < 4; i++) mesh(new THREE.ConeGeometry(.1, .34, 6), solid(c), g, 0, .12, .24 - i * .16); },
      (g) => { mesh(new THREE.SphereGeometry(.22, 12, 8), solid('#6ee27d'), g, 0, .16).scale.y = .5; mesh(new THREE.CylinderGeometry(.03, .03, .26, 6), solid('#2f7a3b'), g, 0, .26); },
    ];

    function figure(color, ghost, hat) {
      const group = new THREE.Group(), body = new THREE.Group();
      group.add(body);
      const skin = ghost ? new THREE.MeshBasicMaterial({color, transparent: true, opacity: .3, depthWrite: false})
        : solid(color, {emissive: color, emissiveIntensity: .2, roughness: .4});
      mesh(bodyShape, skin, body, 0, .74).castShadow = !ghost;
      let crown = null, bubble = null, halo = null;
      const feet = [];
      if (!ghost) {
        for (const x of [-.16, .16]) {
          mesh(eyeShape, solid('#fff', {emissive: '#777'}), body, x, .98, .36);
          mesh(pupilShape, glow('#17143a'), body, x, .98, .46);
          feet.push(mesh(footShape, solid('#17143a'), group, x * 1.4, .12, .05));
        }
        const head = new THREE.Group();
        head.position.y = 1.4;
        body.add(head);
        HATS[hat % HATS.length](head, color);
        crown = new THREE.Group();
        mesh(new THREE.CylinderGeometry(.34, .3, .2, 10, 1, true), gold, crown);
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2;
          mesh(new THREE.ConeGeometry(.08, .22, 4), gold, crown, Math.cos(a) * .3, .18, Math.sin(a) * .3);
        }
        crown.visible = false;
        head.add(crown);
        halo = flat(new THREE.RingGeometry(.64, .82, 32), glow(color), group, .04);
        bubble = mesh(new THREE.SphereGeometry(.98, 20, 14), glow('#8ff0ff', .24), group, 0, .85);
      }
      const stack = Array.from({length: sim.CARRY}, (_, i) => {
        const gem = mesh(gemShape, gemSkin, group, 0, 2.35 + i * .32);
        gem.scale.setScalar(.45);
        return gem;
      });
      scene.add(group);
      return {group, body, skin, stack, crown, bubble, halo, feet};
    }

    function pose(figureParts, at, time, {carry = 0, power = null, moving = false} = {}) {
      const {group, body, stack, bubble, feet} = figureParts;
      group.position.set(at.x, at.y, at.z);
      group.rotation.y = at.dir;
      const hop = moving && !still ? Math.abs(Math.sin(time / 90)) * .12 : 0;
      body.position.y = hop;
      body.scale.set(at.dash ? .8 : 1 + hop * .2, at.dash ? .8 : 1 - hop * .2, at.dash ? 1.45 : 1);
      body.rotation.x = at.dash ? .35 : moving ? .12 : 0;
      feet.forEach((foot, i) => { foot.position.z = moving ? Math.sin(time / 90 + i * Math.PI) * .22 : .05; });
      stack.forEach((gem, i) => { gem.visible = i < carry; gem.rotation.y = time / 300 + i; });
      if (bubble) bubble.visible = power === 'bubble';
    }

    // ---------- gems and power-ups ----------
    const gemPool = [], itemPool = [];
    function item(kind) {
      const group = new THREE.Group();
      const color = {rush: '#b4ee78', magnet: '#ff5f6d', bubble: '#8ff0ff'}[kind];
      const skin = solid(color, {emissive: color, emissiveIntensity: .5});
      if (kind === 'rush') for (const y of [0, .38]) mesh(new THREE.ConeGeometry(.36, .45, 4), skin, group, 0, y);
      if (kind === 'magnet') {
        mesh(new THREE.TorusGeometry(.36, .13, 8, 20, Math.PI), skin, group, 0, .18);
        for (const x of [-.36, .36]) mesh(new THREE.BoxGeometry(.26, .24, .26), solid('#fff'), group, x, .06);
      }
      if (kind === 'bubble') { mesh(new THREE.SphereGeometry(.42, 16, 12), glow(color, .4), group, 0, .15); mesh(new THREE.SphereGeometry(.18, 12, 8), skin, group, 0, .15); }
      const pad = flat(new THREE.RingGeometry(.7, .86, 28), glow(color, .8), scene, .03);
      scene.add(group);
      return {group, pad, kind};
    }

    function drawLoot(game, time) {
      const gems = game ? game.gems.filter(g => !g.taken && g.at <= game.tick) : [];
      while (gemPool.length < gems.length) { const m = mesh(gemShape, gemSkin); m.castShadow = true; gemPool.push(m); }
      const double = game && sim.value(game) > 1;
      gemPool.forEach((m, i) => {
        const gem = gems[i];
        m.visible = Boolean(gem);
        if (!gem) return;
        m.position.set(gem.x, .62 + Math.sin(time / 280 + gem.x) * .12, gem.z);
        m.rotation.y = time / 600 + gem.z;
        m.scale.setScalar(gem.worth > 1 ? 1.55 : 1);
        m.material = double || gem.worth > 1 ? goldSkin : gemSkin;
      });
      const items = game ? game.items.filter(x => !x.taken && x.at <= game.tick) : [];
      items.forEach((thing, i) => {
        if (itemPool[i]?.kind !== thing.kind) {
          if (itemPool[i]) { discard(itemPool[i].group); discard(itemPool[i].pad); }
          itemPool[i] = item(thing.kind);
        }
        const {group, pad} = itemPool[i];
        group.visible = pad.visible = true;
        group.position.set(thing.x, .8 + Math.sin(time / 220) * .18, thing.z);
        group.rotation.y = time / 400;
        pad.position.set(thing.x, .03, thing.z);
      });
      itemPool.slice(items.length).forEach(({group, pad}) => { group.visible = pad.visible = false; });
    }

    // ---------- the crown and the bomb ----------
    const prize = new THREE.Group();
    mesh(new THREE.CylinderGeometry(.62, .52, .34, 12, 1, true), solid('#ffd166', {emissive: '#9a6a00', metalness: .7, roughness: .2, side: THREE.DoubleSide}), prize);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      mesh(new THREE.ConeGeometry(.14, .42, 4), gold, prize, Math.cos(a) * .54, .36, Math.sin(a) * .54);
    }
    const charge = new THREE.Group();
    mesh(new THREE.SphereGeometry(.55, 20, 14), solid('#1a1626', {metalness: .6, roughness: .3}), charge);
    mesh(new THREE.CylinderGeometry(.18, .18, .2, 12), solid('#8b8f9e', {metalness: .8}), charge, 0, .55);
    const spark = mesh(new THREE.IcosahedronGeometry(.17, 0), glow('#ffdd55'), charge, 0, .86);
    const danger = flat(new THREE.RingGeometry(1, 1.22, 32), glow('#ff4d5e', .85), scene, .05);
    const light = mesh(new THREE.CylinderGeometry(.9, .9, 7, 20, 1, true), glow('#ffd166', .16), scene);
    light.material.blending = THREE.AdditiveBlending;
    scene.add(prize, charge);

    function drawMode(game, time) {
      const crown = game?.crown, holder = game?.bomb?.holder;
      prize.visible = light.visible = Boolean(crown);
      if (crown) {
        prize.position.set(crown.x, crown.holder ? crown.holder.y + 2.45 : .9 + Math.sin(time / 250) * .2, crown.z);
        prize.rotation.y = time / 500;
        light.position.set(crown.x, 3.5, crown.z);
      }
      charge.visible = danger.visible = Boolean(holder);
      if (holder) {
        // The throb never speeds up: only the holder's phone knows how long is left.
        charge.position.set(holder.x, holder.y + 2.6, holder.z);
        charge.scale.setScalar(1 + (still ? 0 : Math.sin(time / 120) * .1));
        spark.scale.setScalar(.7 + Math.random() * .7);
        danger.position.set(holder.x, .05, holder.z);
      }
      if (vaultRing) vaultRing.visible = vaultDisc.visible = !game || Boolean(game.rules.gems);
    }

    // ---------- particles ----------
    const MAX = 900, positions = new Float32Array(MAX * 3).fill(-999), colors = new Float32Array(MAX * 3);
    const speeds = Array.from({length: MAX}, () => ({x: 0, y: 0, z: 0, life: 0, gravity: 0}));
    const cloud = new THREE.BufferGeometry();
    cloud.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    cloud.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const sparks = new THREE.Points(cloud, new THREE.PointsMaterial({size: .26, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true}));
    sparks.frustumCulled = false;
    scene.add(sparks);
    let cursor = 0;
    const tint = new THREE.Color();
    function burst(x, y, z, color, count = 16, force = 4, gravity = 9) {
      tint.set(color);
      for (let i = 0; i < (still ? count / 3 : count); i++) {
        const k = cursor = (cursor + 1) % MAX, a = Math.random() * Math.PI * 2, v = Math.random() * force;
        positions.set([x, y, z], k * 3);
        colors.set([tint.r, tint.g, tint.b], k * 3);
        Object.assign(speeds[k], {x: Math.cos(a) * v, z: Math.sin(a) * v, y: Math.random() * force, life: .4 + Math.random() * .6, gravity});
      }
    }
    function shockwave(x, z, color) {
      for (let i = 0; i < 64; i++) {
        const k = cursor = (cursor + 1) % MAX, a = i / 64 * Math.PI * 2;
        tint.set(color);
        positions.set([x, .4, z], k * 3);
        colors.set([tint.r, tint.g, tint.b], k * 3);
        Object.assign(speeds[k], {x: Math.cos(a) * 16, y: 0, z: Math.sin(a) * 16, life: .7, gravity: 0});
      }
    }

    // ---------- podium ----------
    const podium = new THREE.Group();
    [[0, 1.8, '#ffd166'], [-2.4, 1.2, '#cfd8ee'], [2.4, .7, '#d99a62']].forEach(([x, h, color]) => {
      mesh(new THREE.CylinderGeometry(1, 1.1, h, 32), solid(color, {metalness: .45, roughness: .35}), podium, x, h / 2).castShadow = true;
    });
    podium.visible = false;
    scene.add(podium);
    const spots = [[0, 1.8, 0], [-2.4, 1.2, 0], [2.4, .7, 0]];

    // ---------- camera ----------
    let shake = 0;
    const eye = new THREE.Vector3(0, 26, 24), look = new THREE.Vector3(0, 0, .6), wantEye = new THREE.Vector3(), wantLook = new THREE.Vector3();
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

    function render(dt, time, view, game) {
      const t = time / 1000;
      if (view === 'title') { wantEye.set(Math.sin(still ? 0 : t * .08) * 26, 19, Math.cos(still ? 0 : t * .08) * 26); wantLook.set(0, 0, 0); }
      else if (view === 'podium') {
        const side = camera.aspect > 1.15 ? 3.6 : 0;
        wantEye.set(side + (still ? 0 : Math.sin(t * .3) * 1.2), 6.2, 13.5); wantLook.set(side, 1.6, 0);
      } else if (view === 'rewind') { wantEye.set(still ? 0 : Math.sin(t * 3) * 3, 27, 18); wantLook.set(0, 0, .3); }
      else { wantEye.set(0, 24, 21); wantLook.set(0, 0, .6); }
      const ease = 1 - Math.exp(-dt * 4);
      eye.lerp(wantEye, ease);
      look.lerp(wantLook, ease);
      shake = Math.max(0, shake - dt);
      const wobble = still ? 0 : shake * .8;
      camera.position.set(eye.x + (Math.random() - .5) * wobble, eye.y + (Math.random() - .5) * wobble, eye.z);
      camera.lookAt(look);
      camera.updateMatrixWorld();

      if (!still) for (const [object, axis, speed, baseY, phase] of spinners) {
        object.rotation[axis] += speed * dt;
        if (baseY !== undefined) object.position.y = baseY + Math.sin(t * .6 + phase) * .5;
      }
      if (beam) beam.visible = view !== 'podium' && (!game || Boolean(game.rules.gems));
      for (const prop of props) prop.visible = view !== 'podium';
      if (arm) arm.visible = view !== 'podium';
      if (arm) arm.rotation.y = sim.armAngle(game?.phase === 'play' || game?.phase === 'over' ? game.tick : 0);
      vaultRing?.scale.setScalar(1 + Math.sin(time / 300) * .025);
      for (let k = 0; k < MAX; k++) {
        const s = speeds[k];
        if (s.life <= 0) continue;
        s.life -= dt;
        s.y -= s.gravity * dt;
        positions[k * 3] += s.x * dt;
        positions[k * 3 + 1] += s.y * dt;
        positions[k * 3 + 2] += s.z * dt;
        if (s.life <= 0) positions[k * 3 + 1] = -999;
      }
      cloud.attributes.position.needsUpdate = cloud.attributes.color.needsUpdate = true;
      renderer.render(scene, camera);
    }

    const point = new THREE.Vector3();
    return {
      setArena, figure, pose, drawLoot, burst, shockwave, render, podium, spots,
      remove: parts => discard(parts.group),
      drawMode,
      shake: amount => { shake = Math.max(shake, amount); },
      // World position to screen pixels, for name tags and score pop-ups.
      project(x, y, z) {
        point.set(x, y, z).project(camera);
        return {x: (point.x + 1) / 2 * innerWidth, y: (1 - point.y) / 2 * innerHeight};
      },
    };
  };
})();
