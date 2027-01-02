// The reveal stage: turns one resolved fixer into a short show whose size matches how contested it was.
// Everything is a list of [seconds, action] beats, so the host's pause and skip work on all of it.
(() => {
  window.insideStage = ({art, sounds, sim, calm, crewOf, nameOf, chips, reward, banned, land, shake}) => {
    const $ = selector => document.querySelector(selector);
    const stage = $('#stage');
    const el = (tag, cls, html) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (html !== undefined) node.innerHTML = html;
      return node;
    };
    const restart = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };
    const pick = list => list[Math.floor(Math.random() * list.length)];

    function say(id, text) { const node = $(id); node.textContent = text; node.hidden = !text; if (text) restart(node, 'pop-in'); }
    function banner(text, cls = '') { say('#st-banner', text); $('#st-banner').className = cls; }

    function bust(fixerId, mood) {
      const reaction = ['bribed', 'blackmailed', 'threatened', 'tie'].includes(mood) ? art.gag(fixerId, mood === 'tie' ? 'tie' : mood) : null;
      $('#st-bust').innerHTML = art.fixer(fixerId, mood === 'tie' ? 'smug' : mood) + (reaction?.svg ?? '');
      say('#st-say', reaction?.line ?? '');
    }

    // Move on to the next fixer without ever blanking: new backdrop fades in over the old, the cast slides.
    function set(f, tier) {
      const bg = $('#st-bg'), layer = el('div', 'layer', art.scene(f.id));
      bg.append(layer);
      while (bg.children.length > 2) bg.firstChild.remove();
      stage.className = 'tier-' + tier;
      $('#st-name').textContent = f.name;
      $('#st-reward').innerHTML = reward(f) + (f.ban.some(Boolean) ? `<span class="ban">${banned(f)}</span>` : '');
      [...$('#st-progress').children].forEach((li, i) => li.classList.toggle('now', sim.FIXERS[i].id === f.id));
      $('#st-bidders').replaceChildren();
      $('#st-fx').replaceChildren();
      $('#st-result').textContent = '';
      banner('');
      bust(f.id, 'idle');
      restart($('#st-fixer'), 'enter');
    }

    function bidder(b, i, count) {
      const li = el('li', 'bidder', `${art.avatar(crewOf(b.id))}<p class="who">${art.marker(crewOf(b.id))}<b></b></p><div class="pile"></div><p class="quip" hidden></p>`);
      li.dataset.pid = b.id;
      li.style.setProperty('--c', crewOf(b.id).color);
      li.style.setProperty('--side', count > 1 ? i / (count - 1) * 2 - 1 : -1);
      li.querySelector('b').textContent = nameOf(b.id);
      $('#st-bidders').append(li);
      return li;
    }

    // One resource token slams into a bidder's pile, with that resource's own hit.
    function slam(li, res) {
      const kind = sim.RES[res], drop = el('span', 'drop drop-' + kind, art.token(kind) + `<i class="impact impact-${kind}">${kind === 'dirt' ? '<u></u><u></u><u></u>' : kind === 'cash' ? '<u></u><u></u><u></u><u></u>' : ''}</i>`);
      li.querySelector('.pile').append(drop);
      sounds.play(kind);
      if (kind === 'muscle') shake(6);
    }
    // Beats for one bidder's whole pile, one token at a time.
    const pour = (b, i, count, pace) => [
      [.3, () => { bidder(b, i, count); sounds.play('whoosh'); $('#st-fixer').style.setProperty('--look', count > 1 ? i / (count - 1) * 2 - 1 : -1); }],
      ...b.v.flatMap((n, res) => Array.from({length: n}, () => [pace, () => slam($(`#st-bidders [data-pid="${b.id}"]`), res)])),
    ];

    function faces(event) {
      for (const li of $('#st-bidders').children) {
        const id = li.dataset.pid, won = id === event.winner, tied = event.tie.includes(id);
        li.classList.add(won ? 'won' : tied ? 'tied' : 'lost');
        li.querySelector('.avatar').outerHTML = art.avatar(crewOf(id), won ? 'happy' : tied ? 'shock' : 'sad');
        const quip = li.querySelector('.quip');
        quip.textContent = won ? `WINS · ${pick(art.TAUNTS)}` : tied ? 'TIED' : pick(art.GROANS);
        quip.hidden = false;
      }
    }

    // Beats for a whole fixer. `marks` are the caller's moments: the result is public, and the reward is paid.
    function script(event, marks) {
      const f = sim.FIXER[event.fixer], {bids} = event, d = event.drama ?? {tier: 'none'};
      if (!bids.length) return [
        [.05, () => { set(f, 'none'); sounds.play('shrug'); restart($('#st-fixer'), 'shrug'); say('#st-say', 'Nobody? Fine.'); }],
        [.8, () => marks.result('No takers.')],
      ];
      const top = bids.at(-1).v;
      const mood = d.tie ? 'tie' : top[0] ? 'threatened' : top[1] ? 'blackmailed' : 'bribed';
      const verb = {bribed: 'bribed', blackmailed: 'blackmailed', threatened: 'strong-armed'}[mood];
      const text = event.winner ? `${nameOf(event.winner)} ${verb} the ${f.name}!` + (event.marker === 'full' ? ` ${sim.DISTRICT[f.district].name} is full.` : '')
        : 'TIE! Nobody gets anything.';
      const beats = [[d.tier === 'solo' ? .35 : .6, () => { set(f, d.tier); sounds.play('card'); sounds.duck(.45); }]];

      if (d.tier === 'war') {
        beats.push([1.1, () => { banner('BIDDING WAR', 'war'); sounds.play('banner'); sounds.duck(.15); sounds.drumroll(1.1 + bids.reduce((t, b) => t + .3 + b.v[0] * .17 + b.v[1] * .17 + b.v[2] * .17, 0)); shake(10); }]);
        bids.forEach((b, i) => beats.push(...pour(b, i, bids.length, .17), [.25, () => {}]));
        beats.push([.9, () => { stage.classList.add('suspense'); say('#st-say', 'Oh no. Oh no.'); sounds.duck(0); sounds.drumroll(.9); }]);
      } else if (d.tier === 'duel') {
        bids.forEach((b, i) => beats.push(...pour(b, i, 2, .17), [.55, () => {}]));
        beats.push([.45, () => { stage.classList.add('suspense'); sounds.drumroll(.45); }]);
      } else beats.push(...pour(bids[0], 0, 1, .13));

      if (d.upset) beats.push([1.5, () => {
        stage.classList.remove('suspense');
        stage.classList.add('upset');
        banner('UPSET!', 'upset');
        const loser = bids.slice(0, -1).find(b => !b.v[0] && b.v[2] >= 3);
        const fist = el('div', 'giant-fist', art.icon('muscle'));
        fist.style.setProperty('--side', bids.indexOf(loser) / (bids.length - 1) * 2 - 1);
        $('#st-fx').append(fist);
        $(`#st-bidders [data-pid="${loser.id}"]`).classList.add('squashed');
        sounds.play('squash'); shake(22);
      }]);

      if (d.tie) beats.push(
        [.7, () => {
          stage.classList.remove('suspense');
          stage.classList.add('tie');
          banner('TIE!', 'tie'); faces(event); sounds.play('boom'); shake(24);
          $('#st-fx').append(el('div', 'blast', '<u></u>'.repeat(14)));
        }],
        [1.5, () => { bust(f.id, 'tie'); restart($('#st-fixer'), 'walk'); marks.result(text); }],
      );
      else {
        const hold = {solo: 1.5, duel: 2, war: 2.6}[d.tier];
        beats.push([hold, () => {
          stage.classList.remove('suspense');
          if (d.tier === 'war') { stage.classList.add('slow'); sounds.play('crash'); shake(14); banner(''); }
          faces(event); bust(f.id, mood); sounds.play('win'); sounds.duck(.45);
          marks.result(text);
          marks.pay(event, $('#st-bust'));
        }]);
      }
      return beats;
    }

    return {
      script,
      setup() {
        $('#st-progress').replaceChildren(...sim.FIXERS.map(f => el('li', '', art.fixer(f.id))));
        $('#st-bg').replaceChildren();
      },
      show(on) { stage.classList.toggle('away', !on); },
      open() { stage.hidden = false; },
      close() { stage.hidden = true; },
      clear() { $('#st-fx').replaceChildren(); stage.classList.remove('suspense', 'slow'); sounds.hush(); sounds.duck(1); },
    };
  };
})();
