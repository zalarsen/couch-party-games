'use strict';

// Every sound is synthesized, so the game ships no audio files.
const Sound = (() => {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let noiseBuffer = null;
  let on = localStorage.getItem('alpine-sound') !== 'off';

  function ready() {
    return on && ctx?.state === 'running';
  }

  function start() {
    if (!on || !window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = .55;
      master.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      // The crowd is looping noise through a voice-band filter that swells with the action.
      const crowd = ctx.createBufferSource();
      crowd.buffer = noiseBuffer;
      crowd.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      band.Q.value = .7;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0;
      crowd.connect(band).connect(crowdGain).connect(master);
      crowd.start();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, {type = 'square', vol = .15, delay = 0, end = freq, attack = .005} = {}) {
    if (!ready()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (end !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t0 + dur);
    gain.gain.setValueAtTime(.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + .02);
  }

  function noise(dur, {freq = 1200, q = 1, vol = .25, delay = 0, type = 'bandpass', sweep} = {}) {
    if (!ready()) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    if (sweep) filter.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t0, Math.random());
    src.stop(t0 + dur + .02);
  }

  const play = {
    step: () => tone(140 + Math.random() * 40, .04, {type: 'triangle', vol: .05}),
    gun: () => { noise(.35, {freq: 2500, q: .4, vol: .7, type: 'lowpass', sweep: 300}); tone(90, .2, {type: 'sine', vol: .3}); },
    beep: (high) => tone(high ? 880 : 440, high ? .45 : .18, {type: 'square', vol: .1}),
    stumble: () => { tone(320, .18, {type: 'sawtooth', vol: .08, end: 120}); noise(.12, {freq: 400, vol: .2}); },
    jump: () => tone(300, .16, {type: 'square', vol: .06, end: 700}),
    clonk: () => { tone(180, .12, {type: 'square', vol: .12, end: 90}); noise(.15, {freq: 700, q: 3, vol: .3}); },
    splash: () => { noise(.6, {freq: 1800, q: .5, vol: .45, sweep: 400}); tone(500, .2, {type: 'sine', vol: .08, end: 150}); },
    whistle: () => { tone(2100, .18, {type: 'sine', vol: .14}); tone(2300, .3, {type: 'sine', vol: .14, delay: .2}); },
    honk: () => { tone(330, .22, {type: 'sawtooth', vol: .12, end: 290}); tone(415, .22, {type: 'square', vol: .05, end: 360}); },
    goose: () => { tone(620, .14, {type: 'sawtooth', vol: .13, end: 480}); tone(640, .18, {type: 'sawtooth', vol: .13, end: 420, delay: .16}); },
    boing: () => tone(160, .35, {type: 'sine', vol: .18, end: 640}),
    bonk: () => { tone(900, .08, {type: 'square', vol: .1, end: 300}); noise(.1, {freq: 3000, vol: .2}); },
    whoosh: () => noise(.45, {freq: 600, q: 2, vol: .3, sweep: 2400}),
    thud: () => { tone(80, .25, {type: 'sine', vol: .35, end: 40}); noise(.2, {freq: 250, vol: .35, type: 'lowpass'}); },
    pop: () => { noise(.25, {freq: 3000, q: .3, vol: .6, sweep: 500}); tone(1200, .15, {type: 'square', vol: .08, end: 200}); },
    trombone: () => [392, 370, 349, 294].forEach((f, i) => tone(f, i === 3 ? .7 : .32, {type: 'sawtooth', vol: .09, delay: i * .33, end: i === 3 ? 270 : f})),
    fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? .7 : .16, {type: 'square', vol: .09, delay: i * .14})),
    ding: () => { tone(1320, .5, {type: 'sine', vol: .12}); tone(1980, .4, {type: 'sine', vol: .05}); },
    tick: () => tone(1500, .03, {type: 'square', vol: .04}),
    roar: () => noise(1.4, {freq: 900, q: .6, vol: .35}),
    swing: () => noise(.18, {freq: 1500, q: 3, vol: .15, sweep: 600}),
    // Everybody yodels at their own pitch, so a full room makes a terrible chord.
    yodel: (seat = 0) => {
      const root = 294 * 2 ** ([0, 4, 7, 2, 9, 5, 11, 1][seat % 8] / 12);
      [1, 1.5, 1.25, 2, 1.5, 2].forEach((m, i) => tone(root * m, i === 5 ? .42 : .13, {type: 'sawtooth', vol: .1, delay: i * .11, end: root * m * 1.01, attack: .015}));
    },
    rumble: () => noise(1.1, {freq: 160, q: .5, vol: .8, type: 'lowpass', sweep: 60}),
    crunch: () => { noise(.22, {freq: 900, q: .6, vol: .4, sweep: 300}); tone(110, .16, {type: 'sine', vol: .2, end: 55}); },
    splat: () => { noise(.16, {freq: 2200, q: .8, vol: .4, sweep: 500}); tone(420, .1, {type: 'triangle', vol: .1, end: 150}); },
    poof: () => noise(.3, {freq: 1500, q: .4, vol: .35, sweep: 350}),
    woof: () => { tone(210, .12, {type: 'sawtooth', vol: .14, end: 120}); tone(200, .14, {type: 'sawtooth', vol: .14, end: 110, delay: .2}); },
    tuba: (f) => tone(f, .2, {type: 'triangle', vol: .17, end: f * .98, attack: .015}),
    pah: (f) => [1, 1.26, 1.5].forEach(m => tone(f * m, .09, {type: 'square', vol: .02, attack: .01})),
    tada: () => { [523, 784].forEach((f, i) => tone(f, .3, {type: 'triangle', vol: .12, delay: i * .1})); },
  };

  // Oompah band: tuba on the beat, chords off it. The tempo rises when the avalanche is close.
  const BASS = [98, 73.4, 98, 73.4, 130.8, 98, 73.4, 98];
  let beat = 0;
  let wait = 0;

  return {
    start,
    music(dt, bpm) {
      if (!ready()) return;
      wait -= dt;
      if (wait > 0) return;
      wait = Math.max(0, wait + 30 / bpm);
      const bass = BASS[(beat >> 1) % BASS.length];
      if (beat % 2 === 0) play.tuba(bass);
      else play.pah((bass > 120 ? 130.8 : bass < 80 ? 146.8 : 98) * 2);
      beat++;
    },
    play(name, ...args) { play[name]?.(...args); },
    crowd(level) {
      if (!crowdGain || !ready()) return;
      crowdGain.gain.setTargetAtTime(.04 + Math.min(1, level) * .22, ctx.currentTime, .25);
    },
    get on() { return on; },
    toggle() {
      on = !on;
      localStorage.setItem('alpine-sound', on ? 'on' : 'off');
      if (on) start();
      else crowdGain?.gain.setTargetAtTime(0, ctx.currentTime, .05);
      return on;
    },
  };
})();
