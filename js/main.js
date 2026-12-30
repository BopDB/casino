import * as THREE from 'three';
import {
  gsap, scene, camera, controls, renderer, els, state, playerColliders, EYE_HEIGHT, TEST_NO_LOCK,
  safeGet, safeSet, audio, $, fmtMoney, fmtProfit, round2, clamp, lerp, smoothstep, seeded,
  particles, cameraShake, shake, rouletteLayout, MAT, addStaticCollider
} from './core.js';
import { people, npcs, NPC_SPECS } from './people.js';
import { buildWorld, chandelierHalos, sconceSpots, candleHalos, updateDust } from './world.js';
import {
  SEATS, BlackjackTable, RouletteTable, PokerTable, SlotMachine,
  freshDeck, evaluate5, evaluateBest, handValue
} from './tables.js';
import {
  updateHUD, changeBalance, ensureHouseMarker, showToast, renderWalkingBar, renderSeatedBar,
  updateActionBarStates, updateNearPrompt, toggleSound, currentProfit, setPendingStandHandler
} from './ui.js';

buildWorld();
/* ============================================================
   INSTANTIATE EVERYTHING ON THE FLOOR
   ============================================================ */
const bj1 = new BlackjackTable({ x: -11.4, z: -8.2, index: 1 });
const bj2 = new BlackjackTable({ x: -11.4, z: 8.2, index: 2 });
const roulette = new RouletteTable();
const poker = new PokerTable();
const slots = [new SlotMachine(0, 13.3, 19.0), new SlotMachine(1, 15.6, 19.0), new SlotMachine(2, 17.9, 19.0)];
const TABLES = { bj1, bj2, roulette, poker, slots };


/* ============================================================
   PLAYER MOVEMENT + COLLISION
   ============================================================ */
const player = { pos: new THREE.Vector2(-26.4, 0.0), radius: 0.3 };
const cam = { base: new THREE.Vector3(-26.4, EYE_HEIGHT, 0.0) };
const camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const seatHelperCam = new THREE.PerspectiveCamera();
let activeFov = 75;

function isBlockedAt(x, z, fromX, fromZ) {
  const R = player.radius;
  // Walls (interior faces at ±29.7 / ±19.7, keep a small margin)
  if (x < -29.3 || x > 29.3 || z < -19.25 || z > 19.25) return true;
  for (const c of playerColliders) {
    if (x > c.minX - R && x < c.maxX + R && z > c.minZ - R && z < c.maxZ + R) return true;
  }
  for (const npc of npcs) {
    const a = npc.aabb;
    if (x > a.minX - R && x < a.maxX + R && z > a.minZ - R && z < a.maxZ + R) {
      // Never trap the player if an NPC walks into them; allow movement that escapes.
      const curOverlap = fromX > a.minX - R && fromX < a.maxX + R && fromZ > a.minZ - R && fromZ < a.maxZ + R;
      if (!curOverlap) return true;
    }
  }
  return false;
}
function updatePlayer(dt) {
  if (state.mode !== 'walking' || !state.started || state.transitioning) {
    state.moving = false;
    state.bobBlend += (0 - state.bobBlend) * Math.min(1, dt * 8);
    if (state.mode === 'seated' && !state.transitioning && state.seated) {
      // keep the seat camera perfectly still (GSAP owns cam.base); nothing to do here
    }
    if (state.mode === 'lobby' || !state.started) { cam.base.set(player.pos.x, EYE_HEIGHT + Math.sin(state.time * 0.7) * 0.008, player.pos.y); }
    return;
  }
  const locked = controls.isLocked;
  let fwd = 0, strafe = 0;
  if (locked) {
    if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) fwd += 1;
    if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) fwd -= 1;
    if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) strafe += 1;
    if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) strafe -= 1;
  }
  const sprint = state.keys.has('ShiftLeft') || state.keys.has('ShiftRight');
  const speed = sprint ? 5 : 3;
  let moved = false;
  if (fwd !== 0 || strafe !== 0) {
    camEuler.setFromQuaternion(camera.quaternion, 'YXZ');
    const yaw = camEuler.y;
    let dx = -Math.sin(yaw) * fwd + Math.cos(yaw) * strafe;
    let dz = -Math.cos(yaw) * fwd - Math.sin(yaw) * strafe;
    const len = Math.hypot(dx, dz); if (len > 0.0001) { dx /= len; dz /= len; }
    const stepX = dx * speed * dt, stepZ = dz * speed * dt;
    const nx = player.pos.x + stepX;
    if (!isBlockedAt(nx, player.pos.y, player.pos.x, player.pos.y)) { player.pos.x = nx; moved = true; }
    const nz = player.pos.y + stepZ;
    if (!isBlockedAt(player.pos.x, nz, player.pos.x, player.pos.y)) { player.pos.y = nz; moved = true; }
    if (moved) state.bobPhase += dt * speed * 2.55;
  }
  state.moving = moved;
  state.bobBlend += ((moved ? 1 : 0) - state.bobBlend) * Math.min(1, dt * (moved ? 10 : 7));
  cam.base.set(player.pos.x, EYE_HEIGHT, player.pos.y);
  // Sprint FOV kick
  const targetFov = (moved && sprint) ? 80 : 75;
  if (Math.abs(activeFov - targetFov) > 0.02) {
    activeFov += (targetFov - activeFov) * Math.min(1, dt * 5);
    if (Math.abs(camera.fov - activeFov) > 0.01) { camera.fov = activeFov; camera.updateProjectionMatrix(); }
  }
  // Nearest seat
  let near = null, best = 1.75;
  if (state.started) {
    for (const seat of SEATS) {
      const d = Math.hypot(player.pos.x - seat.marker.x, player.pos.y - seat.marker.z);
      if (d < best) { best = d; near = seat; }
    }
  }
  if (near !== state.nearSeat) {
    state.nearSeat = near; updateNearPrompt(); if (state.mode === 'walking') renderWalkingBar();
  }
}


/* ============================================================
   SEATING / STANDING + POINTER LOCK FLOW
   ============================================================ */
function setMode(mode) { state.mode = mode; els.hud.dataset.mode = mode; }
function tryLockPointer() {
  if (TEST_NO_LOCK) return;
  try {
    const p = els.canvas.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => { if (state.started && state.mode === 'walking') els.pauseOverlay.classList.remove('hidden'); });
  } catch (err) {
    if (state.started && state.mode === 'walking') els.pauseOverlay.classList.remove('hidden');
  }
  setTimeout(() => { if (state.started && state.mode === 'walking' && !controls.isLocked) els.pauseOverlay.classList.remove('hidden'); }, 420);
}
function sitAtSeat(seat) {
  if (!seat || state.mode !== 'walking' || state.transitioning || !state.started) return;
  state.savedQuat = camera.quaternion.clone();
  state.keys.clear();
  state.nearSeat = null; updateNearPrompt();
  // Mode becomes seated BEFORE unlocking so the pointerlockchange handler does not show the pause overlay.
  state.seated = seat; state.transitioning = true; setMode('seated');
  if (controls.isLocked) { try { controls.unlock(); } catch (err) { /* ignore */ } } else if (document.pointerLockElement) { document.exitPointerLock(); }
  els.pauseOverlay.classList.add('hidden');
  els.hudLocation.textContent = seat.short.toUpperCase();
  els.tablePanel.classList.remove('hidden');
  renderSeatedBar(seat.type);
  audio.setDucked(true);
  // target camera pose
  seatHelperCam.position.copy(seat.camPos); seatHelperCam.up.set(0, 1, 0); seatHelperCam.lookAt(seat.lookAt);
  const targetQuat = seatHelperCam.quaternion.clone();
  const fromPos = cam.base.clone(), fromQuat = camera.quaternion.clone();
  // Open the table UI immediately (panel + game state)
  seat.table.sit();
  updateActionBarStates();
  const targetFov = seat.fov || 58;
  const fromFov = camera.fov;
  const st = { t: 0 };
  gsap.killTweensOf(camTweenState);
  const tw = { t: 0 }; camTweenState = tw;
  gsap.to(tw, { t: 1, duration: 0.68, ease: 'power2.inOut',
    onUpdate: () => {
      cam.base.lerpVectors(fromPos, seat.camPos, tw.t);
      camera.quaternion.slerpQuaternions(fromQuat, targetQuat, tw.t);
      const f = lerp(fromFov, targetFov, tw.t);
      if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
    },
    onComplete: () => {
      cam.base.copy(seat.camPos); camera.quaternion.copy(targetQuat); state.transitioning = false;
      activeFov = targetFov; camera.fov = targetFov; camera.updateProjectionMatrix();
    } });
}
let camTweenState = { t: 1 };
function requestStandUp() {
  if (state.mode !== 'seated' || !state.seated || state.transitioning) return;
  const table = state.seated.table;
  const canLeave = table.requestLeave();
  if (canLeave) leaveSeatNow();
  else { showToast('Finishing the hand — standing up in a moment…', 1800); updateActionBarStates(); }
}
function leaveSeatNow() {
  if (!state.seated) return;
  const seat = state.seated, table = seat.table;
  table.cleanup();
  state.seated = null; state.transitioning = true; setMode('transitioning'); 
  gsap.killTweensOf(camTweenState); camTweenState = { t: 1 };
  els.tablePanel.classList.add('hidden'); els.tablePanel.innerHTML = '';
  els.hudLocation.textContent = 'FLOOR';
  els.nearPrompt.classList.add('hidden');
  audio.setDucked(false);
  const standPos = new THREE.Vector3(player.pos.x, EYE_HEIGHT, player.pos.y);
  const fromPos = cam.base.clone(), fromQuat = camera.quaternion.clone();
  const targetQuat = state.savedQuat ? state.savedQuat.clone() : fromQuat.clone();
  const fromFov = camera.fov;
  const tw = { t: 0 };
  gsap.to(tw, { t: 1, duration: 0.58, ease: 'power2.inOut',
    onUpdate: () => {
      cam.base.lerpVectors(fromPos, standPos, tw.t);
      camera.quaternion.slerpQuaternions(fromQuat, targetQuat, tw.t);
      const f = lerp(fromFov, 75, tw.t);
      if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
    },
    onComplete: () => {
      cam.base.copy(standPos); camera.quaternion.copy(targetQuat);
      state.transitioning = false; state.bobPhase = 0; state.bobBlend = 0; activeFov = 75; camera.fov = 75; camera.updateProjectionMatrix();
      setMode('walking'); renderWalkingBar(); updateActionBarStates(); updateNearPrompt();
      // Re-request pointer lock; if the browser declines, the pause card invites a click.
      tryLockPointer();
    } });
}
setPendingStandHandler(() => { if (state.seated) leaveSeatNow(); });
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === els.canvas;
  if (locked) { els.pauseOverlay.classList.add('hidden'); }
  else if (state.started && state.mode === 'walking' && !state.transitioning) {
    els.pauseOverlay.classList.remove('hidden'); state.keys.clear();
  }
});
document.addEventListener('pointerlockerror', () => {
  if (state.started && state.mode === 'walking') els.pauseOverlay.classList.remove('hidden');
});
els.pauseOverlay.addEventListener('click', () => {
  if (state.started && state.mode === 'walking') { audio.resume(); tryLockPointer(); }
});


/* ============================================================
   LOBBY
   ============================================================ */
function enterCasino() {
  if (state.started) return;
  let name = (els.playerName.value || '').trim().slice(0, 16);
  if (!name) name = 'Player';
  state.playerName = name; safeSet('casino_player_name', name);
  els.playerName.value = name;
  state.started = true; state.transitioning = false; setMode('walking');
  els.lobby.classList.add('hidden'); els.hud.classList.remove('hidden'); els.pauseOverlay.classList.add('hidden');
  state.balance = 1000; state.startBalance = 1000; state.houseMarkers = 0; updateHUD();
  player.pos.set(-26.4, 0.0); cam.base.set(-26.4, EYE_HEIGHT, 0.0);
  camera.rotation.order = 'YXZ'; camera.rotation.set(0, -Math.PI / 2, 0);
  state.savedQuat = camera.quaternion.clone();
  activeFov = 75; camera.fov = 75; camera.updateProjectionMatrix();
  renderWalkingBar(); updateActionBarStates(); setMode('walking');
  audio.init(); audio.setDucked(false);
  tryLockPointer();
}
els.enterBtn.addEventListener('click', enterCasino);
els.leaderboardBtn.addEventListener('click', () => {
  const showing = els.leaderboardPlaceholder.classList.toggle('hidden');
  els.leaderboardBtn.setAttribute('aria-expanded', String(!showing));
});
els.playerName.addEventListener('input', () => { safeSet('casino_player_name', els.playerName.value.trim().slice(0, 16)); });
els.playerName.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !els.enterBtn.disabled) { e.preventDefault(); enterCasino(); } });


/* ============================================================
   SEAT MARKERS (glowing rings on the floor)
   ============================================================ */
const markerRings = [];
function buildSeatMarkers() {
  const ringGeo = new THREE.RingGeometry(0.46, 0.56, 44); ringGeo.rotateX(-Math.PI / 2);
  const innerGeo = new THREE.RingGeometry(0.11, 0.155, 24); innerGeo.rotateX(-Math.PI / 2);
  for (const seat of SEATS) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xe4bf78, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const ring = new THREE.Mesh(ringGeo, mat); ring.position.set(seat.marker.x, 0.033, seat.marker.z); ring.renderOrder = 2; scene.add(ring);
    const innerMat = mat.clone(); innerMat.opacity = 0.34;
    const inner = new THREE.Mesh(innerGeo, innerMat); inner.position.set(seat.marker.x, 0.035, seat.marker.z); inner.renderOrder = 2; scene.add(inner);
    markerRings.push({ seat, ring, inner, mat, innerMat, phase: markerRings.length * 0.7 });
  }
}


/* ============================================================
   KEYBOARD
   ============================================================ */
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
window.addEventListener('keydown', (e) => {
  if (!state.started) return;
  if (e.code === 'KeyM') { if (!e.repeat) toggleSound(); return; }
  // Pause overlay: Enter/Space resumes too.
  if (state.mode === 'walking' && !controls.isLocked && (e.code === 'Enter' || e.code === 'Space')) {
    if (!els.pauseOverlay.classList.contains('hidden')) { e.preventDefault(); tryLockPointer(); return; }
  }
  if (state.mode === 'seated' && (e.code === 'Space' || e.code === 'Tab' || e.code === 'Backspace' || e.code === 'ArrowUp' || e.code === 'ArrowDown')) e.preventDefault();
  if (MOVE_KEYS.has(e.code) && state.mode === 'walking') {
    if (controls.isLocked) state.keys.add(e.code);
    return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyE') {
    e.preventDefault();
    if (state.mode === 'walking') {
      if (controls.isLocked && !state.transitioning) {
        if (state.nearSeat) sitAtSeat(state.nearSeat);
        else showToast('Walk to a glowing seat ring, then press E', 1600);
      }
    } else if (state.mode === 'seated' && state.seated) {
      requestStandUp();
    }
    return;
  }
  if (state.mode !== 'seated' || !state.seated || state.transitioning) return;
  const seat = state.seated, t = seat.table;
  if (seat.type === 'blackjack') {
    if (e.code === 'KeyH') t.hit();
    else if (e.code === 'KeyS') t.stand();
    else if (e.code === 'KeyD') t.double();
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (t.phase === 'betting') t.deal(); }
    else if (e.code === 'Backspace') t.clearBet();
  } else if (seat.type === 'roulette') {
    if (e.code === 'Space') t.spin();
    else if (e.code === 'Backspace') t.clearBets();
    else if (/^Digit[1-5]$/.test(e.code)) { const map = { Digit1: 1, Digit2: 5, Digit3: 25, Digit4: 100, Digit5: 500 }; t.selectChip(map[e.code]); }
  } else if (seat.type === 'poker') {
    if (e.code === 'KeyC') t.requestHumanAction('call');
    else if (e.code === 'KeyR') t.requestHumanAction('raise');
    else if (e.code === 'KeyF') t.requestHumanAction('fold');
  } else if (seat.type === 'slots') {
    if (e.code === 'Space') t.pullLever();
    else if (e.code === 'KeyB') t.setBet(t.bet === 1 ? 3 : 1);
  }
});
window.addEventListener('keyup', (e) => { state.keys.delete(e.code); });
window.addEventListener('blur', () => { state.keys.clear(); });


/* ============================================================
   RENDER LOOP + WORLD FX
   ============================================================ */
function updateWorldFx(dt) {
  const t = state.time;
  people.update(dt, t);
  updateDust(t, dt);
  particles.update(dt);
  for (const h of chandelierHalos) {
    const f = 0.92 + Math.sin(t * 1.3 + h.phase) * 0.08;
    h.sprite.material.opacity = h.base * f; h.sprite.scale.set(h.hw * f, h.hh * f, 1);
  }
  for (let i = 0; i < candleHalos.length; i++) {
    const ch = candleHalos[i];
    ch.material.opacity = 0.34 + Math.sin(t * 5.3 + i * 1.7) * 0.06 + Math.sin(t * 8.1 + i * 0.6) * 0.03;
  }
  for (const r of markerRings) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + r.phase);
    const isNear = state.nearSeat === r.seat;
    const hidden = state.mode !== 'walking' || state.seated === r.seat;
    r.ring.visible = !hidden; r.inner.visible = !hidden;
    if (hidden) continue;
    const s = 1 + pulse * 0.05 + (isNear ? 0.07 : 0);
    r.ring.scale.setScalar(s); r.inner.scale.setScalar(1 + pulse * 0.08);
    r.mat.opacity = isNear ? 0.86 + pulse * 0.12 : 0.32 + pulse * 0.16;
    r.innerMat.opacity = isNear ? 0.7 : 0.25 + pulse * 0.1;
    r.mat.color.setHex(isNear ? 0xffdf9c : 0xd8ae62);
  }
  // Roulette ball has a tiny idle shimmer? Keep physics only.
}
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  state.time += dt;
  updatePlayer(dt);
  updateWorldFx(dt);
  // Compose camera position from the rig + head bob + transient camera shake.
  camera.position.copy(cam.base);
  if (state.mode === 'walking' && state.started && !state.transitioning) {
    const bobY = Math.sin(state.bobPhase * 2) * 0.034 * state.bobBlend;
    const bobSide = Math.cos(state.bobPhase) * 0.016 * state.bobBlend;
    const yaw = camEuler.setFromQuaternion(camera.quaternion, 'YXZ').y;
    camera.position.y += bobY; camera.position.x += Math.cos(yaw) * bobSide; camera.position.z += -Math.sin(yaw) * bobSide;
  }
  if (shake.time > 0) {
    shake.time = Math.max(0, shake.time - dt);
    const f = shake.mag * (shake.duration > 0 ? shake.time / shake.duration : 0);
    camera.position.x += (Math.random() - 0.5) * 2 * f;
    camera.position.y += (Math.random() - 0.5) * 2 * f;
    camera.position.z += (Math.random() - 0.5) * 2 * f;
    if (shake.time <= 0) { shake.mag = 0; shake.duration = 0; }
  }
  renderer.render(scene, camera);
}


/* ============================================================
   BOOT
   ============================================================ */
buildSeatMarkers();
people.addWalkers(NPC_SPECS);
people.update(0, 0);
camera.rotation.order = 'YXZ';
camera.rotation.set(0, -Math.PI / 2, 0);
camera.position.copy(cam.base);
const savedName = safeGet('casino_player_name', '');
if (savedName) els.playerName.value = savedName.slice(0, 16);
els.enterBtn.disabled = false; els.enterBtn.textContent = 'Enter Casino';
updateHUD();
animate();

/* ---- Optional test/debug hook, only when opened with ?test=1 (does not affect players) ---- */
if (new URLSearchParams(location.search).has('test')) {
  window.__casino = {
    state, SEATS, TABLES, TABLES_LIST: [bj1, bj2, roulette, poker, ...slots], player, cam, camera, scene, renderer, npcs, playerColliders,
    chandelierHalos, sconceSpots, rouletteLayout, MAT, isBlockedAt, THREE,
    enter: enterCasino, sitAt(id) { const s = SEATS.find((x) => x.id === id); if (s) { player.pos.set(s.marker.x, s.marker.z); cam.base.set(s.marker.x, EYE_HEIGHT, s.marker.z); sitAtSeat(s); } },
    stand() { requestStandUp(); }, leaveNow: () => { if (state.seated) leaveSeatNow(); }, teleport(x, z, yaw) {
      player.pos.set(x, z); cam.base.set(x, EYE_HEIGHT, z);
      if (typeof yaw === 'number') camera.quaternion.setFromEuler(new THREE.Euler(0, yaw, 0, 'YXZ'));
    },
    checkNpcPaths() {
      const bad = [];
      for (const npc of npcs) {
        for (let k = 0; k < 240; k++) {
          const a = k / 240 * Math.PI * 2, x = npc.cx + Math.cos(a) * npc.rx, z = npc.cz + Math.sin(a) * npc.rz;
          for (const c of playerColliders) {
            if (x > c.minX - 0.3 && x < c.maxX + 0.3 && z > c.minZ - 0.3 && z < c.maxZ + 0.3) { bad.push({ npc: npc.i, x: +x.toFixed(2), z: +z.toFixed(2), box: [c.minX, c.maxX, c.minZ, c.maxZ] }); break; }
          }
          if (x < -29.2 || x > 29.2 || z < -19.2 || z > 19.2) bad.push({ npc: npc.i, wall: true, x: +x.toFixed(2), z: +z.toFixed(2) });
        }
      }
      return bad;
    },
    rendererInfo() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }; },
    eval: { evaluate5, evaluateBest, handValue }, audio
  };
}

/* ============================================================
   PHASE 1 EXTENSION POINTS — intentionally commented, not implemented
   ------------------------------------------------------------
   [MULTIPLAYER — PeerJS]
     - Host/guest seat ownership should wrap sitAtSeat() / leaveSeatNow().
     - Broadcast { type:'bet'|'action'|'state', tableId, seatId, payload }
       from the table panel click delegate and from each table's settle()
       / finishSpin() / _showdown(). Use a deterministic server-host RNG
       for shared shoe / wheel / reel outcomes.
     - Remote avatars can reuse PeopleSystem.addActor() (and its walk /
       seated / dealer rig poses); put remote player descriptors in
       `remotePlayers` and interpolate their rigs in updateWorldFx().
       Do not run client-side AI for remotely owned seats.

   [SECURITY / SURVEILLANCE]
     - A camera bank can read the same event log that feeds HUD updates:
       wrap changeBalance(), addChip(), addBet(), pullLever(), and each
       table's settle() to emit { playerId, tableId, kind, wager, payout,
       timestamp, count } into an in-memory ring buffer.
     - Suspicion / heat, pit-boss walk-ups and backoffs can observe that
       stream and drive DOM or 3D state without changing Phase 1 rules.

   [ADVANCED CHEAT MECHANICS]
     - The COUNT: 0 element (#countValue) is refreshed in updateHUD().
       Future Hi-Lo counting can derive a running count inside CardStage
       when a card is revealed, and true count via a shoe tracker.
     - Dealer error / pattern recognition hooks: give each dealer figure
       a `dealerProfile` and let BlackjackTable.deal()/resolveAfterStand()
       pull from a scripted shoe without touching the UI layer.
     - Chip denomination and bet limits are centralized in addChip/addBet
       and CHIP_COLORS so advantage-play systems can intercept them.

   [LEADERBOARD — Supabase]
     - Replace the lobby "Coming soon" placeholder handler with an async
       fetch of a `leaderboard` view (name, session_profit, biggest_win,
       hands_played, created_at). Keep `casino_player_name` in localStorage
       as the anonymous display key.
     - Call a debounced submitScore() from a shared hook at the end of
       changeBalance() / table settle events; never block gameplay on it.
   ============================================================ */
