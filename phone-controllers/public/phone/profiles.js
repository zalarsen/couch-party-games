(() => {
  const games = {
    paradox: ['Paradox', '<circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" stroke-width="5"/><path d="M24 13v12l9 5" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'],
    keepout: ['Keep Out!', '<path fill="currentColor" d="M8 44V12h6v6h6v-6h8v6h6v-6h6v32H29V32a5 5 0 0 0-10 0v12z"/>'],
    masquerade: ['Masquerade', '<path fill="currentColor" d="M3 17q10-7 21 1 11-8 21-1-1 17-13 16-5-1-8-8-3 7-8 8Q4 34 3 17z"/><path d="M11 22q4-3 8 1m10-1q4-4 8-1" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'],
    blitz: ['Blitz 7', '<path fill="currentColor" d="M8 28v-7a15 15 0 0 1 30 0v6H25v11h-9z"/><path d="M25 27h17v7H25m10-7v7" fill="none" stroke="#fff" stroke-width="2.5"/>'],
    hoops: ['Blitz Hoops', '<path fill="#716685" d="M15 7l-8 6-3 13 10 3v12h20V29l10-3-3-13-8-6c-2 8-16 8-18 0z"/><path d="M14 34h20" stroke="currentColor" stroke-width="5"/><path d="M20 25h8m-4-4v8" stroke="#fff" stroke-width="3"/>'],
    track: ['Blitz Track', '<path fill="currentColor" d="M5 28h20l4-17h7l3 14c1 5 6 6 6 11H5z"/><path d="M5 36h40M26 23h10m-13 5h15" stroke="#fff" stroke-width="2.5"/>'],
    bedrock: ['Bedrock Rivals', '<path fill="currentColor" d="M7 29a17 17 0 0 1 34 0l4 3v6H3v-6z"/><path d="M24 13v16" stroke="#fff" stroke-width="3"/><circle cx="24" cy="26" r="5" fill="#fff"/>'],
    cafe: ['Oscar’s Cat Cafe', '<path d="M7 20 6 7l13 8a19 19 0 0 1 10 0l13-8-1 13q9 20-17 21Q-2 40 7 20z" fill="currentColor"/><path d="M13 27q3-4 6 0m10 0q3-4 6 0m-14 5 3 3 3-3" fill="none" stroke="#622d47" stroke-width="2.5" stroke-linecap="round"/>'],
    control: ['Control Room', '<rect x="6" y="10" width="36" height="28" rx="5" fill="currentColor"/><path d="M12 17h24M15 24l6 4 8-9M14 34h21" fill="none" stroke="#1e3142" stroke-width="3"/>'],
    air: ['Live on Air', '<rect x="7" y="11" width="34" height="25" rx="4" fill="currentColor"/><circle cx="18" cy="23" r="6" fill="#1e3142"/><path d="M29 18h7m-7 5h7m-7 5h7M17 36v7m-7 0h18" stroke="#1e3142" stroke-width="3"/>'],
    bankrupt: ['Bankrupt Buddies', '<circle cx="24" cy="24" r="19" fill="currentColor"/><path d="M24 12v24m6-17c-1-4-11-4-11 1 0 6 12 3 12 9 0 5-11 5-13 0" fill="none" stroke="#1e3a2a" stroke-width="3.5" stroke-linecap="round"/>'],
    inside: ['Inside Job', '<path fill="currentColor" d="M14 20q2-13 10-13t10 13zM5 21q19-7 38 0-19 7-38 0z"/><path d="M13 29h22l-3 8h-6l-2-4-2 4h-6z" fill="#fff"/>'],
    synergize: ['Synergize', '<path d="M13 8l22 8-22 8 22 8-22 8" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'],
    feud: ['Feud Night', '<path d="M8 14h32v20H8z" fill="currentColor"/><path d="M14 21h8m-8 6h12m8-6h0m0 6h0" stroke="#3a2406" stroke-width="3.5" stroke-linecap="round"/>'],
    krillion: ['Krillion', '<circle cx="24" cy="24" r="17" fill="currentColor"/><path d="M24 12l3.5 8.5 9 .8-6.8 6 2.1 9-7.8-4.8-7.8 4.8 2.1-9-6.8-6 9-.8z" fill="#2a1458"/>'],
    ringout: ['Ringout', '<circle cx="24" cy="24" r="17" fill="#c0c8e6" stroke="currentColor" stroke-width="4"/><path d="M17 21h3m8 0h3m-12 8q5 4 10 0" stroke="#18232b" stroke-linecap="round" stroke-width="3" fill="none"/>'],
  };
  const icons = {
    ...Object.fromEntries(Object.entries(games).map(([id, [title, art]]) =>
      [id, [({paradox:'Time loop', masquerade:'Mask', keepout:'Castle', blitz:'Helmet', hoops:'Jersey', track:'Running shoe', bedrock:'Mining helmet', ringout:'Fighter', cafe:'Cat', control:'Control room', air:'Broadcast monitor', bankrupt:'Coin', inside:'Fedora', synergize:'Coil', feud:'Survey board', krillion:'Star'})[id], art]])),
    football: ['Football', '<ellipse cx="24" cy="24" rx="20" ry="12" transform="rotate(-35 24 24)" fill="currentColor"/><path d="M16 30l16-12m-12 3l5 7m0-11l5 7" stroke="#19212d" stroke-width="2.5"/>'],
    soccer: ['Soccer ball', '<circle cx="24" cy="24" r="19" fill="currentColor"/><path fill="#19212d" d="M24 15l9 7-4 10H19l-4-10zM8 13l8-6 2 7-7 6zm24-6l8 6-3 7-7-6zM5 30l9 1 5 10-9-4zm29 1l9-1-5 7-9 4z"/><path d="M18 14l6 1 6-1M11 20l4 2m22-2l-4 2M19 32l-1 7m11-7l1 7" stroke="#19212d" stroke-width="2"/>'],
    basketball: ['Basketball', '<circle cx="24" cy="24" r="19" fill="currentColor"/><g stroke="#19212d" stroke-width="2.5" fill="none"><path d="M5 24h38M24 5v38M12 9q22 15 0 30M36 9Q14 24 36 39"/></g>'],
    pickaxe: ['Pickaxe', '<path d="M12 40l19-25" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><path d="M9 14Q28-1 43 24L29 16 9 19z" fill="currentColor"/><path d="M11 15l17-4 11 9" fill="none" stroke="#fff" stroke-width="2"/>'],
    crystal: ['Crystal', '<path d="M24 3L40 16 34 36 24 45 13 36 8 16z" fill="currentColor"/><path d="M24 3l-6 15 6 27 6-27zM8 16l10 2h12l10-2" stroke="#19212d" stroke-width="2" fill="none"/>'],
    trophy: ['Trophy', '<path d="M15 7h18v12q0 10-9 12-9-2-9-12zM21 30h6v9h8v5H13v-5h8z" fill="currentColor"/><path d="M15 11H6v7q0 8 12 9m15-16h9v7q0 8-12 9" fill="none" stroke="currentColor" stroke-width="4"/>'],
    lightning: ['Lightning', '<path d="M27 2L8 28h13l-3 18 23-29H27z" fill="currentColor"/>'],
  };
  const accents = {
    paradox: 'Runner and ghosts', masquerade: 'Your private map', keepout: 'Raider colour', blitz: 'Helmet color', hoops: 'Jersey stripe', track: 'Running shoes',
    bedrock: 'Mining helmet', ringout: 'Player outline', cafe: 'Cat coat',
    control: 'Cap and name color', air: 'Broadcast accent', bankrupt: 'Cash and card trim', inside: 'Lobby badge', synergize: 'Character glow', feud: 'Board lights', krillion: 'Cosmic glow',
  };
  const colors = {
    teal: ['Teal', '#65e7cb'], blue: ['Blue', '#7abaff'], violet: ['Violet', '#be99ff'],
    pink: ['Pink', '#ff90bd'], orange: ['Orange', '#ffab73'], gold: ['Gold', '#ffda74'],
    lime: ['Lime', '#b4ee78'], white: ['Pearl', '#f5f0e3'],
  };
  const defaults = {name: '', avatar: 'blitz', color: 'teal'};
  function normalize(value) {
    return {
      name: typeof value?.name === 'string' ? value.name.replace(/[^a-z]/gi, '').slice(0, 4).toUpperCase() : '',
      avatar: typeof value?.avatar === 'string' && Object.hasOwn(icons, value.avatar) ? value.avatar : defaults.avatar,
      color: typeof value?.color === 'string' && Object.hasOwn(colors, value.color) ? value.color : defaults.color,
    };
  }
  function avatar(game, color) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    element.setAttribute('viewBox', '0 0 48 48');
    element.setAttribute('aria-hidden', 'true');
    element.style.color = colors[color][1];
    element.innerHTML = (icons[game] ?? icons[defaults.avatar])[1];
    return element;
  }
  window.couchProfiles = {games, icons, accents, colors, defaults, normalize, avatar};
})();
