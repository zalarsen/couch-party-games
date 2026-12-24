'use strict';
// All sound is synthesised: a boardwalk bass line that speeds up with trouble, and one-shot effects.
(() => {
  window.controlAudio = () => {
    let context, master, next = 0, beat = 0, mode = 'off', muted = false;
    const bass = [0, 7, 5, 7, -4, 3, -2, 5], tune = [12, null, 16, 19, null, 17, 16, null, 14, null, 17, 21, null, 19, 17, null];
    const note = semitones => 196 * 2 ** (semitones / 12);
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
      const step = 60 / (mode === 'alarm' ? 320 : mode === 'busy' ? 270 : 220);
      while (next < context.currentTime + .15) {
        voice(note(bass[Math.floor(beat / 4) % bass.length] - 12), next, step * .8, 'triangle', beat % 2 ? .05 : .09);
        const melody = tune[beat % tune.length];
        if (melody !== null && mode !== 'alarm') voice(note(melody), next, step * .7, 'sine', .035);
        if (mode === 'alarm' && beat % 4 === 0) voice(note(12), next, step * 3, 'sawtooth', .025, note(18));
        next += step;
        beat++;
      }
    }
    const effects = {
      move: [[520, .05, 'square', .03]],
      job: [[440, .12, 'square', .06], [330, .2, 'square', .06, 330, .12]],
      alarm: [0, .45, .9].map(d => [500, .4, 'sawtooth', .09, 900, d]),
      done: [[523, .12, 'triangle', .12], [784, .3, 'triangle', .12, 784, .1]],
      fail: [[260, .5, 'sawtooth', .1, 70]],
      take: [[660, .08, 'triangle', .08, 990]],
      grab: [[880, .1, 'square', .05, 440]],
      give: [[700, .12, 'triangle', .1, 1100]],
      lever: [[250, .08, 'square', .08, 180]],
      wrong: [[200, .25, 'square', .09, 120]],
      dash: [[300, .14, 'sine', .08, 800]],
      help: [[988, .12, 'sine', .12], [1318, .25, 'sine', .12, 1318, .14]],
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
        for (const [from, length, type, volume, to = from, delay = 0] of effects[name] ?? []) voice(from, context.currentTime + delay, length, type, volume, to);
      },
    };
  };
})();
