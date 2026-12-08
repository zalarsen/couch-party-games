const playlist = ['airport-lounge.m4a', 'bossa-antigua.m4a'];
const recordings = {
  cup: ['ceramic-cup.m4a', .13, .32],
  pour: ['coffee-pour.m4a', .14, .80],
  purr: ['cat-purr.m4a', .22, 1.7],
};
// One sprite of Kenney CC0 effects (see CREDITS.md): [start, length, level, minimum gap between plays].
const spriteFile = 'cafe-sfx.m4a';
const sprite = {
  tap: [.35, .062, .32, .05], ticket: [.762, .769, .42, .2], step: [1.881, .129, .34, .05],
  miss: [2.36, .205, .32, .25], coins: [2.915, .846, .5, .25], leave: [4.11, .222, .4, .6],
  bell: [4.682, 1.741, .38, 1], count: [6.773, .132, .45, .3], star: [7.255, .462, .5, .3],
  open: [8.067, .797, .55, 1], win3: [9.214, .956, .6, 1], win2: [10.52, .811, .6, 1],
  win1: [11.681, .793, .55, 1], adopt: [12.824, .562, .5, .5], buy: [13.735, .338, .5, .2],
  oven: [14.423, .713, .45, 1], door: [15.486, .919, .16, 1.2], page: [16.755, .151, .4, .1],
};
const aliases = {home: 'adopt'};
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
    fetch(audioUrl(spriteFile)).then(response => {
      if (!response.ok) throw new Error('Audio unavailable');
      return response.arrayBuffer();
    }).then(data => context.decodeAudioData(data)).then(buffer => buffers.set('sprite', buffer)).catch(() => {});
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

  function play(type, strength = 1, delay = 0) {
    if (!enabled || document.hidden || context?.state !== 'running') return;
    type = aliases[type] ?? type;
    const now = context.currentTime;
    const recording = recordings[type];
    const cue = sprite[type];
    if (now + delay - (last.get(type) ?? -Infinity) < (recording?.[2] ?? cue?.[3] ?? .8)) return;
    last.set(type, now + delay);
    const buffer = buffers.get(recording ? type : 'sprite');
    if (!buffer || (!recording && !cue)) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    gain.gain.value = (recording ? recording[1] : cue[2]) * strength;
    source.connect(gain).connect(effectsGain);
    if (recording) source.start(now + delay);
    else source.start(now + delay, Math.max(0, cue[0] - .02), cue[1] + .06);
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
