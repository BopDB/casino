import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MAT, makeCanvas } from './core.js';

/* Blender-authored props loaded once and cloned across the floor. */
const MODEL_NAMES = ['chair', 'chandelier', 'column', 'bar_stool', 'stanchion'];

function marbleTexture(base, vein, light) {
  const c = makeCanvas(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, base); g.addColorStop(1, '#06110d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    let s = 1337;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = i % 3 === 0 ? light : vein; ctx.globalAlpha = 0.16 + rnd() * 0.28; ctx.lineWidth = 0.7 + rnd() * 2.2;
      ctx.beginPath(); let y = rnd() * h; ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) { y += (rnd() - 0.5) * 26; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const PM = {
  Leather: MAT.leather,
  LeatherDark: new THREE.MeshStandardMaterial({ color: 0x3f0b14, roughness: 0.5, metalness: 0.04, emissive: 0x120406, emissiveIntensity: 0.3, envMapIntensity: 0.6 }),
  Walnut: MAT.woodRail,
  Brass: MAT.brass,
  DarkBrass: new THREE.MeshStandardMaterial({ color: 0x4d3416, metalness: 0.86, roughness: 0.38, emissive: 0x1a1004, emissiveIntensity: 0.4, envMapIntensity: 1.1 }),
  Crystal: MAT.crystal,
  Bulb: MAT.bulb,
  Candle: MAT.ivory,
  Verde: new THREE.MeshStandardMaterial({ color: 0x9fc7b4, map: marbleTexture('#0b3a2c', '#1f6a4d', '#b7d8c4'), roughness: 0.2, metalness: 0.22, emissive: 0x04130e, emissiveIntensity: 0.45, envMapIntensity: 1.15 }),
  MarbleCream: new THREE.MeshStandardMaterial({ color: 0xd8c8a8, map: marbleTexture('#c8b48f', '#9b8562', '#f1e5cb'), roughness: 0.32, metalness: 0.05, emissive: 0x2a2214, emissiveIntensity: 0.35, envMapIntensity: 0.85 })
};

function applyOverrides(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false; o.receiveShadow = true;
    const arr = Array.isArray(o.material) ? o.material : [o.material];
    const mapped = arr.map((m) => (m && PM[m.name]) || m);
    o.material = Array.isArray(o.material) ? mapped : mapped[0];
  });
  return root;
}

const loader = new GLTFLoader();
async function loadModel(name) {
  const url = new URL(`../assets/models/${name}.glb`, import.meta.url).href;
  const gltf = await loader.loadAsync(url);
  const root = applyOverrides(gltf.scene);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  let tris = 0;
  root.traverse((o) => { if (o.isMesh && o.geometry) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  return { root, size: box.getSize(new THREE.Vector3()), tris, calls: (() => { let n = 0; root.traverse((o) => { if (o.isMesh) n++; }); return n; })() };
}

export const PROPS = {};
for (const name of MODEL_NAMES) {
  try {
    PROPS[name] = await loadModel(name);
  } catch (err) {
    console.error('Failed to load Blender prop', name, err);
    PROPS[name] = { root: new THREE.Group(), size: new THREE.Vector3(1, 1, 1), tris: 0, calls: 0 };
  }
}

export function spawnProp(name, { x = 0, y = 0, z = 0, rotY = 0, scale = 1, castShadow = false, receiveShadow = true } = {}) {
  const proto = PROPS[name] ? PROPS[name].root : new THREE.Group();
  const g = proto.clone(true);
  g.position.set(x, y, z); g.rotation.y = rotY; g.scale.setScalar(scale);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = castShadow; o.receiveShadow = receiveShadow; } });
  return g;
}
