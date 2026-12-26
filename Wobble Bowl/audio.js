'use strict';
// All sound is synthesised here with playGameTone (game-runtime.js): no audio files.
(root => {
  function create(settings) {
    let context, noise, engine, engineGain, music, beat = 0, nextBeat = 0;
    // Browsers only start audio after a click or key press on this screen.
    function unlock() {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      if (!context) {
        context = new Context();
        noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        engine = context.createOscillator();
        engine.type = 'sawtooth';
        const filter = context.createBiquadFilter();
        filter.frequency.value = 320;
        engineGain = context.createGain();
        engineGain.gain.value = 0;
        engine.connect(filter).connect(engineGain).connect(context.destination);
        engine.start();
        // Music has its own bus, squeezed a little so the drums punch without clipping.
        music = context.createGain();
        music.gain.value = .55;
        const squeeze = context.createDynamicsCompressor();
        music.connect(squeeze).connect(context.destination);
      }
      context.resume().catch(() => {});
    }
    const tone = (...args) => { if (settings.sound) playGameTone(context, ...args); };
    function hiss(duration, volume, from, to, delay = 0) {
      if (!settings.sound || context?.state !== 'running') return;
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
      const start = context.currentTime + delay;
      source.buffer = noise;
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(from, start);
      filter.frequency.exponentialRampToValueAtTime(to, start + duration);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(.001, start + duration);
      source.connect(filter).connect(gain).connect(context.destination);
      source.start(start);
      source.stop(start + duration);
    }
    let lastBounce = 0;
    const sounds = {
      jump: () => tone(220, .16, 'sine', .12, 0, 520),
      flip: () => tone(360, .22, 'triangle', .12, 0, 900),
      land: () => tone(110, .1, 'sine', .14, 0, 60),
      touch: e => { tone(90 + Math.min(200, e.power * 5), .2, 'sine', Math.min(.3, .08 + e.power * .007), 0, 60); hiss(.08, .08, 900, 300); },
      bounce: e => {
        if (performance.now() - lastBounce < 90) return;
        lastBounce = performance.now();
        tone(300, .24, 'sine', Math.min(.18, e.power * .006), 0, 130, .02);
      },
      bonk: () => { tone(520, .1, 'square', .16, 0, 120); tone(900, .35, 'sine', .1, .08, 250); },
      save: () => [523, 784].forEach((f, i) => tone(f, .14, 'triangle', .14, i * .09)),
      pad: e => tone(e.big ? 660 : 990, .1, 'triangle', e.big ? .14 : .07, 0, e.big ? 1320 : 1180),
      fold: () => { tone(420, .45, 'sawtooth', .16, 0, 60); hiss(.3, .2, 2400, 200); },
      unfold: () => { tone(90, .35, 'sine', .2, 0, 700); tone(700, .25, 'sine', .08, .3, 350); },
      trip: () => tone(300, .3, 'square', .09, 0, 80),
      mod: () => [392, 494, 587, 494, 784].forEach((f, i) => tone(f, .14, 'square', .1, i * .09)),
      go: () => tone(880, .4, 'square', .12),
      overtime: () => [392, 392, 523].forEach((f, i) => tone(f, .18, 'square', .1, i * .2)),
      goal: () => {
        // A burp, then a little fanfare.
        tone(150, .5, 'sawtooth', .2, 0, 55);
        hiss(1.4, .16, 400, 2400, .1);
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, .2, 'square', .09, .5 + i * .12));
      },
      over: () => [784, 659, 523, 1047].forEach((f, i) => tone(f, .3, 'triangle', .14, i * .18)),
      honk: e => {
        const base = [196, 247, 294, 165, 330, 220][e.voice % 6];
        for (const delay of [0, .17]) { tone(base, .14, 'sawtooth', .11, delay); tone(base * 1.26, .14, 'square', .06, delay); }
      },
    };
    // ---------- music: a bouncy four-chord party tune, 32 bars round ----------
    const BPM = 124, SIXTEENTH = 60 / BPM / 4;
    const hz = note => 440 * 2 ** ((note - 69) / 12);
    // C, A minor, F, G: root note and chord.
    const CHORDS = [[36, [60, 64, 67]], [33, [57, 60, 64]], [41, [57, 60, 65]], [43, [59, 62, 67]]];
    // Two tunes of 16 eighth notes each (0 is a rest); they swap every eight bars.
    const HOOKS = [
      [76, 0, 79, 76, 0, 74, 72, 0, 72, 74, 76, 0, 79, 0, 81, 79],
      [84, 0, 83, 79, 0, 76, 79, 0, 81, 0, 79, 76, 74, 0, 76, 0],
    ];
    function note(midi, at, length, type, volume, cutoff, slide = 0) {
      const osc = context.createOscillator(), filter = context.createBiquadFilter(), gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(hz(midi + slide), at);
      if (slide) osc.frequency.exponentialRampToValueAtTime(hz(midi), at + .05);
      filter.frequency.value = cutoff;
      gain.gain.setValueAtTime(.001, at);
      gain.gain.exponentialRampToValueAtTime(volume, at + .012);
      gain.gain.exponentialRampToValueAtTime(.001, at + length);
      osc.connect(filter).connect(gain).connect(music);
      osc.start(at);
      osc.stop(at + length + .02);
    }
    function drum(at, length, volume, type, frequency) {
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
      source.buffer = noise;
      filter.type = type; filter.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(.001, at + length);
      source.connect(filter).connect(gain).connect(music);
      source.start(at, Math.random() * .5);
      source.stop(at + length);
    }
    function kick(at) {
      const osc = context.createOscillator(), gain = context.createGain();
      osc.frequency.setValueAtTime(150, at);
      osc.frequency.exponentialRampToValueAtTime(45, at + .12);
      gain.gain.setValueAtTime(.32, at);
      gain.gain.exponentialRampToValueAtTime(.001, at + .16);
      osc.connect(gain).connect(music);
      osc.start(at);
      osc.stop(at + .18);
    }
    function step(n, at) {
      const tick = n % 16, bar = Math.floor(n / 16) % 32;
      const [root, chord] = CHORDS[bar % 4];
      // The first four bars are a lighter intro: no kick or tune yet.
      const full = bar >= 4;
      if (full && tick % 4 === 0) kick(at);
      if (tick === 4 || tick === 12) drum(at, .13, .2, 'bandpass', 1800);
      if (tick % 2 === 0) drum(at, tick % 4 === 2 ? .09 : .035, tick % 4 === 2 ? .085 : .05, 'highpass', 7500);
      if (bar % 8 === 7 && tick >= 12) drum(at, .09, .12, 'bandpass', 900 + (tick - 12) * 500); // fill
      // Octave-hopping bass.
      if ([0, 3, 6, 8, 11, 14].includes(tick)) note(root + (tick % 8 === 6 ? 12 : 0), at, SIXTEENTH * 2.2, 'sawtooth', .16, 520);
      // Off-beat chord stabs.
      if (tick % 4 === 2) for (const n of chord) note(n, at, SIXTEENTH * 1.3, 'square', .028, 2200);
      if (full && tick % 2 === 0) {
        const lead = HOOKS[Math.floor(bar / 8) % 2][((bar % 2) * 8) + tick / 2];
        if (lead) {
          note(lead, at, SIXTEENTH * 2.6, 'triangle', .11, 5000, -2);
          note(lead + 12, at, SIXTEENTH * 1.4, 'sine', .03, 8000);
        }
      }
    }
    return {
      unlock,
      get running() { return context?.state === 'running'; },
      play(events) { for (const e of events) sounds[e.type]?.(e); },
      count: n => tone(n ? 440 : 880, .15, 'square', .1),
      // speed: 0..1 of the fastest human ride. Also keeps the background tune going.
      update(speed, playing) {
        if (context?.state !== 'running') return;
        const now = context.currentTime;
        engine.frequency.setTargetAtTime(48 + speed * 70, now, .08);
        engineGain.gain.setTargetAtTime(settings.sound && playing ? .012 + speed * .025 : 0, now, .1);
        if (!settings.music || !settings.sound) return;
        if (nextBeat < now) nextBeat = now + .05;
        while (nextBeat < now + .2) {
          step(beat++, nextBeat);
          nextBeat += SIXTEENTH;
        }
      },
    };
  }
  root.WobbleAudio = {create};
})(this);
