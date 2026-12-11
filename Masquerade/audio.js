'use strict';
// All sound is synthesised: a little waltz and one-shot effects.
(() => {
  window.masqueradeAudio = () => {
    let context, master, next = 0, beat = 0, mode = 'off', muted = false;
    const note = semitones => 220 * 2 ** (semitones / 12);
    const bars = [[0, 3, 7], [-5, -1, 2], [-5, -1, 2], [0, 3, 7], [5, 8, 12], [0, 3, 7], [-5, -1, 4], [0, 3, 7]];
    const tune = [12, 15, 19, 17, 14, 11, 7, 11, 14, 15, 12, 7, 17, 20, 24, 19, 15, 12, 16, 14, 11, 12, null, null];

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
    function schedule() {
      const step = 60 / (mode === 'midnight' ? 176 : 138);   // one beat of three-four time
      while (next < context.currentTime + .15) {
        const chord = bars[Math.floor(beat / 3) % bars.length], i = beat % 3, melody = tune[beat % tune.length];
        if (i === 0) voice(note(chord[0] - 12), next, step * .9, 'triangle', .1);
        else for (const n of chord.slice(1)) voice(note(n), next, step * .35, 'triangle', .028);
        if (melody !== null && mode !== 'quiet') voice(note(melody + (mode === 'midnight' ? -1 : 0)), next, step * .9, 'sine', .05);
        next += step;
        beat++;
      }
    }

    const effects = {
      move: [[520, .05, 'square', .03]],
      go: [[660, .15, 'triangle', .1], [990, .4, 'triangle', .1, 990, .14]],
      caught: [[150, .35, 'sawtooth', .12, 45], [880, .5, 'triangle', .08, 220, .05]],
      wrong: [[300, .25, 'square', .07], [220, .45, 'square', .07, 150, .22]],
      bell: [0, 1.1, 2.2].flatMap(d => [[330, 1.4, 'sine', .14, 328, d], [662, .9, 'sine', .05, 660, d], [990, .5, 'sine', .03, 988, d]]),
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
          setInterval(() => { if (mode !== 'off' && context.state === 'running') schedule(); }, 40);
        }
        context.resume();
      },
      music(nextMode) {
        if (context && mode === 'off') next = context.currentTime + .05;
        mode = nextMode;
      },
      mute(value) { muted = value; if (master) master.gain.value = value ? 0 : 1; },
      play(name) {
        if (context?.state !== 'running') return;
        for (const [from, length, type, volume, to = from, delay = 0] of effects[name]) voice(from, context.currentTime + delay, length, type, volume, to);
      },
    };
  };
})();
