'use strict';

// A tiny starting point for a new couch game. Every controller (phone, gamepad or the
// keyboard) becomes a dot that runs around; button 0 makes it jump.
//
// Inputs: gameControllerInputs() (game-runtime.js) returns standard gamepads, phones
// included. Phones also get: couchJoinstick.label(index) for the player's name,
// couchJoinstick.haptic(index, ms) to buzz, couchJoinstick.invite() for the room code and
// QR image, and couchJoinstick.backToLobby() to send everyone back to the lobby plaza.
(() => {
  const canvas = document.querySelector('#stage');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, SPEED = 420;
  const players = new Map();
  const keys = new Set();
  let last = performance.now();

  addEventListener('keydown', event => keys.add(event.code));
  addEventListener('keyup', event => keys.delete(event.code));

  function keyboardPad() {
    if (!keys.size) return null;
    const has = code => Number(keys.has(code));
    return {index: 'keyboard', axes: [has('ArrowRight') - has('ArrowLeft'), has('ArrowDown') - has('ArrowUp')],
      buttons: [{pressed: keys.has('Space')}]};
  }

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    const pads = gameControllerInputs();
    const keyboard = keyboardPad();
    if (keyboard || players.has('keyboard')) pads.push(keyboard ?? {index: 'keyboard', axes: [0, 0], buttons: []});

    for (const pad of pads) {
      let player = players.get(pad.index);
      if (!player) {
        player = {x: W / 2, y: H / 2, z: 0, vz: 0, hue: (players.size * 67) % 360};
        players.set(pad.index, player);
      }
      const [x = 0, y = 0] = pad.axes;
      player.x = Math.max(30, Math.min(W - 30, player.x + x * SPEED * dt));
      player.y = Math.max(30, Math.min(H - 30, player.y + y * SPEED * dt));
      if (pad.buttons[0]?.pressed && player.z === 0) {
        player.vz = 700;
        if (typeof pad.index === 'number') window.couchJoinstick?.haptic(pad.index, 30);
      }
      player.vz -= 2200 * dt;
      player.z = Math.max(0, player.z + player.vz * dt);
      player.name = typeof pad.index === 'number' ? window.couchJoinstick?.label(pad.index) ?? 'Pad' : 'Keyboard';
    }

    ctx.clearRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = '700 24px system-ui, sans-serif';
    if (!players.size) {
      ctx.fillStyle = '#c2c4d3';
      ctx.fillText('Waiting for players…', W / 2, H / 2);
    }
    for (const player of players.values()) {
      ctx.fillStyle = '#0006';
      ctx.beginPath(); ctx.ellipse(player.x, player.y + 26, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `hsl(${player.hue} 80% 65%)`;
      ctx.beginPath(); ctx.arc(player.x, player.y - player.z, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(player.name, player.x, player.y - player.z - 40);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
