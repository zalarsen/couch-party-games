// Small visual effects for the shared screen: floating rewards on the café floor,
// banners such as "Last call", and the 3-2-1 countdown that opens each shift.
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

// A short label that rises from a point on the floor (x and y are percentages of the floor).
export function floatText(floor, text, x, y, kind = '') {
  if (!floor) return;
  const tag = node('span', text, 'fx-float ' + kind);
  tag.style.left = x + '%';
  tag.style.top = y + '%';
  floor.append(tag);
  setTimeout(() => tag.remove(), reduced() ? 900 : 1500);
}

// A burst of little hearts or sparkles around a point.
export function burst(floor, x, y, glyph = '✦', count = 6) {
  if (!floor || reduced()) return;
  for (let i = 0; i < count; i++) {
    const bit = node('span', glyph, 'fx-burst');
    const angle = (i / count) * Math.PI * 2 + Math.random() * .6;
    bit.style.left = x + '%';
    bit.style.top = y + '%';
    bit.style.setProperty('--dx', Math.cos(angle) * (38 + Math.random() * 30) + 'px');
    bit.style.setProperty('--dy', Math.sin(angle) * (30 + Math.random() * 26) - 18 + 'px');
    floor.append(bit);
    setTimeout(() => bit.remove(), 900);
  }
}

// A banner across the middle of the floor ("Last call!").
export function banner(floor, text, kind = '') {
  if (!floor) return;
  floor.querySelector('.fx-banner')?.remove();
  const strip = node('div', '', 'fx-banner ' + kind);
  strip.append(node('strong', text));
  floor.append(strip);
  setTimeout(() => strip.remove(), 2200);
}

// The opening countdown. Calls onBeat(n) for 3, 2, 1 and 0 ("Open!").
export function countdown(host, {kicker, title, detail}, onBeat, seconds = 3) {
  host.querySelector('.fx-countdown')?.remove();
  const overlay = node('div', '', 'fx-countdown');
  overlay.setAttribute('role', 'status');
  const card = node('div', '', 'fx-countdown-card');
  if (kicker) card.append(node('small', kicker));
  card.append(node('h2', title));
  if (detail) card.append(node('p', detail));
  const number = node('strong', String(seconds), 'fx-count');
  card.append(number);
  overlay.append(card);
  host.append(overlay);
  const timers = [];
  for (let beat = seconds; beat >= 0; beat--) {
    timers.push(setTimeout(() => {
      number.textContent = beat ? String(beat) : 'Open!';
      number.classList.remove('tick');
      void number.offsetWidth;
      number.classList.add('tick');
      if (!beat) overlay.classList.add('opening');
      onBeat?.(beat);
    }, (seconds - beat) * 1000));
  }
  timers.push(setTimeout(() => overlay.remove(), seconds * 1000 + 650));
  return () => {
    timers.forEach(clearTimeout);
    overlay.remove();
  };
}
