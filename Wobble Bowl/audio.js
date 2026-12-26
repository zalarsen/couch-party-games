'use strict';
// Sound effects are synthesised here with playGameTone (game-runtime.js); the music is one file.
(root => {
  function create(settings) {
    let context, noise, engine, engineGain;
    // "Run Amok" by Kevin MacLeod (incompetech.com), CC BY 4.0. Credit is shown on the setup screen.
    const track = new Audio('./run-amok.mp3');
    track.loop = true;
    track.preload = 'auto';
    track.volume = .35;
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
      gulp: () => { tone(260, .4, 'sine', .25, 0, 50); hiss(.3, .16, 900, 150); },
      stick: () => { tone(420, .18, 'sine', .22, 0, 120); hiss(.12, .12, 1400, 300); },
      fling: () => tone(140, .3, 'sine', .25, 0, 700),
      hop: () => tone(220, .18, 'square', .08, 0, 440),
      spit: () => { tone(80, .25, 'sine', .28, 0, 620); hiss(.18, .18, 300, 2600); },
      honk: e => {
        const base = [196, 247, 294, 165, 330, 220][e.voice % 6];
        for (const delay of [0, .17]) { tone(base, .14, 'sawtooth', .11, delay); tone(base * 1.26, .14, 'square', .06, delay); }
      },
    };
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
        if (!settings.music || !settings.sound) track.pause();
        else if (track.paused) track.play().catch(() => {});
      },
    };
  }
  root.WobbleAudio = {create};
})(this);
