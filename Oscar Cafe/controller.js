// The phone controller for Oscar's Cat Cafe, also used for the on-screen practice pads.
// The screen is split into regions that rebuild only when their own data changes, so a
// timer ticking elsewhere never interrupts a pour or a swipe. Each minigame judges a
// tap locally for instant feedback; the shared screen stays the referee.
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};

const iconNames = new Map([
  ['☕', 'recipe-0'], ['🍓', 'recipe-1'], ['🍑', 'recipe-2'], ['🍵', 'recipe-3'],
  ['🧊', 'recipe-4'], ['🥐', 'recipe-5'], ['🫐', 'recipe-6'], ['🫖', 'recipe-7'],
  ['🥮', 'recipe-8'], ['🍨', 'recipe-9'], ['☄', 'recipe-10'], ['👻', 'recipe-11'], ['🌰', 'recipe-12'],
  ['⚡', 'recipe-13'], ['🐚', 'recipe-14'], ['🎈', 'recipe-15'], ['🥞', 'recipe-16'], ['🥨', 'recipe-17'], ['🌅', 'recipe-18'], ['🧾', 'ticket'], ['🍽', 'dishes'],
]);
const svgNamespace = 'http://www.w3.org/2000/svg';
const recipesArt = new URL('./menu-icons.svg', import.meta.url);
recipesArt.search = new URL(import.meta.url).search;

export function recipeArt(icon) {
  const name = iconNames.get(icon);
  if (!name) return make('span', icon, 'recipe-art');
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.classList.add('recipe-art');
  svg.setAttribute('viewBox', '0 0 52 52');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(svgNamespace, 'use');
  use.setAttribute('href', recipesArt.href + '#' + name);
  svg.append(use);
  return svg;
}

// Little pictures for ingredient tiles, so memory and recipe games read at a glance.
const ingredientIcons = {
  Espresso: '☕', Milk: '🥛', Strawberry: '🍓', Foam: '☁️', Peach: '🍑', Honey: '🍯', Cream: '🍦', Berries: '🍇',
  Butter: '🧈', Sugar: '🍬', Plate: '🍽️', Blueberry: '🫐', Lemon: '🍋', Mint: '🌿', Ice: '🧊', Lotus: '🪷',
  Sesame: '🌾', 'Red bean': '🫘', Custard: '🍮', Chocolate: '🍫', 'Berry sauce': '🍒', Wafer: '🧇', Spoon: '🥄',
  Napkin: '🧻', Ribbon: '🎀', Icing: '🧁', Cinnamon: '🪵', Caramel: '🍯', Oats: '🌾', Banana: '🍌', Apple: '🍎', Pumpkin: '🎃',
  Marshmallow: '☁️', Sprinkles: '✨', Cherry: '🍒', Vanilla: '🌼', Rose: '🌹', Lavender: '💜', Coconut: '🥥',
  Berry: '🍓', Pistachio: '🥜', Mango: '🥭', Kiwi: '🥝', Toast: '🍞', Egg: '🥚', Cheese: '🧀', Basil: '🌿', Tomato: '🍅', Sprig: '🌱',
};
export const ingredientIcon = name => ingredientIcons[name] ?? '•';

const defaultCoats = {pink: ['Pink', '#e88fad'], orange: ['Orange', '#e7a15f']};
const stationIcons = {tickets: '🧾', espresso: '☕', kitchen: '🥐', service: '🍽', fosters: '♥', dining: '🍽'};
const shortNames = {tickets: 'Tickets', espresso: 'Espresso', kitchen: 'Kitchen', service: 'Serve', fosters: 'Fosters', dining: 'Dining'};
const vibrate = (pattern = 8) => { try { navigator.vibrate?.(pattern); } catch {} };
const positions = ['top left', 'top middle', 'top right', 'middle left', 'center', 'middle right',
  'bottom left', 'bottom middle', 'bottom right'];
const signalGlyphs = {Moon: '☾', Star: '✦', Fish: '◇', Paw: '✿'};
// "Tickets" reads as a place on its own; the other stations take "the".
const place = (id, names) => (id === 'tickets' ? '' : 'the ') + (names[id] ?? shortNames[id] ?? id);
const timingCenters = {pour: () => 945, fizz: step => [530, 930, 1240][step]};

export function createCafeController(root, send, {haptics = true} = {}) {
  const tap = pattern => { if (haptics) vibrate(pattern); };
  const regions = new Map();
  const openStories = new Set();
  let info = null;
  let gamepadChoice;
  let shopCategory;
  let nameDraft = null;
  let scrolledOrder = null;
  const drafts = new Map();
  const toast = make('div', '', 'cafe-toast');
  toast.setAttribute('aria-live', 'polite');
  let toastTimer;
  const heading = make('h2', 'Oscar’s Cat Cafe', 'cafe-pad-title');
  heading.tabIndex = -1;
  root.replaceChildren(heading, toast);

  // Instant, local feedback. The authoritative result arrives a moment later.
  function feedback(good, text) {
    clearTimeout(toastTimer);
    toast.textContent = text ?? (good ? '✓ Nice!' : '✗ Try again');
    toast.className = 'cafe-toast show ' + (good ? 'good' : 'miss');
    root.classList.remove('flash-good', 'flash-miss');
    void root.offsetWidth;
    root.classList.add(good ? 'flash-good' : 'flash-miss');
    tap(good ? (text?.startsWith('★') ? [18, 30, 18] : 16) : [60, 40, 60]);
    toastTimer = setTimeout(() => { toast.className = 'cafe-toast'; }, 900);
  }

  // Rebuilding a region empties it for a moment. On phones that briefly shortens the page, and the browser
  // clamps the scroll position to the top. Keep the region's height and the scroll position until it is refilled.
  function scroller(el) {
    for (let node = el.parentElement; node; node = node.parentElement) {
      const {overflowY} = getComputedStyle(node);
      if (/(auto|scroll)/.test(overflowY) && node.scrollHeight > node.clientHeight) return node;
    }
    return document.scrollingElement;
  }
  function holdScroll(el) {
    if (!el.isConnected || !el.offsetHeight) return;
    const box = scroller(el);
    const top = box?.scrollTop ?? 0;
    el.style.minHeight = el.offsetHeight + 'px';
    const release = () => {
      el.style.minHeight = '';
      if (box && box.scrollTop < top) box.scrollTop = Math.min(top, box.scrollHeight - box.clientHeight);
    };
    requestAnimationFrame(() => requestAnimationFrame(release));
  }

  function region(name, key) {
    let entry = regions.get(name);
    if (!entry) {
      entry = {el: make('div', '', 'cafe-region region-' + name), key: undefined, cleanup: () => {}, live: null};
      regions.set(name, entry);
      // Keep regions in a fixed order under the heading.
      const order = ['coach', 'meta', 'shop', 'nav', 'assist', 'context'];
      const after = order.slice(order.indexOf(name) + 1).map(next => regions.get(next)?.el).find(el => el?.isConnected);
      root.insertBefore(entry.el, after ?? toast);
    }
    if (key === null) {
      entry.el.hidden = true;
      if (entry.key !== undefined) {
        entry.cleanup();
        entry.cleanup = () => {};
        entry.el.replaceChildren();
        entry.key = undefined;
        entry.live = null;
      }
      return null;
    }
    entry.el.hidden = false;
    if (entry.key === key) return null;
    const focused = entry.el.contains(document.activeElement) ? document.activeElement.dataset.choice : undefined;
    entry.cleanup();
    entry.cleanup = () => {};
    entry.live = null;
    entry.key = key;
    holdScroll(entry.el);
    entry.el.replaceChildren();
    return {
      el: entry.el,
      onCleanup(fn) {
        const previous = entry.cleanup;
        entry.cleanup = () => {
          previous();
          fn();
        };
      },
      live(fn) { entry.live = fn; },
      restoreFocus() {
        if (!focused) return;
        const match = [...entry.el.querySelectorAll('button, input')].find(el => el.dataset.choice === focused && !el.disabled);
        match?.focus({preventScroll: true});
      },
    };
  }

  // Live minigame progress for the big screen. Throttled; run/stop events go out at once.
  let peekTimer = null;
  let peekPending = null;
  let peekLast = 0;
  const flushPeek = () => {
    clearTimeout(peekTimer);
    peekTimer = null;
    if (!peekPending) return;
    peekLast = performance.now();
    send(peekPending);
    peekPending = null;
  };
  const peek = (target, value, now = false) => {
    peekPending = {action: 'peek', target, value};
    const wait = 120 - (performance.now() - peekLast);
    if (now || wait <= 0) flushPeek();
    else peekTimer ??= setTimeout(flushPeek, wait);
  };

  const button = (parent, label, action, target, value, {disabled = false, primary = false, className = '', gamepad = true} = {}) => {
    const el = make('button', label, 'cafe-button' + (primary ? ' primary' : '') + (className ? ' ' + className : ''));
    el.type = 'button';
    el.disabled = disabled;
    if (gamepad) el.dataset.gamepad = '';
    el.dataset.choice = [action, target, value?.choice ?? value?.id ?? value ?? ''].join('/');
    el.onclick = () => {
      tap(10);
      send({action, target, value});
    };
    parent.append(el);
    return el;
  };

  const showStory = (parent, story, caption) => {
    if (!story?.lines?.length) return;
    const key = caption + story.title;
    const details = make('details', '', 'cafe-story');
    details.open = openStories.has(key);
    details.ontoggle = () => {
      if (details.open) openStories.add(key);
      else openStories.delete(key);
    };
    const title = make('summary', '', 'cafe-story-title');
    title.append(make('small', caption), make('strong', story.title));
    const quote = make('blockquote');
    quote.append(...story.lines.map(line => make('p', line)), make('small', '— ' + story.speaker));
    details.append(title, quote);
    parent.append(details);
  };

  const showShift = (parent, shift) => {
    if (!shift) return;
    const panel = make('section', '', 'cafe-shift-brief');
    const name = shift.headline ?? shift.title ?? shift.name;
    const label = [shift.endless ? 'After Hours' : shift.chapter, shift.number ? 'Shift ' + shift.number : '']
      .filter(Boolean).join(' · ');
    if (label) panel.append(make('p', label, 'cafe-brief-kicker'));
    if (name) panel.append(make('strong', name));
    if (shift.brief) panel.append(make('p', shift.brief));
    if (shift.nextMenu?.length) {
      const menu = make('p', '', 'cafe-brief-menu');
      for (const item of shift.nextMenu) {
        const chip = make('span', item.name, 'menu-chip');
        chip.prepend(recipeArt(item.icon));
        menu.append(chip);
      }
      panel.append(menu);
    }
    parent.append(panel);
    showStory(parent, shift.story, 'Before opening');
  };

  // ---- Regions ----
  function paintCoach() {
    const text = info?.phase === 'active' ? info.coach : null;
    const r = region('coach', text ?? null);
    if (!r) return;
    const line = make('p', text, 'cafe-coach');
    line.prepend(make('span', '➜', 'coach-arrow'));
    r.el.append(line);
  }

  function paintMeta() {
    const {phase} = info;
    const offShift = ['lobby', 'spectator', 'paused', 'final', 'trained'].includes(phase);
    if (!offShift) return region('meta', null);
    const key = JSON.stringify([phase, info.color, info.hat, info.hats, info.menu, info.note, info.shift, info.closingStory, info.training, info.paused,
      info.gamepad, info.endless]);
    const r = region('meta', key);
    if (!r) return;
    const {color, shift, closingStory, training} = info;
    if (info.gamepad) r.el.append(make('p', 'Left stick to move · A to act · bumpers to select', 'gamepad-hint'));
    if (color && phase === 'lobby') {
      const colors = window.couchProfiles?.colors ?? defaultCoats;
      const row = make('div', '', 'cafe-coat');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', 'Cat coat');
      row.append(make('small', 'Your cat’s coat'));
      const current = color.choice || color.automatic;
      for (const [id, [label, hex]] of Object.entries(colors)) {
        const swatch = make('button', '', 'coat-swatch');
        swatch.type = 'button';
        swatch.style.setProperty('--swatch', hex);
        swatch.setAttribute('aria-label', label);
        swatch.setAttribute('aria-pressed', String(id === current));
        swatch.dataset.choice = 'coat/' + id;
        swatch.onclick = () => {
          tap(10);
          send({action: 'coat', value: id === color.automatic ? '' : id});
        };
        row.append(swatch);
      }
      r.el.append(row);
      if (info.hats?.some(hat => !hat.locked)) {
        const wardrobe = make('div', '', 'cafe-coat cafe-hats');
        wardrobe.setAttribute('role', 'group');
        wardrobe.setAttribute('aria-label', 'Hat');
        wardrobe.append(make('small', 'Your hat'));
        for (const hat of [{id: '', name: 'No hat', icon: '∅'}, ...info.hats]) {
          const pick = make('button', hat.locked ? '🔒' : hat.icon, 'hat-swatch');
          pick.type = 'button';
          pick.disabled = !!hat.locked;
          pick.setAttribute('aria-label', hat.locked ? hat.name + ' · unlock with ' + hat.need + ' achievements' : hat.name);
          pick.setAttribute('aria-pressed', String((info.hat ?? '') === hat.id));
          pick.dataset.choice = 'hat/' + hat.id;
          pick.onclick = () => {
            tap(10);
            send({action: 'hat', value: hat.id});
          };
          wardrobe.append(pick);
        }
        r.el.append(wardrobe);
      }
    }
    if (info.menu?.length) {
      const menu = make('div', '', 'cafe-menu');
      menu.setAttribute('role', 'group');
      menu.setAttribute('aria-label', 'Café menu');
      for (const option of info.menu) {
        if (option.input) {
          // Renaming a save: type on the phone, then send it to the TV.
          const form = make('form', '', 'cafe-rename');
          const field = make('input', '', 'cafe-rename-field');
          field.type = 'text';
          field.maxLength = 24;
          field.value = nameDraft ?? option.value ?? '';
          field.placeholder = 'Café name';
          field.autocomplete = 'off';
          field.enterKeyHint = 'done';
          field.setAttribute('aria-label', 'Save name');
          field.dataset.choice = 'rename-field';
          field.oninput = () => {
            nameDraft = field.value;
          };
          const submit = make('button', 'Save name', 'cafe-menu-option primary cafe-rename-save');
          submit.type = 'submit';
          form.append(field, submit);
          form.onsubmit = event => {
            event.preventDefault();
            tap(12);
            nameDraft = null;
            field.blur();
            send({action: 'rename', value: field.value});
          };
          menu.append(form);
          continue;
        }
        const choice = make('button', '', 'cafe-menu-option' + (option.primary ? ' primary' : ''));
        choice.type = 'button';
        choice.disabled = Boolean(option.disabled);
        choice.dataset.gamepad = '';
        choice.dataset.choice = 'menu/' + option.id;
        choice.append(make('strong', option.label), make('small', option.detail));
        choice.onclick = () => {
          tap(12);
          send({action: 'menu', value: option.id});
        };
        menu.append(choice);
      }
      r.el.append(menu);
    } else if (info.note) {
      r.el.append(make('p', info.note, 'cafe-note'));
    }
    if (phase === 'paused' && info.paused) {
      button(r.el, 'Resume shift', 'pause', undefined, undefined, {primary: true, className: 'cafe-resume'});
    }
    if (!training && phase === 'lobby') showShift(r.el, shift);
    if (phase === 'final' && info.endless !== false) {
      showStory(r.el, closingStory, 'Epilogue');
      button(r.el, 'Open for After Hours', 'endless', undefined, undefined, {primary: true});
    }
    r.restoreFocus();
  }

  function paintShop() {
    if (info.phase !== 'shop') return region('shop', null);
    const key = JSON.stringify([info.cash, info.shop, info.decor, info.day, info.closingStory, info.shift, info.unlocks, shopCategory]);
    const r = region('shop', key);
    if (!r) return;
    const {cash, day, shop, closingStory, shift} = info;
    const toolbar = make('div', '', 'cafe-shop-toolbar');
    const funds = make('div', '', 'shop-funds');
    funds.append(make('small', 'Shared funds'), make('strong', '$' + cash));
    toolbar.append(funds);
    const nextShift = button(toolbar, 'Open next shift ▸', 'next', day, undefined, {primary: true});
    nextShift.dataset.gamepadSecondary = '';
    r.el.append(toolbar);
    showStory(r.el, closingStory, closingStory?.beat ? 'Between shifts' : 'After closing');
    if (info.unlocks?.length) {
      const fresh = make('section', '', 'cafe-unlocks');
      fresh.append(make('p', 'New for the next shift', 'cafe-brief-kicker'));
      const list = make('ul');
      for (const item of info.unlocks) {
        const row = make('li');
        row.append(make('b', item.icon), make('strong', item.name), make('small', item.detail));
        list.append(row);
      }
      fresh.append(list);
      r.el.append(fresh);
    }
    showShift(r.el, shift);
    const items = shop ?? [];
    const pieces = info.decor ?? [];
    const categories = [...new Set(items.map(item => item.category || 'Upgrades')), ...(pieces.length ? ['Decor'] : [])];
    if (!categories.includes(shopCategory)) shopCategory = categories[0];
    if (categories.length > 1) {
      const picker = make('div', '', 'cafe-shop-categories');
      picker.setAttribute('role', 'tablist');
      picker.setAttribute('aria-label', 'Upgrade categories');
      for (const category of categories) {
        const affordable = category === 'Decor' ? pieces.filter(piece => !piece.owned && !piece.locked && piece.cost <= cash).length
          : items.filter(item => (item.category || 'Upgrades') === category && !item.locked &&
            item.cost !== undefined && item.cost <= cash).length;
        const option = make('button', category, 'cafe-tab');
        option.type = 'button';
        option.setAttribute('role', 'tab');
        option.dataset.gamepad = '';
        option.dataset.choice = 'shop-category/' + category;
        option.setAttribute('aria-selected', String(shopCategory === category));
        if (affordable) option.append(make('b', String(affordable), 'tab-badge'));
        option.onclick = () => {
          if (shopCategory === category) return;
          tap(8);
          shopCategory = category;
          paintShop();
          regions.get('shop').el.querySelector(`[data-choice="shop-category/${category}"]`)?.focus({preventScroll: true});
        };
        picker.append(option);
      }
      r.el.append(picker);
    }
    const list = make('div', '', 'cafe-shop-list');
    for (const item of items) {
      if (categories.length > 1 && (item.category || 'Upgrades') !== shopCategory) continue;
      const card = make('article', '', 'cafe-upgrade');
      const details = make('div', '', 'cafe-upgrade-details');
      const levels = make('div', '', 'cafe-upgrade-levels');
      levels.setAttribute('aria-label', 'Tier ' + item.level + ' of ' + item.max);
      for (let i = 0; i < item.max; i++) levels.append(make('span', '', i < item.level ? 'unlocked' : ''));
      details.append(make('strong', item.name), levels);
      const maxed = item.cost === undefined || item.level >= item.max;
      const note = item.locked ? item.requirement || 'Available after another shift.' : item.description;
      if (note) details.append(make('small', note));
      if (item.level > 0 && item.installed && item.installed !== note) details.append(make('small', '✓ ' + item.installed, 'cafe-installed'));
      card.append(details);
      if (maxed) card.append(make('span', 'Max tier', 'cafe-shop-state'));
      else if (item.locked) card.append(make('span', '🔒 Locked', 'cafe-shop-state'));
      else {
        const purchase = button(card, '$' + item.cost, 'buy', day, {id: item.id, level: item.level},
          {disabled: cash < item.cost, className: 'buy-button'});
        purchase.setAttribute('aria-label', item.name + ' · Upgrade to tier ' + (item.level + 1) + ' for $' + item.cost);
        card.classList.toggle('affordable', cash >= item.cost);
      }
      list.append(card);
    }
    if (shopCategory === 'Decor') {
      list.append(make('p', 'Decor shows up on the café floor. Each piece gives guests 1 more second of patience.', 'cafe-idle'));
      for (const piece of pieces) {
        const card = make('article', '', 'cafe-upgrade decor-card');
        const details = make('div', '', 'cafe-upgrade-details');
        const title = make('strong', piece.name);
        title.prepend(make('span', piece.icon + ' ', 'decor-icon'));
        details.append(title, make('small', piece.owned ? '✓ In the café' : piece.locked ? piece.requirement ?? 'Opens later in the story.' : '+1s guest patience'));
        card.append(details);
        if (piece.owned) card.append(make('span', 'Placed', 'cafe-shop-state'));
        else if (piece.locked) card.append(make('span', '🔒 Locked', 'cafe-shop-state'));
        else {
          const purchase = button(card, '$' + piece.cost, 'decor', day, {id: piece.id}, {disabled: cash < piece.cost, className: 'buy-button'});
          purchase.setAttribute('aria-label', 'Place ' + piece.name + ' for $' + piece.cost);
          card.classList.toggle('affordable', cash >= piece.cost);
        }
        list.append(card);
      }
    }
    r.el.append(list);
    r.restoreFocus();
  }

  function workStationOf(held) {
    return held?.status === 'ready' ? 'service' : held?.prep;
  }

  function paintNav() {
    if (info.phase !== 'active') return region('nav', null);
    const {stationNames, held, assist} = info;
    const key = JSON.stringify([stationNames, assist?.station]);
    const r = region('nav', key);
    if (r) {
      const strip = make('div', '', 'cafe-locations');
      strip.setAttribute('role', 'group');
      strip.setAttribute('aria-label', 'Walk to a station');
      for (const [id, title] of Object.entries(stationNames)) {
        const move = make('button', '', 'cafe-station');
        move.type = 'button';
        move.dataset.station = id;
        move.dataset.choice = 'travel/' + id;
        move.setAttribute('aria-label', title);
        move.append(recipeArt(stationIcons[id] ?? '•'), make('span', shortNames[id] ?? title));
        move.onclick = () => {
          tap(8);
          send({action: 'travel', target: id});
        };
        move.classList.toggle('help-stop', id === assist?.station);
        strip.append(move);
      }
      r.el.append(strip, make('p', '', 'cafe-location-status'));
    }
    const entry = regions.get('nav');
    const goal = workStationOf(held) ?? info.guide;
    for (const move of entry.el.querySelectorAll('.cafe-station')) {
      const id = move.dataset.station;
      const here = id === info.station;
      move.classList.toggle('here', here);
      move.classList.toggle('heading', id === info.destination && !here);
      move.classList.toggle('next-stop', id === goal && !here);
      move.setAttribute('aria-current', here ? 'location' : 'false');
    }
    const status = entry.el.querySelector('.cafe-location-status');
    const text = info.station ? 'At ' + place(info.station, info.stationNames)
      : info.destination ? 'Walking to ' + place(info.destination, info.stationNames) + '…' : 'Walk to a station to work there.';
    if (status.textContent !== text) status.textContent = text;
  }

  function paintAssist() {
    const {assist, station, stationNames, destination} = info;
    if (info.phase !== 'active' || !assist) return region('assist', null);
    const mode = station !== assist.station ? 'away' : !assist.ownerReady ? 'waiting'
      : assist.seconds > 0 ? (assist.kind === 'signal' ? 'clue' : 'charged') : 'ready';
    const key = JSON.stringify([assist.id, assist.kind, mode, assist.attempt, mode === 'clue' ? assist.clue : null,
      mode === 'clue' ? assist.step : null, destination === assist.station]);
    const r = region('assist', key);
    if (r) {
      const panel = make('section', '', 'crew-request');
      const title = make('h3', 'Help with ' + assist.recipe, 'recipe-heading');
      title.prepend(recipeArt(assist.icon));
      panel.append(title);
      if (mode === 'away') {
        panel.append(make('p', 'Your part is at the ' + stationNames[assist.station] + '.'));
        if (destination !== assist.station) button(panel, 'Go to ' + stationNames[assist.station], 'travel', assist.station, undefined, {primary: true});
      } else if (mode === 'waiting') {
        panel.append(make('p', 'Waiting for your teammate at the ' + stationNames[assist.ownerStation] + '.'));
      } else if (mode === 'clue') {
        panel.append(make('p', 'Read these symbols aloud, in order.'));
        const sequence = make('ol', '', 'signal-sequence clue');
        assist.clue.forEach((symbol, index) => {
          const token = make('li', (signalGlyphs[symbol] ?? '') + ' ' + symbol, index === assist.step ? 'current' : index < assist.step ? 'called' : '');
          if (index === assist.step) token.setAttribute('aria-current', 'step');
          sequence.append(token);
        });
        panel.append(sequence, make('p', '', 'crew-timing'));
      } else if (mode === 'charged') {
        panel.append(make('p', 'Charged! Tell your teammate to catch it now.', 'crew-live'), make('p', '', 'crew-timing'));
      } else {
        panel.append(make('p', assist.kind === 'signal' ? 'Open the clue card, then call out the symbols.'
          : 'Tell your teammate you’re ready, then charge their station.'));
        button(panel, assist.kind === 'signal' ? 'Open clue card' : 'Charge their station ⚡',
          'assist', assist.id, {attempt: assist.attempt}, {primary: true, className: 'big-action'});
      }
      r.el.append(panel);
      r.live(() => {
        const timing = r.el.querySelector('.crew-timing');
        if (timing) timing.textContent = (mode === 'clue' ? 'Clue card closes in ' : '') + (info.assist?.seconds ?? 0) + 's';
      });
      r.restoreFocus();
    }
    regions.get('assist').live?.();
  }

  // ---- The station context: tickets, fosters, oven, tables, or the minigame ----
  function paintContext() {
    if (info.phase !== 'active') {
      root.classList.remove('in-minigame');
      return region('context', null);
    }
    const {held, station} = info;
    const atWork = held && station === workStationOf(held);
    // While a minigame is open, only the minigame (and any teammate request) shows, so there is nothing above it to scroll to.
    root.classList.toggle('in-minigame', !!atWork);
    if (atWork) return paintMinigame();
    if (held) {
      const key = JSON.stringify(['carry', held.id, held.status, held.recipe, held.stage, workStationOf(held), info.handoff]);
      const r = region('context', key);
      if (r) {
        const card = make('section', '', 'carry-card');
        const title = make('h3', held.recipe, 'recipe-heading');
        title.prepend(recipeArt(held.icon));
        card.append(title, make('p', held.status === 'ready' ? 'Ready! Carry it to the ' + info.stationNames.service + '.'
          : (held.stages > 1 ? 'Step ' + (held.stage + 1) + ' of ' + held.stages + ' · ' : '') + held.stageLabel + ' at the ' + info.stationNames[held.prep] + '.'));
        const actions = make('div', '', 'cafe-actions');
        button(actions, 'Go to ' + shortNames[workStationOf(held)], 'travel', workStationOf(held), undefined, {primary: true});
        if (info.handoff) button(actions, 'Hand to teammate', 'handoff', held.id);
        if (held.status === 'prep') button(actions, 'Return ticket', 'release', held.id, undefined, {className: 'quiet-button'});
        card.append(actions);
        r.el.append(card);
        r.restoreFocus();
      }
      return;
    }
    if (station === 'tickets') return paintTickets();
    if (station === 'fosters') return paintFosters();
    if (station === 'kitchen' && info.oven) return paintOven();
    if (station === 'dining') {
      const r = region('context', JSON.stringify(['dining', info.dishes]));
      if (!r) return;
      const card = make('section', '', 'dining-card');
      card.append(make('h3', 'Dining room'));
      if (!info.dishes) card.append(make('p', 'All tables are clean. ✨', 'cafe-idle'));
      else {
        const plates = make('div', '', 'dish-stack');
        for (let i = 0; i < Math.min(5, info.dishes); i++) plates.append(make('span', '🍽'));
        card.append(plates);
        button(card, 'Clear a table · ' + info.dishes + ' waiting', 'clear', undefined, undefined, {primary: true, className: 'big-action'});
      }
      r.el.append(card);
      r.restoreFocus();
      return;
    }
    const r = region('context', JSON.stringify(['idle', station]));
    if (!r) return;
    r.el.append(make('p', station ? 'Nothing to do here right now. Tickets has orders; the Foster room has cats.'
      : 'Drag the stick, or tap a station above, to walk there.', 'cafe-idle'));
  }

  function paintTickets() {
    const {orders} = info;
    const key = JSON.stringify(['tickets', orders.map(order => [order.id, order.name])]);
    const r = region('context', key);
    if (r) {
      const card = make('section', '', 'tickets-card');
      card.append(make('h3', orders.length ? 'Pick an order' : 'Order tickets'));
      if (!orders.length) card.append(make('p', 'No open tickets. Check on the fosters!', 'cafe-idle'));
      const list = make('div', '', 'ticket-list');
      for (const order of orders) {
        const ticket = button(list, '', 'claim', order.id, undefined, {className: 'ticket-button' + (order.vip ? ' vip' : '')});
        const body = make('span', '', 'ticket-body');
        const name = make('strong', order.name);
        if (order.tag) name.prepend(make('span', (order.vip ? '★ ' : '♥ ') + order.tag + ' · ', 'vip-tag'));
        else if (order.vip) name.prepend(make('span', '★ VIP ', 'vip-tag'));
        body.append(name, make('small', (order.steps > 1 ? order.steps + ' steps · ' : '') + '$' + order.value + (order.vip ? ' + critic tip' : '')));
        ticket.append(recipeArt(order.icon), body, make('i', '', 'ticket-patience'));
        ticket.dataset.order = String(order.id);
      }
      card.append(list);
      r.el.append(card);
      r.restoreFocus();
    }
    const entry = regions.get('context');
    for (const order of orders) {
      const ticket = entry.el.querySelector(`[data-order="${order.id}"]`);
      if (!ticket) continue;
      ticket.style.setProperty('--patience', String(order.patience));
      ticket.classList.toggle('urgent', order.seconds !== null && order.seconds <= 8);
    }
  }

  function paintFosters() {
    const {cats} = info;
    const key = JSON.stringify(['fosters', cats.map(cat => [cat.id, cat.name, cat.coat])]);
    const r = region('context', key);
    if (r) {
      const card = make('section', '', 'fosters-card');
      card.append(make('h3', 'Foster room'));
      if (!cats.length) card.append(make('p', info.noFostersNote || 'New fosters arrive next shift.', 'cafe-idle'));
      for (const cat of cats) {
        const row = make('article', '', 'cafe-care ' + cat.coat);
        row.dataset.cat = String(cat.id);
        const profile = make('div', '', 'care-profile');
        profile.append(make('strong', cat.name), make('span', '', 'care-hearts'));
        if (cat.trait) {
          const trait = make('small', cat.trait.icon + ' ' + cat.trait.name + ' · ' + cat.trait.blurb, 'care-trait');
          profile.append(trait);
        }
        const meters = make('div', '', 'care-meters');
        for (const [kind, label] of [['food', 'Food'], ['joy', 'Play']]) {
          const meter = make('span', '', 'care-meter ' + kind);
          meter.append(make('small', label), make('i'));
          meters.append(meter);
        }
        const actions = make('div', '', 'care-actions');
        button(actions, '🐟 Feed', 'feed', cat.id, undefined, {className: 'care-feed'});
        button(actions, '🧶 Play', 'play', cat.id, undefined, {className: 'care-play'});
        button(actions, '♥ Adopt', 'adopt', cat.id, undefined, {primary: true, className: 'care-adopt'});
        row.append(profile, meters, actions);
        card.append(row);
      }
      r.el.append(card);
      r.restoreFocus();
    }
    const entry = regions.get('context');
    for (const cat of cats) {
      const row = entry.el.querySelector(`[data-cat="${cat.id}"]`);
      if (!row) continue;
      const hearts = '♥'.repeat(cat.trust) + '♡'.repeat(3 - cat.trust);
      const heartsEl = row.querySelector('.care-hearts');
      if (heartsEl.textContent !== hearts) heartsEl.textContent = hearts;
      row.querySelector('.care-meter.food').style.setProperty('--level', String(cat.food / 100));
      row.querySelector('.care-meter.joy').style.setProperty('--level', String(cat.joy / 100));
      row.querySelector('.care-meter.food').classList.toggle('low', cat.hungry);
      row.querySelector('.care-meter.joy').classList.toggle('low', cat.bored);
      row.querySelector('.care-feed').disabled = !cat.feed;
      row.querySelector('.care-play').disabled = !cat.play;
      const adopt = row.querySelector('.care-adopt');
      adopt.hidden = !cat.adopt;
      const fee = Number.isInteger(cat.adoptionFee) && cat.adoptionFee > 0 ? cat.adoptionFee : 18;
      const label = '♥ Adopt · +$' + fee;
      if (adopt.textContent !== label) adopt.textContent = label;
      row.classList.toggle('ready', cat.adopt);
    }
  }

  function paintOven() {
    const {oven} = info;
    const state = oven.seconds > 0 ? 'baking' : oven.overdone ? 'overdone' : 'ready';
    const r = region('context', JSON.stringify(['oven', oven.id, state]));
    if (r) {
      const card = make('section', '', 'oven-card ' + state);
      card.append(make('h3', 'Oven · ' + oven.name));
      const window = make('div', '', 'oven-window' + (state === 'baking' ? ' heating' : ''));
      window.append(make('span', '🥐'));
      card.append(window, make('p', '', 'oven-status'));
      if (state !== 'baking') button(card, state === 'overdone' ? 'Remove overdone bake' : 'Collect ' + oven.name, 'collect', oven.id,
        undefined, {primary: true, className: 'big-action'});
      r.el.append(card);
      r.restoreFocus();
    }
    const status = regions.get('context').el.querySelector('.oven-status');
    if (status) status.textContent = state === 'baking' ? 'Baking · ' + info.oven.seconds + 's. Keep working while it bakes.'
      : state === 'ready' ? 'Ding! Collect it before it overbakes.' : 'Too long in the oven. Remove it and bake a fresh tray.';
  }

  // ---- Minigames ----
  function paintMinigame() {
    const {held} = info;
    const {seconds, patience, ...stable} = held;
    const key = JSON.stringify(['game', stable, info.station, info.handoff, held.kind === 'bake' ? !!info.oven : null,
      ['signal', 'sync'].includes(held.kind) ? seconds > 0 : null]);
    const r = region('context', key);
    if (r) buildMinigame(r);
    const entry = regions.get('context');
    const strip = entry.el.querySelector('.patience-strip');
    if (strip) {
      strip.style.setProperty('--patience', String(patience ?? 1));
      strip.classList.toggle('urgent', (patience ?? 1) < .25);
    }
    entry.live?.();
  }

  function buildMinigame(r) {
    const {held} = info;
    const {id, kind, icon, recipe, status, pattern, step, attempt, ingredients, stages, stage, stageLabel} = held;
    const training = info.training;
    const card = make('section', '', 'cafe-minigame kind-' + kind);
    const head = make('div', '', 'minigame-head');
    const title = make('h3', recipe, 'recipe-heading');
    title.prepend(recipeArt(icon));
    head.append(title);
    if (stages > 1 && status !== 'ready') {
      const progress = make('div', '', 'stage-pips');
      progress.setAttribute('aria-label', 'Step ' + (stage + 1) + ' of ' + stages);
      for (let i = 0; i < stages; i++) progress.append(make('i', '', i < stage ? 'done' : i === stage ? 'current' : ''));
      head.append(progress);
    }
    card.append(head, make('i', '', 'patience-strip'));
    if (status !== 'ready' && stageLabel !== recipe) card.append(make('p', stageLabel, 'minigame-label'));
    r.el.append(card);
    if (status === 'prep') showTip(card, kind, step, attempt);
    const area = make('div', '', 'minigame-area');
    card.append(area);
    const builders = {
      knead: buildKnead, stack: buildStack,
      bake: buildBake, signal: buildTeam, sync: buildTeam, orbit: buildOrbit, balance: buildPuzzle, trail: buildPuzzle,
      measure: buildMeasure, whisk: buildWhisk, pack: buildPack, decorate: buildDecorate, pour: buildTiming, fizz: buildTiming,
      brew: buildTiming, recipe: buildIngredients, memory: buildIngredients,
      whack: buildWhack, sort: buildSort, change: buildChange, slide: buildSlide,
    };
    if (status === 'ready') {
      area.append(make('p', 'Order ready!', 'ready-banner'));
      button(area, 'Serve order', 'serve', id, undefined, {primary: true, className: 'big-action'});
    } else {
      (builders[kind] ?? buildIngredients)(area, r, {id, kind, pattern, step, attempt, ingredients, stage, held, training, stageLabel});
    }
    if (status === 'prep') {
      const extras = make('div', '', 'minigame-extras');
      if (info.handoff) button(extras, 'Hand to teammate', 'handoff', id, undefined, {className: 'quiet-button'});
      button(extras, 'Return ticket', 'release', id, undefined, {className: 'quiet-button', gamepad: false});
      card.append(extras);
    }
    r.restoreFocus();
    // Short landscape screens: bring the minigame into view instead of the header and station strip.
    // Only once per order: later redraws (a new step or round) must not pull the phone away from where the player scrolled.
    if (status === 'prep' && scrolledOrder !== id &&
        matchMedia('(orientation: landscape) and (max-height: 560px), (orientation: portrait) and (max-width: 560px)').matches) {
      scrolledOrder = id;
      requestAnimationFrame(() => card.scrollIntoView({block: 'start', behavior: 'smooth'}));
    }
  }

  // Disable a group until the result comes back, with a safety re-enable.
  function lockUntilReply(r, elements) {
    elements.forEach(el => { el.disabled = true; });
    const timer = setTimeout(() => elements.forEach(el => { if (el.isConnected) el.disabled = false; }), 1400);
    r.onCleanup(() => clearTimeout(timer));
  }

  // Knead: tap the dough fast enough to hit the count before the timer runs out.
  function buildKnead(area, r, {id, pattern, step, attempt, held}) {
    const target = info.training ? 6 : pattern[step];
    const window = held.kneadWindow ?? 4000;
    area.append(make('p', 'Round ' + (step + 1) + ' of ' + pattern.length + ' · Tap the dough ' + target + ' times before the timer runs out.', 'minigame-hint'));
    if (held.lastMiss) area.append(make('p', 'Too slow. The dough needs more work. Try again!', 'miss-note'));
    const bowl = make('div', '', 'knead-bowl');
    const dough = make('span', '', 'knead-dough');
    const count = make('b', '0 / ' + target, 'knead-count');
    bowl.append(dough, count);
    const timer = make('div', '', 'knead-timer');
    const sand = make('i');
    timer.append(sand);
    area.append(bowl, timer);
    const pad = button(area, 'Knead!', 'knead', id, {attempt}, {primary: true, className: 'big-action knead-button'});
    let taps = 0;
    let started = null;
    let frame;
    let done = false;
    r.onCleanup(() => cancelAnimationFrame(frame));
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(frame);
      const ms = Math.round(performance.now() - started);
      const good = taps >= target && ms <= window + 250;
      feedback(good, good ? (ms < window * .6 ? '★ Speedy!' : '✓ Smooth dough!') : '✗ Too slow');
      peek(id, {kind: 'knead', fill: Math.min(1, taps / target), zone: [.97, 1]}, true);
      lockUntilReply(r, [pad]);
      send({action: 'knead', target: id, value: {attempt, taps, ms}});
    };
    const tick = now => {
      const left = Math.max(0, 1 - (now - started) / window);
      sand.style.transform = `scaleX(${left.toFixed(4)})`;
      if (left <= 0) finish();
      else frame = requestAnimationFrame(tick);
    };
    pad.onclick = () => {
      if (done || pad.disabled) return;
      if (started === null) {
        started = performance.now();
        frame = requestAnimationFrame(tick);
      }
      taps++;
      tap(8);
      count.textContent = taps + ' / ' + target;
      dough.style.setProperty('--knead', String(Math.min(1, taps / target)));
      bowl.classList.remove('squish');
      void bowl.offsetWidth;
      bowl.classList.add('squish');
      peek(id, {kind: 'knead', fill: Math.min(1, taps / target), zone: [.97, 1]});
      if (taps >= target) finish();
    };
  }

  // A one-line how-to the first time each minigame shows up, remembered on this phone.
  const kindTips = {
    knead: 'Tap fast! Reach the count before the sand runs out.',
    stack: 'Tap Drop when the sliding layer is over the plate.',
    bake: 'Load the tray, then go do other work. Collect it when the oven rings.',
    signal: 'One of you reads the clue, the other calls it out. Talk to each other!',
    sync: 'Both baristas must act together. Call it out, then go!',
    orbit: 'Tap when the comet crosses the gold window.',
    balance: 'Pick weights that add up to the target.',
    trail: 'Tap the tiles in order from the start to the end. Walls are off limits.',
    measure: 'Fill to the line, then let go.',
    whisk: 'Swipe around the bowl, or tap the marks in order.',
    pack: 'Pack the box in ticket order.',
    decorate: 'Copy the stencil: tap the same spots.',
    pour: 'Hold to pour and let go in the green.', fizz: 'Stop in the green. Each round gets quicker.', brew: 'Stop each steep in the green.',
    recipe: 'Tap the ingredients in order.', memory: 'Peek, then tap the toppings from memory.',
    whack: 'Tap each mouse when it pops up. Be quick, they hide fast!',
    sort: 'Tap Light or Dark to match each bean. One mistake and the batch is spoiled.',
    change: 'Tap coins to add up the exact change, then press Give change.',
    slide: 'Tap a macaron next to the gap to slide it. Put them in order, 1 to 8.',
  };
  const seenTips = (() => { try { return new Set(JSON.parse(localStorage.getItem('cafe-tips') || '[]')); } catch { return new Set(); } })();
  const rememberTip = kind => { seenTips.add(kind); try { localStorage.setItem('cafe-tips', JSON.stringify([...seenTips])); } catch {} };
  function showTip(card, kind, step, attempt) {
    if (!kindTips[kind] || seenTips.has(kind)) return;
    if (step > 0 || attempt > 0) return rememberTip(kind);   // they have clearly got the idea
    const tip = make('div', '', 'kind-tip');
    tip.append(make('span', kindTips[kind]));
    const got = make('button', 'Got it', 'cafe-button quiet-button');
    got.type = 'button';
    got.onclick = () => { rememberTip(kind); tip.remove(); };
    tip.append(got);
    card.append(tip);
  }

  // Whack: mice pop out of a 3 x 3 board for a moment each. Hit enough of them before the sand runs out.
  function buildWhack(area, r, {id, pattern, step, attempt, held}) {
    const need = info.training ? 3 : pattern[step];
    const limit = held.whackWindow ?? 9000, life = Math.max(620, 1050 - step * 140), spare = 4;
    area.append(make('p', 'Round ' + (step + 1) + ' of ' + pattern.length + ' · Whack ' + need + ' mice before the sand runs out.', 'minigame-hint'));
    if (held.lastMiss) area.append(make('p', 'They got away with the crumbs. Try again!', 'miss-note'));
    const count = make('b', '🐭 0 / ' + need, 'whack-count');
    const timer = make('div', '', 'knead-timer'), sand = make('i');
    timer.append(sand);
    const board = make('div', '', 'whack-board');
    const holes = Array.from({length: 9}, () => {
      const hole = make('button', '', 'whack-hole');
      hole.type = 'button';
      hole.setAttribute('aria-label', 'Mouse hole');
      board.append(hole);
      return hole;
    });
    const start = make('button', 'Start!', 'cafe-button primary big-action');
    start.type = 'button';
    area.append(count, timer, board, start);
    let hits = 0, spawned = 0, begun = null, done = false, active = -1, hideTimer, popTimer, frame;
    r.onCleanup(() => { clearTimeout(hideTimer); clearTimeout(popTimer); cancelAnimationFrame(frame); });
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(hideTimer);
      clearTimeout(popTimer);
      cancelAnimationFrame(frame);
      holes.forEach(hole => { hole.disabled = true; hole.className = 'whack-hole'; hole.textContent = ''; });
      const good = hits >= need;
      feedback(good, good ? (hits >= need && spawned <= need + 1 ? '★ Pantry cleared!' : '✓ Mice chased off!') : '✗ They escaped');
      peek(id, {kind: 'whack', fill: Math.min(1, hits / need)}, true);
      lockUntilReply(r, [start]);
      send({action: 'whack', target: id, value: {attempt, hits, ms: Math.round(performance.now() - begun)}});
    };
    const hide = () => {
      if (active >= 0) { holes[active].className = 'whack-hole'; holes[active].textContent = ''; }
      active = -1;
    };
    const pop = () => {
      if (done) return;
      hide();
      if (spawned >= need + spare) return finish();
      let cell;
      do cell = Math.floor(Math.random() * 9); while (cell === active);
      active = cell;
      spawned++;
      holes[cell].className = 'whack-hole up';
      holes[cell].textContent = '🐭';
      hideTimer = setTimeout(() => { hide(); popTimer = setTimeout(pop, 160); }, life);
    };
    holes.forEach((hole, index) => {
      hole.onpointerdown = event => {
        event.preventDefault();
        if (done || begun === null || index !== active) return;
        hits++;
        clearTimeout(hideTimer);
        hole.className = 'whack-hole hit';
        hole.textContent = '💥';
        active = -1;
        tap(14);
        count.textContent = '🐭 ' + hits + ' / ' + need;
        peek(id, {kind: 'whack', fill: Math.min(1, hits / need)});
        if (hits >= need) return setTimeout(finish, 180);
        popTimer = setTimeout(pop, 220);
      };
    });
    start.onclick = () => {
      if (begun !== null) return;
      begun = performance.now();
      start.hidden = true;
      const tick = now => {
        const left = Math.max(0, 1 - (now - begun) / limit);
        sand.style.transform = `scaleX(${left.toFixed(4)})`;
        if (left <= 0) finish();
        else frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      pop();
    };
  }

  // Sort: beans roll in one at a time. Tap the bin that matches before the next one pushes it off the belt.
  function buildSort(area, r, {id, pattern, step, attempt, held}) {
    const goal = pattern[step], allow = Math.max(900, 1600 - step * 250);
    area.append(make('p', 'Batch ' + (step + 1) + ' of ' + pattern.length + ' · Sort ' + goal + ' beans without a mistake.', 'minigame-hint'));
    if (held.lastMiss) area.append(make('p', 'A bean landed in the wrong bin. New batch!', 'miss-note'));
    const count = make('b', 'Sorted 0 / ' + goal, 'sort-count');
    const timer = make('div', '', 'knead-timer'), sand = make('i');
    timer.append(sand);
    const belt = make('div', '', 'sort-belt'), bean = make('span', '', 'sort-bean');
    belt.append(bean);
    const bins = make('div', '', 'sort-bins');
    const light = make('button', '☀ Light', 'cafe-button sort-bin light'), dark = make('button', '🌙 Dark', 'cafe-button sort-bin dark');
    light.type = dark.type = 'button';
    light.dataset.gamepad = dark.dataset.gamepad = '';
    bins.append(light, dark);
    area.append(count, timer, belt, bins);
    let right = 0, wrong = 0, kind = Math.random() < .5 ? 'light' : 'dark', begun = false, done = false, since = 0, frame;
    const show = () => { bean.className = 'sort-bean ' + kind; since = performance.now(); sand.style.transform = 'scaleX(1)'; };
    show();
    r.onCleanup(() => cancelAnimationFrame(frame));
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(frame);
      const good = wrong === 0 && right >= goal;
      feedback(good, good ? (allow < 1300 ? '★ Sharp sorting!' : '✓ Sorted!') : '✗ Spoiled batch');
      peek(id, {kind: 'sort', fill: Math.min(1, right / goal)}, true);
      lockUntilReply(r, [light, dark]);
      send({action: 'sort', target: id, value: {attempt, right, wrong}});
    };
    const tick = now => {
      if (done) return;
      const left = Math.max(0, 1 - (now - since) / allow);
      sand.style.transform = `scaleX(${left.toFixed(4)})`;
      if (left <= 0) { wrong++; bean.classList.add('lost'); return finish(); }
      frame = requestAnimationFrame(tick);
    };
    const choose = which => () => {
      if (done || light.disabled) return;
      if (!begun) { begun = true; frame = requestAnimationFrame(tick); }
      if (which !== kind) { wrong++; tap([40, 30, 40]); return finish(); }
      right++;
      tap(10);
      count.textContent = 'Sorted ' + right + ' / ' + goal;
      peek(id, {kind: 'sort', fill: Math.min(1, right / goal)});
      if (right >= goal) return finish();
      kind = Math.random() < .5 ? 'light' : 'dark';
      belt.classList.remove('shift'); void belt.offsetWidth; belt.classList.add('shift');
      show();
    };
    light.onclick = choose('light');
    dark.onclick = choose('dark');
  }

  // Change: tap coins to count out exactly what the guest is owed.
  function buildChange(area, r, {id, pattern, step, attempt, held}) {
    const due = pattern[step], paid = due <= 7 ? 10 : 20, price = paid - due;
    area.append(make('p', 'Guest ' + (step + 1) + ' of ' + pattern.length + ' · The order is $' + price + ' and they paid $' + paid + '.', 'minigame-hint'));
    area.append(make('p', 'Count out $' + due + ' in change.', 'change-due'));
    if (held.lastMiss) area.append(make('p', 'That was not the right change. Try again!', 'miss-note'));
    const tray = make('div', '', 'change-tray'), total = make('b', '$0', 'change-total');
    const pile = make('span', '', 'change-pile');
    tray.append(pile, total);
    const coinRow = make('div', '', 'change-coins');
    const taken = [];
    const paint = () => {
      const sum = taken.reduce((a, b) => a + b, 0);
      total.textContent = '$' + sum;
      total.classList.toggle('over', sum > due);
      pile.replaceChildren(...taken.map(value => make('i', '$' + value, 'coin coin-' + value)));
      give.disabled = !taken.length;
      peek(id, {kind: 'change', fill: Math.min(1, sum / due)});
    };
    for (const value of held.coins ?? [1, 2, 5]) {
      const coin = make('button', '$' + value, 'coin-button coin-' + value);
      coin.type = 'button';
      coin.dataset.gamepad = '';
      coin.onclick = () => { if (taken.length < 24) { taken.push(value); tap(8); paint(); } };
      coinRow.append(coin);
    }
    const row = make('div', '', 'change-actions');
    const undo = make('button', 'Undo', 'cafe-button quiet-button');
    undo.type = 'button';
    undo.onclick = () => { taken.pop(); paint(); };
    const give = make('button', 'Give change', 'cafe-button primary big-action');
    give.type = 'button';
    give.dataset.gamepad = '';
    row.append(undo, give);
    area.append(tray, coinRow, row);
    paint();
    give.onclick = () => {
      const sum = taken.reduce((a, b) => a + b, 0);
      const good = sum === due;
      feedback(good, good ? (taken.length <= Math.ceil(due / 5) + 1 ? '★ Exact, and tidy!' : '✓ Exact change!') : sum > due ? '✗ Too much' : '✗ Not enough');
      peek(id, {kind: 'change', fill: 1}, true);
      lockUntilReply(r, [give, undo]);
      send({action: 'change', target: id, value: {attempt, sum}});
    };
  }

  // Slide: a 3 x 3 box of macarons with one gap. Slide them into order. The café replays your taps to check.
  function buildSlide(area, r, {id, pattern, attempt, held}) {
    const start = pattern[0], hues = ['#ff8a8a', '#ffb86b', '#ffe36b', '#9fe37b', '#6fe3c9', '#6fb7ff', '#a58bff', '#ff8bd8'];
    const neighbours = cell => [cell % 3 ? cell - 1 : -1, cell % 3 < 2 ? cell + 1 : -1, cell > 2 ? cell - 3 : -1, cell < 6 ? cell + 3 : -1].filter(n => n >= 0);
    const draft = drafts.get('slide')?.key === id + '/' + attempt ? drafts.get('slide') : {key: id + '/' + attempt, board: [...start], moves: []};
    drafts.set('slide', draft);
    area.append(make('p', 'Put the macarons in order, 1 to 8, with the gap in the corner.', 'minigame-hint'));
    if (held.lastMiss) area.append(make('p', 'Not in order yet. The box was reset. Try again!', 'miss-note'));
    const box = make('div', '', 'slide-box');
    const status = make('b', '', 'slide-count');
    const reset = make('button', 'Reset box', 'cafe-button quiet-button');
    reset.type = 'button';
    area.append(box, status, reset);
    let done = false;
    const solved = () => draft.board.every((v, i) => v === (i + 1) % 9);
    const paint = () => {
      box.replaceChildren(...draft.board.map((tile, cell) => {
        const node = make('button', tile ? String(tile) : '', 'slide-tile' + (tile ? '' : ' gap'));
        node.type = 'button';
        if (tile) { node.style.setProperty('--hue', hues[tile - 1]); node.dataset.gamepad = ''; node.setAttribute('aria-label', 'Macaron ' + tile); }
        else node.disabled = true;
        node.onclick = () => move(cell);
        return node;
      }));
      const home = draft.board.filter((v, i) => v && v === i + 1).length;
      status.textContent = 'Moves ' + draft.moves.length + ' · ' + home + ' of 8 in place';
      peek(id, {kind: 'slide', fill: home / 8});
    };
    const move = cell => {
      if (done) return;
      const gap = draft.board.indexOf(0);
      if (!neighbours(gap).includes(cell)) return;
      [draft.board[gap], draft.board[cell]] = [draft.board[cell], draft.board[gap]];
      draft.moves.push(cell);
      tap(8);
      paint();
      if (solved() || draft.moves.length >= 80) finish();
    };
    const finish = () => {
      done = true;
      const good = solved();
      feedback(good, good ? (draft.moves.length <= 30 ? '★ Tidy box!' : '✓ All in order!') : '✗ Too many moves');
      peek(id, {kind: 'slide', fill: good ? 1 : .5}, true);
      lockUntilReply(r, [reset]);
      drafts.delete('slide');
      send({action: 'slide', target: id, value: {attempt, moves: draft.moves}});
    };
    reset.onclick = () => { draft.board = [...start]; draft.moves = []; paint(); };
    paint();
  }

  // Stack: a layer glides back and forth over the plate. Drop it when it is centred.
  function buildStack(area, r, {id, pattern, step, attempt, held}) {
    const period = held.stackPeriod ?? 1500;
    const tolerance = held.stackTolerance ?? .2;
    area.append(make('p', 'Layer ' + (step + 1) + ' of ' + pattern.length + ' · Drop it when it slides over the plate.', 'minigame-hint'));
    if (held.lastMiss) area.append(make('p', 'It wobbled off. Try that layer again.', 'miss-note'));
    const rig = make('div', '', 'stack-rig');
    const lane = make('div', '', 'stack-lane');
    const zone = make('span', '', 'stack-zone');
    zone.style.left = ((.5 - tolerance) * 100) + '%';
    zone.style.width = (tolerance * 200) + '%';
    const mover = make('b', '', 'stack-layer moving');
    lane.append(zone, mover);
    const tower = make('div', '', 'stack-tower');
    for (let i = 0; i < step; i++) tower.append(make('b', '', 'stack-layer placed'));
    tower.append(make('span', '', 'stack-plate'));
    rig.append(lane, tower);
    area.append(rig);
    const drop = button(area, 'Drop!', 'stack', id, {attempt}, {primary: true, className: 'big-action'});
    const draftKey = [id, held.stage, step, attempt].join('/');
    const run = drafts.get('stack')?.key === draftKey ? drafts.get('stack') : {key: draftKey, start: performance.now()};
    drafts.set('stack', run);
    const position = elapsed => {
      const phase = (elapsed % period) / period;
      return phase < .5 ? phase * 2 : 2 - phase * 2;
    };
    let frame;
    const animate = now => {
      const spot = position(now - run.start);
      mover.style.left = (spot * 100) + '%';
      const inside = Math.abs(spot - .5) <= tolerance;
      if (inside !== lane.classList.contains('in-zone')) lane.classList.toggle('in-zone', inside);
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    r.onCleanup(() => cancelAnimationFrame(frame));
    peek(id, {kind: 'stack', run: period, loop: true, bounce: true, zone: [.5 - tolerance, .5 + tolerance], offset: (performance.now() - run.start) % period}, true);
    drop.onclick = () => {
      const elapsed = (performance.now() - run.start) % period;
      cancelAnimationFrame(frame);
      const miss = Math.abs(position(elapsed) - .5);
      const good = miss <= tolerance;
      feedback(good, good ? (miss < tolerance * .35 ? '★ Perfect stack!' : '✓ Stacked!') : '✗ Wobbly');
      peek(id, {kind: 'stack', fill: position(elapsed), zone: [.5 - tolerance, .5 + tolerance]}, true);
      drafts.delete('stack');
      lockUntilReply(r, [drop]);
      send({action: 'stack', target: id, value: {attempt, elapsed}});
    };
  }

  function buildBake(area, r, {id}) {
    const busy = !!info.oven;
    const oven = make('div', '', 'oven-window big');
    oven.append(make('span', '🥐'));
    area.append(oven, make('p', busy ? 'The oven is busy. Wait for it to ring.' : 'Load the tray. Either barista can take it out when it rings.', 'minigame-hint'));
    button(area, 'Start bake 🔥', 'bake', id, undefined, {disabled: busy, primary: true, className: 'big-action'});
  }

  function buildTeam(area, r, {id, kind, step, attempt, held}) {
    const team = make('div', '', 'crew-request crew-owner');
    const waiting = 'Ask your teammate to help from the ' + info.stationNames[held.partner] + '.';
    const live = held.seconds > 0;
    if (kind === 'signal') {
      team.append(make('p', live ? 'Enter the symbols your teammate calls out.' : waiting),
        make('strong', 'Signal ' + (step + 1) + ' / ' + held.steps, 'signal-count'));
      const symbols = make('div', '', 'signal-pad');
      held.signals.forEach((symbol, choice) => {
        const key = button(symbols, '', 'signal', id, {choice, attempt}, {disabled: !live, className: 'signal-key'});
        key.append(make('b', signalGlyphs[symbol] ?? '•'), make('span', symbol));
        key.dataset.symbol = symbol.toLowerCase();
      });
      team.append(symbols);
    } else {
      team.append(make('p', live ? 'Your teammate charged it. Catch it now!' : waiting));
      button(team, live ? 'Catch the charge! ⚡' : 'Waiting for charge…', 'sync', id, {attempt},
        {disabled: !live, primary: true, className: 'big-action' + (live ? ' charged' : '')});
    }
    const timing = make('p', '', 'crew-timing');
    team.append(timing);
    if (held.lastMiss) team.append(make('p', 'That didn’t match. Ask your teammate to repeat it.', 'miss-note'));
    area.append(team);
    r.live(() => { timing.textContent = info.held?.seconds ? info.held.seconds + 's remaining' : ''; });
  }

  function buildOrbit(area, r, {id, pattern, step, attempt, held}) {
    const target = pattern[step];
    const period = held.orbitPeriod;
    const track = make('div', '', 'comet-track');
    track.setAttribute('aria-hidden', 'true');
    for (let lane = 0; lane < 8; lane++) track.append(make('span', lane === target ? '✦' : '', lane === target ? 'comet-target' : ''));
    const comet = make('i', '', 'comet-cursor');
    track.append(comet);
    area.append(make('p', 'Comet ' + (step + 1) + ' / ' + pattern.length + ' · Catch it in the gold window.', 'minigame-hint'), track);
    if (held.lastMiss) area.append(make('p', 'It flew past. Launch another comet.', 'miss-note'));
    const runner = button(area, 'Launch comet', 'orbit', id, {attempt}, {primary: true, className: 'big-action'});
    const draftKey = [id, held.stage, attempt].join('/');
    const run = drafts.get('orbit')?.key === draftKey ? drafts.get('orbit') : {key: draftKey};
    drafts.set('orbit', run);
    let frame;
    const animate = now => {
      comet.style.transform = `translateX(${((now - run.launched) % period) / period * track.clientWidth}px)`;
      frame = requestAnimationFrame(animate);
    };
    const zone = [target / 8, (target + 1) / 8];
    const go = () => {
      peek(id, {kind: 'orbit', run: period, loop: true, zone, offset: performance.now() - run.launched}, true);
      runner.textContent = 'Catch!';
      frame = requestAnimationFrame(animate);
    };
    if (run.launched !== undefined) go();
    runner.onclick = () => {
      tap(10);
      if (run.launched === undefined) {
        run.launched = performance.now();
        go();
        return;
      }
      const elapsed = (performance.now() - run.launched) % period;
      delete run.launched;
      cancelAnimationFrame(frame);
      peek(id, {kind: 'orbit', fill: elapsed / period, zone}, true);
      const window = elapsed / period * 8;
      const distance = Math.abs(window - target - .5);
      const gap = Math.min(distance, 8 - distance);
      const good = gap <= .65;
      feedback(good, good ? (gap < .25 ? '★ Perfect catch!' : '✓ Caught!') : '✗ Missed');
      lockUntilReply(r, [runner]);
      send({action: 'orbit', target: id, value: {attempt, elapsed}});
    };
    r.onCleanup(() => cancelAnimationFrame(frame));
  }

  function buildPuzzle(area, r, {id, kind, pattern, step, attempt, held, stageLabel}) {
    // Each trail recipe has its own little traveler.
    const crab = /crab/i.test(stageLabel ?? '');
    const traveler = crab ? {icon: '🦀', name: 'crab', blurb: 'Guide the crab around the rocks, one square at a time.'}
      : {icon: '👻', name: 'ghost', blurb: 'Lead the jam ghost around the barriers, one square at a time.'};
    const draftKey = [id, held.stage, attempt].join('/');
    const trail = held.trail;
    const draft = drafts.get('puzzle')?.key === draftKey ? drafts.get('puzzle') : {key: draftKey, selection: trail ? [trail.start] : []};
    drafts.set('puzzle', draft);
    const selection = draft.selection;
    const board = make('div', '', trail ? 'trail-board' : 'balance-weights');
    const feedbackLine = make('p', '', 'puzzle-feedback');
    const controls = make('div', '', 'cafe-actions');
    const commit = button(controls, trail ? 'Follow trail' : 'Load the weights', kind, id, {attempt}, {primary: true});
    const reset = button(controls, 'Reset', 'reset-puzzle', id, undefined, {className: 'quiet-button'});
    reset.dataset.gamepadSecondary = '';
    const cells = trail ? Array.from({length: 16}, (_, i) => i) : held.weights;
    const scale = trail ? null : make('div', '', 'balance-scale');
    if (scale) scale.append(make('i', '', 'scale-beam'), make('b', String(pattern[step]), 'scale-target'));
    const options = cells.map(cell => {
      const label = trail ? trail.walls.includes(cell) ? '' : cell === trail.start ? traveler.icon : cell === trail.end ? '⚑' : '' : String(cell);
      const tile = button(board, label, 'puzzle-choice', id, {choice: cell}, {className: trail ? 'trail-cell' : 'weight'});
      tile.onclick = () => {
        tap(8);
        if (trail) {
          if (selection.at(-2) === cell) selection.pop();
          else selection.push(cell);
        } else if (selection.includes(cell)) selection.splice(selection.indexOf(cell), 1);
        else selection.push(cell);
        paint();
      };
      if (trail) {
        tile.classList.toggle('trail-wall', trail.walls.includes(cell));
        tile.setAttribute('aria-label', [cell === trail.start ? 'Start' : cell === trail.end ? 'Finish' : trail.walls.includes(cell) ? 'Barrier' : 'Tile',
          Math.floor(cell / 4) + 1, cell % 4 + 1].join(' '));
      } else tile.setAttribute('aria-label', 'Weight ' + cell);
      return tile;
    });
    function paint() {
      const last = selection.at(-1);
      const total = selection.reduce((sum, weight) => sum + weight, 0);
      options.forEach((tile, index) => {
        const cell = cells[index];
        const selected = selection.includes(cell);
        tile.setAttribute('aria-pressed', String(selected));
        const adjacent = Math.abs(Math.floor(cell / 4) - Math.floor(last / 4)) + Math.abs(cell % 4 - last % 4) === 1;
        tile.disabled = trail
          ? trail.walls.includes(cell) || (!adjacent || (selected && selection.at(-2) !== cell))
          : !selected && selection.length === 2;
      });
      feedbackLine.textContent = trail ? (last === trail.end ? 'The trail reaches the flag!' : 'Trace from the ' + traveler.name + ' to the flag. Tap the last tile to step back.')
        : 'On the plate: ' + total + ' of ' + pattern[step];
      if (scale) scale.style.setProperty('--tilt', Math.min(14, Math.max(-14, (total - pattern[step]) * 2.5)) + 'deg');
      commit.disabled = trail ? last !== trail.end : selection.length !== 2;
      if (trail ? selection.length > 1 : selection.length) peek(id, trail ? {kind: 'trail', path: [...selection], walls: trail.walls, end: trail.end, icon: traveler.icon}
        : {kind: 'balance', marks: selection.join(' + ') + ' / ' + pattern[step]});
      reset.disabled = selection.length <= (trail ? 1 : 0);
      if (info.gamepad) highlightGamepad();
    }
    commit.onclick = () => {
      const good = trail ? true : selection[0] + selection[1] === pattern[step];
      feedback(good, good ? (trail ? '✓ Home safe!' : '✓ Balanced!') : '✗ It tipped!');
      lockUntilReply(r, [commit]);
      send({action: kind, target: id, value: {attempt, ...(trail ? {cells: [...selection]} : {weights: [...selection]})}});
    };
    reset.onclick = () => {
      tap(8);
      selection.splice(trail ? 1 : 0);
      paint();
    };
    area.append(make('p', trail ? traveler.blurb
      : 'Plate ' + (step + 1) + ' / ' + pattern.length + ' · Pick two different weights that add up to ' + pattern[step] + '.', 'minigame-hint'));
    if (scale) area.append(scale);
    area.append(feedbackLine, board, controls);
    if (held.lastMiss) area.append(make('p', trail ? 'The ' + traveler.name + ' got lost. Try another path.' : 'The plate tipped. Try another pair.', 'miss-note'));
    paint();
  }

  function buildMeasure(area, r, {id, pattern, step, attempt, ingredients, held}) {
    const target = pattern[step];
    const tolerance = [5, 4, 3][step] ?? 3;
    const glass = make('div', '', 'measure-glass');
    const fill = make('span');
    const mark = make('b', '', 'measure-mark');
    mark.style.bottom = target + '%';
    mark.style.setProperty('--band', tolerance * 2 + '%');
    glass.append(fill, mark);
    const prompt = make('label', '', 'cafe-measure');
    prompt.append(make('strong', ingredientIcon(ingredients[step]) + ' ' + ingredients[step]), make('span', 'Target ' + target + ' mL', 'measure-target'));
    const slider = make('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.step = '1';
    slider.value = '0';
    slider.setAttribute('aria-label', ingredients[step] + ' amount in millilitres');
    const amount = make('output', '0 mL');
    const setFill = value => {
      slider.value = value;
      amount.value = value + ' mL';
      fill.style.height = value + '%';
      glass.classList.toggle('on-target', Math.abs(value - target) <= tolerance);
      peek(id, {kind: 'measure', fill: value / 100, zone: [(target - tolerance) / 100, (target + tolerance) / 100], vertical: true});
    };
    slider.oninput = () => setFill(Number(slider.value));
    prompt.append(slider, amount);
    area.append(make('p', 'Pour ' + (step + 1) + ' of ' + pattern.length + ' · Fill to the line.', 'minigame-hint'), glass, prompt);
    if (held.lastMiss) area.append(make('p', 'Outside the target range. Try again.', 'miss-note'));
    const nudges = make('div', '', 'cafe-actions nudges');
    for (const delta of [-5, -1, 1, 5]) {
      const adjust = make('button', (delta > 0 ? '+' : '−') + Math.abs(delta), 'cafe-button nudge');
      adjust.type = 'button';
      adjust.dataset.gamepad = '';
      adjust.dataset.choice = 'nudge/' + delta;
      adjust.onclick = () => {
        tap(6);
        setFill(Math.max(0, Math.min(100, Number(slider.value) + delta)));
      };
      nudges.append(adjust);
    }
    area.append(nudges);
    const measure = button(area, 'Add ' + ingredients[step], 'measure', id, undefined, {primary: true, className: 'big-action'});
    measure.onclick = () => {
      const value = Number(slider.value);
      const miss = Math.abs(value - target);
      const good = miss <= tolerance;
      feedback(good, good ? (miss <= 1 ? '★ Exact!' : '✓ Measured!') : '✗ ' + (value > target ? 'Too much' : 'Not enough'));
      lockUntilReply(r, [measure]);
      send({action: 'measure', target: id, value: {attempt, amount: value}});
    };
  }

  function buildWhisk(area, r, {id, pattern, step, attempt}) {
    area.append(make('p', 'Swipe around the bowl from the glowing mark, or tap the marks in turn.', 'minigame-hint'));
    const bowl = make('div', '', 'whisk-bowl');
    bowl.style.setProperty('--strokes', String(step));
    bowl.append(make('span', '🍵', 'whisk-center'));
    const points = ['Top', 'Right', 'Bottom', 'Left'];
    const pointButtons = points.map((label, choice) => {
      const el = button(bowl, '', 'ingredient', id, {choice, attempt}, {className: 'whisk-point'});
      el.setAttribute('aria-label', label);
      el.onclick = () => {
        const good = pattern[step] === choice;
        feedback(good, good ? '✓ Whisk!' : '✗ Other way');
        lockUntilReply(r, pointButtons);
        send({action: 'ingredient', target: id, value: {choice, attempt}});
      };
      return el;
    });
    pointButtons[pattern[step]]?.classList.add('next-point');
    area.append(bowl, make('p', step + ' / ' + pattern.length + ' strokes', 'recipe-progress'));
    let pointer = null;
    let trace = [];
    function drag(event) {
      // In pad axes, so strokes match what the player sees when the pad is turned sideways.
      const box = window.couchPadPoint?.(event, bowl) ?? (rect => ({width: rect.width,
        x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2}))(bowl.getBoundingClientRect());
      const {x, y} = box;
      if (Math.hypot(x, y) < box.width * .19) return;
      const side = (Math.round(Math.atan2(x, -y) / (Math.PI / 2)) + 4) % 4;
      if (side !== pattern[step + trace.length]) return;
      trace.push(side);
      tap(6);
      pointButtons.forEach((el, index) => el.classList.toggle('next-point', index === pattern[step + trace.length]));
      bowl.style.setProperty('--strokes', String(step + trace.length));
    }
    bowl.onpointerdown = event => {
      if (event.target.closest('button')) return;
      pointer = event.pointerId;
      trace = [];
      bowl.setPointerCapture(pointer);
      drag(event);
    };
    bowl.onpointermove = event => { if (event.pointerId === pointer) drag(event); };
    bowl.onpointerup = event => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      if (trace.length) {
        if (step + trace.length >= pattern.length) feedback(true, '★ Frothy!');
        send({action: 'whisk', target: id, value: {attempt, trace}});
      }
    };
    bowl.onpointercancel = () => {
      pointer = null;
      pointButtons.forEach((el, index) => el.classList.toggle('next-point', index === pattern[step]));
      bowl.style.setProperty('--strokes', String(step));
    };
  }

  function buildPack(area, r, {id, pattern, step, attempt, ingredients, held}) {
    area.append(make('p', 'Pack the box in ticket order. Each piece snaps into the next open slot.', 'minigame-hint'));
    const tray = make('ol', '', 'packing-tray');
    tray.setAttribute('aria-label', 'Packing order');
    pattern.forEach((choice, index) => {
      const packed = index < step;
      const slot = make('li', '', packed ? 'packed' : index === step ? 'packing-next' : '');
      slot.append(make('b', ingredientIcon(ingredients[choice])), make('small', packed ? 'Packed' : index === step ? 'Next' : String(index + 1)),
        make('strong', ingredients[choice]));
      tray.append(slot);
    });
    const counter = make('div', '', 'ingredient-grid');
    const tiles = ingredients.map((item, choice) => {
      const tile = button(counter, '', 'pack', id, {choice, attempt}, {className: 'ingredient-tile'});
      tile.append(make('b', ingredientIcon(item)), make('span', item));
      tile.onclick = () => {
        const good = pattern[step] === choice;
        feedback(good, good ? '✓ Packed!' : '✗ Wrong slot');
        lockUntilReply(r, tiles);
        send({action: 'pack', target: id, value: {choice, attempt}});
      };
      return tile;
    });
    area.append(tray, counter);
    if (held.lastMiss) area.append(make('p', 'Check the next slot and try again.', 'miss-note'));
  }

  function buildDecorate(area, r, {id, pattern, attempt, held}) {
    const draftKey = [id, held.stage, attempt].join('/');
    const draft = drafts.get('stencil')?.key === draftKey ? drafts.get('stencil') : {key: draftKey, cells: new Set()};
    drafts.set('stencil', draft);
    const cells = draft.cells;
    area.append(make('p', held.sharedReference ? 'Copy the stencil from the big screen onto your pastry.'
      : 'Copy the stencil onto the pastry. Tap a spot to add or remove a dot.', 'minigame-hint'));
    const worktop = make('div', '', 'decorating-worktop');
    if (!held.sharedReference) {
      const targetBoard = make('div', '', 'decorating-board');
      const targetGrid = make('div', '', 'decorating-grid stencil-grid');
      targetGrid.setAttribute('role', 'img');
      targetGrid.setAttribute('aria-label', 'Stencil dots at ' + pattern.map(index => positions[index]).join(', '));
      const patternSet = new Set(pattern);
      for (let i = 0; i < 9; i++) targetGrid.append(make('span', '', patternSet.has(i) ? 'dotted' : ''));
      targetBoard.append(make('strong', 'Stencil'), targetGrid);
      worktop.append(targetBoard);
    }
    const pastryBoard = make('div', '', 'decorating-board');
    const pastry = make('div', '', 'decorating-grid pastry-grid');
    pastry.setAttribute('role', 'group');
    pastry.setAttribute('aria-label', 'Decorate the pastry');
    const count = make('output', '', 'recipe-progress');
    const confirm = button(make('div'), 'Plate it', 'decorate', id, undefined, {primary: true, className: 'big-action'});
    const paintDots = () => {
      count.textContent = cells.size + ' / ' + pattern.length + ' dots';
      if (cells.size) peek(id, {kind: 'decorate', cells: [...cells]});
      confirm.disabled = cells.size !== pattern.length;
    };
    const spots = [];
    for (let i = 0; i < 9; i++) {
      const cell = make('button', '', 'pastry-cell');
      cell.type = 'button';
      cell.dataset.gamepad = '';
      cell.dataset.choice = 'decorate/' + i;
      cell.setAttribute('aria-label', positions[i]);
      cell.setAttribute('aria-pressed', String(cells.has(i)));
      cell.onclick = () => {
        tap(8);
        if (cells.has(i)) cells.delete(i);
        else if (cells.size < pattern.length) cells.add(i);
        cell.setAttribute('aria-pressed', String(cells.has(i)));
        paintDots();
      };
      spots.push(cell);
      pastry.append(cell);
    }
    confirm.onclick = () => {
      const chosen = [...cells].sort((a, b) => a - b);
      if (!held.sharedReference) {
        const good = chosen.length === pattern.length && chosen.every((cell, index) => cell === pattern[index]);
        feedback(good, good ? '★ Beautiful!' : '✗ Smudged');
      } else tap(10);
      lockUntilReply(r, [confirm, ...spots]);
      send({action: 'decorate', target: id, value: {attempt, cells: chosen}});
    };
    paintDots();
    pastryBoard.append(make('strong', 'Your pastry'), pastry);
    worktop.append(pastryBoard);
    area.append(worktop, count, confirm);
    if (held.lastMiss) area.append(make('p', 'The dots did not match the stencil. Try again.', 'miss-note'));
  }

  // Pour, fizz and brew: tap to start and tap to stop, or press and hold and let go in the green.
  function buildTiming(area, r, {id, kind, pattern, step, attempt, held, training}) {
    const fizz = kind === 'fizz';
    const brew = kind === 'brew';
    const center = brew ? pattern[step] : timingCenters[kind](step);
    const tolerance = training ? 495 : brew ? 160 : fizz ? 190 : 225;
    area.append(make('p', brew ? 'Pulse ' + (step + 1) + ' of ' + pattern.length + ' · Vent when the needle reaches the green.'
      : fizz ? 'Bubble ' + (step + 1) + ' of 3 · Pop when the rings line up.'
        : 'Hold to pour and let go in the green, or tap Start then Stop.', 'minigame-hint'));
    if (held.lastMiss) area.append(make('p', brew ? 'Pressure missed the band. Try that pulse again.' : fizz ? 'It fizzled. Try again.' : 'Spilled a little. Try again.', 'miss-note'));
    const animation = make('div', '', brew ? 'brew-gauge' : fizz ? 'fizz-glass' : 'pour-cup');
    animation.setAttribute('aria-hidden', 'true');
    animation.style.setProperty('--zone-start', ((center - tolerance) * .15) + 'deg');
    animation.style.setProperty('--zone-end', ((center + tolerance) * .15) + 'deg');
    animation.style.setProperty('--target', String(center / 1800));
    animation.append(make('span'), make('i'), make('b'));
    const meter = make('div', '', 'cafe-pour' + (training ? ' training' : ''));
    meter.setAttribute('aria-label', brew ? 'Brew pressure window' : fizz ? 'Bubble timing window' : 'Pour meter');
    meter.style.setProperty('--zone-start', ((center - tolerance) / 18) + '%');
    meter.style.setProperty('--zone-end', ((center + tolerance) / 18) + '%');
    const needle = make('i');
    meter.append(make('span'), needle);
    area.append(animation, meter);
    const startText = brew ? 'Build pressure' : fizz ? 'Charge bubble' : 'Start pour';
    const go = button(area, startText, kind, id, undefined, {primary: true, className: 'big-action timing-button'});
    let start = null;
    let frame;
    let pressedAt = 0;
    let ignoreClick = false;
    r.onCleanup(() => cancelAnimationFrame(frame));
    const zone = [(center - tolerance) / 1800, (center + tolerance) / 1800];
    const finish = elapsed => {
      cancelAnimationFrame(frame);
      peek(id, {kind, fill: elapsed / 1800, zone}, true);
      const miss = Math.abs(elapsed - center);
      const good = miss <= tolerance;
      feedback(good, good ? (miss <= 70 ? '★ Perfect!' : brew ? '✓ Good brew' : fizz ? '✓ Pop!' : '✓ Nice pour') : '✗ ' + (elapsed < center ? 'Too early' : 'Too late'));
      area.classList.add(good ? 'landed' : 'missed');
      lockUntilReply(r, [go]);
      send({action: kind, target: id, value: {elapsed, attempt}});
    };
    function animate(now) {
      const elapsed = Math.max(0, now - start);
      const progress = Math.min(1, elapsed / 1800);
      needle.style.transform = `translateX(${(progress * meter.clientWidth).toFixed(1)}px)`;
      animation.style.setProperty('--fill', progress.toFixed(4));
      animation.style.setProperty('--ring', String(Math.max(.1, elapsed / center)));
      if (brew) animation.style.setProperty('--needle', (Math.min(1800, elapsed) * .15 - 135) + 'deg');
      const inZone = Math.abs(elapsed - center) <= tolerance;
      if (inZone !== meter.classList.contains('in-zone')) {
        meter.classList.toggle('in-zone', inZone);
        go.classList.toggle('in-zone', inZone);
        if (inZone) tap(6);
      }
      if (elapsed >= 1800) finish(1800);
      else frame = requestAnimationFrame(animate);
    }
    const begin = () => {
      start = performance.now();
      peek(id, {kind, run: 1800, zone}, true);
      go.textContent = brew ? 'Vent!' : fizz ? 'Pop!' : 'Stop!';
      area.classList.add('running');
      tap(10);
      frame = requestAnimationFrame(animate);
    };
    go.onpointerdown = event => {
      if (event.button !== 0 || go.disabled) return;
      pressedAt = performance.now();
      if (start === null) {
        begin();
        ignoreClick = true;
      }
    };
    go.onpointerup = () => {
      if (start === null || go.disabled) return;
      // A long press is a hold-to-pour: letting go stops it.
      if (ignoreClick && performance.now() - pressedAt > 260) finish(Math.min(1800, performance.now() - start));
    };
    go.onclick = () => {
      if (ignoreClick) {
        ignoreClick = false;
        return;
      }
      if (go.disabled) return;
      if (start === null) begin();
      else finish(Math.min(1800, performance.now() - start));
    };
  }

  function buildIngredients(area, r, {id, kind, pattern, step, attempt, ingredients, held}) {
    const memory = kind === 'memory';
    const draftKey = [id, held.stage].join('/');
    const peek = drafts.get('memory')?.key === draftKey ? drafts.get('memory') : {key: draftKey, revealed: false};
    drafts.set('memory', peek);
    const sequence = make('ol', '', 'recipe-sequence');
    sequence.setAttribute('aria-label', 'Recipe order');
    const showSequence = (hidden = false) => {
      sequence.replaceChildren(...pattern.map((choice, index) => {
        const known = choice !== null && choice !== undefined && (!hidden || index < step);
        const chip = make('li', '', index < step ? 'done' : index === step ? 'next' : '');
        chip.append(make('b', index < step ? '✓' : known ? ingredientIcon(ingredients[choice]) : String(index + 1)),
          make('span', known ? ingredients[choice] ?? '' : '?'));
        return chip;
      }));
    };
    if (held.sharedReference) {
      area.append(make('p', 'Read your recipe on the big screen, then tap the ingredients here.', 'minigame-hint'));
      showSequence(true);
    } else if (memory) {
      area.append(make('p', peek.revealed ? 'Tap the toppings in the order you saw.' : 'Peek at the toppings, then tap them from memory.', 'minigame-hint'));
      showSequence(true);
    } else {
      area.append(make('p', 'Tap the ingredients in order.', 'minigame-hint'));
      showSequence(false);
    }
    area.append(sequence);
    const grid = make('div', '', 'ingredient-grid');
    const tiles = ingredients.map((ingredient, choice) => {
      const tile = button(grid, '', 'ingredient', id, {choice, attempt}, {disabled: memory && !peek.revealed, className: 'ingredient-tile'});
      tile.append(make('b', ingredientIcon(ingredient)), make('span', ingredient));
      tile.onclick = () => {
        if (!held.sharedReference) {
          const good = pattern[step] === choice;
          feedback(good, good ? (step + 1 === pattern.length ? '★ Done!' : '✓ ' + ingredient) : '✗ Not that one');
        } else tap(10);
        lockUntilReply(r, tiles);
        send({action: 'ingredient', target: id, value: {choice, attempt}});
      };
      return tile;
    });
    area.append(grid);
    const progress = make('p', 'Step ' + (step + 1) + ' of ' + pattern.length, 'recipe-progress');
    progress.setAttribute('aria-live', 'polite');
    area.append(progress);
    if (held.lastMiss) area.append(make('p', 'Not that one. Try that step again.', 'miss-note'));
    if (memory) {
      const look = make('button', peek.revealed ? '👀 Peek again' : '👀 Show toppings', 'cafe-button peek-button' + (peek.revealed ? '' : ' primary'));
      look.type = 'button';
      look.dataset.gamepad = '';
      look.dataset.choice = 'peek/' + id;
      area.append(look);
      let timer;
      r.onCleanup(() => clearTimeout(timer));
      look.onclick = () => {
        tap(8);
        showSequence(false);
        sequence.classList.add('revealed');
        look.disabled = true;
        tiles.forEach(el => { el.disabled = true; });
        timer = setTimeout(() => {
          peek.revealed = true;
          showSequence(true);
          sequence.classList.remove('revealed');
          tiles.forEach(el => { el.disabled = false; });
          tiles[0]?.focus({preventScroll: true});
          look.textContent = '👀 Peek again';
          look.classList.remove('primary');
          look.disabled = false;
          if (info.gamepad) highlightGamepad();
        }, 2600);
      };
    }
  }

  function update(full) {
    // The live HUD (clock, earnings) is painted elsewhere on phones.
    const {hud, ...rest} = full ?? {};
    info = full ? rest : null;
    if (!info) {
      for (const name of regions.keys()) region(name, null);
      heading.textContent = 'Waiting for the café…';
      return;
    }
    heading.textContent = info.name || 'Oscar’s Cat Cafe';
    root.dataset.phase = info.phase;
    paintCoach();
    paintMeta();
    paintShop();
    paintNav();
    paintAssist();
    paintContext();
    if (info.gamepad) highlightGamepad();
  }

  function highlightGamepad(direction = 0) {
    const choices = [...root.querySelectorAll('button[data-gamepad]:enabled')].filter(el => !el.closest('[hidden]'));
    if (!choices.length) return;
    const current = choices.findIndex(el => (el.dataset.choice || el.textContent) === gamepadChoice);
    const defaultIndex = Math.max(0, choices.findIndex(el => el.classList.contains('primary') && !Object.hasOwn(el.dataset, 'gamepadSecondary')));
    const index = current < 0 ? defaultIndex : (current + direction + choices.length) % choices.length;
    for (const el of root.querySelectorAll('.gamepad-selected')) el.classList.remove('gamepad-selected');
    const selected = choices[index];
    selected.classList.add('gamepad-selected');
    if (direction) selected.scrollIntoView?.({block: 'nearest'});
    gamepadChoice = selected.dataset.choice || selected.textContent;
    return selected;
  }

  return {
    update,
    gamepad(action) {
      const selected = highlightGamepad(action === 'next' ? 1 : action === 'previous' ? -1 : 0);
      if (action === 'activate') selected?.click();
    },
    // The most useful action where the barista stands, for the big A button.
    quickAction() {
      if (!info || info.phase !== 'active') return null;
      const {held, station, orders, cats, dishes, oven} = info;
      if (held) {
        const goal = workStationOf(held);
        if (station === goal) return held.status === 'ready' ? {label: 'Serve', command: {action: 'serve', target: held.id}} : null;
        return {label: 'Go to ' + shortNames[goal], command: {action: 'travel', target: goal}, walk: true};
      }
      if (station === 'tickets' && orders?.length) {
        const order = [...orders].sort((a, b) => a.patience - b.patience)[0];
        return {label: 'Take ' + order.name, command: {action: 'claim', target: order.id}};
      }
      if (station === 'dining' && dishes) return {label: 'Clear table', command: {action: 'clear'}};
      if (station === 'kitchen' && oven && oven.seconds <= 0) return {label: 'Collect', command: {action: 'collect', target: oven.id}};
      if (station === 'fosters' && cats?.length) {
        const ready = cats.find(cat => cat.adopt);
        if (ready) return {label: 'Adopt ' + ready.name, command: {action: 'adopt', target: ready.id}};
        const options = cats.flatMap(cat => [['feed', cat.food, cat], ['play', cat.joy, cat]])
          .filter(([kind, , cat]) => cat[kind]).sort((a, b) => a[1] - b[1]);
        if (options.length) {
          const [kind, , cat] = options[0];
          return {label: (kind === 'feed' ? 'Feed ' : 'Play with ') + cat.name, command: {action: kind, target: cat.id}};
        }
        return null;
      }
      if (info.guide && info.guide !== station) {
        return {label: 'Go to ' + shortNames[info.guide], command: {action: 'travel', target: info.guide}, walk: true};
      }
      return null;
    },
  };
}

function createHud(send) {
  const hud = make('section', '', 'cafe-hud');
  hud.setAttribute('aria-label', 'Your barista');
  const badge = make('div', '', 'hud-badge');
  const art = document.createElementNS(svgNamespace, 'svg');
  art.setAttribute('viewBox', '0 0 80 104');
  art.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svgNamespace, 'use');
  const staff = new URL('./staff.svg', import.meta.url);
  staff.search = new URL(import.meta.url).search;
  use.setAttribute('href', staff.href + '#staff');
  art.append(use);
  const seat = make('b', '', 'hud-seat');
  const hatIcon = make('span', '', 'hud-hat');
  badge.append(art, seat, hatIcon);
  const who = make('div', '', 'hud-who');
  const name = make('strong');
  const role = make('small');
  who.append(name, role);
  const clock = make('div', '', 'hud-clock');
  const money = make('div', '', 'hud-money');
  const stars = make('div', '', 'hud-stars');
  const pause = make('button', 'Ⅱ', 'hud-pause');
  pause.setAttribute('aria-label', 'Pause the shift');
  pause.type = 'button';
  pause.onclick = () => {
    vibrate(12);
    send({action: 'pause'});
  };
  hud.append(badge, who, clock, money, stars, pause);
  let lastStars = 0;
  let lastClock;
  let lastCash;
  return {element: hud, paint(info) {
    const data = info?.hud;
    hud.hidden = !data;
    if (!data) return;
    hud.style.setProperty('--cat-fur', data.fur ?? '#ffd79d');
    seat.textContent = String(data.seat);
    hatIcon.textContent = data.hat ?? '';
    name.textContent = data.name ?? 'Barista ' + data.seat;
    role.textContent = info.phase === 'active' ? info.station ? 'At ' + place(info.station, info.stationNames ?? {})
      : info.destination ? 'Walking…' : 'On the floor' : info.phase === 'shop' ? 'Between shifts' : 'Barista ' + data.seat;
    const timed = Number.isFinite(data.clock);
    clock.hidden = !timed;
    if (timed) {
      clock.textContent = Math.floor(data.clock / 60) + ':' + String(data.clock % 60).padStart(2, '0');
      clock.classList.toggle('urgent', data.clock <= 15);
      if (data.clock <= 5 && data.clock !== lastClock && data.clock > 0) vibrate(15);
      lastClock = data.clock;
    }
    const cash = data.earned ?? data.cash;
    money.hidden = cash === undefined;
    money.textContent = '$' + (cash ?? 0);
    if (lastCash !== undefined && cash > lastCash) {
      money.classList.remove('pop');
      void money.offsetWidth;
      money.classList.add('pop');
    }
    lastCash = cash;
    stars.hidden = !data.goals?.length;
    if (data.goals?.length) {
      stars.textContent = '★'.repeat(data.stars) + '☆'.repeat(Math.max(0, data.goals.length - data.stars));
      stars.title = data.goals.map(([label, done]) => (done ? '★ ' : '☆ ') + label).join('\n');
      if (data.stars > lastStars) {
        stars.classList.remove('pop');
        void stars.offsetWidth;
        stars.classList.add('pop');
      }
    }
    lastStars = data.stars ?? 0;
    pause.hidden = !info.canPause;
  }};
}

export function installCafePhone({send, neutral}) {
  const root = make('section', '', 'cafe-pad');
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  const stylesheet = new URL('controller.css', import.meta.url);
  stylesheet.search = new URL(import.meta.url).search;
  css.href = stylesheet;
  document.head.append(css);
  const hud = createHud(command => send({cafe: command}));
  hud.paint(null);
  const controls = document.getElementById('controls');
  const ui = createCafeController(root, command => send({cafe: command}));
  ui.update(null);
  const movement = document.getElementById('movement');
  const stick = movement.querySelector('[data-stick="move"]');
  const label = document.getElementById('move-label');
  const hint = document.getElementById('hint');
  // The thumb dock matches the other Couch Party controllers: stick on the left, A on the right.
  const dock = make('section', '', 'cafe-dock');
  dock.setAttribute('aria-label', 'Walk and act');
  const quick = make('button', '', 'cafe-quick');
  quick.type = 'button';
  const quickLabel = make('span', '', 'quick-label');
  quick.append(make('b', 'A', 'face-letter'), quickLabel);
  let quickCommand = null;
  quick.onclick = () => {
    if (!quickCommand) return;
    vibrate(12);
    send({cafe: quickCommand});
    quick.classList.remove('pressed');
    void quick.offsetWidth;
    quick.classList.add('pressed');
  };
  controls.append(hud.element, root, dock);
  dock.append(movement, quick);
  movement.hidden = false;
  stick.inert = true;
  stick.setAttribute('aria-disabled', 'true');
  label.textContent = 'Walk · waiting for play';
  let active = false;
  let lastPhase;
  return {update(info) {
    const next = info?.phase === 'active';
    if (active && !next) neutral();
    active = next;
    // At a station with work to do, the minigame gets the whole screen; the stick comes back when you walk on.
    const held = info?.held;
    const workStation = held && (held.status === 'ready' ? 'service' : held.prep);
    const busy = Boolean(held && info.station === workStation);
    document.body.classList.toggle('cafe-busy', active && busy);
    document.body.classList.toggle('cafe-offshift', !active);
    dock.hidden = !active || busy;
    movement.hidden = !active || busy;
    stick.inert = !active;
    stick.setAttribute('aria-disabled', String(!active));
    label.textContent = 'Walk';
    hint.textContent = active ? 'Drag to walk, tap a station, or press A.' : 'Watch the big screen. Your phone shows your part.';
    if (info?.phase !== lastPhase && info?.phase === 'active' && lastPhase && lastPhase !== 'paused') vibrate([30, 50, 30]);
    lastPhase = info?.phase;
    hud.paint(info);
    ui.update(info);
    const action = active && !busy ? ui.quickAction() : null;
    quickCommand = action?.command ?? null;
    quick.disabled = !action;
    quick.classList.toggle('walk', !!action?.walk);
    const text = action?.label ?? 'Nothing here';
    if (quickLabel.textContent !== text) quickLabel.textContent = text;
  }};
}
