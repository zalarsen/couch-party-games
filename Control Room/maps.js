'use strict';
// The four parks. Data only: sim.js reads the collisions and zones, art.js draws them.
// +x is east, +z is south. Walls are [x, z, width, depth] rectangles; `water` can't be walked on either.
(() => {
  const ride = (key, type, name, x, z, solid) => ({key, type, name, x, z, solid});
  const spots = list => list.map(([x, z]) => ({x, z}));
  // A straight line of wall with gaps: run('h', z, x0, x1, [gap centres]).
  function line(axis, at, from, to, gaps = [], gap = 8, thick = 2) {
    const out = [];
    let start = from;
    for (const g of [...gaps, to + gap / 2]) {
      const end = Math.min(to, g - gap / 2);
      if (end - start > .5) out.push(axis === 'h' ? [(start + end) / 2, at, end - start, thick] : [at, (start + end) / 2, thick, end - start]);
      start = g + gap / 2;
    }
    return out;
  }
  // Scenery that blocks the way, scattered the same way every time.
  function grove(cx, cz, rx, rz, count, seed) {
    return Array.from({length: count}, (_, i) => {
      const a = (seed + i) * 2.39996, d = Math.sqrt((i + .5) / count);
      return {x: Math.round((cx + Math.cos(a) * d * rx) * 10) / 10, z: Math.round((cz + Math.sin(a) * d * rz) * 10) / 10, r: .8};
    });
  }

  const maps = {
    pier: {
      name: 'Midnight Pier', blurb: 'Moving walkways race you across a boardwalk full of open water.',
      twist: 'WALKWAYS carry you. Ride them the right way and you fly.',
      half: [50, 36], spawn: {x: 0, z: 8},
      rides: [
        ride('ferris', 'ferris', 'Ferris Wheel', -36, -22, 5), ride('coaster', 'coaster', 'Cyclone Coaster', 36, -22, 6),
        ride('carousel', 'carousel', 'Carousel', -38, 20, 4.5), ride('splash', 'splash', 'Splash Ride', 36, 20, 5),
        ride('bumper', 'bumper', 'Bumper Cars', 0, -26, 4.5), ride('swing', 'swing', 'Pirate Ship', -12, 24, 4),
        ride('drop', 'drop', 'Lighthouse Drop', 14, -8, 3), ride('snacks', 'stand', 'Snack Stand', -16, -6, 2.4),
      ],
      walls: [],
      water: [[-20, 6, 14, 10], [20, 8, 14, 12], [0, -12, 14, 6], [-42, -2, 10, 12], [42, -2, 10, 12], [14, 27, 12, 8]],
      trees: [], tree: null,
      zones: [
        {kind: 'belt', x: 0, z: -2, w: 56, d: 4, dx: 1, dz: 0}, {kind: 'belt', x: 0, z: 16, w: 40, d: 4, dx: -1, dz: 0},
        {kind: 'belt', x: -28, z: 0, w: 4, d: 32, dx: 0, dz: -1}, {kind: 'belt', x: 30, z: 0, w: 4, d: 32, dx: 0, dz: 1},
      ],
      portals: [],
      items: {fuse: [-8, 6], gear: [8, 6], water: [-6, -18], corn: [4, 28]},
      itemNames: {fuse: 'Fuse', gear: 'Gear', water: 'Water', corn: 'Popcorn'},
      places: {fuse: 'the plaza', gear: 'the plaza', water: 'the north dock', corn: 'the south dock'},
      breakers: spots([[-46, -10], [46, -10], [-28, 32], [28, -32]]),
      tiedowns: spots([[-46, -32], [-18, -20], [18, -20], [46, -32], [-46, 32], [46, 32], [0, 33], [-22, 14], [22, -4], [0, -33]]),
      alarms: {blackout: 'TOTAL BLACKOUT', storm: 'SEA STORM'}, tie: 'Tie down the tents',
      theme: {sky: '#35336a', ground: '#946650', alt: '#855a48', path: '#c99a72', wall: '#6d4a3a', water: '#1d5c86', pad: '#5d4a63', sea: '#163e5e',
        accent: ['#ff6d94', '#ffd166', '#65e7cb', '#7abaff']},
    },
    frost: {
      name: 'Frostbite Peak', blurb: 'A frozen summit: skate the lake, ride the chairlift over the cliffs.',
      twist: 'ICE keeps you sliding. CHAIRLIFT pads carry you over the cliffs.',
      half: [52, 40], spawn: {x: 4, z: 22},
      rides: [
        ride('ferris', 'ferris', 'Aurora Wheel', -38, -26, 5), ride('coaster', 'coaster', 'Avalanche Coaster', 36, -28, 6),
        ride('carousel', 'carousel', 'Ice Carousel', 0, 0, 4.5), ride('splash', 'splash', 'Sled Flume', 40, 24, 5),
        ride('drop', 'drop', 'Icicle Drop', 0, -30, 3.5), ride('swing', 'swing', 'Yeti Swing', -38, 22, 4),
        ride('bumper', 'bumper', 'Snowball Bumpers', 30, -2, 4.5), ride('snacks', 'stand', 'Cocoa Cabin', -28, -2, 2.6),
      ],
      walls: [...line('h', -14, -52, 52, [-22, 22], 7, 3), ...line('h', 14, -52, 20, [-30, 4], 8, 3), ...line('v', 18, 14, 40, [28], 8, 3)],
      water: [],
      trees: [...grove(-44, 4, 6, 7, 14, 1), ...grove(18, -22, 6, 5, 12, 40), ...grove(-18, -28, 6, 7, 14, 90), ...grove(46, 4, 4, 8, 10, 140), ...grove(10, 30, 5, 6, 10, 200)],
      tree: 'pine',
      zones: [{kind: 'ice', x: 0, z: 0, w: 34, d: 22}, {kind: 'ice', x: 30, z: 22, w: 8, d: 24}, {kind: 'ice', x: -30, z: -24, w: 6, d: 14}],
      portals: [[{x: -46, z: -8}, {x: -46, z: 34}], [{x: 8, z: -20}, {x: -12, z: 34}], [{x: 46, z: -36}, {x: 24, z: 8}]],
      items: {fuse: [-14, 26], gear: [46, -8], water: [-12, -20], corn: [28, 34]},
      itemNames: {fuse: 'Fuse', gear: 'Gear', water: 'Hot Water', corn: 'Marshmallows'},
      places: {fuse: 'base camp', gear: 'the east ridge', water: 'the summit spring', corn: 'the sled barn'},
      breakers: spots([[-48, -36], [48, -18], [-48, 36], [12, 20]]),
      tiedowns: spots([[-28, -36], [24, -36], [48, -20], [-48, -18], [-22, 8], [22, 8], [-20, 34], [48, 36], [-4, -20], [34, 10]]),
      alarms: {blackout: 'GENERATOR FROZE', storm: 'AVALANCHE WARNING'}, tie: 'Hammer in the snow fences',
      theme: {sky: '#1c3357', ground: '#e6f0fb', alt: '#d6e6f6', path: '#aebfd6', wall: '#7f93ad', water: '#2a6c9c', pad: '#9fb4cf', sea: '#c4d6ea',
        accent: ['#4aa8ff', '#b08cff', '#48d6c8', '#ff7a7a']},
    },
    temple: {
      name: 'Lost Temple', blurb: 'A jungle maze split by a river, with a pyramid in the way.',
      twist: 'Only BRIDGES cross the river. MUD slows you. Learn the maze.',
      half: [50, 40], spawn: {x: 0, z: 16},
      rides: [
        ride('pyramid', 'drop', 'Sun God Drop', 0, -24, 5), ride('ferris', 'ferris', 'Idol Wheel', -36, -26, 5),
        ride('coaster', 'coaster', 'Serpent Coaster', 36, -26, 6), ride('splash', 'splash', 'Croc Rapids', -36, 24, 5),
        ride('carousel', 'carousel', 'Beast Carousel', 36, 24, 4.5), ride('swing', 'swing', 'Vine Swing', 0, 30, 4),
        ride('bumper', 'bumper', 'Boulder Bumpers', 34, -6, 4.5), ride('snacks', 'stand', 'Banana Bar', -34, -8, 2.6),
      ],
      walls: [
        ...line('h', -12, -46, -12, [-30], 7), ...line('h', -12, 12, 46, [24], 7), ...line('v', -20, -40, -12, [-30], 7), ...line('v', 20, -40, -12, [-18], 7),
        ...line('h', 16, -48, -10, [-38, -18], 7), ...line('h', 16, 10, 48, [18, 40], 7), ...line('v', -22, 16, 40, [30], 7), ...line('v', 22, 16, 40, [26], 7),
        ...line('v', -10, -16, -4, [], 7), ...line('v', 10, -16, -4, [], 7), ...line('h', 22, -12, 12, [0], 8),
      ],
      water: line('h', 4, -50, 50, [-32, 0, 32], 7, 7),
      trees: [...grove(-44, -4, 4, 4, 7, 3), ...grove(44, -16, 4, 4, 7, 33), ...grove(-14, 32, 5, 5, 8, 70), ...grove(14, 32, 5, 5, 8, 110), ...grove(-12, -34, 5, 4, 7, 150)],
      tree: 'palm',
      zones: [{kind: 'mud', x: -8, z: 11, w: 20, d: 6}, {kind: 'mud', x: 34, z: 11, w: 16, d: 6}, {kind: 'mud', x: -30, z: -6, w: 14, d: 8}, {kind: 'mud', x: 14, z: -26, w: 8, d: 14}],
      portals: [],
      items: {fuse: [-16, 24], gear: [16, 24], water: [-16, -6], corn: [16, -6]},
      itemNames: {fuse: 'Power Crystal', gear: 'Stone Cog', water: 'Water', corn: 'Bananas'},
      places: {fuse: 'the west camp', gear: 'the east camp', water: 'the west shrine', corn: 'the east shrine'},
      breakers: spots([[-46, -36], [46, -36], [-46, 36], [46, 36]]),
      tiedowns: spots([[-28, -34], [28, -34], [-46, -10], [46, -10], [-30, 34], [30, 34], [0, 11], [-44, 11], [44, 11], [0, -36]]),
      alarms: {blackout: 'THE TORCHES DIED', storm: 'MONSOON'}, tie: 'Lash down the huts',
      theme: {sky: '#1f4a45', ground: '#4f7a3c', alt: '#456c34', path: '#b79a63', wall: '#9a9078', water: '#2f8f8a', pad: '#8a7a55', sea: '#173a2a',
        accent: ['#ffb627', '#ff6b4a', '#8fe36b', '#46c7c7']},
    },
    orbit: {
      name: 'Starport Zero', blurb: 'A park in orbit: sealed sectors, teleporters and a long way down.',
      twist: 'TELEPORT pads jump you between sectors. Match the colors.',
      half: [52, 38], spawn: {x: 0, z: 6},
      rides: [
        ride('ferris', 'ferris', 'Gravity Ring', -38, -24, 5), ride('coaster', 'coaster', 'Comet Coaster', 38, -24, 6),
        ride('carousel', 'carousel', 'Star Carousel', 0, -24, 4.5), ride('drop', 'drop', 'Rocket Drop', 38, 22, 3.5),
        ride('swing', 'swing', 'Shuttle Swing', -38, 22, 4), ride('bumper', 'bumper', 'UFO Bumpers', 0, 26, 4.5),
        ride('splash', 'splash', 'Nebula Flume', -34, 0, 4), ride('snacks', 'stand', 'Space Diner', 34, 0, 2.6),
      ],
      // Three sectors wide, two tall, with airlock doors between some and only teleporters between others.
      walls: [...line('v', -18, -38, 38, [-8, 10], 8, 3), ...line('v', 18, -38, 38, [-8, 10], 8, 3), ...line('h', -12, -52, -18, [-38], 8, 2), ...line('h', -12, 18, 52, [38], 8, 2),
        ...line('h', 14, -16, 16, [0], 8, 2)],
      water: [[-48, 10, 8, 8], [48, -10, 8, 8], [-8, -4, 8, 8], [8, -4, 8, 8], [-28, 34, 6, 8], [28, -34, 6, 8]],
      trees: [], tree: null,
      zones: [{kind: 'belt', x: 0, z: -12, w: 30, d: 4, dx: 1, dz: 0}, {kind: 'belt', x: -26, z: 0, w: 4, d: 20, dx: 0, dz: 1}, {kind: 'belt', x: 26, z: 0, w: 4, d: 20, dx: 0, dz: -1}],
      portals: [[{x: -46, z: -34}, {x: 46, z: 34}], [{x: 46, z: -34}, {x: -46, z: 34}], [{x: -12, z: 20}, {x: 12, z: -32}]],
      items: {fuse: [-8, 6], gear: [8, 6], water: [-26, -28], corn: [26, 28]},
      itemNames: {fuse: 'Fusion Cell', gear: 'Servo', water: 'Coolant', corn: 'Space Snacks'},
      places: {fuse: 'the hub', gear: 'the hub', water: 'the west lab', corn: 'the east galley'},
      breakers: spots([[-48, -2], [48, 2], [-24, -34], [24, 34]]),
      tiedowns: spots([[-28, -20], [28, -20], [-28, 20], [28, 20], [0, -34], [0, 34], [-48, -18], [48, 18], [-12, 8], [12, 8]]),
      alarms: {blackout: 'REACTOR OFFLINE', storm: 'METEOR SHOWER'}, tie: 'Seal the hull patches',
      theme: {sky: '#07071c', ground: '#39406b', alt: '#323861', path: '#6673b8', wall: '#8d97c9', water: '#04040f', pad: '#262c52', sea: '#05050f',
        accent: ['#59f0ff', '#ff5fd2', '#a8ff5f', '#ffd166']},
    },
  };
  for (const [key, map] of Object.entries(maps)) {
    map.key = key;
    for (const r of map.rides) r.at = {x: r.x, z: r.z + r.solid + 1.6};
    map.items = Object.fromEntries(Object.entries(map.items).map(([item, [x, z]]) => [item, {x, z}]));
  }
  if (typeof module !== 'undefined') module.exports = maps;
  else window.controlMaps = maps;
})();
