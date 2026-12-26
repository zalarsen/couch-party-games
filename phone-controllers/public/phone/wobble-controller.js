/* Wobble Bowl on the phone: pick a team and ride, then use the standard stick and button diamond
   while watching the TV. Host -> phone: see publishPhones() in Wobble Bowl/game.js.
   Phone -> host: {wobble: {team}|{ride: true}}. */
export async function installWobblePhone({send, buzz}) {
  const style = document.createElement('style');
  const G = 'body[data-game="wobble"]';
  style.textContent = `
    ${G} { --accent: #ffd35c; }
    /* The button diamond gets the full height; the score and team picks sit over the stick. */
    ${G} #controls { grid-template-columns: 4fr 5fr; grid-template-rows: auto minmax(0, 1fr); }
    ${G} #movement { grid-area: 2 / 1; }
    ${G} #actions { grid-area: 1 / 2 / 3 / 3; --face-size: clamp(64px, min(21cqw, calc(var(--play-height) / 2.62)), 150px); }
    ${G} #face-buttons .action { font-size: calc(var(--face-size) * .18); }
    ${G} #face-buttons .face-letter { font-size: calc(var(--face-size) * .12); }
    ${G} #movement .stick { width: min(100%, calc(var(--play-height) * .55)); }
    ${G} #hint { display: none; }
    #wobble-hud { grid-area: 1 / 1; display: grid; justify-items: center; gap: 4px; max-width: 100%; font-weight: 800; }
    #wobble-hud p { margin: 0; text-align: center; }
    #wobble-hud .row { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
    #wobble-hud button[aria-pressed="true"] { background: #ffd35c; color: #3a1d4a; }
    #wobble-hud meter { width: min(14rem, 100%); height: 14px; }
  `;
  document.head.append(style);

  const element = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  const controls = document.getElementById('controls');
  const hud = element('div', {id: 'wobble-hud'});
  const title = element('p'), note = element('p'), boost = element('meter', {max: 100}), picks = element('div', {className: 'row'});
  title.setAttribute('aria-live', 'polite');
  boost.setAttribute('aria-label', 'Boost');
  const button = (text, onclick) => element('button', {type: 'button', textContent: text, onclick});
  const teams = [0, 1].map(team => button(team ? 'Team Teal' : 'Team Pink', () => send({wobble: {team}})));
  const ride = button('', () => send({wobble: {ride: true}}));
  picks.append(...teams, ride);
  hud.append(title, boost, picks, note);
  controls.prepend(hud);

  let lastPhase = '';
  const say = (node, value) => { if (node.textContent !== value) node.textContent = value; };

  function update(info) {
    if (!info) return;
    const {phase} = info;
    const menu = phase === 'menu', playing = phase === 'play' || phase === 'paused';
    picks.hidden = !menu;
    boost.hidden = !playing;
    // Ball cam only changes anything on split screen.
    const ballCam = document.querySelector('[data-action="5"]');
    if (ballCam) ballCam.hidden = !info.split;
    if (menu) {
      teams.forEach((b, i) => b.setAttribute('aria-pressed', info.team === i));
      say(ride, `Ride: ${info.ride === 'hotdog' ? 'hot dog' : info.ride} ↻`);
      say(title, 'Pick your side');
      say(note, 'First player: A starts the match.');
    } else if (playing) {
      const s = info.clock;
      say(title, `Pink ${info.score[0]} · ${info.overtime ? 'GOLD' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')} · ${info.score[1]} Teal`);
      boost.value = info.boost;
      say(note, phase === 'paused' ? 'Paused' : info.warn || `You are Team ${info.team ? 'Teal' : 'Pink'}. Eyes on the TV.`);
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
  }
  picks.hidden = boost.hidden = true;
  say(title, 'Wobble Bowl');
  say(note, 'Waiting for the shared screen…');
  return {update};
}
