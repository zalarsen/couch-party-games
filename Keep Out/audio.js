'use strict';
// All sound is synthesised: castle-heist music (lute, sneaking bass, war drums) and one-shot effects.
(() => {
  window.keepoutAudio = () => {
    let context, master, noise, next = 0, beat = 0, mode = 'off', muted = false;
    const last = {};
    const note = semitones => 146.83 * 2 ** (semitones / 12); // D3

    function envelope(source, at, length, volume) {
      const gain = context.createGain();
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(.001, at + length);
      source.connect(gain).connect(master);
      source.start(at);
      source.stop(at + length);
    }
    // type 'noise' is filtered hiss, with the frequencies sweeping the filter instead of a pitch.
    function voice(frequency, at, length, type, volume, end = frequency) {
      const source = type === 'noise' ? context.createBufferSource() : context.createOscillator();
      let pitch = source.frequency, out = source;
      if (type === 'noise') {
        const filter = context.createBiquadFilter();
        source.buffer = noise;
        source.loop = true;
        pitch = filter.frequency;
        source.connect(filter);
        out = {connect: node => filter.connect(node), start: t => source.start(t), stop: t => source.stop(t)};
      } else source.type = type;
      pitch.setValueAtTime(frequency, at);
      if (end !== frequency) pitch.exponentialRampToValueAtTime(end, at + length);
      envelope(out, at, length, volume);
    }

    const tracks = {
      menu: {bpm: 92, bass: [0, null, 7, null, -2, null, 5, null, -4, null, 3, null, -5, null, 2, null],
        tune: [12, 15, 19, 15, 10, 14, 17, 14, 8, 12, 15, 12, 7, 11, 14, null]},
      build: {bpm: 108, bass: [0, null, 3, 5, 6, 5, 3, null, 0, null, 3, 5, 7, null, -2, null],
        tune: [null, null, 12, null, null, null, 15, 14, null, null, 12, null, 18, 19, null, null]},
      raid: {bpm: 148, bass: [0, 0, 12, 0, -2, -2, 10, -2, -4, -4, 8, -4, -5, -5, 7, -1],
        tune: [12, null, 15, 19, 17, null, 14, 10, 12, null, 8, 15, 14, 11, 7, 11]},
    };
    function schedule() {
      const track = tracks[mode], step = 30 / track.bpm; // eighth notes
      next = Math.max(next, context.currentTime); // a throttled tab must not replay the backlog
      while (next < context.currentTime + .15) {
        const i = beat % 16, bass = track.bass[i], tune = track.tune[i];
        if (bass !== null) voice(note(bass - 12), next, step * .8, 'triangle', .11);
        if (tune !== null) voice(note(tune), next, step * (mode === 'menu' ? 1.8 : .7), mode === 'raid' ? 'square' : 'triangle', mode === 'raid' ? .022 : .05);
        if (mode === 'raid') {
          if (i % 4 === 0) voice(110, next, .16, 'sine', .22, 45);
          if (i % 4 === 2 || i === 15) voice(1800, next, .09, 'noise', .07);
        } else if (mode === 'build' && i % 2) voice(6000, next, .03, 'noise', .025);
        next += step;
        beat++;
      }
    }

    // [from Hz, seconds, wave, volume, to Hz, delay]
    const effects = {
      move: [[520, .05, 'square', .03]],
      jump: [[260, .13, 'square', .05, 520]],
      dive: [[600, .22, 'noise', .12, 2400]],
      land: [[300, .09, 'noise', .14, 90]],
      hurt: [[320, .22, 'sawtooth', .1, 110], [1200, .08, 'noise', .1]],
      ko: [[440, .5, 'sawtooth', .1, 55], [392, .18, 'square', .05, 392, .1], [196, .45, 'square', .05, 150, .28]],
      fire: [[160, .25, 'sine', .25, 40], [900, .2, 'noise', .16, 200]],
      snap: [[2500, .07, 'noise', .22], [1400, .1, 'square', .08, 200], [180, .15, 'sawtooth', .1, 70, .04]],
      click: [[1800, .03, 'square', .07], [900, .04, 'square', .07, 900, .06]],
      boulder: [[180, 1.2, 'noise', .3, 60], [60, 1.1, 'sine', .2, 40]],
      meteorCall: [[1600, 1.15, 'sine', .08, 300], [3000, 1.15, 'noise', .04, 500]],
      meteor: [[1500, .9, 'noise', .35, 60], [130, .8, 'sine', .35, 30]],
      strike: [[880, .5, 'triangle', .12], [1318, .6, 'sine', .09, 1318, .05], [1760, .7, 'sine', .07, 1760, .1], [4000, .3, 'noise', .08, 1000]],
      build: [[220, .08, 'square', .08, 110], [1200, .05, 'noise', .12], [220, .08, 'square', .08, 110, .14], [1200, .05, 'noise', .12, 1200, .14]],
      upgrade: [[392, .1, 'triangle', .1], [523, .1, 'triangle', .1, 523, .09], [784, .3, 'triangle', .1, 784, .18]],
      sell: [[1318, .08, 'square', .05], [1760, .25, 'square', .05, 1760, .07]],
      shield: [[440, .4, 'sine', .12, 880], [660, .4, 'triangle', .07, 1320, .08]],
      block: [[620, .3, 'square', .07, 600], [934, .35, 'triangle', .1, 920], [3000, .05, 'noise', .12]],
      checkpoint: [[587, .12, 'triangle', .11], [880, .35, 'triangle', .11, 880, .11]],
      wave: [[294, .25, 'sawtooth', .07], [294, .12, 'sawtooth', .07, 294, .28], [440, .5, 'sawtooth', .08, 440, .42]],
      raid: [[147, .9, 'sawtooth', .09], [220, .9, 'sawtooth', .07], [110, .3, 'sine', .3, 45], [110, .3, 'sine', .3, 45, .32], [110, .5, 'sine', .3, 45, .64]],
      win: [[587, .15, 'triangle', .12], [740, .15, 'triangle', .12, 740, .13], [880, .15, 'triangle', .12, 880, .26], [1175, .7, 'triangle', .14, 1175, .39]],
      lose: [[440, .3, 'sawtooth', .08], [415, .3, 'sawtooth', .08, 415, .28], [392, .3, 'sawtooth', .08, 392, .56], [370, .9, 'sawtooth', .09, 330, .84]],
    };

    return {
      // Browsers only allow sound after a click or key press, so this is safe to call often.
      resume() {
        if (!context) {
          try { context = new AudioContext(); } catch { return; }
          master = context.createGain();
          master.gain.value = muted ? 0 : 1;
          master.connect(context.destination);
          noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
          const data = noise.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
          setInterval(() => { if (mode !== 'off' && context.state === 'running') schedule(); }, 40);
        }
        context.resume();
      },
      music(nextMode) {
        const wanted = tracks[nextMode] ? nextMode : 'off';
        if (wanted === mode) return;
        mode = wanted;
        beat = 0;
        if (context) next = context.currentTime + .05;
      },
      mute(value) { muted = value; if (master) master.gain.value = value ? 0 : 1; },
      play(name) {
        if (context?.state !== 'running' || !effects[name]) return;
        // A crowd jumping at once should sound like one jump, not a pile-up.
        const now = context.currentTime, gap = /^(move|jump|dive|land)$/.test(name) ? .09 : .05;
        if (now - last[name] < gap) return;
        last[name] = now;
        for (const [from, length, type, volume, to = from, delay = 0] of effects[name]) voice(from, now + delay, length, type, volume, to);
      },
    };
  };
})();
