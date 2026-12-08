// Renovations and installed upgrades drawn over floor.svg (same 1000 × 565 box). Every group is hidden
// until the floor's data-reno or data-props attribute names it, so the café visibly changes through
// the campaign. style.css holds the show and hide rules.
const ink = 'stroke="#493343" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const thin = 'stroke="#493343" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';

// Windows on the back wall, cut out of the wallpaper.
const windows = 'M85 95V43q0-27 34-27h63q34 0 34 27v52Zm251 0V40q0-24 33-24h49q32 0 32 24v55Zm250 0V40q0-24 32-24h54q31 0 31 24v55Zm239 0V42q0-26 34-26h54q32 0 32 26v53Z';

const art = `
<defs>
  <pattern id="paper-grand" width="28" height="28" patternUnits="userSpaceOnUse">
    <path fill="#7b3550" d="M0 0h28v28H0z"/>
    <path fill="#8e4560" d="M0 0h14v28H0z"/>
    <path d="M14 8q4 3 0 9-4-6 0-9Z" fill="#e9b770" opacity=".75"/>
  </pattern>
  <pattern id="stars-sky" width="60" height="22" patternUnits="userSpaceOnUse">
    <path fill="#2b2c57" d="M0 0h60v22H0z"/>
    <circle cx="9" cy="6" r="1.6" fill="#fff6c9"/><circle cx="31" cy="14" r="1.1" fill="#fff6c9"/>
    <circle cx="48" cy="5" r="1.3" fill="#ffe08a"/><circle cx="22" cy="18" r=".9" fill="#fff"/>
  </pattern>
  <pattern id="planks" width="120" height="16" patternUnits="userSpaceOnUse">
    <path fill="#b98558" d="M0 0h120v16H0z"/><path d="M0 15h120M70 0v16" stroke="#7c5139" stroke-width="2"/>
  </pattern>
</defs>

<!-- Chapter 6: the grand refit — wallpaper and a brass sign on the counter. -->
<g class="reno-grand">
  <path d="M0 0h1000v100H0Z${windows}" fill="url(#paper-grand)" fill-rule="evenodd" opacity=".92"/>
  <path d="M0 98h1000" stroke="#e9b770" stroke-width="4"/>
  <g ${ink}>
    <path d="M422 138h156v26H422Z" fill="#e2b45c"/>
    <path d="M428 143h144v16H428Z" fill="#f2cf7a" stroke="#b58233" stroke-width="2"/>
  </g>
  <text x="500" y="156" text-anchor="middle" font-size="14" font-weight="800" letter-spacing="3" fill="#6b3d1f" font-family="Georgia,serif">OSCAR’S</text>
</g>

<!-- Before shift 3 the back kitchen and dining room are still being fixed up. -->
<g class="reno-pre-kitchen">
  <g ${ink}>
    <path d="M576 20h132v95H576Z" fill="#3d2f3b" opacity=".55"/>
    <path d="M572 34l140 16v15L572 49Z" fill="url(#planks)"/>
    <path d="M572 74l140-12v15L572 89Z" fill="url(#planks)"/>
    <path d="M588 96h108v22H588Z" fill="#fff1d6"/>
  </g>
  <text x="642" y="112" text-anchor="middle" font-size="13" font-weight="800" fill="#7b3a4c" font-family="system-ui,sans-serif">BACK SOON</text>
  <g ${ink}>
    <path d="M630 452q-6 50 20 64h200q24-16 18-64q-118-50-238 0Z" fill="#efe3cf"/>
    <path d="M668 470q30 14 64 0m40 14q30 10 58-6" fill="none" stroke="#c5b39b"/>
    <path d="M560 470h46v40h-46Zm322 0h46v40h-46Z" fill="#d6a46f"/>
    <path d="M560 482h46m276 0h46" fill="none" stroke="#9c6c48"/>
  </g>
</g>

<!-- Chapter 2: the regulars’ corner. -->
<g class="reno-regulars">
  <g ${ink}>
    <path d="M14 14h64v40H14Z" fill="#c99566"/>
    <path d="M19 19h54v30H19Z" fill="#e9c296"/>
  </g>
  <g ${thin}>
    <path d="M23 22h18v13H23Z" fill="#fff8e4"/><path d="M45 25h22v14H45Z" fill="#ffe08a"/><path d="M29 38h20v9H29Z" fill="#c9e3d2"/>
    <circle cx="32" cy="22" r="2.5" fill="#d0525f"/><circle cx="56" cy="25" r="2.5" fill="#2e6d62"/>
    <path d="M22 62h48l-4 38H26Z" fill="#7a4a3c"/>
    <path d="M28 58h14v26H28Zm16 2h16v24H44Z" fill="#fff4dc"/>
    <path d="M31 64h8m-8 5h8m8-4h10m-10 5h10" stroke="#8f7a70"/>
  </g>
</g>

<!-- Chapter 3: Wren’s bakery case and bread shelf. -->
<g class="reno-bakery">
  <g ${ink}>
    <path d="M712 24h104v8H712Zm0 34h104v8H712Z" fill="#a86a48"/>
    <ellipse cx="730" cy="18" rx="14" ry="7" fill="#e7a85d"/><ellipse cx="760" cy="17" rx="16" ry="8" fill="#d99448"/>
    <ellipse cx="792" cy="18" rx="13" ry="7" fill="#e7a85d"/>
    <path d="M722 52q10-12 22 0Zm30 0q12-14 26 0Zm32 0q10-12 22 0Z" fill="#f0bf78"/>
  </g>
  <g ${ink}>
    <path d="M458 120h86v-24q0-8-8-8h-70q-8 0-8 8Z" fill="#cfe6e1" opacity=".9"/>
    <path d="M466 112q8-10 16 0Zm22 0q8-10 16 0Zm22 0q8-10 16 0Z" fill="#e9a45c"/>
  </g>
</g>

<!-- Chapter 4: a cat tree for the fosters and the Home Book photo wall. -->
<g class="reno-annex">
  <g ${ink}>
    <path d="M424 526h12v-78h-12Z" fill="#c9966b"/>
    <path d="M404 448h52v11h-52Zm6 34h40v9h-40Z" fill="#a8637a"/>
    <path d="M410 524h40l4 9h-48Z" fill="#a8637a"/>
    <ellipse cx="430" cy="445" rx="18" ry="5" fill="#d7849a"/>
  </g>
  <g class="home-photos" ${thin}>
    <path d="M462 20h24v20h-24Z" fill="#fff8e4"/><path d="M492 18h26v22h-26Z" fill="#fff8e4"/><path d="M524 20h24v20h-24Z" fill="#fff8e4"/>
    <path d="M462 48h24v20h-24Z" fill="#fff8e4"/><path d="M492 47h26v22h-26Z" fill="#fff8e4"/><path d="M524 48h24v20h-24Z" fill="#fff8e4"/>
    <path d="M466 36l6-7 4 4 3-3 3 6Zm30 1 7-9 5 5 3-3 4 7Zm32-1 6-7 4 4 3-3 3 6ZM466 64l6-7 4 4 3-3 3 6Zm30 1 7-9 5 5 3-3 4 7Zm32-1 6-7 4 4 3-3 3 6Z" fill="#e9a96f" stroke="none"/>
  </g>
</g>

<!-- Chapter 5: festival lights and bunting stay up. -->
<g class="reno-lights">
  <path d="M0 8q125 30 250 4t250 4 250 4 250-4" fill="none" stroke="#5a3a48" stroke-width="2"/>
  <g stroke="#5a3a48" stroke-width="1.5">
    ${Array.from({length: 20}, (_, i) => {
      const x = 25 + i * 50;
      const y = 10 + Math.abs(Math.sin(i * 0.63)) * 12;
      return `<circle cx="${x}" cy="${y.toFixed(1)}" r="5" fill="${['#ffd35c', '#ff9cb9', '#8fd3c3', '#ffb46b'][i % 4]}"/>`;
    }).join('')}
  </g>
  <g ${thin}>
    <path d="M40 112l16 18 16-18Zm80 0 16 18 16-18Zm80 0 16 18 16-18Zm596 0 16 18 16-18Zm80 0 16 18 16-18Zm80 0 16 18 16-18Z" fill="#ff9cb9"/>
  </g>
</g>

<!-- Chapter 7: a skylight strip of night sky. -->
<g class="reno-skylight">
  <path d="M0 0h1000v14H0Z" fill="url(#stars-sky)"/>
  <path d="M0 14h1000" stroke="#c7b3e8" stroke-width="2"/>
</g>

<!-- Chapter 8: Jam’s little pantry door. -->
<g class="reno-pantry">
  <path d="M968 66q-20 0-20 20v14h40V86q0-20-20-20Z" fill="#c9a1ef" opacity=".35"/>
  <g ${ink}>
    <path d="M952 100V84q0-15 16-15t16 15v16Z" fill="#7b5aa6"/>
    <circle cx="977" cy="88" r="2" fill="#ffe08a" stroke="none"/>
  </g>
</g>

<!-- Chapter 9: a woodland garland along the counter. -->
<g class="reno-woodland">
  <path d="M30 104q60 14 120 0t120 0 120 0 120 0 120 0 120 0 120 0 120 0" fill="none" stroke="#6f4b2e" stroke-width="3"/>
  <g ${thin}>
    ${Array.from({length: 16}, (_, i) => {
      const x = 50 + i * 58;
      return i % 2
        ? `<path d="M${x} 108q-9-3-10-12 9 1 10 12Zm0 0q9-3 10-12-9 1-10 12Z" fill="${i % 4 === 1 ? '#d9772f' : '#e3a83b'}"/>`
        : `<g><ellipse cx="${x}" cy="112" rx="6" ry="7" fill="#9c6236"/><path d="M${x - 7} 107q7-7 14 0Z" fill="#6f4b2e"/></g>`;
    }).join('')}
  </g>
</g>

<!-- Chapter 10: the storm porch. -->
<g class="reno-porch">
  <g ${ink}>
    <path d="M598 500h34l-4 44h-26Z" fill="#4f6f8f"/>
    <path d="M606 500l-6-38m14 38 4-44m8 44 10-34" fill="none"/>
    <path d="M590 462q10-14 20 0Zm16-6q10-14 20 0Zm16 10q10-14 20 0Z" fill="#ff9cb9"/>
  </g>
</g>

<!-- Chapter 11: the tidepool tank and Admiral the crab. -->
<g class="reno-tidepool">
  <g ${ink}>
    <path d="M454 470h78v54h-78Z" fill="#9fd6d0" opacity=".9"/>
    <path d="M454 500q20-8 39 0t39 0v24h-78Z" fill="#e8d3a6"/>
    <path d="M482 510q11-14 22 0Z" fill="#e2644f"/>
    <path d="M478 506l-6-6m36 6 6-6" fill="none" stroke="#e2644f"/>
    <path d="M462 520q4-8 10 0Zm52 0q4-8 10 0Z" fill="#fff1e0"/>
  </g>
</g>

<!-- Chapter 12: balloons tied to the counter for the festival. -->
<g class="reno-balloons">
  ${[[60, 60, '#ff9cb9'], [86, 46, '#ffd35c'], [40, 40, '#8fd3c3'], [920, 52, '#ffb46b'], [946, 38, '#ff9cb9'], [968, 58, '#8fd3c3']].map(([x, y, fill]) =>
    `<path d="M${x} ${y + 18}q${(x < 500 ? 1 : -1) * 6} 30 ${(x < 500 ? 1 : -1) * 2} 52" fill="none" stroke="#5a3a48" stroke-width="1.5"/>
     <ellipse cx="${x}" cy="${y}" rx="13" ry="17" fill="${fill}" ${thin}/>
     <path d="M${x - 5} ${y - 8}q3-5 8-5" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".7"/>`).join('')}
</g>

<!-- Installed upgrades. -->
<g class="prop-tips">
  <g ${ink}><path d="M940 80h24l-2 22h-20Z" fill="#cfe6e1" opacity=".95"/><path d="M938 78h28" fill="none"/></g>
  <circle cx="947" cy="96" r="4" fill="#e9b45a"/><circle cx="955" cy="92" r="4" fill="#f2cf7a"/>
</g>
<g class="prop-beds">
  <g ${ink}>
    <ellipse cx="352" cy="518" rx="28" ry="10" fill="#9fc7b4"/><ellipse cx="352" cy="514" rx="18" ry="5" fill="#e5f1e6"/>
    <ellipse cx="362" cy="470" rx="24" ry="9" fill="#f2c26b"/><ellipse cx="362" cy="466" rx="15" ry="4.5" fill="#fff1d2"/>
  </g>
</g>
<g class="prop-aprons">
  <path d="M712 72h104" stroke="#6f4b2e" stroke-width="3"/>
  <g ${thin}>
    <path d="M726 74h20l4 24h-28Z" fill="#ff9cb9"/><path d="M760 74h20l4 24h-28Z" fill="#8fd3c3"/><path d="M794 74h20l4 24h-28Z" fill="#ffd35c"/>
  </g>
</g>
<g class="prop-recipes">
  <g ${ink}><path d="M296 92l30-6 4 14-30 6Z" fill="#c95d6e"/><path d="M300 96l26-5" fill="none" stroke="#fff1d6"/></g>
</g>
<g class="prop-kitchen">
  <g ${ink}><path d="M560 84h22v18h-22Z" fill="#c7794c"/><path d="M556 84h30" fill="none"/></g>
  <path d="M566 78q2-6-1-10m8 10q2-6-1-10" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/>
</g>
<g class="prop-table1">
  <g ${ink}>
    <ellipse cx="540" cy="376" rx="34" ry="12" fill="#f6ce9e"/><path d="M536 386h8v30h-8Z" fill="#ac675e"/>
    <path d="M522 418h36" fill="none"/>
  </g>
</g>
<g class="prop-table2">
  <g ${ink}>
    <ellipse cx="938" cy="398" rx="34" ry="12" fill="#f6ce9e"/><path d="M934 408h8v30h-8Z" fill="#ac675e"/>
    <path d="M920 440h36" fill="none"/>
  </g>
</g>
<g class="prop-annex">
  <g ${ink}>
    <path d="M392 372h46v30h-46Z" fill="#d7849a"/><path d="M404 402v-13q11-10 22 0v13Z" fill="#5b3a4a"/>
  </g>
</g>
<g class="prop-specials">
  <g ${ink}>
    <path d="M958 306l-8 56m34-56 8 56" fill="none"/>
    <path d="M950 300h40v38h-40Z" fill="#2f4a42"/>
  </g>
  <path d="M956 311h26m-26 9h18m-18 9h22" stroke="#fff3d8" stroke-width="2" stroke-linecap="round"/>
</g>
<g class="prop-rescue">
  <g ${ink}><path d="M950 14h40v44h-40Z" fill="#fff4dc"/></g>
  <path d="M970 44q-12-8-8-16 4-5 8 1 4-6 8-1 4 8-8 16Z" fill="#d0525f"/>
</g>
<g class="prop-intercom">
  <g ${ink}><path d="M228 22h22v30h-22Z" fill="#6c6f7e"/></g>
  <circle cx="239" cy="32" r="5" fill="#2f3040"/><circle cx="239" cy="45" r="2" fill="#8fd3c3"/>
</g>
<g class="prop-trays">
  <g ${ink}><ellipse cx="806" cy="98" rx="22" ry="5" fill="#d9dde6"/><ellipse cx="806" cy="92" rx="22" ry="5" fill="#eef0f5"/></g>
</g>
<g class="prop-signal">
  <path d="M311 0v20" stroke="#5a3a48" stroke-width="2"/>
  <g ${ink}><path d="M302 20h18l-2 22h-14Z" fill="#8fd3c3"/></g>
  <circle cx="311" cy="31" r="12" fill="#bff5e8" opacity=".35"/>
</g>
<g class="prop-pastry">
  <g ${ink}>
    <path d="M462 410h66v34h-66Z" fill="#f2c9d6"/><path d="M458 404h74v8h-74Z" fill="#c95d6e"/>
    <circle cx="474" cy="450" r="7" fill="#6f4b2e"/><circle cx="516" cy="450" r="7" fill="#6f4b2e"/>
    <path d="M470 404q6-12 14 0Zm18 0q6-12 14 0Zm18 0q6-12 14 0Z" fill="#f0bf78"/>
  </g>
</g>
`;

export const cafeArt = `<svg class="cafe-art" viewBox="0 0 1000 565" preserveAspectRatio="none" aria-hidden="true">${art}</svg>`;

// Which upgrade props to show, from the owned upgrade ids.
export function cafeProps(owned) {
  const rank = id => owned.filter(item => item === id).length;
  return [
    rank(2) && 'tips', rank(1) && 'beds', rank(3) && 'aprons', rank(4) && 'recipes', rank(5) && 'kitchen',
    rank(6) && 'table1', rank(6) > 1 && 'table2', rank(7) && 'annex', rank(8) && 'specials', rank(9) && 'rescue',
    rank(10) && 'intercom', rank(11) && 'trays', rank(12) && 'signal', rank(13) && 'pastry',
  ].filter(Boolean);
}
