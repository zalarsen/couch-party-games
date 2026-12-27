'use strict';
// Wobble Bowl rules and physics. No DOM, no three.js, so Node can test it.
// Units are metres and seconds; x runs goal to goal, y is up, z is across the pitch.
// Everything is soft. Goo balls are nothing but 162 loose points round a fixed volume (ooze()). The other balls
// are a skin of 162 points round a middle that does the travelling: they splat on the floor and
// walls, wrap round cars and slop about after a hit, and cars collide with the shape they make. Cars have springs for squish, stretch, lean and fold that the physics kicks and art.js bends
// the model with. Bumpy pitches and chaos cards make it worse.
(root => {
  const ARENA = {x: 46, z: 30, h: 20, corner: 9, goalW: 9, goalH: 7, goalD: 6};
  const STEP = 1 / 120;
  const CAR_R = 1.5;
  // Each ball plays differently. hit: how far a touch sends it. kick: how hard it shoves the car back.
  // Skin: stiff pulls a point home, damp calms it, tension drags neighbours along (ripples), pressure keeps
  // the volume, limit is how far a point may stray (in radii), give scales how hard a hit slaps it, and
  // sag is how low the middle sits on the floor (in radii: less is more of a puddle).
  // goo: no hard middle at all, see ooze(). mass: how heavy it is to shove (a car is 1). hold: how strongly its
  // sheet pulls itself round (less is runnier). thick: how fast ripples die. grip: drag on the grass.
  // cling: how much it smears along a car. bog: how hard it drags on a car that has sunk in.
  // sticky: it glues to cars. hops: it jumps by itself.
  const BALLS = {
    jelly: {r: 3.4, goo: true, mass: 1, gravity: .8, hold: 40, bog: 16, thick: 5, grip: 3.2, cling: .12, drag: .1, sag: .5},
    heavy: {r: 2, hit: .45, kick: 1.15, gravity: 1.6, bounce: .15, drag: .08, friction: 1.1, stiff: 700, damp: 30, tension: 200, pressure: 300, limit: .05, give: .05, sag: 1, slosh: 0},
    soap: {r: 2.3, hit: 1.45, kick: .05, gravity: .8, bounce: .5, drag: .01, friction: 0, stiff: 220, damp: 7, tension: 150, pressure: 200, limit: .2, give: .35, sag: .92, slosh: 0, squirt: .7},
    beach: {r: 4.2, hit: 1.8, kick: .03, gravity: .22, bounce: .85, drag: .9, friction: .5, stiff: 90, damp: 2, tension: 80, pressure: 150, limit: .4, give: .7, sag: .85, slosh: 0},
    super: {r: 1.6, hit: 1.55, kick: .1, gravity: .95, bounce: .97, drag: .03, friction: .05, stiff: 260, damp: 5, tension: 120, pressure: 200, limit: .35, give: .8, sag: .85, slosh: 0},
    giant: {r: 5, goo: true, mass: 1.5, gravity: .8, hold: 24, bog: 16, thick: 4, grip: 2, cling: .12, drag: .1, sag: .45},
    gum: {r: 2.2, hit: 1, kick: .1, gravity: .9, bounce: .2, drag: .3, friction: 2.5, stiff: 30, damp: 2.2, tension: 35, pressure: 70, limit: 1.4, give: 1, sag: .62, slosh: .5, sticky: true},
    bean: {r: 2.4, hit: 1.2, kick: .2, gravity: .8, bounce: .75, drag: .15, friction: 1.5, stiff: 55, damp: 1.4, tension: 80, pressure: 130, limit: .8, give: 1.1, sag: .72, slosh: .5, hops: true},
  };
  const BOTS = ['Sir Honks', 'Butterbean', 'Captain Crumb', 'Noodle', 'Grandma Turbo', 'Pickles', 'Wiggles', 'Dr. Toot'];
  const RIDES = ['toaster', 'cat', 'tub', 'hamster', 'dog', 'duck', 'frog', 'hotdog', 'pig', 'shoe', 'cheese'];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // Pitches: height of the ground. Mounds come in mirrored pairs so neither side is favoured.
  const MOUNDS = [[14, 9, 8, 3], [14, -13, 6, 2.2], [27, 3, 7, 2.6], [5, 19, 7, 2.4], [31, 19, 6, 2], [6, -5, 5, 1.4]]
    .flatMap(([x, z, r, h]) => [[x, z, r, h], [-x, -z, r, h]]);
  const MAPS = {
    picnic: {name: 'Flat picnic', at: () => 0},
    pudding: {name: 'Lumpy pudding', at: (x, z) => MOUNDS.reduce((h, [mx, mz, r, top]) => {
      const d = Math.hypot(x - mx, z - mz);
      return d < r ? h + top * Math.cos(d / r * Math.PI / 2) ** 2 : h;
    }, 0)},
    ripples: {name: 'Speed bump hell', at: (x, z) => 1.3 * Math.sin((x + Math.sin(z * .18) * 3) * Math.PI / 7) ** 4},
    volcano: {name: 'Volcano cake', at: (x, z) => 4 * Math.exp(-(((Math.hypot(x, z) - 14) / 4.5) ** 2))},
  };
  // Flat by the walls and goals, so nothing gets wedged and the mouths stay honest.
  function heightAt(map, x, z) {
    const edge = clamp((ARENA.x - 6 - Math.abs(x)) / 7, 0, 1) * clamp((ARENA.z - 1 - Math.abs(z)) / 5, 0, 1);
    return edge ? MAPS[map].at(x, z) * edge : 0;
  }

  // Chaos cards: one at a time, for a while.
  const MODS = {
    butter: 'BUTTER FLOOR', moon: 'MOON SNACK', balloon: 'BALLOON BALL', pea: 'PEA BALL', chonk: 'CHONKY RIDES',
    tiny: 'TINY RIDES', noodle: 'WET NOODLES', quake: 'BELLY RUMBLE', beans: 'INFINITE BEANS', backwards: 'BACKWARDS DAY', bouncy: 'BOUNCY CASTLE',
  };

  // The ball's skin: an icosahedron split twice, 162 points and 320 triangles.
  const {DIRS, FACES, LINKS} = (() => {
    const P = 1.618034, unit = v => v.map(n => n / Math.hypot(...v));
    const dirs = [[-1, P, 0], [1, P, 0], [-1, -P, 0], [1, -P, 0], [0, -1, P], [0, 1, P], [0, -1, -P], [0, 1, -P], [P, 0, -1], [P, 0, 1], [-P, 0, -1], [-P, 0, 1]].map(unit);
    let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let split = 0; split < 2; split++) {
      const seen = new Map();
      const mid = (a, b) => {
        const key = a < b ? a + ',' + b : b + ',' + a;
        if (!seen.has(key)) seen.set(key, dirs.push(unit(dirs[a].map((n, i) => n + dirs[b][i]))) - 1);
        return seen.get(key);
      };
      faces = faces.flatMap(([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
    }
    const links = dirs.map(() => new Set());
    for (const [a, b, c] of faces) for (const [i, j] of [[a, b], [b, c], [c, a]]) { links[i].add(j); links[j].add(i); }
    return {DIRS: dirs, FACES: faces, LINKS: links.map(set => [...set])};
  })();
  const N = DIRS.length;
  const EDGES = LINKS.flatMap((set, i) => set.filter(j => j > i).map(j => [i, j, Math.hypot(...DIRS[i].map((n, k) => n - DIRS[j][k]))]));
  const volumeOf = p => FACES.reduce((sum, [a, b, c]) => { a *= 3; b *= 3; c *= 3;
    return sum + (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6; }, 0);
  const UNIT_VOLUME = volumeOf(DIRS.flat());
  // ball.skin holds each point's offset from a perfect sphere, ball.flow its speed relative to the middle.
  // How far the ball's surface in direction (x, y, z) has moved from a perfect sphere.
  function dentAt(ball, x, y, z) {
    if (ball.kind.goo) {
      // Goo rolls and flows, so ask where its points are now, not where they started.
      let far = 0, close = 0;
      for (let i = 0; i < N; i++) {
        const o = i * 3, px = DIRS[i][0] * ball.r + ball.skin[o], py = DIRS[i][1] * ball.r + ball.skin[o + 1], pz = DIRS[i][2] * ball.r + ball.skin[o + 2];
        const long = Math.hypot(px, py, pz) || 1, w = Math.max(0, (px * x + py * y + pz * z) / long) ** 40;
        far += w * long; close += w;
      }
      return close > 1e-6 ? far / close - ball.r : 0;
    }
    let sum = 0, total = 0;
    for (let i = 0; i < N; i++) {
      const d = DIRS[i];
      let w = d[0] * x + d[1] * y + d[2] * z;
      if (w < .7) continue;
      w *= w; w *= w; w *= w;
      const o = i * 3;
      sum += w * (ball.skin[o] * d[0] + ball.skin[o + 1] * d[1] + ball.skin[o + 2] * d[2]); total += w;
    }
    return total ? sum / total : 0;
  }
  // Slap the side facing (x, y, z): it craters, the far side squashes up to meet it, and ripples follow.
  function press(ball, x, y, z, amount) {
    const force = amount * 1.5 * (ball.kind.give ?? .8);
    for (let i = 0; i < N; i++) {
      const d = DIRS[i], along = d[0] * x + d[1] * y + d[2] * z, crater = Math.max(0, along) ** 4 * 1.4, o = i * 3;
      ball.flow[o] -= force * (x * along * .7 + d[0] * crater);
      ball.flow[o + 1] -= force * (y * along * .7 + d[1] * crater);
      ball.flow[o + 2] -= force * (z * along * .7 + d[2] * crater);
    }
  }
  // The ball's jelly middle is a weight on a spring. A hit leaves it behind, and as it catches up it
  // tugs the whole ball about, so shots surge, sag and weave.
  function slosh(ball, dvx, dvy, dvz) {
    const k = .8 * ball.kind.slosh;
    ball.ux = clamp(ball.ux - dvx * k, -30, 30); ball.uy = clamp(ball.uy - dvy * k, -30, 30); ball.uz = clamp(ball.uz - dvz * k, -30, 30);
  }
  function swill(ball, dt) {
    for (const [s, u, v] of [['sx', 'ux', 'vx'], ['sy', 'uy', 'vy'], ['sz', 'uz', 'vz']]) {
      const pull = -ball[s] * 48 - ball[u] * 2;
      ball[u] += pull * dt;
      ball[s] = clamp(ball[s] + ball[u] * dt, -2.5, 2.5);
      ball[v] -= pull * .42 * dt;
    }
  }
  const mean = new Float64Array(N * 3);
  function jiggle(state, dt) {
    const b = state.ball, {stiff, damp, tension, pressure, limit} = b.kind, {skin, flow} = b;
    let swell = 0;
    for (let i = 0; i < N; i++) {
      const d = DIRS[i], o = i * 3;
      swell += (skin[o] * d[0] + skin[o + 1] * d[1] + skin[o + 2] * d[2]) / N;
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (const j of LINKS[i]) sum += skin[j * 3 + k];
        mean[o + k] = sum / LINKS[i].length;
      }
    }
    const far = b.r * limit;
    let squish = 0;
    for (let i = 0; i < N; i++) {
      const d = DIRS[i], o = i * 3;
      for (let k = 0; k < 3; k++) {
        flow[o + k] += (-skin[o + k] * stiff + (mean[o + k] - skin[o + k]) * tension - d[k] * swell * pressure - flow[o + k] * damp) * dt;
        skin[o + k] += flow[o + k] * dt;
      }
      // Goo stretches, it does not spike: no point juts far past its neighbours.
      const jut = Math.hypot(skin[o] - mean[o], skin[o + 1] - mean[o + 1], skin[o + 2] - mean[o + 2]), most = b.r * .22;
      if (jut > most) for (let k = 0; k < 3; k++) { skin[o + k] = mean[o + k] + (skin[o + k] - mean[o + k]) * most / jut; flow[o + k] *= .97; }
      // Nor can it be crushed to a leaf: every point stays over half way out from the middle.
      const thin = b.r * .55 - b.r - (skin[o] * d[0] + skin[o + 1] * d[1] + skin[o + 2] * d[2]);
      if (thin > 0) for (let k = 0; k < 3; k++) { skin[o + k] += d[k] * thin; flow[o + k] *= .97; }
      const stray = Math.hypot(skin[o], skin[o + 1], skin[o + 2]);
      if (stray > far) { for (let k = 0; k < 3; k++) { skin[o + k] *= far / stray; flow[o + k] *= .9; } }
      squish += Math.min(stray, far) / N;
    }
    b.squish = squish;
    splat(state);
  }
  // No point of the skin goes through the floor or a wall: it spreads out flat against them.
  function splat(state) {
    const b = state.ball, {skin, flow} = b;
    const cx = ARENA.x - ARENA.corner, cz = ARENA.z - ARENA.corner;
    for (let i = 0; i < N; i++) {
      const d = DIRS[i], o = i * 3;
      let x = b.x + d[0] * b.r + skin[o], y = b.y + d[1] * b.r + skin[o + 1], z = b.z + d[2] * b.r + skin[o + 2];
      const floor = y < 5 ? heightAt(state.map, x, z) : 0;
      if (y < floor) {
        skin[o + 1] += floor - y; y = floor;
        if (b.vy + flow[o + 1] < 0) flow[o + 1] = -b.vy;
        flow[o] *= .96; flow[o + 2] *= .96;
      } else if (y > ARENA.h) { skin[o + 1] += ARENA.h - y; flow[o + 1] = Math.min(flow[o + 1], -b.vy); }
      let wx = x, wz = z;
      if (Math.abs(x) > ARENA.x && !(Math.abs(z) < ARENA.goalW && y < ARENA.goalH)) {
        // Past the end line and not in a mouth: flat against the wall, or the side of the goal pocket.
        if (Math.abs(b.x) <= ARENA.x) wx = Math.sign(x) * ARENA.x;
        else wz = clamp(z, -ARENA.goalW, ARENA.goalW);
      }
      wx = clamp(wx, -ARENA.x - ARENA.goalD, ARENA.x + ARENA.goalD);
      wz = clamp(wz, -ARENA.z, ARENA.z);
      const dx = Math.abs(wx) - cx, dz = Math.abs(wz) - cz;
      if (Math.abs(wx) <= ARENA.x && dx > 0 && dz > 0) {
        const far = Math.hypot(dx, dz);
        if (far > ARENA.corner) { wx = Math.sign(wx) * (cx + dx / far * ARENA.corner); wz = Math.sign(wz) * (cz + dz / far * ARENA.corner); }
      }
      if (wx !== x) { skin[o] += wx - x; flow[o] = -b.vx; }
      if (wz !== z) { skin[o + 2] += wz - z; flow[o + 2] = -b.vz; }
    }
  }
  // A car pushing into the skin takes it along, so the ball folds itself round the car.
  function wrapRound(state, car) {
    const b = state.ball, r = carR(state) * 1.2;
    const cx = car.x - b.x, cy = car.y + carR(state) * .6 - b.y, cz = car.z - b.z;
    const gap = Math.hypot(cx, cy, cz);
    if (gap > b.r * (1 + b.kind.limit) + r) return;
    for (let i = 0; i < N; i++) {
      const d = DIRS[i], o = i * 3;
      const dx = d[0] * b.r + b.skin[o] - cx, dy = d[1] * b.r + b.skin[o + 1] - cy, dz = d[2] * b.r + b.skin[o + 2] - cz;
      const inside = Math.hypot(dx, dy, dz);
      if (inside >= r || inside < 1e-6) continue;
      const nx = dx / inside, ny = dy / inside, nz = dz / inside, out = (r - inside) * .3;
      b.skin[o] += nx * out; b.skin[o + 1] += ny * out; b.skin[o + 2] += nz * out;
      const push = (car.vx - b.vx - b.flow[o]) * nx + (car.vy - b.vy - b.flow[o + 1]) * ny + (car.vz - b.vz - b.flow[o + 2]) * nz;
      if (push > 0) { b.flow[o] += nx * push * .6; b.flow[o + 1] += ny * push * .6; b.flow[o + 2] += nz * push * .6; }
    }
  }

  // Goo has no middle to hit. It is a bag of 162 loose points holding a fixed volume, and everything about the
  // ball (where it is, how fast it goes) is just the average of them. Cars only ever shove the points they
  // touch, so a push dents it first, then the rest piles up, bulges round the car and slops along after.
  // There is no kick and no bounce number: do not add one, or it turns back into a football in a jelly coat.
  const P = new Float64Array(N * 3), V = new Float64Array(N * 3), Q = new Float64Array(N * 3), G = new Float64Array(N * 3), HIT = new Int8Array(N);
  const LAPS = 2;
  function ooze(state, dt) {
    const b = state.ball, kind = b.kind, r = carR(state), h = dt / LAPS, cars = state.phase === 'goal' ? [] : state.cars;
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) {
      const o = i * 3 + k;
      P[o] = [b.x, b.y, b.z][k] + DIRS[i][k] * b.r + b.skin[o]; V[o] = [b.vx, b.vy, b.vz][k] + b.flow[o];
    }
    const fall = gravity(state) * (active(state, 'balloon') ? .3 : kind.gravity) * h;
    const want = UNIT_VOLUME * b.r ** 3, thick = Math.min(.5, kind.thick * h), drag = 1 - kind.drag * h;
    const grip = active(state, 'butter') ? .1 : kind.grip;
    const felt = cars.map(() => 0);
    const shove = (x, y, z) => { for (let o = 0; o < N * 3; o += 3) { V[o] += x; V[o + 1] += y; V[o + 2] += z; } };
    // Walls squeeze it back out, so nobody can smear it into a film along the hedge and park there.
    const squeeze = gap => 90 * Math.max(0, 1 - gap / (b.r * .95)) ** 2 * dt;
    const mouth = Math.abs(b.z) < ARENA.goalW, sx = Math.sign(b.x), sz = Math.sign(b.z);
    shove(mouth ? 0 : -sx * squeeze(ARENA.x - Math.abs(b.x)), 0, -sz * squeeze((Math.abs(b.x) > ARENA.x ? ARENA.goalW : ARENA.z) - Math.abs(b.z)));
    // Jammed between rides for too long: it burps itself loose towards the middle.
    b.jam = state.phase === 'play' && Math.hypot(b.vx, b.vz) < 1.5 && cars.some(c => c.gooed) ? (b.jam || 0) + dt : Math.max(0, (b.jam || 0) - dt * 2);
    if (b.jam > 2.5) {
      b.jam = 0;
      const far = Math.hypot(b.x, b.z) || 1, turn = (Math.random() - .5) * 1.6, dir = far > 4 ? Math.atan2(-b.z, -b.x) + turn : Math.random() * Math.PI * 2;
      shove(Math.cos(dir) * 13, 15, Math.sin(dir) * 13);
      state.events.push({type: 'burp'});
    }
    // The inside is thick too. The skin alone would let a car slide out of the far side, so the deeper one
    // sinks the more the whole blob is dragged along, near side first, and the more the car bogs down.
    cars.forEach((car, n) => {
      let nx = b.x - car.x, ny = b.y - car.y - r * .8, nz = b.z - car.z;
      const d = Math.hypot(nx, ny, nz), reach = b.r * 1.25 + r, deep = 1 - d / reach;
      if (deep <= 0) return;
      const flat = Math.hypot(nx, nz);
      if (flat > .3) { nx /= flat; nz /= flat; } else { nx = Math.cos(car.dir); nz = Math.sin(car.dir); }
      const bog = Math.min(.5, kind.bog * deep * deep * dt), part = 60 * deep * deep * dt;
      const ax = (car.vx - b.vx) * bog + nx * part, az = (car.vz - b.vz) * bog + nz * part;
      for (let o = 0; o < N * 3; o += 3) {
        const near = 1 - clamp(((P[o] - b.x) * nx + (P[o + 2] - b.z) * nz) / b.r, -1, 1) * .7;
        V[o] += ax * near; V[o + 2] += az * near;
      }
      car.vx -= ax * kind.mass; car.vz -= az * kind.mass;
      felt[n] += Math.hypot(ax, az);
    });
    for (let lap = 0; lap < LAPS; lap++) {
      // Thickness: neighbours drag each other along, which calms ripples without slowing the whole blob.
      for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (const j of LINKS[i]) sum += V[j * 3 + k];
        G[i * 3 + k] = sum / LINKS[i].length * thick * drag;
      }
      // The sheet: it pulls itself round, weakly. That little is all that keeps it a blob and not a puddle.
      for (const [i, j, unit] of EDGES) {
        const a = i * 3, c = j * 3, x = P[c] - P[a], y = P[c + 1] - P[a + 1], z = P[c + 2] - P[a + 2], long = Math.hypot(x, y, z) || 1e-6;
        const pull = (1 - unit * b.r * .75 / long) * kind.hold * h;
        G[a] += x * pull; G[a + 1] += y * pull; G[a + 2] += z * pull; G[c] -= x * pull; G[c + 1] -= y * pull; G[c + 2] -= z * pull;
      }
      HIT.fill(-1);
      for (let o = 0; o < N * 3; o++) { V[o] = V[o] * (1 - thick) * drag + G[o]; if (o % 3 === 1) V[o] -= fall; Q[o] = P[o]; P[o] += V[o] * h; }
      for (let pass = 0; pass < 2; pass++) {
        // Never torn: no link stretches past two and a half times its length.
        for (const [i, j, unit] of EDGES) {
          const a = i * 3, c = j * 3, x = P[c] - P[a], y = P[c + 1] - P[a + 1], z = P[c + 2] - P[a + 2], long = Math.hypot(x, y, z), most = unit * b.r * 2.5;
          if (long <= most) continue;
          const pull = (long - most) / long * .25;
          P[a] += x * pull; P[a + 1] += y * pull; P[a + 2] += z * pull; P[c] -= x * pull; P[c + 1] -= y * pull; P[c + 2] -= z * pull;
        }
        // Goo cannot be crushed: squash it here and it bulges out there.
        G.fill(0);
        let volume = 0;
        for (const [i, j, k] of FACES) {
          const a = i * 3, c = j * 3, e = k * 3;
          const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], wx = P[e] - P[a], wy = P[e + 1] - P[a + 1], wz = P[e + 2] - P[a + 2];
          const nx = (uy * wz - uz * wy) / 6, ny = (uz * wx - ux * wz) / 6, nz = (ux * wy - uy * wx) / 6;
          volume += P[a] * nx + P[a + 1] * ny + P[a + 2] * nz;
          for (const o of [a, c, e]) { G[o] += nx; G[o + 1] += ny; G[o + 2] += nz; }
        }
        let size = 0;
        for (let o = 0; o < N * 3; o++) size += G[o] * G[o];
        const swell = clamp((want - volume) / (size || 1), -.8, .8);
        for (let o = 0; o < N * 3; o++) P[o] += clamp(G[o] * swell, -.25, .25);
        cars.forEach((car, n) => {
          // Where the car had got to at this moment. A flip punches: the car is briefly wider.
          const back = dt - h * (lap + 1), wide = r * (car.flip ? 1.45 : 1.15);
          const cx = car.x - car.vx * back, cy = car.y + r * .8, cz = car.z - car.vz * back;
          let ix = 0, iy = 0, iz = 0;
          for (let o = 0; o < N * 3; o += 3) {
            const x = P[o] - cx, y = P[o + 1] - cy, z = P[o + 2] - cz, d = Math.hypot(x, y, z);
            if (d >= wide || d < 1e-6) continue;
            const out = Math.min(.06, wide - d) / d;
            HIT[o / 3] = n;
            P[o] += x * out; P[o + 1] += y * out; P[o + 2] += z * out;
            ix += x * out; iy += y * out; iz += z * out;
            // It smears along with whoever is ploughing through it.
            const smear = kind.cling / 2;
            const sx = (car.vx * h - (P[o] - Q[o])) * smear, sz = (car.vz * h - (P[o + 2] - Q[o + 2])) * smear;
            P[o] += sx; P[o + 2] += sz; ix += sx; iz += sz;
          }
          // Whatever the goo gained, the car loses: this is what makes it feel heavy.
          const share = kind.mass / N / h, dv = Math.hypot(ix, iy, iz) * share;
          if (!dv) return;
          felt[n] += dv;
          const soft = Math.min(1, .7 / dv);
          car.vx -= ix * share * soft; car.vz -= iz * share * soft;
          if (iy < 0) { car.vy -= iy * share * soft * 1.2; if (!car.ground) car.jumps = Math.min(car.jumps, 1); }
        });
        // Floor, walls, ceiling and goal pockets, point by point.
        for (let o = 0; o < N * 3; o += 3) {
          const floor = P[o + 1] < 5 ? heightAt(state.map, P[o], P[o + 2]) : 0;
          if (P[o + 1] < floor) {
            P[o + 1] = floor;
            const rub = Math.min(1, grip * h);
            P[o] -= (P[o] - Q[o]) * rub; P[o + 2] -= (P[o + 2] - Q[o + 2]) * rub;
          } else if (P[o + 1] > ARENA.h) P[o + 1] = ARENA.h;
          fence(b, P, o);
        }
      }
      for (let o = 0; o < N * 3; o += 3) {
        for (let k = 0; k < 3; k++) V[o + k] = (P[o + k] - Q[o + k]) / h;
        // Goo leaves a bumper no faster than the bumper: a shove, never a kick. Only a flip punches.
        const car = cars[HIT[o / 3]];
        if (car) {
          let nx = P[o] - car.x, ny = P[o + 1] - car.y - r * .8, nz = P[o + 2] - car.z;
          const d = Math.hypot(nx, ny, nz) || 1; nx /= d; ny /= d; nz /= d;
          const over = V[o] * nx + V[o + 1] * ny + V[o + 2] * nz - Math.max(0, car.vx * nx + car.vy * ny + car.vz * nz) - (car.flip ? 9 : 0);
          if (over > 0) { V[o] -= nx * over; V[o + 1] -= ny * over; V[o + 2] -= nz * over; }
        }
        const fast = Math.hypot(V[o], V[o + 1], V[o + 2]);
        if (fast > 48) for (let k = 0; k < 3; k++) V[o + k] *= 48 / fast;
      }
    }
    const was = b.vy, at = [0, 0, 0], go = [0, 0, 0];
    for (let o = 0; o < N * 3; o++) { at[o % 3] += P[o] / N; go[o % 3] += V[o] / N; }
    [b.x, b.y, b.z] = at; [b.vx, b.vy, b.vz] = go;
    let squish = 0;
    for (let i = 0; i < N; i++) {
      const o = i * 3;
      for (let k = 0; k < 3; k++) { b.skin[o + k] = P[o + k] - at[k] - DIRS[i][k] * b.r; b.flow[o + k] = V[o + k] - go[k]; }
      squish += Math.abs(Math.hypot(P[o] - at[0], P[o + 1] - at[1], P[o + 2] - at[2]) - b.r) / N;
    }
    b.squish = squish;
    b.quiet = Math.max(0, (b.quiet || 0) - dt);
    if (b.vy - was > .8 && was < -5 && !b.quiet) { b.quiet = .4; state.events.push({type: 'bounce', power: -was}); }
    cars.forEach((car, n) => {
      const own = car.team ? 1 : -1;
      car.gooed = Math.max(0, (car.gooed || 0) - dt);
      if (!felt[n]) return;
      state.lastTouch = car.id;
      const power = Math.hypot(car.vx - b.vx, car.vz - b.vz);
      if (!car.gooed) {
        car.stats.touches++; car.saving = b.vx * own > 6 && b.x * own > ARENA.x * .4;
        squash(car, power * .6); car.stretchV -= power * .12;
        if (power > 3) state.events.push({type: 'touch', id: car.id, power});
      }
      car.gooed = .35;
      if (car.saving && b.vx * own <= 1) { car.saving = false; car.stats.saves++; state.events.push({type: 'save', id: car.id}); }
    });
  }
  // Keep one point (world position at p[o]) inside the walls and goal pockets.
  function fence(b, p, o) {
    const x = p[o], y = p[o + 1], z = p[o + 2], ax = Math.abs(x), az = Math.abs(z);
    if (ax > ARENA.x) {
      if (az < ARENA.goalW && y < ARENA.goalH) { p[o] = clamp(x, -ARENA.x - ARENA.goalD, ARENA.x + ARENA.goalD); return; }
      // Beside or above the mouth: back out on to the pitch, or back into the pocket, whichever is nearer.
      const out = ax - ARENA.x, side = Math.max(0, az - ARENA.goalW), up = Math.max(0, y - ARENA.goalH);
      if (Math.hypot(side, up) < out && Math.abs(b.x) > ARENA.x - 3) {
        p[o] = clamp(x, -ARENA.x - ARENA.goalD, ARENA.x + ARENA.goalD); p[o + 1] = Math.min(y, ARENA.goalH); p[o + 2] = clamp(z, -ARENA.goalW, ARENA.goalW);
        return;
      }
      p[o] = Math.sign(x) * ARENA.x;
    }
    p[o + 2] = clamp(z, -ARENA.z, ARENA.z);
    const dx = Math.abs(p[o]) - (ARENA.x - ARENA.corner), dz = Math.abs(p[o + 2]) - (ARENA.z - ARENA.corner), far = Math.hypot(dx, dz);
    if (dx > 0 && dz > 0 && far > ARENA.corner) {
      p[o] = Math.sign(p[o]) * (ARENA.x - ARENA.corner + dx / far * ARENA.corner);
      p[o + 2] = Math.sign(p[o + 2]) * (ARENA.z - ARENA.corner + dz / far * ARENA.corner);
    }
  }

  const PADS = [];
  for (const x of [-36, 36]) for (const z of [-21, 21]) PADS.push({x, z, big: true, wait: 0});
  for (const [x, z] of [[0, -22], [0, 22], [-20, -10], [-20, 10], [20, -10], [20, 10], [-27, 0], [27, 0], [-9, 0], [9, 0]]) PADS.push({x, z, big: false, wait: 0});

  function newStats() { return {goals: 0, saves: 0, touches: 0, honks: 0, bonks: 0, folds: 0, air: 0, boost: 0, backwards: 0}; }

  // humans: [{id, name, team, ride}]. Bots fill each side up to `size`.
  function create(humans = [], options = {}) {
    const opt = {size: 2, minutes: 3, bots: 1, gravity: 'normal', ball: 'jelly', map: 'picnic', chaos: 'off', ...options};
    const maps = Object.keys(MAPS);
    const map = MAPS[opt.map] ? opt.map : maps[Math.random() * maps.length | 0];
    const cars = humans.slice(0, 8).map(h => ({...h, bot: false}));
    let spare = 0;
    for (const team of [0, 1]) {
      while (cars.filter(c => c.team === team).length < opt.size) {
        cars.push({id: 'bot' + spare, name: BOTS[spare % BOTS.length], team, ride: RIDES[(spare + 2) % RIDES.length], bot: true});
        spare++;
      }
    }
    const state = {
      options: opt, map, mod: null, nextMod: 8, scale: 1, cars, score: [0, 0], clock: opt.minutes * 60, overtime: false, phase: 'kickoff', wait: 3.5,
      events: [], time: 0, carry: 0, lastTouch: null,
      pads: PADS.map(p => ({...p})),
      ball: {kind: BALLS[opt.ball] ?? BALLS.jelly, r: (BALLS[opt.ball] ?? BALLS.jelly).r, skin: new Float64Array(N * 3), flow: new Float64Array(N * 3), squish: 0},
    };
    for (const car of cars) Object.assign(car, {stats: newStats(), input: {}, held: {}});
    kickoff(state);
    return state;
  }

  function kickoff(state) {
    const b = state.ball;
    // A nudge so no two kickoffs play out the same.
    Object.assign(b, {x: 0, y: b.r + heightAt(state.map, 0, 0) + 3, z: 0, vx: 0, vy: 0, vz: (Math.random() - .5) * 4, spin: 0, sx: 0, sy: 0, sz: 0, ux: 0, uy: 0, uz: 0, stuck: null, hop: 2.5, jam: 0, free: 0, freeId: null, squish: 0});
    b.skin.fill(0); b.flow.fill(0);
    const spots = [[18, 0], [24, -12], [24, 12], [34, 0]];
    const seen = [0, 0];
    for (const car of state.cars) {
      const [x, z] = spots[seen[car.team]++ % spots.length];
      const side = car.team ? 1 : -1;
      // A step to one side or the other, so kickoffs do not replay.
      const off = z * -side + (Math.random() - .5) * 3;
      Object.assign(car, {x: x * side, y: heightAt(state.map, x * side, off), z: off, strain: 0, folded: 0, fold: 0, foldV: 0, lean: 0, leanV: 0, stretch: 0, stretchV: 0, vx: 0, vy: 0, vz: 0, dir: car.team ? Math.PI : 0,
        boost: 34, jumps: 0, flip: 0, spun: 0, ground: true, squish: 0, squishV: 0, honk: 0, boosting: false});
    }
    for (const pad of state.pads) pad.wait = 0;
    state.lastTouch = null;
    state.phase = 'kickoff';
    state.wait = 3.5;
  }

  // A stick is read from the camera: up is away from it. heading is the camera's direction in the x/z plane.
  function fromCamera(x, y, heading = -Math.PI / 2) {
    const c = Math.cos(heading), s = Math.sin(heading);
    return {x: -s * x - c * y, z: c * x - s * y};
  }

  // input: {steer, throttle} (bots) or {x, z} (shared camera: the direction to drive), plus jump, boost, drift, honk.
  function setInput(state, id, input) {
    const car = state.cars.find(c => c.id === id);
    if (car) car.input = input;
  }

  function squash(thing, hit) { thing.squishV += Math.min(hit, 45) * .32; }
  // Loose, under-damped springs: k is stiffness, c is damping. Low numbers flop for longer.
  function springTo(o, key, target, k, c, limit, dt) {
    const v = key + 'V';
    o[v] += ((target - o[key]) * k - o[v] * c) * dt;
    o[key] = clamp(o[key] + o[v] * dt, -limit, limit);
  }

  // Walls, rounded corners, floor, ceiling and goal pockets. Returns the hardest impact speed.
  function bounds(o, r, bounce) {
    let hit = 0;
    const reflect = (nx, ny, nz) => {
      const v = o.vx * nx + o.vy * ny + o.vz * nz;
      if (v < 0) {
        o.vx -= (1 + bounce) * v * nx; o.vy -= (1 + bounce) * v * ny; o.vz -= (1 + bounce) * v * nz;
        if (-v > hit) { hit = -v; o.hitN = [-nx, -ny, -nz]; }
      }
    };
    if (o.y < r && o.ySurface !== false) { o.y = r; reflect(0, 1, 0); }
    if (o.y > ARENA.h - r) { o.y = ARENA.h - r; reflect(0, -1, 0); }
    const sx = Math.sign(o.x) || 1;
    const mouth = Math.abs(o.z) < ARENA.goalW - r * .6 && o.y < ARENA.goalH - r * .4;
    if (Math.abs(o.x) > ARENA.x - r && (mouth || Math.abs(o.x) > ARENA.x + .01)) {
      // Inside the goal pocket.
      if (Math.abs(o.x) > ARENA.x + ARENA.goalD - r) { o.x = sx * (ARENA.x + ARENA.goalD - r); reflect(-sx, 0, 0); }
      const lz = Math.max(0, ARENA.goalW - r), sz = Math.sign(o.z) || 1;
      if (Math.abs(o.z) > lz) { o.z = sz * lz; reflect(0, 0, -sz); }
      const top = Math.max(r, ARENA.goalH - r);
      if (o.y > top) { o.y = top; reflect(0, -1, 0); }
      return hit;
    }
    if (Math.abs(o.z) > ARENA.z - r) { const s = Math.sign(o.z); o.z = s * (ARENA.z - r); reflect(0, 0, -s); }
    if (Math.abs(o.x) > ARENA.x - r) { o.x = sx * (ARENA.x - r); reflect(-sx, 0, 0); }
    const cx = ARENA.x - ARENA.corner, cz = ARENA.z - ARENA.corner;
    const dx = Math.abs(o.x) - cx, dz = Math.abs(o.z) - cz;
    if (dx > 0 && dz > 0) {
      const d = Math.hypot(dx, dz), limit = ARENA.corner - r;
      if (d > limit) {
        const nx = dx / d * sx, nz = dz / d * Math.sign(o.z);
        o.x = sx * cx + nx * limit; o.z = Math.sign(o.z) * cz + nz * limit;
        reflect(-nx, 0, -nz);
      }
    }
    return hit;
  }

  const active = (state, key) => state.mod?.key === key;
  const gravity = state => active(state, 'moon') ? 8 : state.options.gravity === 'moon' ? 11 : 28;
  const carR = state => CAR_R * state.scale;

  function crumple(state, car, seconds) {
    if (car.folded) return;
    car.folded = seconds; car.strain = 0; car.stats.folds++;
    car.foldV += 14; car.vy = Math.max(car.vy, 8); car.ground = false;
    state.events.push({type: 'fold', id: car.id});
  }

  function drive(state, car, dt) {
    const input = car.input, was = car.held;
    let steer = clamp(input.steer || 0, -1, 1), throttle = clamp(input.throttle || 0, -1, 1);
    if (input.x !== undefined) {
      // Point-to-drive: turn towards the stick; a stick pointing behind a slow car reverses.
      const m = Math.min(1, Math.hypot(input.x, input.z));
      steer = 0; throttle = 0;
      if (m > .2) {
        let turn = wrap(Math.atan2(input.z, input.x) - car.dir);
        const forward = car.vx * Math.cos(car.dir) + car.vz * Math.sin(car.dir);
        const reverse = Math.abs(turn) > 2.5 && forward < 8 && !input.boost;
        if (reverse) turn = wrap(turn + Math.PI);
        steer = clamp(turn * 3.2, -1, 1) * (reverse ? -1 : 1);
        throttle = (reverse ? -1 : 1) * m;
      }
    }
    const fx = Math.cos(car.dir), fz = Math.sin(car.dir);
    let forward = car.vx * fx + car.vz * fz, side = -car.vx * fz + car.vz * fx;
    if (active(state, 'beans')) car.boost = 100;
    const laden = state.ball.stuck?.id === car.id;
    car.boosting = Boolean(input.boost) && car.boost > 0 && !car.folded && !laden;
    if (car.boosting) { car.boost = Math.max(0, car.boost - 30 * dt); car.stats.boost += dt; }
    // Boost too hard (worse while turning) and the ride folds in half.
    car.strain = car.boosting ? car.strain + dt * (.42 + .45 * Math.abs(steer)) : Math.max(0, car.strain - dt * .7);
    if (car.strain >= 1) crumple(state, car, 2.2);
    if (car.folded) {
      car.folded = Math.max(0, car.folded - dt);
      steer = clamp(steer + Math.sin(state.time * 9) * .9, -1, 1);
      throttle *= .4;
      if (!car.folded) { car.foldV -= 9; car.vy = Math.max(car.vy, 6); car.ground = false; state.events.push({type: 'unfold', id: car.id}); }
    }
    if (active(state, 'backwards')) steer = -steer;

    car.spun = Math.max(0, car.spun - dt);
    if (car.spun) { car.dir = wrap(car.dir + 13 * car.spun * dt); steer = 0; throttle = 0; }

    if (car.ground) {
      const grip = active(state, 'butter') ? .35 : input.drift ? 1.1 : 11;
      const turnRate = (input.drift ? 3.9 : 3.4) * clamp(Math.abs(forward) / 6 + .4, 0, 1);
      const before = forward;
      car.dir = wrap(car.dir + steer * turnRate * dt * (forward < -.5 ? -1 : 1));
      const top = car.folded ? 8 : car.boosting ? 30 : laden ? 13 : 18;
      if (car.boosting) forward = Math.min(top, forward + 28 * dt);
      else if (throttle > 0 && forward < top * throttle) forward = Math.min(top * throttle, forward + 34 * dt);
      else if (throttle < 0 && forward > 12 * throttle) forward = Math.max(12 * throttle, forward - (forward > 0 ? 55 : 24) * dt);
      else forward -= forward * (car.folded || laden && Math.abs(forward) > top ? 2 : throttle && Math.abs(forward) > top ? .6 : throttle ? .2 : active(state, 'butter') ? .2 : 1.2) * dt;
      side -= side * Math.min(1, grip * dt);
      // Speeding up and braking slosh the ride front to back.
      car.stretchV += (forward - before) * .45;
      car.vx = fx * forward - fz * side;
      car.vz = fz * forward + fx * side;
      if (forward < -5) car.stats.backwards += dt;
    } else {
      car.stats.air += dt;
      car.dir = wrap(car.dir + steer * 3 * dt);
      // Boost pushes along, never up: everyone stays a car, not a rocket.
      if (car.boosting) { car.vx += fx * 16 * dt; car.vz += fz * 16 * dt; }
      // A wobbling ride weaves through the air.
      car.vx -= fz * car.lean * 7 * dt; car.vz += fx * car.lean * 7 * dt;
    }

    if (input.jump && !was.jump && !car.spun) {
      if (car.ground) { car.vy += 11.5; car.ground = false; car.jumps = 1; squash(car, 14); state.events.push({type: 'jump', id: car.id}); }
      else if (car.jumps === 1) {
        car.jumps = 2; car.flip = .5; car.vy = Math.max(car.vy, 7);
        const kick = throttle < 0 ? -9 : 9;
        car.vx += Math.cos(car.dir) * kick; car.vz += Math.sin(car.dir) * kick;
        state.events.push({type: 'flip', id: car.id});
      }
    }
    car.honk = Math.max(0, car.honk - dt);
    if (input.honk && !was.honk && car.honk === 0) { car.honk = .45; car.stats.honks++; state.events.push({type: 'honk', id: car.id}); }
    car.held = {jump: Boolean(input.jump), honk: Boolean(input.honk)};

    car.flip = Math.max(0, car.flip - dt);
    car.vy -= gravity(state) * dt;
    const speed = Math.hypot(car.vx, car.vz);
    if (speed > 34) { car.vx *= 34 / speed; car.vz *= 34 / speed; }
    const wasGround = car.ground, under = heightAt(state.map, car.x, car.z);
    car.x += car.vx * dt; car.y += car.vy * dt; car.z += car.vz * dt;
    const floor = heightAt(state.map, car.x, car.z);
    // How fast the ground is rising under the wheels.
    const rise = (floor - under) / dt;
    if (car.y <= floor) {
      const impact = rise - car.vy;
      if (impact > 4) { squash(car, impact * 1.8); car.leanV += (Math.random() - .5) * impact * .35; state.events.push({type: 'land', id: car.id}); }
      car.y = floor;
      // Jelly boings back off a hard landing.
      car.vy = active(state, 'bouncy') && impact > 5 ? impact * .75 : Math.max(0, rise, impact > 9 ? impact * .3 : 0);
      car.jumps = 0; car.flip = 0;
      // Hitting a bump flat out trips the ride over its own nose.
      if (wasGround && rise > 8.5 && speed > 23 && !car.spun) { car.spun = .55; car.vy += 5; state.events.push({type: 'trip', id: car.id}); }
    }
    car.ground = car.y - floor < .4 && car.vy <= Math.max(0, rise) + 2;
    if (wasGround && !car.ground) car.stretchV += 4; // stretch off the lip of a ramp
    if (car.ground) {
      // Slopes roll you, and every change in them shakes the jelly.
      car.vx -= (heightAt(state.map, car.x + .5, car.z) - heightAt(state.map, car.x - .5, car.z)) * gravity(state) * .45 * dt;
      car.vz -= (heightAt(state.map, car.x, car.z + .5) - heightAt(state.map, car.x, car.z - .5)) * gravity(state) * .45 * dt;
      car.stretchV += Math.abs(rise) * dt * (Math.sin(car.x * 2.3 + car.z) * 9);
      car.leanV += rise * dt * Math.sin(car.z * 1.9) * 7;
      car.squishV += Math.abs(rise) * dt * Math.sin(car.x * 1.7) * 6;
    }
    // bounds() works on sphere centres; lift the car's centre to match.
    const r = carR(state);
    car.y += r; car.ySurface = false;
    const hit = bounds(car, r, .45);
    car.y -= r;
    if (hit > 8) { squash(car, hit); car.stretchV -= hit * .2; }
    if (hit > 22) crumple(state, car, 1.6);

    const loose = active(state, 'noodle') ? .3 : 1;
    const turning = car.ground ? clamp(-steer * forward * .016, -.45, .45) : 0;
    springTo(car, 'squish', 0, 70 * loose, 1.8 * loose, .75, dt);
    springTo(car, 'lean', turning, 30 * loose, 1.3 * loose, 1.15, dt);
    springTo(car, 'stretch', car.boosting ? .22 + car.strain * .4 : 0, 40 * loose, 1.4 * loose, .85, dt);
    springTo(car, 'fold', car.folded ? 1.35 : car.strain * car.strain * .5, 70 * loose, 3.4 * loose, 1.8, dt);
    if (active(state, 'noodle')) { car.leanV += Math.sin(state.time * 11 + car.x) * 9 * dt; car.foldV += Math.sin(state.time * 7 + car.z) * 8 * dt; }
  }

  function bump(state) {
    const cars = state.cars;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const d = Math.hypot(dx, dy, dz);
        const reach = carR(state) * 2;
        if (d >= reach || d < 1e-6) continue;
        // Soft: rides sink into each other and ooze apart over a few steps.
        const nx = dx / d, ny = dy / d, nz = dz / d, push = (reach - d) / 2 * (d < reach * .55 ? 1 : .12);
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
        const aIn = a.vx * nx + a.vy * ny + a.vz * nz, bIn = -(b.vx * nx + b.vy * ny + b.vz * nz);
        const closing = aIn + bIn;
        if (closing <= 0) continue;
        const k = closing * .8;
        a.vx -= nx * k; a.vz -= nz * k; b.vx += nx * k; b.vz += nz * k;
        squash(a, closing); squash(b, closing);
        a.leanV += (nz * Math.cos(a.dir) - nx * Math.sin(a.dir)) * closing * -.25;
        b.leanV += (nz * Math.cos(b.dir) - nx * Math.sin(b.dir)) * closing * .25;
        a.stretchV -= closing * .12; b.stretchV -= closing * .12;
        if (closing > 19 && a.team !== b.team) {
          const [hitter, victim] = aIn > bIn ? [a, b] : [b, a];
          if (!victim.spun) {
            victim.spun = .9; victim.vy = 11; victim.ground = false; victim.y += .05; hitter.stats.bonks++;
            state.events.push({type: 'bonk', id: victim.id, by: hitter.id, x: victim.x, y: victim.y, z: victim.z});
          }
        }
      }
    }
  }

  function touch(state, car) {
    const b = state.ball, kind = b.kind;
    if (kind.goo) return; // ooze() handles goo
    if ((b.free > 0 && b.freeId === car.id) || b.stuck?.id === car.id) return;
    wrapRound(state, car);
    const r = carR(state);
    const dx = b.x - car.x, dy = b.y - (car.y + r * .6), dz = b.z - car.z;
    const d = Math.hypot(dx, dy, dz);
    if (d >= b.r * 1.4 + r || d < 1e-6) return;
    const nx = dx / d, ny = dy / d, nz = dz / d;
    const reach = b.r + dentAt(b, -nx, -ny, -nz) + r;
    if (d >= reach) return;
    // Soft: the car sinks in, the skin dents, and they part over a few steps.
    const out = (reach - d) * (d < reach * .6 ? 1 : .15);
    b.x += nx * out; b.y += ny * out; b.z += nz * out;
    press(b, -nx, -ny, -nz, (reach - d) * 2);
    const closing = (car.vx - b.vx) * nx + (car.vy - b.vy) * ny + (car.vz - b.vz) * nz;
    if (closing <= 0) return;
    // A save: the ball was heading fast into this car's own goal and no longer is.
    const own = car.team ? 1 : -1;
    const danger = b.vx * own > 10 && b.x * own > ARENA.x * .5;
    const power = closing * (car.flip ? 1.25 : 1) * kind.hit;
    const before = [b.vx, b.vy, b.vz];
    const shot = [b.vx + nx * power, b.vy + ny * power + closing * .22, b.vz + nz * power];
    const glance = nx * car.vz - nz * car.vx;
    // Soap squirts out sideways from under you.
    if (kind.squirt) { shot[0] -= nz * glance * kind.squirt; shot[2] += nx * glance * kind.squirt; }
    // A glancing hit spins the ball, and spin curves its flight.
    b.spin = clamp(b.spin + glance * .12, -6, 6);
    car.vx -= nx * closing * kind.kick; car.vz -= nz * closing * kind.kick;
    squash(car, closing * .6);
    car.stretchV -= closing * .12; car.foldV -= closing * .06;
    car.stats.touches++;
    state.lastTouch = car.id;
    // Gum: whoever touches it gets it, stuck to their front.
    if (kind.sticky) {
      if (b.stuck && closing < 5) return;
      b.stuck = {id: car.id, t: 0};
      press(b, -nx, -ny, -nz, closing * .8 + 6);
      state.events.push({type: 'stick', id: car.id});
      return;
    }
    [b.vx, b.vy, b.vz] = shot;
    slosh(b, shot[0] - before[0], shot[1] - before[1], shot[2] - before[2]);
    press(b, -nx, -ny, -nz, closing * .75);
    if (danger && b.vx * own <= 2) { car.stats.saves++; state.events.push({type: 'save', id: car.id}); }
    if (closing > 3) state.events.push({type: 'touch', id: car.id, power: closing});
  }

  // Carried gum swings about on the carrier's nose until they jump, someone rams it loose, or it peels off.
  function carry(state, dt) {
    const b = state.ball, car = state.cars.find(c => c.id === b.stuck.id), r = carR(state);
    b.stuck.t += dt;
    const fling = !car || !car.ground && car.jumps > 0 && car.vy > 2 || b.stuck.t > 3.5;
    if (car) {
      const fx = Math.cos(car.dir), fz = Math.sin(car.dir);
      if (fling) {
        b.vx = car.vx * 1.2 + fx * 16; b.vy = 9; b.vz = car.vz * 1.2 + fz * 16;
        press(b, -fx, 0, -fz, 16);
        state.lastTouch = car.id;
        state.events.push({type: 'fling', id: car.id});
      } else {
        const k = Math.min(1, dt * 14), reach = (b.r + r) * .75;
        const vx = b.vx, vz = b.vz;
        b.vx = car.vx + (car.x + fx * reach - b.x) * 8; b.vz = car.vz + (car.z + fz * reach - b.z) * 8; b.vy = 0;
        b.x += (car.x + fx * reach - b.x) * k; b.z += (car.z + fz * reach - b.z) * k;
        b.y += (Math.max(car.y + r * .6, heightAt(state.map, b.x, b.z) + b.r * b.kind.sag) - b.y) * k;
        // It trails behind every swerve.
        for (let i = 0; i < N; i++) { b.flow[i * 3] -= (b.vx - vx) * .5 * Math.max(0, -DIRS[i][0] * fx - DIRS[i][2] * fz); b.flow[i * 3 + 2] -= (b.vz - vz) * .5 * Math.max(0, -DIRS[i][0] * fx - DIRS[i][2] * fz); }
        bounds(b, b.r * b.kind.sag, 0);
      }
    }
    if (fling) { b.free = .4; b.freeId = b.stuck.id; b.stuck = null; }
  }

  function moveBall(state, dt) {
    const b = state.ball, kind = b.kind;
    if (kind.goo) { ooze(state, dt); return; }
    b.free = Math.max(0, b.free - dt);
    if (b.stuck) { carry(state, dt); jiggle(state, dt); return; }
    const low = b.r * kind.sag;
    // A jumping bean will not sit still.
    if (kind.hops && state.phase === 'play' && (b.hop -= dt) <= 0 && b.y < heightAt(state.map, b.x, b.z) + b.r + .5) {
      b.hop = 1.2 + Math.random() * 1.8;
      b.vy = 12 + Math.random() * 9; b.vx += (Math.random() - .5) * 28; b.vz += (Math.random() - .5) * 28;
      press(b, 0, -1, 0, 14);
      state.events.push({type: 'hop'});
    }
    b.vy -= gravity(state) * (active(state, 'balloon') ? .3 : kind.gravity) * dt;
    // A badly bent ball catches more air.
    const drag = 1 - (kind.drag + Math.min(.45, b.squish * .5)) * dt;
    b.vx *= drag; b.vy *= drag; b.vz *= drag;
    if (b.y > b.r + .5) {
      const curve = b.spin * .09 * dt, vx = b.vx;
      b.vx -= b.vz * curve; b.vz += vx * curve;
    }
    swill(b, dt);
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    if (speed > 48) { b.vx *= 48 / speed; b.vy *= 48 / speed; b.vz *= 48 / speed; }
    const under = heightAt(state.map, b.x, b.z);
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const bounce = active(state, 'bouncy') ? .98 : kind.bounce;
    const floor = heightAt(state.map, b.x, b.z);
    const vx = b.vx, vy = b.vy, vz = b.vz;
    // Rolling over a ramp sloshes the underside.
    if (floor !== under && b.y - low < floor + .5) press(b, 0, -1, 0, Math.abs(floor - under) * 9);
    if (floor > 0 && b.y - low < floor) {
      // Bounce off the slope, not just straight up.
      const gx = heightAt(state.map, b.x + .5, b.z) - heightAt(state.map, b.x - .5, b.z), gz = heightAt(state.map, b.x, b.z + .5) - heightAt(state.map, b.x, b.z - .5);
      const len = Math.hypot(gx, 1, gz), nx = -gx / len, ny = 1 / len, nz = -gz / len;
      const v = b.vx * nx + b.vy * ny + b.vz * nz;
      b.y = floor + low;
      if (v < 0) {
        const e = v < -2 ? bounce : 0;
        b.vx -= (1 + e) * v * nx; b.vy -= (1 + e) * v * ny; b.vz -= (1 + e) * v * nz;
        if (-v > 2.5) { press(b, -nx, -ny, -nz, -v * .7); state.events.push({type: 'bounce', power: -v}); }
      }
    }
    const hit = bounds(b, low, bounce);
    if (hit > 4) { press(b, ...b.hitN, hit * .7); state.events.push({type: 'bounce', power: hit}); }
    if (Math.hypot(b.vx - vx, b.vy - vy, b.vz - vz) > 3) slosh(b, b.vx - vx, b.vy - vy, b.vz - vz);
    if (b.y <= low + .02 && Math.abs(b.vy) < 1.5) { b.vy = 0; b.vx *= 1 - kind.friction * dt; b.vz *= 1 - kind.friction * dt; }
    b.spin *= 1 - .5 * dt;
    jiggle(state, dt);
  }

  function goal(state) {
    const b = state.ball, team = b.x > 0 ? 0 : 1;
    state.score[team]++;
    const car = state.cars.find(c => c.id === state.lastTouch);
    const own = car && car.team !== team;
    if (car && !own) car.stats.goals++;
    state.events.push({type: 'goal', team, id: car?.id, own: Boolean(own), x: b.x, y: b.y, z: b.z});
    for (const c of state.cars) {
      const dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz) || 1;
      const force = Math.max(0, 36 - d);
      if (force) { c.vx += dx / d * force; c.vz += dz / d * force; c.vy += force * .5; c.spun = .9; c.ground = false; c.y += .05; }
    }
    state.phase = 'goal';
    state.wait = 3.2;
  }

  function botInput(state, car) {
    const b = state.ball, side = car.team ? -1 : 1; // side: direction of the goal we attack
    const mates = state.cars.filter(c => c.team === car.team);
    const chase = c => Math.hypot(b.x - c.x, b.z - c.z) + ((b.x - c.x) * side < 0 ? 18 : 0);
    const first = mates.every(c => c === car || chase(c) >= chase(car));
    const skill = state.options.bots; // 0 sleepy, 1 keen, 2 ferocious
    const ahead = [0, .25, .45][skill];
    let tx = b.x + b.vx * ahead, tz = b.z + b.vz * ahead;
    if (first) {
      // Line up behind the ball, on the far side from the goal we attack.
      const gx = side * ARENA.x - tx, gz = -tz, gl = Math.hypot(gx, gz) || 1;
      const back = Math.min(8, Math.hypot(tx - car.x, tz - car.z) * .35);
      tx -= gx / gl * back; tz -= gz / gl * back;
    } else {
      const slot = mates.indexOf(car);
      tx = clamp(tx - side * 20, -ARENA.x + 6, ARENA.x - 6);
      tz = clamp(tz * .4 + (slot % 2 ? 9 : -9), -ARENA.z + 4, ARENA.z - 4);
    }
    const carrying = b.stuck?.id === car.id;
    if (carrying) { tx = side * (ARENA.x + 3); tz = 0; }
    const dx = tx - car.x, dz = tz - car.z, d = Math.hypot(dx, dz);
    const near = Math.hypot(b.x - car.x, b.z - car.z) < b.r + 5;
    const still = !first && d < 4;
    const pace = [.6, .85, 1][skill];
    return {
      x: still ? 0 : dx / (d || 1) * pace, z: still ? 0 : dz / (d || 1) * pace,
      boost: skill > 0 && first && car.strain < (skill > 1 ? .7 : .95) && d > (skill > 1 ? 14 : 24) && Math.abs(wrap(Math.atan2(dz, dx) - car.dir)) < .3,
      jump: carrying ? d < 20 && Math.abs(wrap(Math.atan2(dz, dx) - car.dir)) < .25 : skill > 0 && near && b.y > b.r + 1.2 && b.y < 9 && car.ground,
      honk: (state.time * 7 + car.x) % 41 < .1,
    };
  }

  function chaos(state, dt) {
    const every = {off: 0, some: 14, lots: 4}[state.options.chaos];
    if (every && state.phase === 'play') {
      if (state.mod) {
        state.mod.left -= dt;
        if (state.mod.left <= 0) { state.mod = null; state.nextMod = every * (.7 + Math.random() * .6); }
      } else if ((state.nextMod -= dt) <= 0) {
        const keys = Object.keys(MODS).filter(k => k !== state.lastMod);
        const key = state.lastMod = keys[Math.random() * keys.length | 0];
        state.mod = {key, left: 11};
        state.events.push({type: 'mod', key, name: MODS[key]});
      }
    }
    // Sizes inflate and shrink rather than popping.
    const scale = active(state, 'chonk') ? 1.7 : active(state, 'tiny') ? .65 : 1;
    state.scale += clamp(scale - state.scale, -dt * 1.5, dt * 1.5);
    const size = active(state, 'balloon') ? 4.8 : active(state, 'pea') ? 1.2 : state.ball.kind.r;
    state.ball.r += clamp(size - state.ball.r, -dt * 4, dt * 4);
    if (active(state, 'quake') && state.phase === 'play' && Math.random() < dt * 5) {
      const car = state.cars[Math.random() * state.cars.length | 0];
      if (car.ground) { car.vy = 7 + Math.random() * 6; car.ground = false; car.y += .05; car.leanV += (Math.random() - .5) * 12; squash(car, 14); }
      if (state.ball.y < state.ball.r + 4) state.ball.vy += 6;
      press(state.ball, ...DIRS[Math.random() * N | 0], 9);
    }
  }

  function substep(state, dt) {
    state.time += dt;
    if (state.phase === 'over') return;
    if (state.phase === 'kickoff') {
      state.wait -= dt;
      // Honking during the countdown is essential.
      for (const car of state.cars) {
        car.honk = Math.max(0, car.honk - dt);
        const honk = Boolean(car.input.honk);
        if (honk && !car.held.honk && car.honk === 0) { car.honk = .45; car.stats.honks++; state.events.push({type: 'honk', id: car.id}); }
        car.held = {jump: Boolean(car.input.jump), honk};
      }
      if (state.wait <= 0) { state.phase = 'play'; state.events.push({type: 'go'}); }
      return;
    }
    if (state.phase === 'goal') {
      state.wait -= dt;
    }
    chaos(state, dt);
    for (const car of state.cars) {
      if (car.bot) car.input = botInput(state, car);
      drive(state, car, dt);
    }
    bump(state);
    for (const pad of state.pads) {
      if (pad.wait > 0) { pad.wait -= dt; continue; }
      const taker = state.cars.find(c => c.boost < 100 && c.y < 2.5 && Math.hypot(c.x - pad.x, c.z - pad.z) < (pad.big ? 3.2 : 2.4));
      if (taker) {
        taker.boost = Math.min(100, taker.boost + (pad.big ? 100 : 20));
        pad.wait = pad.big ? 9 : 4;
        state.events.push({type: 'pad', id: taker.id, big: pad.big});
      }
    }
    if (state.phase === 'goal') {
      moveBall(state, dt);
      if (state.wait <= 0) {
        if (state.overtime || state.clock <= 0 && state.score[0] !== state.score[1]) finish(state);
        else {
          if (state.clock <= 0) state.overtime = true;
          kickoff(state);
        }
      }
      return;
    }
    // Start somewhere different each step, so neither team wins every dead-heat.
    for (let i = 0, first = Math.random() * state.cars.length | 0; i < state.cars.length; i++) touch(state, state.cars[(first + i) % state.cars.length]);
    moveBall(state, dt);
    // Over the line by most of its (squashed) width.
    if (Math.abs(state.ball.x) > ARENA.x + state.ball.r * state.ball.kind.sag * .6) { goal(state); return; }
    if (!state.overtime) {
      state.clock = Math.max(0, state.clock - dt);
      // Time is up once the ball lands.
      if (state.clock === 0 && state.ball.y <= state.ball.r + heightAt(state.map, state.ball.x, state.ball.z) + .3) {
        if (state.score[0] !== state.score[1]) finish(state);
        else { state.overtime = true; state.events.push({type: 'overtime'}); kickoff(state); }
      }
    }
  }

  function finish(state) {
    state.phase = 'over';
    state.events.push({type: 'over'});
  }

  // One silly award per car, each car's best claim first.
  function awards(state) {
    const list = [
      ['goals', 'Professional Ball Bully', 'goals'], ['saves', 'Human Fridge Door', 'saves'], ['bonks', 'Menace to Society', 'bonks'],
      ['honks', 'Honk Laureate', 'honks'], ['air', 'Frequent Flyer', 'seconds airborne'], ['backwards', 'Thinks Reverse Is Forward', 'seconds backwards'],
      ['folds', 'Human Origami', 'times folded'], ['boost', 'Gas Guzzler', 'seconds of boost'], ['touches', 'Ball Hugger', 'touches'],
    ];
    const given = new Map();
    for (const [key, title, unit] of list) {
      let best;
      for (const car of state.cars) if (!given.has(car.id) && car.stats[key] >= 1 && (!best || car.stats[key] > best.stats[key])) best = car;
      if (best) given.set(best.id, {title, detail: `${Math.floor(best.stats[key])} ${unit}`});
    }
    return state.cars.map(car => ({id: car.id, name: car.name, team: car.team, goals: car.stats.goals, saves: car.stats.saves,
      ...(given.get(car.id) ?? {title: 'Was Definitely Here', detail: 'moral support'})}));
  }

  function step(state, dt) {
    state.carry += Math.min(.1, Math.max(0, dt));
    while (state.carry >= STEP) { substep(state, STEP); state.carry -= STEP; }
    return state.events.splice(0);
  }

  const api = {BALLS, FACES, DIRS, fromCamera, ARENA, RIDES, MAPS, MODS, heightAt, dentAt, create, step, setInput, awards, kickoff};
  if (typeof module !== 'undefined') module.exports = api;
  else root.WobbleSim = api;
})(this);
