'use strict';
/* ============================================================
   CountLab — venue art layer
   Builds the shared first-person casino world for every tab:
   room backdrop, midground people, foreground rail props.
   Pure original SVG/CSS art, no external assets.
   ============================================================ */
(function () {
  let uid = 0;
  const VENUE = {
    blackjack: { wallA: '#2a1a11', wallB: '#120b08', drape: '#0e2a20', drapeHi: '#1b4a38', accent: '#d9b262', dealer: '#15161a' },
    baccarat: { wallA: '#2d2016', wallB: '#130d09', drape: '#10202f', drapeHi: '#1e3a52', accent: '#e0bd7a', dealer: '#131318' },
    craps: { wallA: '#2b1a12', wallB: '#120b08', drape: '#251016', drapeHi: '#4a1c28', accent: '#e2b86a', dealer: '#3a1018' },
    roulette: { wallA: '#2e2015', wallB: '#130d09', drape: '#0f2a20', drapeHi: '#1b4c38', accent: '#e3bf78', dealer: '#14151a' },
    threecard: { wallA: '#281a12', wallB: '#110b08', drape: '#0e2a20', drapeHi: '#1a4634', accent: '#deb96f', dealer: '#141419' },
    slots: { wallA: '#100b1c', wallB: '#05040a', drape: '#1b0f2e', drapeHi: '#3c1a5c', accent: '#e58cff', dealer: '#15101e' },
    videopoker: { wallA: '#211711', wallB: '#0c0908', drape: '#1b1624', drapeHi: '#30284a', accent: '#e5bf75', dealer: '#15141a' },
    floor: { wallA: '#241811', wallB: '#0b0707', drape: '#241016', drapeHi: '#4a1d2a', accent: '#e3bd74', dealer: '#141419' },
    salon: { wallA: '#251a12', wallB: '#0c0807', drape: '#0f2a20', drapeHi: '#1b4835', accent: '#e2bd74', dealer: '#141419' }
  };

  function roomSvg(kind) {
    const p = VENUE[kind] || VENUE.blackjack;
    const id = 'vr' + (++uid);
    const isNeon = kind === 'slots';
    const isLounge = kind === 'videopoker';
    return `
<svg class="v-svg v-room-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="${id}wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.wallA}"/><stop offset=".55" stop-color="${p.wallB}"/><stop offset="1" stop-color="#070505"/>
    </linearGradient>
    <linearGradient id="${id}drape" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.drapeHi}"/><stop offset=".4" stop-color="${p.drape}"/><stop offset="1" stop-color="#050404"/>
    </linearGradient>
    <radialGradient id="${id}warm" cx=".5" cy=".28" r=".62">
      <stop offset="0" stop-color="#ffd28a" stop-opacity=".52"/><stop offset=".4" stop-color="#e89b46" stop-opacity=".16"/><stop offset="1" stop-color="#e89b46" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id}sconce" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#fff0c4" stop-opacity=".95"/><stop offset=".28" stop-color="#ffc46e" stop-opacity=".45"/><stop offset="1" stop-color="#ffb050" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id}brass" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f7e0a4"/><stop offset=".45" stop-color="#c99a45"/><stop offset="1" stop-color="#6d4a1d"/>
    </linearGradient>
    <linearGradient id="${id}neon" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff5cd6"/><stop offset=".5" stop-color="#9a4dff"/><stop offset="1" stop-color="#35d6ff"/>
    </linearGradient>
    <pattern id="${id}wallpaper" width="56" height="72" patternUnits="userSpaceOnUse">
      <path d="M28 6 L48 36 L28 66 L8 36 Z" fill="none" stroke="#ffffff" stroke-opacity=".035" stroke-width="1.4"/>
      <circle cx="28" cy="36" r="4" fill="#ffffff" fill-opacity=".022"/>
    </pattern>
    <filter id="${id}blur"><feGaussianBlur stdDeviation="7"/></filter>
    <filter id="${id}blurSm"><feGaussianBlur stdDeviation="2"/></filter>
  </defs>
  <rect width="1600" height="900" fill="url(#${id}wall)"/>
  <rect width="1600" height="900" fill="url(#${id}wallpaper)"/>
  ${isNeon ? `
  <rect x="0" y="0" width="1600" height="120" fill="#06040d"/>
  <rect x="0" y="120" width="1600" height="4" fill="url(#${id}neon)" opacity=".55"/>
  <g opacity=".55" filter="url(#${id}blur)">
    <ellipse cx="260" cy="420" rx="170" ry="170" fill="#8a2dff" opacity=".5"/>
    <ellipse cx="1360" cy="360" rx="190" ry="190" fill="#ff2ea6" opacity=".38"/>
    <ellipse cx="1080" cy="690" rx="230" ry="150" fill="#1e8cff" opacity=".3"/>
    <ellipse cx="520" cy="700" rx="200" ry="140" fill="#ff4fd8" opacity=".25"/>
  </g>
  <g opacity=".65">
    <rect x="20" y="200" width="250" height="520" rx="18" fill="#120c1e" stroke="#4d2b76" stroke-width="3"/>
    <rect x="52" y="240" width="186" height="210" rx="10" fill="#2a1052"/>
    <rect x="52" y="470" width="186" height="90" rx="8" fill="#1b0c36"/>
    <rect x="1330" y="180" width="250" height="540" rx="18" fill="#170b1f" stroke="#7a2a7c" stroke-width="3"/>
    <rect x="1362" y="220" width="186" height="220" rx="10" fill="#3a124e"/>
    <rect x="1362" y="460" width="186" height="90" rx="8" fill="#240c38"/>
  </g>
  <g filter="url(#${id}blurSm)">
    ${bokeh(120, 320, 14, '#ff58b8', .5)}${bokeh(250, 520, 20, '#a452ff', .45)}${bokeh(400, 250, 11, '#ffd27a', .45)}
    ${bokeh(1180, 280, 16, '#ff4fc8', .45)}${bokeh(1450, 480, 22, '#8b5cff', .5)}${bokeh(980, 200, 12, '#5ad8ff', .4)}
    ${bokeh(600, 560, 16, '#ff79d8', .28)}${bokeh(1050, 560, 14, '#6bc8ff', .28)}
  </g>
  ` : `
  <rect x="0" y="0" width="1600" height="46" fill="#0a0706"/>
  <rect x="0" y="44" width="1600" height="8" fill="url(#${id}brass)" opacity=".42"/>
  <rect x="0" y="52" width="1600" height="4" fill="#050404" opacity=".8"/>
  <!-- wall panels -->
  <g fill="none" stroke="#000" stroke-opacity=".55" stroke-width="3">
    <rect x="36" y="96" width="208" height="330" rx="4"/><rect x="300" y="96" width="230" height="330" rx="4"/>
    <rect x="590" y="96" width="420" height="330" rx="4"/>
    <rect x="1070" y="96" width="230" height="330" rx="4"/><rect x="1356" y="96" width="208" height="330" rx="4"/>
  </g>
  <g fill="none" stroke="#ffffff" stroke-opacity=".07" stroke-width="1.5">
    <rect x="40" y="100" width="200" height="322" rx="3"/><rect x="304" y="100" width="222" height="322" rx="3"/>
    <rect x="594" y="100" width="412" height="322" rx="3"/>
    <rect x="1074" y="100" width="222" height="322" rx="3"/><rect x="1360" y="100" width="200" height="322" rx="3"/>
  </g>
  <rect x="0" y="418" width="1600" height="14" fill="#0a0706" opacity=".7"/>
  <rect x="0" y="412" width="1600" height="7" fill="url(#${id}brass)" opacity=".24"/>
  <!-- framed art -->
  <g opacity=".82">
    <rect x="96" y="138" width="132" height="168" rx="3" fill="#100b08" stroke="url(#${id}brass)" stroke-width="7"/>
    <rect x="112" y="154" width="100" height="136" fill="#1c1510"/>
    <path d="M118 268 Q150 190 176 228 Q196 200 208 244 L208 286 L118 286 Z" fill="#33241a" opacity=".8"/>
    <ellipse cx="158" cy="192" rx="18" ry="18" fill="#8b6a3e" opacity=".45"/>
    <rect x="1372" y="138" width="132" height="168" rx="3" fill="#100b08" stroke="url(#${id}brass)" stroke-width="7"/>
    <rect x="1388" y="154" width="100" height="136" fill="#171310"/>
    <path d="M1394 266 Q1428 198 1456 232 Q1478 204 1482 250 L1482 286 L1394 286 Z" fill="#2b2018" opacity=".8"/>
  </g>
  <!-- velvet drapes -->
  <g>
    <path d="M0 0 L182 0 C168 150 150 280 122 430 C90 540 52 600 0 640 Z" fill="url(#${id}drape)"/>
    <path d="M36 0 C58 150 54 300 26 470 M82 0 C104 160 94 310 62 480 M128 0 C144 150 130 300 100 440" fill="none" stroke="#ffffff" stroke-opacity=".065" stroke-width="10"/>
    <path d="M1600 0 L1418 0 C1432 150 1450 280 1478 430 C1510 540 1548 600 1600 640 Z" fill="url(#${id}drape)"/>
    <path d="M1564 0 C1542 150 1546 300 1574 470 M1518 0 C1496 160 1506 310 1538 480 M1472 0 C1456 150 1470 300 1500 440" fill="none" stroke="#ffffff" stroke-opacity=".065" stroke-width="10"/>
    <path d="M0 610 Q70 570 128 440 L146 452 Q86 596 0 654 Z" fill="url(#${id}brass)" opacity=".4"/>
    <path d="M1600 610 Q1530 570 1472 440 L1454 452 Q1514 596 1600 654 Z" fill="url(#${id}brass)" opacity=".4"/>
  </g>
  <!-- sconces -->
  <g>
    <ellipse cx="470" cy="240" rx="150" ry="170" fill="url(#${id}sconce)" opacity=".72"/>
    <rect x="465" y="222" width="10" height="52" rx="4" fill="url(#${id}brass)"/>
    <path d="M438 224 Q470 190 502 224 L494 248 Q470 228 446 248 Z" fill="#ffe7b0"/>
    <ellipse cx="1130" cy="240" rx="150" ry="170" fill="url(#${id}sconce)" opacity=".72"/>
    <rect x="1125" y="222" width="10" height="52" rx="4" fill="url(#${id}brass)"/>
    <path d="M1098 224 Q1130 190 1162 224 L1154 248 Q1130 228 1106 248 Z" fill="#ffe7b0"/>
  </g>
  <!-- chandelier + warm pool -->
  <ellipse cx="800" cy="60" rx="560" ry="320" fill="url(#${id}warm)"/>
  <g>
    <line x1="800" y1="0" x2="800" y2="58" stroke="#c69a4c" stroke-width="5"/>
    <path d="M800 62 C730 62 690 96 650 116 M800 62 C870 62 910 96 950 116 M800 62 C768 82 748 98 728 122 M800 62 C832 82 852 98 872 122" fill="none" stroke="url(#${id}brass)" stroke-width="5" stroke-linecap="round"/>
    <g fill="#ffe9b8">
      <circle cx="650" cy="116" r="7"/><circle cx="728" cy="122" r="6"/><circle cx="800" cy="86" r="8"/><circle cx="872" cy="122" r="6"/><circle cx="950" cy="116" r="7"/>
    </g>
    <g fill="#ffd98c" opacity=".85">
      <path d="M644 126 l6 20 l6 -20 Z"/><path d="M722 132 l6 18 l6 -18 Z"/><path d="M794 94 l6 18 l6 -18 Z"/><path d="M866 132 l6 18 l6 -18 Z"/><path d="M944 126 l6 20 l6 -20 Z"/>
    </g>
    <g fill="#fff4d4" opacity=".8">
      <circle cx="676" cy="150" r="3"/><circle cx="712" cy="168" r="2.4"/><circle cx="754" cy="148" r="2.8"/><circle cx="838" cy="164" r="2.6"/><circle cx="886" cy="148" r="3"/><circle cx="926" cy="162" r="2.4"/>
    </g>
  </g>
  <g filter="url(#${id}blurSm)" opacity=".8">
    ${bokeh(210, 300, 15, '#ffd085', .38)}${bokeh(360, 200, 9, '#ffdca0', .32)}${bokeh(1240, 210, 11, '#ffdca0', .3)}${bokeh(1410, 330, 16, '#ffc370', .32)}
  </g>
  `}
  <!-- cinematic haze + vignette -->
  <rect width="1600" height="900" fill="url(#${id}warm)" opacity=".32"/>
  <rect width="1600" height="900" fill="none"/>
  <radialGradient id="${id}vig" cx=".5" cy=".42" r=".78">
    <stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset=".82" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity=".88"/>
  </radialGradient>
  <rect width="1600" height="900" fill="url(#${id}vig)"/>
</svg>`;
  }

  function bokeh(x, y, r, color, op) {
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${op}"/>`;
  }

  function peopleSvg(kind) {
    const p = VENUE[kind] || VENUE.blackjack;
    const id = 'vp' + (++uid);
    const vest = p.dealer;
    const isSlots = kind === 'slots';
    const showDealer = !isSlots && kind !== 'videopoker';
    const showPatrons = showDealer;
    return `
<svg class="v-svg v-people-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="${id}suit" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2a2b32"/><stop offset=".5" stop-color="#15161b"/><stop offset="1" stop-color="#08080b"/>
    </linearGradient>
    <linearGradient id="${id}vest" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${vest}"/><stop offset="1" stop-color="#060608"/>
    </linearGradient>
    <linearGradient id="${id}shirt" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6f0e4"/><stop offset=".7" stop-color="#cfc5b4"/><stop offset="1" stop-color="#8d8374"/>
    </linearGradient>
    <radialGradient id="${id}skin" cx=".4" cy=".28" r=".9">
      <stop offset="0" stop-color="#d9a780"/><stop offset=".45" stop-color="#a97550"/><stop offset=".82" stop-color="#6a4530"/><stop offset="1" stop-color="#3a2418"/>
    </radialGradient>
    <linearGradient id="${id}skin2" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#8a5f42"/><stop offset=".6" stop-color="#4a3021"/><stop offset="1" stop-color="#1e130d"/>
    </linearGradient>
    <linearGradient id="${id}rim" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffcf89" stop-opacity=".75"/><stop offset=".35" stop-color="#ffb45e" stop-opacity=".15"/><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#ffcf89" stop-opacity=".5"/>
    </linearGradient>
    <linearGradient id="${id}hair" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3a2519"/><stop offset="1" stop-color="#0c0705"/>
    </linearGradient>
    <filter id="${id}soft"><feGaussianBlur stdDeviation="3.2"/></filter>
    <filter id="${id}softer"><feGaussianBlur stdDeviation="6.4"/></filter>
    <filter id="${id}dealerSoft"><feGaussianBlur stdDeviation="1.15"/></filter>
    <linearGradient id="${id}shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".85"/>
    </linearGradient>
  </defs>
  <g transform="translate(0 -105)">
  ${showPatrons ? `
  <!-- left patron -->
  <g filter="url(#${id}soft)" opacity=".96">
    <path d="M52 640 C60 512 132 440 208 434 C292 428 356 496 372 640 Z" fill="url(#${id}suit)"/>
    <path d="M150 448 C164 420 184 404 214 402 L250 424 L242 462 L200 486 L160 476 Z" fill="url(#${id}skin2)"/>
    <ellipse cx="210" cy="368" rx="50" ry="62" fill="#4a3021"/>
    <path d="M162 356 C158 310 186 288 216 290 C250 292 268 320 262 366 C250 334 232 320 206 320 C184 320 170 332 162 356 Z" fill="#120c09"/>
    <path d="M250 316 C267 332 270 366 262 394" fill="none" stroke="#ffc978" stroke-width="3" opacity=".5"/>
    <path d="M120 640 C126 540 162 478 204 464 C240 472 270 520 284 640 Z" fill="#1a1b21"/>
    <ellipse cx="126" cy="590" rx="40" ry="24" fill="#5c3c29" transform="rotate(-18 126 590)" opacity=".9"/>
    <rect x="86" y="572" width="24" height="52" rx="8" fill="#3a2418" transform="rotate(-22 98 598)"/>
  </g>
  <!-- right patron -->
  <g filter="url(#${id}soft)" opacity=".96">
    <path d="M1236 640 C1252 500 1322 436 1396 432 C1480 428 1548 500 1562 640 Z" fill="#17131a"/>
    <path d="M1330 430 C1344 404 1364 394 1396 392 L1430 410 L1420 451 L1378 474 L1340 462 Z" fill="url(#${id}skin2)"/>
    <ellipse cx="1392" cy="362" rx="47" ry="58" fill="#5a3b28"/>
    <path d="M1340 376 C1328 286 1372 268 1408 272 C1456 278 1474 336 1448 442 C1438 400 1430 356 1404 336 C1380 320 1358 340 1340 376 Z" fill="#1a110c"/>
    <path d="M1440 308 C1454 332 1454 366 1444 396" fill="none" stroke="#ffc978" stroke-width="3" opacity=".55"/>
    <path d="M1318 640 C1328 540 1362 480 1400 466 C1434 480 1458 536 1466 640 Z" fill="#231a24"/>
    <path d="M1434 496 C1478 510 1500 548 1498 590 L1466 604 C1466 566 1450 536 1414 522 Z" fill="#5a3b28" opacity=".85"/>
  </g>
  <!-- far blurred silhouettes -->
  <g filter="url(#${id}softer)" opacity=".5">
    <ellipse cx="470" cy="390" rx="34" ry="42" fill="#0c0a0d"/>
    <path d="M416 520 C420 452 444 430 470 430 C498 430 520 456 524 520 Z" fill="#0b090c"/>
    <ellipse cx="1134" cy="380" rx="32" ry="40" fill="#0c0a0d"/>
    <path d="M1082 512 C1086 446 1108 422 1134 422 C1160 422 1184 448 1188 512 Z" fill="#0b090c"/>
  </g>
  ` : ''}
  ${showDealer ? `
  <!-- dealer behind the table -->
  <g class="v-dealer-figure" filter="url(#${id}dealerSoft)">
    <ellipse cx="800" cy="470" rx="220" ry="26" fill="#000" opacity=".55" filter="url(#${id}soft)"/>
    <path d="M642 520 C650 402 704 330 770 308 L800 338 L830 308 C896 330 950 402 958 520 Z" fill="url(#${id}shirt)"/>
    <path d="M642 520 C650 402 704 330 770 308 L790 350 L774 520 Z" fill="url(#${id}suit)"/>
    <path d="M958 520 C950 402 896 330 830 308 L810 350 L826 520 Z" fill="url(#${id}suit)"/>
    <path d="M770 308 L800 338 L830 308 L814 290 L800 308 L786 290 Z" fill="#fbf6ea"/>
    <path d="M800 330 C784 344 762 350 740 356 C752 370 768 384 778 396 L800 372 Z" fill="url(#${id}vest)"/>
    <path d="M800 330 C816 344 838 350 860 356 C848 370 832 384 822 396 L800 372 Z" fill="url(#${id}vest)"/>
    <path d="M788 360 L772 346 Q764 358 772 370 Z" fill="#5d1622"/>
    <path d="M812 360 L828 346 Q836 358 828 370 Z" fill="#5d1622"/>
    <circle cx="800" cy="360" r="6" fill="#3f0d16"/>
    <circle cx="800" cy="424" r="3" fill="#d9b262"/><circle cx="800" cy="448" r="3" fill="#d9b262"/><circle cx="800" cy="472" r="3" fill="#d9b262"/>
    <rect x="866" y="428" width="38" height="14" rx="3" fill="#d7ae5c" opacity=".85"/>
    <!-- neck -->
    <path d="M772 286 L828 286 L834 330 Q800 352 766 330 Z" fill="#a87351"/>
    <path d="M772 296 Q800 314 828 296 L830 314 Q800 330 770 314 Z" fill="#7d512f" opacity=".55"/>
    <!-- head -->
    <ellipse cx="800" cy="230" rx="51" ry="63" fill="url(#${id}skin)"/>
    <ellipse cx="748" cy="234" rx="8" ry="13" fill="#9a6748"/>
    <ellipse cx="852" cy="234" rx="8" ry="13" fill="#9a6748"/>
    <path d="M748 208 C744 154 772 128 804 130 C844 132 862 166 852 212 C838 182 822 168 798 168 C774 168 758 182 748 208 Z" fill="url(#${id}hair)"/>
    <path d="M760 184 C782 162 822 162 842 186 C822 174 788 174 760 184 Z" fill="#6b4a32" opacity=".5"/>
    <!-- brows / eyes -->
    <path d="M768 220 Q782 214 796 219 M804 219 Q818 214 832 220" stroke="#2c1a11" stroke-width="3.2" fill="none" stroke-linecap="round" opacity=".85"/>
    <ellipse cx="782" cy="232" rx="6.6" ry="3.6" fill="#1f140f" opacity=".9"/>
    <ellipse cx="818" cy="232" rx="6.6" ry="3.6" fill="#1f140f" opacity=".9"/>
    <circle cx="785" cy="230.8" r="1" fill="#ffe6c2" opacity=".55"/>
    <circle cx="821" cy="230.8" r="1" fill="#ffe6c2" opacity=".55"/>
    <!-- nose / mouth / shading -->
    <path d="M800 235 Q794 252 801 257 Q805 259 807 256" stroke="#7c4f33" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".85"/>
    <path d="M784 273 Q800 279 816 273" stroke="#6e342d" stroke-width="2.8" fill="none" stroke-linecap="round"/>
    <path d="M789 278 Q800 283 811 278" stroke="#a45f53" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".55"/>
    <ellipse cx="770" cy="253" rx="10" ry="5" fill="#c9836f" opacity=".2"/>
    <ellipse cx="830" cy="253" rx="10" ry="5" fill="#c9836f" opacity=".2"/>
    <!-- face shading, rim light -->
    <path d="M822 170 C850 192 856 232 844 270 C836 292 820 300 811 296 C832 262 836 214 816 176 Z" fill="#0e0806" opacity=".42" filter="url(#${id}dealerSoft)"/>
    <path d="M756 198 C762 172 780 150 804 144 C788 162 776 184 774 214 Z" fill="#ffe3b4" opacity=".24" filter="url(#${id}dealerSoft)"/>
    <path d="M746 206 C754 154 782 130 808 130 C824 132 838 140 848 154" fill="none" stroke="#ffd693" stroke-width="4" opacity=".5" filter="url(#${id}soft)"/>
    <path d="M646 512 C658 408 706 340 766 314" fill="none" stroke="#ffcf89" stroke-width="5" opacity=".28" filter="url(#${id}soft)"/>
  </g>
  ` : ''}
  </g>
  <rect y="620" width="1600" height="280" fill="url(#${id}shade)" opacity=".55"/>
</svg>`;
  }

  function loungeSvg(kind) {
    /* backgrounds for slots / video poker / floor / salon */
    const id = 'vl' + (++uid);
    if (kind === 'slots') {
      return `
<svg class="v-svg v-room-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#130a24"/><stop offset=".55" stop-color="#080512"/><stop offset="1" stop-color="#030206"/></linearGradient>
    <linearGradient id="${id}neon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff4fc8"/><stop offset=".5" stop-color="#8f4dff"/><stop offset="1" stop-color="#2ed4ff"/></linearGradient>
    <filter id="${id}blur"><feGaussianBlur stdDeviation="12"/></filter>
    <filter id="${id}blurSm"><feGaussianBlur stdDeviation="3"/></filter>
  </defs>
  <rect width="1600" height="900" fill="url(#${id}bg)"/>
  <rect x="0" y="136" width="1600" height="3" fill="url(#${id}neon)" opacity=".5"/>
  <g filter="url(#${id}blur)" opacity=".7">
    <circle cx="170" cy="250" r="130" fill="#b03cff"/><circle cx="330" cy="470" r="90" fill="#ff3fbf"/>
    <circle cx="1430" cy="190" r="150" fill="#ff2fa6"/><circle cx="1280" cy="470" r="100" fill="#5b4dff"/>
    <circle cx="880" cy="120" r="110" fill="#29c6ff"/><circle cx="600" cy="160" r="80" fill="#ff5cd6"/>
  </g>
  <!-- side cabinets bokeh -->
  <g filter="url(#${id}blurSm)" opacity=".7">
    <rect x="20" y="150" width="230" height="560" rx="18" fill="#120a20" stroke="#7d33b8" stroke-width="4"/>
    <rect x="50" y="200" width="170" height="200" rx="10" fill="#39156b"/>
    <rect x="50" y="420" width="170" height="60" rx="8" fill="#202046"/>
    <rect x="1350" y="140" width="230" height="580" rx="18" fill="#190a24" stroke="#c53ca0" stroke-width="4"/>
    <rect x="1380" y="190" width="170" height="210" rx="10" fill="#571a6b"/>
    <rect x="1380" y="420" width="170" height="60" rx="8" fill="#28204a"/>
  </g>
  <!-- floor lights -->
  <g opacity=".35" filter="url(#${id}blurSm)">
    ${bokeh(180, 730, 22, '#ff5cd6', .8)}${bokeh(420, 690, 17, '#8a5cff', .8)}${bokeh(1180, 700, 19, '#35d6ff', .7)}${bokeh(1410, 750, 24, '#ff4fc8', .8)}${bokeh(760, 180, 12, '#ffc978', .7)}
  </g>
  <rect width="1600" height="900" fill="#000" opacity=".22"/>
</svg>`;
    }
    if (kind === 'floor') {
      return `
<svg class="v-svg v-room-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="${id}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b110c"/><stop offset=".45" stop-color="#170e0b"/><stop offset=".55" stop-color="#2a1419"/><stop offset="1" stop-color="#0b0607"/></linearGradient>
    <linearGradient id="${id}carpet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c1118"/><stop offset="1" stop-color="#0d0507"/></linearGradient>
    <linearGradient id="${id}gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe4ab"/><stop offset=".5" stop-color="#c89944"/><stop offset="1" stop-color="#6e4a1c"/></linearGradient>
    <linearGradient id="${id}neon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5cd6"/><stop offset=".5" stop-color="#8b5cff"/><stop offset="1" stop-color="#35d6ff"/></linearGradient>
    <radialGradient id="${id}glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffdc9e" stop-opacity=".8"/><stop offset=".4" stop-color="#ffb55c" stop-opacity=".28"/><stop offset="1" stop-color="#ffb55c" stop-opacity="0"/></radialGradient>
    <filter id="${id}blur"><feGaussianBlur stdDeviation="9"/></filter>
    <filter id="${id}blurSm"><feGaussianBlur stdDeviation="3"/></filter>
  </defs>
  <rect width="1600" height="900" fill="url(#${id}sky)"/>
  <!-- ceiling -->
  <path d="M0 0 H1600 L1260 190 H340 Z" fill="#100a08"/>
  <path d="M0 70 H1600 M340 190 H1260" stroke="url(#${id}gold)" stroke-width="4" opacity=".45"/>
  <path d="M340 190 L1260 190 L1600 900 H0 Z" fill="url(#${id}carpet)"/>
  <!-- aisle carpet -->
  <path d="M730 190 L870 190 L1060 900 L540 900 Z" fill="#3a141c"/>
  <path d="M750 190 L850 190 L990 900 L610 900 Z" fill="none" stroke="url(#${id}gold)" stroke-width="4" opacity=".45"/>
  <path d="M730 190 L700 900 M870 190 L900 900" stroke="#d6a24c" stroke-width="2" opacity=".22"/>
  <!-- left tables -->
  <g>
    <path d="M70 470 Q290 390 520 470 L570 590 Q300 650 40 590 Z" fill="#0d3a2c" stroke="url(#${id}gold)" stroke-width="6"/>
    <path d="M40 590 Q300 650 570 590 L560 640 Q300 704 50 640 Z" fill="#3c2413"/>
    <ellipse cx="300" cy="500" rx="150" ry="55" fill="#1a6b50" opacity=".45"/>
    <g filter="url(#${id}blurSm)" opacity=".9">
      <ellipse cx="180" cy="430" rx="30" ry="38" fill="#080606"/>
      <path d="M120 480 Q180 442 240 480 L250 520 Q180 500 110 520 Z" fill="#100b0b"/>
      <ellipse cx="420" cy="420" rx="28" ry="36" fill="#080606"/>
      <path d="M360 470 Q420 434 480 470 L490 510 Q420 492 350 510 Z" fill="#151010"/>
    </g>
    <path d="M130 380 Q300 320 470 380 L500 440 Q300 390 100 440 Z" fill="#123a2e" stroke="#b98b3c" stroke-width="4" opacity=".72"/>
  </g>
  <!-- right slot banks -->
  <g>
    <rect x="1090" y="300" width="150" height="300" rx="12" fill="#140b20" stroke="#9640c4" stroke-width="3"/>
    <rect x="1114" y="330" width="102" height="150" rx="8" fill="#3a1462"/>
    <rect x="1250" y="280" width="160" height="340" rx="12" fill="#190c26" stroke="#d24aae" stroke-width="3"/>
    <rect x="1276" y="314" width="108" height="170" rx="8" fill="#561b72"/>
    <rect x="1410" y="330" width="150" height="300" rx="12" fill="#120c22" stroke="#5864e6" stroke-width="3"/>
    <rect x="1434" y="360" width="102" height="150" rx="8" fill="#262a7e"/>
    <g filter="url(#${id}blurSm)">
      <circle cx="1165" cy="410" r="42" fill="#ff4fc8" opacity=".35"/>
      <circle cx="1330" cy="400" r="46" fill="#ff5cd6" opacity=".35"/>
      <circle cx="1485" cy="440" r="40" fill="#46c8ff" opacity=".32"/>
    </g>
  </g>
  <!-- distant archway -->
  <path d="M650 330 Q800 170 950 330 L950 470 L650 470 Z" fill="#2a1b12" stroke="url(#${id}gold)" stroke-width="8" opacity=".85"/>
  <path d="M685 340 Q800 220 915 340 L915 460 L685 460 Z" fill="#5a2a1c" opacity=".55"/>
  <ellipse cx="800" cy="250" rx="300" ry="230" fill="url(#${id}glow)" opacity=".55"/>
  <!-- chandeliers -->
  <g>
    <ellipse cx="800" cy="110" rx="300" ry="200" fill="url(#${id}glow)"/>
    <line x1="800" y1="0" x2="800" y2="80" stroke="#c69a4c" stroke-width="5"/>
    <path d="M800 84 C730 84 690 118 650 138 M800 84 C870 84 910 118 950 138" fill="none" stroke="url(#${id}gold)" stroke-width="5"/>
    <g fill="#ffe9b8"><circle cx="650" cy="138" r="7"/><circle cx="725" cy="146" r="6"/><circle cx="800" cy="108" r="8"/><circle cx="875" cy="146" r="6"/><circle cx="950" cy="138" r="7"/></g>
    <ellipse cx="360" cy="90" rx="120" ry="70" fill="url(#${id}glow)" opacity=".8"/>
    <ellipse cx="1240" cy="90" rx="120" ry="70" fill="url(#${id}glow)" opacity=".8"/>
  </g>
  <!-- crowd silhouettes -->
  <g filter="url(#${id}blurSm)" opacity=".75">
    <ellipse cx="560" cy="450" rx="26" ry="34" fill="#070505"/><path d="M506 540 Q560 492 614 540 L620 590 L500 590 Z" fill="#0a0707"/>
    <ellipse cx="1030" cy="440" rx="24" ry="32" fill="#070505"/><path d="M980 526 Q1030 482 1080 526 L1086 574 L976 574 Z" fill="#0a0707"/>
    <ellipse cx="700" cy="400" rx="15" ry="20" fill="#070505"/><path d="M676 448 Q700 424 724 448 L728 480 L672 480 Z" fill="#080606"/>
    <ellipse cx="910" cy="410" rx="15" ry="20" fill="#070505"/><path d="M886 458 Q910 434 934 458 L938 490 L882 490 Z" fill="#080606"/>
  </g>
  <g filter="url(#${id}blurSm)" opacity=".5">
    ${bokeh(200, 300, 16, '#ffd085', .55)}${bokeh(1320, 250, 18, '#ff6ad2', .55)}${bokeh(1450, 390, 14, '#7a7bff', .55)}${bokeh(480, 260, 12, '#ffdca0', .5)}
  </g>
  <radialGradient id="${id}vig" cx=".5" cy=".45" r=".78"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></radialGradient>
  <rect width="1600" height="900" fill="url(#${id}vig)"/>
</svg>`;
    }
    if (kind === 'salon') {
      return `
<svg class="v-svg v-room-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="${id}wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1d14"/><stop offset=".6" stop-color="#140e0a"/><stop offset="1" stop-color="#070505"/></linearGradient>
    <linearGradient id="${id}drape" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b4634"/><stop offset=".5" stop-color="#0c261d"/><stop offset="1" stop-color="#050b08"/></linearGradient>
    <linearGradient id="${id}gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e0a4"/><stop offset=".5" stop-color="#c99a45"/><stop offset="1" stop-color="#6d4a1d"/></linearGradient>
    <radialGradient id="${id}glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe5b0" stop-opacity=".8"/><stop offset=".4" stop-color="#ffb55c" stop-opacity=".3"/><stop offset="1" stop-color="#ffb55c" stop-opacity="0"/></radialGradient>
    <filter id="${id}blur"><feGaussianBlur stdDeviation="10"/></filter>
    <filter id="${id}blurSm"><feGaussianBlur stdDeviation="3"/></filter>
  </defs>
  <rect width="1600" height="900" fill="url(#${id}wall)"/>
  <g fill="none" stroke="#000" stroke-opacity=".55" stroke-width="3">
    <rect x="40" y="120" width="250" height="360" rx="4"/><rect x="340" y="120" width="280" height="360" rx="4"/>
    <rect x="980" y="120" width="280" height="360" rx="4"/><rect x="1310" y="120" width="250" height="360" rx="4"/>
  </g>
  <g fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="1.5">
    <rect x="44" y="124" width="242" height="352" rx="3"/><rect x="344" y="124" width="272" height="352" rx="3"/><rect x="984" y="124" width="272" height="352" rx="3"/><rect x="1314" y="124" width="242" height="352" rx="3"/>
  </g>
  <path d="M0 0 L180 0 C160 200 130 340 80 520 L0 560 Z" fill="url(#${id}drape)"/>
  <path d="M1600 0 L1420 0 C1440 200 1470 340 1520 520 L1600 560 Z" fill="url(#${id}drape)"/>
  <g>
    <rect x="0" y="520" width="1600" height="380" fill="#190d0b" opacity=".55"/>
    <ellipse cx="800" cy="560" rx="420" ry="150" fill="url(#${id}glow)" opacity=".55"/>
  </g>
  <g>
    <ellipse cx="800" cy="150" rx="360" ry="230" fill="url(#${id}glow)" opacity=".85"/>
    <line x1="800" y1="0" x2="800" y2="96" stroke="#c69a4c" stroke-width="5"/>
    <path d="M800 100 C710 100 660 144 610 168 M800 100 C890 100 940 144 990 168 M800 100 C760 130 734 150 706 178 M800 100 C840 130 866 150 894 178" fill="none" stroke="url(#${id}gold)" stroke-width="5" stroke-linecap="round"/>
    <g fill="#ffe9b8"><circle cx="610" cy="168" r="7"/><circle cx="706" cy="178" r="6"/><circle cx="800" cy="112" r="9"/><circle cx="894" cy="178" r="6"/><circle cx="990" cy="168" r="7"/></g>
    <g fill="#ffd98c" opacity=".8"><path d="M604 178 l6 18 l6 -18 Z"/><path d="M700 188 l6 18 l6 -18 Z"/><path d="M794 122 l6 18 l6 -18 Z"/><path d="M888 188 l6 18 l6 -18 Z"/><path d="M984 178 l6 18 l6 -18 Z"/></g>
  </g>
  <!-- round baize table + chairs -->
  <g opacity=".9">
    <ellipse cx="800" cy="690" rx="330" ry="110" fill="#0d3a2c" stroke="url(#${id}gold)" stroke-width="7"/>
    <ellipse cx="800" cy="678" rx="290" ry="88" fill="#14513e" opacity=".65"/>
    <path d="M470 690 Q800 810 1130 690 L1130 760 Q800 890 470 760 Z" fill="#2a180e"/>
    <g fill="#0c0a0b"><ellipse cx="520" cy="620" rx="46" ry="60"/><path d="M430 740 Q520 650 610 740 L620 860 L420 860 Z"/></g>
    <g fill="#0c0a0b"><ellipse cx="1080" cy="620" rx="46" ry="60"/><path d="M990 740 Q1080 650 1170 740 L1180 860 L980 860 Z"/></g>
  </g>
  <g filter="url(#${id}blurSm)" opacity=".65">
    ${bokeh(280, 300, 16, '#ffd085', .5)}${bokeh(1350, 280, 18, '#ffd085', .48)}${bokeh(420, 420, 10, '#ffc978', .45)}${bokeh(1180, 440, 12, '#ffc978', .4)}
  </g>
  <radialGradient id="${id}vig" cx=".5" cy=".45" r=".78"><stop offset=".42" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".88"/></radialGradient>
  <rect width="1600" height="900" fill="url(#${id}vig)"/>
</svg>`;
    }
    /* video poker lounge */
    return `
<svg class="v-svg v-room-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="${id}wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#241912"/><stop offset=".55" stop-color="#0f0a08"/><stop offset="1" stop-color="#060404"/></linearGradient>
    <filter id="${id}blur"><feGaussianBlur stdDeviation="11"/></filter>
    <filter id="${id}blurSm"><feGaussianBlur stdDeviation="3"/></filter>
    <radialGradient id="${id}amber" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd28a" stop-opacity=".7"/><stop offset=".5" stop-color="#ff9c4a" stop-opacity=".2"/><stop offset="1" stop-color="#ff9c4a" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#${id}wall)"/>
  <g fill="none" stroke="#000" stroke-opacity=".55" stroke-width="3">
    <rect x="30" y="100" width="210" height="330" rx="4"/><rect x="280" y="100" width="230" height="330" rx="4"/><rect x="1090" y="100" width="230" height="330" rx="4"/><rect x="1360" y="100" width="210" height="330" rx="4"/>
  </g>
  <rect x="0" y="0" width="1600" height="44" fill="#0a0706"/>
  <rect x="0" y="42" width="1600" height="7" fill="#c99a45" opacity=".3"/>
  <!-- blurred neighbor machines -->
  <g filter="url(#${id}blurSm)" opacity=".72">
    <rect x="40" y="330" width="220" height="430" rx="16" fill="#131018" stroke="#6d4a2d" stroke-width="4"/>
    <rect x="70" y="370" width="160" height="190" rx="8" fill="#1f3f6e"/>
    <rect x="1340" y="330" width="220" height="430" rx="16" fill="#131018" stroke="#6d4a2d" stroke-width="4"/>
    <rect x="1370" y="370" width="160" height="190" rx="8" fill="#5a2230"/>
    <circle cx="150" cy="410" r="58" fill="#4a8dff" opacity=".22"/>
    <circle cx="1450" cy="410" r="58" fill="#ff6b6b" opacity=".2"/>
  </g>
  <!-- warm bokeh -->
  <g filter="url(#${id}blurSm)" opacity=".75">
    ${bokeh(310, 280, 18, '#ffd085', .55)}${bokeh(430, 200, 11, '#ffdca0', .45)}${bokeh(1180, 240, 14, '#ffd085', .5)}${bokeh(1310, 320, 20, '#ffb45e', .45)}${bokeh(760, 140, 16, '#ffe0a8', .5)}${bokeh(880, 190, 10, '#ffd085', .45)}
  </g>
  <ellipse cx="800" cy="120" rx="420" ry="240" fill="url(#${id}amber)" opacity=".5"/>
  <radialGradient id="${id}vig" cx=".5" cy=".42" r=".78"><stop offset=".42" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".86"/></radialGradient>
  <rect width="1600" height="900" fill="url(#${id}vig)"/>
</svg>`;
  }

  function fgHTML(kind) {
    const isMachine = kind === 'slots' || kind === 'videopoker';
    if (isMachine) {
      return `<div class="venue-fg venue-fg-machine" aria-hidden="true">
        <svg class="v-hand-svg" viewBox="0 0 420 260" aria-hidden="true">
          <defs>
            <linearGradient id="vhand${++uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9a077"/><stop offset=".5" stop-color="#a06f4d"/><stop offset="1" stop-color="#5c3a26"/></linearGradient>
            <linearGradient id="vsleeve${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9e4da"/><stop offset=".55" stop-color="#b9b2a4"/><stop offset="1" stop-color="#6f6a60"/></linearGradient>
          </defs>
          <path d="M300 260 C330 210 370 176 420 160 L420 260 Z" fill="url(#vsleeve${uid})"/>
          <path d="M226 250 C196 222 166 186 146 152 C136 134 120 132 112 146 C104 160 112 178 126 196 C96 178 74 162 58 148 C44 136 26 142 26 158 C26 174 44 190 72 212 C110 240 156 256 200 260 Z" fill="url(#vhand${uid})"/>
          <path d="M150 168 C172 186 198 208 230 228" fill="none" stroke="#6e452d" stroke-width="4" opacity=".5" stroke-linecap="round"/>
          <path d="M110 196 C134 214 160 230 190 242" fill="none" stroke="#6e452d" stroke-width="3.4" opacity=".45" stroke-linecap="round"/>
          <ellipse cx="62" cy="164" rx="7" ry="5" fill="none" stroke="#f0d48a" stroke-width="3.6"/>
        </svg>
      </div>`;
    }
    const chipRow = (n) => Array.from({ length: n }, (_, i) => `<i style="--i:${i}"></i>`).join('');
    return `<div class="venue-fg" aria-hidden="true">
      <div class="v-stack v-stack-l"><span class="c-red">${chipRow(9)}</span><span class="c-green">${chipRow(14)}</span><span class="c-black">${chipRow(7)}</span></div>
      <div class="v-stack v-stack-r"><span class="c-blue">${chipRow(6)}</span><span class="c-gold">${chipRow(11)}</span><span class="c-red">${chipRow(4)}</span></div>
    </div>`;
  }

  function wrap(cls, html) {
    const d = document.createElement('div');
    d.className = cls;
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML = html;
    return d;
  }

  function addTableScene(host, kind, opts) {
    if (!host || host.dataset.venueScene) return;
    host.dataset.venueScene = kind;
    host.classList.add('has-venue-scene');
    const o = opts || {};
    const bg = wrap('venue-bg venue-room-bg', roomSvg(kind));
    const people = wrap('venue-people', peopleSvg(kind));
    if (o.inside) {
      host.insertBefore(bg, host.firstChild);
      host.insertBefore(people, bg.nextSibling);
    } else {
      host.insertBefore(people, host.firstChild);
      host.insertBefore(bg, host.firstChild);
    }
    const fg = wrap('venue-fg-wrap', fgHTML(kind));
    host.appendChild(fg);
  }

  function addBackdropScene(host, kind) {
    if (!host || host.dataset.venueScene) return;
    host.dataset.venueScene = kind;
    host.classList.add('has-venue-scene');
    const isTable = kind === 'slots' || kind === 'videopoker';
    const svg = (kind === 'slots' || kind === 'videopoker' || kind === 'floor' || kind === 'salon') ? loungeSvg(kind) : roomSvg(kind);
    const bg = wrap('venue-bg', svg);
    host.insertBefore(bg, host.firstChild);
    if (isTable) {
      const fg = wrap('venue-fg-wrap', fgHTML(kind));
      const cab = kind === 'slots' ? host.querySelector('.slot-cabinet') : host.querySelector('.vp-cabinet');
      if (cab) cab.appendChild(fg);
    }
  }

  function init() {
    /* table games */
    const felt = document.getElementById('tableFelt');
    if (felt) {
      const bg = wrap('venue-bg venue-room-bg', roomSvg('blackjack'));
      const people = wrap('venue-people', peopleSvg('blackjack'));
      felt.insertBefore(people, felt.firstChild);
      felt.insertBefore(bg, felt.firstChild);
      const fg = wrap('venue-fg-wrap', fgHTML('blackjack'));
      felt.appendChild(fg);
      felt.classList.add('has-venue-scene');
      felt.dataset.venueScene = 'blackjack';
    }
    addTableScene(document.getElementById('baccMachine'), 'baccarat');
    addTableScene(document.getElementById('bcMachine'), 'craps');
    addTableScene(document.querySelector('#tab-roulette .rou-machine'), 'roulette');
    addTableScene(document.querySelector('#tab-threecard .tcp-machine'), 'threecard');
    addBackdropScene(document.getElementById('slotMachine'), 'slots');
    addBackdropScene(document.querySelector('#tab-videopoker .vp-machine'), 'videopoker');
    addBackdropScene(document.getElementById('tab-casino'), 'floor');
    addBackdropScene(document.getElementById('tab-leaderboard'), 'salon');
    ['tab-learn', 'tab-sprint', 'tab-count', 'tab-truecount'].forEach((id) => {
      addBackdropScene(document.getElementById(id), 'salon');
    });

    /* fix Train dropdown anchoring under the Train button */
    const trainBtn = document.getElementById('navTrain');
    const trainMenu = document.getElementById('trainMenu');
    if (trainBtn && trainMenu) {
      const place = () => {
        const r = trainBtn.getBoundingClientRect();
        const w = Math.min(330, window.innerWidth - 24);
        let left = r.left;
        if (left + w > window.innerWidth - 12) left = Math.max(12, window.innerWidth - 12 - w);
        trainMenu.style.position = 'fixed';
        trainMenu.style.left = left + 'px';
        trainMenu.style.top = (r.bottom + 8) + 'px';
        trainMenu.style.width = w + 'px';
        trainMenu.style.right = 'auto';
        const cx = r.left + r.width / 2 - left;
        trainMenu.style.setProperty('--arrow-x', Math.max(18, Math.min(w - 18, cx)) + 'px');
      };
      trainBtn.addEventListener('click', () => requestAnimationFrame(place));
      window.addEventListener('resize', () => { if (!trainMenu.hidden) place(); });
      window.addEventListener('scroll', () => { if (!trainMenu.hidden) place(); }, true);
      const obs = new MutationObserver(() => { if (!trainMenu.hidden) place(); });
      obs.observe(trainMenu, { attributes: true, attributeFilter: ['hidden'] });
    }

    /* add player-hand accents and rail props */
    document.querySelectorAll('.slot-machine, #tab-videopoker .vp-machine').forEach((m) => {
      m.classList.add('has-foreground-hand');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
