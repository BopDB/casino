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
function csSelfEntry() {
  return { id: floor.role === 'guest' && floor.myId ? floor.myId : 'you', name: casinoState.name, isYou: true, isHost: floor.role === 'host', snap: csSelfSnap() };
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
  floorCards() {
    const slotRtp = (typeof SLOTS_RTP === 'number') ? (SLOTS_RTP * 100).toFixed(2) : '96.04';
    return [
      {
        game: 'blackjack', glyph: '♠', accent: 'green', name: 'Blackjack', tab: 'table', cta: 'Take a seat',
        pill: 'Counting beats it', pillTone: 'pos',
        text: '6 decks, 3:2, dealer stands on 17. Base edge ≈ 0.43% — spread big bets at high counts to flip it positive.',
        extra: { label: 'Basic Strategy', tab: 'basic' }
      },
      {
        game: 'baccarat', glyph: '閒', accent: 'blue', name: 'Baccarat', tab: 'baccarat', cta: 'Play the table',
        pill: 'Banker 1.06%', pillTone: 'good',
        text: 'Banker 1.06% · Player 1.24% · Tie 14.36% · Dragon 7 7.61%. Real 8-deck third-card rules.',
        extra: { label: 'Odds lab', tab: 'baccarat', action: 'baccLab' }
      },
      {
        game: 'craps', glyph: '⚄', accent: 'emerald', name: 'Crapless Craps', tab: 'craps', cta: 'Step up to the bubble',
        pill: 'Odds 0%', pillTone: 'good',
        text: 'Pass 5.38% · Place 6/8 1.52% · true 2x Odds 0%. Come, Field, Hardways and Hop bets (15:1 / 30:1).',
        extra: { label: 'Odds lab', tab: 'craps', action: 'crapLab' }
      },
      {
        game: 'roulette', glyph: '◉', accent: 'red', name: 'Roulette', tab: 'roulette', cta: 'Place your bets',
        pill: '5.26% American', pillTone: 'bad',
        text: 'American 5.26% or European 2.70%. Straight 35:1, dozens and columns 2:1, even money 1:1.',
        extra: null
      },
      {
        game: 'videopoker', glyph: '♥', accent: 'violet', name: 'Video Poker', tab: 'videopoker', cta: 'Deal a hand',
        pill: '0.46% edge', pillTone: 'good',
        text: '9/6 Jacks or Better at max coins. 0.46% house edge with perfect holds — built-in Best hold hint.',
        extra: null
      },
      {
        game: 'threecard', glyph: '♣', accent: 'gold', name: '3-Card Poker', tab: 'threecard', cta: 'Sit down',
        pill: 'Ante/Play 2.01%', pillTone: 'mid',
        text: 'Beat the dealer’s queen-high. Play Q-6-4 or better, ante bonus 1/4/5, Pair Plus 40/30/6/3/1.',
        extra: null
      },
      {
        game: 'slots', glyph: '7', accent: 'gold', name: 'Lucky Reels', tab: 'slots', cta: 'Spin the reels',
        pill: 'RTP ' + slotRtp + '%', pillTone: 'mid',
        text: '5 reels, 10 fixed lines. Exact reel math and Diamond scatter pays — full return is ' + slotRtp + '%.',
        extra: null
      },
      {
        game: 'friends', glyph: '♣', accent: 'blue', name: 'Friends room', tab: 'leaderboard', action: 'friends',
        cta: 'Open friends room', pill: 'Live P2P', pillTone: 'pos', info: true,
        text: 'Start a 4-letter room. Friends join on any device and everyone’s rating, vault and profit update live.',
        extra: null
      },
      {
        game: 'howto', glyph: '★', accent: 'gold', name: 'How to climb', tab: 'leaderboard', action: 'howRating',
        cta: 'How rating works', pill: 'Advantage Rating', pillTone: 'mid', info: true,
        text: 'One vault, real odds. Rating = EV ÷ total wagered — count blackjack and pick low-edge bets to move up.',
        extra: null
      }
    ];
  },

  renderFloor() {
    const statsEl = document.getElementById('floorStats');
    if (statsEl) {
      const ep = this.edgePct();
      const rank = this.myRank();
      const rankText = rank ? '#' + rank + (floor.role !== 'off' ? ' of ' + this.boardEntries().length : '') : 'Unranked';
      const rankSub = rank ? (floor.role !== 'off' ? 'live friends board' : 'solo board') : 'wager ' + csMoney(Math.max(0, CASINO_MIN_HANDLE - casinoState.handle)) + ' more';
      statsEl.innerHTML =
        '<div class="fs-tile hero ' + (ep == null ? '' : ep > 0.0005 ? 'pos' : ep < -0.0005 ? 'neg' : '') + '">' +
          '<span>Advantage rating</span><b id="floorEdgeBig">' + csEdgeText(ep) + '</b>' +
          '<em>' + (ep == null ? 'Place your first bet' : ep > 0.0005 ? 'You have the edge' : 'Player edge · ' + csPct(-ep) + ' to the house') + '</em>' +
        '</div>' +
        '<div class="fs-tile"><span>Vault</span><b>' + csMoney(casinoState.bankroll) + '</b><em>' + (casinoState.reloaded > 0 ? csMoney(casinoState.reloaded) + ' reloaded' : 'no reloads') + '</em></div>' +
        '<div class="fs-tile"><span>Net profit</span><b class="' + (casinoState.net > 0.004 ? 'pos' : casinoState.net < -0.004 ? 'neg' : '') + '">' + csSigned(casinoState.net) + '</b><em>' + casinoState.rounds + ' settled ' + (casinoState.rounds === 1 ? 'bet' : 'bets') + '</em></div>' +
        '<div class="fs-tile"><span>Wagered</span><b>' + csMoney(casinoState.handle) + '</b><em>' + rankText + ' · ' + rankSub + '</em></div>';
    }
    const reloadBtn = document.getElementById('floorReload');
    if (reloadBtn) reloadBtn.hidden = !this.canReload();
    const nameInput = document.getElementById('floorName');
    if (nameInput && document.activeElement !== nameInput) nameInput.value = casinoState.name;
    const roomName = document.getElementById('floorRoomName');
    if (roomName && document.activeElement !== roomName) roomName.value = casinoState.name;

    const gamesEl = document.getElementById('floorGames');
    if (gamesEl && !gamesEl.dataset.built) {
      gamesEl.dataset.built = '1';
      gamesEl.innerHTML = this.floorCards().map((c) =>
        '<article class="game-card accent-' + c.accent + (c.info ? ' game-card-info' : '') + '">' +
          '<div class="game-card-top"><span class="game-glyph" aria-hidden="true">' + c.glyph + '</span>' +
            '<span class="game-pill ' + c.pillTone + '">' + c.pill + '</span></div>' +
          '<h3>' + c.name + '</h3>' +
          '<p>' + c.text + '</p>' +
          '<div class="game-card-foot">' +
            '<button type="button" class="btn small ' + (c.info ? '' : 'primary') + '" data-goto-tab="' + c.tab + '"' + (c.action ? ' data-goto-action="' + c.action + '"' : '') + '>' + c.cta + '</button>' +
            (c.extra ? '<button type="button" class="btn small ghost" data-goto-tab="' + c.extra.tab + '"' + (c.extra.action ? ' data-goto-action="' + c.extra.action + '"' : '') + '>' + c.extra.label + '</button>' : '') +
          '</div>' +
        '</article>'
      ).join('');
    }
    this.renderBoards();
  },

  boardEntries() {
    const list = csRoomEntries().filter(csValidEntry);
    if (!list.length) return [csSelfEntry()];
    /* make sure self is present in room snapshots */
    if (!list.some((e) => e.isYou)) list.push(csSelfEntry());
    return list;
  },
  rankedEntries() {
    const list = this.boardEntries().map((e) => ({ e: e, edge: csSnapEdge(e.snap), handle: +e.snap.handle || 0, net: +e.snap.net || 0 }));
    const ranked = list.filter((x) => x.handle >= CASINO_MIN_HANDLE - 1e-9)
      .sort((a, b) => (b.edge - a.edge) || (b.net - a.net) || (b.handle - a.handle));
    const unranked = list.filter((x) => x.handle < CASINO_MIN_HANDLE - 1e-9)
      .sort((a, b) => (b.handle - a.handle));
    return { ranked: ranked, unranked: unranked };
  },
  myRank() {
    const r = this.rankedEntries().ranked;
    const i = r.findIndex((x) => x.e.isYou);
    return i >= 0 ? i + 1 : null;
  },
  boardRowsHTML(limit) {
    const r = this.rankedEntries();
    const rows = r.ranked.concat(r.unranked);
    const shown = limit ? rows.slice(0, limit) : rows;
    const allMarks = this.benchMarks();
    const marks = limit ? allMarks.slice(0, Math.max(0, limit - shown.length)) : allMarks;
    let html = '';
    if (!shown.length) html += '<div class="lb-empty">No players yet.</div>';
    shown.forEach((x) => {
      const rank = x.handle >= CASINO_MIN_HANDLE - 1e-9 ? '#' + (r.ranked.indexOf(x) + 1) : '—';
      const tone = x.edge == null ? '' : x.edge > 0.0005 ? 'pos' : x.edge < -0.0005 ? 'neg' : '';
      html += '<div class="lb-row' + (x.e.isYou ? ' is-you' : '') + '">' +
        '<span class="lb-rank">' + rank + '</span>' +
        '<span class="lb-who"><b>' + this.esc(x.e.name) + '</b>' + (x.e.isYou ? '<em>you</em>' : '') + (x.e.isHost && !x.e.isYou ? '<em class="host">host</em>' : '') +
          '<small>' + (x.handle > 0 ? csMoney(x.handle) + ' wagered' : 'no bets yet') + '</small></span>' +
        '<span class="lb-edge ' + tone + '">' + (x.handle >= CASINO_MIN_HANDLE - 1e-9 ? csEdgeText(x.edge) : '—') + '</span>' +
        '<span class="lb-profit ' + (x.net > 0.004 ? 'pos' : x.net < -0.004 ? 'neg' : '') + '">' + csSigned(x.net) + '</span>' +
      '</div>';
    });
    if (marks.length) {
      html += '<div class="lb-sep"><span>House marks to beat</span></div>';
      marks.forEach((b, i) => {
        html += '<div class="lb-row lb-mark">' +
          '<span class="lb-rank">' + (b.edge > 0 ? '★' : (i + 1)) + '</span>' +
          '<span class="lb-who"><b>' + b.name + '</b><small>' + b.sub + '</small></span>' +
          '<span class="lb-edge ' + b.tone + '">' + csPct(b.edge) + '</span>' +
          '<span class="lb-profit mark">par</span>' +
        '</div>';
      });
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
    if (f) f.innerHTML = this.boardRowsHTML(9);
    const m = document.getElementById('leaderBoardMain');
    if (m) m.innerHTML = this.boardRowsHTML(0);
  },

  renderLeaderboard() {
    this.renderBoards();
    const byGame = document.getElementById('leaderByGame');
    if (byGame) {
      let html = '';
      CASINO_GAME_ORDER.forEach((g) => {
        const s = csGameStats(casinoState, g);
        const ep = s.handle > 0 ? (s.ev / s.handle) * 100 : null;
        html += '<div class="lgb-row">' +
          '<span class="lgb-name">' + CASINO_GAME_NAMES[g] + '<small>' + s.rounds + ' settled</small></span>' +
          '<span class="lgb-cell"><small>Wagered</small><b>' + csMoney(s.handle) + '</b></span>' +
          '<span class="lgb-cell"><small>Edge</small><b class="' + (ep == null ? '' : ep > 0.0005 ? 'pos' : ep < -0.0005 ? 'neg' : '') + '">' + csEdgeText(ep) + '</b></span>' +
          '<span class="lgb-cell"><small>Net</small><b class="' + (s.net > 0.004 ? 'pos' : s.net < -0.004 ? 'neg' : '') + '">' + csSigned(s.net) + '</b></span>' +
        '</div>';
      });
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
  if (typeof Peer === 'undefined') { floorMsg('PeerJS failed to load (peerjs.min.js is missing).', 'lose'); return; }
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
  if (typeof Peer === 'undefined') { floorMsg('PeerJS failed to load (peerjs.min.js is missing).', 'lose'); return; }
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
  floorMsg(text + ' You are back on the solo board.', 'lose');
  Casino.renderLeaderboard();
}

function floorLeave() {
  const wasGuest = floor.role === 'guest';
  floorCloseNet(true);
  floor.msg = wasGuest ? 'Left the room — back on the solo board.' : 'Room closed.';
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
    status.textContent = floor.role === 'host' ? 'Hosting room ' + floor.code : floor.role === 'guest' ? 'In room ' + (floor.code || '…') : 'Solo board';
    status.className = 'lb-room-status' + (inRoom ? ' live' : '');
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
  const floorGames = document.getElementById('floorGames');
  if (floorGames) floorGames.addEventListener('click', (e) => {
    const b = e.target.closest('[data-goto-tab]');
    if (!b) return;
    const tab = b.dataset.gotoTab;
    const act = b.dataset.gotoAction;
    showTab(tab);
    if (act === 'baccLab' && typeof baccSetMode === 'function') baccSetMode('lab');
    else if (act === 'baccPlay' && typeof baccSetMode === 'function') baccSetMode('play');
    if (act === 'crapLab' && typeof bcSetMode === 'function') bcSetMode('lab');
    else if (act === 'crapPlay' && typeof bcSetMode === 'function') bcSetMode('play');
    if (act === 'howRating') {
      const d = document.querySelector('.lb-method');
      if (d) { d.open = true; try { d.scrollIntoView({ block: 'center' }); } catch (err) {} return; }
    }
    if (act === 'friends') {
      const p = document.getElementById('floorRoomPanel');
      if (p) { try { p.scrollIntoView({ block: 'center' }); } catch (err) {} }
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  });
  const toLb = document.getElementById('floorToLeaderboard');
  if (toLb) toLb.addEventListener('click', () => { showTab('leaderboard'); window.scrollTo({ top: 0, behavior: 'auto' }); });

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
    const closeMenu = () => { trainMenu.hidden = true; trainBtn.setAttribute('aria-expanded', 'false'); };
    trainBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = trainMenu.hidden;
      trainMenu.hidden = !open;
      trainBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#navTrain') && !e.target.closest('#trainMenu')) closeMenu();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  }

  window.addEventListener('beforeunload', () => { try { floorCloseNet(true); } catch (e) {} });

  Casino.refreshHeader();
  Casino.renderRoomUI();
  Casino.renderFloor();
  Casino.renderLeaderboard();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', casinoInit);
else casinoInit();
