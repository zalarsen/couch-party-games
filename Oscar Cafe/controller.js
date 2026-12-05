const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};

const iconNames = new Map([
  ['☕', 'recipe-0'], ['🍓', 'recipe-1'], ['🍑', 'recipe-2'], ['🍵', 'recipe-3'],
  ['🧊', 'recipe-4'], ['🥐', 'recipe-5'], ['🫐', 'recipe-6'], ['🫖', 'recipe-7'],
  ['🥮', 'recipe-8'], ['🍨', 'recipe-9'], ['🧾', 'ticket'], ['🍽', 'dishes'],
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

const defaultCoats = {pink: ['Pink', '#e88fad'], orange: ['Orange', '#e7a15f']};

function showShift(root, shift) {
  if (!shift) return;
  const panel = make('section', '', 'cafe-shift-brief');
  const name = shift.headline ?? shift.title ?? shift.name;
  const chapter = typeof shift.chapter === 'object' ? shift.chapter?.name : shift.chapter;
  const label = [shift.endless ? 'Endless service' : chapter, shift.number ? 'Shift ' + shift.number : '']
    .filter(Boolean).join(' · ');
  if (label) panel.append(make('p', label, 'cafe-brief-kicker'));
  if (name) panel.append(make('strong', name));
  if (shift.brief) panel.append(make('p', shift.brief));
  if (shift.nextMenu?.length) panel.append(make('p', 'Next menu · ' +
    shift.nextMenu.map(item => typeof item === 'string' ? item : [item.icon, item.name].filter(Boolean).join(' ')).join(' · ')));
  if (panel.childElementCount) root.append(panel);
}

export function createCafeController(root, send) {
  let signature, cancel = () => {}, memoryKey, revealed = false, pendingChoice;
  let gamepadChoice;
  let shopCategory;
  let stencilDraft;
  const update = info => {
    const next = JSON.stringify(info);
    if (next === signature) return;
    signature = next;
    cancel();
    cancel = () => {};
    const focused = pendingChoice || (root.contains(document.activeElement) && document.activeElement.dataset.choice);
    pendingChoice = undefined;
    root.replaceChildren();
    if (!info) {
      root.append(make('p', 'Waiting for the café…'));
      return;
    }
    const {phase, name, held, orders, cats, day, shop, cash, station, destination, stationNames,
      handoff, dishes, training, oven, gamepad, color, shift} = info;
    if (phase !== 'paused' && held?.kind !== 'decorate') stencilDraft = undefined;
    const heading = make('h2', name || 'Oscar’s Cat Cafe');
    heading.tabIndex = -1;
    root.append(heading);
    if (color && ['lobby', 'active', 'shop'].includes(phase)) {
      const colors = window.couchProfiles?.colors ?? defaultCoats;
      const row = make('label', 'Cat coat', 'cafe-coat');
      const select = make('select');
      select.append(new Option('Automatic · ' + (colors[color.automatic]?.[0] ?? 'Default'), ''));
      for (const [id, [label]] of Object.entries(colors)) select.append(new Option(label, id));
      select.value = color.choice;
      select.onchange = () => send({action: 'coat', value: select.value});
      row.append(select);
      root.append(row);
    }
    if (gamepad) root.append(make('p', 'Left stick to move · A to act · bumpers to select', 'gamepad-hint'));
    const button = (group, label, action, target, value, disabled = false) => {
      const el = make('button', label, 'cafe-button');
      el.type = 'button';
      el.disabled = disabled;
      if (action !== 'travel') el.dataset.gamepad = '';
      el.dataset.choice = [action, target, value?.choice ?? value?.id ?? value ?? ''].join('/');
      el.onclick = () => {
        if (action === 'ingredient' || action === 'pack') {
          pendingChoice = el.dataset.choice;
          group.querySelectorAll('button').forEach(option => { option.disabled = true; });
        }
        send({action, target, value});
      };
      group.append(el);
      return el;
    };
    const group = title => {
      root.append(make('h3', title));
      const row = make('div', '', 'cafe-actions');
      root.append(row);
      return row;
    };
    if (phase === 'lobby' || phase === 'spectator' || phase === 'paused' || phase === 'final' || phase === 'trained') {
      root.append(make('p', info.note));
    }
    if (!training && (phase === 'lobby' || phase === 'shop')) showShift(root, shift);
    if (phase === 'final' && info.endless !== false) {
      button(root, 'Open for endless service', 'endless').classList.add('primary');
    }
    if (phase === 'shop') {
      const toolbar = make('div', '', 'cafe-shop-toolbar');
      toolbar.append(make('strong', 'Shared funds · $' + cash));
      const nextShift = button(toolbar, 'Open next shift', 'next', day);
      nextShift.classList.add('primary');
      nextShift.dataset.gamepadSecondary = '';
      root.append(toolbar);
      const items = shop ?? [];
      const categories = [...new Set(items.map(item => item.category || 'Upgrades'))];
      if (categories.length > 1) {
        if (!categories.includes(shopCategory)) shopCategory = categories[0];
        const picker = make('div', '', 'cafe-shop-categories');
        picker.setAttribute('role', 'group');
        picker.setAttribute('aria-label', 'Upgrade categories');
        for (const category of categories) {
          const option = make('button', category, 'cafe-button');
          option.type = 'button';
          option.dataset.gamepad = '';
          option.dataset.choice = 'shop-category/' + category;
          option.setAttribute('aria-pressed', String(shopCategory === category));
          option.onclick = () => {
            if (shopCategory === category) return;
            shopCategory = category;
            signature = undefined;
            pendingChoice = option.dataset.choice;
            update(info);
          };
          picker.append(option);
        }
        root.append(picker);
      }
      const choices = group(categories.length > 1 ? shopCategory : 'Café upgrades');
      choices.classList.add('cafe-shop-list');
      for (const item of items) {
        if (categories.length > 1 && (item.category || 'Upgrades') !== shopCategory) continue;
        const card = make('article', '', 'cafe-upgrade');
        const title = make('strong', item.name);
        const details = make('div', '', 'cafe-upgrade-details');
        const levels = make('div', '', 'cafe-upgrade-levels');
        levels.setAttribute('aria-label', 'Tier ' + item.level + ' of ' + item.max);
        for (let i = 0; i < item.max; i++) {
          const pip = make('span', '', i < item.level ? 'unlocked' : '');
          pip.setAttribute('aria-hidden', 'true');
          levels.append(pip);
        }
        details.append(title, levels);
        const maxed = item.cost === undefined || item.level >= item.max;
        const note = item.locked ? item.requirement || 'Available after another shift.' : item.description;
        if (note) details.append(make('small', note));
        if (item.level > 0 && item.installed && item.installed !== note) {
          details.append(make('small', item.installed, 'cafe-installed'));
        }
        card.append(details);
        if (maxed) card.append(make('span', 'Max tier', 'cafe-shop-state'));
        else if (item.locked) card.append(make('span', 'Locked', 'cafe-shop-state'));
        else {
          const purchase = button(card, 'Upgrade · $' + item.cost, 'buy', day, {id: item.id, level: item.level}, cash < item.cost);
          purchase.setAttribute('aria-label', item.name + ' · Upgrade to tier ' + (item.level + 1) + ' for $' + item.cost);
        }
        choices.append(card);
      }
    }
    if (phase === 'active') {
      if (shift?.rule && !training) root.append(make('p', shift.rule, 'cafe-shift-rule'));
      const workStation = held?.status === 'ready' ? 'service' : held?.prep;
      const where = station ? 'At ' + stationNames[station] : destination ? 'Walking to ' + stationNames[destination] + '…' : 'Walk up to a station to interact.';
      const locations = group('Choose a station');
      locations.classList.add('cafe-locations');
      for (const [id, title] of Object.entries(stationNames)) {
        const move = button(locations, title, 'travel', id, undefined, id === destination);
        move.classList.toggle('next-stop', id === workStation && id !== destination);
      }
      root.append(make('p', where, 'cafe-location-status'));
      if (handoff && (held.status === 'ready' || held.prep !== station)) {
        button(root, 'Hand off to teammate', 'handoff', held.id);
      }
      if (held && station !== workStation) {
        root.append(make('p', held.icon + ' ' + held.recipe + ' · Head to ' + stationNames[workStation] + '.'));
        if (held.status === 'prep') button(root, 'Return ticket', 'release', held.id);
      }
    }
    if (phase === 'active' && !held && station === 'tickets') {
      memoryKey = null;
      const ticketRow = group('Order tickets');
      if (!orders.length) ticketRow.append(make('p', 'No open tickets. Check on the fosters!'));
      for (const order of orders) {
        const ticket = button(ticketRow, order.name, 'claim', order.id);
        ticket.classList.add('ticket-button');
        ticket.prepend(recipeArt(order.icon));
      }
    }
    if (phase === 'active' && !held && station === 'fosters') {
      const catRow = group('Foster care');
      if (!cats.length) catRow.append(make('p', info.noFostersNote || 'New fosters arrive next shift.'));
      for (const cat of cats) {
        const card = make('div', '', 'cafe-care');
        const profile = make('div', '', 'care-profile');
        profile.append(make('strong', cat.name), make('small', cat.adopt ? 'Ready for a home' :
          '♥'.repeat(cat.trust) + '♡'.repeat(3 - cat.trust) +
          (cat.hungry ? ' · Hungry' : '') + (cat.bored ? ' · Wants to play' : '')));
        card.append(profile);
        button(card, 'Feed', 'feed', cat.id, undefined, !cat.feed);
        button(card, 'Play', 'play', cat.id, undefined, !cat.play);
        if (cat.adopt) {
          const fee = Number.isInteger(cat.adoptionFee) && cat.adoptionFee > 0 ? cat.adoptionFee : 18;
          button(card, 'Adopt · +$' + fee, 'adopt', cat.id);
        }
        catRow.append(card);
      }
    }
    if (phase === 'active' && !held && station === 'kitchen' && oven) {
      const ovenPane = group('Oven · ' + oven.name);
      const tray = make('div', '🥐', 'oven-window');
      tray.classList.toggle('heating', oven.seconds > 0);
      ovenPane.append(tray);
      if (oven.seconds > 0) ovenPane.append(make('p', 'Baking · ' + oven.seconds + 's. Keep working while it bakes.'));
      else button(ovenPane, oven.overdone ? 'Remove overdone bake' : 'Collect ' + oven.name, 'collect', oven.id).classList.add('primary');
    }
    if (phase === 'active' && !held && station === 'dining') {
      const table = group('Clear tables');
      if (!dishes) table.append(make('p', 'All tables are clean.'));
      else button(table, 'Clear one table · ' + dishes + ' waiting', 'clear').classList.add('primary');
    }
    if (phase === 'active' && !held && station && !oven && !['tickets', 'fosters', 'dining'].includes(station)) {
      root.append(make('p', 'Head to Tickets for an order or Foster room to care for the cats.'));
    }
    if (phase === 'active' && held && station === (held.status === 'ready' ? 'service' : held.prep)) {
      const {id, kind, icon, recipe, status, pattern, step, attempt, errors, ingredients, stages, stage, stageLabel} = held;
      const area = group(recipe);
      area.previousElementSibling.classList.add('recipe-heading');
      area.previousElementSibling.prepend(recipeArt(icon));
      area.classList.add('cafe-minigame');
      if (stages > 1 && status !== 'ready') area.append(make('p', 'Step ' + (stage + 1) + '/' + stages + ' · ' + stageLabel, 'recipe-progress'));
      if (status === 'ready') {
        area.append(make('p', 'Order ready!'));
        button(area, 'Serve order', 'serve', id).classList.add('primary');
      } else if (kind === 'bake') {
        area.append(make('p', oven ? 'The oven is busy.' : 'Load the tray. Either barista can take it out when the timer rings.'));
        button(area, 'Start bake', 'bake', id, undefined, !!oven).classList.add('primary');
      } else if (kind === 'measure') {
        const target = pattern[step];
        const glass = make('div', '', 'measure-glass');
        glass.append(make('span'));
        const prompt = make('label', ingredients[step] + ' · Target ' + target + ' mL', 'cafe-measure');
        const slider = make('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '100';
        slider.value = '0';
        const amount = make('output', '0 mL');
        const updateFill = value => {
          slider.value = value;
          amount.value = value + ' mL';
          glass.style.setProperty('--measure', value + '%');
        };
        slider.oninput = () => updateFill(slider.value);
        prompt.append(slider, amount);
        area.append(glass, prompt);
        if (held.lastMiss) area.append(make('p', 'Outside the target range. Try again.'));
        for (const delta of [-5, 5]) {
          const adjust = make('button', delta > 0 ? '+5 mL' : '−5 mL', 'cafe-button');
          adjust.type = 'button';
          adjust.dataset.gamepad = '';
          adjust.onclick = () => updateFill(Math.max(0, Math.min(100, Number(slider.value) + delta)));
          area.append(adjust);
        }
        const measure = make('button', 'Add ingredient', 'cafe-button primary');
        measure.type = 'button';
        measure.dataset.gamepad = '';
        measure.onclick = () => {
          measure.disabled = true;
          send({action: 'measure', target: id, value: {attempt, amount: Number(slider.value)}});
        };
        area.append(measure);
      } else if (kind === 'whisk') {
        area.append(make('p', 'Swipe clockwise around the bowl, starting at the glowing mark. Or tap the marked sides.'));
        const bowl = make('div', '', 'whisk-bowl');
        bowl.append(make('span', '🍵', 'whisk-center'));
        const points = ['Top', 'Right', 'Bottom', 'Left'];
        const pointButtons = points.map((label, choice) => button(bowl, label, 'ingredient', id, {choice, attempt}));
        pointButtons[pattern[step]].classList.add('next-point');
        area.append(bowl, make('p', step + ' / ' + pattern.length + ' whisk strokes', 'recipe-progress'));
        let pointer = null;
        let trace = [];
        function drag(event) {
          const box = bowl.getBoundingClientRect();
          const x = event.clientX - box.left - box.width / 2;
          const y = event.clientY - box.top - box.height / 2;
          if (Math.hypot(x, y) < box.width * .19) return;
          const side = (Math.round(Math.atan2(x, -y) / (Math.PI / 2)) + 4) % 4;
          if (side !== pattern[step + trace.length]) return;
          trace.push(side);
          pointButtons.forEach((el, index) => el.classList.toggle('next-point', index === pattern[step + trace.length]));
          bowl.style.setProperty('--strokes', String(step + trace.length));
        }
        bowl.onpointerdown = event => {
          pointer = event.pointerId;
          trace = [];
          bowl.setPointerCapture(pointer);
          drag(event);
        };
        bowl.onpointermove = event => { if (event.pointerId === pointer) drag(event); };
        bowl.onpointerup = event => {
          if (event.pointerId !== pointer) return;
          pointer = null;
          if (trace.length) send({action: 'whisk', target: id, value: {attempt, trace}});
        };
        bowl.onpointercancel = () => {
          pointer = null;
          pointButtons.forEach((el, index) => el.classList.toggle('next-point', index === pattern[step]));
          bowl.style.removeProperty('--strokes');
        };
      } else if (kind === 'pack') {
        area.append(make('p', 'Fill the lunch tray in ticket order. Each piece snaps into the next empty compartment.'));
        const tray = make('ol', '', 'packing-tray');
        tray.setAttribute('aria-label', 'Packing order');
        pattern.forEach((choice, index) => {
          const packed = index < step;
          const slot = make('li', '', packed ? 'packed' : index === step ? 'packing-next' : '');
          slot.append(make('small', packed ? 'Packed' : index === step ? 'Up next' : String(index + 1)),
            make('strong', ingredients[choice]));
          tray.append(slot);
        });
        const counter = make('div', '', 'cafe-actions packing-options');
        ingredients.forEach((item, choice) => button(counter, item, 'pack', id, {choice, attempt}));
        area.append(tray, counter);
        if (held.lastMiss) area.append(make('p', 'Check the next compartment and try again.', 'recipe-progress'));
      } else if (kind === 'decorate') {
        const key = [id, stage, attempt].join('/');
        if (stencilDraft?.key !== key) stencilDraft = {key, cells: new Set()};
        const cells = stencilDraft.cells;
        const patternSet = new Set(pattern);
        area.append(make('p', 'Copy the stencil onto the pastry. Tap a pastry cell to add or remove a dot.'));
        const worktop = make('div', '', 'decorating-worktop');
        const targetBoard = make('div', '', 'decorating-board');
        const targetGrid = make('div', '', 'decorating-grid stencil-grid');
        targetGrid.setAttribute('role', 'img');
        const positions = ['top left', 'top middle', 'top right', 'middle left', 'center', 'middle right',
          'bottom left', 'bottom middle', 'bottom right'];
        targetGrid.setAttribute('aria-label', 'Stencil dots at ' + pattern.map(index => positions[index]).join(', '));
        for (let i = 0; i < 9; i++) targetGrid.append(make('span', '', patternSet.has(i) ? 'dotted' : ''));
        targetBoard.append(make('strong', 'Stencil'), targetGrid);
        const pastryBoard = make('div', '', 'decorating-board');
        const pastry = make('div', '', 'decorating-grid pastry-grid');
        pastry.setAttribute('role', 'group');
        pastry.setAttribute('aria-label', 'Decorate the pastry');
        const count = make('output', '', 'recipe-progress');
        const confirm = make('button', 'Plate pastry', 'cafe-button primary');
        confirm.type = 'button';
        confirm.dataset.gamepad = '';
        confirm.dataset.choice = 'decorate/plate';
        function paintDots() {
          count.textContent = cells.size + ' / ' + pattern.length + ' dots';
          confirm.disabled = cells.size !== pattern.length;
        }
        for (let i = 0; i < 9; i++) {
          const cell = make('button', '', 'pastry-cell');
          cell.type = 'button';
          cell.dataset.gamepad = '';
          cell.dataset.choice = 'decorate/' + i;
          cell.setAttribute('aria-label', positions[i]);
          cell.setAttribute('aria-pressed', String(cells.has(i)));
          cell.onclick = () => {
            if (cells.has(i)) cells.delete(i);
            else if (cells.size < pattern.length) cells.add(i);
            cell.setAttribute('aria-pressed', String(cells.has(i)));
            paintDots();
          };
          pastry.append(cell);
        }
        confirm.onclick = () => {
          confirm.disabled = true;
          pastry.querySelectorAll('button').forEach(cell => { cell.disabled = true; });
          send({action: 'decorate', target: id, value: {attempt, cells: [...cells].sort((a, b) => a - b)}});
        };
        paintDots();
        pastryBoard.append(make('strong', 'Your pastry'), pastry);
        worktop.append(targetBoard, pastryBoard);
        area.append(worktop, count, confirm);
        if (held.lastMiss) area.append(make('p', 'The dots did not match the stencil. Try again.'));
      } else if (kind === 'pour' || kind === 'fizz' || kind === 'brew') {
        const fizz = kind === 'fizz';
        const brew = kind === 'brew';
        const center = brew ? pattern[step] : fizz ? [530, 930, 1240][step] : 945;
        const tolerance = brew ? 160 : training ? 495 : fizz ? 190 : 225;
        const startText = brew ? 'Build pressure' : fizz ? 'Charge bubble' : 'Start pour';
        area.append(make('p', brew ? 'Pulse ' + (step + 1) + ' of ' + pattern.length + ' · Vent when the needle reaches the green band.'
          : fizz ? 'Bubble ' + (step + 1) + ' of 3 · Pop when the rings overlap.'
          : errors ? 'Try again. Stop the pour in the green band.' : 'Start the pour, then tap again in the green band.'));
        if (brew && held.lastMiss) area.append(make('p', 'Pressure missed the band. Try that pulse again.', 'recipe-progress'));
        const meter = make('div', '', 'cafe-pour');
        if (training) meter.classList.add('training');
        meter.setAttribute('aria-label', brew ? 'Brew pressure window' : fizz ? 'Bubble timing window' : 'Pour meter');
        meter.style.setProperty('--zone-start', ((center - tolerance) / 18) + '%');
        meter.style.setProperty('--zone-end', ((center + tolerance) / 18) + '%');
        meter.append(make('span'), make('i'));
        const animation = make('div', '', brew ? 'brew-gauge' : fizz ? 'fizz-glass' : 'pour-cup');
        animation.setAttribute('aria-hidden', 'true');
        animation.style.setProperty('--zone-start', ((center - tolerance) * 0.15) + 'deg');
        animation.style.setProperty('--zone-end', ((center + tolerance) * 0.15) + 'deg');
        animation.append(make('span'), make('i'));
        area.append(animation, meter);
        const needle = meter.lastChild;
        const pour = make('button', startText, 'cafe-button primary');
        pour.dataset.gamepad = '';
        area.append(pour);
        let start = null;
        let frame;
        cancel = () => cancelAnimationFrame(frame);
        const finish = elapsed => {
          cancel();
          pour.disabled = true;
          send({action: kind, target: id, value: {elapsed, attempt}});
        };
        function animate(now) {
          const elapsed = Math.max(0, now - start);
          needle.style.left = Math.min(100, elapsed / 18) + '%';
          animation.style.setProperty('--fill', String(Math.min(1, elapsed / 1800)));
          animation.style.setProperty('--ring', String(Math.max(.1, elapsed / center)));
          if (brew) animation.style.setProperty('--needle', (Math.min(1800, elapsed) * .15 - 135) + 'deg');
          if (elapsed >= 1800) finish(1800);
          else frame = requestAnimationFrame(animate);
        }
        pour.onclick = () => {
          if (start !== null) return finish(Math.min(1800, performance.now() - start));
          start = performance.now();
          pour.textContent = brew ? 'Vent pressure' : fizz ? 'Pop!' : 'Stop pour';
          frame = requestAnimationFrame(animate);
        };
      } else {
        if (memoryKey !== id) {
          memoryKey = id;
          revealed = false;
        }
        const recipeLine = make('p', '', 'cafe-recipe');
        const ingredientsRow = make('div', '', 'cafe-actions');
        const show = () => {
          recipeLine.textContent = pattern.map(index => ingredients[index]).join(' → ');
        };
        area.append(recipeLine, ingredientsRow);
        ingredients.forEach((ingredient, choice) => {
          button(ingredientsRow, ingredient, 'ingredient', id, {choice, attempt}, kind === 'memory' && !revealed);
        });
        const progress = make('p', (step + 1) + ' of ' + pattern.length + (held.lastMiss ? ' · Try that step again' : ''));
        progress.className = 'recipe-progress';
        progress.setAttribute('aria-live', 'polite');
        area.append(progress);
        if (kind === 'recipe') show();
        else {
          recipeLine.textContent = revealed ? 'Tap the toppings in order.' : 'Memorize the toppings and tap them in order.';
          const peek = make('button', revealed ? 'Peek again' : 'Show toppings', 'cafe-button');
          peek.dataset.gamepad = '';
          area.append(peek);
          let timer;
          cancel = () => clearTimeout(timer);
          peek.onclick = () => {
            show();
            peek.disabled = true;
            ingredientsRow.querySelectorAll('button').forEach(el => { el.disabled = true; });
            timer = setTimeout(() => {
              revealed = true;
              recipeLine.textContent = 'Tap the toppings in order.';
              ingredientsRow.querySelectorAll('button').forEach(el => { el.disabled = false; });
              ingredientsRow.querySelector('button')?.focus();
              peek.textContent = 'Peek again';
              peek.disabled = false;
            }, 2800);
          };
        }
      }
      if (status === 'prep') button(area, 'Return ticket', 'release', id);
    }
    if (gamepad) highlightGamepad();
    if (focused) {
      const replacement = [...root.querySelectorAll('button')].find(el => el.dataset.choice === focused && !el.disabled);
      (replacement || heading).focus({preventScroll: true});
    }
  };
  function highlightGamepad(direction = 0) {
    const choices = [...root.querySelectorAll('button[data-gamepad]:enabled')];
    if (!choices.length) return;
    const current = choices.findIndex(el => (el.dataset.choice || el.textContent) === gamepadChoice);
    const defaultIndex = Math.max(0, choices.findIndex(el => !Object.hasOwn(el.dataset, 'gamepadSecondary')));
    const index = current < 0 ? defaultIndex : (current + direction + choices.length) % choices.length;
    for (const el of choices) el.classList.toggle('gamepad-selected', el === choices[index]);
    const selected = choices[index];
    gamepadChoice = selected.dataset.choice || selected.textContent;
    return selected;
  }
  return {update, gamepad(action) {
    const selected = highlightGamepad(action === 'next' ? 1 : action === 'previous' ? -1 : 0);
    if (action === 'activate') selected?.click();
  }};
}

export function installCafePhone({send}) {
  const root = make('section', '', 'cafe-pad');
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  const stylesheet = new URL('controller.css', import.meta.url);
  stylesheet.search = new URL(import.meta.url).search;
  css.href = stylesheet;
  document.head.append(css);
  document.getElementById('controls').append(root);
  const ui = createCafeController(root, command => send({cafe: command}));
  ui.update(null);
  const movement = document.getElementById('movement');
  movement.hidden = true;
  return {update(info) {
    movement.hidden = info?.phase !== 'active';
    ui.update(info);
  }};
}
