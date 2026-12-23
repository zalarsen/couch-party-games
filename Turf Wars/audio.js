'use strict';
// All sound is synthesised through playGameTone (game-runtime.js). Nothing plays before the first click or key press.
(() => {
  window.turfAudio = () => {
    let context, muted = false;
    const last = {};
    // [from Hz, seconds, wave, volume, to Hz, delay]
    const fx = {
      boost: [[300, .25, 'sawtooth', .04, 900]],
      warn: [[880, .08, 'square', .04], [880, .08, 'square', .04, 880, .2]],
      bomb: [[140, .5, 'sine', .22, 40], [900, .2, 'sawtooth', .07, 120], [500, .3, 'square', .04, 200, .03]],
      bump: [[200, .1, 'square', .05, 90]],
      spawn: [[1175, .12, 'triangle', .08], [1568, .3, 'triangle', .08, 1568, .12]],
      power: [[523, .1, 'square', .06], [659, .1, 'square', .06, 659, .08], [784, .1, 'square', .06, 784, .16], [1047, .4, 'square', .07, 1047, .24]],
      tick: [[660, .09, 'square', .06]],
      go: [[990, .5, 'square', .07], [1320, .5, 'triangle', .06, 1320, .02]],
      frenzy: [[330, .35, 'sawtooth', .07, 520], [330, .35, 'sawtooth', .07, 520, .38], [330, .5, 'sawtooth', .08, 700, .76]],
      low: [[880, .06, 'square', .05]],
      round: [[523, .15, 'triangle', .1], [659, .15, 'triangle', .1, 659, .14], [784, .3, 'triangle', .1, 784, .28]],
      win: [[523, .15, 'triangle', .1], [659, .15, 'triangle', .1, 659, .14], [784, .15, 'triangle', .1, 784, .28], [1047, .25, 'triangle', .1, 1047, .42], [784, .12, 'triangle', .1, 784, .68], [1047, .8, 'triangle', .12, 1047, .8]],
    };
    return {
      resume() {
        if (!context) { try { context = new AudioContext(); } catch { return; } }
        context.resume();
      },
      mute(value) { muted = value; },
      play(name) {
        if (muted || context?.state !== 'running' || !fx[name]) return;
        // A crowd bombing at once should sound like a few bombs.
        const now = context.currentTime, gap = /^(boost|bump|bomb|warn)$/.test(name) ? .12 : .05;
        if (now - (last[name] ?? -9) < gap) return;
        last[name] = now;
        for (const [from, length, type, volume, to = from, delay = 0] of fx[name]) playGameTone(context, from, length, type, volume, delay, to);
      },
    };
  };
})();
