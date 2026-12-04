const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};

export function createCafeController(root, send) {
  let signature, cancel = () => {}, memoryKey, revealed = false, pendingChoice;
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
      handoff, dishes, training} = info;
    const heading = make('h2', name || 'Oscar’s Cat Cafe');
    heading.tabIndex = -1;
    root.append(heading);
    const button = (group, label, action, target, value, disabled = false) => {
      const el = make('button', label, 'cafe-button');
      el.type = 'button';
      el.disabled = disabled;
      el.dataset.choice = [action, target, value?.choice ?? value ?? ''].join('/');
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
        button(itemGroup, item.name + (item.owned ? ' · Installed' : ' · $' + item.cost),
          'buy', day, item.id, item.owned || cash < item.cost);
        itemGroup.append(make('small', item.description));
        choices.append(itemGroup);
      }
      button(root, 'Open next shift', 'next', day);
    }
    if (phase === 'active') {
      const workStation = held?.status === 'ready' ? 'service' : held?.prep;
      const where = station ? 'At ' + stationNames[station] : 'Walking to ' + stationNames[destination] + '…';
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
    if (phase === 'active' && !held && station === 'dining') {
      const table = group('Clear tables');
      if (!dishes) table.append(make('p', 'All tables are clean.'));
      else button(table, 'Clear one table · ' + dishes + ' waiting', 'clear').classList.add('primary');
    }
    if (phase === 'active' && !held && station && !['tickets', 'fosters', 'dining'].includes(station)) {
      root.append(make('p', 'Head to Tickets for an order or Foster room to care for the cats.'));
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
      const replacement = [...root.querySelectorAll('button')].find(el => el.dataset.choice === focused && !el.disabled);
      (replacement || heading).focus({preventScroll: true});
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
