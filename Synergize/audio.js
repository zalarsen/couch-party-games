'use strict';
// All sound is synthesised through playGameTone (game-runtime.js). Nothing plays before the first click or key press.
(() => {
  window.synergizeAudio = () => {
    let context, muted = false;
    const last = {};
    // [from Hz, seconds, wave, volume, to Hz, delay]
    const fx = {
      jump: [[260, .12, 'square', .035, 520]],
      land: [[150, .1, 'sine', .1, 60]],
      stomp: [[300, .18, 'triangle', .12, 620], [180, .12, 'sine', .1, 90, .02]],
      pop: [[700, .14, 'triangle', .1, 1200], [1400, .1, 'sine', .05, 1800, .05]],
      respawn: [[500, .08, 'triangle', .08, 250], [330, .2, 'sine', .08, 660, .08]],
      checkpoint: [[587, .1, 'triangle', .09], [880, .3, 'triangle', .09, 880, .1]],
      join: [[523, .08, 'square', .05], [784, .16, 'square', .05, 784, .08]],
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
        const now = context.currentTime, gap = /^(jump|land|stomp)$/.test(name) ? .08 : .05;
        if (now - (last[name] ?? -9) < gap) return;
        last[name] = now;
        for (const [from, length, type, volume, to = from, delay = 0] of fx[name]) playGameTone(context, from, length, type, volume, delay, to);
      },
    };
  };
})();
