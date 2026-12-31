'use strict';
// All sound and music is synthesised through playGameTone (game-runtime.js). Nothing plays before the first click or key press.
(() => {
  window.bobbyAudio = () => {
    let context, muted = false, beat = 0, nextBeat = 0;
    const last = {};
    // [from Hz, seconds, wave, volume, to Hz, delay]
    const fx = {
      jump: [[320, .12, 'square', .025, 640]],
      air: [[520, .12, 'square', .025, 980]],
      land: [[130, .08, 'triangle', .06, 70]],
      shove: [[260, .11, 'sawtooth', .04, 90]],
      hit: [[150, .15, 'sine', .15, 55], [900, .05, 'square', .035, 260]],
      block: [[1200, .15, 'triangle', .06, 1500]],
      dash: [[220, .2, 'sawtooth', .045, 950]],
      stomp: [[700, .18, 'square', .06, 90], [90, .2, 'sine', .15, 45, .04]],
      bounce: [[180, .28, 'sine', .12, 900]],
      burn: [[800, .35, 'sawtooth', .06, 1800], [600, .3, 'square', .03, 1400, .06]],
      die: [[500, .8, 'sine', .11, 60], [240, .6, 'triangle', .07, 45, .06]],
      crack: [[90, .12, 'square', .05, 70], [120, .1, 'square', .04, 60, .14]],
      crumble: [[110, .35, 'sawtooth', .05, 40]],
      power: [[523, .1, 'triangle', .09], [784, .1, 'triangle', .09, 784, .08], [1047, .22, 'triangle', .09, 1047, .16]],
      bombWarn: [[1300, 1, 'sine', .07, 250]],
      boom: [[95, .7, 'sine', .3, 30], [1400, .18, 'sawtooth', .08, 120]],
      tick: [[660, .09, 'square', .06]],
      go: [[990, .5, 'square', .07], [1320, .5, 'triangle', .06, 1320, .02]],
      win: [[523, .15, 'triangle', .11], [659, .15, 'triangle', .11, 659, .14], [784, .15, 'triangle', .11, 784, .28], [1047, .25, 'triangle', .11, 1047, .42], [784, .12, 'triangle', .11, 784, .68], [1047, .8, 'triangle', .13, 1047, .8]],
    };
    const gaps = {shove: .09, hit: .06, jump: .08, air: .08, land: .1, die: .1, dash: .1};
    const bass = [110, 110, 165, 110, 131, 131, 196, 147];
    const lead = [440, 0, 523, 0, 659, 587, 523, 0, 440, 0, 392, 440, 0, 330, 392, 0];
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
      // The climbing tune speeds up as the lava closes in (danger 0..1). Call every frame while racing.
      music(danger) {
        if (muted || context?.state !== 'running' || context.currentTime < nextBeat) return;
        const gap = .19 - danger * .07;
        nextBeat = context.currentTime + gap;
        const b = beat++;
        if (b % 2 === 0) playGameTone(context, bass[(b / 2) % bass.length], gap * 1.6, 'triangle', .07);
        const note = lead[b % lead.length];
        if (note) playGameTone(context, note * (danger > .6 ? 1.19 : 1), gap * .9, 'square', .018);
        if (b % 4 === 2) playGameTone(context, 5000, .03, 'square', .012, 0, 2000);
      },
    };
  };
})();
