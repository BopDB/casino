
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const gsap = window.gsap;
if (!gsap) throw new Error('GSAP failed to load from CDN.');


/* ============================================================
   DOM HELPERS + GLOBAL STATE
   ============================================================ */
const $ = (id) => document.getElementById(id);
const els = {
  hud: $('hud'), balance: $('balance'), profit: $('profit'), countValue: $('countValue'),
  hudLocation: $('hudLocation'), hudName: $('hudName'), soundBtn: $('soundBtn'),
  crosshair: $('crosshair'), nearPrompt: $('nearPrompt'), tablePanel: $('tablePanel'),
  actionBar: $('actionBar'), toast: $('toast'), pauseOverlay: $('pauseOverlay'),
  lobby: $('lobby'), playerName: $('playerName'), enterBtn: $('enterBtn'),
  leaderboardBtn: $('leaderboardBtn'), leaderboardPlaceholder: $('leaderboardPlaceholder'),
  screenFx: $('screenFx'), loadError: $('loadError'), canvas: $('game')
};
function showLoadError(message) {
  els.loadError.style.display = 'block';
  els.loadError.textContent = 'Casino could not finish loading: ' + message;
}
window.addEventListener('error', (e) => { if (e.message) showLoadError(e.message); });
window.addEventListener('unhandledrejection', (e) => { if (e.reason && e.reason.message) showLoadError(e.reason.message); });

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
function fmtMoney(value) {
  const n = round2(Math.abs(value));
  const cents = Math.abs(n - Math.round(n)) > 0.004;
  return (value < 0 ? '-' : '') + '$' + n.toLocaleString('en-US', {
    minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2
  });
}
function fmtProfit(value) {
  const n = round2(value);
  if (n > 0.004) return { text: '+' + fmtMoney(n), cls: 'pos' };
  if (n < -0.004) return { text: '-' + fmtMoney(-n), cls: 'neg' };
  return { text: '+$0', cls: 'zero' };
}
function mod(n, m) { return ((n % m) + m) % m; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function randInt(n) {
  if (n <= 0) return 0;
  if (window.crypto && window.crypto.getRandomValues) {
    const a = new Uint32Array(1);
    const limit = Math.floor(0xFFFFFFFF / n) * n;
    do { window.crypto.getRandomValues(a); } while (a[0] >= limit);
    return a[0] % n;
  }
  return Math.floor(Math.random() * n);
}
function pickWeighted(items, weights) {
  let total = 0; for (const w of weights) total += w;
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r < 0) return items[i]; }
  return items[items.length - 1];
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function safeGet(key, fallback = '') { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } }
function safeSet(key, value) { try { localStorage.setItem(key, value); } catch { /* storage disabled */ } }

const TABLE_Y = 0.96;
const EYE_HEIGHT = 1.7;
const CHIP_COLORS = { 1: 0xe8e2d4, 5: 0xb3262e, 25: 0x1f7a4d, 100: 0x25252c, 500: 0x7b3fa0 };
const state = {
  started: false, mode: 'lobby', transitioning: false, seated: null, nearSeat: null,
  balance: 1000, startBalance: 1000, houseMarkers: 0, playerName: 'Player',
  muted: false, keys: new Set(), time: 0, bobPhase: 0, bobBlend: 0, moving: false
};
const shake = { time: 0, duration: 0, mag: 0 };
let currentTable = null;
let playerColliders = [];


/* ============================================================
   AUDIO — 100% synthesized with Web Audio
   ============================================================ */
class CasinoAudio {
  constructor() {
    this.ctx = null; this.master = null; this.ambientGain = null; this.chatterGain = null; this.musicGain = null;
    this.noiseBuffer = null; this.brownBuffer = null; this.muted = false; this.ducked = false;
    this.chatterTimer = null; this.musicTimer = null; this.padTimer = null; this.chimeTimer = null;
    this.ambientBase = Math.pow(10, -24 / 20); // -24 dB room tone bed
    this.chordIdx = 0;
    this._padWarm = 0;
  }
  init() {
    if (this.ctx) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const master = ctx.createGain(); master.gain.value = this.muted ? 0 : 1;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 20; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    master.connect(comp); comp.connect(ctx.destination); this.master = master;

    const sr = ctx.sampleRate;
    const white = ctx.createBuffer(1, sr * 2, sr);
    const wd = white.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    this.noiseBuffer = white;
    const brown = ctx.createBuffer(1, sr * 5, sr);
    const bd = brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bd.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; bd[i] = last * 3.5; }
    this.brownBuffer = brown;

    // Room tone: bass rumble + broad airy "crowd wash" so the hall never feels dead.
    const amb = ctx.createGain(); amb.gain.value = this.ambientBase; amb.connect(master); this.ambientGain = amb;
    const rumble = ctx.createBufferSource(); rumble.buffer = brown; rumble.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 0.4;
    const rumG = ctx.createGain(); rumG.gain.value = 0.72;
    rumble.connect(lp); lp.connect(rumG); rumG.connect(amb); rumble.start();
    const air = ctx.createBufferSource(); air.buffer = white; air.loop = true;
    const airBp = ctx.createBiquadFilter(); airBp.type = 'bandpass'; airBp.frequency.value = 460; airBp.Q.value = 0.35;
    const airG = ctx.createGain(); airG.gain.value = 0.34;
    air.connect(airBp); airBp.connect(airG); airG.connect(amb); air.start();
    const hum = ctx.createOscillator(); hum.type = 'sine'; hum.frequency.value = 58;
    const humG = ctx.createGain(); humG.gain.value = 0.07; hum.connect(humG); humG.connect(amb); hum.start();

    // Chatter bus.
    const chatter = ctx.createGain(); chatter.gain.value = 1; chatter.connect(master); this.chatterGain = chatter;

    // Music bus with a soft lounge echo.
    const music = ctx.createGain(); music.gain.value = 0.85; music.connect(master); this.musicGain = music;
    const dly = ctx.createDelay(1.0); dly.delayTime.value = 0.36;
    const fb = ctx.createGain(); fb.gain.value = 0.24;
    const wet = ctx.createGain(); wet.gain.value = 0.2;
    music.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(wet); wet.connect(master);

    this.scheduleChatter();
    this.playPadChord();
    this.padTimer = setInterval(() => { if (this._ok()) this.playPadChord(); }, 9200);
    this.scheduleVibes();
    this.scheduleDistantChime();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.04);
    return this.muted;
  }
  setDucked(flag) {
    this.ducked = flag;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.ambientGain.gain.setTargetAtTime(this.ambientBase * (flag ? 0.44 : 1), t, 0.35);
    this.chatterGain.gain.setTargetAtTime(flag ? 0.24 : 1, t, 0.35);
    this.musicGain.gain.setTargetAtTime(flag ? 0.52 : 0.85, t, 0.35);
  }
  scheduleChatter() {
    const delay = 650 + Math.random() * 1500;
    this.chatterTimer = setTimeout(() => {
      if (this._ok()) this.chatterBurst();
      this.scheduleChatter();
    }, delay);
  }
  chatterBurst() {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const voices = 2 + randInt(3);
    for (let v = 0; v < voices; v++) {
      const start = now + Math.random() * 0.65;
      const dur = 0.32 + Math.random() * 0.85;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 230 + Math.random() * 720; bp.Q.value = 3.2 + Math.random() * 4.6;
      const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 900 + Math.random() * 1400; bp2.Q.value = 2.2;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2100 + Math.random() * 900;
      const g = ctx.createGain(); g.gain.value = 0;
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) pan.pan.value = Math.random() * 1.7 - 0.85;
      const level = 0.024 + Math.random() * 0.03;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(level, start + 0.045);
      g.gain.setValueAtTime(level * 0.85, start + Math.max(0.08, dur - 0.14));
      g.gain.linearRampToValueAtTime(0.0001, start + dur);
      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 3.6 + Math.random() * 5.2;
      const lfoGain = ctx.createGain(); lfoGain.gain.value = level * 0.62;
      lfo.connect(lfoGain); lfoGain.connect(g.gain);
      const bp2g = ctx.createGain(); bp2g.gain.value = 0.34;
      src.connect(bp); bp.connect(lp); src.connect(bp2); bp2.connect(bp2g); bp2g.connect(lp); lp.connect(g);
      if (pan) { g.connect(pan); pan.connect(this.chatterGain); } else g.connect(this.chatterGain);
      src.start(start); src.stop(start + dur + 0.06);
      lfo.start(start); lfo.stop(start + dur + 0.06);
    }
    // Occasional bright ripple of laughter from across the floor.
    if (Math.random() < 0.22) {
      const t0 = now + 0.1 + Math.random() * 0.3; const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) pan.pan.value = Math.random() * 1.4 - 0.7;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      if (pan) { lp.connect(pan); pan.connect(this.chatterGain); } else lp.connect(this.chatterGain);
      for (let k = 0; k < 5; k++) {
        const t = t0 + k * 0.085;
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(360 + k * 18 + Math.random() * 30, t); o.frequency.exponentialRampToValueAtTime(240 + k * 8, t + 0.08);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.018 - k * 0.002, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        o.connect(g); g.connect(lp); o.start(t); o.stop(t + 0.1);
      }
    }
  }
  /* ---- Lounge pad + vibraphone ambience ---- */
  playPadChord() {
    if (!this._ok()) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.05;
    const chords = [
      [146.83, 220.0, 277.18, 329.63, 369.99],   // Dmaj9
      [123.47, 185.0, 220.0, 293.66, 329.63],    // Bm9
      [98.0, 146.83, 196.0, 246.94, 293.66],     // Gmaj7
      [110.0, 164.81, 220.0, 277.18, 329.63]     // A6/9
    ];
    const notes = chords[this.chordIdx % chords.length];
    this.chordIdx++;
    const dur = 9.4;
    const bus = ctx.createGain(); bus.gain.value = 0.0; bus.connect(this.musicGain);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 740; lp.Q.value = 0.4; lp.connect(bus);
    bus.gain.setValueAtTime(0.0001, t);
    bus.gain.linearRampToValueAtTime(0.5, t + 2.6);
    bus.gain.setValueAtTime(0.5, t + dur - 3.4);
    bus.gain.linearRampToValueAtTime(0.0001, t + dur);
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator(); osc.type = i === 0 ? 'sine' : 'triangle'; osc.frequency.value = f;
      osc.detune.value = (i % 2 ? 1 : -1) * (4 + i * 1.5);
      const g = ctx.createGain(); g.gain.value = (i === 0 ? 0.055 : 0.026) / Math.sqrt(i + 1);
      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.09 + i * 0.037;
      const lg = ctx.createGain(); lg.gain.value = 0.28; lfo.connect(lg); lg.connect(g.gain);
      osc.connect(g); g.connect(lp);
      osc.start(t + i * 0.045); lfo.start(t); osc.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
    });
  }
  scheduleVibes() {
    const delay = 650 + Math.random() * 900;
    this.musicTimer = setTimeout(() => {
      if (this._ok() && Math.random() < 0.86) this.vibraphoneNote();
      this.scheduleVibes();
    }, delay);
  }
  vibraphoneNote() {
    if (!this._ok()) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.02;
    const scale = [587.33, 659.25, 739.99, 880.0, 987.77, 1108.73, 1174.66, 1318.51];
    const f = scale[randInt(scale.length)];
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = Math.random() * 1.2 - 0.6; pan.connect(this.musicGain); }
    const out = pan || this.musicGain;
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 3.01;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.032, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.linearRampToValueAtTime(0.008, t + 0.004); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o1.connect(g); g.connect(out); o2.connect(g2); g2.connect(out);
    o1.start(t); o2.start(t); o1.stop(t + 1.65); o2.stop(t + 0.55);
    if (Math.random() < 0.35) {
      const t2 = t + 0.28 + Math.random() * 0.25; const f2 = scale[randInt(scale.length)];
      const o3 = ctx.createOscillator(); o3.type = 'sine'; o3.frequency.value = f2;
      const g3 = ctx.createGain(); g3.gain.setValueAtTime(0.0001, t2); g3.gain.linearRampToValueAtTime(0.022, t2 + 0.008); g3.gain.exponentialRampToValueAtTime(0.0001, t2 + 1.2);
      o3.connect(g3); g3.connect(out); o3.start(t2); o3.stop(t2 + 1.3);
    }
  }
  scheduleDistantChime() {
    this.chimeTimer = setTimeout(() => {
      if (this._ok() && !this.ducked) {
        const ctx = this.ctx, t = ctx.currentTime;
        const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (pan) { pan.pan.value = Math.random() * 1.4 - 0.7; pan.connect(this.master); }
        for (let i = 0; i < 4; i++) {
          const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = [1046.5, 1318.5, 1568, 2093][i];
          const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + i * 0.12); g.gain.linearRampToValueAtTime(0.008, t + i * 0.12 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.7);
          o.connect(g); g.connect(pan || this.master); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.8);
        }
      }
      this.scheduleDistantChime();
    }, 14000 + Math.random() * 12000);
  }
  _ok() { return this.ctx && this.ctx.state === 'running'; }
  _noise({ duration = 0.15, type = 'bandpass', f0 = 1000, f1 = f0, q = 1, gain = 0.05, attack = 0.008, delay = 0 }) {
    if (!this._ok()) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer; src.loop = true;
    const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + duration); flt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + duration + 0.03);
  }
  _tone({ freq = 440, freqEnd = freq, type = 'sine', duration = 0.12, gain = 0.08, attack = 0.005, delay = 0 }) {
    if (!this._ok()) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq, t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + duration + 0.03);
  }
  card() { this._noise({ duration: 0.17, type: 'bandpass', f0: 1600, f1: 650, q: 0.9, gain: 0.06 }); }
  cardSoft() { this._noise({ duration: 0.13, type: 'bandpass', f0: 1100, f1: 550, q: 0.8, gain: 0.035, delay: 0.05 }); }
  chip() {
    this._tone({ freq: 3100, freqEnd: 1750, type: 'sine', duration: 0.045, gain: 0.055 });
    this._noise({ duration: 0.03, type: 'highpass', f0: 2600, f1: 2600, q: 0.7, gain: 0.035 });
    this._tone({ freq: 2700, freqEnd: 1700, type: 'sine', duration: 0.035, gain: 0.028, delay: 0.055 });
  }
  ratchet() {
    this._tone({ freq: 980, freqEnd: 430, type: 'triangle', duration: 0.028, gain: 0.025 });
    this._noise({ duration: 0.022, type: 'bandpass', f0: 2300, f1: 1500, q: 2.2, gain: 0.022 });
  }
  tick() {
    this._noise({ duration: 0.04, type: 'bandpass', f0: 1300, f1: 700, q: 1.6, gain: 0.04 });
    this._tone({ freq: 560, freqEnd: 250, type: 'sine', duration: 0.055, gain: 0.04 });
  }
  lever() {
    this._tone({ freq: 105, freqEnd: 42, type: 'sine', duration: 0.3, gain: 0.32, attack: 0.01 });
    this._noise({ duration: 0.16, type: 'lowpass', f0: 420, f1: 160, q: 0.8, gain: 0.12 });
    this._tone({ freq: 230, freqEnd: 120, type: 'square', duration: 0.05, gain: 0.02 });
  }
  jingle() {
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      this._tone({ freq: f, type: 'triangle', duration: 0.42, gain: 0.12, delay: i * 0.115, attack: 0.012 });
      this._tone({ freq: f * 2, type: 'sine', duration: 0.3, gain: 0.03, delay: i * 0.115, attack: 0.012 });
    });
  }
  lose() { this._tone({ freq: 220, freqEnd: 155, type: 'sine', duration: 0.32, gain: 0.05, attack: 0.02 }); }
}
const audio = new CasinoAudio();


/* ============================================================
   RENDERER, CAMERA, POINTER LOCK
   ============================================================ */
const renderer = new THREE.WebGLRenderer({ canvas: els.canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.68;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x120b10);
scene.fog = new THREE.Fog(0x160d12, 17, 60);
// Procedural PBR image-based lighting (no external assets): gives wood, brass, chips and skin real reflections.
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.035);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.38;
pmrem.dispose();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 130);
camera.rotation.order = 'YXZ';
const controls = new PointerLockControls(camera, els.canvas);
let intentionalUnlock = false;
const TEST_NO_LOCK = new URLSearchParams(location.search).has('nolock'); // automated checks only: never grabs the OS cursor

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
});


/* ============================================================
   PROCEDURAL TEXTURES
   ============================================================ */
function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); draw(ctx, w, h); return c;
}
function canvasTexture(w, h, draw, { repeat = true, srgb = true } = {}) {
  const c = makeCanvas(w, h, draw);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = MAX_ANISO;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
function seeded(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr); ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath();
}

const floorTex = canvasTexture(512, 512, (ctx, w, h) => {
  const rnd = seeded(7719);
  ctx.fillStyle = '#e2dcd2'; ctx.fillRect(0, 0, w, h);
  const pw = 64, ph = 128;
  for (let c = 0; c < w / pw; c++) {
    const off = (c % 2) * (ph / 2);
    for (let r = -1; r < h / ph + 1; r++) {
      const y = r * ph + off, shade = 196 + Math.floor(rnd() * 52);
      ctx.fillStyle = `rgb(${shade},${shade - 5},${shade - 12})`;
      ctx.fillRect(c * pw + 1, y + 1, pw - 2, ph - 2);
      for (let g = 0; g < 7; g++) {
        ctx.strokeStyle = `rgba(70,50,30,${0.04 + rnd() * 0.08})`; ctx.lineWidth = 1 + rnd() * 1.5;
        const gx = c * pw + 5 + rnd() * (pw - 10);
        ctx.beginPath(); ctx.moveTo(gx, y + 4); ctx.bezierCurveTo(gx + (rnd() - 0.5) * 9, y + ph * 0.35, gx + (rnd() - 0.5) * 9, y + ph * 0.7, gx + (rnd() - 0.5) * 5, y + ph - 4); ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(50,32,18,.55)'; ctx.fillRect(c * pw, 0, 2, h);
  }
  for (let r = 0; r < h; r += 8) { ctx.fillStyle = 'rgba(70,50,30,.05)'; ctx.fillRect(0, r, w, 1); }
});
floorTex.repeat.set(10, 8);

const woodTex = canvasTexture(512, 128, (ctx, w, h) => {
  const rnd = seeded(4211);
  ctx.fillStyle = '#e1d4c2'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    const y = rnd() * h, amp = 2 + rnd() * 5, alpha = 0.05 + rnd() * 0.12;
    ctx.strokeStyle = `rgba(48,24,10,${alpha})`; ctx.lineWidth = 0.7 + rnd() * 2.2;
    ctx.beginPath(); ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 24) ctx.lineTo(x, y + Math.sin(x * 0.018 + i) * amp + (rnd() - 0.5) * 3);
    ctx.stroke();
  }
  for (let k = 0; k < 4; k++) {
    const kx = rnd() * w, ky = rnd() * h;
    ctx.strokeStyle = 'rgba(45,22,8,.22)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(kx, ky, 10 + rnd() * 12, 4 + rnd() * 4, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const grd = ctx.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, 'rgba(255,255,255,.12)'); grd.addColorStop(0.5, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.12)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, w, h);
}, { repeat: true });

const feltTex = canvasTexture(256, 256, (ctx, w, h) => {
  const img = ctx.createImageData(w, h); const rnd = seeded(9903);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 232 + Math.floor((rnd() - 0.5) * 34);
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  for (let i = 0; i < 1500; i++) { ctx.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.06})`; ctx.fillRect(rnd() * w, rnd() * h, 1, 1); }
});
feltTex.repeat.set(4, 4);

// Wall-to-wall luxury casino carpet: deep burgundy field with teal/navy ogee medallions, gold rosettes and a patterned border.
function makeCasinoCarpetTexture() {
  return canvasTexture(2048, 1280, (ctx, w, h) => {
    const rnd = seeded(4471);
    const B = 46;
    ctx.fillStyle = '#250910'; ctx.fillRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(14,18,38,.34)'); bg.addColorStop(0.5, 'rgba(96,24,32,.12)'); bg.addColorStop(1, 'rgba(14,18,38,.34)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const ogee = (cx, cy, rx, ry) => {
      ctx.beginPath(); ctx.moveTo(cx, cy - ry);
      ctx.quadraticCurveTo(cx + rx * 0.82, cy - ry * 0.82, cx + rx, cy);
      ctx.quadraticCurveTo(cx + rx * 0.82, cy + ry * 0.82, cx, cy + ry);
      ctx.quadraticCurveTo(cx - rx * 0.82, cy + ry * 0.82, cx - rx, cy);
      ctx.quadraticCurveTo(cx - rx * 0.82, cy - ry * 0.82, cx, cy - ry);
      ctx.closePath();
    };
    const rosette = (cx, cy, r, petals) => {
      for (let i = 0; i < petals; i++) {
        const a = i / petals * Math.PI * 2;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
        ctx.fillStyle = i % 2 ? 'rgba(24,76,80,.8)' : 'rgba(166,134,84,.5)';
        ctx.beginPath(); ctx.ellipse(0, -r * 0.6, r * 0.18, r * 0.44, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(196,158,96,.86)'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(26,10,14,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r * 0.12, 0, Math.PI * 2); ctx.stroke();
    };
    // ---------- patterned field: small half-drop ogee lattice, woven look ----------
    ctx.save(); ctx.beginPath(); ctx.rect(B, B, w - B * 2, h - B * 2); ctx.clip();
    const cols = 22, rows = 14, cw = (w - B * 2) / cols, ch = (h - B * 2) / rows;
    const palettes = [
      ['#123036', '#2f0d16', '#182036', '#39101a'],
      ['#18213a', '#34101a', '#123036', '#2c0c14'],
      ['#102b2e', '#2c0d15', '#1a2440', '#3b111c']
    ];
    ctx.strokeStyle = 'rgba(190,154,96,.1)'; ctx.lineWidth = 1.5;
    for (let x = -h; x < w + h; x += 38) { ctx.beginPath(); ctx.moveTo(x, B); ctx.lineTo(x + h, h - B); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + h, B); ctx.lineTo(x, h - B); ctx.stroke(); }
    for (let r = 0; r < rows; r++) {
      for (let c = -1; c <= cols; c++) {
        const cx = B + c * cw + cw * 0.5 + (r % 2 ? cw * 0.5 : 0), cy = B + r * ch + ch * 0.5;
        const p = palettes[(r + c + 6) % palettes.length];
        const rx = cw * 0.5, ry = ch * 0.5;
        ogee(cx, cy, rx, ry); ctx.fillStyle = p[0]; ctx.fill(); ctx.strokeStyle = 'rgba(192,156,96,.62)'; ctx.lineWidth = 2.2; ctx.stroke();
        ogee(cx, cy, rx * 0.8, ry * 0.8); ctx.fillStyle = p[1]; ctx.fill(); ctx.strokeStyle = 'rgba(224,202,160,.28)'; ctx.lineWidth = 1.6; ctx.stroke();
        ogee(cx, cy, rx * 0.56, ry * 0.56); ctx.fillStyle = p[2]; ctx.fill(); ctx.strokeStyle = 'rgba(192,156,96,.42)'; ctx.lineWidth = 1.6; ctx.stroke();
        ogee(cx, cy, rx * 0.32, ry * 0.32); ctx.fillStyle = p[3]; ctx.fill();
        rosette(cx, cy, Math.min(rx, ry) * 0.56, 8);
        for (let k = 0; k < 4; k++) {
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(k * Math.PI / 2 + Math.PI / 4);
          ctx.fillStyle = k % 2 ? 'rgba(186,150,92,.34)' : 'rgba(24,72,76,.66)';
          ctx.beginPath(); ctx.ellipse(0, -ry * 0.64, 4, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
      }
    }
    // small gold diamond studs at lattice intersections
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const cx = B + c * cw + (r % 2 ? cw * 0.5 : 0), cy = B + r * ch;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(9,24,28,.85)'; ctx.fillRect(-7, -7, 14, 14);
      ctx.strokeStyle = 'rgba(198,160,98,.72)'; ctx.lineWidth = 2.2; ctx.strokeRect(-7, -7, 14, 14);
      ctx.fillStyle = 'rgba(198,160,98,.78)'; ctx.fillRect(-2.5, -2.5, 5, 5);
      ctx.restore();
    }
    // unifying dark veil so the pattern stays rich instead of loud
    ctx.fillStyle = 'rgba(18,4,9,.2)'; ctx.fillRect(B, B, w - B * 2, h - B * 2);
    const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.62);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(8,3,8,.25)'); ctx.fillStyle = vig; ctx.fillRect(B, B, w - B * 2, h - B * 2);
    ctx.restore();
    // ---------- woven border ----------
    ctx.save();
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = 'rgba(9,13,24,.97)'; ctx.lineWidth = 46; ctx.strokeRect(26, 26, w - 52, h - 52);
    ctx.strokeStyle = 'rgba(206,168,102,.86)'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, w - 8, h - 8); ctx.strokeRect(49, 49, w - 98, h - 98);
    ctx.strokeStyle = 'rgba(206,168,102,.4)'; ctx.lineWidth = 1.5; ctx.strokeRect(9, 9, w - 18, h - 18); ctx.strokeRect(44, 44, w - 88, h - 88);
    const ornaments = (len, horizontal, fixed) => {
      let i = 0;
      for (let t = 30; t < len - 18; t += 27, i++) {
        const big = (i % 7 === 0);
        ctx.save(); ctx.translate(horizontal ? t : fixed, horizontal ? fixed : t); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = big ? 'rgba(196,158,94,.92)' : (i % 2 ? 'rgba(21,74,78,.9)' : 'rgba(108,22,32,.9)');
        const s = big ? 6.5 : 4.3; ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.strokeStyle = 'rgba(224,202,160,.62)'; ctx.lineWidth = 1.5; ctx.strokeRect(-s + 2, -s + 2, s * 2 - 4, s * 2 - 4);
        ctx.restore();
      }
    };
    ornaments(w, true, 26); ornaments(w, true, h - 26); ornaments(h, false, 26); ornaments(h, false, w - 26);
    for (const [cx, cy] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) {
      ctx.fillStyle = 'rgba(10,15,28,.98)'; ctx.fillRect(cx - 19, cy - 19, 38, 38);
      ctx.strokeStyle = 'rgba(210,174,108,.9)'; ctx.lineWidth = 3; ctx.strokeRect(cx - 19, cy - 19, 38, 38);
      rosette(cx, cy, 16, 8);
    }
    ctx.restore();
    // woven fibre speckle
    for (let i = 0; i < 24000; i++) {
      const light = rnd() > 0.5; ctx.fillStyle = light ? `rgba(255,236,200,${0.02 + rnd() * 0.045})` : `rgba(0,0,0,${0.04 + rnd() * 0.07})`;
      ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1);
    }
  }, { repeat: false });
}
const carpetTex = makeCasinoCarpetTexture();

// Subtle woven damask for the framed wall panels (grayscale; tinted by the material colour).
const damaskTex = canvasTexture(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#a4a4a4'; ctx.fillRect(0, 0, w, h);
  const motif = (cx, cy, s, alpha) => {
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = `rgba(248,248,248,${alpha})`; ctx.fillStyle = `rgba(248,248,248,${alpha * 0.65})`; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.bezierCurveTo(s * 0.62, -s * 0.42, s * 0.62, -s * 0.42, s, 0); ctx.bezierCurveTo(s * 0.62, s * 0.42, s * 0.62, s * 0.42, 0, s); ctx.bezierCurveTo(-s * 0.62, s * 0.42, -s * 0.62, s * 0.42, -s, 0); ctx.bezierCurveTo(-s * 0.62, -s * 0.42, -s * 0.62, -s * 0.42, 0, -s); ctx.closePath(); ctx.stroke();
    for (let k = 0; k < 4; k++) { ctx.save(); ctx.rotate(k * Math.PI / 2); ctx.beginPath(); ctx.ellipse(0, -s * 0.5, s * 0.17, s * 0.32, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = 'rgba(66,66,66,.45)'; ctx.beginPath(); ctx.moveTo(0, -s * 0.2); ctx.lineTo(s * 0.2, 0); ctx.lineTo(0, s * 0.2); ctx.lineTo(-s * 0.2, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  };
  motif(64, 64, 46, 0.5); motif(192, 192, 46, 0.5);
  motif(192, 64, 32, 0.34); motif(64, 192, 32, 0.34);
}, { repeat: true });
damaskTex.repeat.set(2, 2);

// Pale cream plaster ceiling with faint classical coffer rosettes (tiled across the 60 × 40 ceiling).
const ceilingTex = canvasTexture(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#f4efe4'; ctx.fillRect(0, 0, w, h);
  const rnd = seeded(7741);
  for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(120,104,80,${0.015 + rnd() * 0.035})`; ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1); }
  for (const [cx, cy, s] of [[128, 128, 1], [384, 384, 1], [384, 128, 0.8], [128, 384, 0.8]]) {
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(126,108,82,.23)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, 0, 84 * s, 84 * s, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(126,108,82,.16)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(0, 0, 68 * s, 68 * s, 0, 0, Math.PI * 2); ctx.stroke();
    for (let k = 0; k < 8; k++) { ctx.save(); ctx.rotate(k * Math.PI / 4); ctx.fillStyle = 'rgba(130,112,86,.15)'; ctx.beginPath(); ctx.ellipse(0, -44 * s, 10 * s, 24 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = 'rgba(132,114,88,.2)'; ctx.beginPath(); ctx.arc(0, 0, 12 * s, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(128,108,80,.14)'; ctx.lineWidth = 3;
  for (const x of [0, 256, 512]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (const y of [0, 256, 512]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
}, { repeat: true });
ceilingTex.repeat.set(5, 3.4);

const windowTex = canvasTexture(256, 512, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1b2f5e'); g.addColorStop(0.45, '#3e62a4'); g.addColorStop(1, '#1a2747');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const rnd = seeded(3371);
  const rg = ctx.createRadialGradient(w * 0.5, h * 0.36, 8, w * 0.5, h * 0.36, 150);
  rg.addColorStop(0, 'rgba(172,205,255,.85)'); rg.addColorStop(0.28, 'rgba(100,140,215,.4)'); rg.addColorStop(1, 'rgba(30,50,100,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(230,240,255,.75)'; ctx.beginPath(); ctx.arc(w * 0.62, h * 0.25, 22, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 45; i++) { ctx.fillStyle = `rgba(220,232,255,${0.2 + rnd() * 0.6})`; ctx.fillRect(rnd() * w, rnd() * h * 0.55, 1.5, 1.5); }
  // silhouette skyline at the bottom
  ctx.fillStyle = 'rgba(7,11,25,.85)';
  for (let x = 0; x < w; x += 18) { const bh = 40 + rnd() * 90; ctx.fillRect(x, h - bh, 18, bh); }
  ctx.strokeStyle = 'rgba(6,8,14,.9)'; ctx.lineWidth = 8;
  for (const x of [w * 0.5]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (const y of [h * 0.28, h * 0.56, h * 0.8]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
}, { repeat: false });

function drawArcText(ctx, text, cx, cy, radius, stepRad, color, shadow = true) {
  ctx.save(); ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2; }
  const n = text.length;
  for (let i = 0; i < n; i++) {
    const ang = -Math.PI / 2 + (i - (n - 1) / 2) * stepRad;
    const x = cx + Math.cos(ang) * radius, y = cy + Math.sin(ang) * radius;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang + Math.PI / 2); ctx.fillText(text[i], 0, 0); ctx.restore();
  }
  ctx.restore();
}
function makeBlackjackPrint() {
  // 1.34 m (across) × 0.72 m (deep) felt print for the 1.30 m half-moon table.
  return canvasTexture(1024, 550, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = 512, cy = 578; // arc centre sits just off the player's edge
    const arc = (r, lw, alpha, span = 1.0) => {
      ctx.strokeStyle = `rgba(244,224,176,${alpha})`; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2 - span, -Math.PI / 2 + span); ctx.stroke();
    };
    arc(452, 3.5, .7, 0.94); arc(332, 2.6, .5, 0.64);
    ctx.save(); ctx.font = '700 43px Georgia'; drawArcText(ctx, 'BLACKJACK PAYS 3 TO 2', cx, cy, 430, 0.084, '#f8e8c0'); ctx.restore();
    ctx.save(); ctx.font = '600 18px Georgia'; drawArcText(ctx, 'DEALER MUST STAND ON ALL 17s  ·  INSURANCE PAYS 2 TO 1', cx, cy, 368, 0.0252, 'rgba(247,231,188,.9)'); ctx.restore();
    // betting ring (world local x = -0.80, z = 0)
    const bx = 512, by = 328;
    ctx.strokeStyle = 'rgba(247,231,188,.9)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(bx, by, 55, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(247,231,188,.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, by, 45, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(247,231,188,.72)'; ctx.font = '600 15px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PLACE YOUR BET', bx, by + 76);
    ctx.fillStyle = 'rgba(247,231,188,.6)'; ctx.font = '600 16px Georgia';
    ctx.fillText('♦  MINIMUM $1  ·  MAXIMUM $500 PER HAND  ♦', cx, 526);
    ctx.fillStyle = 'rgba(247,231,188,.24)'; ctx.font = '42px Georgia';
    ctx.fillText('♠', 56, 62); ctx.fillText('♠', w - 56, 62);
  }, { repeat: false });
}
function rouletteColor(n) {
  if (n === 0) return 'green';
  const reds = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  return reds.has(n) ? 'red' : 'black';
}
// 1024×1000 canvas mapped onto a 1.36 × 1.34 m felt print (uniform ≈ 750 px/m).
const RL_GRID = { x0: 120, y0: 74, cols: 12, rows: 3, colW: 68, rowH: 188, zeroX: 16, zeroW: 96, headerH: 48, dozensY: 640, dozensH: 104, outsideY: 750, outsideH: 196, col2X: 940, col2W: 68 };
function makeRouletteLayoutTexture() {
  const W = 1024, H = 1000;
  return {
    tex: canvasTexture(W, H, (ctx) => {
      ctx.clearRect(0, 0, W, H);
      const G = RL_GRID;
      const line = 'rgba(246,226,180,.86)'; const cream = '#fcf1d6';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // header panel
      ctx.fillStyle = 'rgba(6,30,22,.62)'; roundRect(ctx, G.zeroX, 14, W - 32, G.headerH, 8); ctx.fill();
      ctx.strokeStyle = line; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = 'rgba(246,226,180,.94)'; ctx.font = '600 24px Georgia';
      ctx.fillText('E U R O P E A N   R O U L E T T E   ·   S I N G L E   Z E R O', W / 2, 39);
      const gridX = G.x0, gridW = G.cols * G.colW, gridTop = G.y0, gridH = G.rows * G.rowH;
      ctx.lineWidth = 2.6; ctx.strokeStyle = line;
      // zero cell
      ctx.fillStyle = 'rgba(22,122,72,.95)'; roundRect(ctx, G.zeroX, gridTop, G.zeroW, gridH, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = cream; ctx.font = '700 94px Georgia'; ctx.fillText('0', G.zeroX + G.zeroW / 2, gridTop + gridH / 2 + 4);
      // 1–36 grid
      for (let n = 1; n <= 36; n++) {
        const col = ((n - 1) % 12), row = Math.floor((n - 1) / 12);
        const x = gridX + col * G.colW, y = gridTop + row * G.rowH;
        ctx.fillStyle = rouletteColor(n) === 'red' ? 'rgba(160,28,36,.95)' : 'rgba(17,16,23,.94)';
        ctx.fillRect(x, y, G.colW, G.rowH);
        ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.strokeRect(x, y, G.colW, G.rowH);
        ctx.fillStyle = cream; ctx.font = '700 42px Georgia'; ctx.fillText(String(n), x + G.colW / 2, y + G.rowH / 2 + 3);
      }
      ctx.strokeStyle = line; ctx.lineWidth = 3.2; ctx.strokeRect(G.zeroX, gridTop, W - 32, gridH);
      // 2:1 column bets
      for (let row = 0; row < 3; row++) {
        const x = G.col2X, y = gridTop + row * G.rowH;
        ctx.fillStyle = 'rgba(12,44,32,.76)'; ctx.fillRect(x, y, G.col2W, G.rowH);
        ctx.strokeStyle = line; ctx.lineWidth = 2.2; ctx.strokeRect(x, y, G.col2W, G.rowH);
        ctx.fillStyle = 'rgba(246,226,180,.95)'; ctx.font = '700 27px Georgia'; ctx.fillText('2:1', x + G.col2W / 2, y + G.rowH / 2);
      }
      // dozens
      const dozens = ['1st 12', '2nd 12', '3rd 12'];
      for (let i = 0; i < 3; i++) {
        const x = gridX + i * gridW / 3, y = G.dozensY, cw = gridW / 3;
        ctx.fillStyle = 'rgba(10,34,26,.62)'; ctx.fillRect(x, y, cw, G.dozensH);
        ctx.strokeStyle = line; ctx.lineWidth = 2.4; ctx.strokeRect(x, y, cw, G.dozensH);
        ctx.fillStyle = 'rgba(248,232,192,.96)'; ctx.font = '700 31px Georgia'; ctx.fillText(dozens[i], x + cw / 2, y + G.dozensH / 2 + 2);
      }
      // outside bets
      const outs = [['1 to 18', 'rgba(12,44,32,.66)'], ['EVEN', 'rgba(12,44,32,.66)'], ['RED', 'rgba(160,28,36,.95)'], ['BLACK', 'rgba(17,16,23,.95)'], ['ODD', 'rgba(12,44,32,.66)'], ['19 to 36', 'rgba(12,44,32,.66)']];
      outs.forEach(([label, bg], i) => {
        const x = gridX + i * gridW / 6, y = G.outsideY, cw = gridW / 6;
        ctx.fillStyle = bg; ctx.fillRect(x, y, cw, G.outsideH);
        ctx.strokeStyle = line; ctx.lineWidth = 2.4; ctx.strokeRect(x, y, cw, G.outsideH);
        ctx.fillStyle = cream; ctx.font = '700 25px Georgia'; ctx.fillText(label, x + cw / 2, y + G.outsideH / 2 - 8);
        ctx.save(); ctx.translate(x + cw / 2, y + G.outsideH / 2 + 46); ctx.rotate(Math.PI / 4); ctx.fillStyle = i === 2 ? '#111' : i === 3 ? '#b2222c' : 'rgba(246,226,180,.6)'; ctx.fillRect(-8, -8, 16, 16); ctx.restore();
      });
      // left column under zero — house monogram
      ctx.fillStyle = 'rgba(8,32,24,.6)'; ctx.fillRect(G.zeroX, G.dozensY, G.zeroW, G.dozensH + G.outsideH);
      ctx.strokeStyle = line; ctx.lineWidth = 2.4; ctx.strokeRect(G.zeroX, G.dozensY, G.zeroW, G.dozensH + G.outsideH);
      ctx.fillStyle = 'rgba(246,226,180,.84)'; ctx.font = '600 23px Georgia';
      ctx.save(); ctx.translate(G.zeroX + G.zeroW / 2, G.dozensY + (G.dozensH + G.outsideH) / 2 - 6); ctx.rotate(-Math.PI / 2); ctx.fillText('LA  R O U L E T T E', 0, 0); ctx.restore();
      ctx.save(); ctx.translate(G.zeroX + G.zeroW / 2, G.dozensY + 36); ctx.rotate(Math.PI / 4); ctx.fillStyle = 'rgba(246,226,180,.75)'; ctx.fillRect(-7, -7, 14, 14); ctx.restore();
      // subtle inner frame
      ctx.strokeStyle = 'rgba(246,226,180,.3)'; ctx.lineWidth = 2; roundRect(ctx, 4, 4, W - 8, H - 8, 10); ctx.stroke();
    }, { repeat: false }),
    toLocal(px, py) {
      const z = (px / W - 0.5) * 1.36;
      const lx = -0.83 - (py / H - 0.5) * 1.34;
      return { x: lx, z };
    },
    cellLocal(n) {
      const G = RL_GRID;
      if (n === 0) return this.toLocal(G.zeroX + G.zeroW / 2, G.y0 + G.rows * G.rowH / 2);
      const col = (n - 1) % 12, row = Math.floor((n - 1) / 12);
      return this.toLocal(G.x0 + (col + 0.5) * G.colW, G.y0 + (row + 0.5) * G.rowH);
    },
    outsideLocal(key) {
      const G = RL_GRID; const gridW = G.cols * G.colW;
      const idx = { even: 1, red: 2, black: 3, odd: 4 }[key] ?? 2;
      return this.toLocal(G.x0 + (idx + 0.5) * gridW / 6, G.outsideY + G.outsideH / 2 - 14);
    }
  };
}
const rouletteLayout = makeRouletteLayoutTexture();

const cardSlotTex = canvasTexture(256, 352, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h); ctx.strokeStyle = 'rgba(242,217,163,.55)'; ctx.lineWidth = 14; ctx.setLineDash([34, 20]);
  roundRect(ctx, 22, 22, w - 44, h - 44, 34); ctx.stroke();
}, { repeat: false });

/* ---- Card atlas: 52 faces + 1 back in a 13 × 5 sheet (256×352 per card for crisp on-table reading) ---- */
const ATLAS_COLS = 13, ATLAS_ROWS = 5, CELL_W = 256, CELL_H = 352;
const RANK_LABELS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUIT_SYMBOLS = ['♠', '♥', '♦', '♣'];
const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
const CARD_BACK_CELL = 52;
const cardAtlasCanvas = makeCanvas(ATLAS_COLS * CELL_W, ATLAS_ROWS * CELL_H, (ctx) => {
  ctx.clearRect(0, 0, ATLAS_COLS * CELL_W, ATLAS_ROWS * CELL_H);
  for (let cell = 0; cell < 52; cell++) {
    const col = cell % ATLAS_COLS, row = Math.floor(cell / ATLAS_COLS);
    const suit = Math.floor(cell / 13), rankIdx = cell % 13, rank = rankIdx + 2;
    const x0 = col * CELL_W, y0 = row * CELL_H, w = CELL_W, h = CELL_H;
    const ink = (suit === 1 || suit === 2) ? '#b01724' : '#15141b';
    ctx.save(); ctx.translate(x0, y0);
    ctx.clearRect(0, 0, w, h);
    roundRect(ctx, 5, 5, w - 10, h - 10, 24); ctx.fillStyle = '#fdfaf1'; ctx.fill();
    ctx.strokeStyle = '#c7baa1'; ctx.lineWidth = 4; ctx.stroke();
    roundRect(ctx, 15, 15, w - 30, h - 30, 15); ctx.strokeStyle = 'rgba(175,155,125,.32)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const rl = RANK_LABELS[rankIdx];
    ctx.font = `700 ${rl === '10' ? 46 : 54}px Georgia`; ctx.fillText(rl, 48, 60);
    ctx.font = '48px Georgia'; ctx.fillText(SUIT_SYMBOLS[suit], 48, 112);
    ctx.save(); ctx.translate(w - 48, h - 60); ctx.rotate(Math.PI);
    ctx.font = `700 ${rl === '10' ? 46 : 54}px Georgia`; ctx.fillText(rl, 0, 0);
    ctx.font = '48px Georgia'; ctx.fillText(SUIT_SYMBOLS[suit], 0, 52); ctx.restore();
    const cx = w / 2, cy = h / 2;
    if (rank >= 11 && rank <= 13) {
      roundRect(ctx, 74, 78, w - 148, h - 156, 16); ctx.fillStyle = '#f7f0e1'; ctx.fill(); ctx.strokeStyle = 'rgba(158,126,76,.72)'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = ink; ctx.font = '700 100px Georgia'; ctx.fillText(rl, cx, cy - 24);
      ctx.font = '62px Georgia'; ctx.fillText(SUIT_SYMBOLS[suit], cx, cy + 66);
      ctx.fillStyle = 'rgba(176,136,78,.4)'; ctx.font = '36px Georgia'; ctx.fillText('❖', 100, 116); ctx.fillText('❖', w - 100, h - 116);
      ctx.strokeStyle = 'rgba(176,136,78,.45)'; ctx.lineWidth = 2.5; roundRect(ctx, 86, 90, w - 172, h - 180, 10); ctx.stroke();
    } else if (rank === 14) {
      ctx.fillStyle = ink; ctx.font = '188px Georgia'; ctx.fillText(SUIT_SYMBOLS[suit], cx, cy + 8);
      ctx.strokeStyle = 'rgba(158,126,76,.46)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 84, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.fillStyle = ink; ctx.font = '176px Georgia'; ctx.fillText(SUIT_SYMBOLS[suit], cx, cy + 4);
      if (['6', '7', '8', '9', '10'].includes(rl)) { ctx.font = '60px Georgia'; ctx.fillStyle = 'rgba(158,128,80,.55)'; ctx.fillText('❖', cx, cy + 118); }
    }
    ctx.restore();
  }
  // Back cell (52)
  {
    const col = CARD_BACK_CELL % ATLAS_COLS, row = Math.floor(CARD_BACK_CELL / ATLAS_COLS), x0 = col * CELL_W, y0 = row * CELL_H;
    const w = CELL_W, h = CELL_H;
    ctx.save(); ctx.translate(x0, y0);
    roundRect(ctx, 5, 5, w - 10, h - 10, 24); ctx.fillStyle = '#3a0d1a'; ctx.fill();
    ctx.strokeStyle = '#e6c987'; ctx.lineWidth = 6; ctx.stroke();
    roundRect(ctx, 24, 24, w - 48, h - 48, 14); ctx.fillStyle = '#511426'; ctx.fill(); ctx.strokeStyle = 'rgba(230,201,135,.86)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.rect(30, 30, w - 60, h - 60); ctx.clip();
    ctx.strokeStyle = 'rgba(230,201,135,.32)'; ctx.lineWidth = 3;
    for (let i = -h; i < w + h; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + h, 0); ctx.lineTo(i, h); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#3a0d1a'; ctx.beginPath(); ctx.moveTo(128, 112); ctx.lineTo(176, 176); ctx.lineTo(128, 240); ctx.lineTo(80, 176); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e6c987'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#e6c987'; ctx.font = '700 44px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('♦', 128, 178);
    ctx.restore();
  }
});
const cardAtlasTex = new THREE.CanvasTexture(cardAtlasCanvas);
cardAtlasTex.colorSpace = THREE.SRGBColorSpace;
cardAtlasTex.anisotropy = MAX_ANISO;
cardAtlasTex.needsUpdate = true;
const cardFaceMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: cardAtlasTex } },
  vertexShader: `
    attribute float aCell;
    varying vec2 vUv;
    varying float vCell;
    void main() {
      vUv = uv; vCell = aCell;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D map;
    varying vec2 vUv;
    varying float vCell;
    void main() {
      float col = mod(vCell, 13.0);
      float row = floor(vCell / 13.0);
      vec2 uv = vec2((col + vUv.x) / 13.0, 1.0 - (row + 1.0 - vUv.y) / 5.0);
      vec4 c = texture2D(map, uv);
      if (c.a < 0.22) discard;
      gl_FragColor = vec4(c.rgb, 1.0);
      #include <colorspace_fragment>
    }`,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  toneMapped: false
});
const cardBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1eadc, roughness: 0.62, metalness: 0.0 });
const CARD_GEOS = {
  body: new THREE.BoxGeometry(0.20, 0.008, 0.278),
  face: new THREE.PlaneGeometry(0.188, 0.262)
};
const Q_FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

/* ============================================================
   TEXTURE MATERIALS
   ============================================================ */
// Materials carry a restrained emissive "baked fill" so the room reads richly under the Phase 1 light budget.
// Per-material envMapIntensity keeps matte surfaces moody while brass, gold and lacquered wood catch the IBL reflections.
const MAT = {
  floor: new THREE.MeshStandardMaterial({ color: 0x2a1a0e, map: floorTex, roughness: 0.38, metalness: 0.08, emissive: 0x3f1f0d, emissiveIntensity: 0.5, envMapIntensity: 0.2 }),
  wall: new THREE.MeshStandardMaterial({ color: 0x3a1f1c, roughness: 0.88, emissive: 0x22100d, emissiveIntensity: 0.5, envMapIntensity: 0.34 }),
  wallPanel: new THREE.MeshStandardMaterial({ color: 0x9a2f3c, map: damaskTex, roughness: 0.92, emissive: 0x26070e, emissiveIntensity: 0.34, envMapIntensity: 0.24 }),
  ceiling: new THREE.MeshStandardMaterial({ color: 0xbea97f, map: ceilingTex, roughness: 0.94, emissive: 0x5b4930, emissiveIntensity: 0.42, envMapIntensity: 0.28 }),
  cove: new THREE.MeshStandardMaterial({ color: 0xfff0cf, emissive: 0xffd28a, emissiveIntensity: 1.5, roughness: 0.5 }),
  beam: new THREE.MeshStandardMaterial({ color: 0x4a2715, map: woodTex, roughness: 0.48, metalness: 0.08, emissive: 0x24120a, emissiveIntensity: 0.5, envMapIntensity: 0.55 }),
  wainscot: new THREE.MeshStandardMaterial({ color: 0x6b3f21, map: woodTex, roughness: 0.45, metalness: 0.06, emissive: 0x2a1609, emissiveIntensity: 0.45, envMapIntensity: 0.55 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x4a2a15, map: woodTex, roughness: 0.44, metalness: 0.08, emissive: 0x221107, emissiveIntensity: 0.42, envMapIntensity: 0.6 }),
  woodRail: new THREE.MeshStandardMaterial({ color: 0x7a4623, map: woodTex, roughness: 0.28, metalness: 0.16, emissive: 0x32190a, emissiveIntensity: 0.36, envMapIntensity: 0.9 }),
  woodGloss: new THREE.MeshStandardMaterial({ color: 0x5e2e1a, map: woodTex, roughness: 0.24, metalness: 0.24, emissive: 0x241008, emissiveIntensity: 0.34, envMapIntensity: 1.0 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xcfa652, metalness: 0.82, roughness: 0.28, emissive: 0x3b2709, emissiveIntensity: 0.55, envMapIntensity: 1.35 }),
  goldBright: new THREE.MeshStandardMaterial({ color: 0xf3d27f, metalness: 0.72, roughness: 0.24, emissive: 0x5a3c0f, emissiveIntensity: 0.9, envMapIntensity: 1.35 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xa88241, metalness: 0.85, roughness: 0.34, emissive: 0x281a06, emissiveIntensity: 0.45, envMapIntensity: 1.3 }),
  feltGreen: new THREE.MeshStandardMaterial({ color: 0x0b5c3b, map: feltTex, roughness: 0.96, emissive: 0x03180e, emissiveIntensity: 0.42, envMapIntensity: 0.22 }),
  feltRoulette: new THREE.MeshStandardMaterial({ color: 0x0a573d, map: feltTex, roughness: 0.96, emissive: 0x03180f, emissiveIntensity: 0.42, envMapIntensity: 0.22 }),
  feltPoker: new THREE.MeshStandardMaterial({ color: 0x143d6d, map: feltTex, roughness: 0.96, emissive: 0x041022, emissiveIntensity: 0.42, envMapIntensity: 0.26 }),
  railLeather: new THREE.MeshStandardMaterial({ color: 0x360b14, roughness: 0.52, metalness: 0.04, emissive: 0x120406, emissiveIntensity: 0.2, envMapIntensity: 0.4 }),
  black: new THREE.MeshStandardMaterial({ color: 0x161219, roughness: 0.6, metalness: 0.2, emissive: 0x070509, emissiveIntensity: 0.3, envMapIntensity: 0.5 }),
  ivory: new THREE.MeshStandardMaterial({ color: 0xf0e6d2, roughness: 0.6, emissive: 0x3a3226, emissiveIntensity: 0.35, envMapIntensity: 0.5 }),
  crystal: new THREE.MeshStandardMaterial({ color: 0xffe6b4, emissive: 0xffba55, emissiveIntensity: 2.5, roughness: 0.16, metalness: 0.15, envMapIntensity: 1.3 }),
  bulb: new THREE.MeshStandardMaterial({ color: 0xfff2cd, emissive: 0xffca74, emissiveIntensity: 3.0, roughness: 0.3 }),
  velvet: new THREE.MeshStandardMaterial({ color: 0x6d1b2d, roughness: 0.95, emissive: 0x260811, emissiveIntensity: 0.55, envMapIntensity: 0.3 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x7b1f2a, roughness: 0.46, metalness: 0.05, emissive: 0x220709, emissiveIntensity: 0.3, envMapIntensity: 0.75 }),
  plantPot: new THREE.MeshStandardMaterial({ color: 0x5a351b, roughness: 0.55, metalness: 0.15, emissive: 0x1b0f07, emissiveIntensity: 0.3, envMapIntensity: 0.5 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x2b7048, roughness: 0.85, emissive: 0x0d2416, emissiveIntensity: 0.45, envMapIntensity: 0.35 }),
  leafDark: new THREE.MeshStandardMaterial({ color: 0x1f5439, roughness: 0.85, emissive: 0x0a1b11, emissiveIntensity: 0.4, envMapIntensity: 0.35 }),
  leatherDark: new THREE.MeshStandardMaterial({ color: 0x3f0b14, roughness: 0.5, metalness: 0.04, emissive: 0x120406, emissiveIntensity: 0.3, envMapIntensity: 0.6 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0x4d3416, metalness: 0.86, roughness: 0.38, emissive: 0x1a1004, emissiveIntensity: 0.4, envMapIntensity: 1.1 }),
  velvetRope: new THREE.MeshStandardMaterial({ color: 0x8e1424, roughness: 0.88, emissive: 0x360710, emissiveIntensity: 0.6, envMapIntensity: 0.32 }),
  amberGlass: new THREE.MeshStandardMaterial({ color: 0x9a5a24, roughness: 0.16, metalness: 0.1, transparent: true, opacity: 0.5, emissive: 0x6a370e, emissiveIntensity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
  coveWarm: new THREE.MeshStandardMaterial({ color: 0xffe9c4, emissive: 0xffbe6e, emissiveIntensity: 1.7, roughness: 0.5 })
};


/* ============================================================
   HELPERS: STATIC MERGING, SHAPES, FLAT PLANES
   ============================================================ */
class StaticMerger {
  constructor() { this.buckets = new Map(); }
  add(geometry, material, matrix = null) {
    const g = geometry.clone();
    if (matrix) g.applyMatrix4(matrix);
    if (!this.buckets.has(material)) this.buckets.set(material, []);
    this.buckets.get(material).push(g);
    return this;
  }
  addBox(w, h, d, material, x, y, z, ry = 0, rx = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    return this.add(g, material, m);
  }
  addCylinder(rt, rb, h, material, x, y, z, seg = 16, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    return this.add(g, material, m);
  }
  build(parent, { castShadow = false, receiveShadow = true, name = 'merged' } = {}) {
    for (const [material, geos] of this.buckets) {
      if (!geos.length) continue;
      const hasIndexed = geos.some((g) => !!g.index), hasNonIndexed = geos.some((g) => !g.index);
      const use = (hasIndexed && hasNonIndexed) ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos;
      const merged = use.length === 1 ? use[0] : mergeGeometries(use, false);
      if (!merged) { console.warn('mergeGeometries failed for', material); continue; }
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = castShadow; mesh.receiveShadow = receiveShadow; mesh.name = name;
      parent.add(mesh);
      geos.forEach((g) => g.dispose());
    }
    this.buckets.clear();
    return parent;
  }
}

function ellipseShape(rx, rz) {
  const s = new THREE.Shape();
  s.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
  return s;
}
function extrudeTop(shape, depth, bevel = 0.025, curveSegments = 36) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.max.y, 0); // top surface at local y = 0
  return geo;
}
function flatGeo(w, h) { const g = new THREE.PlaneGeometry(w, h); g.rotateX(-Math.PI / 2); return g; }
function flatPlane(w, h, material, topToward = '+X') {
  const m = new THREE.Mesh(flatGeo(w, h), material);
  m.rotation.y = topToward === '+X' ? -Math.PI / 2 : topToward === '-X' ? Math.PI / 2 : 0;
  return m;
}
function flatPrint(w, h, texture, topToward = '+X', opacity = 1) {
  const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity, depthWrite: false, toneMapped: false });
  return flatPlane(w, h, mat, topToward);
}
function localToWorld(table, x, y, z) {
  return new THREE.Vector3(x, y, z).applyMatrix4(table.root.matrixWorld);
}
function addStaticCollider(minX, maxX, minZ, maxZ) { playerColliders.push({ minX, maxX, minZ, maxZ }); }

function makeChipColors(amount) {
  let v = Math.max(0, Math.floor(round2(amount)));
  const counts = { 500: 0, 100: 0, 25: 0, 5: 0, 1: 0 };
  for (const d of [500, 100, 25, 5, 1]) { const c = Math.floor(v / d); counts[d] = c; v -= c * d; }
  // Cap for visual neatness without losing the denomination feel.
  counts[500] = Math.min(counts[500], 5); counts[100] = Math.min(counts[100], 8); counts[25] = Math.min(counts[25], 8); counts[5] = Math.min(counts[5], 8); counts[1] = Math.min(counts[1], 8);
  const out = [];
  for (const d of [1, 5, 25, 100, 500]) for (let i = 0; i < counts[d]; i++) out.push(CHIP_COLORS[d]);
  if (!out.length && amount > 0) out.push(CHIP_COLORS[1]);
  return out.slice(0, 26);
}


/* ============================================================
   CHIP POOL — one InstancedMesh for every chip in the room
   ============================================================ */
const CHIP_HEIGHT = 0.018;
const chipSideTex = canvasTexture(128, 32, (ctx, w, h) => {
  ctx.fillStyle = '#e4e4e4'; ctx.fillRect(0, 0, w, h);
  const blocks = 8;
  for (let i = 0; i < blocks; i += 2) { ctx.fillStyle = '#7b7b7b'; ctx.fillRect(i * w / blocks, 0, w / blocks, h); }
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(0, 0, w, 3); ctx.fillRect(0, h - 3, w, 3);
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(0, 6, w, 2);
}, { repeat: true });
const chipTopTex = canvasTexture(128, 128, (ctx, w, h) => {
  const cx = 64, cy = 64;
  ctx.fillStyle = '#d7d7d7'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#efefef'; ctx.beginPath(); ctx.arc(cx, cy, 60, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#777'; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 48, cy + Math.sin(a) * 48, 8, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#e4e4e4'; ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8c8c8c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#898989'; ctx.beginPath(); ctx.moveTo(cx, cy - 16); ctx.lineTo(cx + 12, cy); ctx.lineTo(cx, cy + 16); ctx.lineTo(cx - 12, cy); ctx.closePath(); ctx.fill();
}, { repeat: false });
const chipMats = [
  new THREE.MeshStandardMaterial({ map: chipSideTex, roughness: 0.38, metalness: 0.08 }),
  new THREE.MeshStandardMaterial({ map: chipTopTex, roughness: 0.42, metalness: 0.05 }),
  new THREE.MeshStandardMaterial({ map: chipTopTex, roughness: 0.42, metalness: 0.05 })
];
class ChipPool {
  constructor(sceneObj, max = 720) {
    this.max = max; this.free = []; this.stacks = new Map();
    const geo = new THREE.CylinderGeometry(0.052, 0.052, CHIP_HEIGHT, 24, 1, false);
    this.mesh = new THREE.InstancedMesh(geo, chipMats, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true;
    this.mesh.name = 'chipPool';
    sceneObj.add(this.mesh);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = max - 1; i >= 0; i--) { this.mesh.setMatrixAt(i, zero); this.mesh.setColorAt(i, white); this.free.push(i); }
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
    this.dummy = new THREE.Object3D();
  }
  setStack(key, colors, pos, { animate = true, drop = 0.5 } = {}) {
    this.remove(key);
    const entries = [];
    colors.forEach((hex, i) => {
      if (!this.free.length) return;
      const idx = this.free.pop();
      this.mesh.setColorAt(idx, new THREE.Color(hex));
      const jx = Math.sin(i * 12.9898 + pos.x * 4.1) * 0.006, jz = Math.cos(i * 7.233 + pos.z * 3.7) * 0.006;
      const e = { idx, alive: true, x: pos.x + jx, z: pos.z + jz, baseY: pos.y + i * CHIP_HEIGHT, t: animate ? 0 : 1, sweep: 0, scale: 1, tween: null, hex };
      entries.push(e);
      if (animate) {
        const st = { t: 0 };
        e.tween = gsap.to(st, { t: 1, duration: 0.5, delay: i * 0.028, ease: 'bounce.out',
          onUpdate: () => { e.t = st.t; this._write(e); },
          onComplete: () => { e.t = 1; e.tween = null; this._write(e); } });
      }
      this._write(e);
    });
    this.mesh.instanceColor.needsUpdate = true;
    this.stacks.set(key, entries);
  }
  _write(e) {
    if (!e.alive) return;
    const y = e.baseY + (1 - e.t) * 0.52 + e.sweep * 0.6;
    const sc = e.scale * Math.max(0.001, 1 - e.sweep * 0.9);
    this.dummy.position.set(e.x, y, e.z); this.dummy.rotation.set(0, 0, 0); this.dummy.scale.set(sc, sc, sc);
    this.dummy.updateMatrix(); this.mesh.setMatrixAt(e.idx, this.dummy.matrix); this.mesh.instanceMatrix.needsUpdate = true;
  }
  _free(e) {
    if (!e.alive) return;
    if (e.tween) { e.tween.kill(); e.tween = null; }
    e.alive = false;
    this.dummy.scale.set(0, 0, 0); this.dummy.position.set(0, -10, 0); this.dummy.rotation.set(0, 0, 0); this.dummy.updateMatrix();
    this.mesh.setMatrixAt(e.idx, this.dummy.matrix); this.mesh.instanceMatrix.needsUpdate = true;
    this.free.push(e.idx);
  }
  remove(key, { sweep = false, delay = 0 } = {}) {
    const entries = this.stacks.get(key); if (!entries) return;
    this.stacks.delete(key);
    if (!entries.length) return;
    if (!sweep) { entries.forEach((e) => this._free(e)); return; }
    entries.forEach((e, i) => {
      if (!e.alive) return;
      if (e.tween) { e.tween.kill(); e.tween = null; }
      const st = { s: 0 };
      e.tween = gsap.to(st, { s: 1, duration: 0.32, delay: delay + i * 0.014, ease: 'power1.in',
        onUpdate: () => { e.sweep = st.s; this._write(e); },
        onComplete: () => { e.tween = null; this._free(e); } });
    });
  }
  clearAll() {
    for (const key of [...this.stacks.keys()]) this.remove(key);
  }
}
const chipPool = new ChipPool(scene);


/* ============================================================
   CARD STAGE — InstancedMesh bodies + atlas-sampled InstancedMesh faces
   ============================================================ */
class CardStage {
  constructor(parent, { x = 0, y = TABLE_Y + 0.026, z = 0, max = 24 } = {}) {
    this.parent = parent; this.max = max; this.origin = new THREE.Vector3(x, y, z);
    this.views = []; this.freeIds = [];
    for (let i = max - 1; i >= 0; i--) this.freeIds.push(i);
    this.cellArr = new Float32Array(max);
    const faceGeo = CARD_GEOS.face.clone();
    faceGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(this.cellArr, 1));
    this.faceGeo = faceGeo;
    this.body = new THREE.InstancedMesh(CARD_GEOS.body, cardBodyMat, max);
    this.face = new THREE.InstancedMesh(faceGeo, cardFaceMat, max);
    for (const m of [this.body, this.face]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false;
      parent.add(m);
    }
    this.body.name = 'cardBodies'; this.face.name = 'cardFaces';
    this.bodyDummy = new THREE.Object3D(); this.faceDummy = new THREE.Object3D();
    this.qCard = new THREE.Quaternion(); this.qFace = new THREE.Quaternion(); this.euler = new THREE.Euler();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) { this.body.setMatrixAt(i, zero); this.face.setMatrixAt(i, zero); }
    this.body.instanceMatrix.needsUpdate = true; this.face.instanceMatrix.needsUpdate = true;
  }
  _allocId() { return this.freeIds.length ? this.freeIds.pop() : -1; }
  _setCell(id, cell) {
    this.cellArr[id] = cell;
    this.faceGeo.attributes.aCell.needsUpdate = true;
  }
  _write(v) {
    if (!v.alive || v.id < 0) return;
    const px = v.x, py = v.y + v.lift, pz = v.z;
    this.euler.set(0, v.ry, 0); this.qCard.setFromEuler(this.euler);
    // body (thin box lying flat)
    this.bodyDummy.position.set(px, py, pz); this.bodyDummy.quaternion.copy(this.qCard);
    this.bodyDummy.scale.set(Math.max(0.02, v.scaleX), 1, 1); this.bodyDummy.updateMatrix();
    this.body.setMatrixAt(v.id, this.bodyDummy.matrix);
    // face (plane sampled from atlas, facing up)
    this.qFace.copy(this.qCard).multiply(Q_FLAT);
    this.faceDummy.position.set(px, py + 0.0062, pz); this.faceDummy.quaternion.copy(this.qFace);
    this.faceDummy.scale.set(Math.max(0.02, v.scaleX), 1, 1); this.faceDummy.updateMatrix();
    this.face.setMatrixAt(v.id, this.faceDummy.matrix);
    this.body.instanceMatrix.needsUpdate = true; this.face.instanceMatrix.needsUpdate = true;
  }
  _release(v) {
    if (v.id >= 0) {
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      this.body.setMatrixAt(v.id, zero); this.face.setMatrixAt(v.id, zero);
      this.body.instanceMatrix.needsUpdate = true; this.face.instanceMatrix.needsUpdate = true;
      this.freeIds.push(v.id); v.id = -1;
    }
    v.alive = false;
  }
  _abort(v) {
    if (v.tween) { v.tween.kill(); v.tween = null; }
    if (v.flipTl) { v.flipTl.kill(); v.flipTl = null; }
    if (v.solveDeal) { const r = v.solveDeal; v.solveDeal = null; r(null); }
    if (v.solveReveal) { const r = v.solveReveal; v.solveReveal = null; r(null); }
  }
  deal({ cell, faceUp = true, x, y = this.origin.y, z, rotY = Math.PI / 2, from = null, delay = 0, duration = 0.4, arc = 0.26 }) {
    return new Promise((resolve) => {
      const id = this._allocId();
      if (id < 0) { resolve(null); return; }
      const target = { x, y, z };
      const start = from ? from.clone() : this.origin.clone();
      const v = {
        id, alive: true, realCell: cell, cell: faceUp ? cell : CARD_BACK_CELL, faceUp,
        x: start.x, y: start.y, z: start.z, tx: target.x, ty: target.y, tz: target.z, ry: rotY + 0.85, try: rotY,
        lift: 0, scaleX: 1, tween: null, flipTl: null, solveDeal: resolve, solveReveal: null
      };
      this._setCell(id, v.cell);
      this.views.push(v);
      if (this.origin) { /* default shoe anchor */ }
      const startPos = from ? from.clone() : new THREE.Vector3(this.origin.x, this.origin.y + 0.18, this.origin.z);
      v.x = startPos.x; v.y = startPos.y; v.z = startPos.z;
      const s = { t: 0 };
      this._write(v);
      v.tween = gsap.to(s, { t: 1, duration, delay, ease: 'power2.out',
        onUpdate: () => {
          const t = s.t;
          v.x = lerp(startPos.x, v.tx, t); v.y = lerp(startPos.y, v.ty, t); v.z = lerp(startPos.z, v.tz, t);
          v.ry = lerp(rotY + 0.85, rotY, t); v.lift = Math.sin(Math.PI * t) * arc;
          this._write(v);
        },
        onComplete: () => {
          v.x = v.tx; v.y = v.ty; v.z = v.tz; v.ry = v.try; v.lift = 0; v.tween = null;
          this._write(v); v.solveDeal = null; resolve(v);
        } });
    });
  }
  reveal(v, { delay = 0, duration = 0.42 } = {}) {
    if (!v || !v.alive) return Promise.resolve(null);
    if (v.faceUp) return Promise.resolve(v);
    return new Promise((resolve) => {
      v.solveReveal = resolve;
      const tl = gsap.timeline({ delay });
      const st = { p: 0 };
      const first = Math.min(0.16, duration * 0.45);
      tl.to(st, { p: 1, duration: first, ease: 'power1.in', onUpdate: () => { v.scaleX = 1 - 0.96 * st.p; v.lift = 0.2 * st.p; this._write(v); } });
      tl.add(() => {
        v.cell = v.realCell; v.faceUp = true; this._setCell(v.id, v.cell);
      });
      tl.to(st, { p: 0, duration: duration - first, ease: 'power1.out',
        onUpdate: () => { v.scaleX = 1 - 0.96 * st.p; v.lift = 0.2 * st.p; this._write(v); },
        onComplete: () => { v.scaleX = 1; v.lift = 0; v.flipTl = null; this._write(v); v.solveReveal = null; resolve(v); } });
      v.flipTl = tl;
    });
  }
  _hideNow(v) { this._abort(v); this._release(v); this.views = this.views.filter((x) => x !== v); }
  clearInstant() {
    for (const v of [...this.views]) this._hideNow(v);
    this.body.instanceMatrix.needsUpdate = true; this.face.instanceMatrix.needsUpdate = true;
  }
  sweepAway(duration = 0.24, stagger = 0.03) {
    const list = [...this.views]; this.views = [];
    if (!list.length) return Promise.resolve();
    return new Promise((resolve) => {
      let left = list.length;
      list.forEach((v, i) => {
        this._abort(v);
        if (!v.alive) { if (--left === 0) resolve(); return; }
        const s = { p: 0 };
        v.tween = gsap.to(s, { p: 1, duration, delay: i * stagger, ease: 'power1.in',
          onUpdate: () => { v.scaleX = Math.max(0.02, 1 - s.p); v.lift = s.p * 0.26; this._write(v); },
          onComplete: () => { v.tween = null; this._release(v); if (--left === 0) resolve(); } });
      });
    });
  }
}


/* ============================================================
   PARTICLE BURSTS + CAMERA SHAKE
   ============================================================ */
class ParticleSystem {
  constructor(sceneObj, max = 420) {
    this.max = max; this.cursor = 0;
    this.positions = new Float32Array(max * 3); this.colors = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    for (let i = 0; i < max; i++) { this.positions[i * 3 + 1] = -999; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const sparkTex = canvasTexture(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.28, 'rgba(255,246,224,.9)'); g.addColorStop(0.62, 'rgba(255,222,164,.32)'); g.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    }, { repeat: false });
    this.material = new THREE.PointsMaterial({ size: 0.085, map: sparkTex, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
    this.points = new THREE.Points(geo, this.material); this.points.frustumCulled = false; this.points.name = 'particles';
    sceneObj.add(this.points);
    this.geo = geo;
  }
  burst(pos, { count = 64, colors = [0xffd36e, 0xffe9b0, 0xff8a4c, 0xffffff], speed = 3.2, up = 2.6, life = 1.25, spread = 0.25 } = {}) {
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const idx = this.cursor; this.cursor = (this.cursor + 1) % this.max;
      const a = Math.random() * Math.PI * 2, r = Math.random() * spread;
      this.positions[idx * 3] = pos.x + Math.cos(a) * r; this.positions[idx * 3 + 1] = pos.y + (Math.random() - 0.5) * 0.2; this.positions[idx * 3 + 2] = pos.z + Math.sin(a) * r;
      const va = Math.random() * Math.PI * 2, vr = (0.25 + Math.random() * 0.9) * speed;
      this.vel[idx * 3] = Math.cos(va) * vr; this.vel[idx * 3 + 1] = up * (0.45 + Math.random() * 0.9); this.vel[idx * 3 + 2] = Math.sin(va) * vr;
      c.set(colors[Math.floor(Math.random() * colors.length)]);
      this.colors[idx * 3] = c.r; this.colors[idx * 3 + 1] = c.g; this.colors[idx * 3 + 2] = c.b;
      this.maxLife[idx] = life * (0.6 + Math.random() * 0.65); this.life[idx] = this.maxLife[idx];
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      dirty = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.positions[i * 3 + 1] = -999; continue; }
      this.vel[i * 3 + 1] -= 6.8 * dt;
      this.positions[i * 3] += this.vel[i * 3] * dt;
      this.positions[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    if (dirty) this.geo.attributes.position.needsUpdate = true;
  }
}
const particles = new ParticleSystem(scene);
function cameraShake(mag = 0.035, duration = 0.4) {
  shake.mag = Math.max(shake.mag, mag); shake.duration = Math.max(shake.duration, duration); shake.time = Math.max(shake.time, duration);
}
function celebrate(worldPos, { strong = false, colors = [0xffd36e, 0xffe9b0, 0xff8a4c, 0xffffff] } = {}) {
  particles.burst(worldPos, { count: strong ? 110 : 46, colors, speed: strong ? 4.2 : 2.8, up: strong ? 3.4 : 2.2, life: strong ? 1.5 : 1.05 });
  cameraShake(strong ? 0.07 : 0.035, strong ? 0.55 : 0.35);
  if (strong) { els.screenFx.classList.remove('flash'); void els.screenFx.offsetWidth; els.screenFx.classList.add('flash'); }
  audio.jingle();
}


function totalBet(map) { let t = 0; for (const v of map.values()) t += v; return round2(t); }
function matrixAt(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}
function addRod(merger, ax, ay, az, bx, by, bz, radius, material, seg = 6) {
  const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
  merger.add(geo, material, m);
}
export {
  THREE, gsap, $, els, showLoadError, round2, fmtMoney, fmtProfit, mod, clamp, lerp, smoothstep, randInt, pickWeighted, sleep, safeGet, safeSet, matrixAt,
  TABLE_Y, EYE_HEIGHT, CHIP_COLORS, state, shake, currentTable, playerColliders, audio, CasinoAudio,
  renderer, scene, camera, controls, TEST_NO_LOCK, MAX_ANISO, PointerLockControls, mergeGeometries, RoomEnvironment, RoundedBoxGeometry,
  makeCanvas, canvasTexture, seeded, roundRect, floorTex, woodTex, feltTex, makeCasinoCarpetTexture, carpetTex, damaskTex, ceilingTex, windowTex,
  drawArcText, makeBlackjackPrint, rouletteColor, RL_GRID, makeRouletteLayoutTexture, rouletteLayout, cardSlotTex,
  addRod,
  ATLAS_COLS, ATLAS_ROWS, CELL_W, CELL_H, RANK_LABELS, SUIT_SYMBOLS, SUIT_NAMES, CARD_BACK_CELL, cardAtlasCanvas, cardAtlasTex, cardFaceMat, cardBodyMat, CARD_GEOS, Q_FLAT,
  MAT, StaticMerger, ellipseShape, extrudeTop, flatGeo, flatPlane, flatPrint, localToWorld, addStaticCollider, makeChipColors, totalBet,
  CHIP_HEIGHT, chipMats, ChipPool, chipPool, CardStage, ParticleSystem, particles, cameraShake, celebrate
};
