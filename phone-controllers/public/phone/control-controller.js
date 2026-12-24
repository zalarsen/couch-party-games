/* Control Room. "Phone screens": the park fills the phone, around your own worker, under see-through
   controls. "Split screen": the TV has the park and the phone holds your map and lever codes. */
export async function installControlPhone() {
  const version = new URL(import.meta.url).search;
  for (const path of ['../Paradox/three.min.js', '../Control%20Room/sim.js', '../Control%20Room/art.js']) {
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
    body[data-game="control"] #controls { grid-template-columns: .8fr 1.3fr .9fr; }
    body[data-game="control"] #actions { grid-area: 1 / 3; --face-size: clamp(48px, min(11cqw, calc(var(--play-height) / 2.7)), 96px); }
    body[data-game="control"] #face-buttons [data-action="0"] { --face-color: #ff6b6b; }
    body[data-game="control"] #face-buttons [data-action="1"] { --face-color: #6bb6ff; }
    body[data-game="control"] #face-buttons [data-action="2"] { --face-color: #ffd93d; }
    body[data-game="control"] #face-buttons [data-action="3"] { --face-color: #a7efad; }
    #control-scene { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; }
    #dossier { grid-area: 1 / 2; align-self: stretch; display: grid; align-content: center; justify-items: center; gap: 4px; margin: 0; width: 100%; min-height: 0; text-align: center; }
    #dossier canvas { width: min(100%, calc((var(--play-height) - 80px) * 1.45)); aspect-ratio: 320 / 220; }
    #dossier p { margin: 0; font-weight: 800; text-shadow: 0 2px 6px #000; }
    #levers { display: flex; justify-content: center; align-items: center; gap: 4px; flex-wrap: wrap; }
    #levers b { padding: 2px 8px; border-radius: 6px; color: #14162b; font-size: .8rem; }
    /* Keep the middle clear: that is where your worker stands. */
    .immersive #dossier { display: flex; flex-direction: column; align-items: center; }
    .immersive #dossier canvas { width: min(62%, calc(var(--play-height) * .58)); opacity: .8; }
    .immersive #levers { margin-top: auto; }
    .immersive #dossier p:last-child { font-size: .85rem; }
    .immersive #levers:empty + p { margin-top: auto; }
    .immersive .stick { opacity: .45; } .immersive .stick.active { opacity: .7; }
    .immersive #face-buttons .action { opacity: .6; } .immersive #face-buttons .action.held { opacity: .95; }
    .immersive #face-buttons::before { display: none; }
    .immersive .stick-group b, .immersive header h1 { visibility: hidden; }
    .immersive :is(header, .controller-footer) { text-shadow: 0 1px 4px #000; }
  `;
  document.head.append(style);

  const controls = document.getElementById('controls');
  const viewport = document.querySelector('.controller-viewport');
  const scene = document.createElement('canvas');
  scene.id = 'control-scene';
  scene.setAttribute('aria-label', 'The park around your worker');
  scene.hidden = true;
  viewport.prepend(scene);
  const root = document.createElement('figure');
  root.id = 'dossier';
  const head = document.createElement('p'), map = document.createElement('canvas'), levers = document.createElement('div'), tip = document.createElement('p');
  map.width = 320;
  map.height = 220;
  map.setAttribute('role', 'img');
  levers.id = 'levers';
  tip.setAttribute('aria-live', 'polite');
  root.append(head, map, levers, tip);
  controls.insertBefore(root, document.getElementById('actions'));
  const ctx = map.getContext('2d');

  let art, info, shown, frame = 0, last = 0, buzzed = '';

  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };

  function drawMap(state, me) {
    const point = s => [(s.x + 32) * 5, (s.z + 22) * 5];
    const dot = (x, y, r, color) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); };
    const label = (value, x, y, size, color) => { ctx.fillStyle = color; ctx.font = `800 ${size}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(value, x, y); };
    ctx.clearRect(0, 0, 320, 220);
    ctx.beginPath(); ctx.roundRect(0, 0, 320, 220, 14); ctx.fillStyle = '#14162bdd'; ctx.fill();
    for (const r of sim.RIDES) {
      const down = state.jobs.some(j => j.ride === r.key);
      dot(...point(r), r.solid * 4.4, down ? '#8a2b45' : '#3d4a6e');
      label(r.name, point(r)[0], point(r)[1] + 3, 9, '#fff');
    }
    for (const item of Object.values(sim.ITEMS)) { dot(...point(item), 6, item.color); label(item.name, point(item)[0], point(item)[1] + 16, 8, '#c8c4ff'); }
    const pulse = 1 + Math.sin(performance.now() / 180) * .25;
    for (const job of state.jobs) for (const s of sim.targets(job)) {
      ctx.beginPath(); ctx.arc(...point(s), 8 * pulse, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = job.alarm ? '#ff9f43' : '#ffd166'; ctx.stroke();
    }
    for (const p of state.players) {
      if (p.help) dot(...point(p), 13 * pulse, '#ffd16688');
      dot(...point(p), p.id === me.id ? 7 : 5, p.color);
      if (p.id === me.id) { ctx.beginPath(); ctx.arc(...point(p), 10, 0, Math.PI * 2); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    }
  }

  // The lever order only this phone can see: shout it to whoever is at the ride.
  function sheet(state, me) {
    const job = state.jobs.find(j => j.steps[0].code);
    const signature = job ? `${job.id}:${job.steps[0].entered}` : '';
    if (levers.dataset.signature === signature) return;
    levers.dataset.signature = signature;
    levers.replaceChildren();
    if (!job) return;
    const title = document.createElement('span');
    title.textContent = `SHOUT IT · ${sim.task(job).where}:`;
    levers.append(title, ...job.steps[0].code.map((lever, i) => {
      const chip = document.createElement('b');
      chip.textContent = sim.LEVERS[lever];
      chip.style.background = ['#ff6b6b', '#6bb6ff', '#ffd93d'][lever];
      chip.style.opacity = i < job.steps[0].entered ? '.35' : '1';
      return chip;
    }));
    if (buzzed !== String(job.id)) { buzzed = String(job.id); navigator.vibrate?.([60, 40, 60]); }
  }

  function words() {
    const me = shown.players.find(p => p.id === info.me);
    if (!me) return;
    const seconds = Math.ceil(shown.left / 60);
    text(head, info.paused ? 'Paused' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} · Park ${shown.rating}%`);
    const urgent = [...shown.jobs].sort((a, b) => b.alarm - a.alarm || a.left - b.left)[0];
    const here = sim.reachable(shown, me);
    text(tip, here?.label ?? (urgent ? `${urgent.title}: ${sim.task(urgent).where}. ${sim.task(urgent).what}.` : 'All rides running.'));
    drawMap(shown, me);
    map.setAttribute('aria-label', `Park map. ${tip.textContent}`);
    sheet(shown, me);
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    // Glide between the snapshots the TV sends.
    const ease = Math.min(1, dt * 14);
    for (const p of shown.players) {
      const to = info.state.players.find(q => q.id === p.id);
      if (to) { p.x += (to.x - p.x) * ease; p.z += (to.z - p.z) * ease; }
    }
    art.render(shown, [{x: 0, y: 0, w: scene.clientWidth, h: scene.clientHeight, follow: info.me}], now);
  }

  function immersive(on) {
    if (on && !art) {
      try { art = window.controlArt(scene, sim, {lite: true}); }
      catch (error) { console.error(error); return false; }
    }
    scene.hidden = !on;
    viewport.classList.toggle('immersive', on);
    if (on && !frame) frame = requestAnimationFrame(draw);
    if (!on && frame) { cancelAnimationFrame(frame); frame = 0; }
    return on;
  }

  function idle(title, note) {
    immersive(false);
    text(head, title);
    text(tip, note);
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
      // Keep the smoothed positions, take everything else from the new picture.
      const before = new Map((shown?.players ?? []).map(p => [p.id, p]));
      shown = {...info.state, players: info.state.players.map(p => {
        const old = before.get(p.id);
        return old && Math.hypot(old.x - p.x, old.z - p.z) < 6 ? {...p, x: old.x, z: old.z} : {...p};
      })};
      immersive(info.view === 'phones');
      words();
    } else idle('Next shift', 'You will clock in shortly.');
  }
  idle('Control Room', 'Waiting for the shared screen…');
  return {update};
}
