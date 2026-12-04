'use strict';

(() => {
  const menu = [
    {name: 'Espresso', icon: '☕', value: 7, kind: 'pour', ingredients: []},
    {name: 'Strawberry Latte', icon: '🍓', value: 10, kind: 'recipe', ingredients: ['Espresso', 'Milk', 'Strawberry', 'Foam']},
    {name: 'Peach Paw Toast', icon: '🍑', value: 12, kind: 'memory', ingredients: ['Peach', 'Honey', 'Cream', 'Berries']},
  ];
  const roster = [
    ['Miso', 'ginger'], ['Plum', 'plum'], ['Sesame', 'cream'], ['Biscuit', 'ginger'],
    ['Poppy', 'plum'], ['Clover', 'cream'], ['Fig', 'ginger'], ['Chai', 'plum'], ['Taffy', 'cream'],
  ];
  const shifts = [
    ['Soft Opening', 62, 14, 12], ['The Breakfast Crowd', 70, 11, 24],
    ['Peach Toast Debut', 76, 10, 32], ['The Lunch Rush', 78, 9, 40],
    ['Adoption Weekend', 85, 8, 48],
  ];
  const upgrades = [
    ['Patient Patrons', 22, 'Orders get 12 more seconds.'],
    ['Cozy Cat Beds', 25, 'Cats stay full and happy longer.'],
    ['Tip Jar', 30, 'Every order earns $3 more.'],
  ];
  const stations = {
    tickets: {name: 'Tickets', x: 15, y: 42},
    espresso: {name: 'Espresso bar', x: 39, y: 42},
    kitchen: {name: 'Kitchen', x: 64, y: 42},
    service: {name: 'Serve counter', x: 86, y: 42},
    fosters: {name: 'Foster room', x: 35, y: 76},
  };
  const prepStation = kind => kind === 'memory' ? 'kitchen' : 'espresso';
  const totalShifts = shifts.length;
  const goal = 4;

  function createCafe(saved = {}, random = Math.random) {
    const state = {
      day: 0, cash: 0, adopted: [], served: 0, catIndex: 0, cats: [], upgrades: [], ...saved,
      phase: 'lobby', time: 0, orders: [], hands: [null, null], stats: null,
      crew: [0, 1].map(() => ({x: stations.tickets.x, y: stations.tickets.y, station: 'tickets', destination: 'tickets'})),
      note: 'Pair two phones or try shared-screen practice.',
    };
    let id = 0;
    let nextArrival = 0;

    function addCat() {
      if (state.catIndex >= roster.length) return;
      const [name, coat] = roster[state.catIndex];
      state.cats.push({id: state.catIndex++, name, coat, food: 62, joy: 42, trust: 0, careAt: {}});
    }
    if (!state.cats.length) {
      addCat();
      addCat();
    }

    function arrive() {
      if (state.orders.length >= 5) return;
      const recipe = state.stats.arrivals++ === 0 ? Math.min(state.day, 2)
        : Math.floor(random() * Math.min(state.day + 1, menu.length));
      const patience = 34 - state.day + (state.upgrades.includes(0) ? 12 : 0);
      state.orders.push({id: ++id, recipe, patience, expires: state.time + patience, status: 'new'});
    }

    function start() {
      if (!['lobby', 'shop'].includes(state.phase)) return;
      state.phase = 'active';
      state.time = 0;
      for (const cat of state.cats) cat.careAt = {};
      state.orders = [];
      state.hands = [null, null];
      state.stats = {arrivals: 0, served: 0, adoptions: 0, earned: 0, missed: 0};
      nextArrival = 6;
      state.note = 'Pick up tickets, walk to a prep station, then carry orders to the serve counter.';
      arrive();
    }

    function close() {
      state.hands = [null, null];
      state.stats.missed += state.orders.length;
      state.orders = [];
      const bonus = state.stats.earned >= shifts[state.day][3] ? 8 : 0;
      state.cash += bonus;
      state.stats.bonus = bonus;
      state.note = bonus ? 'You hit the shift earnings goal and earned an $8 bonus!' : 'The café is closed for the day.';
      state.phase = state.day === totalShifts - 1 ? 'final' : 'shop';
    }

    function move(seconds) {
      for (const worker of state.crew) {
        if (worker.station === worker.destination) continue;
        const destination = stations[worker.destination];
        const dx = destination.x - worker.x;
        const dy = destination.y - worker.y;
        const distance = Math.hypot(dx, dy * .56);
        const step = Math.min(1, (seconds * 29) / (distance || 1));
        worker.x += dx * step;
        worker.y += dy * step;
        if (Math.abs(dx) > .2) worker.facing = Math.sign(dx);
        if (step === 1) worker.station = worker.destination;
      }
    }

    function tick(seconds) {
      if (state.phase !== 'active') return;
      state.time += seconds;
      move(seconds);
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
      if (state.phase !== 'active' || ![0, 1].includes(player)) return false;
      const worker = state.crew[player];
      if (action === 'travel' && typeof target === 'string' && Object.hasOwn(stations, target)) {
        if (target === worker.destination) return false;
        worker.destination = target;
        worker.station = null;
        return true;
      }
      const order = state.orders.find(item => item.id === target);
      const held = state.hands[player];
      if (action === 'claim' && worker.station === 'tickets' && order?.status === 'new' && !held) {
        order.player = player;
        order.status = 'prep';
        const recipe = menu[order.recipe];
        order.pattern = recipe.kind === 'memory'
          ? Array.from({length: state.day >= 4 ? 4 : 3}, () => Math.floor(random() * 4))
          : Array.from({length: recipe.ingredients.length}, (_, step) => step);
        order.step = 0;
        order.errors = 0;
        order.attempt = 0;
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
        const atPrep = worker.station === prepStation(recipe.kind);
        if (action === 'pour' && atPrep && recipe.kind === 'pour' && order.status === 'prep' &&
            value?.attempt === order.attempt && Number.isFinite(value.elapsed) && value.elapsed >= 0 && value.elapsed <= 1800) {
          order.attempt++;
          if (value.elapsed >= 720 && value.elapsed <= 1170) order.status = 'ready';
          else order.errors++;
          return true;
        }
        if (action === 'ingredient' && atPrep && recipe.kind !== 'pour' && order.status === 'prep' &&
            value?.attempt === order.attempt && Number.isInteger(value.choice) && value.choice >= 0 && value.choice < 4) {
          order.attempt++;
          if (order.pattern[order.step] === value.choice) {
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
          state.served++;
          state.note = recipe.name + ' served · $' + (recipe.value + tip);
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
      const {cash, adopted, served, catIndex, cats, upgrades} = state;
      return {day: state.phase === 'shop' ? state.day + 1 : state.day, cash, adopted, served, catIndex,
        cats: cats.map(cat => ({...cat, careAt: {}})), upgrades, completed: state.phase === 'final'};
    }

    return {state, start, tick, task, canAdopt, canCare, snapshot};
  }

  globalThis.oscarCafe = {createCafe, menu, shifts, upgrades, goal, stations, prepStation};
})();
