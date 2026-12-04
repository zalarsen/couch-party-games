'use strict';

(() => {
  const menu = [
    {name: 'Espresso', icon: '☕', value: 7, kind: 'pour', ingredients: []},
    {name: 'Strawberry Latte', icon: '🍓', value: 10, kind: 'recipe', ingredients: ['Espresso', 'Milk', 'Strawberry', 'Foam']},
    {name: 'Peach Paw Toast', icon: '🍑', value: 12, kind: 'memory', ingredients: ['Peach', 'Honey', 'Cream', 'Berries']},
    {name: 'Honey Matcha', icon: '🍵', value: 16, kind: 'whisk', ingredients: [], extraTime: 8},
    {name: 'Iced Mocha', icon: '🧊', value: 20, kind: 'measure',
      ingredients: ['Chocolate', 'Espresso', 'Milk'], extraTime: 12},
  ];
  const whiskStrokes = 8;
  const measureTolerance = [5, 4, 3];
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
    {name: 'Patient Patrons', costs: [22, 34, 47], effects: [0, 12, 18, 24],
      describe: effect => 'Orders get ' + effect + ' extra seconds.'},
    {name: 'Cozy Cat Beds', costs: [25, 34, 46], effects: [0, 43, 56, 68],
      describe: effect => 'Foster needs drop ' + effect + '% more slowly.'},
    {name: 'Tip Jar', costs: [30, 32, 44], effects: [0, 3, 5, 8],
      describe: effect => 'Earn $' + effect + ' extra per order.'},
    {name: 'Express Aprons', costs: [36, 38, 50], effects: [0, 35, 45, 55],
      describe: effect => 'Both baristas walk ' + effect + '% faster.'},
  ];
  const stations = {
    tickets: {name: 'Tickets', x: 15, y: 42},
    espresso: {name: 'Espresso bar', x: 39, y: 42},
    kitchen: {name: 'Kitchen', x: 64, y: 42},
    service: {name: 'Serve counter', x: 86, y: 42},
    fosters: {name: 'Foster room', x: 35, y: 76},
    dining: {name: 'Dining room', x: 70, y: 70},
  };
  const prepStation = kind => kind === 'memory' ? 'kitchen' : 'espresso';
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

  const initialLevels = owned => upgrades.map((_, id) => Number(owned?.includes(id) ?? false));

  function readCheckpoint(raw) {
    if (!raw || !Number.isInteger(raw.day) || raw.day < 0 || raw.day >= shifts.length ||
        !Number.isFinite(raw.cash) || raw.cash < 0 || !Array.isArray(raw.cats) ||
        !Array.isArray(raw.adopted) || !raw.adopted.every(name => typeof name === 'string') ||
        !Number.isInteger(raw.catIndex) || raw.catIndex < 0 || raw.catIndex > roster.length ||
        !Number.isInteger(raw.served) || raw.served < 0 ||
        !raw.cats.every(cat => cat && Number.isInteger(cat.id) && roster[cat.id] &&
          Number.isFinite(cat.food) && Number.isFinite(cat.joy) && Number.isInteger(cat.trust))) return {};
    const {day, cash, adopted, served, catIndex} = raw;
    const upgradeLevels = Array.isArray(raw.upgradeLevels) && raw.upgradeLevels.length === upgrades.length &&
      raw.upgradeLevels.every((level, id) => Number.isInteger(level) && level >= 0 && level <= upgrades[id].costs.length)
      ? raw.upgradeLevels.slice() : initialLevels(Array.isArray(raw.upgrades) ? raw.upgrades : []);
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
    if (!validShift) return {day, cash, adopted, served, catIndex, cats, upgradeLevels, history, completed: raw.completed === true};
    const validStation = station => typeof station === 'string' && Object.hasOwn(stations, station);
    const crew = Array.isArray(resume.crew) && resume.crew.length === 2 && resume.crew.every(worker =>
      worker && [worker.x, worker.y].every(v => Number.isFinite(v) && v >= 0 && v <= 100) &&
      (worker.destination === null || validStation(worker.destination)) &&
      (worker.station === null || (validStation(worker.station) && worker.destination === worker.station)))
      ? resume.crew.map(({x, y, station, destination, facing}) => ({x, y, station, destination, facing: facing === -1 ? -1 : 1}))
      : defaultCrew();
    const players = new Set();
    const orderIds = new Set();
    const orders = Array.isArray(resume.orders) ? resume.orders.slice(0, 5).filter(order => {
      if (!order || !Number.isInteger(order.id) || order.id < 1 || orderIds.has(order.id) ||
          !Number.isInteger(order.recipe) || !menu[order.recipe] ||
          !Number.isFinite(order.expires) || order.expires <= resume.time ||
          !Number.isFinite(order.patience) || order.patience <= 0) return false;
      if (order.status !== 'new') {
        const {kind} = menu[order.recipe];
        const validPattern = Array.isArray(order.pattern) && (kind === 'measure'
          ? order.pattern.length === 3 && order.pattern.every(amount => Number.isInteger(amount) && amount >= 10 && amount <= 90)
          : order.pattern.length <= 4 && order.pattern.every(choice => Number.isInteger(choice) && choice >= 0 && choice < 4));
        const maxStep = kind === 'whisk' ? whiskStrokes : order.pattern?.length;
        if (!['prep', 'ready'].includes(order.status) || ![0, 1].includes(order.player) || players.has(order.player) ||
            !validPattern || !Number.isInteger(order.step) || order.step < 0 || order.step > maxStep ||
            !Number.isInteger(order.errors) || order.errors < 0 ||
            !Number.isInteger(order.attempt) || order.attempt < 0) return false;
        players.add(order.player);
      }
      orderIds.add(order.id);
      return true;
    }).map(({id, recipe, expires, patience, status, player, pattern, step, errors, attempt, lastMiss}) =>
      ({id, recipe, expires, patience, status, player: status === 'new' ? undefined : player,
        pattern, step: menu[recipe].kind === 'whisk' && status === 'prep' ? 0 : step, errors,
        attempt: Number.isInteger(attempt) ? attempt : undefined, lastMiss: lastMiss === true})) : [];
    const orderSerial = Math.max(0, ...orders.map(order => order.id),
      Number.isInteger(resume.orderSerial) ? resume.orderSerial : 0);
    const nextArrival = Number.isFinite(resume.nextArrival) ? Math.max(resume.time, resume.nextArrival) : resume.time + 6;
    return {day, cash, adopted, served, catIndex, cats, upgradeLevels, history, completed: raw.completed === true,
      resume: {phase: resume.phase, time: resume.time, stats: resume.stats, dishes: resume.dishes,
        orders, crew, orderSerial, nextArrival}};
  }

  function createCafe(saved = {}, random = Math.random, training = false) {
    const state = {
      day: 0, cash: 0, adopted: [], served: 0, catIndex: 0, cats: [], history: [], ...saved,
      upgradeLevels: saved.upgradeLevels?.slice() ?? initialLevels(saved.upgrades),
      training, dishes: 0,
      phase: 'lobby', time: 0, orders: [], hands: [null, null], stats: null,
      crew: defaultCrew(),
      note: 'Pair two phones or try shared-screen practice.',
    };
    const effect = id => upgrades[id].effects[state.upgradeLevels[id]];
    let id = 0;
    let nextArrival = 0;
    const directions = [null, null];

    function stopSteering() {
      directions.fill(null);
    }

    function nearby(player) {
      const worker = state.crew[player];
      let station = null;
      let distance = 7;
      for (const [id, point] of Object.entries(stations)) {
        if (id === 'dining' && state.day < 2) continue;
        const gap = Math.hypot(point.x - worker.x, (point.y - worker.y) * .56);
        if (gap < distance) {
          station = id;
          distance = gap;
        }
      }
      return station;
    }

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
      const recipe = state.stats.arrivals++ === 0 ? Math.min(state.day, menu.length - 1)
        : Math.floor(random() * Math.min(state.day + 1, menu.length));
      const patience = (training ? Infinity : 34 - state.day) + effect(0) + (menu[recipe].extraTime ?? 0);
      state.orders.push({id: ++id, recipe, patience, expires: state.time + patience, status: 'new'});
    }

    function start() {
      if (!['lobby', 'shop'].includes(state.phase)) return;
      stopSteering();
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

    function walk(seconds) {
      const speed = 29 * (1 + effect(3) / 100);
      for (const [player, worker] of state.crew.entries()) {
        const direction = directions[player];
        if (direction && direction.until <= state.time) directions[player] = null;
        const active = directions[player];
        if (active) {
          const {x, y} = active;
          worker.x = Math.max(5, Math.min(95, worker.x + x * speed * seconds));
          worker.y = Math.max(31, Math.min(93, worker.y + y * speed * seconds / .56));
          if (Math.abs(x) > .05) worker.facing = Math.sign(x);
          continue;
        }
        if (!worker.destination || worker.station === worker.destination) continue;
        const destination = stations[worker.destination];
        const dx = destination.x - worker.x;
        const dy = destination.y - worker.y;
        const distance = Math.hypot(dx, dy * .56);
        const step = Math.min(1, (seconds * speed) / (distance || 1));
        worker.x += dx * step;
        worker.y += dy * step;
        if (Math.abs(dx) > .2) worker.facing = Math.sign(dx);
        if (step === 1) worker.station = worker.destination;
      }
    }

    function tick(seconds) {
      if (state.phase !== 'active') return;
      state.time = training ? state.time + seconds : Math.min(shifts[state.day][1], state.time + seconds);
      walk(seconds);
      if (training) return;
      const decay = 1 - effect(1) / 100;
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
        if (action === 'buy') {
          const {id, level} = value ?? {};
          if (!Number.isInteger(id) || !upgrades[id]) return false;
          const upgrade = upgrades[id];
          const current = state.upgradeLevels[id];
          const cost = upgrade.costs[current];
          if (level !== current + 1 || level > state.day + 1 || cost === undefined || state.cash < cost) return false;
          state.cash -= cost;
          state.upgradeLevels[id] = level;
          state.note = upgrade.name + ' reached level ' + level + '.';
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
      if (action === 'move') {
        if (!Array.isArray(value) || value.length !== 2 || !value.every(Number.isFinite)) return false;
        const [x, y] = value.map(axis => Math.max(-1, Math.min(1, axis)));
        const magnitude = Math.hypot(x, y);
        if (magnitude < .12) {
          directions[player] = null;
          return true;
        }
        const scale = Math.min(1, magnitude) / magnitude;
        directions[player] = {x: x * scale, y: y * scale, until: state.time + .4};
        worker.station = worker.destination = null;
        return true;
      }
      if (action === 'interact') {
        const station = nearby(player);
        if (!station) return false;
        directions[player] = null;
        worker.station = worker.destination = station;
        return true;
      }
      if (action === 'travel' && typeof target === 'string' && Object.hasOwn(stations, target)) {
        if (target === worker.destination || (target === 'dining' && state.day < 2)) return false;
        directions[player] = null;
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
        const recipe = menu[order.recipe];
        if (recipe.kind === 'measure') {
          order.pattern = recipe.ingredients.map((_, step) => [20, 35, 65][step] + Math.floor(random() * 5) * 5);
        } else if (recipe.kind === 'memory') {
          order.pattern = Array.from({length: state.day >= 4 ? 4 : 3}, () => Math.floor(random() * 4));
        } else {
          order.pattern = recipe.ingredients.map((_, step) => step);
        }
        delete order.strokeAt;
        order.step = 0;
        order.errors = 0;
        order.lastMiss = false;
        order.attempt = (order.attempt ?? -1) + 1;
        state.hands[player] = order;
        return true;
      }
      if (order && held === order) {
        const recipe = menu[order.recipe];
        if (action === 'release') {
          order.status = 'new';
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
        const atPrep = worker.station === prepStation(recipe.kind);
        if (action === 'pour' && atPrep && recipe.kind === 'pour' && order.status === 'prep' &&
            value?.attempt === order.attempt && Number.isFinite(value.elapsed) && value.elapsed >= 0 && value.elapsed <= 1800) {
          order.attempt++;
          if (value.elapsed >= (training ? 450 : 720) && value.elapsed <= (training ? 1440 : 1170)) order.status = 'ready';
          else order.errors++;
          return true;
        }
        if (action === 'whisk' && atPrep && recipe.kind === 'whisk' && order.status === 'prep' &&
            value?.attempt === order.attempt && [-1, 1].includes(value.direction)) {
          const since = state.time - (order.strokeAt ?? -Infinity);
          if (since < .1) return false;
          const expected = order.step % 2 ? 1 : -1;
          order.lastMiss = value.direction !== expected || (order.step > 0 && since > 1.1);
          if (order.lastMiss) {
            order.step = value.direction === -1 ? 1 : 0;
            order.errors++;
          } else if (++order.step === whiskStrokes) order.status = 'ready';
          order.strokeAt = state.time;
          order.attempt++;
          return true;
        }
        if (action === 'measure' && atPrep && recipe.kind === 'measure' && order.status === 'prep' &&
            value?.attempt === order.attempt && Number.isInteger(value.amount) && value.amount >= 0 && value.amount <= 100) {
          order.lastMiss = Math.abs(value.amount - order.pattern[order.step]) > measureTolerance[order.step];
          if (order.lastMiss) order.errors++;
          else if (++order.step === order.pattern.length) order.status = 'ready';
          order.attempt++;
          return true;
        }
        if (action === 'ingredient' && atPrep && ['recipe', 'memory'].includes(recipe.kind) && order.status === 'prep' &&
            value?.attempt === order.attempt && Number.isInteger(value.choice) && value.choice >= 0 && value.choice < 4) {
          order.attempt++;
          order.lastMiss = order.pattern[order.step] !== value.choice;
          if (!order.lastMiss) {
            if (++order.step === order.pattern.length) order.status = 'ready';
          } else order.errors++;
          return true;
        }
        if (action === 'serve' && worker.station === 'service' && order.status === 'ready') {
          const tip = (order.errors === 0 ? 2 : 0) + effect(2);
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
      const {day, cash, adopted, served, catIndex, cats, upgradeLevels, history, phase, time, stats, dishes} = state;
      const resume = phase === 'active' || phase === 'shop' ? {phase, time, stats: {...stats}, dishes,
        crew: state.crew.map(worker => ({...worker})), orders: state.orders.map(order => ({...order})),
        orderSerial: id, nextArrival} : state.resume;
      return {day, cash, adopted: [...adopted], served, catIndex,
        cats: cats.map(cat => ({...cat, careAt: {...cat.careAt}})), upgradeLevels: [...upgradeLevels], history: [...history],
        completed: phase === 'final', resume};
    }

    return {state, start, tick, task, nearby, stopSteering, canAdopt, canCare, snapshot};
  }

  globalThis.oscarCafe = {createCafe, readCheckpoint, menu, shifts, upgrades, goal, stations, prepStation, medals, whiskStrokes, measureTolerance};
})();
