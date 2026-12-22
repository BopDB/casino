'use strict';
/* ============================================================
   CountLab — Casino Floor
   Shared vault, career stats, Advantage Rating, game catalogue,
   leaderboard and a live P2P friends board (PeerJS).
   ============================================================ */

const CASINO_KEY = 'countlab_casino_v1';
const CASINO_MIN_HANDLE = 100;
const CASINO_BENCHMARKS = [
  { name: 'Perfect counter', sub: 'Blackjack, big spread at high counts', edge: 1.50, tone: 'pos' },
  { name: '9/6 Video Poker', sub: 'Jacks or Better, perfect holds', edge: -0.46, tone: 'good' },
  { name: 'Baccarat Banker', sub: '5% commission', edge: -1.06, tone: 'good' },
  { name: 'Craps Pass + 2x Odds', sub: 'Crapless line, true odds behind', edge: -1.79, tone: 'mid' },
  { name: '3-Card Ante + Play', sub: 'Q-6-4 strategy, element of risk', edge: -2.01, tone: 'mid' },
  { name: 'Roulette (European)', sub: 'Single-zero wheel', edge: -2.70, tone: 'mid' },
  { name: 'Slots — Lucky Reels', sub: 'This floor’s 5-reel machine', edge: -4.50, tone: 'bad', dynamic: 'slots' },
  { name: 'Roulette (American)', sub: 'Double-zero wheel ? every bet 5.26%', edge: -5.26, tone: 'bad' }
];
const CASINO_GAME_ORDER = ['blackjack', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots'];
const CASINO_GAME_NAMES = {
  blackjack: 'Blackjack', baccarat: 'Baccarat', craps: 'Crapless Craps', roulette: 'Roulette',
  videopoker: 'Video Poker', threecard: '3-Card Poker', slots: 'Slots'
};
const FLOOR_GAMES = [
  { tab: 'table', name: 'Blackjack', glyph: '♠', accent: 'green', sub: '3:2 · counting tools', edge: 'House edge 0.43% base' },
  { tab: 'baccarat', name: 'Baccarat', glyph: 'B', accent: 'blue', sub: 'Punto banco · 8 decks', edge: 'Banker house edge 1.06%' },
  { tab: 'craps', name: 'Crapless Craps', glyph: '7', accent: 'emerald', sub: 'Standalone bubble machine', edge: 'Pass house edge 5.38%' },
  { tab: 'roulette', name: 'Roulette', glyph: '0', accent: 'red', sub: 'American or European wheel', edge: 'House edge 2.70–5.26%' },
  { tab: 'videopoker', name: 'Video Poker', glyph: '♥', accent: 'violet', sub: '9/6 Jacks or Better', edge: 'House edge 0.46%' },
  { tab: 'threecard', name: '3-Card Poker', glyph: '3', accent: 'gold', sub: 'Ante + Play · Pair Plus', edge: 'House edge 2.01%' },
  { tab: 'slots', name: 'Lucky Reels', glyph: '★', accent: 'gold', sub: '5 reels · 10 fixed lines', edge: 'House edge 3.96%' },
  { tab: 'learn', name: 'Train', glyph: '♣', accent: 'emerald', sub: 'Counting school · drills', edge: 'Basic Strategy · Learn · Drills', info: true }
];

/* ============================================================
   GLOBAL LIVE LEADERBOARD (shared public JSON bin) + test friends
   ============================================================ */
const LIVE_BOARD_URL = 'https://jsonstorage.com/Di7fXXy-Giitlo';
const LIVE_BOARD_KEY = 'kx6dDtO9biZ-e-wuQrhlNcU3CTYHZLd2';
const LIVE_BOARD_CACHE = 'countlab_liveboard_cache_v1';
const TEST_FRIENDS_KEY = 'countlab_test_friends_v1';
const LIVE_PLAYER_KEY = 'countlab_player_id_v1';
const LIVE_MAX_PLAYERS = 400;
const LIVE_POLL_MS = 7000;

function csPlayerId() {
  try {
    let id = localStorage.getItem(LIVE_PLAYER_KEY);
    if (!id || !/^p_[a-z0-9]{6,}$/i.test(id)) {
      id = 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem(LIVE_PLAYER_KEY, id);
    }
    return id;
  } catch (e) {
    return 'p_localplayer';
  }
}
const CASINO_PLAYER_ID = csPlayerId();

function csCleanSnap(snap) {
  if (!snap || typeof snap !== 'object') return null;
  const num = (v, d) => (isFinite(+v) ? +v : d);
  return {
    bankroll: Math.max(0, csRound2(num(snap.bankroll, 1000))),
    handle: Math.max(0, csRound2(num(snap.handle, 0))),
    ev: csRound4(num(snap.ev, 0)),
    net: csRound2(num(snap.net, 0)),
    rounds: Math.max(0, Math.floor(num(snap.rounds, 0))),
    reloaded: Math.max(0, csRound2(num(snap.reloaded, 0)))
  };
}
function csCleanLiveEntry(e) {
  if (!e || typeof e !== 'object') return null;
  const id = String(e.id || '').slice(0, 48);
  if (!/^[\w-]{3,48}$/.test(id)) return null;
  const snap = csCleanSnap(e.snap);
  if (!snap) return null;
  return {
    id,
    name: csSanitizeName(e.name),
    isHost: false,
    isYou: false,
    snap,
    updated: Math.max(0, +e.updated || 0),
    test: !!e.test
  };
}

const liveBoard = {
  players: {}, loaded: false, loading: false, pushing: false, error: '',
  lastFetch: 0, lastPush: 0, lastPushKey: '', started: false,
  pollTimer: null, pushTimer: null, dirty: false
};
(function loadLiveCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(LIVE_BOARD_CACHE) || 'null');
    if (raw && raw.players && typeof raw.players === 'object') {
      Object.keys(raw.players).forEach((id) => {
        const e = csCleanLiveEntry(raw.players[id]);
        if (e) liveBoard.players[e.id] = e;
      });
    }
  } catch (e) {}
})();

let testFriends = (function loadTestFriends() {
  try {
    const arr = JSON.parse(localStorage.getItem(TEST_FRIENDS_KEY) || '[]');
    return Array.isArray(arr) ? arr.map(csCleanLiveEntry).filter(Boolean).map((e) => Object.assign(e, { test: true })) : [];
  } catch (e) { return []; }
})();
function csSaveTestFriends() {
  try { localStorage.setItem(TEST_FRIENDS_KEY, JSON.stringify(testFriends)); } catch (e) {}
}
function csSelfEntry() {
  const rid = floor.role === 'guest' && floor.myId ? floor.myId : floor.role === 'host' ? 'h' : CASINO_PLAYER_ID;
  return { id: rid, name: casinoState.name, isYou: true, isHost: floor.role === 'host', snap: csSelfSnap() };
}
function csIsDefaultGhost(e) {
  return !!e && e.name === 'Player' && e.id !== CASINO_PLAYER_ID;
}
function csLiveBoardEntries() {
  const self = csSelfEntry();
  const map = new Map();
  map.set(self.id, self);
  Object.keys(liveBoard.players).forEach((id) => {
    if (id === CASINO_PLAYER_ID) return;
    const e = csCleanLiveEntry(liveBoard.players[id]);
    if (e && !csIsDefaultGhost(e)) map.set(e.id, e);
  });
  return Array.from(map.values());
}
function csLiveCount() {
  let n = 0;
  const selfPushed = liveBoard.players[CASINO_PLAYER_ID] || liveBoard.loaded || true;
  csLiveBoardEntries().forEach((e) => { if (!e.test) n++; });
  return n;
}
function csOwnLiveEntry() {
  return { id: CASINO_PLAYER_ID, name: casinoState.name, snap: csSelfSnap(), updated: Date.now() };
}
function liveBoardFetch() {
  if (liveBoard.loading) return Promise.resolve(liveBoard.players);
  liveBoard.loading = true;
  return fetch(LIVE_BOARD_URL, { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((data) => {
      const players = data && data.players && typeof data.players === 'object' ? data.players : {};
      const cleaned = {};
      Object.keys(players).forEach((id) => {
        if (id === CASINO_PLAYER_ID) return;
        const e = csCleanLiveEntry(players[id]);
        if (e && !csIsDefaultGhost(e)) { e.test = false; cleaned[e.id] = e; }
      });
      if (liveBoard.players[CASINO_PLAYER_ID]) cleaned[CASINO_PLAYER_ID] = liveBoard.players[CASINO_PLAYER_ID];
      liveBoard.players = cleaned;
      liveBoard.loaded = true;
      liveBoard.loading = false;
      liveBoard.error = '';
      liveBoard.lastFetch = Date.now();
      try { localStorage.setItem(LIVE_BOARD_CACHE, JSON.stringify({ v: 1, players: cleaned, saved: Date.now() })); } catch (e) {}
      try { Casino.renderBoards(); } catch (e) {}
      try { Casino.renderRoomUI(); } catch (e) {}
      try { if (typeof activeTab !== 'undefined' && (activeTab === 'casino' || activeTab === 'leaderboard')) Casino.renderFloor(); } catch (e) {}
      return cleaned;
    })
    .catch((err) => {
      liveBoard.loading = false;
      liveBoard.error = String((err && err.message) || err || 'offline');
      try { Casino.renderRoomUI(); } catch (e) {}
      try { if (typeof activeTab !== 'undefined' && (activeTab === 'casino' || activeTab === 'leaderboard')) Casino.renderFloor(); } catch (e) {}
      return liveBoard.players;
    });
}
function liveBoardPush() {
  if (liveBoard.pushing) { liveBoard.dirty = true; return Promise.resolve(true); }
  /* Don't crowd the public board with unnamed default "Player" rows before the first bet. */
  if ((casinoState.name === 'Player') && !(casinoState.handle > 0 || casinoState.rounds > 0)) {
    return Promise.resolve(false);
  }
  const own = csOwnLiveEntry();
  const ownKey = JSON.stringify({ name: own.name, snap: own.snap });
  if (liveBoard.lastPush && ownKey === liveBoard.lastPushKey && Date.now() - liveBoard.lastPush < 12000) {
    return Promise.resolve(true);
  }
  liveBoard.pushing = true;
  liveBoard.dirty = false;
  return fetch(LIVE_BOARD_URL, { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((data) => {
      const players = data && data.players && typeof data.players === 'object' ? data.players : {};
      const clean = {};
      Object.keys(players).forEach((id) => {
        if (id === CASINO_PLAYER_ID) return;
        const e = csCleanLiveEntry(players[id]);
        if (e && !csIsDefaultGhost(e)) { e.test = false; clean[e.id] = e; }
      });
      clean[CASINO_PLAYER_ID] = Object.assign({}, own, { updated: Date.now(), test: false });
      const ids = Object.keys(clean);
      if (ids.length > LIVE_MAX_PLAYERS) {
        ids.sort((a, b) => (clean[b].updated || 0) - (clean[a].updated || 0));
        ids.slice(LIVE_MAX_PLAYERS).forEach((id) => delete clean[id]);
      }
      const payload = { v: 1, updated: Date.now(), players: clean };
      return fetch(LIVE_BOARD_URL, {
        method: 'PUT',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Bin-Key': LIVE_BOARD_KEY },
        body: JSON.stringify(payload)
      }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(() => {
          liveBoard.players = clean;
          liveBoard.loaded = true;
          liveBoard.error = '';
          liveBoard.lastFetch = Date.now();
          liveBoard.lastPush = Date.now();
          liveBoard.lastPushKey = ownKey;
          liveBoard.pushing = false;
          try { localStorage.setItem(LIVE_BOARD_CACHE, JSON.stringify({ v: 1, players: clean, saved: Date.now() })); } catch (e) {}
          try { Casino.renderBoards(); } catch (e) {}
          try { Casino.renderRoomUI(); } catch (e) {}
          try { if (typeof activeTab !== 'undefined' && (activeTab === 'casino' || activeTab === 'leaderboard')) Casino.renderFloor(); } catch (e) {}
          return true;
        });
    })
    .catch((err) => {
      liveBoard.pushing = false;
      liveBoard.error = String((err && err.message) || err || 'offline');
      try { Casino.renderRoomUI(); } catch (e) {}
      return false;
    })
    .finally(() => {
      liveBoard.pushing = false;
      if (liveBoard.dirty) { liveBoard.dirty = false; liveSchedulePush(150); }
    });
}
function liveSchedulePush(delay) {
  liveBoard.dirty = true;
  if (liveBoard.pushTimer) return;
  liveBoard.pushTimer = setTimeout(() => {
    liveBoard.pushTimer = null;
    if (floor.role !== 'off') { liveBoard.dirty = false; return; }
    liveBoardPush();
  }, delay == null ? 1200 : delay);
}
function liveStart() {
  if (liveBoard.started) return;
  liveBoard.started = true;
  liveBoardFetch();
  liveSchedulePush(900);
  liveBoard.pollTimer = setInterval(() => {
    if (document.hidden) return;
    liveBoardFetch();
  }, LIVE_POLL_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) liveBoardFetch();
  });
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('#tabs [data-tab="leaderboard"]')) liveBoardFetch();
  });
}

function csRound2(n) { return Math.round(((+n || 0) + Number.EPSILON) * 100) / 100; }
function csRound4(n) { return Math.round(((+n || 0) + Number.EPSILON) * 10000) / 10000; }
function csMoney(n, digits) {
  const d = digits == null ? (Math.abs(n % 1) > 1e-9 ? 2 : 0) : digits;
  const sign = n < 0 ? '-' : '';
  return sign + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
function csSigned(n) {
  const v = Math.abs(n) < 0.005 ? 0 : n;
  return (v > 0 ? '+' : v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function csPct(v, digits) {
  const d = digits == null ? 2 : digits;
  const n = Math.abs(v) < 0.0005 ? 0 : v;
  return (n > 0 ? '+' : n < 0 ? '-' : '') + Math.abs(n).toFixed(d) + '%';
}
function csEdgeText(pct) {
  return pct == null ? '—' : csPct(pct, 2);
}
function csSanitizeName(raw) {
  const s = String(raw == null ? '' : raw).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  return s || 'Player';
}

function csDefaultState() {
  return {
    v: 1,
    name: 'Player',
    bankroll: 1000,
    start: 1000,
    reloaded: 0,
    handle: 0,
    ev: 0,
    net: 0,
    rounds: 0,
    wins: 0,
    losses: 0,
    pushes: 0,
    bestWin: 0,
    peak: 1000,
    byGame: {},
    created: Date.now(),
    updated: Date.now()
  };
}
function csGameStats(st, game) {
  if (!st.byGame[game]) st.byGame[game] = { handle: 0, ev: 0, net: 0, rounds: 0, wins: 0, losses: 0 };
  const g = st.byGame[game];
  ['handle', 'ev', 'net', 'rounds', 'wins', 'losses'].forEach((k) => { if (typeof g[k] !== 'number' || !isFinite(g[k])) g[k] = 0; });
  return g;
}
function csLoadState() {
  const d = csDefaultState();
  try {
    const raw = localStorage.getItem(CASINO_KEY);
    if (!raw) return d;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return d;
    const st = Object.assign(d, p);
    st.name = csSanitizeName(st.name);
    ['bankroll', 'reloaded', 'handle', 'ev', 'net', 'rounds', 'wins', 'losses', 'pushes', 'bestWin', 'peak'].forEach((k) => {
      if (typeof st[k] !== 'number' || !isFinite(st[k])) st[k] = d[k];
    });
    st.bankroll = Math.max(0, csRound2(st.bankroll));
    st.byGame = st.byGame && typeof st.byGame === 'object' ? st.byGame : {};
    CASINO_GAME_ORDER.forEach((g) => csGameStats(st, g));
    return st;
  } catch (e) { return d; }
}

const casinoState = csLoadState();

/* ============================================================
   FLOOR ROOM (friends leaderboard over PeerJS)
   ============================================================ */
const FLOOR_PREFIX = 'countlab-floor1-';
const FLOOR_PROTO = 1;
const FLOOR_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FLOOR_MAX_PLAYERS = 8;
const floor = {
  role: 'off', code: '', myId: '', peer: null, conn: null, conns: [], players: [],
  board: null, msg: '', msgKind: '', leaving: false, nextPid: 0, timer: null, bcTimer: null, upTimer: null
};

function csSelfSnap() {
  return {
    bankroll: casinoState.bankroll, handle: casinoState.handle, ev: casinoState.ev,
    net: casinoState.net, rounds: casinoState.rounds, reloaded: casinoState.reloaded
  };
}
function csSnapEdge(snap) {
  if (!snap || !(snap.handle > 0)) return null;
  return (snap.ev / snap.handle) * 100;
}
function csValidEntry(e) {
  return e && typeof e === 'object' && e.snap && typeof e.snap === 'object' && isFinite(+e.snap.handle) && isFinite(+e.snap.ev);
}

function csSoloBoardEntries() {
  return [csSelfEntry()];
}
function csRoomEntries() {
  if (floor.role === 'host') {
    return floor.players.map((p) => ({
      id: p.id, name: p.id === 'h' ? casinoState.name : p.name, isYou: p.id === 'h', isHost: p.id === 'h',
      snap: p.id === 'h' ? csSelfSnap() : p.snap
    }));
  }
  if (floor.role === 'guest' && floor.board) {
    return floor.board.map((p) => ({ id: p.id, name: p.name, isHost: !!p.isHost, isYou: p.id === floor.myId, snap: p.snap }));
  }
  return csSoloBoardEntries();
}

/* ============================================================
   CORE API
   ============================================================ */
const Casino = {
  state: casinoState,
  MIN_HANDLE: CASINO_MIN_HANDLE,
  MIN_BET: 5,

  bank() { return casinoState.bankroll; },
  setBank(v) {
    const nv = Math.max(0, csRound2(v));
    if (nv === casinoState.bankroll) return;
    casinoState.bankroll = nv;
    if (nv > casinoState.peak) casinoState.peak = nv;
    this.persist(true);
  },
  addBank(delta) { this.setBank(casinoState.bankroll + (+delta || 0)); },
  reload(amount) {
    const amt = amount == null ? 500 : +amount;
    casinoState.reloaded = csRound2(casinoState.reloaded + amt);
    casinoState.bankroll = csRound2(casinoState.bankroll + amt);
    if (casinoState.bankroll > casinoState.peak) casinoState.peak = casinoState.bankroll;
    floorMsg(amt > 0 ? 'Reloaded ' + csMoney(amt) + ' to your vault.' : '', 'info');
    this.persist(true);
  },
  noteReload(amount) {
    const amt = +amount || 0;
    if (amt <= 0) return;
    casinoState.reloaded = csRound2(casinoState.reloaded + amt);
    casinoState.updated = Date.now();
    this.persist(false);
  },
  canReload() { return casinoState.bankroll < 5 - 1e-9; },

  recordWager(game, amount, edge) {
    const amt = +amount || 0;
    if (!(amt > 0)) return;
    const e = +edge || 0;
    const g = csGameStats(casinoState, game);
    const ev = amt * e;
    casinoState.handle = csRound4(casinoState.handle + amt);
    casinoState.ev = csRound4(casinoState.ev + ev);
    g.handle = csRound4(g.handle + amt);
    g.ev = csRound4(g.ev + ev);
    casinoState.updated = Date.now();
    this.persist(true);
  },
  /* reverse a wager that was taken down or replaced before it ever resolved */
  unrecordWager(game, amount, edge) {
    const amt = +amount || 0;
    if (!(amt > 0)) return;
    const e = +edge || 0;
    const g = csGameStats(casinoState, game);
    const ev = amt * e;
    casinoState.handle = Math.max(0, csRound4(casinoState.handle - amt));
    casinoState.ev = csRound4(casinoState.ev - ev);
    if (Math.abs(casinoState.ev) < 1e-6) casinoState.ev = 0;
    g.handle = Math.max(0, csRound4(g.handle - amt));
    g.ev = csRound4(g.ev - ev);
    if (Math.abs(g.ev) < 1e-6) g.ev = 0;
    casinoState.updated = Date.now();
    this.persist(false);
  },
  recordResult(game, net, opts) {
    const n = csRound2(net || 0);
    const o = opts || {};
    const g = csGameStats(casinoState, game);
    casinoState.net = csRound2(casinoState.net + n);
    g.net = csRound2(g.net + n);
    casinoState.rounds += 1; g.rounds += 1;
    if (n > 0.004) {
      casinoState.wins += 1; g.wins += 1;
      if (n > casinoState.bestWin) casinoState.bestWin = n;
    } else if (n < -0.004) {
      casinoState.losses += 1; g.losses += 1;
    } else {
      casinoState.pushes += 1;
    }
    if (o.vault) {
      casinoState.bankroll = Math.max(0, csRound2(casinoState.bankroll + n));
      if (casinoState.bankroll > casinoState.peak) casinoState.peak = casinoState.bankroll;
    }
    casinoState.updated = Date.now();
    this.persist(true);
  },
  /* blackjack: vault is credited/debited here along with the career record */
  recordBlackjack(wager, net, tc) {
    const w = +wager || 0;
    if (!(w > 0) && Math.abs(+net || 0) < 0.005) return;
    const edge = this.blackjackEdge(tc);
    this.recordWager('blackjack', w, edge);
    this.recordResult('blackjack', net, { vault: true });
  },
  blackjackEdge(tc) {
    /* 6D, S17, DAS, 3:2. Base edge ≈ 0.43%; each true-count point ≈ 0.50%. */
    return -0.0043 + 0.0050 * (+tc || 0);
  },

  edgePct() { return casinoState.handle > 0 ? (casinoState.ev / casinoState.handle) * 100 : null; },
  edge() { return casinoState.handle > 0 ? casinoState.ev / casinoState.handle : 0; },
  profit() { return casinoState.net; },

  setName(raw) {
    const n = csSanitizeName(raw);
    if (n === casinoState.name) return;
    casinoState.name = n;
    casinoState.updated = Date.now();
    this.persist(true);
    floorSendUpdate();
  },
  resetCareer() {
    const keepName = casinoState.name;
    const fresh = csDefaultState();
    fresh.name = keepName;
    Object.keys(casinoState).forEach((k) => { delete casinoState[k]; });
    Object.assign(casinoState, fresh);
    CASINO_GAME_ORDER.forEach((g) => csGameStats(casinoState, g));
    floorMsg('Career reset — back to a fresh $1,000 vault.', 'info');
    this.persist(true);
    ['bcRender', 'baccRender', 'rouRender', 'vpRender', 'tcpRender', 'slotRender'].forEach((fn) => {
      if (typeof window[fn] === 'function') { try { window[fn](); } catch (e) {} }
    });
  },

  persist(bumpFloor) {
    try { localStorage.setItem(CASINO_KEY, JSON.stringify(casinoState)); } catch (e) {}
    this.refreshHeader();
    if (typeof activeTab !== 'undefined' && (activeTab === 'casino' || activeTab === 'leaderboard')) {
      this.renderFloor();
      this.renderLeaderboard();
    }
    if (bumpFloor) floorScheduleSync();
    liveSchedulePush(1000);
  },

  /* ---------- UI: header ---------- */
  refreshHeader() {
    const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    set('hdrBank', csMoney(casinoState.bankroll));
    const ep = this.edgePct();
    const edgeEl = document.getElementById('hdrEdge');
    if (edgeEl) {
      edgeEl.textContent = csEdgeText(ep);
      edgeEl.className = 'hdr-chip edge' + (ep == null ? '' : ep > 0.0005 ? ' pos' : ep < -0.0005 ? ' neg' : '');
    }
    set('hdrName', casinoState.name);
    const av = document.getElementById('hdrAvatar');
    if (av) av.textContent = casinoState.name.slice(0, 1).toUpperCase();
  },

  /* ---------- UI: floor ---------- */
  renderFloorGames() {
    const box = document.getElementById('floorGames');
    if (!box) return;
    if (box.dataset.ready !== '1') {
      box.innerHTML = FLOOR_GAMES.map((g) =>
        '<button type="button" class="game-tile accent-' + g.accent + (g.info ? ' game-tile-info' : '') + '" data-goto-tab="' + g.tab + '">' +
          '<span class="game-glyph" aria-hidden="true">' + g.glyph + '</span>' +
          '<span class="game-tile-copy">' +
            '<span class="game-tile-name">' + g.name + '</span>' +
            '<span class="game-tile-sub">' + g.sub + '</span>' +
            '<span class="game-tile-meta">' + g.edge + '</span>' +
          '</span>' +
          '<span class="game-tile-go" aria-hidden="true">›</span>' +
        '</button>'
      ).join('');
      box.dataset.ready = '1';
    }
  },
  renderFloor() {
    this.renderFloorGames();
    const statsEl = document.getElementById('floorStats');
    if (statsEl) {
      const ep = this.edgePct();
      const rank = this.myRank();
      const rankNote = rank ? '#' + rank + (floor.role !== 'off' ? ' of ' + this.boardEntries().length : ' on the live board') : 'Play a hand to start — EV ÷ wagered';
      statsEl.innerHTML =
        '<div class="fs-tile hero ' + (ep == null ? '' : ep > 0.0005 ? 'pos' : ep < -0.0005 ? 'neg' : '') + '">' +
          '<span>Your edge (Advantage Rating)</span><b id="floorEdgeBig">' + csEdgeText(ep) + '</b><em title="' + rankNote + '">' + rankNote + '</em>' +
        '</div>' +
        '<div class="fs-tile"><span>Vault</span><b>' + csMoney(casinoState.bankroll) + '</b></div>' +
        '<div class="fs-tile"><span>Net profit</span><b class="' + (casinoState.net > 0.004 ? 'pos' : casinoState.net < -0.004 ? 'neg' : '') + '">' + csSigned(casinoState.net) + '</b></div>' +
        '<div class="fs-tile"><span>Wagered</span><b>' + csMoney(casinoState.handle) + '</b></div>';
    }
    const reloadBtn = document.getElementById('floorReload');
    if (reloadBtn) reloadBtn.hidden = !this.canReload();
    const nameInput = document.getElementById('floorName');
    if (nameInput && document.activeElement !== nameInput) nameInput.value = casinoState.name;
    const roomName = document.getElementById('floorRoomName');
    if (roomName && document.activeElement !== roomName) roomName.value = casinoState.name;
    this.renderBoards();
  },

  boardEntries() {
    const inRoom = floor.role === 'host' || floor.role === 'guest';
    let list = (inRoom ? csRoomEntries() : csLiveBoardEntries()).slice();
    testFriends.forEach((t) => { if (!list.some((e) => e.id === t.id)) list.push(t); });
    list = list.filter(csValidEntry);
    if (!list.length) list = [csSelfEntry()];
    if (!list.some((e) => e.isYou)) list.push(csSelfEntry());
    return list;
  },
  rankedEntries() {
    const list = this.boardEntries().map((e) => {
      const handle = +e.snap.handle || 0;
      const net = +e.snap.net || 0;
      const rounds = +e.snap.rounds || 0;
      return { e: e, edge: csSnapEdge(e.snap), handle: handle, net: net, played: handle > 0 || rounds > 0 || Math.abs(net) > 0.004 };
    });
    /* Primary standing: net profit. Edge breaks ties, then wager handle. */
    const ranked = list.filter((x) => x.played)
      .sort((a, b) => (b.net - a.net) || ((b.edge == null ? -999 : b.edge) - (a.edge == null ? -999 : a.edge)) || (b.handle - a.handle));
    const unranked = list.filter((x) => !x.played)
      .sort((a, b) => (b.handle - a.handle) || (b.net - a.net));
    return { ranked: ranked, unranked: unranked };
  },
  myRank() {
    const r = this.rankedEntries().ranked;
    const i = r.findIndex((x) => x.e.isYou);
    return i >= 0 ? i + 1 : null;
  },
  boardRowsHTML(limit, opts) {
    const o = opts || {};
    const r = this.rankedEntries();
    const rows = r.ranked.concat(r.unranked);
    const shown = limit ? rows.slice(0, limit) : rows;
    const allMarks = this.benchMarks();
    let html = '';
    if (!shown.length) html += '<div class="lb-empty">No players yet.</div>';
    shown.forEach((x) => {
      const rank = x.played ? '#' + (r.ranked.indexOf(x) + 1) : '—';
      const tone = x.edge == null ? '' : x.edge > 0.0005 ? 'pos' : x.edge < -0.0005 ? 'neg' : '';
      html += '<div class="lb-row' + (x.e.isYou ? ' is-you' : '') + '">' +
        '<span class="lb-rank">' + rank + '</span>' +
        '<span class="lb-who"><b>' + this.esc(x.e.name) + '</b>' + (x.e.isYou ? '<em>you</em>' : '') + (x.e.isHost && !x.e.isYou ? '<em class="host">host</em>' : '') + (x.e.test ? '<em class="test">test</em>' : '') +
          '<small>' + (x.e.test ? 'test friend' : x.handle > 0 ? csMoney(x.handle) + ' wagered' : 'no bets yet — pick a table on the floor') + '</small></span>' +
        '<span class="lb-profit ' + (x.net > 0.004 ? 'pos' : x.net < -0.004 ? 'neg' : '') + '">' + csSigned(x.net) + '</span>' +
        '<span class="lb-edge ' + tone + '">' + (x.played ? csEdgeText(x.edge) : '—') + '</span>' +
      '</div>';
    });
    const realPlayed = r.ranked.filter((x) => !x.e.test).length;
    if (!realPlayed) {
      html += '<p class="lb-empty">No one has posted a score yet — be the first. Pick a table or machine and place a bet to get ranked.</p>';
    }
    const marks = o.compact ? allMarks.slice(0, 3) : allMarks;
    const marksHTML = marks.map((b, i) => {
      return '<div class="lb-row lb-mark">' +
        '<span class="lb-rank">' + (b.edge > 0 ? '★' : (i + 1)) + '</span>' +
        '<span class="lb-who"><b>' + b.name + '</b><small>' + b.sub + '</small></span>' +
        '<span class="lb-profit mark">—</span>' +
        '<span class="lb-edge ' + b.tone + '">' + csPct(b.edge) + '</span>' +
      '</div>';
    }).join('');
    if (marksHTML) {
      if (o.compact) {
        html += '<div class="lb-sep"><span>House marks to beat</span></div>' + marksHTML;
      } else {
        html += '<details class="lb-marks-fold"><summary>House marks to beat (' + allMarks.length + ')</summary>' + marksHTML + '</details>';
      }
    }
    return html;
  },
  benchMarks() {
    const slotEdge = (typeof SLOTS_RTP === 'number') ? csRound2(SLOTS_RTP * 100 - 100) : null;
    const slotRtp = (typeof SLOTS_RTP === 'number') ? (SLOTS_RTP * 100).toFixed(2) : null;
    return CASINO_BENCHMARKS.filter((b) => !b.dynamic || slotEdge != null).map((b) => {
      const out = Object.assign({}, b);
      if (b.dynamic === 'slots') { out.edge = slotEdge; out.sub = 'Lucky Reels · RTP ' + slotRtp + '%'; }
      return out;
    }).sort((a, b) => b.edge - a.edge);
  },
  renderBoards() {
    const f = document.getElementById('floorBoard');
    if (f) f.innerHTML = this.boardRowsHTML(9, { compact: true });
    const m = document.getElementById('leaderBoardMain');
    if (m) m.innerHTML = this.boardRowsHTML(0, { main: true });
  },

  renderLeaderboard() {
    this.renderBoards();
    const byGame = document.getElementById('leaderByGame');
    if (byGame) {
      let html = '';
      const played = CASINO_GAME_ORDER.filter((g) => {
        const s = csGameStats(casinoState, g);
        return s.rounds > 0 || s.handle > 0;
      });
      if (!played.length) {
        html = '<p class="small lb-empty">No settled bets yet — play a hand on the floor and your record starts here.</p>';
      } else {
        played.forEach((g) => {
          const s = csGameStats(casinoState, g);
          const ep = s.handle > 0 ? (s.ev / s.handle) * 100 : null;
          html += '<div class="lgb-row">' +
            '<span class="lgb-name">' + CASINO_GAME_NAMES[g] + '<small>' + s.rounds + ' settled</small></span>' +
            '<span class="lgb-cell"><small>Wagered</small><b>' + csMoney(s.handle) + '</b></span>' +
            '<span class="lgb-cell"><small>Your edge</small><b class="' + (ep == null ? '' : ep > 0.0005 ? 'pos' : ep < -0.0005 ? 'neg' : '') + '">' + csEdgeText(ep) + '</b></span>' +
            '<span class="lgb-cell"><small>Net</small><b class="' + (s.net > 0.004 ? 'pos' : s.net < -0.004 ? 'neg' : '') + '">' + csSigned(s.net) + '</b></span>' +
          '</div>';
        });
      }
      byGame.innerHTML = html;
    }
    this.renderRoomUI();
  },

  esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },

  onShowTab(name) {
    if (name === 'casino') this.renderFloor();
    if (name === 'leaderboard') this.renderLeaderboard();
    /* keep the header wallet current when entering a game tab */
    if (['table', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots'].indexOf(name) >= 0) {
      if (name === 'baccarat' && typeof baccRender === 'function') baccRender();
      if (name === 'craps' && typeof bcRender === 'function') bcRender();
    }
  }
};
window.Casino = Casino;

/* ============================================================
   FRIENDS ROOM — host-authoritative leaderboard relay
   ============================================================ */
function floorMsg(text, kind) {
  floor.msg = text || '';
  floor.msgKind = kind || '';
  const el = document.getElementById('floorRoomMsg');
  if (el) { el.textContent = floor.msg; el.className = 'small lb-msg' + (floor.msgKind ? ' ' + floor.msgKind : ''); }
}
function floorGenCode() {
  let s = '';
  for (let i = 0; i < 4; i++) s += FLOOR_CODE_CHARS[Math.floor(Math.random() * FLOOR_CODE_CHARS.length)];
  return s;
}
function floorPeerErrText(err) {
  const t = err && err.type ? err.type : '';
  if (t === 'peer-unavailable') return 'No room found with that code. Check the code and that the host still has the room open.';
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return 'Could not reach the room service. Check your internet connection and try again.';
  if (t === 'browser-incompatible') return 'This browser does not support WebRTC rooms.';
  return 'Connection problem' + (t ? ' (' + t + ')' : '') + '. Try again.';
}
function floorCloseNet(notify) {
  floor.leaving = true;
  clearInterval(floor.timer); floor.timer = null;
  clearTimeout(floor.bcTimer); floor.bcTimer = null;
  clearTimeout(floor.upTimer); floor.upTimer = null;
  if (notify && floor.role === 'host') {
    floor.players.forEach((p) => {
      if (p.conn) { floorSend(p.conn, { t: 'closed', reason: 'The host closed the room.' }); try { p.conn.close(); } catch (e) {} }
    });
  }
  if (floor.conn) { try { floor.conn.close(); } catch (e) {} floor.conn = null; }
  floor.conns.forEach((c) => { try { c.close(); } catch (e) {} });
  floor.conns = [];
  if (floor.peer) { try { floor.peer.destroy(); } catch (e) {} floor.peer = null; }
  floor.players = [];
  floor.board = null;
  floor.code = '';
  floor.role = 'off';
  floor.myId = '';
}
function floorSend(conn, msg) { try { if (conn && conn.open !== false) conn.send(msg); } catch (e) {} }

function floorHostBoardMsg() {
  return {
    t: 'board', code: floor.code,
    players: floor.players.map((p) => ({
      id: p.id, name: p.id === 'h' ? casinoState.name : p.name, isHost: p.id === 'h',
      snap: p.id === 'h' ? csSelfSnap() : p.snap
    }))
  };
}
function floorBroadcast() {
  if (floor.role !== 'host') return;
  const msg = floorHostBoardMsg();
  floor.players.forEach((p) => { if (p.conn) floorSend(p.conn, msg); });
  floor.board = msg.players;
  Casino.renderBoards();
}
function floorScheduleSync() {
  if (floor.role === 'host') {
    if (floor.bcTimer) return;
    floor.bcTimer = setTimeout(() => { floor.bcTimer = null; floorBroadcast(); }, 80);
  } else if (floor.role === 'guest') {
    if (floor.upTimer) return;
    floor.upTimer = setTimeout(() => { floor.upTimer = null; floorSendUpdate(); }, 80);
  }
}
function floorSendUpdate() {
  if (floor.role !== 'guest' || !floor.conn) return;
  floorSend(floor.conn, { t: 'update', name: casinoState.name, snap: csSelfSnap() });
}

function floorHostAccept(conn) {
  floor.conns.push(conn);
  let pid = null;
  const drop = () => {
    const i = floor.conns.indexOf(conn);
    if (i >= 0) floor.conns.splice(i, 1);
    if (pid) {
      const p = floor.players.find((x) => x.id === pid);
      if (p && p.conn === conn) {
        floor.players = floor.players.filter((x) => x.id !== pid);
        floorBroadcast();
        Casino.renderRoomUI();
      }
    }
  };
  conn.on('data', (msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (!pid) {
      if (msg.t !== 'hello') return;
      if (msg.v !== FLOOR_PROTO) { floorSend(conn, { t: 'reject', reason: 'Version mismatch — both players need the same CountLab version.' }); try { conn.close(); } catch (e) {} drop(); return; }
      if (floor.players.filter((p) => p.conn).length >= FLOOR_MAX_PLAYERS) {
        floorSend(conn, { t: 'reject', reason: 'Room is full (' + FLOOR_MAX_PLAYERS + ' players max).' }); try { conn.close(); } catch (e) {} drop(); return;
      }
      pid = 'g' + (++floor.nextPid);
      const p = { id: pid, name: csSanitizeName(msg.name), isHost: false, conn: conn, snap: msg.snap && typeof msg.snap === 'object' ? msg.snap : { bankroll: 1000, handle: 0, ev: 0, net: 0, rounds: 0 } };
      floor.players.push(p);
      floorSend(conn, { t: 'welcome', id: pid, code: floor.code, board: floorHostBoardMsg().players });
      floorBroadcast();
      Casino.renderRoomUI();
      return;
    }
    const p = floor.players.find((x) => x.id === pid);
    if (!p) return;
    if (msg.t === 'update') {
      if (msg.snap && typeof msg.snap === 'object') p.snap = msg.snap;
      if (msg.name) p.name = csSanitizeName(msg.name);
      floorScheduleSync();
    }
  });
  conn.on('close', drop);
  conn.on('error', () => {});
}

function floorHostCreate() {
  if (typeof Peer === 'undefined') { floorMsg('Private rooms are not available right now. The live board still works — try refreshing, or re-download the site.', 'lose'); return; }
  floorCloseNet(false);
  floor.leaving = false;
  floor.role = 'host';
  floor.myId = 'h';
  floor.nextPid = 0;
  floor.players = [{ id: 'h', name: casinoState.name, isHost: true, conn: null, snap: csSelfSnap() }];
  floorMsg('Creating room…', 'info');
  Casino.renderRoomUI();
  let attempt = 0;
  const tryCode = () => {
    const code = floorGenCode();
    const id = FLOOR_PREFIX + code;
    let peer;
    try { peer = new Peer(id, { debug: 0 }); } catch (e) { floorFail('Could not start the room: ' + (e.message || e)); return; }
    floor.peer = peer;
    peer.on('open', () => {
      if (floor.peer !== peer) return;
      floor.code = code;
      floor.role = 'host';
      floor.msg = 'Room open — share the code. Friends can join from their own device.';
      floor.msgKind = 'info';
      try { sessionStorage.setItem('countlab_floor_code', code); } catch (e) {}
      floor.timer = setInterval(() => floorBroadcast(), 4000);
      floorBroadcast();
      Casino.renderRoomUI();
      floorMsg(floor.msg, floor.msgKind);
    });
    peer.on('connection', (conn) => { if (floor.peer === peer && floor.role === 'host') floorHostAccept(conn); });
    peer.on('error', (err) => {
      if (floor.peer !== peer) return;
      if (err && err.type === 'unavailable-id' && attempt < 6) { attempt++; try { peer.destroy(); } catch (e) {} setTimeout(tryCode, 100); return; }
      floorFail(floorPeerErrText(err));
    });
    peer.on('disconnected', () => { if (floor.role === 'host' && floor.peer === peer) { try { peer.reconnect(); } catch (e) {} } });
  };
  tryCode();
}
function floorFail(text) {
  floorCloseNet(false);
  floorMsg(text, 'lose');
  Casino.renderRoomUI();
}

function floorJoin() {
  const codeEl = document.getElementById('floorRoomCode');
  const code = String(codeEl ? codeEl.value : '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  if (code.length !== 4) { floorMsg('Enter the 4-character room code from the host.', 'lose'); return; }
  if (typeof Peer === 'undefined') { floorMsg('Private rooms are not available right now. The live board still works — try refreshing, or re-download the site.', 'lose'); return; }
  floorCloseNet(false);
  floor.leaving = false;
  floor.role = 'guest';
  floor.myId = '';
  floor.code = code;
  floor.board = null;
  floor.msg = 'Connecting to room ' + code + '…';
  floor.msgKind = 'info';
  Casino.renderRoomUI();
  floorMsg(floor.msg, floor.msgKind);
  let peer;
  try { peer = new Peer({ debug: 0 }); } catch (e) { floorFail('Could not start the connection: ' + (e.message || e)); return; }
  floor.peer = peer;
  let settled = false;
  let conn;
  const timer = setTimeout(() => { if (!settled) floorFail('Could not reach room ' + code + '. Check the code and that the host has the room open.'); }, 15000);
  const fail = (text) => { if (settled) return; settled = true; clearTimeout(timer); floorFail(text); };
  peer.on('open', () => {
    if (floor.peer !== peer) return;
    try { conn = peer.connect(FLOOR_PREFIX + code, { reliable: true }); } catch (e) { fail('Could not connect to room ' + code + '.'); return; }
    floor.conn = conn;
    conn.on('open', () => {
      floorSend(conn, { t: 'hello', v: FLOOR_PROTO, name: casinoState.name, snap: csSelfSnap() });
    });
    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (!settled) {
        if (msg.t === 'welcome') {
          settled = true; clearTimeout(timer);
          floor.myId = msg.id;
          floor.board = Array.isArray(msg.board) ? msg.board : [];
          floor.msg = 'Connected — the board updates live as everyone plays.';
          floor.msgKind = 'info';
          floor.timer = setInterval(() => floorSendUpdate(), 3500);
          floorBroadcastFromHost(msg.board);
          Casino.renderRoomUI();
          floorMsg(floor.msg, floor.msgKind);
        } else if (msg.t === 'reject') { fail(msg.reason || 'Could not join that room.'); }
        else if (msg.t === 'closed') { fail(msg.reason || 'The room closed.'); }
        return;
      }
      if (msg.t === 'board' && Array.isArray(msg.players)) { floorBroadcastFromHost(msg.players); }
      else if (msg.t === 'closed') { guestRoomClosed(msg.reason || 'The host closed the room.'); }
    });
    conn.on('close', () => { if (!settled) fail('Could not connect to room ' + code + '. Check the code and try again.'); else if (floor.role === 'guest') guestRoomClosed('The host closed the room.'); });
    conn.on('error', () => { if (!settled) fail('Connection error — check the code and try again.'); });
  });
  peer.on('error', (err) => {
    if (floor.peer !== peer) return;
    if (!settled) fail(floorPeerErrText(err));
    else if (floor.role === 'guest') guestRoomClosed(floorPeerErrText(err));
  });
  peer.on('disconnected', () => { if (floor.role === 'guest' && floor.peer === peer) { try { peer.reconnect(); } catch (e) {} } });
}
function floorBroadcastFromHost(players) {
  floor.board = players;
  Casino.renderBoards();
}
function guestRoomClosed(text) {
  floorCloseNet(false);
  floorMsg(text + ' You are back on the live board.', 'lose');
  Casino.renderLeaderboard();
}

function floorLeave() {
  const wasGuest = floor.role === 'guest';
  floorCloseNet(true);
  floor.msg = wasGuest ? 'Left the room — back on the live board.' : 'Room closed.';
  floor.msgKind = 'info';
  Casino.renderLeaderboard();
  floorMsg(floor.msg, floor.msgKind);
}

function floorCopyCode() {
  const done = (ok) => floorMsg(ok ? 'Room code ' + floor.code + ' copied.' : 'Copy failed — select and copy the code above.', ok ? 'info' : 'lose');
  const code = floor.code;
  if (!code) return;
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(() => done(true)).catch(() => done(false));
  else done(false);
}

Casino.renderRoomUI = function () {
  const solo = document.getElementById('floorRoomSolo');
  const active = document.getElementById('floorRoomActive');
  const status = document.getElementById('floorRoomStatus');
  if (!solo || !active) return;
  const inRoom = floor.role === 'host' || floor.role === 'guest';
  solo.hidden = inRoom;
  active.hidden = !inRoom;
  if (status) {
    if (floor.role === 'host') status.textContent = 'Hosting room ' + floor.code;
    else if (floor.role === 'guest') status.textContent = 'In room ' + (floor.code || '…');
    else if (liveBoard.loaded) {
      const n = csLiveCount();
      status.textContent = 'Live · ' + n + ' player' + (n === 1 ? '' : 's');
    } else if (liveBoard.error) status.textContent = 'Live board offline';
    else status.textContent = 'Live board…';
    status.className = 'lb-room-status' + (inRoom || liveBoard.loaded ? ' live' : '');
  }
  if (inRoom) {
    const codeEl = document.getElementById('floorRoomCodeShow');
    if (codeEl) codeEl.textContent = floor.code || '…';
    const badge = document.getElementById('floorRoomRole');
    if (badge) badge.textContent = floor.role === 'host' ? 'host' : 'guest';
    const el = document.getElementById('floorRoomMsg');
    if (el) { el.textContent = floor.msg; el.className = 'small lb-msg' + (floor.msgKind ? ' ' + floor.msgKind : ''); }
  } else {
    const el = document.getElementById('floorRoomMsg');
    if (el) { el.textContent = floor.msg; el.className = 'small lb-msg' + (floor.msgKind ? ' ' + floor.msgKind : ''); }
  }
  const nameInput = document.getElementById('floorRoomName');
  if (nameInput && document.activeElement !== nameInput) nameInput.value = casinoState.name;
};

Casino.addTestFriend = function (opts) {
  const o = opts || {};
  const nm = csSanitizeName(o.name || 'Test Player');
  const handle = Math.max(0, csRound2(+o.handle || 0));
  const edge = Math.max(-50, Math.min(60, +o.edge || 0));
  const net = csRound2(+o.net || 0);
  const id = 'test-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const entry = {
    id, name: nm, test: true, updated: Date.now(),
    snap: { bankroll: Math.max(0, csRound2(1000 + net)), handle, ev: csRound4(handle * edge / 100), net, rounds: Math.max(1, Math.round(handle / 10)), reloaded: 0 }
  };
  testFriends.push(entry);
  csSaveTestFriends();
  try { Casino.renderBoards(); Casino.renderRoomUI(); } catch (e) {}
  try { if (typeof activeTab !== 'undefined' && (activeTab === 'casino' || activeTab === 'leaderboard')) Casino.renderFloor(); } catch (e) {}
  return entry;
};
Casino.removeTestFriend = function (id) {
  const before = testFriends.length;
  testFriends = testFriends.filter((e) => e.id !== id);
  if (testFriends.length === before) return false;
  csSaveTestFriends();
  try { Casino.renderBoards(); Casino.renderRoomUI(); } catch (e) {}
  try { if (typeof activeTab !== 'undefined' && (activeTab === 'casino' || activeTab === 'leaderboard')) Casino.renderFloor(); } catch (e) {}
  return true;
};
Casino.clearTestFriends = function () {
  testFriends = [];
  csSaveTestFriends();
  try { Casino.renderBoards(); Casino.renderRoomUI(); } catch (e) {}
  try { if (typeof activeTab !== 'undefined' && (activeTab === 'casino' || activeTab === 'leaderboard')) Casino.renderFloor(); } catch (e) {}
};
Casino.getTestFriends = function () { return testFriends.slice(); };
Casino.refreshLiveBoard = function () { return liveBoardFetch(); };
Casino.pushLiveBoard = function () { liveBoard.lastPush = 0; liveBoard.lastPushKey = ''; return liveBoardPush(); };
Casino.liveStatus = function () { return { loaded: liveBoard.loaded, loading: liveBoard.loading, pushing: liveBoard.pushing, error: liveBoard.error, lastFetch: liveBoard.lastFetch, players: csLiveCount(), testFriends: testFriends.length }; };

/* ============================================================
   INIT
   ============================================================ */
function casinoInit() {
  CASINO_GAME_ORDER.forEach((g) => csGameStats(casinoState, g));
  const nameInput = document.getElementById('floorName');
  if (nameInput) {
    nameInput.value = casinoState.name;
    nameInput.addEventListener('change', () => { Casino.setName(nameInput.value); nameInput.value = casinoState.name; });
    nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nameInput.blur(); } });
  }
  const roomName = document.getElementById('floorRoomName');
  if (roomName) {
    roomName.value = casinoState.name;
    roomName.addEventListener('change', () => { Casino.setName(roomName.value); roomName.value = casinoState.name; });
    roomName.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); roomName.blur(); } });
  }
  const reloadBtn = document.getElementById('floorReload');
  if (reloadBtn) reloadBtn.addEventListener('click', () => { if (Casino.canReload()) Casino.reload(500); });
  const hdrWallet = document.getElementById('hdrWallet');
  if (hdrWallet) hdrWallet.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (activeTab !== 'casino') showTab('casino');
    if (b.id === 'hdrNameBtn') { const n = document.getElementById('floorName'); if (n) { try { n.focus(); n.select(); } catch (err) {} } }
  });

  /* leaderboard / room controls */
  const createBtn = document.getElementById('floorRoomCreate');
  if (createBtn) createBtn.addEventListener('click', floorHostCreate);
  const joinBtn = document.getElementById('floorRoomJoin');
  if (joinBtn) joinBtn.addEventListener('click', floorJoin);
  const codeInput = document.getElementById('floorRoomCode');
  if (codeInput) {
    codeInput.addEventListener('input', () => { codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });
    codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); floorJoin(); } });
  }
  const copyBtn = document.getElementById('floorRoomCopy');
  if (copyBtn) copyBtn.addEventListener('click', floorCopyCode);
  const leaveBtn = document.getElementById('floorRoomLeave');
  if (leaveBtn) leaveBtn.addEventListener('click', floorLeave);
  const resetBtn = document.getElementById('leaderReset');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    if (!window.confirm('Reset your Casino Floor career (vault back to $1,000, stats cleared)? Your training stats stay.')) return;
    Casino.resetCareer();
  });

  /* Train dropdown */
  const trainBtn = document.getElementById('navTrain');
  const trainMenu = document.getElementById('trainMenu');
  if (trainBtn && trainMenu) {
    const items = $$('#trainMenu button[data-tab]');
    const closeMenu = (returnFocus) => {
      if (trainMenu.hidden) return;
      trainMenu.hidden = true;
      trainBtn.setAttribute('aria-expanded', 'false');
      if (returnFocus) { try { trainBtn.focus(); } catch (e) {} }
    };
    trainBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = trainMenu.hidden;
      trainMenu.hidden = !open;
      trainBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open && items.length) { try { items[0].focus(); } catch (err) {} }
    });
    trainMenu.addEventListener('keydown', (e) => {
      const idx = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(idx + 1 + items.length) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(idx - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); }
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#navTrain') && !e.target.closest('#trainMenu')) closeMenu(false);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(true); });
  }

  window.addEventListener('beforeunload', () => { try { floorCloseNet(true); } catch (e) {} });

  Casino.refreshHeader();
  Casino.renderRoomUI();
  Casino.renderFloor();
  Casino.renderLeaderboard();
  liveStart();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', casinoInit);
else casinoInit();
