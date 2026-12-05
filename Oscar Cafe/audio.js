const playlist = ['airport-lounge.m4a', 'bossa-antigua.m4a'];
const recordings = {
  cup: ['ceramic-cup.m4a', .13, .32],
  pour: ['coffee-pour.m4a', .14, .80],
  purr: ['cat-purr.m4a', .22, 1.7],
};
const notes = {
  oven: [392, 523.25],
  home: [349.23, 440, 523.25],
};
const setting = 'oscar-cafe-sound';
const musicLevel = .096;
const quietLevel = .047;

function audioUrl(name) {
  const url = new URL(name, import.meta.url);
  url.search = new URL(import.meta.url).search;
  return url.href;
}

export function createCafeAudio(button) {
  let enabled = true;
  try { enabled = localStorage.getItem(setting) !== 'off'; } catch {}
  let context, music, musicGain, effectsGain;
  let index = 0;
  let quiet = false;
  let started = false;
  const buffers = new Map();
  const last = new Map();

  function paint() {
    button.textContent = enabled ? 'Sound on' : 'Sound off';
    button.setAttribute('aria-pressed', String(enabled));
  }

  function loadEffects() {
    for (const [type, [file]] of Object.entries(recordings)) {
      fetch(audioUrl(file)).then(response => {
        if (!response.ok) throw new Error('Audio unavailable');
        return response.arrayBuffer();
      }).then(data => context.decodeAudioData(data)).then(buffer => buffers.set(type, buffer)).catch(() => {});
    }
  }

  function mix() {
    if (!context) return;
    const audible = enabled && !document.hidden;
    musicGain.gain.setTargetAtTime(audible ? (quiet ? quietLevel : musicLevel) : 0, context.currentTime, .22);
    effectsGain.gain.setTargetAtTime(audible ? .62 : 0, context.currentTime, .035);
    if (!audible) music.pause();
    else if (started && music.paused) music.play().catch(() => {});
  }

  function unlock() {
    if (!enabled) return;
    if (!context) {
      const AudioEngine = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioEngine) return;
      try { context = new AudioEngine(); } catch { return; }
      musicGain = context.createGain();
      musicGain.gain.value = 0;
      musicGain.connect(context.destination);
      effectsGain = context.createGain();
      effectsGain.gain.value = 0;
      effectsGain.connect(context.destination);
      music = new Audio(audioUrl(playlist[index]));
      music.preload = 'none';
      context.createMediaElementSource(music).connect(musicGain);
      music.addEventListener('ended', () => {
        index = (index + 1) % playlist.length;
        music.src = audioUrl(playlist[index]);
        mix();
      });
      loadEffects();
    }
    started = true;
    context.resume().catch(() => {});
    mix();
  }

  function play(type, strength = 1) {
    if (!enabled || document.hidden || context?.state !== 'running') return;
    const now = context.currentTime;
    const recording = recordings[type];
    if (now - (last.get(type) ?? -Infinity) < (recording?.[2] ?? .8)) return;
    last.set(type, now);
    if (recording) {
      const buffer = buffers.get(type);
      if (!buffer) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = recording[1] * strength;
      source.connect(gain).connect(effectsGain);
      source.start();
    } else {
      notes[type].forEach((note, position) => {
        const tone = context.createOscillator();
        const envelope = context.createGain();
        const start = now + position * .11;
        tone.frequency.value = note;
        envelope.gain.value = 0;
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(.039, start + .024);
        envelope.gain.exponentialRampToValueAtTime(.0004, start + .48);
        tone.connect(envelope).connect(effectsGain);
        tone.start(start);
        tone.stop(start + .49);
      });
    }
  }

  button.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem(setting, enabled ? 'on' : 'off'); } catch {}
    if (enabled) unlock();
    else mix();
    paint();
  });
  document.addEventListener('visibilitychange', mix);
  window.addEventListener('pagehide', () => music?.pause());
  window.addEventListener('pageshow', mix);
  paint();
  return {unlock, play, setQuiet(value) {
    if (value === quiet) return;
    quiet = value;
    mix();
  }};
}
