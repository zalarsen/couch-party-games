'use strict';
// All sound is synthesised through playGameTone (game-runtime.js). Nothing plays before the first click or key press.
(() => {
  window.chainAudio = () => {
    let context, muted = false;
    const last = {};
    // [from Hz, seconds, wave, volume, to Hz, delay]
    const fx = {
      jump: [[260, .12, 'square', .035, 520]],
      land: [[150, .1, 'sine', .1, 60]],
      boing: [[220, .3, 'sine', .12, 880], [330, .25, 'triangle', .06, 1200, .04]],
      kill: [[420, .35, 'sawtooth', .07, 70], [90, .2, 'square', .05, 50, .05]],
      gate: [[784, .35, 'triangle', .1], [1175, .5, 'triangle', .1, 1175, .12]],
      crumble: [[110, .3, 'square', .05, 45], [70, .25, 'sawtooth', .04, 40, .08]],
      anvil: [[110, .5, 'sine', .25, 38], [1400, .12, 'sawtooth', .08, 200], [660, .25, 'square', .05, 330, .03]],
      checkpoint: [[587, .1, 'triangle', .09], [880, .3, 'triangle', .09, 880, .1]],
      finish: [[523, .1, 'square', .05], [659, .1, 'square', .05, 659, .09], [784, .1, 'square', .05, 784, .18], [1047, .4, 'square', .06, 1047, .27]],
      tick: [[660, .09, 'square', .06]],
      go: [[990, .5, 'square', .07], [1320, .5, 'triangle', .06, 1320, .02]],
      cut: [[440, .25, 'sawtooth', .07], [370, .25, 'sawtooth', .07, 370, .22], [311, .25, 'sawtooth', .07, 311, .44], [196, .7, 'sawtooth', .08, 150, .66]],
      win: [[523, .15, 'triangle', .1], [659, .15, 'triangle', .1, 659, .14], [784, .15, 'triangle', .1, 784, .28], [1047, .25, 'triangle', .1, 1047, .42], [784, .12, 'triangle', .1, 784, .68], [1047, .8, 'triangle', .12, 1047, .8]],
      click: [[1500, .04, 'square', .05]],
    };
    return {
      resume() {
        if (!context) { try { context = new AudioContext(); } catch { return; } }
        context.resume();
      },
      mute(value) { muted = value; },
      play(name) {
        if (muted || context?.state !== 'running' || !fx[name]) return;
        // A crowd jumping at once should sound like one jump.
        const now = context.currentTime, gap = /^(jump|land|boing|kill|crumble)$/.test(name) ? .12 : .05;
        if (now - (last[name] ?? -9) < gap) return;
        last[name] = now;
        for (const [from, length, type, volume, to = from, delay = 0] of fx[name]) playGameTone(context, from, length, type, volume, delay, to);
      },
    };
  };
})();
