/* Masquerade: the phone holds the secrets. Your costume, where you are, your errand and your mark. */
export function installMasqueradePhone({actions}) {
  const controls = document.getElementById('controls');
  const style = document.createElement('style');
  style.textContent = `
    body[data-game="masquerade"] { --base: #170c1f; --panel: #341740; --edge: #7d5a8c; --accent: #e8c36a; }
    body[data-game="masquerade"] #controls { grid-template-columns: .8fr 1.4fr .9fr; }
    body[data-game="masquerade"] #actions { grid-area: 1 / 3; --face-size: clamp(46px, min(11cqw, calc(var(--play-height) / 2.7)), 96px); }
    #dossier { grid-area: 1 / 2; display: grid; justify-items: center; gap: 3px; margin: 0; width: 100%; text-align: center; }
    #dossier canvas { width: min(100%, calc((var(--play-height) - 44px) * .9)); aspect-ratio: 320 / 356; }
    #dossier strong { font-size: .9rem; } #dossier span { font-size: .75rem; color: var(--muted); min-height: 1.2em; }
  `;
  document.head.append(style);
  const root = document.createElement('figure');
  root.id = 'dossier';
  const head = document.createElement('strong'), canvas = document.createElement('canvas'), tip = document.createElement('span');
  canvas.width = 320;
  canvas.height = 356;
  canvas.setAttribute('role', 'img');
  tip.setAttribute('aria-live', 'polite');
  root.append(head, canvas, tip);
  controls.insertBefore(root, document.getElementById('actions'));
  const ctx = canvas.getContext('2d');

  function ready(number, on) {
    const action = actions.get(number);
    if (action) action.element.style.opacity = on ? '1' : '.35';
  }
  function words(title, text) {
    if (head.textContent !== title) head.textContent = title;
    if (tip.textContent !== text) tip.textContent = text;
    canvas.setAttribute('aria-label', `${title}. ${text}`);
  }
  const fill = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const disc = (x, y, r, color) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); };
  const label = (text, x, y, size, color = '#fff', width = 300) => {
    ctx.fillStyle = color; ctx.font = `800 ${size}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(text, x, y, width);
  };

  // A little portrait. Parts that are not known yet stay shadowed with a question mark.
  function portrait(x, y, outfit, title, color) {
    label(title, x, y + 12, 15, color, 150);
    const coat = outfit.coat?.[1] ?? '#55465e';
    ctx.beginPath(); ctx.roundRect(x - 26, y + 62, 52, 50, [24, 24, 8, 8]); ctx.fillStyle = coat; ctx.fill();
    disc(x, y + 50, 19, '#e9c3a0');
    if (outfit.mask) {
      fill(outfit.mask[1], x - 18, y + 42, 36, 12);
      disc(x - 7, y + 48, 3, '#7a7090'); disc(x + 7, y + 48, 3, '#7a7090');
    } else label('?', x, y + 55, 16, '#6b4a5a');
    ctx.fillStyle = '#0d0912';
    if (outfit.hat === 0) { ctx.fillRect(x - 24, y + 30, 48, 5); ctx.fillRect(x - 14, y + 17, 28, 15); fill('#e8c36a', x - 14, y + 27, 28, 3); }
    else if (outfit.hat === 1) { ctx.fillRect(x - 18, y + 30, 36, 5); ctx.beginPath(); ctx.ellipse(x + 8, y + 23, 5, 16, .6, 0, Math.PI * 2); ctx.fillStyle = '#ff7ab0'; ctx.fill(); }
    else if (outfit.hat === 2) { ctx.beginPath(); ctx.moveTo(x - 17, y + 33); for (const [dx, dy] of [[-13, 21], [-6, 29], [0, 17], [6, 29], [13, 21], [17, 33]]) ctx.lineTo(x + dx, y + dy); ctx.fillStyle = '#e8ecff'; ctx.fill(); }
    else if (outfit.hat === 3) { ctx.beginPath(); ctx.moveTo(x - 27, y + 34); ctx.lineTo(x, y + 19); ctx.lineTo(x + 27, y + 34); ctx.fillStyle = '#4a3322'; ctx.fill(); }
    else label('?', x, y + 29, 18, '#c8b8d0');
    const names = [outfit.coat?.[0] && `${outfit.coat[0]} coat`, outfit.hatName, outfit.mask?.[0]];
    label(names[0] ?? 'Coat ?', x, y + 126, 13, '#e9dff0', 150);
    label(`${names[1] ?? 'Hat ?'} · ${names[2] ?? 'Mask ?'}`, x, y + 142, 12, '#c8b8d0', 155);
  }

  function map(info) {
    const point = ([x, z]) => [160 + x * 11.8, 102 + z * 11.8];
    ctx.beginPath(); ctx.roundRect(4, 1, 312, 202, 12); ctx.fillStyle = '#341740'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = info.exposed ? '#ff3d5a' : info.watched ? '#ff90bd' : info.heat === 3 ? '#ffd166' : info.color; ctx.stroke();
    const errand = info.errand;
    for (const [x, z, name] of info.stations) {
      const [px, py] = point([x, z]), goal = name === errand.name;
      if (goal) {
        disc(px, py, errand.r * 11.8, '#e8c36a33');
        ctx.beginPath(); ctx.arc(px, py, errand.r * 11.8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * errand.done); ctx.lineWidth = 6; ctx.strokeStyle = '#ffd166'; ctx.stroke();
      }
      disc(px, py, 6, goal ? '#ffd166' : '#ffffff44');
      label(name, px, py < 100 ? py + 19 : py - 11, 10, goal ? '#ffd166' : '#a994b8', 90);
    }
    const [x, z, dir] = info.me, [px, py] = point([x, z]);
    const pulse = 13 + Math.sin(performance.now() / 160) * 3;
    disc(px, py, pulse, '#ffffff55');
    ctx.save(); ctx.translate(px, py); ctx.rotate(-dir);
    ctx.beginPath(); ctx.moveTo(0, 13); ctx.lineTo(8, -8); ctx.lineTo(-8, -8); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.restore();
    disc(px, py, 4, info.color);
  }

  let watched = false;
  function update(info) {
    if (!info) return;
    ctx.clearRect(0, 0, 320, 356);
    const playing = info.phase === 'play' || info.phase === 'brief';
    ready(0, info.phase === 'join' || info.phase === 'over' || (info.phase === 'play' && !info.charge && !info.down));
    ready(1, true);
    ready(2, !playing || info.vanish > 0);
    if (info.phase === 'join') {
      if (!info.rows) return words('Your secrets', 'Watch here once the night starts.');
      info.rows.forEach(([name, value], i) => {
        const y = 100 + i * 90, on = info.host && i === info.row;
        label(name.toUpperCase(), 160, y, 17, '#c8b8d0');
        label(on ? `‹ ${value} ›` : value, 160, y + 30, 23, on ? '#ffd166' : '#fff');
      });
      return words(info.host ? 'You pick the night' : 'Ready up', info.host ? 'Stick to choose, A to play.' : 'A to play.');
    }
    if (info.phase === 'watch') return words('The doors are closing', 'You will join the next dance.');
    if (info.phase === 'over') {
      label('#' + info.rank, 160, 165, 100);
      label(info.medal ?? `${info.score} points`, 160, 220, 26, '#ffd166');
      return words(info.rank === 1 ? 'You won!' : `You came ${info.rank} of ${info.of}`, `Score ${info.score}. A: again. X: settings.`);
    }
    map(info);
    portrait(80, 208, info.self, 'YOU', info.color);
    portrait(240, 208, info.clues, 'YOUR TARGET', '#ff90bd');
    ctx.fillStyle = '#ffffff22'; ctx.fillRect(159, 230, 2, 115);
    const clock = `${Math.floor(info.secs / 60)}:${String(info.secs % 60).padStart(2, '0')}`;
    const title = info.phase === 'brief' ? `Find yourself · ${info.secs}` : `${clock} · ${info.score} pts`;
    if (info.watched && !watched) navigator.vibrate?.([60, 40, 60]);
    watched = info.watched;
    const heat = ['', 'Target: getting warmer', 'Target: WARM, look around', 'Target: HOT, they are right here!'][info.heat];
    const note = info.exposed ? 'EXPOSED! Everyone can see your red ring.' : info.note
      || (info.watched ? 'Someone who hunts you is close. Keep moving, bow, or vanish (X).' : info.phase === 'play' && info.heat ? heat : '');
    words(title, note || (info.phase === 'brief' ? 'You are the white arrow. Move, and find who moves on the TV.'
      : info.errand.done > 0 ? 'Stay here to finish your errand…' : info.charge ? `Strike ready in ${info.charge}s · ${info.errand.name}` : `Errand: ${info.errand.name}${info.midnight ? ' · MIDNIGHT' : ''}`));
  }
  update({phase: 'join', color: '#e8c36a'});
  return {update};
}
