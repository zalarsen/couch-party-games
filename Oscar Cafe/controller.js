const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};

export function createCafeController(root, send) {
  const title = make('h2');
  title.tabIndex = -1;
  const colors = window.couchProfiles.colors;
  const coatLabel = make('label', 'Cat color', 'cafe-coat');
  const swatch = make('span');
  swatch.setAttribute('aria-hidden', 'true');
  const coat = make('select');
  const automatic = new Option('Automatic', '');
  coat.add(automatic);
  for (const [id, [label]] of Object.entries(colors)) coat.add(new Option(label, id));
  coat.onchange = () => send({action: 'coat', value: coat.value});
  coatLabel.append(swatch, coat);

  const movement = make('div', '', 'cafe-movement');
  const stick = make('button', '', 'cafe-stick');
  stick.type = 'button';
  stick.setAttribute('aria-label', 'Move your cat. Drag or use the arrow keys.');
  const thumb = make('span');
  stick.append(thumb);
  const stationControls = make('div', '', 'cafe-station-controls');
  const locationStatus = make('p', '', 'cafe-location-status');
  const interact = make('button', 'Interact', 'cafe-button primary');
  interact.type = 'button';
  interact.onclick = () => {
    stop();
    send({action: 'interact'});
  };
  stationControls.append(locationStatus, interact);
  movement.append(stick, stationControls);
  const content = make('div');
  root.append(title, coatLabel, movement, content);

  let pointer = null;
  let axes = [0, 0];
  let pulse;
  const keys = new Set();
  const arrows = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
  const sendAxes = () => send({action: 'move', value: axes});
  function steer(x, y) {
    const scale = Math.max(1, Math.hypot(x, y));
    axes = [x / scale, y / scale];
    thumb.style.transform = 'translate(' + axes[0] * 31 + 'px,' + axes[1] * 31 + 'px)';
    if (!pulse) {
      sendAxes();
      pulse = setInterval(sendAxes, 50);
    }
  }
  function stop() {
    const previous = pointer;
    pointer = null;
    if (previous !== null && stick.hasPointerCapture(previous)) stick.releasePointerCapture(previous);
    keys.clear();
    if (!pulse) return;
    clearInterval(pulse);
    pulse = undefined;
    axes = [0, 0];
    thumb.style.transform = '';
    sendAxes();
  }
  function drag(event) {
    const {left, top, width, height} = stick.getBoundingClientRect();
    steer((event.clientX - left - width / 2) / 34, (event.clientY - top - height / 2) / 34);
  }
  stick.onpointerdown = event => {
    if (pointer !== null || event.button !== 0) return;
    event.preventDefault();
    stop();
    pointer = event.pointerId;
    stick.setPointerCapture(pointer);
    drag(event);
  };
  stick.onpointermove = event => {
    if (event.pointerId === pointer) drag(event);
  };
  stick.onpointerup = stick.onpointercancel = stick.onlostpointercapture = event => {
    if (event.pointerId === pointer) stop();
  };
  function keyboard(event, pressed) {
    if (!Object.hasOwn(arrows, event.key) || pointer !== null) return;
    event.preventDefault();
    if (pressed) keys.add(event.key);
    else keys.delete(event.key);
    if (!keys.size) return stop();
    const [x, y] = [...keys].reduce(([x, y], key) => [x + arrows[key][0], y + arrows[key][1]], [0, 0]);
    steer(x, y);
  }
  stick.onkeydown = event => keyboard(event, true);
  stick.onkeyup = event => keyboard(event, false);
  stick.onblur = () => { if (keys.size) stop(); };
  window.addEventListener('blur', stop);
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  let signature, cancel = () => {}, memoryKey, revealed = false, pendingChoice;
  const update = info => {
    const {color, ...state} = info ?? {};
    coatLabel.hidden = !color || !['lobby', 'active', 'shop'].includes(state.phase);
    if (color) {
      automatic.textContent = 'Automatic · ' + colors[color.automatic][0];
      coat.value = color.choice;
      swatch.style.backgroundColor = colors[color.choice || color.automatic][1];
    }
    movement.hidden = state.phase !== 'active';
    if (movement.hidden) stop();
    const next = JSON.stringify(state);
    if (next === signature) return;
    signature = next;
    cancel();
    cancel = () => {};
    const focused = pendingChoice || (content.contains(document.activeElement) && document.activeElement.dataset.choice);
    pendingChoice = undefined;
    content.replaceChildren();
    title.textContent = info?.name || 'Oscar’s Cat Cafe';
    if (!info) {
      content.append(make('p', 'Waiting for the café…'));
      return;
    }
    const {phase, held, orders, cats, day, shop, cash, station, destination, nearby,
      stationNames, handoff, dishes, training} = state;
    const button = (group, label, action, target, value, disabled = false) => {
      const el = make('button', label, 'cafe-button');
      el.type = 'button';
      el.disabled = disabled;
      el.dataset.choice = [action, target, JSON.stringify(value?.choice ?? value ?? '')].join('/');
      el.onclick = () => {
        if (action === 'travel') stop();
        if (action === 'ingredient') {
          pendingChoice = el.dataset.choice;
          group.querySelectorAll('button').forEach(option => { option.disabled = true; });
        }
        send({action, target, value});
      };
      group.append(el);
      return el;
    };
    const group = title => {
      content.append(make('h3', title));
      const row = make('div', '', 'cafe-actions');
      content.append(row);
      return row;
    };
    if (phase === 'lobby' || phase === 'spectator' || phase === 'paused' || phase === 'final' || phase === 'trained') {
      content.append(make('p', info.note));
    }
    if (phase === 'shop') {
      content.append(make('p', 'Shared funds · $' + cash));
      const choices = group('Café upgrades');
      for (const item of shop) {
        const itemGroup = make('div', '', 'cafe-upgrade');
        const details = make('div', '', 'upgrade-details');
        const maxed = item.level === item.max;
        details.append(make('strong', item.name + ' · ' + item.level + '/' + item.max));
        if (item.current) details.append(make('small', 'Current · ' + item.current));
        if (item.next) details.append(make('small', 'Next · ' + item.next));
        itemGroup.append(details);
        if (!maxed) button(itemGroup, item.unlocked ? 'Upgrade · $' + item.cost : 'After shift ' + (item.level + 1),
          'buy', day, {id: item.id, level: item.level + 1}, !item.unlocked || cash < item.cost);
        else itemGroup.append(make('small', 'Max level'));
        choices.append(itemGroup);
      }
      button(content, 'Open next shift', 'next', day);
    }
    if (phase === 'active') {
      const workStation = held?.status === 'ready' ? 'service' : held?.prep;
      const where = station ? 'At ' + stationNames[station] : nearby ? 'Near ' + stationNames[nearby]
        : destination ? 'Walking to ' + stationNames[destination] + '…' : 'Walk up to a station.';
      locationStatus.textContent = where;
      interact.disabled = !nearby;
      interact.textContent = nearby ? 'Use ' + stationNames[nearby] : 'Interact';
      const locations = group('Station shortcuts');
      locations.classList.add('cafe-locations');
      for (const [id, title] of Object.entries(stationNames)) {
        const move = button(locations, title, 'travel', id, undefined, id === destination);
        move.classList.toggle('next-stop', id === workStation && id !== destination);
      }
      if (handoff && (held.status === 'ready' || held.prep !== station)) {
        button(content, 'Hand off to teammate', 'handoff', held.id);
      }
      if (held && station !== workStation) {
        content.append(make('p', held.icon + ' ' + held.recipe + ' · Head to ' + stationNames[workStation] + '.'));
        if (held.status === 'prep') button(content, 'Return ticket', 'release', held.id);
      }
    }
    if (phase === 'active' && !held && station === 'tickets') {
      memoryKey = null;
      const ticketRow = group('Order tickets');
      if (!orders.length) ticketRow.append(make('p', 'No open tickets. Check on the fosters!'));
      for (const order of orders) {
        button(ticketRow, order.icon + ' ' + order.name, 'claim', order.id).classList.add('ticket-button');
      }
    }
    if (phase === 'active' && !held && station === 'fosters') {
      const catRow = group('Foster care');
      if (!cats.length) catRow.append(make('p', day === 4 ? 'All of the fosters have gone home.' : 'New fosters arrive next shift.'));
      for (const cat of cats) {
        const card = make('div', '', 'cafe-care');
        const profile = make('div', '', 'care-profile');
        profile.append(make('strong', cat.name), make('small', cat.adopt ? 'Ready for a home' :
          '♥'.repeat(cat.trust) + '♡'.repeat(3 - cat.trust) +
          (cat.hungry ? ' · Hungry' : '') + (cat.bored ? ' · Wants to play' : '')));
        card.append(profile);
        button(card, 'Feed', 'feed', cat.id, undefined, !cat.feed);
        button(card, 'Play', 'play', cat.id, undefined, !cat.play);
        if (cat.adopt) button(card, 'Adopt · +$18', 'adopt', cat.id);
        catRow.append(card);
      }
    }
    if (phase === 'active' && !held && station === 'dining') {
      const table = group('Clear tables');
      if (!dishes) table.append(make('p', 'All tables are clean.'));
      else button(table, 'Clear one table · ' + dishes + ' waiting', 'clear').classList.add('primary');
    }
    if (phase === 'active' && !held && station && !['tickets', 'fosters', 'dining'].includes(station)) {
      content.append(make('p', 'Head to Tickets for an order or Foster room to care for the cats.'));
    }
    if (phase === 'active' && held && station === (held.status === 'ready' ? 'service' : held.prep)) {
      const {id, kind, icon, recipe, status, pattern, step, attempt, errors, ingredients} = held;
      const area = group(icon + ' ' + recipe);
      area.classList.add('cafe-minigame');
      if (status === 'ready') {
        area.append(make('p', 'Order ready!'));
        button(area, 'Serve order', 'serve', id).classList.add('primary');
      } else if (kind === 'pour') {
        area.append(make('p', errors ? 'Try again. Stop the pour in the green band.' : 'Start the pour, then tap again in the green band.'));
        const meter = make('div', '', 'cafe-pour');
        if (training) meter.classList.add('training');
        meter.setAttribute('aria-label', 'Pour meter');
        meter.append(make('span'), make('i'));
        area.append(meter);
        const needle = meter.lastChild;
        const pour = make('button', 'Start pour', 'cafe-button primary');
        area.append(pour);
        let start = null;
        let frame;
        cancel = () => cancelAnimationFrame(frame);
        const finish = elapsed => {
          cancel();
          pour.disabled = true;
          send({action: 'pour', target: id, value: {elapsed, attempt}});
        };
        function animate(now) {
          const elapsed = Math.max(0, now - start);
          needle.style.left = Math.min(100, elapsed / 18) + '%';
          if (elapsed >= 1800) finish(1800);
          else frame = requestAnimationFrame(animate);
        }
        pour.onclick = () => {
          if (start !== null) return finish(Math.min(1800, performance.now() - start));
          start = performance.now();
          pour.textContent = 'Stop pour';
          frame = requestAnimationFrame(animate);
        };
      } else if (kind === 'whisk') {
        const direction = step % 2 ? 1 : -1;
        const guide = make('p', (held.lastMiss ? 'Rhythm broke. ' : '') +
          'Swipe left and right in a steady rhythm, or tap the arrows.');
        const progress = make('p', step + ' / ' + held.strokes + ' strokes · ' + (direction === -1 ? 'Left next' : 'Right next'),
          'recipe-progress');
        progress.setAttribute('aria-live', 'polite');
        const bowl = make('div', direction === -1 ? '←' : '→', 'cafe-whisk');
        bowl.setAttribute('aria-hidden', 'true');
        const choices = make('div', '', 'cafe-actions');
        let sent = false;
        const submit = stroke => {
          if (sent) return;
          sent = true;
          send({action: 'whisk', target: id, value: {direction: stroke, attempt}});
          // A very early or late relay message may be ignored. Let the player try again.
          setTimeout(() => { sent = false; }, 160);
        };
        for (const [stroke, label] of [[-1, '← Left'], [1, 'Right →']]) {
          const control = make('button', label, 'cafe-button' + (direction === stroke ? ' primary' : ''));
          control.type = 'button';
          control.dataset.choice = 'whisk/' + stroke;
          control.onclick = () => { pendingChoice = control.dataset.choice; submit(stroke); };
          choices.append(control);
        }
        let swipe;
        bowl.onpointerdown = event => {
          if (swipe || event.button !== 0) return;
          swipe = {id: event.pointerId, x: event.clientX};
          bowl.setPointerCapture(event.pointerId);
        };
        bowl.onpointerup = event => {
          if (swipe?.id !== event.pointerId) return;
          const distance = event.clientX - swipe.x;
          swipe = undefined;
          if (Math.abs(distance) >= 28) submit(Math.sign(distance));
        };
        bowl.onpointercancel = bowl.onlostpointercapture = () => { swipe = undefined; };
        area.append(guide, bowl, choices, progress);
      } else if (kind === 'measure') {
        const target = pattern[step];
        const tolerance = held.tolerance[step];
        const ingredient = ingredients[step];
        const prompt = make('p', ingredient + ' · Target ' + target + ' mL (±' + tolerance + ' mL)', 'cafe-recipe');
        const label = make('label', 'Measured amount', 'cafe-measure');
        const slider = make('input');
        slider.type = 'range';
        slider.min = 0;
        slider.max = 100;
        slider.value = 0;
        const readout = make('span', '0 mL');
        slider.oninput = () => { readout.textContent = slider.value + ' mL'; };
        label.append(slider, readout);
        const confirm = make('button', 'Add ' + ingredient.toLowerCase(), 'cafe-button primary');
        confirm.type = 'button';
        confirm.dataset.choice = 'measure/add';
        confirm.onclick = () => {
          pendingChoice = confirm.dataset.choice;
          confirm.disabled = true;
          send({action: 'measure', target: id, value: {amount: slider.valueAsNumber, attempt}});
        };
        const progress = make('p', (step + 1) + ' / ' + ingredients.length +
          (held.lastMiss ? ' · Outside the target range. Try again.' : ''), 'recipe-progress');
        progress.setAttribute('aria-live', 'polite');
        area.append(prompt, label, confirm, progress);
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
    if (focused) {
      const replacement = [...content.querySelectorAll('button')].find(el => el.dataset.choice === focused && !el.disabled);
      (replacement || title).focus({preventScroll: true});
    }
  };
  return {update};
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
  return ui;
}
