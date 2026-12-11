/* Paradox: the phone is a private "time lens" between the stick and the buttons. */
export function installParadoxPhone({actions}) {
  const controls = document.getElementById('controls');
  const style = document.createElement('style');
  style.textContent = `
    body[data-game="paradox"] { --base: #0f0d28; --panel: #1d1950; --edge: #5b52a8; --accent: #ffd166; }
    body[data-game="paradox"] #controls { grid-template-columns: 1fr 1.15fr 1fr; }
    body[data-game="paradox"] #actions { grid-area: 1 / 3; --face-size: clamp(48px, min(12.2cqw, calc(var(--play-height) / 2.62)), 100px); }
    #lens { grid-area: 1 / 2; display: grid; justify-items: center; gap: 4px; margin: 0; width: 100%; text-align: center; }
    #lens canvas { width: min(100%, calc(var(--play-height) - 46px)); aspect-ratio: 1; }
    #lens strong { font-size: .95rem; } #lens span { font-size: .75rem; color: var(--muted); }
  `;
  document.head.append(style);
  const root = document.createElement('figure');
  root.id = 'lens';
  const head = document.createElement('strong'), canvas = document.createElement('canvas'), tip = document.createElement('span');
  canvas.width = canvas.height = 320;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Your private map: you, your secret gem and where your ghosts are heading');
  tip.setAttribute('aria-live', 'polite');
  root.append(head, canvas, tip);
  controls.insertBefore(root, document.getElementById('actions'));
  const ctx = canvas.getContext('2d');
  let warned = 0;

  const point = ([x, z]) => [160 + x * 12.5, 160 + z * 12.5];
  function dot(at, radius, fill) {
    ctx.beginPath(); ctx.arc(...point(at), radius, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  }
  function ready(number, on) {
    const action = actions.get(number);
    if (action) action.element.style.opacity = on ? '1' : '.35';
  }
  function words(title, text) {
    if (head.textContent !== title) head.textContent = title;
    if (tip.textContent !== text) tip.textContent = text;
  }

  function update(info) {
    if (!info) return;
    ctx.clearRect(0, 0, 320, 320);
    ctx.beginPath(); ctx.arc(160, 160, 150, 0, Math.PI * 2); ctx.fillStyle = '#1d1950'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = info.color; ctx.stroke();
    ctx.beginPath(); ctx.arc(160, 160, 27, 0, Math.PI * 2); ctx.fillStyle = '#ffd16655'; ctx.fill();
    ready(0, info.dash !== false); ready(1, info.phase === 'over'); ready(2, info.blink); ready(3, info.emp);
    if (info.phase === 'join') { words('Your time lens', 'Press A to start. Watch here once you do.'); return; }
    for (const path of info.ghosts) {
      ctx.beginPath(); path.forEach((at, i) => ctx[i ? 'lineTo' : 'moveTo'](...point(at)));
      ctx.setLineDash([10, 8]); ctx.lineWidth = 7; ctx.strokeStyle = info.color + '99'; ctx.stroke(); ctx.setLineDash([]);
      dot(path[0], 14, info.color + '77'); dot(path.at(-1), 5, info.color); // now, and in two seconds
    }
    for (const at of info.rivals) dot(at, 9, '#ffffff66');
    if (info.secret) {
      const [x, y] = point(info.secret), s = 21 + Math.sin(performance.now() / 150) * 4;
      ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * .7, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * .7, y);
      ctx.fillStyle = '#ffd166'; ctx.fill();
    }
    dot(info.me, 19, '#fff'); dot(info.me, 14, info.color);

    if (info.phase === 'over') words(info.rank === 1 ? 'You won!' : `You came ${info.rank} of ${info.of}`, `${info.score} points. A: play again.`);
    else if (info.phase === 'rewind') words('⏪ Rewinding', 'Plan your next loop. X blinks to your ghost, Y freezes theirs.');
    else {
      const late = info.secs <= 4 && info.carry > 0;
      words(`${info.secs}s · ${info.score} pts · ${'◆'.repeat(info.carry)}${'◇'.repeat(info.cap - info.carry)}`,
        late ? 'BANK NOW or lose your gems!' : info.carry === info.cap ? 'Full! Get to the middle.'
          : info.secret ? 'Gold diamond: your secret gem.' : `Loop ${info.loop} of ${info.loops}`);
      if (late && warned !== info.loop) { warned = info.loop; navigator.vibrate?.([60, 60, 60]); }
    }
  }
  update({phase: 'join', color: '#b7a9ff'});
  return {update};
}
