import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, matrixAt, clamp } from './core.js';

export const npcs = [];
/* ============================================================
   PEOPLE — articulated humanoids rendered with shared InstancedMeshes
   (12 wandering patrons, 3 dealers, 3 poker rivals = 18 actors, 22 draw calls)
   ============================================================ */
function mergeGeoParts(parts) {
  const geos = parts.map(([geo, matrix]) => { const g = geo.clone(); if (matrix) g.applyMatrix4(matrix); return g; });
  const hasIdx = geos.some((g) => !!g.index), hasNon = geos.some((g) => !g.index);
  const use = (hasIdx && hasNon) ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos;
  return use.length === 1 ? use[0] : mergeGeometries(use, false);
}
function shadeColor(hex, f) { const c = new THREE.Color(hex); c.multiplyScalar(f); return c.getHex(); }

const HUMAN_GEO = (() => {
  const G = {};
  // Tailored jacket torso with shoulder caps and raised lapel ridges
  const suit = [];
  suit.push([new THREE.CylinderGeometry(0.245, 0.19, 0.58, 22, 1, false), matrixAt(0, 0.28, 0, 0, 0, 0, 1, 1, 0.68)]);
  for (const sx of [-1, 1]) {
    suit.push([new THREE.SphereGeometry(0.086, 14, 10), matrixAt(sx * 0.232, 0.5, 0, 0, 0, 0, 1, 0.86, 0.92)]);
    suit.push([new THREE.BoxGeometry(0.032, 0.285, 0.024), matrixAt(sx * 0.063, 0.405, 0.162, 0, 0, -sx * 0.33)]);
    suit.push([new THREE.BoxGeometry(0.034, 0.11, 0.026), matrixAt(sx * 0.122, 0.532, 0.137, 0.08, 0, -sx * 0.58)]);
  }
  G.torso = mergeGeoParts(suit);
  // Shirt V panel + collar band
  const shirtShape = new THREE.Shape();
  shirtShape.moveTo(-0.072, 0.565); shirtShape.lineTo(0.072, 0.565); shirtShape.lineTo(0.012, 0.315); shirtShape.lineTo(0, 0.27); shirtShape.lineTo(-0.012, 0.315); shirtShape.closePath();
  G.shirt = mergeGeoParts([
    [new THREE.ShapeGeometry(shirtShape), matrixAt(0, 0, 0.171)],
    [new THREE.CylinderGeometry(0.073, 0.088, 0.095, 16, 1, true), matrixAt(0, 0.56, 0.004, 0, 0, 0, 1, 1, 0.86)]
  ]);
  const tieShape = new THREE.Shape();
  tieShape.moveTo(-0.02, 0.535); tieShape.lineTo(0.02, 0.535); tieShape.lineTo(0.034, 0.34); tieShape.lineTo(0, 0.27); tieShape.lineTo(-0.034, 0.34); tieShape.closePath();
  G.tie = mergeGeoParts([
    [new THREE.ShapeGeometry(tieShape), matrixAt(0, 0, 0.18)],
    [new THREE.BoxGeometry(0.048, 0.04, 0.024), matrixAt(0, 0.548, 0.176)]
  ]);
  G.bow = mergeGeoParts([
    [new THREE.BoxGeometry(0.092, 0.052, 0.036), matrixAt(-0.048, 0.54, 0.177, 0, 0, 0.24)],
    [new THREE.BoxGeometry(0.092, 0.052, 0.036), matrixAt(0.048, 0.54, 0.177, 0, 0, -0.24)],
    [new THREE.SphereGeometry(0.023, 10, 8), matrixAt(0, 0.54, 0.19, 0, 0, 0, 1, 1.05, 0.9)]
  ]);
  G.pelvis = mergeGeoParts([[new THREE.CylinderGeometry(0.19, 0.185, 0.2, 18), matrixAt(0, 0.92, 0, 0, 0, 0, 1, 1, 0.7)]]);
  // Head: skull, jaw, neck, nose, ears
  G.head = mergeGeoParts([
    [new THREE.SphereGeometry(0.115, 22, 16), matrixAt(0, 0.146, 0, 0, 0, 0, 0.88, 1.13, 0.97)],
    [new THREE.SphereGeometry(0.1, 18, 14), matrixAt(0, 0.078, 0.014, 0, 0, 0, 0.8, 0.84, 0.92)],
    [new THREE.CylinderGeometry(0.056, 0.064, 0.15, 12), matrixAt(0, 0, -0.004)],
    [new THREE.ConeGeometry(0.021, 0.06, 8), matrixAt(0, 0.137, 0.108, Math.PI / 2, 0, 0)],
    [new THREE.SphereGeometry(0.028, 8, 6), matrixAt(-0.101, 0.15, 0, 0, 0, 0, 0.42, 1, 0.78)],
    [new THREE.SphereGeometry(0.028, 8, 6), matrixAt(0.101, 0.15, 0, 0, 0, 0, 0.42, 1, 0.78)]
  ]);
  const feats = []; const whites = [];
  for (const sx of [-1, 1]) {
    // dark pupil/iris sitting just in front of the white of each eye
    feats.push([new THREE.SphereGeometry(0.013, 10, 8), matrixAt(sx * 0.038, 0.162, 0.108, 0, 0, 0, 0.76, 0.8, 0.36)]);
    feats.push([new THREE.BoxGeometry(0.034, 0.0065, 0.012), matrixAt(sx * 0.039, 0.19, 0.103, 0, 0, -sx * 0.08)]);
    whites.push([new THREE.SphereGeometry(0.016, 12, 8), matrixAt(sx * 0.038, 0.162, 0.098, 0, 0, 0, 1.32, 1.0, 0.5)]);
  }
  feats.push([new THREE.BoxGeometry(0.038, 0.006, 0.012), matrixAt(0, 0.086, 0.099)]);
  G.features = mergeGeoParts(feats);
  G.eyeWhites = mergeGeoParts(whites);
  // Short hair cap + back volume
  G.hair = mergeGeoParts([
    [new THREE.SphereGeometry(0.124, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), matrixAt(0, 0.155, -0.01, -0.34, 0, 0, 0.93, 1.03, 1.0)],
    [new THREE.SphereGeometry(0.105, 16, 12), matrixAt(0, 0.112, -0.048, 0, 0, 0, 0.92, 0.92, 0.75)]
  ]);
  G.hairLong = mergeGeoParts([
    [new THREE.SphereGeometry(0.11, 16, 12), matrixAt(0, 0.04, -0.075, 0, 0, 0, 0.98, 1.55, 0.55)],
    [new THREE.CapsuleGeometry(0.034, 0.25, 4, 8), matrixAt(-0.088, -0.02, -0.02, 0, 0, 0.08, 1, 1, 0.85)],
    [new THREE.CapsuleGeometry(0.034, 0.25, 4, 8), matrixAt(0.088, -0.02, -0.02, 0, 0, -0.08, 1, 1, 0.85)]
  ]);
  G.hat = mergeGeoParts([
    [new THREE.CylinderGeometry(0.185, 0.198, 0.018, 24), matrixAt(0, 0.258, 0)],
    [new THREE.CylinderGeometry(0.098, 0.118, 0.13, 18), matrixAt(0, 0.326, 0)],
    [new THREE.CylinderGeometry(0.12, 0.12, 0.03, 18), matrixAt(0, 0.274, 0)]
  ]);
  // Limbs
  G.upperArm = mergeGeoParts([
    [new THREE.CylinderGeometry(0.064, 0.055, 0.3, 14), matrixAt(0, -0.15, 0)],
    [new THREE.SphereGeometry(0.066, 12, 9), matrixAt(0, -0.012, 0, 0, 0, 0, 1, 0.95, 1)]
  ]);
  G.lowerArm = mergeGeoParts([[new THREE.CylinderGeometry(0.054, 0.044, 0.27, 14), matrixAt(0, -0.135, 0)]]);
  G.hand = mergeGeoParts([
    [new THREE.SphereGeometry(0.05, 12, 10), matrixAt(0, -0.295, 0.005, 0, 0, 0, 0.72, 1.18, 0.64)],
    [new THREE.CapsuleGeometry(0.017, 0.045, 3, 6), matrixAt(-0.038, -0.285, 0.014, 0, 0, 0.58)]
  ]);
  G.thigh = mergeGeoParts([
    [new THREE.CylinderGeometry(0.086, 0.074, 0.43, 16), matrixAt(0, -0.215, 0)],
    [new THREE.SphereGeometry(0.085, 12, 8), matrixAt(0, -0.012, 0, 0, 0, 0, 1, 0.7, 0.92)]
  ]);
  G.calf = mergeGeoParts([[new THREE.CylinderGeometry(0.072, 0.056, 0.39, 14), matrixAt(0, -0.195, 0)]]);
  G.shoe = mergeGeoParts([
    [new THREE.BoxGeometry(0.1, 0.078, 0.22), matrixAt(0, -0.415, 0.055)],
    [new THREE.SphereGeometry(0.052, 12, 8), matrixAt(0, -0.412, 0.155, 0, 0, 0, 0.98, 0.74, 1.35)]
  ]);
  return G;
})();

const NPC_SPECS = [
  { cx: 0.0, cz: 0.0, rx: 7.0, rz: 6.8, speed: 0.20, angle: 0.25 },      // rotunda promenade ring (counter-clockwise)
  { cx: 0.0, cz: 0.0, rx: 7.0, rz: 6.8, speed: 0.17, angle: 3.35 },     // rotunda promenade ring (clockwise)
  { cx: -21.0, cz: 0.0, rx: 3.0, rz: 5.6, speed: 0.19, angle: 0.7 },    // entrance / cashier promenade
  { cx: -21.0, cz: 0.0, rx: 3.0, rz: 5.6, speed: 0.16, angle: 3.9 },    // entrance / cashier promenade
  { cx: -12.0, cz: -8.2, rx: 3.9, rz: 3.5, speed: 0.21, angle: 0.6 },   // blackjack pit north loop
  { cx: -12.0, cz: 8.2, rx: 3.9, rz: 3.5, speed: 0.19, angle: 3.2 },    // blackjack pit south loop
  { cx: 7.4, cz: -16.75, rx: 3.2, rz: 1.3, speed: 0.22, angle: 0.2 },  // north gallery behind the poker screen
  { cx: 15.4, cz: 14.0, rx: 4.9, rz: 1.35, speed: 0.23, angle: 4.0 },   // slots promenade
  { cx: 15.4, cz: 14.0, rx: 4.9, rz: 1.35, speed: 0.18, angle: 1.2 },   // slots promenade (other way)
  { cx: 23.0, cz: 0.0, rx: 0.5, rz: 8.6, speed: 0.15, angle: 0.0 },     // bar lounge aisle
  { cx: 23.0, cz: 0.0, rx: 0.5, rz: 8.6, speed: 0.14, angle: Math.PI }, // bar lounge aisle (other way)
  { cx: 16.5, cz: 5.0, rx: 2.8, rz: 4.6, speed: 0.18, angle: 2.0 }      // mid-floor loop between rotunda, lounge and slots
];
// Muted, real-world eveningwear palette (suits, shirts, ties, hair, skin).
const NPC_LOOKS = [
  { suit: 0x22252f, shirt: 0xece7dc, tie: 0x7a1f2b, tieMode: 'tie', skin: 0xe0b48c, hair: 0x1d1512, scale: 1.01 },
  { suit: 0x4b2230, shirt: 0xefe9df, tie: 0, tieMode: 'none', skin: 0xf0c9a4, hair: 0x4a2a18, hairLong: true, scale: 0.955 },
  { suit: 0x1d2c2a, shirt: 0xdde4ec, tie: 0x9c7a3c, tieMode: 'tie', skin: 0xb77a52, hair: 0x181210, hat: 0x1b1714, scale: 1.03 },
  { suit: 0x2f2c29, shirt: 0xe8e1d4, tie: 0x2b4766, tieMode: 'tie', skin: 0x8f5c3d, hair: 0x15100e, scale: 1.0 },
  { suit: 0x33253f, shirt: 0xe9e3d9, tie: 0, tieMode: 'none', skin: 0xd8a27b, hair: 0x6a4128, hairLong: true, hat: null, scale: 0.945 },
  { suit: 0x3e2b1e, shirt: 0xe6dfd2, tie: 0x3e6b4b, tieMode: 'tie', skin: 0xf2d0b1, hair: 0xb7a184, scale: 1.02 },
  { suit: 0x1c2d3d, shirt: 0xdfe6ee, tie: 0x8a5c26, tieMode: 'tie', skin: 0x9c6b48, hair: 0x1c1310, hat: 0x2a2028, scale: 1.0 },
  { suit: 0x452733, shirt: 0xf0eae0, tie: 0, tieMode: 'none', skin: 0xe8b994, hair: 0x8f3f22, hairLong: true, scale: 0.97 },
  { suit: 0x262b33, shirt: 0xe4e8ec, tie: 0x1f3e63, tieMode: 'bow', skin: 0xc98f66, hair: 0x2c1c15, scale: 1.04 },
  { suit: 0x3b332a, shirt: 0xe9dfd0, tie: 0x6b2d2d, tieMode: 'tie', skin: 0x7d5138, hair: 0x0f0c0b, scale: 1.01 },
  { suit: 0x2a3840, shirt: 0xeadfd6, tie: 0, tieMode: 'none', skin: 0xf3d3b8, hair: 0xb86a3a, hairLong: true, scale: 0.95 },
  { suit: 0x1f242c, shirt: 0xe3e5e8, tie: 0x94562d, tieMode: 'tie', skin: 0xd2a07d, hair: 0x3a2a1e, scale: 1.025 }
];

class PeopleSystem {
  constructor(sceneObj, max = 24) {
    this.scene = sceneObj; this.max = max; this.actors = []; this.walkers = [];
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const M = (rough, metal = 0.02, env = 0.5) => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: metal, envMapIntensity: env });
    this.mats = { cloth: M(0.76, 0.03, 0.42), trouser: M(0.82, 0.02, 0.38), skin: M(0.64, 0.0, 0.46), hair: M(0.82, 0.0, 0.32), shoe: M(0.32, 0.12, 0.85), shirt: M(0.66, 0.0, 0.5), tie: M(0.42, 0.08, 0.72), dark: M(0.55, 0.0, 0.4), white: M(0.45, 0.0, 0.4), hat: M(0.86, 0.0, 0.3) };
    const defs = [
      ['torso', HUMAN_GEO.torso, this.mats.cloth], ['shirt', HUMAN_GEO.shirt, this.mats.shirt], ['tie', HUMAN_GEO.tie, this.mats.tie], ['bow', HUMAN_GEO.bow, this.mats.tie], ['pelvis', HUMAN_GEO.pelvis, this.mats.trouser],
      ['head', HUMAN_GEO.head, this.mats.skin], ['features', HUMAN_GEO.features, this.mats.dark], ['eyeWhites', HUMAN_GEO.eyeWhites, this.mats.white], ['hair', HUMAN_GEO.hair, this.mats.hair], ['hairLong', HUMAN_GEO.hairLong, this.mats.hair], ['hat', HUMAN_GEO.hat, this.mats.hat],
      ['upperArmL', HUMAN_GEO.upperArm, this.mats.cloth], ['upperArmR', HUMAN_GEO.upperArm, this.mats.cloth],
      ['lowerArmL', HUMAN_GEO.lowerArm, this.mats.cloth], ['lowerArmR', HUMAN_GEO.lowerArm, this.mats.cloth],
      ['handL', HUMAN_GEO.hand, this.mats.skin], ['handR', HUMAN_GEO.hand, this.mats.skin],
      ['thighL', HUMAN_GEO.thigh, this.mats.trouser], ['thighR', HUMAN_GEO.thigh, this.mats.trouser],
      ['calfL', HUMAN_GEO.calf, this.mats.trouser], ['calfR', HUMAN_GEO.calf, this.mats.trouser],
      ['shoeL', HUMAN_GEO.shoe, this.mats.shoe], ['shoeR', HUMAN_GEO.shoe, this.mats.shoe]
    ];
    this.parts = new Map();
    const white = new THREE.Color(0xffffff);
    for (const [name, geo, mat] of defs) {
      const mesh = new THREE.InstancedMesh(geo, mat, max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'people_' + name;
      for (let i = 0; i < max; i++) { mesh.setMatrixAt(i, this.zero); mesh.setColorAt(i, white); }
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
      sceneObj.add(mesh); this.parts.set(name, mesh);
    }
    this.partBone = {
      torso: 'torso', shirt: 'torso', tie: 'torso', bow: 'torso', pelvis: 'visual', head: 'head', features: 'head', eyeWhites: 'head', hair: 'head', hairLong: 'head', hat: 'head',
      upperArmL: 'armL', upperArmR: 'armR', lowerArmL: 'elbowL', lowerArmR: 'elbowR', handL: 'elbowL', handR: 'elbowR',
      thighL: 'legL', thighR: 'legR', calfL: 'kneeL', calfR: 'kneeR', shoeL: 'kneeL', shoeR: 'kneeR'
    };
  }
  _buildRig(actor, parent, x, y, z, rotY, scale) {
    const root = new THREE.Object3D(); root.position.set(x, y, z); root.rotation.y = rotY; root.scale.setScalar(scale);
    if (parent) parent.add(root); else this.scene.add(root);
    const visual = new THREE.Object3D(); root.add(visual);
    const torso = new THREE.Object3D(); torso.position.set(0, 0.96, 0); visual.add(torso);
    const head = new THREE.Object3D(); head.position.set(0, 0.60, 0); torso.add(head);
    const mkArm = (sx) => { const arm = new THREE.Object3D(); arm.position.set(sx * 0.255, 0.47, 0); torso.add(arm); const elbow = new THREE.Object3D(); elbow.position.set(0, -0.30, 0); arm.add(elbow); return { arm, elbow }; };
    const mkLeg = (sx) => { const leg = new THREE.Object3D(); leg.position.set(sx * 0.10, 0.90, 0); visual.add(leg); const knee = new THREE.Object3D(); knee.position.set(0, -0.43, 0); leg.add(knee); return { leg, knee }; };
    const aL = mkArm(-1), aR = mkArm(1), lL = mkLeg(-1), lR = mkLeg(1);
    actor.root = root;
    actor.bones = { visual, torso, head, armL: aL.arm, armR: aR.arm, elbowL: aL.elbow, elbowR: aR.elbow, legL: lL.leg, legR: lR.leg, kneeL: lL.knee, kneeR: lR.knee };
  }
  _applyStaticPose(actor, pose) {
    const b = actor.bones;
    b.armL.rotation.set(0, 0, -0.06); b.armR.rotation.set(0, 0, 0.06); b.elbowL.rotation.set(-0.08, 0, 0); b.elbowR.rotation.set(-0.08, 0, 0);
    b.legL.rotation.set(0, 0, 0); b.legR.rotation.set(0, 0, 0); b.kneeL.rotation.set(0, 0, 0); b.kneeR.rotation.set(0, 0, 0);
    b.visual.position.y = 0;
    if (pose === 'dealer') {
      b.torso.rotation.x = 0.085;
      b.armL.rotation.set(-0.52, 0, 0.14); b.armR.rotation.set(-0.52, 0, -0.14);
      b.elbowL.rotation.set(-0.72, 0, 0); b.elbowR.rotation.set(-0.72, 0, 0);
      b.head.rotation.x = -0.09;
    } else if (pose === 'seated') {
      // Sit on the chair/stool at the given seat height with thighs forward and shins down.
      const seatH = actor.spec.seatH ?? 0.60;
      b.visual.position.y = seatH + 0.06 - 0.90;
      b.legL.rotation.set(-1.45, 0, 0); b.legR.rotation.set(-1.45, 0, 0);
      b.kneeL.rotation.set(1.45, 0, 0); b.kneeR.rotation.set(1.45, 0, 0);
      b.torso.rotation.x = actor.spec.lean ?? 0.08;
      b.armL.rotation.set(actor.spec.armRest ? -0.8 : -0.5, 0, 0.14); b.armR.rotation.set(actor.spec.armRest ? -0.8 : -0.5, 0, -0.14);
      b.elbowL.rotation.set(-0.72, 0, 0); b.elbowR.rotation.set(-0.72, 0, 0);
      b.head.rotation.x = -0.04;
    }
    actor.root.updateWorldMatrix(true, true);
  }
  addActor(spec) {
    const idx = this.actors.length; if (idx >= this.max) return null;
    const actor = { index: idx, spec, isStatic: spec.static !== false, root: null, bones: null };
    this._buildRig(actor, spec.parent || this.scene, spec.x || 0, spec.y || 0, spec.z || 0, spec.rotY || 0, spec.scale || 1);
    const suit = spec.suit ?? 0x22252f;
    const trousers = spec.trousers ?? shadeColor(suit, 0.72);
    const shirt = spec.shirt ?? 0xece7dc, tie = spec.tie ?? 0x7a1f2b;
    const skin = spec.skin ?? 0xdba57a, hair = spec.hair ?? 0x221711, shoes = spec.shoes ?? 0x0e0c0e, hat = spec.hat ?? null;
    const mode = spec.tieMode || 'tie';
    const hide = { tie: mode !== 'tie', bow: mode !== 'bow', hairLong: !spec.hairLong, hat: hat === null };
    actor.hide = hide;
    const colors = {
      torso: suit, upperArmL: suit, upperArmR: suit, lowerArmL: suit, lowerArmR: suit,
      pelvis: trousers, thighL: trousers, thighR: trousers, calfL: trousers, calfR: trousers,
      shirt, tie, bow: tie, head: skin, handL: skin, handR: skin, features: 0x1f1614, eyeWhites: 0xece5d8,
      hair, hairLong: hair, hat: hat ?? 0x1c1815, shoeL: shoes, shoeR: shoes
    };
    for (const [name, mesh] of this.parts) {
      mesh.setColorAt(idx, new THREE.Color(colors[name] ?? 0x808080));
    }
    for (const mesh of this.parts.values()) mesh.instanceColor.needsUpdate = true;
    if (actor.isStatic) this._applyStaticPose(actor, spec.pose || 'stand');
    this.actors.push(actor);
    return actor;
  }
  addDealer(parent, x, z, rotY, spec = {}) {
    return this.addActor({
      static: true, parent, x, y: 0, z, rotY, pose: 'dealer', scale: spec.scale ?? 1.01,
      suit: spec.suit ?? 0x16151c, trousers: 0x101015, shirt: 0xf1ece3, tie: spec.tie ?? 0xa81e2a, tieMode: 'bow',
      skin: spec.skin ?? 0xdba57a, hair: spec.hair ?? 0x1b1310, hairLong: false, hat: null, shoes: 0x0b0a0d
    });
  }
  addSeated(parent, x, z, rotY, spec) {
    return this.addActor({ static: true, parent, x, y: 0, z, rotY, pose: 'seated', ...spec });
  }
  addWalkers(specs) {
    specs.forEach((spec, i) => {
      const dir = (i % 3 === 2) ? -1 : 1;
      const look = NPC_LOOKS[i % NPC_LOOKS.length];
      const actor = this.addActor({
        static: false, x: spec.cx + Math.cos(spec.angle) * spec.rx, y: 0, z: spec.cz + Math.sin(spec.angle) * spec.rz, rotY: spec.angle,
        suit: look.suit, shirt: look.shirt, tie: look.tie, tieMode: look.tieMode, skin: look.skin, hair: look.hair, hairLong: !!look.hairLong, hat: look.hat ?? null, scale: look.scale
      });
      const npc = {
        i: npcs.length, actor, cx: spec.cx, cz: spec.cz, rx: spec.rx, rz: spec.rz, speed: spec.speed * dir, angle: spec.angle,
        phase: i * 1.73 + 0.4, rot: spec.angle, walkPhase: i * 2.13, x: 0, z: 0,
        aabb: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, npc: true }
      };
      actor.npc = npc; this.walkers.push(npc); npcs.push(npc);
    });
  }
  update(dt, t) {
    for (const w of this.walkers) {
      // Natural pacing: drift almost to a stop, then stroll on — a living crowd.
      const linger = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(t * 0.42 + w.phase * 1.85));
      w.angle += dt * w.speed * linger;
      const ca = Math.cos(w.angle), sa = Math.sin(w.angle);
      w.x = w.cx + ca * w.rx; w.z = w.cz + sa * w.rz;
      if (dt > 0) {
        const dir = Math.sign(w.speed); const tx = -sa * w.rx * dir, tz = ca * w.rz * dir;
        const targetRot = Math.atan2(tx, tz); let diff = targetRot - w.rot; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        w.rot += diff * Math.min(1, dt * 4.2);
      }
      const a = w.actor, b = a.bones;
      const pace = clamp(Math.abs(w.speed) * w.rx * 2.8, 0.45, 1.1);
      w.walkPhase += dt * (3.3 + 4.8 * linger) * pace;
      const amp = 0.28 + 0.72 * linger;
      const sw = Math.sin(w.walkPhase), idle = 1 - linger;
      b.legL.rotation.x = -sw * 0.5 * amp; b.legR.rotation.x = sw * 0.5 * amp;
      b.kneeL.rotation.x = Math.max(0, sw) * 0.66 * amp; b.kneeR.rotation.x = Math.max(0, -sw) * 0.66 * amp;
      b.armL.rotation.set(sw * 0.4 * amp, 0, -0.075); b.armR.rotation.set(-sw * 0.4 * amp, 0, 0.075);
      b.elbowL.rotation.set(-0.14 - Math.max(0, sw) * 0.3 * amp, 0, 0); b.elbowR.rotation.set(-0.14 - Math.max(0, -sw) * 0.3 * amp, 0, 0);
      b.torso.rotation.set(0.035 + Math.sin(t * 1.1 + w.phase) * 0.012 * idle, -sw * 0.055 * amp, sw * 0.018 * amp);
      b.head.rotation.set(Math.sin(t * 0.8 + w.phase * 1.4) * 0.035 - 0.025, Math.sin(t * 0.42 + w.phase * 2.1) * 0.3 + sw * 0.035 * amp, Math.sin(t * 0.65 + w.phase) * 0.035);
      b.visual.position.y = Math.abs(Math.sin(w.walkPhase)) * 0.017 * amp + idle * Math.sin(t * 2.1 + w.phase) * 0.007;
      a.root.position.set(w.x, 0, w.z); a.root.rotation.y = w.rot;
      a.root.updateMatrixWorld(true);
      w.aabb.minX = w.x - 0.26; w.aabb.maxX = w.x + 0.26; w.aabb.minZ = w.z - 0.26; w.aabb.maxZ = w.z + 0.26;
    }
    // Push every bone's world matrix into the shared instanced meshes.
    for (const a of this.actors) {
      for (const [name, mesh] of this.parts) {
        if (a.hide[name]) mesh.setMatrixAt(a.index, this.zero);
        else mesh.setMatrixAt(a.index, a.bones[this.partBone[name]].matrixWorld);
      }
    }
    for (const mesh of this.parts.values()) mesh.instanceMatrix.needsUpdate = true;
  }
}
const people = new PeopleSystem(scene, 32);


export { people, PeopleSystem, HUMAN_GEO, NPC_SPECS, NPC_LOOKS };
