import * as THREE from 'three';
import { els, state, audio, fmtMoney, fmtProfit, round2, camera, totalBet } from './core.js';

let pendingStandHandler = null;
export function setPendingStandHandler(fn) { pendingStandHandler = fn; }
export function completePendingStand() { if (pendingStandHandler) pendingStandHandler(); }
export function currentProfit() { return round2(state.balance - state.startBalance - state.houseMarkers); }
export function updateHUD() {
  els.balance.textContent = fmtMoney(state.balance);
  const p = fmtProfit(currentProfit());
  els.profit.textContent = p.text; els.profit.className = p.cls;
  // Phase 3 extension point: the Hi-Lo running count will be driven from here.
  els.countValue.textContent = 'COUNT: 0';
  els.hudName.textContent = (state.playerName || 'Player').toUpperCase();
}
export function changeBalance(delta) { state.balance = round2(state.balance + delta); updateHUD(); }
export function ensureHouseMarker(minimum = 1, message = 'House marker added to keep you in the game') {
  if (state.balance >= minimum - 0.001) return false;
  const target = minimum <= 1 ? 500 : minimum;
  const add = round2(target - state.balance);
  state.balance = round2(state.balance + add); state.houseMarkers = round2(state.houseMarkers + add);
  updateHUD(); showToast(message + ' · +' + fmtMoney(add));
  return true;
}
let toastTimer = null;
export function showToast(text, ms = 2400) {
  els.toast.textContent = text; els.toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms);
}
const AB_SEP = ' <span class="ab-sep">|</span> ';
const abItem = (key, text, id, off = false) => `<span class="ab-item${off ? ' ab-off' : ''}"${id ? ` data-ab="${id}"` : ''}><kbd>${key}</kbd>: ${text}</span>`;
export function renderWalkingBar() {
  if (state.nearSeat) {
    els.actionBar.innerHTML = `<span class="ab-item ab-hot"><kbd>E</kbd>: sit at ${state.nearSeat.short}</span>${AB_SEP}<span class="ab-item"><kbd>Shift</kbd>: sprint</span>`;
  } else {
    els.actionBar.innerHTML = `<span class="ab-item"><kbd>E</kbd>: sit</span>${AB_SEP}<span class="ab-item"><kbd>Shift</kbd>: sprint</span>`;
  }
}
export function renderSeatedBar(type) {
  if (type === 'blackjack') {
    els.actionBar.innerHTML = `${abItem('H', 'hit', 'hit')}${AB_SEP}${abItem('S', 'stand', 'stand')}${AB_SEP}${abItem('D', 'double', 'double')}${AB_SEP}${abItem('E', 'stand up', 'leave')}`;
  } else if (type === 'roulette') {
    els.actionBar.innerHTML = `${abItem('Space', 'spin', 'spin')}${AB_SEP}${abItem('E', 'stand up', 'leave')}`;
  } else if (type === 'poker') {
    els.actionBar.innerHTML = `${abItem('C', 'call', 'call')}${AB_SEP}${abItem('R', 'raise', 'raise')}${AB_SEP}${abItem('F', 'fold', 'fold')}${AB_SEP}${abItem('E', 'stand up', 'leave')}`;
  } else if (type === 'slots') {
    els.actionBar.innerHTML = `<span class="ab-item" data-ab="pull"><kbd>Click</kbd> lever</span>${AB_SEP}${abItem('E', 'stand up', 'leave')}`;
  }
}
export function updateActionBarStates() {
  if (state.mode !== 'seated' || !state.seated) { renderWalkingBar(); return; }
  const seat = state.seated, t = seat.table;
  const item = (id) => els.actionBar.querySelector(`[data-ab="${id}"]`);
  const off = (id, v) => { const el = item(id); if (el) el.classList.toggle('ab-off', !!v); };
  const leaveEl = item('leave'); if (leaveEl) leaveEl.classList.remove('ab-off');
  if (seat.type === 'blackjack') {
    const can = t.phase === 'player' && !t.busy;
    off('hit', !can); off('stand', !can); off('double', !(can && t.playerCards.length === 2 && state.balance + 0.001 >= t.wager));
  } else if (seat.type === 'roulette') {
    off('spin', !(t.phase === 'betting' && totalBet(t.bets) > 0));
    off('clear', !(t.phase === 'betting' && t.bets.size > 0));
  } else if (seat.type === 'poker') {
    const can = t.humanTurn;
    off('call', !can); off('fold', !can); off('raise', !(can && t.canHumanRaise()));
  } else if (seat.type === 'slots') {
    off('pull', t.phase === 'spinning');
  }
}
export function updateNearPrompt() {
  if (state.mode !== 'walking' || !state.nearSeat || !state.started) { els.nearPrompt.classList.add('hidden'); return; }
  els.nearPrompt.textContent = `E · Sit at ${state.nearSeat.short}`;
  els.nearPrompt.classList.remove('hidden');
}
export function toggleSound() {
  state.muted = audio.toggleMute();
  els.soundBtn.textContent = state.muted ? 'SOUND: OFF' : 'SOUND: ON';
  els.soundBtn.classList.toggle('muted', state.muted);
  showToast(state.muted ? 'Sound muted' : 'Sound on', 1200);
}
els.soundBtn.addEventListener('click', (e) => { e.stopPropagation(); audio.init(); toggleSound(); });
els.tablePanel.addEventListener('click', (e) => {
  if (!state.seated) return;
  const btn = e.target.closest('button'); if (!btn || btn.disabled) return;
  const seat = state.seated, t = seat.table, ds = btn.dataset;
  if (ds.bjChip) { t.addChip(Number(ds.bjChip)); return; }
  if ('bjClear' in ds) { t.clearBet(); return; }
  if ('bjDeal' in ds) { t.deal(); return; }
  if (ds.rlChip) { t.selectChip(Number(ds.rlChip)); return; }
  if (ds.rlBet) { t.addBet(ds.rlBet); return; }
  if (ds.rlNum !== undefined) { t.addBet('n' + ds.rlNum); return; }
  if ('rlSpin' in ds) { t.spin(); return; }
  if ('rlClear' in ds) { t.clearBets(); return; }
  if (ds.pk) { t.requestHumanAction(ds.pk); return; }
  if (ds.slotBet) { t.setBet(Number(ds.slotBet)); return; }
  if ('slotPull' in ds) { t.pullLever(); return; }
});
// Slot raycasting (canvas pointer events only; never touches pointer lock while seated)
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
function updatePointerNdc(e) {
  const r = els.canvas.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  pointerNdc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
}
function slotHitAt(e) {
  const seat = state.seated; if (!seat || seat.type !== 'slots') return null;
  updatePointerNdc(e); raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObjects(seat.table.clickTargets, false);
  return hits.length ? hits[0].object.userData : null;
}
els.canvas.addEventListener('pointermove', (e) => {
  if (state.mode === 'seated' && state.seated && state.seated.type === 'slots') {
    const hit = slotHitAt(e); state.seated.table.setHover(hit ? hit.slotAction : null);
    els.canvas.style.cursor = hit ? 'pointer' : 'default';
  } else { els.canvas.style.cursor = 'default'; }
});
els.canvas.addEventListener('pointerleave', () => { if (state.seated && state.seated.type === 'slots') state.seated.table.setHover(null); });
els.canvas.addEventListener('click', (e) => {
  if (state.mode !== 'seated' || !state.seated || state.seated.type !== 'slots' || state.transitioning) return;
  const hit = slotHitAt(e); if (!hit) return;
  const t = state.seated.table;
  if (hit.slotAction === 'lever') t.pullLever();
});
