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
    {name: 'Mooncake Gift Box', icon: '🥮', value: 51, extraTime: 42, bakeSeconds: 9, stages: [
      {kind: 'bake', label: 'Bake the mooncakes', station: 'kitchen'},
      {kind: 'pack', label: 'Pack the gift box in order', station: 'espresso', ingredients: ['Lotus', 'Sesame', 'Red bean', 'Custard']},
      {kind: 'decorate', label: 'Stamp the box lid', station: 'kitchen'},
    ]},
    {name: 'Garden Sundae', icon: '🍨', value: 55, extraTime: 42, stages: [
      {kind: 'measure', label: 'Measure the sundae sauces', station: 'espresso', ingredients: ['Berry sauce', 'Honey', 'Cream']},
      {kind: 'decorate', label: 'Place the petal toppings', station: 'kitchen'},
      {kind: 'pack', label: 'Build the take-home tray', station: 'espresso', ingredients: ['Wafer', 'Spoon', 'Napkin', 'Ribbon']},
    ]},
    {name: 'Comet Cocoa', icon: '☄', value: 64, extraTime: 48, stages: [
      {kind: 'orbit', label: 'Catch the marshmallow comets', station: 'espresso'},
      {kind: 'signal', label: 'Call the constellation', station: 'kitchen', partner: 'espresso'},
    ]},
    {name: 'Ghost Toast', icon: '👻', value: 68, extraTime: 54, stages: [
      {kind: 'trail', label: 'Lead the jam ghost home', station: 'kitchen'},
      {kind: 'balance', label: 'Balance the floating plate', station: 'espresso'},
    ]},
    {name: 'Squirrel Picnic', icon: '🌰', value: 74, extraTime: 54, bakeSeconds: 11, stages: [
      {kind: 'bake', label: 'Bake the acorn biscuits', station: 'kitchen'},
      {kind: 'balance', label: 'Load the squirrel’s basket', station: 'espresso'},
      {kind: 'signal', label: 'Decode the picnic invitation', station: 'kitchen', partner: 'tickets'},
    ]},
    {name: 'Thunder Soda', icon: '⚡', value: 80, extraTime: 55, stages: [
      {kind: 'sync', label: 'Pump the thunder bellows', station: 'espresso', partner: 'kitchen'},
      {kind: 'orbit', label: 'Catch the lightning garnishes', station: 'kitchen'},
    ]},
    {name: 'Tidepool Parfait', icon: '🐚', value: 86, extraTime: 62, stages: [
      {kind: 'trail', label: 'Guide the crab through the tidepool', station: 'kitchen'},
      {kind: 'sync', label: 'Lift the tidepool tray together', station: 'espresso', partner: 'service'},
      {kind: 'decorate', label: 'Stencil the sea foam', station: 'kitchen'},
    ]},
    {name: 'Oscar’s Flying Soufflé', icon: '🎈', value: 99, extraTime: 78, bakeSeconds: 12, stages: [
      {kind: 'balance', label: 'Counterweight the balloon basket', station: 'espresso'},
      {kind: 'bake', label: 'Bake the flying soufflé', station: 'kitchen'},
      {kind: 'signal', label: 'Read the flight flags', station: 'espresso', partner: 'tickets'},
      {kind: 'sync', label: 'Land the soufflé together', station: 'kitchen', partner: 'service'},
    ]},
    // The Pastry Cart (upgrade 13) adds three everyday specials built on kneading and stacking.
    {name: 'Cloud Pancake Stack', icon: '🥞', value: 30, extraTime: 20, stages: [
      {kind: 'knead', label: 'Whip the pancake batter', station: 'kitchen'},
      {kind: 'stack', label: 'Stack the fluffy pancakes', station: 'espresso'},
    ]},
    {name: 'Cinnamon Purr Knots', icon: '🥨', value: 36, extraTime: 30, bakeSeconds: 8, stages: [
      {kind: 'knead', label: 'Knead and twist the knots', station: 'kitchen'},
      {kind: 'bake', label: 'Bake the cinnamon knots', station: 'kitchen'},
      {kind: 'recipe', label: 'Glaze and plate', station: 'espresso', ingredients: ['Cinnamon', 'Sugar', 'Icing', 'Plate']},
    ]},
    {name: 'Sunset Layer Latte', icon: '🌅', value: 24, extraTime: 14, stages: [
      {kind: 'stack', label: 'Layer the sunset syrups', station: 'espresso'},
      {kind: 'pour', label: 'Float the cold foam', station: 'espresso'},
    ]},
    // The Arcade Cart (party menu only) brings four new minigames.
    {name: 'Pantry Pie', icon: '🥧', value: 40, extraTime: 30, stages: [
      {kind: 'whack', label: 'Chase the mice out of the pantry', station: 'kitchen'},
      {kind: 'stack', label: 'Stack the pie layers', station: 'espresso'},
    ]},
    {name: 'Single-Origin Flight', icon: '🫘', value: 36, extraTime: 28, stages: [
      {kind: 'sort', label: 'Sort the beans into light and dark', station: 'espresso'},
      {kind: 'pour', label: 'Pour the tasting flight', station: 'espresso'},
    ]},
    {name: 'Rainbow Macaron Box', icon: '🌈', value: 46, extraTime: 38, stages: [
      {kind: 'slide', label: 'Slide the macarons into order', station: 'kitchen'},
      {kind: 'recipe', label: 'Glaze and box', station: 'espresso', ingredients: ['Berry', 'Lemon', 'Pistachio', 'Ribbon']},
    ]},
    {name: 'Tip Jar Tart', icon: '🍯', value: 42, extraTime: 34, stages: [
      {kind: 'knead', label: 'Roll the tart dough', station: 'kitchen'},
      {kind: 'change', label: 'Count out the change', station: 'espresso'},
    ]},
  ];
  const expansionRecipe = recipe => recipe >= 10 && recipe <= 15;
  // Foster personalities change how quickly needs drain and what an adoption takes.
  const fosterTraits = [
    {id: 'snacky', name: 'Snacky', icon: '🐟', blurb: 'Gets hungry fast.', food: 1.35, joy: 1},
    {id: 'playful', name: 'Playful', icon: '🧶', blurb: 'Bored quickly. Loves the feather toy.', food: 1, joy: 1.35},
    {id: 'shy', name: 'Shy', icon: '🌙', blurb: 'Needs full meters to go home. Adopters donate $10 extra.', food: 1, joy: 1, adoptAt: 62, fee: 10},
    {id: 'sleepy', name: 'Sleepy', icon: '💤', blurb: 'Naps a lot. Needs drain slowly.', food: .72, joy: .72},
    {id: 'cuddly', name: 'Cuddly', icon: '💗', blurb: 'Warms up fast. Trust grows on the first visit.', food: 1, joy: 1.1, bond: true},
  ];
  const fosterTrait = id => fosterTraits[(id * 3 + 1) % fosterTraits.length];
  // Pastry Cart minigames.
  const kneadWindow = 4000;
  const stackPeriod = 1500;
  const whackWindow = 9000;
  const coins = [1, 2, 5];
  // A solved sliding board is 1..8 then the gap (0); a short random walk away from it is always solvable.
  const slideNeighbors = cell => [cell % 3 ? cell - 1 : -1, cell % 3 < 2 ? cell + 1 : -1, cell > 2 ? cell - 3 : -1, cell < 6 ? cell + 3 : -1].filter(n => n >= 0);
  function slideBoard(random, walk = 14) {
    const board = [1, 2, 3, 4, 5, 6, 7, 8, 0];
    let gap = 8, last = -1;
    for (let i = 0; i < walk; i++) {
      const options = slideNeighbors(gap).filter(n => n !== last);
      const next = options[Math.floor(random() * options.length)];
      [board[gap], board[next]] = [board[next], board[gap]];
      last = gap;
      gap = next;
    }
    return board.every((v, i) => v === (i + 1) % 9) ? slideBoard(random, walk) : board;
  }
  // Replays a player's taps (the cell tapped each time) and reports whether the board ends solved.
  function slideSolved(board, moves) {
    const grid = [...board];
    for (const cell of moves) {
      const gap = grid.indexOf(0);
      if (!slideNeighbors(gap).includes(cell)) return false;
      [grid[gap], grid[cell]] = [grid[cell], grid[gap]];
    }
    return grid.every((v, i) => v === (i + 1) % 9);
  }
  const stackTolerance = [.2, .16, .13];
  const stackPosition = elapsed => {
    const phase = (elapsed % stackPeriod) / stackPeriod;
    return phase < .5 ? phase * 2 : 2 - phase * 2;
  };
  // Café decor: bought between shifts, shown on the floor, and each piece gives guests 1 more second of patience.
  // One new piece opens with each chapter.
  const decor = [
    {id: 0, name: 'Window Ferns', icon: '🪴', cost: 160, chapter: 0},
    {id: 1, name: 'Reading Armchair', icon: '🛋️', cost: 380, chapter: 1},
    {id: 2, name: 'Tropical Fish Tank', icon: '🐠', cost: 560, chapter: 2},
    {id: 3, name: 'Record Player', icon: '📻', cost: 700, chapter: 3},
    {id: 4, name: 'Paper Lanterns', icon: '🏮', cost: 820, chapter: 4},
    {id: 5, name: 'Brass Cat Statue', icon: '🐈', cost: 960, chapter: 5},
    {id: 6, name: 'Moon Telescope', icon: '🔭', cost: 1100, chapter: 6},
    {id: 7, name: 'Jam Jar Shelf', icon: '🫙', cost: 1200, chapter: 7},
    {id: 8, name: 'Acorn Wreath', icon: '🌰', cost: 1300, chapter: 8},
    {id: 9, name: 'Upright Piano', icon: '🎹', cost: 1450, chapter: 9},
    {id: 10, name: 'Seashell Mobile', icon: '🐚', cost: 1550, chapter: 10},
    {id: 11, name: 'Balloon Model', icon: '🎈', cost: 1700, chapter: 11},
  ];
  const decorOpen = (piece, day, free = false) => free || piece.chapter * 4 <= day + 1;
  // Achievements are checked by the simulation so they work the same on every screen.
  const achievements = [
    {id: 'first-order', name: 'Open for Business', blurb: 'Serve your first order.', test: s => s.served >= 1},
    {id: 'regulars', name: 'Neighborhood Regulars', blurb: 'Serve 100 orders.', test: s => s.served >= 100},
    {id: 'five-hundred', name: 'Bean Counter', blurb: 'Serve 500 orders.', test: s => s.served >= 500},
    {id: 'first-home', name: 'First Forever Home', blurb: 'Find a home for a foster.', test: s => s.adopted.length >= 1},
    {id: 'matchmaker', name: 'Matchmaker', blurb: 'Find homes for 10 fosters.', test: s => s.adopted.length >= 10},
    {id: 'thirty-homes', name: 'Every Cat Counts', blurb: 'Find 30 forever homes.', test: s => s.adopted.length >= 30},
    {id: 'three-stars', name: 'Gold Star Shift', blurb: 'Earn 3 stars in one shift.', test: s => s.history.some(item => item.stars === 3)},
    {id: 'fifty-stars', name: 'Constellation', blurb: 'Earn 50 campaign stars.', test: s => s.history.filter(item => item.day < totalShifts).reduce((sum, item) => sum + item.stars, 0) >= 50},
    {id: 'perfectionist', name: 'Perfectionist', blurb: 'Make 6 perfect orders in one shift.', test: (s, stats) => stats?.flawless >= 6},
    {id: 'team-player', name: 'Two Paws, One Plan', blurb: 'Complete 5 team tasks in one shift.', test: (s, stats) => stats?.duets >= 5},
    {id: 'vip', name: 'The Critic Smiled', blurb: 'Serve a VIP guest.', test: (s, stats) => stats?.vips >= 1},
    {id: 'vip-three', name: 'Five-Star Review', blurb: 'Serve 3 VIP guests in one shift.', test: (s, stats) => stats?.vips >= 3},
    {id: 'tidy', name: 'Spotless', blurb: 'Clear 10 tables in one shift.', test: (s, stats) => stats?.cleaned >= 10},
    {id: 'upgrades', name: 'Renovator', blurb: 'Install 12 upgrade tiers.', test: s => s.upgrades.length >= 12},
    {id: 'pastry', name: 'Pastry Cart Pro', blurb: 'Unlock every Pastry Cart recipe.', test: s => rank(s.upgrades, 13) >= 3},
    {id: 'cozy', name: 'Cozy Corner', blurb: 'Place 4 pieces of café decor.', test: s => (s.decor?.length ?? 0) >= 4},
    {id: 'decorator', name: 'Interior Designer', blurb: 'Place every piece of café decor.', test: s => (s.decor?.length ?? 0) >= decor.length},
    {id: 'after-hours', name: 'Night Owls', blurb: 'Finish an After Hours shift.', test: s => s.history.some(item => item.day >= totalShifts)},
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
    ['The Observatory', 'The roof becomes a stargazing stop. Catch comet garnishes and call constellation symbols across the café.'],
    ['The Friendly Haunting', 'A jam ghost has moved into the kitchen. Guide it through the tile maze and balance its floating plates.'],
    ['The Woodland Picnic', 'Pack impossibly fussy orders for the squirrels. Trade oven duties and relay clues from the ticket window.'],
    ['Storm in a Teacup', 'Make your own thunder. One barista charges the bellows while the other catches the spark.'],
    ['The Tidepool Club', 'After the tide goes out, team up between the bar and service counter to hoist towering parfaits.'],
    ['The Floating Finale', 'The neighborhood is ready for a festival of every specialty, ending with Oscar’s flying soufflé.'],
    ['After Hours', 'Play rotating events and try to beat your team’s best result for each one.'],
  ];
  const eventTypes = {
    classic: {label: 'Open service', briefing: 'Divide the work between service and foster care.'},
    rain: {label: 'Rainy day', patience: 7, briefing: 'Guests can wait longer. Use the breathing room to perfect orders.'},
    rush: {label: 'Crowd rush', patience: -4, briefing: 'Orders come quickly. Keep someone near Tickets and watch the table count.'},
    care: {label: 'Adoption event', adoptionFee: 24, briefing: 'Each adoption raises $24 today. Keep fosters fed and happy.'},
    bakery: {label: 'Kitchen feature', patience: 4, briefing: 'Longer prep tickets are featured. Pass dishes between stations and share the oven.'},
    starlight: {label: 'Stargazing service', patience: 11, tableBase: 4, briefing: 'The kitchen sees the cocoa order. The espresso bar reads the constellation clues.'},
    spooky: {label: 'Friendly haunting', patience: 7, tableBase: 4, briefing: 'Guide the jam ghosts around barriers. Balance floating plates before they drift away.'},
    picnic: {label: 'Woodland picnic', adoptionFee: 28, patience: 6, briefing: 'The ticket counter has the picnic codes. Bake while your partner works another order.'},
    thunder: {label: 'Thunder service', patience: 8, tableBase: 4, briefing: 'Charge at the kitchen. Your partner has a few seconds to catch the spark at the bar.'},
    tide: {label: 'Tidepool social', adoptionFee: 31, patience: 6, tableBase: 5, briefing: 'Call out before lifting the parfait tray together from the bar and service counter.'},
    balloon: {label: 'Balloon festival', adoptionFee: 34, patience: 11, tableBase: 5, briefing: 'Read the flight flags from Tickets and finish the landing from two stations.'},
    festival: {label: 'Street festival', patience: -2, adoptionFee: 21, tableBase: 4, briefing: 'Extra tables bring a larger crowd. Keep the dining room clear.'},
  };
  // Title, duration, arrival interval, revenue star, service star, event, third star, opening feature.
  const authored = [
    ['Soft Opening', 62, 14, 50, 2, 'classic', {flawless: 1}, 0],
    ['The Breakfast Crowd', 85, 11, 65, 4, 'rain', {flawless: 2}, 1],
    ['Peach Toast Debut', 100, 10, 75, 4, 'classic', {homes: 1}, 2],
    ['Market Morning', 125, 10, 120, 6, 'rush', {cleaned: 6}, 2],
    ['Adoption Weekend', 145, 10, 145, 6, 'care', {homes: 2}, 4],
    ['Sunday Slowdown', 160, 11, 180, 7, 'rain', {flawless: 4}, 3],
    ['Neighbor’s Lunch', 170, 9, 180, 7, 'rush', {cleaned: 7}, 1],
    ['The Matcha Club', 180, 10, 230, 9, 'bakery', {specials: 7}, 3],
    ['Croissant Morning', 185, 10, 220, 7, 'bakery', {specials: 5}, 5],
    ['Open Kitchen', 195, 9, 260, 9, 'classic', {cleaned: 8}, 5],
    ['Fizz on a Rainy Day', 205, 11, 310, 9, 'rain', {flawless: 4}, 6],
    ['Bakeshop Weekend', 215, 9, 430, 10, 'bakery', {specials: 7}, 6],
    ['Shelter Open House', 220, 10, 405, 10, 'care', {homes: 3}, 7],
    ['The Shelter Drive', 230, 9, 440, 11, 'care', {homes: 3}, 7],
    ['Quiet Paws Evening', 235, 11, 460, 11, 'rain', {flawless: 5}, 6],
    ['Foster Fair', 240, 9, 515, 12, 'festival', {homes: 3}, 7],
    ['Lantern Preview', 245, 12, 395, 8, 'bakery', {specials: 5}, 8],
    ['Lantern Market', 255, 10, 535, 11, 'festival', {cleaned: 10}, 8],
    ['Summer Street Fair', 260, 10, 585, 9, 'festival', {specials: 7}, 17],
    ['The Evening Procession', 270, 10, 575, 12, 'rush', {cleaned: 11}, 8],
    ['The Sundae Social', 280, 12, 665, 10, 'bakery', {specials: 8}, 9],
    ['Rescue Reunion', 290, 11, 690, 13, 'care', {homes: 3}, 9],
    ['Neighborhood Jubilee', 300, 10, 705, 14, 'festival', {flawless: 7}, 8],
    ['Oscar’s Grand Opening', 330, 10, 785, 12, 'festival', {specials: 9}, 9],
    ['Comet Watch', 245, 14, 625, 11, 'starlight', {duets: 4}, 10],
    ['A Seat Under Saturn', 255, 12, 680, 12, 'starlight', {flawless: 6}, 10],
    ['Midnight Meteor Shower', 275, 10, 765, 13, 'starlight', {duets: 4}, 10],
    ['Letters to the Moon', 290, 12, 810, 13, 'care', {homes: 3}, 10],
    ['The Jam Ghost Arrives', 250, 14, 695, 10, 'spooky', {specials: 7}, 11],
    ['A Very Haunted Breakfast', 265, 12, 755, 11, 'spooky', {flawless: 6}, 11],
    ['The Floating Plates Society', 280, 11, 805, 12, 'spooky', {cleaned: 10}, 11],
    ['Ghosts and Constellations', 300, 11, 865, 13, 'starlight', {duets: 2}, 11],
    ['An Invitation in an Acorn', 265, 15, 700, 10, 'picnic', {duets: 3}, 12],
    ['Squirrels at the Window', 270, 12, 700, 11, 'picnic', {cleaned: 8}, 12],
    ['The Buried Biscuit Fair', 290, 10, 745, 12, 'picnic', {specials: 6}, 12],
    ['Picnic for the Shelter', 310, 12, 815, 12, 'picnic', {homes: 4}, 12],
    ['A Small Indoor Thunderstorm', 265, 15, 835, 11, 'thunder', {duets: 5}, 13],
    ['Spark Catchers', 280, 12, 940, 12, 'thunder', {duets: 6}, 13],
    ['The Rain Barrel Rush', 300, 9, 1070, 13, 'thunder', {cleaned: 12}, 13],
    ['Stormlight Supper', 315, 12, 1095, 14, 'starlight', {flawless: 8}, 13],
    ['Low Tide Lunch', 270, 15, 970, 11, 'tide', {duets: 5}, 14],
    ['The Crab Parade', 290, 12, 1075, 12, 'tide', {specials: 9}, 14],
    ['Adopt a Beach Buddy', 310, 12, 1180, 14, 'tide', {homes: 4}, 14],
    ['Parfaits by Moonlight', 320, 11, 1225, 14, 'tide', {duets: 7}, 14],
    ['The Soufflé Flight Test', 280, 16, 865, 10, 'balloon', {duets: 7}, 15],
    ['Oscar’s Airmail Service', 300, 12, 940, 11, 'balloon', {cleaned: 9}, 15],
    ['The Whole Neighborhood', 330, 11, 1060, 12, 'balloon', {homes: 4}, 15],
    ['The Great Floating Feast', 360, 11, 1120, 13, 'balloon', {duets: 9}, 15],
  ];

  const afterHours = [
    ['Rain on the Windows', 220, 10, 645, 11, 'rain', {flawless: 6}, 10],
    ['Weekend Adoption Drive', 245, 9, 740, 11, 'care', {homes: 3}, 11],
    ['Lantern Service', 260, 8, 630, 9, 'festival', {specials: 6}, 12],
    ['Midnight Bake', 240, 9, 840, 11, 'bakery', {specials: 8}, 13],
    ['The After-Work Crowd', 230, 7, 850, 10, 'rush', {cleaned: 9}, 14],
    ['The Sunday Social', 250, 8, 735, 8, 'classic', {specials: 6}, 15],
  ];

  const totalShifts = authored.length;
  const afterHoursChapter = chapters.length - 1;
  const expansionStart = 24;
  function shiftEntry([title, length, cadence, revenue, orders, theme, third, featured], day) {
    const event = eventTypes[theme];
    return [title, length, cadence, revenue, {
      chapter: Math.min(afterHoursChapter, Math.floor(day / 4)), theme: event.label, style: theme, briefing: event.briefing,
      featured, adoptionFee: event.adoptionFee ?? 18, patience: event.patience ?? 0,
      renewal: day >= totalShifts, tableBase: event.tableBase ?? 3, orders, third,
      finale: day < totalShifts && day % 4 === 3,
    }];
  }
  const shifts = authored.map(shiftEntry);
  const baseCampaignSeconds = shifts.reduce((seconds, shift) => seconds + shift[1], 0);
  function shiftFor(day) {
    return shifts[day] ?? shiftEntry(afterHours[(day - totalShifts) % afterHours.length], day);
  }
  function chapterFor(day) {
    const index = Math.min(afterHoursChapter, Math.floor(day / 4));
    const [name, tagline] = chapters[index];
    return {index, name, tagline, start: index * 4, end: index === afterHoursChapter ? null : (index + 1) * 4};
  }
  // The café changes as the story moves on. Each renovation appears on the floor from its shift on.
  const renovations = [
    {id: 'kitchen', day: 2, name: 'The back kitchen', icon: '🍳', blurb: 'The boards come off the kitchen and the dining room opens. Peach Paw Toast joins the menu.'},
    {id: 'regulars', day: 4, name: 'The regulars’ corner', icon: '📰', blurb: 'A newspaper rack, a mended table and a corkboard of notes from regulars.'},
    {id: 'bakery', day: 8, name: 'Wren’s bakery case', icon: '🥖', blurb: 'A glass pastry case and bread baskets along the back wall.'},
    {id: 'annex', day: 12, name: 'The Home Book wall', icon: '🖼️', blurb: 'A cat tree for the fosters and a wall of photos of every cat you have homed.'},
    {id: 'lights', day: 16, name: 'Festival lights', icon: '🎏', blurb: 'String lights and bunting stay up after the street fair.'},
    {id: 'grand', day: 20, name: 'The grand refit', icon: '✨', blurb: 'Fresh wallpaper, a brass sign and a chandelier for the grand opening.'},
    {id: 'skylight', day: 24, name: 'The roof skylight', icon: '🌌', blurb: 'A window to the stars above the bar.'},
    {id: 'pantry', day: 28, name: 'Jam’s pantry door', icon: '👻', blurb: 'A little door for the friendliest ghost in the neighborhood.'},
    {id: 'woodland', day: 32, name: 'The woodland mural', icon: '🍂', blurb: 'Squirrels painted a mural of the park, signed with pawprints.'},
    {id: 'porch', day: 36, name: 'The storm porch', icon: '☔', blurb: 'Rain barrels and an umbrella stand for anyone caught in the weather.'},
    {id: 'tidepool', day: 40, name: 'The tidepool tank', icon: '🦀', blurb: 'A tank of shells and one very proud crab.'},
    {id: 'balloons', day: 44, name: 'The balloon mooring', icon: '🎈', blurb: 'Bunches of balloons tied to the counter, ready for the festival.'},
  ];
  const renovationsAt = day => renovations.filter(item => item.day <= day).map(item => item.id);
  const autoRecipes = {1: [1], 2: [2], 4: [4], ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(i => [expansionStart + i * 4, [10 + i]]))};
  // What opens for a shift: shown between shifts so every chapter brings something new.
  function unlocksAt(day) {
    if (day <= 0 || day >= totalShifts) return [];
    const items = [];
    for (const item of renovations) if (item.day === day) items.push({kind: 'renovation', name: item.name, icon: item.icon, detail: item.blurb});
    for (const id of autoRecipes[day] ?? []) items.push({kind: 'recipe', name: menu[id].name, icon: menu[id].icon, detail: 'New on the menu · $' + menu[id].value});
    upgrades.forEach(({name, tiers}, id) => tiers.forEach(([cost, detail, chapter], level) => {
      if (chapter * 4 === day && chapter > 0) items.push({kind: 'upgrade', name: name + (tiers.length > 1 ? ' · tier ' + (level + 1) : ''), icon: '🛠️', detail: detail + ' · $' + cost});
    }));
    for (const piece of decor) if (piece.chapter * 4 === day && piece.chapter > 0) items.push({kind: 'decor', name: piece.name, icon: piece.icon, detail: 'Decor · $' + piece.cost});
    return items;
  }
  // Share of the campaign's upgrade tiers, decor and recipes that can be had by a shift.
  function availability(day) {
    const tiers = upgrades.flatMap((item, id) => item.tiers.map((_, level) => tierDay(id, level)));
    const recipeDay = [0, 1, 2, tierDay(4, 0), 4, tierDay(4, 1), tierDay(4, 2), tierDay(4, 3), tierDay(4, 4), tierDay(4, 5),
      ...[0, 1, 2, 3, 4, 5].map(i => expansionStart + i * 4), tierDay(13, 1), tierDay(13, 2), tierDay(13, 0)];
    const share = list => list.filter(open => open <= day).length / list.length;
    return {upgrades: share(tiers), decor: share(decor.map(piece => piece.chapter * 4)), recipes: share(recipeDay),
      renovations: share(renovations.map(item => item.day))};
  }
  function fosterProfile(index) {
    const [name, coat] = roster[index % roster.length];
    const group = Math.floor(index / roster.length);
    return [group ? name + ' ' + (group + 1) : name, coat];
  }
  function coatFor(name) {
    return roster.find(item => item[0] === name?.replace(/ \d+$/, ''))?.[1] ?? 'cream';
  }
  // Every tier opens in a story chapter (third value) and costs real money, so the shop fills out
  // across the whole campaign instead of the first few shifts.
  const upgrades = [
    {name: 'Patient Patrons', tiers: [[120, '+8 seconds of patience', 0], [560, '+13 seconds of patience', 3], [1150, '+18 seconds of patience', 6]]},
    {name: 'Cozy Cat Beds', tiers: [[130, 'Needs drain 43% slower', 0], [560, 'Needs drain 56% slower', 3], [1250, 'Needs drain 68% slower', 7]]},
    {name: 'Tip Jar', tiers: [[240, '+$3 per order', 1], [760, '+$5 per order', 4], [1450, '+$8 per order', 8]]},
    {name: 'Express Aprons', tiers: [[280, 'Walk 35% faster', 1], [950, 'Walk 45% faster', 5], [1550, 'Walk 55% faster', 9]]},
    {name: 'Recipe Book', tiers: [[300, 'Unlock Honey Matcha', 1], [400, 'Unlock Honey Croissant', 2], [480, 'Unlock Berry Fizz', 2],
      [680, 'Unlock Jasmine Cloud Tea', 3], [920, 'Unlock Mooncake Gift Box', 4], [1180, 'Unlock Garden Sundae', 5]]},
    {name: 'Kitchen Equipment', tiers: [[440, 'Oven runs 25% faster', 2], [1050, 'Oven runs 40% faster', 5], [1500, 'Oven runs 50% faster', 8]]},
    {name: 'Dining Expansion', tiers: [[820, 'Add 1 table', 3], [1700, 'Add 2 tables', 7]]},
    {name: 'Foster Annex', tiers: [[780, 'Care for 3 fosters at a time', 3], [1800, 'Care for 4 fosters at a time', 8]]},
    {name: 'Specials Board', tiers: [[840, '+$4 per specialty', 4], [1250, '+$7 per specialty', 6], [1850, '+$11 per specialty', 9]]},
    {name: 'Rescue Partners', tiers: [[620, '+$4 per adoption', 3], [1200, '+$9 per adoption', 6], [1850, '+$14 per adoption', 10]]},
    {name: 'Crew Intercom', tiers: [[1300, '+$7 for each team task', 6], [1950, '+$12 for each team task', 9]]},
    {name: 'Insulated Trays', tiers: [[1400, '+10 seconds on expedition orders', 6], [2050, '+18 seconds on expedition orders', 10]]},
    {name: 'Signal Lanterns', tiers: [[1500, 'Team charge lasts 4 seconds longer', 7], [2150, 'Team charge lasts 8 seconds longer', 11]]},
    {name: 'Pastry Cart', tiers: [[420, 'Unlock Sunset Layer Latte', 2], [640, 'Unlock Cloud Pancake Stack', 3], [900, 'Unlock Cinnamon Purr Knots', 4]]},
  ];
  const rank = (owned, id) => Math.min(upgrades[id].tiers.length, owned.filter(item => item === id).length);
  const recipeIds = (day, owned) => [...Array.from({length: Math.min(3, day + 1)}, (_, i) => i),
    ...(day >= 4 ? [4] : []), ...[18, 16, 17].slice(0, rank(owned, 13)), ...[3, 5, 6, 7, 8, 9].slice(0, rank(owned, 4)),
    ...Array.from({length: Math.max(0, Math.min(6, Math.floor((day - expansionStart) / 4) + 1))}, (_, i) => 10 + i)];
  const tierDay = (id, level) => (upgrades[id].tiers[level]?.[2] ?? 0) * 4;
  const tableLimit = (day, owned) => Math.min(5, shiftFor(day)[4].tableBase + rank(owned, 6));
  const adoptionReward = (day, owned) => shiftFor(day)[4].adoptionFee + [0, 4, 9, 14][rank(owned, 9)];
  function shopItems(day, owned, free = false) {
    return upgrades.map(({name, tiers}, id) => {
      const level = rank(owned, id);
      const tier = tiers[level];
      const minDay = tier ? tierDay(id, level) : 0;
      const prerequisite = !free && id === 5 && rank(owned, 4) < 2;
      const requirement = free ? '' : minDay > day + 1 ? 'Opens in chapter ' + (chapterFor(minDay).index + 1) + ' · ' + chapterFor(minDay).name + '.'
        : prerequisite ? 'Requires Recipe Book tier 2.' : '';
      return {id, name, level, max: tiers.length, cost: tier?.[0], description: tier?.[1] ?? tiers.at(-1)[1],
        installed: level ? tiers[level - 1][1] : '',
        category: ['Service', 'Fosters', 'Service', 'Service', 'Menu', 'Kitchen', 'Service', 'Fosters', 'Menu', 'Fosters', 'Crew', 'Crew', 'Crew', 'Menu'][id],
        locked: !!tier && !!requirement, requirement, opensAt: minDay, fresh: !!tier && !requirement && minDay === day + 1};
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
  // The kitchen and dining room open on shift 3, once the back of the café is renovated.
  const stationOpen = (id, day) => !['kitchen', 'dining'].includes(id) || day >= 2;
  const prepStation = kind => kind === 'memory' ? 'kitchen' : 'espresso';
  function workFor(order) {
    const recipe = menu[order.recipe];
    return recipe.stages?.[order.stage ?? 0] ??
      {kind: recipe.kind, label: recipe.name, station: prepStation(recipe.kind), ingredients: recipe.ingredients};
  }
  const orbitPeriod = 1680;
  const balanceWeights = [1, 2, 3, 5, 8];
  const signalNames = ['Moon', 'Star', 'Fish', 'Paw'];
  const trailMaps = [
    {path: [0, 1, 5, 9, 10, 14, 15], walls: [4, 6, 8, 11, 13]},
    {path: [3, 7, 6, 10, 9, 13, 12], walls: [2, 5, 8, 11, 14]},
    {path: [0, 4, 8, 9, 10, 6, 7], walls: [1, 5, 11, 12, 13]},
    {path: [12, 13, 9, 5, 6, 2, 3], walls: [1, 4, 8, 10, 14]},
  ];
  const chargeSeconds = (owned, kind) => (kind === 'signal' ? 26 : 9) + [0, 4, 8][rank(owned, 12)];
  const adjacent = (a, b) => Math.abs(Math.floor(a / 4) - Math.floor(b / 4)) + Math.abs(a % 4 - b % 4) === 1;
  const goal = 30;
  const moveStep = 1 / 60;
  const deadZone = .18;
  const ySquash = .6;
  const accelRate = 16;
  const stopRate = 26;
  const mistakeSeconds = 3;
  const emptyStats = () => ({arrivals: 0, served: 0, adoptions: 0, earned: 0, missed: 0, flawless: 0, cleaned: 0, specials: 0, handoffs: 0, duets: 0, vips: 0});
  const defaultCrew = (size = 2) => Array.from({length: size}, () => ({
    x: stations.tickets.x, y: stations.tickets.y, station: 'tickets', destination: 'tickets',
  }));

  // Difficulty is chosen per save. Relaxed and Standard trim the star goals and give guests more patience;
  // Expert is the full challenge. Older saves used 'cozy' (now Standard) and 'classic' (now Expert).
  const difficulties = {
    relaxed: {id: 'relaxed', name: 'Relaxed', revenue: .6, orders: .65, patience: 16, mistake: 2, third: .7,
      blurb: 'Very patient guests and gentle star goals. Mistakes cost only 2 seconds.'},
    standard: {id: 'standard', name: 'Standard', revenue: .82, orders: .85, patience: 6, mistake: 3, third: .9,
      blurb: 'The intended café. Patient guests, fair goals, a real rush late on.'},
    expert: {id: 'expert', name: 'Expert', revenue: 1.05, orders: 1.05, patience: -4, mistake: 4, third: 1,
      blurb: 'Full goals and impatient guests. For crews who want every star to sting.'},
    // God mode is a sandbox save: kept apart from the three real difficulties so it never spoils them.
    god: {id: 'god', name: 'God mode', revenue: 1, orders: 1, patience: 9999, mistake: 0, third: 1, sandbox: true,
      blurb: 'A sandbox café. Every upgrade and decor unlocked, endless money, guests who never leave, every star, any chapter.'},
  };
  const godCash = 999999;
  const sandbox = pace => !!paceOf(pace).sandbox;
  const difficultyOrder = ['relaxed', 'standard', 'expert'];
  const legacyPace = {cozy: 'standard', classic: 'expert'};
  const difficultyId = pace => difficulties[pace] ? pace : legacyPace[pace] ?? 'expert';
  const paceOf = pace => difficulties[difficultyId(pace)];
  function medals(day, stats, pace = 'expert') {
    const [, , , fullRevenue, {orders: fullOrders, third}] = shiftFor(day);
    const tuning = paceOf(pace);
    const revenue = tuning.revenue === 1 ? fullRevenue : Math.round(fullRevenue * tuning.revenue / 5) * 5;
    const orders = tuning.orders === 1 ? fullOrders : Math.max(1, Math.round(fullOrders * tuning.orders));
    const [type, full] = Object.entries(third)[0];
    const count = type === 'homes' || tuning.third === 1 ? full : Math.max(1, Math.round(full * tuning.third));
    const [verb, item, stat] = {
      homes: ['Find', 'forever home', 'adoptions'], flawless: ['Make', 'perfect order', 'flawless'],
      cleaned: ['Clear', 'table', 'cleaned'], specials: ['Serve', 'specialty', 'specials'], duets: ['Complete', 'team task', 'duets'],
    }[type];
    const noun = count === 1 ? item : type === 'specials' ? 'specialties' : item + 's';
    if (tuning.sandbox) {
      return [{label: 'Earn $' + revenue, done: true}, {label: 'Serve ' + orders + ' orders', done: true},
        {label: verb + ' ' + count + ' ' + noun, done: true}];
    }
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
        !Number.isInteger(raw.catIndex) || raw.catIndex < 0 || raw.catIndex > (raw.pace === 'god' ? 30 + 10000 * 4 : 30 + raw.day * 4) ||
        !Number.isInteger(raw.served) || raw.served < 0 ||
        !raw.cats.every(cat => cat && Number.isInteger(cat.id) && cat.id >= 0 && cat.id < raw.catIndex &&
          Number.isFinite(cat.food) && Number.isFinite(cat.joy) && Number.isInteger(cat.trust))) return {};
    const {cash, adopted, served, catIndex} = raw;
    const legacyCompleted = (raw.version ?? 1) < 2 && raw.completed === true && raw.day === 4;
    const returningFromOldFinale = (raw.version ?? 1) < 3 && raw.day >= expansionStart - 1 &&
      (raw.completed === true || raw.day >= expansionStart);
    const day = legacyCompleted ? 5 : returningFromOldFinale ? expansionStart : raw.day;
    const completed = !legacyCompleted && raw.completed === true && day === totalShifts - 1;
    const endlessRecords = Object.fromEntries(afterHours.flatMap(([title]) => {
      const record = raw.endlessRecords?.[title];
      return record && Number.isInteger(record.day) && record.day >= expansionStart && record.day <= (returningFromOldFinale ? raw.day : day) &&
        Number.isInteger(record.stars) && record.stars >= 0 && record.stars <= 3 &&
        Number.isFinite(record.earned) && Number.isFinite(record.served)
        ? [[title, {day: returningFromOldFinale ? expansionStart : record.day, stars: record.stars, earned: record.earned, served: record.served}]] : [];
    }));
    const owned = Array.isArray(raw.upgradeLevels) ? raw.upgradeLevels.slice(0, 4).flatMap((level, id) =>
      Array(Number.isInteger(level) ? Math.max(0, Math.min(3, level)) : 0).fill(id))
      : Array.isArray(raw.upgrades) ? raw.upgrades.filter(id => Number.isInteger(id) && upgrades[id]) : [];
    const validHistory = Array.isArray(raw.history) ? raw.history.filter(entry => entry && Number.isInteger(entry.day) &&
      entry.day >= 0 && entry.day <= day && (!returningFromOldFinale || entry.day < expansionStart) && (entry.day < totalShifts || entry.day > day - 13) &&
      Number.isInteger(entry.stars) && entry.stars >= 0 && entry.stars <= 3) : [];
    const history = [...new Map(validHistory.map(({day, stars}) => [day, {day, stars}])).values()];
    const cats = raw.cats.slice(0, 4).map(cat => ({id: cat.id, name: fosterProfile(cat.id)[0], coat: fosterProfile(cat.id)[1],
      food: Math.max(0, Math.min(100, cat.food)), joy: Math.max(0, Math.min(100, cat.joy)),
      trust: Math.max(0, Math.min(3, cat.trust)), careAt: Object.fromEntries(['feed', 'play']
        .filter(action => Number.isFinite(cat.careAt?.[action])).map(action => [action, cat.careAt[action]]))}));
    const resume = legacyCompleted || returningFromOldFinale ? null : raw.resume;
    const validShift = resume && (resume.phase === 'active' || resume.phase === 'shop') &&
      Number.isFinite(resume.time) && resume.time >= 0 && resume.time <= shiftFor(day)[1] &&
      ['arrivals','served','adoptions','earned','missed','flawless','cleaned'].every(
        key => Number.isFinite(resume.stats?.[key]) && resume.stats[key] >= 0) &&
      Number.isInteger(resume.dishes) && resume.dishes >= 0 && resume.dishes <= tableLimit(day, owned);
    const pace = difficultyId(raw.pace);
    const playSeconds = Number.isFinite(raw.playSeconds) && raw.playSeconds >= 0 ? Math.min(raw.playSeconds, 3.6e7) : 0;
    const name = typeof raw.name === 'string' ? raw.name.replace(/[\u0000-\u001f]/g, '').slice(0, 24) : '';
    const earned = Array.isArray(raw.achievements) ? [...new Set(raw.achievements.filter(id => achievements.some(item => item.id === id)))] : [];
    const placed = Array.isArray(raw.decor) ? [...new Set(raw.decor.filter(id => Number.isInteger(id) && decor[id]))] : [];
    if (!validShift) return {day, cash, adopted, served, catIndex, cats, upgrades: owned, history, completed, endlessRecords, pace, achievements: earned, decor: placed, playSeconds, name};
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
        const limit = {measure: 100, brew: 1800, decorate: 8, trail: 15, balance: 12, orbit: 7, sync: 7, knead: 30}[work.kind] ??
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
    }).map(({id, recipe, expires, patience, status, player, pattern, step, errors, attempt, lastMiss, stage, bakeAt, chargedAt, chargedBy, vip, honor, visitor}) =>
      ({id, recipe, expires, patience, status, player: ['new', 'oven'].includes(status) ? undefined : player, ...(vip === true ? {vip} : {}),
        ...(vip === true && honor === true ? {honor} : {}), ...(typeof visitor === 'string' && adopted.includes(visitor) ? {visitor} : {}),
        ...(Number.isFinite(chargedAt) && chargedAt >= 0 && chargedAt <= resume.time && [0, 1].includes(chargedBy)
          ? {chargedAt, chargedBy} : {}),
        stage: Number.isInteger(stage) && stage >= 0 && stage < (menu[recipe].stages?.length ?? 1) ? stage : 0, bakeAt,
        pattern: recipe === 3 && status === 'prep' && !pattern?.length ? [0, 1, 2, 3, 0, 1, 2, 3] : pattern,
        step: recipe === 3 && status === 'prep' && !pattern?.length ? 0 : step, errors, attempt: Number.isInteger(attempt) ? attempt : undefined, lastMiss: lastMiss === true})) : [];
    const orderSerial = Math.max(0, ...orders.map(order => order.id),
      Number.isInteger(resume.orderSerial) ? resume.orderSerial : 0);
    const nextArrival = Number.isFinite(resume.nextArrival) ? Math.max(resume.time, resume.nextArrival) : resume.time + 6;
    return {day, cash, adopted, served, catIndex, cats, upgrades: owned, history, completed, endlessRecords, pace, achievements: earned, decor: placed, playSeconds, name,
      resume: {phase: resume.phase, time: resume.time, stats: {...emptyStats(), ...resume.stats}, dishes: resume.dishes,
        orders, crew, orderSerial, nextArrival}};
  }

  // Party shifts are one unsaved shift for 2-4 baristas. Arrivals speed up with each extra barista.
  const partyDay = 9;
  const partyCadence = [1, 1, 1, .78, .64];
  function partyGoals(size, stats, menu = 'rush') {
    const [, , , revenue, {orders}] = shiftFor(partyDay);
    const scale = 1 + .45 * (size - 2);
    // Pastry orders take more steps but pay more: fewer orders and tables, the same earnings.
    const pastry = menu !== 'rush';
    const targets = [Math.round(revenue * scale / 5) * 5, Math.round(orders * scale * (pastry ? .7 : 1)), Math.round(6 * scale * (pastry ? .7 : 1))];
    return [
      {label: 'Earn $' + targets[0], done: stats.earned >= targets[0]},
      {label: 'Serve ' + targets[1] + ' orders', done: stats.served >= targets[1]},
      {label: 'Clear ' + targets[2] + ' tables', done: stats.cleaned >= targets[2]},
    ];
  }

  // Party menus: the classic rush, or a dessert rush built on the Pastry Cart minigames.
  const partyMenus = {rush: null, pastry: [2, 18, 16, 5, 17], arcade: [19, 20, 21, 22, 2]};
  function createCafe(saved = {}, random = Math.random, training = false, {crewSize = 2, party = false, partyMenu = 'rush'} = {}) {
    const partyRecipes = party ? partyMenus[partyMenu] ?? null : null;
    const state = {
      day: 0, cash: 0, adopted: [], served: 0, catIndex: 0, cats: [], upgrades: [], history: [], endlessRecords: {}, pace: 'expert', playSeconds: 0, name: '',
      achievements: [], decor: [], ...saved, fresh: [],
      ...(saved.pace ? {pace: difficultyId(saved.pace)} : {}),
      ...(sandbox(saved.pace) && !party && !training ? {cash: Math.max(godCash, saved.cash ?? 0)} : {}),
      ...(party ? {day: partyDay} : {}),
      training, dishes: 0, party, crewSize, partyMenu: party ? partyMenu : undefined,
      phase: 'lobby', time: 0, orders: [], hands: Array(crewSize).fill(null), stats: null,
      crew: defaultCrew(crewSize),
      note: 'Pair two phones or try shared-screen practice.',
    };
    let id = 0;
    let nextArrival = 0;

    function addCat() {
      // From shift 5 on, four new fosters arrive per shift so four-adoption goals stay reachable.
      const intake = 3 + state.day * 2 + Math.max(0, state.day - 4) * 2;
      if (state.catIndex >= intake) return;
      const [name, coat] = fosterProfile(state.catIndex);
      state.cats.push({id: state.catIndex++, name, coat, food: 62, joy: 42, trust: training ? 1 : 0, careAt: {}});
    }
    function fillFosters() {
      const vacancies = 2 + rank(state.upgrades, 7) - state.cats.length;
      for (let slot = 0; slot < vacancies; slot++) addCat();
    }
    if (!state.resume && !state.completed) fillFosters();
    // Saves from before achievements existed get credit for what they already did, without fanfare.
    unlockAchievements(null, true);

    function arrive() {
      const event = shiftFor(state.day)[4];
      const capacity = state.day >= 2 ? tableLimit(state.day, state.upgrades) - state.dishes : 5;
      if (state.orders.length >= capacity) return;
      const available = partyRecipes ?? recipeIds(state.day, state.upgrades);
      const openings = state.stats.arrivals++;
      const features = available.filter(recipe => recipe >= 3);
      const featured = available.includes(event.featured) ? event.featured : features.at(-1) ?? available.at(-1);
      const expansion = expansionRecipe(featured);
      const everyday = available.filter(recipe => !expansionRecipe(recipe));
      let recipe = available[Math.floor(random() * available.length)];
      if (expansion) {
        const neighbor = featured > 10 ? featured - 1 : 0;
        const rotation = [
          featured, everyday[openings % everyday.length], featured, everyday[0],
          neighbor, everyday[Math.floor(random() * everyday.length)],
        ];
        recipe = rotation[openings % rotation.length];
      } else {
        if (openings === 0) recipe = featured;
        if (openings === 1 && [3, 5, 6, 7, 8, 9].includes(available.at(-1))) recipe = available.at(-1);
        if (openings >= 2 && event.third.specials && features.length && openings % 2 === 0) recipe = featured;
      }
      const patience = (training ? Infinity : Math.max(24, 32 - state.day) + event.patience + (party ? 0 : paceOf(state.pace).patience)) +
        [0, 8, 13, 18][rank(state.upgrades, 0)] + (menu[recipe].extraTime ?? (menu[recipe].stages ? 13 : 0)) +
        (expansionRecipe(recipe) ? [0, 10, 18][rank(state.upgrades, 11)] : 0) +
        (party ? 0 : Math.min(decor.length, state.decor?.length ?? 0));
      // About one guest in eight from shift 3 on is a VIP food critic: a little less patient, a much bigger tip.
      // Chapter finales bring a guest of honor (the third guest) and twice as many critics.
      const finale = !party && event.finale;
      const honor = !training && finale && openings === 2;
      const vip = honor || (!training && state.day >= 2 && (id * 5 + state.day) % (finale ? 4 : 8) === 3);
      // Cats you found homes for come back to visit with their families.
      const visitor = !vip && !training && !party && state.day >= 3 && state.adopted.length && id % 5 === 1
        ? state.adopted[(id * 7 + state.day) % state.adopted.length] : undefined;
      const wait = vip ? Math.max(20, patience - 4) : patience;
      state.orders.push({id: ++id, recipe: honor ? featured : recipe, patience: wait, expires: state.time + wait, status: 'new', stage: 0,
        ...(vip ? {vip: true} : {}), ...(honor ? {honor: true} : {}), ...(visitor ? {visitor} : {})});
    }

    function start() {
      if (!['lobby', 'shop'].includes(state.phase)) return;
      const resume = state.phase === 'lobby' ? state.resume : null;
      state.resume = null;
      if (resume) {
        const {phase, time, stats, dishes, crew, orders, orderSerial, nextArrival: arrival} = resume;
        Object.assign(state, {phase, time, stats, dishes, crew, orders});
        state.hands = crew.map((_, player) => orders.find(order => order.player === player) ?? null);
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
      state.hands = Array(crewSize).fill(null);
      state.stats = emptyStats();
      nextArrival = 6;
      state.note = training ? 'Pick up your first espresso ticket.' : shiftFor(state.day)[4].briefing;
      arrive();
    }

    function close() {
      state.hands = Array(crewSize).fill(null);
      state.stats.missed += state.orders.length;
      state.orders = [];
      if (party) {
        state.stats.stars = partyGoals(crewSize, state.stats, partyMenu).filter(item => item.done).length;
        state.phase = 'results';
        state.note = 'Party shift complete.';
        return;
      }
      const stars = medals(state.day, state.stats, state.pace).filter(item => item.done).length;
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
      unlockAchievements(state.stats);
      state.phase = state.day === totalShifts - 1 ? 'final' : 'shop';
    }

    // New achievements go to state.achievements (saved) and state.fresh (for the screens to celebrate).
    function unlockAchievements(stats = state.stats, quiet = false) {
      if (training || party) return;
      for (const item of achievements) {
        if (state.achievements.includes(item.id) || !item.test(state, stats)) continue;
        state.achievements.push(item.id);
        if (!quiet) state.fresh.push(item.id);
      }
    }

    // Movement runs in small fixed sub-steps so it is smooth and deterministic at any tick size.
    // The stick sets a target velocity; the cat eases toward it, glides to a station's counter
    // spot when the stick is released nearby, and slows gently when auto-walking to a station.
    function move(seconds, inputs) {
      const speed = 29 * [1, 1.35, 1.45, 1.55][rank(state.upgrades, 3)];
      const steps = Math.max(1, Math.ceil(seconds / moveStep - 1e-9));
      const h = seconds / steps;
      state.crew.forEach((worker, index) => {
        let [x = 0, y = 0] = inputs[index] ?? [];
        let strength = Math.hypot(x, y);
        if (!Number.isFinite(strength)) x = y = strength = 0;
        worker.vx = Number.isFinite(worker.vx) ? worker.vx : 0;
        worker.vy = Number.isFinite(worker.vy) ? worker.vy : 0;
        const driving = strength > deadZone;
        if (driving) worker.destination = null;
        let moved = 0;
        for (let i = 0; i < steps; i++) {
          let tx = 0;
          let ty = 0;
          let goal = null;
          if (driving) {
            const amount = Math.min(1, (Math.min(1, strength) - deadZone) / .6);
            const scale = speed * (.32 + .68 * amount) / strength;
            tx = x * scale;
            ty = y * scale * ySquash;
          } else {
            const target = worker.destination && worker.station !== worker.destination ? worker.destination : worker.station;
            goal = target ? stations[target] : null;
            if (goal) {
              const dx = goal.x - worker.x;
              const dy = (goal.y - worker.y) * ySquash;
              const distance = Math.hypot(dx, dy);
              if (distance < .3) {
                worker.x = goal.x;
                worker.y = goal.y;
                worker.vx = worker.vy = 0;
                if (worker.destination && worker.station !== worker.destination) worker.station = worker.destination;
                continue;
              }
              const desired = Math.min(speed, 6 + distance * 9);
              tx = dx / distance * desired;
              ty = dy / distance * desired;
            }
          }
          const rate = tx || ty ? accelRate : stopRate;
          const blend = 1 - Math.exp(-h * rate);
          worker.vx += (tx - worker.vx) * blend;
          worker.vy += (ty - worker.vy) * blend;
          if (!tx && !ty && Math.hypot(worker.vx, worker.vy) < .4) worker.vx = worker.vy = 0;
          let mx = worker.vx * h;
          let my = worker.vy * h;
          if (goal) {
            // Never overshoot the counter spot.
            const dx = goal.x - worker.x;
            const dy = (goal.y - worker.y) * ySquash;
            const distance = Math.hypot(dx, dy);
            const travel = Math.hypot(mx, my);
            if (travel > distance) {
              mx = dx;
              my = dy;
            }
          }
          const nx = Math.max(7, Math.min(94, worker.x + mx));
          const ny = Math.max(34, Math.min(89, worker.y + my / ySquash));
          if (nx !== worker.x + mx) worker.vx = 0;
          if (ny !== worker.y + my / ySquash) worker.vy = 0;
          moved += Math.hypot(nx - worker.x, (ny - worker.y) * ySquash);
          worker.x = nx;
          worker.y = ny;
          if (driving) worker.station = nearbyStation(worker);
        }
        worker.moving = Math.hypot(worker.vx, worker.vy) > 1.5;
        worker.walked = (worker.walked ?? 0) + moved;
        if (Math.abs(worker.vx) > .6) worker.facing = Math.sign(worker.vx);
      });
    }

    function nearbyStation(worker) {
      let nearest = null;
      let distance = 8;
      for (const [id, station] of Object.entries(stations)) {
        if (!stationOpen(id, state.day)) continue;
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
        orbit: () => Array.from({length: 3}, () => Math.floor(random() * 8)),
        trail: () => trailMaps[order.id % trailMaps.length].path,
        balance: () => [3, 5, 7, 9, 10, 11, 13].filter((_, index) => index % 2 === order.id % 2).slice(0, 3),
        signal: () => Array.from({length: 3}, () => Math.floor(random() * signalNames.length)),
        sync: () => [0],
        measure: () => [20, 35, 65].map(base => base + Math.floor(random() * 5) * 5),
        knead: () => [10, 14],
        stack: () => [0, 1, 2],
        whack: () => [4, 5, 6],
        sort: () => [4, 6, 8],
        change: () => [3, 8, 13].map((base, i) => base + Math.floor(random() * (3 + i))),
        slide: () => [slideBoard(random)],
      };
      order.pattern = patterns[work.kind]?.() ?? (work.ingredients ?? []).map((_, i) => i);
      order.step = 0;
      order.lastMiss = false;
      delete order.chargedAt;
      delete order.chargedBy;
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
        const trait = fosterTrait(cat.id);
        cat.food = Math.max(0, cat.food - seconds * 1.3 * decay * trait.food);
        cat.joy = Math.max(0, cat.joy - seconds * 1.1 * decay * trait.joy);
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
        nextArrival = state.time + cadence * (party ? partyCadence[crewSize] : 1);
      }
    }

    // A mistake costs the guest a little patience, so accuracy matters as much as speed.
    function fumble(order) {
      order.errors++;
      const cost = party ? mistakeSeconds : paceOf(state.pace).mistake;
      if (!training) order.expires = Math.min(order.expires, Math.max(state.time + 5, order.expires - cost));
      if (!training) state.note = 'Not quite. The guest lost ' + cost + ' seconds of patience.';
    }

    function earn(amount) {
      state.cash += amount;
      state.stats.earned += amount;
    }

    function task(player, message) {
      const {action, target, value} = message;
      if (!Number.isInteger(player) || player < 0 || player >= crewSize) return false;
      if (state.phase === 'final' && action === 'endless' && state.day === totalShifts - 1) {
        state.day = totalShifts;
        state.completed = false;
        state.phase = 'shop';
        start();
        return true;
      }
      if (state.phase === 'shop' && target === state.day) {
        const shopId = value?.id ?? value;
        const god = sandbox(state.pace);
        const upgrade = Number.isInteger(shopId) ? shopItems(state.day, state.upgrades, god)[shopId] : undefined;
        if (action === 'buy' && upgrade && (value?.level ?? 0) === upgrade.level &&
            !upgrade.locked && upgrade.cost !== undefined && state.cash >= upgrade.cost) {
          if (!god) state.cash -= upgrade.cost;
          state.upgrades.push(upgrade.id);
          state.note = upgrade.name + ' · Tier ' + (upgrade.level + 1) + ' installed.';
          unlockAchievements();
          return true;
        }
        const piece = action === 'decor' && Number.isInteger(shopId) ? decor[shopId] : undefined;
        if (piece && !state.decor.includes(piece.id) && decorOpen(piece, state.day, god) && state.cash >= piece.cost) {
          if (!god) state.cash -= piece.cost;
          state.decor.push(piece.id);
          state.note = piece.name + ' placed in the café.';
          unlockAchievements();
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
        if (target === worker.destination || target === worker.station || !stationOpen(target, state.day)) return false;
        worker.destination = target;
        worker.station = null;
        return true;
      }
      const order = state.orders.find(item => item.id === target);
      const held = state.hands[player];
      if (action === 'assist' && order?.status === 'prep' && Number.isInteger(order.player) && order.player !== player) {
        const work = workFor(order);
        if (worker.station !== work.partner || state.crew[order.player].station !== work.station ||
            value?.attempt !== order.attempt || chargeRemaining(order) > 0) return false;
        order.chargedAt = state.time;
        order.chargedBy = player;
        order.attempt++;
        state.note = work.kind === 'signal' ? 'Clue card open. Call the symbols to your teammate.' : 'Team station charged. Catch it now!';
        return true;
      }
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
          fumble(order);
          order.lastMiss = true;
          state.note = 'The bake went too long. Load a fresh tray.';
        } else advance(order);
        return true;
      }
      if (order && held === order) {
        const recipe = menu[order.recipe];
        if (action === 'release') {
          order.status = 'new';
          delete order.chargedAt;
          delete order.chargedBy;
          order.attempt++;
          delete order.player;
          state.hands[player] = null;
          return true;
        }
        const teammate = state.crew.findIndex((other, index) => index !== player && other.station === worker.station && !state.hands[index]);
        if (action === 'handoff' && worker.station && teammate >= 0) {
          state.hands[player] = null;
          state.hands[teammate] = order;
          state.stats.handoffs++;
          delete order.chargedAt;
          delete order.chargedBy;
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
            if (work.partner && action === work.kind && chargeRemaining(order) > 0) {
              if (work.kind === 'signal' && (!Number.isInteger(value.choice) || !signalNames[value.choice])) return false;
              order.attempt++;
              order.lastMiss = work.kind === 'signal' && order.pattern[order.step] !== value.choice;
              if (order.lastMiss) fumble(order);
              else if (++order.step === order.pattern.length) {
                state.stats.duets++;
                const reward = [4, 7, 12][rank(state.upgrades, 10)];
                earn(reward);
                advance(order);
                state.note = 'Team task complete · +$' + reward;
              }
              return true;
            }
            if (servicePuzzle(order, action, value)) return true;
            const timing = action === work.kind && ['pour', 'fizz', 'brew'].includes(action);
            if (timing && Number.isFinite(value.elapsed) && value.elapsed >= 0 && value.elapsed <= 1800) {
              const center = action === 'brew' ? order.pattern[order.step] : action === 'fizz' ? [530, 930, 1240][order.step] : 945;
              const tolerance = training ? 495 : ({brew: 160, fizz: 190}[action] ?? 225);
              order.attempt++;
              order.lastMiss = Math.abs(value.elapsed - center) > tolerance;
              if (order.lastMiss) fumble(order);
              else if (work.kind === 'pour' || ++order.step === order.pattern.length) advance(order);
              return true;
            }
            if (action === 'measure' && work.kind === 'measure' && Number.isFinite(value.amount) &&
                value.amount >= 0 && value.amount <= 100) {
              order.attempt++;
              order.lastMiss = Math.abs(value.amount - order.pattern[order.step]) > [5, 4, 3][order.step];
              if (order.lastMiss) fumble(order);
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
            if (action === 'knead' && work.kind === 'knead' && Number.isInteger(value.taps) && value.taps >= 0 && value.taps <= 80 &&
                Number.isFinite(value.ms) && value.ms >= 0) {
              order.attempt++;
              order.lastMiss = value.taps < (training ? 6 : order.pattern[order.step]) || value.ms > kneadWindow + 250;
              if (order.lastMiss) fumble(order);
              else if (++order.step === order.pattern.length) advance(order);
              return true;
            }
            if (action === 'stack' && work.kind === 'stack' && Number.isFinite(value.elapsed) && value.elapsed >= 0 && value.elapsed < stackPeriod) {
              order.attempt++;
              order.lastMiss = Math.abs(stackPosition(value.elapsed) - .5) > (training ? .4 : stackTolerance[order.step]);
              if (order.lastMiss) fumble(order);
              else if (++order.step === order.pattern.length) advance(order);
              return true;
            }
            // The four arcade minigames: the phone plays, the café checks the numbers it reports.
            if (action === work.kind && ['whack', 'sort', 'change', 'slide'].includes(action)) {
              const bad = () => { order.attempt++; order.lastMiss = true; fumble(order); return true; };
              let good;
              if (action === 'whack') {
                if (!Number.isInteger(value.hits) || value.hits < 0 || value.hits > 30 || !Number.isFinite(value.ms) || value.ms < 0) return false;
                good = value.hits >= order.pattern[order.step] && value.ms <= whackWindow + 500;
              } else if (action === 'sort') {
                if (!Number.isInteger(value.right) || !Number.isInteger(value.wrong) || value.right < 0 || value.right > 40 || value.wrong < 0 || value.wrong > 40) return false;
                good = value.wrong === 0 && value.right >= order.pattern[order.step];
              } else if (action === 'change') {
                if (!Number.isInteger(value.sum) || value.sum < 0 || value.sum > 99) return false;
                good = value.sum === order.pattern[order.step];
              } else {
                if (!Array.isArray(value.moves) || value.moves.length > 80 || !value.moves.every(cell => Number.isInteger(cell) && cell >= 0 && cell <= 8)) return false;
                good = slideSolved(order.pattern[0], value.moves);
              }
              if (!good) return bad();
              order.attempt++;
              order.lastMiss = false;
              if (++order.step === order.pattern.length) advance(order);
              return true;
            }
            if (action === 'decorate' && work.kind === 'decorate' && Array.isArray(value.cells) &&
                value.cells.length <= 9 && value.cells.every(cell => Number.isInteger(cell) && cell >= 0 && cell <= 8)) {
              order.attempt++;
              order.lastMiss = value.cells.length !== order.pattern.length ||
                !value.cells.every((cell, index) => cell === order.pattern[index]);
              if (order.lastMiss) fumble(order);
              else advance(order);
              return true;
            }
            const selectsIngredient = action === 'ingredient' && ['recipe', 'memory', 'whisk'].includes(work.kind);
            if ((selectsIngredient || (action === 'pack' && work.kind === 'pack')) &&
                Number.isInteger(value.choice) && value.choice >= 0 && value.choice < 4) {
              order.attempt++;
              order.lastMiss = order.pattern[order.step] !== value.choice;
              if (order.lastMiss) fumble(order);
              else if (++order.step === order.pattern.length) advance(order);
              return true;
            }
          }
        }
        if (action === 'serve' && worker.station === 'service' && order.status === 'ready') {
          const tip = (order.errors === 0 ? 2 : 0) + [0, 3, 5, 8][rank(state.upgrades, 2)];
          const specialty = order.recipe >= 3;
          const featureTip = specialty ? [0, 4, 7, 11][rank(state.upgrades, 8)] : 0;
          const critic = order.vip ? Math.round(recipe.value * (order.honor ? 1 : .5)) : 0;
          const family = order.visitor ? 4 : 0;
          const payout = recipe.value + tip + featureTip + critic + family;
          earn(payout);
          if (specialty) state.stats.specials++;
          if (order.vip) state.stats.vips = (state.stats.vips ?? 0) + 1;
          if (order.honor) state.stats.honor = true;
          if (order.visitor) state.stats.visits = (state.stats.visits ?? 0) + 1;
          state.orders = state.orders.filter(item => item !== order);
          state.hands[player] = null;
          state.stats.served++;
          if (party) {
            state.stats.servedBy ??= Array(crewSize).fill(0);
            state.stats.servedBy[player]++;
          }
          if (order.errors === 0) state.stats.flawless++;
          if (state.day >= 2) state.dishes++;
          state.served++;
          state.note = recipe.name + ' served · $' + payout + (order.honor ? ' · The guest of honor is delighted!' : critic ? ' · The critic loved it!'
            : family ? ' · ' + order.visitor + '’s family says hello!' : '');
          unlockAchievements();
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
        const reward = adoptionReward(state.day, state.upgrades) + (fosterTrait(cat.id).fee ?? 0);
        earn(reward);
        state.note = cat.name + ' went home! The adoption raised $' + reward + ' for the café.';
        addCat();
        unlockAchievements();
        if (training && state.stats.served) state.phase = 'trained';
        return true;
      }
      if (action !== 'feed' && action !== 'play') return false;
      if (!canCare(cat, action, state.time)) return false;
      cat.careAt[action] = state.time;
      const meter = action === 'feed' ? 'food' : 'joy';
      cat[meter] = Math.min(100, cat[meter] + (action === 'feed' ? 45 : 46));
      cat.trust = Math.min(3, cat.trust + (fosterTrait(cat.id).bond && cat.trust === 0 ? 2 : 1));
      state.note = action === 'feed' ? cat.name + ' enjoyed a snack.' : cat.name + ' chased the feather toy.';
      return true;
    }

    function chargeRemaining(order) {
      if (!Number.isInteger(order.chargedBy) || order.chargedBy === order.player || !Number.isFinite(order.chargedAt)) return 0;
      return Math.max(0, Math.ceil(order.chargedAt + chargeSeconds(state.upgrades, workFor(order).kind) - state.time));
    }

    function servicePuzzle(order, action, value) {
      if (workFor(order).kind !== action) return false;
      const target = order.pattern[order.step];
      let correct;
      if (action === 'orbit' && Number.isFinite(value.elapsed) && value.elapsed >= 0 && value.elapsed < orbitPeriod) {
        const window = (value.elapsed / orbitPeriod) * 8;
        const distance = Math.abs(window - target - .5);
        correct = Math.min(distance, 8 - distance) <= .65;
      } else if (action === 'balance' && Array.isArray(value.weights) && value.weights.length === 2 &&
          value.weights.every(weight => balanceWeights.includes(weight)) && value.weights[0] !== value.weights[1]) {
        correct = value.weights[0] + value.weights[1] === target;
      } else if (action === 'trail' && Array.isArray(value.cells) && value.cells.length > 1 && value.cells.length <= 16 &&
          value.cells.every(cell => Number.isInteger(cell) && cell >= 0 && cell < 16)) {
        const {path, walls} = trailMaps[order.id % trailMaps.length];
        correct = value.cells[0] === path[0] && value.cells.at(-1) === path.at(-1) &&
          value.cells.every((cell, i) => !walls.includes(cell) && (!i || adjacent(cell, value.cells[i - 1])));
      } else return false;
      order.attempt++;
      order.lastMiss = !correct;
      if (!correct) fumble(order);
      else if (action === 'trail' || ++order.step === order.pattern.length) advance(order);
      return true;
    }

    function canAdopt(cat) {
      const need = fosterTrait(cat.id).adoptAt ?? 48;
      return cat.trust === 3 && cat.food >= need && cat.joy >= need;
    }

    function canCare(cat, action, time) {
      const meter = action === 'feed' ? 'food' : 'joy';
      return cat[meter] < 88 && time - (cat.careAt[action] ?? -10) >= 4;
    }

    function snapshot() {
      const {day, cash, adopted, served, catIndex, cats, upgrades, history, phase, time, stats, dishes, endlessRecords, pace, achievements: earned, decor: placed} = state;
      const resume = phase === 'active' || phase === 'shop' ? {phase, time, stats: {...stats}, dishes,
        crew: state.crew.map(worker => ({...worker})), orders: state.orders.map(order => ({...order})),
        orderSerial: id, nextArrival} : state.resume;
      return {version: 4, day, cash, adopted: [...adopted], served, catIndex, playSeconds: state.playSeconds ?? 0, name: state.name ?? '',
        cats: cats.map(cat => ({...cat, careAt: {...cat.careAt}})), upgrades: [...upgrades], history: [...history],
        completed: phase === 'final' || (state.completed && phase === 'lobby'), resume, endlessRecords: {...endlessRecords}, pace,
        achievements: [...earned], decor: [...placed]};
    }

    // God mode only: move the save to the start of any shift, from the title screen.
    function jump(day) {
      if (!sandbox(state.pace) || party || training || state.phase !== 'lobby' || !Number.isInteger(day) ||
          day < 0 || day >= totalShifts + afterHours.length) return false;
      state.day = day;
      state.resume = null;
      state.completed = false;
      state.cash = Math.max(godCash, state.cash);
      state.history = state.history.filter(item => item.day < day);
      state.note = 'Jumped to shift ' + (day + 1) + ' · ' + shiftFor(day)[0] + '.';
      return true;
    }

    return {state, start, tick, task, canAdopt, canCare, chargeRemaining, snapshot, jump};
  }

  globalThis.oscarCafe = {difficulties, difficultyOrder, difficultyId, sandbox, godCash, totalShifts, renovations, renovationsAt, unlocksAt, availability, upgrades, stationOpen, tierDay, decorOpen,
    createCafe, readCheckpoint, menu, shifts, shiftFor, chapterFor, baseCampaignSeconds, chapters,
    expansionRecipe, partyMenus, fosterTraits, fosterTrait, kneadWindow, stackPeriod, stackTolerance, stackPosition, whackWindow, coins, slideBoard, slideSolved, decor, achievements,
    shopItems, recipeIds, goal, stations, partyGoals, partyDay, prepStation, workFor, medals, tableLimit, coatFor, adoptionReward, orbitPeriod, balanceWeights, signalNames, trailMaps};
})();
