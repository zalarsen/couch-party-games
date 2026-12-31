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
