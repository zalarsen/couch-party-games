/* Wobble Bowl on the phone: pick a team and ride, then drive from your own chase camera under the
   controls. The TV keeps the whole pitch. Host -> phone: see publishPhones() in Wobble Bowl/game.js.
   Phone -> host: {wobble: {team}|{ride: true}|{screen: bool}}. */
export async function installWobblePhone({send, buzz}) {
  const version = new URL(import.meta.url).search;
  for (const path of ['../Paradox/three.min.js', '../Wobble%20Bowl/sim.js', '../Wobble%20Bowl/art.js']) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL(path, import.meta.url).href + version;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Could not load ' + path));
      document.head.append(script);
    });
  }
  const sim = window.WobbleSim;
  const style = document.createElement('style');
  const G = 'body[data-game="wobble"]';
  style.textContent = `
    ${G} { --accent: #ffd35c; }
    ${G} .controller-viewport { isolation: isolate; }
    ${G} main { position: relative; z-index: 1; max-width: none; }
    ${G} :is(header, .controller-footer, .stick-group b) { text-shadow: 0 1px 4px #000; }
    ${G} #controls { grid-template-columns: 1fr 1.6fr; grid-template-rows: minmax(0, 1fr) auto; }
    ${G} #movement { grid-area: 2 / 1; align-self: end; }
    ${G} #actions { grid-area: 2 / 2; align-self: end; --face-size: clamp(42px, min(11cqw, calc(var(--play-height) / 3.6)), 76px); }
    ${G} #movement .stick { width: min(100%, calc(var(--play-height) * .55)); }
    ${G} #face-buttons { display: flex; justify-content: flex-end; align-items: end; gap: 6px; width: auto; height: auto; aspect-ratio: auto; }
    ${G} #face-buttons::before { display: none; }
    ${G} #face-buttons .action { width: var(--face-size); height: var(--face-size); }
    ${G} :is(.stick, #face-buttons .action) { opacity: .75; }
    ${G} #hint { display: none; }
    #wobble-scene { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; }
    #wobble-hud { grid-area: 1 / 1 / 2 / 3; align-self: start; justify-self: center; display: grid; justify-items: center; gap: 4px; margin: 0; max-width: 100%; font-weight: 800; }
    #wobble-hud p { margin: 0; padding: 2px 12px; border-radius: 999px; background: #3a1d4acc; color: #fff; }
    #wobble-hud .row { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
    #wobble-hud button { font: inherit; border: 2px solid #fff; border-radius: 999px; padding: 4px 12px; background: #3a1d4a; color: #fff; }
    #wobble-hud button[aria-pressed="true"] { background: #ffd35c; color: #3a1d4a; }
    #wobble-hud meter { width: min(14rem, 60vw); height: 14px; }
  `;
  document.head.append(style);

  const element = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  const controls = document.getElementById('controls');
  const viewport = document.querySelector('.controller-viewport');
  const scene = element('canvas', {id: 'wobble-scene', hidden: true});
  scene.setAttribute('aria-label', 'Your view from behind your ride');
  viewport.prepend(scene);
  const hud = element('div', {id: 'wobble-hud'});
  const title = element('p'), note = element('p'), boost = element('meter', {max: 100}), picks = element('div', {className: 'row'});
  title.setAttribute('aria-live', 'polite');
  boost.setAttribute('aria-label', 'Boost');
  const button = (text, onclick) => element('button', {type: 'button', textContent: text, onclick});
  const teams = [0, 1].map(team => button(team ? 'Team Teal' : 'Team Pink', () => send({wobble: {team}})));
  const ride = button('', () => send({wobble: {ride: true}}));
  let wantScreen = true;
  try { wantScreen = sessionStorage.getItem('wobble-screen') !== 'off'; } catch {}
  const screenToggle = button('', () => {
    wantScreen = !wantScreen;
    try { sessionStorage.setItem('wobble-screen', wantScreen ? 'on' : 'off'); } catch {}
    send({wobble: {screen: wantScreen}});
    label();
  });
  const label = () => { screenToggle.textContent = wantScreen ? 'Watch the TV instead' : 'Watch on this phone'; };
  label();
  picks.append(...teams, ride, screenToggle);
  hud.append(title, boost, picks, note);
  controls.insertBefore(hud, document.getElementById('actions'));

  let art, info, shown, target, got = 0, frame = 0, last = 0, roster = '', told = false, lastPhase = '';
  const say = (node, value) => { if (node.textContent !== value) node.textContent = value; };

  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    // Carry everything forward along its velocity, and ease toward that, so 12 pictures a second look smooth.
    const age = Math.min(.2, (now - got) / 1000), ease = Math.min(1, dt * 14);
    const follow = (mine, theirs) => {
      for (const [p, v] of [['x', 'vx'], ['y', 'vy'], ['z', 'vz']]) {
        const to = theirs[p] + (p === 'y' ? 0 : theirs[v] * age);
        mine[p] = Math.abs(to - mine[p]) > 12 ? to : mine[p] + (to - mine[p]) * ease;
      }
    };
    follow(shown.ball, target.ball);
    for (const car of shown.cars) {
      const to = target.cars.find(c => c.id === car.id);
      follow(car, to);
      car.dir += Math.atan2(Math.sin(to.dir - car.dir), Math.cos(to.dir - car.dir)) * ease;
    }
    art.render(shown, [{id: info.me, ballCam: true}], dt, now / 1000);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    scene.hidden = true;
  }

  function picture() {
    const next = sim.restore(info.snap);
    if (!art) {
      try { art = window.WobbleArt.create(scene, element('div'), sim, {lite: true}); }
      catch (error) {
        console.error(error);
        wantScreen = false;
        send({wobble: {screen: false}});
        say(note, 'This phone cannot draw 3D. Watch the TV.');
        screenToggle.hidden = true;
        return;
      }
    }
    scene.hidden = false;
    const signature = next.map + next.cars.map(c => c.id + c.ride + c.team + c.name).join();
    const fresh = signature !== roster || !shown;
    if (fresh) {
      roster = signature;
      art.reset(next);
      shown = sim.restore(info.snap);
    } else {
      if (next.phase === 'goal' && shown.phase !== 'goal') {
        art.events([{type: 'goal', team: next.ball.x > 0 ? 0 : 1, x: next.ball.x, y: next.ball.y, z: next.ball.z}], next);
      }
      // Keep the smoothed positions; take everything else from the new picture.
      shown = {...next,
        ball: {...next.ball, x: shown.ball.x, y: shown.ball.y, z: shown.ball.z},
        cars: next.cars.map(c => { const old = shown.cars.find(o => o.id === c.id); return {...c, x: old.x, y: old.y, z: old.z, dir: old.dir}; })};
    }
    target = next;
    got = performance.now();
    if (!frame) { last = got; frame = requestAnimationFrame(draw); }
  }

  function update(message) {
    info = message;
    if (!info) return;
    const {phase} = info;
    const menu = phase === 'menu', playing = phase === 'play' || phase === 'paused';
    // Tell the TV how this phone is watching, so it knows how to read the stick.
    if (!told && phase !== 'full') { told = true; send({wobble: {screen: wantScreen}}); }
    for (const team of teams) team.hidden = !menu;
    ride.hidden = !menu;
    screenToggle.hidden = phase === 'full' || info.view === false;
    boost.hidden = !playing;
    if (menu) {
      teams.forEach((b, i) => b.setAttribute('aria-pressed', info.team === i));
      say(ride, `Ride: ${info.ride === 'hotdog' ? 'hot dog' : info.ride} ↻`);
      say(title, 'Pick your side');
      say(note, 'First player: A starts the match.');
    } else if (playing) {
      const s = info.clock;
      say(title, `Pink ${info.score[0]} · ${info.overtime ? 'GOLD' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')} · ${info.score[1]} Teal`);
      boost.value = info.boost;
      const mine = shown?.cars.find(c => c.id === info.me);
      const warning = !info.snap ? '' : mine?.folded ? 'FOLDED! Hang on…' : mine?.strain > .6 ? 'EASE OFF the boost!' : sim.MODS[shown?.mod] ?? '';
      say(note, phase === 'paused' ? 'Paused' : info.snap ? warning : `You are Team ${info.team ? 'Teal' : 'Pink'}. Eyes on the TV.`);
    } else if (phase === 'over') {
      say(title, info.award ? info.award.title : 'Full time');
      say(note, info.award ? `${info.award.goals} goals · ${info.award.saves} saves · ${info.award.detail}` : '');
      if (lastPhase !== 'over') buzz([80, 60, 120]);
    } else {
      say(title, 'All eight seats are taken');
      say(note, 'Cheer loudly. You are in when a seat opens.');
    }
    note.hidden = !note.textContent;
    lastPhase = phase;
    if (playing && info.snap && wantScreen) { if (phase === 'play') picture(); }
    else stop();
  }
  update({phase: 'full'});
  say(title, 'Wobble Bowl');
  say(note, 'Waiting for the shared screen…');
  note.hidden = false;
  return {update};
}
