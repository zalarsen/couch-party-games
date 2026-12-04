'use strict';

(() => {
  const menu = [
    {name: 'Espresso', icon: '☕', value: 7, kind: 'pour', ingredients: []},
    {name: 'Strawberry Latte', icon: '🍓', value: 10, kind: 'recipe', ingredients: ['Espresso', 'Milk', 'Strawberry', 'Foam']},
    {name: 'Peach Paw Toast', icon: '🍑', value: 12, kind: 'memory', ingredients: ['Peach', 'Honey', 'Cream', 'Berries']},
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
    ['Patient Patrons', 22, 'Orders get 12 more seconds.'],
    ['Cozy Cat Beds', 25, 'Cats stay full and happy longer.'],
    ['Tip Jar', 30, 'Every order earns $3 more.'],
    ['Express Aprons', 36, 'Both baristas walk 35% faster.'],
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

  function readCheckpoint(raw) {
    if (!raw || !Number.isInteger(raw.day) || raw.day < 0 || raw.day >= shifts.length ||
        !Number.isFinite(raw.cash) || raw.cash < 0 || !Array.isArray(raw.cats) ||
        !Array.isArray(raw.adopted) || !raw.adopted.every(name => typeof name === 'string') ||
        !Array.isArray(raw.upgrades) || !raw.upgrades.every(id => Number.isInteger(id) && upgrades[id]) ||
        !Number.isInteger(raw.catIndex) || raw.catIndex < 0 || raw.catIndex > roster.length ||
        !Number.isInteger(raw.served) || raw.served < 0 ||
        !raw.cats.every(cat => cat && Number.isInteger(cat.id) && roster[cat.id] &&
          Number.isFinite(cat.food) && Number.isFinite(cat.joy) && Number.isInteger(cat.trust))) return {};
    const {day, cash, adopted, served, catIndex, upgrades: owned} = raw;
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
      validStation(worker.destination) && (worker.station === null || worker.station === worker.destination))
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
        if (!['prep', 'ready'].includes(order.status) || ![0, 1].includes(order.player) || players.has(order.player) ||
            !Array.isArray(order.pattern) || order.pattern.length > 4 ||
            !order.pattern.every(choice => Number.isInteger(choice) && choice >= 0 && choice < 4) ||
            !Number.isInteger(order.step) || order.step < 0 || order.step > order.pattern.length ||
            !Number.isInteger(order.errors) || order.errors < 0 ||
            !Number.isInteger(order.attempt) || order.attempt < 0) return false;
        players.add(order.player);
      }
      orderIds.add(order.id);
      return true;
    }).map(({id, recipe, expires, patience, status, player, pattern, step, errors, attempt, lastMiss}) =>
      ({id, recipe, expires, patience, status, player: status === 'new' ? undefined : player,
        pattern, step, errors, attempt: Number.isInteger(attempt) ? attempt : undefined, lastMiss: lastMiss === true})) : [];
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
      const recipe = state.stats.arrivals++ === 0 ? Math.min(state.day, 2)
        : Math.floor(random() * Math.min(state.day + 1, menu.length));
      const patience = (training ? Infinity : 34 - state.day) + (state.upgrades.includes(0) ? 12 : 0);
      state.orders.push({id: ++id, recipe, patience, expires: state.time + patience, status: 'new'});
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

    function move(seconds) {
      const speed = state.upgrades.includes(3) ? 39.15 : 29;
      for (const worker of state.crew) {
        if (worker.station === worker.destination) continue;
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
      move(seconds);
      if (training) return;
      const decay = state.upgrades.includes(1) ? 0.57 : 1;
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
        const upgrade = upgrades[value];
        if (action === 'buy' && Number.isInteger(value) && upgrade &&
            !state.upgrades.includes(value) && state.cash >= upgrade[1]) {
          state.cash -= upgrade[1];
          state.upgrades.push(value);
          state.note = upgrade[0] + ' installed.';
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
        if (target === worker.destination || (target === 'dining' && state.day < 2)) return false;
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
        order.pattern = recipe.kind === 'memory'
          ? Array.from({length: state.day >= 4 ? 4 : 3}, () => Math.floor(random() * 4))
          : Array.from({length: recipe.ingredients.length}, (_, step) => step);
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
        if (action === 'ingredient' && atPrep && recipe.kind !== 'pour' && order.status === 'prep' &&
            value?.attempt === order.attempt && Number.isInteger(value.choice) && value.choice >= 0 && value.choice < 4) {
          order.attempt++;
          order.lastMiss = order.pattern[order.step] !== value.choice;
          if (!order.lastMiss) {
            if (++order.step === order.pattern.length) order.status = 'ready';
          } else order.errors++;
          return true;
        }
        if (action === 'serve' && worker.station === 'service' && order.status === 'ready') {
          const tip = (order.errors === 0 ? 2 : 0) + (state.upgrades.includes(2) ? 3 : 0);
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

  globalThis.oscarCafe = {createCafe, readCheckpoint, menu, shifts, upgrades, goal, stations, prepStation, medals};
})();
