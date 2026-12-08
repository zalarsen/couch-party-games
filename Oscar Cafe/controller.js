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
  ['⚡', 'recipe-13'], ['🐚', 'recipe-14'], ['🎈', 'recipe-15'], ['🧾', 'ticket'], ['🍽', 'dishes'],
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
const stationIcons = {tickets: '🧾', espresso: '☕', kitchen: '🥐', service: '🍽', fosters: '♥', dining: '🍽'};
const tap = (pattern = 8) => { try { navigator.vibrate?.(pattern); } catch {} };

function showShift(root, shift, showStory) {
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
  showStory(shift.story, 'Before opening');
}

export function createCafeController(root, send) {
  let signature, cancel = () => {}, memoryKey, revealed = false, pendingChoice;
  let gamepadChoice;
  let shopCategory;
  let stencilDraft;
  let puzzleDraft;
  let orbitRun;
  const openStories = new Set();
  const showStory = (story, caption) => {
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
    root.append(details);
  };
  const update = full => {
    // The live HUD (clock, earnings) changes every second; it is painted elsewhere so the
    // minigames below are not rebuilt mid-gesture.
    const {hud, ...rest} = full ?? {};
    const info = full ? rest : full;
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
      handoff, dishes, training, oven, gamepad, color, shift, assist, closingStory} = info;
    if (phase !== 'paused' && held?.kind !== 'decorate') stencilDraft = undefined;
    if (phase !== 'paused' && !['trail', 'balance'].includes(held?.kind)) puzzleDraft = undefined;
    if (phase !== 'active' || held?.kind !== 'orbit' || held.prep !== station) orbitRun = undefined;
    const heading = make('h2', name || 'Oscar’s Cat Cafe');
    heading.tabIndex = -1;
    root.append(heading);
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
          tap();
          send({action: 'coat', value: id === color.automatic ? '' : id});
        };
        row.append(swatch);
      }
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
        tap();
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
    if (info.menu?.length) {
      const menu = make('div', '', 'cafe-menu');
      menu.setAttribute('role', 'group');
      menu.setAttribute('aria-label', 'Café menu');
      for (const option of info.menu) {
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
      root.append(menu);
    } else if (phase === 'lobby' || phase === 'spectator' || phase === 'paused' || phase === 'final' || phase === 'trained') {
      root.append(make('p', info.note, 'cafe-note'));
    }
    if (phase === 'paused' && info.paused) {
      button(root, 'Resume shift', 'pause').classList.add('primary', 'cafe-resume');
    }
    if (!training && phase === 'lobby') showShift(root, shift, showStory);
    if (phase === 'final' && info.endless !== false) {
      showStory(closingStory, 'Epilogue');
      button(root, 'Open for endless service', 'endless').classList.add('primary');
    }
    if (phase === 'shop') {
      const toolbar = make('div', '', 'cafe-shop-toolbar');
      toolbar.append(make('strong', 'Shared funds · $' + cash));
      const nextShift = button(toolbar, 'Open next shift', 'next', day);
      nextShift.classList.add('primary');
      nextShift.dataset.gamepadSecondary = '';
      root.append(toolbar);
      showStory(closingStory, 'After closing');
      showShift(root, shift, showStory);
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
        move.prepend(recipeArt(stationIcons[id] ?? '•'));
        move.classList.toggle('next-stop', id === workStation && id !== destination);
        move.classList.toggle('help-stop', id === assist?.station && id !== destination);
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
    if (phase === 'active' && assist) {
      const panel = make('section', '', 'crew-request');
      const title = make('h3', 'Help with ' + assist.recipe, 'recipe-heading');
      title.prepend(recipeArt(assist.icon));
      panel.append(title);
      if (station !== assist.station) {
        panel.append(make('p', 'Your part is at ' + stationNames[assist.station] + '.'));
        if (destination !== assist.station) {
          button(panel, 'Go to ' + stationNames[assist.station], 'travel', assist.station);
        }
      } else if (!assist.ownerReady) {
        panel.append(make('p', 'Waiting for your teammate at ' + stationNames[assist.ownerStation] + '.'));
      } else if (assist.seconds > 0 && assist.kind === 'signal') {
        panel.append(make('p', 'Read these symbols aloud, in order.'));
        const sequence = make('ol', '', 'signal-sequence');
        assist.clue.forEach((symbol, index) => {
          const token = make('li', symbol, index === assist.step ? 'current' : index < assist.step ? 'called' : '');
          if (index === assist.step) token.setAttribute('aria-current', 'step');
          sequence.append(token);
        });
        panel.append(sequence, make('p', 'Clue card closes in ' + assist.seconds + 's.', 'crew-timing'));
      } else if (assist.seconds > 0) {
        panel.append(make('p', 'Charged! Tell your teammate to catch it now.', 'crew-live'),
          make('p', assist.seconds + 's remaining', 'crew-timing'));
      } else {
        panel.append(make('p', assist.kind === 'signal' ? 'Open the clue card, then call out the symbols.'
          : 'Tell your teammate you’re ready, then charge their station.'));
        button(panel, assist.kind === 'signal' ? 'Open clue card' : 'Charge teammate’s station',
          'assist', assist.id, {attempt: assist.attempt}).classList.add('primary');
      }
      root.append(panel);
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
      } else if (kind === 'signal' || kind === 'sync') {
        const team = make('div', '', 'crew-request crew-owner');
        const waiting = 'Ask your teammate to help from ' + stationNames[held.partner] + '.';
        if (kind === 'signal') {
          team.append(make('p', held.seconds ? 'Enter the symbols your teammate calls out.' : waiting),
            make('strong', 'Signal ' + (step + 1) + ' / ' + held.steps));
          const symbols = make('div', '', 'signal-sequence');
          held.signals.forEach((symbol, choice) => {
            const key = button(symbols, symbol, 'signal', id, {choice, attempt}, !held.seconds);
            key.dataset.symbol = symbol.toLowerCase();
          });
          team.append(symbols);
        } else {
          team.append(make('p', held.seconds ? 'Your teammate charged it. Catch it now!' : waiting));
          button(team, 'Catch the charge', 'sync', id, {attempt}, !held.seconds).classList.add('primary');
        }
        if (held.seconds) team.append(make('p', held.seconds + 's remaining', 'crew-timing'));
        if (held.lastMiss) team.append(make('p', 'That symbol didn’t match. Ask your teammate to repeat it.'));
        area.append(team);
      } else if (kind === 'orbit') {
        const target = pattern[step];
        const window = held.orbitPeriod;
        const track = make('div', '', 'comet-track');
        track.setAttribute('aria-hidden', 'true');
        for (let lane = 0; lane < 8; lane++) {
          track.append(make('span', lane === target ? '✦' : '', lane === target ? 'comet-target' : ''));
        }
        const comet = make('i', '', 'comet-cursor');
        track.append(comet);
        area.append(make('p', 'Comet ' + (step + 1) + ' / ' + pattern.length + ' · Catch it in the gold window.'),
          track);
        if (held.lastMiss) area.append(make('p', 'It flew past. Launch another comet.'));
        const runner = button(area, 'Launch comet', 'orbit', id, {attempt});
        runner.classList.add('primary');
        const key = [id, stage, attempt].join('/');
        if (orbitRun?.key !== key) orbitRun = {key};
        let frame;
        const animate = now => {
          comet.style.left = ((now - orbitRun.launched) % window) / window * 100 + '%';
          frame = requestAnimationFrame(animate);
        };
        const resumeOrbit = () => {
          runner.textContent = 'Catch comet';
          frame = requestAnimationFrame(animate);
        };
        if (orbitRun.launched !== undefined) resumeOrbit();
        runner.onclick = () => {
          if (orbitRun.launched === undefined) {
            orbitRun.launched = performance.now();
            resumeOrbit();
            return;
          }
          const elapsed = (performance.now() - orbitRun.launched) % window;
          delete orbitRun.launched;
          cancelAnimationFrame(frame);
          runner.disabled = true;
          send({action: 'orbit', target: id, value: {attempt, elapsed}});
        };
        cancel = () => cancelAnimationFrame(frame);
      } else if (kind === 'balance' || kind === 'trail') {
        const key = [id, stage, attempt].join('/');
        const trail = held.trail;
        if (puzzleDraft?.key !== key) puzzleDraft = {key, selection: trail ? [trail.start] : []};
        const selection = puzzleDraft.selection;
        const board = make('div', '', trail ? 'trail-board' : 'balance-weights');
        const feedback = make('p', '', 'puzzle-feedback');
        const controls = make('div', '', 'cafe-actions');
        const commit = button(controls, trail ? 'Follow trail' : 'Load the weights', kind, id, {attempt});
        commit.classList.add('primary');
        const reset = button(controls, 'Reset', 'reset-puzzle', id);
        reset.dataset.gamepadSecondary = '';
        const cells = trail ? Array.from({length: 16}, (_, i) => i) : held.weights;
        const options = cells.map(cell => {
          const label = trail ? trail.walls.includes(cell) ? '■' : cell === trail.start ? '◆' : cell === trail.end ? '⚑' : '·' : String(cell);
          const tile = button(board, label, 'puzzle-choice', id, {choice: cell});
          tile.onclick = () => {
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
          }
          return tile;
        });
        function paint() {
          const last = selection.at(-1);
          const total = selection.reduce((sum, weight) => sum + weight, 0);
          options.forEach((tile, index) => {
            const cell = cells[index];
            const selected = selection.includes(cell);
            tile.setAttribute('aria-pressed', selected);
            const adjacent = Math.abs(Math.floor(cell / 4) - Math.floor(last / 4)) + Math.abs(cell % 4 - last % 4) === 1;
            tile.disabled = trail
              ? trail.walls.includes(cell) || (!adjacent || (selected && selection.at(-2) !== cell))
              : !selected && selection.length === 2;
          });
          feedback.textContent = trail ? (last === trail.end ? 'Path reaches the flag.' : 'Trace to the flag. Tap the previous tile to backtrack.')
            : 'Current weight ' + total + ' / ' + pattern[step];
          if (!trail) board.style.setProperty('--scale-tilt', Math.min(13, Math.max(-13, total - pattern[step])) + 'deg');
          commit.disabled = trail ? last !== trail.end : selection.length !== 2;
          reset.disabled = selection.length <= (trail ? 1 : 0);
          if (gamepad) highlightGamepad();
        }
        commit.onclick = () => send({action: kind, target: id, value: {attempt,
          ...(trail ? {cells: [...selection]} : {weights: [...selection]})}});
        reset.onclick = () => {
          selection.splice(trail ? 1 : 0);
          paint();
        };
        area.append(make('p', trail ? 'Start on the diamond. Move one square at a time around the barriers.'
          : 'Plate ' + (step + 1) + ' / ' + pattern.length + ' · Pick two different weights that add up to ' + pattern[step] + '.'),
          feedback, board, controls);
        if (held.lastMiss) area.append(make('p', 'The plate tipped. Try another pair.'));
        paint();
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
        area.append(make('p', held.sharedReference
          ? 'Copy your stencil from the shared screen onto the pastry below.'
          : 'Copy the stencil onto the pastry. Tap a pastry cell to add or remove a dot.'));
        const worktop = make('div', '', 'decorating-worktop');
        const targetBoard = make('div', '', 'decorating-board');
        const targetGrid = make('div', '', 'decorating-grid stencil-grid');
        targetGrid.setAttribute('role', 'img');
        const positions = ['top left', 'top middle', 'top right', 'middle left', 'center', 'middle right',
          'bottom left', 'bottom middle', 'bottom right'];
        if (!held.sharedReference) {
          const patternSet = new Set(pattern);
          targetGrid.setAttribute('aria-label', 'Stencil dots at ' + pattern.map(index => positions[index]).join(', '));
          for (let i = 0; i < 9; i++) targetGrid.append(make('span', '', patternSet.has(i) ? 'dotted' : ''));
        }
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
        if (!held.sharedReference) worktop.append(targetBoard);
        worktop.append(pastryBoard);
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
        if (kind === 'recipe') {
          if (held.sharedReference) recipeLine.textContent = 'Read your recipe on the shared screen. Tap the ingredients here.';
          else show();
        }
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

function createHud(send) {
  const hud = make('section', '', 'cafe-hud');
  hud.setAttribute('aria-label', 'Your barista');
  const ns = 'http://www.w3.org/2000/svg';
  const badge = make('div', '', 'hud-badge');
  const art = document.createElementNS(ns, 'svg');
  art.setAttribute('viewBox', '0 0 80 104');
  art.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  const staff = new URL('./staff.svg', import.meta.url);
  staff.search = new URL(import.meta.url).search;
  use.setAttribute('href', staff.href + '#staff');
  art.append(use);
  const seat = make('b', '', 'hud-seat');
  badge.append(art, seat);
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
    tap(12);
    send({action: 'pause'});
  };
  hud.append(badge, who, clock, money, stars, pause);
  let lastStars = 0;
  let lastClock;
  return {element: hud, paint(info) {
    const data = info?.hud;
    hud.hidden = !data;
    if (!data) return;
    hud.style.setProperty('--cat-fur', data.fur ?? '#ffd79d');
    seat.textContent = String(data.seat);
    name.textContent = data.name ?? 'Barista ' + data.seat;
    role.textContent = info.phase === 'active' ? info.station ? 'At ' + (info.stationNames?.[info.station] ?? '')
      : info.destination ? 'Walking…' : 'On the floor' : info.phase === 'shop' ? 'Between shifts' : 'Barista ' + data.seat;
    const timed = Number.isFinite(data.clock);
    clock.hidden = !timed;
    if (timed) {
      clock.textContent = Math.floor(data.clock / 60) + ':' + String(data.clock % 60).padStart(2, '0');
      clock.classList.toggle('urgent', data.clock <= 15);
      if (data.clock <= 5 && data.clock !== lastClock && data.clock > 0) tap(15);
      lastClock = data.clock;
    }
    const cash = data.earned ?? data.cash;
    money.hidden = cash === undefined;
    money.textContent = '$' + (cash ?? 0);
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
  document.getElementById('controls').append(hud.element, root);
  const ui = createCafeController(root, command => send({cafe: command}));
  ui.update(null);
  const movement = document.getElementById('movement');
  const stick = movement.querySelector('[data-stick="move"]');
  const label = document.getElementById('move-label');
  const hint = document.getElementById('hint');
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
    movement.hidden = !active || busy;
    stick.inert = !active;
    stick.setAttribute('aria-disabled', String(!active));
    label.textContent = 'Walk';
    hint.textContent = active ? 'Drag to walk, or tap a station and your cat walks there.'
      : 'Watch the big screen. Your phone shows your part.';
    if (info?.phase !== lastPhase && info?.phase === 'active' && lastPhase && lastPhase !== 'paused') tap([30, 50, 30]);
    lastPhase = info?.phase;
    hud.paint(info);
    ui.update(info);
  }};
}
