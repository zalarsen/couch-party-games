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
    {name: 'Jasmine Cloud Tea', icon: '🫖', value: 39, extraTime: 23, stages: [
      {kind: 'brew', label: 'Steep three jasmine infusions', station: 'espresso'},
      {kind: 'decorate', label: 'Draw a blossom in the foam', station: 'kitchen'},
    ]},
    {name: 'Mooncake Gift Box', icon: '🥮', value: 51, extraTime: 36, bakeSeconds: 9, stages: [
      {kind: 'bake', label: 'Bake the mooncakes', station: 'kitchen'},
      {kind: 'pack', label: 'Pack the gift box in order', station: 'espresso', ingredients: ['Lotus', 'Sesame', 'Red bean', 'Custard']},
      {kind: 'decorate', label: 'Stamp the box lid', station: 'kitchen'},
    ]},
    {name: 'Garden Sundae', icon: '🍨', value: 55, extraTime: 32, stages: [
      {kind: 'measure', label: 'Measure the sundae sauces', station: 'espresso', ingredients: ['Berry sauce', 'Honey', 'Cream']},
      {kind: 'decorate', label: 'Place the petal toppings', station: 'kitchen'},
      {kind: 'pack', label: 'Build the take-home tray', station: 'espresso', ingredients: ['Wafer', 'Spoon', 'Napkin', 'Ribbon']},
    ]},
  ];
  const roster = [
    ['Miso', 'ginger'], ['Plum', 'plum'], ['Sesame', 'cream'], ['Biscuit', 'ginger'],
    ['Poppy', 'plum'], ['Clover', 'cream'], ['Fig', 'ginger'], ['Chai', 'plum'], ['Taffy', 'cream'], ['Mochi', 'cream'], ['Clementine', 'ginger'],
    ['Pickle', 'plum'], ['Sunny', 'ginger'], ['Waffle', 'cream'], ['Nori', 'plum'],
    ['Chestnut', 'ginger'], ['Pudding', 'cream'], ['Juniper', 'plum'], ['Mango', 'ginger'],
    ['Sorbet', 'cream'], ['Velvet', 'plum'], ['Paprika', 'ginger'], ['Crumpet', 'cream'],
    ['Pebble', 'plum'], ['Peaches', 'ginger'], ['Vanilla', 'cream'], ['Dusk', 'plum'],
    ['Gingerbread', 'ginger'], ['Marzipan', 'cream'], ['Indigo', 'plum'], ['Saffron', 'ginger'],
    ['Snowdrop', 'cream'], ['Fern', 'plum'], ['Caramel', 'ginger'], ['Brioche', 'cream'],
    ['Bean', 'plum'], ['Tangerine', 'ginger'], ['Pancake', 'cream'], ['Soot', 'plum'],
    ['Pumpkin', 'ginger'], ['Buttercup', 'cream'], ['Earl Grey', 'plum'], ['Marmalade', 'ginger'],
    ['Sprout', 'cream'], ['Kettle', 'plum'], ['Maple', 'ginger'], ['Custard', 'cream'],
    ['Pip', 'plum'], ['Toffee', 'ginger'], ['Cotton', 'cream'], ['Grape', 'plum'],
    ['Cheddar', 'ginger'], ['Dumpling', 'cream'], ['Bramble', 'plum'], ['Copper', 'ginger'],
    ['Pearl', 'cream'], ['Lavender', 'plum'], ['Apricot', 'ginger'], ['Meringue', 'cream'],
    ['Moth', 'plum'], ['Ember', 'ginger'], ['Pear', 'cream'], ['Cocoa', 'plum'],
  ];
  const chapters = [
    ['First Pours', 'Build a routine, keep your first regulars happy, and find homes for the first fosters.'],
    ['Neighborhood Favorite', 'Handle lunch crowds and learn to keep the kitchen and foster room moving together.'],
    ['The Bakery Window', 'Move longer orders between stations while other tickets keep arriving.'],
    ['Foster Network', 'Host visitors, broaden the foster program, and balance animal care with service.'],
    ['Festival Season', 'Split large orders, clear tables quickly, and prepare take-home specials.'],
    ['The Grand Café', 'Bring every station together for the café’s busiest community events.'],
    ['After Hours', 'Play rotating events and try to beat your team’s best result for each one.'],
  ];
  const eventTypes = {
    classic: {label: 'Open service', briefing: 'Divide the work between service and foster care.'},
    rain: {label: 'Rainy day', patience: 9, briefing: 'Guests can wait longer. Use the breathing room to perfect orders.'},
    rush: {label: 'Crowd rush', patience: -4, briefing: 'Orders come quickly. Keep someone near Tickets and watch the table count.'},
    care: {label: 'Adoption event', adoptionFee: 24, briefing: 'Each adoption raises $24 today. Keep fosters fed and happy.'},
    bakery: {label: 'Kitchen feature', patience: 4, briefing: 'Longer prep tickets are featured. Pass dishes between stations and share the oven.'},
    festival: {label: 'Street festival', patience: -2, adoptionFee: 21, tableBase: 4, briefing: 'Extra tables bring a larger crowd. Keep the dining room clear.'},
  };
  // Title, duration, arrival interval, revenue star, service star, event, third star, opening feature.
  const authored = [
    ['Soft Opening', 62, 14, 12, 2, 'classic', {flawless: 1}, 0],
    ['The Breakfast Crowd', 85, 11, 24, 3, 'rain', {flawless: 2}, 1],
    ['Peach Toast Debut', 100, 10, 32, 3, 'classic', {homes: 1}, 2],
    ['Market Morning', 125, 10, 50, 4, 'rush', {cleaned: 2}, 2],
    ['Adoption Weekend', 145, 10, 66, 4, 'care', {homes: 2}, 4],
    ['Sunday Slowdown', 160, 12, 72, 5, 'rain', {flawless: 3}, 3],
    ['Neighbor’s Lunch', 170, 9, 88, 6, 'rush', {cleaned: 4}, 1],
    ['The Matcha Club', 180, 10, 95, 6, 'bakery', {specials: 2}, 3],
    ['Croissant Morning', 185, 11, 105, 6, 'bakery', {specials: 2}, 5],
    ['Open Kitchen', 195, 10, 112, 7, 'classic', {cleaned: 5}, 5],
    ['Rain and Jasmine', 205, 12, 120, 7, 'rain', {flawless: 4}, 7],
    ['Bakeshop Weekend', 215, 10, 130, 8, 'bakery', {specials: 3}, 7],
    ['Shelter Open House', 220, 11, 140, 7, 'care', {homes: 3}, 4],
    ['The Shelter Drive', 230, 10, 150, 8, 'care', {homes: 3}, 7],
    ['Quiet Paws Evening', 235, 12, 155, 8, 'rain', {flawless: 5}, 6],
    ['Foster Fair', 240, 10, 160, 8, 'festival', {homes: 3}, 6],
    ['Lantern Preview', 245, 11, 173, 8, 'bakery', {specials: 3}, 8],
    ['Lantern Market', 255, 9, 183, 9, 'festival', {cleaned: 6}, 8],
    ['Summer Street Fair', 260, 9, 192, 9, 'festival', {specials: 4}, 9],
    ['The Evening Procession', 270, 9, 200, 9, 'rush', {cleaned: 8}, 8],
    ['The Sundae Social', 280, 11, 207, 10, 'bakery', {specials: 4}, 9],
    ['Rescue Reunion', 290, 10, 216, 10, 'care', {homes: 3}, 9],
    ['Neighborhood Jubilee', 300, 9, 225, 10, 'festival', {flawless: 7}, 8],
    ['Oscar’s Grand Opening', 330, 9, 245, 11, 'festival', {specials: 5}, 9],
  ];

  const afterHours = [
    ['Rain on the Windows', 220, 12, 165, 8, 'rain', {flawless: 5}, 7],
    ['Weekend Adoption Drive', 245, 11, 185, 8, 'care', {homes: 3}, 3],
    ['Lantern Service', 260, 9, 205, 10, 'festival', {specials: 4}, 8],
    ['Midnight Bake', 240, 11, 195, 9, 'bakery', {specials: 4}, 8],
    ['The After-Work Crowd', 230, 8, 200, 10, 'rush', {cleaned: 7}, 6],
    ['The Sunday Social', 250, 10, 205, 9, 'classic', {specials: 4}, 9],
  ];

  const totalShifts = authored.length;
  function shiftEntry([title, length, cadence, revenue, orders, theme, third, featured], day) {
    const event = eventTypes[theme];
    return [title, length, cadence, revenue, {
      chapter: Math.min(6, Math.floor(day / 4)), theme: event.label, briefing: event.briefing,
      featured, adoptionFee: event.adoptionFee ?? 18, patience: event.patience ?? 0,
      renewal: day >= totalShifts, tableBase: event.tableBase ?? 3, orders, third,
    }];
  }
  const shifts = authored.map(shiftEntry);
  const baseCampaignSeconds = shifts.reduce((seconds, shift) => seconds + shift[1], 0);
  function shiftFor(day) {
    return shifts[day] ?? shiftEntry(afterHours[(day - totalShifts) % afterHours.length], day);
  }
  function chapterFor(day) {
    const index = Math.min(6, Math.floor(day / 4));
    const [name, tagline] = chapters[index];
    return {index, name, tagline, start: index * 4, end: index === 6 ? null : (index + 1) * 4};
  }
  function fosterProfile(index) {
    const [name, coat] = roster[index % roster.length];
    const group = Math.floor(index / roster.length);
    return [group ? name + ' ' + (group + 1) : name, coat];
  }
  function coatFor(name) {
    return roster.find(item => item[0] === name?.replace(/ \d+$/, ''))?.[1] ?? 'cream';
  }
  const upgrades = [
    {name: 'Patient Patrons', tiers: [[22, '+12 seconds of patience'], [36, '+18 seconds of patience'], [52, '+24 seconds of patience']]},
    {name: 'Cozy Cat Beds', tiers: [[25, 'Needs drain 43% slower'], [40, 'Needs drain 56% slower'], [55, 'Needs drain 68% slower']]},
    {name: 'Tip Jar', tiers: [[24, '+$3 per order'], [39, '+$5 per order'], [58, '+$8 per order']]},
    {name: 'Express Aprons', tiers: [[26, 'Walk 35% faster'], [40, 'Walk 45% faster'], [58, 'Walk 55% faster']]},
    {name: 'Recipe Book', tiers: [[20, 'Unlock Honey Matcha'], [32, 'Unlock Honey Croissant'], [48, 'Unlock Berry Fizz'],
      [75, 'Unlock Jasmine Cloud Tea'], [105, 'Unlock Mooncake Gift Box'], [150, 'Unlock Garden Sundae']]},
    {name: 'Kitchen Equipment', tiers: [[28, 'Oven runs 25% faster'], [43, 'Oven runs 40% faster'], [62, 'Oven runs 50% faster']]},
    {name: 'Dining Expansion', tiers: [[88, 'Add 1 table'], [190, 'Add 2 tables']]},
    {name: 'Foster Annex', tiers: [[96, 'Care for 3 fosters at a time'], [210, 'Care for 4 fosters at a time']]},
    {name: 'Specials Board', tiers: [[82, '+$4 per specialty'], [125, '+$7 per specialty'], [190, '+$11 per specialty']]},
    {name: 'Rescue Partners', tiers: [[76, '+$4 per adoption'], [140, '+$9 per adoption'], [205, '+$14 per adoption']]},
  ];
  const rank = (owned, id) => Math.min(upgrades[id].tiers.length, owned.filter(item => item === id).length);
  const recipeIds = (day, owned) => [...Array.from({length: Math.min(3, day + 1)}, (_, i) => i),
    ...(day >= 4 ? [4] : []), ...[3, 5, 6, 7, 8, 9].slice(0, rank(owned, 4))];
  const unlockDays = [[0, 0, 5], [0, 2, 6], [0, 2, 7], [0, 0, 6], [0, 1, 2, 6, 11, 16],
    [1, 7, 11], [4, 13], [7, 15], [8, 13, 19], [6, 12, 18]];
  const tableLimit = (day, owned) => Math.min(5, shiftFor(day)[4].tableBase + rank(owned, 6));
  const adoptionReward = (day, owned) => shiftFor(day)[4].adoptionFee + [0, 4, 9, 14][rank(owned, 9)];
  function shopItems(day, owned) {
    return upgrades.map(({name, tiers}, id) => {
      const level = rank(owned, id);
      const tier = tiers[level];
      const minDay = unlockDays[id][level] ?? 0;
      const prerequisite = id === 5 && rank(owned, 4) < 2;
      const requirement = prerequisite ? 'Requires Recipe Book tier 2.' : minDay > day ? 'Available after shift ' + (minDay + 1) + '.' : '';
      return {id, name, level, max: tiers.length, cost: tier?.[0], description: tier?.[1] ?? tiers.at(-1)[1],
        installed: level ? tiers[level - 1][1] : '',
        category: ['Service', 'Fosters', 'Service', 'Service', 'Menu', 'Kitchen', 'Service', 'Fosters', 'Menu', 'Fosters'][id],
        locked: !!tier && !!requirement, requirement};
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
  const goal = 30;
  const emptyStats = () => ({arrivals: 0, served: 0, adoptions: 0, earned: 0, missed: 0, flawless: 0, cleaned: 0, specials: 0, handoffs: 0});
  const defaultCrew = () => [0, 1].map(() => ({
    x: stations.tickets.x, y: stations.tickets.y, station: 'tickets', destination: 'tickets',
  }));

  function medals(day, stats) {
    const [, , , revenue, {orders, third}] = shiftFor(day);
    const [type, count] = Object.entries(third)[0];
    const [verb, item, stat] = {
      homes: ['Find', 'forever home', 'adoptions'], flawless: ['Make', 'perfect order', 'flawless'],
      cleaned: ['Clear', 'table', 'cleaned'], specials: ['Serve', 'specialty', 'specials'],
    }[type];
    const noun = count === 1 ? item : type === 'specials' ? 'specialties' : item + 's';
    return [
      {label: 'Earn $' + revenue, done: stats.earned >= revenue},
      {label: 'Serve ' + orders + ' orders', done: stats.served >= orders},
      {label: verb + ' ' + count + ' ' + noun, done: stats[stat] >= count},
    ];
  }

  function readCheckpoint(raw) {
    if (!raw || !Number.isInteger(raw.day) || raw.day < 0 || raw.day > 10000 ||
        !Number.isFinite(raw.cash) || raw.cash < 0 || !Array.isArray(raw.cats) ||
        !Array.isArray(raw.adopted) || !raw.adopted.every(name => typeof name === 'string') ||
        !Number.isInteger(raw.catIndex) || raw.catIndex < 0 || raw.catIndex > 30 + raw.day * 3 ||
        !Number.isInteger(raw.served) || raw.served < 0 ||
        !raw.cats.every(cat => cat && Number.isInteger(cat.id) && cat.id >= 0 && cat.id < raw.catIndex &&
          Number.isFinite(cat.food) && Number.isFinite(cat.joy) && Number.isInteger(cat.trust))) return {};
    const {cash, adopted, served, catIndex} = raw;
    const legacyCompleted = raw.version !== 2 && raw.completed === true && raw.day === 4;
    const day = legacyCompleted ? 5 : raw.day;
    const completed = !legacyCompleted && raw.completed === true && day === totalShifts - 1;
    const endlessRecords = Object.fromEntries(afterHours.flatMap(([title]) => {
      const record = raw.endlessRecords?.[title];
      return record && Number.isInteger(record.day) && record.day >= totalShifts && record.day <= day &&
        Number.isInteger(record.stars) && record.stars >= 0 && record.stars <= 3 &&
        Number.isFinite(record.earned) && Number.isFinite(record.served)
        ? [[title, {day: record.day, stars: record.stars, earned: record.earned, served: record.served}]] : [];
    }));
    const owned = Array.isArray(raw.upgradeLevels) ? raw.upgradeLevels.slice(0, 4).flatMap((level, id) =>
      Array(Number.isInteger(level) ? Math.max(0, Math.min(3, level)) : 0).fill(id))
      : Array.isArray(raw.upgrades) ? raw.upgrades.filter(id => Number.isInteger(id) && upgrades[id]) : [];
    const validHistory = Array.isArray(raw.history) ? raw.history.filter(entry => entry && Number.isInteger(entry.day) &&
      entry.day >= 0 && entry.day <= day && (entry.day < totalShifts || entry.day > day - 13) &&
      Number.isInteger(entry.stars) && entry.stars >= 0 && entry.stars <= 3) : [];
    const history = [...new Map(validHistory.map(({day, stars}) => [day, {day, stars}])).values()];
    const cats = raw.cats.slice(0, 4).map(cat => ({id: cat.id, name: fosterProfile(cat.id)[0], coat: fosterProfile(cat.id)[1],
      food: Math.max(0, Math.min(100, cat.food)), joy: Math.max(0, Math.min(100, cat.joy)),
      trust: Math.max(0, Math.min(3, cat.trust)), careAt: Object.fromEntries(['feed', 'play']
        .filter(action => Number.isFinite(cat.careAt?.[action])).map(action => [action, cat.careAt[action]]))}));
    const resume = legacyCompleted ? null : raw.resume;
    const validShift = resume && (resume.phase === 'active' || resume.phase === 'shop') &&
      Number.isFinite(resume.time) && resume.time >= 0 && resume.time <= shiftFor(day)[1] &&
      ['arrivals','served','adoptions','earned','missed','flawless','cleaned'].every(
        key => Number.isFinite(resume.stats?.[key]) && resume.stats[key] >= 0) &&
      Number.isInteger(resume.dishes) && resume.dishes >= 0 && resume.dishes <= tableLimit(day, owned);
    if (!validShift) return {day, cash, adopted, served, catIndex, cats, upgrades: owned, history, completed, endlessRecords};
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
      if (!['new', 'prep', 'ready', 'oven'].includes(order.status) ||
          (order.stage !== undefined && (!Number.isInteger(order.stage) || order.stage < 0 ||
            order.stage >= (menu[order.recipe].stages?.length ?? 1)))) return false;
      const work = workFor(order);
      const legacyWhisk = order.recipe === 3 && order.stage === undefined && order.pattern?.length === 0;
      if (order.status === 'oven' && (!Number.isFinite(order.bakeAt) || work.kind !== 'bake')) return false;
      const initialized = order.status !== 'new' || order.pattern !== undefined;
      if (initialized) {
        const limit = {measure: 100, brew: 1800, decorate: 8}[work.kind] ??
          (work.ingredients ? work.ingredients.length - 1 : 3);
        if (!Array.isArray(order.pattern) || order.pattern.length > 8 ||
            !order.pattern.every(choice => Number.isInteger(choice) && choice >= 0 && choice <= limit) ||
            !Number.isInteger(order.step) || order.step < 0 || order.step > (legacyWhisk ? 8 : order.pattern.length) ||
            !Number.isInteger(order.errors) || order.errors < 0 ||
            !Number.isInteger(order.attempt) || order.attempt < 0) return false;
        if (['new', 'prep'].includes(order.status) && !['bake', 'pour'].includes(work.kind) &&
            !legacyWhisk && order.step >= order.pattern.length) return false;
      }
      if (order.status === 'prep' || order.status === 'ready') {
        if (![0, 1].includes(order.player) || players.has(order.player)) return false;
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
    return {day, cash, adopted, served, catIndex, cats, upgrades: owned, history, completed, endlessRecords,
      resume: {phase: resume.phase, time: resume.time, stats: {...emptyStats(), ...resume.stats}, dishes: resume.dishes,
        orders, crew, orderSerial, nextArrival}};
  }

  function createCafe(saved = {}, random = Math.random, training = false) {
    const state = {
      day: 0, cash: 0, adopted: [], served: 0, catIndex: 0, cats: [], upgrades: [], history: [], endlessRecords: {}, ...saved,
      training, dishes: 0,
      phase: 'lobby', time: 0, orders: [], hands: [null, null], stats: null,
      crew: defaultCrew(),
      note: 'Pair two phones or try shared-screen practice.',
    };
    let id = 0;
    let nextArrival = 0;

    function addCat() {
      const intake = 3 + state.day * 2 + Math.max(0, state.day - 4);
      if (state.catIndex >= intake) return;
      const [name, coat] = fosterProfile(state.catIndex);
      state.cats.push({id: state.catIndex++, name, coat, food: 62, joy: 42, trust: training ? 1 : 0, careAt: {}});
    }
    function fillFosters() {
      const vacancies = 2 + rank(state.upgrades, 7) - state.cats.length;
      for (let slot = 0; slot < vacancies; slot++) addCat();
    }
    if (!state.resume && !state.completed) fillFosters();

    function arrive() {
      const event = shiftFor(state.day)[4];
      const capacity = state.day >= 2 ? tableLimit(state.day, state.upgrades) - state.dishes : 5;
      if (state.orders.length >= capacity) return;
      const available = recipeIds(state.day, state.upgrades);
      const openings = state.stats.arrivals++;
      const features = available.filter(recipe => recipe >= 3);
      const featured = available.includes(event.featured) ? event.featured : features.at(-1) ?? available.at(-1);
      let recipe = available[Math.floor(random() * available.length)];
      if (openings === 0) recipe = featured;
      if (openings === 1 && [3, 5, 6, 7, 8, 9].includes(available.at(-1))) recipe = available.at(-1);
      if (openings >= 2 && event.third.specials && features.length && openings % 2 === 0) {
        recipe = features.includes(featured) ? featured : features[Math.floor(random() * features.length)];
      }
      const patience = (training ? Infinity : Math.max(25, 34 - state.day) + event.patience) +
        [0, 12, 18, 24][rank(state.upgrades, 0)] + (menu[recipe].extraTime ?? (menu[recipe].stages ? 13 : 0));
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
      state.note = training ? 'Pick up your first espresso ticket.' : shiftFor(state.day)[4].briefing;
      arrive();
    }

    function close() {
      state.hands = [null, null];
      state.stats.missed += state.orders.length;
      state.orders = [];
      const stars = medals(state.day, state.stats).filter(item => item.done).length;
      state.history = [...state.history.filter(item => item.day !== state.day &&
        (item.day < totalShifts || item.day > state.day - 12)), {day: state.day, stars}];
      const [title, , , target] = shiftFor(state.day);
      const chapter = chapterFor(state.day);
      const earningsBonus = state.stats.earned >= target ? 8 + chapter.index * 4 : 0;
      const chapterStars = state.history.filter(item => item.day >= chapter.start && item.day < chapter.end)
        .reduce((sum, item) => sum + item.stars, 0);
      const milestone = state.day === chapter.end - 1 && chapterStars >= 6 ? 45 + chapter.index * 25 : 0;
      state.stats.milestone = milestone;
      state.stats.bonus = earningsBonus + milestone;
      state.cash += state.stats.bonus;
      state.note = milestone ? 'Chapter complete. You earned a $' + milestone + ' community grant!'
        : earningsBonus ? 'You hit the shift earnings goal and earned a $' + earningsBonus + ' bonus!'
          : 'The café is closed for the day.';
      if (state.day >= totalShifts) {
        const best = state.endlessRecords[title];
        if (!best || stars > best.stars || (stars === best.stars && state.stats.earned > best.earned)) {
          state.endlessRecords[title] = {day: state.day, stars, earned: state.stats.earned, served: state.stats.served};
          state.note = 'New After Hours record for ' + title + '!';
          state.stats.record = true;
        }
      }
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
        pack: () => {
          const slots = [0, 1, 2, 3];
          for (let last = slots.length - 1; last > 0; last--) {
            const chosen = Math.floor(random() * (last + 1));
            [slots[last], slots[chosen]] = [slots[chosen], slots[last]];
          }
          return slots;
        },
        brew: () => [450, 850, 1200].map(ms => ms + Math.floor(random() * 5) * 20),
        decorate: () => [[1, 3, 5, 7], [0, 2, 4, 7], [1, 3, 7, 8], [0, 4, 5, 6]][order.id % 4],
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
      state.time = training ? state.time + seconds : Math.min(shiftFor(state.day)[1], state.time + seconds);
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
      const [, length, cadence] = shiftFor(state.day);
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
      if (state.phase === 'final' && action === 'endless' && state.day === totalShifts - 1) {
        state.day = totalShifts;
        state.completed = false;
        state.phase = 'shop';
        start();
        return true;
      }
      if (state.phase === 'shop' && target === state.day) {
        const shopId = value?.id ?? value;
        const upgrade = Number.isInteger(shopId) ? shopItems(state.day, state.upgrades)[shopId] : undefined;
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
          state.note = 'The bake went too long. Load a fresh tray.';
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
          state.stats.handoffs++;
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
            order.bakeAt = state.time + (recipe.bakeSeconds ?? 7) * [1, .75, .6, .5][rank(state.upgrades, 5)];
            order.attempt++;
            delete order.player;
            state.hands[player] = null;
            state.note = recipe.name + ' in the oven. Either barista can collect it.';
            return true;
          }
          if (value?.attempt === order.attempt) {
            const timing = action === work.kind && ['pour', 'fizz', 'brew'].includes(action);
            if (timing && Number.isFinite(value.elapsed) && value.elapsed >= 0 && value.elapsed <= 1800) {
              const center = action === 'brew' ? order.pattern[order.step] : action === 'fizz' ? [530, 930, 1240][order.step] : 945;
              const tolerance = training ? 495 : ({brew: 160, fizz: 190}[action] ?? 225);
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
            if (action === 'decorate' && work.kind === 'decorate' && Array.isArray(value.cells) &&
                value.cells.length <= 9 && value.cells.every(cell => Number.isInteger(cell) && cell >= 0 && cell <= 8)) {
              order.attempt++;
              order.lastMiss = value.cells.length !== order.pattern.length ||
                !value.cells.every((cell, index) => cell === order.pattern[index]);
              if (order.lastMiss) order.errors++;
              else advance(order);
              return true;
            }
            const selectsIngredient = action === 'ingredient' && ['recipe', 'memory', 'whisk'].includes(work.kind);
            if ((selectsIngredient || (action === 'pack' && work.kind === 'pack')) &&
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
          const specialty = order.recipe >= 3;
          const featureTip = specialty ? [0, 4, 7, 11][rank(state.upgrades, 8)] : 0;
          const payout = recipe.value + tip + featureTip;
          earn(payout);
          if (specialty) state.stats.specials++;
          state.orders = state.orders.filter(item => item !== order);
          state.hands[player] = null;
          state.stats.served++;
          if (order.errors === 0) state.stats.flawless++;
          if (state.day >= 2) state.dishes++;
          state.served++;
          state.note = recipe.name + ' served · $' + payout;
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
        const reward = adoptionReward(state.day, state.upgrades);
        earn(reward);
        state.note = cat.name + ' went home! The adoption raised $' + reward + ' for the café.';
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
      const {day, cash, adopted, served, catIndex, cats, upgrades, history, phase, time, stats, dishes, endlessRecords} = state;
      const resume = phase === 'active' || phase === 'shop' ? {phase, time, stats: {...stats}, dishes,
        crew: state.crew.map(worker => ({...worker})), orders: state.orders.map(order => ({...order})),
        orderSerial: id, nextArrival} : state.resume;
      return {version: 2, day, cash, adopted: [...adopted], served, catIndex,
        cats: cats.map(cat => ({...cat, careAt: {...cat.careAt}})), upgrades: [...upgrades], history: [...history],
        completed: phase === 'final' || (state.completed && phase === 'lobby'), resume, endlessRecords: {...endlessRecords}};
    }

    return {state, start, tick, task, canAdopt, canCare, snapshot};
  }

  globalThis.oscarCafe = {createCafe, readCheckpoint, menu, shifts, shiftFor, chapterFor, baseCampaignSeconds, chapters,
    shopItems, recipeIds, goal, stations, prepStation, workFor, medals, tableLimit, coatFor, adoptionReward};
})();
