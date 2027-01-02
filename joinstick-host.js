'use strict';

(() => {
  if (typeof couchJoinstickServer === 'undefined') return;
  const hostedPhone = typeof couchJoinstickHostedPhone !== 'undefined'
    ? new URL('./phone/', document.currentScript.src) : null;
  if (hostedPhone && typeof couchJoinstickHostedPhone === 'string') {
    hostedPhone.searchParams.set('v', couchJoinstickHostedPhone);
  }
  const game = document.currentScript.dataset.game;
  if (!game) {
    setupLauncher(hostedPhone);
    return;
  }

  let launcher;
  try {
    if (window.parent !== window) launcher = window.parent.couchPartyLauncher;
  } catch {
    // Games can also be opened directly or embedded on another origin.
  }
  const room = launcher?.attach(window, game);
  if (!room) return;

  const buttonMap = [0, 1, 2, 3, 5, game === 'bedrock' ? 7 : 9];
  const buttonStates = [false, true].map(pressed => Object.freeze({pressed, value: Number(pressed)}));
  const buttonLayouts = Array.from({length: 1 << buttonMap.length}, (_, mask) =>
    Object.freeze(Array.from({length: 17}, (_, number) => {
      const bit = buttonMap.indexOf(number);
      return buttonStates[bit < 0 ? 0 : (mask >> bit) & 1];
    })));
  const heartbeatTimeout = {blitz: 1400, track: 1400, alpine: 1400, ringout: 1500, hoops: 1600, cafe: 1400, bedrock: 1250, air: 1500}[game] ?? 1500;
  const players = new Map();
  let nextId = 1_000_000;
  let describe, onBlitzCommand, bedrockMessage, ringoutMessage, cafeMessage, studioMessage;

  function addPlayer(slot) {
    const player = {slot, index: nextId++};
    players.set(slot, player);
    return player;
  }

  function playerAt(index) {
    for (const player of players.values()) {
      if (player.index === index) return player;
    }
  }

  function samplePlayer(player, input, now) {
    const expired = player.heartbeat !== undefined && now - player.heartbeat > heartbeatTimeout;
    const down = buttonMap.some(number => input.buttons['b' + number]);
    const neutral = !input.x && !input.y && !down;
    let inputCanceled = Boolean(player.canceled);
    let suppressAxes = false;
    let resetInputs = false;
    switch (game) {
      case 'cafe':
        suppressAxes = expired || player.heartbeat === undefined;
        break;
      case 'blitz':
        if (!down) player.canceled = false;
        break;
      case 'track':
      case 'alpine':
        if (expired) {
          player.canceled = true;
          return;
        }
        if (!down) player.canceled = false;
        break;
      case 'bedrock':
        if (expired) player.canceled = true;
        if (player.canceled) {
          if (!expired && neutral) player.canceled = false;
          return;
        }
        break;
      case 'ringout':
        if (expired) {
          player.reset = true;
          player.aim = undefined;
          return;
        }
        suppressAxes = inputCanceled = Boolean(player.reset || player.neutralizing);
        player.neutralizing = suppressAxes && !neutral;
        player.reset = false;
        break;
      case 'hoops':
        resetInputs = Boolean(player.reset || (expired && !player.expired));
        player.expired = expired;
        player.neutralizing = Boolean(player.neutralizing || resetInputs) && !neutral;
        suppressAxes = inputCanceled = expired || resetInputs || player.neutralizing;
        player.reset = false;
        break;
    }

    // Keep taps that began and ended between frames without rebuilding gamepad buttons.
    const mask = inputCanceled ? 0 : buttonMap.reduce((mask, number, bit) => {
      const id = 'b' + number;
      return input.buttons[id] || input.pressed[id] ? mask | (1 << bit) : mask;
    }, 0);
    return {
      index: player.index, mapping: 'standard', connected: true, timestamp: now, buttons: buttonLayouts[mask],
      axes: suppressAxes ? [0, 0, 0, 0] : [input.x, input.y, ...(player.aim ?? [0, 0])],
      ...(game === 'track' || game === 'alpine' ? {inputCanceled} : {}),
      ...(game === 'blitz' ? {joinstick: true, inputCanceled} : {}),
      ...(game === 'ringout' ? {phone: true, inputReset: suppressAxes} : {}),
      ...(game === 'hoops' ? {source: 'joinstick', resetInputs} : {}),
    };
  }

  window.couchJoinstick = {
    describe(callback) { describe = callback; },
    onBlitzCommand(callback) { onBlitzCommand = callback; },
    feedback(index, duration) {
      if(game!=='ringout') return;
      const player=playerAt(index), now=performance.now();
      if(!player || now<(player.feedbackAt || 0) || !room.connected(player.slot)) return;
      player.feedbackAt=now+150;
      room.send(player.slot,{ringoutFeedback:Math.max(0,Math.min(80,duration))});
    },
    onRingoutMessage(callback) { ringoutMessage = callback; },
    onCafeMessage(callback) { cafeMessage = callback; },
    onStudioMessage(callback) { studioMessage = callback; },
    onBedrockMessage(callback) { bedrockMessage = callback; },
    // For a game's own join screen. Null when no phone room is open.
    invite() {
      if (!room?.code) return null;
      return {code: room.code, inviteUrl: room.inviteUrl ?? null, qrImage: room.qrImage ?? null};
    },
    // For a results card's "Next game" button: return everyone to the lobby plaza to vote again.
    backToLobby() { room.backToLobby?.(); },
    get room() { return this.invite(); },
    get code() { return room?.code ?? null; },
    get inviteUrl() { return room?.inviteUrl ?? null; },
    get qrImage() { return room?.qrImage ?? null; },
    // Buzz one player's phone: a duration in ms (up to 200) or a short pattern array.
    haptic(index, pattern) {
      const player = playerAt(index);
      if (!player || !room.connected(player.slot)) return false;
      room.send(player.slot, {couchHaptic: pattern});
      return true;
    },
    sample() {
      if (room.status !== 'connected') return [];
      let labels;
      const now = performance.now();
      const pads = [];
      for (const player of players.values()) {
        if (!room.connected(player.slot)) continue;
        const input = room.input(player.slot);
        if (game === 'blitz' && (player.active === false || now - player.heartbeat > heartbeatTimeout)) continue;
        labels ??= describe?.() ?? false;
        if (labels) {
          const description = labels[player.index] ?? labels._default ?? null;
          const info = JSON.stringify(description);
          if (info !== player.sentInfo) {
            room.send(player.slot, {[game]: description});
            player.sentInfo = info;
          }
        }
        const pad = samplePlayer(player, input, now);
        if (pad) pads.push(pad);
      }
      return pads;
    },
    reserved(index) { return Boolean(playerAt(index)); },
    // The relay seat number (join order). Pad indexes follow the order phones reconnected after a game loaded, which is a race.
    slot(index) { return playerAt(index)?.slot; },
    kick(index) {
      const player = playerAt(index);
      if (!player) return false;
      room.kick(player.slot);
      if (game === 'ringout' || game === 'blitz') players.delete(player.slot);
      return true;
    },
    profile(index) {
      const player = playerAt(index);
      if (player) return room.profile(player.slot);
    },
    label(index) {
      const player = playerAt(index);
      if (player) return room.profile(player.slot)?.name || 'Phone ' + player.slot;
    },
  };

  for (let slot = 1; slot <= room.slots; slot++) {
    if (room.connected(slot)) addPlayer(slot);
  }
  room.on('join', ({slot, rejoin}) => {
    const previous = rejoin && players.get(slot);
    const player = previous || addPlayer(slot);
    if (rejoin && (game === 'hoops' || (game === 'ringout' && previous))) player.reset = true;
    if (rejoin && (game === 'track' || game === 'alpine' || (game === 'blitz' && player.active !== undefined))) player.canceled = true;
    player.aim = player.sentInfo = undefined;
  });
  room.on('leave', ({slot, reason}) => {
    if ((game === 'ringout' || game === 'hoops' || game === 'track' || game === 'alpine') && reason === 'kicked') {
      players.delete(slot);
      return;
    }
    const player = players.get(slot);
    if (!player) return;
    player.aim = player.sentInfo = undefined;
    if (game !== 'blitz') player.heartbeat = player.canceled = undefined;
    player.expired = player.neutralizing = false;
  });
  // Player 1 (the lowest seat) gets whatever menu this game is showing as a tap list on their phone.
  const menu = createMenuMirror(document);
  const sentMenus = new Map();
  const leader = () => [...players.keys()].filter(slot => room.connected(slot)).sort((a, b) => a - b)[0];
  setInterval(() => {
    const first = leader();
    if (first === undefined) return;
    const view = menu.read();
    const name = room.profile(first)?.name || 'Player 1';
    for (const slot of players.keys()) {
      if (!room.connected(slot)) { sentMenus.delete(slot); continue; }
      const message = slot === first ? {p1: true, ...view, title: view.title || document.title.split('|')[0].trim()}
        : {p1: false, leader: name, open: view.open};
      const json = JSON.stringify(message);
      if (sentMenus.get(slot) === json) continue;
      sentMenus.set(slot, json);
      room.send(slot, {couchMenu: message});
    }
  }, 300);

  room.on('message', ({slot, data}) => {
    const player = players.get(slot);
    if (!player || !data) return;
    if (data.ready === true) { player.sentInfo = undefined; sentMenus.delete(slot); }
    if (data.couchMenuPick !== undefined) {
      if (slot !== leader()) return;
      if (data.couchMenuPick === 'back') room.backToLobby?.();
      else menu.pick(data.couchMenuPick, data.at);
      return;
    }
    const now = performance.now();
    switch (game) {
      case 'ringout':
        if (data.ringoutChoice && room.connected(slot)) ringoutMessage?.(player.index,data.ringoutChoice);
        if (data.ringoutActive === true) player.heartbeat = now;
        if (data.cancel === true) {
          player.reset = true;
          player.aim = undefined;
        }
        if (data.leave === true) players.delete(slot);
        if (Array.isArray(data.aim) && data.aim.length === 2 && data.aim.every(Number.isFinite)) {
          player.aim = data.aim.map(axis => Math.max(-1, Math.min(1, axis)));
        }
        break;
      case 'control':
        // The right stick: [turn rate, 0], or [facing / π, 1] from a phone looking around itself.
        if (Array.isArray(data.aim) && data.aim.length === 2 && data.aim.every(Number.isFinite)) {
          player.aim = data.aim.map(axis => Math.max(-1, Math.min(1, axis)));
        }
        break;
      case 'cafe':
        if (data.cafePulse === true) player.heartbeat = now;
        if (data.cafeCancel === true) player.heartbeat = -Infinity;
        if (data.cafe && room.connected(slot)) cafeMessage?.(player.index, data.cafe);
        break;
      case 'inside':
        if (data.inside && room.connected(slot)) studioMessage?.(player.index, data.inside);
        break;
      case 'bankrupt':
        if (data.bankrupt && room.connected(slot)) studioMessage?.(player.index, data.bankrupt);
        break;
      case 'keepout':
        if (data.keepout && room.connected(slot)) studioMessage?.(player.index, data.keepout);
        break;
      case 'bots':
        if (data.bots && room.connected(slot)) studioMessage?.(player.index, data.bots);
        break;
      case 'wobble':
        if (data.wobble && room.connected(slot)) studioMessage?.(player.index, data.wobble);
        break;
      case 'synergize':
        if (data.synergize && room.connected(slot)) studioMessage?.(player.index, data.synergize);
        break;
      case 'feud':
      case 'krillion':
        if (data.answer && room.connected(slot)) studioMessage?.(player.index, data.answer);
        break;
      case 'air':
        if (data.air && room.connected(slot)) studioMessage?.(player.index, data.air);
        break;
      case 'hoops':
        if (data.hoopsPulse === true) player.heartbeat = now;
        if (data.hoopsCancel === true) player.reset = true;
        break;
      case 'track':
        if (data.trackPulse === true) player.heartbeat = now;
        if (data.trackCancel === true) player.canceled = true;
        break;
      case 'alpine':
        if (data.alpinePulse === true) player.heartbeat = now;
        if (data.alpineCancel === true) player.canceled = true;
        break;
      case 'bedrock':
        if (!data.bedrock || !room.connected(slot)) break;
        if (data.bedrock.live === false) {
          player.aim=undefined;
          player.heartbeat = -Infinity;
          player.canceled = true;
        }
        if (data.bedrock.live === true) {
          if (now - player.heartbeat > heartbeatTimeout) player.canceled = true;
          player.heartbeat = now;
        }
        bedrockMessage?.(player.index, data.bedrock);
        break;
      case 'blitz':
        if (typeof data.blitzActive === 'boolean') {
          if (!data.blitzActive || player.active === false || now - player.heartbeat > heartbeatTimeout) {
            player.canceled = true;
          }
          player.active = data.blitzActive;
          player.heartbeat = now;
        }
        if (data.blitzCancel === true) player.canceled = true;
        if (data.blitzLeave === true) players.delete(slot);
        else if (data.blitzPlay && room.connected(slot) && player.active) {
          onBlitzCommand?.(player.index, data.blitzPlay);
          player.sentInfo = undefined;
        }
        break;
    }
  });
})();

// Reads the menu a page is showing (setup, pause, results) and clicks its controls on request.
function createMenuMirror(doc) {
  const MENU = /(^|[-_ ])(menu|lobby|setup|options?|results?|paused?|overlay|title|final|champ|start|screen|brief|report)([-_ ]|$)|^(ui|card)$/i;
  const ids = new WeakMap();
  let next = 1, current = new Map();
  const visible = node => node.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) && node.getClientRects().length > 0;
  const inMenu = node => {
    for (let at = node.parentElement; at && at !== doc.body; at = at.parentElement) {
      if (at.tagName === 'DIALOG' || MENU.test(at.id) || [...at.classList].some(name => MENU.test(name))) return at;
    }
  };
  const describe = node => {
    if (!ids.has(node)) ids.set(node, next++);
    const id = ids.get(node);
    current.set(id, node);
    const field = node.tagName === 'SELECT' || node.tagName === 'INPUT';
    const name = node.getAttribute('aria-label') || (field ? node.labels?.[0]?.innerText : node.innerText) || node.title || 'Button';
    let label = name.trim().replace(/\s*\n\s*/g, ' · ').slice(0, 60);
    if (node.tagName === 'SELECT') label = `${label.split(' · ')[0]}: ${node.selectedOptions[0]?.text ?? ''}`;
    const pressed = node.type === 'checkbox' || node.type === 'radio' ? node.checked : node.getAttribute('aria-pressed');
    // A setting that lists its choices (data-options, data-at) is sent whole, so the phone can offer each one.
    const {options, at} = node.dataset;
    if (options) return {id, label: label.split(/: | · /)[0], options: JSON.parse(options), at: Number(at)};
    return {id, label, ...(pressed !== null && pressed !== undefined && {on: pressed === true || pressed === 'true'})};
  };
  return {
    read() {
      current = new Map();
      const dialog = [...doc.querySelectorAll('dialog[open]')].pop();
      const controls = [...(dialog ?? doc).querySelectorAll('button, select, summary, input[type="checkbox"], input[type="radio"]')]
        .filter(node => !node.disabled && node.getAttribute('aria-disabled') !== 'true' && visible(node));
      const items = [], extra = [];
      let heading = '';
      for (const node of controls.slice(0, 60)) {   // Bolt Bucket Brawl lists 34 parts on a tab
        const home = dialog ?? inMenu(node);
        const item = describe(node);
        if (!home) { extra.push(item); continue; }
        heading ||= home.querySelector('h1, h2')?.innerText.trim().replace(/\s+/g, ' ').slice(0, 40) ?? '';
        // The big "go" button goes last, full width.
        if (/^(start|play|kick off|resume|rematch|next|again|continue|begin|tip off|open)/i.test(item.label)) item.main = true;
        items.push(item);
      }
      items.sort((a, b) => Number(Boolean(a.main)) - Number(Boolean(b.main)));
      return {open: items.length > 0, title: heading, items, extra};
    },
    pick(id, choice) {
      const node = current.get(id);
      if (!node?.isConnected || node.disabled || !visible(node)) return;
      if (node.dataset.options) {   // the game's button only steps forward, so press it up to the chosen one
        const count = JSON.parse(node.dataset.options).length;
        if (!Number.isInteger(choice) || choice < 0 || choice >= count) return;
        for (let presses = (choice - node.dataset.at + count) % count; presses > 0; presses--) node.click();
        return;
      }
      if (node.tagName === 'SELECT') {
        node.selectedIndex = (node.selectedIndex + 1) % node.options.length;
        node.dispatchEvent(new Event('input', {bubbles: true}));
        node.dispatchEvent(new Event('change', {bubbles: true}));
      } else node.click();
    },
  };
}

function ordinaryClick(event) {
  return !event.defaultPrevented && event.button === 0 &&
    !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}

function setupLauncher(hostedPhone) {
  const home = new URL('./', document.currentScript.src);
  const main = document.querySelector('main');
  const panel = document.querySelector('#phone-room');
  const status = panel.querySelector('[role="status"]');
  const invite = panel.querySelector('.invite');
  const qr = invite.querySelector('img');
  const link = invite.querySelector('.phone-invite');
  const codeUrl = invite.querySelector('.code-url');
  // Click the QR code to pin it large (click again or press Escape to put it back); Ctrl/Cmd-click still opens the invite.
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    link.classList.toggle('pinned');
  });
  addEventListener('keydown', event => { if (event.key === 'Escape') link.classList.remove('pinned'); });
  const roomCode = invite.querySelector('.room-code');
  const copy = document.querySelector('#copy-phone-invite');
  const start = panel.querySelector('#start-phone-room');
  const stop = panel.querySelector('#stop-phone-room');
  const links = [...main.querySelectorAll('.game')];
  const gameKeys = links.map(link => link.dataset.game);
  const ready = new Set();
  const players = new Map();
  const directLinks = new Map();
  const relayPings = new Map();
  const pingLabels = new Map();
  const roster = document.querySelector('#players-list');
  const playersCount = document.querySelector('#players-count');
  const manualJoin = document.querySelector('#enter-phone-code');
  const {avatar, colors, defaults, normalize} = window.couchProfiles;
  let menuSelection = gameKeys[0];

  function updatePing(slot) {
    const label = pingLabels.get(slot);
    if (!label) return;
    const link = directLinks.get(slot);
    const ping = link?.input ? link.ping : relayPings.get(slot);
    const text = ping === undefined ? 'Ping —' : ping < 1 ? '<1 ms' : Math.round(ping) + ' ms';
    if (label.textContent !== text) label.textContent = text;
  }

  function validPing(ms) {
    return Number.isFinite(ms) && ms >= 0 && ms < 10000;
  }

  function updateRoster() {
    const entries = [...players].filter(([slot]) => room?.connected(slot)).sort(([a], [b]) => a - b);
    pingLabels.clear();
    roster.replaceChildren(...entries.map(([slot, profile]) => {
      const item = document.createElement('li');
      const text = document.createElement('div');
      const name = document.createElement('strong');
      const phone = document.createElement('small');
      name.textContent = profile?.name || 'Phone ' + slot;
      phone.textContent = directLinks.get(slot)?.input ? 'Direct connection' : profile?.name ? 'Phone ' + slot : 'Connected';
      const ping = document.createElement('small');
      ping.title = 'Round-trip ping between this phone and the host';
      pingLabels.set(slot, ping);
      updatePing(slot);
      text.append(name, phone, ping);
      item.append(avatar(profile?.avatar ?? defaults.avatar, profile?.color ?? defaults.color), text);
      return item;
    }));
    document.querySelector('#players-empty').hidden = entries.length > 0;
    const count = entries.length + ' connected';
    if (playersCount.textContent !== count) playersCount.textContent = count;
  }

  let room, frame, game, selected, listeners;

  panel.hidden = false;
  manualJoin.hidden = !hostedPhone;
  const phoneJoin = document.querySelector('#phone-join');
  const phoneFirst = matchMedia('(pointer: coarse) and (max-width: 56rem)');
  function updatePhoneFirst() {
    // On a phone, joining someone else's room is the likely goal; hosting stays available below it.
    const show = Boolean(hostedPhone && phoneJoin && phoneFirst.matches && !room);
    document.body.classList.toggle('phone-first', show);
    if (phoneJoin) {
      phoneJoin.hidden = !show;
      if (hostedPhone) phoneJoin.action = new URL('./', hostedPhone).href;
    }
    start.textContent = show ? 'Host on this screen instead' : 'Start room';
    manualJoin.hidden = !hostedPhone || show || Boolean(room);
  }
  phoneFirst.addEventListener?.('change', updatePhoneFirst);
  phoneJoin?.addEventListener('submit', event => {
    const input = phoneJoin.querySelector('input[name="r"]');
    input.value = input.value.trim().toUpperCase();
  });
  if (hostedPhone) {
    // The hosted relay sleeps when idle. Wake it as soon as the launcher opens, not when Start is pressed.
    const wake = () => fetch(couchJoinstickServer + '/phone/qr.js', {mode: 'no-cors', cache: 'no-store'}).catch(() => {});
    wake();
    setTimeout(() => { if (!room) wake(); }, 45_000);
  }
  if (hostedPhone) manualJoin.href = hostedPhone.href;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link.href);
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Copy unavailable';
    }
  };

  function closeDirect(slot) {
    const link = directLinks.get(slot);
    if (!link) return;
    if (game === 'hoops' && link.input) listeners?.message?.({slot, data: {hoopsCancel: true}});
    directLinks.delete(slot);
    clearTimeout(link.timer);
    link.peer?.close();
    if (link.input) updateRoster();
  }

  function sampleInput(slot) {
    const link = directLinks.get(slot);
    if (!link?.input) return room.input(slot);
    const input = {...link.input, pressed: link.pressed};
    link.pressed = {};
    return input;
  }

  async function answerDirect(slot, offer) {
    if (directLinks.has(slot) || typeof offer?.id !== 'string' ||
        !/^\d{1,10}-\d{1,10}$/.test(offer.id) || typeof offer.sdp !== 'string' || offer.sdp.length > 5500) return;
    const current = room;
    const link = {pressed: {}};
    directLinks.set(slot, link);
    const isCurrent = () => current === room && directLinks.get(slot) === link;
    const close = () => { if (isCurrent()) closeDirect(slot); };
    link.timer = setTimeout(close, 6000);
    try {
      const {localPeer, localDescription} = await import(new URL('direct-link.js', home));
      if (!isCurrent()) return;
      const peer = link.peer = localPeer();
      if (!peer) return close();
      peer.onconnectionstatechange = () => {
        if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) close();
      };
      peer.ondatachannel = ({channel}) => {
        if (!isCurrent() || channel.label !== 'couch-input') return channel.close();
        channel.onopen = () => clearTimeout(link.timer);
        channel.onclose = close;
        channel.onmessage = ({data}) => {
          if (!isCurrent() || !ready.has(slot) || typeof data !== 'string' || data.length > 80) return;
          if (data === 'ping' || data.startsWith('ping:')) {
            const ms = Number(data.slice(5));
            if (data.length > 5 && validPing(ms)) {
              link.ping = ms;
              updatePing(slot);
            }
            if (channel.readyState === 'open') {
              try { channel.send('pong'); } catch { close(); }
            }
            return;
          }
          if (game === 'track' && data === 'track-cancel') {
            listeners?.message?.({slot, data: {trackCancel: true}});
            return;
          }
          let packet;
          try { packet = JSON.parse(data); } catch { return; }
          if (!Array.isArray(packet) || packet.length !== 5) return;
          const [x,y,mask,aimX,aimY] = packet;
          if (!Number.isInteger(mask) || mask < 0 || mask > 1023 ||
              ![x,y,aimX,aimY].every(v => Number.isFinite(v) && Math.abs(v) <= 1)) return;
          const buttons = {};
          for (const number of [0,1,2,3,5,7,9]) {
            if (!(mask & (1 << number))) continue;
            const key = 'b' + number;
            buttons[key] = true;
            if (!link.input?.buttons[key]) link.pressed[key] = true;
          }
          const first = !link.input;
          link.input = {x,y,buttons};
          if (first) {
            current.input(slot);
            updateRoster();
          }
          if (game === 'ringout' || game === 'control') listeners?.message?.({slot,data:{aim:[aimX,aimY]}});
          if (game === 'bedrock') listeners?.message?.({slot,data:{bedrock:{aim:[aimX,aimY]}}});
        };
      };
      await peer.setRemoteDescription({type: 'offer', sdp: offer.sdp});
      const sdp = await localDescription(peer, await peer.createAnswer());
      if (isCurrent() && sdp?.length < 5500) current.send(slot, {directAnswer: {id: offer.id, sdp}});
      else close();
    } catch { close(); }
  }

  // A cover over every screen change, until the game has loaded and the phones have caught up.
  const loader = document.createElement('div');
  loader.id = 'loading';
  loader.setAttribute('role', 'status');
  loader.hidden = true;
  const loaderArt = document.createElement('img');
  loaderArt.alt = '';
  const loaderTitle = document.createElement('h2'), loaderNote = document.createElement('p'), loaderBar = document.createElement('span');
  loader.append(loaderArt, loaderTitle, loaderBar, loaderNote);
  document.body.append(loader);
  let loadTimer;
  function showLoading(title, image, loaded) {
    clearInterval(loadTimer);
    loaderTitle.textContent = title;
    loaderArt.hidden = !image;
    if (image) loaderArt.src = image;
    loader.hidden = false;
    const began = performance.now();
    let pageAt;
    loadTimer = setInterval(() => {
      const now = performance.now();
      if (loaded()) pageAt ??= now;
      let phones = 0;
      for (let slot = 1; slot <= (room?.slots ?? 0); slot++) if (room.connected(slot)) phones++;
      const waiting = Math.max(0, phones - ready.size);
      loaderNote.textContent = pageAt === undefined ? 'Loading…' : waiting ? `Getting phones ready: ${ready.size} of ${phones}` : 'Ready!';
      // Never hold the game up for one sleeping phone.
      if (now - began > 15000 || (pageAt !== undefined && now - began > 700 && (!waiting || now - pageAt > 5000))) {
        clearInterval(loadTimer);
        loader.hidden = true;
        frame?.focus();
      }
    }, 100);
  }

  function showGame(next, gameLink) {
    frame?.remove();
    frame = undefined;
    listeners = undefined;
    game = next;
    ready.clear();
    for (const slot of directLinks.keys()) closeDirect(slot);
    main.hidden = Boolean(next);
    window.couchLobbyWorld?.show(!next && plazaWanted());
    if (next) {
      selected = gameLink;
      frame = document.createElement('iframe');
      frame.className = 'game-frame';
      frame.title = gameLink.querySelector('.title').textContent;
      frame.allow = 'gamepad; fullscreen';
      let loaded = false;
      frame.addEventListener('load', () => { loaded = true; });
      frame.src = gameLink.href;
      document.body.append(frame);
      frame.focus();
      showLoading(frame.title, gameLink.querySelector('img')?.currentSrc, () => loaded);
    } else {
      selected?.focus();
      if (room) showLoading('Back to the lobby', '', () => true);
    }
    room?.broadcast(gameMessage());
  }

  // The lobby shelf is the main menu on a TV or computer. On a phone it appears once that phone hosts a room.
  function plazaWanted() {
    return Boolean(room) || !phoneFirst.matches;
  }

  // Which controller phones should show. Games from the registry without a built-in phone layout
  // send their own buttons (the "controller" field in games.js).
  function gameMessage() {
    const controller = window.couchGames?.find(entry => entry.key === game)?.controller;
    return {couchGame: game ?? null, ...(controller && {couchController: controller})};
  }

  window.couchPartyLauncher = {
    get roomOpen() { return room?.status === 'connected'; },
    selectMenu(key) {
      if (key === menuSelection) return;
      menuSelection = key;
      if (room && !game) room.broadcast({couchSelection: key});
    },
    lobbyPads() {
      if (game || room?.status !== 'connected') return [];
      return [...ready].filter(slot => room.connected(slot)).map(slot => {
        const {x, y, buttons, pressed} = sampleInput(slot);
        return {slot, x, y, profile: players.get(slot) ?? null,
          dash: Boolean(buttons.b0 || pressed.b0), honk: Boolean(buttons.b1 || pressed.b1)};
      });
    },
    lobbySend(slot, data) {
      if (!game && room?.connected(slot) && ready.has(slot)) room.send(slot, data);
    },
    lobbyLaunch(key) {
      const index = gameKeys.indexOf(key);
      if (!room || game || index === -1) return false;
      history.pushState({couchGame: key}, '', location.href);
      showGame(key, links[index]);
      return true;
    },
    menuPads() {
      if (game || room?.status !== 'connected') return [];
      return [...ready].filter(slot => room.connected(slot)).map(slot => {
        const {x, y, buttons, pressed} = sampleInput(slot);
        return {index: slot, x, y, confirm: Boolean(buttons.b0 || pressed.b0)};
      });
    },
    attach(child, key) {
      if (!frame || child !== frame.contentWindow || key !== game || !room) return;
      const current = room;
      const callbacks = listeners = {};
      child.document.addEventListener('click', event => {
        const anchor = event.target.closest?.('a[href]');
        if (!anchor || !ordinaryClick(event) || anchor.href !== home.href) return;
        event.preventDefault();
        history.back();
      });
      return {
        get slots() { return current.slots; },
        get status() { return current.status; },
        // For each game's own join screen: the room code, the phone invite link and its QR image (a data: URL).
        get code() { return current.code; },
        get inviteUrl() { return link.href || null; },
        get qrImage() { return qr.getAttribute('src') || null; },
        haptic: (slot, pattern) => current.send(slot, {couchHaptic: pattern}),
        backToLobby: () => { if (frame?.contentWindow === child && current === room) history.back(); },
        connected: slot => ready.has(slot) && current.connected(slot),
        input: sampleInput,
        profile: slot => players.get(slot),
        send: (slot, data) => current.send(slot, data),
        kick: slot => current.kick(slot),
        on: (event, callback) => { callbacks[event] = callback; },
      };
    },
  };

  links.forEach((gameLink, index) => gameLink.addEventListener('click', event => {
    if (!room || !ordinaryClick(event)) return;
    event.preventDefault();
    history.pushState({couchGame: gameKeys[index]}, '', location.href);
    showGame(gameKeys[index], gameLink);
  }));
  addEventListener('popstate', event => {
    const index = gameKeys.indexOf(event.state?.couchGame);
    if (room && index !== -1) showGame(gameKeys[index], links[index]);
    else if (frame) showGame(null);
  });

  // Player 1 can also pick a game from a list, without running to its pad.
  const lobbyMenus = new Map();
  const lobbyLeader = () => [...ready].filter(slot => room?.connected(slot)).sort((a, b) => a - b)[0];
  function lobbyMenu() {
    const first = lobbyLeader();
    if (first === undefined) return;
    const fit = window.couchLobbyWorld?.debug().fit ?? gameKeys;
    const items = links.filter(entry => fit.includes(entry.dataset.game))
      .map(entry => ({id: entry.dataset.game, label: entry.querySelector('.title').textContent}));
    const view = document.querySelector('#lobby-view');
    if (view) items.push({id: 'view', label: view.textContent});
    items.push({id: 'random', label: 'Surprise us', main: true});
    for (const slot of ready) {
      const message = slot === first ? {p1: true, open: false, title: 'Pick a game', items, extra: []}
        : {p1: false, open: false, leader: players.get(first)?.name || 'Player 1'};
      const json = JSON.stringify(message);
      if (lobbyMenus.get(slot) === json) continue;
      lobbyMenus.set(slot, json);
      room.send(slot, {couchMenu: message});
    }
  }
  // Heartbeat: phones know the TV is alive, and any phone the TV has lost track of is asked to check in again.
  let beats = 0;
  setInterval(() => {
    if (room?.status !== 'connected') return;
    if (!game) lobbyMenu();
    if (++beats % 2) return;
    room.broadcast({couchPulse: 1});
    for (let slot = 1; slot <= room.slots; slot++) {
      if (room.connected(slot) && !ready.has(slot)) room.send(slot, {...gameMessage(), couchResync: true});
    }
  }, 1000);
  // A page brought back by the browser's back button may hold a dead connection. Reload: the room resumes.
  addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

  function updateStatus() {
    if (!room) return;
    const message = room.status === 'connected' ? 'Room open' : 'Reconnecting to the phone relay…';
    if (status.textContent !== message) status.textContent = message;
  }

  function closeRoom(message) {
    const current = room;
    room = undefined;
    current?.close();
    ready.clear();
    for (const slot of directLinks.keys()) closeDirect(slot);
    players.clear();
    relayPings.clear();
    updateRoster();
    if (frame) history.back();
    invite.hidden = stop.hidden = copy.hidden = true;
    manualJoin.hidden = !hostedPhone;
    qr.removeAttribute('src');
    link.removeAttribute('href');
    codeUrl.removeAttribute('href');
    codeUrl.textContent = roomCode.textContent = '';
    copy.textContent = 'Copy invite';
    window.couchLobbyWorld?.show(!game && !phoneFirst.matches);
    start.hidden = start.disabled = false;
    status.textContent = message;
    updatePhoneFirst();
  }

  updatePhoneFirst();

  stop.onclick = () => {
    for (let slot = 1; slot <= room.slots; slot++) {
      if (room.connected(slot)) room.kick(slot);
    }
    closeRoom('Room disconnected. Start a new room to pair phones.');
    start.focus();
  };

  start.onclick = async () => {
    start.disabled = true;
    status.textContent = hostedPhone ? 'Opening a room…'
      : 'Connecting to the phone relay…';
    try {
      const server = couchJoinstickServer;
      if (hostedPhone) {
        const began = Date.now();
        const deadline = began + 90_000;
        while (Date.now() < deadline) {
          const waited = Math.round((Date.now() - began) / 1000);
          if (waited >= 3) status.textContent = `Waking up the phone relay… ${waited}s (first start of the day can take up to a minute)`;
          try {
            const response = await fetch(server + '/phone/qr.js', {
              cache: 'no-store', signal: AbortSignal.timeout(Math.min(10_000, deadline - Date.now())),
            });
            await response.body?.cancel();
            if (response.ok && response.headers.get('content-type')?.includes('javascript')) break;
          } catch {
            // The relay may answer without CORS headers while waking up.
          }
          await new Promise(resolve => setTimeout(resolve, 2500));
        }
        if (Date.now() >= deadline) throw new Error('The phone relay did not start in time.');
      }
      const [{host}, {renderSVG, maxPhoneConnections}] = await Promise.all([
        import(server + '/joinstick/host.js'),
        import(server + '/phone/qr.js'),
      ]);
      const layout = {
        arrangement: 'arc',
        stick: 'dpad',
        buttons: [0, 1, 2, 3, 5, 7, 9].map(number => ({id: 'b' + number, label: String(number), system: number === 9})),
      };
      const current = await host({server, slots: maxPhoneConnections, layout});
      room = current;
      current.on('join', ({slot, rejoin}) => {
        ready.delete(slot);
        closeDirect(slot);
        relayPings.delete(slot);
        if (!rejoin || !players.has(slot)) players.set(slot, null);
        updateRoster();
        current.send(slot, gameMessage());
        listeners?.join?.({slot, rejoin});
        updateStatus();
      });
      current.on('leave', event => {
        ready.delete(event.slot);
        closeDirect(event.slot);
        relayPings.delete(event.slot);
        if (event.reason === 'kicked') players.delete(event.slot);
        updateRoster();
        listeners?.leave?.(event);
        updateStatus();
      });
      current.on('message', event => {
        const {slot, data} = event;
        if (data?.ready) {
          if (data.couchGame !== (game ?? null)) {
            current.send(slot, gameMessage());
            return;
          }
          current.input(slot); // Clear presses queued before the new layout was ready.
          ready.add(slot);
          lobbyMenus.delete(slot);
          if (!game) current.send(slot, {couchSelection: menuSelection});
        }
        if (!ready.has(slot)) return;
        if (!game && data?.couchMenuPick !== undefined) {
          if (slot !== lobbyLeader()) return;
          if (data.couchMenuPick === 'random') document.querySelector('#lobby-surprise')?.click();
          else if (data.couchMenuPick === 'view') document.querySelector('#lobby-view')?.click();
          else window.couchPartyLauncher.lobbyLaunch(data.couchMenuPick);
          return;
        }
        if (data?.directOffer) return answerDirect(slot, data.directOffer);
        if (validPing(data?.relayPing)) {
          relayPings.set(slot, data.relayPing);
          updatePing(slot);
          return;
        }
        if (typeof data?.inputPing === 'number') {
          current.send(slot, {inputPong: data.inputPing});
          return;
        }
        if (!game && data?.couchProfile && typeof data.couchProfile === 'object') {
          const profile = normalize(data.couchProfile);
          profile.accent = colors[profile.color][1];
          const previous = players.get(slot);
          if (previous?.name !== profile.name || previous?.avatar !== profile.avatar || previous?.color !== profile.color) {
            players.set(slot, profile);
            updateRoster();
          }
        }
        if (game) listeners?.message?.(event);
      });
      current.on('status', value => {
        if (room !== current) return;
        if (value === 'closed') closeRoom('The relay closed this room. Start a new room to pair phones.');
        else updateStatus();
      });
      const relay = new URL(couchJoinstickPublicUrl ?? server);
      const inviteUrl = new URL(hostedPhone ?? '/phone/', relay.protocol === 'https:' ? relay : current.joinUrl());
      codeUrl.href = inviteUrl.href;
      codeUrl.textContent = inviteUrl.host + inviteUrl.pathname;
      roomCode.textContent = current.code;
      inviteUrl.searchParams.set('g', 'lobby');
      inviteUrl.searchParams.set('r', current.code);
      link.href = inviteUrl.href;
      qr.src = 'data:image/svg+xml,' + encodeURIComponent(renderSVG(link.href, {border: 4}));
      invite.hidden = stop.hidden = false;
      copy.hidden = !navigator.clipboard?.writeText;
      manualJoin.hidden = start.hidden = true;
      updatePhoneFirst();
      window.couchLobbyWorld?.show(!game);
      // Keep the keyboard on the shelf if the host is already using it.
      if (!game && (document.activeElement === document.body || document.activeElement === start)) {
        if (window.couchLobbyWorld?.active) window.couchLobbyWorld.focus();
        else link.focus();
      }
      updateStatus();
    } catch (error) {
      console.warn('Phone room could not start:', error);
      closeRoom('Could not start a phone room. Check that the Couch Party phone relay is running and try again.');
    }
  };

  // Open straight into the lobby: a TV or computer starts its phone room right away, so the
  // QR code is up as soon as the page loads. Phones see the join form instead.
  if (!phoneFirst.matches) start.onclick();
}
