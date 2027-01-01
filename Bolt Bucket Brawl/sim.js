'use strict';

// Rules and physics, with no DOM so node can test them.
// Each bot is one rigid body made of box and circle parts, solved with impulses. Parts that lose all
// their health break off and anything no longer bolted on becomes its own loose body.
// Units are grid cells; y points down.
(() => {
  const COLS = 7, ROWS = 5, W = 32, FLOOR = 16, GRAVITY = 24, SUB = 1 / 180, LIMIT = 30, SUDDEN = 15, HALF = .48, ROPE = 2.1;
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  // weight: how often the party box offers it (0 = never). any: may be bolted onto either bot. kind: card colour.
  const PIECES = {
    core:    {name: 'Core', hp: 170, mass: 2, weight: 0},
    frame:   {name: 'Scrap Block', kind: 'body', hp: 70, mass: 1, weight: 8, text: 'Cheap and cheerful'},
    armor:   {name: 'Fridge Door', kind: 'body', hp: 200, mass: 2.4, weight: 5, text: 'Tough but heavy'},
    wheel:   {name: 'Wheel', kind: 'move', hp: 80, mass: 1.1, r: .5, weight: 8, speed: 10, text: 'Your stick steers yours'},
    monster: {name: 'Monster Tyre', kind: 'move', hp: 150, mass: 2, r: .72, weight: 4, speed: 9, text: 'Big grip, big shove'},
    slick:   {name: 'Racing Slick', kind: 'move', hp: 80, mass: .7, r: .46, weight: 4, speed: 16, text: 'Stupid fast. Pops easily'},
    studded: {name: 'Studded Tyre', kind: 'move', hp: 140, mass: 1.6, r: .55, weight: 4, speed: 10, text: 'Grips ice and chews what it touches'},
    glasscannon: {name: 'Glass Cannon', kind: 'weapon', hp: 12, mass: .9, turns: true, aim: true, fire: 4, weight: 3, text: 'FIRE: four wild missiles. Very breakable'},
    missile: {name: 'Missile', hp: 9999, mass: .5, r: .24, weight: 0},
    rocket:  {name: 'Soda Rocket', kind: 'move', hp: 95, mass: .8, turns: true, fire: 3.5, weight: 5, text: 'FIRE: thrust, arrow = where you go'},
    balloon: {name: 'Balloon', kind: 'move', hp: 70, mass: .3, r: .48, weight: 3, text: 'Floaty. Pops easily'},
    spike:   {name: 'Spike', kind: 'weapon', hp: 75, mass: 1, turns: true, weight: 6, text: 'Nasty when rammed, point first'},
    saw:     {name: 'Pizza Saw', kind: 'weapon', hp: 60, mass: 1.2, turns: true, weight: 4, text: 'Chews whatever it faces'},
    glove:   {name: 'Boxing Glove', kind: 'weapon', hp: 70, mass: 1.2, turns: true, fire: 2.5, weight: 4, text: 'FIRE: long-range punch'},
    flipper: {name: 'Toaster Flipper', kind: 'weapon', hp: 80, mass: 1.2, turns: true, fire: 3, weight: 4, text: 'FIRE: fling them skyward'},
    hammer:  {name: 'Big Mallet', kind: 'weapon', hp: 80, mass: 1.6, turns: true, fire: 2.8, weight: 4, text: 'FIRE: squash from above'},
    flail:   {name: 'Wrecking Ball', kind: 'weapon', hp: 90, mass: 1, fire: 3, weight: 3, text: 'Swings free. FIRE: fling it'},
    magnet:  {name: 'Fridge Magnet', kind: 'weapon', hp: 120, mass: 1.5, weight: 2, text: 'Drags the enemy closer'},
    bomb:    {name: 'Bad Idea', kind: 'junk', hp: 25, mass: 1, r: .45, any: true, weight: 3, text: 'Explodes! Either bot'},
    anvil:   {name: 'Anvil', kind: 'junk', hp: 90, mass: 7, any: true, weight: 2, text: 'So heavy. Either bot'},
    chicken: {name: 'Chicken', kind: 'junk', hp: 30, mass: .6, r: .45, any: true, weight: 3, text: 'Bwak. Does nothing. Either bot'},
    wrench:  {name: 'Wrench', kind: 'junk', hp: 0, mass: 0, any: true, weight: 4, text: 'Yank a part off either bot'},
    cannon:  {name: 'Potato Cannon', kind: 'weapon', hp: 80, mass: 1.8, turns: true, aim: true, fire: 5.5, weight: 4, text: 'FIRE: a hot potato that sticks, then blows'},
    harpoon: {name: 'Grappling Plunger', kind: 'weapon', hp: 100, mass: 1.1, turns: true, aim: true, fire: 4, weight: 3, text: 'FIRE: stick them and reel them in'},
    zapper:  {name: 'Bug Zapper', kind: 'weapon', hp: 60, mass: 1, fire: 4.5, weight: 3, text: 'FIRE: lightning that jumps from part to part'},
    fan:     {name: 'Box Fan', kind: 'weapon', hp: 60, mass: 1, turns: true, weight: 3, text: 'Always blowing them away'},
    spring:  {name: 'Pogo Spring', kind: 'move', hp: 140, mass: .9, fire: 2.5, weight: 4, text: 'FIRE: your whole bot jumps'},
    bumper:  {name: 'Pinball Bumper', kind: 'body', hp: 140, mass: 1.2, r: .5, weight: 4, text: 'Boing! Flings whatever hits it'},
    shield:  {name: 'Pot Lid', kind: 'body', hp: 90, mass: 1.1, fire: 7, weight: 3, text: 'FIRE: bot is invincible briefly'},
    toolkit: {name: 'Toolbox', kind: 'body', hp: 70, mass: 1.3, weight: 3, text: 'Mends the parts around it'},
    drill:   {name: 'Power Drill', kind: 'weapon', hp: 65, mass: 1.4, turns: true, fire: 4, weight: 3, text: 'FIRE: lunge in and bore through armour'},
    cactus:  {name: 'Cactus', kind: 'body', hp: 110, mass: 1.3, weight: 3, text: 'Hurts to touch, from any side'},
    flamer:  {name: 'Flamethrower', kind: 'weapon', hp: 60, mass: 1.3, turns: true, aim: true, fire: 4, weight: 3, text: 'FIRE: toast whatever is in front'},
    laser:   {name: 'Death Ray', kind: 'weapon', hp: 55, mass: 1.2, turns: true, aim: true, fire: 5, weight: 2, text: 'FIRE: burns everything in a straight line'},
    boombox: {name: 'Boom Box', kind: 'weapon', hp: 80, mass: 1.4, fire: 6, weight: 3, text: 'FIRE: blast everyone nearby away'},
    propeller: {name: 'Propeller Hat', kind: 'move', hp: 120, mass: .5, fire: 4.5, weight: 3, text: 'FIRE: hover over the trouble'},
    mine:    {name: 'Mine Layer', kind: 'weapon', hp: 75, mass: 1.3, turns: true, fire: 5, weight: 3, text: 'FIRE: drop a bomb that waits'},
    battery: {name: 'Battery Pack', kind: 'body', hp: 140, mass: 1.2, weight: 3, text: 'All your bot\'s gadgets recharge faster'},
    bees:    {name: 'Angry Beehive', kind: 'weapon', hp: 60, mass: 1, fire: 6, weight: 3, text: 'FIRE: release the bees'},
    disco:   {name: 'Disco Ball', kind: 'weapon', hp: 55, mass: 1, fire: 6, weight: 3, text: 'FIRE: they dance, and can\'t use gadgets'},
    blackhole: {name: 'Pocket Black Hole', kind: 'weapon', hp: 70, mass: 1.5, fire: 11.5, weight: 3, text: 'FIRE: opens a hole that swallows them'},
    flip:    {name: 'Upside-Down Button', kind: 'weapon', hp: 60, mass: 1, fire: 8, weight: 3, text: 'FIRE: enemies fall upward'},
    swap:    {name: 'Swap-o-Tron', kind: 'move', hp: 65, mass: 1.2, fire: 9, weight: 3, text: 'FIRE: trade places with the enemy'},
    duck:    {name: 'Duck Call', kind: 'weapon', hp: 60, mass: 1, fire: 11, weight: 3, text: 'FIRE: a giant duck falls on them'},
    raccoon: {name: 'Trash Panda', kind: 'weapon', hp: 70, mass: 1.1, fire: 12, weight: 3, text: 'FIRE: rips a part off the enemy'},
    popcorn: {name: 'Popcorn Popper', kind: 'weapon', hp: 65, mass: 1.3, turns: true, fire: 3, weight: 4, text: 'FIRE: a spray of hot kernels'},
    banana:  {name: 'Banana-rang', kind: 'weapon', hp: 60, mass: .9, turns: true, aim: true, fire: 3, weight: 3, text: 'FIRE: flies out, then comes back'},
    bowling: {name: 'Bowling Cannon', kind: 'weapon', hp: 90, mass: 2.2, turns: true, aim: true, fire: 7, weight: 3, text: 'FIRE: a huge ball bowls them over'},
    freezer: {name: 'Freeze Ray', kind: 'weapon', hp: 60, mass: 1.2, turns: true, aim: true, fire: 4, weight: 3, text: 'FIRE: freezes whoever it hits'},
    firework: {name: 'Firework Tube', kind: 'weapon', hp: 55, mass: 1.1, turns: true, aim: true, fire: 6.5, weight: 3, text: 'FIRE: straps a rocket to them. Up they go!'},
    // Everything else.
    glue:    {name: 'Glue Pot', kind: 'body', hp: 100, mass: 1.1, weight: 3, text: 'Whatever touches it gets stuck to you'},
    butter:  {name: 'Stick of Butter', kind: 'weapon', hp: 55, mass: .9, fire: 6, weight: 3, text: 'FIRE: their wheels just slip'},
    pinata:  {name: 'Pi\u00f1ata', kind: 'body', hp: 45, mass: 1, weight: 3, text: 'Burst it: candy mends you, stings them'},
    clock:   {name: 'Alarm Clock', kind: 'body', hp: 130, mass: 1.1, fire: 7, weight: 3, text: 'FIRE: jump back to two seconds ago'},
    fangs:   {name: 'Vampire Teeth', kind: 'weapon', hp: 75, mass: 1, weight: 3, text: 'Bites on touch and heals your core'},
    goose:   {name: 'Goose Crate', kind: 'weapon', hp: 70, mass: 1.2, fire: 9, weight: 3, text: 'FIRE: release the goose'},
    jackhammer: {name: 'Jackhammer', kind: 'weapon', hp: 80, mass: 1.7, fire: 8, weight: 3, text: 'FIRE: quake! Grounded foes go flying'},
    cloud:   {name: 'Pet Storm Cloud', kind: 'weapon', hp: 55, mass: .7, fire: 8, weight: 3, text: 'FIRE: three bolts from above'},
    ghost:   {name: 'Bedsheet Ghost', kind: 'body', hp: 60, mass: .6, fire: 8, weight: 3, text: 'FIRE: drive right through them, haunting'},
    reverse: {name: 'Reverse Card', kind: 'body', hp: 70, mass: .8, fire: 11, weight: 3, text: 'FIRE: your damage goes back to them'},
    // ---- Common ----
    mattress: {name: 'Old Mattress', kind: 'body', hp: 70, mass: 0.9, weight: 3, text: 'Softens crashes for it and its neighbours'},
    bubblewrap: {name: 'Bubble Wrap', kind: 'body', hp: 15, mass: 0.6, weight: 3, text: 'Six bubbles soak six hits'},
    trolley: {name: 'Wonky Trolley Wheel', kind: 'move', hp: 170, mass: 1, weight: 4, r: .5, speed: 13, text: 'Quick and strong. Veers when it squeaks'},
    umbrella: {name: 'Umbrella', kind: 'body', hp: 220, mass: 1.1, weight: 3, text: 'Fall slowly. Sky junk bounces off'},
    stabiliser: {name: 'Training Wheels', kind: 'move', hp: 220, mass: 1.8, weight: 3, r: .32, text: 'Keeps your bot the right way up'},
    paintballoon: {name: 'Paint Balloon', kind: 'weapon', hp: 60, mass: 0.8, weight: 4, turns: true, aim: true, fire: 4, text: 'FIRE: painted parts take 50% more'},
    lunch: {name: 'Packed Lunch', kind: 'body', hp: 80, mass: 0.8, weight: 3, fire: 1, once: true, text: 'FIRE once: your core eats, +60 health'},
    whoopee: {name: 'Whoopee Cushion', kind: 'body', hp: 90, mass: 0.6, weight: 3, text: 'Ram it: a stink that slows them'},
    parkingboot: {name: 'Parking Boot', kind: 'junk', hp: 90, mass: 1.4, weight: 3, any: true, text: 'Clamps touching wheels. Either bot'},
    boatanchor: {name: 'Boat Anchor', kind: 'move', hp: 150, mass: 2.2, weight: 3, fire: 5, text: 'FIRE: nothing can move your bot'},
    gnome: {name: 'Garden Gnome', kind: 'body', hp: 130, mass: 0.9, weight: 3, text: 'Enemy gadgets go for him first'},
    extinguisher: {name: 'Fire Extinguisher', kind: 'body', hp: 90, mass: 1, weight: 3, fire: 6, text: 'FIRE: washes every bad effect off'},
    sandbag: {name: 'Leaky Sandbag', kind: 'body', hp: 190, mass: 6, weight: 3, text: 'Very heavy, then leaks to nothing'},
    tape: {name: 'Duct Tape', kind: 'body', hp: 150, mass: 0.5, weight: 3, text: 'Saves one neighbour from breaking'},
    // ---- Rare ----
    crate: {name: 'Mystery Crate', kind: 'body', hp: 80, mass: 1, weight: 3, text: 'Bursts into a random part'},
    airhorn: {name: 'Air Horn', kind: 'weapon', hp: 65, mass: 0.8, weight: 3, fire: 8, text: 'FIRE: they panic and steer backwards'},
    hamster: {name: 'Hamster Wheel', kind: 'move', hp: 110, mass: 1.2, weight: 4, r: .62, speed: 8, text: 'Faster the longer it rolls one way'},
    racket: {name: 'Tennis Racket', kind: 'weapon', hp: 150, mass: 0.9, weight: 3, turns: true, fire: 2.5, text: 'FIRE: swat shots back at them'},
    espresso: {name: 'Double Espresso', kind: 'move', hp: 70, mass: 0.6, weight: 3, fire: 6, text: 'FIRE: wheels go wild, then crash'},
    mousetrap: {name: 'Giant Mousetrap', kind: 'weapon', hp: 100, mass: 1.2, weight: 3, text: 'Snaps the first thing that touches it'},
    vacuum: {name: 'Angry Vacuum', kind: 'weapon', hp: 90, mass: 1.3, weight: 3, turns: true, aim: true, fire: 4, text: 'Eats shots. FIRE: spits them back'},
    sock: {name: 'Woolly Sock', kind: 'weapon', hp: 70, mass: 0.5, weight: 3, text: 'Drive to charge, then zap on touch'},
    trampoline: {name: 'Trampoline', kind: 'move', hp: 80, mass: 1, weight: 3, fire: 8, text: 'FIRE: a floor pad that bounces all'},
    recycler: {name: 'Recycling Bin', kind: 'body', hp: 110, mass: 1.1, weight: 3, text: 'Anything breaking nearby mends you'},
    pepper: {name: 'Pepper Shaker', kind: 'weapon', hp: 65, mass: 0.8, weight: 3, fire: 8, text: 'FIRE: sneezes waste their gadgets'},
    ejector: {name: 'Ejector Seat', kind: 'move', hp: 90, mass: 1, weight: 3, text: 'Flings you clear when your core is low'},
    windup: {name: 'Wind-Up Key', kind: 'move', hp: 80, mass: 0.7, weight: 3, fire: 2, text: 'FIRE: dash. Wait longer, go further'},
    kickme: {name: 'Kick Me Sign', kind: 'junk', hp: 60, mass: 0.3, weight: 3, any: true, text: 'Gets knocked twice as far. Either bot'},
    dice: {name: 'Novelty Dice', kind: 'weapon', hp: 70, mass: 0.7, weight: 3, fire: 5, text: 'FIRE: roll it. 1 hurts, 6 is huge'},
    // ---- Epic ----
    gum: {name: 'Bubble Gum', kind: 'body', hp: 130, mass: 0.5, weight: 3, fire: 5, text: 'FIRE: sticks your last lost part back'},
    helium: {name: 'Helium Hose', kind: 'weapon', hp: 70, mass: 0.9, weight: 3, turns: true, aim: true, fire: 6, text: 'FIRE: make them light and squeaky'},
    voodoo: {name: 'Voodoo Doll', kind: 'weapon', hp: 60, mass: 0.5, weight: 3, fire: 6, text: 'FIRE: their hits reach their core'},
    present: {name: 'Ticking Present', kind: 'weapon', hp: 80, mass: 1, weight: 3, turns: true, aim: true, fire: 7, text: 'FIRE: a bomb that passes on by touch'},
    bricks: {name: 'Brick Layer', kind: 'body', hp: 120, mass: 1.6, weight: 3, turns: true, fire: 8, text: 'FIRE: build a wall in front'},
    snowglobe: {name: 'Snow Globe', kind: 'weapon', hp: 70, mass: 0.9, weight: 3, fire: 10, text: 'FIRE: arena turns icy or moony'},
    opera: {name: 'Opera Singer', kind: 'weapon', hp: 80, mass: 1.3, weight: 3, fire: 7, text: 'FIRE: shatters badly hurt parts'},
    piggy: {name: 'Piggy Bank', kind: 'weapon', hp: 90, mass: 1.2, weight: 3, turns: true, aim: true, fire: 5, text: 'FIRE: spend damage dealt as coins'},
    dryer: {name: 'Tumble Dryer', kind: 'move', hp: 130, mass: 1.4, weight: 3, fire: 6, text: 'FIRE: spin! Your edges hit hard'},
    porcupine: {name: 'Porcupine', kind: 'body', hp: 160, mass: 1.1, weight: 3, text: 'Shoots quills as it gets hurt'},
    treadmill: {name: 'Runaway Treadmill', kind: 'move', hp: 160, mass: 1.3, weight: 3, turns: true, fire: 6, text: 'FIRE: a belt that carries everyone'},
    crashdummy: {name: 'Crash Test Dummy', kind: 'body', hp: 160, mass: 1.2, weight: 3, text: 'Takes half the hits on your core'},
    jackbox: {name: 'Jack-in-the-Box', kind: 'weapon', hp: 90, mass: 1.1, weight: 3, text: 'Pops out at them when it feels like it'},
    // ---- Legendary ----
    copier: {name: 'Photocopier', kind: 'weapon', hp: 90, mass: 1.5, weight: 3, fire: 9, text: 'FIRE: their last gadget, but yours'},
    portals: {name: 'Pair of Portals', kind: 'move', hp: 180, mass: 0.9, weight: 3, fire: 6, text: 'FIRE: a door behind them'},
    cat: {name: 'Nine Lives Cat', kind: 'body', hp: 80, mass: 0.7, weight: 3, text: 'Your core comes back once'},
    remote: {name: 'Stolen Remote', kind: 'weapon', hp: 140, mass: 0.5, weight: 3, fire: 6, text: 'FIRE: your stick drives them'},
    wand: {name: 'Magic Wand', kind: 'weapon', hp: 60, mass: 0.5, weight: 3, fire: 5, text: 'FIRE: their gadget is now a chicken'},
    pausebutton: {name: 'Pause Button', kind: 'weapon', hp: 160, mass: 0.8, weight: 3, fire: 7, text: 'FIRE: everything else freezes in time'},
    scales: {name: 'Scales of Justice', kind: 'weapon', hp: 170, mass: 1, weight: 3, fire: 1, once: true, text: 'FIRE once: core health evens out'},
    redbutton: {name: 'Big Red Button', kind: 'weapon', hp: 70, mass: 0.9, weight: 3, fire: 1, once: true, text: 'FIRE once: DO NOT PRESS'},
    // Things the parts above throw or leave behind.
    splat:   {name: 'Paint', hp: 9999, mass: .6, r: .3, weight: 0},
    gas:     {name: 'Helium', hp: 9999, mass: .3, r: .32, weight: 0},
    gift:    {name: 'Present', hp: 9999, mass: .9, r: .36, weight: 0},
    coin:    {name: 'Coin', hp: 9999, mass: .5, r: .22, weight: 0},
    junk:    {name: 'Junk', hp: 9999, mass: .6, r: .24, weight: 0},
    quill:   {name: 'Quill', hp: 9999, mass: .2, r: .16, weight: 0},
    brick:   {name: 'Brick', hp: 60, mass: 2, weight: 0},
    kernel:  {name: 'Kernel', hp: 9999, mass: .25, r: .2, weight: 0},
    nana:    {name: 'Banana', hp: 9999, mass: .9, r: .4, weight: 0},
    bowl:    {name: 'Bowling Ball', hp: 9999, mass: 4, r: .62, weight: 0},
    skyrocket: {name: 'Rocket', hp: 9999, mass: .8, r: .3, weight: 0},
    honker:  {name: 'Goose', hp: 9999, mass: 1.6, r: .5, weight: 0},
    bigduck: {name: 'Giant Duck', hp: 9999, mass: 6, r: 1.3, weight: 0},
    trap:    {name: 'Mine', hp: 9999, mass: 1.5, r: .34, weight: 0},
    shot:    {name: 'Spud', hp: 9999, mass: 1.4, r: .34, weight: 0},
    beach:   {name: 'Beach Ball', hp: 9999, mass: 2.5, r: 1.4, weight: 0},
    ball:    {name: 'Ball', hp: 9999, mass: 2, r: .55, weight: 0},
  };

  // gravity and grip scale the world; statics are fixed circles [x, y, r]; floor is the solid stretch.
  const ARENAS = {
    yard:    {name: 'Junkyard', text: 'Flat and fair'},
    moon:    {name: 'The Moon', text: 'Low gravity. Big air.', gravity: .42},
    ice:     {name: 'Ice Rink', text: 'No grip. No brakes.', grip: .22},
    hill:    {name: 'Mount Scrap', text: 'A hill in the middle', statics: [[16, 20.6, 7]]},
    pinball: {name: 'Pinball Alley', text: 'Bouncy bumpers', statics: [[10, 12.6, .9], [16, 11.5, 1.1], [22, 12.6, .9]], bouncy: true},
    sumo:    {name: 'Lava Sumo', text: 'Fall off and melt', floor: [6, 26]},
  };
  const CHAOS = {
    meteors:  {name: 'Meteor Shower', text: 'Watch the sky'},
    chickens: {name: 'Chicken Rain', text: 'Bwak bwak bwak'},
    beach:    {name: 'Beach Ball', text: 'Big. Round. Rude.'},
    turbo:    {name: 'Turbo Fuel', text: 'Everything drives way faster'},
    glass:    {name: 'Glass Bots', text: 'Double damage'},
  };
  // Boss blueprints, front (left) first. hp multiplies every part; core multiplies the core again.
  const CODES = {C: 'core', W: 'wheel', M: 'monster', S: 'saw', P: 'spike', A: 'armor', F: 'frame', G: 'glove', H: 'hammer', L: 'flail', N: 'cannon', B: 'bumper', Z: 'zapper', T: 'toolkit', D: 'shield'};
  const BOSSES = [
    {name: 'THE LAWNMOWER', hp: 1, core: 1.2, rows: ['.......', '.......', '.......', 'SFFCFF.', 'SW.W.W.']},
    {name: 'SIR CHONKALOT', hp: .95, core: 1.3, rows: ['.......', '...H...', '.GFCFF.', 'BAFFFAF', '.M.W.W.']},
    {name: 'THE OVERCOMPENSATOR', hp: 1.15, core: 1.6, rows: ['.......', '.N.L.D.', 'PFACAF.', 'SAFTAF.', '.M.W.M.']},
  ];
  function bossGrid(n) {
    return BOSSES[n].rows.flatMap(row => [...row].map(code => CODES[code] ? {type: CODES[code], dir: 2, owner: 'boss'} : null));
  }

  // Every part has one fixed rarity; rarer parts are stranger and stronger, and turn up less.
  const TIERS = [
    {name: 'Common', odds: 52},
    {name: 'Rare', odds: 28},
    {name: 'Epic', odds: 14},
    {name: 'Legendary', odds: 6},
  ];
  ['frame armor wheel spike rocket balloon chicken wrench spring glove fan mattress bubblewrap trolley umbrella stabiliser paintballoon lunch whoopee parkingboot boatanchor gnome extinguisher sandbag tape',
    'monster saw flipper hammer shield bumper toolkit cactus battery bomb magnet propeller popcorn glue butter pinata clock slick studded crate airhorn hamster racket espresso mousetrap vacuum sock trampoline recycler pepper ejector windup kickme dice',
    'flail anvil cannon harpoon zapper flamer drill mine boombox bees disco banana bowling fangs goose jackhammer freezer firework glasscannon gum helium voodoo present bricks snowglobe opera piggy dryer porcupine treadmill crashdummy jackbox',
    'laser blackhole flip swap duck raccoon cloud ghost reverse copier portals cat remote wand pausebutton scales redbutton'].forEach((ids, tier) => { for (const id of ids.split(' ')) PIECES[id].tier = tier; });

  // How hard each part hits, out of five; parts not listed don't.
  const PUNCH = {monster: 1, rocket: 1, spike: 4, saw: 4, glove: 2, flipper: 1, hammer: 5, flail: 4, bomb: 5, anvil: 1, cannon: 3, harpoon: 2, zapper: 3, bumper: 1, drill: 4, cactus: 2, flamer: 3, laser: 4, boombox: 1, mine: 3, bees: 3, blackhole: 4, flip: 3, duck: 5, raccoon: 4,
    popcorn: 3, banana: 3, bowling: 5, freezer: 2, firework: 3, glue: 1, pinata: 2, fangs: 3, goose: 3, jackhammer: 4, cloud: 4, reverse: 2, studded: 2, glasscannon: 5,
    paintballoon: 1, mousetrap: 3, voodoo: 1, snowglobe: 1, vacuum: 2, sock: 3, dice: 3, present: 4, piggy: 3, porcupine: 2, opera: 3, jackbox: 3, dryer: 3};
  // How hard each part hits, in words, for the draft.
  const HITS = {spike: 'Ram damage x4.5', saw: '70 damage a second', drill: '45 a second, 120 on armour', glove: '16 a punch', flipper: '8 a fling', hammer: '34 a swing',
    flail: 'Heavy swinging hits', bomb: '85 blast', cannon: '20 blast, on a fuse', harpoon: '10, then reels', zapper: '18 to up to 4 parts', flamer: '26 damage a second', laser: '24 down the line',
    boombox: '7 and a big shove', mine: '50 blast', popcorn: '9 a kernel, 5 kernels', banana: 'Hits out and back', bowling: 'Very heavy hit', freezer: '14 and a 1.6s freeze',
    firework: '16 blast, after lift-off', glasscannon: '30 blast, 4 missiles', cactus: '24 damage a second', studded: '35 damage a second', fangs: '34 a second, heals 20',
    cloud: '22 a bolt, 3 bolts', paintballoon: 'Paint: +50% damage taken', mousetrap: '30 a snap', voodoo: '10 a pin', wand: '30 a zap', snowglobe: '8 a rattle', vacuum: '12 a lump', sock: 'Up to 40 a zap', dice: '18 to 60', present: '50 blast', piggy: 'Up to 60 in coins', porcupine: '10 a quill', opera: 'Finishes parts under 35%', jackbox: '40 a pop', dryer: 'Spinning edges hit x3', jackhammer: '9 to every grounded part', pinata: '20 sting, heals 25', raccoon: 'Tears off a part', blackhole: '20 damage a second', goose: 'Pecks on every hop', bees: '5 a second to all'};
  // A super rare part: more health, double damage and reload, plus its own madness in the fight.
  const toughness = (type, boosted) => boosted ? PIECES[type].kind === 'body' ? 3 : 2 : 1;
  const VOLLEY = ['cannon', 'popcorn', 'banana', 'bowling', 'firework', 'glasscannon', 'goose', 'mine', 'duck'];

  // Quick facts for the draft: bars out of five, the numbers behind them and how it is used.
  function stats(type, boosted = false) {
    const spec = PIECES[type], bar = n => Math.max(0, Math.min(5, Math.round(n)));
    if (type === 'wrench') return {bars: [], facts: [boosted ? 'Yanks a whole chunk' : 'Yanks one part'], use: 'Used once while building', hp: 0};
    const hp = spec.hp * toughness(type, boosted), reload = spec.fire && +(spec.fire / (boosted ? 2 : 1)).toFixed(1);
    const bars = [['Tough', Math.max(1, bar(hp / 40))], ['Punch', bar((PUNCH[type] ?? 0) * (boosted ? 2 : 1))], ['Weight', Math.max(1, bar(spec.mass / 1.2))]];
    const facts = [`${hp} HP  ·  ${spec.mass} kg`, ...spec.speed ? [`Speed ${+(spec.speed * (boosted ? 1.35 : 1)).toFixed(1)}`] : [],
      ...HITS[type] ? [HITS[type] + (boosted ? '  (x2!)' : '')] : [], ...boosted && VOLLEY.includes(type) ? ['Fires three at once'] : []];
    return {bars, facts, hp, use: spec.once ? boosted ? 'Your button, twice a fight' : 'Your button, once a fight' : spec.fire ? `Your button, every ${reload}s` : 'Works by itself'};
  }

  const at = (x, y) => y * COLS + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

  function newGrid(team) {
    const grid = Array(COLS * ROWS).fill(null), dir = team ? 2 : 0;
    const put = (x, y, type) => { grid[at(x, y)] = {type, dir, owner: null}; };
    put(3, 3, 'core'); put(2, 3, 'frame'); put(4, 3, 'frame'); put(2, 4, 'wheel'); put(4, 4, 'wheel');
    return grid;
  }

  function canPlace(grid, x, y, type) {
    if (!inside(x, y)) return false;
    const cell = grid[at(x, y)];
    if (type === 'wrench') return Boolean(cell) && cell.type !== 'core';
    return !cell && DIRS.some(([dx, dy]) => inside(x + dx, y + dy) && grid[at(x + dx, y + dy)]);
  }

  // Cells no longer bolted to the core fall off.
  function prune(grid) {
    const start = grid.findIndex(c => c?.type === 'core'), seen = new Set([start]), queue = [start];
    while (queue.length) {
      const i = queue.pop(), x = i % COLS, y = Math.floor(i / COLS);
      for (const [dx, dy] of DIRS) {
        const j = at(x + dx, y + dy);
        if (inside(x + dx, y + dy) && grid[j] && !seen.has(j)) { seen.add(j); queue.push(j); }
      }
    }
    grid.forEach((c, i) => { if (c && !seen.has(i)) grid[i] = null; });
  }

  // key: which controller button (0 A, 1 B, 2 X, 3 Y) fires the gadget.
  // Hits up to n random parts; the core stays. A part that holds others on can be hit too, a quarter as often,
  // and whatever hung from it falls off with it (listed in its `fell`).
  function wear(grid, n, random = Math.random) {
    const lost = [], spot = i => ({x: i % COLS, y: Math.floor(i / COLS), type: grid[i].type});
    while (lost.length < n) {
      const hits = grid.map((c, i) => {
        if (!c || c.type === 'core') return null;
        const rest = [...grid];
        rest[i] = null;
        prune(rest);
        const fell = grid.map((d, j) => j).filter(j => j !== i && grid[j] && !rest[j]);
        return {i, fell, weight: fell.length ? .25 : 1};
      }).filter(Boolean);
      if (!hits.length) break;
      let left = random() * hits.reduce((sum, h) => sum + h.weight, 0);
      const hit = hits.find(h => (left -= h.weight) < 0) ?? hits.at(-1);
      lost.push({...spot(hit.i), fell: hit.fell.map(spot)});
      for (const j of [hit.i, ...hit.fell]) grid[j] = null;
    }
    return lost;
  }

  // A bot moved to the other side of the arena turns round: left and right swap, up and down stay.
  const mirror = grid => grid.map((c, i) => {
    const other = grid[i - i % COLS + COLS - 1 - i % COLS];
    return other && {...other, dir: other.dir % 2 ? other.dir : 2 - other.dir};
  });

  function place(grid, x, y, type, dir = 0, owner = null, key = 0, boosted = false) {
    if (!canPlace(grid, x, y, type)) return false;
    if (type === 'wrench') {
      for (const [dx, dy] of [[0, 0], ...boosted ? DIRS : []]) if (inside(x + dx, y + dy) && grid[at(x + dx, y + dy)]?.type !== 'core') grid[at(x + dx, y + dy)] = null;
      prune(grid);
    }
    else grid[at(x, y)] = {type, dir, owner, key, tier: PIECES[type].tier, ...boosted && {super: true}};
    return true;
  }

  // `luck` (0 and up) shifts the odds towards the rarer tiers; `off` is the set of parts switched out of the party box.
  function deal(count, random = Math.random, luck = 0, off = new Set(), superChance = 0) {
    const bagsFor = skip => TIERS.map((t, tier) => Object.entries(PIECES).flatMap(([id, p]) => p.tier === tier && !skip.has(id) ? Array(p.weight).fill(id) : []));
    let bags = bagsFor(off);
    if (!bags.some(bag => bag.length)) bags = bagsFor(new Set());   // everything off would leave nothing to draft
    const odds = TIERS.map((t, i) => bags[i].length ? t.odds * (1 + luck * i * .25) : 0);
    const sum = odds.reduce((total, n) => total + n, 0);
    const box = Array.from({length: count}, () => {
      let left = random() * sum;
      const bag = bags[Math.max(0, odds.findIndex(n => (left -= n) < 0))];
      return bag[Math.floor(random() * bag.length)];
    });
    // Always something sensible to take, unless it has been switched off.
    ['wheel', 'frame'].forEach((type, i) => { if (count > 1 && !off.has(type)) box[i] = type; });
    const lucky = random() < superChance ? Math.floor(random() * count) : -1;
    return box.map((type, i) => ({type, tier: PIECES[type].tier, ...i === lucky && {super: true}}));
  }

  // ---------- bodies ----------
  const makePart = (type, team, more) => {
    const spec = PIECES[type];
    return {type, team, dir: 0, owner: null, gx: 0, gy: 0, lx: 0, ly: 0, x: 0, y: 0, m: spec.mass, m0: spec.mass, r: spec.r ?? HALF, round: spec.r !== undefined,
      hp: spec.hp, max: spec.hp, tier: spec.tier ?? 0, boost: 1, ready: 0, thrust: 0, hurt: 0, swung: -9, ground: 0, spin: 0, ...more};
  };

  // Recentres a body on its parts' centre of mass, keeping every part where it is.
  function weigh(body) {
    let mass = 0, cx = 0, cy = 0;
    for (const p of body.parts) { mass += p.m; cx += p.lx * p.m; cy += p.ly * p.m; }
    cx /= mass; cy /= mass;
    const c = Math.cos(body.a), s = Math.sin(body.a), rx = cx * c - cy * s, ry = cx * s + cy * c;
    body.x += rx; body.y += ry;
    body.vx -= body.w * ry; body.vy += body.w * rx;
    let inertia = 0;
    for (const p of body.parts) { p.lx -= cx; p.ly -= cy; p.body = body; inertia += p.m * (p.lx * p.lx + p.ly * p.ly + 1 / 6); }
    body.mass = mass; body.im = body.fixed ? 0 : 1 / mass; body.ii = body.fixed ? 0 : 1 / inertia;
    // Things a whole bot has because one of its parts does.
    const worn = (type, strong, plain) => body.parts.reduce((most, p) => p.type === type && p.hp > 0 ? Math.max(most, p.super ? strong : plain) : most, 0);
    body.kick = worn('kickme', 3, 2); body.brolly = worn('umbrella', 2, 1); body.stab = worn('stabiliser', 2, 1);
    pose(body);
  }

  function pose(body) {
    const c = Math.cos(body.a), s = Math.sin(body.a);
    body.c = c; body.s = s;
    for (const p of body.parts) { p.x = body.x + p.lx * c - p.ly * s; p.y = body.y + p.lx * s + p.ly * c; }
  }

  const makeBody = (parts, more) => ({x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0, parts, main: false, team: parts[0].team, ...more});

  // Force-and-distance in one: change the velocity of whatever is at (x, y) on a body.
  function impulse(body, x, y, jx, jy) {
    if (body.kick && Math.hypot(jx, jy) * body.im > 1.5) { jx *= body.kick; jy *= body.kick; }
    body.vx += jx * body.im; body.vy += jy * body.im;
    body.w += ((x - body.x) * jy - (y - body.y) * jx) * body.ii;
  }

  // ---------- the fight ----------
  // One grid per machine. options: arena, chaos, sides (who is allied with whom), per-machine hp / core multipliers.
  // In the fight, a part's `team` is its machine and sides[team] is the alliance it fights for.
  function createFight(grids, options = {}) {
    const arena = ARENAS[options.arena ?? 'yard'], n = grids.length, w = n > 2 ? 48 : W, k = w / W;
    const sumo = options.arena === 'sumo';
    const state = {fan: options.fan ?? 1, time: 0, owed: 0, parts: [], bodies: [], ropes: [], w, walls: sumo ? [-4, w + 4] : [0, w], wallSpeed: 0, winner: null, over: false, events: [], dealt: {},
      power: 1, sides: options.sides ?? grids.map((grid, i) => i), opening: [], zones: [], lost: grids.map(() => []), taken: grids.map(() => 0), last: {},
      arena: options.arena ?? 'yard', chaos: options.chaos ?? null, gravity: GRAVITY * (arena.gravity ?? 1), grip: arena.grip ?? 1,
      floor: arena.floor ? [arena.floor[0], w - arena.floor[0]] : [-9, w + 9], random: options.random ?? Math.random, drop: 2,
      statics: (arena.statics ?? []).map(([x, y, r]) => ({x: x * k, y, r, round: true, bouncy: arena.bouncy}))};
    state.cores = [];
    state.total = [];
    grids.forEach((grid, team) => {
      // The first half of the machines line up on the left, the rest on the right, outermost first and last.
      const right = team >= n / 2, rank = right ? n - 1 - team : team;
      const used = grid.map((c, i) => c ? i : null).filter(i => i !== null);
      const columns = used.map(i => i % COLS);
      const margin = (sumo ? 7 : 2) + rank * (sumo ? 8 : 10);
      const left = right ? w - margin - Math.max(...columns) : margin - Math.min(...columns);
      const top = FLOOR - Math.max(...used.map(i => Math.floor(i / COLS) + (PIECES[grid[i].type].r ?? HALF)));
      const parts = used.map(i => {
        const cell = grid[i], gx = i % COLS, gy = Math.floor(i / COLS);
        // A Mystery Crate turns into something else for this fight only; the bench keeps the crate.
        let type = cell.type;
        if (type === 'crate') {
          const pool = Object.keys(PIECES).filter(id => PIECES[id].weight && PIECES[id].kind !== 'junk' && id !== 'crate' && id !== 'flail' && (cell.super ? PIECES[id].tier >= 2 : PIECES[id].tier < 3));
          type = pool[Math.floor(state.random() * pool.length)];
        }
        const part = makePart(type, team, {...cell.super && {super: true, boost: 2, m: PIECES[type].mass * (type === 'anvil' ? 2.5 : 1)}, dir: cell.dir, key: cell.key ?? 0, owner: cell.owner, gx, gy, lx: left + gx, ly: top + gy});
        part.m0 = part.m;
        part.uses = cell.super ? 2 : 1;
        if (type === 'bubblewrap') part.bubbles = cell.super ? 10 : 6;
        if (cell.type === 'crate') state.opening.push({type: 'crate', part, x: 0, y: 0, passive: true, into: type});
        return part;
      });
      for (const p of parts) p.hp = p.max = p.max * toughness(p.type, p.super) * (options.hp?.[team] ?? 1) * (p.type === 'core' ? options.core?.[team] ?? 1 : 1);
      const body = makeBody(parts, {main: true});
      weigh(body);
      state.bodies.push(body);
      state.cores[team] = parts.find(p => p.type === 'core');
      state.total[team] = parts.length;
      for (const p of parts) {
        if (p.type !== 'flail') continue;
        const ball = makePart('ball', team, {boost: p.boost, super: p.super, lx: p.x, ly: p.y - .9, owner: p.owner});
        const swinging = makeBody([ball], {anchor: p});
        weigh(swinging);
        state.bodies.push(swinging);
        state.ropes.push({from: p, to: ball, length: ROPE});
      }
    });
    state.parts = state.bodies.flatMap(b => b.parts);
    if (state.chaos === 'beach') loose(state, 'beach', 0, w / 2, 6);
    for (const e of state.opening) Object.assign(e, {x: e.part.x, y: e.part.y});
    state.base = {gravity: state.gravity, grip: state.grip};
    return state;
  }

  const allied = (state, a, b) => state.sides[a] === state.sides[b];
  // The nearest living enemy core: what a machine drives and swings towards.
  function foe(state, team) {
    const me = state.cores[team];
    let best = null;
    for (const [other, core] of state.cores.entries()) {
      if (allied(state, team, other) || core.hp <= 0) continue;
      if (!best || Math.abs(core.x - me.x) < Math.abs(best.x - me.x)) best = core;
    }
    return best ?? {x: state.w / 2, y: me.y};
  }

  // A one-part body that belongs to nobody's bot: spuds, falling chickens, the beach ball.
  function loose(state, type, team, x, y, more) {
    const part = makePart(type, team, {lx: x, ly: y});
    const body = makeBody([part], more);
    weigh(body);
    state.bodies.push(body);
    state.parts.push(part);
    return body;
  }

  // Still bolted to a living bot.
  const attached = (state, p) => p.body.main && state.cores[p.team].hp > 0 && p.hp > 0;
  // A gun or thrower swivels to wherever its owner's stick last pointed.
  const aimable = type => Boolean(PIECES[type].aim);   // guns, cannons and throwers only
  const facing = p => p.body.main && p.aim !== undefined ? p.aim : p.dir * Math.PI / 2 + p.body.a;
  // How squarely p's business end points at (x, y): 1 dead on, 0 sideways or behind.
  const aimed = (p, x, y) => Math.max(0, (Math.cos(facing(p)) * (x - p.x) + Math.sin(facing(p)) * (y - p.y)) / (Math.hypot(x - p.x, y - p.y) || 1));

  const unhurt = {ball: true, shot: true, beach: true, trap: true, bigduck: true, kernel: true, nana: true, bowl: true, skyrocket: true, honker: true, missile: true, splat: true, gas: true, gift: true, coin: true, junk: true, quill: true};
  function damage(state, part, amount, x = part.x, y = part.y, by = null) {
    if (part.hp <= 0 || amount <= 0 || state.over || unhurt[part.type] || part.wand || part.body.shield > state.time) return;
    if (part.bubbles > 0) {   // a bubble takes the whole hit; a steady grind pops them one at a time
      if (state.time >= (part.popAt ?? 0)) { part.bubbles--; part.popAt = state.time + .25; tell(state, part); }
      return;
    }
    if (part.body.reverse > state.time) {   // handed straight to the nearest foe instead
      const other = nearest(state, part, 99);
      if (other && !(other.body.reverse > state.time)) damage(state, other, amount / state.power);
      return;
    }
    amount *= state.power;
    if (state.chaos === 'glass') amount *= 2;
    if (part.painted > state.time) amount *= part.paintX;
    const body = part.body;
    if (part.type === 'core' && body.main) {
      const dummy = body.parts.find(q => q.type === 'crashdummy' && q.hp > 0);
      if (dummy) {
        const share = amount * (dummy.super ? .75 : .5);
        amount -= share;
        dummy.hp -= share;
        if (dummy.hp <= 0) state.dirty = true;
        if (!(dummy.thumbed > state.time)) { dummy.thumbed = state.time + 1.5; tell(state, dummy); }
      }
    }
    // A voodoo doll passes what the rest of the bot takes on to its core.
    if (body.voodoo?.until > state.time && part.type !== 'core' && body.main) {
      const pin = body.voodoo;
      body.voodoo = null;
      damage(state, state.cores[part.team], amount * pin.share / state.power);
      body.voodoo = pin;
    }
    state.taken[part.team] = (state.taken[part.team] ?? 0) + Math.max(0, Math.min(amount, part.hp));
    if (by !== null && by !== part.owner) state.dealt[by] = (state.dealt[by] ?? 0) + Math.min(amount, part.hp);
    part.hp -= amount;
    if (amount > 4) state.events.push({type: 'hit', part, amount, x, y});
    if (part.hp > 0) return;
    if (part.type === 'core' && body.main) {
      const cat = body.parts.find(q => q.type === 'cat' && q.hp > 0);
      if (cat) {
        part.hp = part.max * (cat.super ? .5 : .25);
        tell(state, cat);
        cat.hp = 0;
        body.shield = state.time + 1;   // or the same crash takes the new life too
        state.dirty = true;
        return;
      }
    } else if (part.type !== 'tape' && body.main) {
      const tape = body.parts.find(q => q.type === 'tape' && q.hp > 0 && q.uses > 0 && Math.abs(q.gx - part.gx) + Math.abs(q.gy - part.gy) === 1);
      if (tape) {
        tape.uses--;
        if (!tape.uses) tape.used = true;
        part.hp = part.max * (tape.super ? 1 : .5);
        tell(state, tape);
        return;
      }
    }
    state.dirty = true;
    if (body.main && part.type !== 'core') state.lost[part.team].push(part);
    for (const bin of state.parts) {
      if (bin.type !== 'recycler' || bin === part || !attached(state, bin) || Math.hypot(bin.x - part.x, bin.y - part.y) > (bin.super ? 8 : 4)) continue;
      const worst = bin.body.parts.filter(q => q.hp > 0 && q.hp < q.max).sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
      if (worst) { worst.hp = Math.min(worst.max, worst.hp + 30 * bin.boost); tell(state, bin, {tx: worst.x, ty: worst.y}); }
    }
    state.events.push({type: part.type === 'bomb' ? 'boom' : 'break', part, x: part.x, y: part.y});
    const was = state.power;
    state.power = part.boost;
    if (part.type === 'bomb' || part.type === 'chicken' && part.super) explode(state, part.x, part.y, part.type === 'bomb' ? 85 : 45, part);
    if (part.type === 'pinata') {
      state.events.push({type: 'candy', part, x: part.x, y: part.y});
      for (const q of state.parts) {
        if (q === part || !q.body.main) continue;
        if (allied(state, part.team, q.team)) { if (q.hp > 0) q.hp = Math.min(q.max, q.hp + 25 * part.boost); }
        else if (Math.hypot(q.x - part.x, q.y - part.y) < 5) damage(state, q, 20, q.x, q.y, part.owner);
      }
    }
    state.power = was;
  }

  function explode(state, x, y, power, source) {
    for (const body of state.bodies) {
      const dx = body.x - x, dy = body.y - y, d = Math.hypot(dx, dy) || 1, heft = Math.min(body.mass, 10) * power / 85;
      if (d < 5) impulse(body, body.x - dx * .3, body.y, dx / d * 11 * heft, (dy / d * 8 - 7) * heft);
    }
    for (const q of state.parts) {
      const d = Math.hypot(q.x - x, q.y - y);
      if (q !== source && d < 3) damage(state, q, power * (1 - d / 3.5));
    }
  }

  // Remove dead parts, then split every body that is no longer in one piece.
  function shatter(state) {
    state.dirty = false;
    state.ropes = state.ropes.filter(rope => rope.from.hp > 0 && rope.to.hp > 0);
    const bodies = [];
    for (const body of state.bodies) {
      if (body.parts.every(p => p.hp > 0)) { bodies.push(body); continue; }
      const alive = body.parts.filter(p => p.hp > 0), seen = new Set();
      const core = state.cores[body.team];
      for (const start of [core, ...alive]) {
        if (seen.has(start) || !alive.includes(start)) continue;
        const chunk = [start];
        seen.add(start);
        for (const p of chunk) {
          for (const q of alive) if (!seen.has(q) && Math.abs(p.gx - q.gx) + Math.abs(p.gy - q.gy) === 1) { seen.add(q); chunk.push(q); }
        }
        const piece = {...body, parts: chunk, main: body.main && chunk.includes(core), vx: body.vx, vy: body.vy};
        weigh(piece);
        if (!piece.main && body.main) state.lost[body.team]?.push(...chunk.filter(p => p.type !== 'core'));
        if (!piece.main) { piece.vx += (piece.x - body.x) * 2; piece.vy -= 3; piece.w += (piece.x - body.x) * 2; }
        bodies.push(piece);
      }
    }
    state.bodies = bodies;
    state.parts = bodies.flatMap(b => b.parts);
    const whole = new Set(state.parts);
    state.ropes = state.ropes.filter(rope => whole.has(rope.from) && whole.has(rope.to));
  }

  const stunned = (state, body) => body.stun > state.time;

  // The closest enemy part that p can see: within reach and, if `cone` is set, in front of it.
  function nearest(state, p, reach, cone = 0) {
    let best = null, range = reach;
    for (const q of state.parts) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (!allied(state, p.team, q.team) && q.body.main && d < range && (!cone || aimed(p, q.x, q.y) > cone)) { best = q; range = d; }
    }
    // A gnome in range taunts: whatever picks its own target picks him.
    const gnome = best && state.parts.find(q => q.type === 'gnome' && q.hp > 0 && q.body.main && !allied(state, p.team, q.team) && Math.hypot(q.x - p.x, q.y - p.y) < reach && (!cone || aimed(p, q.x, q.y) > cone));
    if (gnome && gnome !== best) nag(state, gnome);
    return gnome || best;
  }

  // Something that flies off on its own, without bumping into the bot that sent it.
  function fling(state, p, type, angle, speed, life, lift = 0, more = {}) {
    const shot = loose(state, type, p.team, p.x + Math.cos(angle) * .9, p.y + Math.sin(angle) * .9 - .1, {from: p.body, until: state.time + life, born: state.time, ...more});
    Object.assign(shot.parts[0], {owner: p.owner, boost: p.boost, super: p.super});
    shot.vx = Math.cos(angle) * speed; shot.vy = Math.sin(angle) * speed - lift;
    return shot;
  }

  function fire(state, p, cpu) {
    const spec = PIECES[p.type], always = p.type === 'extinguisher';
    if (!spec.fire || p.used || p.ready > state.time || !attached(state, p) || !always && (stunned(state, p.body) || p.body.jam > state.time)) return;
    if (cpu && GADGETS[p.type]?.worth && !GADGETS[p.type].worth(state, p)) return;   // a CPU saves its one-shots
    const cells = p.body.parts.reduce((sum, q) => sum + (q.type === 'battery' ? 1 : 0), 0);
    p.ready = state.time + spec.fire / (1 + .6 * cells) / p.boost / (p.type !== 'espresso' && p.body.wired > state.time ? 2 : 1);
    p.swung = state.time;
    const event = {type: p.type, part: p, x: p.x, y: p.y};
    state.events.push(event);
    state.power = p.boost;
    for (const spread of p.super && VOLLEY.includes(p.type) ? [-.28, 0, .28] : [0]) act(state, p, spread, event);
    state.power = 1;
    if (event.type === 'miss') return;
    if (p.type !== 'copier') state.last[state.sides[p.team]] = p.type;
    if (spec.once) { p.uses--; if (!p.uses) p.used = true; }
  }

  // What the button actually does; super parts do it for longer, harder or three at a time.
  function act(state, p, spread, event) {
    const angle = facing(p) + spread, ux = Math.cos(angle), uy = Math.sin(angle), body = p.body, long = p.super ? 1.8 : 1;
    const own = GADGETS[p.type]?.press;
    if (own) return void own(state, p, {angle, ux, uy, body, long, event, miss: () => { p.ready = state.time + .6; event.type = 'miss'; }});
    if (p.type === 'rocket') { p.thrust = state.time + .9 * long; return; }
    if (p.type === 'shield') { body.shield = state.time + 1.6 * long; return; }
    if (p.type === 'spring') {
      body.vy -= p.super ? 18 : 13; body.vx += Math.sign(foe(state, p.team).x - p.x) * 3;
      if (p.super) for (const q of state.parts) if (!allied(state, p.team, q.team) && q.body.main && Math.hypot(q.x - p.x, q.y - p.y) < 4) damage(state, q, 15, q.x, q.y, p.owner);
      return;
    }
    if (p.type === 'ghost') { body.ghost = state.time + 2.5 * long; return; }
    if (p.type === 'reverse') { body.reverse = state.time + 1.4 * long; return; }
    if (p.type === 'clock') {
      const then = p.past?.[0];
      if (!then) return;
      if (p.super) for (const q of body.parts) q.hp = q.max;
      Object.assign(body, {x: then.x, y: then.y, a: then.a, vx: 0, vy: 0, w: 0});
      pose(body);
      for (const [q, hp] of then.hp) if (q.body === body && q.hp > 0) q.hp = Math.max(q.hp, hp);
      return;
    }
    if (p.type === 'drill') { p.bore = state.time + .9; body.vx += ux * 13 * (p.super ? 1.5 : 1); body.vy += uy * 9 - 3; return; }
    if (p.type === 'cloud') { p.storm = {left: p.super ? 8 : 3, next: state.time + .35}; return; }
    const launch = (...shot) => fling(state, p, ...shot);
    if (p.type === 'popcorn') {
      for (const spread of [-.3, -.15, 0, .15, .3]) launch('kernel', angle + spread, 24 + spread * 6, .8, 2);
      impulse(body, p.x, p.y, -ux * 8, -uy * 8);
      return;
    }
    if (p.type === 'banana') { launch('nana', angle, 20, 1.7, 0, {home: p}); return; }
    if (p.type === 'bowling') { launch('bowl', angle, 17, 3, 3); impulse(body, p.x, p.y, -ux * 20, -uy * 12); return; }
    if (p.type === 'firework') { launch('skyrocket', angle, 18, 2.5, 0, {float: true}); return; }
    if (p.type === 'glasscannon') {
      for (const spread of [-.6, -.2, .2, .6]) launch('missile', angle + spread, 14, 2.6, 0, {meteor: true, wild: state.random() * 7});
      impulse(body, p.x, p.y, -ux * 10, -uy * 10);
      return;
    }
    if (p.type === 'goose') { launch('honker', -Math.PI / 2, 9, 3.5); return; }
    if (p.type === 'freezer') {
      let best = null, range = 12;
      for (const q of state.parts) {
        const along = (q.x - p.x) * ux + (q.y - p.y) * uy, off = Math.abs((q.y - p.y) * ux - (q.x - p.x) * uy);
        if (!allied(state, p.team, q.team) && q.body.main && along > 0 && along < range && off < 1.1) { best = q; range = along; }
      }
      event.tx = p.x + ux * range; event.ty = p.y + uy * range;
      if (best) {
        const other = best.body;
        other.stun = other.frozen = state.time + 1.6 * long;
        other.vx *= .15; other.w *= .15;
        damage(state, best, 14, best.x, best.y, p.owner);
      }
      return;
    }
    const enemies = () => state.bodies.filter(other => other.main && !allied(state, p.team, other.team));
    const miss = () => { p.ready = state.time + .6; event.type = 'miss'; };
    if (p.type === 'butter') { for (const other of enemies()) { other.slip = state.time + 4 * long; other.vx *= .3; other.w += state.random() < .5 ? -2 : 2; for (const q of other.parts) damage(state, q, 4, q.x, q.y, p.owner); } return; }
    if (p.type === 'jackhammer') {
      for (const other of enemies()) {
        if (!p.super && !other.parts.some(q => q.y > FLOOR - 1.6)) continue;   // anything airborne rides it out
        other.vy -= 15; other.w += state.random() < .5 ? -4 : 4;
        for (const q of other.parts) if (q.y > FLOOR - 1.6) damage(state, q, 9, q.x, q.y, p.owner);
      }
      return;
    }
    if (p.type === 'flip') { for (const other of enemies()) other.flip = state.time + 1.2 * long; return; }
    if (p.type === 'disco') {
      for (const other of enemies()) { other.jam = state.time + 4.5 * long; other.vy -= 5; for (const q of other.parts) damage(state, q, 6, q.x, q.y, p.owner); }
      return;
    }
    if (p.type === 'bees' || p.type === 'blackhole' || p.type === 'swap' || p.type === 'duck' || p.type === 'raccoon') {
      const reach = {bees: 12, blackhole: 16, raccoon: 10}[p.type] ?? 99;
      let q = nearest(state, p, reach);
      if (p.type === 'raccoon') {
        const loot = state.parts.filter(o => o.type !== 'core' && o.body.main && !allied(state, p.team, o.team) && Math.hypot(o.x - p.x, o.y - p.y) < reach);
        q = loot.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      }
      if (!q) return miss();
      event.tx = q.x; event.ty = q.y;
      if (p.type === 'bees') q.body.bees = {until: state.time + 3 * long, by: p.owner, boost: p.boost};
      if (p.type === 'blackhole') p.hole = {x: q.x, y: Math.max(3, q.y - 2.5), until: state.time + 1.6 * long};
      if (p.type === 'raccoon') {
        const loot = state.parts.filter(o => o.type !== 'core' && o.body === q.body && o !== q);
        for (const o of [q, ...p.super ? loot.slice(0, 2) : []]) damage(state, o, o.hp, o.x, o.y, p.owner);
      }
      if (p.type === 'swap') {
        const other = q.body;
        [body.x, other.x] = [other.x, body.x];
        pose(body); pose(other);
        for (const o of other.parts) damage(state, o, 10, o.x, o.y, p.owner);
      }
      if (p.type === 'duck') {
        const duck = loose(state, 'bigduck', p.team, q.x + spread * 9, Math.max(1.5, q.y - 9), {until: state.time + 4});
        Object.assign(duck.parts[0], {owner: p.owner, boost: p.boost, super: p.super});
        duck.vy = 9;
      }
      return;
    }
    if (p.type === 'flamer') { p.burn = state.time + 1.2 * long; return; }
    if (p.type === 'propeller') { p.hover = state.time + 1.3 * long; return; }
    if (p.type === 'mine') {
      const trap = loose(state, 'trap', p.team, p.x + ux * .9, p.y + uy * .9 - .1, {from: body, until: state.time + 8});
      Object.assign(trap.parts[0], {owner: p.owner, boost: p.boost, super: p.super});
      trap.vx = ux * 9; trap.vy = uy * 9 - 3;
      return;
    }
    if (p.type === 'laser') {
      event.tx = p.x + ux * 16; event.ty = p.y + uy * 16;
      for (const q of state.parts) {
        const along = (q.x - p.x) * ux + (q.y - p.y) * uy, off = Math.abs((q.y - p.y) * ux - (q.x - p.x) * uy);
        if (!allied(state, p.team, q.team) && q.body.main && along > 0 && along < 16 && off < .65) damage(state, q, 24, q.x, q.y, p.owner);
      }
      return;
    }
    if (p.type === 'boombox') {
      for (const other of state.bodies) {
        const dx = other.x - p.x, d = Math.hypot(dx, other.y - p.y) || 1;
        if (other === body || allied(state, p.team, other.team) && other.main || d > 6) continue;
        const heft = Math.min(other.mass, 14);
        impulse(other, other.x, other.y, dx / d * 12 * heft, -7 * heft);
      }
      for (const q of state.parts) if (!allied(state, p.team, q.team) && q.body.main && Math.hypot(q.x - p.x, q.y - p.y) < 4) damage(state, q, 7, q.x, q.y, p.owner);
      return;
    }
    if (p.type === 'cannon') {
      const spud = loose(state, 'shot', p.team, p.x + ux * .9, p.y + uy * .9 - .1, {from: body, until: state.time + 3});
      Object.assign(spud.parts[0], {owner: p.owner, boost: p.boost, super: p.super});
      spud.hot = true;
      spud.vx = ux * 26; spud.vy = uy * 26 - 4;
      impulse(body, p.x, p.y, -ux * 14, -uy * 14);
      return;
    }
    if (p.type === 'harpoon' || p.type === 'zapper') {
      let q = p.type === 'zapper' ? nearest(state, p, 8) : nearest(state, p, 12, .6);
      if (!q) { p.ready = state.time + .6; event.type = 'miss'; return; }
      event.tx = q.x; event.ty = q.y;
      if (p.type === 'zapper') {   // and on to whatever is bolted nearby
        const struck = new Set();
        let prev = q;
        for (let n = 0; n < 4 * p.boost && q; n++) {
          const from = q;
          struck.add(from);
          if (n) state.events.push({type: 'arc', x: prev.x, y: prev.y, tx: from.x, ty: from.y});
          prev = from;
          damage(state, from, 18, from.x, from.y, p.owner);
          q = state.parts.find(o => !struck.has(o) && o.hp > 0 && o.body === from.body && Math.hypot(o.x - from.x, o.y - from.y) < 1.5);
        }
      }
      else {
        state.ropes.push({from: p, to: q, length: Math.hypot(q.x - p.x, q.y - p.y), until: state.time + 2.2 * long, reel: 5 * p.boost});
        damage(state, q, 10, q.x, q.y, p.owner);
      }
      return;
    }
    if (p.type === 'flail') {
      const toward = Math.sign(foe(state, p.team).x - p.x) || 1;
      for (const rope of state.ropes) if (rope.from === p) { rope.to.body.vx += toward * 15; rope.to.body.vy -= 15; }
      return;
    }
    const reach = {glove: 3.8, flipper: 2.6, hammer: 3}[p.type], seen = new Set();
    for (const q of state.parts) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (q.body === body || allied(state, p.team, q.team) && q.body.main || d > reach * (p.super ? 1.5 : 1)) continue;
      // The mallet comes over the top, so it also catches things above and ahead.
      const lined = p.type === 'hammer' && p.aim === undefined ? aimed(p, q.x, p.y) > .5 && q.y < p.y + 1.5 : aimed(p, q.x, q.y) > .6;
      if (!lined) continue;
      damage(state, q, {glove: 16, flipper: 8, hammer: 34}[p.type], q.x, q.y, p.owner);
      if (seen.has(q.body)) continue;
      seen.add(q.body);
      const heft = Math.min(q.body.mass, 16) * (p.super ? 1.7 : 1);
      if (p.type === 'glove') { impulse(q.body, q.x, q.y, ux * 13 * heft, (uy * 13 - 4) * heft); impulse(body, p.x, p.y, -ux * 3 * body.mass, 0); }
      else if (p.type === 'flipper') impulse(q.body, q.x, q.y, ux * 6 * heft, (uy * 6 - 15) * heft);
      else impulse(q.body, q.x, q.y, ux * 4 * heft, 11 * heft);
    }
    if (p.type === 'hammer') impulse(body, p.x, p.y, 0, -3 * body.mass);   // the swing makes it hop
  }

  // ---------- the newer gadgets ----------
  // A part says what happened, for the TV: the event carries the part's own id, which is also its sound.
  const tell = (state, part, more) => { part.swung = state.time; state.events.push({type: part.type, part, x: part.x, y: part.y, passive: true, ...more}); };
  const nag = (state, part, every = 2) => { if (part && !(part.told > state.time)) { part.told = state.time + every; tell(state, part); } };
  const enemies = (state, p) => state.bodies.filter(other => other.main && !allied(state, p.team, other.team));
  const way = (state, p) => Math.sign(foe(state, p.team).x - p.x) || 1;
  const front = p => Math.cos(facing(p)) >= 0 ? 1 : -1;
  const share = core => Math.max(0, core.hp) / core.max;
  // A mattress softens crashes for itself and whatever is bolted next to it.
  const cushion = (state, p) => {
    const soft = p.body.parts.find(q => q.type === 'mattress' && q.hp > 0 && Math.abs(q.gx - p.gx) + Math.abs(q.gy - p.gy) <= 1);
    nag(state, soft);
    return soft ? soft.super ? .4 : .65 : 1;
  };
  const BAD = ['slip', 'jam', 'stun', 'frozen', 'flip', 'glued', 'bees', 'voodoo', 'remote', 'panic', 'stink', 'sneeze', 'crash'];

  // What a shot does to the first enemy part it meets.
  const SHOTS = {
    splat(state, a, b) { b.painted = state.time + (a.super ? 9 : 5); b.paintX = a.super ? 2 : 1.5; state.events.push({type: 'paint', x: b.x, y: b.y}); damage(state, b, 6, b.x, b.y, a.owner); },
    gas(state, a, b) { for (const q of b.body.parts) q.lightUntil = state.time + (a.super ? 7 : 4); state.events.push({type: 'squeak', x: b.x, y: b.y}); },
    gift(state, a, b) { b.gift = {at: state.time + 3.5, power: 50, boost: a.boost, hold: state.time + .4}; state.events.push({type: 'stuck', x: b.x, y: b.y}); },
    coin(state, a, b, k) { damage(state, b, a.worth, k.x, k.y, a.owner); },
    junk(state, a, b, k) { damage(state, b, 12, k.x, k.y, a.owner); },
    quill(state, a, b, k) { damage(state, b, 10, k.x, k.y, a.owner); },
  };

  const GADGETS = {
    sandbag: {
      tick(state, p) {
        p.full = Math.max(0, 1 - state.time / 12);
        p.m0 = PIECES.sandbag.mass * (p.super ? 1.7 : 1) * Math.max(.05, Math.ceil(p.full * 20) / 20);
        if (p.full > 0 && !(p.trail > state.time)) { p.trail = state.time + .35; tell(state, p); }
      },
    },
    lunch: {
      worth: (state, p) => share(state.cores[p.team]) < .6,
      press(state, p) { const core = state.cores[p.team]; core.hp = Math.min(core.max, core.hp + 60 * p.boost); },
    },
    extinguisher: {
      worth: (state, p) => BAD.some(k => p.body[k] > state.time || p.body[k]?.until > state.time) || p.body.parts.some(q => q.fuse || q.gift),
      press(state, p, {body}) {
        for (const key of BAD) body[key] = 0;
        for (const q of body.parts) Object.assign(q, {fuse: null, gift: null, painted: 0, lightUntil: 0});
        state.ropes = state.ropes.filter(rope => rope.to.body !== body || allied(state, rope.from.team, p.team));
        if (p.super) body.shield = state.time + 1.2;
      },
    },
    boatanchor: {press(state, p, {body, long}) { body.anchored = state.time + 1.5 * long; }},
    paintballoon: {press(state, p, {angle}) { fling(state, p, 'splat', angle, 16, 1.4, .5); }},
    airhorn: {press(state, p) { for (const other of enemies(state, p)) other.panic = state.time + (p.super ? 2.8 : 1.8); }},
    racket: {
      press(state, p, {long}) { p.swat = state.time + .5 * long; },
      tick(state, p, body) {
        if (!(p.swat > state.time)) return;
        for (const shot of state.bodies) {
          if (shot.main || shot.fixed || shot.anchor || shot.swatted === p.swat || !shot.parts[0] || !unhurt[shot.parts[0].type] && !shot.meteor) continue;
          const it = shot.parts[0];
          if (allied(state, p.team, it.team) && !shot.meteor || Math.hypot(it.x - p.x, it.y - p.y) > (p.super ? 3.8 : 2.6)) continue;
          const sender = shot.from?.main ? shot.from : nearest(state, p, 99)?.body;
          const dx = (sender?.x ?? p.x + way(state, p) * 8) - shot.x, dy = (sender?.y ?? p.y) - shot.y, d = Math.hypot(dx, dy) || 1;
          Object.assign(shot, {vx: dx / d * 24, vy: dy / d * 24 - 2, from: body, team: p.team, swatted: p.swat, born: state.time, until: state.time + 2, home: p});
          Object.assign(it, {team: p.team, owner: p.owner, boost: p.boost});
          tell(state, p);
        }
      },
    },
    espresso: {press(state, p, {body, long}) { body.wired = state.time + 3 * long; body.crash = body.wired + 1; body.ram = {until: body.wired, by: 1.7}; }},
    mousetrap: {
      touch(state, a, b, k) {
        if (!b.body.main || a.ready > state.time) return;
        a.ready = state.time + 9 / a.boost;
        a.swung = state.time;
        tell(state, a);
        damage(state, b, 30, k.x, k.y, a.owner);
      },
    },
    vacuum: {
      tick(state, p, body) {
        const ux = Math.cos(facing(p)), uy = Math.sin(facing(p)), range = p.super ? 8 : 5.5;
        for (const other of state.bodies) {
          if (other === body || other.main || other.fixed || other.anchor || other.from === body) continue;
          const d = Math.hypot(other.x - p.x, other.y - p.y);
          if (d > range || ((other.x - p.x) * ux + (other.y - p.y) * uy) / (d || 1) < .5) continue;
          // Bleed off its speed and drag it into the nozzle.
          other.vx += ((p.x - other.x) / (d || 1) * 240 - other.vx * 8) * SUB; other.vy += ((p.y - other.y) / (d || 1) * 240 - other.vy * 8 - state.gravity) * SUB;
          if (d > 1.9) continue;
          for (const q of other.parts) q.hp = 0;
          state.dirty = true;
          p.stored = Math.min(5, (p.stored ?? 0) + 1);
          tell(state, p);
        }
      },
      press(state, p, {angle}) {
        const n = 1 + (p.stored ?? 0) * (p.super ? 2 : 1);
        for (let i = 0; i < n; i++) fling(state, p, 'junk', angle + (i - (n - 1) / 2) * .11, 22, 1.2, 2);
        p.stored = 0;
      },
    },
    sock: {
      tick(state, p, body) { p.charge = Math.min(1, (p.charge ?? 0) + Math.abs(body.vx) * SUB / 12); },
      touch(state, a, b, k) {
        if (!b.body.main || !(a.charge > .35) || a.ready > state.time) return;
        const volts = 40 * a.charge;
        a.charge = 0;
        a.ready = state.time + .8;
        tell(state, a, {tx: b.x, ty: b.y});
        damage(state, b, volts, k.x, k.y, a.owner);
      },
    },
    trampoline: {press(state, p) { state.zones.push({kind: 'bounce', x: p.x + way(state, p) * 2, w: p.super ? 5 : 3, power: p.super ? 18 : 15, until: state.time + (p.super ? 10 : 6)}); }},
    pepper: {
      press(state, p, {event, miss}) {
        const q = nearest(state, p, 99);
        if (!q) return miss();
        event.tx = q.x; event.ty = q.y;
        q.body.sneeze = {left: p.super ? 5 : 3, next: state.time, way: Math.sign(q.x - p.x) || 1};
      },
    },
    ejector: {
      tick(state, p, body) {
        const core = state.cores[p.team];
        if (p.used || share(core) > .3) return;
        if (!--p.uses) p.used = true; else return;
        body.vy = -20; body.vx = -way(state, p) * 10;
        if (p.super) core.hp += core.max * .2;
        tell(state, p);
      },
    },
    windup: {
      press(state, p, {body}) {
        const wound = Math.min(8, state.time - (p.last ?? 0));
        p.last = state.time;
        body.vx += way(state, p) * (4 + wound * 2.2) * (p.super ? 1.5 : 1); body.vy -= 3;
        body.ram = {until: state.time + .9, by: 1 + wound / 4};
      },
      tick(state, p) { p.wound = Math.min(1, (state.time - (p.last ?? 0)) / 8); },
    },
    dice: {
      press(state, p, {event}) {
        const roll = 1 + Math.floor(state.random() * 6);
        event.roll = p.roll = roll;
        const q = roll === 1 ? !p.super && state.cores[p.team] : nearest(state, p, 99);
        if (q) { event.tx = q.x; event.ty = q.y; damage(state, q, roll === 1 ? 15 / p.boost : roll === 6 ? 60 : roll * 9, q.x, q.y, p.owner); }
      },
    },
    gum: {
      worth: (state, p) => state.lost[p.team].length > 0,
      press(state, p, {body, event, miss}) {
        let stuck = 0;
        const lost = state.lost[p.team];
        for (let i = lost.length - 1; i >= 0 && stuck < (p.super ? 2 : 1); i--) {
          const old = lost[i], type = old.wand?.type ?? old.type;
          if (type === 'flail' || body.parts.some(q => q.gx === old.gx && q.gy === old.gy)) continue;
          const n = body.parts.find(q => q.hp > 0 && Math.abs(q.gx - old.gx) + Math.abs(q.gy - old.gy) === 1);
          if (!n) continue;
          lost.splice(i, 1);
          if (state.parts.includes(old) && old.hp > 0) { old.hp = 0; state.dirty = true; }
          const part = makePart(type, p.team, {dir: old.dir, key: old.key, owner: old.owner, gx: old.gx, gy: old.gy, super: old.super, boost: old.boost, uses: 1,
            lx: n.lx + old.gx - n.gx, ly: n.ly + old.gy - n.gy});
          part.max = old.max;
          part.hp = old.max * (p.super ? 1 : .75);
          part.body = body;
          body.parts.push(part);
          state.parts.push(part);
          weigh(body);
          event.tx = part.x; event.ty = part.y;
          stuck++;
        }
        if (!stuck) miss();
      },
    },
    helium: {press(state, p, {angle}) { for (const spread of [-.07, .07]) fling(state, p, 'gas', angle + spread, 20, 1, 1); }},
    voodoo: {
      press(state, p, {event, miss}) {
        const q = nearest(state, p, 99);
        if (!q) return miss();
        event.tx = q.x; event.ty = q.y;
        q.body.voodoo = {until: state.time + (p.super ? 6 : 4), share: p.super ? 1 : .6};
        damage(state, q, 10, q.x, q.y, p.owner);
      },
    },
    present: {press(state, p, {angle}) { fling(state, p, 'gift', angle, 15, 2.5, 1); }},
    bricks: {
      press(state, p) {
        const x = Math.max(state.walls[0] + .6, Math.min(state.walls[1] - .6, p.x + front(p) * 1.9));
        for (let i = 0; i < (p.super ? 5 : 3); i++) {
          const brick = loose(state, 'brick', p.team, x, FLOOR - .5 - i, {until: state.time + (p.super ? 8 : 5)});
          brick.fixed = true;
          weigh(brick);
          brick.parts[0].max = brick.parts[0].hp = 60 * p.boost;
        }
      },
    },
    snowglobe: {
      press(state, p, {event}) {
        const ice = state.random() < .5;
        Object.assign(state, state.base);
        if (ice) state.grip = .18; else state.gravity = state.base.gravity * .4;
        state.shift = state.time + (p.super ? 8 : 5);
        event.ice = ice;
        for (const other of enemies(state, p)) for (const q of [...other.parts]) damage(state, q, q.type === 'core' ? 14 : 8, q.x, q.y, p.owner);
      },
    },
    opera: {
      press(state, p, {event, miss}) {
        const weak = state.parts.filter(q => q.type !== 'core' && q.body.main && !allied(state, p.team, q.team) && q.hp > 0 && q.hp < q.max * (p.super ? .5 : .35) && Math.hypot(q.x - p.x, q.y - p.y) < (p.super ? 11 : 8));
        // A note that finds nothing cracked still stings whoever is closest.
        const near = enemies(state, p).flatMap(b => b.parts).filter(q => Math.hypot(q.x - p.x, q.y - p.y) < 6);
        if (!weak.length && !near.length) return miss();
        for (const q of weak) damage(state, q, q.hp, q.x, q.y, p.owner);
        for (const q of near) damage(state, q, 8, q.x, q.y, p.owner);
        event.broke = weak.length;
      },
    },
    piggy: {
      tick(state, p) {
        p.hoard = state.taken.reduce((sum, n, team) => sum + (allied(state, p.team, team) ? 0 : n), 0) - (p.spent ?? 0);
        p.fat = Math.min(1, p.hoard / 160);
      },
      press(state, p, {angle}) {
        const total = Math.min(60, 12 + (p.hoard ?? 0) * .3);
        for (const spread of [-.16, 0, .16]) fling(state, p, 'coin', angle + spread, 22, 1.2, 2).parts[0].worth = total / 3;
        p.spent = (p.spent ?? 0) + (p.hoard ?? 0);
        p.hoard = p.fat = 0;
      },
    },
    dryer: {press(state, p, {body, long}) { body.dryer = state.time + 1.5 * long; body.spun = way(state, p); body.vy -= 8; body.vx += way(state, p) * 5; }},
    porcupine: {
      tick(state, p) {
        const quarters = Math.floor((1 - p.hp / p.max) * 4);
        if (!(quarters > (p.shed ?? 0))) return;
        p.shed = quarters;
        const n = p.super ? 14 : 8;
        for (let i = 0; i < n; i++) fling(state, p, 'quill', i / n * Math.PI * 2, 18, .7);
        tell(state, p);
      },
    },
    treadmill: {press(state, p) { state.zones.push({kind: 'belt', x: p.x + front(p) * 3, w: p.super ? 12 : 8, dir: front(p), until: state.time + (p.super ? 10 : 6)}); }},
    jackbox: {
      tick(state, p, body) {
        p.next ??= state.time + 2 + state.random() * 3;
        if (state.time < p.next || state.over) return;
        p.next = state.time + (p.super ? 2 + state.random() * 2 : 3 + state.random() * 4);
        const q = nearest(state, p, p.super ? 10 : 7);
        if (!q) return;
        p.swung = state.time;
        tell(state, p, {tx: q.x, ty: q.y});
        impulse(q.body, q.x, q.y, Math.sign(q.x - p.x) * 6 * Math.min(q.body.mass, 14), -8 * Math.min(q.body.mass, 14));
        damage(state, q, 40, q.x, q.y, p.owner);
      },
    },
    copier: {
      press(state, p, context) {
        const theirs = Object.entries(state.last).filter(([side]) => +side !== state.sides[p.team]).map(([, type]) => type).at(-1);
        if (!theirs || theirs === 'copier' || theirs === 'flail') return context.miss();
        p.copied = theirs;
        context.event.copied = theirs;
        p.type = theirs;
        act(state, p, 0, context.event);
        p.type = 'copier';
        context.event.type = context.event.type === 'miss' ? 'miss' : 'copier';
      },
    },
    portals: {
      press(state, p, {event, miss}) {
        const q = nearest(state, p, 99);
        if (!q) return miss();
        const dir = Math.sign(q.x - p.x) || 1, inside = x => Math.max(state.walls[0] + 1.5, Math.min(state.walls[1] - 1.5, x));
        const zone = {kind: 'portal', x: inside(p.x + dir * 2.2), y: Math.min(FLOOR - 1.5, p.y), tx: inside(q.x + dir * 2.5), ty: Math.min(FLOOR - 2, q.y - 1), until: state.time + (p.super ? 9 : 5)};
        state.zones.push(zone);
        event.tx = zone.tx; event.ty = zone.ty;
      },
    },
    remote: {
      press(state, p, {event, miss}) {
        const q = nearest(state, p, 99);
        if (!q) return miss();
        event.tx = q.x; event.ty = q.y;
        for (const other of p.super ? enemies(state, p) : [q.body]) {
          other.remote = {until: state.time + 2, by: p.owner};
          for (const gun of other.parts) if (PIECES[gun.type].fire) gun.ready = Math.max(gun.ready, state.time + 2);
        }
      },
    },
    wand: {
      press(state, p, {event, miss}) {
        const q = state.parts.filter(o => o.body.main && !o.wand && o.hp > 0 && o.type !== 'core' && !allied(state, p.team, o.team))
          .sort((a, b) => Number(!PIECES[a.type].fire) - Number(!PIECES[b.type].fire) || Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
        if (!q) return miss();
        event.tx = q.x; event.ty = q.y;
        damage(state, q, 30, q.x, q.y, p.owner);   // the zap lands first; the chicken keeps what is left
        if (q.hp <= 0) return;
        q.wand = {type: q.type, hp: q.hp, max: q.max, r: q.r, round: q.round, m0: q.m0, until: state.time + (p.super ? 8 : 5)};
        Object.assign(q, {type: 'chicken', r: .45, round: true});
      },
    },
    pausebutton: {
      press(state, p, {body}) {
        const length = p.super ? 2.6 : 1.6;
        for (const other of state.bodies) {
          if (other === body || other.fixed) continue;
          other.held = {vx: other.vx, vy: other.vy, w: other.w};
          other.fixed = true; other.paused = state.time + length;
          other.im = other.ii = other.vx = other.vy = other.w = 0;
          if (other.main) other.stun = Math.max(other.stun ?? 0, other.paused);
          if (other.until) other.until += length;
          if (other.born) other.born += length;
          for (const q of other.parts) { if (q.fuse) q.fuse.at += length; if (q.gift) q.gift.at += length; }
        }
      },
    },
    scales: {
      worth: (state, p) => { const them = foe(state, p.team); return them.max && share(state.cores[p.team]) < share(them) - .15; },
      press(state, p, {event, miss}) {
        const mine = state.cores[p.team], them = foe(state, p.team);
        if (!them.max) return miss();
        const even = (share(mine) + share(them)) / 2;
        mine.hp = mine.max * Math.min(1, even + (p.super ? .1 : 0));
        them.hp = them.max * even;
        event.tx = them.x; event.ty = them.y;
      },
    },
    redbutton: {
      worth: (state, p) => { const them = foe(state, p.team); return them.max && share(state.cores[p.team]) < share(them); },
      press(state, p, {event}) {
        const roll = Math.floor(state.random() * 6), spared = q => p.super && allied(state, p.team, q);
        event.roll = roll;
        if (roll === 0) state.rush = state.time + 5;
        if (roll === 1) for (const q of [...state.parts]) if (!['redbutton', 'copier', 'pausebutton'].includes(q.type) && !spared(q.team) && q.body.main) { q.ready = 0; fire(state, q); }
        if (roll === 2) state.hiccup = state.time + 4;
        if (roll === 3) state.rubber = state.time + 5;
        if (roll === 4) state.squeeze = state.time + 5;
        if (roll === 5) for (const [team, core] of state.cores.entries()) if (!spared(team) && core.hp > 0) core.hp *= .8;
        state.power = p.boost;
      },
    },
  };

  // Things left on the floor or in the air: stink, trampolines, belts and portals.
  function zones(state) {
    state.zones = state.zones.filter(z => z.until > state.time);
    for (const z of state.zones) {
      for (const body of state.bodies) {
        if (body.fixed || body.anchor) continue;
        if (z.kind === 'stink') {
          if (body.main && !allied(state, z.team, body.team) && Math.hypot(body.x - z.x, body.y - z.y) < z.r) body.stink = state.time + .2;
        } else if (z.kind === 'portal') {
          if (body.ported > state.time) continue;
          const here = Math.hypot(body.x - z.x, body.y - z.y) < 1.4, there = !here && Math.hypot(body.x - z.tx, body.y - z.ty) < 1.4;
          if (!here && !there) continue;
          body.x = here ? z.tx : z.x; body.y = here ? z.ty : z.y;
          body.ported = state.time + .9;
          pose(body);
          state.events.push({type: 'warp', x: body.x, y: body.y});
        } else if (body.parts.some(q => Math.abs(q.x - z.x) < z.w / 2 && q.y > FLOOR - 1.1)) {
          if (z.kind === 'belt') body.vx += (z.dir * 9 - body.vx) * 5 * SUB;
          else if (!(body.bounced > state.time) && body.vy > -3) {
            body.vy = -z.power;
            body.bounced = state.time + .4;
            state.events.push({type: 'bounce', x: body.x, y: FLOOR - .5});
          }
        }
      }
    }
  }

  // ---------- collision ----------
  // Every routine returns contacts [x, y, nx, ny, depth] with the normal pointing from a to b.
  function circles(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, depth = a.r + b.r - d;
    return depth <= 0 ? null : [[a.x + dx / d * a.r, a.y + dy / d * a.r, dx / d, dy / d, depth]];
  }
  function circleBox(a, b) {
    const {c, s} = b.body, dx = a.x - b.x, dy = a.y - b.y, lx = dx * c + dy * s, ly = dy * c - dx * s;
    let px = Math.max(-HALF, Math.min(HALF, lx)), py = Math.max(-HALF, Math.min(HALF, ly)), nx, ny, depth;
    if (px !== lx || py !== ly) {
      const d = Math.hypot(lx - px, ly - py);
      depth = a.r - d;
      if (depth <= 0) return null;
      nx = (px - lx) / d; ny = (py - ly) / d;
    } else if (HALF - Math.abs(lx) < HALF - Math.abs(ly)) {
      nx = -Math.sign(lx) || 1; ny = 0; depth = a.r + HALF - Math.abs(lx); px = -nx * HALF;
    } else {
      nx = 0; ny = -Math.sign(ly) || 1; depth = a.r + HALF - Math.abs(ly); py = -ny * HALF;
    }
    return [[b.x + px * c - py * s, b.y + px * s + py * c, nx * c - ny * s, nx * s + ny * c, depth]];
  }
  const corner = (p, i) => {
    const {c, s} = p.body, x = i & 1 ? HALF : -HALF, y = i & 2 ? HALF : -HALF;
    return [p.x + x * c - y * s, p.y + x * s + y * c];
  };
  function boxes(a, b) {
    let best = Infinity, nx = 0, ny = 0;
    const dx = b.x - a.x, dy = b.y - a.y;
    for (const [ax, ay] of [[a.body.c, a.body.s], [-a.body.s, a.body.c], [b.body.c, b.body.s], [-b.body.s, b.body.c]]) {
      const reach = p => HALF * (Math.abs(ax * p.body.c + ay * p.body.s) + Math.abs(ay * p.body.c - ax * p.body.s));
      const gap = dx * ax + dy * ay, overlap = reach(a) + reach(b) - Math.abs(gap);
      if (overlap <= 0) return null;
      if (overlap < best) { best = overlap; const sign = gap < 0 ? -1 : 1; nx = ax * sign; ny = ay * sign; }
    }
    const extent = p => HALF * (Math.abs(nx * p.body.c + ny * p.body.s) + Math.abs(ny * p.body.c - nx * p.body.s));
    const faceA = a.x * nx + a.y * ny + extent(a), faceB = b.x * nx + b.y * ny - extent(b);
    const found = [];
    for (const [from, into, sign, face] of [[b, a, -1, faceA], [a, b, 1, faceB]]) {
      for (let i = 0; i < 4; i++) {
        const [x, y] = corner(from, i), rx = x - into.x, ry = y - into.y, {c, s} = into.body;
        if (Math.abs(rx * c + ry * s) > HALF + .02 || Math.abs(ry * c - rx * s) > HALF + .02) continue;
        found.push([x, y, nx, ny, Math.min(best, Math.max(0, sign * (x * nx + y * ny - face)))]);
      }
    }
    if (!found.length) return [[a.x + dx / 2, a.y + dy / 2, nx, ny, best]];
    return found.sort((p, q) => q[4] - p[4]).slice(0, 2);
  }
  function touching(a, b) {
    if (a.round) return b.round ? circles(a, b) : circleBox(a, b);
    if (!b.round) return boxes(a, b);
    return circleBox(b, a)?.map(([x, y, nx, ny, depth]) => [x, y, -nx, -ny, depth]) ?? null;
  }
  // Against a flat edge of the arena: normal (nx, ny) points out of the arena, `limit` is where it is.
  function edge(p, nx, ny, limit) {
    if (p.x * nx + p.y * ny + p.r * 1.45 <= limit) return null;
    if (p.round) {
      const depth = p.x * nx + p.y * ny + p.r - limit;
      return depth > 0 ? [[p.x + nx * p.r, p.y + ny * p.r, nx, ny, depth]] : null;
    }
    const found = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = corner(p, i), depth = x * nx + y * ny - limit;
      if (depth > 0) found.push([x, y, nx, ny, depth]);
    }
    return found.length ? found : null;
  }

  // ---------- the step ----------
  // controls: {ownerId: {x, keys: {button: pressed}, fire}}; `fire` sets off everything (CPUs). Call with any dt; physics runs in fixed substeps.
  function step(state, controls, dt) {
    state.events = state.opening.splice(0);
    state.owed += Math.min(dt, .1);
    for (const p of state.parts) {
      const control = p.owner !== null && controls[p.owner];
      if (control && Number.isFinite(control.aim) && aimable(p.type) && attached(state, p) && !stunned(state, p.body)) p.aim = control.aim;
      if (control && (control.fire || control.keys?.[p.key ?? 0])) fire(state, p, control.fire);
    }
    while (state.owed >= SUB) {
      state.owed -= SUB;
      // Where things were one physics step ago, so the screen can draw between steps and not judder.
      if (state.owed < SUB) { for (const p of state.parts) { p.px = p.x; p.py = p.y; } for (const b of state.bodies) b.pa = b.a; }
      substep(state, controls);
    }
    return state.events;
  }

  const wheelish = p => Boolean(PIECES[p.type]?.speed);

  function forces(state, controls) {
    for (const body of state.bodies) {
      if (body.paused && state.time >= body.paused) {   // time starts again, at the speed it stopped
        body.paused = 0; body.fixed = false;
        weigh(body);
        Object.assign(body, body.held);
      }
      if (body.fixed) { body.vx = body.vy = body.w = 0; continue; }
      body.vy += state.gravity * SUB;
      body.vx *= .9995; body.w *= .998;
      if (state.hiccup > state.time && Math.floor(state.time) % 2) body.vy -= state.gravity * 1.9 * SUB;
      if (body.brolly && body.main) body.vy = Math.min(body.vy, 6 / body.brolly);
      if (body.stab && body.main && !(body.dryer > state.time)) {
        const lean = Math.atan2(body.s, body.c);
        body.w -= (lean * 45 + body.w * 3) * body.stab * SUB;
        if (Math.abs(lean) > .45) nag(state, body.parts.find(q => q.type === 'stabiliser'));
      }
      if (body.sneeze?.left && state.time > body.sneeze.next) {
        body.sneeze = {...body.sneeze, left: body.sneeze.left - 1, next: state.time + .5};
        impulse(body, body.x, body.y, body.sneeze.way * 7 * Math.min(body.mass, 14), -3 * Math.min(body.mass, 14));
        const gun = body.parts.find(q => PIECES[q.type].fire && !(q.ready > state.time));
        if (gun) gun.ready = state.time + PIECES[gun.type].fire;
        state.events.push({type: 'sneeze', x: body.x, y: body.y});
      }
      if (body.flip > state.time) body.vy -= state.gravity * 1.9 * SUB;
      if (body.float) body.vy -= state.gravity * .4 * SUB;   // rockets arc only a little
      const kind = body.parts[0].type;
      if (kind === 'nana') {   // out, then back to the hand that threw it
        body.vy -= state.gravity * .55 * SUB;   // it dips a little on the way
        body.w = 14;
        const age = state.time - body.born, home = body.home;
        if (age > .45) {
          const dx = home.x - body.x, dy = home.y - body.y, d = Math.hypot(dx, dy) || 1;
          body.vx += (dx / d * 60 - body.vx) * 3 * SUB; body.vy += (dy / d * 60 - body.vy) * 3 * SUB;
          if (d < 1) body.until = state.time;
        }
      }
      if (kind === 'missile') {   // weaves about while homing in
        body.vy -= state.gravity * SUB;
        const me = body.parts[0], q = state.time - body.born > .25 && nearest(state, me, 99);
        if (q) {
          const d = Math.hypot(q.x - me.x, q.y - me.y) || 1;
          body.vx += ((q.x - me.x) / d * 17 - body.vx) * 3 * SUB; body.vy += ((q.y - me.y) / d * 17 - body.vy) * 3 * SUB;
        }
        const swerve = Math.sin(state.time * 16 + body.wild) * 70 * SUB, speed = Math.hypot(body.vx, body.vy) || 1;
        body.vx -= body.vy / speed * swerve; body.vy += body.vx / speed * swerve;
        body.a = Math.atan2(body.vy, body.vx); body.w = 0;
      }
      if (kind === 'honker' && !state.over && !(body.hop > state.time)) {
        const goose = body.parts[0], q = nearest(state, goose, 99);
        if (q) { body.hop = state.time + .55; body.vx = Math.max(-9, Math.min(9, (q.x - goose.x) * 4)); body.vy = q.y < goose.y - 1 ? -13 : q.y > goose.y + 1 ? 7 : -7; }
      }
      if (kind === 'honker') body.w = -body.a * 8;   // a goose stays on its feet
      if (body.main && body.bees?.until > state.time) {
        state.power = body.bees.boost;
        for (const p of body.parts) damage(state, p, 5 * SUB, p.x, p.y, body.bees.by);
        state.power = 1;
        body.w += Math.sin(state.time * 25) * 6 * SUB;
      }
      if (state.over && state.arena === 'sumo' && body.main) body.vx *= .97;   // the winner doesn't skate into the lava
    }
    const heavier = new Set();
    for (const p of state.parts) {
      p.drive = 0;
      const mass = p.lightUntil > state.time ? p.m0 / 3 : p.m0;
      if (p.m !== mass) { p.m = mass; heavier.add(p.body); }
      if (p.wand && state.time > p.wand.until) {
        const was = p.wand;
        p.wand = null;
        Object.assign(p, {type: was.type, hp: was.hp, max: was.max, r: was.r, round: was.round, m0: was.m0, ready: state.time + 1});
      }
      if (p.gift && state.time >= p.gift.at && p.hp > 0) {
        const {power, boost} = p.gift;
        p.gift = null;
        state.power = boost;
        state.events.push({type: 'boom', part: p, x: p.x, y: p.y, small: true});
        explode(state, p.x, p.y, power, null);
      }
      if (p.fuse && p.hp > 0) {   // something stuck on: a hot potato, or a rocket carrying it off
        state.power = p.fuse.boost;
        if (p.fuse.lift) { p.body.vy -= state.gravity * 1.7 * SUB; p.body.w += 5 * SUB; }
        if (state.time >= p.fuse.at) {
          const {power} = p.fuse;
          p.fuse = null;
          state.events.push({type: 'boom', part: p, x: p.x, y: p.y, small: true});
          explode(state, p.x, p.y, power, null);
        }
      }
      state.power = p.boost;
      if (!attached(state, p)) continue;
      const body = p.body;
      GADGETS[p.type]?.tick?.(state, p, body);
      if (p.copied) GADGETS[p.copied]?.tick?.(state, p, body);
      if (body.ghost > state.time) for (const q of state.parts) if (!allied(state, p.team, q.team) && q.body.main && Math.hypot(q.x - p.x, q.y - p.y) < .9) damage(state, q, 20 * SUB, q.x, q.y, p.owner);
      if (p.type === 'clock' && !(p.next > state.time)) {
        p.next = state.time + .25;
        p.past = [...p.past ?? [], {x: body.x, y: body.y, a: body.a, hp: body.parts.map(q => [q, q.hp])}].slice(-8);
      }
      if (p.type === 'balloon') impulse(body, p.x, p.y, 0, -52 * (p.super ? 1.6 : 1) * SUB);
      if (p.thrust > state.time) impulse(body, p.x, p.y, Math.cos(facing(p)) * 260 * SUB, Math.sin(facing(p)) * 260 * SUB);
      if (p.type === 'magnet') {
        for (const other of state.bodies) {
          const dx = p.x - other.x, d = Math.hypot(dx, p.y - other.y);
          if (!allied(state, p.team, other.team) && other.main && d < 8 && d > 1) { other.vx += dx / d * 12 * p.boost * SUB; body.vx -= dx / d * 3 * SUB; }
        }
      }
      if (p.type === 'fan') {
        const ux = Math.cos(facing(p)), uy = Math.sin(facing(p));
        for (const other of state.bodies) {
          if (other === body || allied(state, p.team, other.team) && other.main || Math.hypot(other.x - p.x, other.y - p.y) > 7 || aimed(p, other.x, other.y) < .7) continue;
          other.vx += ux * 26 * state.fan * p.boost * SUB; other.vy += (uy * 26 - 4) * state.fan * p.boost * SUB;
          impulse(body, p.x, p.y, -ux * 9 * state.fan * SUB, -uy * 9 * state.fan * SUB);
        }
      }
      if (p.burn > state.time) {
        for (const q of state.parts) if (!allied(state, p.team, q.team) && q.body.main && Math.hypot(q.x - p.x, q.y - p.y) < 3.8 && aimed(p, q.x, q.y) > .8) damage(state, q, 26 * SUB, q.x, q.y, p.owner);
      }
      if (p.hover > state.time) body.hovering = true;
      if (p.hole?.until > state.time) {
        for (const other of state.bodies) {
          if (other === body || allied(state, p.team, other.team) && other.main) continue;
          const dx = p.hole.x - other.x, dy = p.hole.y - other.y, d = Math.hypot(dx, dy) || 1;
          if (d > 10) continue;
          other.vx += dx / d * 60 * SUB; other.vy += dy / d * 60 * SUB - state.gravity * .6 * SUB;
          for (const q of other.parts) if (Math.hypot(q.x - p.hole.x, q.y - p.hole.y) < 2) damage(state, q, 20 * SUB, q.x, q.y, p.owner);
        }
      }
      if (p.type === 'toolkit') {
        for (const q of body.parts) if (q.hp < q.max && Math.abs(q.gx - p.gx) <= 1 && Math.abs(q.gy - p.gy) <= 1) q.hp = Math.min(q.max, q.hp + 5 * p.boost * SUB);
      }
      if (p.storm?.left && state.time > p.storm.next) {
        const prey = state.parts.filter(q => !allied(state, p.team, q.team) && q.body.main && q.hp > 0);
        const q = prey[Math.floor(state.random() * prey.length)];
        p.storm = {left: p.storm.left - 1, next: state.time + .45};
        if (q) { state.events.push({type: 'thunder', x: q.x, y: q.y}); damage(state, q, 22, q.x, q.y, p.owner); }
      }
      if (!wheelish(p) || state.over || stunned(state, body) || body.slip > state.time) continue;
      const boot = body.parts.find(q => q.type === 'parkingboot' && q.hp > 0 && Math.abs(q.gx - p.gx) + Math.abs(q.gy - p.gy) <= (q.super ? 2 : 1));
      if (boot) { nag(state, boot, 4); continue; }
      const stick = controls[p.owner]?.x ?? 0;
      // Charge, then back off for another run-up.
      const auto = (Math.sign(foe(state, p.team).x - state.cores[p.team].x) || 1) * (state.time % 3.6 < 2.7 ? 1 : -.8);
      // Left to itself a bot brakes at the edge of the platform; a player's stick can still drive it off.
      const ledge = auto < 0 ? body.x - state.floor[0] : state.floor[1] - body.x;
      let want = Math.abs(stick) > .4 ? Math.sign(stick) : ledge < 3.5 ? -auto * .5 : auto;
      if (body.remote?.until > state.time) {   // somebody else has the remote
        const theirs = controls[body.remote.by]?.x ?? 0;
        want = Math.abs(theirs) > .4 ? Math.sign(theirs) : -auto;
      }
      if (body.panic > state.time) want = -want;
      let speed = PIECES[p.type].speed;
      if (p.type === 'trolley') {
        const beat = (state.time + p.gx * .37) % 4;
        if (beat > 3 && !(p.squeaked > state.time)) { p.squeaked = state.time + 2; tell(state, p); }
        if (beat > 3.5) want = -want;
      }
      if (p.type === 'hamster') {
        const way = Math.sign(want);
        if (way !== p.way) { p.way = way; p.run = 0; }
        p.run += SUB;
        speed += Math.min(p.super ? 14 : 10, p.run * 4) - 2;
        if (p.run > 2) nag(state, p, 3);
      }
      speed *= (body.wired > state.time ? 1.6 : body.crash > state.time ? .4 : 1) * (body.stink > state.time ? .5 : 1) * (state.rush > state.time ? 3 : 1);
      p.drive = (body.jam > state.time ? Math.sin(state.time * 9) : want) * speed * (p.super ? 1.35 : 1) * (state.chaos === 'turbo' ? 1.7 : 1);
      p.spin += p.drive * SUB * 2;
      // Spinning wheels in the air tip the bot, which is how a flipped one rolls back.
      if (p.ground < state.time) body.w -= want * 1.4 * SUB * (state.gravity / GRAVITY);
    }
    state.power = 1;
    for (const body of heavier) if (body.parts.length) weigh(body);
    // A hover is one gentle lift per bot however many hats it wears, and it stops well short of the ceiling.
    for (const body of state.bodies) {
      if (body.hovering && body.y > FLOOR - 5.5 && body.vy > -5) body.vy -= state.gravity * 1.5 * SUB;
      body.hovering = false;
    }
    // An upturned bot gets a kick after a moment, so nobody lies on their back all round.
    for (const body of state.bodies) {
      if (!body.main || state.over || body.fixed || body.dryer > state.time) continue;
      body.stuck = Math.cos(body.a) < .35 && Math.abs(body.w) < 2.5 ? (body.stuck ?? 0) + SUB : 0;
      if (body.stuck > 1.4) {
        body.stuck = 0;
        body.vy = -14; body.vx = (state.w / 2 - body.x) * .2; body.w = -Math.atan2(body.s, body.c) / (25 / state.gravity);   // just enough spin to land level
        state.events.push({type: 'hop', x: body.x, y: body.y});
      }
    }
  }

  // Things that fall out of the sky, spuds that expire and whatever drops in the lava.
  function weather(state) {
    if ((state.chaos === 'meteors' || state.chaos === 'chickens') && !state.over && state.time > state.drop) {
      const x = 3 + state.random() * (state.w - 6);
      if (state.chaos === 'chickens') { state.drop = state.time + .9 * W / state.w; loose(state, 'chicken', 0, x, 1); }
      else { state.drop = state.time + 2.4; const rock = loose(state, 'shot', 0, x, 1, {meteor: true, until: state.time + 6}); rock.vx = (state.random() - .5) * 6; rock.vy = 8; }
    }
    for (const body of state.bodies) {
      if (body.until < state.time) for (const p of body.parts) p.hp = 0, state.dirty = true;
      for (const p of body.parts) {
        if (p.hp > 0 && p.y > FLOOR + 3.5) {
          const bot = body.main && p === state.cores[p.team];
          p.hp = 0; state.dirty = true;
          state.events.push({type: 'melt', part: p, x: p.x, y: FLOOR + 2, core: bot});
        }
      }
    }
    state.ropes = state.ropes.filter(rope => !(rope.until < state.time));
  }

  function contacts(state) {
    const list = [];
    const add = (a, b, found, more) => {
      for (const [x, y, nx, ny, depth] of found) list.push({a, b, x, y, nx, ny, depth, jn: 0, jt: 0, ...more});
    };
    const {parts, walls, floor} = state;
    for (let i = 0; i < parts.length; i++) {
      const a = parts[i];
      if (a.hp <= 0) continue;
      // Past the edge of the platform there is no floor, and below its top nothing snaps back up.
      if (!a.body.fixed && a.x > floor[0] && a.x < floor[1] && a.y < FLOOR + .5) {
        const found = edge(a, 0, 1, FLOOR);
        if (found) add(a, null, found);
      }
      for (const [nx, ny, limit] of [[-1, 0, -walls[0]], [1, 0, walls[1]], [0, -1, 0]]) {
        const found = !a.body.fixed && edge(a, nx, ny, limit);
        if (found) add(a, null, found, {wall: true});
      }
      for (const rock of a.body.fixed ? [] : state.statics) {
        if (Math.abs(a.x - rock.x) > rock.r + 1.5) continue;
        const found = a.round ? circles(a, rock) : circleBox(rock, a)?.map(([x, y, nx, ny, depth]) => [x, y, -nx, -ny, depth]);
        if (found) add(a, null, found, {rock});
      }
      for (let j = i + 1; j < parts.length; j++) {
        const b = parts[j];
        if (b.hp <= 0 || a.body === b.body || a.body.fixed && b.body.fixed || a.body.anchor?.body === b.body || b.body.anchor?.body === a.body) continue;
        if (a.body.from?.main && b.body === a.body.from || b.body.from?.main && a.body === b.body.from) continue;
        if (a.body.from && a.body.from === b.body.from) continue;   // one volley doesn't knock itself about
        if (a.body.ghost > state.time || b.body.ghost > state.time) continue;
        const reach = a.r + b.r + .45;
        if (Math.abs(a.x - b.x) > reach || Math.abs(a.y - b.y) > reach) continue;
        const found = touching(a, b);
        if (found) add(a, b, found);
      }
    }
    return list;
  }

  // Sets up one contact and works out what the crash does.
  function prepare(state, k) {
    const {a, b, nx, ny} = k, A = a.body, B = b?.body;
    k.rax = k.x - A.x; k.ray = k.y - A.y;
    if (B) { k.rbx = k.x - B.x; k.rby = k.y - B.y; }
    const mass = (tx, ty) => {
      let total = A.im + (k.rax * ty - k.ray * tx) ** 2 * A.ii;
      if (B) total += B.im + (k.rbx * ty - k.rby * tx) ** 2 * B.ii;
      return 1 / total;
    };
    k.mn = mass(nx, ny); k.mt = mass(-ny, nx);
    let vx = -(A.vx - A.w * k.ray), vy = -(A.vy + A.w * k.rax);
    if (B) { vx += B.vx - B.w * k.rby; vy += B.vy + B.w * k.rbx; }
    else if (k.wall && nx) vx -= state.wallSpeed * nx;
    const closing = -(vx * nx + vy * ny);
    // Push overlaps out gently and let hard hits bounce.
    k.target = Math.max(closing > 3 ? closing * .3 : 0, Math.min(3, .18 / SUB * Math.max(0, k.depth - .012)));
    const boing = state.rubber > state.time || a.type === 'bumper' || b?.type === 'bumper' || k.rock?.bouncy || a.type === 'beach' || b?.type === 'beach';
    if (boing && closing > 1.5) {
      k.target = Math.max(k.target, Math.min(17, closing * 1.05 + 4));
      if (closing > 4) state.events.push({type: 'boing', x: k.x, y: k.y});
    }
    const driver = a.drive && ny > .5 ? a : b?.drive && ny < -.5 ? b : null;
    k.drive = driver ? driver.drive : 0;
    k.mu = driver ? 1.5 : (wheelish(a) || b && wheelish(b)) ? (state.over ? .6 : .15) : B ? .35 : .28;
    // Motors are limited to what gravity can hold down, or every launch would be a backflip.
    k.cap = driver ? 62 * SUB * (state.gravity / GRAVITY) * (state.chaos === 'turbo' ? 1.5 : 1) * (driver.type === 'slick' ? 1.35 : 1) * (driver.body.wired > state.time || state.rush > state.time ? 1.5 : 1) : Infinity;
    k.mu *= k.wall ? 0 : driver?.type === 'studded' ? 1 : state.grip;
    if (driver) driver.ground = state.time + .1;

    if (!B) {
      if (ny > .5 && closing > 6) state.events.push({type: 'thud', x: k.x, y: k.y, amount: closing});
      if (closing > 13 && a.hurt <= state.time) { a.hurt = state.time + .25; damage(state, a, (closing - 13) * 3 * cushion(state, a), k.x, k.y); }
      if (a.body.meteor) blast(state, a);
      return;
    }
    if (state.over) return;
    // Anything dropping out of the sky bounces off an umbrella.
    for (const [sky, under] of [[a, b], [b, a]]) {
      if (under.body.brolly && sky.y < under.y && (sky.body.meteor || sky.type === 'bigduck' || sky.type === 'beach' || sky.type === 'chicken' && !sky.body.main)) {
        if (sky.body.vy > -6) { sky.body.vy = -14; sky.body.vx = (sky.x - under.x) * 4; tell(state, under.body.parts.find(q => q.type === 'umbrella')); }
        return;
      }
      // A present jumps to whatever other bot it touches, team mates and all.
      if (sky.gift && under.body.main && !(sky.gift.hold > state.time)) { under.gift = {...sky.gift, hold: state.time + .4}; sky.gift = null; tell(state, under, {type: 'present'}); }
    }
    if (a.body.meteor) return blast(state, a);
    if (b.body.meteor) return blast(state, b);
    const both = [a.hp > 0, b.hp > 0];   // a crash lands on both at once, so neither side goes first
    state.power = a.boost;
    if (both[0]) strike(state, a, b, closing, k);
    state.power = b.boost;
    if (both[1]) strike(state, b, a, closing, k);
    state.power = 1;
  }

  function blast(state, rock, power = 45) {
    if (rock.hp <= 0) return;
    rock.hp = 0;
    state.dirty = true;
    state.events.push({type: 'boom', part: rock, x: rock.x, y: rock.y, small: true});
    const was = state.power;
    state.power = rock.boost;
    explode(state, rock.x, rock.y, power, rock);
    state.power = was;
  }

  // What a does to b on contact.
  function strike(state, a, b, closing, k) {
    const foes = !allied(state, a.team, b.team) || !b.body.main;
    if (!foes) return;
    const live = attached(state, a);
    if (SHOTS[a.type]) {
      if (a.hp > 0 && b.body.main) { SHOTS[a.type](state, a, b, k); a.hp = 0; state.dirty = true; }
      return;
    }
    if (live) GADGETS[a.type]?.touch?.(state, a, b, k);
    if (b.type === 'whoopee' && closing > 4 && attached(state, b) && !(b.ready > state.time)) {
      b.ready = state.time + 4;
      state.zones.push({kind: 'stink', x: b.x, y: b.y, r: b.super ? 5 : 3.2, until: state.time + (b.super ? 5 : 3), team: b.team});
      tell(state, b);
    }
    if (a.type === 'trap') { if (b.body.main) blast(state, a, 50); return; }
    if (a.type === 'kernel') {
      if (a.hp > 0 && b.body.main) { damage(state, b, 9, k.x, k.y, a.owner); a.hp = 0; state.dirty = true; }
      return;
    }
    if (live && a.type === 'glue' && b.body.main && !(b.body.glued > state.time)) {
      b.body.glued = state.time + 3.5;
      if (a.super) damage(state, b, 25, k.x, k.y, a.owner);
      state.ropes.push({from: a, to: b, length: Math.hypot(b.x - a.x, b.y - a.y), until: state.time + (a.super ? 3.4 : 2)});
      state.events.push({type: 'glue', x: k.x, y: k.y});
    }
    if ((a.type === 'skyrocket' || a.type === 'shot' && a.body.hot) && a.hp > 0 && b.body.main) {
      const up = a.type === 'skyrocket';
      b.fuse = {at: state.time + (up ? .9 : 1.2), power: up ? 16 : 20, lift: up, boost: a.boost};
      a.hp = 0;
      state.dirty = true;
      state.events.push({type: 'glue', x: k.x, y: k.y});
      return;
    }
    if (live && a.type === 'fangs' && b.body.main) {
      damage(state, b, 34 * SUB, k.x, k.y, a.owner);
      const core = state.cores[a.team];
      core.hp = Math.min(core.max, core.hp + 20 * a.boost * SUB);
    }
    if (live && a.type === 'drill') damage(state, b, (PIECES[b.type].kind === 'body' ? 120 : 45) * (a.bore > state.time ? 2.5 : 1) * aimed(a, k.x, k.y) * SUB, k.x, k.y, a.owner);
    if (live && a.type === 'studded') damage(state, b, 35 * SUB, k.x, k.y, a.owner);
    if (live && a.type === 'cactus') damage(state, b, 24 * SUB, k.x, k.y, a.owner);
    if (live && a.type === 'saw') damage(state, b, 70 * aimed(a, k.x, k.y) * SUB, k.x, k.y, a.owner);
    damage(state, b, (state.time > SUDDEN ? 26 : 3) * SUB, k.x, k.y);   // grinding
    if (closing < 3.5 || b.hurt > state.time) return;
    if (live && a.super && a.type === 'bumper') damage(state, b, 25, k.x, k.y, a.owner);
    b.hurt = state.time + .2;
    const sharp = live && a.type === 'spike' ? 1 + 3.5 * aimed(a, k.x, k.y) : a.type === 'ball' ? 1.5 : a.type === 'shot' ? 1.2 : a.type === 'bigduck' ? 1.1 : a.type === 'nana' ? 1.4 : a.type === 'bowl' ? .9 : a.type === 'honker' ? .8 : a.type === 'rocket' && a.thrust > state.time ? 3 : 1;
    const weight = body => body.parts.reduce((mass, p) => mass - (p.type === 'anvil' ? p.m : 0), body.mass);   // dead weight adds no punch
    const heft = Math.max(.7, Math.min(1.5, .5 + .5 * weight(a.body) / weight(b.body)));
    damage(state, b, Math.min(closing - 3, 14) * 5 * sharp * heft * (a.type === 'beach' ? .3 : 1) * (a.body.dryer > state.time ? 3 : 1) * (a.body.ram?.until > state.time ? a.body.ram.by : 1) * cushion(state, b), k.x, k.y, a.owner);
    if (a.type === 'shot') a.body.until = Math.min(a.body.until, state.time + .12);
  }

  function solve(state, k) {
    const {a, b, nx, ny, rax, ray, rbx, rby} = k, A = a.body, B = b?.body;
    const relative = (tx, ty) => {
      let vx = -(A.vx - A.w * ray), vy = -(A.vy + A.w * rax);
      if (B) { vx += B.vx - B.w * rby; vy += B.vy + B.w * rbx; }
      else if (k.wall && nx) vx -= state.wallSpeed * nx;
      return vx * tx + vy * ty;
    };
    const apply = (jx, jy) => {
      A.vx -= jx * A.im; A.vy -= jy * A.im; A.w -= (rax * jy - ray * jx) * A.ii;
      if (B) { B.vx += jx * B.im; B.vy += jy * B.im; B.w += (rbx * jy - rby * jx) * B.ii; }
    };
    const vn = relative(nx, ny);   // against the floor and walls this is how fast a is leaving them
    const jn = Math.max(0, k.jn + (k.target - vn) * k.mn);
    apply(nx * (jn - k.jn), ny * (jn - k.jn));
    k.jn = jn;
    const tx = -ny, ty = nx, vt = relative(tx, ty);
    const limit = Math.min(k.mu * k.jn, k.cap);
    const jt = Math.max(-limit, Math.min(limit, k.jt + (k.drive - vt) * k.mt));
    apply(tx * (jt - k.jt), ty * (jt - k.jt));
    k.jt = jt;
  }

  // Chains and plunger lines only pull. Both ends are parts, so the pull acts where they are bolted.
  function tether(rope) {
    const p = rope.from, q = rope.to, A = p.body, B = q.body;
    if (!A.im && !B.im) return;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (A === B || d <= rope.length || d === 0) return;
    const nx = dx / d, ny = dy / d, rax = p.x - A.x, ray = p.y - A.y, rbx = q.x - B.x, rby = q.y - B.y;
    const vn = (B.vx - B.w * rby - A.vx + A.w * ray) * nx + (B.vy + B.w * rbx - A.vy - A.w * rax) * ny;
    const mass = 1 / (A.im + B.im + (rax * ny - ray * nx) ** 2 * A.ii + (rbx * ny - rby * nx) ** 2 * B.ii);
    const j = Math.max(0, (vn + Math.min(rope.reel ?? 6, (d - rope.length) * 25)) * mass);
    impulse(B, q.x, q.y, -nx * j, -ny * j);
    impulse(A, p.x, p.y, nx * j, ny * j);
  }

  function substep(state, controls) {
    state.time += SUB;
    const squeeze = state.squeeze > state.time ? 4 : 0;
    if (state.arena === 'sumo') {   // the platform crumbles instead
      if (state.time > SUDDEN || squeeze || state.squeeze) {
        const inset = 6 + Math.min(state.w / 2 - 9, Math.max(0, state.time - SUDDEN) * .5 * state.w / W + squeeze * .5);
        state.floor = [inset, state.w - inset];
      }
    } else if (state.time > SUDDEN || state.squeeze) {   // the walls close in so nobody can hide
      const most = state.w / 2 - 5, pace = .9 * state.w / W;
      const inset = Math.min(most, Math.max(0, state.time - SUDDEN) * pace + squeeze);
      state.wallSpeed = inset < most && state.time > SUDDEN ? pace : 0;
      state.walls = [inset, state.w - inset];
    }
    if (state.shift && state.time > state.shift) { state.shift = 0; Object.assign(state, state.base); }
    if (state.zones.length) zones(state);
    for (const rope of state.ropes) if (rope.reel) rope.length = Math.max(2, rope.length - rope.reel * SUB);
    weather(state);
    forces(state, controls);
    const list = contacts(state);
    for (const k of list) prepare(state, k);
    const kicked = state.bodies.filter(body => body.kick).map(body => [body, body.vx, body.vy]);
    for (let i = 0; i < 8; i++) {
      // Back and forth, so the left-hand bot doesn't always get the first say.
      for (let n = 0; n < list.length; n++) solve(state, list[(i + Math.round(state.time / SUB)) % 2 ? list.length - 1 - n : n]);
      for (const rope of state.ropes) tether(rope);
    }
    // The Kick Me sign: real knocks carry it further, resting on the floor does not.
    for (const [body, vx, vy] of kicked) {
      const dx = body.vx - vx, dy = body.vy - vy;
      if (Math.hypot(dx, dy) > 2.5) {
        body.vx = vx + dx * body.kick; body.vy = vy + dy * body.kick;
        nag(state, body.parts.find(q => q.type === 'kickme'), 1);
      }
    }
    for (const body of state.bodies) {
      if (body.anchored > state.time) { body.vx = body.w = 0; body.vy = Math.max(0, body.vy); }
      if (body.dryer > state.time) body.w = 13 * body.spun;
      const speed = Math.hypot(body.vx, body.vy);
      if (speed > 40) { body.vx *= 40 / speed; body.vy *= 40 / speed; }
      if (body.parts[0].type === 'beach') body.vy -= state.gravity * .6 * SUB;   // it floats down
      body.w = Math.max(-14, Math.min(14, body.w));
      body.x += body.vx * SUB; body.y += body.vy * SUB; body.a += body.w * SUB;
      pose(body);
    }
    if (state.dirty) shatter(state);
    if (!state.over) judge(state);
  }

  function health(state, team) {
    const mine = state.parts.filter(p => p.team === team && p.body.main);
    return {core: Math.max(0, state.cores[team].hp) / state.cores[team].max, body: mine.length / state.total[team]};
  }

  // The winner is a side. Last side with a living core takes it; at the bell, the one with most left.
  function judge(state) {
    const alive = [...new Set(state.sides.filter((side, team) => state.cores[team].hp > 0))];
    let winner = null;
    if (alive.length <= 1) winner = alive[0] ?? -1;
    else if (state.time >= LIMIT) {
      const scores = alive.map(side => [side, state.sides.reduce((sum, other, team) => {
        if (other !== side || state.cores[team].hp <= 0) return sum;
        const h = health(state, team);
        return sum + h.core * 2 + h.body;
      }, 0)]).sort((a, b) => b[1] - a[1]);
      winner = scores[0][1] - scores[1][1] < .001 ? -1 : scores[0][0];
    }
    if (winner === null) return;
    state.over = true;
    state.winner = winner;   // -1 is a draw
    state.events.push({type: 'over', winner});
  }

  const api = {aimable, facing, SUB, stats, TIERS, ARENAS, CHAOS, BOSSES, bossGrid, COLS, ROWS, W, FLOOR, LIMIT, SUDDEN, PIECES, DIRS, newGrid, canPlace, place, prune, wear, mirror, deal, createFight, step, health, attached, allied, foe};
  if (typeof module !== 'undefined') module.exports = api;
  else window.brawl = api;
})();
