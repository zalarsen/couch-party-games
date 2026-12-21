'use strict';
// Synthesised sound for Bankrupt Buddies, built on playGameTone from game-runtime.js. Silent until the first user gesture.
(() => {
  window.bankruptAudio = () => {
    let context, muted = false;
    const last = {};
    // [from Hz, seconds, wave, volume, to Hz, delay]
    const fx = {
      deal: [[900, .05, 'square', .05, 600], [700, .05, 'square', .05, 500, .08], [900, .05, 'square', .05, 600, .16]],
      turn: [[660, .12, 'triangle', .1], [880, .25, 'triangle', .1, 880, .12]],
      whoosh: [[200, .3, 'sawtooth', .05, 1200], [1500, .25, 'sine', .04, 300, .05]],
      hit: [[180, .2, 'sawtooth', .12, 60], [90, .18, 'sine', .25, 40]],
      bighit: [[140, .5, 'sawtooth', .16, 35], [70, .5, 'sine', .35, 30], [900, .15, 'square', .06, 100, .02]],
      coin: [[1318, .08, 'square', .05], [1760, .22, 'square', .05, 1760, .07]],
      block: [[620, .3, 'square', .07, 600], [934, .35, 'triangle', .1, 920], [2400, .06, 'sawtooth', .06, 600]],
      reflect: [[2200, .25, 'sine', .09, 500], [3000, .2, 'triangle', .05, 800, .06]],
      steal: [[300, .12, 'triangle', .1, 600], [600, .12, 'triangle', .1, 1200, .1], [1500, .15, 'square', .05, 1500, .2]],
      bankrupt: [[392, .25, 'sawtooth', .1], [370, .25, 'sawtooth', .1, 370, .26], [330, .25, 'sawtooth', .1, 330, .52], [196, 1, 'sawtooth', .12, 90, .78]],
      siren: [[500, .4, 'sawtooth', .07, 900], [900, .4, 'sawtooth', .07, 500, .4], [500, .4, 'sawtooth', .07, 900, .8]],
      audit: [[880, .12, 'square', .07], [880, .12, 'square', .07, 880, .2], [880, .12, 'square', .07, 880, .4], [440, .6, 'sawtooth', .08, 440, .6]],
      win: [[523, .16, 'triangle', .12], [659, .16, 'triangle', .12, 659, .15], [784, .16, 'triangle', .12, 784, .3], [1047, .8, 'triangle', .14, 1047, .45], [1319, .8, 'sine', .08, 1319, .6]],
      tick: [[1200, .04, 'square', .05]],
      click: [[1800, .03, 'square', .06]],
    };
    return {
      resume() {
        if (!context) { try { context = new AudioContext(); } catch { return; } }
        context.resume();
      },
      mute(value) { muted = value; },
      play(name) {
        if (muted || context?.state !== 'running' || !fx[name]) return;
        const now = context.currentTime;
        if (now - (last[name] ?? -1) < .06) return;
        last[name] = now;
        for (const [from, length, type, volume, to = from, delay = 0] of fx[name]) playGameTone(context, from, length, type, volume, delay, to);
      },
    };
  };
})();
