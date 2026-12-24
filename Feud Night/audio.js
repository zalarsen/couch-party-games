'use strict';
// Synthesised game-show sounds for Feud Night on top of playGameTone. Silent until the first user gesture.
(() => {
  window.feudAudio = () => {
    let context, muted = false;
    const last = {};
    // [from Hz, seconds, wave, volume, to Hz, delay]
    const fx = {
      ding: [[1568, .5, 'sine', .16], [2093, .7, 'sine', .1, 2093, .06], [3136, .3, 'triangle', .04, 3136, .02]],
      dingbig: [[1047, .4, 'triangle', .14], [1568, .5, 'triangle', .14, 1568, .1], [2093, .9, 'sine', .14, 2093, .2], [3136, 1, 'sine', .07, 3136, .22]],
      flip: [[420, .08, 'square', .04, 900], [1200, .06, 'triangle', .04, 600, .06]],
      buzzer: [[110, .9, 'sawtooth', .17, 100], [116, .9, 'square', .1, 104], [55, .9, 'sine', .22, 50]],
      buzz: [[880, .12, 'square', .09, 1320], [1760, .18, 'square', .06, 1760, .08]],
      bell: [[1480, .8, 'sine', .14], [2960, .6, 'sine', .06, 2960, .01], [740, 1, 'sine', .08, 740, .02]],
      steal: [[300, .12, 'triangle', .1, 600], [600, .12, 'triangle', .1, 1200, .1], [150, .5, 'sawtooth', .07, 80, .2], [1500, .15, 'square', .05, 1500, .3]],
      round: [[523, .14, 'triangle', .11], [659, .14, 'triangle', .11, 659, .14], [784, .14, 'triangle', .11, 784, .28], [1047, .6, 'triangle', .13, 1047, .42]],
      bank: [[784, .1, 'square', .06], [988, .1, 'square', .06, 988, .09], [1319, .1, 'square', .06, 1319, .18], [1568, .5, 'triangle', .11, 1568, .27]],
      tick: [[1200, .04, 'square', .045]],
      tock: [[820, .05, 'square', .06]],
      fmflip: [[300, .1, 'sawtooth', .07, 700], [700, .12, 'triangle', .08, 1100, .08]],
      fmzero: [[220, .5, 'sawtooth', .1, 130], [165, .5, 'sawtooth', .08, 90, .08]],
      fmbig: [[1047, .15, 'triangle', .13], [1319, .15, 'triangle', .13, 1319, .12], [1568, .15, 'triangle', .13, 1568, .24], [2093, .8, 'triangle', .14, 2093, .36], [2637, .8, 'sine', .08, 2637, .46]],
      win: [[523, .16, 'triangle', .12], [659, .16, 'triangle', .12, 659, .15], [784, .16, 'triangle', .12, 784, .3], [1047, .8, 'triangle', .14, 1047, .45], [1319, .8, 'sine', .08, 1319, .6], [1568, 1.2, 'sine', .08, 1568, .75]],
      sad: [[392, .3, 'triangle', .1], [370, .3, 'triangle', .1, 370, .3], [349, .3, 'triangle', .1, 349, .6], [330, .9, 'triangle', .1, 262, .9]],
      click: [[1800, .03, 'square', .05]],
    };
    return {
      resume() {
        if (!context) { try { context = new AudioContext(); } catch { return; } }
        context.resume();
      },
      mute(value) { muted = value; },
      get muted() { return muted; },
      play(name) {
        if (muted || context?.state !== 'running' || !fx[name]) return;
        const now = context.currentTime;
        if (now - (last[name] ?? -1) < .05) return;
        last[name] = now;
        for (const [from, length, type, volume, to = from, delay = 0] of fx[name]) playGameTone(context, from, length, type, volume, delay, to);
      },
    };
  };
})();
