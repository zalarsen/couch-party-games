'use strict';

// Gates mark the fraction of the race at which the obstacle is reached.
const race = (id, name, group, seconds, briefing, trick, options = {}) => ({
  id, name, group, seconds, briefing, trick, ...options,
});

const field = (id, name, briefing, trick, stages, options = {}) => ({
  id, name, group: 'Field', briefing, trick, stages, ...options,
});

const events = [
  race('100', '100 m', 'Sprints', 9, 'Tap Stride from GO, hold Turbo late, then tap Finish lean at the tape.', 'Cartoon spike scuff', {surges: [[.84, 1, 'LEAN AT THE TAPE']], prank: 'spike'}),
  race('200', '200 m', 'Sprints', 11, 'Let go of Turbo on the bend, then hold it down the straight.', 'Banana on the bend', {bend: .52}),
  race('400', '400 m', 'Sprints', 13, 'One long tank of Turbo. Save it for the home straight.', 'Borrowed roller skates', {drain: .66, regen: .015, surges: [[.73, 1, 'HOME STRAIGHT']]}),
  race('1500', '1500 m', 'Distance', 15, 'Hold Turbo during the two pack surges for extra speed.', 'Fake last-lap bell', {surges: [[.31, .42, 'PACK SURGE'], [.77, .94, 'BELL LAP']]}),
  race('110h', '110 m Hurdles', 'Hurdles & chase', 12, 'Tap Jump as each hurdle reaches you. The green window is narrow.', 'Inflatable hurdle legs', {gates: [.22, .35, .48, .61, .74, .87], gate: 'jump', window: .019}),
  race('steeple', '3000 m Steeplechase', 'Hurdles & chase', 17, 'Tap Jump over barriers. At blue water pits, hold Splash all the way through.', 'Rubber duck flotilla', {gates: [.19, .35, .52, .68, .85], gate: 'steeple'}),
  race('4x100', '4 × 100 m Relay', 'Relays', 13, 'Tap Pass baton in each green zone. A clean pass launches the next runner.', 'Foam baton bonk', {gates: [.25, .5, .75], gate: 'pass', window: .023}),
  race('walk5', '5000 m Race Walk', 'Race walks', 14, 'Tap Step only on the green beat. Turbo is a jog, and the official will flag it.', 'Wheeled loafers', {walk: .81, shift: .64}),

  field('long', 'Long Jump', 'Mash Build power, hold Charge and let go in green, then tap Land.', 'Trampoline in the sand', ['Runway', 'Takeoff', 'Landing']),
  field('high', 'High Jump', 'Alternate Left step and Right step, tap Time it in green, then Land.', 'Foam replacement bar', ['Approach', 'Low bar', 'High bar'], {widths: [.18, .13, .085]}),
  field('shot', 'Shot Put', 'Hold Charge and let go in green to glide, then tap Time it to put.', 'Suspiciously hollow shot', ['Glide', 'Put'], {widths: [.16, .085]}),
  field('javelin', 'Javelin', 'Mash Build power, tap Plant in green, then hold and release Throw in green.', 'Pool-noodle javelin', ['Run-up', 'Plant', 'Release angle'], {widths: [.15, .11, .09]}),
];

const groups = [...new Set(events.map(event => event.group))];
const quickMeet = ['100', '110h', 'long', 'steeple', '4x100'];

// Each field station describes the input and the scoring rule used by the host.
// Labels match the button the phone shows for that station.
const fieldSkills = {
  power: {mode: 'mash', key: 'j', label: 'Build power', help: 'Tap Build power as fast as you can to fill the bar.'},
  meter: {mode: 'tap', key: 'j', label: 'Time it', help: 'Tap Time it as the marker enters the green.'},
  launch: {mode: 'release', key: 'j', label: 'Charge', help: 'Hold Charge for power, then let go in the green.'},
  plant: {mode: 'tap', key: 'i', label: 'Plant', help: 'Tap Plant in the green.'},
  landing: {mode: 'tap', key: 'i', label: 'Land', help: 'Tap Land in the green to stick the landing.'},
  angle: {mode: 'tap', key: 'i', label: 'Lock angle', help: 'Tap Lock angle in the green.'},
  throw: {mode: 'release', key: 'k', label: 'Throw', help: 'Hold Throw to load it, then let go in the green.'},
  sequence: {mode: 'sequence', label: 'Alternate steps', help: 'Alternate Left step and Right step. The lit button is next.'},
  balance: {mode: 'balance', key: 'k', label: 'Balance', help: 'Hold Balance to lift the marker, let go to lower it. Stay in the green.'},
};

const fieldPrograms = {
  long: ['power', 'launch', 'landing'],
  high: ['sequence', 'meter', 'landing'],
  shot: ['launch', 'meter'],
  javelin: ['power', 'plant', 'throw'],
};

// Quick 5 is the default meet: one sprint, one hurdle race, one jump, one chase and a relay.
const cups = [
  {name: 'Quick 5', ids: quickMeet, detail: 'About 5 minutes'},
  {name: 'Speed Cup', ids: ['100', '200', '400', '110h', '4x100'], detail: 'All track'},
  {name: 'Field Day', ids: ['long', 'high', 'shot', 'javelin'], detail: 'Jumps and throws'},
  {name: 'Chaos Cup', ids: ['200', 'steeple', 'walk5', '4x100', 'shot'], detail: 'Water, walking, batons'},
  {name: 'Full meet', ids: events.map(event => event.id), detail: 'All 12 events'},
];
