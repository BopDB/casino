import * as THREE from 'three';
import {
  scene, MAT, floorTex, woodTex, carpetTex, damaskTex, ceilingTex, windowTex,
  StaticMerger, canvasTexture, makeCanvas, seeded, roundRect, matrixAt,
  addStaticCollider, addRod, audio
} from './core.js';
import { spawnProp } from './assets.js';
import { people, NPC_LOOKS } from './people.js';

/* ============================================================
   SHARED HELPERS + DECOR TEXTURES
   ============================================================ */
function makePlaqueTexture(title, sub, { w = 1024, h = 256, titleFont = '600 104px Georgia', titleColor = '#f0d28c', subColor = '#c1ae8d' } = {}) {
  return canvasTexture(w, h, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1c1218'); g.addColorStop(0.55, '#120c11'); g.addColorStop(1, '#09070b');
    ctx.fillStyle = g; roundRect(ctx, 4, 4, w - 8, h - 8, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(217,180,106,.82)'; ctx.lineWidth = 5; roundRect(ctx, 12, 12, w - 24, h - 24, 12); ctx.stroke();
    ctx.strokeStyle = 'rgba(217,180,106,.3)'; ctx.lineWidth = 2; roundRect(ctx, 25, 25, w - 50, h - 50, 8); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = titleColor; ctx.shadowColor = 'rgba(240,196,104,.45)'; ctx.shadowBlur = 16;
    ctx.font = titleFont; ctx.fillText(title, w / 2, sub ? h * 0.43 : h * 0.52);
    ctx.shadowBlur = 0;
    if (sub) {
      ctx.fillStyle = subColor; ctx.font = '600 27px Georgia';
      ctx.fillText(sub.split('').join('\u2009'), w / 2, h * 0.78);
    }
    ctx.fillStyle = 'rgba(217,180,106,.85)';
    ctx.beginPath(); ctx.arc(58, h / 2, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w - 58, h / 2, 5, 0, Math.PI * 2); ctx.fill();
  }, { repeat: false });
}

/* Bright marquee-style lightbox for zone fronts (slots canopy, cashier, poker wall). */
function makeMarqueeTexture(title, sub, { deep = '#2b0c1e', glow = '#ffd884', accent = '#ff7b54', w = 1024, h = 160, titleFont = '700 84px Georgia' } = {}) {
  return canvasTexture(w, h, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, deep); g.addColorStop(0.5, '#160c14'); g.addColorStop(1, deep);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const rg = ctx.createRadialGradient(w / 2, h * 0.48, 10, w / 2, h * 0.48, w * 0.55);
    rg.addColorStop(0, 'rgba(255,214,140,.3)'); rg.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(240,205,136,.9)'; ctx.lineWidth = 5; roundRect(ctx, 9, 9, w - 18, h - 18, 12); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,205,136,.3)'; ctx.lineWidth = 2; roundRect(ctx, 19, 19, w - 38, h - 38, 8); ctx.stroke();
    // marquee bulbs around the border
    const bulbs = Math.max(10, Math.round(w / 42));
    for (let i = 0; i < bulbs; i++) {
      const x = 28 + (w - 56) * (i / (bulbs - 1));
      for (const y of [15, h - 15]) {
        ctx.fillStyle = i % 2 ? 'rgba(255,236,180,.95)' : 'rgba(255,180,96,.85)';
        ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let fs = parseInt(titleFont.match(/(\d+)px/)[1], 10);
    const weight = titleFont.split(' ')[0] + ' ' + titleFont.split(' ')[1];
    ctx.font = titleFont;
    while (ctx.measureText(title).width > w * 0.82 && fs > 36) { fs -= 2; ctx.font = `${weight} ${fs}px Georgia`; }
    ctx.shadowColor = glow; ctx.shadowBlur = 22; ctx.fillStyle = glow; ctx.fillText(title, w / 2, sub ? h * 0.43 : h * 0.52);
    ctx.shadowBlur = 0;
    if (sub) { ctx.fillStyle = 'rgba(255,232,190,.84)'; ctx.font = '600 19px Georgia'; ctx.fillText(sub.split('').join('\u2009'), w / 2, h * 0.8); }
  }, { repeat: false });
}

const haloTexture = canvasTexture(128, 128, (ctx, w, h) => {
  const g = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,236,190,1)'); g.addColorStop(0.18, 'rgba(255,205,125,.75)'); g.addColorStop(0.48, 'rgba(255,160,70,.22)'); g.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}, { repeat: false });

const barBackTex = canvasTexture(1024, 256, (ctx, w, h) => {
  ctx.fillStyle = '#150c0d'; ctx.fillRect(0, 0, w, h);
  const bays = 6;
  for (let i = 0; i < bays; i++) {
    const x = i * w / bays + 6, bw = w / bays - 12;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5d3b20'); g.addColorStop(0.45, '#d19955'); g.addColorStop(0.62, '#9a622e'); g.addColorStop(1, '#3a2112');
    ctx.fillStyle = g; roundRect(ctx, x, 10, bw, h - 20, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,160,.28)'; ctx.lineWidth = 2; roundRect(ctx, x + 7, 16, bw - 14, h - 32, 5); ctx.stroke();
    const rg = ctx.createRadialGradient(x + bw / 2, h * 0.4, 4, x + bw / 2, h * 0.4, bw * 0.6);
    rg.addColorStop(0, 'rgba(255,226,166,.55)'); rg.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = rg; ctx.fillRect(x, 10, bw, h - 20);
    ctx.fillStyle = 'rgba(35,18,12,.35)';
    const rnd = seeded(1000 + i * 37);
    for (let b = 0; b < 4; b++) { const bx = x + 28 + b * (bw - 56) / 3 + (rnd() - 0.5) * 10; const bh = 52 + rnd() * 30; ctx.fillRect(bx - 8, h - 26 - bh, 16, bh); ctx.fillRect(bx - 3, h - 36 - bh, 6, 14); }
  }
  for (let i = 0; i <= bays; i++) { ctx.fillStyle = '#22120b'; ctx.fillRect(i * w / bays - 5, 0, 10, h); }
}, { repeat: false });

function makeZoneRugTexture(seed, base, deep, accent, gold = '#c9a35a') {
  const W = 1024, H = 768;
  return canvasTexture(W, H, (ctx) => {
    const rnd = seeded(seed);
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, deep); g.addColorStop(0.55, base); g.addColorStop(1, deep); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const B = 46;
    ctx.save(); ctx.beginPath(); ctx.rect(B, B, W - B * 2, H - B * 2); ctx.clip();
    // trellis diamonds
    ctx.strokeStyle = 'rgba(201,163,90,.2)'; ctx.lineWidth = 2;
    for (let x = -H; x < W + H; x += 78) { ctx.beginPath(); ctx.moveTo(x, B); ctx.lineTo(x + H, H - B); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + H, B); ctx.lineTo(x, H - B); ctx.stroke(); }
    // central medallion
    const cx = W / 2, cy = H / 2;
    for (let k = 0; k < 3; k++) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = k === 0 ? gold : accent; ctx.globalAlpha = k === 0 ? 0.75 : 0.55; ctx.lineWidth = k === 0 ? 5 : 2.5;
      const s = 190 - k * 48; ctx.strokeRect(-s, -s, s * 2, s * 2); ctx.restore();
    }
    const rg = ctx.createRadialGradient(cx, cy, 6, cx, cy, 128); rg.addColorStop(0, accent); rg.addColorStop(0.6, deep); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, 122, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.save(); ctx.translate(cx + Math.cos(a) * 84, cy + Math.sin(a) * 84); ctx.rotate(a); ctx.fillStyle = i % 2 ? 'rgba(201,163,90,.75)' : 'rgba(255,236,196,.4)'; ctx.beginPath(); ctx.ellipse(0, 0, 20, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    // corner fans
    for (const [ox, oy, rot] of [[B + 20, B + 20, 0], [W - B - 20, B + 20, Math.PI / 2], [W - B - 20, H - B - 20, Math.PI], [B + 20, H - B - 20, -Math.PI / 2]]) {
      ctx.save(); ctx.translate(ox, oy); ctx.rotate(rot);
      for (let r = 30; r <= 110; r += 26) { ctx.strokeStyle = r === 82 ? gold : accent; ctx.globalAlpha = 0.65; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI / 2); ctx.stroke(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 9000; i++) { ctx.fillStyle = rnd() > 0.5 ? `rgba(255,236,200,${0.015 + rnd() * 0.035})` : `rgba(0,0,0,${0.03 + rnd() * 0.05})`; ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1); }
    ctx.restore();
    // border bands
    ctx.strokeStyle = 'rgba(10,8,14,.85)'; ctx.lineWidth = B; ctx.strokeRect(B / 2, B / 2, W - B, H - B);
    ctx.strokeStyle = gold; ctx.lineWidth = 5; ctx.strokeRect(7, 7, W - 14, H - 14); ctx.strokeRect(B, B, W - B * 2, H - B * 2);
    ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.strokeRect(22, 22, W - 44, H - 44);
    ctx.fillStyle = gold;
    for (let t = B + 34; t < W - B - 20; t += 42) { for (const y of [B / 2, H - B / 2]) { ctx.save(); ctx.translate(t, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-8, -8, 16, 16); ctx.restore(); } }
    for (let t = B + 34; t < H - B - 20; t += 42) { for (const x of [B / 2, W - B / 2]) { ctx.save(); ctx.translate(x, t); ctx.rotate(Math.PI / 4); ctx.fillRect(-8, -8, 16, 16); ctx.restore(); } }
  }, { repeat: false });
}

const bjRugTex = makeZoneRugTexture(5511, '#0c3a2a', '#041712', '#7a1e2a', '#d2ad64');
const pokerRugTex = makeZoneRugTexture(7733, '#2f1020', '#140610', '#123a54', '#d2ad64');

const runnerTex = canvasTexture(512, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#4f0d18'; ctx.fillRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(20,4,9,.55)'); g.addColorStop(0.5, 'rgba(160,40,48,.12)'); g.addColorStop(1, 'rgba(20,4,9,.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const gold = '#d6b06a';
  ctx.strokeStyle = gold; ctx.lineWidth = 6; ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = 'rgba(214,176,106,.55)'; ctx.lineWidth = 2.5; ctx.strokeRect(32, 32, w - 64, h - 64);
  ctx.fillStyle = '#241016'; ctx.fillRect(42, 42, w - 84, h - 84);
  for (let y = 110; y < h - 80; y += 136) {
    ctx.save(); ctx.translate(w / 2, y);
    for (let k = 0; k < 2; k++) {
      ctx.save(); ctx.rotate(Math.PI / 4 + k * Math.PI / 4);
      const s = k ? 46 : 64;
      ctx.fillStyle = k ? 'rgba(18,64,58,.9)' : 'rgba(128,26,34,.95)';
      ctx.fillRect(-s, -s, s * 2, s * 2);
      ctx.strokeStyle = gold; ctx.lineWidth = 3.5; ctx.strokeRect(-s, -s, s * 2, s * 2);
      ctx.restore();
    }
    ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(214,176,106,.55)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(72, y + 68); ctx.lineTo(w - 72, y + 68); ctx.stroke();
    ctx.save(); ctx.translate(w / 2, y + 68); ctx.rotate(Math.PI / 4); ctx.fillStyle = gold; ctx.fillRect(-6, -6, 12, 12); ctx.restore();
  }
  for (let i = 0; i < 4200; i++) { ctx.fillStyle = `rgba(255,220,180,${Math.random() * 0.035})`; ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 2); }
}, { repeat: false });

const loungeRugTex = canvasTexture(1536, 512, (ctx, w, h) => {
  const rnd = seeded(9912);
  ctx.fillStyle = '#101c36'; ctx.fillRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(6,10,24,.5)'); g.addColorStop(0.5, 'rgba(96,70,40,.12)'); g.addColorStop(1, 'rgba(6,10,24,.5)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const gold = '#c9a35a';
  for (let x = 68; x < w - 40; x += 128) {
    ctx.save(); ctx.translate(x, h / 2);
    ctx.save(); ctx.rotate(Math.PI / 4); ctx.fillStyle = 'rgba(17,72,72,.8)'; ctx.fillRect(-42, -42, 84, 84); ctx.strokeStyle = 'rgba(201,163,90,.7)'; ctx.lineWidth = 3; ctx.strokeRect(-42, -42, 84, 84); ctx.restore();
    ctx.save(); ctx.rotate(Math.PI / 4); ctx.fillStyle = 'rgba(112,26,38,.85)'; ctx.fillRect(-22, -22, 44, 44); ctx.strokeStyle = 'rgba(240,214,160,.4)'; ctx.lineWidth = 2; ctx.strokeRect(-22, -22, 44, 44); ctx.restore();
    ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 6000; i++) { ctx.fillStyle = rnd() > 0.5 ? `rgba(255,235,200,${0.02 + rnd() * 0.03})` : `rgba(0,0,0,${0.03 + rnd() * 0.05})`; ctx.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
  ctx.strokeStyle = 'rgba(8,8,16,.9)'; ctx.lineWidth = 34; ctx.strokeRect(17, 17, w - 34, h - 34);
  ctx.strokeStyle = gold; ctx.lineWidth = 4; ctx.strokeRect(8, 8, w - 16, h - 16); ctx.strokeRect(36, 36, w - 72, h - 72);
}, { repeat: false });

function makeRotundaDiscTexture() {
  const S = 1024;
  return canvasTexture(S, S, (ctx) => {
    const cx = S / 2, cy = S / 2;
    ctx.clearRect(0, 0, S, S);
    ctx.beginPath(); ctx.arc(cx, cy, 510, 0, Math.PI * 2); ctx.clip();
    const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, 512);
    g.addColorStop(0, '#143c3a'); g.addColorStop(0.52, '#0d2630'); g.addColorStop(1, '#07131d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    // radial marble rays
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * Math.PI * 2, w = Math.PI / 32 * 0.82;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 512, a - w, a + w); ctx.closePath();
      ctx.fillStyle = i % 2 ? 'rgba(24,74,72,.42)' : 'rgba(120,28,38,.34)'; ctx.fill();
    }
    // rings
    for (const [r, lw, col] of [[500, 14, 'rgba(9,10,18,.95)'], [486, 4, 'rgba(214,178,112,.9)'], [420, 3, 'rgba(214,178,112,.55)'], [330, 5, 'rgba(214,178,112,.78)'], [238, 2.5, 'rgba(214,178,112,.5)'], [132, 3.5, 'rgba(214,178,112,.75)']]) {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }
    // compass star petals between 238..420
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, long = i % 2 === 0;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, -long ? 412 : 340); ctx.quadraticCurveTo(34, -290, 0, -242); ctx.quadraticCurveTo(-34, -290, 0, -long ? 412 : 340); ctx.closePath();
      ctx.fillStyle = long ? 'rgba(202,164,98,.78)' : 'rgba(92,34,42,.8)'; ctx.fill();
      ctx.restore();
    }
    // inner rosette
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      ctx.save(); ctx.translate(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62); ctx.rotate(a);
      ctx.fillStyle = i % 2 ? 'rgba(202,164,98,.86)' : 'rgba(24,86,82,.9)';
      ctx.beginPath(); ctx.ellipse(0, 0, 34, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.fillStyle = '#d4b06c'; ctx.beginPath(); ctx.arc(cx, cy, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c2b30'; ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.fill();
    // gold border studs
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; ctx.save(); ctx.translate(cx + Math.cos(a) * 455, cy + Math.sin(a) * 455); ctx.rotate(a + Math.PI / 4); ctx.fillStyle = 'rgba(214,178,112,.72)'; ctx.fillRect(-7, -7, 14, 14); ctx.restore(); }
    // subtle wear/speckle
    for (let i = 0; i < 6000; i++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 500; ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2); }
  }, { repeat: false });
}

function makeDomeTexture() {
  const S = 1024;
  return canvasTexture(S, S, (ctx) => {
    const cx = S / 2, cy = S / 2;
    ctx.clearRect(0, 0, S, S);
    ctx.beginPath(); ctx.arc(cx, cy, 512, 0, Math.PI * 2); ctx.clip();
    const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, 512);
    g.addColorStop(0, '#f2dfb4'); g.addColorStop(0.22, '#256078'); g.addColorStop(0.6, '#12374f'); g.addColorStop(1, '#0a1e30');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    // gold coffer ribs
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      ctx.strokeStyle = i % 2 ? 'rgba(228,190,116,.72)' : 'rgba(228,190,116,.4)'; ctx.lineWidth = i % 2 ? 7 : 3;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 150, cy + Math.sin(a) * 150); ctx.lineTo(cx + Math.cos(a) * 505, cy + Math.sin(a) * 505); ctx.stroke();
    }
    for (const [r, lw, col] of [[505, 16, '#e3c07a'], [470, 5, 'rgba(240,220,170,.85)'], [350, 3.5, 'rgba(232,196,124,.6)'], [210, 6, '#e3c07a'], [150, 3.5, 'rgba(240,220,170,.8)']]) {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }
    // rosette petals within 150..350
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, -342); ctx.quadraticCurveTo(46, -250, 0, -196); ctx.quadraticCurveTo(-46, -250, 0, -342); ctx.closePath();
      ctx.fillStyle = i % 2 ? 'rgba(240,214,158,.3)' : 'rgba(232,196,124,.5)'; ctx.fill();
      ctx.restore();
    }
    const rg = ctx.createRadialGradient(cx, cy, 6, cx, cy, 150);
    rg.addColorStop(0, '#fff2cf'); rg.addColorStop(0.5, '#e6c27c'); rg.addColorStop(1, 'rgba(230,194,124,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, 150, 0, Math.PI * 2); ctx.fill();
    // small star freckles in the blue panels
    for (let i = 0; i < 140; i++) { const a = Math.random() * Math.PI * 2, r = 365 + Math.random() * 125; ctx.fillStyle = `rgba(255,236,190,${0.25 + Math.random() * 0.5})`; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.2 + Math.random() * 2.2, 0, Math.PI * 2); ctx.fill(); }
  }, { repeat: false });
}

const chandelierHalos = [];
const sconceSpots = [];

/* ============================================================
   ARCHITECTURE — grand hall shell, rotunda, columns, entrance, cashier
   ============================================================ */
function buildArchitecture() {
  const arch = new StaticMerger();
  // Floor and ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), MAT.floor);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.name = 'floor'; scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), MAT.ceiling);
  ceiling.rotation.x = Math.PI / 2; ceiling.position.y = 8.4; ceiling.name = 'ceiling'; scene.add(ceiling);

  // Wall-to-wall patterned luxury carpet inset with a polished dark-wood border around the room.
  const carpetMat = new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.16, emissive: 0x1a070b, emissiveIntensity: 0.3 });
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(56.4, 36.4), carpetMat);
  carpet.rotation.x = -Math.PI / 2; carpet.position.y = 0.012; carpet.receiveShadow = true; carpet.name = 'casinoCarpet'; scene.add(carpet);

  // Soft additive pools of warm light on the carpet under chandeliers and zones.
  const glowTex = canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,214,150,.9)'); g.addColorStop(0.35, 'rgba(255,178,92,.45)'); g.addColorStop(0.72, 'rgba(255,150,64,.13)'); g.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  }, { repeat: false });
  const glowGeo = new THREE.PlaneGeometry(1, 1);
  for (const [gx, gz, gr, go] of [
    [0, 0, 10.5, 0.1], [-11.4, -8.2, 7.5, 0.075], [-11.4, 8.2, 7.5, 0.075],
    [8.8, -10.8, 7.0, 0.075], [15.6, 16.4, 7.2, 0.085], [21.0, 0, 9.0, 0.07],
    [-25.2, 0, 7.8, 0.12], [-21.4, -18.0, 5.2, 0.09], [27.0, 0, 5.5, 0.08]
  ]) {
    const mat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb060, transparent: true, opacity: go, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const pool = new THREE.Mesh(glowGeo, mat); pool.rotation.x = -Math.PI / 2; pool.scale.set(gr, gr, 1); pool.position.set(gx, 0.046, gz); pool.renderOrder = 1; scene.add(pool);
  }

  // Base walls
  arch.addBox(60, 8.4, 0.6, MAT.wall, 0, 4.2, -20.0);
  arch.addBox(60, 8.4, 0.6, MAT.wall, 0, 4.2, 20.0);
  arch.addBox(0.6, 8.4, 40, MAT.wall, -30.0, 4.2, 0);
  arch.addBox(0.6, 8.4, 40, MAT.wall, 30.0, 4.2, 0);

  // ---------- Long walls (north / south) ----------
  for (const zSign of [-1, 1]) {
    const at = (off) => zSign * 19.7 - zSign * off;
    arch.addBox(59.4, 1.34, 0.10, MAT.wainscot, 0, 0.69, at(0.05));
    arch.addBox(59.4, 0.18, 0.18, MAT.woodRail, 0, 0.09, at(0.09));
    arch.addBox(59.4, 0.13, 0.19, MAT.woodRail, 0, 1.43, at(0.095));
    arch.addBox(59.4, 0.035, 0.055, MAT.gold, 0, 1.515, at(0.16));
    for (let k = 0; k <= 30; k++) arch.addBox(0.15, 1.2, 0.10, MAT.woodDark, -30 + k * 2, 0.76, at(0.115));
    for (let k = 0; k < 30; k++) {
      const cx = -29 + k * 2;
      arch.addBox(1.46, 0.045, 0.07, MAT.woodRail, cx, 0.30, at(0.108));
      arch.addBox(1.46, 0.045, 0.07, MAT.woodRail, cx, 1.17, at(0.108));
      arch.addBox(0.045, 0.9, 0.07, MAT.woodRail, cx - 0.73, 0.735, at(0.108));
      arch.addBox(0.045, 0.9, 0.07, MAT.woodRail, cx + 0.73, 0.735, at(0.108));
    }
    const centers = zSign === -1
      ? [-27, -21, -15, -9, 9, 15, 21, 27]
      : [-27, -21, -15, -9, -3, 3, 9, 15, 21, 27];
    for (const cx of centers) {
      arch.addBox(4.56, 3.3, 0.085, MAT.velvet, cx, 4.72, at(0.042));
      arch.addBox(4.74, 0.09, 0.12, MAT.gold, cx, 6.42, at(0.095));
      arch.addBox(4.74, 0.09, 0.12, MAT.gold, cx, 3.02, at(0.095));
      arch.addBox(0.09, 3.5, 0.12, MAT.gold, cx - 2.33, 4.72, at(0.095));
      arch.addBox(0.09, 3.5, 0.12, MAT.gold, cx + 2.33, 4.72, at(0.095));
      arch.addBox(4.2, 0.03, 0.05, MAT.brass, cx, 6.24, at(0.11));
      arch.addBox(4.2, 0.03, 0.05, MAT.brass, cx, 3.20, at(0.11));
      arch.add(new THREE.OctahedronGeometry(0.22, 0), MAT.brass, matrixAt(cx, 4.72, at(0.12), 0, 0, 0, 1, 1.35, 0.16));
      arch.addBox(0.22, 0.62, 0.07, MAT.gold, cx, 6.88, at(0.075));
      arch.addBox(0.52, 0.055, 0.16, MAT.brass, cx, 6.80, at(0.16));
      arch.addBox(0.10, 0.13, 0.10, MAT.brass, cx - 0.2, 6.88, at(0.21));
      arch.addBox(0.10, 0.13, 0.10, MAT.brass, cx + 0.2, 6.88, at(0.21));
      arch.add(new THREE.SphereGeometry(0.085, 12, 10), MAT.bulb, matrixAt(cx - 0.2, 6.99, at(0.21), 0, 0, 0, 1, 1.55, 1));
      arch.add(new THREE.SphereGeometry(0.085, 12, 10), MAT.bulb, matrixAt(cx + 0.2, 6.99, at(0.21), 0, 0, 0, 1, 1.55, 1));
      sconceSpots.push(new THREE.Vector3(cx, 6.99, at(0.24)));
    }
    for (const px of [-24, -18, -12, -6, 0, 6, 12, 18, 24]) {
      arch.addBox(0.62, 8.25, 0.14, MAT.woodDark, px, 4.12, at(0.085));
      arch.addBox(0.84, 0.6, 0.24, MAT.woodRail, px, 0.3, at(0.125));
      arch.addBox(0.84, 0.36, 0.25, MAT.gold, px, 7.62, at(0.135));
      arch.addBox(0.05, 6.85, 0.035, MAT.brass, px - 0.18, 4.2, at(0.16));
      arch.addBox(0.05, 6.85, 0.035, MAT.brass, px + 0.18, 4.2, at(0.16));
    }
    arch.addBox(59.4, 0.06, 0.1, MAT.cove, 0, 7.79, at(0.1));
    arch.addBox(59.6, 0.38, 0.28, MAT.woodDark, 0, 8.18, at(0.16));
    arch.addBox(59.6, 0.055, 0.06, MAT.gold, 0, 7.98, at(0.31));
  }

  // ---------- Tall arched windows on the north wall ----------
  const windowMat = new THREE.MeshBasicMaterial({ map: windowTex, toneMapped: false });
  for (const wx of [-3, 3]) {
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 4.62), windowMat);
    glass.position.set(wx, 4.46, -19.615); scene.add(glass);
    arch.addBox(0.22, 4.95, 0.28, MAT.woodDark, wx - 1.37, 4.46, -19.56);
    arch.addBox(0.22, 4.95, 0.28, MAT.woodDark, wx + 1.37, 4.46, -19.56);
    arch.addBox(2.96, 0.22, 0.34, MAT.woodRail, wx, 2.14, -19.52);
    arch.addBox(2.96, 0.12, 0.26, MAT.woodDark, wx, 6.79, -19.56);
    arch.addBox(2.78, 0.05, 0.16, MAT.gold, wx, 2.27, -19.49);
    arch.add(new THREE.TorusGeometry(1.37, 0.095, 8, 30, Math.PI), MAT.gold, matrixAt(wx, 6.78, -19.56));
    arch.add(new THREE.TorusGeometry(1.16, 0.035, 6, 26, Math.PI), MAT.brass, matrixAt(wx, 6.78, -19.55));
    for (const a of [Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75]) addRod(arch, wx, 6.78, -19.55, wx + Math.cos(a) * 1.36, 6.78 + Math.sin(a) * 1.36, -19.55, 0.035, MAT.woodDark, 6);
    arch.addBox(0.06, 4.6, 0.07, MAT.woodDark, wx, 4.46, -19.53);
    arch.addBox(2.56, 0.06, 0.07, MAT.woodDark, wx, 4.46, -19.53);
    arch.addBox(2.56, 0.06, 0.07, MAT.woodDark, wx, 3.35, -19.53);
    arch.addBox(2.56, 0.06, 0.07, MAT.woodDark, wx, 5.58, -19.53);
  }

  // ---------- Short walls (west = entrance, east = behind bar) ----------
  for (const xSign of [-1, 1]) {
    const at = (off) => xSign * 29.7 - xSign * off;
    arch.addBox(0.10, 1.34, 39.4, MAT.wainscot, at(0.05), 0.69, 0);
    arch.addBox(0.18, 0.18, 39.4, MAT.woodRail, at(0.09), 0.09, 0);
    arch.addBox(0.19, 0.13, 39.4, MAT.woodRail, at(0.095), 1.43, 0);
    arch.addBox(0.055, 0.035, 39.4, MAT.gold, at(0.16), 1.515, 0);
    for (let k = 0; k <= 20; k++) arch.addBox(0.10, 1.2, 0.15, MAT.woodDark, at(0.115), 0.76, -20 + k * 2);
    for (let k = 0; k < 20; k++) {
      const cz = -19 + k * 2;
      arch.addBox(0.07, 0.045, 1.46, MAT.woodRail, at(0.108), 0.30, cz);
      arch.addBox(0.07, 0.045, 1.46, MAT.woodRail, at(0.108), 1.17, cz);
    }
    const centers = xSign === -1 ? [-16.6, -10.6, -5.35, 5.35, 10.6, 16.6] : [-16.8, -10.4, -3.5, 3.5, 10.4, 16.8];
    for (const cz of centers) {
      const pw = xSign === -1 ? (Math.abs(cz) < 6 ? 3.65 : 4.8) : 4.45;
      arch.addBox(0.085, 3.3, pw, MAT.velvet, at(0.042), 4.72, cz);
      arch.addBox(0.12, 0.09, pw + 0.18, MAT.gold, at(0.095), 6.42, cz);
      arch.addBox(0.12, 0.09, pw + 0.18, MAT.gold, at(0.095), 3.02, cz);
      arch.addBox(0.12, 3.5, 0.09, MAT.gold, at(0.095), 4.72, cz - pw / 2 - 0.04);
      arch.addBox(0.12, 3.5, 0.09, MAT.gold, at(0.095), 4.72, cz + pw / 2 + 0.04);
      arch.addBox(0.07, 0.62, 0.22, MAT.gold, at(0.075), 6.88, cz);
      arch.addBox(0.16, 0.055, 0.52, MAT.brass, at(0.16), 6.80, cz);
      for (const dz of [-0.2, 0.2]) {
        arch.addBox(0.10, 0.13, 0.10, MAT.brass, at(0.21), 6.88, cz + dz);
        arch.add(new THREE.SphereGeometry(0.085, 12, 10), MAT.bulb, matrixAt(at(0.21), 6.99, cz + dz, 0, 0, 0, 1, 1.55, 1));
      }
      sconceSpots.push(new THREE.Vector3(at(0.24), 6.99, cz));
    }
    const pil = xSign === -1 ? [-13.6, -7.6, 7.6, 13.6] : [-18.3, -13.4, -7.8, 7.8, 13.4, 18.3];
    for (const pz of pil) {
      arch.addBox(0.14, 8.25, 0.62, MAT.woodDark, at(0.085), 4.12, pz);
      arch.addBox(0.24, 0.6, 0.84, MAT.woodRail, at(0.125), 0.3, pz);
      arch.addBox(0.25, 0.36, 0.84, MAT.gold, at(0.135), 7.62, pz);
    }
    arch.addBox(0.1, 0.06, 39.4, MAT.cove, at(0.1), 7.79, 0);
    arch.addBox(0.28, 0.38, 39.6, MAT.woodDark, at(0.16), 8.18, 0);
    arch.addBox(0.06, 0.055, 39.6, MAT.gold, at(0.31), 7.98, 0);
  }

  // ---------- Entrance double doors (west wall) ----------
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6e4024, map: woodTex, roughness: 0.34, metalness: 0.14, emissive: 0x4f2c14, emissiveIntensity: 0.75 });
  const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x4a2c1a, map: woodTex, roughness: 0.42, metalness: 0.08, emissive: 0x3a1f0e, emissiveIntensity: 0.65 });
  arch.addBox(0.24, 6.4, 4.9, doorFrameMat, -29.56, 3.2, 0);
  for (const dz of [-0.84, 0.84]) {
    arch.addBox(0.12, 4.05, 1.56, doorMat, -29.42, 2.06, dz);
    arch.addBox(0.03, 1.08, 1.12, MAT.woodGloss, -29.35, 2.96, dz);
    arch.addBox(0.03, 1.08, 1.12, MAT.woodGloss, -29.35, 1.16, dz);
    arch.addBox(0.035, 3.0, 0.055, MAT.gold, -29.34, 2.06, dz - 0.62);
    arch.addBox(0.035, 3.0, 0.055, MAT.gold, -29.34, 2.06, dz + 0.62);
    arch.addBox(0.035, 0.055, 1.25, MAT.gold, -29.34, 3.53, dz);
    arch.addBox(0.035, 0.055, 1.25, MAT.gold, -29.34, 0.59, dz);
    arch.addBox(0.035, 0.055, 1.25, MAT.gold, -29.34, 2.16, dz);
    arch.add(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 10), MAT.brass, matrixAt(-29.31, 2.05, dz + (dz < 0 ? 0.2 : -0.2)));
    arch.add(new THREE.SphereGeometry(0.065, 10, 8), MAT.brass, matrixAt(-29.31, 2.42, dz + (dz < 0 ? 0.2 : -0.2)));
    arch.add(new THREE.SphereGeometry(0.065, 10, 8), MAT.brass, matrixAt(-29.31, 1.68, dz + (dz < 0 ? 0.2 : -0.2)));
  }
  arch.addBox(0.26, 0.3, 4.5, MAT.woodRail, -29.48, 4.22, 0);
  arch.addBox(0.06, 0.075, 4.5, MAT.gold, -29.32, 4.39, 0);
  arch.addBox(0.24, 0.24, 4.9, MAT.woodRail, -29.56, 0.12, 0);
  const doorHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, color: 0xffb061, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }));
  doorHalo.position.set(-29.05, 4.9, 0); doorHalo.scale.set(6.2, 5.8, 1); scene.add(doorHalo);
  for (const dz of [-3.65, 3.65]) {
    arch.addBox(0.08, 0.66, 0.24, MAT.gold, -29.62, 3.9, dz);
    arch.addBox(0.2, 0.06, 0.56, MAT.brass, -29.5, 3.82, dz);
    for (const off of [-0.21, 0.21]) {
      arch.addBox(0.12, 0.14, 0.12, MAT.brass, -29.42, 3.9, dz + off);
      arch.add(new THREE.SphereGeometry(0.09, 12, 10), MAT.bulb, matrixAt(-29.41, 4.03, dz + off, 0, 0, 0, 1, 1.6, 1));
    }
    sconceSpots.push(new THREE.Vector3(-29.34, 4.03, dz));
  }
  // Glowing CASINO sign above the entrance doors
  arch.addBox(0.09, 1.08, 3.95, MAT.woodDark, -29.42, 5.44, 0);
  arch.addBox(0.07, 0.055, 4.02, MAT.gold, -29.365, 6.0, 0);
  arch.addBox(0.07, 0.055, 4.02, MAT.gold, -29.365, 4.88, 0);
  arch.addBox(0.07, 1.16, 0.055, MAT.gold, -29.365, 5.44, -1.98);
  arch.addBox(0.07, 1.16, 0.055, MAT.gold, -29.365, 5.44, 1.98);
  const casinoSignTex = canvasTexture(1024, 240, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255,196,92,.8)'; ctx.shadowBlur = 24;
    ctx.fillStyle = '#f6dc98'; ctx.font = '600 142px Georgia'; ctx.fillText('CASINO', w / 2, 104);
    ctx.shadowBlur = 8; ctx.fillStyle = '#dcb873'; ctx.font = '600 27px Georgia'; ctx.fillText('♦   P R I V A T E   G A M I N G   F L O O R   ♦', w / 2, 202);
  }, { repeat: false });
  const casinoSign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.84), new THREE.MeshBasicMaterial({ map: casinoSignTex, transparent: true, toneMapped: false }));
  casinoSign.rotation.y = Math.PI / 2; casinoSign.position.set(-29.33, 5.44, 0); scene.add(casinoSign);

  // ---------- Coffered ceiling beams + gold inlay ----------
  for (const bz of [-15, -10, -5, 0, 5, 10, 15]) {
    arch.addBox(60, 0.36, 0.34, MAT.beam, 0, 8.22, bz);
    arch.addBox(60, 0.045, 0.09, MAT.gold, 0, 8.03, bz);
  }
  for (const bx of [-24, -16, -8, 0, 8, 16, 24]) {
    arch.addBox(0.34, 0.36, 40, MAT.beam, bx, 8.22, 0);
    arch.addBox(0.09, 0.045, 40, MAT.gold, bx, 8.03, 0);
  }
  for (const bx of [-24, -16, -8, 0, 8, 16, 24]) for (const bz of [-15, -10, -5, 0, 5, 10, 15]) {
    arch.add(new THREE.CylinderGeometry(0.24, 0.24, 0.045, 16), MAT.brass, matrixAt(bx, 8.05, bz));
    arch.add(new THREE.OctahedronGeometry(0.1, 0), MAT.gold, matrixAt(bx, 8.015, bz, Math.PI / 2, 0, 0, 1, 0.35, 1));
  }
  arch.build(scene, { castShadow: false, receiveShadow: true, name: 'architectureStatic' });
  addStaticCollider(-30, 30, -20.4, -19.3);
  addStaticCollider(-30, 30, 19.3, 20.4);
  addStaticCollider(-30.5, -29.3, -20.4, 20.4);
  addStaticCollider(29.3, 30.5, -20.4, 20.4);

  // ---------- Entrance red-carpet runner ----------
  const runnerMat = new THREE.MeshStandardMaterial({ map: runnerTex, roughness: 0.94, metalness: 0.0, emissive: 0x2a070c, emissiveIntensity: 0.35, envMapIntensity: 0.12 });
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 7.4), runnerMat);
  runner.geometry.rotateX(-Math.PI / 2);
  runner.rotation.y = -Math.PI / 2; // canvas top -> +X (into the hall)
  runner.position.set(-25.5, 0.02, 0); runner.receiveShadow = true; runner.name = 'entranceRunner'; scene.add(runner);

  // Entrance columns
  for (const ez of [-2.95, 2.95]) {
    scene.add(spawnProp('column', { x: -29.02, y: 0, z: ez, scale: 0.72 }));
    addStaticCollider(-29.45, -28.58, ez - 0.42, ez + 0.42);
  }
  // Velvet-rope stanchions (Blender posts) + ropes
  const posts = [[-27.8, -1.75], [-25.2, -1.75], [-27.8, 1.75], [-25.2, 1.75]];
  for (const [px, pz] of posts) {
    scene.add(spawnProp('stanchion', { x: px, y: 0, z: pz, rotY: px * 0.7 }));
    addStaticCollider(px - 0.16, px + 0.16, pz - 0.16, pz + 0.16);
  }
  for (const s of [-1, 1]) {
    const p0 = new THREE.Vector3(-27.8, 0.94, s * 1.75), p1 = new THREE.Vector3(-25.2, 0.94, s * 1.75);
    const ctrl = new THREE.Vector3(-26.5, 0.58, s * 1.75);
    const curve = new THREE.QuadraticBezierCurve3(p0, ctrl, p1);
    const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 26, 0.04, 8, false), MAT.velvetRope);
    rope.name = 'velvetRope'; scene.add(rope);
  }

  // ---------- Central rotunda: floor medallion, dome, columns ----------
  const discMat = new THREE.MeshStandardMaterial({ map: makeRotundaDiscTexture(), roughness: 0.5, metalness: 0.12, emissive: 0x0d1a22, emissiveIntensity: 0.45, envMapIntensity: 0.55, transparent: true });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(3.45, 72), discMat);
  disc.rotation.x = -Math.PI / 2; disc.position.set(0, 0.024, 0); disc.receiveShadow = true; disc.name = 'rotundaFloor'; scene.add(disc);
  // Gold floor ring at the outer edge of the rotunda
  const ringM = new StaticMerger();
  ringM.add(new THREE.TorusGeometry(3.5, 0.045, 8, 80), MAT.gold, matrixAt(0, 0.03, 0, Math.PI / 2, 0, 0));
  ringM.build(scene, { castShadow: false, receiveShadow: true, name: 'rotundaRing' });

  // Rotunda columns: seven grand fluted marble columns around the roulette salon
  for (const deg of [0, 45, 90, 135, 225, 270, 315]) {
    const a = deg * Math.PI / 180, px = Math.cos(a) * 5.75, pz = Math.sin(a) * 5.75;
    scene.add(spawnProp('column', { x: px, y: 0, z: pz, rotY: -a }));
    addStaticCollider(px - 0.55, px + 0.55, pz - 0.55, pz + 0.55);
  }

  // Dome ceiling: cream-and-gold drum, lapis painted cupola, glowing cove ring
  const domeMat = new THREE.MeshStandardMaterial({ map: makeDomeTexture(), roughness: 0.7, metalness: 0.1, emissive: 0x7386b0, emissiveIntensity: 0.34, envMapIntensity: 0.3 });
  const dome = new THREE.Mesh(new THREE.CircleGeometry(3.42, 72), domeMat);
  dome.rotation.x = Math.PI / 2; dome.position.set(0, 8.335, 0); dome.name = 'rotundaDome'; scene.add(dome);
  const domeRing = new StaticMerger();
  domeRing.add(new THREE.TorusGeometry(3.44, 0.085, 10, 80), MAT.gold, matrixAt(0, 8.24, 0, Math.PI / 2, 0, 0));
  domeRing.add(new THREE.TorusGeometry(3.52, 0.035, 8, 80), MAT.cove, matrixAt(0, 8.2, 0, Math.PI / 2, 0, 0));
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.62, 3.52, 0.36, 72, 1, true), new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.8, emissive: 0x5f5034, emissiveIntensity: 0.4, side: THREE.DoubleSide }));
  drum.position.set(0, 8.22, 0); scene.add(drum);
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2;
    domeRing.add(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 6), MAT.gold, matrixAt(Math.cos(a) * 3.56, 8.22, Math.sin(a) * 3.56));
  }
  domeRing.build(scene, { castShadow: false, receiveShadow: false, name: 'domeRings' });

  // ---------- Zone rugs (inlaid over the wall-to-wall carpet) ----------
  const rugMats = {
    bj: new THREE.MeshStandardMaterial({ map: bjRugTex, roughness: 0.95, emissive: 0x0b1c15, emissiveIntensity: 0.32, envMapIntensity: 0.15 }),
    poker: new THREE.MeshStandardMaterial({ map: pokerRugTex, roughness: 0.95, emissive: 0x220b14, emissiveIntensity: 0.36, envMapIntensity: 0.15 }),
    lounge: new THREE.MeshStandardMaterial({ map: loungeRugTex, roughness: 0.95, emissive: 0x0a1124, emissiveIntensity: 0.34, envMapIntensity: 0.15 })
  };
  const addZoneRug = (mat, wAlongZ, hAlongX, x, z, name) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wAlongZ, hAlongX), mat);
    mesh.geometry.rotateX(-Math.PI / 2); mesh.rotation.y = -Math.PI / 2;
    mesh.position.set(x, 0.019, z); mesh.receiveShadow = true; mesh.name = name; scene.add(mesh);
  };
  addZoneRug(rugMats.bj, 4.9, 5.6, -11.7, -8.2, 'bjRug1');
  addZoneRug(rugMats.bj, 4.9, 5.6, -11.7, 8.2, 'bjRug2');
  addZoneRug(rugMats.poker, 5.3, 5.6, 8.8, -10.8, 'pokerRug');
  addZoneRug(rugMats.lounge, 17.4, 4.5, 20.95, 0, 'loungeRug');
}

/* ============================================================
   CASHIER CAGE — north wall, near the entrance
   ============================================================ */
function buildCashier() {
  const cm = new StaticMerger();
  const X0 = -24.9, X1 = -17.9, CX = (X0 + X1) / 2, WIDTH = X1 - X0;
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x5a3520, map: woodTex, roughness: 0.32, metalness: 0.15, emissive: 0x2e180a, emissiveIntensity: 0.5, envMapIntensity: 0.8 });
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x7a4b2b, map: woodTex, roughness: 0.42, metalness: 0.08, emissive: 0x3c200d, emissiveIntensity: 0.45, envMapIntensity: 0.6 });
  // counter cabinet & top
  cm.addBox(WIDTH, 1.04, 0.66, counterMat, CX, 0.52, -18.95);
  cm.addBox(WIDTH + 0.24, 0.07, 0.84, MAT.gold, CX, 1.08, -18.92);
  cm.addBox(WIDTH + 0.32, 0.08, 0.9, MAT.woodGloss, CX, 1.135, -18.9);
  cm.addBox(WIDTH + 0.2, 0.05, 0.78, MAT.gold, CX, 0.08, -18.95);
  for (let i = 0; i < 5; i++) {
    const px = X0 + 0.75 + i * 1.6;
    cm.addBox(1.34, 0.66, 0.05, panelMat, px, 0.56, -18.6);
    cm.addBox(1.4, 0.04, 0.06, MAT.woodRail, px, 0.88, -18.585);
    cm.addBox(1.4, 0.04, 0.06, MAT.woodRail, px, 0.24, -18.585);
  }
  // warm strip under the counter lip
  cm.addBox(WIDTH, 0.035, 0.03, MAT.cove, CX, 1.012, -18.59);
  // brass grille: vertical bars + rails
  for (let x = X0 + 0.12; x <= X1 - 0.1; x += 0.155) cm.addBox(0.026, 1.84, 0.026, MAT.brass, x, 2.08, -18.72);
  for (const y of [1.25, 2.15, 3.0]) cm.addBox(WIDTH, 0.05, 0.055, MAT.gold, CX, y, -18.72);
  // counter window posts
  for (const px of [X0, CX, X1]) cm.addBox(0.22, 2.0, 0.24, MAT.woodDark, px, 2.1, -18.68);
  // canopy & sign backing
  cm.addBox(WIDTH + 0.5, 0.26, 1.0, MAT.woodDark, CX, 3.28, -19.15);
  cm.addBox(WIDTH + 0.56, 0.06, 1.06, MAT.gold, CX, 3.14, -19.15);
  // teller back counter shelves
  cm.addBox(WIDTH - 0.6, 0.07, 0.42, MAT.woodRail, CX, 2.0, -19.45);
  cm.addBox(WIDTH - 0.6, 0.07, 0.42, MAT.woodRail, CX, 2.6, -19.45);
  // chip racks + trays on the back shelf
  for (let i = 0; i < 9; i++) {
    const px = X0 + 0.7 + i * 0.78;
    cm.addBox(0.52, 0.1, 0.26, i % 2 ? MAT.woodDark : MAT.woodGloss, px, 2.08, -19.44);
    cm.addBox(0.09, 0.26, 0.09, MAT.brass, px - 0.17, 2.26, -19.44);
    cm.addBox(0.08, 0.3, 0.08, MAT.brass, px + 0.17, 2.28, -19.44);
  }
  cm.build(scene, { castShadow: false, receiveShadow: true, name: 'cashierStatic' });
  // warm back wall glow behind the grille
  const backTex = canvasTexture(1024, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a2114'); g.addColorStop(0.5, '#7a4a24'); g.addColorStop(1, '#2a160d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const rg = ctx.createRadialGradient(w / 2, h * 0.42, 20, w / 2, h * 0.42, w * 0.6); rg.addColorStop(0, 'rgba(255,214,150,.5)'); rg.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(240,206,140,.35)'; ctx.lineWidth = 3;
    for (let x = 0; x < w; x += 128) { ctx.strokeRect(x + 14, 20, 100, h - 40); }
  }, { repeat: false });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH - 0.3, 2.15), new THREE.MeshBasicMaterial({ map: backTex, toneMapped: false, color: 0xd8bd97 }));
  back.position.set(CX, 2.12, -19.585); scene.add(back);
  // lightbox sign
  const signTex = makeMarqueeTexture('CASHIER', 'WINDOW 1 · WINDOW 2 · CHIP CAGE', { deep: '#24130c', glow: '#ffe1a0', accent: '#e0a654', h: 200, titleFont: '700 96px Georgia' });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.92), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }));
  sign.position.set(CX, 3.68, -18.56); scene.add(sign);
  // soft halo
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, color: 0xffc27a, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.set(CX, 2.2, -19.2); halo.scale.set(7.2, 4.2, 1); scene.add(halo);
  addStaticCollider(X0 - 0.2, X1 + 0.2, -20, -18.38);
}

/* ============================================================
   BAR — backlit shelves, bottles, brass rail, Blender bar stools
   ============================================================ */
function buildBar() {
  const bar = new StaticMerger();
  const barFrontMat = new THREE.MeshStandardMaterial({ color: 0x603b22, map: woodTex, roughness: 0.42, metalness: 0.1, emissive: 0x3d210e, emissiveIntensity: 0.6, envMapIntensity: 0.6 });
  const barPanelMat = new THREE.MeshStandardMaterial({ color: 0x7a4b2b, map: woodTex, roughness: 0.44, metalness: 0.08, emissive: 0x45260f, emissiveIntensity: 0.55, envMapIntensity: 0.6 });
  const stripMat = new THREE.MeshStandardMaterial({ color: 0xf6b768, roughness: 0.45, emissive: 0xd07a2c, emissiveIntensity: 1.0 });
  bar.addBox(0.95, 1.02, 21.6, barFrontMat, 26.25, 0.51, 0);
  bar.addBox(0.08, 0.14, 21.6, MAT.woodRail, 25.8, 1.02, 0);
  bar.addBox(1.28, 0.14, 22.5, MAT.woodGloss, 26.12, 1.11, 0);
  bar.addBox(1.36, 0.045, 22.56, MAT.gold, 26.12, 1.045, 0);
  bar.addBox(0.15, 0.075, 21.62, MAT.woodRail, 25.685, 0.972, 0);
  bar.addBox(0.035, 0.03, 21.5, stripMat, 25.595, 0.955, 0);
  for (let z = -10; z <= 10; z += 2) {
    bar.addBox(0.06, 0.62, 1.5, barPanelMat, 25.745, 0.55, z);
    bar.addBox(0.035, 0.04, 1.56, MAT.woodRail, 25.71, 0.89, z);
    bar.addBox(0.035, 0.04, 1.56, MAT.woodRail, 25.71, 0.21, z);
    bar.addBox(0.035, 0.68, 0.04, MAT.woodRail, 25.71, 0.55, z - 0.78);
    bar.addBox(0.035, 0.68, 0.04, MAT.woodRail, 25.71, 0.55, z + 0.78);
  }
  bar.addCylinder(0.045, 0.045, 21.8, MAT.brass, 25.28, 0.24, 0, 12, Math.PI / 2, 0, 0);
  for (let z = -9.5; z <= 9.5; z += 2.8) bar.addBox(0.48, 0.055, 0.07, MAT.brass, 25.52, 0.22, z);
  bar.addBox(1.0, 1.85, 20.2, MAT.woodDark, 29.2, 0.925, 0);
  bar.addBox(1.12, 0.11, 20.8, MAT.woodRail, 29.08, 1.9, 0);
  bar.addBox(1.18, 0.04, 20.9, MAT.gold, 29.08, 1.98, 0);
  for (const z of [-10.3, -5.15, 0, 5.15, 10.3]) {
    bar.addBox(0.42, 3.7, 0.22, MAT.woodDark, 29.16, 3.45, z);
    bar.addBox(0.46, 0.09, 0.32, MAT.gold, 29.15, 2.05, z);
    bar.addBox(0.46, 0.09, 0.32, MAT.gold, 29.15, 5.22, z);
  }
  const shelfYs = [2.55, 3.14, 3.73, 4.32];
  for (const sy of shelfYs) {
    bar.addBox(0.36, 0.055, 19.7, MAT.woodRail, 29.12, sy, 0);
    bar.addBox(0.045, 0.045, 19.7, MAT.gold, 28.94, sy + 0.01, 0);
  }
  bar.addBox(0.58, 0.34, 21.3, MAT.woodDark, 29.15, 5.24, 0);
  bar.addBox(0.62, 0.065, 21.4, MAT.gold, 29.11, 5.06, 0);
  const bottleMats = [
    new THREE.MeshStandardMaterial({ color: 0x1f8a54, roughness: 0.18, metalness: 0.15, emissive: 0x0c482a, emissiveIntensity: 0.8 }),
    new THREE.MeshStandardMaterial({ color: 0xc97824, roughness: 0.18, metalness: 0.15, emissive: 0x5a310a, emissiveIntensity: 0.8 }),
    new THREE.MeshStandardMaterial({ color: 0x3f84bf, roughness: 0.16, metalness: 0.18, emissive: 0x143752, emissiveIntensity: 0.8 }),
    new THREE.MeshStandardMaterial({ color: 0xa62a37, roughness: 0.18, metalness: 0.15, emissive: 0x4f1018, emissiveIntensity: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.2, metalness: 0.1, emissive: 0x5b4d35, emissiveIntensity: 0.6 })
  ];
  const rnd = seeded(9477);
  for (const sy of shelfYs) {
    let z = -9.55 + rnd() * 0.2;
    while (z < 9.5) {
      const d = 0.34 + rnd() * 0.22, zz = z + d * 0.5;
      if (![-10.3, -5.15, 0, 5.15, 10.3].some((pz) => Math.abs(zz - pz) < 0.34)) {
        const h = 0.3 + rnd() * 0.17, mat = bottleMats[Math.floor(rnd() * bottleMats.length)], x = 29.02 + (rnd() - 0.5) * 0.07, y0 = sy + 0.028;
        bar.add(new THREE.CylinderGeometry(0.072, 0.084, h * 0.62, 10), mat, matrixAt(x, y0 + h * 0.31, zz));
        bar.add(new THREE.CylinderGeometry(0.028, 0.072, h * 0.18, 10), mat, matrixAt(x, y0 + h * 0.62 + h * 0.09, zz));
        bar.add(new THREE.CylinderGeometry(0.03, 0.03, h * 0.23, 8), mat, matrixAt(x, y0 + h * 0.80 + h * 0.115, zz));
        bar.add(new THREE.CylinderGeometry(0.033, 0.033, 0.035, 8), MAT.gold, matrixAt(x, y0 + h + 0.018, zz));
      }
      z += d;
    }
  }
  bar.build(scene, { castShadow: false, receiveShadow: true, name: 'barStatic' });
  // Blender bar stools along the counter
  for (const z of [-8.1, -5.4, -2.7, 0, 2.7, 5.4, 8.1]) {
    scene.add(spawnProp('bar_stool', { x: 24.95, y: 0, z, rotY: z * 0.4 }));
  }
  // backlit glow
  const backGlow = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 3.05), new THREE.MeshBasicMaterial({ map: barBackTex, toneMapped: false, color: 0xe0c39b }));
  backGlow.rotation.y = -Math.PI / 2; backGlow.position.set(29.57, 3.44, 0); scene.add(backGlow);
  // Bar plaque
  const barPlaqueMat = new THREE.MeshBasicMaterial({ map: makePlaqueTexture('THE GILDED BAR', 'COCKTAILS · SPIRITS · LATE NIGHTS'), toneMapped: false });
  const barPlaque = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.4), barPlaqueMat);
  barPlaque.rotation.y = -Math.PI / 2; barPlaque.position.set(29.5, 6.9, 0); scene.add(barPlaque);
  // One long brass globe pendant run over the counter
  const pend = new StaticMerger();
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0xcda355, metalness: 0.72, roughness: 0.28, emissive: 0x4a3110, emissiveIntensity: 0.7, side: THREE.DoubleSide });
  for (const pz of [-8.1, -4.05, 0, 4.05, 8.1]) {
    addRod(pend, 25.95, 8.36, pz, 25.95, 6.42, pz, 0.022, MAT.brass, 6);
    pend.add(new THREE.CylinderGeometry(0.07, 0.35, 0.26, 22, 1, true), shadeMat, matrixAt(25.95, 6.29, pz));
    pend.add(new THREE.SphereGeometry(0.078, 14, 10), MAT.bulb, matrixAt(25.95, 6.13, pz));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, color: 0xffbd6c, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.set(25.9, 6.14, pz); halo.scale.set(2.5, 2.0, 1); scene.add(halo);
  }
  pend.build(scene, { castShadow: false, receiveShadow: false, name: 'barPendants' });
  addStaticCollider(24.0, 30, -11.6, 11.6);
}

/* ============================================================
   BAR LOUNGE — cocktail tables, stools, seated patrons
   ============================================================ */
let seatedCount = 0;
function addPatron(x, z, rotY, look, extra = {}) {
  const idx = (seatedCount * 3 + 1) % NPC_LOOKS.length;
  const l = look || NPC_LOOKS[idx];
  seatedCount++;
  return people.addSeated(scene, x, z, rotY, {
    suit: l.suit, shirt: l.shirt, tie: l.tie, tieMode: l.tieMode, skin: l.skin, hair: l.hair, hairLong: !!l.hairLong,
    hat: l.hat ?? null, scale: l.scale * 0.985, ...extra
  });
}
function buildLounge() {
  const tm = new StaticMerger();
  const tablePos = [[20.9, -6.3], [20.9, 0], [20.9, 6.3]];
  for (const [tx, tz] of tablePos) {
    // round cocktail table
    tm.addCylinder(0.04, 0.055, 1.02, MAT.brass, tx, 0.53, tz, 14);
    tm.addCylinder(0.25, 0.3, 0.05, MAT.brass, tx, 0.03, tz, 22);
    tm.addCylinder(0.42, 0.42, 0.055, MAT.woodGloss, tx, 1.085, tz, 30);
    tm.add(new THREE.TorusGeometry(0.425, 0.028, 8, 34), MAT.gold, matrixAt(tx, 1.082, tz, Math.PI / 2, 0, 0));
    tm.addCylinder(0.19, 0.215, 0.03, MAT.gold, tx, 0.09, tz, 22);
    // candle lamp
    tm.addCylinder(0.055, 0.065, 0.075, MAT.gold, tx, 1.165, tz, 14);
    tm.add(new THREE.SphereGeometry(0.038, 12, 9), MAT.bulb, matrixAt(tx, 1.225, tz, 0, 0, 0, 1, 1.5, 1));
    addCandleHalo(tx, 1.24, tz);
    // two stools, facing the table
    for (const s of [-1, 1]) {
      const sz = tz + s * 0.8;
      scene.add(spawnProp('bar_stool', { x: tx, y: 0, z: sz, rotY: s * 0.5, scale: 0.94 }));
    }
    addStaticCollider(tx - 0.5, tx + 0.5, tz - 1.14, tz + 1.14);
  }
  tm.build(scene, { castShadow: false, receiveShadow: true, name: 'loungeTables' });
  // Patrons at the cocktail tables (seated facing each other)
  addPatron(20.9, -7.1, 0, NPC_LOOKS[1], { seatH: 0.93, armRest: true });
  addPatron(20.9, -5.5, Math.PI, NPC_LOOKS[4], { seatH: 0.93, armRest: true });
  addPatron(20.9, -0.8, 0, NPC_LOOKS[2], { seatH: 0.93, armRest: true });
  addPatron(20.9, 0.8, Math.PI, NPC_LOOKS[7], { seatH: 0.93, armRest: true });
  addPatron(20.9, 7.1, Math.PI, NPC_LOOKS[8], { seatH: 0.93, armRest: true });
  // Patrons on the bar stools
  addPatron(24.9, -5.4, Math.PI / 2, NPC_LOOKS[0], { seatH: 0.99 });
  addPatron(24.9, 0.0, Math.PI / 2, NPC_LOOKS[5], { seatH: 0.99 });
  addPatron(24.9, 5.4, Math.PI / 2, NPC_LOOKS[3], { seatH: 0.99 });
}
const candleHalos = [];
function addCandleHalo(x, y, z) {
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, color: 0xffc178, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.set(x, y, z); halo.scale.set(0.8, 0.8, 1); scene.add(halo);
  candleHalos.push(halo);
}

/* ============================================================
   SLOTS CANOPY (JACKPOT ALLEY) — canopy, marquee, columns, pendants
   ============================================================ */
function buildSlotsAlley() {
  const cm = new StaticMerger();
  const X0 = 11.95, X1 = 19.25, CX = (X0 + X1) / 2;
  const ZFRONT = 17.05, ZWALL = 19.7, CDEPTH = ZWALL - ZFRONT;
  // canopy slab
  cm.addBox(X1 - X0, 0.22, CDEPTH, MAT.woodDark, CX, 3.72, (ZFRONT + ZWALL) / 2);
  cm.addBox(X1 - X0 + 0.2, 0.07, 0.16, MAT.gold, CX, 3.56, ZFRONT + 0.06);
  cm.addBox(X1 - X0 + 0.1, 0.075, CDEPTH, MAT.gold, CX, 3.85, (ZFRONT + ZWALL) / 2);
  // fascia front board
  cm.addBox(X1 - X0 + 0.24, 0.74, 0.14, MAT.woodGloss, CX, 3.84, ZFRONT - 0.02);
  cm.addBox(X1 - X0 + 0.3, 0.065, 0.2, MAT.gold, CX, 3.5, ZFRONT - 0.03);
  cm.addBox(X1 - X0 + 0.3, 0.065, 0.2, MAT.gold, CX, 4.19, ZFRONT - 0.03);
  // underside cove light strips
  for (const lz of [17.55, 18.3, 19.05]) cm.addBox(X1 - X0 - 0.7, 0.035, 0.11, MAT.cove, CX, 3.595, lz);
  cm.build(scene, { castShadow: false, receiveShadow: true, name: 'slotsCanopy' });
  // front support columns (Blender)
  for (const cx of [12.15, 19.05]) {
    scene.add(spawnProp('column', { x: cx, y: 0, z: 17.3, scale: 0.455 }));
    addStaticCollider(cx - 0.34, cx + 0.34, 17.3 - 0.34, 17.3 + 0.34);
  }
  // marquee fascia sign
  const marqueeTex = makeMarqueeTexture('JACKPOT ALLEY', 'GOLDEN 7s  ·  LUCKY BELLS  ·  CHERRY DASH', { deep: '#330b22', glow: '#ffd27a', accent: '#ff7b54', h: 176, titleFont: '700 92px Georgia' });
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(6.9, 0.92), new THREE.MeshBasicMaterial({ map: marqueeTex, toneMapped: false }));
  marquee.rotation.y = Math.PI; marquee.position.set(CX, 3.85, ZFRONT - 0.1); scene.add(marquee);
  // wall sign above the canopy
  const wallTex = makeMarqueeTexture('LUCKY REELS', 'SLOTS  ·  SINGLE PAYLINE  ·  UP TO 300×', { deep: '#14143a', glow: '#ffe4a6', accent: '#8fd7ff', h: 200, titleFont: '700 98px Georgia' });
  const wallSign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.2), new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false }));
  wallSign.rotation.y = Math.PI; wallSign.position.set(CX, 5.75, 19.54); scene.add(wallSign);
  // pendant lamps over each machine
  const pm = new StaticMerger();
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0xcda355, metalness: 0.72, roughness: 0.28, emissive: 0x4a3110, emissiveIntensity: 0.7, side: THREE.DoubleSide });
  for (const px of [13.3, 15.6, 17.9]) {
    addRod(pm, px, 3.6, 18.05, px, 3.35, 18.05, 0.02, MAT.brass, 6);
    pm.add(new THREE.CylinderGeometry(0.06, 0.3, 0.22, 20, 1, true), shadeMat, matrixAt(px, 3.24, 18.05));
    pm.add(new THREE.SphereGeometry(0.068, 14, 10), MAT.bulb, matrixAt(px, 3.09, 18.05));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, color: 0xffc477, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.set(px, 3.12, 18.05); halo.scale.set(2.4, 1.9, 1); scene.add(halo);
  }
  pm.build(scene, { castShadow: false, receiveShadow: false, name: 'slotPendants' });
  addStaticCollider(12.35, 18.85, 18.52, 19.75);
}

/* ============================================================
   PIT COLONNADE + POKER ALCOVE SCREEN
   ============================================================ */
function buildPitColonnade() {
  const beam = new StaticMerger();
  for (const z of [-12.2, -4.2, 4.2, 12.2]) {
    scene.add(spawnProp('column', { x: -8.6, y: 0, z, rotY: 0, scale: 0.82 }));
    addStaticCollider(-9.15, -8.05, z - 0.55, z + 0.55);
  }
  for (const zc of [-8.2, 8.2]) {
    beam.addBox(0.34, 0.42, 8.0, MAT.beam, -8.6, 6.5, zc);
    beam.addBox(0.39, 0.075, 8.05, MAT.gold, -8.6, 6.72, zc);
    beam.addBox(0.39, 0.075, 8.05, MAT.gold, -8.6, 6.29, zc);
    // decorative corbels under beam ends
    for (const s of [-1, 1]) {
      beam.addBox(0.26, 0.34, 0.34, MAT.woodRail, -8.6, 6.08, zc + s * 3.55);
    }
  }
  beam.build(scene, { castShadow: false, receiveShadow: true, name: 'pitBeams' });
}

function buildPokerAlcove() {
  const CX = 8.8, CZ = -10.8, SX = 11.55;
  const Z0 = -14.5, Z1 = -7.1, Y0 = 0.22, Y1 = 4.55;
  const sc = new StaticMerger();
  // amber glass backdrop
  const glassGeo = new THREE.PlaneGeometry(Z1 - Z0, Y1 - Y0);
  const glass = new THREE.Mesh(glassGeo, MAT.amberGlass);
  glass.rotation.y = -Math.PI / 2; glass.position.set(SX + 0.04, (Y0 + Y1) / 2, (Z0 + Z1) / 2); scene.add(glass);
  // walnut frame: sill, rails, stiles, cornice
  sc.addBox(0.2, 0.24, Z1 - Z0 + 0.3, MAT.woodRail, SX, Y0 - 0.04, (Z0 + Z1) / 2);
  sc.addBox(0.16, 0.1, Z1 - Z0, MAT.woodDark, SX, 1.25, (Z0 + Z1) / 2);
  sc.addBox(0.16, 0.1, Z1 - Z0, MAT.woodDark, SX, 2.5, (Z0 + Z1) / 2);
  sc.addBox(0.16, 0.1, Z1 - Z0, MAT.woodDark, SX, 3.75, (Z0 + Z1) / 2);
  const bays = 5, bayW = (Z1 - Z0) / bays;
  for (let i = 0; i <= bays; i++) {
    const z = Z0 + i * bayW;
    sc.addBox(0.2, Y1 - Y0 + 0.2, 0.16, MAT.woodDark, SX, (Y0 + Y1) / 2, z);
    sc.addBox(0.24, Y1 - Y0 + 0.24, 0.05, MAT.gold, SX - 0.06, (Y0 + Y1) / 2, z);
  }
  // cornice
  sc.addBox(0.42, 0.26, Z1 - Z0 + 0.6, MAT.woodDark, SX - 0.02, Y1 + 0.16, (Z0 + Z1) / 2);
  sc.addBox(0.48, 0.07, Z1 - Z0 + 0.7, MAT.gold, SX - 0.02, Y1 + 0.31, (Z0 + Z1) / 2);
  sc.addBox(0.36, 0.07, Z1 - Z0 + 0.5, MAT.gold, SX - 0.04, Y1 + 0.02, (Z0 + Z1) / 2);
  // gold diamond lattice in every bay
  for (let i = 0; i < bays; i++) {
    const zc = Z0 + (i + 0.5) * bayW;
    // two crossing diagonals per tall bay, drawn as rods on the face toward the table
    for (const [ya, yb, dir] of [[0.34, 1.25, 1], [2.5, 3.75, 1], [1.25, 2.5, 1]]) {
      const za = zc - dir * (bayW / 2 - 0.12), zb = zc + dir * (bayW / 2 - 0.12);
      addRod(sc, SX - 0.07, ya, za, SX - 0.07, yb, zb, 0.022, MAT.gold, 6);
      addRod(sc, SX - 0.07, yb, za, SX - 0.07, ya, zb, 0.022, MAT.gold, 6);
    }
  }
  sc.build(scene, { castShadow: false, receiveShadow: true, name: 'pokerScreen' });
  // flanking Blender columns (tall portal)
  for (const z of [-15.25, -6.35]) {
    scene.add(spawnProp('column', { x: SX, y: 0, z, scale: 0.82 }));
    addStaticCollider(SX - 0.55, SX + 0.55, z - 0.55, z + 0.55);
  }
  // sign over the screen
  const tex = makePlaqueTexture('POKER ROOM', "TEXAS HOLD'EM  ·  FIXED LIMIT $5 / $10", { titleFont: '600 108px Georgia' });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.82), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  sign.rotation.y = -Math.PI / 2; sign.position.set(SX - 0.24, 5.3, CZ); scene.add(sign);
  addStaticCollider(SX - 0.25, SX + 0.25, Z0 - 0.1, Z1 + 0.1);
}

/* ============================================================
   CHANDELIERS — Blender-authored fixtures + additive halos
   ============================================================ */
const CHANDELIERS = [
  { x: 0, y: 8.31, z: 0, s: 1.52, haloY: 6.35, hw: 8.6, hh: 6.4, op: 0.34, grand: true },
  { x: -11.2, y: 8.28, z: -8.2, s: 0.82, haloY: 6.72, hw: 4.3, hh: 3.2, op: 0.4 },
  { x: -11.2, y: 8.28, z: 8.2, s: 0.82, haloY: 6.72, hw: 4.3, hh: 3.2, op: 0.4 },
  { x: 8.8, y: 8.28, z: -10.8, s: 0.76, haloY: 6.8, hw: 4.0, hh: 3.0, op: 0.4 },
  { x: 15.6, y: 8.28, z: 14.9, s: 0.8, haloY: 6.75, hw: 4.2, hh: 3.1, op: 0.38 },
  { x: 22.5, y: 8.28, z: 0, s: 0.95, haloY: 6.42, hw: 4.9, hh: 3.6, op: 0.4 },
  { x: 22.5, y: 8.28, z: -7.4, s: 0.68, haloY: 6.9, hw: 3.6, hh: 2.7, op: 0.34 },
  { x: 22.5, y: 8.28, z: 7.4, s: 0.68, haloY: 6.9, hw: 3.6, hh: 2.7, op: 0.34 },
  { x: -24.8, y: 8.28, z: 0, s: 0.9, haloY: 6.55, hw: 4.7, hh: 3.5, op: 0.42 }
];
function buildChandeliers() {
  const roses = new StaticMerger();
  for (const c of CHANDELIERS) {
    scene.add(spawnProp('chandelier', { x: c.x, y: c.y, z: c.z, scale: c.s, rotY: c.x * 0.37 + c.z * 0.19 }));
    if (!c.grand) {
      // ceiling rose medallion under the coffer
      const r = 0.62 * c.s;
      roses.add(new THREE.CylinderGeometry(r, r, 0.06, 24), MAT.woodDark, matrixAt(c.x, c.y + 0.02, c.z));
      roses.add(new THREE.TorusGeometry(r * 1.06, 0.035, 6, 26), MAT.gold, matrixAt(c.x, c.y, c.z, Math.PI / 2, 0, 0));
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, color: 0xffc56d, transparent: true, opacity: c.op, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.set(c.x, c.haloY, c.z); halo.scale.set(c.hw, c.hh, 1); scene.add(halo);
    chandelierHalos.push({ sprite: halo, base: c.op, phase: c.x * 0.17 + c.z * 0.11, hw: c.hw, hh: c.hh });
  }
  roses.build(scene, { castShadow: false, receiveShadow: false, name: 'chandelierRoses' });
  // Soft additive glows around every wall sconce.
  for (const p of sconceSpots) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, color: 0xffb35f, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.copy(p); halo.scale.set(1.25, 1.45, 1); scene.add(halo);
  }
}

/* ============================================================
   HANGING PLAQUES, POTTED PALMS
   ============================================================ */
function addHangingSign(title, sub, x, y, z, rotY, w, h, { rods = true, doubleFaced = true, titleFont, titleColor, subColor, topY = 8.32 } = {}) {
  const tex = makePlaqueTexture(title, sub, { titleFont, titleColor, subColor });
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.FrontSide });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  front.position.set(x, y, z); front.rotation.y = rotY; scene.add(front);
  if (doubleFaced) {
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const nx = Math.sin(rotY), nz = Math.cos(rotY);
    back.position.set(x - nx * 0.022, y, z - nz * 0.022); back.rotation.y = rotY + Math.PI; scene.add(back);
  }
  if (rods) {
    const rm = new StaticMerger();
    const rx = Math.cos(rotY), rz = -Math.sin(rotY);
    for (const f of [-0.34, 0.34]) addRod(rm, x + rx * w * f, y + h / 2 - 0.03, z + rz * w * f, x + rx * w * f, topY, z + rz * w * f, 0.022, MAT.brass, 6);
    rm.build(scene, { castShadow: false, receiveShadow: false, name: 'signRods' });
  }
}
function addPalm(merger, x, z, scale = 1) {
  merger.addCylinder(0.34 * scale, 0.28 * scale, 0.58 * scale, MAT.plantPot, x, 0.29 * scale, z, 16);
  merger.addCylinder(0.37 * scale, 0.37 * scale, 0.07 * scale, MAT.brass, x, 0.58 * scale, z, 16);
  merger.addCylinder(0.07 * scale, 0.1 * scale, 0.7 * scale, MAT.woodDark, x, 0.92 * scale, z, 8);
  merger.add(new THREE.SphereGeometry(0.5 * scale, 10, 8), MAT.leafDark, matrixAt(x, 1.32 * scale, z, 0, 0, 0, 1, 0.7, 1));
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + 0.3, r = 0.55 * scale, y = 1.55 * scale + (i % 2) * 0.1 * scale;
    merger.add(new THREE.SphereGeometry(0.5 * scale, 8, 6), i % 2 ? MAT.leaf : MAT.leafDark,
      matrixAt(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.35 * Math.sin(a), -a, -0.35 * Math.cos(a), 0.3, 0.07, 1.0));
  }
  addStaticCollider(x - 0.4 * scale, x + 0.4 * scale, z - 0.4 * scale, z + 0.4 * scale);
}
function buildSignsAndPlants() {
  // Pit signs hanging from the colonnade beams (readable from the entrance and the rotunda)
  addHangingSign('BLACKJACK PIT', 'PAYS 3 TO 2  ·  TABLES 1 & 2', -8.4, 5.55, -8.2, -Math.PI / 2, 3.2, 0.8, { titleFont: '600 104px Georgia', topY: 6.3 });
  addHangingSign('BLACKJACK PIT', 'PAYS 3 TO 2  ·  TABLES 1 & 2', -8.4, 5.55, 8.2, -Math.PI / 2, 3.2, 0.8, { titleFont: '600 104px Georgia', topY: 6.3 });
  // Potted palms around the zones (Blender columns and stanchions carry the rest)
  const plants = new StaticMerger();
  addPalm(plants, -28.4, -17.7, 1.1);
  addPalm(plants, -28.4, 17.7, 1.1);
  addPalm(plants, 28.3, -17.2, 1.05);
  addPalm(plants, 28.3, 17.2, 1.05);
  addPalm(plants, 10.85, 18.85, 0.95);
  addPalm(plants, 20.35, 18.85, 0.95);
  addPalm(plants, 4.9, -14.2, 0.92);
  addPalm(plants, -6.7, 15.2, 0.95);
  plants.build(scene, { castShadow: false, receiveShadow: true, name: 'palmsStatic' });
}

/* ============================================================
   LIGHTING — warm chandelier pools + 2 shadow spotlights
   ============================================================ */
const warmLights = [];
let coolLight, rouletteSpot, slotSpot;
function buildLights() {
  const ambient = new THREE.AmbientLight(0xffe0bd, 0.5); scene.add(ambient);
  for (const [x, y, z, col, inten, dist] of [
    [-11.4, 5.3, -8.2, 0xffb45c, 1.55, 13], [-11.4, 5.3, 8.2, 0xffb45c, 1.55, 13],
    [8.8, 5.2, -10.8, 0xffbb68, 1.5, 12.5], [15.6, 3.25, 17.9, 0xffc07a, 1.6, 8.5],
    [0, 5.6, 0, 0xffb866, 1.7, 14], [22.4, 5.0, 0, 0xffb05a, 1.55, 12],
    [20.9, 4.2, -6.3, 0xffbb6e, 1.0, 9], [-24.8, 5.1, 0, 0xffb968, 1.5, 12],
    [22.4, 4.4, 6.3, 0xffbb6e, 1.05, 9.5], [-21.4, 4.0, -18.0, 0xffbf7a, 1.1, 8]
  ]) {
    const l = new THREE.PointLight(col, inten, dist, 0);
    l.position.set(x, y, z); scene.add(l); warmLights.push(l);
  }
  coolLight = new THREE.DirectionalLight(0x7fa2de, 0.5);
  coolLight.position.set(-1, 7.2, -19); coolLight.target.position.set(2, 0, 4);
  scene.add(coolLight); scene.add(coolLight.target);

  rouletteSpot = new THREE.SpotLight(0xffe6ba, 2.1, 16, Math.PI / 4.8, 0.55, 0);
  rouletteSpot.position.set(0, 7.9, 0); rouletteSpot.target.position.set(0.15, 0.95, 0);
  rouletteSpot.castShadow = true; rouletteSpot.shadow.mapSize.set(1024, 1024);
  rouletteSpot.shadow.camera.near = 1; rouletteSpot.shadow.camera.far = 14; rouletteSpot.shadow.bias = -0.0006;
  scene.add(rouletteSpot); scene.add(rouletteSpot.target);

  slotSpot = new THREE.SpotLight(0xffe6c2, 1.9, 17, Math.PI / 4.6, 0.6, 0);
  slotSpot.position.set(15.6, 6.4, 13.4); slotSpot.target.position.set(15.6, 1.3, 18.8);
  slotSpot.castShadow = true; slotSpot.shadow.mapSize.set(1024, 1024);
  slotSpot.shadow.camera.near = 1; slotSpot.shadow.camera.far = 17; slotSpot.shadow.bias = -0.0006;
  scene.add(slotSpot); scene.add(slotSpot.target);
}

/* ============================================================
   DUST MOTES
   ============================================================ */
let dust = null;
function buildDust() {
  const count = 160; const base = new Float32Array(count * 3), pos = new Float32Array(count * 3), phases = new Float32Array(count);
  const rnd = seeded(3191);
  for (let i = 0; i < count; i++) {
    base[i * 3] = -27 + rnd() * 54; base[i * 3 + 1] = 1.1 + rnd() * 6.1; base[i * 3 + 2] = -17.5 + rnd() * 35;
    phases[i] = rnd() * Math.PI * 2; pos[i * 3] = base[i * 3]; pos[i * 3 + 1] = base[i * 3 + 1]; pos[i * 3 + 2] = base[i * 3 + 2];
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffdca6, size: 0.036, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  dust = new THREE.Points(geo, mat); dust.frustumCulled = false; dust.name = 'dustMotes'; scene.add(dust);
  dust.userData = { base, pos, phases, geo, count };
}
function updateDust(t, dt) {
  if (!dust) return;
  const { base, pos, phases, geo, count } = dust.userData;
  for (let i = 0; i < count; i++) {
    pos[i * 3] = base[i * 3] + Math.sin(t * 0.13 + phases[i]) * 0.3;
    pos[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.21 + phases[i] * 1.7) * 0.25;
    pos[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.11 + phases[i] * 0.8) * 0.3;
  }
  geo.attributes.position.needsUpdate = true;
}

export function buildWorld() {
  buildArchitecture();
  buildCashier();
  buildBar();
  buildLounge();
  buildSlotsAlley();
  buildPitColonnade();
  buildPokerAlcove();
  buildChandeliers();
  buildSignsAndPlants();
  buildLights();
  buildDust();
}
export { chandelierHalos, sconceSpots, warmLights, updateDust, haloTexture, candleHalos };
