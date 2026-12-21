'use strict';
/* ============================================================
   CountLab — Multiplayer (room-code P2P over WebRTC / PeerJS)
   Host-authoritative shared blackjack table:
   - Host browser owns the shoe, dealer, hands, bets and results.
   - Friends join with one 4-character room code; traffic is P2P.
   - Each player gets their own bankroll, suspicion, accuracy and
     private end-of-round count/tray checkpoint.
   ============================================================ */

window.mpActive = false;

const MP_PROTO = 1;
const MP_PREFIX = 'countlab-mp1-';
const MP_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MP_MAX_PLAYERS = 5;
const MP_PACE_LABELS = { slow: 'Slow', relaxed: 'Relaxed', realistic: 'Realistic', brisk: 'Brisk', fast: 'Fast' };
const MP_AVATAR_COLORS = ['#4a7bd4', '#33a56c', '#d97840', '#8f7fe6', '#c95d8a'];

const mp = {
  role: 'off',            // 'off' | 'host' | 'guest'
  peer: null,
  code: '',
  myId: 'h',
  myName: 'Host',
  hostConn: null,         // guest -> host DataConnection
  conns: [],              // host -> guest DataConnections (pending + active)
  host: null,             // host authoritative state
  heartbeatTimer: null,
  snap: null,             // latest snapshot (host + guest)
  lobby: null,            // lobby view { code, phase, players, config }
  feedback: null,         // own end-of-round feedback
  modalKey: '',           // which popup is currently rendered
  cpEst: 3,
  cpSubmitted: false,
  lobbyUI: { screen: 'choose', error: '', msg: '', msgKind: '' },
  uiName: '',
  uiCode: '',
  figKey: '',
  leaving: false,
  nextPid: 0,
  lastHostMsg: 0,
  ironman: false
};

function mpLoadIronPref() {
  try { return localStorage.getItem('countlab_ironman') === '1'; } catch (e) { return false; }
}
function mpSaveIronPref(on) {
  try { localStorage.setItem('countlab_ironman', on ? '1' : '0'); } catch (e) {}
}
function mpCutLabel(mode) {
  return mode === 'early' ? 'Early' : mode === 'deep' ? 'Deep' : 'Standard';
}
function mpCutCards(decks, mode) {
  const total = decks * 52;
  if (mode === 'early') return Math.min(total - 20, Math.round(total * 0.42) + randInt(8));
  if (mode === 'deep') return Math.max(20, Math.round(total * 0.15) + randInt(8));
  return Math.round(decks * 13) + 22 + randInt(16);
}

function mpEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function mpPaceCfg(key) { return PACES[key] || PACES.realistic; }
function mpSleep(ms) { return new Promise((res) => setTimeout(() => res(true), ms)); }
function mpAlive(tok) { return mp.role === 'host' && mp.host && mp.host.token === tok; }
function mpMe(snap) {
  if (!snap) return null;
  return snap.players.find((p) => p.id === mp.myId) || null;
}
function mpPlayerById(snap, id) {
  return snap && snap.players ? snap.players.find((p) => p.id === id) || null : null;
}
function mpFriendCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}
function mpGenCode() {
  let s = '';
  for (let i = 0; i < 4; i++) s += MP_CODE_CHARS[Math.floor(Math.random() * MP_CODE_CHARS.length)];
  return s;
}
function mpSanitizeName(raw, fallback) {
  let s = String(raw == null ? '' : raw).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14);
  return s || fallback || 'Player';
}
function mpSavedName() {
  try { return localStorage.getItem('countlab_mp_name') || ''; } catch (e) { return ''; }
}
function mpStoreName(n) {
  try { if (n) localStorage.setItem('countlab_mp_name', n); } catch (e) {}
}

function mpSyncScrollLock() {
  const anyOpen = Array.from(document.querySelectorAll('.round-modal')).some((m) => !m.hidden);
  document.body.classList.toggle('round-modal-open', anyOpen);
}

function mpPeerErrText(err) {
  const t = err && err.type;
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return 'Could not reach the matchmaking service — check your internet connection and try again.';
  if (t === 'browser-incompatible') return 'This browser does not support WebRTC peer-to-peer connections.';
  if (t === 'peer-unavailable') return 'Room not found.';
  if (t === 'unavailable-id') return 'That room code is already in use — try again.';
  if (t === 'webrtc') return 'The direct connection could not be established (your networks may block peer-to-peer traffic).';
  return (err && err.message) || (err && err.type) || 'Connection error.';
}

/* ============================================================
   LOBBY UI
   ============================================================ */
function mpPlayersHTML(list, meId) {
  if (!list || !list.length) return '<div class="mp-players"><div class="mp-player"><i></i>Waiting for players…</div></div>';
  return '<div class="mp-players">' + list.map((p) => {
    return '<div class="mp-player"><i></i>' + mpEsc(p.name) +
      (p.isHost ? '<em>host</em>' : '') +
      (p.id === meId ? '<span>you</span>' : '') + '</div>';
  }).join('') + '</div>';
}

function mpRenderLobby() {
  const modal = $('#mpLobbyModal');
  const body = $('#mpLobbyBody');
  if (!modal || !body) return;
  const ui = mp.lobbyUI || { screen: 'choose' };
  const lobby = mp.lobby;
  let html = '';

  if (ui.screen === 'host') {
    const players = lobby ? lobby.players : (mp.host ? mp.host.players.map((p) => ({ id: p.id, name: p.name, isHost: p.isHost })) : []);
    const cfg = mp.host ? mp.host.config : { decks: 6, paceKey: 'realistic', cutMode: 'standard', bots: 0 };
    const ready = !!mp.code && !!mp.peer && !mp.peer.destroyed;
    html += '<div class="mp-head"><p class="eyebrow">Hosting a table</p><h2>Room ready</h2>' +
      '<p class="small">Send this code to your friends. They open CountLab, press <b>Play with friends</b>, enter the code and join. Everyone gets the same cards and their own count, bankroll and suspicion.</p></div>';
    html += '<div class="mp-code-big"><b id="mpLobbyCode">' + mpEsc(mp.code || '····') + '</b>' +
      '<button class="btn ghost small" type="button" data-mp="copy"' + (ready ? '' : ' disabled') + '>Copy code</button></div>';
    html += '<div class="mp-row"><span class="ctrl-label">Players ' + players.length + '/' + MP_MAX_PLAYERS + '</span></div>' +
      mpPlayersHTML(players, mp.myId);
    html += mpLobbyConfigRows(cfg, players.length);
    html += '<p class="mp-config-note">Friends always get a seat first — bots fill any open seats up to 5 total. Friends can also join between rounds.</p>';
    if (ui.msg) html += '<div class="mp-msg ' + mpEsc(ui.msgKind || '') + '">' + mpEsc(ui.msg) + '</div>';
    html += '<div class="mp-actions"><button class="btn primary" type="button" data-mp="start"' +
      (ready && mp.host && mp.host.phase === 'lobby' ? '' : ' disabled') + '>Start table</button>' +
      '<button class="btn ghost" type="button" data-mp="leave">Leave room</button></div>';
  } else if (ui.screen === 'guest') {
    const players = lobby ? lobby.players : [];
    const cfg = lobby ? lobby.config : null;
    html += '<div class="mp-head"><p class="eyebrow">Joined room ' + mpEsc(mp.code) + '</p><h2>You\'re in!</h2>' +
      '<p class="small">You are connected directly to the host. The table starts as soon as the host presses <b>Start table</b>.</p></div>';
    html += '<div class="mp-row"><span class="ctrl-label">Players ' + players.length + '/' + MP_MAX_PLAYERS + '</span></div>' +
      mpPlayersHTML(players, mp.myId);
    if (cfg) html += '<p class="mp-config-note">Table: ' + cfg.decks + ' decks · ' + mpCutLabel(cfg.cutMode) + ' cut · ' + (cfg.bots || 0) + ' bot' + ((cfg.bots || 0) === 1 ? '' : 's') + ' requested · ' + (MP_PACE_LABELS[cfg.paceKey] || cfg.paceKey) + ' pace</p>';
    if (ui.msg) html += '<div class="mp-msg ' + mpEsc(ui.msgKind || '') + '">' + mpEsc(ui.msg) + '</div>';
    html += '<div class="mp-actions"><button class="btn ghost" type="button" data-mp="leave">Leave room</button></div>';
  } else if (ui.screen === 'connecting') {
    html += '<div class="mp-head"><p class="eyebrow">Joining room</p><h2>Connecting to ' + mpEsc(mp.code || '····') + '…</h2>' +
      '<p class="small">Looking for the host on the peer-to-peer network. This usually takes a second or two.</p></div>' +
      (ui.msg ? '<div class="mp-msg">' + mpEsc(ui.msg) + '</div>' : '') +
      '<div class="mp-actions"><button class="btn ghost" type="button" data-mp="cancel-join">Cancel</button></div>';
  } else if (ui.screen === 'closed') {
    html += '<div class="mp-head"><p class="eyebrow">Multiplayer</p><h2>Room closed</h2>' +
      '<p class="small">' + mpEsc(ui.error || 'The host closed the room.') + '</p></div>' +
      '<div class="mp-actions"><button class="btn primary" type="button" data-mp="close">Back to solo</button></div>';
  } else {
    const err = ui.error ? '<div class="mp-msg bad">' + mpEsc(ui.error) + '</div>' : '';
    html += '<div class="mp-head"><p class="eyebrow">Multiplayer · Peer-to-peer</p><h2>Play with friends</h2>' +
      '<p class="small">Host a table and share one room code, or join a friend\'s room. The host\'s browser runs the table; everyone sees the same cards and tracks their own count.</p></div>';
    html += '<div class="mp-field"><label for="mpNameInput">Your name</label>' +
      '<input id="mpNameInput" class="num-input" type="text" maxlength="14" placeholder="e.g. Alex" autocomplete="off" value="' + mpEsc(mp.uiName || mpSavedName()) + '"></div>';
    html += '<div class="mp-split">' +
      '<div class="mp-panel"><h4>Host a room</h4><p class="small">Create a room code, send it to your friends, then start the table when they arrive.</p>' +
      '<button class="btn primary" type="button" data-mp="host">Create room</button></div>' +
      '<div class="mp-panel"><h4>Join a room</h4><p class="small">Enter the 4-character code from the host.</p>' +
      '<div class="mp-join-row"><input id="mpCodeInput" class="num-input mp-code-input" type="text" maxlength="4" placeholder="CODE" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Room code" value="' + mpEsc(mp.uiCode || '') + '">' +
      '<button class="btn primary" type="button" data-mp="join">Join</button></div></div></div>';
    html += err;
    html += '<div class="mp-foot"><span class="small">Solo play is untouched — you can leave a room at any time.</span>' +
      '<button class="btn ghost small" type="button" data-mp="close">Back to solo</button></div>';
  }
  body.innerHTML = html;
  mpSyncScrollLock();
}

function mpLobbyConfigRows(cfg, humanCount) {
  const eff = Math.max(0, Math.min(cfg.bots || 0, MP_MAX_PLAYERS - humanCount));
  return '<div class="mp-row"><span class="ctrl-label">Shoe</span><div class="seg" data-mp-decks>' +
      [4, 5, 6].map((n) => '<button type="button" data-decks="' + n + '"' + (cfg.decks === n ? ' class="on"' : '') + '>' + n + ' decks</button>').join('') +
    '</div><span class="ctrl-label" style="margin-left:8px">Cut card</span><div class="seg" data-mp-cut>' +
      [['early', 'Early'], ['standard', 'Standard'], ['deep', 'Deep']].map((x) => '<button type="button" data-cut="' + x[0] + '"' + (cfg.cutMode === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') +
    '</div></div>' +
    '<div class="mp-row"><span class="ctrl-label">Bots</span><div class="seg" data-mp-bots>' +
      [0, 1, 2, 3, 4].map((n) => '<button type="button" data-bots="' + n + '"' + ((cfg.bots || 0) === n ? ' class="on"' : '') + '>' + n + '</button>').join('') +
    '</div><span class="ctrl-label" style="margin-left:8px">Pace</span><div class="seg" data-mp-pace>' +
      ['slow', 'relaxed', 'realistic', 'brisk', 'fast'].map((k) => '<button type="button" data-pace="' + k + '"' + (cfg.paceKey === k ? ' class="on"' : '') + '>' + MP_PACE_LABELS[k] + '</button>').join('') +
    '</div></div>' +
    '<p class="mp-config-note">Bots seated: ' + eff + (eff < (cfg.bots || 0) ? ' (' + ((cfg.bots || 0) - eff) + ' sits out — friends take seats first)' : '') + ' · ' + humanCount + ' friend' + (humanCount === 1 ? '' : 's') + ' here</p>';
}

function mpApplyConfig(kind, value) {
  if (mp.role !== 'host' || !mp.host) return;
  const st = mp.host;
  if (kind === 'decks') { const n = +value; if ([4, 5, 6].indexOf(n) < 0) return; value = n; }
  else if (kind === 'cut') { if (['early', 'standard', 'deep'].indexOf(value) < 0) return; }
  else if (kind === 'bots') { const n = Math.round(+value || 0); if (n < 0 || n > 4) return; value = n; }
  else if (kind === 'pace') { if (!PACES[value]) return; }
  else return;
  const inLobby = st.phase === 'lobby';
  if (!inLobby && st.phase !== 'betting' && kind !== 'pace') return;
  const cfgKey = kind === 'cut' ? 'cutMode' : kind === 'pace' ? 'paceKey' : kind;
  if (st.config[cfgKey] === value) return;
  st.config[cfgKey] = value;
  if (inLobby) { mpHostBroadcastLobby(); return; }
  if (kind === 'decks' || kind === 'cut') {
    mpHostNewShoe();
    st.status = 'New shoe — ' + st.config.decks + ' decks · ' + mpCutLabel(st.config.cutMode) + ' cut · running count resets to 0. Place your bets.';
    mpHostBroadcast();
  } else if (kind === 'bots') {
    mpSyncBots(); mpBotsPlaceIfNeeded(); mpHostBroadcast(); mpHostMaybeStart();
  } else {
    mpHostBroadcast();
  }
}

function mpSetupControlsHTML(snap) {
  const st = mp.host;
  const isHost = mp.role === 'host';
  const me = mpMe(snap) || {};
  const cfg = isHost && st ? st.config : (snap.config || { decks: 6, cutMode: 'standard', bots: 0, paceKey: 'realistic' });
  const canEdit = isHost && st && (st.phase === 'lobby' || st.phase === 'betting');
  const dis = canEdit ? '' : ' disabled';
  const humans = snap.players.filter((p) => p.connected && !p.isBot).length;
  const eff = Math.max(0, Math.min(cfg.bots || 0, MP_MAX_PLAYERS - humans));
  let html = '<div class="controls table-setup">';
  html += '<div class="ctrl"><span class="ctrl-label">Shoe</span><div class="seg" data-mp-decks>' +
    [4, 5, 6].map((n) => '<button type="button" data-decks="' + n + '"' + (cfg.decks === n ? ' class="on"' : '') + dis + '>' + n + ' decks</button>').join('') + '</div></div>';
  html += '<div class="ctrl"><span class="ctrl-label">Cut card</span><div class="seg" data-mp-cut>' +
    [['early', 'Early'], ['standard', 'Standard'], ['deep', 'Deep']].map((x) => '<button type="button" data-cut="' + x[0] + '"' + (cfg.cutMode === x[0] ? ' class="on"' : '') + dis + '>' + x[1] + '</button>').join('') + '</div></div>';
  html += '<div class="ctrl"><span class="ctrl-label">Bots</span><div class="seg" data-mp-bots>' +
    [0, 1, 2, 3, 4].map((n) => '<button type="button" data-bots="' + n + '"' + ((cfg.bots || 0) === n ? ' class="on"' : '') + dis + '>' + n + '</button>').join('') + '</div></div>';
  html += '<div class="ctrl"><span class="ctrl-label">Pace</span><div class="seg" data-mp-pace>' +
    ['slow', 'relaxed', 'realistic', 'brisk', 'fast'].map((k) => '<button type="button" data-pace="' + k + '"' + (cfg.paceKey === k ? ' class="on"' : '') + dis + '>' + MP_PACE_LABELS[k] + '</button>').join('') + '</div></div>';
  html += '<div class="ctrl"><span class="ctrl-label">You</span><div class="seg" data-mp-you>' +
    [['play', 'Play'], ['auto', 'Auto']].map((x) => '<button type="button" data-mp-you-mode="' + x[0] + '"' + ((!!me.auto) === (x[0] === 'auto') ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</div></div>';
  html += '</div>';
  if (isHost) {
    html += '<div class="mp-row"><button class="btn ghost small" type="button" data-mp-newshoe' + (st && st.phase === 'betting' ? '' : ' disabled') + '>New shoe</button>' +
      '<span class="mp-config-note">Shuffle a fresh ' + (cfg.decks || 6) + '-deck shoe now — running count resets to 0.</span></div>';
  }
  let note;
  if (isHost) {
    note = (canEdit ? 'Changes apply immediately. ' : 'Shoe, cut card and bots can be changed while betting between rounds. ') +
      'Bots fill open seats up to 5 — friends always get a seat first. Bots seated now: ' + eff + '.' +
      (st && st.phase !== 'betting' && st.phase !== 'lobby' ? ' Pace can be changed anytime.' : '');
  } else {
    note = 'Only the host changes shoe, cut card, bots and pace. You can switch your own Play/Auto mode here.';
  }
  html += '<p class="mp-setup-note">' + mpEsc(note) + '</p>';
  return html;
}

function mpApplyNewShoe() {
  if (mp.role !== 'host' || !mp.host || mp.host.phase !== 'betting') return;
  const st = mp.host;
  mpHostNewShoe();
  st.status = 'New shoe — running count resets to 0. Place your bets.';
  mpHostBroadcast();
}

function mpSetAuto(on) {
  if (!window.mpActive) return;
  if (mp.role === 'host') {
    const me = mp.host && mp.host.players.find((p) => p.id === 'h');
    if (me) mpHostSetAuto(me, !!on);
  } else if (mp.role === 'guest') {
    mpGuestSend({ t: 'auto', on: !!on });
  }
}

function mpToggleIron() {
  if (!window.mpActive) return;
  mp.ironman = !mp.ironman;
  mpSaveIronPref(mp.ironman);
  mpUpdateMpBar();
  if (mp.role === 'host' && mp.host) {
    const me = mp.host.players.find((p) => p.id === 'h');
    if (me) me.ironman = mp.ironman;
    if (mp.host.phase !== 'lobby') mpHostBroadcast();
  } else if (mp.role === 'guest') {
    mpGuestSend({ t: 'iron', on: mp.ironman });
  }
}

function mpUpdateMpBar() {
  const ironBtn = $('#mpIronBtn');
  if (ironBtn) {
    ironBtn.textContent = mp.ironman ? 'Iron: On' : 'Iron: Off';
    ironBtn.classList.toggle('on', !!mp.ironman);
    ironBtn.setAttribute('aria-pressed', mp.ironman ? 'true' : 'false');
  }
  const sndBtn = $('#mpSoundBtn');
  if (sndBtn && typeof snd !== 'undefined') {
    sndBtn.textContent = snd.on ? 'Sound: On' : 'Sound: Off';
    sndBtn.setAttribute('aria-pressed', snd.on ? 'true' : 'false');
  }
  const setupBtn = $('#mpSetupBtn');
  const panel = document.querySelector('.table-panel');
  if (setupBtn && panel) {
    const open = panel.classList.contains('setup-open');
    setupBtn.textContent = open ? 'Close setup' : 'Setup';
    setupBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
}

function mpShowLobby() {
  const modal = $('#mpLobbyModal');
  if (modal) modal.hidden = false;
  mpRenderLobby();
}

function mpLobbyMsg(msg, kind) {
  mp.lobbyUI.msg = msg || '';
  mp.lobbyUI.msgKind = kind || '';
  mpRenderLobby();
}

function mpOpenLobby() {
  if (window.mpActive && mp.role !== 'off') return;
  if (typeof tbl !== 'undefined' && tbl.phase !== 'idle' && tbl.phase !== 'over') {
    let ok = true;
    try { ok = window.confirm('Leave your solo table and open the multiplayer lobby?'); } catch (e) { ok = true; }
    if (!ok) return;
  }
  window.mpActive = true;
  mp.role = 'off';
  mp.snap = null;
  mp.feedback = null;
  mp.lobby = null;
  mp.host = null;
  mp.modalKey = '';
  mp.lobbyUI = { screen: 'choose', error: '', msg: '', msgKind: '' };
  mp.uiName = mpSavedName();
  mp.uiCode = '';
  mp.ironman = mpLoadIronPref();
  if (typeof tableSetSetupOpen === 'function') tableSetSetupOpen(false);
  try { tableAbort(); } catch (e) {}
  const roundModal = $('#roundModal');
  if (roundModal) roundModal.hidden = true;
  mpShowLobby();
  if (typeof updateTableUI === 'function') { try { updateTableUI(); } catch (e) {} }
  mpSyncScrollLock();
}

function mpCloseLobbyToSolo() {
  const modal = $('#mpLobbyModal');
  if (modal) modal.hidden = true;
  mpSyncScrollLock();
  window.mpActive = false;
  mp.role = 'off';
  mp.lobbyUI = { screen: 'choose', error: '', msg: '', msgKind: '' };
  try { tableAbort(); } catch (e) {}
  if (typeof updateTableUI === 'function') { try { updateTableUI(); } catch (e) {} }
  if (typeof tableFitLater === 'function') tableFitLater();
}

/* ============================================================
   NETWORK — host & guest setup
   ============================================================ */
function mpSend(conn, msg) {
  try { if (conn && conn.open) conn.send(msg); } catch (e) { /* ignore */ }
}

function mpHostBroadcastLobby() {
  if (mp.role !== 'host' || !mp.host) return;
  mp.lobby = {
    code: mp.code,
    phase: mp.host.phase === 'lobby' ? 'lobby' : 'playing',
    players: mp.host.players.map((p) => ({ id: p.id, name: p.name, isHost: p.isHost, connected: p.connected })),
    config: Object.assign({}, mp.host.config)
  };
  mp.host.players.forEach((p) => { if (p.conn && p.connected) mpSend(p.conn, { t: 'lobby', lobby: mp.lobby }); });
  if (mp.lobbyUI.screen === 'host') mpRenderLobby();
}

function mpNetClose(silent) {
  mp.leaving = true;
  if (mp.host) { try { mp.host.token++; if (mp.host.cpTimer) { clearTimeout(mp.host.cpTimer); mp.host.cpTimer = null; } } catch (e) {} }
  if (mp.role === 'host' && !silent) {
    mp.host && mp.host.players.forEach((p) => {
      if (p.conn) { mpSend(p.conn, { t: 'closed', reason: 'The host closed the room.' }); try { p.conn.close(); } catch (e) {} }
    });
  }
  mp.conns.slice().forEach((c) => { try { c.close(); } catch (e) {} });
  mp.conns = [];
  if (mp.hostConn) { try { mp.hostConn.close(); } catch (e) {} mp.hostConn = null; }
  if (mp.peer) { try { mp.peer.destroy(); } catch (e) {} mp.peer = null; }
}

function mpHostAcceptConn(conn) {
  conn._mpPlayer = null;
  mp.conns.push(conn);
  const cleanup = () => {
    const i = mp.conns.indexOf(conn);
    if (i >= 0) mp.conns.splice(i, 1);
  };
  conn.on('data', (msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (!conn._mpPlayer) {
      if (msg.t !== 'hello') return;
      if (msg.v !== MP_PROTO) { mpSend(conn, { t: 'reject', reason: 'Version mismatch — both players need the same CountLab folder.' }); try { conn.close(); } catch (e) {} cleanup(); return; }
      const st = mp.host;
      if (!st) { try { conn.close(); } catch (e) {} cleanup(); return; }
      if (st.players.filter((x) => x.connected).length >= MP_MAX_PLAYERS) { mpSend(conn, { t: 'reject', reason: 'Room is full (5 players max).' }); try { conn.close(); } catch (e) {} cleanup(); return; }
      const id = 'p' + (++mp.nextPid);
      const fallback = 'Player ' + (st.players.length + 1);
      const p = mpNewPlayer(id, mpSanitizeName(msg.name, fallback), false, conn);
      p.lastSeen = Date.now();
      p.ironman = !!msg.iron;
      conn._mpPlayer = p;
      st.players.push(p);
      // Late join: seat them right away while betting, otherwise queue for next round
      if (st.phase === 'betting') {
        mpAutoPlaceBet(p);
        mpSyncBots();
        mpBotsPlaceIfNeeded();
      } else if (st.phase !== 'lobby') {
        p.queued = true;
      }
      mpSend(conn, { t: 'welcome', id: p.id, code: mp.code, config: Object.assign({}, st.config), phase: st.phase, lobby: mpLobbySnapshot() });
      if (st.phase === 'lobby') mpHostBroadcastLobby();
      else mpHostBroadcast();
      return;
    }
    mpHostOnMessage(conn._mpPlayer, msg);
  });
  conn.on('close', () => {
    cleanup();
    const p = conn._mpPlayer;
    if (!p) return;
    mpHostHandleDisconnect(p);
  });
  conn.on('error', () => { /* close handler cleans up */ });
}

function mpLobbySnapshot() {
  const st = mp.host;
  if (!st) return null;
  return {
    code: mp.code,
    phase: st.phase === 'lobby' ? 'lobby' : 'playing',
    players: st.players.map((p) => ({ id: p.id, name: p.name, isHost: p.isHost, connected: p.connected })),
    config: Object.assign({}, st.config)
  };
}

function mpHostCreate() {
  const nameInput = $('#mpNameInput');
  const name = mpSanitizeName(nameInput ? nameInput.value : mp.uiName, 'Host');
  mp.myName = name;
  mpStoreName(name);
  mp.uiName = name;
  mp.role = 'host';
  mp.myId = 'h';
  mp.leaving = false;
  mp.lobbyUI = { screen: 'host', error: '', msg: 'Creating room…', msgKind: '' };
  mpRenderLobby();
  if (typeof Peer === 'undefined') { mp.lobbyUI.msg = ''; mp.lobbyUI.error = 'PeerJS failed to load (peerjs.min.js is missing from the folder).'; mp.lobbyUI.screen = 'choose'; mpRenderLobby(); return; }
  let attempt = 0;
  const tryCode = () => {
    const code = mpGenCode();
    const id = MP_PREFIX + code;
    let peer;
    try { peer = new Peer(id, { debug: 0 }); } catch (e) { mpLobbyHostCreateError('Could not start the peer connection: ' + (e.message || e)); return; }
    mp.peer = peer;
    let failed = false;
    peer.on('open', () => {
      if (mp.peer !== peer) return;
      mp.code = code;
      mpInitHostState();
      mp.lobbyUI.msg = '';
      mpHostBroadcastLobby();
      mpRenderLobby();
    });
    peer.on('connection', (conn) => { if (mp.peer === peer) mpHostAcceptConn(conn); });
    peer.on('error', (err) => {
      if (mp.peer !== peer) return;
      if (err && err.type === 'unavailable-id' && attempt < 6 && !failed) { attempt++; try { peer.destroy(); } catch (e) {} setTimeout(tryCode, 100); return; }
      failed = true;
      try { peer.destroy(); } catch (e) {}
      mp.peer = null;
      mpLobbyHostCreateError(mpPeerErrText(err));
    });
    peer.on('disconnected', () => { if (mp.role === 'host' && mp.peer === peer) { try { peer.reconnect(); } catch (e) {} } });
  };
  tryCode();
}

function mpLobbyHostCreateError(msg) {
  mp.role = 'off';
  mp.peer = null;
  mp.code = '';
  mp.host = null;
  mp.lobbyUI = { screen: 'choose', error: msg, msg: '', msgKind: '' };
  window.mpActive = true;
  mpRenderLobby();
}

function mpGuestJoin() {
  const codeInput = $('#mpCodeInput');
  const code = mpFriendCode(codeInput ? codeInput.value : mp.uiCode);
  const nameInput = $('#mpNameInput');
  const name = mpSanitizeName(nameInput ? nameInput.value : mp.uiName, 'Guest');
  mp.uiCode = code;
  mp.uiName = name;
  if (code.length !== 4) {
    mp.lobbyUI.error = 'Enter the 4-character room code from the host.';
    mpRenderLobby();
    return;
  }
  mpStoreName(name);
  if (typeof Peer === 'undefined') {
    mp.lobbyUI.error = 'PeerJS failed to load (peerjs.min.js is missing from the folder).';
    mpRenderLobby();
    return;
  }
  mpNetClose(true);
  mp.role = 'guest';
  mp.myId = '';
  mp.myName = name;
  mp.code = code;
  mp.lastHostMsg = Date.now();
  mp.leaving = false;
  mp.hostConn = null;
  mp.feedback = null;
  mp.snap = null;
  mp.lobbyUI = { screen: 'connecting', error: '', msg: '', msgKind: '' };
  mpRenderLobby();
  let settled = false;
  let peer;
  try { peer = new Peer({ debug: 0 }); } catch (e) { mpGuestJoinFail('Could not start the peer connection: ' + (e.message || e)); return; }
  mp.peer = peer;
  const fail = (msg) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    try { if (mp.peer === peer) peer.destroy(); } catch (e) {}
    if (mp.peer === peer) mp.peer = null;
    if (mp.hostConn) { try { mp.hostConn.close(); } catch (e) {} mp.hostConn = null; }
    if (mp.role === 'guest') mp.role = 'off';
    mp.lobbyUI = { screen: 'choose', error: msg, msg: '', msgKind: '' };
    mpRenderLobby();
  };
  const timer = setTimeout(() => fail('Could not reach room ' + code + '. Check the code and that the host still has the lobby open.'), 14000);
  peer.on('open', () => {
    if (mp.peer !== peer) return;
    let conn;
    try { conn = peer.connect(MP_PREFIX + code, { reliable: true }); } catch (e) { fail('Could not connect to room ' + code + '.'); return; }
    mp.hostConn = conn;
    conn.on('open', () => { mpSend(conn, { t: 'hello', name: mp.myName, v: MP_PROTO, iron: !!mp.ironman }); });
    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (!settled) {
        if (msg.t === 'welcome') { settled = true; clearTimeout(timer); }
        else if (msg.t === 'reject') { fail(msg.reason || 'Could not join that room.'); return; }
        else if (msg.t === 'closed') { fail(msg.reason || 'The room closed.'); return; }
        else return;
      }
      mpOnHostMessage(msg);
    });
    conn.on('close', () => {
      if (mp.leaving) return;
      if (!settled) { fail('Could not connect to room ' + code + '. Check the code and try again.'); return; }
      if (mp.role === 'guest') mpNotifyHostLeft('The host closed the room.');
    });
    conn.on('error', () => { if (!settled) fail('Connection error — check the room code and try again.'); });
  });
  peer.on('error', (err) => {
    if (mp.peer !== peer) return;
    if (err && err.type === 'peer-unavailable') fail('No room found with code ' + code + '. Check the code, or ask the host to make sure the lobby is still open.');
    else fail('Connection problem: ' + mpPeerErrText(err));
  });
  peer.on('disconnected', () => { if (mp.role === 'guest' && mp.peer === peer) { try { peer.reconnect(); } catch (e) {} } });
}

function mpGuestLeave() {
  mp.leaving = true;
  mpNetClose(true);
  mp.role = 'off';
  const modal = $('#mpLobbyModal'); if (modal) modal.hidden = true;
  mpReturnToSolo();
}

function mpCancelJoin() {
  mp.leaving = true;
  mpNetClose(true);
  mp.role = 'off';
  mp.lobbyUI = { screen: 'choose', error: '', msg: '', msgKind: '' };
  mpRenderLobby();
}

/* ============================================================
   HOST — game state + engine
   ============================================================ */
function mpNewPlayer(id, name, isHost, conn) {
  return {
    id: id, name: name, isHost: !!isHost, conn: conn || null,
    isBot: false, ironman: false, auto: false,
    connected: true, queued: false, backedOff: false,
    bankroll: START_BANKROLL, bet: 0, lastBet: MIN_BET, baseBet: 0, ready: false,
    stats: { rounds: 0, correct: 0, estRounds: 0, estGood: 0, streak: 0 },
    heat: 0, heatDelta: 0, heatWhy: '', maxHeat: 0,
    hands: [], activeHand: 0, lastNet: 0, betTC: 0,
    submitted: false, feedback: null, continueReady: false,
    lastSeen: Date.now()
  };
}

function mpInitHostState() {
  const hostName = mp.myName || 'Host';
  const hostP = mpNewPlayer('h', hostName, true, null);
  hostP.ironman = !!mp.ironman;
  const soloDecks = (typeof tbl !== 'undefined' && [4, 5, 6].indexOf(tbl.decks) >= 0) ? tbl.decks : 6;
  const soloPace = (typeof tbl !== 'undefined' && PACES[tbl.paceKey]) ? tbl.paceKey : 'realistic';
  const soloCut = (typeof tbl !== 'undefined' && ['early', 'standard', 'deep'].indexOf(tbl.cutMode) >= 0) ? tbl.cutMode : 'standard';
  mp.host = {
    phase: 'lobby', round: 0, rev: 0, token: 0, starting: false,
    config: { decks: soloDecks, paceKey: soloPace, cutMode: soloCut, bots: 0 },
    players: [hostP],
    shoe: [], cut: 0, rc: 0, lows: 0, highs: 0, discard: 0, roundLog: [],
    dealer: { cards: [], hidden: false, hiddenIndex: 1, revealed: false, bj: false },
    roundActive: [], turn: null, status: '', waitAction: null
  };
  mp.nextPid = 0;
  mp.lobby = mpLobbySnapshot();
}

function mpHostNewShoe() {
  const st = mp.host;
  const decks = st.config.decks;
  const total = decks * 52;
  st.shoe = shuffle(buildDeck(decks));
  st.cut = mpCutCards(decks, st.config.cutMode || 'standard');
  st.discard = 0;
  st.rc = 0;
  st.lows = 0;
  st.highs = 0;
  st.roundLog = [];
  st.dealer = { cards: [], hidden: false, hiddenIndex: 1, revealed: false, bj: false };
  return total;
}

/* Seat host-selected bots in any seats friends haven't taken (5 seats total; friends always
   get priority, so joining friends simply reduces the bot count). */
function mpSyncBots() {
  const st = mp.host;
  if (!st || st.phase === 'lobby') return;
  const humans = st.players.filter((p) => !p.isBot && p.connected).length;
  const want = Math.max(0, Math.min(st.config.bots || 0, MP_MAX_PLAYERS - humans));
  let bots = st.players.filter((p) => p.isBot);
  if (bots.length > want) {
    const drop = bots.slice(want).map((b) => b.id);
    st.players = st.players.filter((p) => !(p.isBot && drop.indexOf(p.id) >= 0));
    bots = bots.slice(0, want);
  }
  for (let i = bots.length; i < want; i++) {
    const id = 'b' + (i + 1);
    if (st.players.some((p) => p.id === id)) continue;
    const bp = mpNewPlayer(id, 'Bot ' + (i + 1), false, null);
    bp.isBot = true;
    bp.auto = true;
    st.players.push(bp);
  }
}

function mpBotBet(p) {
  if (!p) return;
  if (p.bankroll < MIN_BET - 1e-9) p.bankroll += START_BANKROLL;
  const pool = BOT_BETS.filter((v) => v <= p.bankroll + 1e-9);
  let want = pool.length ? pool[randInt(pool.length)] : 0;
  if (want > p.bankroll) want = 0;
  if (want >= MIN_BET) { p.bet = want; p.bankroll -= want; }
  else p.bet = 0;
  p.ready = p.bet >= MIN_BET - 1e-9;
  p.lastBet = p.bet || MIN_BET;
}

function mpBotsPlaceIfNeeded() {
  const st = mp.host;
  if (!st || st.phase !== 'betting') return;
  st.players.forEach((p) => { if (p.isBot && !p.ready && p.bet === 0) mpBotBet(p); });
}

function mpHostEnterBetting() {
  const st = mp.host;
  st.token++;
  st.phase = 'betting';
  st.turn = null;
  st.waitAction = null;
  st.roundActive = [];
  st.dealer = { cards: [], hidden: false, hiddenIndex: 1, revealed: false, bj: false };
  /* drop humans who left during the round; keep bots and re-balance them around friends */
  st.players = st.players.filter((p) => p.isBot || p.isHost || p.connected);
  st.players.forEach((p) => { if (!p.isBot) p.queued = false; });
  const shoeNote = (!st.shoe.length || st.shoe.length <= st.cut);
  if (shoeNote) mpHostNewShoe();
  mpSyncBots();
  st.players.forEach((p) => {
    p.hands = []; p.activeHand = 0; p.submitted = false; p.feedback = null;
    p.continueReady = false; p.lastNet = 0; p.bet = 0; p.ready = false;
    if (p.isBot) mpBotBet(p);
    else if (p.connected && !p.backedOff) mpAutoPlaceBet(p);
  });
  st.status = shoeNote ? 'New shoe — running count resets to 0. Place your bets, then press Deal.' : 'Place your bets, then press Deal.';
  mpHostBroadcast();
}

function mpAutoPlaceBet(p) {
  if (!p || p.backedOff) { if (p) p.bet = 0; return; }
  if (p.bankroll < MIN_BET - 1e-9) p.bankroll += START_BANKROLL;
  let want = Math.min(p.lastBet || MIN_BET, Math.floor(p.bankroll));
  want = Math.floor(want / 5) * 5;
  if (want < MIN_BET) want = Math.min(MIN_BET, Math.floor(p.bankroll));
  if (want >= MIN_BET) { p.bet = want; p.bankroll -= want; }
  else p.bet = 0;
}

function mpHostStartTable() {
  if (mp.role !== 'host' || !mp.host || mp.host.phase !== 'lobby') return;
  mp.lobbyUI.msg = '';
  if (typeof tableSetSetupOpen === 'function') tableSetSetupOpen(false);
  const modal = $('#mpLobbyModal'); if (modal) modal.hidden = true;
  mpSyncScrollLock();
  mpEnterGameUI();
  mpHostEnterBetting();
}

function mpHostBetAction(p, act, v) {
  const st = mp.host;
  if (!st || st.phase !== 'betting' || !p || !p.connected || p.queued || p.backedOff || p.ready) return;
  if (act === 'chip') {
    const amt = +v;
    if ([10, 25, 50, 100].indexOf(amt) < 0) return;
    if (p.bankroll + 1e-9 < amt) return;
    p.bankroll -= amt;
    p.bet += amt;
    mpHostBroadcast();
  } else if (act === 'clear') {
    p.bankroll += p.bet;
    p.bet = 0;
    mpHostBroadcast();
  } else if (act === 'ready') {
    if (p.bet < MIN_BET - 1e-9) return;
    p.ready = true;
    p.lastBet = p.bet;
    mpHostBroadcast();
    mpHostMaybeStart();
  }
}

function mpHostMaybeStart() {
  const st = mp.host;
  if (!st || st.phase !== 'betting' || st.starting) return;
  const active = st.players.filter((p) => p.connected && !p.queued && !p.backedOff);
  if (!active.length) return;
  if (active.every((p) => p.ready && p.bet >= MIN_BET - 1e-9)) mpHostStartRound();
}

function mpDrawCard() {
  const st = mp.host;
  if (!st.shoe.length) mpHostNewShoe();
  return st.shoe.pop();
}

function mpLogCard(card, tag) {
  const st = mp.host;
  st.roundLog.push({ r: card.r, s: card.s, red: !!card.red, v: card.v, rc: st.rc, tag: tag || 'Card' });
  st.rc += card.v;
  if (card.v > 0) st.lows = (st.lows || 0) + 1;
  else if (card.v < 0) st.highs = (st.highs || 0) + 1;
  // keep rc snapshot inside log AFTER applying card (so each row shows the running count after it)
  st.roundLog[st.roundLog.length - 1].rc = st.rc;
}

function mpHostBroadcast() {
  if (mp.role !== 'host' || !mp.host) return;
  const snap = mpMakeSnap();
  mp.snap = snap;
  mp.host.players.forEach((p) => { if (p.conn && p.connected) mpSend(p.conn, { t: 'snap', snap: snap }); });
  mpRender(snap);
}

function mpMakeSnap() {
  const st = mp.host;
  return {
    rev: ++st.rev,
    phase: st.phase,
    round: st.round,
    code: mp.code,
    config: Object.assign({}, st.config),
    players: st.players.map((p) => ({
      id: p.id, name: p.name, isHost: p.isHost, isBot: !!p.isBot, auto: !!p.auto,
      connected: p.connected, queued: p.queued, backedOff: p.backedOff,
      inRound: st.roundActive.indexOf(p.id) >= 0,
      bankroll: p.bankroll, bet: p.bet, ready: p.ready, lastNet: p.lastNet,
      stats: Object.assign({}, p.stats),
      heat: p.heat, heatDelta: p.heatDelta, heatWhy: p.heatWhy,
      iron: p.ironman ? {
        rc: st.rc,
        decksLeft: Math.max(0.25, st.shoe.length / 52),
        decks: st.config.decks,
        lows: st.lows || 0,
        highs: st.highs || 0
      } : null,
      hands: p.hands.map((h) => ({
        cards: h.cards.map((c) => ({ r: c.r, s: c.s, red: !!c.red, v: c.v })),
        wager: h.wager, doubled: !!h.doubled, done: !!h.done, bust: !!h.bust, bj: !!h.bj,
        fromSplit: !!h.fromSplit, result: h.result || '', cls: h.cls || ''
      })),
      submitted: !!p.submitted, continueReady: !!p.continueReady
    })),
    dealer: {
      cards: st.dealer.cards.map((c, i) => (c && !(st.dealer.hidden && i === st.dealer.hiddenIndex && !st.dealer.revealed)) ? { r: c.r, s: c.s, red: !!c.red, v: c.v } : null),
      holeHidden: !!st.dealer.hidden && !st.dealer.revealed,
      revealed: !!st.dealer.revealed,
      bj: !!st.dealer.bj
    },
    shoeCards: st.shoe.length,
    shoeTotal: st.config.decks * 52,
    cut: st.cut,
    turn: st.turn ? { playerId: st.turn.playerId, handIndex: st.turn.handIndex, legal: st.turn.legal ? Object.assign({}, st.turn.legal) : null } : null,
    status: st.status
  };
}

function mpCanDouble(p, h) {
  if (!h || h.done || h.doubled || h.fromSplitAce) return false;
  if (h.cards.length !== 2) return false;
  if (handValue(h.cards).total >= 21) return false;
  if (p.bankroll + 1e-9 < h.wager) return false;
  return true;
}
function mpCanSplit(p, h) {
  if (!h || h.done || h.fromSplitAce) return false;
  if (h.cards.length !== 2) return false;
  if (upValue(h.cards[0]) !== upValue(h.cards[1])) return false;
  if (p.hands.length >= MAX_HANDS) return false;
  if (p.bankroll + 1e-9 < h.wager) return false;
  return true;
}
function mpLegalFor(p, h) {
  const v = handValue(h.cards);
  return { hit: !h.done && v.total < 21, stand: !h.done, double: mpCanDouble(p, h), split: mpCanSplit(p, h) };
}
function mpAutoAction(p, h, upCard) {
  if (!h || !h.cards.length || !upCard) return 'stand';
  const canDouble = mpCanDouble(p, h);
  if (mpCanSplit(p, h) && h.cards.length === 2) {
    const r1 = h.cards[0].r, r2 = h.cards[1].r;
    const pv = upValue(h.cards[0]);
    const upv = upValue(upCard);
    const isAces = r1 === 'A' && r2 === 'A';
    const isTens = isTenCard(r1) && isTenCard(r2);
    if (isAces) return 'split';
    if (!isTens) {
      let split = false;
      if (pv === 9) split = upv !== 7 && upv !== 10 && upv !== 11;
      else if (pv === 8) split = true;
      else if (pv === 7) split = upv <= 7;
      else if (pv === 6) split = upv <= 6;
      else if (pv === 4) split = upv === 5 || upv === 6;
      else if (pv === 3 || pv === 2) split = upv <= 7;
      if (split) return 'split';
    }
  }
  const adv = basicTotalAdvice(h.cards, upCard, canDouble);
  return adv.action;
}

async function mpHostStartRound() {
  const st = mp.host;
  if (!st || st.phase !== 'betting') return;
  const active = st.players.filter((p) => p.connected && !p.queued && !p.backedOff && p.bet >= MIN_BET - 1e-9);
  if (!active.length) return;
  const tok = ++st.token;
  st.phase = 'dealing';
  st.turn = null;
  st.waitAction = null;
  const needShoe = (!st.shoe.length || st.shoe.length <= st.cut);
  st.players.forEach((p) => { p.ready = false; p.submitted = false; p.feedback = null; p.continueReady = false; });
  st.roundActive = active.map((p) => p.id);
  st.status = needShoe ? 'Shuffling a fresh shoe — running count resets to 0…' : 'Dealing…';
  mpHostBroadcast();
  if (needShoe) {
    mpHostNewShoe();
    const pace = mpPaceCfg(st.config.paceKey);
    if (!(await mpSleep(Math.max(700, Math.round(pace.shuffle * 0.55)))) || !mpAlive(tok)) return;
  }
  st.round++;
  st.roundLog = [];
  st.dealer = { cards: [], hidden: false, hiddenIndex: 1, revealed: false, bj: false };
  const leftDecks = Math.max(0.25, st.shoe.length / 52);
  active.forEach((p) => {
    p.baseBet = p.bet;
    p.lastBet = p.bet;
    p.lastNet = 0;
    p.betTC = tcWhole(st.rc, leftDecks);
    p.hands = [{
      cards: [], wager: p.baseBet, doubled: false, done: false, bust: false, bj: false,
      fromSplit: false, fromSplitAce: false, result: '', cls: '', payout: 0
    }];
    p.activeHand = 0;
  });
  st.status = 'Dealing…';
  mpHostBroadcast();
  const pace = mpPaceCfg(st.config.paceKey);
  const dealMs = pace.deal;
  const dealTo = async (p, h, tag) => {
    const c = mpDrawCard();
    h.cards.push(c);
    mpLogCard(c, tag);
    mpHostBroadcast();
  };
  for (const p of active) {
    await dealTo(p, p.hands[0], p.name);
    if (!(await mpSleep(dealMs)) || !mpAlive(tok)) return;
  }
  const up = mpDrawCard();
  st.dealer.cards[0] = up;
  mpLogCard(up, 'Dealer up');
  mpHostBroadcast();
  if (!(await mpSleep(dealMs)) || !mpAlive(tok)) return;
  for (const p of active) {
    await dealTo(p, p.hands[0], p.name);
    if (!(await mpSleep(dealMs)) || !mpAlive(tok)) return;
  }
  const hole = mpDrawCard();
  st.dealer.cards[1] = hole;
  st.dealer.hidden = true;
  st.dealer.hiddenIndex = 1;
  mpLogCard(hole, 'Dealer hole');
  mpHostBroadcast();
  if (!(await mpSleep(Math.round(dealMs * 0.9))) || !mpAlive(tok)) return;

  /* naturals */
  active.forEach((p) => {
    const h = p.hands[0];
    if (handValue(h.cards).total === 21) { h.bj = true; h.done = true; }
  });
  /* dealer peek on Ace / ten */
  if (up.r === 'A' || isTenCard(up.r)) {
    if (handValue([up, hole]).total === 21) {
      st.dealer.bj = true;
      st.dealer.revealed = true;
      st.phase = 'dealer';
      st.status = 'Dealer has blackjack.';
      mpHostBroadcast();
      if (!(await mpSleep(pace.reveal)) || !mpAlive(tok)) return;
      await mpHostSettle(tok);
      return;
    }
  }
  await mpHostRunTurns(active, tok);
}

function mpHostWaitAction(p, hi, tok) {
  const st = mp.host;
  return new Promise((resolve) => {
    let done = false;
    const finish = (act) => {
      if (done) return;
      done = true;
      if (st.waitAction && st.waitAction.playerId === p.id && st.waitAction.handIndex === hi) {
        clearTimeout(st.waitAction.timer);
        st.waitAction = null;
      }
      resolve(act);
    };
    const timer = setTimeout(() => {
      if (mp.role === 'host' && st.phase === 'playing' && st.waitAction && st.waitAction.playerId === p.id && st.waitAction.handIndex === hi) {
        finish('auto');
      }
    }, 30000);
    st.waitAction = { playerId: p.id, handIndex: hi, tok: tok, timer: timer, resolve: finish };
  });
}

function mpResolveAction(playerId, act) {
  const st = mp.host;
  if (!st || !st.waitAction || st.waitAction.playerId !== playerId) return;
  if (['hit', 'stand', 'double', 'split'].indexOf(act) < 0) return;
  const w = st.waitAction;
  const p = st.players.find((x) => x.id === playerId);
  const h = p && p.hands[w.handIndex];
  if (p && h && w.handIndex === p.activeHand) {
    const legal = mpLegalFor(p, h);
    if (act === 'double' && !legal.double) return;
    if (act === 'split' && !legal.split) return;
    if (act === 'hit' && !legal.hit) return;
  }
  w.resolve(act);
}

async function mpHostApplyAction(p, hi, act, tok) {
  const st = mp.host;
  const h = p.hands[hi];
  if (!h) return;
  const pace = mpPaceCfg(st.config.paceKey);
  const legal = mpLegalFor(p, h);
  st.turn = null;
  if (act === 'hit' && legal.hit) {
    const c = mpDrawCard();
    h.cards.push(c);
    mpLogCard(c, p.name + (p.hands.length > 1 ? ' #' + (hi + 1) : ''));
    const v = handValue(h.cards);
    if (v.total >= 21) { h.done = true; h.bust = v.total > 21; }
    st.status = p.name + ' hits.';
    mpHostBroadcast();
    if (!(await mpSleep(pace.hit)) || !mpAlive(tok)) return;
  } else if (act === 'double' && legal.double) {
    p.bankroll -= h.wager;
    h.doubled = true;
    h.wager *= 2;
    const c = mpDrawCard();
    h.cards.push(c);
    mpLogCard(c, p.name + ' double');
    h.done = true;
    h.bust = handValue(h.cards).total > 21;
    st.status = p.name + ' doubles.';
    mpHostBroadcast();
    if (!(await mpSleep(pace.hit)) || !mpAlive(tok)) return;
  } else if (act === 'split' && legal.split) {
    p.bankroll -= h.wager;
    const c1 = h.cards[0], c2 = h.cards[1];
    const isAces = upValue(c1) === 11;
    h.cards = [c1];
    h.fromSplit = true;
    h.fromSplitAce = isAces;
    const nh = {
      cards: [c2], wager: h.wager, doubled: false, done: false, bust: false, bj: false,
      fromSplit: true, fromSplitAce: isAces, result: '', cls: '', payout: 0
    };
    p.hands.splice(hi + 1, 0, nh);
    st.status = p.name + ' splits.';
    mpHostBroadcast();
    if (!(await mpSleep(Math.round(pace.deal * 0.7))) || !mpAlive(tok)) return;
    let c = mpDrawCard();
    h.cards.push(c);
    mpLogCard(c, p.name + ' split');
    if (isAces) { h.done = true; } else {
      const v = handValue(h.cards);
      if (v.total >= 21) { h.done = true; h.bust = v.total > 21; }
    }
    mpHostBroadcast();
    if (!(await mpSleep(pace.deal)) || !mpAlive(tok)) return;
    c = mpDrawCard();
    nh.cards.push(c);
    mpLogCard(c, p.name + ' split');
    if (isAces) { nh.done = true; } else {
      const v2 = handValue(nh.cards);
      if (v2.total >= 21) { nh.done = true; nh.bust = v2.total > 21; }
    }
    mpHostBroadcast();
    if (!(await mpSleep(Math.round(pace.hit * 0.8))) || !mpAlive(tok)) return;
  } else {
    h.done = true;
    st.status = p.name + ' stands' + (handValue(h.cards).total > 21 ? ' (bust).' : '.');
    mpHostBroadcast();
    if (!(await mpSleep(Math.round(pace.hit * 0.45))) || !mpAlive(tok)) return;
  }
}

async function mpHostRunTurns(active, tok) {
  const st = mp.host;
  const pace = mpPaceCfg(st.config.paceKey);
  st.phase = 'playing';
  for (const p of active) {
    if (!mpAlive(tok)) return;
    let hi = 0;
    while (hi < p.hands.length) {
      const h = p.hands[hi];
      p.activeHand = hi;
      if (!mpAlive(tok)) return;
      if (h.done || h.bj) { hi++; continue; }
      const v = handValue(h.cards);
      if (v.total >= 21) { h.done = true; h.bust = v.total > 21; hi++; continue; }
      if (h.fromSplitAce) { h.done = true; hi++; continue; }
      if (p.isBot || p.auto) {
        st.turn = null;
        st.status = p.isBot ? p.name + ' is thinking…' : p.name + ' is on Auto — basic strategy plays the hand.';
        mpHostBroadcast();
        const think = Math.max(260, Math.round(pace.think * (p.isBot ? (0.4 + Math.random() * 0.35) : 0.55)));
        if (!(await mpSleep(think)) || !mpAlive(tok)) return;
        const autoAct = mpAutoAction(p, h, st.dealer.cards[0]);
        await mpHostApplyAction(p, hi, autoAct, tok);
        if (!mpAlive(tok)) return;
        if (autoAct === 'split' && p.hands[hi] && p.hands[hi].done) hi++;
        continue;
      }
      if (!p.connected) {
        st.turn = null;
        st.status = p.name + ' is away — basic strategy plays the hand.';
        mpHostBroadcast();
        if (!(await mpSleep(Math.max(350, Math.round(pace.think * 0.5)))) || !mpAlive(tok)) return;
        const act = mpAutoAction(p, h, st.dealer.cards[0]);
        await mpHostApplyAction(p, hi, act, tok);
        if (!mpAlive(tok)) return;
        if (act === 'split' && p.hands[hi] && p.hands[hi].done) hi++;
        continue;
      }
      const legal = mpLegalFor(p, h);
      st.turn = { playerId: p.id, handIndex: hi, legal: legal };
      st.status = p.isHost ? 'Your move.' : 'Waiting for ' + p.name + '…';
      mpHostBroadcast();
      const act = await mpHostWaitAction(p, hi, tok);
      if (!mpAlive(tok)) return;
      let realAct = act;
      if (act === 'auto') {
        st.status = p.auto ? p.name + ' is on Auto — basic strategy plays the hand.' : p.name + ' timed out — basic strategy plays the hand.';
        mpHostBroadcast();
        realAct = mpAutoAction(p, h, st.dealer.cards[0]);
      }
      await mpHostApplyAction(p, hi, realAct, tok);
      if (!mpAlive(tok)) return;
      if (realAct === 'split') {
        /* stay on the original hand; it may need more hits, otherwise the loop advances */
        if (p.hands[hi] && p.hands[hi].done) hi++;
      }
      /* hit/stand/double loop condition re-checks h.done on the next pass */
    }
    p.activeHand = 0;
  }
  st.turn = null;
  if (!mpAlive(tok)) return;
  await mpHostDealerTurn(tok);
}

async function mpHostDealerTurn(tok) {
  const st = mp.host;
  const pace = mpPaceCfg(st.config.paceKey);
  st.phase = 'dealer';
  st.turn = null;
  if (st.dealer.hidden) {
    st.dealer.revealed = true;
    st.status = 'Dealer reveals the hole card…';
    mpHostBroadcast();
    if (!(await mpSleep(pace.reveal)) || !mpAlive(tok)) return;
  }
  const dTotal = handValue(st.dealer.cards);
  const dealerBJ = st.dealer.cards.length === 2 && dTotal.total === 21;
  if (dealerBJ) st.dealer.bj = true;
  const hasLive = st.roundActive.some((id) => {
    const p = st.players.find((x) => x.id === id);
    return p && p.hands.some((h) => !h.bust && !h.bj && handValue(h.cards).total <= 21);
  });
  if (hasLive) {
    while (handValue(st.dealer.cards).total < 17) {
      const c = mpDrawCard();
      st.dealer.cards.push(c);
      mpLogCard(c, 'Dealer hit');
      st.status = 'Dealer draws ' + c.r + '…';
      mpHostBroadcast();
      if (!(await mpSleep(pace.hit)) || !mpAlive(tok)) return;
    }
  }
  await mpHostSettle(tok);
}

function mpUpdateHeat(p) {
  const tc = p.betTC || 0;
  const bet = Math.max(MIN_BET, p.baseBet || MIN_BET);
  const units = Math.max(1, Math.round(bet / UNIT));
  let delta, why;
  if (units <= 2) {
    delta = tc < 1 ? -5 : -2;
    why = tc < 1 ? 'minimum action at a low count — you look like a tourist' : 'small bet at a high count — leaving money on the table, but it keeps you cool';
  } else if (units <= 4) {
    if (tc >= 2) { delta = 1.5; why = 'above-minimum bet at a high count — the floor glances over'; }
    else if (tc < 1) { delta = -3; why = 'small spread at a low count — nothing to see here'; }
    else { delta = 0; why = 'modest bet with no big edge — the floor ignores it'; }
  } else {
    delta = Math.min(8, units - 3);
    if (tc >= 2) {
      delta += Math.round((tc - 1) * 2.5 * 10) / 10;
      if (tc >= 3) { delta += 4; why = 'big bet at a very high count — classic counter tell'; }
      else why = 'big bet at a high count — the pit notices';
    } else if (tc < 1) {
      delta += 1;
      why = 'big bet at a low count — looks like a clueless progression';
    } else why = 'big bet without much edge — floor is watching';
    delta = Math.min(35, Math.round(delta * 10) / 10);
  }
  p.heat = Math.max(0, Math.min(100, Math.round((p.heat + delta) * 10) / 10));
  if (p.heat > p.maxHeat) p.maxHeat = p.heat;
  p.heatDelta = delta;
  p.heatWhy = why;
  if (p.heat >= 100) p.backedOff = true;
}

async function mpHostSettle(tok) {
  const st = mp.host;
  const pace = mpPaceCfg(st.config.paceKey);
  st.phase = 'settle';
  st.turn = null;
  const dTotal = handValue(st.dealer.cards);
  const dealerBJ = st.dealer.cards.length === 2 && dTotal.total === 21;
  st.roundActive.forEach((id) => {
    const p = st.players.find((x) => x.id === id);
    if (!p) return;
    let net = 0;
    p.hands.forEach((h) => {
      const v = handValue(h.cards);
      const w = h.wager;
      let payout = 0, result = '', cls = '';
      if (h.bust || v.total > 21) { h.bust = true; result = 'LOSE'; cls = 'lose'; payout = 0; }
      else if (h.bj) {
        if (dealerBJ) { result = 'PUSH'; cls = 'push'; payout = w; }
        else { result = 'BLACKJACK'; cls = 'bj'; payout = w * 2.5; }
      } else if (dealerBJ) { result = 'LOSE'; cls = 'lose'; payout = 0; }
      else if (dTotal.total > 21) { result = 'WIN'; cls = 'win'; payout = w * 2; }
      else if (v.total > dTotal.total) { result = 'WIN'; cls = 'win'; payout = w * 2; }
      else if (v.total === dTotal.total) { result = 'PUSH'; cls = 'push'; payout = w; }
      else { result = 'LOSE'; cls = 'lose'; payout = 0; }
      h.result = result; h.cls = cls; h.payout = payout;
      net += payout - w;
      p.bankroll += payout;
    });
    p.lastNet = Math.round(net * 100) / 100;
    if (!p.isBot) mpUpdateHeat(p);
  });
  st.status = dTotal.total > 21 ? 'Dealer busts — hands settled.' : (dealerBJ ? 'Dealer blackjack — hands settled.' : 'Dealer stands on ' + dTotal.total + ' — hands settled.');
  mpHostBroadcast();
  if (!(await mpSleep(pace.settle)) || !mpAlive(tok)) return;
  mpHostCheckpoint();
}

function mpHostCheckpoint() {
  const st = mp.host;
  st.phase = 'checkpoint';
  st.turn = null;
  st.roundActive.forEach((id) => {
    const p = st.players.find((x) => x.id === id);
    if (!p) return;
    p.submitted = p.isBot || !p.connected;
    p.continueReady = false;
    p.feedback = null;
  });
  st.status = 'Count the shoe — enter the running count and your tray read.';
  mpHostBroadcast();
  const anyHuman = st.roundActive.some((id) => {
    const p = st.players.find((x) => x.id === id);
    return p && !p.isBot && p.connected;
  });
  if (!anyHuman) {
    /* only bots at the table — settle and roll straight into the next round */
    if (st.cpTimer) { clearTimeout(st.cpTimer); st.cpTimer = null; }
    if (!st.humanlessTimer) {
      st.humanlessTimer = setTimeout(() => {
        st.humanlessTimer = null;
        if (mp.role === 'host' && mp.host === st && st.phase === 'checkpoint' && st.roundActive.every((id) => { const p = st.players.find((x) => x.id === id); return !p || p.isBot || !p.connected; })) {
          mpHostEnterFeedback();
          setTimeout(() => { if (mp.role === 'host' && mp.host === st && st.phase === 'feedback') mpHostEnterBetting(); }, 1600);
        }
      }, 1200);
    }
    return;
  }
  if (st.cpTimer) clearTimeout(st.cpTimer);
  st.cpTimer = setTimeout(() => {
    if (mp.role !== 'host' || !mp.host || st.phase !== 'checkpoint') return;
    st.roundActive.forEach((id) => {
      const p = st.players.find((x) => x.id === id);
      if (!p || p.submitted) return;
      p.submitted = true;
      p.feedback = mpHostGrade(p, 0, 1, true);
      if (p.isHost) mp.feedback = p.feedback;
      else if (p.conn && p.connected) mpSend(p.conn, { t: 'feedback', data: p.feedback });
    });
    const act = st.players.filter((x) => st.roundActive.indexOf(x.id) >= 0);
    if (act.every((x) => x.submitted || !x.connected)) mpHostEnterFeedback();
    else mpHostBroadcast();
  }, 60000);
}

function mpHostGrade(p, rc, est, skip) {
  const st = mp.host;
  const actualLeft = Math.max(0.5, st.shoe.length / 52);
  const decks = st.config.decks;
  const estC = Math.max(1, Math.min(decks, Math.round(+est || 1)));
  let countOk = false, trayGood = false;
  if (!skip) {
    countOk = rc === st.rc;
    trayGood = Math.abs(estC - actualLeft) <= 0.5 + 1e-9;
    p.stats.rounds++;
    if (countOk) { p.stats.correct++; p.stats.streak++; } else p.stats.streak = 0;
    p.stats.estRounds++;
    if (trayGood) p.stats.estGood++;
  }
  const tc = tcWhole(st.rc, actualLeft);
  const adv = betAdvice(tc);
  return {
    round: st.round,
    skip: !!skip,
    countOk: countOk,
    userRc: skip ? null : rc,
    actualRc: st.rc,
    startRc: st.rc - st.roundLog.reduce((s, c) => s + c.v, 0),
    est: estC,
    actualLeft: Math.round(actualLeft * 10) / 10,
    trayGood: trayGood,
    trayOff: Math.round(Math.abs(estC - actualLeft) * 10) / 10,
    tc: tc,
    rawTc: tcRaw1(st.rc, actualLeft),
    myTc: skip ? null : tcWhole(rc, estC),
    bet: adv.bet,
    units: adv.units,
    ins: adv.ins,
    edge: edgeTxt(tc),
    heat: p.heat,
    heatDelta: p.heatDelta,
    heatWhy: p.heatWhy,
    net: p.lastNet,
    decks: decks,
    log: st.roundLog.map((c) => ({ r: c.r, s: c.s, red: !!c.red, v: c.v, rc: c.rc, tag: c.tag }))
  };
}

function mpHostSubmit(playerId, data) {
  const st = mp.host;
  if (!st || st.phase !== 'checkpoint') return;
  const p = st.players.find((x) => x.id === playerId);
  if (!p || p.submitted || st.roundActive.indexOf(p.id) < 0) return;
  const skip = !!data.skip;
  let rc = 0;
  if (!skip) {
    rc = parseIntLoose(data.rc);
    if (Number.isNaN(rc)) return;
  }
  const est = Math.max(1, Math.min(st.config.decks, Math.round(+data.est || 1)));
  const fb = mpHostGrade(p, rc, est, skip);
  p.submitted = true;
  p.feedback = fb;
  if (p.isHost) mp.feedback = fb;
  else if (p.conn && p.connected) mpSend(p.conn, { t: 'feedback', data: fb });
  /* if everyone has answered, go to feedback; otherwise tell clients about the submission */
  const act = st.players.filter((x) => st.roundActive.indexOf(x.id) >= 0);
  const all = act.every((x) => x.submitted || !x.connected);
  if (all) mpHostEnterFeedback();
  else mpHostBroadcast();
}

function mpHostEnterFeedback() {
  const st = mp.host;
  if (!st || st.phase !== 'checkpoint') return;
  if (st.cpTimer) { clearTimeout(st.cpTimer); st.cpTimer = null; }
  st.phase = 'feedback';
  st.roundActive.forEach((id) => {
    const p = st.players.find((x) => x.id === id);
    if (!p) return;
    p.continueReady = p.isBot || !p.connected;
  });
  st.status = 'Round complete.';
  mpHostBroadcast();
}

function mpHostContinue(playerId) {
  const st = mp.host;
  if (!st || st.phase !== 'feedback') return;
  const p = st.players.find((x) => x.id === playerId);
  if (!p || st.roundActive.indexOf(p.id) < 0 || p.continueReady) return;
  p.continueReady = true;
  const act = st.players.filter((x) => st.roundActive.indexOf(x.id) >= 0);
  const all = act.every((x) => x.continueReady || !x.connected);
  if (all) mpHostEnterBetting();
  else mpHostBroadcast();
}

function mpHostOnMessage(p, msg) {
  const st = mp.host;
  if (!st || !p.connected) return;
  p.lastSeen = Date.now();
  if (msg.t === 'pong') return;
  if (msg.t === 'leave') { mpHostHandleDisconnect(p); return; }
  if (msg.t === 'bet') mpHostBetAction(p, msg.act, msg.v);
  else if (msg.t === 'action') mpResolveAction(p.id, msg.act);
  else if (msg.t === 'submit') {
    if (st.phase === 'checkpoint') mpHostSubmit(p.id, msg);
  } else if (msg.t === 'continue') {
    if (st.phase === 'feedback' || (st.phase === 'checkpoint' && p.feedback)) {
      if (st.phase === 'feedback') mpHostContinue(p.id);
    }
  } else if (msg.t === 'auto') {
    mpHostSetAuto(p, !!msg.on);
  } else if (msg.t === 'iron') {
    p.ironman = !!msg.on;
    if (st.phase !== 'lobby') mpHostBroadcast();
  }
}

function mpHostSetAuto(p, on) {
  if (!p) return;
  const st = mp.host;
  p.auto = !!on;
  if (p.auto && st && st.waitAction && st.waitAction.playerId === p.id) {
    const w = st.waitAction;
    w.resolve('auto');
  }
  if (st && st.phase !== 'lobby') mpHostBroadcast();
}

function mpHostHandleDisconnect(p) {
  const st = mp.host;
  if (!st || !p || !p.connected) return;
  const oldConn = p.conn;
  p.connected = false;
  p.conn = null;
  if (oldConn) { try { oldConn.close(); } catch (e) {} }
  if (st.waitAction && st.waitAction.playerId === p.id) {
    const w = st.waitAction;
    const h = p.hands[w.handIndex] || p.hands[0];
    w.resolve(mpAutoAction(p, h, st.dealer.cards[0]));
  }
  if (st.phase === 'lobby') {
    st.players = st.players.filter((x) => x !== p);
    mpHostBroadcastLobby();
    return;
  }
  if (st.phase === 'betting') {
    if (!p.isBot && p.bet > 0) { p.bankroll += p.bet; p.bet = 0; }
    p.ready = false;
    mpSyncBots();
    mpBotsPlaceIfNeeded();
    mpHostBroadcast();
    mpHostMaybeStart();
    return;
  }
  /* in-round disconnect: auto-play their hand / auto-skip checkpoint */
  if (st.phase === 'checkpoint' && !p.submitted) {
    p.submitted = true;
    p.feedback = mpHostGrade(p, 0, 1, true);
    const act = st.players.filter((x) => st.roundActive.indexOf(x.id) >= 0);
    if (act.every((x) => x.submitted || !x.connected)) mpHostEnterFeedback();
    else mpHostBroadcast();
  } else if (st.phase === 'feedback') {
    p.continueReady = true;
    const act = st.players.filter((x) => st.roundActive.indexOf(x.id) >= 0);
    if (act.every((x) => x.continueReady || !x.connected)) mpHostEnterBetting();
    else mpHostBroadcast();
  } else {
    mpHostBroadcast();
  }
}

/* ============================================================
   GUEST — incoming host messages
   ============================================================ */
function mpOnHostMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  mp.lastHostMsg = Date.now();
  if (msg.t === 'ping') { mpGuestSend({ t: 'pong' }); return; }
  if (msg.t === 'welcome') {
    mp.myId = msg.id;
    mp.code = msg.code || mp.code;
    mp.lobby = msg.lobby || null;
    if (mp.lobbyUI.screen === 'connecting') {
      mp.lobbyUI = { screen: 'guest', error: '', msg: '', msgKind: '' };
      mpRenderLobby();
    } else if (mp.lobbyUI.screen === 'guest') {
      mpRenderLobby();
    }
  } else if (msg.t === 'lobby') {
    mp.lobby = msg.lobby;
    if (mp.lobbyUI.screen === 'guest' || mp.lobbyUI.screen === 'host') mpRenderLobby();
  } else if (msg.t === 'snap') {
    mp.snap = msg.snap;
    if (msg.snap && msg.snap.phase !== 'lobby') {
      const panel = document.querySelector('.table-panel');
      if (!panel || !panel.classList.contains('mp-active')) mpEnterGameUI();
      mpRender(msg.snap);
    }
  } else if (msg.t === 'feedback') {
    mp.feedback = msg.data;
    if (mp.snap) mpRender(mp.snap);
    else mpSyncRoundModalFromState();
  } else if (msg.t === 'closed') {
    mpNotifyHostLeft(msg.reason || 'The host closed the room.');
  }
}

function mpNotifyHostLeft(reason) {
  mp.leaving = true;
  mpNetClose(true);
  mp.role = 'off';
  window.mpActive = true;
  if (typeof tableSetSetupOpen === 'function') tableSetSetupOpen(false);
  const panel = document.querySelector('.table-panel');
  if (panel) panel.classList.remove('mp-active');
  const bar = $('#mpBar'); if (bar) bar.hidden = true;
  const setupCard = $('#mpSetupCard'); if (setupCard) { setupCard.hidden = true; setupCard.innerHTML = ''; }
  const rm = $('#mpRoundModal'); if (rm) rm.hidden = true;
  mp.modalKey = '';
  mp.snap = null;
  mp.feedback = null;
  if (typeof tbl !== 'undefined') tbl.ironman = !!mp.ironman;
  try { tableAbort(); } catch (e) {}
  if (typeof updateTableUI === 'function') { try { updateTableUI(); } catch (e) {} }
  mp.lobbyUI = { screen: 'closed', error: reason || 'The host closed the room.', msg: '', msgKind: '' };
  mpShowLobby();
  mpSyncScrollLock();
}

/* ============================================================
   GAME UI — enter / leave
   ============================================================ */
function mpEnterGameUI() {
  const panel = document.querySelector('.table-panel');
  if (panel) panel.classList.add('mp-active');
  const bar = $('#mpBar'); if (bar) bar.hidden = false;
  const setupCard = $('#mpSetupCard'); if (setupCard) setupCard.hidden = false;
  const lobby = $('#mpLobbyModal'); if (lobby) lobby.hidden = true;
  const roundModal = $('#roundModal'); if (roundModal) roundModal.hidden = true;
  const empty = $('#tableEmpty'); if (empty) empty.hidden = true;
  const live = $('#tableLive'); if (live) live.hidden = false;
  const iron = $('#ironHud'); if (iron) iron.hidden = true;
  const felt = $('#tableFelt');
  if (felt) {
    ['is-dealing', 'shuffling', 'sweeping', 'calling-pit', 'backoff', 'watchful', 'ironman'].forEach((c) => felt.classList.remove(c));
  }
  if (typeof tableSetSetupOpen === 'function') tableSetSetupOpen(false);
  mpUpdateMpBar();
  mpSyncScrollLock();
}

function mpReturnToSolo() {
  const panel = document.querySelector('.table-panel');
  if (typeof tableSetSetupOpen === 'function') tableSetSetupOpen(false);
  if (panel) panel.classList.remove('mp-active');
  const bar = $('#mpBar'); if (bar) bar.hidden = true;
  const setupCard = $('#mpSetupCard'); if (setupCard) { setupCard.hidden = true; setupCard.innerHTML = ''; }
  const rm = $('#mpRoundModal'); if (rm) rm.hidden = true;
  const lm = $('#mpLobbyModal'); if (lm) lm.hidden = true;
  mp.modalKey = '';
  mp.snap = null;
  mp.feedback = null;
  mp.lobby = null;
  mp.host = null;
  mp.conns = [];
  mp.hostConn = null;
  mp.code = '';
  mp.role = 'off';
  window.mpActive = false;
  /* keep the Iron Man toggle in sync when returning to solo */
  if (typeof tbl !== 'undefined') tbl.ironman = !!mp.ironman;
  mpSyncScrollLock();
  try { tableAbort(); } catch (e) {}
  if (typeof updateTableUI === 'function') { try { updateTableUI(); } catch (e) {} }
  if (typeof tableFitLater === 'function') tableFitLater();
}

function mpLeaveOnTabSwitch() {
  if (window.mpActive) {
    if (mp.role === 'host') mpNetClose(false);
    else mpNetClose(true);
    mpReturnToSolo();
  }
}

function mpGuestSend(msg) {
  if (mp.role === 'guest' && mp.hostConn) mpSend(mp.hostConn, msg);
}

/* ============================================================
   RENDERING THE SHARED TABLE
   ============================================================ */
function mpCardHTML(c, big) {
  return '<div class="card ' + (big ? 'you-card' : 'sm') + (c.red ? ' red' : '') + '">' +
    '<div class="corner">' + c.r + '<small>' + c.s + '</small></div>' +
    '<div class="pip">' + c.s + '</div></div>';
}
function mpBackHTML(big) {
  return '<div class="card back ' + (big ? 'you-card' : 'sm') + '"><div class="backmark">♠</div></div>';
}
function mpCardsHTML(cards, big) {
  return cards.map((c, k) => (c ? '<div style="display:contents">' + mpCardHTML(c, big) + '</div>' : mpBackHTML(big))).join('');
}
function mpCardsInnerHTML(cards, big, iron) {
  let out = '';
  cards.forEach((c, k) => {
    if (!c) { out += '<div class="card back ' + (big ? 'you-card' : 'sm') + '" style="z-index:' + (k + 1) + '"><div class="backmark">♠</div></div>'; return; }
    out += '<div class="card ' + (big ? 'you-card' : 'sm') + (c.red ? ' red' : '') + '" style="z-index:' + (k + 1) + '"' +
      (iron && c.v !== undefined ? ' data-hv="' + c.v + '"' : '') + '>' +
      '<div class="corner">' + c.r + '<small>' + c.s + '</small></div>' +
      '<div class="pip">' + c.s + '</div></div>';
  });
  return out;
}

function mpHBoxHTML(idx, hi, h, opts) {
  opts = opts || {};
  const big = idx === 0;
  const v = h.cards && h.cards.length ? handValue(h.cards) : { total: 0, soft: false };
  const hasCards = h.cards && h.cards.length;
  const totalTxt = !hasCards ? '—' : (v.total > 21 ? v.total + ' BUST' : h.bj ? 'BLACKJACK' : v.total + (v.soft && v.total < 21 ? ' soft' : ''));
  const totalCls = 'seat-total' + (hasCards && v.total > 21 ? ' bust' : h.bj ? ' bj' : '');
  const boxCls = 'hbox' + (opts.active ? ' is-active' : '') + (h.result && h.cls ? ' ' + h.cls : '');
  const resCls = 'res' + (h.result ? ' ' + (h.cls || 'push') : '');
  return '<div class="' + boxCls + '">' +
    '<div class="hand">' + mpCardsInnerHTML(h.cards || [], big, !!opts.iron) + '</div>' +
    '<div class="' + totalCls + '">' + totalTxt + '</div>' +
    '<div class="hb-foot"><span class="' + resCls + '">' + mpEsc(h.result || '') + '</span>' +
    '<span class="hb-flag">' + (h.doubled ? 'DOUBLE' : h.fromSplit ? 'SPLIT' : '') + '</span></div>' +
    '<div class="bet-spot"><span class="bet-label">' + (h.doubled ? 'Double' : h.fromSplit ? 'Split' : 'Bet') + '</span>' +
    '<div class="bet-stack">' + (typeof tableChipStackHTML === 'function' ? tableChipStackHTML(h.wager) : '') + '</div>' +
    '<span class="bet-tag">' + money(h.wager) + '</span></div>' +
    '</div>';
}

function mpBetBoxHTML(idx, bet) {
  return '<div class="hbox is-betting"><div class="bet-spot"><span class="bet-label">Bet</span>' +
    '<div class="bet-stack">' + (typeof tableChipStackHTML === 'function' ? tableChipStackHTML(bet) : '') + '</div>' +
    '<span class="bet-tag">' + money(bet) + '</span></div></div>';
}

function mpSetVar(el, name, val) { if (el) el.style.setProperty(name, val); }

function mpRenderSeatFigures(others) {
  const figs = $('#seatFigures');
  if (!figs) return;
  const key = others.map((p) => p.id).join(',');
  if (key === mp.figKey) return;
  mp.figKey = key;
  figs.innerHTML = '';
  if (!others.length) return;
  const keys = SEAT_LAYOUTS[Math.min(4, others.length)] || SEAT_LAYOUTS[1];
  const entries = [];
  others.forEach((p, i) => {
    const slot = SEAT_SLOTS[keys[i]] || SEAT_SLOTS.B;
    entries.push({ p: p, slot: slot, idx: i + 1 });
  });
  const addFig = (e, order) => {
    const fig = document.createElement('div');
    fig.className = 'seat-figure ' + (e.slot.outer ? 'outer' : 'inner') + (e.slot.flip ? ' flip' : '');
    mpSetVar(fig, '--fx', e.slot.fx + '%'); mpSetVar(fig, '--fy', e.slot.fy + '%'); mpSetVar(fig, '--fw', e.slot.fw + '%');
    mpSetVar(fig, '--mfx', e.slot.mfx + '%'); mpSetVar(fig, '--mfy', e.slot.mfy + '%'); mpSetVar(fig, '--mfw', e.slot.mfw + '%');
    fig.style.animationDelay = (order * 55) + 'ms';
    fig.innerHTML = '<div class="sf-inner">' + (typeof seatFigureSVG === 'function' ? seatFigureSVG(e.idx - 1) : '') + '</div>';
    figs.appendChild(fig);
  };
  entries.filter((e) => !e.slot.outer).sort((a, b) => a.slot.fx - b.slot.fx).forEach((e, i) => addFig(e, i));
  entries.filter((e) => e.slot.outer).sort((a, b) => a.slot.fx - b.slot.fx).forEach((e, i) => addFig(e, i + 2));
}

function mpRender(snap) {
  if (!snap || snap.phase === 'lobby') return;
  window.mpActive = true;
  const me = mpMe(snap);
  const st = mp.host;
  const turn = snap.turn;
  const myTurn = snap.phase === 'playing' && turn && turn.playerId === mp.myId;
  const ironOn = !!(mp.ironman && me && me.iron);
  const feltEl = $('#tableFelt');
  if (feltEl) feltEl.classList.toggle('ironman', ironOn);

  /* room bar */
  const rcEl = $('#mpRoomCode'); if (rcEl) rcEl.textContent = mp.code || snap.code || '····';
  const nmEl = $('#mpMeName'); if (nmEl) nmEl.textContent = me ? me.name : '—';
  mpUpdateMpBar();

  /* console HUD (own stats) */
  if (me) {
    const bank = $('#tbBank'); if (bank) bank.textContent = money(me.bankroll);
    const rnd = $('#tbRound'); if (rnd) rnd.textContent = snap.round;
    const acc = $('#tbAcc'); if (acc) acc.textContent = me.stats.rounds ? pct(me.stats.correct, me.stats.rounds) : '—';
    const eacc = $('#tbEstAcc'); if (eacc) eacc.textContent = me.stats.estRounds ? pct(me.stats.estGood, me.stats.estRounds) : '—';
    const stk = $('#tbStreak'); if (stk) stk.textContent = me.stats.streak;
    const h = Math.max(0, Math.min(100, Math.round(me.heat || 0)));
    const bar = $('#tbHeatBar'); if (bar) bar.style.width = h + '%';
    const hp = $('#tbHeatPct'); if (hp) hp.textContent = h + '%';
    const hl = $('#tbHeatLabel'); if (hl) hl.textContent = me.backedOff ? 'Backed off' : (typeof heatLabel === 'function' ? heatLabel(h) : '');
    const box = $('#heatBox');
    if (box) {
      box.classList.toggle('warn', h >= 40 && h < 70 && !me.backedOff);
      box.classList.toggle('hot', h >= 70 && h < 100 && !me.backedOff);
      box.classList.toggle('called', h >= 100 || !!me.backedOff);
    }
  }

  /* trays */
  const shoeStack = $('#tbShoeStack'), discStack = $('#tbDiscardStack');
  if (shoeStack && discStack) {
    const total = Math.max(1, snap.shoeTotal || 312);
    const shoeFrac = Math.max(0.02, Math.min(1, snap.shoeCards / total));
    const discFrac = Math.max(0, Math.min(1, (total - snap.shoeCards) / total));
    shoeStack.style.height = Math.round(shoeFrac * 93) + '%';
    const cutPct = Math.max(2, Math.min(93, (Math.max(0, Math.min(total, snap.cut || 0)) / total) * 93));
    const marker = $('#tbCutMarker'); if (marker) marker.style.setProperty('--cutp', cutPct.toFixed(1) + '%');
    const cutMini = $('#tbCutMini'); if (cutMini) cutMini.style.setProperty('--cutp', cutPct.toFixed(1) + '%');
    const discPct = discFrac > 0.002 ? Math.max(6, Math.round(discFrac * 93)) : 0;
    discStack.style.height = discPct + '%';
    discStack.style.opacity = discFrac > 0.002 ? '1' : '0';
    const shoe = $('#tbShoe');
    if (shoe) shoe.classList.toggle('at-cut', snap.shoeCards > 0 && snap.shoeCards <= snap.cut);
  }

  /* dealer */
  const dealerHand = $('#tbDealerHand');
  if (dealerHand) dealerHand.innerHTML = mpCardsInnerHTML(snap.dealer.cards || [], false, ironOn);
  const dealerTotal = $('#tbDealerTotal');
  if (dealerTotal) {
    const vis = (snap.dealer.cards || []).filter(Boolean);
    if (!vis.length) { dealerTotal.textContent = '—'; dealerTotal.className = 'seat-total'; }
    else if (snap.dealer.holeHidden) {
      dealerTotal.textContent = handValue(vis).total + ' showing';
      dealerTotal.className = 'seat-total';
    } else {
      const dv = handValue(vis);
      const txt = dv.total > 21 ? dv.total + ' BUST' : (snap.dealer.bj ? 'BLACKJACK' : dv.total + (dv.soft && dv.total < 21 ? ' soft' : ''));
      dealerTotal.textContent = txt;
      dealerTotal.className = 'seat-total' + (dv.total > 21 ? ' bust' : snap.dealer.bj ? ' bj' : '');
    }
  }

  /* who is at the table this phase (viewer perspective) */
  const players = snap.players || [];
  const visible = snap.phase === 'betting'
    ? players.filter((p) => p.connected && !p.queued && !p.backedOff)
    : players.filter((p) => p.inRound);
  const selfVisible = !!(me && visible.some((p) => p.id === me.id));
  const others = visible.filter((p) => !me || p.id !== me.id);

  /* seats for everyone except the viewer (viewer sits bottom-centre) */
  mpRenderSeatFigures(others);
  const seatsWrap = $('#tableSeats');
  if (seatsWrap) {
    let seatHtml = '';
    if (others.length) {
      const keys = SEAT_LAYOUTS[Math.min(4, others.length)] || SEAT_LAYOUTS[1];
      others.forEach((p, i) => {
        const slot = SEAT_SLOTS[keys[i]] || SEAT_SLOTS.B;
        const idx = i + 1;
        const isTurn = snap.phase === 'playing' && turn && turn.playerId === p.id;
        const style = '--cx:' + slot.cx + '%;--cy:' + slot.cy + '%;--mcx:' + slot.mcx + '%;--mcy:' + slot.mcy + '%;';
        let handsHtml = '';
        if (snap.phase === 'betting') {
          handsHtml = mpBetBoxHTML(idx, p.bet);
        } else if (p.hands && p.hands.length) {
          handsHtml = p.hands.map((h, hi) => mpHBoxHTML(idx, hi, h, { active: isTurn && turn.handIndex === hi, iron: ironOn })).join('');
        } else {
          handsHtml = mpBetBoxHTML(idx, 0);
        }
        seatHtml += '<div class="seat' + (isTurn ? ' is-turn' : '') + '" style="' + style + '">' +
          '<div class="seat-hands">' + handsHtml + '</div></div>';
        seatHtml += '<div class="seat-tag" style="--tx:' + slot.tx + '%;--ty:' + slot.ty + '%;--mtx:' + slot.mtx + '%;--mty:' + slot.mty + '%;">' +
          mpEsc(p.name + (p.connected ? '' : ' · away')) + '</div>';
      });
    }
    seatsWrap.innerHTML = seatHtml;
  }

  /* viewer's own seat (bottom-centre) */
  const you = $('#tbYou');
  if (you) {
    if (selfVisible) {
      you.hidden = false;
      you.classList.toggle('is-turn', !!myTurn);
      const ys = $('#tbYouSeat');
      if (ys) ys.textContent = me.name + (me.isHost ? ' · host' : '');
      const netEl = $('#tbNet');
      if (netEl) {
        const showNet = ['settle', 'checkpoint', 'feedback'].indexOf(snap.phase) >= 0 && (me.lastNet || 0) !== 0;
        netEl.textContent = showNet ? signedMoney(me.lastNet) : '';
        netEl.className = 'you-net' + (showNet ? (me.lastNet > 0 ? ' pos' : ' neg') : '');
      }
      const yh = $('#tbYouHands');
      if (yh) {
        if (snap.phase === 'betting') yh.innerHTML = mpBetBoxHTML(0, me.bet);
        else if (me.hands && me.hands.length) {
          yh.innerHTML = me.hands.map((h, hi) => mpHBoxHTML(0, hi, h, { active: myTurn && turn.handIndex === hi, iron: ironOn })).join('');
        } else yh.innerHTML = mpBetBoxHTML(0, 0);
      }
    } else {
      you.hidden = true;
      you.classList.remove('is-turn');
      const yh = $('#tbYouHands'); if (yh) yh.innerHTML = '';
    }
  }

  /* status line */
  let status = snap.status || '';
  if (snap.phase === 'betting') {
    if (me && me.backedOff) status = 'You were backed off — sitting out. Watch the table until the room ends.';
    else if (me && me.queued) status = 'You joined mid-round — you will be seated at the next betting round.';
    else if (me && me.ready) {
      const waiting = visible.filter((p) => !p.isBot && !p.ready).map((p) => p.name);
      status = waiting.length ? 'Waiting for ' + waiting.join(', ') + '…' : 'Starting round…';
    } else if (me) {
      status = 'Place your bet, then press ' + (me.isHost ? 'Deal' : 'Ready') + '.';
    }
  } else if (snap.phase === 'playing' && turn) {
    const tp = players.find((p) => p.id === turn.playerId);
    if (turn.playerId === mp.myId && me && me.hands && me.hands[turn.handIndex]) {
      const h = me.hands[turn.handIndex];
      const v = handValue(h.cards);
      const opts = ['Hit', 'Stand'];
      if (turn.legal && turn.legal.double) opts.push('Double');
      if (turn.legal && turn.legal.split) opts.push('Split');
      status = 'Your move — ' + v.total + '. ' + opts.join(', ') + '.';
    } else {
      status = 'Waiting for ' + (tp ? tp.name : 'player') + '…';
    }
  } else if (snap.phase === 'checkpoint') {
    status = (me && !me.inRound) ? 'Round in progress — you will be seated next round.' : 'Lock in your count and tray read.';
  } else if (snap.phase === 'feedback') {
    status = (me && !me.inRound) ? 'Round complete — waiting for the next round.' : 'Round complete — review your result, then press Next round.';
  }
  if (me && !me.inRound && snap.phase !== 'betting' && snap.phase !== 'checkpoint' && snap.phase !== 'feedback') {
    status = 'Spectating — you will be seated at the next betting round.';
  } else if (me && !me.inRound && snap.phase === 'feedback') {
    status = 'Round complete — waiting for the next round.';
  }
  const stEl = $('#tableStatus'); if (stEl) stEl.textContent = status;

  /* your action buttons */
  const awaiting = !!(myTurn && turn && turn.legal && !(me && me.queued));
  const tbTurn = $('#tbTurn'); if (tbTurn) tbTurn.hidden = !awaiting;
  const actions = $('#tableActions'); if (actions) actions.hidden = !awaiting;
  $$('#tableActions .act').forEach((b) => {
    const act = b.dataset.act;
    b.disabled = !awaiting || !(turn && turn.legal && turn.legal[act]);
  });

  /* betting bar */
  const betbar = $('#tableBetBar');
  const canBet = snap.phase === 'betting' && !!me && me.connected && !me.queued && !me.backedOff;
  if (betbar) betbar.hidden = !canBet;
  if (canBet) {
    const betEl = $('#tbBet'); if (betEl) betEl.textContent = money(me.bet);
    $$('#betChips .chip').forEach((b) => { b.disabled = !!me.ready || me.bankroll + 1e-9 < +b.dataset.chip; });
    const clearBtn = $('#betClear'); if (clearBtn) clearBtn.disabled = !!me.ready || me.bet === 0;
    const dealBtn = $('#betDeal');
    if (dealBtn) {
      dealBtn.disabled = !!me.ready || me.bet < MIN_BET - 1e-9;
      dealBtn.innerHTML = me.ready ? 'Ready ✓' : (me.isHost ? 'Deal <kbd>Enter</kbd>' : 'Ready <kbd>Enter</kbd>');
    }
  }

  /* Iron Man training HUD (local toggle; aid values come from the host's shoe for you) */
  const ironHud = $('#ironHud');
  if (ironHud) {
    if (ironOn) {
      const a = me.iron;
      const rc = a.rc || 0;
      const decksLeft = Math.max(0.25, a.decksLeft || 0);
      const decks = a.decks || snap.config.decks || 6;
      const whole = Math.max(1, Math.min(decks, Math.round(decksLeft)));
      const lows = a.lows || 0, highs = a.highs || 0;
      const tc = tcWhole(rc, decksLeft);
      const tcW = tcWhole(rc, whole);
      const rawTc = tcRaw1(rc, decksLeft);
      const rawTcW = tcRaw1(rc, whole);
      const adv = betAdvice(tc);
      const betTxt = adv.units === 4 ? '$40+ (4u)' : '$' + (adv.units * UNIT) + ' (' + adv.units + 'u)';
      const stTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
      stTxt('ironRc', fmt(rc));
      stTxt('ironRcEq', lows + ' low' + (lows === 1 ? '' : 's') + ' (+1) − ' + highs + ' high' + (highs === 1 ? '' : 's') + ' (−1) = ' + fmt(rc));
      stTxt('ironDecks', decksLeft.toFixed(1));
      stTxt('ironDecksEq', decks + ' − ' + Math.max(0, decks - decksLeft).toFixed(1) + ' dealt = ' + decksLeft.toFixed(1));
      stTxt('ironTc', fmt(tc));
      stTxt('ironTcEq', 'TC = RC ÷ decks left = ' + fmt(rc) + ' ÷ ' + decksLeft.toFixed(1) + ' = ' +
        (rawTc === tc ? fmt(tc) : fmtDec(rawTc) + ' → ' + fmt(tc)) + ' (whole number) · whole-deck: ' +
        fmt(rc) + ' ÷ ' + whole + ' = ' + (rawTcW === tcW ? fmt(tcW) : fmtDec(rawTcW) + ' → ' + fmt(tcW)));
      stTxt('ironBet', betTxt);
      stTxt('ironBetEq', 'Insurance: ' + (adv.ins ? 'Take it' : 'No') + ' · edge ' + edgeTxt(tc));
      ironHud.hidden = false;
    } else {
      ironHud.hidden = true;
    }
  }

  /* multiplayer setup sheet (Shoe, Cut card, Bots, Pace, You Play/Auto) */
  const setupCard = $('#mpSetupCard');
  if (setupCard) {
    setupCard.hidden = false;
    setupCard.innerHTML = mpSetupControlsHTML(snap);
  }

  mpSyncRoundModal(snap);
  mpSyncScrollLock();
}

/* ============================================================
   END-OF-ROUND POPUP (checkpoint -> feedback)
   ============================================================ */
function mpSyncRoundModalFromState() {
  if (mp.snap) mpSyncRoundModal(mp.snap);
}

function mpHideRoundModal() {
  const modal = $('#mpRoundModal');
  if (modal && !modal.hidden) modal.hidden = true;
  mp.modalKey = '';
  mpSyncScrollLock();
}

function mpCheckpointHTML(snap) {
  const est = mp.cpEst >= 1 && mp.cpEst <= snap.config.decks ? mp.cpEst : Math.max(1, Math.min(snap.config.decks, Math.round(snap.config.decks / 2)));
  mp.cpEst = est;
  return '<div class="cp-head"><p class="eyebrow">End of round · report the shoe</p>' +
    '<h3>Lock in the count</h3>' +
    '<p class="small">No deck counter on the felt. Eyeball the discard tray to the nearest <b>full deck</b>, then divide: <b>TC = RC ÷ whole decks left</b>. Your answer is private — it is graded on the host\'s shoe.</p></div>' +
    '<form id="mpCpForm" class="cp-form" autocomplete="off">' +
      '<div class="cp-field count-field"><label for="mpCountInput">Running count</label>' +
        '<input id="mpCountInput" class="num-input" type="text" inputmode="numeric" placeholder="e.g. -3" aria-label="Running count">' +
        '<span class="cp-hint">Whole number, + or −</span></div>' +
      '<div class="cp-field est-field"><label for="mpEstRange">Decks remaining <span>nearest whole deck</span></label>' +
        '<div class="est-controls"><button class="est-step" type="button" data-mp-act="est-minus" aria-label="Decrease estimate by one deck">−</button>' +
        '<div class="est-readout"><output id="mpEstimate">' + est + '</output><span>decks left</span></div>' +
        '<button class="est-step" type="button" data-mp-act="est-plus" aria-label="Increase estimate by one deck">+</button></div>' +
        '<input id="mpEstRange" class="est-range" type="range" min="1" max="' + snap.config.decks + '" step="1" value="' + est + '" aria-label="Estimated whole decks remaining">' +
        '<span class="cp-hint">Whole decks only (1, 2, 3…) · read the stack in the discard tray</span></div>' +
      '<div class="cp-submit"><button class="btn ghost" type="button" data-mp-act="reveal">Reveal answer</button>' +
        '<button class="btn primary" type="submit">Check <kbd>Enter</kbd></button></div>' +
    '</form>' +
    '<div class="est-assist"><span class="small">Submitted privately — the others only see that you\'re done.</span></div>';
}

function mpFeedbackHTML(fb, snap, me) {
  const cls = fb.skip ? 'neutral' : fb.countOk ? 'ok' : 'bad';
  const icon = fb.skip ? '•' : fb.countOk ? '✓' : '✗';
  const title = fb.skip ? 'Answer revealed' : fb.countOk ? 'Count correct!' : 'Count off';
  let sub = '';
  if (fb.skip) sub = 'The running count was <b>' + fmt(fb.actualRc) + '</b>.';
  else if (fb.countOk) sub = 'Running count was <b>' + fmt(fb.actualRc) + '</b>.';
  else sub = 'You said ' + fmt(fb.userRc) + ' — the running count was <b>' + fmt(fb.actualRc) + '</b>.';
  if (fb.net) sub += ' Round net: <b>' + signedMoney(fb.net) + '</b>.';
  const trayBanner = fb.skip
    ? '<div class="tray-verdict"><span class="tv-mark">•</span><span>Tray read skipped — <b>' + fb.actualLeft + '</b> decks were left in the shoe.</span></div>'
    : fb.trayGood
      ? '<div class="tray-verdict good"><span class="tv-mark">✓</span><span><b>Tray read good.</b> You read <b>' + fb.est + '</b>; the tray says <b>' + fb.actualLeft + '</b> decks left' + (fb.trayOff === 0 ? ' (spot on).' : ' (within half a deck).') + '</span></div>'
      : '<div class="tray-verdict off"><span class="tv-mark">✗</span><span><b>Tray read off.</b> You read <b>' + fb.est + '</b>; the tray says <b>' + fb.actualLeft + '</b> decks left.</span></div>';
  const tcSub = fb.skip ? '' : '<span class="sub">Your read: ' + fmt(fb.myTc) + ' = ' + fmt(fb.userRc) + ' ÷ ' + fb.est +
    (tcRaw1(fb.userRc, fb.est) !== fb.myTc ? ' (' + fmtDec(tcRaw1(fb.userRc, fb.est)) + ' → drop the fraction)' : '') + '</span>';
  const betTxt = fb.units === 4 ? '$40+ (4u)' : '$' + (fb.units * UNIT) + ' (' + fb.units + 'u)';
  const dh = fb.heatDelta || 0;
  const dhStr = (dh > 0 ? '+' : dh < 0 ? '−' : '') + (Math.round(Math.abs(dh) * 10) / 10);
  const dhTxt = Math.abs(dh) < 1e-9 ? 'no change' : (dh > 0 ? '▲ ' : '▼ ') + dhStr;
  const heatPct = Math.round(fb.heat || 0);
  let logHtml = '';
  if (fb.log && fb.log.length) {
    const counted = fb.log.filter((c) => c.v !== 0).length;
    const zeros = fb.log.length - counted;
    let flow = '<div class="rlog-start"><span>Round start</span><b>' + fmt(fb.startRc) + '</b></div>';
    fb.log.forEach((c) => {
      const k = c.v > 0 ? 'plus' : c.v < 0 ? 'minus' : 'zero';
      flow += '<div class="rlog-item ' + k + '"><div class="mini' + (c.red ? ' red' : '') + '"><b>' + c.r + '</b><i>' + c.s + '</i></div>' +
        '<span class="rlog-tag">' + mpEsc(c.tag) + '</span><span class="rlog-val">' + fmt(c.v) + '</span><span class="rlog-rc">→ ' + fmt(c.rc) + '</span></div>';
    });
    flow += '<div class="rlog-end"><span>Count now</span><b>' + fmt(fb.actualRc) + '</b></div>';
    const intro = 'This round started at <b>' + fmt(fb.startRc) + '</b> and ' + fb.log.length + ' face-up card' + (fb.log.length === 1 ? ' was' : 's were') +
      ' dealt: ' + counted + ' moved the count and ' + zeros + (zeros === 1 ? ' was neutral' : ' were neutral') + ' (7–9). That brings the running count to <b>' + fmt(fb.actualRc) + '</b>.';
    logHtml = '<details class="rlog"><summary>How this round\'s count was built — ' + fb.log.length + ' cards, start ' + fmt(fb.startRc) + ' → now ' + fmt(fb.actualRc) + '</summary>' +
      '<div class="rlog-body"><p class="rlog-intro">' + intro + '</p><div class="rlog-flow">' + flow + '</div>' +
      '<p class="rlog-zero-note">Tap or hover a card to see who had it. A blackjack still counts: a 10 or Ace is −1 each.</p></div></details>';
  }
  return '<div class="fb-head ' + cls + '"><span class="fb-icon">' + icon + '</span>' +
    '<div><b>' + title + '</b><span>' + sub + '</span></div></div>' +
    trayBanner +
    '<div class="tc-advice four">' +
      '<div><span>Decks remaining</span><b>' + fb.actualLeft + '</b>' + (fb.skip ? '' : '<span class="sub">Your read: ' + fb.est + ' deck' + (fb.est === 1 ? '' : 's') + '</span>') + '</div>' +
      '<div><span>True count</span><b>' + fmt(fb.tc) + '</b>' + tcSub + '</div>' +
      '<div><span>Next bet</span><b>' + betTxt + '</b><span class="sub">at TC ' + fmt(fb.tc) + '</span></div>' +
      '<div><span>Insurance</span><b>' + (fb.ins ? 'Take it' : 'Decline') + '</b><span class="sub">' + fb.edge + ' edge</span></div>' +
    '</div>' +
    '<div class="heat-note"><span>Suspicion <b>' + heatPct + '%</b> · ' + (typeof heatLabel === 'function' ? heatLabel(heatPct) : '') + '</span><span>·</span>' +
      '<span class="' + (dh > 0 ? 'up' : dh < 0 ? 'down' : '') + '">' + dhTxt + '</span>' +
      (fb.heatWhy ? '<span>· ' + mpEsc(fb.heatWhy) + '</span>' : '') + '</div>' +
    logHtml +
    '<div class="fb-actions"><button class="btn primary" type="button" id="mpContinueBtn" data-mp-act="continue">Next round <kbd>Enter</kbd></button></div>' +
    '<p class="mp-wait-line" id="mpWaitLine"></p>';
}

function mpUpdateFeedbackControls(fb, snap) {
  const me = mpMe(snap);
  const btn = $('#mpContinueBtn');
  const line = $('#mpWaitLine');
  if (!btn) return;
  if (!me || snap.phase !== 'feedback') {
    btn.disabled = true;
    btn.innerHTML = snap.phase === 'checkpoint' ? 'Waiting for the round to finish…' : 'Waiting…';
    if (line) line.textContent = '';
    return;
  }
  if (me.continueReady) {
    btn.disabled = true;
    btn.innerHTML = 'Ready for next round ✓';
  } else {
    btn.disabled = false;
    btn.innerHTML = 'Next round <kbd>Enter</kbd>';
  }
  if (line) {
    const waiting = snap.players.filter((p) => p.inRound && p.connected && !p.isBot && !p.continueReady && p.id !== mp.myId).map((p) => p.name);
    line.textContent = waiting.length ? 'Waiting for ' + waiting.join(', ') + '…' : (snap.phase === 'feedback' ? '' : '');
  }
}

function mpSyncRoundModal(snap) {
  const modal = $('#mpRoundModal');
  const body = $('#mpRoundBody');
  if (!modal || !body) return;
  const me = mpMe(snap);
  const inModalPhase = snap.phase === 'checkpoint' || snap.phase === 'feedback';
  if (!inModalPhase || !me || !me.inRound) {
    if (!modal.hidden) modal.hidden = true;
    mp.modalKey = '';
    mpSyncScrollLock();
    return;
  }
  const fb = mp.feedback;
  const hasFb = fb && fb.round === snap.round;
  if (hasFb && (snap.phase === 'feedback' || (me.submitted || true))) {
    const key = 'fb-' + snap.round + '-' + snap.phase;
    if (mp.modalKey !== key) {
      if (mp.modalKey === '' && typeof tableSetSetupOpen === 'function') tableSetSetupOpen(false);
      mp.modalKey = key;
      body.innerHTML = mpFeedbackHTML(fb, snap, me);
      modal.hidden = false;
      $('#mpRoundBody').scrollTop = 0;
      const card = modal.querySelector('.round-modal-card');
      if (card) card.scrollTop = 0;
    }
    mpUpdateFeedbackControls(fb, snap);
  } else {
    const key = 'cp-' + snap.round;
    if (mp.modalKey !== key) {
      if (typeof tableSetSetupOpen === 'function') tableSetSetupOpen(false);
      mp.modalKey = key;
      mp.cpSubmitted = false;
      body.innerHTML = mpCheckpointHTML(snap);
      modal.hidden = false;
      setTimeout(() => {
        const inp = $('#mpCountInput');
        if (inp && mp.modalKey === key) { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }
      }, 30);
    }
  }
  mpSyncScrollLock();
}

function mpSetCpEstimate(v, fromSlider) {
  const inp = $('#mpEstRange');
  const max = inp ? +inp.max : 6;
  const n = Math.max(1, Math.min(max, Math.round(+v || 1)));
  mp.cpEst = n;
  if (inp && !fromSlider) inp.value = String(n);
  const out = $('#mpEstimate');
  if (out) out.textContent = String(n);
}

function mpUiBet(act, v) {
  if (!window.mpActive || !mp.snap) return;
  if (mp.role === 'host') {
    const me = mp.host && mp.host.players.find((p) => p.id === 'h');
    if (me) mpHostBetAction(me, act, v);
  } else if (mp.role === 'guest') {
    mpGuestSend({ t: 'bet', act: act, v: v });
  }
  if (act === 'chip' || act === 'clear') { if (typeof sfx === 'function') { try { sfx('chip'); } catch (e) {} } }
}

function mpUiAction(act) {
  if (!window.mpActive || !mp.snap) return;
  const snap = mp.snap;
  if (snap.phase !== 'playing' || !snap.turn || snap.turn.playerId !== mp.myId) return;
  if (mp.role === 'host') mpResolveAction('h', act);
  else if (mp.role === 'guest') mpGuestSend({ t: 'action', act: act });
}

function mpUiSubmit(skip) {
  if (!window.mpActive || !mp.snap || mp.snap.phase !== 'checkpoint' || mp.cpSubmitted) return;
  let rc = 0;
  if (!skip) {
    const inp = $('#mpCountInput');
    const val = parseIntLoose(inp ? inp.value : '');
    if (Number.isNaN(val)) {
      if (inp) { inp.classList.add('bad'); inp.value = ''; inp.placeholder = 'Whole number, e.g. -3'; inp.focus(); }
      return;
    }
    rc = val;
  }
  const est = mp.cpEst;
  mp.cpSubmitted = true;
  if (mp.role === 'host') mpHostSubmit('h', { rc: rc, est: est, skip: !!skip });
  else if (mp.role === 'guest') mpGuestSend({ t: 'submit', rc: rc, est: est, skip: !!skip });
}

function mpUiContinue() {
  if (!window.mpActive || !mp.snap || mp.snap.phase !== 'feedback') return;
  const btn = $('#mpContinueBtn'); if (btn) btn.disabled = true;
  if (mp.role === 'host') mpHostContinue('h');
  else if (mp.role === 'guest') mpGuestSend({ t: 'continue' });
}

/* ============================================================
   HEARTBEAT — detects closed tabs / dead connections so a round never hangs
   ============================================================ */
function mpHeartbeatTick() {
  if (mp.role === 'host' && mp.host) {
    const now = Date.now();
    mp.host.players.forEach((p) => {
      if (p.isHost || p.isBot || !p.connected) return;
      if (p.conn && p.conn.open) mpSend(p.conn, { t: 'ping' });
      if (now - (p.lastSeen || now) > 6500) mpHostHandleDisconnect(p);
    });
  } else if (mp.role === 'guest' && mp.myId) {
    if (mp.lastHostMsg && Date.now() - mp.lastHostMsg > 9500) mpNotifyHostLeft('The host disconnected.');
  }
}

/* ============================================================
   WIRING
   ============================================================ */
function mpCopyCode() {
  const code = mp.code || '';
  if (!code) return;
  const done = (ok) => { mpLobbyMsg(ok ? 'Room code ' + code + ' copied — send it to your friends.' : 'Copy this code: ' + code, ok ? 'ok' : ''); };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(() => done(true), () => mpCopyFallback(code, done));
      return;
    }
  } catch (e) {}
  mpCopyFallback(code, done);
}
function mpCopyFallback(code, done) {
  let ok = false;
  try {
    const ta = document.createElement('textarea');
    ta.value = code; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    ok = document.execCommand('copy');
    ta.remove();
  } catch (e) { ok = false; }
  done(ok);
}

document.addEventListener('DOMContentLoaded', () => {}, { once: true });

function mpBindUi() {
  const friendsBtn = $('#tableFriends');
  if (friendsBtn) friendsBtn.addEventListener('click', () => { if (!window.mpActive) mpOpenLobby(); });
  const copyBtn = $('#mpCopyBtn');
  if (copyBtn) copyBtn.addEventListener('click', () => {
    const code = mp.code || '';
    if (!code) return;
    const done = (ok) => { copyBtn.textContent = ok ? 'Copied ✓' : code; setTimeout(() => { copyBtn.textContent = 'Copy code'; }, 1400); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(code).then(() => done(true), () => mpCopyFallback(code, done)); return; }
    } catch (e) {}
    mpCopyFallback(code, done);
  });
  const leaveBtn = $('#mpLeaveBtn');
  if (leaveBtn) leaveBtn.addEventListener('click', () => {
    if (mp.role === 'host') { mp.leaving = true; mpNetClose(false); }
    else if (mp.role === 'guest') { mp.leaving = true; mpNetClose(true); }
    mpReturnToSolo();
  });

  /* lobby modal events */
  const lobbyModal = $('#mpLobbyModal');
  if (lobbyModal) {
    lobbyModal.addEventListener('click', (e) => {
      const actBtn = e.target.closest('[data-mp]');
      if (actBtn) {
        const act = actBtn.dataset.mp;
        if (act === 'host') mpHostCreate();
        else if (act === 'join') mpGuestJoin();
        else if (act === 'copy') mpCopyCode();
        else if (act === 'start') mpHostStartTable();
        else if (act === 'leave') {
          if (mp.role === 'host') { mp.leaving = true; mpNetClose(false); }
          else { mp.leaving = true; mpNetClose(true); }
          mpReturnToSolo();
        } else if (act === 'close') mpCloseLobbyToSolo();
        else if (act === 'cancel-join') mpCancelJoin();
        return;
      }
      const deckBtn = e.target.closest('[data-mp-decks] button[data-decks]');
      if (deckBtn && mp.role === 'host' && mp.host && mp.host.phase === 'lobby') { mpApplyConfig('decks', deckBtn.dataset.decks); return; }
      const cutBtn = e.target.closest('[data-mp-cut] button[data-cut]');
      if (cutBtn && mp.role === 'host' && mp.host && mp.host.phase === 'lobby') { mpApplyConfig('cut', cutBtn.dataset.cut); return; }
      const botsBtn = e.target.closest('[data-mp-bots] button[data-bots]');
      if (botsBtn && mp.role === 'host' && mp.host && mp.host.phase === 'lobby') { mpApplyConfig('bots', botsBtn.dataset.bots); return; }
      const paceBtn = e.target.closest('[data-mp-pace] button[data-pace]');
      if (paceBtn && mp.role === 'host' && mp.host && mp.host.phase === 'lobby') { mpApplyConfig('pace', paceBtn.dataset.pace); return; }
    });
    lobbyModal.addEventListener('input', (e) => {
      if (e.target.id === 'mpNameInput') mp.uiName = e.target.value;
      else if (e.target.id === 'mpCodeInput') { mp.uiCode = mpFriendCode(e.target.value); if (e.target.value !== mp.uiCode) e.target.value = mp.uiCode; }
    });
    lobbyModal.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      if (e.target && e.target.id === 'mpCodeInput') { e.preventDefault(); mpGuestJoin(); }
      else if (e.target && e.target.id === 'mpNameInput') {
        if (mp.lobbyUI && mp.lobbyUI.screen === 'choose') { e.preventDefault(); mpHostCreate(); }
      }
    });
  }

  /* multiplayer console buttons + setup sheet */
  const mpIronBtn = $('#mpIronBtn');
  if (mpIronBtn) mpIronBtn.addEventListener('click', () => { if (window.mpActive) mpToggleIron(); });
  const mpSoundBtn = $('#mpSoundBtn');
  if (mpSoundBtn) mpSoundBtn.addEventListener('click', () => {
    if (!window.mpActive || typeof snd === 'undefined') return;
    snd.on = !snd.on;
    snd.save();
    mpUpdateMpBar();
    if (snd.on && typeof sfx === 'function') { try { sfx('tick'); } catch (e) {} }
  });
  const mpSetupBtn = $('#mpSetupBtn');
  if (mpSetupBtn) mpSetupBtn.addEventListener('click', () => {
    if (!window.mpActive) return;
    const panel = document.querySelector('.table-panel');
    if (typeof tableSetSetupOpen === 'function') tableSetSetupOpen(!(panel && panel.classList.contains('setup-open')));
    mpUpdateMpBar();
  });
  const mpSetupCard = $('#mpSetupCard');
  if (mpSetupCard) mpSetupCard.addEventListener('click', (e) => {
    if (!window.mpActive) return;
    e.stopPropagation();
    const btn = e.target.closest('button');
    if (!btn || btn.disabled) return;
    if (btn.closest('[data-mp-decks]')) { mpApplyConfig('decks', btn.dataset.decks); return; }
    if (btn.closest('[data-mp-cut]')) { mpApplyConfig('cut', btn.dataset.cut); return; }
    if (btn.closest('[data-mp-bots]')) { mpApplyConfig('bots', btn.dataset.bots); return; }
    if (btn.closest('[data-mp-pace]')) { mpApplyConfig('pace', btn.dataset.pace); return; }
    if (btn.closest('[data-mp-you]')) { mpSetAuto(btn.dataset.mpYouMode === 'auto'); return; }
    if (btn.hasAttribute('data-mp-newshoe')) { mpApplyNewShoe(); return; }
  });

  /* multiplayer round modal events */
  const roundModal = $('#mpRoundModal');
  if (roundModal) {
    roundModal.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mp-act]');
      if (!btn) return;
      const act = btn.dataset.mpAct;
      if (act === 'est-minus') mpSetCpEstimate(mp.cpEst - 1);
      else if (act === 'est-plus') mpSetCpEstimate(mp.cpEst + 1);
      else if (act === 'reveal') mpUiSubmit(true);
      else if (act === 'continue') { if (!btn.disabled) mpUiContinue(); }
    });
    roundModal.addEventListener('submit', (e) => {
      if (e.target && e.target.id === 'mpCpForm') { e.preventDefault(); mpUiSubmit(false); }
    });
    roundModal.addEventListener('input', (e) => {
      if (e.target.id === 'mpEstRange') mpSetCpEstimate(e.target.value, true);
      else if (e.target.id === 'mpCountInput') e.target.classList.remove('bad');
    });
  }

  /* table controls reused by multiplayer */
  const chips = $('#betChips');
  if (chips) chips.addEventListener('click', (e) => {
    if (!window.mpActive) return;
    const b = e.target.closest('button[data-chip]');
    if (!b || b.disabled) return;
    mpUiBet('chip', +b.dataset.chip);
  });
  const clearBtn = $('#betClear');
  if (clearBtn) clearBtn.addEventListener('click', () => { if (!window.mpActive || clearBtn.disabled) return; mpUiBet('clear'); });
  const dealBtn = $('#betDeal');
  if (dealBtn) dealBtn.addEventListener('click', () => { if (!window.mpActive || dealBtn.disabled) return; mpUiBet('ready'); });
  const actBar = $('#tableActions');
  if (actBar) actBar.addEventListener('click', (e) => {
    if (!window.mpActive) return;
    const b = e.target.closest('button[data-act]');
    if (!b || b.disabled) return;
    mpUiAction(b.dataset.act);
  });

  if (!mp.heartbeatTimer) mp.heartbeatTimer = setInterval(mpHeartbeatTick, 1500);
  window.addEventListener('pagehide', () => {
    if (mp.role === 'host' && mp.host) { try { mpNetClose(false); } catch (e) {} }
    else if (mp.role === 'guest' && mp.hostConn) { mpSend(mp.hostConn, { t: 'leave' }); }
  });

  /* keyboard: Enter = Deal / Next round; H S D P = actions */
  document.addEventListener('keydown', (e) => {
    if (!window.mpActive) return;
    const lobbyOpen = lobbyModal && !lobbyModal.hidden;
    const roundOpen = roundModal && !roundModal.hidden;
    const typing = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (typing) return;
    if (lobbyOpen) return;
    if (e.key === 'Enter') {
      if (roundOpen) {
        const b = $('#mpContinueBtn');
        if (b && !b.disabled) { e.preventDefault(); mpUiContinue(); }
      } else if (mp.snap && mp.snap.phase === 'betting') {
        const b = $('#betDeal');
        if (b && !b.disabled) { e.preventDefault(); b.click(); }
      }
      return;
    }
    if (roundOpen) return;
    if (mp.snap && mp.snap.phase === 'playing' && mp.snap.turn && mp.snap.turn.playerId === mp.myId && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const map = { h: 'hit', s: 'stand', d: 'double', p: 'split' };
      const act = map[(e.key || '').toLowerCase()];
      if (!act) return;
      const b = document.querySelector('#tableActions .act[data-act="' + act + '"]');
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    }
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mpBindUi);
else mpBindUi();
