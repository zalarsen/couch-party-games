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
  let warned = 0, lateLoop = 0;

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
    if (info.phase !== 'join' && info.phase !== 'over' && (info.kind === 'gems' || info.kind === 'teams')) { ctx.beginPath(); ctx.arc(160, 160, 27, 0, Math.PI * 2); ctx.fillStyle = '#ffd16655'; ctx.fill(); }
    ready(0, info.dash !== false); ready(1, info.phase === 'over' || info.phase === 'join'); ready(2, info.blink); ready(3, info.emp);
    if (info.phase === 'join') {
      if (!info.rows) return words('Your time lens', 'Watch here once the match starts.');
      info.rows.forEach(([label, text], i) => {
        const y = 66 + i * 62;
        ctx.textAlign = 'center';
        ctx.font = '700 17px system-ui'; ctx.fillStyle = '#c8c4ff'; ctx.fillText(label.toUpperCase(), 160, y - 20);
        ctx.font = '800 23px system-ui'; ctx.fillStyle = info.host && i === info.row ? '#ffd166' : '#fff';
        ctx.fillText(info.host && i === info.row ? `‹ ${text} ›` : text, 160, y + 6, 270);
      });
      return words(info.host ? 'You pick the match' : 'Ready up', info.host ? 'Stick to choose, A to play.' : 'A to play.');
    }
    if (info.phase === 'over') {
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '900 90px system-ui';
      ctx.fillText('#' + info.rank, 160, 175);
      ctx.fillStyle = '#ffd166'; ctx.font = '800 24px system-ui';
      ctx.fillText(info.medal ?? `${info.score} points`, 160, 225, 260);
      return words(info.rank === 1 ? 'You won!' : `You came ${info.rank} of ${info.of}`, `${info.score} points. A: rematch. X: arenas.`);
    }
    for (const [x, z, r] of info.pillars) dot([x, z], r * 12.5, '#ffffff38');
    if (info.arm !== null && info.arm !== undefined) {
      ctx.beginPath(); ctx.moveTo(...point([Math.sin(info.arm) * 2.5, Math.cos(info.arm) * 2.5]));
      ctx.lineTo(...point([Math.sin(info.arm) * 12, Math.cos(info.arm) * 12]));
      ctx.lineWidth = 8; ctx.strokeStyle = '#4de8ff'; ctx.stroke();
    }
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
    for (const at of info.portals ?? []) { ctx.beginPath(); ctx.arc(...point(at), 11, 0, Math.PI * 2); ctx.lineWidth = 4; ctx.strokeStyle = '#b78cff'; ctx.stroke(); }
    if (info.crown) { dot(info.crown, 15, '#ffd166'); ctx.fillStyle = '#1d1950'; ctx.font = '900 20px system-ui'; ctx.textAlign = 'center'; const [x, y] = point(info.crown); ctx.fillText('♛', x, y + 7); }
    if (info.bomb) { dot(info.bomb, 17, '#ff4d5e'); dot(info.bomb, 8, '#1a1626'); }
    dot(info.me, 19, '#fff'); dot(info.me, 14, info.color);
    if (info.fuse !== null && info.fuse !== undefined) {
      ctx.textAlign = 'center'; ctx.font = '900 150px system-ui'; ctx.fillStyle = '#ff4d5ecc'; ctx.fillText(info.fuse, 160, 212);
    }

    if (info.fuse !== null && info.fuse !== undefined && info.phase === 'play') {
      words(`YOU HAVE THE BOMB · ${info.fuse}`, 'Bump into anyone, ghosts too!');
      // A heartbeat that only the holder feels, quickening near the end.
      if (performance.now() - warned > (info.fuse <= 2 ? 300 : 900)) { warned = performance.now(); navigator.vibrate?.(40); }
    } else if (info.phase === 'ready') words(info.twist ?? `Loop ${info.loop} of ${info.loops}`, 'Find your gold diamond. Get ready…');
    else if (info.phase === 'rewind') words('⏪ Rewinding', 'Plan your next loop. X blinks to your ghost, Y freezes theirs.');
    else {
      const gems = info.kind === 'gems' || info.kind === 'teams';
      const late = gems && info.secs <= 4 && info.carry > 0;
      const goal = info.mine ? 'You have the crown. Run!' : info.crown ? 'Get the crown.' : info.bomb ? 'Stay away from the bomb.' : null;
      words(`${info.secs}s · ${info.score} pts${gems ? ' · ' + '◆'.repeat(info.carry) + '◇'.repeat(info.cap - info.carry) : ''}`,
        late ? 'BANK NOW or lose your gems!' : gems && info.carry === info.cap ? 'Full! Get to the middle.'
          : info.power ?? goal ?? (info.secret ? 'Gold diamond: your secret gem.' : info.team ? `You are on ${info.team}.` : info.twist ?? `Loop ${info.loop} of ${info.loops}`));
      if (late && lateLoop !== info.loop) { lateLoop = info.loop; navigator.vibrate?.([60, 60, 60]); }
    }
  }
  update({phase: 'join', color: '#b7a9ff'});
  return {update};
}
