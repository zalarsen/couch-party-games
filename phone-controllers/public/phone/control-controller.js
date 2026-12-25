/* Control Room. "Phone screens": you walk the park in first person on the phone, under see-through
   controls. "Split screen": the TV has your view and the phone holds your map, plan and lever codes. */
export async function installControlPhone({sticks, actions, setActionLabel, publish}) {
  const version = new URL(import.meta.url).search;
  for (const path of ['../Paradox/three.min.js', '../Control%20Room/maps.js', '../Control%20Room/sim.js', '../Control%20Room/art.js']) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL(path, import.meta.url).href + version;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Could not load ' + path));
      document.head.append(script);
    });
  }
  const sim = window.controlSim;
  const style = document.createElement('style');
  style.textContent = `
    body[data-game="control"] { --base: #14213a; --panel: #243456; --edge: #5a75a8; --accent: #ffd166; }
    body[data-game="control"] .controller-viewport { isolation: isolate; }
    body[data-game="control"] main { position: relative; z-index: 1; max-width: none; }
    body[data-game="control"] #controls { grid-template-columns: 1fr 1.5fr 1fr; grid-template-rows: minmax(0, 1fr) auto; }
    body[data-game="control"] #movement { grid-area: 2 / 1; align-self: end; }
    body[data-game="control"] #aim { grid-area: 2 / 3; align-self: end; }
    body[data-game="control"] #actions { grid-area: 2 / 2; align-self: end; --face-size: clamp(46px, min(8cqw, calc(var(--play-height) / 4)), 84px); }
    body[data-game="control"] :is(#movement, #aim) .stick { width: min(100%, calc(var(--play-height) * .55)); }
    body[data-game="control"] #face-buttons { display: flex; justify-content: center; align-items: end; gap: 8px; width: auto; height: auto; aspect-ratio: auto; }
    body[data-game="control"] #face-buttons::before { display: none; }
    body[data-game="control"] #face-buttons .action { width: var(--face-size); height: var(--face-size); }
    body[data-game="control"] #face-buttons [data-action="0"] { --face-color: #ff6b6b; }
    body[data-game="control"] #face-buttons [data-action="1"] { --face-color: #6bb6ff; }
    body[data-game="control"] #face-buttons [data-action="2"] { --face-color: #ffd93d; }
    body[data-game="control"] #face-buttons [data-action="3"] { --face-color: #a7efad; }
    #control-scene { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; touch-action: none; }
    #dossier { grid-area: 1 / 1 / 2 / 4; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: start; gap: 8px; margin: 0; width: 100%; min-height: 0; pointer-events: none; font-weight: 800; }
    #plan { justify-self: start; padding: 4px 10px; border-radius: 10px; background: #14162bcc; }
    #plan h2 { margin: 0; font-size: .85rem; color: #ffd166; }
    #plan ol { margin: 2px 0 0; padding-left: 1.2em; font-size: .75rem; color: #a9a6d6; }
    #plan li.done { text-decoration: line-through; }
    #plan li.now { color: #fff; font-size: .95rem; }
    #way { display: grid; justify-items: center; min-width: 4.5rem; text-shadow: 0 1px 5px #000; }
    #way i { width: 34px; height: 40px; background: #ffe066; clip-path: polygon(50% 0, 100% 55%, 66% 55%, 66% 100%, 34% 100%, 34% 55%, 0 55%); }
    #side { justify-self: end; display: grid; justify-items: end; gap: 4px; min-width: 0; text-align: right; text-shadow: 0 1px 5px #000; }
    #side p { margin: 0; }
    #side canvas { width: min(100%, calc(var(--play-height) * .5)); aspect-ratio: 16 / 11; }
    #levers { display: flex; justify-content: flex-end; align-items: center; gap: 4px; flex-wrap: wrap; }
    #levers b { padding: 3px 9px; border-radius: 6px; color: #14162b; font-size: .9rem; text-shadow: none; }
    /* Split screen: the map is the main event. */
    body[data-game="control"] .controller-viewport:not(.immersive) #dossier { grid-template-columns: minmax(0, 1fr) 0 minmax(0, 1.3fr); }
    .immersive .stick { opacity: .4; } .immersive .stick.active { opacity: .7; }
    .immersive #face-buttons .action { opacity: .7; } .immersive #face-buttons .action.held { opacity: 1; }
    .immersive #side canvas { opacity: .8; width: min(100%, calc(var(--play-height) * .36)); }
    .immersive .stick-group b, .immersive header h1 { visibility: hidden; }
    .immersive :is(header, .controller-footer) { text-shadow: 0 1px 4px #000; }
  `;
  document.head.append(style);

  const element = (tag, id) => Object.assign(document.createElement(tag), id ? {id} : {});
  const controls = document.getElementById('controls');
  const viewport = document.querySelector('.controller-viewport');
  const scene = element('canvas', 'control-scene');
  scene.setAttribute('aria-label', 'Your view of the park');
  scene.hidden = true;
  viewport.prepend(scene);
  const root = element('figure', 'dossier'), plan = element('div', 'plan'), title = element('h2'), steps = element('ol'),
    way = element('div', 'way'), arrow = element('i'), far = element('span'),
    side = element('div', 'side'), clock = element('p'), map = element('canvas'), levers = element('div', 'levers'), note = element('p');
  map.width = 320;
  map.height = 220;
  map.setAttribute('role', 'img');
  map.setAttribute('aria-label', 'Map of the park');
  note.setAttribute('aria-live', 'polite');
  plan.append(title, steps);
  way.append(arrow, far);
  side.append(clock, map, levers, note);
  root.append(plan, way, side);
  controls.insertBefore(root, document.getElementById('actions'));
  const ctx = map.getContext('2d');

  let art, info, shown, self, frame = 0, last = 0, owed = 0, thought = 0, buzzed = '', drag = null, sent = '';
  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
  const first = () => info?.phase === 'play' && info.view === 'phones' && self;

  // Swipe anywhere that isn't a control to look around.
  viewport.addEventListener('pointerdown', event => {
    if (!first() || event.target.closest('.stick, button, a, input')) return;
    drag = {id: event.pointerId, x: window.couchPadPoint(event, viewport).x};
  });
  viewport.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id || !self) return;
    const x = window.couchPadPoint(event, viewport).x;
    self.yaw = wrap(self.yaw - (x - drag.x) * .008);
    drag.x = x;
    publish(false, true);
  });
  for (const name of ['pointerup', 'pointercancel']) viewport.addEventListener(name, event => { if (event.pointerId === drag?.id) drag = null; });

  function drawMap(state, me, goal) {
    const park = sim.maps[state.map], [W, H] = park.half, scale = Math.min(312 / (W * 2), 212 / (H * 2));
    const point = s => [160 + s.x * scale, 110 + s.z * scale];
    const dot = (at, r, color) => { ctx.beginPath(); ctx.arc(...at, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); };
    const rect = (x, z, w, d, color) => { ctx.fillStyle = color; ctx.fillRect(160 + (x - w / 2) * scale, 110 + (z - d / 2) * scale, w * scale, d * scale); };
    ctx.clearRect(0, 0, 320, 220);
    rect(0, 0, W * 2, H * 2, '#14162bdd');
    for (const z of park.zones) rect(z.x, z.z, z.w, z.d, {ice: '#9fe0ff44', mud: '#8a5a3288', belt: '#ffd16644'}[z.kind]);
    for (const r of park.water) rect(...r, '#2a6c9c');
    for (const r of park.walls) rect(...r, park.theme.wall);
    park.portals.forEach((pair, i) => pair.forEach(p => dot(point(p), 4, ['#59f0ff', '#ff5fd2', '#a8ff5f'][i % 3])));
    for (const r of park.rides) dot(point(r), r.solid * scale, state.jobs.some(j => j.ride === r.key) ? '#c23a5c' : '#4a5a86');
    for (const [item, at] of Object.entries(park.items)) dot(point(at), 4, sim.ITEMS[item]);
    const pulse = 1 + Math.sin(performance.now() / 180) * .25;
    for (const job of state.jobs) for (const s of sim.targets(job)) {
      ctx.beginPath(); ctx.arc(...point(s), 6 * pulse, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = job.alarm ? '#ff9f43' : '#ffd166'; ctx.stroke();
    }
    if (goal) { ctx.beginPath(); ctx.arc(...point(goal), 10 * pulse, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    for (const p of state.players) {
      if (p.help) dot(point(p), 11 * pulse, '#ffd16688');
      dot(point(p), p.id === me.id ? 6 : 4, p.color);
    }
    const [x, y] = point(me);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(me.yaw) * 14, y + Math.cos(me.yaw) * 14); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
  }

  // The lever order only this phone can see: shout it to whoever is at the ride.
  function sheet(state, me) {
    const job = state.jobs.find(j => j.steps.at(-1).code);
    const step = job?.steps.at(-1);
    const signature = job ? `${job.id}:${step.entered}` : '';
    if (levers.dataset.signature === signature) return;
    levers.dataset.signature = signature;
    levers.replaceChildren();
    if (!job) return;
    const label = element('span');
    label.textContent = `SHOUT for ${sim.task(job, state.map).where}:`;
    levers.append(label, ...step.code.map((lever, i) => {
      const chip = element('b');
      chip.textContent = sim.LEVERS[lever];
      chip.style.background = sim.LEVER_COLORS[lever];
      chip.style.opacity = i < step.entered ? '.35' : '1';
      return chip;
    }));
    if (buzzed !== String(job.id)) { buzzed = String(job.id); navigator.vibrate?.([60, 40, 60]); }
  }

  // The plan, arrow, map and button captions; a few times a second is plenty.
  function think() {
    const me = shown.players.find(p => p.id === info.me);
    if (!me) return;
    const seconds = Math.ceil(shown.left / 60);
    text(clock, info.paused ? 'Paused' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} · ${shown.rating}%`);
    const next = sim.objective(shown, me);
    text(title, next ? `${next.title} · ${next.where}` : 'All rides running');
    const signature = next ? next.now + next.steps.join() : '';
    if (steps.dataset.signature !== signature) {
      steps.dataset.signature = signature;
      steps.replaceChildren(...(next?.steps ?? []).map((line, i) => Object.assign(element('li'), {textContent: line, className: i < next.now ? 'done' : i === next.now ? 'now' : ''})));
    }
    const heading = first() && next?.target && sim.heading(shown, me, next.target);
    way.style.visibility = heading && heading.meters >= 3 ? 'visible' : 'hidden';
    if (heading) {
      arrow.style.transform = `rotate(${heading.angle}rad)`;
      text(far, heading.meters + ' m');
    }
    drawMap(shown, me, next?.target);
    sheet(shown, me);
    // Buttons say what they will do right now.
    const here = sim.reachable(shown, me), code = here?.kind === 'code';
    text(note, here && !code ? here.label : '');
    const labels = code ? ['RED', 'BLUE', 'YELLOW', 'Help!'] : [
      !here ? 'Use' : here.kind === 'hold' ? 'HOLD' : here.kind === 'give' ? 'Fit it' : here.kind === 'return' ? 'Return' : 'Grab',
      me.carry ? 'Drop' : 'Next job', 'Dash', 'Help!'];
    labels.forEach((label, number) => actions.get(number) && setActionLabel(actions.get(number), label));
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    const ease = Math.min(1, dt * 14);
    for (const p of shown.players) {
      const to = info.state.players.find(q => q.id === p.id);
      if (!to || (first() && p.id === info.me)) continue;
      p.x += (to.x - p.x) * ease; p.z += (to.z - p.z) * ease; p.yaw += wrap(to.yaw - p.yaw) * ease;
    }
    if (first() && !info.paused) {
      // Walk ourselves at once, then lean toward what the TV says actually happened.
      const park = sim.maps[shown.map], stick = sticks.move, turn = sticks.aim?.x ?? 0;
      if (Math.abs(turn) > .15) { self.yaw = wrap(self.yaw - turn * sim.TURN * dt); publish(false, true); }
      owed += dt;
      while (owed >= sim.TICK) {
        owed -= sim.TICK;
        sim.walk(park, self, {x: stick?.x ?? 0, y: stick?.y ?? 0}, {windy: shown.jobs.some(j => j.kind === 'storm'), tick: shown.tick});
        self.dash = Math.max(0, self.dash - 1);
      }
      const host = info.state.players.find(p => p.id === info.me);
      if (host) {
        const gap = Math.hypot(host.x - self.x, host.z - self.z), pull = gap > 4 ? 1 : Math.min(1, dt * (self.moving ? 1.5 : 8));
        self.x += (host.x - self.x) * pull; self.z += (host.z - self.z) * pull;
        const mine = shown.players.find(p => p.id === info.me);
        Object.assign(mine, {x: self.x, z: self.z, yaw: self.yaw, moving: self.moving});
      }
    }
    if (now > thought) { thought = now + 150; think(); }
    if (info.view === 'phones') art.render(shown, [{x: 0, y: 0, w: scene.clientWidth, h: scene.clientHeight, me: info.me}], now);
  }

  function play(view) {
    if (view === 'phones' && !art) {
      try { art = window.controlArt(scene, sim, {lite: true}); }
      catch (error) { console.error(error); info.view = 'split'; }
    }
    scene.hidden = info.view !== 'phones';
    viewport.classList.toggle('immersive', info.view === 'phones');
    document.getElementById('aim').hidden = false;
    document.getElementById('aim-label').textContent = 'Look';
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function idle(heading, words) {
    cancelAnimationFrame(frame);
    frame = 0;
    self = shown = undefined;
    sent = '';
    scene.hidden = true;
    viewport.classList.remove('immersive');
    document.getElementById('aim').hidden = true;
    way.style.visibility = 'hidden';
    text(title, heading);
    text(note, words);
    text(clock, '');
    steps.replaceChildren();
    steps.dataset.signature = '';
    levers.replaceChildren();
    levers.dataset.signature = '';
  }

  function update(next) {
    info = next;
    if (!info) return;
    map.hidden = info.phase !== 'play';
    if (info.phase === 'menu') {
      idle(info.host ? 'You pick the shift. Stick to choose, A to start.' : 'A to start.', info.rows.map(([name, value], i) => `${info.host && i === info.row ? '▶ ' : ''}${name}: ${value}`).join(' · '));
    } else if (info.phase === 'over') {
      idle(info.stars ? '★'.repeat(info.stars) : 'Park closed early', `$${info.money} earned. You: ${info.fixes} repairs, ${info.hauls} deliveries. A: again. X: settings.`);
    } else if (info.phase === 'play') {
      const host = info.state.players.find(p => p.id === info.me);
      // A new shift starts from the TV's idea of where we are.
      if (!shown || shown.map !== info.state.map || info.state.tick < shown.tick) self = undefined, shown = undefined;
      if (host && !self) self = {x: host.x, z: host.z, yaw: host.yaw, vx: 0, vz: 0, warp: 0, dash: 0};
      if (self && host) { self.carry = host.carry; if (host.dash > self.dash) self.dash = host.dash; }
      // Keep the smoothed positions, take everything else from the new picture.
      const before = new Map((shown?.players ?? []).map(p => [p.id, p]));
      shown = {...info.state, players: info.state.players.map(p => {
        const old = before.get(p.id);
        return old && Math.hypot(old.x - p.x, old.z - p.z) < 6 ? {...p, x: old.x, z: old.z, yaw: old.yaw} : {...p};
      })};
      play(info.view);
      // Tell the TV at once when what the right stick means changes, so it never acts on a stale one.
      const meaning = info.view + Boolean(self);
      if (sent !== meaning) { sent = meaning; publish(); }
    } else idle('Next shift', 'You will clock in shortly.');
  }
  // What the right stick (or swiping) tells the TV: where we face, or how fast to turn.
  const aim = () => info?.phase !== 'play' ? null : first() ? [Math.round(self.yaw / Math.PI * 1000) / 1000, 1] : [sticks.aim?.x ?? 0, 0];
  idle('Control Room', 'Waiting for the shared screen…');
  return {update, aim};
}
