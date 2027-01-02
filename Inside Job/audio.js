// Inside Job sound: every effect and the noir loop are synthesised here (original, no samples). Silent until a user gesture.
(() => {
  window.insideAudio = () => {
    let ctx, sfxBus, musicBus, duckBus, rollBus, noise, timer, beat = 0, at = 0, held = false;
    const level = {sfx: 1, music: .6};
    const BASE = {sfx: 1, music: .45};

    function voice(bus, freq, start, dur, type, vol, end = freq) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, start);
      if (end !== freq) o.frequency.exponentialRampToValueAtTime(end, start + dur);
      g.gain.setValueAtTime(.001, start);
      g.gain.exponentialRampToValueAtTime(vol, start + .012);
      g.gain.exponentialRampToValueAtTime(.001, start + dur);
      o.connect(g).connect(bus);
      o.start(start);
      o.stop(start + dur + .02);
    }
    function hiss(bus, start, dur, vol, hz) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise;
      f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = .8;
      g.gain.setValueAtTime(vol, start);
      g.gain.exponentialRampToValueAtTime(.001, start + dur);
      s.connect(f).connect(g).connect(bus);
      s.start(start);
      s.stop(start + dur);
    }

    // A slow swung minor walk: four bars of bass, brushed snare, and a muted-vibes answer.
    const BASS = [110, 130.8, 146.8, 155.6, 164.8, 146.8, 130.8, 123.5, 87.3, 110, 130.8, 138.6, 82.4, 103.8, 123.5, 146.8];
    const VIBES = {2: [523.3, 659.3], 6: [493.9, 587.3], 11: [440, 523.3], 14: [415.3, 493.9]};
    function schedule() {
      if (ctx.state !== 'running') return;
      if (at < ctx.currentTime) at = ctx.currentTime + .05;
      while (at < ctx.currentTime + .4) {
        const i = beat % 16;
        voice(musicBus, BASS[i], at, .5, 'triangle', .35);
        hiss(musicBus, at + .38, .09, .09, 5200);
        if (i % 2) hiss(musicBus, at, .22, .16, 2400);
        if (beat % 32 >= 16) for (const f of VIBES[i] ?? []) voice(musicBus, f, at + .38, 1.1, 'sine', .07);
        at += .56;
        beat++;
      }
    }

    const FX = {
      // Each resource lands with its own weight: a body blow, a slapped folder with a camera shutter, a riffle and a till bell.
      muscle: t => { voice(sfxBus, 180, t, .22, 'sine', .7, 36); hiss(sfxBus, t, .09, .5, 220); voice(sfxBus, 90, t + .02, .18, 'square', .12, 45); },
      dirt: t => { hiss(sfxBus, t, .07, .5, 1200); hiss(sfxBus, t + .09, .02, .45, 6500); hiss(sfxBus, t + .13, .03, .35, 5200); voice(sfxBus, 240, t, .1, 'triangle', .2, 120); },
      cash: t => { for (let i = 0; i < 5; i++) hiss(sfxBus, t + i * .025, .02, .22, 4200 + i * 300); voice(sfxBus, 1568, t + .12, .25, 'triangle', .12); voice(sfxBus, 2093, t + .16, .3, 'sine', .1); },
      whoosh: t => { voice(sfxBus, 220, t, .25, 'sawtooth', .05, 880); hiss(sfxBus, t, .25, .12, 1800); },
      shrug: t => { voice(sfxBus, 330, t, .1, 'triangle', .14, 262); voice(sfxBus, 262, t + .11, .16, 'triangle', .14, 220); },
      boom: t => { voice(sfxBus, 110, t, .8, 'sawtooth', .3, 28); hiss(sfxBus, t, .6, .7, 300); hiss(sfxBus, t, .25, .4, 2600); },
      squash: t => { voice(sfxBus, 600, t, .35, 'sawtooth', .12, 60); voice(sfxBus, 80, t + .36, .4, 'sine', .8, 30); hiss(sfxBus, t + .36, .3, .6, 700); },
      banner: t => [147, 147, 175].forEach((f, i) => { voice(sfxBus, f, t + i * .14, i === 2 ? .6 : .12, 'sawtooth', .16); voice(sfxBus, f * 1.5, t + i * .14, i === 2 ? .6 : .12, 'square', .06); }),
      crash: t => { hiss(sfxBus, t, 1.1, .35, 7000); voice(sfxBus, 65, t, .7, 'sine', .6, 40); },
      stamp: t => { voice(sfxBus, 160, t, .12, 'sine', .6, 60); hiss(sfxBus, t, .05, .4, 900); },
      click: t => voice(sfxBus, 1400, t, .04, 'square', .07),
      lock: t => { voice(sfxBus, 300, t, .06, 'square', .12); voice(sfxBus, 900, t + .07, .1, 'square', .1); },
      card: t => { hiss(sfxBus, t, .18, .25, 3000); },
      bid: t => { voice(sfxBus, 520, t, .12, 'triangle', .18, 700); },
      coin: t => { voice(sfxBus, 1318, t, .08, 'square', .06); voice(sfxBus, 1760, t + .07, .2, 'square', .06); },
      win: t => [392, 523, 659].forEach((f, i) => voice(sfxBus, f, t + i * .09, .3, 'triangle', .2)),
      tie: t => { voice(sfxBus, 220, t, .25, 'sawtooth', .12, 196); voice(sfxBus, 185, t + .26, .45, 'sawtooth', .12, 147); },
      slam: t => { voice(sfxBus, 130, t, .3, 'sine', .6, 40); hiss(sfxBus, t, .15, .4, 400); },
      sneak: t => [660, 590, 520, 460].forEach((f, i) => voice(sfxBus, f, t + i * .08, .09, 'sine', .16)),
      tick: t => voice(sfxBus, 1000, t, .05, 'square', .08),
      start: t => [196, 233, 294, 392].forEach((f, i) => voice(sfxBus, f, t + i * .12, .4, 'sawtooth', .1)),
      fanfare: t => [392, 392, 392, 523, 659, 784].forEach((f, i) => { voice(sfxBus, f, t + i * .16, i === 5 ? 1.2 : .22, 'sawtooth', .1); voice(sfxBus, f / 2, t + i * .16, .4, 'triangle', .18); }),
    };

    function apply() {
      if (!ctx) return;
      sfxBus.gain.value = BASE.sfx * level.sfx;
      rollBus.gain.value = BASE.sfx * level.sfx;
      musicBus.gain.value = BASE.music * level.music;
    }
    return {
      resume() {
        if (!ctx) {
          ctx = new AudioContext();
          sfxBus = ctx.createGain(); musicBus = ctx.createGain();
          duckBus = ctx.createGain(); rollBus = ctx.createGain();
          sfxBus.connect(ctx.destination); musicBus.connect(duckBus).connect(ctx.destination); rollBus.connect(ctx.destination);
          noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
          const data = noise.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
          apply();
          timer = setInterval(schedule, 120);
        }
        if (!held) ctx.resume().catch(() => {});
      },
      // Pause holds every sound where it is.
      hold(on) { held = on; if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },
      // The music steps back under a reveal, further under a drumroll.
      duck(depth) { if (ctx) duckBus.gain.setTargetAtTime(depth, ctx.currentTime, .15); },
      // A snare roll that swells, on its own bus so a skip can cut it dead.
      drumroll(seconds) {
        if (ctx?.state !== 'running' || !level.sfx) return;
        for (let t = 0; t < seconds; t += .055) hiss(rollBus, ctx.currentTime + t, .06, .06 + .34 * (t / seconds) ** 2, 2200);
      },
      hush() {
        if (!ctx) return;
        rollBus.disconnect();
        rollBus = ctx.createGain(); rollBus.connect(ctx.destination); apply();
      },
      volume(kind, value) { level[kind] = value; apply(); },
      play(name) { if (ctx?.state === 'running' && level.sfx) FX[name]?.(ctx.currentTime + .01); },
      stop() { clearInterval(timer); ctx?.close(); ctx = undefined; },
    };
  };
})();
