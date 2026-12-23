/* Synergize phone pad: first-name prompt, then four huge buttons (left, right, jump, ability) in the character's colour.
   No text while playing. TV -> phone: {synergize: {c: 0..3 character, or -1 when all four are taken}}.
   Phone -> TV: {synergize: {name}} (input itself rides the normal stick axis + buttons 0 and 2). */
const CHARS = [
  {name: 'Spring', color: '#ff6fa8', icon: 'M6 3l12 3.5L6 10l12 3.5L6 17l12 3.5'},
  {name: 'Builder', color: '#ff9a3c', icon: 'M4 21l8-9M11 4l9 9-3.5 3.5-9-9z'},
  {name: 'Heavy', color: '#4f9bff', icon: 'M5 5h14v14H5zM9 9h6v6H9z'},
  {name: 'Scout', color: '#43d68a', icon: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'},
];
// Little silhouettes so each phone shows which character it drives (no text).
const FACES = ['<circle cx="25" cy="22" r="4.5" fill="#fff"/><circle cx="36" cy="22" r="4.5" fill="#fff"/>', '<circle cx="23" cy="34" r="4.5" fill="#fff"/><circle cx="37" cy="34" r="4.5" fill="#fff"/>',
  '<circle cx="21" cy="30" r="5" fill="#fff"/><circle cx="39" cy="30" r="5" fill="#fff"/><path d="M14 22l12 3m20-3l-12 3" stroke="#10142a" stroke-width="3.5" stroke-linecap="round"/>', '<ellipse cx="30" cy="28" rx="9" ry="10" fill="#fff"/><circle cx="32" cy="28" r="4.5" fill="#10142a"/>'];
const BODIES = ['<rect x="19" y="6" width="22" height="38" rx="11"/><path d="M22 46l16 3-16 3 16 3" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
  '<rect x="13" y="16" width="34" height="38" rx="10"/><path d="M12 22a18 16 0 0 1 36 0z" fill="#ffd23f"/>', '<rect x="7" y="14" width="46" height="40" rx="6"/>', '<rect x="17" y="8" width="26" height="46" rx="13"/>'];
const SVG = 'http://www.w3.org/2000/svg';
const ARROWS = {left: 'M15 4l-8 8 8 8', right: 'M9 4l8 8-8 8', jump: 'M4 15l8-8 8 8'};

export function installSynergizePhone({actions, setAction, setAxis, send, buzz, getProfileName}) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./synergize-controller.css', import.meta.url).href + new URL(import.meta.url).search;
  document.head.append(css);

  const el = (tag, className, parent, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    parent?.append(node);
    return node;
  };
  const glyph = (d, parent, className) => {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (className) svg.setAttribute('class', className);
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.append(path);
    parent?.append(svg);
    return path;
  };

  // ---- the pad ----
  const root = el('div'), controls = document.getElementById('controls');
  root.id = 'syn';
  const move = el('div', 'syn-move', root);
  move.setAttribute('role', 'group');
  move.setAttribute('aria-label', 'Move');
  const left = el('div', 'syn-key', move), right = el('div', 'syn-key', move);
  left.setAttribute('aria-label', 'Left');
  right.setAttribute('aria-label', 'Right');
  glyph(ARROWS.left, left);
  glyph(ARROWS.right, right);
  const side = el('div', 'syn-side', root);
  const ability = el('button', 'syn-key syn-ability', side), jump = el('button', 'syn-key syn-jump', side);
  ability.type = jump.type = 'button';
  ability.setAttribute('aria-label', 'Ability');
  jump.setAttribute('aria-label', 'Jump');
  const abilityIcon = glyph(CHARS[0].icon, ability);
  glyph(ARROWS.jump, jump);
  const me = el('div', 'syn-me', side);
  me.setAttribute('role', 'img');
  const full = el('p', 'syn-full', root, 'All four characters are taken. Watch the big screen.');
  full.hidden = true;
  controls.append(root);

  let dir = 0, movePointer = null;
  const setDir = next => {
    if (next === dir) return;
    dir = next;
    left.classList.toggle('on', dir < 0);
    right.classList.toggle('on', dir > 0);
    setAxis(dir);
  };
  // One touch zone for both arrows, so a thumb can slide from left to right without lifting.
  const aim = event => setDir(window.couchPadPoint(event, move).x < 0 ? -1 : 1);
  move.addEventListener('pointerdown', event => {
    if (event.button !== 0 || movePointer !== null) return;
    event.preventDefault();
    movePointer = event.pointerId;
    move.setPointerCapture(event.pointerId);
    buzz(6);
    aim(event);
  });
  move.addEventListener('pointermove', event => { if (event.pointerId === movePointer) aim(event); });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    move.addEventListener(name, event => {
      if (event.pointerId !== movePointer) return;
      movePointer = null;
      setDir(0);
    });
  }

  const holds = new Map();
  function button(node, number) {
    let pointer = null;
    const release = () => { pointer = null; node.classList.remove('on'); setAction(actions.get(number), false); };
    node.addEventListener('pointerdown', event => {
      if (event.button !== 0 || pointer !== null) return;
      event.preventDefault();
      pointer = event.pointerId;
      node.setPointerCapture(event.pointerId);
      node.classList.add('on');
      buzz(number === 0 ? 8 : 14);
      setAction(actions.get(number), true);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      node.addEventListener(name, event => { if (event.pointerId === pointer) release(); });
    }
    holds.set(number, release);
  }
  button(jump, 0);
  button(ability, 2);

  // Anything that could leave a button stuck down lets go of everything.
  function reset() {
    movePointer = null;
    setDir(0);
    for (const release of holds.values()) release();
  }
  addEventListener('blur', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  matchMedia('(orientation: portrait)').addEventListener('change', reset);

  // ---- first name, the first thing a new phone sees. Lives outside the pad so it stays upright in portrait. ----
  const store = (key, value) => { try { value === undefined ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch {} };
  const read = key => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };
  const clean = text => text.replace(/[^\p{L}' -]/gu, '').trim().replace(/^\p{L}/u, c => c.toUpperCase()).slice(0, 12);
  let name = clean(read('synergize-name'));
  // Asked once per room on this phone: coming back to the same room (rescan, reload, new tab) goes straight to the pad.
  const roomKey = 'synergize-named:' + new URLSearchParams(location.search).get('r');
  const named = Boolean(name) && read(roomKey) === '1';

  const gate = el('div', 'syn-name', document.body);
  gate.setAttribute('role', 'dialog');
  gate.setAttribute('aria-modal', 'true');
  gate.setAttribute('aria-labelledby', 'syn-name-title');
  const form = el('form', '', gate);
  const title = el('h2', '', form, 'What’s your first name?');
  title.id = 'syn-name-title';
  const row = el('div', 'syn-row', form);
  const input = el('input', '', row);
  input.name = 'name';
  input.maxLength = 12;
  input.autocomplete = 'given-name';
  input.autocapitalize = 'words';
  input.enterKeyHint = 'go';
  input.spellcheck = false;
  input.placeholder = 'Name';
  input.required = true;
  input.setAttribute('aria-labelledby', 'syn-name-title');
  const go = el('button', '', row, 'Join');
  go.type = 'submit';
  el('p', '', form, 'This is how you show up on the big screen.');
  input.value = name || clean(getProfileName?.() ?? '');
  gate.hidden = named;
  document.body.classList.toggle('syn-asking', !named);
  input.addEventListener('input', () => {
    const fixed = input.value.replace(/[^\p{L}' -]/gu, '');
    if (fixed !== input.value) input.value = fixed;
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = clean(input.value);
    if (!value) { input.focus(); return; }
    name = value;
    store('synergize-name', name);
    store(roomKey, '1');
    gate.hidden = true;
    document.body.classList.remove('syn-asking');
    input.blur();
    sendName();
  });
  if (!named) setTimeout(() => input.focus(), 50);

  function sendName() { if (name && !document.body.classList.contains('syn-asking')) send({synergize: {name}}); }

  // ---- what the TV tells us ----
  function update(info) {
    const c = Number.isInteger(info?.c) ? info.c : null;
    const who = CHARS[c ?? -1];
    document.body.style.setProperty('--syn', who?.color ?? '#cfd6ff');
    if (who) {
      abilityIcon.setAttribute('d', who.icon);
      me.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true" fill="${who.color}" stroke="${who.color}" stroke-width="0">${BODIES[c]}${FACES[c]}</svg>`;
      me.setAttribute('aria-label', 'You are ' + who.name);
    }
    me.hidden = !who;
    root.classList.toggle('syn-none', !who);
    move.hidden = side.hidden = c === -1;
    full.hidden = c !== -1;
    sendName();   // the TV asks again after every reconnect, so it always knows who this is
  }
  update(null);
  return {update, reset};
}
