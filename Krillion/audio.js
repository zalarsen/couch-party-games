'use strict';
// All sound is synthesised through playGameTone (game-runtime.js). Nothing plays before the first click or key press.
(() => {
  window.krillionAudio = () => {
    let context, muted = false;
    const last = {};
    // [from Hz, seconds, wave, volume, to Hz, delay]; a function gets the step number so a stack can climb.
    const fx = {
      tick: [[880, .05, 'square', .035]],
      hurry: [[1320, .07, 'square', .05], [990, .07, 'square', .04, 990, .09]],
      lock: [[523, .08, 'triangle', .08], [784, .16, 'triangle', .08, 784, .07]],
      bounce: [[220, .18, 'sawtooth', .05, 140]],
      round: [[392, .12, 'triangle', .09], [523, .12, 'triangle', .09, 523, .1], [659, .12, 'triangle', .09, 659, .2], [784, .4, 'triangle', .1, 784, .3]],
      special: [[330, .15, 'square', .05], [494, .15, 'square', .05, 494, .12], [659, .15, 'square', .05, 659, .24], [988, .5, 'square', .06, 988, .36], [1318, .5, 'triangle', .06, 1318, .36]],
      timeup: [[196, .5, 'sawtooth', .07, 150], [98, .6, 'square', .05, 80, .05]],
      whoosh: [[200, .35, 'sawtooth', .025, 1400, 0, .1]],
      stack: i => [[392 * 2 ** (Math.min(i, 8) / 12), .14, 'triangle', .09, 392 * 2 ** (Math.min(i, 8) / 12) * 1.5], [180, .08, 'sine', .08, 90]],
      basic: [[330, .22, 'triangle', .08, 300], [262, .3, 'triangle', .08, 200, .16]],
      shared: [[523, .12, 'triangle', .09], [659, .2, 'triangle', .09, 659, .1]],
      rare: [[523, .1, 'triangle', .09], [659, .1, 'triangle', .09, 659, .09], [784, .24, 'triangle', .09, 784, .18]],
      vote: [[660, .1, 'sine', .08, 880]],
      thumb: [[784, .06, 'square', .04]],
      krillion: [[784, .1, 'triangle', .1], [988, .1, 'triangle', .1, 988, .08], [1175, .1, 'triangle', .1, 1175, .16], [1568, .12, 'triangle', .1, 1568, .24], [2093, .7, 'triangle', .1, 2093, .36],
        [100, .4, 'sine', .22, 40, .02], [1568, .9, 'sine', .04, 3136, .4]],
      banned: [[150, .5, 'sawtooth', .09, 70], [110, .5, 'square', .06, 55, .02], [90, .3, 'sawtooth', .08, 60, .4]],
      stamp: [[90, .25, 'sine', .3, 35], [1200, .08, 'square', .06, 300]],
      score: [[1100, .04, 'square', .03]],
      swap: [[440, .14, 'triangle', .06, 660]],
      win: [[523, .15, 'triangle', .1], [659, .15, 'triangle', .1, 659, .14], [784, .15, 'triangle', .1, 784, .28], [1047, .25, 'triangle', .1, 1047, .42], [784, .12, 'triangle', .1, 784, .68], [1047, .9, 'triangle', .12, 1047, .8], [1568, .9, 'sine', .05, 1568, .8]],
      join: [[660, .08, 'triangle', .07], [990, .14, 'triangle', .07, 990, .07]],
      click: [[1500, .04, 'square', .05]],
    };
    return {
      resume() {
        if (!context) { try { context = new AudioContext(); } catch { return; } }
        context.resume();
      },
      get ready() { return context?.state === 'running'; },
      mute(value) { muted = value; },
      play(name, i = 0) {
        if (muted || context?.state !== 'running' || !fx[name]) return;
        const now = context.currentTime;
        if (now - (last[name] ?? -9) < (name === 'score' ? .03 : .05)) return;
        last[name] = now;
        const list = typeof fx[name] === 'function' ? fx[name](i) : fx[name];
        for (const [from, length, type, volume, to = from, delay = 0, attack = 0] of list) playGameTone(context, from, length, type, volume, delay, to, attack);
      },
    };
  };
})();
