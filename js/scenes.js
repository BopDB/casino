'use strict';
/* ============================================================
   CountLab — original cinematic scene painter
   Every backdrop is painted from scratch on a 1600x900 canvas:
   layered lighting, wood, velvet, bokeh, soft-focus figures.
   No photographs or reference images are embedded.
   ============================================================ */
(function () {
  let grainPattern = null;
  function makeGrain(ctx) {
    const c = document.createElement('canvas');
    c.width = c.height = 220;
    const g = c.getContext('2d');
    const img = g.createImageData(220, 220);
    // deterministic film grain so visual snapshots stay stable between runs
    let seed = 0x51a7e1;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return ((seed >>> 0) / 4294967296); };
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 90 + rnd() * 165;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 20 + rnd() * 26;
    }
    g.putImageData(img, 0, 0);
    grainPattern = ctx.createPattern(c, 'repeat');
  }
  function grad(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(s => g.addColorStop(s[0], s[1]));
    return g;
  }
  function glow(ctx, x, y, r, col, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col.replace('ALPHA', a));
    g.addColorStop(0.4, col.replace('ALPHA', a * 0.35));
    g.addColorStop(1, col.replace('ALPHA', 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function bokeh(ctx, pts) {
    pts.forEach(p => {
      ctx.save();
      ctx.filter = 'blur(' + (p[3] || 4) + 'px)';
      ctx.fillStyle = p[2];
      ctx.globalAlpha = p[4] == null ? 0.5 : p[4];
      ctx.beginPath(); ctx.arc(p[0], p[1], p[5] || p[3] * 1.6, 0, 7); ctx.fill();
      ctx.restore();
    });
  }
  function vignette(ctx, strength) {
    const g = ctx.createRadialGradient(800, 380, 180, 800, 450, 980);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.55, 'rgba(0,0,0,' + (strength * 0.25) + ')');
    g.addColorStop(1, 'rgba(0,0,0,' + strength + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1600, 900);
  }
  function grain(ctx) {
    if (!grainPattern) makeGrain(ctx);
    ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = grainPattern; ctx.fillRect(0, 0, 1600, 900); ctx.restore();
  }

  /* ---------- shared venue room ---------- */
  function drawRoom(ctx, theme) {
    const T = {
      emerald: { wallA: '#2a1a11', wallB: '#0e0908', drape: '#0c2a20', drapeHi: '#1a4a37', warm: '#ffcf8d' },
      cobalt: { wallA: '#2d2118', wallB: '#0f0b09', drape: '#101f2d', drapeHi: '#1e3a50', warm: '#ffd49b' },
      oxblood: { wallA: '#2b1912', wallB: '#100908', drape: '#2a1017', drapeHi: '#4c1b26', warm: '#ffc98a' },
      salon: { wallA: '#291c13', wallB: '#0c0807', drape: '#0d281e', drapeHi: '#1a4734', warm: '#ffd291' }
    }[theme] || { wallA: '#2a1a11', wallB: '#0e0908', drape: '#0c2a20', drapeHi: '#1a4a37', warm: '#ffcf8d' };

    ctx.fillStyle = grad(ctx, 0, 0, 0, 900, [[0, T.wallA], [0.58, T.wallB], [1, '#050404']]);
    ctx.fillRect(0, 0, 1600, 900);

    // subtle wall damask
    ctx.save(); ctx.globalAlpha = 0.055;
    for (let x = 0; x < 1600; x += 56) for (let y = 60; y < 470; y += 72) {
      ctx.strokeStyle = '#ffe0b0'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x + 28, y); ctx.lineTo(x + 48, y + 34); ctx.lineTo(x + 28, y + 68); ctx.lineTo(x + 8, y + 34); ctx.closePath(); ctx.stroke();
    }
    ctx.restore();

    // ceiling cove + cornice
    ctx.fillStyle = '#090605'; ctx.fillRect(0, 0, 1600, 54);
    ctx.fillStyle = grad(ctx, 0, 50, 0, 66, [[0, '#d8b065'], [0.5, '#7c5a26'], [1, '#2a1c0b']]);
    ctx.globalAlpha = 0.55; ctx.fillRect(0, 50, 1600, 7); ctx.globalAlpha = 1;

    // panels
    const panels = [[38, 110, 220, 330], [300, 110, 240, 330], [596, 110, 410, 330], [1060, 110, 240, 330], [1342, 110, 220, 330]];
    panels.forEach(p => {
      ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.fillRect(p[0], p[1], p[2], p[3]);
      ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 4; ctx.strokeRect(p[0], p[1], p[2], p[3]);
      ctx.strokeStyle = 'rgba(255,225,180,.1)'; ctx.lineWidth = 1.5; ctx.strokeRect(p[0] + 5, p[1] + 5, p[2] - 10, p[3] - 10);
    });

    // framed art
    drawFrame(ctx, 104, 152, 130, 170);
    drawFrame(ctx, 1360, 150, 136, 176);

    // heavy velvet drapes
    function drape(side) {
      ctx.save();
      if (side === 'right') { ctx.translate(1600, 0); ctx.scale(-1, 1); }
      const g = grad(ctx, 0, 0, 190, 500, [[0, T.drapeHi], [0.35, T.drape], [1, '#050404']]);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(190, 0); ctx.bezierCurveTo(170, 150, 150, 320, 120, 480); ctx.bezierCurveTo(90, 580, 50, 640, 0, 690); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.055)'; ctx.lineWidth = 12;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(36 + i * 42, 0); ctx.bezierCurveTo(50 + i * 38, 160, 40 + i * 30, 320, 16 + i * 24, 480); ctx.stroke(); }
      ctx.strokeStyle = '#c79b4c'; ctx.lineWidth = 7; ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.moveTo(0, 650); ctx.quadraticCurveTo(78, 588, 126, 462); ctx.stroke();
      ctx.restore();
    }
    drape('left'); drape('right');

    // warm sconces
    [[470, 250], [1130, 250]].forEach(([x, y]) => {
      glow(ctx, x, y, 190, 'rgba(255,186,92,ALPHA)', 0.62);
      ctx.fillStyle = '#c9a04f'; ctx.fillRect(x - 5, y - 6, 10, 58);
      ctx.fillStyle = '#ffe6b0'; ctx.beginPath(); ctx.moveTo(x - 31, y - 2); ctx.quadraticCurveTo(x, y - 35, x + 31, y - 2); ctx.lineTo(x + 24, y + 20); ctx.quadraticCurveTo(x, y, x - 24, y + 20); ctx.closePath(); ctx.fill();
      glow(ctx, x, y - 8, 60, 'rgba(255,238,190,ALPHA)', 0.8);
    });

    // chandelier
    ctx.save();
    glow(ctx, 800, 60, 560, 'rgba(255,204,130,ALPHA)', 0.4);
    ctx.strokeStyle = '#b88a3e'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(800, 0); ctx.lineTo(800, 58); ctx.stroke();
    ctx.lineWidth = 4;
    [[-150, 58], [150, 58], [-72, 60], [72, 60]].forEach(([dx, dy]) => {
      ctx.beginPath(); ctx.moveTo(800, 60); ctx.quadraticCurveTo(800 + dx * 0.55, 70 + dy * 0.5, 800 + dx, 118 + dy * 0.8); ctx.stroke();
    });
    [[650, 118], [728, 126], [800, 84], [872, 126], [950, 118]].forEach(([x, y], i) => {
      glow(ctx, x, y, 44, 'rgba(255,235,180,ALPHA)', 0.9);
      ctx.fillStyle = '#fff0c4'; ctx.beginPath(); ctx.arc(x, y, i === 2 ? 8 : 6, 0, 7); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,220,160,.5)';
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ctx.beginPath(); ctx.arc(800 + Math.cos(a) * (40 + (i % 4) * 26), 140 + Math.sin(a) * 30 + (i % 3) * 10, 2.2, 0, 7); ctx.fill(); }
    ctx.restore();

    // far bokeh
    bokeh(ctx, [[230, 300, '#ffd28a', 8, 0.28], [360, 200, '#ffe0aa', 5, 0.22], [1230, 220, '#ffe0aa', 6, 0.22], [1400, 330, '#ffc370', 9, 0.26]]);

    // ambient warm haze
    glow(ctx, 800, 430, 760, 'rgba(255,185,100,ALPHA)', 0.2);
  }

  function drawFrame(ctx, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = '#120c08'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = grad(ctx, x, y, x + w, y + h, [[0, '#f2d9a0'], [0.5, '#b98a3e'], [1, '#6b491d']]);
    ctx.lineWidth = 8; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#1c1510'; ctx.fillRect(x + 14, y + 14, w - 28, h - 28);
    ctx.fillStyle = 'rgba(120,90,50,.4)';
    ctx.beginPath(); ctx.moveTo(x + 18, y + h - 20); ctx.quadraticCurveTo(x + w * 0.45, y + 50, x + w - 18, y + h - 30); ctx.lineTo(x + w - 18, y + h - 18); ctx.lineTo(x + 18, y + h - 18); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ---------- shadowed, soft-focus human figures ---------- */
  function drawPerson(ctx, x, y, s, type, flip) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip ? -s : s, s);
    ctx.filter = type === 'dealer' ? 'blur(2.1px)' : 'blur(3.6px)';
    ctx.globalAlpha = type === 'dealer' ? 0.93 : 0.9;

    if (type === 'dealer') {
      // dark tailored suit, warm rim light, softly shadowed face
      const suit = grad(ctx, 0, 80, 0, 400, [[0, '#222630'], [0.5, '#111319'], [1, '#060608']]);
      const shirt = grad(ctx, 0, 110, 0, 360, [[0, '#ded7c8'], [0.7, '#938a79'], [1, '#4f483c']]);
      // torso
      ctx.fillStyle = shirt;
      ctx.beginPath(); ctx.moveTo(-150, 380); ctx.quadraticCurveTo(-148, 190, -80, 132); ctx.lineTo(0, 176); ctx.lineTo(80, 132); ctx.quadraticCurveTo(148, 190, 150, 380); ctx.closePath(); ctx.fill();
      ctx.fillStyle = suit;
      ctx.beginPath(); ctx.moveTo(-156, 382); ctx.quadraticCurveTo(-146, 196, -78, 134); ctx.lineTo(-30, 216); ctx.lineTo(-12, 382); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(156, 382); ctx.quadraticCurveTo(146, 196, 78, 134); ctx.lineTo(30, 216); ctx.lineTo(12, 382); ctx.closePath(); ctx.fill();
      // shirt collar + bow tie
      ctx.fillStyle = '#eee7d9'; ctx.beginPath(); ctx.moveTo(-44, 128); ctx.lineTo(0, 184); ctx.lineTo(44, 128); ctx.lineTo(28, 112); ctx.lineTo(0, 146); ctx.lineTo(-28, 112); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4b121b';
      ctx.beginPath(); ctx.moveTo(0, 170); ctx.lineTo(-34, 154); ctx.quadraticCurveTo(-44, 170, -34, 186); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, 170); ctx.lineTo(34, 154); ctx.quadraticCurveTo(44, 170, 34, 186); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 170, 9, 0, 7); ctx.fill();
      // brass name badge
      ctx.fillStyle = 'rgba(207,166,86,.75)'; ctx.fillRect(74, 246, 46, 15);
      // neck
      ctx.fillStyle = '#7e5539'; ctx.beginPath(); ctx.moveTo(-30, 74); ctx.lineTo(30, 74); ctx.lineTo(36, 130); ctx.quadraticCurveTo(0, 152, -36, 130); ctx.closePath(); ctx.fill();
      // head silhouette: shadowed, out-of-focus skin — photographic, not a flat mask
      const skin = ctx.createRadialGradient(-16, 16, 4, 0, 46, 92);
      skin.addColorStop(0, '#8b6046'); skin.addColorStop(0.5, '#553627'); skin.addColorStop(1, '#21140e');
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.ellipse(0, 38, 47, 59, 0, 0, 7); ctx.fill();
      // ears
      ctx.fillStyle = '#5f3d2b'; ctx.beginPath(); ctx.ellipse(-47, 44, 8, 12, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(47, 44, 8, 12, 0, 0, 7); ctx.fill();
      // hair
      ctx.fillStyle = '#120c08';
      ctx.beginPath(); ctx.moveTo(-48, 22); ctx.bezierCurveTo(-46, -42, -10, -54, 8, -52); ctx.bezierCurveTo(42, -48, 54, -8, 46, 30); ctx.bezierCurveTo(36, 2, 20, -12, -6, -12); ctx.bezierCurveTo(-26, -12, -40, 2, -48, 22); ctx.closePath(); ctx.fill();
      // soft shadowed eye sockets / cheek plane (out-of-focus, no hard facial lines)
      ctx.fillStyle = 'rgba(14,9,7,.48)';
      ctx.beginPath(); ctx.ellipse(-18, 42, 8, 3, 0.08, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(18, 42, 8, 3, -0.08, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(12,8,6,.32)';
      ctx.beginPath(); ctx.moveTo(-38, 56); ctx.quadraticCurveTo(-18, 70, -2, 52); ctx.quadraticCurveTo(-16, 82, -38, 84); ctx.closePath(); ctx.fill();
      // nose/mouth shadows, heavily softened
      ctx.strokeStyle = 'rgba(24,14,10,.38)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(0, 44); ctx.quadraticCurveTo(-4, 62, 3, 66); ctx.stroke();
      ctx.strokeStyle = 'rgba(32,16,14,.5)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-14, 80); ctx.quadraticCurveTo(0, 86, 14, 80); ctx.stroke();
      ctx.fillStyle = 'rgba(8,5,4,.3)';
      ctx.beginPath(); ctx.ellipse(0, 10, 50, 30, 0, 0, 7); ctx.fill();
      // warm edge rim light
      ctx.strokeStyle = 'rgba(255,214,150,.55)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-42, 0); ctx.quadraticCurveTo(-52, 30, -46, 58); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,204,137,.28)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(-146, 360); ctx.quadraticCurveTo(-134, 200, -68, 140); ctx.stroke();
    } else {
      // seated patron silhouette, dark clothing, warm rim
      const cloth = type === 'woman' ? '#1a141d' : '#15161c';
      const gcloth = grad(ctx, 0, 90, 0, 330, [[0, cloth], [1, '#070709']]);
      ctx.fillStyle = gcloth;
      ctx.beginPath(); ctx.moveTo(-130, 330); ctx.quadraticCurveTo(-128, 160, -62, 108); ctx.lineTo(0, 132); ctx.lineTo(62, 108); ctx.quadraticCurveTo(128, 160, 130, 330); ctx.closePath(); ctx.fill();
      // head, hair, skin shadow
      const skin = ctx.createLinearGradient(-30, 0, 34, 90);
      skin.addColorStop(0, '#8a5c3f'); skin.addColorStop(0.6, '#4a2e20'); skin.addColorStop(1, '#1c110c');
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.ellipse(0, 36, 35, 44, 0, 0, 7); ctx.fill();
      ctx.fillStyle = type === 'woman' ? '#150e0c' : '#110d0b';
      if (type === 'woman') {
        ctx.beginPath(); ctx.ellipse(-8, 24, 44, 50, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.moveTo(22, 14); ctx.quadraticCurveTo(54, 90, 40, 170); ctx.lineTo(10, 150); ctx.quadraticCurveTo(30, 80, 10, 20); ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(-36, 28); ctx.bezierCurveTo(-36, -20, -8, -34, 12, -30); ctx.bezierCurveTo(38, -26, 42, 4, 34, 30); ctx.bezierCurveTo(24, 8, 10, 0, -8, 2); ctx.bezierCurveTo(-22, 4, -30, 14, -36, 28); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,204,140,.4)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(28, 4); ctx.quadraticCurveTo(40, 34, 34, 62); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,190,110,.2)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(114, 320); ctx.quadraticCurveTo(104, 180, 54, 128); ctx.stroke();
    }
    ctx.restore();
  }

  const PREF_KEY = 'countlab_scene_prefs_v2';
  const SCENE_GAMES = {
    'tab-table': { title: 'Blackjack table', playersKey: 'players', playersLabel: 'Seat & felt players (incl. you)', seat: true },
    'tab-baccarat': { title: 'Baccarat table', playersKey: 'players', playersLabel: 'Players at the table (incl. you)', seat: true },
    'tab-roulette': { title: 'Roulette table', playersKey: 'players', playersLabel: 'Players at the table (incl. you)', seat: true },
    'tab-threecard': { title: '3-Card Poker table', playersKey: 'players', playersLabel: 'Players at the table (incl. you)', seat: true },
    'tab-craps': { title: 'Bubble craps floor', playersKey: 'bystanders', playersLabel: 'Passers-by on the floor', seat: false },
    'tab-slots': { title: 'Slot floor', playersKey: 'neighbors', playersLabel: 'Players at nearby machines', seat: false },
    'tab-videopoker': { title: 'Video poker lounge', playersKey: 'neighbors', playersLabel: 'Players at nearby machines', seat: false }
  };
  const DEFAULT_GAME_PREFS = { players: 3, bystanders: 2, neighbors: 2, seat: 'middle', atmosphere: 'standard', seed: 1 };
  let scenePrefs = {};
  try { scenePrefs = JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}; } catch (e) { scenePrefs = {}; }
  function saveScenePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(scenePrefs)); } catch (e) {} }
  function prefsFor(id) {
    const cfg = SCENE_GAMES[id]; if (!cfg) return DEFAULT_GAME_PREFS;
    const p = Object.assign({}, DEFAULT_GAME_PREFS, scenePrefs[id] || {});
    p.players = Math.max(1, Math.min(6, +p.players || 3));
    p.bystanders = Math.max(0, Math.min(4, +p.bystanders || 0));
    p.neighbors = Math.max(0, Math.min(4, +p.neighbors || 0));
    if (!['first', 'middle', 'last'].includes(p.seat)) p.seat = 'middle';
    if (!['quiet', 'standard', 'busy'].includes(p.atmosphere)) p.atmosphere = 'standard';
    return p;
  }
  function seededShuffle(arr, seed) {
    const a = arr.slice(); let s = (seed | 0) || 1;
    for (let i = a.length - 1; i > 0; i--) { s = (Math.imul(s, 1664525) + 1013904223) | 0; const j = (s >>> 0) % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function drawTableScene(ctx, theme, kind, p) {
    p = p || DEFAULT_GAME_PREFS;
    drawRoom(ctx, theme);
    let dy, py, ds, ps;
    if (kind === 'blackjack') { dy = 150; py = 190; ds = 1.0; ps = 1.0; }
    else { dy = 28; py = 40; ds = 0.78; ps = 0.8; }
    const busy = p.atmosphere === 'busy';
    glow(ctx, 800, dy + 90, 320, 'rgba(255,190,110,ALPHA)', busy ? 0.42 : p.atmosphere === 'quiet' ? 0.27 : 0.34);
    // seated patrons around the felt: configurable count + randomized people from seed
    const count = Math.max(0, Math.min(5, (p.players == null ? 3 : p.players) - 1));
    const types = seededShuffle(['man', 'woman', 'man', 'woman', 'man'], p.seed || 1);
    const spots = [
      [215, py, ps, false], [1385, py + 6, ps, true],
      [368, py - 10, ps * 0.9, false], [1232, py - 4, ps * 0.9, true],
      [505, py - 22, ps * 0.8, false]
    ];
    for (let i = 0; i < count; i++) {
      const [x, y, s, flip] = spots[i];
      drawPerson(ctx, x, y, s, types[i % types.length], flip);
    }
    // ambient background life based on atmosphere
    if (busy) {
      drawPerson(ctx, 590, py - 46, ps * 0.55, types[0], false);
      drawPerson(ctx, 1010, py - 46, ps * 0.55, types[1], true);
      drawPerson(ctx, 160, py - 30, ps * 0.6, types[2], false);
      drawPerson(ctx, 1440, py - 30, ps * 0.6, types[3], true);
    }
    // dealer centred behind the felt
    drawPerson(ctx, 800, dy, ds, 'dealer', false);
    // warm table pool
    glow(ctx, 800, 500, 620, 'rgba(255,196,120,ALPHA)', busy ? 0.23 : 0.18);
    vignette(ctx, 0.9);
    grain(ctx);
  }

  function drawSalon(ctx) {
    drawRoom(ctx, 'salon');
    // round baize table in the lower middle
    ctx.save();
    glow(ctx, 800, 620, 500, 'rgba(255,190,110,ALPHA)', 0.22);
    ctx.fillStyle = '#1c0f0a';
    ctx.beginPath(); ctx.ellipse(800, 760, 440, 150, 0, 0, 7); ctx.fill();
    ctx.fillStyle = grad(ctx, 0, 620, 0, 810, [[0, '#17654a'], [0.55, '#0c3f2f'], [1, '#06251b']]);
    ctx.beginPath(); ctx.ellipse(800, 705, 330, 96, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7f5a28'; ctx.lineWidth = 12; ctx.beginPath(); ctx.ellipse(800, 705, 338, 101, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    ctx.beginPath(); ctx.ellipse(800, 660, 200, 38, 0, 0, 7); ctx.fill();
    // empty club chairs
    ctx.filter = 'blur(4px)'; ctx.fillStyle = '#0d0808';
    ctx.beginPath(); ctx.ellipse(470, 640, 56, 72, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(360, 850); ctx.quadraticCurveTo(470, 690, 580, 850); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(1130, 640, 56, 72, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(1020, 850); ctx.quadraticCurveTo(1130, 690, 1240, 850); ctx.closePath(); ctx.fill();
    ctx.restore();
    vignette(ctx, 0.9);
    grain(ctx);
  }

  function drawSlots(ctx, p) {
    p = p || DEFAULT_GAME_PREFS;
    ctx.fillStyle = grad(ctx, 0, 0, 0, 900, [[0, '#1a0b2d'], [0.45, '#0c0617'], [1, '#040207']]);
    ctx.fillRect(0, 0, 1600, 900);
    // ceiling wash + neon cove lines
    glow(ctx, 800, -40, 760, 'rgba(255,110,220,ALPHA)', 0.22);
    glow(ctx, 260, 240, 420, 'rgba(150,60,255,ALPHA)', 0.3);
    glow(ctx, 1340, 220, 420, 'rgba(255,60,180,ALPHA)', 0.26);
    ctx.fillStyle = grad(ctx, 0, 64, 1600, 72, [[0, 'rgba(255,79,200,0)'], [0.22, 'rgba(255,79,200,.55)'], [0.5, 'rgba(126,92,255,.65)'], [0.78, 'rgba(53,214,255,.55)'], [1, 'rgba(255,79,200,0)']]);
    ctx.fillRect(0, 62, 1600, 3);
    // distant slot bank marquees receding into the floor
    const bank = [[50, 240, 190, 520, '#8f37ff', '#ff4fc8'], [300, 285, 170, 470, '#5b48ff', '#35d6ff'], [540, 325, 140, 420, '#a52d9e', '#ff6ad2'], [930, 330, 150, 420, '#3f49d8', '#6ad8ff'], [1160, 285, 180, 470, '#b832a4', '#ff5cd6'], [1390, 240, 180, 520, '#7d33b8', '#ff8ae0']];
    ctx.save(); ctx.filter = 'blur(4px)'; ctx.globalAlpha = 0.78;
    bank.forEach(([x, y, w, h, stroke, glowCol], i) => {
      ctx.fillStyle = '#0d0715'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = stroke; ctx.lineWidth = 4; ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = 'rgba(30,14,52,.95)'; ctx.fillRect(x + 16, y + 34, w - 32, h * 0.36);
      glow(ctx, x + w / 2, y + 34 + h * 0.18, w * 0.5, 'rgba(255,130,230,ALPHA)', 0.22);
      ctx.fillStyle = 'rgba(20,16,40,.95)'; ctx.fillRect(x + 16, y + h * 0.48, w - 32, 46);
      ctx.fillStyle = glowCol; ctx.globalAlpha = 0.5; ctx.fillRect(x + 16, y + 10, w - 32, 5); ctx.globalAlpha = 0.78;
    });
    ctx.restore();
    bokeh(ctx, [
      [170, 260, '#9a3dff', 20, 0.6], [360, 540, '#ff3fbf', 18, 0.5], [610, 175, '#ff5cd6', 16, 0.42],
      [1000, 140, '#35d6ff', 18, 0.42], [1280, 290, '#ff2fa6', 24, 0.55], [1470, 520, '#6b55ff', 18, 0.5],
      [190, 790, '#ff4fc8', 20, 0.45], [500, 720, '#8a5cff', 14, 0.4], [1110, 760, '#35d6ff', 16, 0.36], [1440, 790, '#ff4fc8', 22, 0.5],
      [700, 110, '#ffd27a', 8, 0.4], [880, 90, '#ffd27a', 6, 0.35]
    ]);
    // glossy floor reflections
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.16;
    [[260, 420, 480, 180, '#ff3fbf'], [1340, 400, 480, 180, '#7a5cff']].forEach(([cx, cy, rx, ry, col]) => { const g = ctx.createRadialGradient(cx, 830, 10, cx, 830, rx); g.addColorStop(0, col); g.addColorStop(1, 'transparent'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, 850, rx, 60, 0, 0, 7); ctx.fill(); });
    ctx.restore();
    // neighbours seated at adjacent machines (customizable)
    const nb = Math.max(0, Math.min(4, p.neighbors == null ? 2 : p.neighbors));
    const nt = seededShuffle(['man', 'woman', 'man', 'woman'], p.seed || 1);
    const nspots = [[95, 500, 0.86, false], [1505, 500, 0.86, true], [230, 455, 0.68, false], [1370, 455, 0.68, true]];
    for (let i = 0; i < nb; i++) { const [x, y, s, f] = nspots[i]; drawPerson(ctx, x, y, s, nt[i % nt.length], f); }
    if (p.atmosphere === 'busy') bokeh(ctx, [[430, 620, '#ff5cd6', 12, 0.35], [1170, 640, '#35d6ff', 10, 0.35]]);
    vignette(ctx, 0.82);
    grain(ctx);
  }

  function drawCrapsFloor(ctx, p) {
    p = p || DEFAULT_GAME_PREFS;
    // A standalone modern bubble-craps cabinet sits on the casino floor — no dealer, no table crowd.
    ctx.fillStyle = grad(ctx, 0, 0, 0, 900, [[0, '#100a1d'], [0.45, '#0a0812'], [1, '#040308']]);
    ctx.fillRect(0, 0, 1600, 900);
    ctx.fillStyle = grad(ctx, 0, 64, 1600, 70, [[0, 'rgba(255,150,90,0)'], [0.3, 'rgba(255,180,100,.4)'], [0.5, 'rgba(255,120,200,.45)'], [0.72, 'rgba(110,130,255,.4)'], [1, 'rgba(255,150,90,0)']]);
    ctx.fillRect(0, 66, 1600, 3);
    // blurred slot banks left/right + neon signage
    const bank = [[-20, 210, 250, 620, '#36d6ff', '#5b4dff'], [250, 290, 200, 520, '#8f37ff', '#ff4fc8'], [1320, 270, 230, 550, '#ff4fc8', '#8a4dff'], [1510, 190, 140, 640, '#8f37ff', '#35d6ff']];
    ctx.save(); ctx.filter = 'blur(5px)'; ctx.globalAlpha = 0.72;
    bank.forEach(([x, y, w, h, stroke, gl]) => {
      ctx.fillStyle = '#0c0715'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = stroke; ctx.lineWidth = 4; ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = 'rgba(26,12,46,.95)'; ctx.fillRect(x + 18, y + 36, w - 36, h * 0.34);
      glow(ctx, x + w / 2, y + 36 + h * 0.17, w * 0.45, 'rgba(255,120,220,ALPHA)', 0.25);
      ctx.fillStyle = gl; ctx.globalAlpha = 0.5; ctx.fillRect(x + 18, y + 12, w - 36, 6); ctx.globalAlpha = 0.72;
    });
    ctx.restore();
    // distant bar/lobby lights and bokeh
    glow(ctx, 800, 130, 520, 'rgba(255,198,120,ALPHA)', 0.16);
    bokeh(ctx, [
      [220, 220, '#ffd28a', 16, 0.35], [520, 150, '#ffd28a', 10, 0.3], [1080, 150, '#ffd28a', 12, 0.3], [1380, 240, '#ff5cd6', 18, 0.4],
      [360, 480, '#8a5cff', 14, 0.4], [1240, 500, '#35d6ff', 14, 0.35], [700, 120, '#ff5cd6', 9, 0.3], [900, 130, '#35d6ff', 9, 0.3]
    ]);
    // carpet floor with glowing reflections
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grad(ctx, 0, 0, 1600, 0, [[0, 'rgba(255,80,200,.14)'], [0.5, 'rgba(255,180,100,.06)'], [1, 'rgba(90,110,255,.14)']]);
    ctx.fillRect(0, 760, 1600, 140);
    ctx.restore();
    // distant passers-by on the floor — never at the machine itself (standalone bubble craps)
    const by = Math.max(0, Math.min(4, p.bystanders == null ? 2 : p.bystanders));
    const bt = seededShuffle(['man', 'woman', 'man', 'woman'], p.seed || 1);
    const bspots = [[95, 360, 0.62, false], [1505, 360, 0.62, true], [420, 300, 0.5, false], [1180, 300, 0.5, true]];
    for (let i = 0; i < by; i++) { const [x, y, s, f] = bspots[i]; drawPerson(ctx, x, y, s, bt[i % bt.length], f); }
    if (p.atmosphere === 'busy') bokeh(ctx, [[310, 560, '#ff5cd6', 12, 0.3], [1290, 560, '#35d6ff', 12, 0.3], [700, 180, '#ffd28a', 8, 0.3]]);
    vignette(ctx, 0.88);
    grain(ctx);
  }

  function handSVG(uid) {
    const s = 'phSkin' + uid, l = 'phSleeve' + uid;
    return '<svg viewBox="0 0 240 150" aria-hidden="true"><defs>' +
      '<linearGradient id="' + s + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9a984"/><stop offset=".55" stop-color="#a87552"/><stop offset="1" stop-color="#5c3b27"/></linearGradient>' +
      '<linearGradient id="' + l + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#242833"/><stop offset="1" stop-color="#0a0b10"/></linearGradient>' +
      '</defs>' +
      '<path d="M196 150 C196 116 210 78 240 54 L240 150 Z" fill="url(#' + l + ')"/>' +
      '<path d="M146 148 C132 126 112 110 82 102 C68 98 66 82 78 76 C90 70 100 78 110 84 C92 75 68 68 46 68 C30 68 28 50 42 44 C56 38 78 42 98 46 C88 37 84 24 96 18 C108 12 122 22 132 34 C140 24 154 20 164 28 C178 40 180 66 190 88 C198 106 202 128 200 150 Z" fill="url(#' + s + ')"/>' +
      '<path d="M122 66 C128 64 134 68 136 74" stroke="#6f452d" stroke-width="3" fill="none" opacity=".45" stroke-linecap="round"/>' +
      '<ellipse cx="150" cy="96" rx="7" ry="4" fill="none" stroke="#f3d58c" stroke-width="4"/>' +
      '<path d="M64 68 C80 72 104 80 122 90" fill="none" stroke="#6f452d" stroke-width="3" opacity=".35" stroke-linecap="round"/></svg>';
  }

  function drawLounge(ctx, p) {
    p = p || DEFAULT_GAME_PREFS;
    drawRoom(ctx, 'cobalt');
    // softer, amber lounge feel
    glow(ctx, 800, 200, 680, 'rgba(255,196,120,ALPHA)', 0.26);
    bokeh(ctx, [[260, 280, '#ffd085', 10, 0.45], [430, 190, '#ffdca0', 6, 0.35], [1180, 230, '#ffd085', 9, 0.4], [1320, 340, '#ffb45e', 12, 0.42], [760, 130, '#ffe0a8', 9, 0.4]]);
    const nb = Math.max(0, Math.min(4, p.neighbors == null ? 2 : p.neighbors));
    const nt = seededShuffle(['woman', 'man', 'woman', 'man'], p.seed || 1);
    const nspots = [[105, 455, 0.84, false], [1495, 455, 0.84, true], [235, 420, 0.64, false], [1365, 420, 0.64, true]];
    for (let i = 0; i < nb; i++) { const [x, y, s, f] = nspots[i]; drawPerson(ctx, x, y, s, nt[i % nt.length], f); }
    if (p.atmosphere === 'busy') bokeh(ctx, [[340, 520, '#ffd085', 11, 0.4], [1260, 520, '#ffb45e', 11, 0.4]]);
    vignette(ctx, 0.9);
    grain(ctx);
  }

  function drawFloor(ctx) {
    // ceiling
    ctx.fillStyle = grad(ctx, 0, 0, 0, 260, [[0, '#0c0807'], [1, '#1c120d']]);
    ctx.fillRect(0, 0, 1600, 260);
    // walls in perspective
    ctx.fillStyle = grad(ctx, 0, 0, 1600, 0, [[0, '#17100c'], [0.5, '#2b1c13'], [1, '#120c0b']]);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(420, 170); ctx.lineTo(420, 470); ctx.lineTo(0, 760); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(1600, 0); ctx.lineTo(1180, 170); ctx.lineTo(1180, 470); ctx.lineTo(1600, 760); ctx.closePath(); ctx.fill();
    // far archway room
    ctx.fillStyle = grad(ctx, 0, 230, 0, 480, [[0, '#3a2418'], [1, '#120b09']]);
    ctx.beginPath(); ctx.moveTo(600, 470); ctx.lineTo(600, 300); ctx.quadraticCurveTo(800, 120, 1000, 300); ctx.lineTo(1000, 470); ctx.closePath(); ctx.fill();
    glow(ctx, 800, 270, 300, 'rgba(255,196,120,ALPHA)', 0.55);
    // carpet floor
    ctx.fillStyle = grad(ctx, 0, 230, 0, 900, [[0, '#2e1118'], [0.45, '#1e0b10'], [1, '#090405']]);
    ctx.beginPath(); ctx.moveTo(0, 760); ctx.lineTo(420, 470); ctx.lineTo(1180, 470); ctx.lineTo(1600, 760); ctx.lineTo(1600, 900); ctx.lineTo(0, 900); ctx.closePath(); ctx.fill();
    // aisle carpet
    ctx.fillStyle = grad(ctx, 0, 470, 0, 900, [[0, '#431720'], [1, '#1a080c']]);
    ctx.beginPath(); ctx.moveTo(770, 470); ctx.lineTo(830, 470); ctx.lineTo(1040, 900); ctx.lineTo(560, 900); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(224,185,107,.42)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(770, 470); ctx.lineTo(560, 900); ctx.moveTo(830, 470); ctx.lineTo(1040, 900); ctx.stroke();
    ctx.strokeStyle = 'rgba(224,185,107,.16)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(800, 500); ctx.lineTo(800, 900); ctx.stroke();

    // left green tables in perspective
    [[0, 560, 370, 250, '#0d3a2c'], [240, 500, 280, 170, '#124633']].forEach(([x, y, w, h, col]) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y + 80); ctx.lineTo(x + w, y); ctx.lineTo(x + w + 50, y + h); ctx.lineTo(x + 30, y + h + 70); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(224,185,107,.55)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.beginPath(); ctx.ellipse(x + w * 0.55, y + 80, w * 0.32, 24, 0, 0, 7); ctx.fill();
    });
    // chips / lamps on left tables
    glow(ctx, 300, 560, 150, 'rgba(255,206,130,ALPHA)', 0.22);
    // right slot banks in perspective
    const cabinets = [[1110, 420, 80, 260, '#3a1462', '#9640c4'], [1200, 360, 100, 330, '#4e176e', '#d24aae'], [1320, 400, 110, 350, '#241a70', '#5864e6'], [1450, 430, 110, 360, '#3f155e', '#ff5cd6']];
    cabinets.forEach(([x, y, w, h, fill, stroke]) => {
      ctx.fillStyle = '#0f0a16'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = fill; ctx.fillRect(x + 12, y + 20, w - 24, 110);
      glow(ctx, x + w / 2, y + 70, 70, 'rgba(255,90,220,ALPHA)', 0.35);
    });
    // chandeliers
    [[800, 130, 1], [300, 90, 0.75], [1300, 90, 0.75]].forEach(([x, y, sc]) => {
      glow(ctx, x, y, 330 * sc, 'rgba(255,204,130,ALPHA)', 0.45);
      ctx.strokeStyle = '#c69a4c'; ctx.lineWidth = 4 * sc;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, y - 40 * sc); ctx.stroke();
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo(x, y - 40 * sc); ctx.quadraticCurveTo(x + i * 36 * sc, y - 20 * sc, x + i * 58 * sc, y + 12 * sc); ctx.stroke();
        glow(ctx, x + i * 58 * sc, y + 12 * sc, 26 * sc, 'rgba(255,238,190,ALPHA)', 0.95);
      }
    });
    // distant silhouettes / staff
    [[690, 430, 0.55, 'man'], [910, 430, 0.55, 'woman'], [560, 470, 0.7, 'man'], [1040, 470, 0.7, 'woman']].forEach(([x, y, s, t]) => drawPerson(ctx, x, y, s, t, x > 800));
    // bokeh
    bokeh(ctx, [[180, 330, '#ffd28a', 8, 0.35], [1430, 320, '#ff5cd6', 9, 0.35], [390, 270, '#ffd28a', 5, 0.3], [1220, 300, '#7d7dff', 6, 0.3]]);
    vignette(ctx, 0.88);
    grain(ctx);
  }

  const kinds = {
    'tab-casino': (ctx) => drawFloor(ctx),
    'tab-leaderboard': (ctx) => drawSalon(ctx),
    'tab-table': (ctx, p) => drawTableScene(ctx, 'emerald', 'blackjack', p),
    'tab-baccarat': (ctx, p) => drawTableScene(ctx, 'cobalt', 'baccarat', p),
    'tab-craps': (ctx, p) => drawCrapsFloor(ctx, p),
    'tab-roulette': (ctx, p) => drawTableScene(ctx, 'emerald', 'roulette', p),
    'tab-threecard': (ctx, p) => drawTableScene(ctx, 'emerald', 'threecard', p),
    'tab-videopoker': (ctx, p) => drawLounge(ctx, p),
    'tab-slots': (ctx, p) => drawSlots(ctx, p),
    'tab-learn': (ctx) => drawSalon(ctx),
    'tab-sprint': (ctx) => drawSalon(ctx),
    'tab-count': (ctx) => drawSalon(ctx),
    'tab-truecount': (ctx) => drawSalon(ctx)
  };

  function paint(id, force) {
    const section = document.getElementById(id);
    if (!section) return;
    let cv = section.querySelector(':scope > canvas.scene-canvas');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.className = 'scene-canvas';
      cv.width = 1600; cv.height = 900;
      cv.setAttribute('aria-hidden', 'true');
      section.insertBefore(cv, section.firstChild);
    }
    if (cv.dataset.painted === '1' && !force) return;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 1600, 900);
    kinds[id](ctx, prefsFor(id));
    cv.dataset.painted = '1';
  }

  function init() {
    // Paint lazily: only the visible tab is rendered up front; each other scene
    // is painted the first time its tab is shown (keeps startup fast).
    const active = document.querySelector('main > section.tab.active');
    if (active && kinds[active.id]) paint(active.id);
    if (window.MutationObserver) {
      const obs = new MutationObserver(() => {
        const sec = document.querySelector('main > section.tab.active');
        if (sec && kinds[sec.id]) requestAnimationFrame(() => paint(sec.id));
      });
      Object.keys(kinds).forEach(id => { const el = document.getElementById(id); if (el) obs.observe(el, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] }); });
    }
    window.__repaintScenes = function () { Object.keys(kinds).forEach(id => paint(id, true)); };

    /* Player hand resting on the physical button deck — slots & video poker */
    document.querySelectorAll('#tab-slots .slot-cabinet, #tab-videopoker .vp-cabinet').forEach((cab, i) => {
      if (cab.querySelector('.player-hand')) return;
      const d = document.createElement('div');
      d.className = 'player-hand';
      d.setAttribute('aria-hidden', 'true');
      d.innerHTML = handSVG(i + 1);
      cab.appendChild(d);
    });

    /* ---------- Table / Seat customisation UI (all games) ---------- */
    const SEAT_LABELS = { first: 'First base', middle: 'Middle seat', last: 'Third base' };
    const panel = document.createElement('div');
    panel.className = 'scene-panel';
    panel.id = 'sceneSetupPanel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Table setup');
    document.body.appendChild(panel);
    let panelGame = null;

    function updateSeatMarkers() {
      document.querySelectorAll('.seat-presence').forEach(el => {
        const id = el.dataset.game;
        const p = prefsFor(id);
        const txt = el.querySelector('.sp-seat');
        const count = el.querySelector('.sp-count');
        if (txt) txt.textContent = SEAT_LABELS[p.seat] || 'Middle seat';
        if (count) count.textContent = (p.players - 1) + (p.players - 1 === 1 ? ' other player' : ' other players') + ' at the felt';
      });
    }
    Object.keys(SCENE_GAMES).forEach(id => {
      const sec = document.getElementById(id); if (!sec) return;
      const toolbar = sec.querySelector('.game-toolbar');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ghost small gt-btn scene-setup-btn';
      btn.textContent = id === 'tab-table' ? 'Scene setup' : 'Table setup';
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.addEventListener('click', (e) => { e.stopPropagation(); openPanel(id, btn); });
      if (toolbar) toolbar.appendChild(btn);
      if (SCENE_GAMES[id].seat) {
        const sp = document.createElement('div');
        sp.className = 'seat-presence';
        sp.dataset.game = id;
        sp.innerHTML = '<span class="sp-chips" aria-hidden="true"><i></i><i></i><i></i></span><span class="sp-copy"><b>Your seat</b><em class="sp-seat"></em><small class="sp-count"></small></span>';
        const host = sec.querySelector('.game-shell') || sec;
        host.appendChild(sp);
      }
    });
    updateSeatMarkers();

    function renderPanel(game, focusBtn) {
      const cfg = SCENE_GAMES[game]; const p = prefsFor(game);
      const key = cfg.playersKey;
      const max = key === 'players' ? 6 : 4, min = key === 'players' ? 1 : 0;
      let html = '<div class="sp-head"><div><p class="eyebrow">Immersion</p><h3>' + cfg.title + '</h3></div><button type="button" class="sp-close" aria-label="Close table setup">×</button></div>';
      html += '<div class="sp-field"><span class="sp-label">' + cfg.playersLabel + '</span><div class="sp-seg" data-field="' + key + '">';
      for (let i = min; i <= max; i++) html += '<button type="button" data-val="' + i + '" class="' + (p[key] === i ? 'on' : '') + '">' + i + '</button>';
      html += '</div></div>';
      if (cfg.seat) {
        html += '<div class="sp-field"><span class="sp-label">Your seat</span><div class="sp-seg" data-field="seat">';
        ['first', 'middle', 'last'].forEach(v => { html += '<button type="button" data-val="' + v + '" class="' + (p.seat === v ? 'on' : '') + '">' + SEAT_LABELS[v].replace(' seat', '').replace(' base', '') + '</button>'; });
        html += '</div></div>';
      }
      html += '<div class="sp-field"><span class="sp-label">Room atmosphere</span><div class="sp-seg" data-field="atmosphere">';
      [['quiet', 'Quiet'], ['standard', 'Standard'], ['busy', 'Busy']].forEach(([v, l]) => { html += '<button type="button" data-val="' + v + '" class="' + (p.atmosphere === v ? 'on' : '') + '">' + l + '</button>'; });
      html += '</div></div>';
      html += '<div class="sp-actions"><button type="button" class="btn ghost small sp-random">Randomize table</button><button type="button" class="btn primary small sp-done">Done</button></div>';
      html += '<p class="sp-note">Prefs are saved on this device and redraw the first-person scene instantly. Real blackjack seats still use Table setup.</p>';
      panel.innerHTML = html;
      panel.querySelector('.sp-close').addEventListener('click', (e) => { e.stopPropagation(); closePanel(); });
      panel.querySelector('.sp-done').addEventListener('click', (e) => { e.stopPropagation(); closePanel(); });
      panel.querySelectorAll('.sp-seg').forEach(seg => seg.addEventListener('click', e => {
        e.stopPropagation();
        const b = e.target.closest('button[data-val]'); if (!b) return;
        const field = seg.dataset.field;
        const raw = b.dataset.val;
        const val = (field === 'seat' || field === 'atmosphere') ? raw : +raw;
        const cur = Object.assign({}, prefsFor(panelGame), { [field]: val });
        scenePrefs[panelGame] = cur; saveScenePrefs();
        paint(panelGame, true); updateSeatMarkers();
        renderPanel(panelGame, b);
      }));
      panel.querySelector('.sp-random').addEventListener('click', (e) => {
        e.stopPropagation();
        const cur = Object.assign({}, prefsFor(panelGame));
        cur.players = 1 + Math.floor(Math.random() * 6);
        cur.bystanders = Math.floor(Math.random() * 5);
        cur.neighbors = Math.floor(Math.random() * 5);
        const seats = ['first', 'middle', 'last']; cur.seat = seats[Math.floor(Math.random() * seats.length)];
        const moods = ['quiet', 'standard', 'busy']; cur.atmosphere = moods[Math.floor(Math.random() * moods.length)];
        cur.seed = Math.floor(Math.random() * 99999) + 1;
        scenePrefs[panelGame] = cur; saveScenePrefs();
        paint(panelGame, true); updateSeatMarkers();
        renderPanel(panelGame);
      });
      if (focusBtn) { try { panel.querySelector('.sp-close').focus(); } catch (e) {} }
    }
    function openPanel(game, trigger) {
      panelGame = game;
      renderPanel(game);
      panel.hidden = false;
      panel.dataset.game = game;
      panelsTrigger = trigger || null;
    }
    let panelsTrigger = null;
    function closePanel() {
      panel.hidden = true;
      if (panelsTrigger && panelsTrigger.focus) { try { panelsTrigger.focus(); } catch (e) {} }
    }
    document.addEventListener('click', e => {
      if (panel.hidden) return;
      if (panel.contains(e.target) || (e.target.closest && e.target.closest('.scene-setup-btn'))) return;
      closePanel();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) closePanel(); });

    /* Train dropdown: menu is outside header (fixed coordinates are viewport-relative) */
    const btn = document.getElementById('navTrain');
    const menu = document.getElementById('trainMenu');
    if (btn && menu) {
      const place = () => {
        const r = btn.getBoundingClientRect();
        const card = document.querySelector('.site-head');
        const railW = window.innerWidth >= 1025 && card ? card.getBoundingClientRect().width : 0;
        const w = Math.min(railW ? 196 : 330, window.innerWidth - 24);
        let left = r.left;
        if (left + w > window.innerWidth - 12) left = Math.max(12, window.innerWidth - 12 - w);
        menu.style.position = 'fixed';
        menu.style.left = left + 'px';
        menu.style.top = (r.bottom + 8) + 'px';
        menu.style.width = w + 'px';
        menu.style.right = 'auto';
        const cx = r.left + r.width / 2 - left;
        menu.style.setProperty('--arrow-x', Math.max(16, Math.min(w - 16, cx)) + 'px');
      };
      btn.addEventListener('click', () => requestAnimationFrame(place));
      window.addEventListener('resize', () => { if (!menu.hidden) place(); });
      window.addEventListener('scroll', () => { if (!menu.hidden) place(); }, true);
      const obs = new MutationObserver(() => { if (!menu.hidden) place(); });
      obs.observe(menu, { attributes: true, attributeFilter: ['hidden'] });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
