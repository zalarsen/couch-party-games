'use strict';
// Synergize engine, step 1: four characters, platforming feel, character-vs-character stomps,
// checkpoints and the seat roster. Pure and deterministic: no DOM, no clock, no randomness.
// World units are pixels (y grows downward). The game feeds input with setInput and calls step(s, dt).
(() => {
  const CHARS = [
    {id: 'spring', name: 'Spring', color: '#ff6fa8', dark: '#b8336f', w: 34, h: 58, icon: 'coil'},
    {id: 'builder', name: 'Builder', color: '#ff9a3c', dark: '#b8610f', w: 44, h: 50, icon: 'hammer'},
    {id: 'heavy', name: 'Heavy', color: '#4f9bff', dark: '#1f5bb8', w: 60, h: 56, icon: 'block'},
    {id: 'scout', name: 'Scout', color: '#43d68a', dark: '#16874f', w: 34, h: 42, icon: 'eye'},
  ];
  const T = {
    run: 300, accel: 2600, air: 1700, drag: 3200,
    grav: 2000, fall: 1200, jump: 800, cut: 3,      // cut: gravity multiplier while rising with jump released
    coyote: .12, buffer: .12, stompV: 260, bounce: 380, bounceHigh: 700, abilityCd: .35,
    sub: 1 / 120, tol: 10, takeover: 15,
  };

  // One plain test arena: ground, a pit, stepped platforms, a wall to hop over.
  function arena() {
    return {
      w: 2400, h: 720, fall: 820,
      solids: [
        {x: 0, y: 620, w: 900, h: 100}, {x: 1080, y: 620, w: 1320, h: 100},
        {x: 300, y: 500, w: 170, h: 20}, {x: 540, y: 400, w: 170, h: 20},
        {x: 1280, y: 500, w: 200, h: 20}, {x: 1540, y: 400, w: 170, h: 20},
        {x: 1860, y: 480, w: 44, h: 140},
      ],
      spawn: {x: 90, y: 620},
      checkpoints: [{x: 1180, y: 620}],
    };
  }

  function newChar(i, spawn) {
    const d = CHARS[i];
    return {
      i, id: d.id, w: d.w, h: d.h, x: spawn.x + i * 70, y: spawn.y - d.h, vx: 0, vy: 0, face: 1,
      ground: false, on: -1, coyote: 0, buffer: 0, prevJump: false, prevAbility: false, cd: 0, dx: 0,
      active: true, input: {x: 0, jump: false, ability: false},
    };
  }

  function create(world = arena()) {
    const s = {world, t: 0, cp: {...world.spawn}, events: [], chars: []};
    for (let i = 0; i < 4; i++) s.chars.push(newChar(i, world.spawn));
    return s;
  }

  function setInput(s, i, {x = 0, jump = false, ability = false} = {}) {
    s.chars[i].input = {x: Math.max(-1, Math.min(1, Number(x) || 0)), jump: Boolean(jump), ability: Boolean(ability)};
  }

  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  function respawn(s, c) {
    c.x = s.cp.x + (c.i - 1.5) * 60 - c.w / 2; c.y = s.cp.y - c.h - 2;
    c.vx = c.vy = 0; c.on = -1; c.ground = false; c.buffer = 0;
    s.events.push({t: 'respawn', i: c.i});
  }

  function sub(s, h) {
    const w = s.world;
    for (const c of s.chars) {
      const inp = c.active ? c.input : {x: 0, jump: false, ability: false};
      const wasGround = c.ground;
      // horizontal
      const target = inp.x * T.run;
      const rate = inp.x ? (wasGround ? T.accel : T.air) : (wasGround ? T.drag : T.air * .5);
      c.vx = c.vx < target ? Math.min(target, c.vx + rate * h) : Math.max(target, c.vx - rate * h);
      if (inp.x) c.face = Math.sign(inp.x);
      // jump: coyote time + input buffer
      c.coyote = wasGround ? T.coyote : Math.max(0, c.coyote - h);
      c.buffer = Math.max(0, c.buffer - h);
      if (inp.jump && !c.prevJump) c.buffer = T.buffer;
      c.prevJump = inp.jump;
      if (c.buffer > 0 && c.coyote > 0) {
        c.vy = -T.jump; c.buffer = c.coyote = 0; c.on = -1;
        s.events.push({t: 'jump', i: c.i});
      }
      // placeholder ability: a visible pop; real abilities come in step 2
      c.cd = Math.max(0, c.cd - h);
      if (inp.ability && !c.prevAbility && c.cd <= 0) {
        c.cd = T.abilityCd;
        s.events.push({t: 'ability', i: c.i, x: c.x + c.w / 2, y: c.y});
      }
      c.prevAbility = inp.ability;
      c.vy = Math.min(T.fall, c.vy + T.grav * (c.vy < 0 && !inp.jump ? T.cut : 1) * h);

      // x move: solids block, characters never do. A rider is carried by whoever it stands on.
      const x0 = c.x;
      c.x += c.vx * h + (c.on >= 0 ? s.chars[c.on].dx : 0);
      c.x = Math.max(0, Math.min(w.w - c.w, c.x));
      for (const o of w.solids) {
        if (!hit(c, o)) continue;
        if (c.x + c.w / 2 < o.x + o.w / 2) c.x = o.x - c.w; else c.x = o.x + o.w;
        c.vx = 0;
      }
      c.dx = c.x - x0;

      // y move
      const bottom0 = c.y + c.h, impact = c.vy;
      c.y += c.vy * h;
      c.ground = false; c.on = -1;
      for (const o of w.solids) {
        if (!hit(c, o)) continue;
        if (c.vy > 0) { c.y = o.y - c.h; c.ground = true; } else c.y = o.y + o.h;
        c.vy = 0;
      }
      // other characters are one-way platforms from above
      if (c.vy >= 0 && !c.ground) {
        for (const o of s.chars) {
          if (o === c || c.x + c.w - 4 <= o.x || c.x + 4 >= o.x + o.w) continue;
          if (bottom0 > o.y + T.tol || c.y + c.h < o.y) continue;
          c.y = o.y - c.h;
          if (impact - o.vy > T.stompV) {
            c.vy = -(inp.jump ? T.bounceHigh : T.bounce);
            s.events.push({t: 'stomp', i: c.i, on: o.i, v: impact});
          } else { c.vy = Math.max(0, o.vy); c.ground = true; c.on = o.i; }
          break;
        }
      }
      if (!wasGround && c.ground && impact > 200) s.events.push({t: 'land', i: c.i, v: impact});

      if (c.y > w.fall) respawn(s, c);
      if (c.active) for (const cp of w.checkpoints) {
        if (c.x > cp.x && s.cp !== cp) { s.cp = cp; s.events.push({t: 'checkpoint', i: c.i}); }
      }
    }
    s.t += h;
  }

  // Advance by dt seconds; returns the events that happened.
  function step(s, dt) {
    s.events = [];
    const n = Math.max(1, Math.ceil(dt / T.sub - 1e-9)), h = dt / n;
    for (let k = 0; k < n; k++) sub(s, h);
    return s.events;
  }

  // ---- seats: which player (a phone slot, pad or keyboard) drives which character ----
  const roster = () => ({seats: [null, null, null, null]});
  const seatOf = (r, key) => r.seats.findIndex(x => x?.key === key);
  // Returns the character index for this player, or -1 when all four are taken. Rejoining keeps the same character.
  function join(r, key, now = 0) {
    let i = seatOf(r, key);
    if (i < 0) i = r.seats.indexOf(null);
    if (i < 0) {   // no free character: take over the one dropped longest, once it has been gone a while
      let best = -1;
      r.seats.forEach((x, n) => { if (x.state === 'dropped' && now - x.at >= T.takeover && (best < 0 || x.at < r.seats[best].at)) best = n; });
      i = best;
      if (i >= 0) r.seats[i] = null;
    }
    if (i < 0) return -1;
    const seat = r.seats[i] ??= {key, state: 'on', name: '', at: now};
    seat.state = 'on';
    return i;
  }
  function drop(r, key, now = 0) {
    const seat = r.seats[seatOf(r, key)];
    if (seat && seat.state === 'on') { seat.state = 'dropped'; seat.at = now; }
  }
  function leave(r, key) { const i = seatOf(r, key); if (i >= 0) r.seats[i] = null; }

  const api = {CHARS, T, arena, create, setInput, step, roster, join, drop, leave, seatOf};
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.synergize = api;
})();
