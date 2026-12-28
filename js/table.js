'use strict';
/* ============================================================
   CountLab — Table Play v4
   Player-seat casino scene: animated shoe deals, hole flips,
   dealer sweep, pit boss call + walk-down, tray-reading
   estimation training, manual Hit / Stand / Double / Split.
   Loaded after app.js and uses its helpers ($, $$, buildDeck,
   shuffle, randInt, cardEl, stats, save, betAdvice, pct, ...).
   ============================================================ */

const UNIT = 10;
const MIN_BET = 10;
const START_BANKROLL = 1000;
const MAX_HANDS = 4;

/* pace presets — all delays in ms (dealer rhythm, not instant) */
const PACES = {
  slow:      { deal: 1150, think: 1900, hit: 1050, reveal: 1500, settle: 2300, sweep: 1250, shuffle: 2600 },
  relaxed:   { deal: 850,  think: 1450, hit: 820,  reveal: 1200, settle: 1800, sweep: 1000, shuffle: 2000 },
  realistic: { deal: 580,  think: 1050, hit: 640,  reveal: 980,  settle: 1450, sweep: 840,  shuffle: 1500 },
  brisk:     { deal: 320,  think: 520,  hit: 360,  reveal: 540,  settle: 840,  sweep: 520,  shuffle: 900 },
  fast:      { deal: 120,  think: 135,  hit: 125,  reveal: 260,  settle: 380,  sweep: 220,  shuffle: 460 }
};

const BOT_BETS = [10, 10, 10, 20, 20, 25, 25, 30, 50, 50, 100];

/* where other players sit: behind the rail (figure) and on the felt (cards / chips).
   --fx/fy/fw etc. are desktop; --m* values are the portrait layout. */
const SEAT_SLOTS = {
  A: { outer: true, flip: false, fx: 5, fy: 21.5, fw: 17.8, cx: 7.6, cy: 51.5, tx: 7.6, ty: 48.8, mfx: 4, mfy: 20, mfw: 22, mcx: 10, mcy: 36, mtx: 10, mty: 33.6 },
  B: { outer: false, flip: false, fx: 16.5, fy: 17.6, fw: 15, cx: 18, cy: 43.8, tx: 18, ty: 41.3, mfx: 22, mfy: 15, mfw: 19.5, mcx: 26, mcy: 30.5, mtx: 26, mty: 28.2 },
  C: { outer: false, flip: true, fx: 83.5, fy: 17.6, fw: 15, cx: 82, cy: 43.8, tx: 82, ty: 41.3, mfx: 78, mfy: 15, mfw: 19.5, mcx: 74, mcy: 30.5, mtx: 74, mty: 28.2 },
  D: { outer: true, flip: true, fx: 95, fy: 21.5, fw: 17.8, cx: 92.4, cy: 51.5, tx: 92.4, ty: 48.8, mfx: 96, mfy: 20, mfw: 22, mcx: 90, mcy: 36, mtx: 90, mty: 33.6 }
};
const SEAT_LAYOUTS = { 1: ['B'], 2: ['B', 'C'], 3: ['A', 'B', 'C'], 4: ['A', 'B', 'C', 'D'] };

const tbl = {
  token: 0, phase: 'idle', busy: false, awaiting: false, actionResolve: null,
  decks: 6, players: 'random', paceKey: 'realistic', youMode: 'play',
  shoe: [], cut: 100, rc: 0, rcStart: 0, round: 0, streak: 0,
  bankroll: START_BANKROLL, bet: 0, baseBet: 0, lastBet: 10, heatBet: 0,
  heat: 0, maxHeat: 0, lastHeatDelta: 0, lastHeatWhy: '',
  betTC: 0, lastNet: 0, sRounds: 0, sCorrect: 0, shuffleNote: '',
  seats: [], hands: [], dealer: [], hole: null, upCard: null, dealerBJ: false,
  roundLog: [],
  tray: 0, trayGuide: true, est: 3, lastEst: null,
  backedOff: false, pitNotified: false, callingPit: false, pitArrived: false,
  pendingPlayers: 1, pendingBetNote: '',
  pendingShuffle: false, pendingShuffleNotes: null, shoeAnimEmpty: false,
  ironman: false, lows: 0, highs: 0,
  resetActive: false, rcReset: 0, resetShoeIdx: 0, resetFromNextCard: false,
  mode: 'count', seatMode: 'random', seatPos: null, seatOrder: [],
  bookRoundMoves: [], bookAdvice: null, bookStreak: 0,
  cutMode: 'standard', joinMode: 'fresh', pendingMidJoin: false, midJoin: false, midJoinDealt: 0,
  sessionNet: 0
};

/* Solo blackjack uses the same shared Vault as every other game. Multiplayer rooms
   keep their own per-room practice stack via window.mpActive. */
let tableLocalBankroll = START_BANKROLL;
function tableUsesVault() {
  return !window.mpActive && typeof Casino !== 'undefined' && typeof Casino.bank === 'function';
}
function tableGetBank() { return tableUsesVault() ? Casino.bank() : tableLocalBankroll; }
function tableSetBank(v) {
  const nv = Math.max(0, Math.round(((+v || 0) + Number.EPSILON) * 100) / 100);
  if (tableUsesVault()) Casino.setBank(nv);
  else tableLocalBankroll = nv;
}
Object.defineProperty(tbl, 'bankroll', { get: tableGetBank, set: tableSetBank, enumerable: true, configurable: true });

let callTimer = null, replyTimer = null, sweepTimer = null, dealTimer = null, shuffleTimer = null;

function pace() { return PACES[tbl.paceKey] || PACES.realistic; }
function thinkTime() { return Math.round(pace().think * (0.65 + Math.random() * 0.7)); }
function flightMs() { return Math.max(80, Math.min(900, Math.round(pace().deal * 0.78))); }
function moneyAbs(n) {
  const r = Math.round(Math.abs(n) * 100) / 100;
  const whole = Math.floor(r);
  const cents = Math.round((r - whole) * 100);
  return '$' + whole.toLocaleString('en-US') + (cents ? '.' + String(cents).padStart(2, '0') : '');
}
function money(n) { return (n < -1e-9 ? '−' : '') + moneyAbs(n); }
function signedMoney(n) { return (n > 1e-9 ? '+' : n < -1e-9 ? '−' : '') + moneyAbs(n); }

const isTenCard = (r) => r === '10' || r === 'J' || r === 'Q' || r === 'K';
function upValue(card) { return card.r === 'A' ? 11 : isTenCard(card.r) ? 10 : +card.r; }

function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) {
    if (c.r === 'A') { aces++; total += 11; }
    else if (isTenCard(c.r)) total += 10;
    else total += +c.r;
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return { total, soft: aces > 0 && total <= 21 };
}

function tDelay(ms, tok) {
  return new Promise((res) => setTimeout(() => res(tok === tbl.token), Math.max(0, ms)));
}

function heatLabel(h) {
  return h >= 100 ? 'Backed off' : h >= 70 ? 'Pit boss notified' : h >= 40 ? 'Floor watching' : 'Cool';
}

/* weighted random number of players: 3–4 is most common, 1 and 5 happen */
function pickPlayers() {
  const weighted = [1, 2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5];
  return weighted[randInt(weighted.length)];
}

function tableStatus(msg) { const el = $('#tableStatus'); if (el) el.textContent = msg; }

function tableSeatOrder() {
  if (tbl.seatOrder && tbl.seatOrder.length === tbl.seats.length) return tbl.seatOrder;
  return tbl.seats;
}
function tableSeatLabel(pos, n) {
  if (n <= 1) return 'only seat';
  if (pos === 0) return 'first base';
  if (pos === n - 1) return 'third base';
  return 'middle seat';
}
function tableChooseSeatPos(n) {
  n = Math.max(1, n | 0);
  if (tbl.seatMode === 'first') return 0;
  if (tbl.seatMode === 'last') return n - 1;
  if (tbl.seatMode === 'middle') return Math.floor((n - 1) / 2);
  return randInt(n);
}
function tableNewShoeNote() {
  return 'New shoe — running count resets to 0';
}
/* Table Play = counting trainer; Basic Strategy = normal blackjack, graded by the book */
function tableSetMode(mode) {
  tbl.mode = mode === 'book' ? 'book' : 'count';
  const tab = $('#tab-table');
  if (tab) {
    tab.classList.toggle('mode-book', tbl.mode === 'book');
    tab.classList.toggle('mode-count', tbl.mode === 'count');
  }
  const eb = $('#tableEyebrow'), ti = $('#tableTitle'), ft = $('#tableFact');
  if (tbl.mode === 'book') {
    if (eb) eb.textContent = 'Basic Strategy · graded by the book';
    if (ti) ti.textContent = 'Blackjack';
    if (ft) ft.textContent = 'House rules · BJ pays 3:2 · DAS · split to 4 · no surrender';
  } else {
    if (eb) eb.textContent = 'Blackjack · 6-deck shoe · 3:2';
    if (ti) ti.textContent = 'Blackjack';
    if (ft) ft.textContent = 'Dealer stands on all 17s · Double after split · Split to 4 hands';
  }
  updateTableUI();
}


function tableLoadPrefs() {
  try { tbl.trayGuide = localStorage.getItem('countlab_trayguide') !== '0'; } catch (e) { tbl.trayGuide = true; }
  try { tbl.ironman = localStorage.getItem('countlab_ironman') === '1'; } catch (e) { tbl.ironman = false; }
}
function tableSaveTrayGuide() {
  try { localStorage.setItem('countlab_trayguide', tbl.trayGuide ? '1' : '0'); } catch (e) {}
}
function tableSaveIronPref() {
  try { localStorage.setItem('countlab_ironman', tbl.ironman ? '1' : '0'); } catch (e) {}
}

/* deck cutting: how many cards stay behind the cut card before the reshuffle */
function tableCutLabel(mode) {
  return mode === 'early' ? 'Early' : mode === 'deep' ? 'Deep' : 'Standard';
}
function tableCutRangeText() {
  const d = tbl.decks;
  if (tbl.cutMode === 'early') return 'about ' + (d * 0.42).toFixed(1) + '–' + (d * 0.42 + 0.14).toFixed(1) + ' decks (' + Math.round(d * 52 * 0.42) + '–' + (Math.round(d * 52 * 0.42) + 7) + ' cards)';
  if (tbl.cutMode === 'deep') return 'about ' + (d * 0.15).toFixed(1) + '–' + (d * 0.15 + 0.14).toFixed(1) + ' decks (' + Math.round(d * 52 * 0.15) + '–' + (Math.round(d * 52 * 0.15) + 7) + ' cards)';
  return 'about ' + (d * 0.25 + 0.42).toFixed(1) + '–' + (d * 0.25 + 0.71).toFixed(1) + ' decks (' + (d * 13 + 22) + '–' + (d * 13 + 37) + ' cards)';
}
function tableUpdateCutNote() {
  const el = $('#tableCutNote');
  if (!el) return;
  const mode = tableCutLabel(tbl.cutMode);
  const active = !(tbl.phase === 'idle' || tbl.phase === 'over');
  if (active && tbl.cut) {
    const cutDecks = (tbl.cut / 52).toFixed(1);
    el.innerHTML = '<b>Cut card: ' + mode + '</b> — the gold band sits at <b>' + tbl.cut + ' cards</b> (' + cutDecks + ' deck' + (Math.abs(tbl.cut / 52 - 1) < 0.05 ? '' : 's') + ') from the bottom of the shoe. The stack is full now and shrinks down to that band; when it reaches it, the shoe reshuffles before the next round.';
  } else {
    el.innerHTML = '<b>Cut card: ' + mode + '</b> — cuts off with ' + tableCutRangeText() + ' still in the shoe. Gold band = cut point: the shoe is full before the deal and the stack shrinks down to the band as cards are dealt; when it reaches the band, the shoe reshuffles before the next round.';
  }
}
function tableCutCardsRemaining(total) {
  total = total || tbl.decks * 52;
  const mode = tbl.cutMode || 'standard';
  if (mode === 'early') return Math.min(total - 20, Math.round(total * 0.42) + randInt(8));
  if (mode === 'deep') return Math.max(20, Math.round(total * 0.15) + randInt(8));
  return Math.round(tbl.decks * 13) + 22 + randInt(16);
}
/* a real multi-deck shoe: full 52-card decks, crypto-shuffled, with a cut card */
function makeShoe() {
  tbl.shoe = shuffle(buildDeck(tbl.decks));
  tbl.cut = tableCutCardsRemaining(tbl.decks * 52);
  tbl.rc = 0;
  tbl.lows = 0;
  tbl.highs = 0;
  tbl.resetActive = false;
  tbl.rcReset = 0;
  tbl.resetShoeIdx = 0;
  tbl.resetFromNextCard = false;
  tbl.midJoin = false;
  tbl.midJoinDealt = 0;
  tbl.tray = 0;
  tbl.roundLog = [];
  tbl.est = Math.max(1, Math.min(tbl.decks, Math.round(tbl.decks / 2)));
  tbl.shuffleNote = 'New shoe — running count resets to 0';
}

/* Walk up to a table already in play: randomly remove 28-68% of the shoe into the discard
   tray, leave the cut card ahead, and start the player's count at 0 from arrival. */
function tableApplyMidJoin() {
  const total = tbl.decks * 52;
  const lo = Math.max(tbl.cut + 18, Math.floor(total * 0.32));
  const hi = Math.max(lo + 4, Math.floor(total * 0.72));
  const remaining = Math.min(total - 20, lo + randInt(hi - lo + 1));
  const dealt = total - remaining;
  tbl.shoe.length = remaining;
  tbl.tray = dealt;
  tbl.midJoin = true;
  tbl.midJoinDealt = dealt;
  tbl.rc = 0;
  tbl.lows = 0;
  tbl.highs = 0;
  tbl.resetActive = false;
  tbl.rcReset = 0;
  tbl.resetShoeIdx = dealt;
  tbl.resetFromNextCard = false;
  tbl.roundLog = [];
  return dealt;
}

/* ============================================================
   CHIPS
   ============================================================ */
/* fewest physical chips ($10/$25/$50/$100) that make an amount (multiples of $5) */
function chipPieces(amount) {
  const total = Math.round(Math.abs(amount || 0) / 5) * 5;
  if (total <= 0) return [];
  const coins = [100, 50, 25, 10];
  const target = total / 5;
  const dp = new Array(target + 1).fill(Infinity);
  const from = new Array(target + 1).fill(0);
  dp[0] = 0;
  for (let u = 1; u <= target; u++) {
    for (const d of coins) {
      const w = d / 5;
      if (u >= w && dp[u - w] + 1 < dp[u]) { dp[u] = dp[u - w] + 1; from[u] = d; }
    }
  }
  const out = [];
  if (!Number.isFinite(dp[target])) return out;
  let u = target;
  while (u > 0) { const d = from[u]; out.push(d); u -= d / 5; }
  out.sort((a, b) => a - b);
  return out;
}

function tableChipStackHTML(amount) {
  return chipPieces(amount).map((d, i) =>
    '<span class="fchip c' + d + '" style="--i:' + i + ';z-index:' + (i + 1) + '"></span>'
  ).join('');
}

/* ============================================================
   SOUND (WebAudio, no assets; preference saved)
   ============================================================ */
const snd = {
  on: true, ctx: null, noise: null,
  load() { try { if (localStorage.getItem('countlab_sound') === '0') snd.on = false; } catch (e) {} },
  save() { try { localStorage.setItem('countlab_sound', snd.on ? '1' : '0'); } catch (e) {} },
  ac() {
    if (!snd.on) return null;
    try {
      if (!snd.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        snd.ctx = new AC();
      }
      if (snd.ctx.state === 'suspended') { const p = snd.ctx.resume(); if (p && p.catch) p.catch(() => {}); }
      return snd.ctx;
    } catch (e) { return null; }
  }
};

function sndTone(ac, freq, start, dur, type, vol, slideTo) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g); g.connect(ac.destination);
  o.start(start); o.stop(start + dur + 0.04);
}

function sndNoise(ac, start, dur, freq, q, vol) {
  if (!snd.noise) {
    const len = Math.floor(ac.sampleRate * 0.3);
    snd.noise = ac.createBuffer(1, len, ac.sampleRate);
    const data = snd.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = snd.noise;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 0.9;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f); f.connect(g); g.connect(ac.destination);
  src.start(start, Math.random() * 0.08); src.stop(start + dur + 0.03);
}

function sfx(kind) {
  if (!snd.on) return;
  const ac = snd.ac();
  if (!ac) return;
  const t = ac.currentTime + 0.012;
  try {
    switch (kind) {
      case 'card': sndNoise(ac, t, 0.11, 2400, 0.9, 0.15); break;
      case 'flip': sndNoise(ac, t, 0.09, 3600, 1.4, 0.18); sndNoise(ac, t + 0.05, 0.07, 2000, 1, 0.09); break;
      case 'sweep':
        for (let i = 0; i < 3; i++) sndNoise(ac, t + i * 0.09, 0.2 - i * 0.03, 950 + i * 240, 0.7, 0.07);
        break;
      case 'chip': sndTone(ac, 2700, t, 0.045, 'triangle', 0.09); sndTone(ac, 1900, t + 0.055, 0.06, 'triangle', 0.075); break;
      case 'tick': sndTone(ac, 880, t, 0.035, 'triangle', 0.05); break;
      case 'deny': sndTone(ac, 170, t, 0.13, 'sawtooth', 0.045, 120); break;
      case 'bust': sndTone(ac, 220, t, 0.3, 'sawtooth', 0.075, 90); break;
      case 'win': [523.25, 659.25, 783.99].forEach((f, i) => sndTone(ac, f, t + i * 0.085, 0.22, 'triangle', 0.1)); break;
      case 'bj': [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => sndTone(ac, f, t + i * 0.075, 0.26, 'triangle', 0.1)); break;
      case 'lose': sndTone(ac, 293.66, t, 0.2, 'sine', 0.09); sndTone(ac, 220, t + 0.14, 0.32, 'sine', 0.09); break;
      case 'push': sndTone(ac, 392, t, 0.16, 'sine', 0.075); break;
      case 'call':
        sndTone(ac, 660, t, 0.16, 'triangle', 0.075); sndTone(ac, 880, t + 0.14, 0.22, 'triangle', 0.075);
        break;
      case 'reply':
        sndTone(ac, 523.25, t, 0.12, 'triangle', 0.06); sndTone(ac, 392, t + 0.11, 0.2, 'triangle', 0.06);
        break;
      case 'alarm':
        for (let i = 0; i < 3; i++) {
          sndTone(ac, 620, t + i * 0.28, 0.2, 'sawtooth', 0.05, 440);
          sndTone(ac, 720, t + i * 0.28 + 0.1, 0.1, 'square', 0.03, 560);
        }
        break;
      case 'shuffle':
        for (let i = 0; i < 5; i++) sndNoise(ac, t + i * 0.05, 0.08, 1800 + i * 220, 0.8, 0.06);
        break;
    }
  } catch (e) { /* audio unavailable — stay silent */ }
}

/* ============================================================
   HAND MODEL HELPERS
   ============================================================ */
function tableNewHand(wager, fromSplit) {
  return {
    cards: [], wager: wager, doubled: false, done: false, bust: false, bj: false,
    result: '', cls: '', payout: 0, fromSplit: !!fromSplit, fromSplitAce: false
  };
}

function tableCanDouble(seat, h) {
  if (!h || h.done || h.doubled || h.fromSplitAce) return false;
  if (h.cards.length !== 2) return false;
  if (handValue(h.cards).total >= 21) return false;
  if (seat.isYou && tbl.bankroll + 1e-9 < h.wager) return false;
  return true;
}

function tableCanSplit(seat, h) {
  if (!h || h.done || h.fromSplitAce) return false;
  if (h.cards.length !== 2) return false;
  if (upValue(h.cards[0]) !== upValue(h.cards[1])) return false;
  if (seat.hands.length >= MAX_HANDS) return false;
  if (seat.isYou && tbl.bankroll + 1e-9 < h.wager) return false;
  return true;
}

/* ============================================================
   SCENE HELPERS
   ============================================================ */
function tableFeltEl() { return $('#tableFelt'); }

function tableSetClass(name, on) {
  const f = tableFeltEl();
  if (f) f.classList.toggle(name, !!on);
}

function tableSetDealing(on, holdMs) {
  const felt = tableFeltEl(), shoe = $('#tbShoe');
  if (felt) felt.classList.toggle('is-dealing', !!on);
  if (shoe) shoe.classList.toggle('is-dealing', !!on);
  clearTimeout(dealTimer);
  if (on && holdMs) {
    dealTimer = setTimeout(() => {
      const f = tableFeltEl(), s = $('#tbShoe');
      if (f) f.classList.remove('is-dealing');
      if (s) s.classList.remove('is-dealing');
    }, Math.max(60, holdMs));
  }
}

function tablePulseDealing(holdMs) {
  const felt = tableFeltEl(), shoe = $('#tbShoe');
  if (shoe) { shoe.classList.remove('is-dealing'); void shoe.offsetWidth; shoe.classList.add('is-dealing'); }
  if (felt) felt.classList.add('is-dealing');
  clearTimeout(dealTimer);
  dealTimer = setTimeout(() => {
    const f = tableFeltEl(), s = $('#tbShoe');
    if (f) f.classList.remove('is-dealing');
    if (s) s.classList.remove('is-dealing');
  }, Math.max(90, holdMs || flightMs() + 90));
}

/* slide a freshly appended card element from the shoe to its seat on the felt */
function tableFlyFromShoe(el, opts) {
  if (!el || !el.animate) return null;
  const shoeBox = document.querySelector('#tbShoe .shoe-box');
  if (!shoeBox) return null;
  const sr = shoeBox.getBoundingClientRect();
  const tr = el.getBoundingClientRect();
  if (!sr.width || !tr.width) return null;
  const dx = (sr.left + sr.width * 0.5) - (tr.left + tr.width * 0.5);
  const dy = (sr.top + sr.height * 0.4) - (tr.top + tr.height * 0.5);
  const dur = (opts && opts.dur) || flightMs();
  const rot0 = (opts && opts.rot != null) ? opts.rot : (dx > 0 ? 17 : -17);
  const lift = Math.min(48, Math.abs(dy) * 0.16 + 10);
  let anim = null;
  try {
    anim = el.animate([
      { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + rot0 + 'deg) scale(.72)', opacity: .45, offset: 0 },
      { transform: 'translate(' + (dx * 0.42) + 'px,' + (dy * 0.42 - lift) + 'px) rotate(' + (rot0 * 0.35) + 'deg) scale(.88)', opacity: 1, offset: 0.55 },
      { transform: 'translate(0px,0px) rotate(0deg) scale(1)', opacity: 1, offset: 1 }
    ], { duration: dur, easing: 'cubic-bezier(.2,.72,.25,1)', fill: 'backwards' });
    el.classList.add('is-flying');
    const done = () => { el.classList.remove('is-flying'); };
    anim.onfinish = done;
    anim.oncancel = done;
  } catch (e) { return null; }
  return anim;
}

function tableShowBubble(seat, text, ms) {
  if (!seat || seat.isYou) return;
  const b = $('#tbubble-' + seat.idx);
  if (!b) return;
  clearTimeout(seat._bubbleTimer);
  if (!text) { b.classList.remove('show'); b.textContent = ''; return; }
  b.textContent = text;
  b.classList.add('show');
  if (ms) {
    seat._bubbleTimer = setTimeout(() => {
      if (b.textContent === text) b.classList.remove('show');
    }, Math.max(60, ms));
  }
}

function tableClearBubbles() {
  tbl.seats.forEach((s) => {
    if (s && !s.isYou) {
      clearTimeout(s._bubbleTimer);
      const b = $('#tbubble-' + s.idx);
      if (b) { b.classList.remove('show'); b.textContent = ''; }
    }
  });
}

function tableResetSceneFlags() {
  clearTimeout(callTimer); clearTimeout(replyTimer); clearTimeout(sweepTimer); clearTimeout(shuffleTimer);
  callTimer = replyTimer = sweepTimer = shuffleTimer = null;
  tbl.backedOff = false;
  tbl.pitNotified = false;
  tbl.callingPit = false;
  tbl.pitArrived = false;
  tbl.shoeAnimEmpty = false;
  tbl.pendingShuffle = false;
  tbl.pendingShuffleNotes = null;
  const f = tableFeltEl();
  if (f) { f.style.removeProperty('--walk'); f.style.removeProperty('--shuffle-cycle'); }
  const layer = $('#sweepLayer');
  if (layer) layer.innerHTML = '';
  const sh = $('#shuffleLayer');
  if (sh) sh.innerHTML = '';
  tableSetClass('shuffling', false);
  tableSetClass('sweeping', false);
  tableSetDealing(false);
}

function tableApplySceneState() {
  const f = tableFeltEl();
  if (!f) return;
  const h = Math.round(tbl.heat);
  f.classList.toggle('watchful', h >= 40 && h < 100 && !tbl.backedOff);
  f.classList.toggle('pit-notified', !!tbl.pitNotified);
  f.classList.toggle('calling-pit', !!tbl.callingPit);
  f.classList.toggle('backoff', !!tbl.backedOff);
  f.classList.toggle('guides-off', !tbl.trayGuide);
  f.classList.toggle('ironman', !!tbl.ironman);
  /* dealer's deal arm matches the chosen pace (slower dealers wind up slower) */
  f.style.setProperty('--deal-cycle', Math.max(260, Math.round(pace().deal * 0.9)) + 'ms');
}

/* ============================================================
   TRAY READING + ESTIMATION
   ============================================================ */
function tableActualDecksLeft() {
  return Math.max(0.5, tbl.shoe.length / 52);
}

/* coach's tray read: round the tray stack to the nearest WHOLE deck,
   then subtract from the starting shoe. No count or TC is revealed. */
function tableCoachRead() {
  const total = tbl.decks;
  const trayDecks = Math.max(0, (tbl.decks * 52 - tbl.shoe.length) / 52);
  const trayRead = Math.min(total, Math.max(0, Math.round(trayDecks)));
  let left = total - trayRead;
  left = Math.max(1, Math.min(total, Math.round(left)));
  return { trayDecks, trayRead, left, actual: tableActualDecksLeft() };
}

function tableSyncEstimateUI() {
  const range = $('#tableEstRange');
  if (!range) return;
  const max = Math.max(1, tbl.decks);
  const min = 1;
  if (!(tbl.est >= min)) tbl.est = min;
  if (tbl.est > max) tbl.est = max;
  tbl.est = Math.round(tbl.est);
  range.min = String(min);
  range.max = String(max);
  range.step = '1';
  range.value = String(tbl.est);
  const out = $('#tableEstimate');
  if (out) out.textContent = String(tbl.est);
  const minus = $('#estMinus'), plus = $('#estPlus');
  if (minus) minus.disabled = tbl.est <= min + 1e-9;
  if (plus) plus.disabled = tbl.est >= max - 1e-9;
}

function tableSetEstimate(v, fromRange) {
  let next = Math.round(+v);
  if (!Number.isFinite(next)) next = Math.max(1, Math.min(tbl.decks, 3));
  next = Math.max(1, Math.min(tbl.decks, next));
  tbl.est = next;
  const range = $('#tableEstRange');
  if (range && !fromRange) range.value = String(tbl.est);
  tableSyncEstimateUI();
}

function tableBuildTrayGuide() {
  const g = $('#tbDiscardGuide');
  if (!g) return;
  let html = '';
  for (let d = 0.5; d <= tbl.decks - 0.5 + 1e-9; d += 0.5) {
    const whole = Math.abs(d - Math.round(d)) < 1e-9;
    const p = Math.max(0, Math.min(1, d / tbl.decks));
    html += '<i class="tg-tick ' + (whole ? 'whole' : 'half') + '" style="--p:' + p.toFixed(4) + '">' +
      (whole ? '<span>' + Math.round(d) + '</span>' : '') + '</i>';
  }
  g.innerHTML = html;
}

function tableHideHint() {
  const hint = $('#estHint');
  if (hint) { hint.hidden = true; hint.innerHTML = ''; }
  const btn = $('#estHintBtn');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function tableRenderHint() {
  const hint = $('#estHint');
  if (!hint) return;
  const coach = tableCoachRead();
  const total = tbl.decks;
  const trayTxt = String(coach.trayRead);
  const leftTxt = String(coach.left);
  const trayWords = coach.trayRead === 0 ? 'empty' : trayTxt + ' full deck' + (coach.trayRead === 1 ? '' : 's');
  hint.innerHTML =
    '<b>Coach read — how to eyeball the tray in whole decks</b>' +
    '<ol>' +
      '<li>Look at the <b>discard tray</b> on the left. Count full deck-thickness blocks from the bottom using the bold guide marks — ' +
        'the stack is about <span class="hint-k">' + trayTxt + '</span> deck' + (coach.trayRead === 1 ? '' : 's') + ' deep (' + trayWords + ').</li>' +
      '<li>The shoe started with <span class="hint-k">' + total + '</span> decks.</li>' +
      '<li>Subtract: <span class="hint-k">' + total + ' − ' + trayTxt + ' = ' + leftTxt + '</span> deck' + (coach.left === 1 ? '' : 's') + ' left.</li>' +
    '</ol>' +
    '<p class="small">Round to the nearest <b>whole deck</b> — no .5 math needed. A whole-deck read within half a deck of the exact stack counts as good. The running count and the TC math are still yours to do.</p>' +
    '<div class="hint-use"><button class="btn small" id="estUseHint" type="button">Use ' + leftTxt + ' deck' + (coach.left === 1 ? '' : 's') + '</button></div>';
  hint.hidden = false;
  const btn = $('#estHintBtn');
  if (btn) btn.setAttribute('aria-expanded', 'true');
  const use = $('#estUseHint');
  if (use) use.addEventListener('click', () => {
    tableSetEstimate(coach.left);
    tableHideHint();
    const inp = $('#tableInput');
    if (inp) inp.focus();
  });
}

/* ============================================================
   UI — HUD, trays, action bar
   ============================================================ */
function updateTableUI() {
  const h = Math.round(tbl.heat);
  $('#tbBank').textContent = money(tbl.bankroll);
  $('#tbRound').textContent = tbl.round;
  $('#tbAcc').textContent = stats.tableRounds ? pct(stats.tableCorrect, stats.tableRounds) : '—';
  const estAcc = $('#tbEstAcc');
  if (estAcc) {
    estAcc.textContent = stats.tableEstRounds ? pct(stats.tableEstGood, stats.tableEstRounds) : '—';
    estAcc.title = stats.tableEstRounds ? stats.tableEstGood + ' of ' + stats.tableEstRounds + ' tray reads within half a deck' : '';
  }
  $('#tbStreak').textContent = tbl.streak;

  $('#tbHeatBar').style.width = h + '%';
  $('#tbHeatPct').textContent = h + '%';
  const box = $('#heatBox');
  box.classList.toggle('warn', h >= 40 && h < 70);
  box.classList.toggle('hot', h >= 70 && h < 100);
  box.classList.toggle('called', h >= 100);
  $('#tbHeatLabel').textContent = heatLabel(h);

  $('#tbBet').textContent = money(tbl.bet);
  const betting = tbl.phase === 'betting';
  $$('#betChips .chip').forEach((b) => { b.disabled = !betting || tbl.bankroll + 1e-9 < +b.dataset.chip; });
  $('#betClear').disabled = !betting || tbl.bet === 0;
  $('#betDeal').disabled = !betting || tbl.bet < MIN_BET - 1e-9 || tbl.busy;

  const live = !(tbl.phase === 'idle' || tbl.phase === 'over');
  $('#tableStart').disabled = live;
  const reloadBtn = $('#tableReload');
  if (reloadBtn) reloadBtn.hidden = !(tableUsesVault() && tbl.bankroll < MIN_BET - 1e-9);
  const shoeLocked = !(tbl.phase === 'idle' || tbl.phase === 'betting' || tbl.phase === 'checkpoint' || tbl.phase === 'feedback');
  $$('#tableDecksCtl button').forEach((b) => { b.disabled = shoeLocked; });
  $$('#tableSeatCtl button').forEach((b) => {
    b.disabled = tbl.phase !== 'idle';
    b.classList.toggle('on', b.dataset.seat === tbl.seatMode);
  });
  $$('#tableCutCtl button').forEach((b) => {
    b.disabled = shoeLocked;
    b.classList.toggle('on', b.dataset.cut === tbl.cutMode);
  });
  $$('#tableJoinCtl button').forEach((b) => {
    b.disabled = tbl.phase !== 'idle';
    b.classList.toggle('on', b.dataset.join === tbl.joinMode);
  });
  $('#tableNewShoe').hidden = !live;
  $('#tableNewShoe').disabled = !(tbl.phase === 'betting' || tbl.phase === 'checkpoint' || tbl.phase === 'feedback');
  $('#tableBetBar').hidden = !betting;

  const sb = $('#tableSound');
  if (sb) {
    sb.textContent = snd.on ? 'Sound: On' : 'Sound: Off';
    sb.setAttribute('aria-pressed', snd.on ? 'true' : 'false');
  }
  $$('#tableYouCtl button').forEach((b) => b.classList.toggle('on', b.dataset.you === tbl.youMode));

  const gb = $('#trayGuideBtn');
  if (gb) {
    gb.textContent = 'Tray guide: ' + (tbl.trayGuide ? 'On' : 'Off');
    gb.setAttribute('aria-pressed', tbl.trayGuide ? 'true' : 'false');
  }

  tableUpdateTrays();
  tableUpdateCutNote();
  tableApplySceneState();
  tableUpdateIronHud();
  tableUpdateResetUi();
  const bbStreak = $('#bbStreak');
  if (bbStreak) bbStreak.textContent = tbl.bookStreak || 0;
  const bbAcc = $('#bbAcc');
  if (bbAcc) {
    bbAcc.textContent = stats.bookMoves ? pct(stats.bookMovesCorrect || 0, stats.bookMoves) : '—';
    bbAcc.title = stats.bookMoves ? (stats.bookMovesCorrect || 0) + ' of ' + stats.bookMoves + ' decisions matched basic strategy' : '';
  }
  tableSyncEstimateUI();
  if (betting) tableUpdateYouBetSpot();

  const awaiting = tbl.phase === 'action' && tbl.awaiting;
  $('#tableActions').hidden = !awaiting;
  $('#tbTurn').hidden = !awaiting;
  const youEl = $('#tbYou');
  if (youEl) youEl.classList.toggle('is-turn', awaiting);
  tableUpdateActionButtons();
  tableSyncRoundModal();
}

/* End-of-round popup: open whenever the checkpoint, feedback or round log is showing,
   so locking in the count never needs a scroll down the page. */
function tableSyncRoundModal() {
  const modal = $('#roundModal');
  if (!modal) return;
  const cp = $('#tableCheckpoint');
  const fb = $('#tableFeedback');
  const rl = $('#tableRoundLog');
  const cpOn = !!(cp && !cp.hidden);
  const fbOn = !!(fb && !fb.hidden && fb.innerHTML.trim() !== '');
  const rlOn = !!(rl && !rl.hidden);
  const on = cpOn || fbOn || rlOn;
  const wasHidden = modal.hidden;
  if (modal.hidden === on) modal.hidden = !on;
  if (on && wasHidden) tableSetSetupOpen(false);
  const mpOpen = !!document.querySelector('.mp-modal:not([hidden])');
  document.body.classList.toggle('round-modal-open', on || mpOpen);
  const card = $('#roundModalCard');
  if (card) card.setAttribute('aria-label', cpOn ? 'Lock in the count' : 'Round result');
}

/* Iron Man training HUD: live running count, exact decks left, TC equation and ramp.
   Purely a training aid — toggled from the header button. */
function tableUpdateIronHud() {
  const hud = $('#ironHud');
  if (!hud) return;
  const btn = $('#tableIron');
  if (btn) {
    btn.textContent = 'Iron Man: ' + (tbl.ironman ? 'On' : 'Off');
    btn.setAttribute('aria-pressed', tbl.ironman ? 'true' : 'false');
    btn.classList.toggle('on', !!tbl.ironman);
  }
  if (!tbl.ironman || tbl.phase === 'over') { hud.hidden = true; return; }
  hud.hidden = false;
  const active = tbl.phase !== 'idle';
  const total = tbl.decks;
  const totalCards = total * 52;
  const shoeCards = active ? tbl.shoe.length : totalCards;
  const decksLeft = Math.max(0.25, shoeCards / 52);
  const dealt = Math.max(0, total - shoeCards / 52);
  const rc = active ? tbl.rc : 0;
  const lows = active ? (tbl.lows || 0) : 0;
  const highs = active ? (tbl.highs || 0) : 0;
  const tc = tcWhole(rc, decksLeft);
  const whole = Math.max(1, Math.min(total, Math.round(decksLeft)));
  const tcW = tcWhole(rc, whole);
  const adv = betAdvice(tc);
  const betTxt = adv.units === 4 ? '$40+ (4u)' : '$' + (adv.units * UNIT) + ' (' + adv.units + 'u)';
  const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setTxt('ironRc', fmt(rc));
  setTxt('ironRcEq', lows + ' low' + (lows === 1 ? '' : 's') + ' (+1) − ' + highs + ' high' + (highs === 1 ? '' : 's') + ' (−1) = ' + fmt(rc) + (active && tbl.resetActive && !tbl.resetFromNextCard ? ' · since reset: ' + fmt(tbl.rcReset) : ''));
  setTxt('ironDecks', decksLeft.toFixed(1));
  setTxt('ironDecksEq', total + ' − ' + dealt.toFixed(1) + ' dealt = ' + decksLeft.toFixed(1));
  const rawTc = tcRaw1(rc, decksLeft);
  const rawTcW = tcRaw1(rc, whole);
  const tcTxt = rawTc === tc ? fmt(tc) : fmtDec(rawTc) + ' → ' + fmt(tc);
  const tcWTxt = rawTcW === tcW ? fmt(tcW) : fmtDec(rawTcW) + ' → ' + fmt(tcW);
  setTxt('ironTc', fmt(tc));
  setTxt('ironTcEq', 'TC = RC ÷ decks left = ' + fmt(rc) + ' ÷ ' + decksLeft.toFixed(1) + ' = ' + tcTxt + ' (whole number) · whole-deck: ' + fmt(rc) + ' ÷ ' + whole + ' = ' + tcWTxt);
  setTxt('ironBet', betTxt);
  setTxt('ironBetEq', 'Insurance: ' + (adv.ins ? 'Take it' : 'No') + ' · edge ' + edgeTxt(tc));
}

/* "Lost count? Reset" — always in the scene during a session. Restart the count at 0 from the next
   card and report the count since that point. Clicked at the checkpoint / feedback, the round on
   screen stays graded on the full-shoe count and the reset applies from the next card dealt. */
function tableResetLostCount() {
  if (tbl.phase === 'idle' || tbl.phase === 'over') return false;
  const total = tbl.decks * 52;
  const at = Math.max(0, total - tbl.shoe.length);
  const between = tbl.phase === 'checkpoint' || tbl.phase === 'feedback';
  tbl.resetActive = true;
  tbl.rcReset = 0;
  tbl.resetShoeIdx = at;
  tbl.resetFromNextCard = between;
  sfx('tick');
  if (tbl.phase === 'checkpoint') {
    tableStatus('Count reset set — this round is still graded on the full-shoe count. Start again at 0 on the next card.');
  } else if (tbl.phase === 'feedback') {
    tableStatus('Count reset set — this round is already graded. Start again at 0 on the next card.');
  } else {
    tableStatus('Count reset — start again at 0 with the next card. Keep playing basic strategy; big bets wait for the shuffle.');
  }
  updateTableUI();
  return true;
}

function tableUpdateResetUi() {
  const btn = $('#tableLostBtn');
  const live = !(tbl.phase === 'idle' || tbl.phase === 'over');
  const between = tbl.phase === 'checkpoint' || tbl.phase === 'feedback';
  if (btn) {
    btn.hidden = false;
    btn.disabled = !live;
    btn.classList.toggle('is-on', !!tbl.resetActive || !!tbl.resetFromNextCard);
    btn.textContent = between
      ? (tbl.resetFromNextCard ? 'Reset set for next card' : 'Lost count? Reset for next card')
      : (tbl.resetActive ? 'Reset again (from next card)' : 'Lost count? Reset');
  }
  const joinNote = $('#cpJoinNote');
  if (joinNote) {
    const on = !!tbl.midJoin && tbl.phase === 'checkpoint' && !tbl.resetFromNextCard;
    joinNote.hidden = !on;
    if (on) {
      joinNote.innerHTML = '<b>You joined mid-shoe.</b> Cards already in the tray are unknown, so this is only your <b>count from arrival</b> — start at 0 from the moment you sat. There is no true full-shoe count (or reliable true count) until the next shuffle; keep bets small. Read the tray in whole decks as usual.';
    }
  }
  const countLabel = $('#tableCountLabel');
  if (countLabel) {
    countLabel.textContent = (tbl.resetActive && !tbl.resetFromNextCard)
      ? 'Count since reset'
      : (tbl.midJoin && !tbl.resetFromNextCard ? 'Count from arrival' : 'Running count');
  }
  const note = $('#cpResetNote');
  if (note) {
    const on = !!tbl.resetActive && tbl.phase === 'checkpoint';
    note.hidden = !on;
    if (on) {
      const total = tbl.decks * 52;
      const leftAtReset = Math.max(0, (total - tbl.resetShoeIdx) / 52);
      if (tbl.resetFromNextCard) {
        const basis = tbl.midJoin ? 'count from arrival' : 'full-shoe count';
        note.innerHTML = '<b>Reset set for the next card.</b> You clicked “Lost count? Reset” after ' + tbl.resetShoeIdx +
          ' cards (' + leftAtReset.toFixed(1) + ' decks still in the shoe). This round is still graded on the <b>' + basis + '</b> — ' +
          'press <b>Reveal answer</b> to see the breakdown. Starting with the next card, count from 0.';
      } else {
        note.innerHTML = '<b>Count reset active.</b> You clicked “Lost count? Reset” after ' + tbl.resetShoeIdx +
          ' cards (' + leftAtReset.toFixed(1) + ' decks still in the shoe at that moment). Enter the running count <b>from that reset onward</b> — ' +
          'the full-shoe count, true count and tray math are still shown for reference. Big bets wait for the next shuffle.';
      }
    }
  }
}

function tableUpdateTrays() {
  const shoeStack = $('#tbShoeStack'), discStack = $('#tbDiscardStack');
  if (!shoeStack || !discStack) return;
  const total = Math.max(1, tbl.decks * 52);
  const active = !(tbl.phase === 'idle' || tbl.phase === 'over');
  let shoeFrac, discFrac;
  if (!active) {
    shoeFrac = 1; discFrac = 0;
  } else {
    shoeFrac = Math.max(0.02, Math.min(1, tbl.shoe.length / total));
    discFrac = Math.max(0, Math.min(1, tbl.tray / total));
  }
  if (tbl.shoeAnimEmpty) shoeFrac = 0.02;
  shoeStack.style.height = Math.round(shoeFrac * 93) + '%';
  const cutPct = Math.max(2, Math.min(93, (Math.max(0, Math.min(total, tbl.cut || 0)) / total) * 93));
  const marker = $('#tbCutMarker');
  if (marker) marker.style.setProperty('--cutp', cutPct.toFixed(1) + '%');
  const cutMini = $('#tbCutMini');
  if (cutMini) cutMini.style.setProperty('--cutp', cutPct.toFixed(1) + '%');
  const discPct = discFrac > 0.002 ? Math.max(6, Math.round(discFrac * 93)) : 0;
  discStack.style.height = discPct + '%';
  discStack.style.opacity = discFrac > 0.002 ? '1' : '0';
  const shoe = $('#tbShoe');
  if (shoe) {
    const atCut = active && !tbl.shoeAnimEmpty && tbl.shoe.length > 0 && tbl.shoe.length <= tbl.cut && tbl.phase !== 'over';
    shoe.classList.toggle('at-cut', atCut);
    if (marker) marker.classList.toggle('hot', atCut);
    shoe.title = atCut
      ? 'Cut card is out — this shoe reshuffles before the next round'
      : 'Shoe — ' + tbl.shoe.length + ' of ' + total + ' cards left; cut card at ' + tbl.cut + ' cards (' + (tbl.cut / 52).toFixed(1) + ' decks from the bottom)';
  }
}

function tableLegalActions() {
  if (tbl.phase !== 'action' || !tbl.awaiting) return null;
  const seat = tbl.seats[0];
  if (!seat) return null;
  const h = seat.hands[seat.active];
  if (!h) return null;
  return {
    hit: !h.done && handValue(h.cards).total < 21,
    stand: !h.done,
    double: tableCanDouble(seat, h),
    split: tableCanSplit(seat, h)
  };
}

function tableUpdateActionButtons() {
  const legal = tableLegalActions();
  const seat = tbl.seats[0];
  const h = seat && seat.hands ? seat.hands[seat.active] : null;
  const v = h && h.cards.length ? handValue(h.cards) : null;
  $$('#tableActions .act').forEach((b) => {
    const act = b.dataset.act;
    const ok = !!legal && !!legal[act];
    b.disabled = !ok;
    let tip = '';
    if (act === 'hit') tip = 'Take one more card (H)';
    else if (act === 'stand') tip = 'End your turn with this total (S)';
    else if (act === 'double') {
      if (ok) tip = 'Double your wager and take exactly one card (D)';
      else if (h && v && v.total >= 21) tip = 'You already have 21 — doubling is off';
      else if (h && h.fromSplitAce) tip = 'No doubling after splitting aces';
      else if (h && h.cards.length !== 2) tip = 'Double is only allowed on your first two cards';
      else if (h && seat.isYou && tbl.bankroll + 1e-9 < h.wager) tip = 'Not enough bankroll to double (' + money(h.wager) + ' needed)';
      else tip = 'Double (D)';
    } else if (act === 'split') {
      const pair = h && h.cards.length === 2 && upValue(h.cards[0]) === upValue(h.cards[1]);
      if (ok) tip = 'Add a second hand with a matching ' + money(h.wager) + ' wager (P)';
      else if (h && h.fromSplitAce) tip = 'Split aces take one card each';
      else if (pair && seat.hands.length >= MAX_HANDS) tip = 'Maximum ' + MAX_HANDS + ' hands';
      else if (pair && seat.isYou && tbl.bankroll + 1e-9 < h.wager) tip = 'Not enough bankroll to split (' + money(h.wager) + ' needed)';
      else tip = 'Split needs two cards of the same value, like 8-8 or K-Q (P)';
    }
    b.title = tip;
  });
}

function tableShowActions() {
  $('#tableActions').hidden = false;
  $('#tbTurn').hidden = false;
  const you = $('#tbYou');
  if (you) you.classList.add('is-turn');
  tableUpdateActionButtons();
}

function tableHideActions() {
  const bar = $('#tableActions');
  if (bar) bar.hidden = true;
  const turn = $('#tbTurn');
  if (turn) turn.hidden = true;
  const you = $('#tbYou');
  if (you) you.classList.remove('is-turn');
  $$('#tableActions .act').forEach((b) => { b.disabled = true; });
}

/* ============================================================
   UI — table DOM builders
   ============================================================ */
function hboxHTML(s, hi) {
  return '<div class="hbox" id="tbhbox-' + s + '-' + hi + '">' +
    '<div class="hand" id="tbhand-' + s + '-' + hi + '"></div>' +
    '<div class="seat-total" id="tbtot-' + s + '-' + hi + '">—</div>' +
    '<div class="hb-foot"><span class="res" id="tbres-' + s + '-' + hi + '"></span><span class="hb-flag" id="tbflag-' + s + '-' + hi + '"></span></div>' +
    '<div class="bet-spot" id="tbbet-' + s + '-' + hi + '">' +
      '<span class="bet-label" id="tbbetlabel-' + s + '-' + hi + '">Bet</span>' +
      '<div class="bet-stack" id="tbbetstack-' + s + '-' + hi + '"></div>' +
      '<span class="bet-tag" id="tbbettag-' + s + '-' + hi + '">$0</span>' +
    '</div>' +
  '</div>';
}

function tableBackEl() {
  const d = document.createElement('div');
  d.className = 'card back sm';
  d.innerHTML = '<div class="backmark">♠</div>';
  return d;
}

function tableTagCard(el, card) {
  if (el && card) el.dataset.hv = String(card.v);
}

function tableAddCardEl(handEl, card, big, opts) {
  const el = cardEl(card, { cls: big ? 'you-card' : 'sm' });
  tableTagCard(el, card);
  el.style.zIndex = String(handEl.children.length + 1);
  handEl.appendChild(el);
  tableFlyFromShoe(el, opts);
  tablePulseDealing(flightMs() + 95);
  sfx('card');
  return el;
}

function tableFillHandCards(seat, hi) {
  const h = seat.hands[hi];
  const el = $('#tbhand-' + seat.idx + '-' + hi);
  if (!h || !el) return;
  el.innerHTML = '';
  h.cards.forEach((card, k) => {
    const c = cardEl(card, { cls: (seat.isYou ? 'you-card' : 'sm') });
    tableTagCard(c, card);
    c.style.zIndex = String(k + 1);
    el.appendChild(c);
  });
}

function tableBumpTotal(el, txt, cls) {
  if (!el) return;
  const changed = el.textContent !== txt;
  el.textContent = txt;
  el.className = cls;
  if (changed && txt && txt !== '—') {
    void el.offsetWidth;
    el.classList.add('bump');
  }
}

function tableUpdateTotal(seatIdx, hi) {
  const seat = tbl.seats[seatIdx];
  if (!seat) return;
  const h = seat.hands[hi];
  const el = $('#tbtot-' + seatIdx + '-' + hi);
  if (!h || !el) return;
  if (!h.cards.length) { el.textContent = '—'; el.className = 'seat-total'; return; }
  const v = handValue(h.cards);
  const txt = v.total > 21 ? v.total + ' BUST' : h.bj ? 'BLACKJACK' : v.total + (v.soft && v.total < 21 ? ' soft' : '');
  tableBumpTotal(el, txt, 'seat-total' + (v.total > 21 ? ' bust' : h.bj ? ' bj' : ''));
}

function tableUpdateDealerTotal() {
  const el = $('#tbDealerTotal');
  if (!el) return;
  if (!tbl.dealer.length) { el.textContent = '—'; el.className = 'seat-total'; return; }
  if (tbl.hole) {
    tableBumpTotal(el, handValue([tbl.dealer[0]]).total + ' showing', 'seat-total');
    return;
  }
  const v = handValue(tbl.dealer);
  const bjNow = tbl.dealerBJ && tbl.dealer.length === 2;
  const txt = v.total > 21 ? v.total + ' BUST' : bjNow ? 'BLACKJACK' : v.total + (v.soft && v.total < 21 ? ' soft' : '');
  tableBumpTotal(el, txt, 'seat-total' + (v.total > 21 ? ' bust' : bjNow ? ' bj' : ''));
}

function tableUpdateHandSpot(seat, hi) {
  const h = seat.hands[hi];
  if (!h) return;
  const stack = $('#tbbetstack-' + seat.idx + '-' + hi);
  if (stack) stack.innerHTML = tableChipStackHTML(h.wager);
  const tag = $('#tbbettag-' + seat.idx + '-' + hi);
  if (tag) tag.textContent = money(h.wager);
  const label = $('#tbbetlabel-' + seat.idx + '-' + hi);
  if (label) label.textContent = h.doubled ? 'Double' : h.fromSplit ? 'Split' : 'Bet';
  const flag = $('#tbflag-' + seat.idx + '-' + hi);
  if (flag) flag.textContent = h.doubled ? 'DOUBLE' : h.fromSplit ? 'SPLIT' : '';
  const box = $('#tbhbox-' + seat.idx + '-' + hi);
  if (box) box.classList.toggle('doubled', !!h.doubled && !h.result);
}

function tableUpdateHandResult(seat, hi) {
  const h = seat.hands[hi];
  if (!h) return;
  const tag = $('#tbres-' + seat.idx + '-' + hi);
  if (tag) {
    tag.textContent = h.result || '';
    tag.className = 'res' + (h.result ? ' ' + (h.cls || 'push') : '');
  }
  const box = $('#tbhbox-' + seat.idx + '-' + hi);
  if (box) {
    box.classList.remove('win', 'lose', 'push', 'bj');
    if (h.result && h.cls) box.classList.add(h.cls);
  }
}

function tableMarkActiveHand(seat) {
  if (!seat) return;
  seat.hands.forEach((_, hi) => {
    const box = $('#tbhbox-' + seat.idx + '-' + hi);
    if (box) box.classList.toggle('is-active', !!seat.isActive && hi === seat.active);
  });
  if (!seat.isYou) {
    const el = $('#tbseat-' + seat.idx);
    if (el) el.classList.toggle('is-turn', !!seat.isActive);
  }
}

function tableRenderHands(seat) {
  const wrap = seat.isYou ? $('#tbYouHands') : $('#tbhands-' + seat.idx);
  if (!wrap) return;
  wrap.innerHTML = seat.hands.map((_, hi) => hboxHTML(seat.idx, hi)).join('');
  seat.hands.forEach((_, hi) => {
    tableFillHandCards(seat, hi);
    tableUpdateTotal(seat.idx, hi);
    tableUpdateHandSpot(seat, hi);
    tableUpdateHandResult(seat, hi);
  });
  if (seat.isYou) {
    const you = $('#tbYou');
    if (you) you.hidden = false;
  }
  tableMarkActiveHand(seat);
}

function tableRenderBettingYou() {
  const you = $('#tbYou');
  if (!you) return;
  $('#tbYouHands').innerHTML = hboxHTML(0, 0);
  const box = $('#tbhbox-0-0');
  if (box) box.classList.add('is-betting');
  you.hidden = false;
  you.classList.remove('is-turn');
  const net = $('#tbNet');
  if (net) { net.textContent = ''; net.className = 'you-net'; }
  const fl = $('#tbFloat');
  if (fl) { fl.textContent = ''; fl.className = 'floatnet'; }
  tableUpdateYouBetSpot();
}

function tableUpdateYouBetSpot() {
  if (tbl.phase !== 'betting') return;
  const stack = $('#tbbetstack-0-0');
  if (!stack) return;
  stack.innerHTML = tableChipStackHTML(tbl.bet);
  const tag = $('#tbbettag-0-0');
  if (tag) tag.textContent = tbl.bet > 0 ? money(tbl.bet) : 'No bet';
  const label = $('#tbbetlabel-0-0');
  if (label) label.textContent = tbl.bet > 0 ? 'Bet' : 'Place bet';
}

function tableFloatNet(net) {
  const el = $('#tbFloat');
  if (!el) return;
  el.textContent = signedMoney(net);
  el.className = 'floatnet ' + (net > 1e-9 ? 'up' : net < -1e-9 ? 'down' : 'flat');
  void el.offsetWidth;
  el.classList.add('go');
}

/* seated player figures seen from your seat: half-body, 3/4 view toward the dealer.
   Left-side seats use the art as drawn; right-side seats are mirrored with CSS. */
function seatFigureSVG(v) {
  const looks = [
    { kind: 'man', jacket: '#2c3d57', jacket2: '#1f2d43', lapel: '#1c2940', shirt: '#dfe9f2', tie: '#8e2b38',
      skin: '#d9a37d', skin2: '#b9825e', hair: '#2c1d16', hair2: '#483024', extras: '' },
    { kind: 'woman', jacket: '#7c2f41', jacket2: '#5f2232', lapel: '#6a2637', shirt: '#f0d9d2', tie: '',
      skin: '#e2b08d', skin2: '#c28d6c', hair: '#6b2f1f', hair2: '#8f452b',
      extras: '<circle cx="72" cy="30" r="15" fill="#6b2f1f"/><circle cx="68" cy="26" r="8" fill="#8f452b" opacity=".8"/><circle cx="66" cy="87" r="2.6" fill="#e6c16c"/><path d="M84 138 Q100 152 116 138" fill="none" stroke="#e6c16c" stroke-width="1.6" stroke-dasharray="2 3"/><circle cx="100" cy="147" r="2.6" fill="#e6c16c"/>' },
    { kind: 'man', jacket: '#3b3f4a', jacket2: '#2b2e37', lapel: '#262931', shirt: '#eef0f2', tie: '#3f5d86',
      skin: '#d6a181', skin2: '#b07f60', hair: '#8b8a86', hair2: '#aeaca7',
      extras: '<path d="M80 69 h16 M104 68 h16" stroke="#d7b05c" stroke-width="2" fill="none"/><rect x="78" y="63" width="20" height="13" rx="4" fill="none" stroke="#d7b05c" stroke-width="1.8"/><rect x="102" y="62" width="20" height="13" rx="4" fill="none" stroke="#d7b05c" stroke-width="1.8"/><path d="M98 69 h4" stroke="#d7b05c" stroke-width="1.8"/><path d="M86 97 C92 109 113 109 121 96 C114 103 94 104 86 97 Z" fill="#8b8a86" opacity=".95"/>' },
    { kind: 'woman', jacket: '#26525b', jacket2: '#1b3d45', lapel: '#20464e', shirt: '#f1e6d8', tie: '',
      skin: '#c99574', skin2: '#a97858', hair: '#1c1614', hair2: '#30251f',
      extras: '<circle cx="114" cy="24" r="13" fill="#1c1614"/><circle cx="111" cy="21" r="6" fill="#30251f" opacity=".8"/><circle cx="65" cy="87" r="2.4" fill="#e6c16c"/><path d="M84 138 Q100 150 116 138" fill="none" stroke="#e6c16c" stroke-width="1.5" stroke-dasharray="2 3"/><circle cx="100" cy="145" r="2.4" fill="#e6c16c"/>' }
  ];
  const l = looks[((v % 4) + 4) % 4];
  const isWoman = l.kind === 'woman';
  const body = isWoman
    ? '<path d="M34 230 C36 182 54 142 86 128 L100 142 L114 128 C146 140 164 180 168 230 Z" fill="' + l.jacket + '"/>' +
      '<path d="M82 130 L100 148 L118 130 L132 184 L100 214 L68 184 Z" fill="' + l.shirt + '"/>' +
      '<path d="M84 130 L68 184 L100 214 L100 148 Z" fill="' + l.jacket2 + '" opacity=".88"/>' +
      '<path d="M116 130 L132 184 L100 214 L100 148 Z" fill="' + l.lapel + '" opacity=".88"/>' +
      '<path d="M74 196 L100 214 L126 196" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="2"/>'
    : '<path d="M30 230 C34 178 54 136 92 122 L100 132 L112 124 C150 134 168 178 170 230 Z" fill="' + l.jacket + '"/>' +
      '<path d="M88 125 L100 146 L114 125 L127 180 L100 206 L75 180 Z" fill="' + l.shirt + '"/>' +
      '<path d="M88 125 L74 178 L98 200 L100 146 Z" fill="' + l.lapel + '"/>' +
      '<path d="M114 125 L126 178 L102 200 L100 146 Z" fill="' + l.jacket2 + '"/>' +
      '<path d="M100 145 L92 156 L100 194 L109 157 Z" fill="' + l.tie + '"/><path d="M95 143 L105 143 L104 150 L96 150 Z" fill="' + l.tie + '"/>' +
      '<circle cx="100" cy="207" r="2.4" fill="#d7b05c"/>';
  const arms =
    '<path d="M52 142 C28 160 24 192 46 206 L64 194 C56 182 58 164 68 152 Z" fill="' + l.jacket2 + '"/>' +
    '<path d="M150 140 C170 154 174 186 160 200 L144 192 C152 180 150 162 140 150 Z" fill="' + l.jacket + '"/>' +
    '<path d="M58 196 C68 190 83 192 90 199 C94 205 91 213 83 217 C71 222 55 220 48 212 C46 205 50 199 58 196 Z" fill="' + l.skin + '"/>' +
    '<path d="M84 198 Q98 202 103 209 Q96 215 86 213 Z" fill="' + l.skin + '"/>' +
    '<path d="M66 203 Q77 201 86 205 M62 210 Q74 208 83 212" stroke="' + l.skin2 + '" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".7"/>' +
    '<path d="M148 196 C154 190 164 190 170 196 L168 208 C160 214 148 212 143 204 Z" fill="' + l.skin + '"/>';
  let head =
    '<path d="M87 104 L114 104 L120 136 Q100 150 80 136 Z" fill="' + l.skin2 + '"/>' +
    '<ellipse cx="66" cy="82" rx="6.5" ry="10" fill="' + l.skin2 + '"/>' +
    '<ellipse cx="100" cy="72" rx="34" ry="40" fill="' + l.skin + '"/>' +
    '<path d="M68 78 C60 36 82 22 104 23 C130 24 143 46 137 76 C131 54 118 43 101 43 C84 43 75 54 68 78 Z" fill="' + l.hair + '"/>' +
    '<path d="M84 34 C96 26 116 26 128 38 C114 32 98 32 84 34 Z" fill="' + l.hair2 + '" opacity=".85"/>' +
    '<path d="M70 64 C78 44 94 38 110 42 C124 45 133 56 135 68 C125 52 110 48 96 52 C84 56 76 60 70 64 Z" fill="' + l.hair2 + '"/>';
  if (isWoman) {
    head += '<path d="M132 52 C146 62 148 86 138 100 C134 92 132 82 134 72 Z" fill="' + l.hair + '"/>' +
      '<path d="M68 74 C64 90 68 102 78 108 C72 98 72 86 74 76 Z" fill="' + l.hair + '"/>';
  }
  const face =
    '<path d="M92 64 Q100 60 108 63 M114 62 Q123 59 130 63" stroke="' + l.hair + '" stroke-width="2.8" fill="none" stroke-linecap="round"/>' +
    '<ellipse cx="102" cy="74" rx="4.4" ry="5" fill="#fff"/><ellipse cx="124" cy="73" rx="4.4" ry="5" fill="#fff"/>' +
    '<circle cx="103.4" cy="74.4" r="2.4" fill="#3a251a"/><circle cx="125.4" cy="73.4" r="2.4" fill="#3a251a"/>' +
    '<circle cx="104.2" cy="73.4" r=".8" fill="#fff"/><circle cx="126.2" cy="72.4" r=".8" fill="#fff"/>' +
    '<path d="M97.5 71.5 Q102 68.5 106.5 71" stroke="#2a1a13" stroke-width="1.7" fill="none" stroke-linecap="round"/>' +
    '<path d="M119.5 70.5 Q124 68 128.5 70" stroke="#2a1a13" stroke-width="1.7" fill="none" stroke-linecap="round"/>' +
    '<path d="M116 76 Q119 85 113 88" stroke="' + l.skin2 + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
    '<path d="M98 94 Q109 101 121 93" stroke="#8d4a40" stroke-width="2.8" fill="none" stroke-linecap="round"/>' +
    '<ellipse cx="93" cy="87" rx="6" ry="3.6" fill="#d98d7e" opacity=".25"/><ellipse cx="124" cy="85" rx="5" ry="3.2" fill="#d98d7e" opacity=".25"/>';
  const chair = '<path d="M24 230 L24 132 C24 104 46 92 100 92 C154 92 176 104 176 132 L176 230 Z" fill="#17110e" opacity=".9"/><path d="M28 136 C30 112 50 100 100 100 C150 100 170 112 172 136" fill="none" stroke="rgba(217,177,95,.22)" stroke-width="2.5"/>';
  return '<svg viewBox="0 0 200 230" aria-hidden="true">' + chair + body + arms + head + face + (l.extras || '') + '</svg>';
}

function tableSetVar(el, name, val) {
  if (el) el.style.setProperty(name, val);
}

function tableBuildSeats(n) {
  const wrap = $('#tableSeats');
  const figs = $('#seatFigures');
  if (wrap) {
    wrap.innerHTML = '';
    wrap.style.setProperty('--bots', String(Math.max(1, n - 1)));
  }
  if (figs) figs.innerHTML = '';
  tbl.seats = [];
  tbl.heatBet = 0;

  const you = { idx: 0, isYou: true, name: 'You', short: 'You', hands: [], active: 0, isActive: false };
  tbl.seats.push(you);
  tbl.hands = you.hands;
  const yh = $('#tbYouHands');
  if (yh) yh.innerHTML = '';
  const youEl = $('#tbYou');
  if (youEl) { youEl.hidden = false; youEl.classList.remove('is-turn'); }

  const bots = Math.max(1, Math.min(4, n - 1));
  const keys = SEAT_LAYOUTS[bots] || SEAT_LAYOUTS[1];
  const entries = [];
  for (let i = 1; i < n; i++) {
    const seat = { idx: i, isYou: false, name: 'Player ' + (i + 1), short: 'P' + (i + 1), hands: [], active: 0, isActive: false };
    tbl.seats.push(seat);
    const slot = SEAT_SLOTS[keys[i - 1]] || SEAT_SLOTS.B;
    entries.push({ seat, slot });
    if (wrap) {
      const el = document.createElement('div');
      el.className = 'seat';
      el.id = 'tbseat-' + i;
      tableSetVar(el, '--cx', slot.cx + '%'); tableSetVar(el, '--cy', slot.cy + '%');
      tableSetVar(el, '--mcx', slot.mcx + '%'); tableSetVar(el, '--mcy', slot.mcy + '%');
      el.innerHTML =
        '<div class="seat-bubble" id="tbubble-' + i + '" aria-hidden="true"></div>' +
        '<div class="seat-hands" id="tbhands-' + i + '"></div>';
      wrap.appendChild(el);
      const tag = document.createElement('div');
      tag.className = 'seat-tag';
      tag.id = 'tbseat-tag-' + i;
      tag.textContent = seat.name;
      tableSetVar(tag, '--tx', slot.tx + '%'); tableSetVar(tag, '--ty', slot.ty + '%');
      tableSetVar(tag, '--mtx', slot.mtx + '%'); tableSetVar(tag, '--mty', slot.mty + '%');
      wrap.appendChild(tag);
    }
  }
  /* figures sit behind the rail; inner seats first, then the closer outer seats */
  if (figs) {
    const addFig = (entry, order) => {
      const { seat, slot } = entry;
      const fig = document.createElement('div');
      fig.className = 'seat-figure ' + (slot.outer ? 'outer' : 'inner') + (slot.flip ? ' flip' : '');
      fig.id = 'tbfig-' + seat.idx;
      tableSetVar(fig, '--fx', slot.fx + '%'); tableSetVar(fig, '--fy', slot.fy + '%'); tableSetVar(fig, '--fw', slot.fw + '%');
      tableSetVar(fig, '--mfx', slot.mfx + '%'); tableSetVar(fig, '--mfy', slot.mfy + '%'); tableSetVar(fig, '--mfw', slot.mfw + '%');
      fig.style.animationDelay = (order * 55) + 'ms';
      fig.innerHTML = '<div class="sf-inner">' + seatFigureSVG(seat.idx - 1) + '</div>';
      figs.appendChild(fig);
    };
    entries.filter((e) => !e.slot.outer).sort((a, b) => a.slot.fx - b.slot.fx).forEach((e, i) => addFig(e, i));
    entries.filter((e) => e.slot.outer).sort((a, b) => a.slot.fx - b.slot.fx).forEach((e, i) => addFig(e, i + 2));
  }
  const pos = (tbl.seatPos != null && tbl.seatPos >= 0 && tbl.seatPos < n) ? tbl.seatPos : tableChooseSeatPos(n);
  tbl.seatPos = pos;
  const order = [];
  let bi = 0;
  for (let p = 0; p < n; p++) {
    if (p === pos) order.push(you);
    else order.push(tbl.seats[1 + bi++]);
  }
  order.forEach((seat, p) => { seat.pos = p; });
  tbl.seatOrder = order;
  const seatEl = $('#tbYouSeat');
  if (seatEl) seatEl.textContent = 'Seat ' + (pos + 1) + ' of ' + n + ' · ' + tableSeatLabel(pos, n);
}

function tableSeedBettingHands() {
  for (let i = 1; i < tbl.seats.length; i++) {
    const seat = tbl.seats[i];
    const w = BOT_BETS[randInt(BOT_BETS.length)];
    seat.hands = [tableNewHand(w, false)];
    seat.pendingWager = w;
    seat.active = 0;
    seat.isActive = false;
    tableRenderHands(seat);
    const box = $('#tbhbox-' + i + '-0');
    if (box) box.classList.add('is-betting');
  }
  const you = tbl.seats[0];
  if (you) {
    you.hands = [tableNewHand(Math.max(0, tbl.bet), false)];
    tableRenderBettingYou();
  }
}

function tableClearFelt() {
  tableCancelAction();
  tableClearBubbles();
  tbl.seats = [];
  tbl.hands = [];
  tbl.dealer = [];
  tbl.hole = null;
  tbl.upCard = null;
  tbl.dealerBJ = false;
  tbl.heatBet = 0;
  tbl.roundLog = [];
  tbl.seatOrder = [];
  const seats = $('#tableSeats'); if (seats) seats.innerHTML = '';
  const figs = $('#seatFigures'); if (figs) figs.innerHTML = '';
  const yh = $('#tbYouHands'); if (yh) yh.innerHTML = '';
  const you = $('#tbYou'); if (you) { you.hidden = true; you.classList.remove('is-turn'); }
  const dh = $('#tbDealerHand'); if (dh) dh.innerHTML = '';
  const dt = $('#tbDealerTotal'); if (dt) { dt.textContent = '—'; dt.className = 'seat-total'; }
  const st = $('#tableStatus'); if (st) st.textContent = '';
  const net = $('#tbNet'); if (net) { net.textContent = ''; net.className = 'you-net'; }
  const fl = $('#tbFloat'); if (fl) { fl.textContent = ''; fl.className = 'floatnet'; }
  const rl = $('#tableRoundLog'); if (rl) { rl.hidden = true; rl.innerHTML = ''; }
  tableHideActions();
  const live = $('#tableLive');
  if (live) live.classList.add('is-betting');
}

/* ============================================================
   ROUND COUNT LOG — every card that built this round's count
   ============================================================ */
function tableLogCard(card, tag) {
  const seq = tbl.decks * 52 - tbl.shoe.length;
  tbl.roundLog.push({ r: card.r, s: card.s, red: !!card.red, v: card.v, rc: tbl.rc, tag: tag || 'Card', seq: seq });
  if (card.v > 0) tbl.lows = (tbl.lows || 0) + 1;
  else if (card.v < 0) tbl.highs = (tbl.highs || 0) + 1;
  if (tbl.resetActive) tbl.rcReset += card.v;
}

function tableLogHTML(open) {
  const start = tbl.rcStart;
  const end = tbl.rc;
  const cards = tbl.roundLog;
  const counted = cards.filter((c) => c.v !== 0).length;
  const zeros = cards.length - counted;
  const resetOn = !!tbl.resetActive && !tbl.resetFromNextCard;
  let flow = '<div class="rlog-start"><span>Round start</span><b>' + fmt(start) + '</b></div>';
  cards.forEach((c) => {
    const cls = c.v > 0 ? 'plus' : c.v < 0 ? 'minus' : 'zero';
    const pre = resetOn && c.seq <= tbl.resetShoeIdx;
    flow += '<div class="rlog-item ' + cls + (pre ? ' pre-reset' : '') + '" title="' + (pre ? 'Before your reset · ' : '') + c.tag + ': ' + c.r + c.s + ' is ' + fmt(c.v) + ' → count ' + fmt(c.rc) + '">' +
      '<div class="mini' + (c.red ? ' red' : '') + '"><b>' + c.r + '</b><i>' + c.s + '</i></div>' +
      '<span class="rlog-tag">' + c.tag + '</span>' +
      '<span class="rlog-val">' + fmt(c.v) + '</span>' +
      '<span class="rlog-rc">→ ' + fmt(c.rc) + '</span>' +
    '</div>';
  });
  flow += '<div class="rlog-end"><span>Count now</span><b>' + fmt(end) + '</b></div>';

  const intro = 'This round started at <b>' + fmt(start) + '</b> (the count carried over from earlier rounds in this shoe). ' +
    cards.length + ' face-up card' + (cards.length === 1 ? ' was' : 's were') + ' dealt: ' + counted + ' moved the count and ' +
    zeros + (zeros === 1 ? ' was neutral' : ' were neutral') + ' (7–9). That brings the running count to <b>' + fmt(end) + '</b>.' +
    (resetOn ? ' <b>Reset active:</b> cards from card #' + (tbl.resetShoeIdx + 1) + ' onward are the ones you report — your count since the reset is <b>' + fmt(tbl.rcReset) + '</b>. Cards before the reset are dimmed.' : '');

  return '<details class="rlog"' + (open ? ' open' : '') + '>' +
    '<summary>How this round\'s count was built — ' + cards.length + ' cards, start ' + fmt(start) + ' → now ' + fmt(end) + '</summary>' +
    '<div class="rlog-body">' +
      '<p class="rlog-intro">' + intro + '</p>' +
      '<div class="rlog-flow">' + flow + '</div>' +
      '<p class="rlog-zero-note">Tap or hover a card to see who had it. Blackjack pays 3:2? Still counts the same: a 10 or Ace is −1 each.</p>' +
    '</div>' +
  '</details>';
}

function tableShowLog(open) {
  const el = $('#tableRoundLog');
  if (!el) return;
  if (!tbl.roundLog.length) { el.hidden = true; el.innerHTML = ''; tableSyncRoundModal(); return; }
  el.innerHTML = tableLogHTML(open);
  el.hidden = false;
  tableSyncRoundModal();
}

/* ============================================================
   DEALING — cards slide from the shoe, hole card flips
   ============================================================ */
function tableDrawCardToHand(seat, hi, tag) {
  const card = tbl.shoe.pop();
  if (!card) return null;
  const h = seat.hands[hi];
  h.cards.push(card);
  tbl.rc += card.v;
  tableLogCard(card, tag || seat.short || 'Card');
  const el = $('#tbhand-' + seat.idx + '-' + hi);
  if (el) tableAddCardEl(el, card, seat.isYou);
  tableUpdateTotal(seat.idx, hi);
  updateTableUI();
  return card;
}

async function tableDealToPlayer(seat, hi, tok) {
  tableDrawCardToHand(seat, hi, seat.isYou ? 'You' : seat.name);
  return tDelay(pace().deal, tok);
}

async function tableDealToDealer(hole, tok) {
  const card = tbl.shoe.pop();
  if (!card) return true;
  const handEl = $('#tbDealerHand');
  if (hole) {
    tbl.dealer.push(card);
    const el = tableBackEl();
    el.style.zIndex = String(handEl ? handEl.children.length + 1 : 2);
    if (handEl) {
      handEl.appendChild(el);
      tableFlyFromShoe(el, { rot: -12 });
    }
    tablePulseDealing(flightMs() + 95);
    sfx('card');
    tbl.hole = { card, el };
    tableUpdateDealerTotal();
  } else {
    tbl.dealer[0] = card;
    tbl.upCard = card;
    tbl.rc += card.v;
    tableLogCard(card, 'Dealer up');
    if (handEl) tableAddCardEl(handEl, card, false, { rot: 12 });
    tableUpdateDealerTotal();
    updateTableUI();
  }
  return tDelay(pace().deal, tok);
}

function tableDrawDealerCard() {
  const card = tbl.shoe.pop();
  if (!card) return;
  tbl.dealer.push(card);
  tbl.rc += card.v;
  tableLogCard(card, tbl.dealer.length === 2 ? 'Dealer hole' : 'Dealer hit');
  const el = $('#tbDealerHand');
  if (el) tableAddCardEl(el, card, false, { rot: 10 });
  tableUpdateDealerTotal();
  updateTableUI();
}

async function tableRevealHole(tok) {
  if (!tbl.hole) return true;
  const hole = tbl.hole;
  tbl.hole = null;
  tbl.rc += hole.card.v;
  tableLogCard(hole.card, 'Dealer hole');
  const face = cardEl(hole.card, { cls: 'sm flip-reveal' });
  tableTagCard(face, hole.card);
  face.style.zIndex = hole.el.style.zIndex || '2';
  hole.el.replaceWith(face);
  tablePulseDealing(340);
  sfx('flip');
  tbl.dealerBJ = tbl.dealer.length === 2 && handValue(tbl.dealer).total === 21;
  tableUpdateDealerTotal();
  updateTableUI();
  tableStatus('Dealer reveals ' + hole.card.r + hole.card.s);
  return tDelay(pace().reveal, tok);
}

/* dealer checks for blackjack only with an Ace or ten-value card showing */
function tableDealerPeek(up, hole) {
  if (!(up.r === 'A' || isTenCard(up.r))) return false;
  return handValue([up, hole]).total === 21;
}

/* ---------------- basic strategy for the other seats + Auto mode ---------------- */
function tableShouldDouble(cards, v, up) {
  if (cards.length !== 2) return false;
  const u = upValue(up);
  if (v.soft) return (v.total === 17 || v.total === 18) && u >= 3 && u <= 6;
  if (v.total === 11) return true;
  if (v.total === 10) return u <= 9;
  if (v.total === 9) return u >= 3 && u <= 6;
  return false;
}

function tableShouldStand(v, up) {
  const u = upValue(up);
  if (v.soft) {
    if (v.total >= 19) return true;
    if (v.total === 18) return u >= 2 && u <= 8;
    return false;
  }
  if (v.total >= 17) return true;
  if (v.total >= 13) return u >= 2 && u <= 6;
  if (v.total === 12) return u >= 4 && u <= 6;
  return false;
}

/* ============================================================
   ACTIONS — hit, stand, double, split
   ============================================================ */
function tableHitHand(seat, hi) {
  const h = seat.hands[hi];
  if (!h || h.done) return;
  const base = seat.short || seat.name;
  const tag = h.cards.length >= 2 ? base + ' hit' : base;
  const card = tableDrawCardToHand(seat, hi, tag);
  if (!card) { h.done = true; return; }
  const v = handValue(h.cards);
  if (v.total > 21) {
    h.bust = true; h.done = true;
    sfx('bust');
    tableStatus((seat.isYou ? 'You bust' : seat.name + ' busts') + ' with ' + v.total + '.');
  } else if (v.total === 21) {
    h.done = true;
    tableStatus((seat.isYou ? 'You have 21.' : seat.name + ' has 21.'));
  }
  tableUpdateTotal(seat.idx, hi);
  updateTableUI();
}

async function tableDoubleHand(seat, hi, tok) {
  const h = seat.hands[hi];
  if (!tableCanDouble(seat, h)) return false;
  const extra = h.wager;
  h.doubled = true;
  h.wager += extra;
  if (seat.isYou) tbl.bankroll -= extra;
  sfx('chip');
  tableUpdateHandSpot(seat, hi);
  updateTableUI();
  tableStatus((seat.isYou ? 'You double' : seat.name + ' doubles') + ' — one card, ' + money(h.wager) + ' on the hand.');
  if (!(await tDelay(Math.round(pace().hit * 0.7), tok))) return false;
  tableDrawCardToHand(seat, hi, (seat.short || seat.name) + ' dbl');
  h.done = true;
  const v = handValue(h.cards);
  if (v.total > 21) {
    h.bust = true;
    sfx('bust');
    tableStatus((seat.isYou ? 'You bust' : seat.name + ' busts') + ' with ' + v.total + ' on the double.');
  } else {
    tableStatus((seat.isYou ? 'You stand' : seat.name + ' stands') + ' on ' + v.total + '.');
  }
  tableUpdateTotal(seat.idx, hi);
  updateTableUI();
  if (!(await tDelay(Math.max(flightMs(), Math.round(pace().hit * 0.75)), tok))) return false;
  return true;
}

async function tableSplitHand(seat, hi, tok) {
  const h = seat.hands[hi];
  if (!tableCanSplit(seat, h)) return false;
  const isAces = h.cards[0].r === 'A';
  const moved = h.cards.pop();
  const wager = h.wager;
  if (seat.isYou) tbl.bankroll -= wager;
  h.fromSplit = true;
  h.fromSplitAce = isAces;
  const nh = tableNewHand(wager, true);
  nh.cards.push(moved);
  nh.fromSplitAce = isAces;
  if (isAces) { h.done = true; nh.done = true; }
  seat.hands.splice(hi + 1, 0, nh);
  sfx('chip');
  tableRenderHands(seat);
  tableMarkActiveHand(seat);
  tableStatus((seat.isYou ? 'You split' : seat.name + ' splits') +
    (isAces ? ' aces — one card to each hand.' : ' — ' + money(wager) + ' added, playing hand ' + (hi + 1) + ' first.'));
  updateTableUI();
  if (!(await tDelay(Math.round(pace().hit * 0.7), tok))) return false;
  tableDrawCardToHand(seat, hi, (seat.short || seat.name) + ' split');
  tableMarkActiveHand(seat);
  if (!(await tDelay(Math.max(flightMs(), Math.round(pace().hit * 0.75)), tok))) return false;
  tableDrawCardToHand(seat, hi + 1, (seat.short || seat.name) + ' split');
  tableMarkActiveHand(seat);
  for (const k of [hi, hi + 1]) {
    const hh = seat.hands[k];
    const v = handValue(hh.cards);
    if (v.total > 21) {
      hh.bust = true; hh.done = true;
      sfx('bust');
      tableStatus((seat.isYou ? 'You bust' : seat.name + ' busts') + ' with ' + v.total + '.');
    } else if (v.total === 21) {
      hh.done = true;
    }
    if (hh.fromSplitAce) hh.done = true;
    tableUpdateTotal(seat.idx, k);
  }
  if (isAces) tableStatus('Split aces — each hand gets one card and stands.');
  updateTableUI();
  if (!(await tDelay(Math.max(flightMs(), Math.round(pace().hit * 0.55)), tok))) return false;
  return true;
}

/* ---------------- your move: await a button / key ---------------- */
function tableCancelAction() {
  const r = tbl.actionResolve;
  tbl.actionResolve = null;
  tbl.awaiting = false;
  if (r) { try { r(null); } catch (e) {} }
}

function tableWaitYouAction(tok) {
  return new Promise((resolve) => {
    if (tok !== tbl.token) { resolve(null); return; }
    tbl.phase = 'action';
    tbl.awaiting = true;
    tbl.actionResolve = (act) => resolve(tok === tbl.token ? act : null);
    const seat = tbl.seats[0];
    if (seat) {
      seat.isActive = true;
      tableMarkActiveHand(seat);
      const h = seat.hands[seat.active];
      if (h) {
        const v = handValue(h.cards);
        tableStatus('Your move — ' + v.total + (v.soft && v.total < 21 ? ' soft' : '') + '. Hit, stand' +
          (tableCanDouble(seat, h) ? ', double' : '') + (tableCanSplit(seat, h) ? ', split' : '') + '.');
      }
    }
    tableShowActions();
    updateTableUI();
  });
}

function tableYouAction(act) {
  if (!tbl.awaiting || tbl.phase !== 'action' || !tbl.actionResolve) return false;
  const legal = tableLegalActions();
  if (!legal || !legal[act]) { sfx('deny'); return false; }
  const r = tbl.actionResolve;
  tbl.actionResolve = null;
  tbl.awaiting = false;
  tbl.phase = 'playing';
  if (document.activeElement && document.activeElement.blur && $('#tableActions').contains(document.activeElement)) {
    document.activeElement.blur();
  }
  sfx('tick');
  tableHideActions();
  updateTableUI();
  r(act);
  return true;
}

async function tablePlayYouSeat(tok) {
  const seat = tbl.seats[0];
  seat.active = 0;
  seat.isActive = true;
  const abortSeat = () => { seat.isActive = false; tableMarkActiveHand(seat); return false; };
  while (seat.active < seat.hands.length) {
    const hi = seat.active;
    const h = seat.hands[hi];
    if (tok !== tbl.token) return abortSeat();
    if (h.done) { seat.active++; continue; }
    tableMarkActiveHand(seat);
    while (!h.done) {
      const act = await tableWaitYouAction(tok);
      if (act === null || tok !== tbl.token) return abortSeat();
      if (tbl.mode === 'book') tableRecordBookMove(seat, hi, act);
      tbl.phase = 'playing';
      if (act === 'hit') {
        tableHitHand(seat, hi);
        if (h.done) break;
        /* give the card time to land before the buttons come back */
        if (!(await tDelay(Math.round(pace().hit * 0.55), tok))) return abortSeat();
      } else if (act === 'stand') {
        h.done = true;
        tableStatus('You stand on ' + handValue(h.cards).total + '.');
        if (!(await tDelay(Math.round(pace().hit * 0.45), tok))) return abortSeat();
        break;
      } else if (act === 'double') {
        if (!tableCanDouble(seat, h)) continue;
        if (!(await tableDoubleHand(seat, hi, tok))) return abortSeat();
        break;
      } else if (act === 'split') {
        if (!tableCanSplit(seat, h)) continue;
        if (!(await tableSplitHand(seat, hi, tok))) return abortSeat();
        if (h.done) break;
      }
    }
    seat.active++;
    tableMarkActiveHand(seat);
    if (seat.active < seat.hands.length && !(await tDelay(Math.round(pace().hit * 0.4), tok))) return abortSeat();
  }
  seat.isActive = false;
  tableMarkActiveHand(seat);
  return true;
}

/* ---------------- bots + Auto mode: basic strategy, with human pacing ---------------- */
async function tablePlayAutoSeat(seat, tok) {
  const abortSeat = () => { tableShowBubble(seat, '', 0); seat.isActive = false; tableMarkActiveHand(seat); return false; };
  seat.isActive = true;
  seat.active = 0;
  const who = seat.isYou ? 'You' : seat.name;
  /* a beat while they size up the table before acting */
  if (!(await tDelay(Math.round(thinkTime() * 0.55), tok))) return abortSeat();
  while (seat.active < seat.hands.length) {
    if (tok !== tbl.token) return abortSeat();
    const hi = seat.active;
    const h = seat.hands[hi];
    if (!h || h.done || handValue(h.cards).total >= 21) { if (h) h.done = true; seat.active++; continue; }
    tableMarkActiveHand(seat);
    const v = handValue(h.cards);
    if (tableShouldDouble(h.cards, v, tbl.upCard) && tableCanDouble(seat, h)) {
      const ms = Math.max(120, Math.round(thinkTime() * 0.75));
      tableShowBubble(seat, 'Double!', ms + 480);
      tableStatus(who + ' doubles…');
      if (!(await tDelay(ms, tok))) return abortSeat();
      if (!(await tableDoubleHand(seat, hi, tok))) return abortSeat();
      seat.active++;
      tableMarkActiveHand(seat);
      if (seat.active < seat.hands.length && !(await tDelay(Math.round(pace().hit * 0.35), tok))) return abortSeat();
      continue;
    }
    let firstDecision = true;
    while (!h.done) {
      const vv = handValue(h.cards);
      if (vv.total >= 21) { h.done = true; break; }
      if (tableShouldStand(vv, tbl.upCard)) {
        const ms = firstDecision ? Math.max(130, Math.round(thinkTime() * 0.8)) : 220;
        tableShowBubble(seat, 'Stand', ms + 380);
        tableStatus(who + ' stands on ' + vv.total + '.');
        if (!(await tDelay(ms, tok))) return abortSeat();
        break;
      }
      const ms = firstDecision ? Math.max(130, Math.round(thinkTime() * 0.8)) : Math.max(110, Math.round(pace().hit * 0.8));
      tableShowBubble(seat, 'Hit', ms + 480);
      tableStatus(who + ' hits…');
      if (!(await tDelay(ms, tok))) return abortSeat();
      firstDecision = false;
      tableHitHand(seat, hi);
      if (tok !== tbl.token) return abortSeat();
      if (h.done) break;
      if (!(await tDelay(Math.round(pace().hit * 0.5), tok))) return abortSeat();
    }
    seat.active++;
    tableMarkActiveHand(seat);
    if (seat.active < seat.hands.length && !(await tDelay(Math.round(pace().hit * 0.35), tok))) return abortSeat();
  }
  tableShowBubble(seat, '', 0);
  seat.isActive = false;
  tableMarkActiveHand(seat);
  return true;
}

/* ============================================================
   SETTLEMENT + SUSPICION
   ============================================================ */
function tableSettle() {
  const dv = handValue(tbl.dealer);
  const dealerBJ = !!tbl.dealerBJ && tbl.dealer.length === 2;
  const dealerBust = dv.total > 21;
  let wagerSum = 0, payoutSum = 0, anyBJWin = false;

  tbl.seats.forEach((seat) => {
    seat.hands.forEach((h, hi) => {
      const pv = handValue(h.cards);
      let label, cls, payout;
      if (h.bj && dealerBJ) { label = 'PUSH'; cls = 'push'; payout = h.wager; }
      else if (h.bj) { label = 'BLACKJACK 3:2'; cls = 'bj'; payout = h.wager * 2.5; }
      else if (h.bust || pv.total > 21) { label = 'BUST'; cls = 'lose'; payout = 0; }
      else if (dealerBJ) { label = 'LOSE'; cls = 'lose'; payout = 0; }
      else if (dealerBust || pv.total > dv.total) { label = 'WIN'; cls = 'win'; payout = h.wager * 2; }
      else if (pv.total < dv.total) { label = 'LOSE'; cls = 'lose'; payout = 0; }
      else { label = 'PUSH'; cls = 'push'; payout = h.wager; }
      h.result = label;
      h.cls = cls;
      h.payout = payout;
      if (seat.isYou) {
        wagerSum += h.wager;
        payoutSum += payout;
        if (cls === 'bj' && payout > h.wager + 1e-9) anyBJWin = true;
      }
      tableUpdateHandResult(seat, hi);
      tableUpdateHandSpot(seat, hi);
    });
    tableMarkActiveHand(seat);
  });

  tbl.heatBet = wagerSum;
  tbl.bankroll += payoutSum;
  const net = payoutSum - wagerSum;
  tbl.lastNet = net;
  tbl.sessionNet = (tbl.sessionNet || 0) + net;
  if (!window.mpActive && typeof Casino !== 'undefined' && typeof Casino.recordBlackjack === 'function') {
    try { Casino.recordBlackjack(wagerSum, net, tbl.betTC, { skipVault: true }); } catch (e) {}
  }

  const netEl = $('#tbNet');
  if (netEl) {
    netEl.textContent = signedMoney(net);
    netEl.className = 'you-net' + (net > 1e-9 ? ' pos' : net < -1e-9 ? ' neg' : '');
  }
  tableFloatNet(net);
  sfx(anyBJWin ? 'bj' : net > 1e-9 ? 'win' : net < -1e-9 ? 'lose' : 'push');

  const liveLeft = [];
  tbl.seats.forEach((seat) => seat.hands.forEach((h) => { if (!h.bust && !h.bj && handValue(h.cards).total <= 21) liveLeft.push(h); }));
  const dealerHadToDraw = liveLeft.length > 0;
  const countTail = ' \u2014 count the cards';
  tableStatus(dealerBJ ? 'Dealer blackjack' + countTail
    : !dealerHadToDraw ? 'All hands settled \u2014 dealer doesn\u2019t draw.' + countTail
    : dealerBust ? 'Dealer busts with ' + dv.total + countTail
    : 'Dealer stands on ' + dv.total + countTail);
}

/*
  Suspicion model — how a real pit reads your action each round:
  - $10–$20 total action: ordinary. Never adds heat; a $10 bet cools you down.
  - $30–$40 total action: only a tiny glance (+1.5) when the count is high (TC 2+),
    and it cools at low counts. Playing basic strategy with small spreads never trips the pit.
  - $50+ total action: real heat. Base heat grows with the number of units, plus a big
    ramp bonus when it tracks a high count (TC 2+) and a classic counter-tell bonus at TC 3+.
    A big bet at a low count looks like a clueless progression (small heat).
*/
function tableApplyHeat() {
  const bet = Math.max(MIN_BET, tbl.heatBet || tbl.baseBet || MIN_BET);
  const tc = tbl.betTC;
  const units = Math.max(1, Math.round(bet / UNIT));
  let delta, why;

  if (units <= 2) {
    delta = tc < 1 ? -5 : -2;
    why = tc < 1
      ? 'minimum action at a low count — you look like a tourist'
      : 'small bet at a high count — leaving money on the table, but it keeps you cool';
  } else if (units <= 4) {
    if (tc >= 2) {
      delta = 1.5;
      why = 'above-minimum bet at a high count — the floor glances over';
    } else if (tc < 1) {
      delta = -3;
      why = 'small spread at a low count — nothing to see here';
    } else {
      delta = 0;
      why = 'modest bet with no big edge — the floor ignores it';
    }
  } else {
    /* $50+ total action: real heat */
    delta = Math.min(8, units - 3);
    if (tc >= 2) {
      delta += Math.round((tc - 1) * 2.5 * 10) / 10;
      if (tc >= 3) {
        delta += 4;
        why = 'big bet at a very high count — classic counter tell';
      } else {
        why = 'big bet at a high count — the pit notices';
      }
    } else if (tc < 1) {
      delta += 1;
      why = 'big bet at a low count — looks like a clueless progression';
    } else {
      why = 'big bet without much edge — floor is watching';
    }
    delta = Math.min(35, Math.round(delta * 10) / 10);
  }

  const before = tbl.heat;
  tbl.heat = Math.max(0, Math.min(100, Math.round((tbl.heat + delta) * 10) / 10));
  if (tbl.heat > tbl.maxHeat) tbl.maxHeat = tbl.heat;
  tbl.lastHeatDelta = Math.round((tbl.heat - before) * 10) / 10;
  tbl.lastHeatWhy = why;

  /* floor / pit transitions */
  const beforeZone = before >= 70 ? 2 : before >= 40 ? 1 : 0;
  const afterZone = tbl.heat >= 70 ? 2 : tbl.heat >= 40 ? 1 : 0;
  if (afterZone > beforeZone) {
    if (afterZone === 2 && tbl.heat < 100 && beforeZone < 2) tableNotifyPit();
    else if (afterZone === 1) sfx('tick');
  }
}

function tableNotifyPit() {
  if (tbl.pitNotified) return;
  tbl.pitNotified = true;
  tbl.callingPit = true;
  const hold = Math.max(900, Math.round(pace().settle * 1.7));
  clearTimeout(callTimer); clearTimeout(replyTimer);
  sfx('call');
  replyTimer = setTimeout(() => { if (tbl.callingPit && !tbl.backedOff) sfx('reply'); }, Math.min(1300, Math.round(hold * 0.42)));
  callTimer = setTimeout(() => {
    tbl.callingPit = false;
    if (tbl.phase !== 'over') updateTableUI();
  }, hold);
  updateTableUI();
}

/* ============================================================
   DEALER SWEEP — cards + chips lift off the felt and fly away
   ============================================================ */
function tableBuildSweepPlan() {
  const felt = tableFeltEl(), layer = $('#sweepLayer'), live = $('#tableLive');
  if (!felt || !layer || !live || live.hidden) return null;
  const fr = layer.getBoundingClientRect();
  if (!fr.width || !fr.height) return null;
  const center = (r) => ({ x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 });
  const cardBox = document.querySelector('#tbDiscard .discard-box');
  const chipBox = document.querySelector('.chip-tray');
  const cardTo = cardBox ? center(cardBox.getBoundingClientRect()) : { x: fr.left + fr.width * 0.09, y: fr.top + fr.height * 0.53 };
  const chipTo = chipBox ? center(chipBox.getBoundingClientRect()) : { x: fr.left + fr.width * 0.5, y: fr.top + fr.height * 0.39 };
  const plan = [];

  live.querySelectorAll('.hand .card').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const g = el.cloneNode(true);
    g.classList.remove('flip', 'is-flying', 'flip-reveal');
    g.classList.add('ghost');
    g.style.cssText = 'position:absolute;left:' + (r.left - fr.left) + 'px;top:' + (r.top - fr.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;margin:0;z-index:2;';
    layer.appendChild(g);
    plan.push({ el: g, kind: 'card', dx: cardTo.x - (r.left + r.width / 2), dy: cardTo.y - (r.top + r.height / 2), frH: fr.height });
  });
  live.querySelectorAll('.bet-stack .fchip').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const g = el.cloneNode(true);
    g.classList.add('ghost');
    g.style.cssText = 'position:absolute;left:' + (r.left - fr.left) + 'px;top:' + (r.top - fr.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;margin:0;bottom:auto;z-index:3;';
    layer.appendChild(g);
    plan.push({ el: g, kind: 'chip', dx: chipTo.x - (r.left + r.width / 2), dy: chipTo.y - (r.top + r.height / 2), frH: fr.height });
  });
  return plan;
}

function tableRunSweep(plan, done) {
  const felt = tableFeltEl();
  const dur = Math.max(160, Math.round(pace().sweep * 0.9));
  if (felt) felt.style.setProperty('--sweep-cycle', Math.round(dur / 2) + 'ms');
  let maxEnd = dur;
  plan.forEach((item, i) => {
    const delay = Math.min(240, Math.round(i * dur * 0.045));
    const midX = item.dx * 0.4;
    const midY = item.dy * 0.4 - item.frH * 0.13;
    const endRot = item.kind === 'card' ? (item.dx < 0 ? -170 : 170) : (item.dx < 0 ? -110 : 110);
    maxEnd = Math.max(maxEnd, dur + delay);
    const finish = () => { try { item.el.remove(); } catch (e) {} };
    let animated = false;
    if (item.el.animate) {
      try {
        const anim = item.el.animate([
          { transform: 'translate(0px,0px) rotate(0deg) scale(1)', opacity: 1, offset: 0 },
          { transform: 'translate(' + midX + 'px,' + midY + 'px) rotate(' + (endRot * 0.35) + 'deg) scale(.92)', opacity: 1, offset: 0.5 },
          { transform: 'translate(' + item.dx + 'px,' + item.dy + 'px) rotate(' + endRot + 'deg) scale(.52)', opacity: 0.12, offset: 1 }
        ], { duration: dur, delay: delay, easing: 'cubic-bezier(.35,.05,.3,1)', fill: 'both' });
        anim.onfinish = finish;
        anim.oncancel = finish;
        animated = true;
      } catch (e) { animated = false; }
    }
    if (!animated) setTimeout(finish, dur + delay);
  });
  tableSetClass('sweeping', true);
  sfx('sweep');
  clearTimeout(sweepTimer);
  sweepTimer = setTimeout(() => {
    tableSetClass('sweeping', false);
    const layer = $('#sweepLayer');
    if (layer) layer.innerHTML = '';
    done();
  }, Math.max(150, maxEnd + 70));
}

/* ============================================================
   BASIC STRATEGY — house rules (6 decks, S17, DAS, no surrender)
   ============================================================ */
function basicActionLabel(act) {
  return act === 'hit' ? 'Hit' : act === 'stand' ? 'Stand' : act === 'double' ? 'Double' : act === 'split' ? 'Split' : String(act || '');
}
function basicTotalAdvice(cards, up, canDouble) {
  const v = handValue(cards);
  const u = upValue(up);
  if (v.soft) {
    if (v.total >= 19) return { action: 'stand', why: 'soft ' + v.total + ' — stand' };
    if (v.total === 18) {
      if (canDouble && u >= 3 && u <= 6) return { action: 'double', why: 'soft 18 vs ' + up.r + ' — double' };
      if (u >= 2 && u <= 8) return { action: 'stand', why: 'soft 18 vs ' + up.r + ' — stand' };
      return { action: 'hit', why: 'soft 18 vs ' + up.r + ' — hit' };
    }
    const dbl = (v.total === 17 && u >= 3 && u <= 6) ||
                ((v.total === 16 || v.total === 15) && u >= 4 && u <= 6) ||
                ((v.total === 14 || v.total === 13) && u >= 5 && u <= 6);
    if (canDouble && dbl) return { action: 'double', why: 'soft ' + v.total + ' vs ' + up.r + ' — double' };
    return { action: 'hit', why: 'soft ' + v.total + ' vs ' + up.r + ' — hit' };
  }
  const t = v.total;
  if (t >= 17) return { action: 'stand', why: 'hard ' + t + ' — stand' };
  if (t >= 13) {
    return u <= 6
      ? { action: 'stand', why: 'hard ' + t + ' vs ' + up.r + ' — stand' }
      : { action: 'hit', why: 'hard ' + t + ' vs ' + up.r + ' — hit' };
  }
  if (t === 12) {
    return (u >= 4 && u <= 6)
      ? { action: 'stand', why: 'hard 12 vs ' + up.r + ' — stand' }
      : { action: 'hit', why: 'hard 12 vs ' + up.r + ' — hit' };
  }
  if (t === 11) {
    return (canDouble && u <= 10)
      ? { action: 'double', why: 'hard 11 vs ' + up.r + ' — double' }
      : { action: 'hit', why: 'hard 11 vs ' + up.r + ' — hit' };
  }
  if (t === 10) {
    return (canDouble && u <= 9)
      ? { action: 'double', why: 'hard 10 vs ' + up.r + ' — double' }
      : { action: 'hit', why: 'hard 10 vs ' + up.r + ' — hit' };
  }
  if (t === 9) {
    return (canDouble && u >= 3 && u <= 6)
      ? { action: 'double', why: 'hard 9 vs ' + up.r + ' — double' }
      : { action: 'hit', why: 'hard 9 vs ' + up.r + ' — hit' };
  }
  return { action: 'hit', why: 'hard ' + t + ' — hit' };
}
function basicAdvice(seat, h, up) {
  if (!h || !up || !h.cards.length) return { action: 'hit', why: '' };
  const cards = h.cards;
  const upv = upValue(up);
  const canDouble = tableCanDouble(seat, h);
  const canSplit = tableCanSplit(seat, h);
  if (canSplit && cards.length === 2) {
    const r1 = cards[0].r, r2 = cards[1].r;
    const pv = upValue(cards[0]);
    const isAces = r1 === 'A' && r2 === 'A';
    const isTens = isTenCard(r1) && isTenCard(r2);
    if (isAces) return { action: 'split', why: 'pair of aces — always split' };
    if (!isTens) {
      let split = false;
      if (pv === 9) split = upv !== 7 && upv !== 10 && upv !== 11;
      else if (pv === 8) split = true;
      else if (pv === 7) split = upv <= 7;
      else if (pv === 6) split = upv <= 6;
      else if (pv === 4) split = upv === 5 || upv === 6;
      else if (pv === 3 || pv === 2) split = upv <= 7;
      if (split) return { action: 'split', why: 'pair of ' + r1 + 's vs ' + up.r + ' — split' };
    }
  }
  return basicTotalAdvice(cards, up, canDouble);
}
function tableRecordBookMove(seat, hi, chosen) {
  if (tbl.mode !== 'book') return;
  const h = seat.hands[hi];
  if (!h || !tbl.upCard) return;
  const advice = basicAdvice(seat, h, tbl.upCard);
  const v = handValue(h.cards);
  const best = advice.action;
  const ok = chosen === best;
  tbl.bookRoundMoves.push({
    cards: h.cards.map((c) => ({ r: c.r, s: c.s, red: !!c.red })),
    total: v.total, soft: v.soft, up: tbl.upCard.r,
    chosen, best, correct: ok, why: advice.why
  });
  stats.bookMoves = (stats.bookMoves || 0) + 1;
  if (ok) { stats.bookMovesCorrect = (stats.bookMovesCorrect || 0) + 1; tbl.bookStreak = (tbl.bookStreak || 0) + 1; }
  else tbl.bookStreak = 0;
  const chip = $('#bookChip');
  if (chip) {
    chip.textContent = ok
      ? 'Book: ' + basicActionLabel(best) + ' ✓'
      : 'Off the book — book says ' + basicActionLabel(best);
    chip.classList.toggle('ok', ok);
    chip.classList.toggle('bad', !ok);
  }
  save();
}
/* HTML block appended to the round feedback in Basic Strategy mode */
function tableBookSummaryHTML() {
  stats.bookHands = (stats.bookHands || 0) + 1;
  const moves = tbl.bookRoundMoves || [];
  const good = moves.filter((m) => m.correct).length;
  const bad = moves.length - good;
  const net = tbl.lastNet || 0;
  const headCls = moves.length === 0 ? 'neutral' : bad === 0 ? 'ok' : 'bad';
  const icon = moves.length === 0 ? '•' : bad === 0 ? '✓' : '✗';
  const headTitle = moves.length === 0 ? 'Hand complete' : bad === 0 ? 'Perfect — every decision by the book!' : 'Review your book plays';
  const headSub = moves.length === 0
    ? 'No decisions to grade this hand' + (tbl.youMode === 'auto' ? ' (Auto played it).' : '.') + ' Net: <b>' + signedMoney(net) + '</b>.'
    : good + ' of ' + moves.length + ' decision' + (moves.length === 1 ? '' : 's') + ' matched basic strategy. Net: <b>' + signedMoney(net) + '</b>.';
  let rows = '';
  moves.forEach((m) => {
    const mini = m.cards.map((c) => '<span class="mini' + (c.red ? ' red' : '') + '"><b>' + c.r + '</b><i>' + c.s + '</i></span>').join('');
    rows += '<div class="book-row ' + (m.correct ? 'ok' : 'bad') + '">' +
      '<div class="book-cards">' + mini + '</div>' +
      '<span class="book-meta">' + (m.soft ? 'soft ' : 'hard ') + m.total + ' vs dealer ' + m.up + '</span>' +
      '<span class="book-verdict">' + (m.correct
        ? '✓ ' + basicActionLabel(m.chosen)
        : '✗ You: ' + basicActionLabel(m.chosen) + ' · Book: ' + basicActionLabel(m.best)) + '</span>' +
      '</div>';
  });
  return '<div class="book-head fb-head ' + headCls + '">' +
      '<span class="fb-icon">' + icon + '</span>' +
      '<div><b>' + headTitle + '</b><span>' + headSub + '</span></div>' +
    '</div>' +
    (rows ? '<div class="book-review">' + rows + '</div>' : '') +
    '<div class="book-summary">' +
      '<div class="stat"><span>Book accuracy</span><b>' + (stats.bookMoves ? pct(stats.bookMovesCorrect || 0, stats.bookMoves) : '—') + '</b></div>' +
      '<div class="stat"><span>Book streak</span><b>' + (tbl.bookStreak || 0) + '</b></div>' +
      '<div class="stat"><span>Hands played</span><b>' + (stats.bookHands || 0) + '</b></div>' +
    '</div>';
}

/* Basic Strategy round end: immediate book review (no count/tray checkpoint).
   Suspicion is still applied before this runs and the heat note is shown below the review. */
async function tableBookReview(tok) {
  if (!(await tDelay(pace().settle, tok))) return;
  if (tok !== tbl.token) return;
  tbl.busy = false;
  tbl.phase = 'feedback';
  tbl.awaiting = false;
  const html = tableBookSummaryHTML();
  const dh = tbl.lastHeatDelta;
  const dhStr = (dh > 0 ? '+' : dh < 0 ? '−' : '') + (Math.round(Math.abs(dh) * 10) / 10);
  const dhCls = dh > 0 ? 'up' : dh < 0 ? 'down' : '';
  const arrow = dh > 0 ? '▲ ' : dh < 0 ? '▼ ' : '';
  const dhTxt = Math.abs(dh) < 1e-9 ? 'no change' : arrow + dhStr;
  const heatPct = Math.round(tbl.heat);
  const heatHtml = tbl.lastHeatWhy
    ? '<div class="heat-note">' +
        '<span>Suspicion <b>' + heatPct + '%</b> · ' + heatLabel(heatPct) + '</span>' +
        '<span>·</span>' +
        '<span class="' + dhCls + '">' + dhTxt + '</span>' +
        '<span>· ' + tbl.lastHeatWhy + '</span>' +
      '</div>'
    : '';
  const fb = $('#tableFeedback');
  fb.innerHTML = html + heatHtml +
    '<div class="fb-actions"><button class="btn primary" id="tableNext" type="button">Next hand <kbd>Enter</kbd></button></div>';
  $('#tableCheckpoint').hidden = true;
  tableHideHint();
  $('#tableFeedback').hidden = false;
  $('#tableNext').addEventListener('click', tablePrepareBet);
  updateTableUI();
  save();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const mcard = $('#roundModalCard'); if (mcard) mcard.scrollTop = 0;
}

/* ============================================================
   ROUND FLOW
   ============================================================ */
async function tableEndRound(tok) {
  /* the round's cards join the discard tray so the player can read it */
  tbl.tray = Math.max(0, Math.min(tbl.decks * 52, tbl.decks * 52 - tbl.shoe.length));
  updateTableUI();
  if (!(await tDelay(pace().settle, tok))) return;
  tbl.busy = false;
  tbl.phase = 'checkpoint';
  tableHideHint();
  const inp = $('#tableInput');
  inp.value = '';
  inp.classList.remove('bad');
  inp.placeholder = 'e.g. -3';
  tableSyncEstimateUI();
  $('#tableCheckpoint').hidden = false;
  $('#tableFeedback').hidden = true;
  /* keep the card-by-card breakdown hidden until the count is submitted — its summary
     shows the round's final count and would spoil the answer */
  const rl = $('#tableRoundLog');
  if (rl) { rl.hidden = true; rl.innerHTML = ''; }
  updateTableUI();
  const mcard = $('#roundModalCard');
  if (mcard) mcard.scrollTop = 0;
  setTimeout(() => {
    if (tbl.phase !== 'checkpoint' || tok !== tbl.token) return;
    inp.focus({ preventScroll: true });
  }, 30);
}

async function tableBackedOff(tok) {
  if (!(await tDelay(Math.round(pace().settle * 0.6), tok))) return;
  tbl.callingPit = false;
  clearTimeout(callTimer); clearTimeout(replyTimer);
  tbl.backedOff = true;
  tbl.pitNotified = true;
  tbl.phase = 'over';
  tbl.busy = false;
  const walkMs = Math.max(380, Math.min(1700, Math.round(pace().settle * 0.95)));
  const felt = tableFeltEl();
  if (felt) felt.style.setProperty('--walk', walkMs + 'ms');
  sfx('alarm');
  $('#tableCheckpoint').hidden = true;
  tableHideHint();
  const rl = $('#tableRoundLog');
  if (rl) rl.hidden = true;
  tableStatus('The pit boss is walking over…');
  updateTableUI();
  if (!(await tDelay(walkMs + 180, tok))) return;
  tbl.pitArrived = true;
  tableStatus('Backed off — the shoe is closed for you.');
  updateTableUI();
  const acc = tbl.sRounds ? pct(tbl.sCorrect, tbl.sRounds) : '—';
  const estAcc = stats.tableEstRounds ? pct(stats.tableEstGood, stats.tableEstRounds) : '—';
  const bookAcc = stats.bookMoves ? pct(stats.bookMovesCorrect || 0, stats.bookMoves) : '—';
  const net = tbl.sessionNet || 0;
  const backTail = tbl.mode === 'book'
    ? 'Book decisions matched: <b>' + (stats.bookMoves ? (stats.bookMovesCorrect || 0) + ' of ' + stats.bookMoves : '—') + '</b> (' + bookAcc + ').'
    : 'Tray reads within half a deck: <b>' + (stats.tableEstRounds ? stats.tableEstGood + ' of ' + stats.tableEstRounds : '—') + '</b> (' + estAcc + ').';
  const finalCell = tbl.mode === 'book'
    ? '<div class="stat"><span>Book accuracy</span><b>' + bookAcc + (stats.bookMoves ? ' (' + (stats.bookMovesCorrect || 0) + '/' + stats.bookMoves + ')' : '') + '</b></div>'
    : '<div class="stat"><span>Count accuracy</span><b>' + acc + (tbl.sRounds ? ' (' + tbl.sCorrect + '/' + tbl.sRounds + ')' : '') + '</b></div>';
  const fb = $('#tableFeedback');
  fb.innerHTML =
    '<div class="fb-head bad">' +
      '<span class="fb-icon">!</span>' +
      '<div><b>The pit boss came over — you\'ve been backed off.</b>' +
      '<span>Suspicion hit 100%. In a real casino you\'d be shown the door. Keep your bets flat at low counts and ramp only when the shoe gets rich. ' + backTail + '</span></div>' +
    '</div>' +
    '<div class="minigrid four">' +
      '<div class="stat"><span>Final bankroll</span><b>' + money(tbl.bankroll) + '</b></div>' +
      '<div class="stat"><span>Session net</span><b>' + signedMoney(net) + '</b></div>' +
      '<div class="stat"><span>Peak suspicion</span><b>' + Math.round(tbl.maxHeat) + '%</b></div>' +
      finalCell +
    '</div>' +
    '<div class="fb-actions"><button class="btn primary" id="tableRestart" type="button">Start a new session</button></div>';
  fb.hidden = false;
  $('#tableRestart').addEventListener('click', tableStart);
  tableSyncRoundModal();
  const mcard = $('#roundModalCard'); if (mcard) mcard.scrollTop = 0;
  save();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

async function tableNextRound() {
  if (tbl.busy || tbl.phase !== 'betting' || tbl.bet < MIN_BET - 1e-9) return;
  tableSetSetupOpen(false);
  tbl.busy = true;
  tbl.phase = 'dealing';
  const tok = ++tbl.token;

  const firstBet = tbl.bet;
  tbl.baseBet = firstBet;
  tbl.lastBet = firstBet;
  tbl.bet = 0;
  tbl.heatBet = 0;
  tbl.lastHeatDelta = 0;
  tbl.lastHeatWhy = '';
  tbl.dealerBJ = false;
  tbl.roundLog = [];
  tbl.bookRoundMoves = [];
  const bc = $('#bookChip');
  if (bc) { bc.textContent = 'Book: play by the chart'; bc.classList.remove('ok', 'bad'); }

  $('#tableCheckpoint').hidden = true;
  tableHideHint();
  $('#tableFeedback').hidden = true;
  $('#tableEmpty').hidden = true;
  $('#tableLive').hidden = false;
  $('#tableLive').classList.remove('is-betting');
  const rl = $('#tableRoundLog');
  if (rl) { rl.hidden = true; rl.innerHTML = ''; }

  if (tbl.shoe.length <= tbl.cut) {
    tableClearFelt();
    $('#tableLive').hidden = false;
    $('#tableLive').classList.remove('is-betting');
    makeShoe();
    tableBuildTrayGuide();
    if (tbl.seatMode === 'random') tbl.seatPos = null;
    sfx('shuffle');
  }
  /* a reset clicked at the checkpoint / feedback applies starting with this round's first card */
  if (tbl.resetFromNextCard) {
    tbl.resetFromNextCard = false;
    if (tbl.resetActive) {
      tbl.rcReset = 0;
      tbl.resetShoeIdx = Math.max(0, tbl.decks * 52 - tbl.shoe.length);
    }
  }
  tbl.rcStart = tbl.rc;
  /* true count as seen when the bet went down */
  const decksAtBet = Math.max(0.5, tbl.shoe.length / 52);
  tbl.betTC = tbl.midJoin ? 0 : tcWhole(tbl.rc, decksAtBet);

  /* seats were set up during betting; fall back to a fresh build if needed */
  let n = tbl.seats.length;
  if (!n || n !== tbl.pendingPlayers) {
    n = tbl.pendingPlayers || (tbl.players === 'random' ? pickPlayers() : tbl.players);
    tableBuildSeats(n);
    tableSeedBettingHands();
  }
  const botWagers = tbl.seats.map((s, i) => i === 0 ? firstBet : ((s.hands[0] && s.hands[0].wager) || BOT_BETS[randInt(BOT_BETS.length)]));

  tbl.round++;
  tableClearBubbles();
  tbl.seats.forEach((seat, i) => {
    seat.active = 0;
    seat.isActive = false;
    seat.hands = [tableNewHand(i === 0 ? firstBet : botWagers[i], false)];
    seat.pendingWager = seat.hands[0].wager;
  });
  tbl.hands = tbl.seats[0].hands;
  const you = tbl.seats[0];
  tbl.seats.forEach((seat) => tableRenderHands(seat));
  const net = $('#tbNet'); if (net) { net.textContent = ''; net.className = 'you-net'; }
  const fl = $('#tbFloat'); if (fl) { fl.textContent = ''; fl.className = 'floatnet'; }

  $('#tbDealerHand').innerHTML = '';
  $('#tbDealerTotal').textContent = '—';
  $('#tbDealerTotal').className = 'seat-total';
  tbl.dealer = [];
  tbl.hole = null;
  tbl.upCard = null;
  updateTableUI();
  tableStatus('Dealer slides the cards out of the shoe…');

  /* real deal order: one card to each seat, dealer up card, second round to each seat, dealer hole card */
  tableSetDealing(true);
  const order = tableSeatOrder();
  for (const seat of order) { if (!(await tableDealToPlayer(seat, 0, tok))) return; }
  if (!(await tableDealToDealer(false, tok))) return;
  for (const seat of order) { if (!(await tableDealToPlayer(seat, 0, tok))) return; }
  if (!(await tableDealToDealer(true, tok))) return;
  tableSetDealing(false);

  tbl.seats.forEach((seat) => {
    seat.hands.forEach((h, hi) => {
      h.bj = !h.fromSplit && h.cards.length === 2 && handValue(h.cards).total === 21;
      if (h.bj) h.done = true;
      tableUpdateTotal(seat.idx, hi);
    });
  });
  if (you.hands[0] && you.hands[0].bj) tableStatus('Blackjack! You have 21 on two cards.');

  /* dealer checks the hole card with an Ace or ten showing */
  if (tbl.upCard && tbl.dealer[1] && tableDealerPeek(tbl.upCard, tbl.dealer[1])) {
    tableStatus('Dealer checks the hole card…');
    if (!(await tDelay(Math.round(pace().think * 0.7), tok))) return;
    if (!(await tableRevealHole(tok))) return;
    tbl.phase = 'dealer';
    tableSettle();
    tableApplyHeat();
    updateTableUI();
    if (Math.round(tbl.heat) >= 100) await tableBackedOff(tok);
    else if (tbl.mode === 'book') await tableBookReview(tok);
    else await tableEndRound(tok);
    return;
  }
  if (tbl.upCard && (tbl.upCard.r === 'A' || isTenCard(tbl.upCard.r))) {
    tableStatus('Dealer checks the hole card… no blackjack.');
    if (!(await tDelay(Math.round(pace().think * 0.45), tok))) return;
  }

  /* players' turns — in real seat order from first base to third base */
  tbl.phase = 'playing';
  const autoYou = tbl.youMode === 'auto';
  for (const seat of order) {
    if (tok !== tbl.token) return;
    if (seat.isYou && !autoYou) {
      if (!(await tablePlayYouSeat(tok))) return;
    } else {
      if (!(await tablePlayAutoSeat(seat, tok))) return;
    }
  }

  /* dealer's turn */
  tbl.phase = 'dealer';
  tableClearBubbles();
  if (!(await tableRevealHole(tok))) return;
  /* the dealer must draw while ANY seat (you or another player) has a live hand */
  const liveHands = [];
  tbl.seats.forEach((seat) => seat.hands.forEach((h) => { if (!h.bust && !h.bj && handValue(h.cards).total <= 21) liveHands.push(h); }));
  const anyLive = liveHands.length > 0;
  if (anyLive) {
    while (handValue(tbl.dealer).total < 17) {
      tableStatus('Dealer hits…');
      if (!(await tDelay(pace().hit, tok))) return;
      tableDrawDealerCard();
      if (tok !== tbl.token) return;
    }
    /* let the last card land before showing results */
    if (!(await tDelay(Math.max(flightMs(), Math.round(pace().settle * 0.35)), tok))) return;
  }
  tableSettle();
  tableApplyHeat();
  updateTableUI();
  if (Math.round(tbl.heat) >= 100) await tableBackedOff(tok);
  else if (tbl.mode === 'book') await tableBookReview(tok);
  else await tableEndRound(tok);
}

/* ============================================================
   CHECKPOINT — running count + tray-read estimate
   ============================================================ */
function tableSubmit(skip) {
  if (tbl.phase !== 'checkpoint') return;
  const inp = $('#tableInput');
  if (inp.value.trim() === '') skip = true;
  let val = NaN;
  if (!skip) {
    val = parseIntLoose(inp.value);
    if (Number.isNaN(val)) {
      inp.classList.add('bad');
      inp.value = '';
      inp.placeholder = 'Whole number, e.g. -3';
      inp.focus();
      return;
    }
  }

  const est = Math.max(1, Math.min(tbl.decks, Math.round(tbl.est)));
  const actualLeft = tableActualDecksLeft();
  const actualTxt = actualLeft.toFixed(1);
  const trayTxt = (tbl.decks - actualLeft).toFixed(1);
  const estOff = Math.round((est - actualLeft) * 10) / 10;
  /* whole-deck reads are always within half a deck when you round to the nearest deck */
  const trayGood = Math.abs(est - actualLeft) <= 0.5 + 1e-9;

  tbl.phase = 'feedback';
  const resetOn = !!tbl.resetActive && !tbl.resetFromNextCard;
  const midJoin = !!tbl.midJoin && !resetOn;
  const targetRc = resetOn ? tbl.rcReset : tbl.rc;
  const countOk = !skip && val === targetRc;
  if (!skip) {
    stats.tableRounds++;
    tbl.sRounds++;
    if (countOk) { stats.tableCorrect++; tbl.sCorrect++; tbl.streak++; }
    else tbl.streak = 0;
    stats.tableEstRounds = (stats.tableEstRounds || 0) + 1;
    if (trayGood) stats.tableEstGood = (stats.tableEstGood || 0) + 1;
    tbl.lastEst = { est, actual: actualLeft, good: trayGood, diff: Math.abs(est - actualLeft) };
  } else {
    tbl.lastEst = null;
  }

  const sharpTc = tcWhole(tbl.rc, actualLeft);
  const myTc = skip ? null : tcWhole(val, est);
  const adv = betAdvice(sharpTc);
  const betTxt = adv.units === 4 ? '$40+ (4u)' : '$' + (adv.units * UNIT) + ' (' + adv.units + 'u)';
  const headCls = skip ? 'neutral' : countOk ? 'ok' : 'bad';
  const icon = skip ? '•' : countOk ? '✓' : '✗';
  const wholeTxt = Math.max(1, Math.min(tbl.decks, Math.round(actualLeft)));
  const title = skip ? 'Answer revealed' : countOk ? (resetOn ? 'Reset count correct!' : midJoin ? 'Arrival count correct!' : 'Count correct!') : 'Count off';
  const sub = skip
    ? (resetOn
      ? 'Full-shoe running count was <b>' + fmt(tbl.rc) + '</b>; since your reset it was <b>' + fmt(tbl.rcReset) + '</b>. The shoe has <b>' + actualTxt + '</b> decks left (nearest whole deck: <b>' + wholeTxt + '</b>).'
      : midJoin
        ? 'Count from arrival was <b>' + fmt(tbl.rc) + '</b>. You joined mid-shoe, so cards already in the tray are unknown — there is no full-shoe count. The shoe has <b>' + actualTxt + '</b> decks left (nearest whole deck: <b>' + wholeTxt + '</b>).'
        : 'The running count was <b>' + fmt(tbl.rc) + '</b>, and the shoe has <b>' + actualTxt + '</b> decks left (nearest whole deck: <b>' + wholeTxt + '</b>).')
    : countOk
      ? (resetOn
        ? 'Since your reset the running count was <b>' + fmt(tbl.rcReset) + '</b>. Full-shoe count (for reference): <b>' + fmt(tbl.rc) + '</b>.'
        : midJoin
          ? 'Count from arrival was <b>' + fmt(tbl.rc) + '</b>. You joined mid-shoe — this is only your count since sitting; there is no true full-shoe count until the next shuffle.'
          : 'Running count was <b>' + fmt(tbl.rc) + '</b>.')
      : (resetOn
        ? 'You said ' + fmt(val) + ' — since your reset the count was <b>' + fmt(tbl.rcReset) + '</b> (full-shoe count for reference: <b>' + fmt(tbl.rc) + '</b>).'
        : midJoin
          ? 'You said ' + fmt(val) + ' — your count from arrival was <b>' + fmt(tbl.rc) + '</b>. Joined mid-shoe: no full-shoe count until the next shuffle.'
          : 'You said ' + fmt(val) + ' — the running count was <b>' + fmt(tbl.rc) + '</b>.') +
        '<span class="fb-tip">Lost it mid-round? Reset to 0 on the next card' + (resetOn ? '.' : ' — the breakdown below shows where you drifted.') + '</span>';

  const estWord = ' deck' + (est === 1 ? '' : 's');
  let trayBanner;
  if (skip) {
    trayBanner = '<div class="tray-verdict"><span class="tv-mark">•</span><span>Tray read skipped — about <b>' +
      trayTxt + '</b> decks sit in the tray, so <b>' + actualTxt + '</b> decks are left (nearest whole deck: <b>' +
      Math.max(1, Math.min(tbl.decks, Math.round(actualLeft))) + '</b>).</span></div>';
  } else if (trayGood) {
    trayBanner = '<div class="tray-verdict good"><span class="tv-mark">✓</span><span><b>Tray read good.</b> ' +
      'You read <b>' + est + '</b>' + estWord + ' left; the tray says <b>' + actualTxt + '</b> ' +
      (estOff === 0 ? '(spot on)' : '(' + (estOff > 0 ? 'over by ' : 'under by ') + Math.abs(estOff).toFixed(1) + ', within half a deck)') +
      '.</span></div>';
  } else {
    trayBanner = '<div class="tray-verdict off"><span class="tv-mark">✗</span><span><b>Tray read off.</b> ' +
      'You read <b>' + est + '</b>' + estWord + ' left; the tray says <b>' + actualTxt + '</b> ' +
      '(' + (estOff > 0 ? 'over by ' : 'under by ') + Math.abs(estOff).toFixed(1) + ' — round to the nearest whole deck).</span></div>';
  }

  const dh = tbl.lastHeatDelta;
  const dhStr = (dh > 0 ? '+' : dh < 0 ? '−' : '') + (Math.round(Math.abs(dh) * 10) / 10);
  const dhCls = dh > 0 ? 'up' : dh < 0 ? 'down' : '';
  const arrow = dh > 0 ? '▲ ' : dh < 0 ? '▼ ' : '';
  const dhTxt = Math.abs(dh) < 1e-9 ? 'no change' : arrow + dhStr;
  const heatPct = Math.round(tbl.heat);

  $('#tableFeedback').innerHTML =
    '<div class="fb-head ' + headCls + '">' +
      '<span class="fb-icon">' + icon + '</span>' +
      '<div><b>' + title + '</b><span>' + sub + '</span></div>' +
    '</div>' +
    trayBanner +
    (midJoin ? '<div class="cp-reset fb-join"><b>Joined mid-shoe.</b> Cards already in the tray are unknown, so this is a partial count from arrival — there is no true full-shoe count until the next shuffle. Keep bets at the minimum until then.</div>' : '') +
    '<div class="tc-advice four">' +
      '<div><span>Decks remaining</span><b>' + actualTxt + '</b>' +
        (skip ? '' : '<span class="sub">Your read: ' + est + ' deck' + (est === 1 ? '' : 's') + '</span>') + '</div>' +
      '<div><span>' + (midJoin ? 'TC from arrival' : 'True count') + '</span><b>' + fmt(sharpTc) + '</b>' +
        (skip ? '' : (resetOn
          ? '<span class="sub">Since reset: ' + fmt(val) + ' \u200b· full-shoe TC uses full RC (' + fmt(tbl.rc) + ')</span>'
          : midJoin
            ? '<span class="sub">Partial shoe: ' + fmt(val) + ' ÷ ' + est + ' (not a full-shoe TC)</span>'
            : '<span class="sub">Your read: ' + fmt(myTc) + ' = ' + fmt(val) + ' ÷ ' + est +
              (tcRaw1(val, est) !== myTc ? ' (' + fmtDec(tcRaw1(val, est)) + ' → drop the fraction)' : '') + '</span>')) + '</div>' +
      (midJoin
        ? '<div><span>Next bet</span><b>Minimum ($10)</b><span class="sub">wait for the next shuffle</span></div>' +
          '<div><span>Insurance</span><b>Decline</b><span class="sub">no reliable true count</span></div>'
        : '<div><span>Next bet</span><b>' + betTxt + '</b><span class="sub">at TC ' + fmt(sharpTc) + '</span></div>' +
          '<div><span>Insurance</span><b>' + (adv.ins ? 'Take it' : 'Decline') + '</b><span class="sub">' + edgeTxt(sharpTc) + ' edge</span></div>') +
    '</div>' +
    (tbl.lastHeatWhy
      ? '<div class="heat-note">' +
          '<span>Suspicion <b>' + heatPct + '%</b> · ' + heatLabel(heatPct) + '</span>' +
          '<span>·</span>' +
          '<span class="' + dhCls + '">' + dhTxt + '</span>' +
          '<span>· ' + tbl.lastHeatWhy + '</span>' +
        '</div>'
      : '') +
    '<div class="fb-actions"><button class="btn primary" id="tableNext" type="button">Next round <kbd>Enter</kbd></button></div>';

  $('#tableCheckpoint').hidden = true;
  tableHideHint();
  $('#tableFeedback').hidden = false;
  tableShowLog(true);
  $('#tableNext').addEventListener('click', tablePrepareBet);
  updateTableUI();
  save();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const mcard = $('#roundModalCard'); if (mcard) mcard.scrollTop = 0;
}

/* ============================================================
   BETTING PHASE + SESSION CONTROL
   ============================================================ */
/* dealer shuffles fresh decks: riffles two packets, fans cards into a stack and loads the shoe */
function tableRunShuffleIntro(tok, done) {
  const felt = tableFeltEl();
  if (!felt) { done(); return; }
  const layer = $('#shuffleLayer');
  const dur = Math.max(360, Math.round(pace().shuffle * 0.95));
  tbl.phase = 'shuffling';
  tbl.busy = true;
  tbl.shoeAnimEmpty = true;
  tableClearFelt();
  const live = $('#tableLive');
  if (live) live.hidden = false;
  $('#tableCheckpoint').hidden = true;
  $('#tableFeedback').hidden = true;
  $('#tableEmpty').hidden = true;
  updateTableUI();
  tableStatus('Dealer is opening fresh decks and shuffling\u2026');
  tableSetClass('shuffling', true);
  felt.style.setProperty('--shuffle-cycle', Math.round(Math.max(90, dur * 0.2)) + 'ms');
  sfx('shuffle');
  setTimeout(() => { if (tok === tbl.token) sfx('shuffle'); }, Math.round(dur * 0.46));

  if (layer) {
    layer.innerHTML = '';
    const fr = layer.getBoundingClientRect();
    const shoeBox = document.querySelector('#tbShoe .shoe-box');
    const sr = shoeBox ? shoeBox.getBoundingClientRect() : null;
    const shoeX = sr && fr.width ? (sr.left + sr.width * 0.5 - fr.left) : fr.width * 0.73;
    const shoeY = sr && fr.width ? (sr.top + sr.height * 0.42 - fr.top) : fr.height * 0.42;
    const cx = fr.width * 0.5, cy = fr.height * 0.405;
    const ux = fr.width * 0.01, uy = fr.height * 0.01;
    const mkPack = () => {
      const p = document.createElement('div');
      p.className = 'shuf-pack';
      for (let i = 0; i < 5; i++) { const c = document.createElement('i'); c.className = 'shuf-card'; p.appendChild(c); }
      layer.appendChild(p);
      return p;
    };
    const packL = mkPack(), packR = mkPack();
    const riffle = (pack, dir) => {
      if (!pack.animate) return;
      try {
        pack.animate([
          { transform: 'translate(' + (-dir * 1.0 * ux) + 'px,' + (-0.5 * uy) + 'px) rotate(' + (-dir * 4) + 'deg) scale(.9)', opacity: 0, offset: 0 },
          { transform: 'translate(' + (-dir * 5.6 * ux) + 'px,' + (0.5 * uy) + 'px) rotate(' + (-dir * 11) + 'deg) scale(1)', opacity: 1, offset: 0.16 },
          { transform: 'translate(' + (-dir * 6.4 * ux) + 'px,' + (0.3 * uy) + 'px) rotate(' + (-dir * 13) + 'deg) scale(1)', opacity: 1, offset: 0.36 },
          { transform: 'translate(' + (-dir * 1.4 * ux) + 'px,' + (0.2 * uy) + 'px) rotate(' + (-dir * 2) + 'deg) scale(.97)', opacity: 1, offset: 0.56 },
          { transform: 'translate(' + (shoeX - cx) + 'px,' + (shoeY - cy) + 'px) rotate(' + (dir * 84) + 'deg) scale(.55)', opacity: 0, offset: 1 }
        ], { duration: dur, easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'both' });
      } catch (e) { /* animation unavailable */ }
    };
    riffle(packL, 1);
    riffle(packR, -1);
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const c = document.createElement('i');
      c.className = 'shuf-card shuf-fly';
      layer.appendChild(c);
      if (!c.animate) continue;
      const sx = cx + side * 5.8 * ux;
      const sy = cy + (0.2 + (i % 4) * 0.15) * uy;
      const stackY = cy - (i * 0.15 + 0.2) * uy;
      const delay = Math.round(dur * (0.22 + i * 0.03));
      const cardDur = Math.max(140, Math.round(dur * 0.68));
      try {
        c.animate([
          { transform: 'translate(' + (sx - cx) + 'px,' + (sy - cy) + 'px) rotate(' + (side * 12) + 'deg) scale(1)', opacity: 0, offset: 0 },
          { transform: 'translate(' + (sx - cx) * 0.96 + 'px,' + (sy - cy) + 'px) rotate(' + (side * 11) + 'deg) scale(1)', opacity: 1, offset: 0.08 },
          { transform: 'translate(' + (side * 0.5 * ux) + 'px,' + (stackY - cy) + 'px) rotate(' + (side * 2) + 'deg) scale(.97)', opacity: 1, offset: 0.44 },
          { transform: 'translate(' + (side * 0.25 * ux) + 'px,' + (stackY - cy) + 'px) rotate(0deg) scale(.97)', opacity: 1, offset: 0.6 },
          { transform: 'translate(' + (shoeX - cx) + 'px,' + (shoeY - cy) + 'px) rotate(' + (side * 78) + 'deg) scale(.5)', opacity: 0, offset: 1 }
        ], { duration: cardDur, delay: delay, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'both' });
      } catch (e) { /* ignore */ }
    }
  }

  clearTimeout(shuffleTimer);
  shuffleTimer = setTimeout(() => {
    if (tok !== tbl.token) return;
    tableSetClass('shuffling', false);
    if (layer) layer.innerHTML = '';
    felt.style.removeProperty('--shuffle-cycle');
    tbl.shoeAnimEmpty = false;
    tbl.busy = false;
    updateTableUI();
    done();
  }, dur + 90);
}

function tableEnterBetting(notes) {
  notes = notes || [];
  if (!tableUsesVault() && tbl.bankroll < MIN_BET - 1e-9) {
    tbl.bankroll += START_BANKROLL;
    notes.push('Bankroll topped up by ' + money(START_BANKROLL) + ' — keep practicing.');
  } else if (tableUsesVault() && tbl.bankroll < MIN_BET - 1e-9) {
    notes.push('Vault is below $10 — press Reload +$500 to keep playing.');
  }
  tbl.bet = 0;

  tbl.phase = 'betting';
  tbl.busy = false;
  tbl.awaiting = false;
  tbl.shoeAnimEmpty = false;
  $('#tableCheckpoint').hidden = true;
  tableHideHint();
  $('#tableFeedback').hidden = true;
  $('#tableEmpty').hidden = true;
  $('#tableLive').hidden = false;
  $('#tableLive').classList.remove('is-betting');
  tableClearBubbles();

  /* seat the table before the deal: you + the other players with chips out */
  tbl.pendingPlayers = tbl.players === 'random' ? pickPlayers() : tbl.players;
  tableBuildSeats(tbl.pendingPlayers);
  tableSeedBettingHands();
  const seatOrder = tableSeatOrder();
  const nSeats = tbl.seats.length || 1;
  const firstSeat = seatOrder[0];
  const seatNote = nSeats > 1
    ? ' Seat ' + (tbl.seatPos + 1) + ' of ' + nSeats + ' (' + tableSeatLabel(tbl.seatPos, nSeats) + ') — ' + (firstSeat && firstSeat.isYou ? 'you act first.' : (firstSeat ? firstSeat.name : 'another player') + ' acts first.')
    : '';
  tableStatus((notes && notes.length ? notes.join(' · ') + ' — place your bet, then press Deal.' : 'Place your chips, adjust your bet, then press Deal.') + seatNote);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  updateTableUI();
}

function tableBeginBetting() {
  /* chips left on the felt from a refresh come back to the bankroll */
  if (tbl.bet > 0) { tbl.bankroll += tbl.bet; tbl.bet = 0; }
  const notes = [];
  if (tbl.pendingBetNote) { notes.push(tbl.pendingBetNote); tbl.pendingBetNote = ''; }
  const needShuffle = !!tbl.pendingShuffle || !tbl.shoe.length || tbl.shoe.length <= tbl.cut;
  if (needShuffle) {
    tbl.pendingShuffle = false;
    const mid = !!tbl.pendingMidJoin;
    tbl.pendingMidJoin = false;
    makeShoe();
    tableBuildTrayGuide();
    if (tbl.seatMode === 'random') tbl.seatPos = null;
    if (mid) {
      tableApplyMidJoin();
      notes.push('Joined mid-shoe — the tray already has cards in it. Count starts at 0 from your arrival; no true count until the next shuffle.');
      tableEnterBetting(notes);
      return;
    }
    if (tbl.instantStart) {
      tbl.instantStart = false;
      makeShoe();
      tableBuildTrayGuide();
      if (tbl.seatMode === 'random') tbl.seatPos = null;
      tableEnterBetting(notes);
      return;
    }
    if (!notes.some((n) => n.indexOf('New shoe') >= 0 || n.indexOf('Fresh shoe') >= 0)) notes.push(tbl.shuffleNote);
    tbl.pendingShuffleNotes = notes;
    const tok = tbl.token;
    tableRunShuffleIntro(tok, () => {
      if (tok !== tbl.token) return;
      const ns = tbl.pendingShuffleNotes || [];
      tbl.pendingShuffleNotes = null;
      tableEnterBetting(ns);
    });
    return;
  }
  tableEnterBetting(notes);
}

function tablePrepareBet() {
  if (tbl.phase === 'sweeping' || tbl.phase === 'shuffling' || tbl.phase === 'dealing' || tbl.phase === 'playing' || tbl.phase === 'action' || tbl.phase === 'dealer') return;
  tableSetSetupOpen(false);
  const tok = ++tbl.token;
  tableCancelAction();
  $('#tableCheckpoint').hidden = true;
  tableHideHint();
  $('#tableFeedback').hidden = true;
  $('#tableRoundLog').hidden = true;

  const hadRound = tbl.phase === 'checkpoint' || tbl.phase === 'feedback';
  if (hadRound) {
    /* the dealer sweeps the cards and chips off the felt before the next bet */
    const plan = tableBuildSweepPlan();
    if (plan && plan.length) {
      tbl.phase = 'sweeping';
      tbl.busy = true;
      tableClearFelt();
      tbl.phase = 'sweeping';
      updateTableUI();
      tableRunSweep(plan, () => {
        if (tok !== tbl.token) return;
        tbl.busy = false;
        tableBeginBetting();
      });
      return;
    }
  }
  tbl.busy = false;
  tableClearFelt();
  tableBeginBetting();
}

function tableNewShoeClick() {
  if (!(tbl.phase === 'betting' || tbl.phase === 'checkpoint' || tbl.phase === 'feedback')) return;
  if (tbl.bet > 0) { tbl.bankroll += tbl.bet; tbl.bet = 0; }
  tbl.token++;
  tableCancelAction();
  tbl.pendingShuffle = true;
  tbl.pendingMidJoin = false;
  tbl.pendingBetNote = tableNewShoeNote();
  tablePrepareBet();
}

function tableStart() {
  tableSetSetupOpen(false);
  tbl.token++;
  tableCancelAction();
  clearTimeout(callTimer); clearTimeout(replyTimer); clearTimeout(sweepTimer); clearTimeout(shuffleTimer);
  tbl.busy = false;
  tbl.phase = 'idle';
  tbl.round = 0;
  tbl.streak = 0;
  if (tbl.bet > 0) { tbl.bankroll += tbl.bet; tbl.bet = 0; }
  if (!tableUsesVault()) tbl.bankroll = START_BANKROLL;
  tbl.sessionNet = 0;
  tbl.baseBet = 0;
  tbl.heatBet = 0;
  tbl.lastBet = MIN_BET;
  tbl.heat = 0;
  tbl.maxHeat = 0;
  tbl.lastHeatDelta = 0;
  tbl.lastHeatWhy = '';
  tbl.lastNet = 0;
  tbl.betTC = 0;
  tbl.sRounds = 0;
  tbl.sCorrect = 0;
  tbl.rc = 0;
  tbl.rcStart = 0;
  tbl.roundLog = [];
  tbl.tray = 0;
  tbl.lastEst = null;
  tbl.resetActive = false; tbl.rcReset = 0; tbl.resetShoeIdx = 0; tbl.resetFromNextCard = false;
  tbl.seatPos = null; tbl.seatOrder = [];
  tbl.midJoin = false; tbl.midJoinDealt = 0; tbl.pendingMidJoin = false;
  tbl.bookRoundMoves = []; tbl.bookAdvice = null; tbl.bookStreak = 0;
  const bc = $('#bookChip'); if (bc) { bc.textContent = 'Book: play by the chart'; bc.classList.remove('ok', 'bad'); }
  tbl.pendingBetNote = '';
  tbl.pendingPlayers = 1;
  tableResetSceneFlags();
  tableClearFelt();
  $('#tableEmpty').hidden = true;
  $('#tableLive').hidden = false;
  $('#tableCheckpoint').hidden = true;
  tableHideHint();
  $('#tableFeedback').hidden = true;
  $('#tableFeedback').innerHTML = '';
  const rl = $('#tableRoundLog'); if (rl) { rl.hidden = true; rl.innerHTML = ''; }
  const startMid = tbl.joinMode === 'mid';
  tbl.pendingShuffle = true;
  tbl.pendingMidJoin = startMid;
  tbl.pendingBetNote = startMid ? '' : tableNewShoeNote();
  tableBeginBetting();
}

function tableAbort() {
  tbl.token++;
  tableCancelAction();
  clearTimeout(callTimer); clearTimeout(replyTimer); clearTimeout(sweepTimer); clearTimeout(shuffleTimer);
  tbl.busy = false;
  tbl.phase = 'idle';
  tbl.shoe = [];
  tbl.rc = 0;
  tbl.rcStart = 0;
  tbl.roundLog = [];
  tbl.tray = 0;
  tbl.round = 0;
  tbl.streak = 0;
  if (tbl.bet > 0) { tbl.bankroll += tbl.bet; tbl.bet = 0; }
  if (!tableUsesVault()) tbl.bankroll = START_BANKROLL;
  tbl.sessionNet = 0;
  tbl.baseBet = 0;
  tbl.heatBet = 0;
  tbl.lastBet = MIN_BET;
  tbl.heat = 0;
  tbl.maxHeat = 0;
  tbl.lastHeatDelta = 0;
  tbl.lastHeatWhy = '';
  tbl.lastNet = 0;
  tbl.betTC = 0;
  tbl.sRounds = 0;
  tbl.sCorrect = 0;
  tbl.lastEst = null;
  tbl.resetActive = false; tbl.rcReset = 0; tbl.resetShoeIdx = 0; tbl.resetFromNextCard = false;
  tbl.seatPos = null; tbl.seatOrder = [];
  tbl.midJoin = false; tbl.midJoinDealt = 0; tbl.pendingMidJoin = false;
  tbl.bookRoundMoves = []; tbl.bookAdvice = null; tbl.bookStreak = 0;
  const bc = $('#bookChip'); if (bc) { bc.textContent = 'Book: play by the chart'; bc.classList.remove('ok', 'bad'); }
  tbl.pendingPlayers = 1;
  tbl.pendingBetNote = '';
  tableResetSceneFlags();
  tableClearFelt();
  $('#tableEmpty').hidden = true;
  $('#tableLive').hidden = true;
  $('#tableCheckpoint').hidden = true;
  tableHideHint();
  $('#tableFeedback').hidden = true;
  $('#tableFeedback').innerHTML = '';
  const rl = $('#tableRoundLog');
  if (rl) { rl.hidden = true; rl.innerHTML = ''; }
  tbl.cut = tableCutCardsRemaining(tbl.decks * 52);
  updateTableUI();
}

/* ============================================================
   WIRING
   ============================================================ */
function tableEnsureStarted() {
  if (window.mpActive) return;
  if (tbl.phase === 'idle' || (!tbl.shoe.length && tbl.phase !== 'shuffling')) {
    tbl.instantStart = true;
    tableStart();
  }
}

$('#tableStart').addEventListener('click', () => { if (window.mpActive) return; tableStart(); });
const tableReloadBtn = $('#tableReload');
if (tableReloadBtn) tableReloadBtn.addEventListener('click', () => {
  if (window.mpActive || typeof Casino === 'undefined') return;
  Casino.reload(500);
  tableStatus('Reloaded $500 to your Vault.');
  updateTableUI();
});
$('#tableNewShoe').addEventListener('click', () => { if (window.mpActive) return; tableNewShoeClick(); });
$('#tableForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (window.mpActive) return;
  tableSubmit(false);
});
$('#tableSkip').addEventListener('click', () => { if (window.mpActive) return; tableSubmit(true); });
$('#tableInput').addEventListener('input', (e) => e.target.classList.remove('bad'));

$('#estMinus').addEventListener('click', () => { if (window.mpActive) return; tableSetEstimate(tbl.est - 1); });
$('#estPlus').addEventListener('click', () => { if (window.mpActive) return; tableSetEstimate(tbl.est + 1); });
$('#tableEstRange').addEventListener('input', (e) => { if (window.mpActive) return; tableSetEstimate(e.target.value, true); });
$('#estHintBtn').addEventListener('click', () => {
  if (window.mpActive) return;
  const hint = $('#estHint');
  if (!hint) return;
  if (hint.hidden) {
    tableRenderHint();
    const mcard = $('#roundModalCard');
    if (mcard) { try { mcard.scrollTo({ top: mcard.scrollHeight, behavior: 'smooth' }); } catch (e) {} }
  } else tableHideHint();
});
$('#trayGuideBtn').addEventListener('click', () => {
  if (window.mpActive) return;
  tbl.trayGuide = !tbl.trayGuide;
  tableSaveTrayGuide();
  sfx('tick');
  updateTableUI();
});

$('#tableLostBtn').addEventListener('click', () => { if (window.mpActive) return; tableResetLostCount(); });

$('#tableIron').addEventListener('click', () => {
  tbl.ironman = !tbl.ironman;
  tableSaveIronPref();
  sfx('tick');
  updateTableUI();
});

$('#tableSound').addEventListener('click', () => {
  snd.on = !snd.on;
  snd.save();
  updateTableUI();
  if (snd.on) sfx('tick');
});

$('#tableActions').addEventListener('click', (e) => {
  if (window.mpActive) return;
  const b = e.target.closest('button[data-act]');
  if (!b || b.disabled) return;
  tableYouAction(b.dataset.act);
});

$('#tableYouCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-you]');
  if (!b) return;
  if (tbl.phase === 'dealing' || tbl.phase === 'playing' || tbl.phase === 'action' || tbl.phase === 'dealer' || tbl.phase === 'sweeping' || tbl.phase === 'shuffling') return;
  tbl.youMode = b.dataset.you === 'auto' ? 'auto' : 'play';
  updateTableUI();
});

$('#betChips').addEventListener('click', (e) => {
  if (window.mpActive) return;
  const b = e.target.closest('button[data-chip]');
  if (!b || tbl.phase !== 'betting' || tbl.busy) return;
  const v = +b.dataset.chip;
  if (tbl.bankroll + 1e-9 < v) return;
  tbl.bankroll -= v;
  tbl.bet += v;
  sfx('chip');
  updateTableUI();
});
$('#betClear').addEventListener('click', () => {
  if (window.mpActive) return;
  if (tbl.phase !== 'betting' || tbl.busy) return;
  tbl.bankroll += tbl.bet;
  tbl.bet = 0;
  sfx('chip');
  updateTableUI();
});
$('#betDeal').addEventListener('click', () => { if (window.mpActive) return; tableNextRound(); });

$('#tableDecksCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-decks]');
  if (!b || b.disabled) return;
  const decks = +b.dataset.decks;
  const allowed = tbl.phase === 'idle' || tbl.phase === 'betting' || tbl.phase === 'checkpoint' || tbl.phase === 'feedback';
  if (!allowed || tbl.decks === decks) return;
  tbl.decks = decks;
  $$('#tableDecksCtl button').forEach((x) => x.classList.toggle('on', x === b));
  tbl.est = Math.max(1, Math.min(tbl.decks, Math.round(tbl.decks / 2)));
  tableBuildTrayGuide();
  if (tbl.phase === 'idle') { tbl.cut = tableCutCardsRemaining(tbl.decks * 52); updateTableUI(); return; }
  /* between rounds: switch shoe size and deal in a fresh shoe of the new size */
  tbl.pendingShuffle = true;
  tbl.pendingMidJoin = false;
  tbl.pendingBetNote = 'New shoe — ' + decks + '-deck shoe, running count resets to 0';
  tablePrepareBet();
});
$('#tablePlayersCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-players]');
  if (!b || tbl.phase !== 'idle') return;
  tbl.players = b.dataset.players === 'random' ? 'random' : +b.dataset.players;
  $$('#tablePlayersCtl button').forEach((x) => x.classList.toggle('on', x === b));
});
$('#tableCutCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-cut]');
  if (!b || b.disabled) return;
  const mode = ['early', 'standard', 'deep'].indexOf(b.dataset.cut) >= 0 ? b.dataset.cut : 'standard';
  const allowed = tbl.phase === 'idle' || tbl.phase === 'betting' || tbl.phase === 'checkpoint' || tbl.phase === 'feedback';
  if (!allowed || tbl.cutMode === mode) return;
  tbl.cutMode = mode;
  $$('#tableCutCtl button').forEach((x) => x.classList.toggle('on', x === b));
  if (tbl.phase === 'idle') { tbl.cut = tableCutCardsRemaining(tbl.decks * 52); updateTableUI(); return; }
  tbl.pendingShuffle = true;
  tbl.pendingMidJoin = false;
  tbl.pendingBetNote = 'New shoe — ' + tableCutLabel(mode) + ' cut, running count resets to 0';
  tablePrepareBet();
});
$('#tableJoinCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-join]');
  if (!b || tbl.phase !== 'idle') return;
  tbl.joinMode = b.dataset.join === 'mid' ? 'mid' : 'fresh';
  $$('#tableJoinCtl button').forEach((x) => x.classList.toggle('on', x === b));
  updateTableUI();
});
$('#tableSeatCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-seat]');
  if (!b || tbl.phase !== 'idle') return;
  tbl.seatMode = ['random', 'first', 'middle', 'last'].indexOf(b.dataset.seat) >= 0 ? b.dataset.seat : 'random';
  tbl.seatPos = null;
  $$('#tableSeatCtl button').forEach((x) => x.classList.toggle('on', x === b));
  updateTableUI();
});
$('#tablePaceCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-pace]');
  if (!b) return;
  tbl.paceKey = b.dataset.pace;
  $$('#tablePaceCtl button').forEach((x) => x.classList.toggle('on', x === b));
});

document.addEventListener('keydown', (e) => {
  if (window.mpActive) return;
  if (activeTab !== 'table' && activeTab !== 'basic') return;
  const typing = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (typing) return;
  const key = (e.key || '').toLowerCase();
  if (tbl.phase === 'action' && tbl.awaiting && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const map = { h: 'hit', s: 'stand', d: 'double', p: 'split' };
    if (map[key]) {
      e.preventDefault();
      if (!e.repeat) tableYouAction(map[key]);
      return;
    }
  }
  if (e.key !== 'Enter') return;
  if (tbl.phase === 'feedback') {
    e.preventDefault();
    tablePrepareBet();
  } else if (tbl.phase === 'betting') {
    e.preventDefault();
    tableNextRound();
  }
});

/* the room backdrop stretches to the shorter felt on desktop, but keeps its natural
   proportions in the tall portrait felt on phones */
function tableSyncRoomArt() {
  const art = document.querySelector('#tableFelt .room-art');
  if (art) art.setAttribute('preserveAspectRatio', window.matchMedia('(max-width:760px)').matches ? 'xMidYMid slice' : 'none');
}

/* Desktop one-screen layout: keep the felt full width, size its height to whatever is left
   under the console and above the bet bar, then scale the 1000:720 scene to that height. */
function tableFitFelt() {
  const felt = $('#tableFelt');
  if (!felt) return;
  if (window.matchMedia('(max-width:760px)').matches) {
    ['--scene-left', '--scene-w', '--scene-ext', '--scene-chip-left'].forEach((p) => felt.style.removeProperty(p));
    return;
  }
  const fw = felt.clientWidth, fh = felt.clientHeight;
  if (!fw || !fh) return;
  const sw = Math.min(fw, fh * 1000 / 720);
  const side = Math.max(0, (fw - sw) / 2);
  felt.style.setProperty('--scene-left', side.toFixed(2) + 'px');
  felt.style.setProperty('--scene-w', sw.toFixed(2) + 'px');
  felt.style.setProperty('--scene-ext', side.toFixed(2) + 'px');
  felt.style.setProperty('--scene-chip-left', (fw * 0.02 - side).toFixed(2) + 'px');
}

function tableFitScreen() {
  const felt = $('#tableFelt');
  if (!felt) return;
  if (window.matchMedia('(max-width:760px)').matches) {
    felt.style.removeProperty('height');
    tableFitFelt();
    return;
  }
  const fw = felt.clientWidth;
  if (!fw) { tableFitFelt(); return; } /* tab is hidden */
  const docTop = felt.getBoundingClientRect().top + window.scrollY;
  const panel = felt.closest('.panel');
  const padBottom = panel ? (parseFloat(getComputedStyle(panel).paddingBottom) || 0) : 10;
  const ratioH = fw * 9 / 16;
  /* room for the bet bar (62) + its gap (8) + panel bottom padding + a little breathing space */
  const avail = window.innerHeight - docTop - 78 - padBottom - 4;
  const h = Math.max(300, Math.min(ratioH, avail));
  felt.style.height = Math.round(h) + 'px';
  tableFitFelt();
}

let tableFitRaf = 0;
function tableFitLater() {
  if (tableFitRaf) return;
  tableFitRaf = requestAnimationFrame(() => {
    tableFitRaf = 0;
    tableSyncRoomArt();
    tableFitScreen();
  });
}
window.addEventListener('resize', tableFitLater);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(tableFitLater);
if (window.ResizeObserver) {
  try { new ResizeObserver(tableFitLater).observe(document.querySelector('.table-console')); } catch (e) { /* ignore */ }
}

/* Table setup sheet: desktop shows it as an overlay sheet so it never pushes the felt down */
function tableSetSetupOpen(open) {
  const panel = document.querySelector('.table-panel');
  const btn = $('#tableSettings');
  if (!panel || !btn) return;
  panel.classList.toggle('setup-open', !!open);
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  btn.textContent = open ? 'Close setup' : 'Table setup';
  const mpBtn = $('#mpSetupBtn');
  if (mpBtn) {
    mpBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    mpBtn.textContent = open ? 'Close setup' : 'Setup';
  }
}
const tableSettingsBtn = $('#tableSettings');
if (tableSettingsBtn) tableSettingsBtn.addEventListener('click', () => {
  const panel = document.querySelector('.table-panel');
  tableSetSetupOpen(!(panel && panel.classList.contains('setup-open')));
});
document.addEventListener('click', (e) => {
  const panel = document.querySelector('.table-panel');
  if (!panel || !panel.classList.contains('setup-open')) return;
  if (e.target.closest('#tableSetupCard') || e.target.closest('#tableSettings') || e.target.closest('#mpSetupCard') || e.target.closest('#mpSetupBtn')) return;
  tableSetSetupOpen(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const panel = document.querySelector('.table-panel');
  if (panel && panel.classList.contains('setup-open')) tableSetSetupOpen(false);
});

/* init */
snd.load();
tableLoadPrefs();
tableSyncRoomArt();
tableBuildTrayGuide();
tableSetMode('count');
updateTableUI();
tableFitScreen();
window.tableEnsureStarted = tableEnsureStarted;
if (typeof activeTab !== 'undefined' && (activeTab === 'table' || activeTab === 'basic')) tableEnsureStarted();
