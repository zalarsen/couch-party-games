const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};

export function createCafeController(root, send) {
  let signature, cancel = () => {}, memoryKey, revealed = false, pendingChoice;
  let gamepadChoice;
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
      handoff, dishes, training, oven, gamepad, color} = info;
    const heading = make('h2', name || 'Oscar’s Cat Cafe');
    heading.tabIndex = -1;
    root.append(heading);
    if (color && ['lobby', 'active', 'shop'].includes(phase)) {
      const colors = window.couchProfiles.colors;
      const row = make('label', 'Cat coat', 'cafe-coat');
      const select = make('select');
      select.append(new Option('Automatic · ' + colors[color.automatic][0], ''));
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
      root.append(make('h3', title));
      const row = make('div', '', 'cafe-actions');
      root.append(row);
      return row;
    };
    if (phase === 'lobby' || phase === 'spectator' || phase === 'paused' || phase === 'final' || phase === 'trained') {
      root.append(make('p', info.note));
    }
    if (phase === 'shop') {
      root.append(make('p', 'Shared funds · $' + cash));
      const choices = group('Café upgrades');
      for (const item of shop) {
        const itemGroup = make('div', '', 'cafe-upgrade');
        const level = item.level + '/' + item.max;
        const title = item.name + ' · ' + level;
        button(itemGroup, title + (item.cost === undefined ? ' · Max' : item.locked ? ' · Locked' : ' · $' + item.cost),
          'buy', day, {id: item.id, level: item.level}, item.locked || item.cost === undefined || cash < item.cost);
        const note = item.locked ? item.id === 4 ? 'Next Recipe Book tier becomes available after another shift.'
          : 'Requires Recipe Book tier 2.' : item.description;
        itemGroup.append(make('small', note));
        choices.append(itemGroup);
      }
      button(root, 'Open next shift', 'next', day);
    }
    if (phase === 'active') {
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
    if (phase === 'active' && !held && station === 'kitchen' && oven) {
      const ovenPane = group('Oven · ' + oven.name);
      const tray = make('div', '🥐', 'oven-window');
      tray.classList.toggle('heating', oven.seconds > 0);
      ovenPane.append(tray);
      if (oven.seconds > 0) ovenPane.append(make('p', 'Baking · ' + oven.seconds + 's. Keep working while it bakes.'));
      else button(ovenPane, oven.overdone ? 'Remove overdone bake' : 'Collect croissant', 'collect', oven.id).classList.add('primary');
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
      const area = group(icon + ' ' + recipe);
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
      } else if (kind === 'pour' || kind === 'fizz') {
        const fizz = kind === 'fizz';
        const center = fizz ? [530, 930, 1240][step] : 945;
        const tolerance = training ? 495 : fizz ? 190 : 225;
        const startText = fizz ? 'Charge bubble' : 'Start pour';
        area.append(make('p', fizz ? 'Bubble ' + (step + 1) + ' of 3 · Pop when the rings overlap.'
          : errors ? 'Try again. Stop the pour in the green band.' : 'Start the pour, then tap again in the green band.'));
        const meter = make('div', '', 'cafe-pour');
        if (training) meter.classList.add('training');
        meter.setAttribute('aria-label', 'Pour meter');
        meter.style.setProperty('--zone-start', ((center - tolerance) / 18) + '%');
        meter.style.setProperty('--zone-end', ((center + tolerance) / 18) + '%');
        meter.append(make('span'), make('i'));
        const animation = make('div', '', fizz ? 'fizz-glass' : 'pour-cup');
        animation.setAttribute('aria-hidden', 'true');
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
          if (elapsed >= 1800) finish(1800);
          else frame = requestAnimationFrame(animate);
        }
        pour.onclick = () => {
          if (start !== null) return finish(Math.min(1800, performance.now() - start));
          start = performance.now();
          pour.textContent = fizz ? 'Pop!' : 'Stop pour';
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
    const index = current < 0 ? 0 : (current + direction + choices.length) % choices.length;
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
