import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  gsap, scene, els, state, audio, MAT, woodTex, TABLE_Y, CHIP_HEIGHT, CHIP_COLORS, chipPool, CardStage, cardSlotTex,
  makeCanvas, canvasTexture, seeded, roundRect, ellipseShape, extrudeTop, flatGeo, flatPlane, flatPrint,
  StaticMerger, matrixAt, addStaticCollider, makeChipColors, totalBet, makeBlackjackPrint, rouletteColor, randInt,
  round2, clamp, lerp, smoothstep, sleep, fmtMoney, MAX_ANISO, particles, cameraShake, celebrate, mod,
  RL_GRID, makeRouletteLayoutTexture, rouletteLayout, addRod
} from './core.js';
import { people } from './people.js';
import { showToast, changeBalance, ensureHouseMarker, updateActionBarStates, updateHUD, completePendingStand } from './ui.js';
import { spawnProp } from './assets.js';
/* ============================================================
   TABLE FURNITURE HELPERS — real half-moon / boat / oval casino tables
   ============================================================ */
const SEATS = [];
const BJ_FELT_Y = TABLE_Y + 0.032;
const RL_FELT_Y = TABLE_Y + 0.032;
const PK_FELT_Y = TABLE_Y + 0.032;
const RAIL_TOP_Y = TABLE_Y + 0.112;
const BJ_TABLE_R = 1.30;            // real-scale felt radius of the blackjack half-disc (2.6 m wide)
const BJ_CHAIR_R = 1.92;            // arc radius for the player chairs
const RL_X0 = -0.72, RL_X1 = 1.35, RL_BACK = 1.86, RL_R = 1.08; // roulette boat ≈ 3.7 × 2.2 m
const PK_RX = 1.12, PK_RZ = 0.68;   // poker oval felt ≈ 2.24 × 1.36 m

function halfDiscShape(R) {
  const s = new THREE.Shape();
  s.moveTo(0, R);
  s.absarc(0, 0, R, Math.PI / 2, Math.PI * 1.5, false);
  s.lineTo(0, R);
  return s;
}
function rouletteShape(R, x1 = RL_X1, back = RL_BACK) {
  const s = new THREE.Shape();
  const cr = 0.48;
  s.moveTo(x1, R);
  s.lineTo(RL_X0, R);
  s.absarc(RL_X0, 0, R, Math.PI / 2, Math.PI * 1.5, false);
  s.lineTo(x1, -R);
  s.quadraticCurveTo(back - 0.05, -R, back, -R + cr);
  s.lineTo(back, R - cr);
  s.quadraticCurveTo(back - 0.05, R, x1, R);
  s.closePath();
  return s;
}
function ringExtrude(outer, inner, depth = 0.02, bevel = 0.004) {
  outer.holes.push(inner);
  return extrudeTop(outer, depth, bevel, 56);
}
function addArcRod(merger, cx, cz, y, radius, a0, a1, segs, tube, material) {
  let prev = null;
  for (let i = 0; i <= segs; i++) {
    const a = a0 + (a1 - a0) * i / segs;
    const p = { x: cx + Math.cos(a) * radius, z: cz + Math.sin(a) * radius };
    if (prev) {
      const dx = p.x - prev.x, dz = p.z - prev.z, len = Math.hypot(dx, dz);
      const geo = new THREE.CylinderGeometry(tube, tube, len + 0.012, 8);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, 0, dz).normalize());
      merger.add(geo, material, new THREE.Matrix4().compose(new THREE.Vector3((prev.x + p.x) / 2, y, (prev.z + p.z) / 2), q, new THREE.Vector3(1, 1, 1)));
    }
    prev = p;
  }
}
function addNailheads(root, points, y, material = MAT.gold, r = 0.016) {
  if (!points.length) return;
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 8, 6), material, points.length);
  points.forEach((p, i) => inst.setMatrixAt(i, matrixAt(p[0], y, p[1])));
  inst.instanceMatrix.needsUpdate = true; root.add(inst);
}
function outlineStudPoints(shape, count, ySign = -1) {
  const raw = shape.getPoints(Math.max(72, count * 4));
  const pts = []; const step = Math.max(1, Math.floor(raw.length / count));
  for (let i = 0; i < raw.length; i += step) pts.push([raw[i].x, raw[i].y * ySign]);
  return pts;
}
function bookFeltTexture() {
  // 2.26 m (across) × 1.40 m (deep) oval felt print for the 2.24 × 1.36 m poker table.
  return canvasTexture(1024, 640, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const k of [1, 0.935]) { ctx.strokeStyle = `rgba(243,225,180,${k === 1 ? .7 : .45})`; ctx.lineWidth = k === 1 ? 5 : 2.5; ctx.beginPath(); ctx.ellipse(w / 2, h / 2, 418 * k, 232 * k, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(243,225,180,.22)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(w / 2, h / 2, 374, 200, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(247,231,190,.95)'; ctx.font = '700 42px Georgia'; ctx.fillText("TEXAS HOLD'EM", w / 2, 40);
    ctx.fillStyle = 'rgba(247,231,190,.78)'; ctx.font = '600 16px Georgia'; ctx.fillText('FIXED LIMIT  ·  BLINDS $5 / $10  ·  BETS $10 / $20', w / 2, 74);
    ctx.fillStyle = 'rgba(247,231,190,.58)'; ctx.font = '600 16px Georgia'; ctx.fillText('♦  FIVE CARD SHOWDOWN  ·  BEST FIVE OF SEVEN  ♦', w / 2, 606);
    ctx.fillStyle = 'rgba(247,231,190,.26)'; ctx.font = '38px Georgia';
    for (const [sx, sy, ch] of [[78, 236, '♠'], [w - 78, 236, '♦'], [78, 404, '♣'], [w - 78, 404, '♥']]) ctx.fillText(ch, sx, sy);
  }, { repeat: false });
}

function buildBlackjackBase(feltMat) {
  const root = new THREE.Group();
  const R = BJ_TABLE_R;
  // wood base plate with rounded edge
  const wood = new THREE.Mesh(extrudeTop(halfDiscShape(R + 0.39), 0.21, 0.03, 64), MAT.woodRail);
  wood.position.y = TABLE_Y - 0.01; wood.receiveShadow = true; wood.castShadow = true; root.add(wood);
  // felt playing surface
  const felt = new THREE.Mesh(extrudeTop(halfDiscShape(R), 0.03, 0.005, 64), feltMat);
  felt.position.y = BJ_FELT_Y; felt.receiveShadow = true; root.add(felt);
  // gold pin-striping around the felt
  const gold = new THREE.Mesh(ringExtrude(halfDiscShape(R + 0.05), halfDiscShape(R), 0.014, 0.004), MAT.gold);
  gold.position.y = TABLE_Y + 0.04; root.add(gold);
  // thick padded leather armrest rail
  const rail = new THREE.Mesh(ringExtrude(halfDiscShape(R + 0.39), halfDiscShape(R + 0.055), 0.068, 0.024), MAT.railLeather);
  rail.position.y = RAIL_TOP_Y; rail.castShadow = true; rail.receiveShadow = true; root.add(rail);
  // inner brass piping on the rail
  const piping = new THREE.Mesh(ringExtrude(halfDiscShape(R + 0.10), halfDiscShape(R + 0.055), 0.014, 0.005), MAT.gold);
  piping.position.y = RAIL_TOP_Y + 0.014; root.add(piping);
  // brass nailheads along the outer rail
  const pts = []; for (let i = 0; i <= 26; i++) { const a = Math.PI / 2 + i / 26 * Math.PI; pts.push([Math.cos(a) * (R + 0.362), Math.sin(a) * (R + 0.362)]); }
  addNailheads(root, pts, TABLE_Y + 0.06, MAT.gold, 0.016);
  // substantial paneled cabinet underneath
  const cab = new StaticMerger();
  const cx = -0.55;
  cab.add(new THREE.CylinderGeometry(1, 1.04, 0.72, 48, 1, false), MAT.woodDark, matrixAt(cx, 0.36, 0, 0, 0, 0, 0.86, 1, 0.96));
  cab.add(new THREE.CylinderGeometry(1.015, 1.03, 0.09, 48, 1, false), MAT.woodRail, matrixAt(cx, 0.705, 0, 0, 0, 0, 0.875, 1, 0.975));
  cab.add(new THREE.CylinderGeometry(1.035, 1.095, 0.10, 48, 1, false), MAT.woodRail, matrixAt(cx, 0.05, 0, 0, 0, 0, 0.895, 1, 1.0));
  cab.add(new THREE.CylinderGeometry(1.02, 1.02, 0.032, 48, 1, false), MAT.gold, matrixAt(cx, 0.648, 0, 0, 0, 0, 0.88, 1, 0.98));
  cab.add(new THREE.CylinderGeometry(1.05, 1.05, 0.032, 48, 1, false), MAT.gold, matrixAt(cx, 0.125, 0, 0, 0, 0, 0.90, 1, 1.005));
  for (const a of [Math.PI * 0.64, Math.PI * 0.82, Math.PI, Math.PI * 1.18, Math.PI * 1.36]) {
    const px = cx + Math.cos(a) * 0.835, pz = Math.sin(a) * 0.94;
    cab.add(new THREE.BoxGeometry(0.05, 0.42, 0.34), MAT.wainscot, matrixAt(px, 0.39, pz, 0, -a + Math.PI / 2, 0));
  }
  // brass foot rail arc and brackets
  addArcRod(cab, -0.14, 0, 0.175, 1.44, Math.PI / 2 + 0.16, Math.PI * 1.5 - 0.16, 28, 0.028, MAT.brass);
  addRod(cab, -1.44, 0.175, 0, -1.58, 0.175, 0, 0.018, MAT.brass, 8);
  addRod(cab, -1.40, 0.175, -0.42, -1.54, 0.175, -0.42, 0.018, MAT.brass, 8);
  addRod(cab, -1.40, 0.175, 0.42, -1.54, 0.175, 0.42, 0.018, MAT.brass, 8);
  cab.build(root, { castShadow: false, receiveShadow: true, name: 'blackjackCabinet' });
  return root;
}

function buildRouletteBase() {
  const root = new THREE.Group();
  const R = RL_R;
  const wood = new THREE.Mesh(extrudeTop(rouletteShape(R + 0.15, RL_X1 + 0.15, RL_BACK + 0.15), 0.21, 0.03, 72), MAT.woodRail);
  wood.position.y = TABLE_Y - 0.01; wood.receiveShadow = true; wood.castShadow = true; root.add(wood);
  const felt = new THREE.Mesh(extrudeTop(rouletteShape(R), 0.03, 0.005, 72), MAT.feltRoulette);
  felt.position.y = RL_FELT_Y; felt.receiveShadow = true; root.add(felt);
  const gold = new THREE.Mesh(ringExtrude(rouletteShape(R + 0.05, RL_X1 + 0.05, RL_BACK + 0.05), rouletteShape(R), 0.014, 0.004), MAT.gold);
  gold.position.y = TABLE_Y + 0.04; root.add(gold);
  const rail = new THREE.Mesh(ringExtrude(rouletteShape(R + 0.15, RL_X1 + 0.15, RL_BACK + 0.15), rouletteShape(R + 0.025, RL_X1 + 0.025, RL_BACK + 0.025), 0.068, 0.024), MAT.railLeather);
  rail.position.y = RAIL_TOP_Y; rail.castShadow = true; rail.receiveShadow = true; root.add(rail);
  const piping = new THREE.Mesh(ringExtrude(rouletteShape(R + 0.072, RL_X1 + 0.072, RL_BACK + 0.072), rouletteShape(R + 0.025, RL_X1 + 0.025, RL_BACK + 0.025), 0.014, 0.005), MAT.gold);
  piping.position.y = RAIL_TOP_Y + 0.014; root.add(piping);
  addNailheads(root, outlineStudPoints(rouletteShape(R + 0.135, RL_X1 + 0.135, RL_BACK + 0.135), 30, -1), TABLE_Y + 0.06, MAT.gold, 0.016);
  // panelled cabinet base
  const cab = new StaticMerger();
  cab.add(new RoundedBoxGeometry(2.9, 0.74, 1.42, 4, 0.22), MAT.woodDark, matrixAt(0.08, 0.37, 0));
  cab.add(new RoundedBoxGeometry(3.02, 0.11, 1.52, 4, 0.22), MAT.woodRail, matrixAt(0.08, 0.695, 0));
  cab.add(new RoundedBoxGeometry(3.12, 0.10, 1.60, 4, 0.22), MAT.woodRail, matrixAt(0.08, 0.05, 0));
  cab.add(new RoundedBoxGeometry(2.96, 0.032, 1.47, 3, 0.22), MAT.gold, matrixAt(0.08, 0.632, 0));
  cab.add(new RoundedBoxGeometry(3.05, 0.032, 1.55, 3, 0.22), MAT.gold, matrixAt(0.08, 0.115, 0));
  for (const sz of [-1, 1]) {
    cab.add(new RoundedBoxGeometry(2.2, 0.42, 0.05, 3, 0.06), MAT.wainscot, matrixAt(0.14, 0.39, sz * 0.725));
    cab.add(new RoundedBoxGeometry(0.05, 0.045, 2.2, 3, 0.04), MAT.gold, matrixAt(0.14, 0.39, sz * 0.73));
  }
  addArcRod(cab, RL_X0, 0, 0.18, R + 0.28, Math.PI / 2 + 0.2, Math.PI * 1.5 - 0.2, 30, 0.028, MAT.brass);
  for (const a of [Math.PI * 0.66, Math.PI, Math.PI * 1.34]) {
    const ix = RL_X0 + Math.cos(a) * (R + 0.02), iz = Math.sin(a) * (R + 0.02);
    const ox = RL_X0 + Math.cos(a) * (R + 0.28), oz = Math.sin(a) * (R + 0.28);
    addRod(cab, ix, 0.18, iz, ox, 0.18, oz, 0.018, MAT.brass, 8);
  }
  cab.build(root, { castShadow: false, receiveShadow: true, name: 'rouletteCabinet' });
  return root;
}

function buildPokerBase() {
  const root = new THREE.Group();
  const rx = PK_RX, rz = PK_RZ;
  const wood = new THREE.Mesh(extrudeTop(ellipseShape(rx + 0.41, rz + 0.41), 0.21, 0.03, 80), MAT.woodRail);
  wood.position.y = TABLE_Y - 0.01; wood.receiveShadow = true; wood.castShadow = true; root.add(wood);
  const felt = new THREE.Mesh(extrudeTop(ellipseShape(rx, rz), 0.03, 0.005, 80), MAT.feltPoker);
  felt.position.y = PK_FELT_Y; felt.receiveShadow = true; root.add(felt);
  const gold = new THREE.Mesh(ringExtrude(ellipseShape(rx + 0.05, rz + 0.05), ellipseShape(rx, rz), 0.014, 0.004), MAT.gold);
  gold.position.y = TABLE_Y + 0.04; root.add(gold);
  const rail = new THREE.Mesh(ringExtrude(ellipseShape(rx + 0.40, rz + 0.40), ellipseShape(rx + 0.02, rz + 0.02), 0.068, 0.024), MAT.railLeather);
  rail.position.y = RAIL_TOP_Y; rail.castShadow = true; rail.receiveShadow = true; root.add(rail);
  const piping = new THREE.Mesh(ringExtrude(ellipseShape(rx + 0.072, rz + 0.072), ellipseShape(rx + 0.02, rz + 0.02), 0.014, 0.005), MAT.gold);
  piping.position.y = RAIL_TOP_Y + 0.014; root.add(piping);
  addNailheads(root, outlineStudPoints(ellipseShape(rx + 0.372, rz + 0.372), 36, -1), TABLE_Y + 0.06, MAT.gold, 0.016);
  // heavy oval cabinet with brass foot rail
  const cab = new StaticMerger();
  cab.add(new THREE.CylinderGeometry(1, 1.04, 0.72, 48, 1, false), MAT.woodDark, matrixAt(0, 0.36, 0, 0, 0, 0, 0.80, 1, 0.50));
  cab.add(new THREE.CylinderGeometry(1.015, 1.03, 0.09, 48, 1, false), MAT.woodRail, matrixAt(0, 0.705, 0, 0, 0, 0, 0.815, 1, 0.512));
  cab.add(new THREE.CylinderGeometry(1.035, 1.10, 0.10, 48, 1, false), MAT.woodRail, matrixAt(0, 0.05, 0, 0, 0, 0, 0.835, 1, 0.528));
  cab.add(new THREE.CylinderGeometry(1.02, 1.02, 0.032, 48, 1, false), MAT.gold, matrixAt(0, 0.648, 0, 0, 0, 0, 0.822, 1, 0.518));
  cab.add(new THREE.CylinderGeometry(1.05, 1.05, 0.032, 48, 1, false), MAT.gold, matrixAt(0, 0.125, 0, 0, 0, 0, 0.84, 1, 0.532));
  addArcRod(cab, 0, 0, 0.175, 0.98, Math.PI / 2 + 0.35, Math.PI * 1.5 - 0.35, 26, 0.026, MAT.brass);
  addRod(cab, -0.82, 0.175, 0, -0.97, 0.175, 0, 0.018, MAT.brass, 8);
  cab.build(root, { castShadow: false, receiveShadow: true, name: 'pokerCabinet' });
  return root;
}

function buildChair(opts = {}) { return spawnProp('chair', opts); }
function buildRoundStool(opts = {}) { return spawnProp('bar_stool', opts); }

function seatMarkerWorld(root, x, z) {
  const v = new THREE.Vector3(x, 0, z); root.updateMatrixWorld(true); return v.applyMatrix4(root.matrixWorld);
}

/* ============================================================
   BLACKJACK
   ============================================================ */
const bjPrintTex = makeBlackjackPrint();
const SUITS_SYMBOL = ['♠', '♥', '♦', '♣'];
const SUITS_NAME = ['spades', 'hearts', 'diamonds', 'clubs'];
function freshDeck() {
  const deck = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) deck.push({ rank: r, suit: s });
  for (let i = deck.length - 1; i > 0; i--) { const j = randInt(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return deck;
}
function cardCell(card) { return card.suit * 13 + (card.rank - 2); }
function cardLabel(card) {
  const r = card.rank === 14 ? 'A' : card.rank === 13 ? 'K' : card.rank === 12 ? 'Q' : card.rank === 11 ? 'J' : String(card.rank);
  return r + SUITS_SYMBOL[card.suit];
}
function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) { const r = c.rank === 14 ? 11 : (c.rank > 10 ? 10 : c.rank); total += r; if (c.rank === 14) aces++; }
  let softAces = aces;
  while (total > 21 && softAces > 0) { total -= 10; softAces--; }
  return { total, soft: softAces > 0 && total <= 21 };
}
function handDesc(cards) { if (!cards.length) return '—'; const hv = handValue(cards); return (hv.soft ? 'Soft ' : '') + hv.total + (hv.total > 21 ? ' BUST' : ''); }

class BlackjackTable {
  constructor({ x, z, index }) {
    this.type = 'blackjack'; this.index = index; this.id = 'bj' + index; this.label = 'Blackjack · Table ' + index;
    this.x = x; this.z = z;
    this.fy = BJ_FELT_Y; this.cardY = BJ_FELT_Y + 0.012;
    this.root = buildBlackjackBase(MAT.feltGreen);
    this.root.position.set(x, 0, z); scene.add(this.root); this.root.updateMatrixWorld(true);
    // felt print (arc text + central betting ring); 1.34 × 0.72 m
    const print = flatPrint(1.34, 0.72, bjPrintTex, '+X');
    print.position.set(-0.73, BJ_FELT_Y + 0.004, 0); this.root.add(print);
    // dealer chip tray, discard tray and card shoe along the flat dealer edge
    const tray = new StaticMerger();
    tray.addBox(0.20, 0.085, 1.0, MAT.woodDark, -0.15, BJ_FELT_Y + 0.042, 0);
    tray.addBox(0.225, 0.022, 1.04, MAT.gold, -0.15, BJ_FELT_Y + 0.09, 0);
    tray.addBox(0.225, 0.028, 1.04, MAT.woodRail, -0.15, BJ_FELT_Y + 0.004, 0);
    tray.addBox(0.16, 0.016, 0.84, MAT.feltGreen, -0.15, BJ_FELT_Y + 0.088, 0);
    // discard tray (dealer's left)
    tray.addBox(0.22, 0.055, 0.4, MAT.woodDark, -0.15, BJ_FELT_Y + 0.03, 0.76);
    tray.addBox(0.24, 0.028, 0.42, MAT.woodRail, -0.15, BJ_FELT_Y + 0.062, 0.76);
    tray.addBox(0.19, 0.036, 0.36, MAT.ivory, -0.15, BJ_FELT_Y + 0.08, 0.76);
    // card shoe
    tray.addBox(0.24, 0.15, 0.24, MAT.woodDark, -0.15, BJ_FELT_Y + 0.09, -0.76, 0.22);
    tray.addBox(0.2, 0.028, 0.25, MAT.gold, -0.15, BJ_FELT_Y + 0.17, -0.76, 0.22, 0, -0.12);
    tray.addBox(0.17, 0.04, 0.2, MAT.ivory, -0.15, BJ_FELT_Y + 0.152, -0.755, 0.22);
    tray.build(this.root, { castShadow: true, receiveShadow: true, name: 'bjTrayStatic' });
    // static chip stacks racked in the tray
    const trayBaseY = BJ_FELT_Y + 0.094 + CHIP_HEIGHT / 2;
    const stackCols = [1, 5, 25, 100, 500, 5, 25, 100, 500, 25];
    let sk = 0;
    for (const zz of [-0.38, -0.19, 0, 0.19, 0.38]) for (const xx of [-0.195, -0.105]) {
      const col = stackCols[sk % stackCols.length];
      chipPool.setStack(`tray-${this.id}-${sk}`, new Array(4 + (sk % 4)).fill(CHIP_COLORS[col]), new THREE.Vector3(x + xx, trayBaseY, z + zz), { animate: false });
      sk++;
    }
    // five Blender leather chairs placed evenly around the curved player side, all facing the table
    const seatAngles = [Math.PI, Math.PI - 0.5, Math.PI + 0.5, Math.PI - 1.02, Math.PI + 1.02];
    this.chairSpecs = [];
    for (const a of seatAngles) {
      const cx = Math.cos(a) * BJ_CHAIR_R, cz = Math.sin(a) * BJ_CHAIR_R;
      const ry = Math.atan2(-0.35 - cx, 0 - cz);
      this.root.add(spawnProp('chair', { x: cx, y: 0, z: cz, rotY: ry, scale: 0.92 }));
      this.chairSpecs.push({ x: cx, z: cz, ry, tx: -0.35, tz: 0 });
    }
    // dealer behind the flat edge, facing the players
    people.addDealer(this.root, 0.72, 0, -Math.PI / 2, { skin: 0xe2b48a, hair: 0x241711, tie: 0x9e1d29, suit: 0x17161d });
    // cards
    this.stage = new CardStage(this.root, { max: 22, y: this.cardY });
    this.shoePos = new THREE.Vector3(-0.15, BJ_FELT_Y + 0.17, -0.72);
    this.stage.origin.copy(this.shoePos);
    this.betPos = new THREE.Vector3(x - 0.80, BJ_FELT_Y + CHIP_HEIGHT / 2 + 0.006, z);
    this.stackKey = this.id + '-bet';
    // seat — tucked right up to the padded rail
    const marker = seatMarkerWorld(this.root, -2.8, 0);
    this.seat = {
      id: this.id, type: 'blackjack', label: this.label, short: 'Blackjack ' + index,
      marker, camPos: new THREE.Vector3(x - 2.02, 1.54, z), lookAt: new THREE.Vector3(x - 0.50, 1.02, z), fov: 58, table: this, resetView: true
    };
    SEATS.push(this.seat);
    // state
    this.phase = 'idle'; this.pendingBet = 0; this.bet = 0; this.wager = 0; this.roundId = 0;
    this.deck = []; this.playerCards = []; this.dealerCards = []; this.dealerHole = null; this.holeRevealed = false;
    this.pendingLeave = false; this.active = false; this.busy = false; this.result = null;
    this.deckFactory = freshDeck; // extension point: deterministic/test shoes can replace this
    addStaticCollider(x - 2.42, x + 0.98, z - 1.74, z + 1.74);
  }
  alive(rid) { return rid === this.roundId; }
  pCardPos(i) { return { x: -1.015 - Math.floor(i / 2) * 0.075, z: (i % 2 === 0 ? -0.112 : 0.112) }; }
  dCardPos(i) { return { x: -0.43 - Math.floor(i / 2) * 0.07, z: (i % 2 === 0 ? -0.112 : 0.112) }; }
  sit() {
    this.active = true; this.pendingLeave = false; ensureHouseMarker(1, 'House marker added for the blackjack table'); this.nextRound(true);
  }
  nextRound(silent = false) {
    this.roundId++;
    if (this.stage) this.stage.clearInstant();
    chipPool.remove(this.stackKey);
    this.phase = 'betting'; this.pendingBet = 0; this.bet = 0; this.wager = 0; this.playerCards = []; this.dealerCards = [];
    this.dealerHole = null; this.holeRevealed = false; this.result = null; this.busy = false; this.pendingLeave = false;
    this.updatePanel();
  }
  cleanup() {
    this.roundId++; this.active = false; this.pendingLeave = false; this.busy = false; this.phase = 'idle';
    this.pendingBet = 0; this.bet = 0; this.wager = 0; this.result = null; this.playerCards = []; this.dealerCards = [];
    this.stage.clearInstant(); chipPool.remove(this.stackKey, { sweep: true });
  }
  addChip(denom) {
    if (this.phase !== 'betting') return;
    if (this.pendingBet + denom > 500) { showToast('Table maximum is $500 per hand'); return; }
    if (this.pendingBet + denom > state.balance + 0.001) { showToast('Not enough balance for that chip'); return; }
    this.pendingBet = round2(this.pendingBet + denom);
    chipPool.setStack(this.stackKey, makeChipColors(this.pendingBet), this.betPos, { animate: true, drop: 0.42 });
    audio.chip(); this.updatePanel();
  }
  clearBet() {
    if (this.phase !== 'betting') return;
    this.pendingBet = 0; chipPool.remove(this.stackKey, { sweep: true }); updateActionBarStates(); this.updatePanel();
  }
  async deal() {
    if (this.phase !== 'betting' || this.busy) return;
    if (this.pendingBet < 1) { showToast('Place at least one chip before dealing'); return; }
    const rid = ++this.roundId;
    this.phase = 'dealing'; this.busy = true; this.bet = this.pendingBet; this.wager = this.bet; this.pendingBet = 0;
    this.playerCards = []; this.dealerCards = []; this.dealerHole = null; this.holeRevealed = false; this.result = null;
    changeBalance(-this.bet);
    if (!chipPool.stacks.has(this.stackKey)) chipPool.setStack(this.stackKey, makeChipColors(this.bet), this.betPos, { animate: true });
    this.updatePanel(); updateActionBarStates();
    this.deck = this.deckFactory();
    const defs = [
      { who: 'player', up: true, pos: this.pCardPos(0), delay: 0.0 },
      { who: 'dealer', up: true, pos: this.dCardPos(0), delay: 0.2 },
      { who: 'player', up: true, pos: this.pCardPos(1), delay: 0.4 },
      { who: 'dealer', up: false, pos: this.dCardPos(1), delay: 0.6 }
    ];
    const jobs = defs.map((def) => {
      const card = this.deck.pop();
      gsap.delayedCall(def.delay, () => audio.card());
      return this.stage.deal({ cell: cardCell(card), faceUp: def.up, x: def.pos.x, y: this.cardY, z: def.pos.z, from: this.shoePos, delay: def.delay, duration: 0.4 }).then((view) => {
        if (!view) return;
        if (def.who === 'player') this.playerCards.push({ card, view });
        else { this.dealerCards.push({ card, view }); if (!def.up) this.dealerHole = { card, view }; }
      });
    });
    await Promise.all(jobs);
    if (!this.alive(rid)) return;
    this.busy = false;
    this.updatePanel();
    const pBJ = this.isNatural(this.playerCards), dBJ = this.isNatural(this.dealerCards);
    if (pBJ || dBJ) {
      await this.revealHole(rid);
      if (!this.alive(rid)) return;
      const w = this.wager;
      if (pBJ && dBJ) this.settle('push', 'Both blackjack — push', w);
      else if (pBJ) this.settle('blackjack', 'BLACKJACK! Pays 3:2', round2(w + w * 1.5));
      else this.settle('lose', 'Dealer has blackjack', 0);
      return;
    }
    this.phase = 'player'; this.updatePanel(); updateActionBarStates();
    if (this.pendingLeave) { this.stand(); }
  }
  isNatural(cards) { return cards.length === 2 && handValue(cards.map((c) => c.card)).total === 21; }
  visibleDealer() { return this.holeRevealed ? this.dealerCards.map((c) => c.card) : this.dealerCards.slice(0, 1).map((c) => c.card); }
  async revealHole(rid) {
    if (this.holeRevealed || !this.dealerHole) return;
    audio.cardSoft();
    await this.stage.reveal(this.dealerHole.view, { duration: 0.42 });
    if (!this.alive(rid)) return;
    this.holeRevealed = true; this.updatePanel();
  }
  async hit() {
    if (this.phase !== 'player' || this.busy) return;
    this.busy = true; const rid = this.roundId;
    const card = this.deck.pop(), pos = this.pCardPos(this.playerCards.length);
    audio.card();
    const view = await this.stage.deal({ cell: cardCell(card), faceUp: true, x: pos.x, y: this.cardY, z: pos.z, from: this.shoePos, duration: 0.4 });
    if (!this.alive(rid)) { this.busy = false; return; }
    if (view) this.playerCards.push({ card, view });
    this.busy = false; this.updatePanel(); updateActionBarStates();
    const hv = handValue(this.playerCards.map((c) => c.card));
    if (hv.total > 21) { await this.settleCurrentAfterStand(rid); return; }
    if (this.pendingLeave) { this.stand(); return; }
    if (hv.total === 21) this.stand();
  }
  async double() {
    if (this.phase !== 'player' || this.busy) return;
    if (this.playerCards.length !== 2) { showToast('Double is only available on your first two cards'); return; }
    if (state.balance + 0.001 < this.wager) { showToast('Not enough balance to double'); return; }
    this.busy = true; const rid = this.roundId;
    changeBalance(-this.wager); this.wager = round2(this.wager * 2); this.bet = this.wager;
    chipPool.setStack(this.stackKey, makeChipColors(this.wager), this.betPos, { animate: true, drop: 0.38 }); audio.chip();
    const card = this.deck.pop(), pos = this.pCardPos(this.playerCards.length);
    audio.card();
    const view = await this.stage.deal({ cell: cardCell(card), faceUp: true, x: pos.x, y: this.cardY, z: pos.z, from: this.shoePos, duration: 0.4 });
    if (!this.alive(rid)) { this.busy = false; return; }
    if (view) this.playerCards.push({ card, view });
    this.busy = false; this.updatePanel(); updateActionBarStates();
    await this.stand();
  }
  async stand() {
    if (this.phase !== 'player' || this.busy) return;
    this.phase = 'dealer'; this.updatePanel(); updateActionBarStates();
    await this.resolveAfterStand(this.roundId);
  }
  async settleCurrentAfterStand(rid) {
    // Player busted: reveal the hole card but the dealer does not draw.
    this.phase = 'dealer'; this.updatePanel(); updateActionBarStates();
    if (rid !== this.roundId) return;
    if (!this.holeRevealed) { await this.revealHole(rid); if (!this.alive(rid)) return; }
    const p = handValue(this.playerCards.map((c) => c.card)).total;
    this.settle('lose', `Bust with ${p}`, 0);
  }
  async resolveAfterStand(rid) {
    if (!this.alive(rid)) return;
    const pv = handValue(this.playerCards.map((c) => c.card));
    if (!this.holeRevealed) { await this.revealHole(rid); if (!this.alive(rid)) return; }
    if (pv.total > 21) { this.settle('lose', `Bust with ${pv.total}`, 0); return; }
    if (pv.total <= 21) {
      let guard = 0;
      while (handValue(this.dealerCards.map((c) => c.card)).total < 17 && guard++ < 10) {
        await sleep(0.32); if (!this.alive(rid)) return;
        const card = this.deck.pop(), pos = this.dCardPos(this.dealerCards.length);
        audio.card();
        const view = await this.stage.deal({ cell: cardCell(card), faceUp: true, x: pos.x, y: this.cardY, z: pos.z, from: this.shoePos, duration: 0.4 });
        if (!this.alive(rid)) return;
        if (view) this.dealerCards.push({ card, view });
        this.updatePanel();
        await sleep(0.12);
      }
    }
    const p = handValue(this.playerCards.map((c) => c.card)).total;
    const d = handValue(this.dealerCards.map((c) => c.card)).total;
    if (d > 21) this.settle('win', `Dealer busts with ${d} — you win`, round2(this.wager * 2));
    else if (p > d) this.settle('win', `${p} beats ${d} — you win`, round2(this.wager * 2));
    else if (p === d) this.settle('push', `Push on ${p}`, this.wager);
    else this.settle('lose', `Dealer ${d} beats ${p}`, 0);
  }
  settle(outcome, text, returnAmt) {
    const rid = this.roundId; const wager = this.wager; const key = this.stackKey;
    this.phase = 'settled'; this.result = { outcome, text };
    if (returnAmt > 0) changeBalance(returnAmt);
    if (state.balance < 1) ensureHouseMarker(1, 'House marker added for the next hand');
    const net = round2(returnAmt - wager);
    if (net > 0) {
      const strong = outcome === 'blackjack';
      celebrate(new THREE.Vector3(this.x + 0.25, 1.12, this.z), { strong, colors: [0xffd36e, 0xfff0c0, 0x7ce0a0, 0xffffff] });
    } else if (outcome === 'lose') audio.lose();
    this.updatePanel(); updateActionBarStates();
    gsap.delayedCall(0.55, () => chipPool.remove(key, { sweep: true }));
    const leave = this.pendingLeave;
    gsap.delayedCall(outcome === 'blackjack' ? 3.0 : 2.6, () => {
      if (this.roundId !== rid) return;
      if (leave) { this.pendingLeave = false; completePendingStand(); return; }
      if (state.seated === this.seat) this.nextRound();
      else { this.phase = 'idle'; this.stage.clearInstant(); chipPool.remove(key); }
    });
  }
  requestLeave() {
    if (this.phase === 'betting' || this.phase === 'idle' || this.phase === 'settled') { this.pendingLeave = false; return true; }
    this.pendingLeave = true;
    if (this.phase === 'player' && !this.busy) this.stand();
    return false;
  }
  panelHtml() {
    const canBet = this.phase === 'betting';
    const maxBet = Math.min(500, state.balance);
    const chips = [1, 5, 25, 100, 500].map((d) => `<button type="button" class="chip-btn c${d}" data-bj-chip="${d}" ${(!canBet || this.pendingBet + d > maxBet + 0.001) ? 'disabled' : ''} aria-label="Bet ${fmtMoney(d)}">${d}</button>`).join('');
    let status = '';
    if (this.phase === 'betting' || this.phase === 'idle') status = `<b>Place your bet</b> · Dealer stands on all 17s`;
    else if (this.phase === 'dealing') status = `Dealing…`;
    else if (this.phase === 'player') {
      const pv = handValue(this.playerCards.map((c) => c.card)); const dv = handValue(this.visibleDealer());
      status = `Your turn — <b>${handDesc(this.playerCards.map((c) => c.card))}</b> · Dealer shows <b>${dv.soft ? 'Soft ' : ''}${dv.total}</b>`;
    } else if (this.phase === 'dealer') status = `Dealer plays — <b>${handDesc(this.visibleDealer())}</b>`;
    else if (this.phase === 'settled' && this.result) {
      const cls = this.result.outcome === 'win' || this.result.outcome === 'blackjack' ? 'win' : this.result.outcome === 'push' ? 'push' : 'lose';
      status = `<span class="${cls}">${this.result.text}</span> · You ${handDesc(this.playerCards.map((c) => c.card))} · Dealer ${handDesc(this.dealerCards.map((c) => c.card))}`;
    }
    const help = canBet
      ? `Click the chips to build a bet (max <b>$500</b>), then press <b>Deal</b> or <b>Enter</b>. Blackjack pays <b>3:2</b>; dealer hits to 17.`
      : (this.phase === 'player' ? `<b>H</b> hit · <b>S</b> stand · <b>D</b> double down. Double takes one card and commits your hand.` : `Cards are in play. Press <b>E</b> to stand up after the hand.`);
    return `<div class="tp-head">
        <div class="tp-title">BLACKJACK <small>TABLE ${this.index} · 3:2 · SINGLE DECK</small></div>
        <div class="tp-status">${status}</div>
      </div>
      <div class="bj-layout">
        <div class="bj-bet-box"><span class="tp-label">CHIPS</span>${chips}</div>
        <div class="bj-bet-box">
          <span class="bj-bet-amount">BET ${fmtMoney(canBet ? this.pendingBet : this.wager)}</span>
          <button type="button" class="tp-btn small" data-bj-clear ${(!canBet || this.pendingBet <= 0) ? 'disabled' : ''}>Clear</button>
          <button type="button" class="tp-btn primary" data-bj-deal ${(!canBet || this.pendingBet < 1) ? 'disabled' : ''}>Deal</button>
        </div>
      </div>
      <div class="bj-help">${help}</div>`;
  }
  updatePanel() {
    if (state.seated !== this.seat) return;
    els.tablePanel.innerHTML = this.panelHtml();
    updateActionBarStates();
  }
}


/* ============================================================
   ROULETTE — European single-zero, D-shaped felt, 37-pocket wheel
   ============================================================ */
const EURO_WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const RL_STEP = Math.PI * 2 / 37;
const RL_LABEL_RADIUS = 0.64, RL_LABEL_PLANE_RADIUS = 0.9;
const rouletteLabelTex = canvasTexture(1024, 1024, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  const cx = 512, cy = 512, R = RL_LABEL_RADIUS / RL_LABEL_PLANE_RADIUS * 512;
  for (let k = 0; k < 37; k++) {
    const n = EURO_WHEEL[k], ca = -k * RL_STEP;
    ctx.save();
    ctx.translate(cx + Math.cos(ca) * R, cy + Math.sin(ca) * R);
    ctx.rotate(ca + Math.PI / 2);
    ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.font = '700 30px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(n), 2, 3);
    ctx.fillStyle = '#fff3d6'; ctx.fillText(String(n), 0, 0);
    ctx.restore();
  }
}, { repeat: false });
function annularSectorShape(rIn, rOut, a0, a1) {
  const s = new THREE.Shape();
  s.absarc(0, 0, rOut, a0, a1, false);
  s.absarc(0, 0, rIn, a1, a0, true);
  s.closePath();
  return s;
}

class RouletteTable {
  constructor() {
    this.type = 'roulette'; this.id = 'roulette'; this.label = 'Roulette'; this.short = 'Roulette';
    this.root = buildRouletteBase(); this.root.position.set(0, 0, 0); scene.add(this.root); this.root.updateMatrixWorld(true);
    // felt layout — crisp European grid at real casino scale (1.36 × 1.34 m)
    const layout = flatPrint(1.36, 1.34, rouletteLayout.tex, '+X');
    layout.position.set(-0.83, RL_FELT_Y + 0.004, 0); this.root.add(layout);
    // five Blender leather chairs around the semicircular player end, facing the wheel
    this.chairSpecs = [];
    for (const a of [Math.PI, Math.PI - 0.56, Math.PI + 0.56, Math.PI - 1.08, Math.PI + 1.08]) {
      const cx = RL_X0 + Math.cos(a) * 1.72, cz = Math.sin(a) * 1.72;
      const ry = Math.atan2(-0.25 - cx, 0 - cz);
      this.root.add(spawnProp('chair', { x: cx, y: 0, z: cz, rotY: ry, scale: 0.92 }));
      this.chairSpecs.push({ x: cx, z: cz, ry, tx: -0.25, tz: 0 });
    }
    // dealer behind the wheel
    people.addDealer(this.root, 2.16, 0, -Math.PI / 2, { skin: 0xc98f66, hair: 0x18110f, tie: 0x242024, suit: 0x121218 });
    // ---------------- wheel (1.1 m diameter) ----------------
    this.wheel = new THREE.Group(); this.wheel.position.set(0.84, RL_FELT_Y - 0.002, 0); this.wheel.scale.setScalar(0.5); this.root.add(this.wheel);
    const bowlMat = new THREE.MeshStandardMaterial({ color: 0x3b1a10, roughness: 0.26, metalness: 0.35 });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.06, 0.13, 56), bowlMat);
    bowl.position.y = 0.065; bowl.castShadow = true; bowl.receiveShadow = true; this.wheel.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.135, 0.062, 10, 64), MAT.gold);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.135; rim.castShadow = true; this.wheel.add(rim);
    const track = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.072, 64), new THREE.MeshStandardMaterial({ color: 0x6b3b20, roughness: 0.32, metalness: 0.35, side: THREE.DoubleSide }));
    track.rotation.x = -Math.PI / 2; track.position.y = 0.137; track.receiveShadow = true; this.wheel.add(track);
    this.rotor = new THREE.Group(); this.rotor.position.y = 0.125; this.wheel.add(this.rotor);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.82, 0.065, 52), new THREE.MeshStandardMaterial({ color: 0x421b12, roughness: 0.3, metalness: 0.35 }));
    dish.position.y = 0.032; dish.receiveShadow = true; this.rotor.add(dish);
    const pMatRed = new THREE.MeshStandardMaterial({ color: 0xa81f2b, roughness: 0.5, metalness: 0.15, emissive: 0x35070b, emissiveIntensity: 0.45 });
    const pMatBlack = new THREE.MeshStandardMaterial({ color: 0x121116, roughness: 0.45, metalness: 0.22, emissive: 0x050508, emissiveIntensity: 0.3 });
    const pMatGreen = new THREE.MeshStandardMaterial({ color: 0x15784a, roughness: 0.5, metalness: 0.15, emissive: 0x052a17, emissiveIntensity: 0.5 });
    const pocketShape = annularSectorShape(0.40, 0.86, -RL_STEP / 2 + 0.007, RL_STEP / 2 - 0.007);
    const pocketGeo = new THREE.ExtrudeGeometry(pocketShape, { depth: 0.03, bevelEnabled: false, curveSegments: 5 });
    pocketGeo.rotateX(-Math.PI / 2);
    this.pockets = [];
    for (let k = 0; k < 37; k++) {
      const n = EURO_WHEEL[k]; const col = rouletteColor(n);
      const pocket = new THREE.Mesh(pocketGeo, col === 'red' ? pMatRed : col === 'green' ? pMatGreen : pMatBlack);
      pocket.position.y = 0.062; pocket.rotation.y = -k * RL_STEP; pocket.receiveShadow = true; this.rotor.add(pocket); this.pockets.push(pocket);
    }
    const frets = new StaticMerger();
    for (let k = 0; k < 37; k++) frets.addBox(0.48, 0.06, 0.024, MAT.brass, 0.63, 0.105, 0, -(k + 0.5) * RL_STEP);
    frets.build(this.rotor, { castShadow: false, receiveShadow: true, name: 'rouletteFrets' });
    const labels = new THREE.Mesh(new THREE.PlaneGeometry(RL_LABEL_PLANE_RADIUS * 2, RL_LABEL_PLANE_RADIUS * 2), new THREE.MeshBasicMaterial({ map: rouletteLabelTex, transparent: true, depthWrite: false, toneMapped: false }));
    labels.rotation.x = -Math.PI / 2; labels.position.y = 0.095; this.rotor.add(labels);
    const turret = new StaticMerger();
    turret.addCylinder(0.33, 0.38, 0.07, MAT.gold, 0, 0.11, 0, 32);
    turret.addCylinder(0.16, 0.24, 0.2, MAT.gold, 0, 0.24, 0, 24);
    turret.add(new THREE.SphereGeometry(0.095, 16, 12), MAT.goldBright, matrixAt(0, 0.37, 0, 0, 0, 0, 1, 1.25, 1));
    for (let i = 0; i < 4; i++) turret.addBox(0.62, 0.03, 0.055, MAT.gold, 0, 0.15, 0, 0, 0, 0);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.055), MAT.gold); cross.position.y = 0.15; cross.rotation.y = Math.PI / 4; this.rotor.add(cross);
    const cross2 = cross.clone(); cross2.rotation.y = -Math.PI / 4; this.rotor.add(cross2);
    turret.build(this.rotor, { castShadow: false, receiveShadow: false, name: 'rouletteTurret' });
    // Ball (ivory, scaled with the wheel)
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 14), new THREE.MeshStandardMaterial({ color: 0xf7f1e2, roughness: 0.2, metalness: 0.1, emissive: 0x5a5545, emissiveIntensity: 0.55 }));
    this.ball.castShadow = true; this.wheel.add(this.ball);
    this.ballAngle = 0.55; this.ball.position.set(Math.cos(this.ballAngle) * 0.975, 0.19, Math.sin(this.ballAngle) * 0.975);
    // Result display on a brass-framed stand behind the wheel
    this.dispCanvas = makeCanvas(512, 256, () => {}); this.dispCtx = this.dispCanvas.getContext('2d');
    this.dispTex = new THREE.CanvasTexture(this.dispCanvas); this.dispTex.colorSpace = THREE.SRGBColorSpace; this.dispTex.anisotropy = MAX_ANISO;
    this.dispMat = new THREE.MeshBasicMaterial({ map: this.dispTex, toneMapped: false });
    this.display = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.29), this.dispMat);
    this.display.rotation.y = -Math.PI / 2 - 0.16; this.display.position.set(1.70, 1.64, 0.72); this.root.add(this.display);
    const dispFrame = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.37, 0.68), MAT.woodDark); dispFrame.position.set(1.735, 1.64, 0.72); dispFrame.rotation.y = -0.16; this.root.add(dispFrame);
    const dispGold = new StaticMerger();
    dispGold.addBox(0.05, 0.03, 0.72, MAT.gold, 1.70, 1.64 + 0.165, 0.72);
    dispGold.addBox(0.05, 0.03, 0.72, MAT.gold, 1.70, 1.64 - 0.165, 0.72);
    dispGold.addBox(0.05, 0.37, 0.03, MAT.gold, 1.70, 1.64, 0.72 - 0.34);
    dispGold.addBox(0.05, 0.37, 0.03, MAT.gold, 1.70, 1.64, 0.72 + 0.34);
    dispGold.addCylinder(0.032, 0.042, 0.42, MAT.woodDark, 1.77, 1.22, 0.72, 10);
    dispGold.addBox(0.22, 0.045, 0.3, MAT.woodRail, 1.77, 1.02, 0.72);
    dispGold.build(this.root, { castShadow: false, receiveShadow: false, name: 'rouletteDisplayFrame' });
    // Seat — pulled back and height-set so the full layout, wheel and dealer read together
    const marker = seatMarkerWorld(this.root, -2.62, 0);
    this.seat = {
      id: 'roulette', type: 'roulette', label: 'Roulette', short: 'Roulette', marker,
      camPos: new THREE.Vector3(-2.62, 1.82, 0), lookAt: new THREE.Vector3(-0.38, 0.69, 0), fov: 64, table: this, resetView: true
    };
    SEATS.push(this.seat);
    addStaticCollider(-2.2, 2.45, -1.8, 1.8);
    // state
    this.phase = 'idle'; this.roundId = 0; this.active = false; this.bets = new Map(); this.selectedChip = 5;
    this.betStackKeys = new Set(); this.pendingLeave = false; this.lastBets = new Map(); this.resultData = null;
    this.setDisplay('idle');
  }
  sit() { this.active = true; this.pendingLeave = false; ensureHouseMarker(1, 'House marker added for the roulette table'); this.nextRound(); }
  nextRound() {
    this.roundId++;
    this.phase = 'betting'; this.pendingLeave = false; this.bets = new Map(); this.lastBets = new Map(); this.resultData = null; this.selectedChip = 5;
    this._clearBetStacks(); this.setDisplay('betting'); this.updatePanel();
  }
  cleanup() {
    this.roundId++; this.active = false; this.pendingLeave = false; this.phase = 'idle'; this.bets = new Map(); this.resultData = null;
    this._clearBetStacks(); this.setDisplay('idle'); this.ball.visible = true;
  }
  selectChip(d) {
    if (this.phase !== 'betting') return;
    this.selectedChip = d; audio.chip(); this.updatePanel();
  }
  addBet(key) {
    if (this.phase !== 'betting') { showToast('No more bets — wait for the next spin'); return; }
    const cur = totalBet(this.bets);
    if (cur + this.selectedChip > state.balance + 0.001) { showToast('Not enough balance for that bet'); return; }
    this.bets.set(key, round2((this.bets.get(key) || 0) + this.selectedChip));
    this._refreshBetStack(key, true); audio.chip(); this.updatePanel();
  }
  clearBets() {
    if (this.phase !== 'betting') return;
    this.bets = new Map(); this._clearBetStacks(); this.updatePanel();
  }
  _betLocal(key) {
    if (key.startsWith('n')) return rouletteLayout.cellLocal(+key.slice(1));
    return rouletteLayout.outsideLocal(key);
  }
  _refreshBetStack(key, animate) {
    const local = this._betLocal(key); const amt = this.bets.get(key) || 0; const sk = 'rl-' + key;
    if (amt <= 0) { chipPool.remove(sk, { sweep: true }); this.betStackKeys.delete(sk); return; }
    const pos = new THREE.Vector3(local.x, RL_FELT_Y + CHIP_HEIGHT / 2 + 0.012, local.z);
    // local == world: the roulette table sits at the origin
    chipPool.setStack(sk, makeChipColors(amt), pos, { animate, drop: 0.4 });
    this.betStackKeys.add(sk);
  }
  _clearBetStacks() {
    for (const sk of this.betStackKeys) chipPool.remove(sk, { sweep: true });
    this.betStackKeys.clear();
  }
  setDisplay(mode, num = null) {
    const ctx = this.dispCtx, w = 512, h = 256;
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#17111b'); g.addColorStop(1, '#08070c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(217,180,106,.85)'; ctx.lineWidth = 6; ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (mode === 'result' && num !== null) {
      const col = rouletteColor(num);
      const bg = col === 'red' ? '#8f1c26' : col === 'green' ? '#17683f' : '#131218';
      ctx.fillStyle = bg; ctx.fillRect(22, 22, w - 44, h - 44);
      ctx.fillStyle = '#fff4da'; ctx.font = '700 142px Georgia'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 10; ctx.fillText(String(num), w / 2, h / 2 - 6);
      ctx.shadowBlur = 0; ctx.font = '700 24px Georgia'; ctx.fillStyle = 'rgba(255,244,218,.9)';
      const parity = num === 0 ? 'HOUSE NUMBER' : (num % 2 ? 'ODD' : 'EVEN');
      ctx.fillText(col.toUpperCase() + '  ·  ' + parity, w / 2, 222);
    } else if (mode === 'spin') {
      ctx.fillStyle = '#f0d28c'; ctx.font = '600 28px Georgia'; ctx.fillText('EUROPEAN ROULETTE', w / 2, 58);
      ctx.fillStyle = '#fff0c8'; ctx.font = '700 76px Georgia'; ctx.fillText('SPINNING', w / 2, 136);
      ctx.fillStyle = 'rgba(240,210,140,.7)'; ctx.font = '600 26px Georgia'; ctx.fillText('NO MORE BETS', w / 2, 206);
    } else {
      ctx.fillStyle = '#f0d28c'; ctx.font = '600 26px Georgia'; ctx.fillText('EUROPEAN ROULETTE', w / 2, 56);
      ctx.fillStyle = '#fff0c8'; ctx.font = '700 68px Georgia'; ctx.fillText(mode === 'betting' ? 'PLACE BETS' : 'ROULETTE', w / 2, 130);
      ctx.fillStyle = 'rgba(240,210,140,.7)'; ctx.font = '600 24px Georgia'; ctx.fillText('SINGLE ZERO  ·  37 POCKETS', w / 2, 204);
    }
    this.dispTex.needsUpdate = true;
  }
  spin() {
    if (this.phase !== 'betting') return;
    const stake = totalBet(this.bets);
    if (stake < 1) { showToast('Place a bet before spinning'); return; }
    const rid = ++this.roundId;
    this.phase = 'spinning'; this.pendingLeave = false;
    changeBalance(-stake);
    this.lastBets = new Map(this.bets); this.currentStake = stake;
    const num = randInt(37); this.resultNumber = num;
    this.setDisplay('spin'); this.updatePanel(); updateActionBarStates();
    const k = EURO_WHEEL.indexOf(num);
    const rotorStart = this.rotor.rotation.y, rotorEnd = rotorStart + Math.PI * 2 * 5;
    gsap.to(this.rotor.rotation, { y: rotorEnd, duration: 4, ease: 'power2.out' });
    for (const t of [0.06, 0.24, 0.46, 0.72, 1.02, 1.36, 1.74, 2.16, 2.6, 3.02, 3.38, 3.66, 3.86]) gsap.delayedCall(t, () => audio.ratchet());
    const ballStart = this.ballAngle; const rawTarget = k * RL_STEP - rotorEnd;
    const turns = Math.round((-Math.PI * 2 * 7 - (rawTarget - ballStart)) / (Math.PI * 2));
    const ballEnd = rawTarget + Math.PI * 2 * turns;
    const st = { p: 0 };
    this.ball.visible = true;
    const updateBall = () => {
      const p = st.p, ang = lerp(ballStart, ballEnd, p), drop = smoothstep(0.58, 0.94, p), r = lerp(0.975, RL_LABEL_RADIUS, drop);
      const y = lerp(0.19, 0.255, drop) + Math.sin(drop * Math.PI) * 0.025 + Math.sin(p * Math.PI * 9) * 0.004 * (1 - drop);
      this.ball.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r); this.ballAngle = ang;
    };
    gsap.to(st, { p: 1, duration: 4, ease: 'power2.out', onUpdate: updateBall, onComplete: () => {
      this.ball.position.set(Math.cos(ballEnd) * RL_LABEL_RADIUS, 0.255, Math.sin(ballEnd) * RL_LABEL_RADIUS);
      this.ballAngle = ballEnd;
      this.finishSpin(rid, num, stake);
    } });
  }
  finishSpin(rid, num, stake) {
    if (this.roundId !== rid) return;
    let payout = 0; const winningBets = [];
    for (const [key, amt] of this.lastBets) {
      let mult = 0;
      if (key.startsWith('n')) { if (+key.slice(1) === num) mult = 36; }
      else if (key === 'red') { if (rouletteColor(num) === 'red') mult = 2; }
      else if (key === 'black') { if (rouletteColor(num) === 'black') mult = 2; }
      else if (key === 'odd') { if (num !== 0 && num % 2 === 1) mult = 2; }
      else if (key === 'even') { if (num !== 0 && num % 2 === 0) mult = 2; }
      if (mult > 0) { payout = round2(payout + amt * mult); winningBets.push(key); }
    }
    payout = round2(payout); const net = round2(payout - stake);
    if (payout > 0) changeBalance(payout);
    if (state.balance < 1) ensureHouseMarker(1, 'House marker added for the next spin');
    this.phase = 'settled'; this.resultData = { num, color: rouletteColor(num), stake, payout, net, winningBets };
    this.setDisplay('result', num);
    if (net > 0) {
      const big = net >= stake * 8;
      celebrate(new THREE.Vector3(0.8, 1.45, 0), { strong: big, colors: rouletteColor(num) === 'red' ? [0xff5d5d, 0xffd36e, 0xfff0c0, 0xffffff] : [0x6fe0a0, 0xffd36e, 0xfff0c0, 0xffffff] });
    } else audio.lose();
    this.updatePanel(); updateActionBarStates();
    if (this.pendingLeave) { this.pendingLeave = false; this._clearBetStacks(); completePendingStand(); return; }
    gsap.delayedCall(3.2, () => {
      if (this.roundId !== rid) return;
      if (state.seated === this.seat) this.nextRound();
      else { this.phase = 'idle'; this._clearBetStacks(); this.setDisplay('idle'); }
    });
  }
  requestLeave() {
    if (this.phase === 'spinning') { this.pendingLeave = true; return false; }
    this.pendingLeave = false; return true;
  }
  panelHtml() {
    const canBet = this.phase === 'betting';
    const total = canBet ? totalBet(this.bets) : this.currentStake || 0;
    const sel = this.selectedChip;
    const chips = [1, 5, 25, 100, 500].map((d) => `<button type="button" class="chip-btn c${d} ${d === sel ? 'selected' : ''}" data-rl-chip="${d}" ${!canBet ? 'disabled' : ''} aria-label="Select ${fmtMoney(d)} chip" aria-pressed="${d === sel}">${d}</button>`).join('');
    const betNames = { red: 'RED', black: 'BLACK', odd: 'ODD', even: 'EVEN' };
    const outs = ['red', 'black', 'odd', 'even'].map((k) => {
      const amt = this.bets.get(k) || 0;
      return `<button type="button" class="bet-btn ${k} ${amt ? 'has-bet' : ''}" data-rl-bet="${k}" data-bet="${amt ? '$' + amt : ''}" ${!canBet ? 'disabled' : ''}>${betNames[k]}</button>`;
    }).join('');
    let nums = '';
    for (let n = 0; n <= 36; n++) {
      const key = 'n' + n, amt = this.bets.get(key) || 0;
      nums += `<button type="button" class="num-btn ${n === 0 ? 'zero' : rouletteColor(n) === 'red' ? 'red' : ''} ${amt ? 'has-bet' : ''}" data-rl-num="${n}" data-bet="${amt ? '$' + amt : ''}" ${!canBet ? 'disabled' : ''} aria-label="Bet on number ${n}">${n}</button>`;
    }
    const activeBets = canBet ? [...this.bets.entries()] : [...this.lastBets.entries()];
    const betList = activeBets.length ? activeBets.map(([k, v]) => `${k.startsWith('n') ? '#' + k.slice(1) : betNames[k]} <b>${fmtMoney(v)}</b>`).join(' · ') : 'No bets on the felt';
    let status = '';
    if (this.phase === 'betting') status = `Pick a chip, then choose a bet · Wheel: single zero`;
    else if (this.phase === 'spinning') status = `<b>No more bets</b> — the wheel is spinning…`;
    else if (this.phase === 'settled' && this.resultData) {
      const r = this.resultData; const colName = r.color.toUpperCase();
      status = r.net > 0
        ? `<span class="win">${r.num} ${colName} — you win ${fmtMoney(r.net)}</span>`
        : r.net === 0 && r.payout > 0 ? `<span class="push">${r.num} ${colName} — push · ${fmtMoney(r.payout)} back</span>`
        : r.payout > 0 ? `<span class="lose">${r.num} ${colName} — ${fmtMoney(r.payout)} back · net -${fmtMoney(Math.abs(r.net))}</span>`
        : `<span class="lose">${r.num} ${colName} — house wins</span>`;
    }
    const canSpin = canBet && total > 0;
    return `<div class="tp-head">
        <div class="tp-title">ROULETTE <small>EUROPEAN · SINGLE ZERO · 35:1 STRAIGHT</small></div>
        <div class="tp-status">${status}</div>
      </div>
      <div class="rl-body">
        <div class="rl-side">
          <div class="tp-row"><span class="tp-label">CHIP</span>${chips}</div>
          <div class="outside-grid">${outs}</div>
          <div class="rl-summary">
            <div class="rl-bet-list">${betList}</div>
            <span class="bj-bet-amount">TOTAL ${fmtMoney(total)}</span>
          </div>
          <div class="tp-row" style="margin-top:8px">
            <button type="button" class="tp-btn primary" data-rl-spin ${!canSpin ? 'disabled' : ''}>Spin — Space</button>
            <button type="button" class="tp-btn small" data-rl-clear ${(!canBet || !this.bets.size) ? 'disabled' : ''}>Clear bets</button>
          </div>
        </div>
        <div class="rl-right"><div class="number-grid">${nums}</div></div>
      </div>`;
  }
  updatePanel() {
    if (state.seated !== this.seat) return;
    els.tablePanel.innerHTML = this.panelHtml();
    updateActionBarStates();
  }
}


/* ============================================================
   TEXAS HOLD'EM — hand evaluator, AI and table
   ============================================================ */
const HAND_NAMES = ['High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'];
function evaluate5(cards) {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const flush = cards.every((c) => c.suit === cards[0].suit);
  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const uniq = [...new Set(ranks)].sort((a, b) => b - a);
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
    else if (uniq[0] === 14 && uniq[1] === 5 && uniq[4] === 2) straightHigh = 5;
  }
  let cat, tie;
  if (straightHigh && flush) { cat = 8; tie = [straightHigh]; }
  else if (groups[0][1] === 4) { cat = 7; tie = [groups[0][0], groups[1][0]]; }
  else if (groups[0][1] === 3 && groups[1][1] === 2) { cat = 6; tie = [groups[0][0], groups[1][0]]; }
  else if (flush) { cat = 5; tie = ranks; }
  else if (straightHigh) { cat = 4; tie = [straightHigh]; }
  else if (groups[0][1] === 3) { cat = 3; tie = [groups[0][0], ...groups.slice(1).map((g) => g[0]).sort((a, b) => b - a)]; }
  else if (groups[0][1] === 2 && groups[1][1] === 2) { const pairs = [groups[0][0], groups[1][0]].sort((a, b) => b - a); const kicker = groups.find((g) => g[1] === 1)[0]; cat = 2; tie = [pairs[0], pairs[1], kicker]; }
  else if (groups[0][1] === 2) { cat = 1; tie = [groups[0][0], ...groups.slice(1).map((g) => g[0]).sort((a, b) => b - a)]; }
  else { cat = 0; tie = ranks; }
  let score = cat;
  for (let i = 0; i < 5; i++) score = score * 15 + (tie[i] || 0);
  return { score, cat, tie, name: HAND_NAMES[cat] };
}
function evaluateBest(cards) {
  if (!cards || cards.length < 5) return null;
  let best = null; const n = cards.length; const chosen = [];
  const rec = (start, depth) => {
    if (depth === 5) { const r = evaluate5(chosen); if (!best || r.score > best.score) best = r; return; }
    for (let i = start; i <= n - (5 - depth); i++) { chosen.push(cards[i]); rec(i + 1, depth + 1); chosen.pop(); }
  };
  rec(0, 0); return best;
}
const POKER_NAMES = ['You', 'Vera', 'Miles', 'Odette'];
function cardHtml(card) {
  const label = cardLabel(card); const suit = label.slice(-1); const rank = label.slice(0, -1);
  const red = card.suit === 1 || card.suit === 2;
  return `<span class="pc ${red ? 'red' : 'black'}"><b>${rank}</b>${suit}</span>`;
}
class PokerTable {
  constructor() {
    this.type = 'poker'; this.id = 'poker'; this.label = "Texas Hold'em"; this.short = "Hold'em";
    this.root = buildPokerBase(); this.root.position.set(8.8, 0, -10.8); scene.add(this.root); this.root.updateMatrixWorld(true);
    this.cardY = PK_FELT_Y + 0.012;
    // Oval betting-line felt print (2.26 × 1.40 m)
    const print = flatPrint(2.26, 1.40, bookFeltTexture(), '+X'); print.position.set(0, PK_FELT_Y + 0.004, 0); this.root.add(print);
    // Community card slots
    const slotMat = new THREE.MeshBasicMaterial({ map: cardSlotTex, transparent: true, opacity: 0.82, depthWrite: false, toneMapped: false });
    this.slotPositions = [];
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 0.21; const slot = flatPlane(0.20, 0.278, slotMat, '-X');
      slot.position.set(0.34, PK_FELT_Y + 0.006, z); this.root.add(slot); this.slotPositions.push({ x: 0.34, z });
    }
    // Pot display on the felt
    this.potCanvas = makeCanvas(512, 360, () => {}); this.potCtx = this.potCanvas.getContext('2d');
    this.potTex = new THREE.CanvasTexture(this.potCanvas); this.potTex.colorSpace = THREE.SRGBColorSpace; this.potTex.anisotropy = MAX_ANISO;
    this.potMat = new THREE.MeshBasicMaterial({ map: this.potTex, transparent: true, depthWrite: false, toneMapped: false });
    this.potPlane = flatPlane(0.36, 0.26, this.potMat, '+X'); this.potPlane.position.set(-0.34, PK_FELT_Y + 0.005, 0); this.root.add(this.potPlane);
    // Four Blender leather chairs all around the oval, all facing the centre; AI rivals sit in theirs
    this.seatLocal = [[-1.86, 0], [0.20, 1.44], [1.86, 0], [0.20, -1.44]];
    const aiSpecs = [
      { suit: 0x1f5a45, shirt: 0xf0ebe0, tie: 0, tieMode: 'none', skin: 0xf0c9a4, hair: 0x5b2d18, hairLong: true, scale: 0.965, shoes: 0x141012 },
      { suit: 0x222633, shirt: 0xece7dd, tie: 0x8e1d28, tieMode: 'tie', skin: 0x9c6b48, hair: 0x18120f, scale: 1.02, shoes: 0x0e0c0d },
      { suit: 0x4a2545, shirt: 0xeee7dc, tie: 0, tieMode: 'none', skin: 0xe2b48a, hair: 0xcfc3ae, hairLong: false, scale: 0.95, shoes: 0x181014 }
    ];
    this.chairSpecs = [];
    for (let i = 0; i < 4; i++) {
      const [lx, lz] = this.seatLocal[i];
      const faceCenter = Math.atan2(0.15 - lx, 0 - lz);
      this.root.add(spawnProp('chair', { x: lx, y: 0, z: lz, rotY: faceCenter, scale: 0.92 }));
      this.chairSpecs.push({ x: lx, z: lz, ry: faceCenter, tx: 0.15, tz: 0 });
      if (i > 0) people.addSeated(this.root, lx, lz, faceCenter, { ...aiSpecs[i - 1], seatH: 0.56, armRest: true });
    }
    // Dealer button
    this.buttonGroup = new THREE.Group(); this.root.add(this.buttonGroup);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.014, 24), MAT.ivory); disc.position.y = PK_FELT_Y + 0.018; this.buttonGroup.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.009, 6, 24), MAT.gold); ring.rotation.x = Math.PI / 2; ring.position.y = PK_FELT_Y + 0.026; this.buttonGroup.add(ring);
    const dTex = canvasTexture(64, 64, (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#21170b'; ctx.font = '700 48px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('D', w / 2, h / 2 + 3); }, { repeat: false });
    const dLabel = flatPlane(0.09, 0.09, new THREE.MeshBasicMaterial({ map: dTex, transparent: true, depthWrite: false, toneMapped: false }), '-X');
    dLabel.position.y = PK_FELT_Y + 0.029; this.buttonGroup.add(dLabel);
    // Card stage
    this.stage = new CardStage(this.root, { max: 30, y: this.cardY });
    this.dealFrom = new THREE.Vector3(0.96, PK_FELT_Y + 0.16, 0.5); this.stage.origin.copy(this.dealFrom);
    // Seat — tucked right up to the leather rail, framing board + all four hands cleanly
    const marker = seatMarkerWorld(this.root, -2.62, 0);
    this.seat = {
      id: 'poker', type: 'poker', label: this.label, short: 'Hold\'em', marker,
      camPos: new THREE.Vector3(8.8 - 2.15, 1.74, -10.8), lookAt: new THREE.Vector3(8.8 - 0.05, 0.72, -10.8), fov: 62, table: this, resetView: true
    };
    SEATS.push(this.seat);
    addStaticCollider(8.8 - 2.25, 8.8 + 2.25, -10.8 - 1.78, -10.8 + 1.78);
    this.buttonPositions = [[-0.58, 0.36], [0.32, 0.55], [0.70, -0.40], [0.32, -0.55]];
    // State
    this.phase = 'idle'; this.roundId = 0; this.active = false; this.handNo = 0; this.button = 3;
    this.players = []; this.sbSeat = 0; this.bbSeat = 0; this.revealAll = false;
    this.community = new Array(5).fill(null); this.communityViews = new Array(5).fill(null); this.holeViews = [[], [], [], []];
    this.pot = 0; this.currentBet = 0; this.raisesThisRound = 0; this.street = 'preflop'; this.deck = [];
    this.humanTurn = false; this._humanResolve = null; this.aiActive = -1; this.lastMsg = ''; this.result = '';
    this.drawPot(0);
  }
  sit() { this.active = true; this.startHand(); }
  cleanup() {
    this.active = false; this.phase = 'idle'; this.humanTurn = false; this.aiActive = -1; this.pendingLeave = false;
    if (this._humanResolve) { const r = this._humanResolve; this._humanResolve = null; r(null); }
    this.stage.clearInstant(); chipPool.remove('poker-pot', { sweep: true });
    this.pot = 0; this.drawPot(0);
  }
  requestLeave() {
    // At showdown the cards are already revealed and the pot is mid-award — let the hand finish first.
    if (this.phase === 'showdown') { this.pendingLeave = true; return false; }
    this.roundId++; this.cleanup(); return true;
  }
  drawPot(amount) {
    const ctx = this.potCtx, w = 512, h = 360;
    ctx.clearRect(0, 0, w, h); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
    ctx.fillStyle = 'rgba(246,224,178,.92)'; ctx.font = '600 52px Georgia'; ctx.fillText('P O T', w / 2, 84);
    ctx.fillStyle = '#f8e1b0'; ctx.font = '700 118px Georgia'; ctx.fillText(fmtMoney(amount), w / 2, 206);
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(242,214,150,.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(44, 296); ctx.lineTo(206, 296); ctx.moveTo(306, 296); ctx.lineTo(468, 296); ctx.stroke();
    ctx.fillStyle = 'rgba(242,214,150,.8)';
    for (const dx of [30, 482]) { ctx.save(); ctx.translate(dx, 296); ctx.rotate(Math.PI / 4); ctx.fillRect(-7, -7, 14, 14); ctx.restore(); }
    this.potTex.needsUpdate = true;
  }
  _refreshPot(animate = true) {
    this.drawPot(this.pot);
    const pos = new THREE.Vector3(this.root.position.x - 0.34, PK_FELT_Y + CHIP_HEIGHT / 2 + 0.014, this.root.position.z + 0.17);
    if (this.pot > 0) chipPool.setStack('poker-pot', makeChipColors(this.pot), pos, { animate, drop: 0.42 });
    else chipPool.remove('poker-pot');
  }
  _placeButton() {
    const [bx, bz] = this.buttonPositions[this.button];
    this.buttonGroup.position.set(bx, 0, bz);
  }
  _holePos(idx, i) {
    if (idx === 0) return { x: -0.76, z: i === 0 ? -0.105 : 0.105 };
    if (idx === 1) return { x: 0.05, z: i === 0 ? 0.365 : 0.575 };
    if (idx === 2) return { x: 0.86, z: i === 0 ? -0.105 : 0.105 };
    return { x: 0.05, z: i === 0 ? -0.575 : -0.365 };
  }
  _holeLabel(hole) { return hole.filter(Boolean).map(cardLabel).join(' '); }
  _raiseSize() { return (this.street === 'preflop' || this.street === 'flop') ? 10 : 20; }
  _commit(idx, amt) {
    const p = this.players[idx]; const take = round2(Math.min(amt, p.stack));
    if (take <= 0) return 0;
    p.stack = round2(p.stack - take); p.totalBet = round2(p.totalBet + take); p.roundBet = round2(p.roundBet + take);
    this.pot = round2(this.pot + take);
    if (p.isHuman) changeBalance(-take);
    return take;
  }
  _postBlind(idx, amt, label) {
    const p = this.players[idx]; p.stack = round2(p.stack - amt); p.roundBet = round2(p.roundBet + amt); p.totalBet = round2(p.totalBet + amt);
    p.acted = false; p.lastAction = label + ' ' + fmtMoney(amt); this.pot = round2(this.pot + amt);
    if (p.isHuman) changeBalance(-amt);
  }
  async startHand() {
    if (!this.active) return;
    const rid = ++this.roundId;
    this.phase = 'dealing'; this.humanTurn = false; this.aiActive = -1; this.lastMsg = 'Shuffling up…'; this.result = ''; this.street = 'preflop'; this.revealAll = false;
    this.stage.clearInstant(); this.holeViews = [[], [], [], []]; this.community = new Array(5).fill(null); this.communityViews = new Array(5).fill(null);
    chipPool.remove('poker-pot');
    if (state.balance < 300 - 0.001) {
      const add = round2(300 - state.balance); state.balance = 300; state.houseMarkers = round2(state.houseMarkers + add); updateHUD();
      showToast('House marker +' + fmtMoney(add) + ' added for the $5/$10 table');
    }
    this.handNo++;
    this.button = (this.button + 1) % 4; this.sbSeat = (this.button + 1) % 4; this.bbSeat = (this.button + 2) % 4;
    this.players = POKER_NAMES.map((name, i) => ({ id: i, name, isHuman: i === 0, stack: i === 0 ? 300 : 500, hole: [], folded: false, roundBet: 0, totalBet: 0, acted: false, lastAction: '' }));
    this.pot = 0; this.currentBet = 0; this.raisesThisRound = 0; this.deck = freshDeck();
    this._placeButton(); this.drawPot(0); this.updatePanel(); updateActionBarStates();
    this._postBlind(this.sbSeat, 5, 'SB'); this._postBlind(this.bbSeat, 10, 'BB'); this.currentBet = 10;
    this._refreshPot(false); this.lastMsg = 'Blinds posted — dealing hole cards…'; this.updatePanel();
    // Deal two hole cards to each seat, one at a time around the table.
    const jobs = []; let n = 0;
    for (let round = 0; round < 2; round++) {
      for (let s = 1; s <= 4; s++) {
        const idx = (this.button + s) % 4; const card = this.deck.pop(); const pos = this._holePos(idx, round); const delay = n * 0.085;
        gsap.delayedCall(delay, () => audio.card());
        jobs.push(this.stage.deal({ cell: cardCell(card), faceUp: idx === 0, x: pos.x, y: this.cardY, z: pos.z, from: this.dealFrom, delay, duration: 0.4 }).then((view) => {
          if (!view) return;
          if (idx === 0) { this.players[0].hole[round] = card; this.holeViews[0][round] = view; }
          else { this.players[idx].hole[round] = card; this.holeViews[idx][round] = view; }
        }));
        n++;
      }
    }
    await Promise.all(jobs);
    if (rid !== this.roundId || !this.active) return;
    this.lastMsg = 'Hole cards dealt.';
    await this._runBettingRound('preflop', rid);
    if (rid !== this.roundId || !this.active) return;
    await this._continueHand(rid);
  }
  _nextToAct(cursor) {
    for (let k = 0; k < 4; k++) {
      const idx = (cursor + k) % 4, p = this.players[idx];
      if (!p.folded && (!p.acted || p.roundBet < this.currentBet - 0.001)) return idx;
    }
    return -1;
  }
  async _runBettingRound(street, rid) {
    this.street = street; this.phase = 'betting';
    if (street !== 'preflop') {
      this.currentBet = 0; this.raisesThisRound = 0;
      for (const p of this.players) { if (!p.folded) { p.roundBet = 0; p.acted = false; } }
    }
    let cursor = street === 'preflop' ? (this.bbSeat + 1) % 4 : (this.button + 1) % 4;
    let guard = 0;
    while (rid === this.roundId && guard++ < 90) {
      const live = this.players.filter((p) => !p.folded); if (live.length <= 1) break;
      const idx = this._nextToAct(cursor); if (idx < 0) break;
      if (idx === 0) {
        this.humanTurn = true; this.aiActive = -1; this.updatePanel(); updateActionBarStates();
        const act = await new Promise((resolve) => { this._humanResolve = resolve; });
        this.humanTurn = false; this._humanResolve = null;
        if (rid !== this.roundId || !act) return;
        this._applyHumanAction(act);
      } else {
        this.humanTurn = false; this.aiActive = idx; this.lastMsg = this.players[idx].name + ' is thinking…';
        this.updatePanel(); updateActionBarStates();
        await sleep(640 + randInt(470));
        if (rid !== this.roundId) return;
        const act = this._decideAI(idx);
        this._applyAIAction(idx, act);
        this.aiActive = -1; this.updatePanel();
      }
      cursor = (idx + 1) % 4;
      if (rid !== this.roundId) return;
    }
    this.aiActive = -1; this.humanTurn = false; this.updatePanel(); updateActionBarStates();
  }
  _applyHumanAction(action) {
    const p = this.players[0]; const toCall = round2(Math.max(0, this.currentBet - p.roundBet));
    if (action === 'fold') {
      p.folded = true; p.acted = true; p.lastAction = 'Fold'; this.lastMsg = 'You fold.'; audio.lose();
    } else if (action === 'call') {
      const amt = this._commit(0, toCall); p.acted = true;
      if (toCall > 0) { p.lastAction = 'Call ' + fmtMoney(toCall); this.lastMsg = 'You call ' + fmtMoney(amt) + '.'; audio.chip(); }
      else { p.lastAction = 'Check'; this.lastMsg = 'You check.'; }
    } else if (action === 'raise') {
      const total = round2(toCall + this._raiseSize()); this._commit(0, total);
      this.currentBet = p.roundBet; this.raisesThisRound++; p.acted = true; p.lastAction = 'Raise to ' + fmtMoney(p.roundBet);
      this.lastMsg = 'You raise to ' + fmtMoney(p.roundBet) + '.'; audio.chip();
    }
    this._refreshPot(true); this.updatePanel(); updateActionBarStates();
  }
  _applyAIAction(idx, action) {
    const p = this.players[idx]; const nm = p.name; const toCall = round2(Math.max(0, this.currentBet - p.roundBet));
    if (action === 'fold') { p.folded = true; p.acted = true; p.lastAction = 'Fold'; this.lastMsg = nm + ' folds.'; }
    else if (action === 'check') { p.acted = true; p.lastAction = 'Check'; this.lastMsg = nm + ' checks.'; }
    else if (action === 'call') {
      const amt = this._commit(idx, toCall); p.acted = true;
      if (toCall > 0) { p.lastAction = 'Call ' + fmtMoney(toCall); this.lastMsg = nm + ' calls ' + fmtMoney(amt) + '.'; audio.chip(); }
      else { p.lastAction = 'Check'; this.lastMsg = nm + ' checks.'; }
    } else if (action === 'raise') {
      const total = round2(toCall + this._raiseSize()); this._commit(idx, total);
      this.currentBet = p.roundBet; this.raisesThisRound++; p.acted = true; p.lastAction = 'Raise to ' + fmtMoney(p.roundBet);
      this.lastMsg = nm + ' raises to ' + fmtMoney(p.roundBet) + '.'; audio.chip();
    }
    this._refreshPot(true); this.updatePanel();
  }
  _aiStrength(p) {
    const hole = p.hole.filter(Boolean); if (hole.length < 2) return 0.4;
    if (this.community.filter(Boolean).length === 0) {
      const [a, b] = hole.slice().sort((x, y) => y.rank - x.rank); let s;
      if (a.rank === b.rank) s = 0.52 + (a.rank - 2) / 12 * 0.42;
      else {
        s = 0.16 + (a.rank - 2) / 12 * 0.30 + (b.rank - 2) / 12 * 0.20;
        if (a.suit === b.suit) s += 0.07;
        const gap = a.rank - b.rank; if (gap === 1) s += 0.055; else if (gap === 2) s += 0.025;
        if (a.rank === 14) s += 0.04;
      }
      return clamp(s + (Math.random() - 0.5) * 0.16, 0.05, 0.98);
    }
    const board = this.community.filter(Boolean); const ev = evaluateBest([...hole, ...board]); if (!ev) return 0.4;
    const base = [0.11, 0.30, 0.52, 0.70, 0.80, 0.86, 0.93, 0.97, 0.995][ev.cat];
    return clamp(base + (ev.cat === 0 ? (ev.tie[0] - 2) / 12 * 0.08 : 0) + (Math.random() - 0.5) * 0.18, 0.05, 0.995);
  }
  _decideAI(idx) {
    const p = this.players[idx]; const toCall = round2(Math.max(0, this.currentBet - p.roundBet)); const s = this._aiStrength(p);
    const rs = this._raiseSize(); const canRaise = this.raisesThisRound < 3 && p.stack >= toCall + rs;
    if (toCall <= 0.001) {
      if (s > 0.62 && canRaise && Math.random() < 0.72) return 'raise';
      if (s > 0.52 && canRaise && Math.random() < 0.16) return 'raise';
      return 'check';
    }
    const potOdds = toCall / (this.pot + toCall);
    const preflop = this.community.filter(Boolean).length === 0;
    const foldThreshold = 0.24 + potOdds * 0.48 + (preflop ? -0.05 : 0.03);
    if (s < foldThreshold) return 'fold';
    if (canRaise && s > 0.76 && Math.random() < 0.62) return 'raise';
    if (canRaise && s > 0.60 && Math.random() < 0.24) return 'raise';
    return 'call';
  }
  canHumanRaise() {
    const p = this.players[0]; if (!p || this.phase !== 'betting') return false;
    const toCall = round2(Math.max(0, this.currentBet - p.roundBet));
    return this.raisesThisRound < 3 && p.stack >= toCall + this._raiseSize() - 0.001;
  }
  requestHumanAction(type) {
    if (!this.humanTurn || !this._humanResolve) return;
    if (type === 'raise' && !this.canHumanRaise()) { showToast(this.raisesThisRound >= 3 ? 'Raise cap reached for this betting round' : 'Not enough chips to raise'); return; }
    const res = this._humanResolve; this._humanResolve = null; this.humanTurn = false; updateActionBarStates();
    res(type);
  }
  async _continueHand(rid) {
    this.aiActive = -1;
    const live = this.players.filter((p) => !p.folded);
    if (live.length <= 1) { await this._awardUncontested(rid); return; }
    if (this.street === 'river') { await this._showdown(rid); return; }
    const nextStreet = this.street === 'preflop' ? 'flop' : this.street === 'flop' ? 'turn' : 'river';
    const count = nextStreet === 'flop' ? 3 : 1;
    const startIdx = nextStreet === 'flop' ? 0 : nextStreet === 'turn' ? 3 : 4;
    this.street = nextStreet; this.phase = 'dealing'; this.currentBet = 0; this.raisesThisRound = 0;
    for (const p of this.players) { if (!p.folded) { p.roundBet = 0; p.acted = false; } }
    this.lastMsg = nextStreet === 'flop' ? 'Dealing the flop…' : nextStreet === 'turn' ? 'Dealing the turn…' : 'Dealing the river…';
    this.updatePanel(); updateActionBarStates();
    this.deck.pop(); // burn card
    const jobs = [];
    for (let k = 0; k < count; k++) {
      const idx = startIdx + k; const card = this.deck.pop(); const pos = this.slotPositions[idx]; const delay = k * 0.2;
      gsap.delayedCall(delay, () => audio.card());
      jobs.push(this.stage.deal({ cell: cardCell(card), faceUp: true, x: pos.x, y: this.cardY, z: pos.z, from: this.dealFrom, delay, duration: 0.4 }).then((view) => {
        if (view) { this.community[idx] = card; this.communityViews[idx] = view; }
      }));
    }
    await Promise.all(jobs);
    if (rid !== this.roundId || !this.active) return;
    const board = this.community.filter(Boolean);
    this.lastMsg = nextStreet === 'flop' ? 'Flop: ' + board.slice(0, 3).map(cardLabel).join(' ') : nextStreet === 'turn' ? 'Turn: ' + cardLabel(board[3]) : 'River: ' + cardLabel(board[4]);
    await this._runBettingRound(nextStreet, rid);
    if (rid !== this.roundId || !this.active) return;
    await this._continueHand(rid);
  }
  async _awardUncontested(rid) {
    if (rid !== this.roundId) return;
    const winner = this.players.find((p) => !p.folded); if (!winner) return;
    const amount = this.pot; const humanWon = winner.isHuman;
    if (humanWon) {
      changeBalance(amount);
      celebrate(new THREE.Vector3(8.8, 1.15, -10.8), { strong: false, colors: [0xffd36e, 0xfff0c0, 0x7ce0a0, 0xffffff] });
    } else { winner.stack = round2(winner.stack + amount); audio.lose(); }
    this.phase = 'settled'; this.humanTurn = false; this.aiActive = -1; this.result = humanWon ? 'win' : 'lose';
    this.lastMsg = humanWon ? 'Everyone folded — you win ' + fmtMoney(amount) + '.' : winner.name + ' wins ' + fmtMoney(amount) + ' (everyone else folded).' + (this.players[0].folded ? ' You folded.' : '');
    this.drawPot(amount); this.updatePanel(); updateActionBarStates();
    chipPool.remove('poker-pot', { sweep: true, delay: 0.3 });
    gsap.delayedCall(3.8, () => { if (this.roundId !== rid || !this.active) return; this.startHand(); });
  }
  async _showdown(rid) {
    this.aiActive = -1; this.phase = 'showdown'; this.humanTurn = false; this.revealAll = true; this.lastMsg = 'Showdown — revealing hole cards…';
    this.updatePanel(); updateActionBarStates();
    const contenders = this.players.filter((p) => !p.folded);
    const reveals = []; let d = 0.08;
    for (const p of contenders) {
      if (p.isHuman) continue;
      for (const v of this.holeViews[p.id]) {
        if (!v) continue; const delay = d; d += 0.17; gsap.delayedCall(delay, () => audio.cardSoft());
        reveals.push(this.stage.reveal(v, { delay, duration: 0.42 }));
      }
    }
    await Promise.all(reveals);
    if (rid !== this.roundId || !this.active) return;
    const board = this.community.filter(Boolean);
    const results = contenders.map((p) => ({ p, ev: evaluateBest([...p.hole.filter(Boolean), ...board]) })).filter((r) => r.ev);
    if (!results.length) { this.phase = 'settled'; this.lastMsg = 'Hand void.'; this.updatePanel(); return; }
    const best = Math.max(...results.map((r) => r.ev.score));
    const winners = results.filter((r) => r.ev.score === best);
    const share = round2(this.pot / winners.length);
    let humanWin = 0;
    for (const w of winners) { if (w.p.isHuman) humanWin = round2(humanWin + share); else w.p.stack = round2(w.p.stack + share); }
    if (humanWin > 0) changeBalance(humanWin);
    const winNames = winners.map((w) => w.p.isHuman ? 'You' : w.p.name).join(' & ');
    const handName = winners[0].ev.name; const totalPot = this.pot; const foldedHuman = this.players[0].folded;
    let msg;
    if (foldedHuman) msg = winNames + (winners.length > 1 ? ' split the pot and win ' : ' wins ') + fmtMoney(totalPot) + ' with ' + handName + '. You folded.';
    else if (humanWin > 0) msg = winners.length > 1 ? 'Split pot — ' + winNames + ' take ' + fmtMoney(totalPot) + ' with ' + handName + '.' : 'You win ' + fmtMoney(totalPot) + ' with ' + handName + '!';
    else {
      const you = results.find((r) => r.p.isHuman);
      msg = winNames + (winners.length > 1 ? ' split the pot and win ' : ' wins ') + fmtMoney(totalPot) + ' with ' + handName + '. Your hand: ' + (you ? you.ev.name : '—') + '.';
    }
    this.phase = 'settled'; this.result = humanWin > 0 ? 'win' : 'lose'; this.lastMsg = msg;
    if (humanWin > 0) {
      const strong = humanWin >= totalPot * 0.55;
      celebrate(new THREE.Vector3(8.8, 1.15, -10.8), { strong, colors: [0xffd36e, 0xfff0c0, 0x7ce0a0, 0xffffff] });
    } else audio.lose();
    this.drawPot(totalPot); this.updatePanel(); updateActionBarStates();
    chipPool.remove('poker-pot', { sweep: true, delay: 0.45 });
    if (this.pendingLeave) { this.pendingLeave = false; completePendingStand(); return; }
    gsap.delayedCall(4.6, () => { if (this.roundId !== rid || !this.active) return; this.startHand(); });
  }
  panelHtml() {
    const p0 = this.players[0];
    const stageLabel = { preflop: 'PRE-FLOP', flop: 'FLOP', turn: 'TURN', river: 'RIVER', showdown: 'SHOWDOWN' }[this.street] || 'PRE-FLOP';
    let header = '';
    if (this.phase === 'settled') header = `<span class="${this.result === 'win' ? 'win' : 'lose'}">${this.lastMsg}</span>`;
    else header = `<b>${stageLabel}</b> · Pot <b>${fmtMoney(this.pot)}</b>${this.humanTurn ? ' · <b>Your action</b>' : ''}`;
    const community = this.community.filter(Boolean);
    const reveal = this.revealAll;
    const playersHtml = this.players.map((p, i) => {
      const tags = [];
      if (i === this.button) tags.push('D');
      if (i === this.sbSeat && this.handNo > 0) tags.push('SB');
      if (i === this.bbSeat && this.handNo > 0) tags.push('BB');
      const active = this.phase !== 'settled' && this.phase !== 'showdown' && (this.aiActive === i || (i === 0 && this.humanTurn));
      const hole = p.hole.filter(Boolean);
      let state = p.folded ? 'Folded' : (p.lastAction || 'In hand');
      if (!p.folded && p.roundBet > 0 && p.lastAction && !p.lastAction.startsWith('SB') && !p.lastAction.startsWith('BB') && !p.lastAction.startsWith('Raise') && !p.lastAction.startsWith('Call')) state = p.lastAction + ' · ' + fmtMoney(p.roundBet);
      if (reveal && !p.folded && hole.length === 2) {
        const ev = evaluateBest([...hole, ...community]);
        if (ev) state = ev.name;
      }
      const showCards = hole.length > 0 && (p.isHuman || (reveal && !p.folded));
      const cardsHtml = showCards ? `<div class="pk-cards">${hole.map(cardHtml).join('')}</div>` : '';
      return `<div class="pk-player ${p.isHuman ? 'you' : ''} ${p.folded ? 'folded' : ''} ${active ? 'active' : ''}">
        <div class="pk-name"><span>${p.name}</span><span>${tags.map((t) => `<span class="pk-tag">${t}</span>`).join('')}</span></div>
        <div class="pk-stack">${fmtMoney(p.stack)}</div>
        <div class="pk-state">${state}</div>${cardsHtml}
      </div>`;
    }).join('');
    let holeTxt = '—', handName = '';
    if (p0) {
      holeTxt = this._holeLabel(p0.hole) || '—';
      const ev = evaluateBest([...p0.hole.filter(Boolean), ...community]);
      if (ev) handName = ev.name;
      else if (p0.hole.filter(Boolean).length === 2) {
        const hs = p0.hole.filter(Boolean);
        handName = hs[0].rank === hs[1].rank ? 'Pocket Pair' : (hs[0].rank >= 11 && hs[1].rank >= 11 ? 'Broadway Cards' : (hs[0].suit === hs[1].suit ? 'Suited' : 'Hole Cards'));
      }
    }
    const toCall = p0 ? round2(Math.max(0, this.currentBet - p0.roundBet)) : 0;
    const callLabel = toCall > 0.001 ? 'Call ' + fmtMoney(toCall) : 'Check';
    const canAct = this.humanTurn; const canRaise = canAct && this.canHumanRaise();
    const showdownLine = reveal && community.length === 5
      ? `<div class="pk-showdown">${this.players.filter((p) => !p.folded && p.hole.filter(Boolean).length === 2).map((p) => {
          const ev = evaluateBest([...p.hole.filter(Boolean), ...community]);
          return `<span><b>${p.isHuman ? 'You' : p.name}</b> ${p.hole.map(cardHtml).join('')}${ev ? ' <i>' + ev.name + '</i>' : ''}</span>`;
        }).join('')}</div>`
      : '';
    return `<div class="tp-head">
        <div class="tp-title">TEXAS HOLD'EM <small>FIXED LIMIT · $5/$10 · $10/$20</small></div>
        <div class="tp-status">${header}</div>
      </div>
      <div class="pk-players">${playersHtml}</div>
      ${showdownLine}
      <div class="pk-mid">
        <div class="pk-hand">Your cards: ${p0 ? p0.hole.filter(Boolean).map(cardHtml).join('') || '<b>—</b>' : '—'}${handName ? ' · <b>' + handName + '</b>' : ''} &nbsp;·&nbsp; Raise size <b>${fmtMoney(this._raiseSize())}</b> · Max 3 raises</div>
        <div class="pk-actions">
          <button type="button" class="tp-btn primary" data-pk="call" ${!canAct ? 'disabled' : ''}>${callLabel}</button>
          <button type="button" class="tp-btn" data-pk="raise" ${!canRaise ? 'disabled' : ''}>Raise +${fmtMoney(this._raiseSize())}</button>
          <button type="button" class="tp-btn danger" data-pk="fold" ${!canAct ? 'disabled' : ''}>Fold</button>
        </div>
      </div>
      <div class="pk-msg">${this.phase === 'settled' ? 'Next hand deals automatically in a moment…' : this.lastMsg}</div>`;
  }
  updatePanel() {
    if (state.seated !== this.seat) return;
    els.tablePanel.innerHTML = this.panelHtml();
    updateActionBarStates();
  }
}


/* ============================================================
   SLOTS — three cabinets, canvas-drawn reels, 1 or 3 credit bets
   ============================================================ */
const SLOT_NAMES = ['GOLDEN 7s', 'LUCKY BELLS', 'CHERRY DASH'];
const SLOT_STRIP = ['seven', 'diamond', 'bar', 'bar', 'bell', 'bell', 'cherry', 'cherry', 'cherry', 'lemon', 'lemon', 'lemon'];
const SLOT_PAYTABLE = { seven: 300, diamond: 150, bar: 60, bell: 25, cherry: 10, lemon: 5 };
const SLOT_LABEL = { seven: '7', diamond: 'Diamond', bar: 'BAR', bell: 'Bell', cherry: 'Cherry', lemon: 'Lemon' };
const SLOT_ACCENTS = [0x6e1420, 0x0d3a40, 0x3c185c];
const SLOT_ACCENT_LIGHT = ['#f3c869', '#ffe2a0', '#ffc9d6'];

function drawSlotSymbol(ctx, key, x, y, w, h) {
  ctx.save(); ctx.translate(x, y);
  const pad = 5;
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, 14);
  const bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#fffaf0'); bg.addColorStop(1, '#e4d3b3'); ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = '#a9854a'; ctx.lineWidth = 3; ctx.stroke();
  const cx = w / 2, cy = h / 2;
  if (key === 'seven') {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 ' + Math.floor(h * 0.7) + 'px Georgia'; ctx.lineJoin = 'round';
    ctx.lineWidth = 8; ctx.strokeStyle = '#651017'; ctx.strokeText('7', cx, cy + 3);
    const tg = ctx.createLinearGradient(0, cy - h * 0.32, 0, cy + h * 0.32); tg.addColorStop(0, '#ffe594'); tg.addColorStop(0.45, '#f04b39'); tg.addColorStop(1, '#8b1118');
    ctx.fillStyle = tg; ctx.fillText('7', cx, cy + 3);
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(cx - h * 0.1, cy - h * 0.15, h * 0.035, h * 0.07, -0.4, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'diamond') {
    const R = h * 0.3;
    ctx.beginPath(); ctx.moveTo(cx, cy - R); ctx.lineTo(cx + R * 0.82, cy); ctx.lineTo(cx, cy + R); ctx.lineTo(cx - R * 0.82, cy); ctx.closePath();
    ctx.fillStyle = '#5bc7f0'; ctx.fill(); ctx.strokeStyle = '#1d6b96'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.76)'; ctx.beginPath(); ctx.moveTo(cx, cy - R); ctx.lineTo(cx + R * 0.35, cy - R * 0.2); ctx.lineTo(cx, cy); ctx.lineTo(cx - R * 0.35, cy - R * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(20,90,140,.35)'; ctx.beginPath(); ctx.moveTo(cx - R * 0.82, cy); ctx.lineTo(cx - R * 0.3, cy + R * 0.35); ctx.lineTo(cx, cy + R); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(20,90,140,.22)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * 0.42, cy + R * 0.28); ctx.lineTo(cx, cy + R); ctx.closePath(); ctx.fill();
  } else if (key === 'bar') {
    const bw = w * 0.76, bh = h * 0.36;
    roundRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 10); ctx.fillStyle = '#1b1418'; ctx.fill(); ctx.strokeStyle = '#d8b36d'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#f5dfad'; ctx.font = '900 ' + Math.floor(h * 0.27) + 'px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('BAR', cx, cy + 2);
  } else if (key === 'bell') {
    ctx.save(); ctx.translate(cx, cy + 6);
    const gold = ctx.createLinearGradient(-30, -40, 30, 40); gold.addColorStop(0, '#fff0a8'); gold.addColorStop(0.45, '#e7b442'); gold.addColorStop(1, '#9b6a17');
    ctx.fillStyle = gold; ctx.strokeStyle = '#7d5312'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-34, 30); ctx.quadraticCurveTo(-24, 16, -22, -6); ctx.quadraticCurveTo(-20, -36, 0, -40); ctx.quadraticCurveTo(20, -36, 22, -6); ctx.quadraticCurveTo(24, 16, 34, 30); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 30, 34, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8f5f16'; ctx.beginPath(); ctx.arc(0, 37, 7, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(0, -43, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(-11, -13, 5, 15, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  } else if (key === 'cherry') {
    ctx.strokeStyle = '#2b6b2c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 2, cy - 10); ctx.quadraticCurveTo(cx - 8, cy - 34, cx + 2, cy - 44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 14, cy - 8); ctx.quadraticCurveTo(cx + 16, cy - 30, cx + 2, cy - 44); ctx.stroke();
    ctx.fillStyle = '#2f7b34'; ctx.beginPath(); ctx.ellipse(cx + 18, cy - 42, 14, 6, -0.5, 0, Math.PI * 2); ctx.fill();
    for (const [ox, oy] of [[-15, 14], [15, 18]]) {
      const cg = ctx.createRadialGradient(cx + ox - 6, cy + oy - 7, 2, cx + ox, cy + oy, 24); cg.addColorStop(0, '#ff7c7c'); cg.addColorStop(0.45, '#d62334'); cg.addColorStop(1, '#7c0d1b');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 20, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#5e0b15'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(cx + ox - 7, cy + oy - 8, 4, 7, -0.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (key === 'lemon') {
    ctx.save(); ctx.translate(cx, cy + 2); ctx.rotate(-0.35);
    const lg = ctx.createRadialGradient(-14, -10, 4, 0, 0, 45); lg.addColorStop(0, '#fff9a8'); lg.addColorStop(0.5, '#f1d02c'); lg.addColorStop(1, '#b88d0e');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(0, 4, 38, 27, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#9b7609'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#3a7b33'; ctx.beginPath(); ctx.ellipse(28, -20, 18, 8, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(-13, -5, 13, 5, -0.15, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}
function drawSlotReel(reel) {
  const ctx = reel.ctx, w = reel.canvas.width, h = reel.canvas.height, rowH = h / 3, s = reel.pos;
  ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#0b090c'; ctx.fillRect(0, 0, w, h);
  for (let m = Math.floor(s) - 1; m <= Math.floor(s) + 2; m++) {
    const yTop = (s - m + 1) * rowH;
    drawSlotSymbol(ctx, SLOT_STRIP[mod(m, 12)], 0, yTop, w, rowH);
  }
  const sh = ctx.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, 'rgba(0,0,0,.55)'); sh.addColorStop(0.17, 'rgba(0,0,0,0)'); sh.addColorStop(0.83, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, rowH); ctx.lineTo(w, rowH); ctx.moveTo(0, rowH * 2); ctx.lineTo(w, rowH * 2); ctx.stroke();
  reel.tex.needsUpdate = true;
}
function makeSlotMarquee(index) {
  const title = SLOT_NAMES[index], light = SLOT_ACCENT_LIGHT[index], deep = ['#5a0d19', '#082d33', '#2f104b'][index];
  return canvasTexture(512, 160, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, deep); g.addColorStop(0.5, '#1a0e14'); g.addColorStop(1, deep);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const rg = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.55); rg.addColorStop(0, 'rgba(255,214,130,.28)'); rg.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(240,205,136,.85)'; ctx.lineWidth = 5; roundRect(ctx, 11, 11, w - 22, h - 22, 12); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,205,136,.3)'; ctx.lineWidth = 2; roundRect(ctx, 21, 21, w - 42, h - 42, 8); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let fs = 78; ctx.font = '700 ' + fs + 'px Georgia';
    while (ctx.measureText(title).width > 432 && fs > 40) { fs -= 2; ctx.font = '700 ' + fs + 'px Georgia'; }
    ctx.shadowColor = 'rgba(255,205,115,.75)'; ctx.shadowBlur = 20;
    ctx.fillStyle = light; ctx.fillText(title, w / 2, h / 2 - 6);
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,236,197,.78)'; ctx.font = '600 19px Georgia'; ctx.fillText('★  J A C K P O T  R E E L S  ★', w / 2, 130);
  }, { repeat: false });
}

class SlotMachine {
  constructor(index, x, z) {
    this.type = 'slots'; this.index = index; this.id = 'slot' + index; this.name = SLOT_NAMES[index]; this.label = this.name; this.short = this.name;
    this.x = x; this.z = z; this.bet = 1; this.phase = 'idle'; this.active = false; this.roundId = 0; this.pendingLeave = false; this.result = null; this.hoverAction = null; this.baseGlow = 0.55;
    this.clickTargets = []; this.reels = [];
    this.root = new THREE.Group(); this.root.position.set(x, 0, z); this.root.rotation.y = Math.PI; scene.add(this.root); this.root.updateMatrixWorld(true);
    const cm = new StaticMerger();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a1118, roughness: 0.34, metalness: 0.32 });
    const accentMat = new THREE.MeshStandardMaterial({ color: SLOT_ACCENTS[index], roughness: 0.4, metalness: 0.25, emissive: SLOT_ACCENTS[index], emissiveIntensity: 0.2 });
    cm.addBox(1.3, 2.28, 0.74, bodyMat, 0, 1.14, 0);
    cm.addBox(1.42, 0.16, 0.86, MAT.woodDark, 0, 0.08, 0.03);
    cm.addBox(1.44, 0.035, 0.88, MAT.gold, 0, 0.168, 0.03);
    for (const sx of [-1, 1]) cm.addBox(0.055, 2.0, 0.055, MAT.gold, sx * 0.63, 1.24, 0.385);
    // marquee
    cm.addBox(1.42, 0.5, 0.84, accentMat, 0, 2.49, 0.01);
    cm.addBox(1.45, 0.055, 0.87, MAT.gold, 0, 2.76, 0.01);
    cm.addBox(1.45, 0.055, 0.87, MAT.gold, 0, 2.22, 0.01);
    for (let i = 0; i < 7; i++) { const bx = -0.6 + i * 0.2; for (const by of [2.705, 2.275]) cm.add(new THREE.SphereGeometry(0.033, 10, 8), MAT.bulb, matrixAt(bx, by, 0.445)); }
    cm.addCylinder(0.07, 0.11, 0.12, MAT.gold, 0, 2.8, 0.02, 12);
    cm.add(new THREE.SphereGeometry(0.095, 12, 10), MAT.goldBright, matrixAt(0, 2.9, 0.02, 0, 0, 0, 1, 1.15, 1));
    // reel window recess + gold frame
    cm.addBox(1.18, 0.98, 0.08, MAT.black, 0, 1.64, 0.355);
    cm.addBox(1.26, 0.07, 0.09, MAT.gold, 0, 2.155, 0.405);
    cm.addBox(1.26, 0.07, 0.09, MAT.gold, 0, 1.125, 0.405);
    cm.addBox(0.07, 1.0, 0.09, MAT.gold, -0.595, 1.64, 0.405);
    cm.addBox(0.07, 1.0, 0.09, MAT.gold, 0.595, 1.64, 0.405);
    cm.addBox(0.032, 0.88, 0.07, MAT.gold, -0.182, 1.64, 0.418);
    cm.addBox(0.032, 0.88, 0.07, MAT.gold, 0.182, 1.64, 0.418);
    // control deck + coin tray + button cups
    cm.addBox(1.22, 0.1, 0.44, MAT.woodGloss, 0, 1.02, 0.5);
    cm.addBox(1.24, 0.025, 0.46, MAT.gold, 0, 0.962, 0.5);
    cm.addBox(0.92, 0.17, 0.1, MAT.woodDark, 0, 0.5, 0.41);
    cm.addBox(0.96, 0.035, 0.12, MAT.gold, 0, 0.585, 0.43);
    for (const bx of [-0.32, -0.02]) cm.addCylinder(0.06, 0.065, 0.035, MAT.gold, bx, 1.095, 0.55, 18);
    cm.addBox(0.18, 0.24, 0.22, MAT.woodDark, 0.67, 1.28, 0.05);
    cm.addBox(0.2, 0.04, 0.24, MAT.gold, 0.67, 1.4, 0.05);
    cm.build(this.root, { castShadow: true, receiveShadow: true, name: 'slotCabinetStatic' });
    // marquee graphic
    this.marqueeMat = new THREE.MeshBasicMaterial({ map: makeSlotMarquee(index), toneMapped: false });
    const marquee = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.4), this.marqueeMat); marquee.position.set(0, 2.49, 0.436); this.root.add(marquee);
    // bet labels on the deck
    const mkDeckLabel = (txt, bx) => {
      const tex = canvasTexture(256, 86, (ctx, w, h) => {
        ctx.fillStyle = '#120c10'; roundRect(ctx, 2, 2, w - 4, h - 4, 14); ctx.fill();
        ctx.strokeStyle = '#d9b46a'; ctx.lineWidth = 4; ctx.stroke();
        ctx.fillStyle = '#f3d692'; ctx.font = '700 46px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, w / 2, h / 2 + 3);
      }, { repeat: false });
      const lbl = new THREE.Mesh(flatGeo(0.24, 0.085), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      lbl.position.set(bx, 1.139, 0.55); this.root.add(lbl);
    };
    mkDeckLabel('BET 1', -0.32); mkDeckLabel('BET 3', -0.02);
    // Reels — three animated CanvasTextures on 3D planes
    const startPos = [0, 3, 8];
    for (let i = 0; i < 3; i++) {
      const canvas = makeCanvas(192, 384, () => {}); const ctx = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = MAX_ANISO;
      const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.82), mat);
      plane.position.set(-0.36 + i * 0.36, 1.64, 0.409); this.root.add(plane);
      const reel = { canvas, ctx, tex, mat, pos: startPos[i], centerIdx: startPos[i] % 12, tween: null };
      drawSlotReel(reel); this.reels.push(reel);
    }
    // payline
    const payline = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.022), new THREE.MeshBasicMaterial({ color: 0xff5b3a, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    payline.position.set(0, 1.64, 0.438); this.root.add(payline);
    this.payline = payline;
    // Side lever
    this.REST_Z = -0.15; this.PULL_Z = -1.08;
    this.leverPivot = new THREE.Group(); this.leverPivot.position.set(0.72, 1.27, 0.14); this.root.add(this.leverPivot);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 0.66, 14), MAT.brass); arm.position.y = 0.33; this.leverPivot.add(arm);
    this.knobMat = new THREE.MeshStandardMaterial({ color: 0xc8202e, roughness: 0.25, metalness: 0.28, emissive: 0x4a080d, emissiveIntensity: 0.55 });
    this.knob = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 14), this.knobMat); this.knob.position.y = 0.69; this.leverPivot.add(this.knob);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12), MAT.gold); collar.position.y = 0.0; this.leverPivot.add(collar);
    this.leverPivot.rotation.z = this.REST_Z;
    // Win flash overlay
    this.flashMat = new THREE.MeshBasicMaterial({ color: 0xffe6a6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.12), this.flashMat); flash.position.set(0, 1.65, 0.465); this.root.add(flash);
    // Raycast hit zones (invisible)
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
    const addHit = (w, h, d, px, py, pz, action) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat); m.position.set(px, py, pz);
      m.userData.slot = this; m.userData.slotAction = action; this.root.add(m); this.clickTargets.push(m); return m;
    };
    addHit(0.34, 1.08, 0.4, 0.9, 1.64, 0.14, 'lever');
    addHit(1.16, 0.9, 0.14, 0, 1.64, 0.5, 'lever');
    // Stool & seat (pulled back far enough to frame the whole cabinet and marquee)
    this.root.add(spawnProp('bar_stool', { x: 0, y: 0, z: 1.95, rotY: 0.3, scale: 0.94 }));
    const marker = seatMarkerWorld(this.root, 0, 2.28);
    this.seat = {
      id: this.id, type: 'slots', label: this.label, short: this.name, marker,
      camPos: new THREE.Vector3(x, 1.52, z - 2.35), lookAt: new THREE.Vector3(x, 1.66, z - 0.41), fov: 56, table: this, resetView: true
    };
    SEATS.push(this.seat);
  }
  sit() {
    this.active = true; this.pendingLeave = false; this.phase = 'idle';
    ensureHouseMarker(1, 'House marker added for the slots');
    this.baseGlow = 1.15; this.knobMat.emissiveIntensity = 1.15; this.knob.scale.setScalar(1.08);
    this.updatePanel();
  }
  cleanup() {
    this.active = false; this.pendingLeave = false; this.phase = 'idle';
    this.baseGlow = 0.55; this.hoverAction = null; this.knobMat.emissiveIntensity = 0.55; this.knob.scale.setScalar(1); this.leverPivot.scale.setScalar(1);
  }
  requestLeave() { if (this.phase === 'spinning') { this.pendingLeave = true; return false; } this.pendingLeave = false; return true; }
  setHover(action) {
    if (this.hoverAction === action) return;
    this.hoverAction = action;
    this.knobMat.emissiveIntensity = action === 'lever' ? 1.9 : (this.active ? 1.15 : 0.55);
    this.leverPivot.scale.setScalar(action === 'lever' ? 1.07 : 1);
  }
  setBet(n) {
    if (this.phase === 'spinning') return;
    if (this.bet === n) return;
    this.bet = n; audio.chip(); this.updatePanel();
  }
  animateLever() {
    if (this.leverTween) this.leverTween.kill();
    this.leverPivot.rotation.z = this.REST_Z;
    this.leverTween = gsap.timeline()
      .to(this.leverPivot.rotation, { z: this.PULL_Z, duration: 0.17, ease: 'power2.in' })
      .to(this.leverPivot.rotation, { z: this.REST_Z, duration: 0.85, ease: 'elastic.out(1, 0.42)' });
  }
  flash() {
    if (this.flashTween) this.flashTween.kill();
    this.flashMat.opacity = 0;
    this.flashTween = gsap.timeline()
      .to(this.flashMat, { opacity: 0.95, duration: 0.08 })
      .to(this.flashMat, { opacity: 0, duration: 0.55, ease: 'power2.out' });
    if (this.paylineTween) this.paylineTween.kill();
    this.payline.material.opacity = 0.82;
    this.paylineTween = gsap.timeline().to(this.payline.material, { opacity: 1, duration: 0.1, yoyo: true, repeat: 3 }).to(this.payline.material, { opacity: 0.82, duration: 0.15 });
  }
  screenWorldPos() { this.root.updateMatrixWorld(true); return new THREE.Vector3(0, 1.75, 0.62).applyMatrix4(this.root.matrixWorld); }
  pullLever() {
    if (this.phase === 'spinning' || this.pendingLeave) return;
    const bet = this.bet;
    if (state.balance + 0.001 < bet) {
      showToast(bet === 3 && state.balance >= 1 ? 'Not enough for 3 credits — switch to Bet 1' : 'Not enough balance for a spin');
      return;
    }
    const rid = ++this.roundId;
    this.phase = 'spinning'; this.result = null; changeBalance(-bet);
    audio.lever(); this.animateLever(); this.updatePanel(); updateActionBarStates();
    const targets = [randInt(12), randInt(12), randInt(12)];
    for (const t of [0.14, 0.3, 0.47, 0.64, 0.82, 1.0, 1.18]) gsap.delayedCall(t, () => audio.ratchet());
    const jobs = this.reels.map((reel, i) => new Promise((resolve) => {
      if (reel.tween) reel.tween.kill();
      const start = reel.pos; let end = targets[i]; while (end < start + 34 + i * 8) end += 12;
      const st = { p: start };
      reel.tween = gsap.to(st, { p: end, duration: 0.95 + i * 0.24, ease: 'power3.out',
        onUpdate: () => { reel.pos = st.p; drawSlotReel(reel); },
        onComplete: () => {
          reel.pos = end; reel.centerIdx = targets[i]; reel.tween = null; drawSlotReel(reel); audio.tick();
          gsap.fromTo(this.leverPivot.scale, { x: 1, y: 1, z: 1 }, { x: 1.012, y: 0.985, z: 1.012, duration: 0.1, yoyo: true, repeat: 1 });
          resolve();
        } });
    }));
    Promise.all(jobs).then(() => { if (this.roundId !== rid) return; this.finishSpin(rid, targets, bet); });
  }
  finishSpin(rid, targets, bet) {
    const syms = targets.map((i) => SLOT_STRIP[i]);
    const win = syms[0] === syms[1] && syms[1] === syms[2];
    const mult = win ? SLOT_PAYTABLE[syms[0]] : 0, payout = round2(bet * mult), net = round2(payout - bet);
    if (payout > 0) changeBalance(payout);
    this.result = { syms, mult, payout, net, label: syms.map((s) => SLOT_LABEL[s]).join(' · ') };
    this.phase = 'idle';
    if (payout > 0) {
      const big = mult >= 25;
      audio.jingle(); this.flash();
      particles.burst(this.screenWorldPos(), { count: big ? 130 : 62, colors: [0xffd36e, 0xfff0c0, 0xff7a4a, 0xffffff], speed: big ? 4.0 : 3.0, up: big ? 3.4 : 2.5, life: big ? 1.45 : 1.12 });
      cameraShake(big ? 0.075 : 0.04, big ? 0.55 : 0.35);
      if (big) { els.screenFx.classList.remove('flash'); void els.screenFx.offsetWidth; els.screenFx.classList.add('flash'); }
    } else audio.lose();
    if (state.balance < 1) ensureHouseMarker(1, 'House marker added — the reels keep turning');
    this.updatePanel(); updateActionBarStates();
    if (this.pendingLeave) { this.pendingLeave = false; completePendingStand(); }
  }
  panelHtml() {
    const spinning = this.phase === 'spinning';
    const bet = this.bet;
    let status = spinning ? `<b>Reels spinning…</b>` : `Credits: <b>${fmtMoney(state.balance)}</b> · 1 credit = $1`;
    let resultCls = '', resultTxt = 'Pull the lever to spin the reels. Match three symbols across the centre payline.';
    if (spinning) { resultCls = ''; resultTxt = 'Good luck…'; }
    else if (this.result) {
      if (this.result.net > 0) { resultCls = 'win'; resultTxt = (this.result.mult >= 60 ? 'JACKPOT! ' : 'WIN! ') + this.result.label + ' — ' + this.result.mult + '× bet · +' + fmtMoney(this.result.net); }
      else { resultCls = 'lose'; resultTxt = 'No win · ' + this.result.label + ' — try again.'; }
    }
    return `<div class="tp-head">
        <div class="tp-title">${this.name} <small>SLOT MACHINE ${this.index + 1} · 3 REELS · 1 PAYLINE</small></div>
        <div class="tp-status">${status}</div>
      </div>
      <div class="slot-layout">
        <div class="tp-row">
          <span class="tp-label">BET</span>
          <button type="button" class="tp-btn ${bet === 1 ? 'active' : ''}" data-slot-bet="1" ${spinning ? 'disabled' : ''}>1 credit · $1</button>
          <button type="button" class="tp-btn ${bet === 3 ? 'active' : ''}" data-slot-bet="3" ${spinning ? 'disabled' : ''}>3 credits · $3</button>
          <button type="button" class="tp-btn primary" data-slot-pull ${spinning ? 'disabled' : ''}>Pull lever</button>
        </div>
        <div class="slot-paytable">
          <span>7·7·7 <b>300×</b></span><span>Diamond <b>150×</b></span><span>BAR <b>60×</b></span><span>Bell <b>25×</b></span><span>Cherry <b>10×</b></span><span>Lemon <b>5×</b></span>
        </div>
      </div>
      <div class="slot-result ${resultCls}">${resultTxt}</div>
      <div class="slot-hint">Click the red lever on the cabinet (or the glowing reels) to spin. Reels stop left to right.</div>`;
  }
  updatePanel() {
    if (state.seated !== this.seat) return;
    els.tablePanel.innerHTML = this.panelHtml();
    updateActionBarStates();
  }
}


export { SEATS, BlackjackTable, RouletteTable, PokerTable, SlotMachine, freshDeck, cardCell, buildChair, buildRoundStool, evaluate5, evaluateBest, handValue };
