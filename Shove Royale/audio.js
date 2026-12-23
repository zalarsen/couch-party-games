'use strict';
// All sound is synthesised through playGameTone (game-runtime.js). Nothing plays before the first click or key press.
(() => {
  window.shoveAudio = () => {
    let context, muted = false;
    const last = {};
    // [from Hz, seconds, wave, volume, to Hz, delay]
    const fx = {
      shove: [[300, .12, 'sawtooth', .04, 90], [180, .08, 'square', .03, 70, .02]],
      hit: [[140, .14, 'sine', .14, 60], [900, .05, 'square', .03, 300]],
      bump: [[200, .06, 'triangle', .05, 110]],
      dash: [[240, .22, 'sawtooth', .04, 900]],
      fall: [[520, .7, 'sine', .09, 70], [260, .6, 'triangle', .05, 60, .05]],
      warn: [[440, .16, 'square', .05], [440, .16, 'square', .05, 440, .26], [330, .3, 'square', .05, 330, .52]],
      drop: [[110, .3, 'square', .04, 45], [70, .25, 'sawtooth', .03, 40, .06]],
      meteorWarn: [[1100, 1.1, 'sine', .06, 300], [1500, .9, 'triangle', .03, 420, .1]],
      meteor: [[90, .6, 'sine', .3, 32], [1500, .15, 'sawtooth', .08, 150], [500, .3, 'square', .05, 120, .03]],
      sd: [[160, .5, 'sawtooth', .07, 80], [120, .5, 'sawtooth', .07, 60, .35]],
      tick: [[660, .09, 'square', .06]],
      go: [[990, .5, 'square', .07], [1320, .5, 'triangle', .06, 1320, .02]],
      round: [[523, .15, 'triangle', .1], [659, .15, 'triangle', .1, 659, .14], [784, .15, 'triangle', .1, 784, .28], [1047, .5, 'triangle', .1, 1047, .42]],
      win: [[523, .15, 'triangle', .1], [659, .15, 'triangle', .1, 659, .14], [784, .15, 'triangle', .1, 784, .28], [1047, .25, 'triangle', .1, 1047, .42], [784, .12, 'triangle', .1, 784, .68], [1047, .8, 'triangle', .12, 1047, .8]],
    };
    const gaps = {shove: .09, hit: .06, bump: .12, fall: .1, drop: .15, dash: .1};
    return {
      resume() {
        if (!context) { try { context = new AudioContext(); } catch { return; } }
        context.resume();
      },
      mute(value) { muted = value; },
      play(name) {
        if (muted || context?.state !== 'running' || !fx[name]) return;
        // A crowd shoving at once should sound like a crowd, not a machine gun.
        const now = context.currentTime;
        if (now - (last[name] ?? -9) < (gaps[name] ?? .05)) return;
        last[name] = now;
        for (const [from, length, type, volume, to = from, delay = 0] of fx[name]) playGameTone(context, from, length, type, volume, delay, to);
      },
    };
  };
})();
