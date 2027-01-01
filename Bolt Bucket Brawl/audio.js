'use strict';

// Every sound is synthesised, including the looping junkyard beat.
window.brawlAudio = () => {
  let audio, on = true, tune = 'off', next = 0, beat = 0, lastClang = 0;
  const note = (freq, time, type, volume, delay = 0, end = freq) => { if (on) playGameTone(audio, freq, time, type, volume, delay, Math.max(20, end)); };
  const chord = (notes, gap, type = 'square', volume = .05) => notes.forEach((f, i) => note(f, gap * 2, type, volume, i * gap));
  const sounds = {
    move: () => note(330, .03, 'triangle', .04),
    grab: () => chord([440, 660, 880], .045),
    bolt: () => { note(180, .12, 'square', .08, 0, 70); note(900, .05, 'square', .04, .06); },
    turn: () => note(600, .04, 'square', .04),
    nope: () => note(130, .18, 'sawtooth', .07, 0, 90),
    squawk: () => { note(900, .12, 'sawtooth', .07, 0, 1500); note(1300, .14, 'sawtooth', .06, .12, 600); },
    clang: force => {
      if (performance.now() - lastClang < 70) return;
      lastClang = performance.now();
      const pitch = 150 + Math.random() * 220, loud = Math.min(.09, .03 + force / 600);
      note(pitch, .1, 'square', loud, 0, pitch * .4); note(pitch * 3.7, .07, 'triangle', loud * .6);
    },
    thud: () => note(90, .14, 'sine', .1, 0, 40),
    break: () => { note(220, .25, 'sawtooth', .09, 0, 40); note(700, .08, 'square', .05, .02, 200); },
    boom: () => { note(150, .8, 'sawtooth', .16, 0, 22); note(70, .9, 'square', .12, .03, 20); note(900, .2, 'sawtooth', .05, 0, 80); },
    glove: () => { note(300, .1, 'square', .07, 0, 900); note(110, .12, 'square', .09, .1, 60); },
    flipper: () => note(200, .25, 'triangle', .12, 0, 1100),
    hammer: () => { note(500, .12, 'triangle', .07, 0, 200); note(80, .3, 'square', .12, .14, 30); },
    flail: () => note(160, .35, 'sawtooth', .07, 0, 480),
    rocket: () => note(90, .9, 'sawtooth', .07, 0, 700),
    hop: () => note(260, .2, 'triangle', .08, 0, 520),
    cannon: () => { note(130, .25, 'square', .13, 0, 35); note(600, .08, 'sawtooth', .05, 0, 90); },
    harpoon: () => { note(700, .18, 'triangle', .09, 0, 180); note(160, .1, 'square', .08, .18, 90); },
    zapper: () => { for (let i = 0; i < 5; i++) note(1400 + Math.random() * 1400, .05, 'sawtooth', .05, i * .035, 200); },
    spring: () => note(180, .35, 'triangle', .12, 0, 900),
    shield: () => { note(520, .3, 'sine', .1, 0, 1040); note(780, .3, 'sine', .07, .05, 1560); },
    boing: () => note(300, .18, 'triangle', .09, 0, 720),
    melt: () => { note(400, .5, 'sawtooth', .08, 0, 60); note(2200, .3, 'square', .015, 0, 500); },
    flamer: () => { note(90, .9, 'sawtooth', .07, 0, 260); note(3000, .5, 'square', .012, 0, 800); },
    laser: () => { note(1800, .4, 'sawtooth', .07, 0, 200); note(900, .4, 'square', .05, 0, 100); },
    boombox: () => { note(100, .3, 'square', .16, 0, 45); note(100, .3, 'square', .14, .16, 45); },
    propeller: () => note(70, 1.1, 'sawtooth', .06, 0, 220),
    mine: () => note(400, .12, 'square', .07, 0, 120),
    bees: () => { for (let i = 0; i < 6; i++) note(190 + Math.random() * 60, .18, 'sawtooth', .05, i * .12, 230); },
    disco: () => chord([392, 523, 392, 587, 659], .11, 'square', .07),
    blackhole: () => { note(500, 1.4, 'sine', .14, 0, 30); note(250, 1.4, 'sawtooth', .04, 0, 20); },
    flip: () => note(150, .7, 'square', .09, 0, 1200),
    swap: () => { note(1200, .25, 'triangle', .1, 0, 200); note(200, .25, 'triangle', .1, .2, 1200); },
    duck: () => { note(420, .18, 'sawtooth', .11, 0, 260); note(400, .25, 'sawtooth', .11, .22, 230); },
    raccoon: () => { for (let i = 0; i < 4; i++) note(900 - i * 60, .06, 'square', .06, i * .07, 500); },
    tick: () => note(1000, .05, 'square', .04),
    glasscannon: () => { for (let i = 0; i < 4; i++) note(400 + i * 120, .35, 'sawtooth', .06, i * .07, 2000); note(3000, .15, 'triangle', .06, 0, 1500); },
    popcorn: () => { for (let i = 0; i < 7; i++) note(500 + Math.random() * 900, .04, 'square', .07, i * .03, 120); },
    banana: () => { note(300, .4, 'triangle', .09, 0, 900); note(900, .4, 'triangle', .07, .4, 300); },
    bowling: () => { note(110, .5, 'square', .13, 0, 40); note(70, .8, 'sawtooth', .06, .1, 60); },
    freezer: () => { note(2400, .5, 'sine', .08, 0, 600); note(3200, .3, 'triangle', .04, .08, 1800); },
    firework: () => note(300, .6, 'sawtooth', .06, 0, 2200),
    butter: () => note(700, .45, 'sine', .11, 0, 90),
    glue: () => note(220, .2, 'sine', .12, 0, 60),
    drill: () => { for (let i = 0; i < 8; i++) note(600 + i * 60, .06, 'sawtooth', .05, i * .04, 900); },
    candy: () => chord([659, 784, 988, 1319], .06, 'triangle', .09),
    clock: () => { for (let i = 0; i < 6; i++) note(1760, .05, 'square', .05, i * .06); },
    goose: () => { note(330, .16, 'sawtooth', .13, 0, 420); note(300, .3, 'sawtooth', .13, .2, 220); },
    jackhammer: () => { for (let i = 0; i < 9; i++) note(95, .05, 'square', .13, i * .05, 45); },
    cloud: () => note(55, 1, 'sawtooth', .1, 0, 35),
    thunder: () => { note(2600, .08, 'sawtooth', .07, 0, 100); note(60, .5, 'square', .12, .05, 30); },
    ghost: () => { note(380, .7, 'sine', .11, 0, 760); note(760, .7, 'sine', .07, .35, 300); },
    reverse: () => chord([784, 622, 494, 392], .06, 'square', .06),
    // ---------- the newer fifty, and the things they do ----------
    mattress: () => note(140, .25, 'sine', .14, 0, 60),
    bubblewrap: () => note(1500, .04, 'square', .09, 0, 300),
    trolley: () => { for (let i = 0; i < 3; i++) note(2100, .09, 'triangle', .05, i * .11, 2600); },
    umbrella: () => { note(250, .08, 'sine', .1, 0, 500); note(500, .12, 'sine', .08, .08, 250); },
    stabiliser: () => chord([523, 392, 523], .06, 'triangle', .06),
    paintballoon: () => note(500, .25, 'sine', .11, 0, 120),
    paint: () => { note(180, .2, 'sawtooth', .07, 0, 60); note(900, .1, 'sine', .08, .03, 200); },
    lunch: () => { for (let i = 0; i < 3; i++) note(300, .07, 'square', .07, i * .14, 150); },
    whoopee: () => { note(140, .7, 'sawtooth', .12, 0, 70); note(190, .5, 'square', .04, .1, 90); },
    parkingboot: () => { note(900, .05, 'square', .07); note(450, .12, 'square', .08, .07); },
    boatanchor: () => { note(100, .4, 'triangle', .14, 0, 45); note(2000, .06, 'square', .04); },
    gnome: () => chord([660, 520, 660, 880], .07, 'square', .05),
    extinguisher: () => { for (let i = 0; i < 8; i++) note(4000 + Math.random() * 2000, .07, 'sawtooth', .018, i * .05, 2500); },
    sandbag: () => note(3000, .05, 'sawtooth', .008, 0, 1500),
    tape: () => note(400, .3, 'sawtooth', .07, 0, 1600),
    crate: () => { note(160, .15, 'square', .12, 0, 60); chord([523, 659, 784, 1046], .06, 'square', .06); },
    airhorn: () => { for (const f of [430, 545, 660]) note(f, .7, 'sawtooth', .07, 0, f * .97); },
    hamster: () => { note(1900, .06, 'sine', .07, 0, 2700); note(2200, .06, 'sine', .07, .1, 3000); },
    racket: () => { note(800, .05, 'square', .09, 0, 200); note(240, .15, 'triangle', .08, .03, 500); },
    espresso: () => { for (let i = 0; i < 8; i++) note(700 + i * 90, .04, 'square', .045, i * .04); },
    mousetrap: () => { note(1700, .05, 'square', .12, 0, 200); note(120, .1, 'square', .12, .04, 50); },
    vacuum: () => { note(150, .5, 'sawtooth', .08, 0, 600); note(600, .3, 'triangle', .05, .15, 90); },
    sock: () => { for (let i = 0; i < 4; i++) note(2500 - i * 300, .04, 'square', .06, i * .03, 400); },
    trampoline: () => note(150, .3, 'triangle', .11, 0, 450),
    bounce: () => note(200, .3, 'sine', .13, 0, 800),
    recycler: () => chord([440, 554, 659], .08, 'sine', .08),
    pepper: () => { for (let i = 0; i < 5; i++) note(3200, .025, 'square', .035, i * .06, 1800); },
    sneeze: () => { note(500, .15, 'triangle', .08, 0, 900); note(2000, .15, 'sawtooth', .08, .17, 150); },
    ejector: () => { note(200, .6, 'sawtooth', .1, 0, 1800); note(90, .2, 'square', .13, 0, 40); },
    windup: () => { for (let i = 0; i < 6; i++) note(300 + i * 130, .03, 'square', .07, i * .045); },
    kickme: () => { note(190, .1, 'square', .11, 0, 60); note(760, .14, 'triangle', .07, .06, 380); },
    dice: () => { for (let i = 0; i < 5; i++) note(1100 + Math.random() * 500, .025, 'square', .07, i * .06); },
    gum: () => { note(300, .3, 'sine', .11, 0, 900); note(900, .05, 'square', .07, .3, 150); },
    helium: () => note(900, .4, 'sine', .08, 0, 2400),
    squeak: () => chord([1568, 2093, 2637], .05, 'sine', .08),
    voodoo: () => { note(210, .6, 'sine', .1, 0, 190); note(222, .6, 'sine', .1, 0, 180); note(1300, .1, 'triangle', .06, .3, 200); },
    present: () => chord([784, 988, 784, 988], .07, 'triangle', .07),
    stuck: () => note(350, .15, 'sine', .11, 0, 120),
    bricks: () => { for (let i = 0; i < 3; i++) note(130 - i * 15, .09, 'square', .11, i * .09, 50); },
    snowglobe: () => chord([1319, 1568, 1976, 1568, 2349], .08, 'sine', .06),
    opera: () => { note(880, .35, 'sine', .09, 0, 1760); note(1760, .6, 'sine', .11, .3, 1790); },
    piggy: () => { note(988, .08, 'square', .07); note(1319, .3, 'square', .07, .09); },
    dryer: () => { for (let i = 0; i < 6; i++) note(85 + (i % 2) * 40, .12, 'sawtooth', .08, i * .13, 60); },
    porcupine: () => { for (let i = 0; i < 5; i++) note(2800, .03, 'triangle', .06, i * .025, 900); },
    treadmill: () => { note(75, .8, 'square', .07, 0, 110); note(600, .6, 'triangle', .03, 0, 700); },
    crashdummy: () => { note(260, .08, 'square', .09, 0, 130); note(523, .15, 'triangle', .06, .1); },
    jackbox: () => { chord([523, 523, 587, 523, 698], .05, 'square', .05); note(300, .25, 'triangle', .12, .28, 1400); },
    copier: () => { note(240, .25, 'square', .05, 0, 260); note(480, .25, 'square', .05, .25, 440); note(1200, .08, 'triangle', .07, .52); },
    portals: () => { note(200, .6, 'sine', .1, 0, 900); note(900, .6, 'sine', .07, 0, 200); },
    warp: () => note(1400, .18, 'sine', .09, 0, 200),
    cat: () => { note(700, .2, 'triangle', .11, 0, 1000); note(1000, .45, 'triangle', .11, .2, 500); chord([1046, 1319, 1568], .12, 'sine', .06); },
    remote: () => { note(1500, .05, 'square', .06); note(1500, .05, 'square', .06, .09); note(750, .15, 'square', .05, .18); },
    wand: () => chord([1046, 1319, 1568, 2093, 2637], .05, 'triangle', .07),
    pausebutton: () => { note(900, .08, 'square', .09); note(100, .7, 'sine', .14, .08, 98); },
    scales: () => { note(660, .5, 'sine', .09); note(440, .6, 'sine', .09, .18); note(554, .7, 'sine', .08, .4); },
    redbutton: () => { for (let i = 0; i < 4; i++) { note(880, .16, 'square', .1, i * .3, 880); note(587, .14, 'square', .1, i * .3 + .16); } note(80, 1.2, 'sawtooth', .1, .2, 30); },
    ready: () => note(330, .25, 'square', .08),
    go: () => chord([523, 659, 784, 1046], .07, 'square', .07),
    win: () => chord([523, 523, 523, 698, 880, 784, 1046], .13),
    lose: () => chord([392, 349, 311, 233], .2, 'sawtooth'),
  };
  const BASS = {build: [110, 0, 110, 131, 0, 110, 98, 0, 87, 0, 87, 104, 0, 98, 82, 0], fight: [82, 82, 164, 82, 98, 82, 147, 82, 73, 73, 147, 73, 87, 98, 110, 123]};
  return {
    wake() { try { audio ??= new AudioContext(); audio.resume(); } catch { on = false; } },
    play(name, value) { sounds[name]?.(value); },
    music(value) { tune = value; },
    get on() { return on; },
    toggle() { on = !on; return on; },
    // Call every frame: queues the next beat of the loop.
    tick(now) {
      if (tune === 'off' || !on || now < next) return;
      const fight = tune === 'fight', gap = fight ? 150 : 210;
      next = Math.max(next + gap, now + gap / 2);
      const freq = BASS[tune][beat % 16];
      if (freq) note(freq, gap / 1000, 'triangle', .07, 0, freq * .96);
      if (beat % 4 === 0) note(120, .09, 'sine', fight ? .12 : .07, 0, 40);
      if (beat % 2) note(5200, .02, 'square', .008);
      if (fight && beat % 8 === 4) note(1800, .07, 'sawtooth', .018, 0, 300);
      beat++;
    },
  };
};
