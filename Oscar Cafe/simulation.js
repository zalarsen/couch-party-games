'use strict';

(() => {
  const menu = [
    {name: 'Espresso', icon: '☕', value: 7, kind: 'pour', ingredients: []},
    {name: 'Strawberry Latte', icon: '🍓', value: 10, kind: 'recipe', ingredients: ['Espresso', 'Milk', 'Strawberry', 'Foam']},
    {name: 'Peach Paw Toast', icon: '🍑', value: 12, kind: 'memory', ingredients: ['Peach', 'Honey', 'Cream', 'Berries']},
    {name: 'Honey Matcha', icon: '🍵', value: 19, stages: [
      {kind: 'whisk', label: 'Whisk the matcha', station: 'kitchen'},
      {kind: 'pour', label: 'Pour the milk', station: 'espresso'},
    ]},
    {name: 'Iced Mocha', icon: '🧊', value: 20, kind: 'measure', ingredients: ['Chocolate', 'Espresso', 'Milk'], extraTime: 8},
    {name: 'Honey Croissant', icon: '🥐', value: 23, stages: [
      {kind: 'bake', label: 'Bake the croissant', station: 'kitchen'},
      {kind: 'recipe', label: 'Glaze and plate', station: 'espresso', ingredients: ['Honey', 'Butter', 'Sugar', 'Plate']},
    ]},
    {name: 'Berry Fizz', icon: '🫐', value: 27, stages: [
      {kind: 'fizz', label: 'Carbonate the berries', station: 'espresso'},
      {kind: 'memory', label: 'Add the fruit garnish', station: 'kitchen', ingredients: ['Blueberry', 'Lemon', 'Mint', 'Ice']},
    ]},
  ];
  const roster = [
    ['Miso', 'ginger'], ['Plum', 'plum'], ['Sesame', 'cream'], ['Biscuit', 'ginger'],
    ['Poppy', 'plum'], ['Clover', 'cream'], ['Fig', 'ginger'], ['Chai', 'plum'], ['Taffy', 'cream'], ['Mochi', 'cream'], ['Clementine', 'ginger'],
  ];
  const shifts = [
    ['Soft Opening', 62, 14, 12], ['The Breakfast Crowd', 70, 11, 24],
    ['Peach Toast Debut', 76, 10, 32], ['The Lunch Rush', 78, 9, 40],
    ['Adoption Weekend', 85, 8, 48],
  ];
  const targets = [
    {orders: 2, flawless: 1}, {orders: 3, flawless: 2}, {orders: 3, homes: 1},
    {orders: 4, homes: 1}, {orders: 4, homes: 2},
  ];
  const upgrades = [
    {name: 'Patient Patrons', tiers: [[22, '+12 seconds of patience'], [36, '+18 seconds of patience'], [52, '+24 seconds of patience']]},
    {name: 'Cozy Cat Beds', tiers: [[25, 'Needs drain 43% slower'], [40, 'Needs drain 56% slower'], [55, 'Needs drain 68% slower']]},
    {name: 'Tip Jar', tiers: [[24, '+$3 per order'], [39, '+$5 per order'], [58, '+$8 per order']]},
    {name: 'Express Aprons', tiers: [[26, 'Walk 35% faster'], [40, 'Walk 45% faster'], [58, 'Walk 55% faster']]},
    {name: 'Recipe Book', tiers: [[20, 'Unlock Honey Matcha'], [32, 'Unlock Honey Croissant'], [48, 'Unlock Berry Fizz']]},
    {name: 'Kitchen Equipment', tiers: [[28, 'Oven runs 25% faster'], [43, 'Oven runs 40% faster'], [62, 'Oven runs 50% faster']]},
  ];
  const rank = (owned, id) => Math.min(3, owned.filter(item => item === id).length);
  const recipeIds = (day, owned) => [...Array.from({length: Math.min(3, day + 1)}, (_, i) => i),
    ...(day >= 4 ? [4] : []), ...[3, 5, 6].slice(0, rank(owned, 4))];
  function shopItems(day, owned) {
    return upgrades.map(({name, tiers}, id) => {
      const level = rank(owned, id);
      const tier = tiers[level];
      return {id, name, level, max: tiers.length, cost: tier?.[0], description: tier?.[1] ?? tiers.at(-1)[1],
        locked: !!tier && (id === 4 ? level > day : id === 5 && rank(owned, 4) < 2)};
    });
  }
  const stations = {
    tickets: {name: 'Tickets', x: 15, y: 42},
    espresso: {name: 'Espresso bar', x: 39, y: 42},
    kitchen: {name: 'Kitchen', x: 64, y: 42},
    service: {name: 'Serve counter', x: 86, y: 42},
    fosters: {name: 'Foster room', x: 35, y: 76},
    dining: {name: 'Dining room', x: 70, y: 70},
  };
  const prepStation = kind => kind === 'memory' ? 'kitchen' : 'espresso';
  function workFor(order) {
    const recipe = menu[order.recipe];
    return recipe.stages?.[order.stage ?? 0] ??
      {kind: recipe.kind, label: recipe.name, station: prepStation(recipe.kind), ingredients: recipe.ingredients};
  }
  const totalShifts = shifts.length;
  const goal = 4;

  const tableCount = 3;
  const emptyStats = () => ({arrivals: 0, served: 0, adoptions: 0, earned: 0, missed: 0, flawless: 0, cleaned: 0});
  const defaultCrew = () => [0, 1].map(() => ({
    x: stations.tickets.x, y: stations.tickets.y, station: 'tickets', destination: 'tickets',
  }));

  function medals(day, stats) {
    const {orders, homes, flawless} = targets[day];
    return [
      {label: 'Earn $' + shifts[day][3], done: stats.earned >= shifts[day][3]},
      {label: 'Serve ' + orders + ' orders', done: stats.served >= orders},
      homes ? {label: 'Find ' + homes + (homes === 1 ? ' forever home' : ' forever homes'), done: stats.adoptions >= homes}
        : {label: 'Make ' + flawless + ' perfect ' + (flawless === 1 ? 'order' : 'orders'), done: stats.flawless >= flawless},
    ];
  }

  function readCheckpoint(raw) {
    if (!raw || !Number.isInteger(raw.day) || raw.day < 0 || raw.day >= shifts.length ||
        !Number.isFinite(raw.cash) || raw.cash < 0 || !Array.isArray(raw.cats) ||
        !Array.isArray(raw.adopted) || !raw.adopted.every(name => typeof name === 'string') ||
        !Number.isInteger(raw.catIndex) || raw.catIndex < 0 || raw.catIndex > roster.length ||
        !Number.isInteger(raw.served) || raw.served < 0 ||
        !raw.cats.every(cat => cat && Number.isInteger(cat.id) && roster[cat.id] &&
          Number.isFinite(cat.food) && Number.isFinite(cat.joy) && Number.isInteger(cat.trust))) return {};
    const {day, cash, adopted, served, catIndex} = raw;
    const owned = Array.isArray(raw.upgradeLevels) ? raw.upgradeLevels.slice(0, 4).flatMap((level, id) =>
      Array(Number.isInteger(level) ? Math.max(0, Math.min(3, level)) : 0).fill(id))
      : Array.isArray(raw.upgrades) ? raw.upgrades.filter(id => Number.isInteger(id) && upgrades[id]) : [];
    const history = Array.isArray(raw.history) ? raw.history.filter(entry => entry && Number.isInteger(entry.day) &&
      entry.day >= 0 && entry.day < shifts.length && Number.isInteger(entry.stars) && entry.stars >= 0 && entry.stars <= 3) : [];
    const cats = raw.cats.map(cat => ({id: cat.id, name: roster[cat.id][0], coat: roster[cat.id][1],
      food: Math.max(0, Math.min(100, cat.food)), joy: Math.max(0, Math.min(100, cat.joy)),
      trust: Math.max(0, Math.min(3, cat.trust)), careAt: Object.fromEntries(['feed', 'play']
        .filter(action => Number.isFinite(cat.careAt?.[action])).map(action => [action, cat.careAt[action]]))}));
    const resume = raw.resume;
    const validShift = resume && (resume.phase === 'active' || resume.phase === 'shop') &&
      Number.isFinite(resume.time) && resume.time >= 0 && resume.time <= shifts[day][1] &&
      ['arrivals','served','adoptions','earned','missed','flawless','cleaned'].every(
        key => Number.isFinite(resume.stats?.[key]) && resume.stats[key] >= 0) &&
      Number.isInteger(resume.dishes) && resume.dishes >= 0 && resume.dishes <= tableCount;
    if (!validShift) return {day, cash, adopted, served, catIndex, cats, upgrades: owned, history, completed: raw.completed === true};
    const validStation = station => typeof station === 'string' && Object.hasOwn(stations, station);
    const crew = Array.isArray(resume.crew) && resume.crew.length === 2 && resume.crew.every(worker =>
      worker && [worker.x, worker.y].every(v => Number.isFinite(v) && v >= 0 && v <= 100) &&
      (worker.destination === null || validStation(worker.destination)) &&
      (worker.station === null || validStation(worker.station)))
      ? resume.crew.map(({x, y, station, destination, facing}) => ({x, y, station, destination, facing: facing === -1 ? -1 : 1}))
      : defaultCrew();
    const players = new Set();
    const orderIds = new Set();
    const orders = Array.isArray(resume.orders) ? resume.orders.slice(0, 5).filter(order => {
      if (!order || !Number.isInteger(order.id) || order.id < 1 || orderIds.has(order.id) ||
          !Number.isInteger(order.recipe) || !menu[order.recipe] ||
          !Number.isFinite(order.expires) || order.expires <= resume.time ||
          !Number.isFinite(order.patience) || order.patience <= 0) return false;
      const legacyWhisk = order.recipe === 3 && order.stage === undefined && order.pattern?.length === 0;
      if (order.status === 'oven' && (!Number.isFinite(order.bakeAt) || order.recipe !== 5)) return false;
      if (order.status !== 'new' && order.status !== 'oven') {
        if (!['prep', 'ready'].includes(order.status) || ![0, 1].includes(order.player) || players.has(order.player) ||
            !Array.isArray(order.pattern) || order.pattern.length > 8 ||
            !order.pattern.every(choice => Number.isInteger(choice) && choice >= 0 &&
              choice <= (menu[order.recipe].kind === 'measure' ? 100 : 3)) ||
            !Number.isInteger(order.step) || order.step < 0 || order.step > (legacyWhisk ? 8 : order.pattern.length) ||
            !Number.isInteger(order.errors) || order.errors < 0 ||
            !Number.isInteger(order.attempt) || order.attempt < 0) return false;
        players.add(order.player);
      }
      orderIds.add(order.id);
      return true;
    }).map(({id, recipe, expires, patience, status, player, pattern, step, errors, attempt, lastMiss, stage, bakeAt}) =>
      ({id, recipe, expires, patience, status, player: ['new', 'oven'].includes(status) ? undefined : player,
        stage: Number.isInteger(stage) && stage >= 0 && stage < (menu[recipe].stages?.length ?? 1) ? stage : 0, bakeAt,
        pattern: recipe === 3 && status === 'prep' && !pattern?.length ? [0, 1, 2, 3, 0, 1, 2, 3] : pattern,
        step: recipe === 3 && status === 'prep' && !pattern?.length ? 0 : step, errors, attempt: Number.isInteger(attempt) ? attempt : undefined, lastMiss: lastMiss === true})) : [];
    const orderSerial = Math.max(0, ...orders.map(order => order.id),
      Number.isInteger(resume.orderSerial) ? resume.orderSerial : 0);
    const nextArrival = Number.isFinite(resume.nextArrival) ? Math.max(resume.time, resume.nextArrival) : resume.time + 6;
    return {day, cash, adopted, served, catIndex, cats, upgrades: owned, history, completed: raw.completed === true,
      resume: {phase: resume.phase, time: resume.time, stats: resume.stats, dishes: resume.dishes,
        orders, crew, orderSerial, nextArrival}};
  }

  function createCafe(saved = {}, random = Math.random, training = false) {
    const state = {
      day: 0, cash: 0, adopted: [], served: 0, catIndex: 0, cats: [], upgrades: [], history: [], ...saved,
      training, dishes: 0,
      phase: 'lobby', time: 0, orders: [], hands: [null, null], stats: null,
      crew: defaultCrew(),
      note: 'Pair two phones or try shared-screen practice.',
    };
    let id = 0;
    let nextArrival = 0;

    function addCat() {
      if (state.catIndex >= Math.min(roster.length, 3 + state.day * 2)) return;
      const [name, coat] = roster[state.catIndex];
      state.cats.push({id: state.catIndex++, name, coat, food: 62, joy: 42, trust: training ? 1 : 0, careAt: {}});
    }
    function fillFosters() {
      const vacancies = 2 - state.cats.length;
      for (let slot = 0; slot < vacancies; slot++) addCat();
    }
    if (!state.resume && !state.completed) fillFosters();

    function arrive() {
      const capacity = state.day >= 2 ? tableCount - state.dishes : 5;
      if (state.orders.length >= capacity) return;
      const available = recipeIds(state.day, state.upgrades);
      const openings = state.stats.arrivals++;
      const recipe = openings === 0 ? state.day >= 4 ? 4 : Math.min(state.day, 2)
        : openings === 1 && [3, 5, 6].includes(available.at(-1)) ? available.at(-1) : available[Math.floor(random() * available.length)];
      const patience = (training ? Infinity : 34 - state.day) + [0, 12, 18, 24][rank(state.upgrades, 0)] +
        (menu[recipe].stages ? 13 : menu[recipe].extraTime ?? 0);
      state.orders.push({id: ++id, recipe, patience, expires: state.time + patience, status: 'new', stage: 0});
    }

    function start() {
      if (!['lobby', 'shop'].includes(state.phase)) return;
      const resume = state.phase === 'lobby' ? state.resume : null;
      state.resume = null;
      if (resume) {
        const {phase, time, stats, dishes, crew, orders, orderSerial, nextArrival: arrival} = resume;
        Object.assign(state, {phase, time, stats, dishes, crew, orders});
        state.hands = [0, 1].map(player => orders.find(order => order.player === player) ?? null);
        id = orderSerial;
        nextArrival = arrival;
        state.note = phase === 'shop' ? 'The team can buy upgrades before the next shift.' : 'You’re back on shift.';
        return;
      }
      state.phase = 'active';
      state.time = 0;
      state.dishes = 0;
      fillFosters();
      for (const cat of state.cats) cat.careAt = {};
      state.orders = [];
      state.hands = [null, null];
      state.stats = emptyStats();
      nextArrival = 6;
      state.note = 'Pick up tickets, walk to a prep station, then carry orders to the serve counter.';
      arrive();
    }

    function close() {
      state.hands = [null, null];
      state.stats.missed += state.orders.length;
      state.orders = [];
      const stars = medals(state.day, state.stats).filter(item => item.done).length;
      state.history = [...state.history.filter(item => item.day !== state.day), {day: state.day, stars}];
      const bonus = state.stats.earned >= shifts[state.day][3] ? 8 : 0;
      state.cash += bonus;
      state.stats.bonus = bonus;
      state.note = bonus ? 'You hit the shift earnings goal and earned an $8 bonus!' : 'The café is closed for the day.';
      state.phase = state.day === totalShifts - 1 ? 'final' : 'shop';
    }

    function move(seconds, inputs) {
      const speed = 29 * [1, 1.35, 1.45, 1.55][rank(state.upgrades, 3)];
      state.crew.forEach((worker, index) => {
        const [x = 0, y = 0] = inputs[index] ?? [];
        const strength = Math.hypot(x, y);
        if (Number.isFinite(strength) && strength > .18) {
          const step = seconds * speed / Math.max(1, strength);
          worker.x = Math.max(7, Math.min(94, worker.x + x * step));
          worker.y = Math.max(34, Math.min(89, worker.y + y * step / .62));
          worker.destination = null;
          worker.station = nearbyStation(worker);
          worker.moving = true;
          if (Math.abs(x) > .1) worker.facing = Math.sign(x);
          return;
        }
        worker.moving = false;
        if (!worker.destination || worker.station === worker.destination) return;
        const destination = stations[worker.destination];
        const dx = destination.x - worker.x;
        const dy = destination.y - worker.y;
        const distance = Math.hypot(dx, dy * .56);
        const step = Math.min(1, (seconds * speed) / (distance || 1));
        worker.x += dx * step;
        worker.y += dy * step;
        if (Math.abs(dx) > .2) worker.facing = Math.sign(dx);
        if (step === 1) worker.station = worker.destination;
        else worker.moving = true;
      });
    }

    function nearbyStation(worker) {
      let nearest = null;
      let distance = 8;
      for (const [id, station] of Object.entries(stations)) {
        if (id === 'dining' && state.day < 2) continue;
        const gap = Math.hypot(station.x - worker.x, (station.y - worker.y) * .62);
        if (gap < distance) {
          distance = gap;
          nearest = id;
        }
      }
      return nearest;
    }

    function prepare(order) {
      const work = workFor(order);
      const patterns = {
        memory: () => Array.from({length: state.day >= 4 ? 4 : 3}, () => Math.floor(random() * 4)),
        whisk: () => [0, 1, 2, 3, 0, 1, 2, 3],
        fizz: () => [0, 1, 2],
        measure: () => [20, 35, 65].map(base => base + Math.floor(random() * 5) * 5),
      };
      order.pattern = patterns[work.kind]?.() ?? (work.ingredients ?? []).map((_, i) => i);
      order.step = 0;
      order.lastMiss = false;
      order.attempt = (order.attempt ?? -1) + 1;
    }

    function advance(order) {
      if ((order.stage ?? 0) + 1 < (menu[order.recipe].stages?.length ?? 1)) {
        order.stage = (order.stage ?? 0) + 1;
        prepare(order);
        state.note = menu[order.recipe].name + ' · Next: ' + workFor(order).label;
      } else order.status = 'ready';
    }

    function tick(seconds, inputs = []) {
      if (state.phase !== 'active') return;
      state.time = training ? state.time + seconds : Math.min(shifts[state.day][1], state.time + seconds);
      move(seconds, inputs);
      if (training) return;
      const decay = [1, .57, .44, .32][rank(state.upgrades, 1)];
      for (const cat of state.cats) {
        cat.food = Math.max(0, cat.food - seconds * 1.3 * decay);
        cat.joy = Math.max(0, cat.joy - seconds * 1.1 * decay);
      }
      for (const order of state.orders) {
        if (order.expires > state.time) continue;
        if (Number.isInteger(order.player)) state.hands[order.player] = null;
        state.stats.missed++;
      }
      state.orders = state.orders.filter(order => order.expires > state.time);
      const [, length, cadence] = shifts[state.day];
      if (state.time >= length) return close();
      if (state.time >= nextArrival && length - state.time >= 9) {
        arrive();
        nextArrival = state.time + cadence;
      }
    }

    function earn(amount) {
      state.cash += amount;
      state.stats.earned += amount;
    }

    function task(player, message) {
      const {action, target, value} = message;
      if (![0, 1].includes(player)) return false;
      if (state.phase === 'shop' && target === state.day) {
        const upgrade = shopItems(state.day, state.upgrades)[value?.id ?? value];
        if (action === 'buy' && upgrade && (value?.level ?? 0) === upgrade.level &&
            !upgrade.locked && upgrade.cost !== undefined && state.cash >= upgrade.cost) {
          state.cash -= upgrade.cost;
          state.upgrades.push(upgrade.id);
          state.note = upgrade.name + ' · Tier ' + (upgrade.level + 1) + ' installed.';
          return true;
        }
        if (action === 'next') {
          state.day++;
          start();
          return true;
        }
      }
      if (state.phase !== 'active') return false;
      const worker = state.crew[player];
      if (action === 'travel' && typeof target === 'string' && Object.hasOwn(stations, target)) {
        if (target === worker.destination || target === worker.station || (target === 'dining' && state.day < 2)) return false;
        worker.destination = target;
        worker.station = null;
        return true;
      }
      const order = state.orders.find(item => item.id === target);
      const held = state.hands[player];
      if (action === 'clear' && worker.station === 'dining' && !held && state.dishes > 0) {
        state.dishes--;
        state.stats.cleaned++;
        state.note = 'Table cleared. There’s room for another guest.';
        if (!state.orders.length) nextArrival = Math.min(nextArrival, state.time + 2);
        return true;
      }
      if (action === 'claim' && worker.station === 'tickets' && order?.status === 'new' && !held) {
        order.player = player;
        order.status = 'prep';
        if (!order.pattern) {
          order.errors = 0;
          prepare(order);
        }
        state.hands[player] = order;
        return true;
      }
      if (action === 'collect' && worker.station === 'kitchen' && !held && order?.status === 'oven' &&
          state.time >= order.bakeAt) {
        order.player = player;
        order.status = 'prep';
        state.hands[player] = order;
        if (state.time > order.bakeAt + 8) {
          order.errors++;
          order.lastMiss = true;
          state.note = 'The bake went too long. Start a fresh croissant.';
        } else advance(order);
        return true;
      }
      if (order && held === order) {
        const recipe = menu[order.recipe];
        if (action === 'release') {
          order.status = 'new';
          order.attempt++;
          delete order.player;
          state.hands[player] = null;
          return true;
        }
        const teammate = 1 - player;
        if (action === 'handoff' && worker.station && worker.station === state.crew[teammate].station &&
            !state.hands[teammate]) {
          state.hands[player] = null;
          state.hands[teammate] = order;
          order.player = teammate;
          order.attempt++;
          state.note = 'Ticket handed to the other barista.';
          return true;
        }
        const work = workFor(order);
        const atPrep = worker.station === work.station;
        if (atPrep && order.status === 'prep') {
          if (action === 'bake' && work.kind === 'bake' && !state.orders.some(item => item.status === 'oven')) {
            order.status = 'oven';
            order.bakeAt = state.time + [7, 5.25, 4.2, 3.5][rank(state.upgrades, 5)];
            order.attempt++;
            delete order.player;
            state.hands[player] = null;
            state.note = 'Croissant in the oven. Either barista can collect it.';
            return true;
          }
          if (value?.attempt === order.attempt) {
            const timing = (action === 'pour' && work.kind === 'pour') || (action === 'fizz' && work.kind === 'fizz');
            if (timing && Number.isFinite(value.elapsed) && value.elapsed >= 0 && value.elapsed <= 1800) {
              const center = work.kind === 'fizz' ? [530, 930, 1240][order.step] : 945;
              const tolerance = training ? 495 : work.kind === 'fizz' ? 190 : 225;
              order.attempt++;
              order.lastMiss = Math.abs(value.elapsed - center) > tolerance;
              if (order.lastMiss) order.errors++;
              else if (work.kind === 'pour' || ++order.step === order.pattern.length) advance(order);
              return true;
            }
            if (action === 'measure' && work.kind === 'measure' && Number.isFinite(value.amount) &&
                value.amount >= 0 && value.amount <= 100) {
              order.attempt++;
              order.lastMiss = Math.abs(value.amount - order.pattern[order.step]) > [5, 4, 3][order.step];
              if (order.lastMiss) order.errors++;
              else if (++order.step === order.pattern.length) advance(order);
              return true;
            }
            if (action === 'whisk' && work.kind === 'whisk' && Array.isArray(value.trace) &&
                value.trace.length > 0 && value.trace.length <= order.pattern.length - order.step &&
                value.trace.every((choice, index) => choice === order.pattern[order.step + index])) {
              order.attempt++;
              order.step += value.trace.length;
              order.lastMiss = false;
              if (order.step === order.pattern.length) advance(order);
              return true;
            }
            if (action === 'ingredient' && ['recipe', 'memory', 'whisk'].includes(work.kind) &&
                Number.isInteger(value.choice) && value.choice >= 0 && value.choice < 4) {
              order.attempt++;
              order.lastMiss = order.pattern[order.step] !== value.choice;
              if (order.lastMiss) order.errors++;
              else if (++order.step === order.pattern.length) advance(order);
              return true;
            }
          }
        }
        if (action === 'serve' && worker.station === 'service' && order.status === 'ready') {
          const tip = (order.errors === 0 ? 2 : 0) + [0, 3, 5, 8][rank(state.upgrades, 2)];
          earn(recipe.value + tip);
          state.orders = state.orders.filter(item => item !== order);
          state.hands[player] = null;
          state.stats.served++;
          if (order.errors === 0) state.stats.flawless++;
          if (state.day >= 2) state.dishes++;
          state.served++;
          state.note = recipe.name + ' served · $' + (recipe.value + tip);
          if (training && state.stats.adoptions) state.phase = 'trained';
          return true;
        }
      }
      if (worker.station !== 'fosters') return false;
      const cat = state.cats.find(item => item.id === target);
      if (!cat) return false;
      if (action === 'adopt' && canAdopt(cat)) {
        state.adopted.push(cat.name);
        state.cats = state.cats.filter(item => item !== cat);
        state.stats.adoptions++;
        earn(18);
        state.note = cat.name + ' went home! The adoption raised $18 for the café.';
        addCat();
        if (training && state.stats.served) state.phase = 'trained';
        return true;
      }
      if (action !== 'feed' && action !== 'play') return false;
      if (!canCare(cat, action, state.time)) return false;
      cat.careAt[action] = state.time;
      const meter = action === 'feed' ? 'food' : 'joy';
      cat[meter] = Math.min(100, cat[meter] + (action === 'feed' ? 45 : 46));
      cat.trust = Math.min(3, cat.trust + 1);
      state.note = action === 'feed' ? cat.name + ' enjoyed a snack.' : cat.name + ' chased the feather toy.';
      return true;
    }

    function canAdopt(cat) {
      return cat.trust === 3 && cat.food >= 48 && cat.joy >= 48;
    }

    function canCare(cat, action, time) {
      const meter = action === 'feed' ? 'food' : 'joy';
      return cat[meter] < 88 && time - (cat.careAt[action] ?? -10) >= 4;
    }

    function snapshot() {
      const {day, cash, adopted, served, catIndex, cats, upgrades, history, phase, time, stats, dishes} = state;
      const resume = phase === 'active' || phase === 'shop' ? {phase, time, stats: {...stats}, dishes,
        crew: state.crew.map(worker => ({...worker})), orders: state.orders.map(order => ({...order})),
        orderSerial: id, nextArrival} : state.resume;
      return {day, cash, adopted: [...adopted], served, catIndex,
        cats: cats.map(cat => ({...cat, careAt: {...cat.careAt}})), upgrades: [...upgrades], history: [...history],
        completed: phase === 'final', resume};
    }

    return {state, start, tick, task, canAdopt, canCare, snapshot};
  }

  globalThis.oscarCafe = {createCafe, readCheckpoint, menu, shifts, shopItems, recipeIds, goal, stations, prepStation, workFor, medals};
})();
