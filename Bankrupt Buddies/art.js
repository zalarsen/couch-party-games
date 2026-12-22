'use strict';
// Card faces for Bankrupt Buddies: DOM only, sized by one font-size so the TV stage card and a gallery can share them.
// window.bankruptArt.card(def, {size: px, back: bool}) -> HTMLElement. def is a sim card view ({name,type,rarity,cost,icon,flavor,text}) or a raw cards.js card.
(() => {
  const TYPES = {
    attack: ['⚔️', 'ATTACK'], defense: ['🛡️', 'DEFENSE'], asset: ['🏦', 'ASSET'], utility: ['🔧', 'UTILITY'], event: ['📰', 'MARKET NEWS'],
  };
  const css = `
.bb-card{--fr:#8b97a8;--rb:#b3202a;--rt:#fff;position:relative;box-sizing:border-box;width:15em;height:22em;font-size:var(--s,20px);display:flex;flex-direction:column;align-items:center;
  padding:.55em .6em .6em;border-radius:1em;background:linear-gradient(#fff8e4,#f3e4bd);color:#1b1a2e;border:.28em solid var(--fr);
  box-shadow:0 .5em 1.4em #000a,inset 0 0 0 .12em #fff8;font-family:ui-rounded,system-ui,sans-serif;text-align:center;overflow:hidden;line-height:1.15}
.bb-card.r-uncommon{--fr:#2fa862}.bb-card.r-rare{--fr:#3b86ea}
.bb-card.r-legendary{--fr:#f2b705;background:linear-gradient(#fff3c2,#f4d36a);box-shadow:0 .5em 1.4em #000a,0 0 1.2em #f2b705aa,inset 0 0 0 .12em #fff8}
.bb-card.r-legendary::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,#fff9 50%,transparent 65%);background-size:250% 100%;animation:bbShine 2.8s linear infinite;pointer-events:none}
@keyframes bbShine{from{background-position:150% 0}to{background-position:-100% 0}}
.bb-card.t-attack{--rb:#b3202a}.bb-card.t-defense{--rb:#1f5fbf}.bb-card.t-asset{--rb:#f2b705;--rt:#1b1200}.bb-card.t-utility{--rb:#6b3fb3}.bb-card.t-event{--rb:#c24e00}
.bb-ribbon{align-self:stretch;margin:-.05em -.2em 0;padding:.22em .4em;background:var(--rb);color:var(--rt);font-weight:900;letter-spacing:.14em;font-size:.72em;border-radius:.5em}
.bb-cost{position:absolute;top:.35em;right:.4em;min-width:2em;padding:.1em .45em;border-radius:99px;background:#1b1a2e;color:#ffe08a;font-weight:900;font-size:.75em;border:.12em solid #ffe08a}
.bb-icon{font-size:4.2em;line-height:1.1;margin:.12em 0 0;filter:drop-shadow(0 .06em .05em #0005)}
.bb-name{margin:.05em 0;font-size:1.05em;font-weight:900;line-height:1.1}
.bb-text{margin:.2em 0;font-size:.82em;font-weight:700;line-height:1.2}
.bb-flavor{margin:auto 0 0;font-size:.72em;font-style:italic;color:#4a4560;line-height:1.2}
.bb-rar{margin-top:.25em;font-size:.55em;letter-spacing:.2em;font-weight:900;color:#4a4560}
.bb-card.back{background:repeating-linear-gradient(45deg,#2b2569 0 .5em,#3a3190 .5em 1em);border-color:#ffd166;justify-content:center}
.bb-card.back .bb-icon{font-size:3em;opacity:.9}
.sc{--rb:#b3202a;position:relative;box-sizing:border-box;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.2em;padding:.4em .5em;
  border-radius:1.2rem;background:linear-gradient(#fff8e4,#f3e4bd);color:#1b1a2e;border:.35rem solid var(--rb);box-shadow:0 .5rem 1.4rem #000a;text-align:center;font-family:ui-rounded,system-ui,sans-serif;line-height:1.05;overflow:hidden}
.sc.t-defense{--rb:#1f5fbf}.sc.t-asset{--rb:#f2b705}.sc.t-utility{--rb:#6b3fb3}.sc.t-event{--rb:#c24e00}
.sc-icon{font-size:7.5rem;line-height:1;filter:drop-shadow(0 .3rem .2rem #0005)}
.sc-name{font-size:1.6rem;font-weight:900}
.sc-short{margin-top:.15em;padding:.05em .45em;border-radius:.5rem;background:var(--rb);color:#fff;font-size:3rem;font-weight:900;text-wrap:balance;white-space:normal;line-height:1.05;max-width:100%;box-sizing:border-box}
.sc.t-asset .sc-short{color:#1b1200}
.sc-cost{position:absolute;top:.4rem;right:.5rem;padding:0 .5em;border-radius:99px;background:#1b1a2e;color:#ffe08a;font-weight:900;font-size:1.3rem}
.sc.small .sc-icon{font-size:5rem}.sc.small .sc-short{}
`;
  function install() {
    if (document.getElementById('bb-art-style')) return;
    const style = document.createElement('style');
    style.id = 'bb-art-style';
    style.textContent = css;
    document.head.append(style);
  }
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const money = n => '$' + Math.round(n).toLocaleString('en-US');

  function card(def, opts = {}) {
    install();
    const root = el('div', 'bb-card');
    if (opts.size) root.style.setProperty('--s', opts.size + 'px');
    if (opts.back || !def) {
      root.classList.add('back');
      root.setAttribute('aria-label', 'Face-down card');
      root.append(el('div', 'bb-icon', '💸'));
      return root;
    }
    const [mark, word] = TYPES[def.type] || TYPES.utility;
    root.classList.add('r-' + (def.rarity || 'common'), 't-' + def.type);
    const text = def.text ?? (window.bankrupt ? window.bankrupt.rulesText(def) : '');
    root.append(el('div', 'bb-ribbon', `${mark} ${word}`));
    if (def.type !== 'event') root.append(el('div', 'bb-cost', def.cost ? money(def.cost) : 'FREE'));
    root.append(el('div', 'bb-icon', def.icon), el('div', 'bb-name', def.name), el('div', 'bb-text', text), el('div', 'bb-flavor', def.flavor || ''),
      el('div', 'bb-rar', (def.rarity || 'common').toUpperCase()));
    root.setAttribute('role', 'img');
    root.setAttribute('aria-label', `${def.name}, ${word.toLowerCase()} card. ${text}`);
    return root;
  }
  // Glanceable TV card: huge icon, name, one short badge. No rules text. def needs {name,type,icon,short,cost}.
  function stageCard(def, small) {
    install();
    const root = el('div', 'sc t-' + def.type + (small ? ' small' : ''));
    if (def.type !== 'event' && def.type !== 'asset' && def.cost) root.append(el('div', 'sc-cost', money(def.cost)));
    root.append(el('div', 'sc-icon', def.icon), el('div', 'sc-name', def.name));
    if (def.short) { const b = el('div', 'sc-short', def.short); const n = def.short.length; b.style.fontSize = n <= 8 ? '3rem' : n <= 13 ? '2.2rem' : n <= 20 ? '1.6rem' : '1.3rem'; root.append(b); }
    root.setAttribute('role', 'img');
    root.setAttribute('aria-label', `${def.name}, ${(TYPES[def.type] || TYPES.utility)[1].toLowerCase()}. ${def.short || ''}`);
    return root;
  }
  window.bankruptArt = {card, stageCard, TYPES};
})();
