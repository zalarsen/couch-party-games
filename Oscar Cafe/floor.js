// The café floor on the shared screen: baristas, guests, fosters and guide arrows.
// game.js calls sync() whenever the simulation changes (about 20 times a second) and
// frame() on every animation frame, so walking is interpolated between simulation steps
// and painted with transforms only.
const ns = 'http://www.w3.org/2000/svg';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const crewOffsets = [[-2.4, 0], [2.4, 3.2], [-4.6, 5.4], [4.6, -1.6]];
const guestSlots = 5;

function node(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function staffSprite(href) {
  const sprite = document.createElementNS(ns, 'svg');
  sprite.setAttribute('viewBox', '0 0 80 104');
  sprite.setAttribute('aria-hidden', 'true');
  const art = document.createElementNS(ns, 'use');
  art.setAttribute('href', href);
  sprite.append(art);
  return sprite;
}

// Where each piece of café decor sits on the floor, in percent of the floor box.
// Anchored at the bottom centre of each piece.
const decorSpots = [[3.5, 54], [52.5, 97], [96.5, 74], [27, 21], [29, 14], [53.5, 21], [96.5, 50], [75.5, 21], [3.5, 38], [57, 80], [21.5, 15], [96.5, 33]];

export function createFloor({floor, crewLayer, guestLayer, fosterLayer, guideLayer, stations, markerTop, recipeArt, catArt, staffHref, decor = [],
  cafeArt = '', cafeProps = () => []}) {
  let width = floor.clientWidth || 1;
  let height = floor.clientHeight || 1;
  let pawnWidth = 60;
  const measure = () => {
    width = floor.clientWidth || width;
    height = floor.clientHeight || height;
    pawnWidth = actors[0]?.pawn.offsetWidth || pawnWidth;
  };
  new ResizeObserver(measure).observe(floor);

  const actors = [0, 1, 2, 3].map(player => {
    const pawn = node('div', 'floor-worker worker-' + player);
    pawn.setAttribute('role', 'img');
    const bob = node('div', 'worker-bob');
    const face = node('div', 'worker-face');
    face.append(staffSprite(staffHref));
    bob.append(face);
    const badge = node('span', 'worker-number', String(player + 1));
    const hat = node('span', 'worker-hat');
    face.append(hat);
    const carried = node('span', 'carried');
    const pips = node('span', 'work-pips');
    const emote = node('span', 'worker-emote');
    // A live peek at the minigame on that player's phone.
    const peek = node('div', 'work-peek');
    const bar = node('div', 'peek-bar');
    const zone = node('span', 'peek-zone');
    const fill = node('span', 'peek-fill');
    bar.append(zone, fill);
    const grid = node('div', 'peek-grid');
    const marks = node('span', 'peek-marks');
    peek.append(bar, grid, marks);
    peek.hidden = true;
    pawn.append(bob, badge, carried, pips, emote, peek);
    crewLayer.append(pawn);
    return {pawn, bob, face, hat, carried, pips, emote, peek, bar, zone, fill, grid, marks, peekData: null, working: false,
      x: null, y: null, prevX: null, prevY: null,
      phase: 0, amp: 0, facing: 1, faceNow: 1, z: -1, moving: false, emoteTimer: 0};
  });

  const guides = [0, 1, 2, 3].map(player => {
    const guide = node('div', 'floor-guide guide-' + player);
    guide.append(node('span', 'guide-chevron'), node('b', '', String(player + 1)));
    guide.hidden = true;
    guideLayer.append(guide);
    return guide;
  });

  const guests = new Map();
  const fosters = new Map();
  let lastFrame = performance.now();

  // Remember where everyone was before the next simulation step, for interpolation.
  function capture(crew) {
    crew.forEach((worker, player) => {
      const actor = actors[player];
      actor.prevX = worker.x;
      actor.prevY = worker.y;
    });
  }

  function frame(crew, alpha) {
    const now = performance.now();
    const dt = Math.min(.1, (now - lastFrame) / 1000);
    lastFrame = now;
    const still = reducedMotion.matches;
    crew.forEach((worker, player) => {
      const actor = actors[player];
      const [ox, oy] = crewOffsets[player];
      const fromX = actor.prevX ?? worker.x;
      const fromY = actor.prevY ?? worker.y;
      const x = fromX + (worker.x - fromX) * alpha + ox;
      const y = fromY + (worker.y - fromY) * alpha + oy;
      const px = x / 100 * width;
      const py = y / 100 * height;
      const travelled = actor.x === null ? 0 : Math.hypot(px - actor.x, py - actor.y);
      actor.x = px;
      actor.y = py;
      actor.pawn.style.transform = `translate3d(${(px - pawnWidth / 2).toFixed(1)}px,${(py - pawnWidth * 1.06).toFixed(1)}px,0)`;
      const z = 10 + Math.round(y);
      if (z !== actor.z) {
        actor.z = z;
        actor.pawn.style.zIndex = String(z);
      }
      const walking = actor.moving && travelled > .05;
      actor.amp += ((walking ? 1 : 0) - actor.amp) * Math.min(1, dt * 12);
      actor.phase += travelled * 2.1 / Math.max(24, pawnWidth);
      actor.faceNow += (actor.facing - actor.faceNow) * (still ? 1 : Math.min(1, dt * 16));
      if (still) {
        actor.bob.style.transform = '';
      } else {
        const lift = Math.abs(Math.sin(actor.phase)) * 7 * actor.amp;
        const tilt = Math.sin(actor.phase) * 6 * actor.amp;
        actor.bob.style.transform = `translateY(${(-lift).toFixed(2)}%) rotate(${tilt.toFixed(2)}deg)`;
      }
      const data = actor.peekData;
      if (data && (data.run ? !data.loop && now - data.received > data.run + 600 : now - data.received > 3200)) showPeek(player, null);
      else if (actor.peekData?.run) {
        const data = actor.peekData;
        const elapsed = now - data.received + (data.offset ?? 0);
        const cycle = data.loop ? (elapsed % data.run) / data.run : Math.min(1, elapsed / data.run);
        const progress = data.bounce ? (cycle < .5 ? cycle * 2 : 2 - cycle * 2) : cycle;
        actor.fill.style.transform = `scaleX(${progress.toFixed(4)})`;
        const inside = progress >= data.zone[0] && progress <= data.zone[1];
        actor.bar.classList.toggle('in-zone', inside);
      }
      const flip = Math.abs(actor.faceNow) < .12 ? Math.sign(actor.faceNow || 1) * .12 : actor.faceNow;
      actor.face.style.transform = `scaleX(${flip.toFixed(3)})`;
    });
  }

  // value: {kind, run?, loop?, offset?, fill?, zone?, cells?, path?, walls?, end?, icon?, marks?}
  function showPeek(player, value) {
    const actor = actors[player];
    if (!actor) return;
    if (!value || !actor.working) {
      actor.peekData = null;
      actor.peek.hidden = true;
      return;
    }
    actor.peekData = {...value, received: performance.now()};
    actor.peek.hidden = false;
    actor.peek.dataset.kind = value.kind;
    const meter = Array.isArray(value.zone);
    actor.bar.hidden = !meter;
    if (meter) {
      actor.zone.style.left = (value.zone[0] * 100).toFixed(1) + '%';
      actor.zone.style.width = ((value.zone[1] - value.zone[0]) * 100).toFixed(1) + '%';
      if (!value.run) {
        actor.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, value.fill ?? 0)).toFixed(4)})`;
        const fill = value.fill ?? 0;
        actor.bar.classList.toggle('in-zone', fill >= value.zone[0] && fill <= value.zone[1]);
      }
    }
    const trail = Array.isArray(value.path);
    const dots = Array.isArray(value.cells);
    actor.grid.hidden = !trail && !dots;
    if (trail || dots) {
      const size = trail ? 4 : 3;
      actor.grid.style.setProperty('--size', String(size));
      const cells = Array.from({length: size * size}, (_, cell) => {
        const el = node('i');
        if (trail && value.walls?.includes(cell)) el.className = 'wall';
        else if (trail && cell === value.path.at(-1)) { el.className = 'head'; el.textContent = value.icon ?? '•'; }
        else if (trail && value.path.includes(cell)) el.className = 'path';
        else if (trail && cell === value.end) { el.className = 'end'; el.textContent = '⚑'; }
        else if (dots && value.cells.includes(cell)) el.className = 'dot';
        return el;
      });
      actor.grid.replaceChildren(...cells);
    }
    actor.marks.textContent = value.marks ?? '';
    actor.marks.hidden = !value.marks;
  }

  function placeGuide(guide, station, player, live) {
    const spot = stations[station];
    guide.hidden = !live;
    if (!live) return;
    const top = markerTop(station);
    guide.style.left = spot.x + (player % 2 ? 1.6 : -1.6) + '%';
    guide.style.top = top - 9 + '%';
  }

  // view: {active, paused, crew: [{label, fur, station, moving, facing, carried, ready, steps, step, guide, needsHelp}], guests, fosters}
  function sync(view) {
    view.crew.forEach((member, player) => {
      const actor = actors[player];
      actor.pawn.hidden = false;
      actor.moving = member.moving && view.active && !view.paused;
      actor.facing = member.facing ?? 1;
      actor.pawn.style.setProperty('--cat-fur', member.fur);
      actor.pawn.style.setProperty('--player-accent', member.accent ?? member.fur);
      actor.pawn.classList.toggle('walking', actor.moving);
      actor.pawn.classList.toggle('working', !!member.working);
      actor.pawn.setAttribute('aria-label', member.label);
      if (actor.hat.textContent !== (member.hat ?? '')) actor.hat.textContent = member.hat ?? '';
      const carried = member.carried ?? '';
      if (actor.carried.dataset.icon !== carried) {
        actor.carried.dataset.icon = carried;
        actor.carried.replaceChildren(...(carried ? [recipeArt(carried)] : []));
        actor.carried.classList.toggle('ready', !!member.ready);
        if (carried) {
          actor.carried.classList.remove('pop');
          void actor.carried.offsetWidth;
          actor.carried.classList.add('pop');
        }
      }
      const pipsKey = member.steps > 1 ? member.step + '/' + member.steps : '';
      if (actor.pips.dataset.key !== pipsKey) {
        const grew = Number(actor.pips.dataset.step ?? -1) < member.step;
        actor.pips.dataset.key = pipsKey;
        actor.pips.dataset.step = String(member.step ?? 0);
        actor.pips.replaceChildren(...Array.from({length: pipsKey ? member.steps : 0}, (_, index) =>
          node('i', index < member.step ? 'done' + (grew && index === member.step - 1 ? ' fresh' : '') : '')));
      }
      actor.pawn.classList.toggle('needs-help', !!member.needsHelp);
      actor.working = !!member.working;
      if (!actor.working && actor.peekData) showPeek(player, null);
      placeGuide(guides[player], member.guide, player, !!member.guide && view.active && !view.paused);
      guides[player].style.setProperty('--player-accent', member.fur);
      guides[player].classList.toggle('team', !!member.guideTeam);
    });
    for (let player = view.crew.length; player < actors.length; player++) {
      actors[player].pawn.hidden = true;
      guides[player].hidden = true;
    }
    syncGuests(view.guests);
    syncFosters(view.fosters);
    syncDecor(view.decor ?? []);
    if (view.stage) syncStage(view.stage);
  }

  // Renovations and installed upgrades, drawn under everyone on the floor.
  const artLayer = node('div', 'floor-art');
  artLayer.innerHTML = cafeArt;
  floor.prepend(artLayer);
  let stageKey = '';
  function syncStage({renovations = [], upgrades = []}) {
    const reno = renovations.join(' ');
    const props = cafeProps(upgrades).join(' ');
    if (stageKey === reno + '|' + props) return;
    const before = new Set((floor.dataset.reno ?? '').split(' ').concat((floor.dataset.props ?? '').split(' ')));
    stageKey = reno + '|' + props;
    floor.dataset.reno = reno;
    floor.dataset.props = props;
    // Something new in the café gets a short sparkle (not on the first paint).
    if (before.size > 1) {
      for (const id of [...renovations.map(id => 'reno-' + id), ...cafeProps(upgrades).map(id => 'prop-' + id)]) {
        if (before.has(id.replace(/^(reno|prop)-/, ''))) continue;
        artLayer.querySelector('.' + id)?.classList.add('fresh');
      }
    }
  }

  const decorLayer = node('div', 'floor-decor');
  decorLayer.setAttribute('aria-hidden', 'true');
  floor.append(decorLayer);
  let decorKey = '';
  function syncDecor(placed) {
    const key = placed.join(',');
    if (key === decorKey) return;
    const fresh = decorKey !== '' || placed.length === 0 ? placed.filter(id => !decorKey.split(',').includes(String(id))) : [];
    decorKey = key;
    decorLayer.replaceChildren(...placed.filter(id => decor[id]).map(id => {
      const [x, y] = decorSpots[id] ?? [50, 50];
      const piece = node('span', 'decor-piece' + (fresh.includes(id) ? ' placed' : ''), decor[id].icon);
      piece.title = decor[id].name;
      piece.style.left = x + '%';
      piece.style.top = y + '%';
      piece.style.zIndex = String(10 + Math.round(y));
      return piece;
    }));
  }

  function syncGuests(list) {
    const seen = new Set();
    list.forEach((guest, slot) => {
      seen.add(guest.id);
      let entry = guests.get(guest.id);
      if (!entry) {
        const el = node('div', 'floor-guest ' + guest.coat + (guest.vip ? ' vip' : '') + (guest.honor ? ' honor' : '') + (guest.visitor ? ' visitor' : ''));
        const sprite = document.createElement('img');
        sprite.src = catArt(guest.coat);
        sprite.alt = '';
        const bubble = node('span', 'guest-bubble');
        bubble.append(recipeArt(guest.icon));
        el.append(sprite, bubble);
        if (guest.tag) el.append(node('b', 'guest-tag', guest.tag));
        guestLayer.append(el);
        entry = {el, bubble};
        guests.set(guest.id, entry);
      }
      const x = 54 + (slot % guestSlots) * 8.6;
      entry.el.style.left = x + '%';
      entry.el.style.top = 56 + (slot % 2) * 2.4 + '%';
      entry.el.style.zIndex = String(10 + Math.round(64 + (slot % 2) * 2.4));
      entry.bubble.style.setProperty('--patience', guest.patience.toFixed(3));
      entry.el.classList.toggle('urgent', guest.urgent);
      entry.el.classList.toggle('claimed', guest.claimed);
    });
    for (const [id, entry] of guests) {
      if (seen.has(id)) continue;
      guests.delete(id);
      entry.el.classList.add(entry.served ? 'served' : 'leaving');
      setTimeout(() => entry.el.remove(), 900);
    }
  }

  function syncFosters(list) {
    const seen = new Set();
    for (const cat of list) {
      seen.add(cat.id);
      let entry = fosters.get(cat.id);
      if (!entry) {
        const el = node('div', 'floor-foster ' + cat.coat);
        const needs = node('span', 'foster-needs');
        const sprite = document.createElement('img');
        sprite.src = catArt(cat.coat);
        sprite.alt = '';
        const name = node('span', 'foster-name', cat.name);
        const hearts = node('span', 'foster-hearts');
        el.append(needs, sprite, name, hearts);
        fosterLayer.append(el);
        entry = {el, needs, hearts};
        fosters.set(cat.id, entry);
      }
      const needs = cat.ready ? '♥' : (cat.hungry ? '🐟' : '') + (cat.bored ? '🧶' : '');
      if (entry.needs.textContent !== needs) entry.needs.textContent = needs;
      entry.needs.classList.toggle('ready', cat.ready);
      const hearts = '♥'.repeat(cat.trust) + '♡'.repeat(3 - cat.trust);
      if (entry.hearts.textContent !== hearts) entry.hearts.textContent = hearts;
      entry.el.classList.toggle('ready', cat.ready);
    }
    for (const [id, entry] of fosters) {
      if (seen.has(id)) continue;
      fosters.delete(id);
      entry.el.classList.add(entry.adopted ? 'adopted' : 'leaving');
      setTimeout(() => entry.el.remove(), 1100);
    }
  }

  function retrigger(el, className) {
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
  }

  return {
    capture, frame, sync, measure, peek: showPeek,
    // A short reaction above a barista's head: 'good', 'great' or 'miss'.
    emote(player, text, kind = 'good') {
      const actor = actors[player];
      if (!actor) return;
      actor.emote.textContent = text;
      actor.emote.className = 'worker-emote ' + kind;
      retrigger(actor.emote, 'show');
      retrigger(actor.pawn, kind === 'miss' ? 'shake' : 'hop');
    },
    guestServed(id) {
      const entry = guests.get(id);
      if (entry) entry.served = true;
    },
    fosterCared(id, kind) {
      const entry = fosters.get(id);
      if (!entry) return;
      if (kind === 'adopt') entry.adopted = true;
      else retrigger(entry.el, 'cared');
    },
    clear() {
      for (const entry of guests.values()) entry.el.remove();
      for (const entry of fosters.values()) entry.el.remove();
      guests.clear();
      fosters.clear();
    },
  };
}
