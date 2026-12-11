'use strict';
// All sound is synthesised: a small step sequencer for the music and one-shot tones for effects.
(() => {
  window.paradoxAudio = () => {
    let context, master, noise, timer, next = 0, beat = 0, mode = 'off', level = 0, muted = false;
    const note = semitones => 220 * 2 ** (semitones / 12);
    const chords = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]];   // Am F C G

    function voice(frequency, at, length, type, volume, end = frequency) {
      const osc = context.createOscillator(), gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, at);
      if (end !== frequency) osc.frequency.exponentialRampToValueAtTime(end, at + length);
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(.001, at + length);
      osc.connect(gain).connect(master);
      osc.start(at);
      osc.stop(at + length);
    }
    function hiss(at, length, volume) {
      const source = context.createBufferSource(), gain = context.createGain(), filter = context.createBiquadFilter();
      source.buffer = noise;
      filter.type = 'highpass';
      filter.frequency.value = 6000;
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(.001, at + length);
      source.connect(filter).connect(gain).connect(master);
      source.start(at);
      source.stop(at + length);
    }

    function schedule() {
      const step = 60 / (mode === 'play' ? 112 + level * 9 : 86) / 4;
      while (next < context.currentTime + .14) {
        const chord = chords[Math.floor(beat / 16) % 4], i = beat % 16;
        if (i % 4 === 0) voice(note(chord[0] - 12), next, step * 3, 'triangle', .11);
        if (mode === 'play') {
          if (i % 4 === 0) voice(120, next, .14, 'sine', .16, 40);       // kick
          if (i % 4 === 2) hiss(next, .05, .035);
          if (level > 1 && i % 2) hiss(next, .02, .02);
          if (i % 2 === 0) voice(note(chord[(i / 2) % 3] + 12), next, step * 1.4, 'square', .016);
          if (i % 8 === 6) voice(2200, next, .02, 'square', .012);         // the tick of the clock
        } else if (i % 2 === 0) voice(note(chord[[0, 1, 2, 1][(i / 2) % 4]] + 12), next, step * 3, 'sine', .035);
        next += step;
        beat++;
      }
    }

    const effects = {
      gem: [[880, .07, 'sine', .08, 1320]], gold: [[880, .09, 'sine', .1, 1760], [1320, .2, 'sine', .07, 2640, .07]],
      ghostGem: [[600, .05, 'sine', .02, 800]], bank: [[523, .1, 'triangle', .1], [659, .1, 'triangle', .1, 659, .07], [988, .25, 'triangle', .1, 988, .14]],
      ghostBank: [[330, .15, 'sine', .04, 495]], dash: [[300, .12, 'square', .04, 80]], hit: [[160, .28, 'sawtooth', .12, 45], [900, .06, 'square', .06, 200]],
      zap: [[700, .2, 'square', .05, 180]], fall: [[500, .7, 'sine', .1, 50]], blink: [[300, .25, 'sine', .09, 1800]],
      emp: [[1400, .6, 'square', .07, 60]], secret: [[660, .1, 'triangle', .1], [880, .1, 'triangle', .1, 880, .08], [1320, .35, 'triangle', .1, 1980, .16]],
      powerup: [[400, .3, 'square', .05, 1200]], pop: [[900, .12, 'sine', .12, 200]], rewind: [[1200, 2.2, 'sawtooth', .05, 90], [800, 2.2, 'square', .02, 1600]],
      boom: [[220, .8, 'sawtooth', .16, 30], [90, .9, 'square', .12, 25], [1800, .15, 'square', .06, 100]],
      count: [[440, .16, 'square', .06]], go: [[880, .4, 'square', .07, 1320]], move: [[520, .05, 'square', .03]],
      win: [[523, .15, 'triangle', .12], [659, .15, 'triangle', .12, 659, .13], [784, .15, 'triangle', .12, 784, .26], [1046, .7, 'triangle', .14, 1046, .39]],
    };

    return {
      // Browsers only allow sound after a click or key press, so this is safe to call often.
      resume() {
        if (!context) {
          try { context = new AudioContext(); } catch { return; }
          master = context.createGain();
          master.gain.value = muted ? 0 : 1;
          master.connect(context.destination);
          noise = context.createBuffer(1, context.sampleRate / 4, context.sampleRate);
          const data = noise.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
          timer = setInterval(() => { if (mode !== 'off' && context.state === 'running') schedule(); }, 30);
        }
        context.resume();
      },
      music(nextMode, nextLevel = 0) {
        if (context && (nextMode !== mode)) next = context.currentTime + .05;
        mode = nextMode;
        level = nextLevel;
      },
      mute(value) { muted = value; if (master) master.gain.value = value ? 0 : 1; },
      play(name) {
        if (context?.state !== 'running') return;
        for (const [from, length, type, volume, to = from, delay = 0] of effects[name]) voice(from, context.currentTime + delay, length, type, volume, to);
      },
    };
  };
})();
