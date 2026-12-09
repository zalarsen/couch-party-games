'use strict';

// The meet's shared world and its seven events. game.js owns players, screens and phones;
// this file owns what happens on the track once an event starts.

const LANE_COLORS = ['#ff6b5e', '#4fc3ff', '#ffd23f', '#7cf26b', '#c77dff', '#ff8fd1', '#ff9f43', '#5ef2d6'];
const HAIR = ['#2b1d14', '#6b3b1f', '#e8c35a', '#1a1424', '#b5452b', '#f2efe9', '#4a2c6b', '#2d5d8a'];
const PLACE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const VMAX = 13.2;
const STEP = .11;
const DRAG = .33;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

const TWISTS = {
  lowgrav: {id: 'lowgrav', name: 'LOW GRAVITY', text: 'Everything floats. Jumps and throws go huge.', color: '#9fd8ff'},
  wind: {id: 'wind', name: 'TAILWIND', text: 'A hurricane at your back. Everyone is faster.', color: '#d4fa87'},
  bighead: {id: 'bighead', name: 'BIG HEAD MODE', text: 'No gameplay change. Just enormous heads.', color: '#ffd23f'},
  bananas: {id: 'bananas', name: 'BANANA PEELS', text: 'Peels in every lane. JUMP them or go flying.', color: '#ffe66b'},
  butter: {id: 'butter', name: 'BUTTER TRACK', text: 'Slippery! Faster top speed, but trips last longer.', color: '#fff1a8'},
  noodle: {id: 'noodle', name: 'NOODLE LEGS', text: 'Everybody’s legs are way too long. Good luck.', color: '#ff8fd1'},
  goose: {id: 'goose', name: 'THE GOOSE IS LOOSE', text: 'A goose chases the pack. Getting pecked scares you faster.', color: '#ffffff'},
};

// CPU difficulty. rate scales foot speed, trip is the chance a step is the wrong foot,
// skill is the range CPUs draw from (lower = sloppier timing in every event), band slows a CPU
// that gets too far ahead of the humans.
const CPU_LEVELS = {
  easy: {id: 'easy', name: 'Easy', rate: .74, trip: .05, skill: [0, .35], band: .78},
  normal: {id: 'normal', name: 'Normal', rate: .86, trip: .03, skill: [.1, .65], band: .84},
  hard: {id: 'hard', name: 'Hard', rate: 1, trip: .018, skill: [.2, 1], band: .9},
};

const T = {
  athletes: [],
  clock: 0,
  goAt: 0,
  go: false,
  falseStarts: true,
  twist: null,
  event: null,
  s: null,
  fx: [],
  shouts: [],
  hype: 0,
  shake: 0,
  scene: null,
  view: {L: 0, R: 40},
  buzz: () => {},
  sound: name => Sound.play(name),
};

function has(twist) {
  return T.twist?.id === twist;
}

function gravity() {
  return has('lowgrav') ? 5.2 : 9.81;
}

// ---------------------------------------------------------------- scene and effects

function makeScene() {
  const n = Math.max(5, T.athletes.length);
  const y0 = 400;
  const laneH = 460 / n;
  const {L, R} = T.view;
  const ppm = W / (R - L);
  return {
    n, y0, laneH, ppm, L, R,
    size: clamp(laneH / 72, .78, 1.3),
    vs: T.event?.vs?.(ppm) ?? ppm * .55,
    toX: x => (x - L) * ppm,
    worldAt: px => L + px / ppm,
    ground: lane => y0 + (lane + .8) * laneH,
  };
}

function setView(L, R, rate = 1) {
  const k = 1 - Math.exp(-rate * 4 * (1 / 60));
  T.view.L += (L - T.view.L) * k;
  T.view.R += (R - T.view.R) * k;
}

function shout(text, color = '#fff', size = 120, life = 1.2) {
  T.shouts.push({text, color, size, life, max: life});
}

// Floating text that rises from an athlete.
function say(a, text, color = '#fff', size = 34) {
  T.fx.push({kind: 'text', lane: a.lane, x: a.x, h: (a.h ?? 0) + 3, text, color, size, life: 1.1, max: 1.1});
}

function puff(lane, x, h, color, count = 10, speed = 3, kind = 'dot') {
  for (let i = 0; i < count; i++) {
    T.fx.push({kind, lane, x, h, vx: rand(-speed, speed), vh: rand(speed * .3, speed * 1.4), color, life: rand(.4, .9), max: .9, r: rand(3, 8)});
  }
}

function stepFx(dt) {
  for (const f of T.fx) {
    f.life -= dt;
    if (f.kind === 'text') f.h += dt * 1.6;
    else {
      f.x += f.vx * dt;
      f.h += f.vh * dt;
      f.vh -= 9 * dt;
      if (f.h < 0) {
        f.h = 0;
        f.vh *= -.3;
        f.vx *= .6;
      }
    }
  }
  T.fx = T.fx.filter(f => f.life > 0);
  for (const s of T.shouts) s.life -= dt;
  T.shouts = T.shouts.filter(s => s.life > 0);
  T.shake = Math.max(0, T.shake - dt * 30);
  T.hype = Math.max(0, T.hype - dt * .25);
}

function drawFx(ctx, sc) {
  for (const f of T.fx) {
    const x = sc.toX(f.x);
    const y = sc.ground(f.lane) - f.h * sc.vs;
    if (f.kind === 'text') {
      const t = 1 - f.life / f.max;
      Art.shout(ctx, x, y - 40 * sc.size, f.text, f.color, f.size * sc.size * (t < .15 ? .6 + t * 2.7 : 1), Math.min(1, f.life * 3));
    } else if (f.kind === 'drop') {
      ctx.fillStyle = f.color;
      ctx.globalAlpha = Math.min(1, f.life * 2);
      ctx.beginPath();
      ctx.ellipse(x, y, f.r * .7, f.r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = f.color;
      ctx.globalAlpha = Math.min(1, f.life * 2);
      ctx.fillRect(x - f.r / 2, y - f.r / 2, f.r, f.r);
      ctx.globalAlpha = 1;
    }
  }
}

function drawShouts(ctx) {
  for (const s of T.shouts) {
    const t = 1 - s.life / s.max;
    const scale = t < .12 ? .4 + t * 5 : 1 + (t - .12) * .08;
    Art.shout(ctx, W / 2, 250, s.text, s.color, s.size * scale, s.life * 3, -.03);
  }
}

// ---------------------------------------------------------------- shared athlete logic

function resetAthlete(a, x = 0) {
  Object.assign(a, {
    x, v: 0, h: 0, cycle: rand(0, 6), stun: 0, lastFoot: 0, air: 0, airMax: 0, done: false,
    result: null, resultText: '', foul: false, flex: 0, dizzy: 0, flat: 0, tumble: 0, dive: 0, pose: null,
    cpuT: rand(0, .1), cpuPlan: null, slip: false, scared: 0, falseStart: false, cheer: 0, sad: 0,
  });
}

function stumble(a, text) {
  a.v *= .55;
  a.stun = has('butter') ? .75 : .38;
  a.tumble = a.stun;
  a.lastFoot = 0;
  a.stats.stumbles++;
  say(a, text ?? pick(['OOPS', 'TRIP!', 'WHOA', 'WOBBLE', 'NOPE']), '#ffd23f');
  T.sound('stumble');
  T.buzz(a, 45);
}

// One foot press while running. 3 means both feet in the same frame, which counts once.
function stepFoot(a, foot) {
  if (a.stun > 0 || a.done) return false;
  if (foot !== 3 && a.lastFoot === foot) {
    stumble(a);
    return false;
  }
  a.lastFoot = foot === 3 ? (a.lastFoot === 1 ? 2 : 1) : foot;
  const top = VMAX * (has('wind') ? 1.1 : 1) * (has('butter') ? 1.07 : 1) * (a.scared > 0 ? 1.12 : 1) * (a.slip ? 1.1 : 1);
  a.v += (top - a.v) * STEP;
  a.steps = (a.steps ?? 0) + 1;
  if (a.human && Math.random() < .35) T.sound('step');
  return true;
}

function feet(a, inp) {
  for (const foot of inp.feet) {
    if (!T.go) {
      if (T.falseStarts && T.clock > -1.7 && !a.falseStart && a.stun <= 0) {
        a.falseStart = true;
        a.stats.falseStarts++;
        say(a, 'FALSE START!', '#ff6b5e', 30);
        T.sound('whistle');
        T.buzz(a, [60, 40, 60]);
      }
      continue;
    }
    stepFoot(a, foot);
  }
}

function physics(a, dt, drag = DRAG) {
  if (a.falseStart && T.go) {
    a.falseStart = false;
    a.stun = .9;
    a.dizzy = .9;
  }
  a.stun = Math.max(0, a.stun - dt);
  a.tumble = Math.max(0, a.tumble - dt);
  a.dizzy = Math.max(0, a.dizzy - dt);
  a.scared = Math.max(0, a.scared - dt);
  a.flex = Math.max(0, a.flex - dt);
  a.v -= a.v * drag * (has('butter') ? .55 : 1) * dt;
  if (a.scared > 0) a.v = Math.max(a.v, 9.6);
  a.x += a.v * dt;
  a.cycle += a.v * dt * 1.55;
}

// Showboating: the athlete stops to flex for the crowd. Pure silliness, costs a little time.
function taunt(a) {
  if (a.flex > 0) return;
  a.flex = .6;
  a.stats.taunts++;
  T.hype = Math.min(1, T.hype + .25);
  T.sound('honk');
  if (T.go && !a.done && a.v > 1) {
    a.v *= .7;
    a.stun = Math.max(a.stun, .3);
  }
  say(a, pick(['HONK!', 'FLEX!', 'LOOK AT ME', 'SHOWBOAT!', '💪']), a.color, 30);
}

// CPU foot rhythm: alternating presses at a skill-based rate, with the odd trip.
function cpuFeet(a, dt, inp, boost = 1) {
  if (!T.go || a.stun > 0) return;
  const level = T.cpu ?? CPU_LEVELS.normal;
  let rate = (6.7 + a.skill * 2.6) * boost * level.rate;
  const humans = T.athletes.filter(o => o.human && !o.cpuControl);
  if (humans.length && T.event?.kind === 'race') {
    const best = Math.max(...humans.map(o => o.x));
    if (a.x > best + 5) rate *= level.band;
    if (a.x < best - 12) rate *= 1.08;
  }
  a.cpuT += dt;
  if (a.cpuT > 1 / rate) {
    a.cpuT -= 1 / rate * rand(.85, 1.15);
    const same = Math.random() < level.trip;
    inp.feet.push(same ? (a.lastFoot || 1) : a.lastFoot === 1 ? 2 : 1);
  }
}

function poseFor(a) {
  const big = has('bighead') ? 1.8 : 1;
  const legs = has('noodle') ? 1.65 : 1;
  const base = {cycle: a.cycle, big, legs, t: T.now, look: 1};
  if (a.flat > 0) return {...base, mode: 'flat', rot: Math.PI / 2 - .1, face: 'dizzy', lift: -48};
  if (a.tumble > 0) return {...base, mode: 'tumble', rot: (1 - a.tumble / .8) * Math.PI * 2, face: 'shock', lift: 10};
  if (a.dive > 0) return {...base, mode: 'dive', rot: -1.35, face: 'strain', lift: 20};
  if (a.flex > 0) return {...base, mode: 'flex', face: 'happy'};
  if (a.dizzy > 0) return {...base, mode: 'idle', face: 'dizzy', lean: Math.sin(T.now * 9) * .2};
  if (a.air > 0 || a.h > .05) return {...base, mode: a.flail ? 'flail' : 'air', face: 'strain', lift: a.h * T.scene.vs / T.scene.size};
  if (a.cheer > 0) return {...base, mode: 'cheer', face: 'happy'};
  if (a.sad > 0) return {...base, mode: 'sad', face: 'sad'};
  if (a.v > .6) return {...base, mode: 'run', face: a.v > 8.5 ? 'strain' : 'happy', lean: Math.min(.25, a.v * .02)};
  return {...base, mode: 'idle'};
}

function drawAthlete(ctx, sc, a, pose = poseFor(a), x = a.x) {
  const px = sc.toX(x);
  const py = sc.ground(a.lane);
  Art.athlete(ctx, px, py, sc.size, a, pose);
  return {px, py};
}

function nameTag(ctx, sc, a, px, extra) {
  const py = sc.ground(a.lane);
  const tagX = clamp(px, 60, W - 60);
  Art.label(ctx, tagX - 70 * sc.size, py - 18, a.name + (extra ? '  ' + extra : ''), a.color, {size: 17 + 3 * sc.size});
}

// Off-screen athletes get an arrow at the edge so nobody gets lost.
function edgeMarker(ctx, sc, a) {
  const px = sc.toX(a.x);
  if (px > 30) return false;
  const py = sc.ground(a.lane) - 30 * sc.size;
  ctx.fillStyle = a.color;
  ctx.beginPath();
  ctx.moveTo(10, py);
  ctx.lineTo(34, py - 16);
  ctx.lineTo(34, py + 16);
  ctx.fill();
  Art.label(ctx, 100, py, `${a.name}  −${Math.round(sc.worldAt(60) - a.x)} m`, a.color, {size: 20});
  return true;
}

function slipLines(ctx, sc, a, px) {
  ctx.strokeStyle = 'rgba(159,216,255,.7)';
  ctx.lineWidth = 3;
  const py = sc.ground(a.lane);
  for (let k = 0; k < 3; k++) {
    const y = py - (30 + k * 28) * sc.size;
    const off = (T.now * 600 + k * 40) % 80;
    ctx.beginPath();
    ctx.moveTo(px - 40 * sc.size - off, y);
    ctx.lineTo(px - 90 * sc.size - off, y);
    ctx.stroke();
  }
}

function startCountdown(full = true) {
  T.clock = full ? -3.2 : -1.5;
  T.goAt = full ? rand(0, .7) : 0;
  T.go = false;
  T.falseStarts = full;
  T.marks = 0;
}

function tickCountdown(dt) {
  T.clock += dt;
  if (!T.go) {
    if (T.clock >= -3.2 && T.marks < 1 && T.falseStarts) { T.marks = 1; T.sound('beep'); }
    if (T.clock >= -1.7 && T.marks < 2) { T.marks = 2; T.sound('beep'); }
    if (T.clock >= T.goAt) {
      T.go = true;
      T.goTime = 0;
      T.sound('gun');
      T.hype = Math.min(1, T.hype + .5);
      shout('GO!', '#d4fa87', 170, .8);
    }
  } else T.goTime += dt;
}

function countdownText() {
  if (T.go) return null;
  if (T.clock < -1.7) return T.falseStarts ? 'ON YOUR MARKS' : null;
  return 'SET…';
}

// ---------------------------------------------------------------- races

function makeRace({id, name, kicker, length, how, action, hurdleEvery, hurdleStart, pits = [], dive = false, finale = false, twists, maxTime}) {
  const jumpy = Boolean(hurdleEvery || pits.length);
  return {
    id, name, kicker, how, kind: 'race', units: 'time', finale, twists,
    actionLabel: action,
    init() {
      T.view = {L: -28, R: 12};
      const s = {length, obstacles: [], bananas: [], goose: finale ? {x: -16, v: 0, cd: 0, honk: 0, angry: 0} : null, finished: 0, endAt: null};
      for (const a of T.athletes) {
        resetAthlete(a, 0);
        if (hurdleEvery) {
          for (let x = hurdleStart; x < length - 6; x += hurdleEvery) {
            const pit = pits.find(p => Math.abs(p - x) < hurdleEvery / 2);
            s.obstacles.push({lane: a.lane, x, kind: 'hurdle', hit: 0, fixed: finale});
            if (pit !== undefined) s.obstacles.push({lane: a.lane, x: x + .6, kind: 'pit', len: 3.6, wet: new Set()});
          }
        }
        if (has('bananas')) {
          for (let k = 0; k < 3; k++) s.bananas.push({lane: a.lane, x: 18 + k * (length - 30) / 3 + rand(-3, 3), spin: 0, gone: false, vx: 0, h: 0});
        }
      }
      return s;
    },
    update(dt, s) {
      for (const a of T.athletes) {
        const inp = a.inp;
        if (!a.done) {
          feet(a, inp);
          if (inp.act && T.go && a.stun <= 0) {
            if (jumpy && a.h <= .02 && a.air <= 0) {
              a.air = a.airMax = finale ? .56 : .46;
              T.sound('jump');
            } else if (dive && !a.dive && a.flat <= 0) {
              if (length - a.x <= 7) {
                a.dive = .5;
                a.v += 2.2;
                say(a, 'DIVE!', '#d4fa87');
                T.sound('whoosh');
              } else {
                a.flat = 1.1;
                a.v = 0;
                a.stun = 1.1;
                a.stats.faceplants++;
                say(a, 'TOO EARLY!', '#ff6b5e');
                T.sound('thud');
                T.buzz(a, [80, 30, 80]);
              }
            }
          }
        } else {
          a.v *= Math.pow(.25, dt);
        }
        const before = a.x;
        physics(a, dt, a.done ? 0 : DRAG);
        a.flat = Math.max(0, a.flat - dt);
        a.dive = Math.max(0, a.dive - dt);
        if (a.air > 0) {
          a.air = Math.max(0, a.air - dt);
          const p = 1 - a.air / a.airMax;
          a.h = Math.sin(Math.PI * p) * (has('lowgrav') ? 1.6 : 1.05);
          if (a.air === 0) a.h = 0;
        }
        if (has('lowgrav') && a.air > 0) a.air += dt * .35;
        for (const o of s.obstacles) {
          if (o.lane !== a.lane) continue;
          if (o.kind === 'hurdle' && before < o.x && a.x >= o.x && !a.done) {
            if (a.h < .38) {
              if (o.fixed) {
                a.v *= .3;
                a.stun = .7;
                a.tumble = .8;
                say(a, 'OOF!', '#ff6b5e');
              } else {
                o.hit = .001;
                a.v *= .4;
                a.stun = .55;
                a.tumble = .55;
                say(a, pick(['CLONK!', 'BONK!', 'TIMBER!']), '#ff6b5e');
              }
              a.stats.hurdles++;
              T.sound('clonk');
              T.buzz(a, 70);
            }
          }
          if (o.kind === 'pit' && a.x > o.x && a.x < o.x + o.len && a.h < .1 && !o.wet.has(a.id) && !a.done) {
            o.wet.add(a.id);
            a.v *= .35;
            a.stun = .45;
            a.stats.splashes++;
            puff(a.lane, a.x, 0, '#7fd3ff', 22, 4, 'drop');
            say(a, 'SPLASH!', '#7fd3ff');
            T.sound('splash');
            T.buzz(a, 90);
            T.hype = Math.min(1, T.hype + .2);
          }
          if (o.hit) o.hit += dt;
        }
        for (const b of s.bananas) {
          if (b.lane !== a.lane || b.gone || a.done) continue;
          if (Math.abs(b.x - a.x) < .5 && a.h < .2) {
            b.gone = true;
            b.vx = a.v * .8 + 4;
            b.h = .2;
            a.v *= .25;
            a.stun = .9;
            a.tumble = .9;
            a.stats.slips = (a.stats.slips ?? 0) + 1;
            say(a, 'SLIPPED!', '#ffe66b');
            T.sound('boing');
            T.buzz(a, [50, 30, 90]);
          }
        }
        if (!a.done && a.x >= length) {
          a.done = true;
          a.result = T.goTime - (a.x - length) / Math.max(1, a.v);
          a.resultText = a.result.toFixed(2) + ' s';
          s.finished++;
          a.place = s.finished;
          if (s.finished === 1) {
            T.sound('ding');
            shout(a.name + ' WINS!', a.color, 110, 1.5);
            T.hype = 1;
          }
          say(a, ordinal(s.finished).toUpperCase(), s.finished === 1 ? '#ffd23f' : '#fff', 40);
          a.cheer = s.finished <= 3 ? 3 : 0;
          a.sad = s.finished > 3 ? 3 : 0;
          T.buzz(a, s.finished === 1 ? [40, 40, 120] : 40);
        }
      }
      for (const b of s.bananas) {
        if (!b.gone) continue;
        b.x += b.vx * dt;
        b.h = Math.max(0, b.h + dt * 2);
        b.spin += dt * 14;
      }
      if (s.goose && T.go) {
        const g = s.goose;
        g.cd = Math.max(0, g.cd - dt);
        g.angry = Math.max(0, g.angry - dt);
        const target = 6.6 + Math.min(T.goTime * .05, 2.4);
        g.v += (target - g.v) * dt;
        if (g.cd > 0) g.v *= Math.pow(.2, dt);
        g.x += g.v * dt;
        const prey = T.athletes.filter(a => !a.done && a.x - g.x < 2.2 && a.x > g.x - 1);
        if (prey.length) g.angry = .4;
        for (const a of T.athletes) {
          if (a.done || g.cd > 0 || (a.peckCd ?? 0) > T.goTime) continue;
          if (a.x - g.x < .9 && a.x > g.x - 1) {
            a.peckCd = T.goTime + 2.5;
            a.stun = .35;
            a.tumble = .35;
            a.scared = 2.4;
            a.stats.pecks++;
            g.cd = .9;
            say(a, 'HONK! RUN!', '#fff', 34);
            T.sound('goose');
            T.buzz(a, [30, 20, 30, 20, 30]);
            T.hype = 1;
          }
        }
        g.x = Math.min(g.x, length + 3);
      }
      // Follow the front of the pack that is still racing and zoom out to keep stragglers in the
      // shot. Anyone still off the left edge gets their own lane window (see drawLaneWindow).
      const running = T.athletes.filter(a => !a.done);
      const pack = running.length ? running : T.athletes;
      const leader = Math.max(...pack.map(a => a.x));
      const last = Math.min(...pack.map(a => a.x));
      const right = Math.min(Math.max(leader + 12, 12), length + 10);
      const width = clamp(right - last + 6, 40, 64);
      setView(right - width, right, 1.5);
      // Slipstream: far behind the front runner, your top speed goes up so you can rejoin the fight.
      const front = Math.max(...T.athletes.map(a => a.x));
      for (const a of running) {
        const slip = T.go && front - a.x > 18;
        if (slip && !a.slip) say(a, 'SLIPSTREAM!', '#9fd8ff', 26);
        a.slip = slip;
      }
      if (s.finished === T.athletes.length && s.endAt === null) s.endAt = T.goTime + 1.6;
      // Once someone wins, the rest get a few seconds to finish before the official calls it.
      if (s.finished && s.firstAt === undefined) s.firstAt = T.goTime;
      if (s.firstAt !== undefined && s.endAt === null && T.goTime > s.firstAt + (finale ? 12 : 8)) {
        s.endAt = T.goTime + .3;
        shout('TIME!', '#ff6b5e', 140, 1);
      }
      if (T.go && T.goTime > maxTime && s.endAt === null) {
        s.endAt = T.goTime + .5;
        shout('TIME!', '#ff6b5e', 140, 1);
      }
      const close = T.athletes.filter(a => !a.done && a.x > length - 15).length;
      if (close > 1) T.hype = Math.min(1, T.hype + dt * .8);
    },
    over: s => s.endAt !== null && T.goTime >= s.endAt,
    rank() {
      return [...T.athletes].map(a => ({a, value: a.done ? a.result : 1000 - a.x, text: a.done ? a.resultText : `DNF · ${Math.floor(a.x)} m`}))
        .sort((p, q) => p.value - q.value);
    },
    cpu(a, dt, inp, s) {
      if (a.done) return;
      cpuFeet(a, dt, inp, finale && a.scared ? 1.1 : 1);
      if (!T.go || a.stun > 0) return;
      if (jumpy && a.air <= 0) {
        a.cpuPlan ??= rand(-.55, .55) * (1.4 - a.skill);
        const next = s.obstacles.find(o => o.lane === a.lane && o.kind === 'hurdle' && o.x > a.x);
        const pit = s.obstacles.find(o => o.lane === a.lane && o.kind === 'pit' && o.x + o.len > a.x);
        const ban = s.bananas.find(b => b.lane === a.lane && !b.gone && b.x > a.x);
        const target = [next?.x, ban?.x].filter(x => x !== undefined).sort((p, q) => p - q)[0];
        const lead = a.v * (finale ? .26 : .21) + a.cpuPlan;
        if (target !== undefined && target - a.x < lead) {
          inp.act = true;
          a.cpuPlan = null;
        }
        if (pit && pit.x > a.x && pit.x - a.x < a.v * .05 + .2) inp.act = true;
      }
      if (dive && !a.dive) {
        a.cpuDive ??= Math.random() < .06 ? rand(9, 14) : rand(2.5, 6.8);
        if (length - a.x < a.cpuDive) inp.act = true;
      }
    },
    phone(a, s) {
      if (a.done) return {action: null, feet: false, note: `Finished ${ordinal(a.place ?? 0)} · ${a.resultText}`};
      let hot = false;
      if (dive) hot = length - a.x <= 7;
      if (jumpy) hot = s.obstacles.some(o => o.lane === a.lane && o.x > a.x && o.x - a.x < 4);
      const note = dive ? 'Mash LEFT / RIGHT. DIVE at the tape.' : hot ? 'HURDLE COMING · JUMP!' : 'Mash LEFT / RIGHT. JUMP the hurdles.';
      return {action: action, hot, feet: true, note: a.slip ? 'Slipstream! You’re faster while you catch up.' : note};
    },
    draw(ctx, sc, s) {
      Art.lanes(ctx, sc, {length});
      Art.finishLine(ctx, sc, length);
      for (const o of s.obstacles) {
        const x = sc.toX(o.x);
        if (x < -60 || x > W + 60) continue;
        const y = sc.ground(o.lane);
        if (o.kind === 'pit') {
          const w = o.len * sc.ppm;
          ctx.fillStyle = '#2f8fd8';
          ctx.beginPath();
          ctx.roundRect(x, y - sc.laneH * .3, w, sc.laneH * .42, 10);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.4)';
          for (let k = 0; k < 4; k++) ctx.fillRect(x + 10 + ((T.now * 30 + k * w / 4) % (w - 20)), y - sc.laneH * .12, 14, 3);
        }
      }
      for (const lane of [...Array(sc.n).keys()]) {
        for (const o of s.obstacles) {
          if (o.lane !== lane || o.kind !== 'hurdle') continue;
          const x = sc.toX(o.x);
          if (x < -60 || x > W + 60) continue;
          Art.hurdle(ctx, x, sc.ground(lane) - 4, sc.size * (o.fixed ? 1.25 : 1), o.hit, o.fixed ? '#ffd23f' : '#fff');
        }
        for (const b of s.bananas) {
          if (b.lane !== lane) continue;
          Art.banana(ctx, sc.toX(b.x), sc.ground(lane) - b.h * sc.vs, sc.size, b.spin);
        }
        const a = T.athletes.find(o => o.lane === lane);
        if (a && sc.toX(a.x) >= 70) {
          const {px} = drawAthlete(ctx, sc, a);
          if (a.slip) slipLines(ctx, sc, a, px);
          if (px < W + 80) nameTag(ctx, sc, a, px, a.done ? ordinal(a.place) : '');
        }
      }
      const behind = T.athletes.filter(a => sc.toX(a.x) < 70);
      for (const a of behind) this.drawLaneWindow(ctx, sc, s, a, !behind.some(o => o.lane === a.lane - 1));
    },
    // A picture-in-picture of one lane for a runner who has fallen off the left edge:
    // their athlete plus the next hurdles, pits and peels in their lane, so they can still jump.
    drawLaneWindow(ctx, sc, s, a, tall) {
      // Grow up into the lane above when that lane has no window of its own.
      const extra = tall ? sc.laneH * .7 : 0;
      const top = sc.y0 + a.lane * sc.laneH + 3 - extra;
      const h = sc.laneH - 6 + extra;
      const x0 = 14;
      const w = 470;
      const span = 11;
      const from = a.x - 3;
      const ppm = w / span;
      const size = h / 135;
      const toX = x => x0 + (x - from) * ppm;
      const ground = top + h - 6;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x0, top, w, h, 10);
      ctx.fillStyle = '#b84a35';
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      for (let m = Math.ceil(from); m < from + span; m++) if (m % 5 === 0) ctx.fillRect(toX(m) - 1, top, 2, h);
      const next = s.obstacles.find(o => o.lane === a.lane && o.kind === 'hurdle' && o.x > a.x);
      for (const o of s.obstacles) {
        if (o.lane !== a.lane || o.x < from - 4 || o.x > from + span + 1) continue;
        if (o.kind === 'pit') {
          ctx.fillStyle = '#2f8fd8';
          ctx.fillRect(toX(o.x), ground - h * .25, o.len * ppm, h * .3);
        } else Art.hurdle(ctx, toX(o.x), ground, size * 1.6 * (o.fixed ? 1.25 : 1), o.hit, o.fixed ? '#ffd23f' : '#fff');
      }
      for (const b of s.bananas) {
        if (b.lane === a.lane && b.x > from - 1 && b.x < from + span) Art.banana(ctx, toX(b.x), ground - b.h * 20, size * 1.6, b.spin);
      }
      if (s.goose && s.goose.x > from - 2 && s.goose.x < from + span) Art.goose(ctx, toX(s.goose.x), ground, size * 1.1, T.now, s.goose.angry > 0);
      const pose = poseFor(a);
      if (pose.lift) pose.lift = a.h * 26 / size;
      Art.athlete(ctx, toX(a.x), ground, size, a, pose);
      ctx.restore();
      ctx.lineWidth = 4;
      ctx.strokeStyle = a.color;
      ctx.beginPath();
      ctx.roundRect(x0, top, w, h, 10);
      ctx.stroke();
      const gap = Math.max(0, Math.round(Math.max(...T.athletes.map(o => o.x)) - a.x));
      Art.label(ctx, x0 + w - 95, top + 18, `${a.name} · ${gap} m behind`, a.color, {size: 18});
      if (next && next.x - a.x < 4 && !a.done) Art.shout(ctx, x0 + w - 90, top + h - 22, 'JUMP!', '#ffd23f', Math.min(40, h * .5));
      if (s.goose) {
        const g = s.goose;
        const gx = sc.toX(g.x);
        if (gx > -100) Art.goose(ctx, gx, sc.y0 + sc.laneH * sc.n - 6, 1.25, T.now, g.angry > 0);
        else if (T.go) Art.label(ctx, 120, sc.y0 + sc.laneH * sc.n - 40, `GOOSE  −${Math.round(sc.worldAt(0) - g.x)} m`, '#fff', {size: 22});
      }
    },
    progress(a) { return clamp(a.x / length, 0, 1); },
    readout(a) { return a.done ? a.resultText : `${Math.floor(clamp(a.x, 0, length))} m`; },
  };
}

// ---------------------------------------------------------------- long jump

function makeLongJump() {
  const board = 34;
  return {
    id: 'long', name: 'Long Jump', kicker: 'FIELD · 2 JUMPS', kind: 'field', units: 'distance',
    how: ['Mash LEFT / RIGHT down the runway', 'Tap JUMP right before the white board', 'Mash in the air to flail a little farther'],
    actionLabel: 'JUMP', twists: ['lowgrav', 'wind', 'bighead', 'noodle', 'butter'],
    init() {
      T.view = {L: -6, R: 30};
      for (const a of T.athletes) { resetAthlete(a); a.best = null; a.marks = []; }
      return {attempt: 1, endAt: null, betweenAt: null};
    },
    update(dt, s) {
      for (const a of T.athletes) {
        const inp = a.inp;
        if (!a.jumped && !a.done) {
          feet(a, inp);
          if (inp.act && T.go && a.stun <= 0) {
            a.jumped = true;
            if (a.x > board + .15) foul(a, 'FOUL!');
            else {
              const loss = board - a.x;
              const dist = Math.max(1, (1 + a.v * .72) * (has('lowgrav') ? 1.4 : 1) - loss);
              a.takeoff = a.x;
              a.land = board + dist;
              a.airMax = a.air = .95 * (has('lowgrav') ? 1.5 : 1);
              a.flailBonus = 0;
              T.sound('boing');
              if (loss < .25) say(a, 'PERFECT!', '#d4fa87', 28);
            }
          }
          if (!a.jumped && a.x > board + 1.3) {
            a.jumped = true;
            a.flat = 1.4;
            foul(a, 'FORGOT TO JUMP');
            puff(a.lane, a.x, 0, '#e8cf8a', 16, 3);
          }
          physics(a, dt);
        } else if (a.air > 0) {
          for (const foot of inp.feet) {
            if (foot !== a.lastFoot) {
              a.flailBonus = Math.min(.35, a.flailBonus + .025);
              a.lastFoot = foot;
            }
          }
          a.flail = inp.feet.length > 0 || a.flail;
          a.air = Math.max(0, a.air - dt);
          const p = 1 - a.air / a.airMax;
          a.x = a.takeoff + (a.land + a.flailBonus - a.takeoff) * p;
          a.h = Math.sin(Math.PI * p) * 1.3;
          a.cycle += dt * 12;
          if (a.air === 0) {
            a.h = 0;
            a.flail = false;
            a.v = 0;
            a.done = true;
            const mark = a.land + a.flailBonus - board;
            a.marks.push(mark);
            a.best = Math.max(a.best ?? 0, mark);
            a.resultText = mark.toFixed(2) + ' m';
            puff(a.lane, a.x, 0, '#e8cf8a', 18, 3);
            say(a, mark.toFixed(2) + ' m', '#fff', 34);
            a.cheer = 2;
            T.sound('thud');
          }
        } else {
          a.flat = Math.max(0, a.flat - dt);
          a.v *= Math.pow(.05, dt);
          physics(a, dt);
          a.x = Math.min(a.x, board + 11);
        }
      }
      const leader = Math.max(...T.athletes.map(a => a.x));
      const L = clamp(leader - 24, -6, board - 13);
      setView(L, L + 36, 1.5);
      const all = T.athletes.every(a => a.done || (a.jumped && a.air <= 0 && a.foul));
      if (T.go && all && s.betweenAt === null) {
        s.betweenAt = T.goTime + 1.8;
      }
      if (T.go && T.goTime > 12 && s.betweenAt === null) {
        for (const a of T.athletes) if (!a.jumped) { a.jumped = true; foul(a, 'TOO SLOW'); }
      }
      if (s.betweenAt !== null && T.goTime >= s.betweenAt) {
        if (s.attempt === 1) {
          s.attempt = 2;
          s.betweenAt = null;
          for (const a of T.athletes) {
            const keep = {best: a.best, marks: a.marks};
            resetAthlete(a);
            Object.assign(a, keep, {jumped: false});
          }
          T.view = {L: -6, R: 30};
          startCountdown(false);
          shout('JUMP 2', '#d4fa87', 120, 1);
        } else s.endAt = T.goTime;
      }
    },
    over: s => s.endAt !== null,
    rank() {
      return [...T.athletes].map(a => ({a, value: -(a.best ?? -1), text: a.best === null ? 'NO MARK' : a.best.toFixed(2) + ' m'}))
        .sort((p, q) => p.value - q.value);
    },
    cpu(a, dt, inp) {
      if (a.jumped) {
        if (a.air > 0 && Math.random() < dt * 6) inp.feet.push(a.lastFoot === 1 ? 2 : 1);
        return;
      }
      cpuFeet(a, dt, inp);
      a.cpuPlan ??= Math.random() < .1 ? rand(-.6, -.2) : rand(.05, .45) + (1 - a.skill) * rand(0, .8);
      if (T.go && board - a.x < a.cpuPlan + a.v / 60) inp.act = true;
    },
    phone(a) {
      if (a.air > 0) return {action: null, feet: true, footLabel: 'FLAIL', note: 'Mash to flail farther!'};
      if (a.jumped) return {action: null, feet: false, note: a.foul ? 'Foul. Next time jump before the board.' : `Jump: ${a.resultText}`};
      return {action: 'JUMP', hot: board - a.x < 4 && a.x < board + .2, feet: true, note: 'Run, then JUMP right at the board.'};
    },
    draw(ctx, sc, s) {
      Art.lanes(ctx, sc, {markEvery: 0});
      for (let lane = 0; lane < sc.n; lane++) {
        const y = sc.ground(lane);
        const pitX = sc.toX(board + .4);
        ctx.fillStyle = '#e8cf8a';
        ctx.beginPath();
        ctx.roundRect(pitX, y - sc.laneH * .38, 11 * sc.ppm, sc.laneH * .52, 12);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(sc.toX(board) - 6, y - sc.laneH * .38, 12, sc.laneH * .52);
        ctx.fillStyle = '#ff3b3b';
        ctx.fillRect(sc.toX(board) + 6, y - sc.laneH * .38, 4, sc.laneH * .52);
      }
      ctx.font = `800 22px ${FONT}`;
      ctx.fillStyle = 'rgba(40,30,20,.6)';
      ctx.textAlign = 'center';
      for (let m = 4; m <= 10; m++) ctx.fillText(m + '', sc.toX(board + m), sc.y0 + sc.laneH * sc.n + 20);
      ctx.textAlign = 'left';
      for (let lane = 0; lane < sc.n; lane++) {
        const a = T.athletes.find(o => o.lane === lane);
        if (!a) continue;
        for (const m of a.marks) {
          const x = sc.toX(board + m);
          ctx.fillStyle = a.color;
          ctx.fillRect(x - 2, sc.ground(lane) - 34 * sc.size, 4, 34 * sc.size);
          ctx.beginPath();
          ctx.moveTo(x + 2, sc.ground(lane) - 34 * sc.size);
          ctx.lineTo(x + 20, sc.ground(lane) - 28 * sc.size);
          ctx.lineTo(x + 2, sc.ground(lane) - 22 * sc.size);
          ctx.fill();
        }
        if (!edgeMarker(ctx, sc, a)) {
          const {px} = drawAthlete(ctx, sc, a);
          nameTag(ctx, sc, a, px, a.best !== null ? a.best.toFixed(2) + ' m' : '');
        }
      }
    },
    progress(a) { return clamp(a.x / (board + 9), 0, 1); },
    readout(a) { return a.best !== null ? a.best.toFixed(2) + ' m' : a.foul ? 'FOUL' : '—'; },
    status: s => `JUMP ${s.attempt} OF 2`,
  };
}

function foul(a, text) {
  a.foul = true;
  a.done = true;
  a.stats.fouls++;
  a.resultText = 'FOUL';
  a.sad = 2.5;
  say(a, text, '#ff6b5e', 34);
  T.sound('whistle');
  T.buzz(a, [80, 50, 80]);
  setTimeout(() => T.sound('trombone'), 250);
}

// ---------------------------------------------------------------- throws (javelin and shot)

function makeJavelin() {
  const line = 26;
  return {
    id: 'javelin', name: 'Javelin', kicker: 'FIELD · 2 THROWS', kind: 'field', units: 'distance',
    how: ['Mash LEFT / RIGHT down the runway', 'Tap PLANT before the red line', 'Tap THROW when the arrow hits about 45°. Pop the blimp for a bonus!'],
    actionLabel: 'PLANT', twists: ['lowgrav', 'wind', 'bighead', 'noodle'],
    vs: ppm => ppm * .9,
    init() {
      T.view = {L: -4, R: 38};
      for (const a of T.athletes) { resetAthlete(a); a.best = null; a.marks = []; }
      return {attempt: 1, proj: [], endAt: null, betweenAt: null, blimp: {x: rand(58, 80), h: rand(17, 24), popped: 0, by: null}};
    },
    update(dt, s) {
      for (const a of T.athletes) {
        const inp = a.inp;
        if (a.stage === undefined) a.stage = 'run';
        if (a.stage === 'run') {
          feet(a, inp);
          physics(a, dt);
          if (inp.act && T.go && a.stun <= 0) {
            if (a.x > line) { a.stage = 'out'; foul(a, 'OVER THE LINE'); }
            else {
              a.stage = 'aim';
              a.plantV = a.v;
              a.aimT = 0;
              T.sound('tick');
            }
          } else if (a.x > line + .5) { a.stage = 'out'; a.flat = 1.2; foul(a, 'OVER THE LINE'); }
        } else if (a.stage === 'aim') {
          a.v *= Math.pow(.02, dt);
          physics(a, dt);
          a.aimT += dt;
          a.angle = (Math.sin(a.aimT * 3.6 - Math.PI / 2) * .5 + .5) * 85;
          if ((inp.act && a.aimT > .12) || a.aimT > 2.6) {
            if (a.aimT > 2.6) say(a, 'PANIC THROW', '#ffd23f', 26);
            const rad = a.angle * Math.PI / 180;
            const speed = (11 + a.plantV * 1.6) * (has('wind') ? 1.1 : 1);
            s.proj.push({a, lane: a.lane, x: a.x + .5, h: 2, vx: Math.cos(rad) * speed, vh: Math.sin(rad) * speed, landed: false, t: 0});
            a.stage = 'thrown';
            a.throwT = 0;
            T.sound('whoosh');
          }
        } else {
          a.throwT = (a.throwT ?? 0) + dt;
          a.v *= Math.pow(.02, dt);
          physics(a, dt);
          a.flat = Math.max(0, a.flat - dt);
        }
      }
      for (const p of s.proj) {
        if (p.landed) continue;
        p.t += dt;
        p.vh -= gravity() * dt;
        p.x += p.vx * dt;
        p.h += p.vh * dt;
        const b = s.blimp;
        if (!b.popped && Math.hypot(p.x - b.x, (p.h - b.h) * 1.6) < 5) {
          b.popped = .001;
          b.by = p.a;
          p.bonus = 8;
          p.a.stats.blimps = (p.a.stats.blimps ?? 0) + 1;
          shout('BLIMP POPPED! +8 m', '#ff8fd1', 90, 1.6);
          T.sound('pop');
          T.hype = 1;
          T.buzz(p.a, [40, 30, 120]);
        }
        if (p.h <= 0) {
          p.h = 0;
          p.landed = true;
          const a = p.a;
          const mark = Math.max(0, p.x - line) + (p.bonus ?? 0);
          a.marks.push(mark);
          a.best = Math.max(a.best ?? 0, mark);
          a.resultText = mark.toFixed(1) + ' m';
          a.done = true;
          a.cheer = 2;
          say(a, mark.toFixed(1) + ' m', '#fff', 30);
          T.sound('thud');
        }
      }
      if (s.blimp.popped) s.blimp.popped += dt;
      const far = Math.max(40, ...s.proj.map(p => p.x + 14));
      setView(-4, far, 1.2);
      const finished = T.athletes.every(a => a.stage === 'out' || (a.stage === 'thrown' && s.proj.find(p => p.a === a)?.landed));
      if (T.go && T.goTime > 14) {
        for (const a of T.athletes) if (a.stage === 'run') { a.stage = 'out'; foul(a, 'TOO SLOW'); }
      }
      if (finished && s.betweenAt === null) s.betweenAt = T.goTime + 2;
      if (s.betweenAt !== null && T.goTime >= s.betweenAt) {
        if (s.attempt === 1) {
          s.attempt = 2;
          s.betweenAt = null;
          s.old = (s.old ?? []).concat(s.proj);
          s.proj = [];
          if (s.blimp.popped) s.blimp = {x: rand(58, 85), h: rand(17, 25), popped: 0, by: null};
          for (const a of T.athletes) {
            const keep = {best: a.best, marks: a.marks};
            resetAthlete(a);
            Object.assign(a, keep);
            a.stage = 'run';
          }
          T.view = {L: -4, R: 40};
          startCountdown(false);
          shout('THROW 2', '#d4fa87', 120, 1);
        } else s.endAt = T.goTime;
      }
    },
    over: s => s.endAt !== null,
    rank() {
      return [...T.athletes].map(a => ({a, value: -(a.best ?? -1), text: a.best === null ? 'NO MARK' : a.best.toFixed(1) + ' m'}))
        .sort((p, q) => p.value - q.value);
    },
    cpu(a, dt, inp) {
      if (a.stage === 'run') {
        cpuFeet(a, dt, inp);
        a.cpuPlan ??= Math.random() < .08 ? rand(-.8, -.1) : rand(.3, 3.5) * (1.3 - a.skill);
        if (T.go && line - a.x < a.cpuPlan) inp.act = true;
      } else if (a.stage === 'aim') {
        a.cpuAngle ??= 45 + rand(-14, 14) * (1.3 - a.skill);
        if (Math.abs(a.angle - a.cpuAngle) < 4 && a.aimT > .3) { inp.act = true; a.cpuAngle = null; }
      }
    },
    phone(a) {
      if (a.stage === 'aim') return {action: 'THROW!', hot: true, feet: false, note: 'Watch the arrow on the TV. THROW near 45°.'};
      if (a.stage === 'run') return {action: 'PLANT', hot: line - a.x < 6, feet: true, note: 'Run, then PLANT before the red line.'};
      return {action: null, feet: false, note: a.foul ? 'Foul!' : 'Watch it fly…'};
    },
    draw(ctx, sc, s) {
      // Grass field with distance arcs, a runway strip per lane.
      ctx.fillStyle = '#3f8f4a';
      ctx.fillRect(0, sc.y0, W, H - sc.y0);
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      for (let m = 0; m < 160; m += 10) {
        const x = sc.toX(line + m);
        ctx.fillRect(x, sc.y0, 5 * sc.ppm, sc.laneH * sc.n + 40);
      }
      ctx.font = `800 24px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      for (let m = 10; m < 160; m += 10) ctx.fillText(m + ' m', sc.toX(line + m), sc.y0 + sc.laneH * sc.n + 28);
      ctx.textAlign = 'left';
      for (let lane = 0; lane < sc.n; lane++) {
        const y = sc.ground(lane);
        ctx.fillStyle = '#c8553d';
        ctx.fillRect(sc.toX(-10), y - sc.laneH * .3, (line + 10) * sc.ppm, sc.laneH * .42);
        ctx.fillStyle = '#ff3b3b';
        ctx.fillRect(sc.toX(line) - 3, y - sc.laneH * .3, 6, sc.laneH * .42);
      }
      this.drawBlimp(ctx, sc, s.blimp);
      const all = (s.old ?? []).concat(s.proj);
      for (const p of all) {
        if (!p.landed && p.x < 0) continue;
        const x = sc.toX(p.x);
        const y = sc.ground(p.lane) - p.h * sc.vs;
        const ang = p.landed ? .6 : -Math.atan2(p.vh * sc.vs / sc.ppm, p.vx);
        if (!p.landed) {
          ctx.strokeStyle = p.a.color;
          ctx.globalAlpha = .4;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - p.vx * .25 * sc.ppm, y + p.vh * .25 * sc.vs);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = '#e9e4da';
        ctx.fillRect(-38 * sc.size, -2.5, 76 * sc.size, 5);
        ctx.fillStyle = p.a.color;
        ctx.fillRect(-8 * sc.size, -4, 16 * sc.size, 8);
        ctx.fillStyle = '#555';
        ctx.beginPath();
        ctx.moveTo(38 * sc.size, -3);
        ctx.lineTo(48 * sc.size, 0);
        ctx.lineTo(38 * sc.size, 3);
        ctx.fill();
        ctx.restore();
        if (p.landed) Art.label(ctx, x, y - 40, p.a.name, p.a.color, {size: 18});
      }
      for (let lane = 0; lane < sc.n; lane++) {
        const a = T.athletes.find(o => o.lane === lane);
        if (!a) continue;
        let pose = poseFor(a);
        if (a.stage === 'aim') pose = {...pose, mode: 'throw', progress: 0, face: 'strain'};
        if (a.stage === 'thrown' && !a.flat) pose = {...pose, mode: a.throwT < .4 ? 'throw' : pose.mode, progress: Math.min(1, a.throwT * 4)};
        const {px, py} = drawAthlete(ctx, sc, a, pose);
        if (a.stage === 'run' || a.stage === 'aim') {
          // Javelin carried over the shoulder.
          ctx.save();
          ctx.translate(px - 6 * sc.size, py - 95 * sc.size);
          ctx.rotate(-(a.stage === 'aim' ? a.angle : 12) * Math.PI / 180);
          ctx.fillStyle = '#e9e4da';
          ctx.fillRect(-40 * sc.size, -2, 84 * sc.size, 4);
          ctx.restore();
        }
        if (a.stage === 'aim') this.dial(ctx, px + 30 * sc.size, py - 80 * sc.size, a.angle, sc.size);
        nameTag(ctx, sc, a, px, a.best !== null ? a.best.toFixed(1) + ' m' : '');
      }
    },
    dial(ctx, x, y, angle, s) {
      const r = 70 * s;
      ctx.lineWidth = 10 * s;
      ctx.strokeStyle = 'rgba(18,13,31,.6)';
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI / 2, 0);
      ctx.stroke();
      ctx.strokeStyle = '#7cf26b';
      ctx.beginPath();
      ctx.arc(x, y, r, -50 * Math.PI / 180, -38 * Math.PI / 180);
      ctx.stroke();
      ctx.strokeStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(x, y, r, -60 * Math.PI / 180, -30 * Math.PI / 180);
      ctx.stroke();
      ctx.strokeStyle = '#7cf26b';
      ctx.beginPath();
      ctx.arc(x, y, r, -50 * Math.PI / 180, -40 * Math.PI / 180);
      ctx.stroke();
      const rad = -angle * Math.PI / 180;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 6 * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(rad) * r * 1.15, y + Math.sin(rad) * r * 1.15);
      ctx.stroke();
    },
    drawBlimp(ctx, sc, b) {
      if (b.popped > 2.5) return;
      const x = sc.toX(b.x) + (b.popped ? b.popped * 300 : Math.sin(T.now * .5) * 20);
      const y = sc.ground(0) - b.h * sc.vs - (b.popped ? b.popped * 200 : 0);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(b.popped ? b.popped * 9 : 0);
      const s = Math.max(.6, sc.ppm / 25);
      ctx.scale(s * (b.popped ? Math.max(.2, 1 - b.popped * .4) : 1), s);
      ctx.fillStyle = '#ff8fd1';
      ctx.beginPath();
      ctx.ellipse(0, 0, 110, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c77dff';
      ctx.beginPath();
      ctx.moveTo(-100, 0);
      ctx.lineTo(-140, -30);
      ctx.lineTo(-140, 30);
      ctx.fill();
      ctx.fillStyle = '#3a2a55';
      ctx.fillRect(-26, 36, 52, 16);
      ctx.fillStyle = '#fff';
      ctx.font = `italic 900 30px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BONUS!', 0, 2);
      ctx.restore();
    },
    progress(a) { return a.best !== null ? clamp(a.best / 100, 0, 1) : clamp(a.x / line, 0, 1) * .2; },
    readout(a) { return a.best !== null ? a.best.toFixed(1) + ' m' : a.foul ? 'FOUL' : '—'; },
    status: s => `THROW ${s.attempt} OF 2`,
  };
}

function makeShot() {
  const fair = .62;
  return {
    id: 'shot', name: 'Shot Spin', kicker: 'FIELD · 2 THROWS', kind: 'field', units: 'distance',
    how: ['Mash LEFT / RIGHT to spin faster and faster', 'Tap RELEASE when the arrow points down the field (green)', 'Miss the green and it goes… somewhere else'],
    actionLabel: 'RELEASE', twists: ['lowgrav', 'bighead', 'noodle', 'wind'],
    vs: ppm => ppm * .65,
    init() {
      T.view = {L: -5, R: 26};
      for (const a of T.athletes) { resetAthlete(a); a.best = null; a.marks = []; a.spin = 0; a.ang = rand(0, 6.28); a.stage = 'spin'; }
      return {attempt: 1, proj: [], endAt: null, betweenAt: null};
    },
    update(dt, s) {
      for (const a of T.athletes) {
        const inp = a.inp;
        if (a.stage === 'spin') {
          for (const foot of inp.feet) {
            if (!T.go) { feet(a, {feet: [foot]}); continue; }
            if (a.stun > 0) continue;
            if (foot !== 3 && foot === a.lastFoot) {
              a.spin *= .5;
              a.stun = .3;
              a.stats.stumbles++;
              say(a, 'WOBBLE', '#ffd23f', 28);
              T.sound('stumble');
              a.lastFoot = 0;
            } else {
              a.lastFoot = foot === 3 ? 1 : foot;
              a.spin += (17 - a.spin) * .13;
            }
          }
          if (a.falseStart && T.go) { a.falseStart = false; a.stun = .8; a.dizzy = .8; }
          a.stun = Math.max(0, a.stun - dt);
          a.dizzy = Math.max(0, a.dizzy - dt);
          a.spin *= Math.exp(-.45 * dt);
          a.ang += a.spin * dt;
          if (a.spin > 2 && Math.random() < a.spin * dt * .4) T.sound('swing');
          a.spinT = (a.spinT ?? 0) + (T.go ? dt : 0);
          if ((inp.act && T.go && a.spinT > .2) || a.spinT > 7) {
            if (a.spinT > 7) say(a, 'OOPS, LET GO', '#ffd23f', 26);
            release(a, s);
          }
        } else {
          a.dizzy = Math.max(0, a.dizzy - dt);
          a.flat = Math.max(0, a.flat - dt);
        }
      }
      for (const p of s.proj) {
        if (p.landed) continue;
        p.t += dt;
        p.vh -= gravity() * dt;
        p.x += p.vx * dt;
        p.h += p.vh * dt;
        if (p.h <= 0) {
          p.h = 0;
          p.landed = true;
          const a = p.a;
          puff(p.lane, p.x, 0, '#7a5a3a', 12, 2.5);
          T.sound('thud');
          T.shake = 8;
          if (p.kind === 'fair') {
            const mark = p.x;
            a.marks.push(mark);
            a.best = Math.max(a.best ?? 0, mark);
            a.resultText = mark.toFixed(2) + ' m';
            say(a, mark.toFixed(2) + ' m', '#fff', 32);
            a.cheer = 2;
          } else if (p.kind === 'up') {
            a.flat = 1.6;
            a.dizzy = 2;
            say(a, 'BONK!', '#ff6b5e', 44);
            T.sound('bonk');
          }
          a.done = true;
        }
      }
      const far = Math.max(26, ...s.proj.filter(p => p.kind === 'fair').map(p => p.x + 6));
      setView(-5, far, 1.2);
      if (T.athletes.every(a => a.stage !== 'spin') && s.proj.every(p => p.landed) && s.betweenAt === null) s.betweenAt = T.goTime + 2;
      if (s.betweenAt !== null && T.goTime >= s.betweenAt) {
        if (s.attempt === 1) {
          s.attempt = 2;
          s.betweenAt = null;
          s.old = (s.old ?? []).concat(s.proj.filter(p => p.kind === 'fair'));
          s.proj = [];
          for (const a of T.athletes) {
            const keep = {best: a.best, marks: a.marks};
            resetAthlete(a);
            Object.assign(a, keep, {spin: 0, ang: rand(0, 6.28), stage: 'spin', spinT: 0});
          }
          startCountdown(false);
          shout('THROW 2', '#d4fa87', 120, 1);
        } else s.endAt = T.goTime;
      }
    },
    over: s => s.endAt !== null,
    rank() {
      return [...T.athletes].map(a => ({a, value: -(a.best ?? -1), text: a.best === null ? 'NO MARK' : a.best.toFixed(2) + ' m'}))
        .sort((p, q) => p.value - q.value);
    },
    cpu(a, dt, inp) {
      if (a.stage !== 'spin' || !T.go) return;
      a.cpuPlan ??= rand(1.6, 3.6);
      if (a.spinT < a.cpuPlan) cpuFeet(a, dt, inp);
      else {
        const d = Math.atan2(Math.sin(a.ang), Math.cos(a.ang));
        const slop = (1.2 - a.skill) * .5 + (Math.random() < .12 ? 1.5 : 0);
        a.cpuSlop ??= rand(-slop, slop);
        if (Math.abs(d - a.cpuSlop) < a.spin * .02 + .05) inp.act = true;
        else if (a.spinT > a.cpuPlan + 2) inp.act = true;
      }
    },
    phone(a) {
      if (a.stage === 'spin') return {action: 'RELEASE', hot: false, feet: true, footLabel: 'SPIN', note: 'Spin with LEFT / RIGHT. RELEASE when the arrow is in the green.'};
      return {action: null, feet: false, note: a.foul ? 'Foul!' : a.resultText || 'Watch it fly…'};
    },
    draw(ctx, sc, s) {
      ctx.fillStyle = '#3f8f4a';
      ctx.fillRect(0, sc.y0, W, H - sc.y0);
      ctx.font = `800 24px ${FONT}`;
      ctx.textAlign = 'center';
      for (let m = 0; m < 60; m += 5) {
        const x = sc.toX(m);
        ctx.fillStyle = 'rgba(255,255,255,.12)';
        ctx.fillRect(x - 1, sc.y0, 2, sc.laneH * sc.n);
        if (m) {
          ctx.fillStyle = 'rgba(255,255,255,.7)';
          ctx.fillText(m + ' m', x, sc.y0 + sc.laneH * sc.n + 28);
        }
      }
      ctx.textAlign = 'left';
      const all = (s.old ?? []).concat(s.proj);
      for (let lane = 0; lane < sc.n; lane++) {
        const a = T.athletes.find(o => o.lane === lane);
        const y = sc.ground(lane);
        const cx = sc.toX(0);
        ctx.fillStyle = '#9a9184';
        ctx.beginPath();
        ctx.ellipse(cx, y - 4, 54 * sc.size, 15 * sc.size, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.stroke();
        if (!a) continue;
        for (const m of a.marks) {
          const x = sc.toX(m);
          ctx.fillStyle = a.color;
          ctx.beginPath();
          ctx.arc(x, y - 4, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        let pose = poseFor(a);
        if (a.stage === 'spin' && a.flat <= 0) {
          const facing = Math.cos(a.ang) >= 0 ? 1 : -1;
          pose = {...pose, mode: 'spin', look: facing, face: a.spin > 10 ? 'strain' : a.dizzy ? 'dizzy' : 'happy', lean: Math.sin(a.ang) * .1};
        }
        const {px, py} = drawAthlete(ctx, sc, a, pose, 0);
        if (a.stage === 'spin') {
          // The aiming ring: green arc down the field, the arrow shows where it would go now.
          const r = 62 * sc.size;
          const ry = 20 * sc.size;
          ctx.lineWidth = 7;
          ctx.strokeStyle = 'rgba(18,13,31,.5)';
          ctx.beginPath();
          ctx.ellipse(px, py - 4, r, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#7cf26b';
          ctx.beginPath();
          ctx.ellipse(px, py - 4, r, ry, 0, -fair, fair);
          ctx.stroke();
          const ex = px + Math.cos(a.ang) * r * 1.25;
          const ey = py - 4 - Math.sin(a.ang) * ry * 1.25;
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(px, py - 4);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.fillStyle = '#4a4a4a';
          ctx.beginPath();
          ctx.arc(ex, ey, 9 * sc.size, 0, Math.PI * 2);
          ctx.fill();
          if (a.spin > 1) {
            ctx.strokeStyle = `rgba(255,255,255,${Math.min(.5, a.spin / 30)})`;
            ctx.lineWidth = 3;
            for (let k = 0; k < 3; k++) {
              ctx.beginPath();
              ctx.ellipse(px, py - 60 * sc.size, (34 + k * 8) * sc.size, 10 * sc.size, 0, a.ang + k, a.ang + k + 1.4);
              ctx.stroke();
            }
          }
        }
        nameTag(ctx, sc, a, px + 30 * sc.size, a.best !== null ? a.best.toFixed(2) + ' m' : '');
      }
      for (const p of all) {
        const x = sc.toX(p.x);
        const y = sc.ground(p.lane) - p.h * sc.vs;
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.beginPath();
        ctx.ellipse(x, sc.ground(p.lane), 10, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3d3d3d';
        ctx.beginPath();
        ctx.arc(x, y - 9 * sc.size, 10 * sc.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.a.color;
        ctx.beginPath();
        ctx.arc(x - 3, y - 12 * sc.size, 3.5 * sc.size, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    progress(a) { return a.best !== null ? clamp(a.best / 25, 0, 1) : clamp(a.spin / 17, 0, 1) * .3; },
    readout(a) { return a.best !== null ? a.best.toFixed(2) + ' m' : a.foul ? 'FOUL' : a.stage === 'spin' ? Math.round(a.spin * 9.5) + ' rpm' : '—'; },
    status: s => `THROW ${s.attempt} OF 2`,
  };

  function release(a, s) {
    a.stage = 'thrown';
    const d = Math.atan2(Math.sin(a.ang), Math.cos(a.ang));
    const power = 3 + a.spin * 1.2;
    const g = gravity();
    if (Math.abs(d) <= fair) {
      const dist = power * Math.cos(d * .7) * (has('wind') ? 1.08 : 1);
      // Pick the launch so the shot, released from 2 m up, lands exactly at dist.
      const vh = Math.sqrt(dist * g / Math.sin(1.4)) * Math.sin(.7);
      const tFlight = (vh + Math.sqrt(vh * vh + 2 * g * 2)) / g;
      s.proj.push({a, lane: a.lane, x: .4, h: 2, vx: (dist - .4) / tFlight, vh, kind: 'fair', t: 0, landed: false});
      T.sound('whoosh');
    } else if (d > fair && d < 2.4) {
      s.proj.push({a, lane: a.lane, x: .1, h: 2, vx: .15, vh: 9 + a.spin * .2, kind: 'up', t: 0, landed: false});
      a.foul = true;
      a.stats.fouls++;
      a.resultText = 'FOUL';
      say(a, 'STRAIGHT UP?!', '#ffd23f', 30);
      T.sound('whoosh');
    } else if (Math.abs(d) >= 2.4) {
      a.foul = true;
      a.stats.fouls++;
      a.stats.crowd = (a.stats.crowd ?? 0) + 1;
      a.resultText = 'FOUL';
      a.done = true;
      a.sad = 2.4;
      say(a, 'INTO THE CROWD!', '#ff6b5e', 30);
      shout('OW! MY NACHOS!', '#ffd23f', 80, 1.4);
      T.sound('whistle');
      T.hype = 1;
      T.buzz(a, [80, 50, 80]);
    } else {
      a.foul = true;
      a.stats.fouls++;
      a.resultText = 'FOUL';
      s.proj.push({a, lane: a.lane, x: .3, h: 1.4, vx: .8, vh: 0, kind: 'drop', t: 0, landed: false});
      say(a, 'THUD.', '#ffd23f', 30);
      a.sad = 2.4;
      T.buzz(a, [80, 50, 80]);
    }
  }
}

// ---------------------------------------------------------------- pole vault

function makeVault() {
  const box = 20;
  const bars = [3.9, 4.3, 4.7, 5.05, 5.35, 5.6, 5.8, 6.0];
  return {
    id: 'vault', name: 'Pole Vault Knockout', kicker: 'FIELD · LAST ONE FLYING', kind: 'field', units: 'height',
    how: ['Mash LEFT / RIGHT down the runway', 'Tap PLANT just before the box', 'Tap PUSH at the top. Miss the bar and you’re out!'],
    actionLabel: 'PLANT', twists: ['lowgrav', 'wind', 'bighead', 'noodle', 'butter'],
    vs: () => 34,
    init() {
      T.view = {L: -4, R: 32};
      for (const a of T.athletes) { resetAthlete(a); a.out = false; a.cleared = 0; a.bestH = 0; a.stage = 'run'; }
      return {round: 0, endAt: null, betweenAt: null, bar: bars[0]};
    },
    update(dt, s) {
      for (const a of T.athletes) {
        const inp = a.inp;
        if (a.out) { a.sad = Math.max(a.sad, .5); continue; }
        if (a.stage === 'run') {
          feet(a, inp);
          physics(a, dt);
          if (inp.act && T.go && a.stun <= 0) {
            const d = box - a.x;
            if (d < -.1) crash(a, 'BONK!');
            else {
              a.q1 = clamp(1 - Math.abs(d - .6) / 1.8, 0, 1);
              a.plantV = a.v;
              a.stage = 'rise';
              a.riseT = 0;
              a.q2 = 0;
              a.pushed = false;
              T.sound('boing');
            }
          } else if (a.x > box + .2) crash(a, 'FORGOT THE POLE');
        } else if (a.stage === 'rise') {
          a.riseT += dt / (has('lowgrav') ? 1.4 : 1);
          const p = clamp(a.riseT / 1.1, 0, 1);
          a.x = box - .4 + p * .9;
          a.h = Math.sin(p * Math.PI / 2) * (this.height(a) - 1.2) * .9;
          if (inp.act && !a.pushed && a.riseT > .1) {
            a.pushed = true;
            a.q2 = clamp(1 - Math.abs(p - .72) / .32, 0, 1);
            say(a, a.q2 > .8 ? 'PERFECT PUSH!' : a.q2 > .4 ? 'PUSH!' : 'MEH', a.q2 > .8 ? '#d4fa87' : '#fff', 26);
          }
          if (p >= 1) {
            a.vaultH = this.height(a);
            a.stage = 'fall';
            a.fallT = 0;
            a.made = a.vaultH >= s.bar + .02;
            a.bestH = Math.max(a.bestH, a.made ? s.bar : 0);
            a.lastH = a.vaultH;
            if (a.made) {
              a.cleared++;
              say(a, 'CLEARED!', '#7cf26b', 34);
              T.sound('ding');
              T.buzz(a, 40);
            } else {
              a.stats.bars = (a.stats.bars ?? 0) + 1;
              say(a, 'BAR DOWN!', '#ff6b5e', 34);
              T.sound('clonk');
              T.buzz(a, [80, 50, 80]);
            }
          }
        } else if (a.stage === 'fall') {
          a.fallT += dt;
          const p = clamp(a.fallT / .7, 0, 1);
          a.x = box + .5 + p * 2.6;
          a.h = Math.max(0, (a.vaultH - 1.2) * .9 * (1 - p * p) + (a.made ? .35 : .2));
          if (!a.made) a.tumble = .3;
          if (p >= 1) {
            a.stage = 'done';
            a.h = .35;
            if (a.made) a.cheer = 3; else { a.dizzy = 2.5; a.flat = 2; }
          }
        } else {
          a.dizzy = Math.max(0, a.dizzy - dt);
          a.flat = Math.max(0, a.flat - dt);
        }
      }
      setView(-4, 32, 1);
      const active = T.athletes.filter(a => !a.out);
      if (T.go && active.every(a => a.stage === 'done') && s.betweenAt === null) s.betweenAt = T.goTime + 1.8;
      if (T.go && T.goTime > 10) for (const a of active) if (a.stage === 'run') crash(a, 'TOO SLOW');
      if (s.betweenAt !== null && T.goTime >= s.betweenAt) {
        const made = active.filter(a => a.made);
        const failed = active.filter(a => !a.made);
        if (made.length) {
          for (const a of failed) { a.out = true; a.outRound = s.round; }
        } else {
          for (const a of failed) { a.out = true; a.outRound = s.round; }
        }
        const left = T.athletes.filter(a => !a.out);
        if (left.length <= 1 || s.round + 1 >= bars.length) {
          for (const a of left) a.outRound = s.round + 1;
          if (left.length === 1) shout(left[0].name + ' WINS!', left[0].color, 110, 1.6);
          s.endAt = T.goTime;
          return;
        }
        s.round++;
        s.bar = bars[s.round];
        s.betweenAt = null;
        for (const a of left) {
          const keep = {out: false, cleared: a.cleared, bestH: a.bestH, lastH: a.lastH};
          resetAthlete(a);
          Object.assign(a, keep, {stage: 'run'});
        }
        startCountdown(false);
        shout(`BAR UP: ${s.bar.toFixed(2)} m`, '#d4fa87', 100, 1.2);
      }
    },
    height(a) {
      return (2.1 + (a.plantV ?? 0) * .24 + a.q1 * .65 + a.q2 * 1.0) * (has('lowgrav') ? 1.2 : 1) * (has('wind') ? 1.03 : 1);
    },
    over: s => s.endAt !== null,
    rank() {
      return [...T.athletes].map(a => ({a, value: -((a.outRound ?? 0) * 100 + a.bestH * 10 + (a.lastH ?? 0) * .01),
        text: a.bestH ? `${a.bestH.toFixed(2)} m` : 'NO HEIGHT'})).sort((p, q) => p.value - q.value);
    },
    cpu(a, dt, inp) {
      if (a.out) return;
      if (a.stage === 'run') {
        cpuFeet(a, dt, inp);
        a.cpuPlan ??= Math.random() < .06 ? rand(-.4, -.15) : .6 + rand(-1, 1) * (1.4 - a.skill);
        if (T.go && box - a.x < a.cpuPlan) inp.act = true;
      } else if (a.stage === 'rise') {
        a.cpuPush ??= .72 + rand(-.3, .3) * (1.3 - a.skill);
        if (a.riseT / 1.1 >= a.cpuPush) { inp.act = true; a.cpuPush = null; }
      }
    },
    phone(a) {
      if (a.out) return {action: null, feet: false, note: 'Knocked out. Cheer on the rest!'};
      if (a.stage === 'run') return {action: 'PLANT', hot: box - a.x < 3.5, feet: true, note: 'Run, then PLANT just before the box.'};
      if (a.stage === 'rise') return {action: 'PUSH!', hot: true, feet: false, note: 'PUSH near the top!'};
      return {action: null, feet: false, note: a.made ? 'Cleared! Next bar coming.' : 'Bar down.'};
    },
    draw(ctx, sc, s) {
      Art.lanes(ctx, sc, {markEvery: 0});
      // The bar crosses every lane, like a long bar seen from the side.
      const barX = sc.toX(box + .5);
      const top = sc.ground(0) - s.bar * sc.vs;
      const bottom = sc.ground(sc.n - 1) - s.bar * sc.vs;
      for (let lane = 0; lane < sc.n; lane++) {
        const y = sc.ground(lane);
        ctx.fillStyle = '#3c78d8';
        ctx.beginPath();
        ctx.roundRect(sc.toX(box + 1), y - sc.laneH * .35, 4.5 * sc.ppm, sc.laneH * .45, 8);
        ctx.fill();
        ctx.fillStyle = '#444';
        ctx.fillRect(sc.toX(box) - 10, y - 6, 20, 8);
      }
      ctx.fillStyle = '#d9d9d9';
      ctx.fillRect(barX - 4, top - 10, 8, sc.ground(0) - top + 10);
      ctx.fillRect(barX - 4, bottom - 10, 8, sc.ground(sc.n - 1) - bottom + 10);
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(barX, top);
      ctx.lineTo(barX, bottom);
      ctx.stroke();
      Art.label(ctx, barX, top - 30, `BAR ${s.bar.toFixed(2)} m`, '#ffd23f', {size: 26});
      for (let lane = 0; lane < sc.n; lane++) {
        const a = T.athletes.find(o => o.lane === lane);
        if (!a) continue;
        let pose = poseFor(a);
        if (a.out) pose = {...pose, mode: 'sad', face: 'sad'};
        if (a.stage === 'rise') pose = {...pose, mode: 'hang', rot: -Math.min(Math.PI * .9, a.riseT * 2.6), face: 'strain', lift: a.h * sc.vs / sc.size};
        const {px, py} = drawAthlete(ctx, sc, a, pose);
        if (a.stage === 'run' || a.stage === 'rise') {
          ctx.strokeStyle = '#ffd23f';
          ctx.lineWidth = 5;
          ctx.beginPath();
          if (a.stage === 'run') {
            ctx.moveTo(px - 40 * sc.size, py - 100 * sc.size);
            ctx.lineTo(px + 120 * sc.size, py - 50 * sc.size);
          } else {
            const p = clamp(a.riseT / 1.1, 0, 1);
            const bx = sc.toX(box);
            ctx.moveTo(bx, py - 2);
            ctx.quadraticCurveTo(bx - 40 * (1 - p), py - a.h * sc.vs * .6, px, py - a.h * sc.vs - 60 * sc.size);
          }
          ctx.stroke();
        }
        if (a.stage === 'rise' && !a.pushed) {
          const p = clamp(a.riseT / 1.1, 0, 1);
          const r = 26 * sc.size;
          const cy = py - a.h * sc.vs - 150 * sc.size;
          ctx.lineWidth = 6;
          ctx.strokeStyle = 'rgba(18,13,31,.6)';
          ctx.beginPath();
          ctx.arc(px, cy, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = Math.abs(p - .72) < .12 ? '#7cf26b' : '#fff';
          ctx.beginPath();
          ctx.arc(px, cy, r, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#7cf26b';
          ctx.beginPath();
          ctx.arc(px, cy, r + 8, -Math.PI / 2 + .6 * Math.PI * 2, -Math.PI / 2 + .84 * Math.PI * 2);
          ctx.stroke();
        }
        nameTag(ctx, sc, a, a.out ? sc.toX(-1) : px, a.out ? 'OUT' : a.cleared ? `✓${a.cleared}` : '');
      }
    },
    progress(a) { return a.out ? 0 : clamp(a.cleared / 6, 0, 1); },
    readout(a) { return a.out ? `OUT · ${a.bestH ? a.bestH.toFixed(2) + ' m' : '—'}` : a.bestH ? a.bestH.toFixed(2) + ' m' : '—'; },
    status: s => `ROUND ${s.round + 1} · BAR ${s.bar.toFixed(2)} m`,
  };

  function crash(a, text) {
    a.stage = 'done';
    a.made = false;
    a.vaultH = 0;
    a.lastH = 0;
    a.stats.bars = (a.stats.bars ?? 0) + 1;
    a.v = 0;
    a.flat = 1.6;
    a.dizzy = 2;
    say(a, text, '#ff6b5e', 32);
    T.sound('bonk');
    T.buzz(a, [80, 50, 80]);
  }
}

// ---------------------------------------------------------------- the event list

const EVENTS = {
  dash: makeRace({
    id: 'dash', name: '100 m Dash', kicker: 'SPRINT', length: 100, maxTime: 26, dive: true, action: 'DIVE!',
    how: ['Mash LEFT / RIGHT, one after the other', 'Same foot twice = you trip', 'Tap DIVE in the last few metres. Too early = faceplant!'],
    twists: ['wind', 'bighead', 'butter', 'noodle', 'lowgrav'],
  }),
  hurdles: makeRace({
    id: 'hurdles', name: '110 m Hurdles', kicker: 'HURDLES', length: 110, maxTime: 30, hurdleEvery: 9.14, hurdleStart: 13.72, action: 'JUMP',
    how: ['Mash LEFT / RIGHT to run', 'Tap JUMP just before each hurdle', 'Clip one and it goes flying (and so do you)'],
    twists: ['bananas', 'lowgrav', 'wind', 'bighead', 'butter', 'noodle'],
  }),
  long: makeLongJump(),
  javelin: makeJavelin(),
  shot: makeShot(),
  vault: makeVault(),
  steeple: makeRace({
    id: 'steeple', name: 'Goose Steeplechase', kicker: 'GRAND FINALE · DOUBLE POINTS', length: 220, maxTime: 45, hurdleEvery: 24, hurdleStart: 20,
    pits: [68, 140, 188], finale: true, action: 'JUMP',
    how: ['Mash LEFT / RIGHT. JUMP the big yellow barriers', 'Jump late at the water pits or SPLASH', 'There is a goose. Do not let the goose catch you.'],
    twists: [],
  }),
};

const MIDDLE_EVENTS = ['hurdles', 'long', 'javelin', 'shot', 'vault'];

function meetProgram(length) {
  if (length === 'full') return ['dash', 'hurdles', 'long', 'javelin', 'shot', 'vault', 'steeple'];
  const middle = [...MIDDLE_EVENTS].sort(() => Math.random() - .5).slice(0, 2);
  middle.sort((p, q) => MIDDLE_EVENTS.indexOf(p) - MIDDLE_EVENTS.indexOf(q));
  return ['dash', ...middle, 'steeple'];
}

function rollTwist(event, index) {
  if (event.finale) return TWISTS.goose;
  if (index === 0 || !event.twists.length || Math.random() < .2) return null;
  return TWISTS[pick(event.twists)];
}
