// Inside Job artwork: original cartoon-noir SVG, built as strings. One look everywhere: heavy ink line, flat colour, neon accents.
(() => {
  const INK = '#140f1f';
  // Colour-blind-safe pairs: Okabe-Ito colour plus a shape of its own.
  const CREWS = [
    {color: '#e69f00', shape: 'circle', name: 'The Ambers'},
    {color: '#56b4e9', shape: 'square', name: 'The Blues'},
    {color: '#009e73', shape: 'triangle', name: 'The Greens'},
    {color: '#f0e442', shape: 'diamond', name: 'The Golds'},
    {color: '#cc79a7', shape: 'star', name: 'The Roses'},
    {color: '#f4f1ea', shape: 'hexagon', name: 'The Ghosts'},
  ];
  const SHAPES = {
    circle: '<circle r="9"/>',
    square: '<rect x="-8" y="-8" width="16" height="16" rx="1.5"/>',
    triangle: '<path d="M0-10L10 8H-10z"/>',
    diamond: '<path d="M0-11L9 0 0 11-9 0z"/>',
    star: '<path d="M0-11L3-3.6 11-3.4 4.7 1.6 6.9 9.4 0 4.9-6.9 9.4-4.7 1.6-11-3.4-3-3.6z"/>',
    hexagon: '<path d="M-5-9H5L10 0 5 9H-5L-10 0z"/>',
  };
  // A marker as SVG content centred on 0,0 (for the map) ...
  const pin = (crew, scale = 1) => `<g transform="scale(${scale})" fill="${crew.color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round">${SHAPES[crew.shape]}</g>`;
  // ... or as a standalone icon.
  const marker = crew => `<svg class="marker" viewBox="-13 -13 26 26" role="img" aria-label="${crew.shape} marker">${pin(crew)}</svg>`;

  const ICONS = {
    muscle: '<path fill="#ff7b6b" d="M7 14V9a3 3 0 0 1 5-1 3 3 0 0 1 5-1 3 3 0 0 1 5 1 3 3 0 0 1 4 3v8c0 6-4 10-10 10S6 25 5 20l-2-5c0-3 3-4 4-1z"/><path fill="none" d="M12 9v7M17 8v8M22 9v7M7 14l3 5h9"/>',
    dirt: '<path fill="#c9a2ff" d="M3 8h26v19H3z"/><path fill="#fff" d="M9 3h15v13H9z" transform="rotate(8 16 9)"/><circle cx="17" cy="9" r="3"/><path fill="#c9a2ff" d="M3 12l13 9 13-9v15H3z"/>',
    cash: '<path fill="#3f8f5c" d="M4 6h25v14H4z" transform="rotate(-7 16 13)"/><path fill="#7fe0a0" d="M3 11h26v16H3z"/><circle cx="16" cy="19" r="4.5" fill="#d8ffe4"/><path fill="none" d="M7 15v8M25 15v8"/>',
  };
  const icon = res => `<svg class="res res-${res}" viewBox="0 0 32 32" role="img" aria-label="${res}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${ICONS[res]}</svg>`;

  // ---------- the eleven fixers ----------
  // w: shoulder half-width, head: [rx, ry], skin, coat, shirt, back (behind head), hair, hat, prop.
  const LOOKS = {
    bouncer: {w: 78, head: [36, 38], skin: '#a9714b', coat: '#241d33', shirt: '#0f0b18',
      hat: '<path d="M68 70q4-24 32-24t32 24q-32-12-64 0z" fill="#8a5a3a" opacity=".5"/><path d="M68 88h27l-3 13H73zM105 88h27l-5 13h-19z" fill="#17121f"/><path d="M95 91h10" fill="none"/><path d="M134 98q10 12 2 40" fill="none" stroke="#9ff"/>',
      prop: '<path d="M42 196q58 24 116 0l6 24q-64 22-128 0z" fill="#332a47"/><circle cx="44" cy="205" r="14" fill="#a9714b"/><circle cx="156" cy="205" r="14" fill="#a9714b"/>'},
    dockmaster: {w: 66, head: [34, 36], skin: '#e7b08a', coat: '#d8a72c', shirt: '#2f5d73',
      hair: '<path d="M64 100q2 52 36 52t36-52q-10 26-36 22t-36-22z" fill="#d9d6d0"/>',
      hat: '<path d="M62 66q4-34 38-34t38 34z" fill="#f1efe8"/><path d="M58 66h84v12H58z" fill="#1d3557"/><circle cx="100" cy="50" r="8" fill="#ffd166"/>',
      prop: '<g fill="none" stroke="#ffd166" stroke-width="7"><circle cx="150" cy="170" r="8"/><path d="M150 178v40m-20-14q2 18 20 18t20-18m-32-16h24"/></g>'},
    cop: {w: 64, head: [35, 37], skin: '#f0bd97', coat: '#27406b', shirt: '#1b2c4d',
      hair: '<path d="M78 116q22-14 44 0-8 10-22 3-14 7-22-3z" fill="#5a3a22"/>',
      hat: '<path d="M60 68q2-34 40-34t40 34z" fill="#1d3157"/><path d="M58 66q42 14 84 0l2 12q-44 14-88 0z" fill="#101a30"/><path d="M100 38l10 6-3 15-7 5-7-5-3-15z" fill="#ffd166"/>',
      prop: '<path d="M52 170l12-6 12 6-4 16-8 6-8-6z" fill="#ffd166"/><circle cx="148" cy="196" r="22" fill="#e8a35c"/><path d="M130 190q6-18 24-12 14 2 14 18-8 8-18 2-10 6-20-8z" fill="#ff7fb0"/><circle cx="148" cy="196" r="7" fill="#27406b"/>'},
    council: {w: 52, head: [32, 37], skin: '#8d5a3c', coat: '#7a2d5c', shirt: '#f3e9dc',
      back: '<path d="M56 130q-14-96 44-96t44 96q-16 10-22-6H78q-6 16-22 6z" fill="#2a1c22"/>',
      hat: '<path d="M68 70q16-34 58-12 8 8 7 20-22-4-34-18-10 14-31 10z" fill="#2a1c22"/>',
      prop: '<g fill="#fff8ee"><circle cx="80" cy="152" r="5"/><circle cx="90" cy="159" r="5"/><circle cx="101" cy="162" r="5"/><circle cx="112" cy="159" r="5"/><circle cx="121" cy="152" r="5"/></g><path d="M132 178h34v42h-34z" fill="#fff"/><path d="M139 198l7 7 13-15" fill="none" stroke="#2b9a66" stroke-width="6"/>'},
    fence: {w: 60, head: [31, 36], skin: '#d9a477', coat: '#4a5a3a', shirt: '#c7b79a',
      hat: '<path d="M62 70q6-30 44-28 30 2 34 20l14 8q-44-6-92 8z" fill="#6b6152"/><circle cx="118" cy="95" r="14" fill="#9fe8ff" opacity=".7"/><path d="M130 103l12 22" fill="none"/>',
      prop: '<path d="M46 162l26 54H46z" fill="#5f7249"/><g fill="#ffd166"><circle cx="56" cy="182" r="8"/><circle cx="60" cy="204" r="8"/></g><path d="M138 196l14-18 14 18-14 20z" fill="#5fe0e8"/>'},
    conductor: {w: 58, head: [34, 36], skin: '#c98e68', coat: '#5b2333', shirt: '#f3e9dc',
      hair: '<path d="M68 118q16-16 32-3 16-13 32 3-14 4-20 0-6 10-12 1-6 9-12-1-6 4-20 0z" fill="#3a2a22"/>',
      hat: '<path d="M64 66V40q36-12 72 0v26z" fill="#2c3a66"/><path d="M60 64h80v12H60z" fill="#ffd166"/><path d="M86 47h28v11H86z" fill="#fff"/>',
      prop: '<path d="M84 150v70m32-70v70" stroke="#ffd166" stroke-width="5" fill="none"/><circle cx="146" cy="188" r="17" fill="#ffd166"/><circle cx="146" cy="188" r="11" fill="#fff"/><path d="M146 181v7h6" fill="none"/>'},
    reporter: {w: 56, head: [32, 36], skin: '#f2c7a3', coat: '#a98b5f', shirt: '#e9e4d8',
      hair: '<path d="M66 92q-6 30 6 38m62-38q6 30-6 38" stroke="#b5502f" stroke-width="12" fill="none"/>',
      hat: '<path d="M72 66q0-34 28-34t28 34z" fill="#6d5a44"/><path d="M46 70q54-18 108 0-54 14-108 0z" fill="#6d5a44"/><path d="M108 40l24-6 5 18-24 6z" fill="#fff"/><path d="M113 45l15-4" stroke="#d33" fill="none"/>',
      prop: '<path d="M74 178h52v34H74z" fill="#2a2535"/><path d="M84 178l5-9h22l5 9z" fill="#2a2535"/><circle cx="100" cy="196" r="12" fill="#8fd3ff"/><circle class="flash" cx="120" cy="185" r="4" fill="#fff"/>'},
    shark: {w: 68, head: [34, 38], skin: '#e0a883', coat: '#33384a', shirt: '#c4314b',
      hat: '<path d="M65 84q-4-44 39-42 36 2 32 40-6-22-20-22-22 12-51 24z" fill="#17121f"/>',
      prop: '<path d="M62 160v60m18-56v56m40-56v56m18-60v60" stroke="#5a6178" stroke-width="2" fill="none"/><path d="M76 150q24 36 48 0" stroke="#ffd166" stroke-width="7" fill="none"/><circle cx="100" cy="172" r="11" fill="#ffd166"/><path d="M95 176q5 4 10 0" fill="none"/>'},
    burglar: {w: 50, head: [31, 35], skin: '#c68a64', coat: '#1d1a2b', shirt: '#2c2840',
      back: '<path d="M70 66L66 30l28 24zM130 66l4-36-28 24z" fill="#1d1a2b"/>',
      hat: '<path d="M68 72q6-26 32-26t32 26q-32-14-64 0z" fill="#1d1a2b"/><path d="M68 88q16-9 32 3 16-12 32-3-2 20-18 17-9 0-14-9-5 9-14 9-16 3-18-17z" fill="#17121f"/><g fill="#fff" stroke="none"><circle cx="85" cy="95" r="5"/><circle cx="115" cy="95" r="5"/></g>',
      prop: '<path d="M140 172q30 10 26 38t-36 16q-14-20 10-54z" fill="#8a7a5c"/><path d="M134 172l22-2" stroke-width="7" fill="none"/><text x="146" y="208" font-size="24" font-weight="900" fill="#140f1f" stroke="none" text-anchor="middle">$</text>'},
    driver: {w: 58, head: [32, 36], skin: '#b98060', coat: '#8a3b22', shirt: '#17121f',
      hair: '<path d="M64 86q-2-44 40-42 34 2 32 44l-10-20q-30 12-56 2z" fill="#3b2414"/>',
      hat: '<path d="M68 88h29v8q-14 14-27 0zM103 88h29l-2 8q-13 14-27 0z" fill="#ffb347"/><path d="M97 90h6" fill="none"/><path d="M76 140q24 14 48 0l30 44-16 8-18-36q-22 8-40-4z" fill="#e9e4d8"/>',
      prop: '<g fill="none" stroke="#17121f" stroke-width="10"><circle cx="100" cy="212" r="30"/><path d="M72 212h56m-28 0v28"/></g><circle cx="74" cy="196" r="11" fill="#5a3a22"/><circle cx="126" cy="196" r="11" fill="#5a3a22"/>'},
    enforcer: {w: 74, head: [35, 37], skin: '#e8b190', coat: '#dfe3ea', shirt: '#dfe3ea',
      hat: '<path d="M66 78q0-36 34-36t34 36q-34-14-68 0z" fill="#4b3626"/><path d="M120 74l10 34" stroke="#a2453a" fill="none"/>',
      prop: '<path d="M72 152l10 68m46-68l-10 68" stroke="#7b2f3a" stroke-width="10" fill="none"/><path d="M140 224l22-82q16-6 16 12l-26 76z" fill="#c08a52"/><circle cx="148" cy="204" r="13" fill="#e8b190"/>'},
  };

  const EYE = (x, y, r, look = 0) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r + 1}" fill="#fff"/><circle cx="${x + look}" cy="${y + 1}" r="${r * .45}" fill="${INK}" stroke="none"/>`;
  const FACES = {
    idle: `<g class="eyes">${EYE(85, 95, 7, 2)}${EYE(115, 95, 7, 2)}</g><path d="M76 83l18 2m12 0l18-4M88 124q14 5 26-3" fill="none"/>`,
    bribed: `<g class="eyes">${[85, 115].map(x => `<circle cx="${x}" cy="94" r="10" fill="#7fe0a0"/><text x="${x}" y="100" font-size="17" font-weight="900" text-anchor="middle" fill="${INK}" stroke="none">$</text>`).join('')}</g><path d="M74 80q10-7 20-1m12 0q10-6 20 1" fill="none"/><path d="M78 115q22 30 46 0z" fill="#7a1f33"/><path d="M84 116h34" stroke="#fff" stroke-width="5" fill="none"/>`,
    threatened: `<g class="eyes">${EYE(85, 95, 10)}${EYE(115, 95, 10)}</g><path d="M73 80l20-9m34 9l-20-9" fill="none"/><ellipse cx="100" cy="125" rx="11" ry="13" fill="#3a1024"/><g class="sweat" fill="#8fd3ff"><path d="M141 66q10 16 0 20t0-20z"/><path d="M60 78q8 12 0 15t0-15z"/></g>`,
    blackmailed: `<g class="eyes">${EYE(85, 96, 8, 4)}${EYE(115, 96, 8, 4)}</g><path d="M73 86l22-9m10 0l22 9" fill="none"/><path d="M84 120h32v9H84z" fill="#fff"/><path d="M92 120v9m8-9v9m8-9v9" fill="none" stroke-width="2"/><g class="sweat" fill="#8fd3ff"><path d="M141 72q8 13 0 16t0-16z"/></g>`,
    smug: `<g class="eyes"><path d="M77 96q8-7 16 0M107 96q8-7 16 0" fill="none"/></g><path d="M75 84l18-1m13-6l20 3M86 121q20 10 34-8" fill="none"/>`,
    tie: `<g class="eyes">${EYE(85, 96, 7, -4)}${EYE(115, 96, 7, -4)}</g><path d="M74 85h20m12-5l20-5M84 124h32" fill="none"/><text class="shrug" x="160" y="58" font-size="46" font-weight="900" fill="#ffd166" stroke-width="5" paint-order="stroke">?</text>`,
  };

  // A fixer bust, 200x240. mood: idle | bribed | blackmailed | threatened | tie | smug.
  function fixer(id, mood = 'idle') {
    const L = LOOKS[id], [rx, ry] = L.head, w = L.w;
    return `<svg class="fixer mood-${mood}" viewBox="0 0 200 240" role="img" aria-label="${id}, ${mood}" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
<g class="body"><path d="M${100 - w} 240q2-84 ${w * .55}-96l${w * .45} 8 ${w * .45}-8q${w * .53} 12 ${w * .55} 96z" fill="${L.coat}"/><path d="M82 146h36l-6 60-12 14-12-14z" fill="${L.shirt}"/>
<g class="head">${L.back ?? ''}<path d="M86 118h28v34q-14 10-28 0z" fill="${L.skin}"/><ellipse cx="100" cy="94" rx="${rx}" ry="${ry}" fill="${L.skin}"/><path d="M97 98q-3 12 6 12" fill="none" stroke-width="3"/>${FACES[mood]}${L.hair ?? ''}${id === 'bouncer' || id === 'burglar' || id === 'driver' ? (mood === 'idle' ? L.hat : L.hat.replace(/<path d="M6[48] 88h2[79].*?\/>/, '')) : L.hat}</g>
${L.prop}</g></svg>`;
  }

  // A crew boss: fedora, coat in the crew colour, their marker as a lapel badge.
  function avatar(crew, mood = 'idle') {
    const mouth = {happy: '<path d="M39 49q11 15 22 0z" fill="#fff"/>', sad: '<path d="M41 57q9-9 18 0" fill="none"/>',
      shock: '<ellipse cx="50" cy="54" rx="5" ry="7" fill="#3a1024"/>', idle: '<path d="M43 53q7 3 14-2" fill="none"/>'}[mood];
    const extra = mood === 'sad' ? '<path d="M37 36l10 4m16-4l-10 4" fill="none"/><path d="M64 46q6 9 0 12t0-12z" fill="#8fd3ff" stroke-width="2"/>'
      : mood === 'happy' ? '<path d="M36 36q6-5 12 0m4 0q6-5 12 0" fill="none"/>' : '';
    return `<svg class="avatar mood-${mood}" viewBox="0 0 100 100" role="img" aria-label="${crew.name}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
<path d="M8 100q2-40 28-46h28q26 6 28 46z" fill="${crew.color}"/><path d="M40 54l10 20 10-20z" fill="#f3e9dc"/><ellipse cx="50" cy="42" rx="20" ry="21" fill="#e7b08a"/>
<g class="eyes" fill="${INK}" stroke="none"><circle cx="42" cy="42" r="3"/><circle cx="58" cy="42" r="3"/></g>${extra}${mouth}
<path d="M30 30q2-24 20-24t20 24z" fill="#2a2236"/><path d="M14 31q36-12 72 0-36 12-72 0z" fill="#2a2236"/><path d="M31 25q19 7 38 0" stroke="${crew.color}" stroke-width="5" fill="none"/>
<g transform="translate(74 78)">${pin(crew, 1.1)}</g></svg>`;
  }

  // ---------- shared design tokens: the TV and the phone use these and nothing else ----------
  const TOKENS = `--ink:#140f1f;--night:#0d0a18;--panel:#1c1630;--panel-2:#2b2347;--edge:#4a3d6b;--paper:#f3ecdd;--dim:#c3b8e4;
    --neon:#ffd166;--hot:#ff5d73;--cool:#5fe0c8;
    --muscle:#ff7b6b;--dirt:#c9a2ff;--cash:#7fe0a0;
    --r-1:.5rem;--r-2:.9rem;--r-3:1.4rem;--s-1:.35rem;--s-2:.7rem;--s-3:1.2rem;--s-4:2rem;
    --head:Impact,'Arial Narrow','Roboto Condensed',sans-serif-condensed,sans-serif;
    --body:'Avenir Next',Futura,'Trebuchet MS',system-ui,sans-serif;`;

  // A round resource token.
  const token = res => `<span class="token token-${res}">${icon(res)}</span>`;

  // A crew's playing piece for the map: a fat pawn in their colour carrying their shape.
  const piece = crew => `<svg class="piece" viewBox="0 0 44 58" role="img" aria-label="${crew.name} piece" stroke="${INK}" stroke-width="3" stroke-linejoin="round">
<ellipse cx="22" cy="52" rx="19" ry="5" fill="#0008" stroke="none"/><path d="M6 50q0-6 8-8 5-8 3-14h10q-2 6 3 14 8 2 8 8-16 6-32 0z" fill="${crew.color}"/>
<circle cx="22" cy="18" r="16" fill="${crew.color}"/><g transform="translate(22 18) scale(.95)" fill="#fff">${SHAPES[crew.shape]}</g></svg>`;

  // ---------- where each fixer does business ----------
  const bricks = (y, n, c) => Array.from({length: n}, (_, i) => `<path d="M${(i % 12) * 104 + (Math.floor(i / 12) % 2) * 52} ${y + Math.floor(i / 12) * 44}h80v24h-80z" fill="${c}"/>`).join('');
  const lamp = x => `<path d="M${x} 600V180q0-40 40-40" fill="none" stroke="#0a0712" stroke-width="12"/><path d="M${x + 20} 140h44l-8 24h-28z" fill="#ffd166"/><path d="M${x + 28} 164L${x - 50} 600h190L${x + 58} 164z" fill="#ffd166" opacity=".08"/>`;
  const SCENES = {
    bouncer: ['#2a1140', `${bricks(40, 60, '#3a1a52')}<path d="M440 600V200h320v400z" fill="#120a1e"/><path d="M470 170h260" stroke="#ff5d73" stroke-width="16"/><g stroke="#ffd166" stroke-width="12" fill="none"><path d="M190 600V430m150 170V430m530 170V430m150 170V430"/></g><path d="M190 450q75 70 150 0m530 0q75 70 150 0" stroke="#c4314b" stroke-width="22" fill="none"/>`],
    dockmaster: ['#102a44', `<circle cx="960" cy="120" r="60" fill="#f3ecdd"/><path d="M0 420h1200v180H0z" fill="#0b1e33"/><path d="M0 450q100-25 200 0t200 0 200 0 200 0 200 0 200 0" stroke="#2f6a8f" stroke-width="8" fill="none"/><path d="M120 420V120h30v300M150 140h260l-30 40H150M360 180v90" stroke="#c4583a" stroke-width="14" fill="none"/><path d="M325 270h80v56h-80z" fill="#d8a72c"/><path d="M820 420l30-70h300l-40 70z" fill="#6a2f3f"/>`],
    cop: ['#16233f', `${Array.from({length: 13}, (_, i) => `<path d="M${i * 100 - 20} 0v600" stroke="#1f3158" stroke-width="4"/>`).join('')}<path d="M80 90h300v190H80z" fill="#0d1730" stroke="#3a5490" stroke-width="10"/><path d="M80 130h300M80 180h300M80 230h300" stroke="#3a5490" stroke-width="5"/><circle cx="1010" cy="140" r="70" fill="#5ab8ff" opacity=".25"/><circle cx="1010" cy="140" r="30" fill="#5ab8ff"/><path d="M820 400h300v40H820z" fill="#5a3a22"/><path d="M840 360h60v40h-60z" fill="#f3ecdd"/>`],
    council: ['#3a2348', `<path d="M60 600V90h90v510M1050 600V90h90v510M260 600V90h60v510M880 600V90h60v510" fill="#5a4372"/><path d="M30 60h1140v40H30z" fill="#7a5f96"/><path d="M520 70h160v230l-80-50-80 50z" fill="#c4314b"/><circle cx="600" cy="150" r="40" fill="#ffd166"/><path d="M0 480h1200v120H0z" fill="#2a1830"/>`],
    fence: ['#232b1c', `${[140, 260, 380].map(y => `<path d="M40 ${y}h330M830 ${y}h330" stroke="#5a4a2c" stroke-width="14"/>`).join('')}<g fill="#ffd166"><circle cx="100" cy="110" r="26"/><circle cx="930" cy="230" r="30"/><circle cx="1070" cy="350" r="24"/></g><path d="M200 70h60v70h-60zM300 200l30-40 30 40-30 45zM860 80h90v60h-90z" fill="#5fe0e8"/><path d="M70 300h90v70H70z" fill="#a2453a"/><path d="M0 470h1200v130H0z" fill="#3a2a18"/>`],
    conductor: ['#2a1a2e', `<path d="M0 100h1200v40H0z" fill="#4a2c3c"/><path d="M60 180h460v220H60zM680 180h460v220H680z" fill="#5b2333"/>${[100, 210, 320, 720, 830, 940].map(x => `<path d="M${x} 210h80v90h-80z" fill="#ffe9a8"/>`).join('')}<circle cx="600" cy="90" r="56" fill="#f3ecdd" stroke="#ffd166" stroke-width="10"/><path d="M600 58v32h24" stroke="#140f1f" stroke-width="7" fill="none"/><path d="M0 470h1200M0 520h1200" stroke="#8b7f92" stroke-width="10"/>${Array.from({length: 14}, (_, i) => `<path d="M${i * 90} 450v90" stroke="#5a4a58" stroke-width="16"/>`).join('')}`],
    reporter: ['#2c2a26', `${Array.from({length: 14}, (_, i) => `<path d="M${(i % 7) * 175 + 20} ${Math.floor(i / 7) * 190 + 40}h140v150h-140z" fill="#d9d2c0" opacity="${.12 + (i % 3) * .05}"/><path d="M${(i % 7) * 175 + 36} ${Math.floor(i / 7) * 190 + 70}h108m-108 26h90m-90 24h100" stroke="#140f1f" stroke-width="9" opacity=".5"/>`).join('')}<path d="M0 470h1200v130H0z" fill="#4a3b2a"/>`],
    shark: ['#1a2a22', `${bricks(30, 36, '#223a2e')}<path d="M90 120h260v70H90z" fill="#0d1712" stroke="#7fe0a0" stroke-width="8"/><text x="220" y="172" font-family="Impact,sans-serif" font-size="46" fill="#7fe0a0" text-anchor="middle">LOANS</text><circle cx="1000" cy="300" r="120" fill="#33384a"/><circle cx="1000" cy="300" r="70" fill="none" stroke="#8a92a8" stroke-width="16"/><path d="M1000 250v100m-50-50h100" stroke="#8a92a8" stroke-width="14"/><path d="M0 470h1200v130H0z" fill="#16201b"/>`],
    burglar: ['#101033', `<circle cx="220" cy="130" r="80" fill="#f3ecdd"/><circle cx="255" cy="110" r="70" fill="#101033"/>${[0, 210, 420, 690, 900].map((x, i) => `<path d="M${x} ${330 + (i % 3) * 50}h200v300H${x}z" fill="#1c1c4a"/><path d="M${x + 40} ${370 + (i % 3) * 50}h30v40h-30zM${x + 120} ${370 + (i % 3) * 50}h30v40h-30z" fill="#ffd166" opacity="${i % 2 ? .7 : .2}"/>`).join('')}<path d="M780 600L560 0h130z" fill="#fff7c2" opacity=".07"/>`],
    driver: ['#33201a', `${bricks(20, 48, '#462c22')}<path d="M300 600V150h600v450z" fill="#17121f"/>${[190, 250, 310].map(y => `<path d="M300 ${y}h600" stroke="#2c2636" stroke-width="10"/>`).join('')}<g fill="#0a0712" stroke="#6b6152" stroke-width="14"><circle cx="150" cy="450" r="70"/><circle cx="150" cy="330" r="60"/><circle cx="1060" cy="470" r="80"/></g><path d="M0 500h1200v100H0z" fill="#221511"/>`],
    enforcer: ['#3a1620', `${bricks(20, 72, '#4c1e2a')}${lamp(130)}<path d="M860 600l60-360h18l-40 360z" fill="#c08a52"/><path d="M950 600l-20-330h20l40 330z" fill="#8a929f"/><path d="M0 520h1200v80H0z" fill="#241017"/>`],
  };
  const scene = id => `<svg class="scene-art" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="1200" height="600" fill="${SCENES[id][0]}"/>${SCENES[id][1]}</svg>`;

  // ---------- every fixer's own four reactions: a line and a sight gag, drawn over the bust (200x240) ----------
  const g = body => `<g stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${body}</g>`;
  const note = (x, y, t, size = 30, fill = '#ffd166') => `<text x="${x}" y="${y}" font-family="Impact,sans-serif" font-size="${size}" fill="${fill}" stroke="${INK}" stroke-width="5" paint-order="stroke" text-anchor="middle">${t}</text>`;
  const GAGS = {
    bouncer: {
      bribed: ['Right this way, boss.', '<path class="swing" d="M10 190q40 50 86 20" fill="none" stroke="#c4314b" stroke-width="12"/><path d="M6 180h12v60H6z" fill="#ffd166"/>'],
      blackmailed: ['Who showed you Mr. Snuggles?', '<g class="pop"><path d="M140 150h56v66h-56z" fill="#fff"/><circle cx="168" cy="176" r="12" fill="#c08a52"/><circle cx="158" cy="165" r="5" fill="#c08a52"/><circle cx="178" cy="165" r="5" fill="#c08a52"/><path d="M158 190h20v18h-20z" fill="#c08a52"/></g>'],
      threatened: ['I only work weekends!', '<g class="rise"><path d="M8 200h184" stroke="#c4314b" stroke-width="14" fill="none"/><path d="M14 196v44m172-44v44" stroke="#ffd166" stroke-width="10" fill="none"/></g>'],
      tie: ['Neither of you is on the list.', '<g class="pop"><path d="M128 138h64v84h-64z" fill="#f3ecdd"/><path d="M138 158h44m-44 16h44m-44 16h30" fill="none"/><path d="M134 150l52 58m0-58l-52 58" stroke="#ff2f4f" stroke-width="7" fill="none"/></g>']},
    dockmaster: {
      bribed: ['What crate? I see no crate.', '<g class="rise"><path d="M130 176h62v56h-62z" fill="#c08a52"/><path d="M130 176l62 56m0-56l-62 56" fill="none"/></g>' + '<path class="pop" d="M140 176q20-40 44 0z" fill="#7fe0a0"/>'],
      blackmailed: ['Not the second set of books...', '<g class="swing"><path d="M136 160h54v66h-54z" fill="#8a3b22"/><path d="M146 172h34" stroke="#ffd166" fill="none"/></g>'],
      threatened: ['Man overboard! It is me!', '<g class="bob"><circle cx="100" cy="206" r="54" fill="none" stroke="#fff" stroke-width="24"/><path d="M100 140v26m0 80v26M34 206h26m80 0h26" stroke="#ff5d73" stroke-width="22" fill="none"/></g>'],
      tie: ['Ship has sailed, sailors.', '<g class="drift"><path d="M8 60h60l-12 20H20z" fill="#6a2f3f"/><path d="M36 60V22l24 28z" fill="#fff"/></g>']},
    cop: {
      bribed: ['Did not see a thing, officer. Me.', '<g class="pop"><circle cx="40" cy="190" r="26" fill="#e8a35c"/><circle cx="40" cy="190" r="9" fill="#27406b"/><circle cx="160" cy="184" r="26" fill="#ff7fb0"/><circle cx="160" cy="184" r="9" fill="#27406b"/></g>'],
      blackmailed: ['Delete that. Please.', '<g class="pop"><path d="M134 148h52v80h-52z" fill="#17121f"/><path d="M141 158h38v56h-38z" fill="#8fd3ff"/><circle cx="160" cy="186" r="10" fill="#ff7fb0"/></g>'],
      threatened: ['Backup! I am the backup!', '<g class="blink-fast"><circle cx="46" cy="40" r="20" fill="#ff2f4f"/><circle cx="154" cy="40" r="20" fill="#5ab8ff"/></g>'],
      tie: ['Move along. Nothing here for either of you.', '<g class="pop"><path d="M42 150l60-18v68l-60-18z" fill="#ffd166"/><path d="M26 160h18v18H26z" fill="#8a929f"/></g>' + note(150, 200, 'BEAT IT', 26, '#fff')]},
    council: {
      bribed: ['A generous campaign donation!', '<g class="pop"><path d="M60 196h80v40H60z" fill="#ffd166"/></g>' + note(100, 225, 'VOTE ME', 24, '#fff')],
      blackmailed: ['The voters must never know.', '<g class="swing"><path d="M118 152h76v58h-76z" fill="#f3ecdd"/><path d="M128 166h56m-56 14h30" fill="none"/></g>' + note(156, 204, 'SCANDAL', 18, '#ff5d73')],
      threatened: ['I resign! Temporarily!', '<g class="rise"><path d="M46 180h108v60H46z" fill="#7a5a3a"/><path d="M58 192h84v18H58z" fill="#5a3a22"/></g>'],
      tie: ['We will form a committee.', note(38, 58, 'z', 30, '#fff') + '<g class="drift">' + note(62, 34, 'Z', 40, '#fff') + '</g><path class="pop" d="M132 190h60v12h-60zM150 160h24v30h-24z" fill="#c08a52"/>']},
    fence: {
      bribed: ['Lovely doing business.', '<g class="blink-fast" fill="#5fe0e8"><path d="M30 160l16-20 16 20-16 24z"/><path d="M150 130l12-16 12 16-12 18z"/><path d="M160 200l14-18 14 18-14 22z"/></g>'],
      blackmailed: ['Those receipts were burned!', '<g class="swing"><path d="M138 136h40v92l-10-8-10 8-10-8-10 8z" fill="#fff"/><path d="M146 152h24m-24 14h24m-24 14h16" fill="none"/></g>'],
      threatened: ['Take anything! Take two!', '<g class="pop" fill="#ffd166"><circle cx="30" cy="150" r="14"/><circle cx="46" cy="196" r="17"/><circle cx="168" cy="160" r="15"/><circle cx="156" cy="210" r="19"/><path d="M160 118h18v18h-18z" fill="#c4314b"/></g>'],
      tie: ['No sale. Both lowball.', '<g class="swing"><path d="M120 150h74v46h-74z" fill="#f3ecdd"/></g>' + note(157, 182, 'CLOSED', 22, '#ff5d73')]},
    conductor: {
      bribed: ['First class, all the way.', '<g class="pop"><path d="M126 166h68v36h-68z" fill="#ffd166"/></g>' + note(160, 192, 'VIP', 24, '#fff')],
      blackmailed: ['You know about the 5:15?', '<g class="swing"><circle cx="160" cy="172" r="32" fill="#f3ecdd"/><path d="M160 152v20l16 10" fill="none"/></g>' + note(160, 228, '5:15!', 24, '#ff5d73')],
      threatened: ['All aboard! Me first!', '<g class="drive"><path d="M-30 196h110v34H-30z" fill="#2f6f68"/><path d="M50 172h34v24H50z" fill="#3c8a80"/><circle cx="-8" cy="232" r="10" fill="#17121f"/><circle cx="56" cy="232" r="10" fill="#17121f"/></g>'],
      tie: ['Service suspended.', '<g class="pop"><path d="M134 140h18v96h-18z" fill="#8a929f"/><circle cx="143" cy="138" r="26" fill="#ff2f4f"/></g>' + note(143, 147, 'STOP', 18, '#fff')]},
    reporter: {
      bribed: ['What story? What city?', '<g class="swing"><path d="M128 150h66v74h-66z" fill="#f3ecdd"/><path d="M138 176h46" stroke="#140f1f" stroke-width="9" fill="none"/><path d="M138 196h46m-46 14h34" fill="none"/><path d="M132 166l58 50" stroke="#ff2f4f" stroke-width="8" fill="none"/></g>'],
      blackmailed: ['Fine. It never ran.', '<g class="pop" fill="#f3ecdd"><circle cx="40" cy="206" r="20"/><circle cx="164" cy="214" r="17"/><circle cx="142" cy="188" r="13"/></g><path d="M30 198l20 16m106-6l18 14" fill="none"/>'],
      threatened: ['Freedom of the press!', '<g class="blink-fast" fill="#fff"><path d="M52 170l10 22 22-12-12 22 22 10-24 4 4 24-18-18-18 18 4-24-24-4 22-10-12-22 22 12z"/></g>'],
      tie: ['Headline: two clowns, no deal.', '<g class="pop"><path d="M8 178h184v52H8z" fill="#f3ecdd"/></g>' + note(100, 215, 'NOBODY WINS', 28, '#fff')]},
    shark: {
      bribed: ['My favorite interest: yours.', '<g class="rise" fill="#7fe0a0"><path d="M24 170h40v16H24zM30 190h40v16H30zM22 210h40v16H22zM140 184h40v16h-40zM134 204h40v16h-40z"/></g>' + note(100, 44, '+30%', 30, '#7fe0a0')],
      blackmailed: ['My mother thinks I sell shoes.', '<g class="pop"><path d="M132 176q6-22 24-14l14 22 22 10q4 14-10 14h-50z" fill="#a2453a"/></g>'],
      threatened: ['Payment plan! Yours, not mine!', '<g class="drive"><path d="M-20 214q30-70 62-40-14 14-8 40z" fill="#8a929f"/></g><path d="M-10 214q20-10 40 0t40 0 40 0 40 0 40 0" fill="none" stroke="#5fe0e8" stroke-width="7"/>'],
      tie: ['Come back when you are desperate.', '<g class="drift">' + note(40, 60, '$', 44, '#7fe0a0') + note(166, 44, '$', 36, '#7fe0a0') + '</g>']},
    burglar: {
      bribed: ['I can be bought. Often.', '<g class="pop"><path d="M26 174q30 12 26 40t-34 14q-12-20 8-54z" fill="#8a7a5c"/></g>' + note(34, 214, '$$', 22, '#7fe0a0')],
      blackmailed: ['You found my day job?!', '<g class="swing"><path d="M120 156h74v52h-74z" fill="#fff"/><circle cx="138" cy="176" r="10" fill="#c68a64"/><path d="M154 172h30m-30 14h24" fill="none"/></g>' + note(157, 204, 'ACCOUNTANT', 14, '#5ab8ff')],
      threatened: ['Smoke bomb! Smoke bomb!', '<g class="puff" fill="#b9b0c9"><circle cx="46" cy="190" r="34"/><circle cx="90" cy="212" r="40"/><circle cx="142" cy="192" r="36"/><circle cx="166" cy="220" r="28"/></g>'],
      tie: ['I took both your wallets.', '<g class="rise" fill="#8a5a3a"><path d="M20 180h46v34H20z"/><path d="M136 188h46v34h-46z"/></g><path d="M20 192h46m70 8h46" fill="none"/>']},
    driver: {
      bribed: ['Meter is off. Hop in.', '<g class="drive"><path d="M-30 200h70l24 18v18h-94z" fill="#ffd166"/><circle cx="-10" cy="238" r="11" fill="#17121f"/><circle cx="44" cy="238" r="11" fill="#17121f"/></g>' + note(160, 52, 'BEEP!', 28)],
      blackmailed: ['Not the parking tickets!', '<g class="drift" fill="#ffd166"><path d="M16 140h34v46H16z"/><path d="M150 128h34v46h-34z"/><path d="M160 190h34v46h-34z"/></g>' + note(33, 170, '!', 24, '#ff2f4f')],
      threatened: ['Floor it! Floor ME!', '<g class="drive" stroke="#f3ecdd" stroke-width="7" fill="none"><path d="M0 150h50M-10 184h44M6 218h54"/></g>'],
      tie: ['Car is not moving for that.', '<g class="pop"><path d="M136 150h46l10 20v60h-66v-60z" fill="#c4314b"/></g>' + note(159, 212, 'E', 40, '#fff')]},
    enforcer: {
      bribed: ['For you? No breakage.', '<g class="pop"><path d="M58 190q42-30 84 0l-14 40q-28 14-56 0z" fill="#fff"/></g><path class="pop" d="M100 178q-26-26 0-34 12 2 0 18 12-20 26-10 4 22-26 26z" fill="#ff5d73"/>'],
      blackmailed: ['Do not tell them about the knitting.', '<g class="swing"><circle cx="162" cy="196" r="26" fill="#ff7fb0"/><path d="M146 180l34 32m-36-8l30-28" fill="none"/><path d="M136 160l48 70m4-64l-56 60" stroke="#c08a52" stroke-width="5" fill="none"/></g>'],
      threatened: ['I bruise like a peach!', '<g class="bob"><path d="M100 172q44-20 46 26t-46 46q-48 0-46-46t46-26z" fill="#ffab73"/><path d="M100 172q2-18 20-22" fill="none"/></g>'],
      tie: ['Both of you, out of my alley.', '<g class="swing"><path d="M150 236l18-100q18-8 18 12l-20 90z" fill="#c08a52"/></g>' + note(40, 60, 'SCRAM', 30, '#fff')]},
  };
  function gag(id, mood) {
    const [line, body] = GAGS[id][mood];
    return {line, svg: `<svg class="gag" viewBox="0 0 200 240" aria-hidden="true">${g(body)}</svg>`};
  }

  // Crew chatter.
  const TAUNTS = ['Pleasure doing business.', 'Too slow!', 'That one was mine.', 'Call my lawyer. Oh wait, I own him.', 'Better luck never.', 'Money talks.'];
  const GROANS = ['Robbed!', 'I had that...', 'Rigged.', 'My whole stash!', 'Unbelievable.', 'You will pay for this.'];

  // ---------- the tutorial, shared with the phones so both show the same pictures ----------
  const stack = (res, n) => `<span class="stack">${Array.from({length: n}, () => token(res)).join('')}</span>`;
  const card = (id, mood) => `<span class="mini">${fixer(id, mood)}</span>`;
  const slides = [
    ['You run a crew', 'Bribe, blackmail and strong-arm city fixers. Most Rep at the end wins.', () => CREWS.slice(0, 4).map(c => avatar(c, 'happy')).join('')],
    ['Muscle beats Dirt beats Cash', 'One Muscle beats any amount of Dirt. One Dirt beats any amount of Cash.', () => `${stack('muscle', 1)}<em>beats</em>${stack('dirt', 3)}<em>beats</em>${stack('cash', 5)}`],
    ['Place everything in secret', 'Put ALL your resources on up to 5 fixers. Struck-out icons show what a fixer refuses.', () => `${card('bouncer', 'idle')}${stack('cash', 2)}<em>→</em>${card('council', 'bribed')}`],
    ['Highest bid wins', 'Fixers are revealed one by one. An exact tie wins nothing, and every bid resource is gone.', () => `${card('fence', 'bribed')}${card('enforcer', 'threatened')}${card('dockmaster', 'tie')}`],
    ['Take the districts', 'Fixers plant your piece. Most pieces in a district earns its bonus. When all are full, the game ends.', () => CREWS.map(piece).join('')],
    ['Never broke', 'Winnings are yours next round, and Cash tops you up to 5. Leftovers at the end: Muscle 4, Dirt 2, Cash 1.', () => `${token('muscle')}<em>4</em>${token('dirt')}<em>2</em>${token('cash')}<em>1</em>`],
  ].map(([title, text, art]) => ({title, text, art}));

  // ---------- the city ----------
  const WINDOWS = (x, y, cols, rows) => {
    let out = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out += `<rect class="win w${(r * 3 + c * 5) % 7}" x="${x + c * 13}" y="${y + r * 15}" width="7" height="9"/>`;
    return out;
  };
  // Landmarks are drawn on a 120x80 plot.
  const LANDMARKS = {
    precinct: `<path d="M14 30h92v50H14z" fill="#3b4a72"/><path d="M8 30L60 6l52 24z" fill="#2a3557"/>${WINDOWS(22, 38, 2, 2)}${WINDOWS(78, 38, 2, 2)}<path d="M50 52h20v28H50z" fill="#17121f"/><circle class="beacon" cx="60" cy="42" r="7" fill="#5ab8ff"/>`,
    hall: `<path d="M12 38h96v42H12z" fill="#b9b0c9"/><path d="M40 38q0-30 20-30t20 30z" fill="#d6cfe4"/><path d="M60 8V-4h14l-5 5 5 5H60" fill="#ff5d73"/><path d="M8 38h104v9H8z" fill="#8f86a6"/><path d="M24 50v26m18-26v26m18-26v26m18-26v26m18-26v26" stroke="#f3effa" stroke-width="7" fill="none"/>`,
    docks: `<path d="M22 80V14h8v66M22 14h70l-6 8H30" fill="#c4583a"/><path d="M82 22v26" fill="none"/><path class="hook" d="M72 48h22v15H72z" fill="#d8a72c"/><path d="M44 62h66l-10 18H52z" fill="#6a2f3f"/><path d="M62 50h30v12H62z" fill="#e9e4d8"/>`,
    casino: `<path d="M10 24h100v56H10z" fill="#5a2a72"/><path d="M4 24q56-36 112 0z" fill="#8a2f86"/><g class="bulbs" fill="#ffe27a" stroke="none">${Array.from({length: 11}, (_, i) => `<circle class="b${i % 2}" cx="${16 + i * 8.8}" cy="31" r="3"/>`).join('')}</g><path d="M26 42h28v28H26z" fill="#fff" transform="rotate(-9 40 56)"/><g fill="#140f1f" stroke="none"><circle cx="34" cy="50" r="3"/><circle cx="41" cy="56" r="3"/><circle cx="48" cy="62" r="3"/></g><path d="M68 48h28v32H68z" fill="#17121f"/>`,
    rail: `<path d="M0 74h120M8 68v12m16-12v12m16-12v12m16-12v12m16-12v12m16-12v12m16-12v12" fill="none" stroke="#8b7f92"/><g class="train"><path d="M22 40h52v28H22z" fill="#2f6f68"/><path d="M74 28h28v40H74z" fill="#3c8a80"/><path d="M36 26h12v14H36z" fill="#17121f"/><path d="M80 34h15v13H80z" fill="#ffe27a"/><g fill="#17121f"><circle cx="34" cy="70" r="8"/><circle cx="58" cy="70" r="8"/><circle cx="90" cy="70" r="8"/></g></g>`,
    market: `<path d="M4 10q56 28 112 0" fill="none" stroke="#6f6380"/><g class="bulbs" fill="#ffd166" stroke="none">${[18, 38, 60, 82, 102].map((x, i) => `<circle class="b${i % 2}" cx="${x}" cy="${[19, 24, 26, 24, 19][i]}" r="4"/>`).join('')}</g><path d="M10 46h44v34H10zM66 46h44v34H66z" fill="#3a2a4d"/><path d="M6 48l10-18h32l10 18z" fill="#ff6f91"/><path d="M62 48l10-18h32l10 18z" fill="#3ddcb0"/><g fill="#ffb347"><circle cx="22" cy="62" r="6"/><circle cx="34" cy="62" r="6"/><circle cx="88" cy="62" r="6"/></g>`,
  };
  // Where each district sits on the 1000x600 map: its ground polygon, and the box its labels and pieces live in.
  const PLOTS = {
    precinct: {poly: '24,30 352,22 336,282 20,300', box: [20, 24, 326, 268], tint: '#243056'},
    hall: {poly: '372,22 654,28 668,290 356,282', box: [356, 24, 312, 262], tint: '#332c52'},
    docks: {poly: '674,28 980,24 984,318 688,290', box: [678, 24, 306, 272], tint: '#16394a'},
    casino: {poly: '20,322 336,304 352,578 26,582', box: [20, 310, 326, 270], tint: '#3a1f4a'},
    rail: {poly: '356,304 668,312 650,578 372,576', box: [358, 310, 306, 268], tint: '#1d3a38'},
    market: {poly: '688,312 984,340 976,576 670,578', box: [676, 322, 306, 256], tint: '#44233a'},
  };
  const pct = (x, y, w, h) => `left:${x / 10}%;top:${y / 6}%${w ? `;width:${w / 10}%;height:${h / 6}%` : ''}`;
  const car = color => `<svg viewBox="-26 -18 52 34"><path d="M-22-9h34l10 8v9h-48z" fill="${color}" stroke="${INK}" stroke-width="3"/><path d="M-14-16h20l8 8h-34z" fill="#8fd3ff" stroke="${INK}" stroke-width="3"/><circle cx="-12" cy="9" r="6" fill="${INK}"/><circle cx="12" cy="9" r="6" fill="${INK}"/></svg>`;

  // The still parts are one SVG; everything that moves is its own element moved by transform, so it stays smooth.
  function city(districts) {
    const ground = `<svg class="ground-art" viewBox="0 0 1000 600" stroke="${INK}" stroke-width="3" stroke-linejoin="round" aria-hidden="true">
<rect width="1000" height="600" fill="#0d0a18" stroke="none"/>
<g fill="none" stroke="#2c2540" stroke-width="18"><path d="M0 302L346 293 662 301 1000 330"/><path d="M362 0L346 293 362 600M664 0L678 301 660 600"/></g>
<path d="M0 302L346 293 662 301 1000 330" fill="none" stroke="#ffd166" stroke-width="2" stroke-dasharray="14 18" opacity=".45"/>
${districts.map(d => { const p = PLOTS[d.id]; return `<polygon points="${p.poly}" fill="${p.tint}"/><g transform="translate(${p.box[0] + p.box[2] / 2 - 60} ${p.box[1] + 42})">${LANDMARKS[d.id]}</g>`; }).join('')}</svg>`;
    const lights = [[60, 120], [300, 70], [410, 150], [620, 90], [720, 190], [950, 110], [60, 420], [300, 380], [410, 470], [630, 390], [720, 500], [950, 430]];
    const ambient = lights.map(([x, y], i) => `<i class="lit" style="${pct(x, y)};animation-delay:-${i * .7}s"></i>`).join('')
      + `<div class="mover car-e">${car('#c4314b')}</div><div class="mover car-w">${car('#ffd166')}</div><div class="mover car-e late">${car('#3c8a80')}</div>`
      + `<div class="mover blimp"><svg viewBox="0 0 120 50"><ellipse cx="60" cy="20" rx="56" ry="19" fill="#7a5f96" stroke="${INK}" stroke-width="3"/><path d="M48 38h28v9H48z" fill="${INK}"/><text x="60" y="26" font-family="Impact,sans-serif" font-size="16" text-anchor="middle" fill="#ffd166">VOTE NO</text></svg></div>`
      + '<i class="beam b1"></i><i class="beam b2"></i>';
    return `<div class="citybox">${ground}${ambient}${districts.map(d => { const p = PLOTS[d.id]; return `<section class="district" id="d-${d.id}" data-id="${d.id}" style="${pct(...p.box)}">
<h3>${d.name}</h3><p class="d-bonus"></p><p class="d-lead"></p><div class="pins"></div><b class="stamp">LOCKED UP</b></section>`; }).join('')}</div>`;
  }

  // Redraws pieces, leaders and the full stamp. `fresh` = [district, index] pieces that should drop in.
  function paintCity(root, board, crewOf, leaders, nameOf, fresh = []) {
    for (const [id, d] of Object.entries(board)) {
      const node = root.querySelector('#d-' + id), lead = leaders[id];
      const pins = node.querySelector('.pins');
      const html = Array.from({length: d.spaces}, (_, i) => d.owners[i] === undefined ? '<span class="slot"></span>'
        : `<span class="slot taken${fresh.some(f => f[0] === id && f[1] === i) ? ' drop' : ''}">${piece(crewOf(d.owners[i]))}</span>`).join('');
      if (pins.dataset.html !== html) { pins.dataset.html = html; pins.innerHTML = html; }
      pins.style.setProperty('--n', d.spaces);
      node.querySelector('.d-bonus').textContent = `+${d.bonus}`;
      const label = node.querySelector('.d-lead');
      label.innerHTML = lead.id ? `${marker(crewOf(lead.id))}<b></b>` : '<b></b>';
      label.querySelector('b').textContent = lead.id ? `${nameOf(lead.id)} leads` : lead.tied ? 'TIED' : 'Up for grabs';
      node.style.setProperty('--lead', lead.id ? crewOf(lead.id).color : 'transparent');
      node.classList.toggle('full', d.owners.length >= d.spaces);
    }
  }

  const api = {CREWS, TOKENS, marker, icon, token, piece, fixer, avatar, scene, gag, slides, TAUNTS, GROANS, landmark: id => `<svg viewBox="-4 -8 128 92" stroke="${INK}" stroke-width="3" stroke-linejoin="round" aria-hidden="true">${LANDMARKS[id]}</svg>`, city, paintCity};
  if (typeof module !== 'undefined') module.exports = api; else window.insideArt = api;
})();
