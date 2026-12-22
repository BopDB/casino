'use strict';
/* ============================================================
   CountLab — Video Poker
   9/6 Jacks or Better, 5-coin max bet ($5/hand), fresh 52-card
   deck every hand. RTP 99.5439% (house edge 0.4571%) with
   perfect holds. Includes an exact best-hold hint engine.
   ============================================================ */

const VP_BET = 5;
const VP_EDGE = -0.004571; /* 99.5439% RTP at max coins */
const VP_PAY_ROWS = [
  { key: 'royal', name: 'Royal Flush', short: 'Royal', pay: 4000 },
  { key: 'sf', name: 'Straight Flush', short: 'Str Flush', pay: 250 },
  { key: 'quads', name: 'Four of a Kind', short: 'Quads', pay: 125 },
  { key: 'full', name: 'Full House', short: 'Full House', pay: 45 },
  { key: 'flush', name: 'Flush', short: 'Flush', pay: 30 },
  { key: 'straight', name: 'Straight', short: 'Straight', pay: 20 },
  { key: 'trips', name: 'Three of a Kind', short: 'Trips', pay: 15 },
  { key: 'twopair', name: 'Two Pair', short: 'Two Pair', pay: 10 },
  { key: 'job', name: 'Jacks or Better', short: 'Jacks+', pay: 5 }
];
const VP_SUITS = [['♠', false], ['♥', true], ['♦', true], ['♣', false]];
const VP_RANK_LABEL = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: '10' };

const vpFallback = { bankroll: 1000 };
const vp = {
  get bankroll() { return (typeof Casino !== 'undefined') ? Casino.bank() : vpFallback.bankroll; },
  set bankroll(v) { if (typeof Casino !== 'undefined') Casino.setBank(v); else vpFallback.bankroll = v; },
  hand: [],
  held: [false, false, false, false, false],
  deck: [],
  phase: 'idle',
  win: 0,
  winKey: null,
  hands: 0,
  hint: false,
  hintMask: -1,
  hintEv: 0,
  hintFor: 0,
  hintBusy: false,
  token: 0,
  message: 'Press DEAL to start a $5 max-coin hand.',
  msgKind: ''
};

function vpRankLabel(r) { return VP_RANK_LABEL[r] || String(r); }
function vpMakeDeck() {
  const d = [];
  for (let s = 0; s < 4; s++) {
    for (let r = 2; r <= 14; r++) d.push({ r: r, s: s, sym: VP_SUITS[s][0], red: VP_SUITS[s][1] });
  }
  return d;
}
function vpShuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (typeof randInt === 'function') ? randInt(i + 1) : Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

/* Fast 5-card pay evaluator. Returns the total return in coins for a 5-coin bet
   (so 5 = push, 4000 = royal). Ranks are 2..14, suits 0..3. */
function vpPay5(ra, rb, rc, rd, re, sa, sb, sc, sd, se) {
  let t;
  if (ra < rb) { t = ra; ra = rb; rb = t; }
  if (rd < re) { t = rd; rd = re; re = t; }
  if (rc < re) { t = rc; rc = re; re = t; }
  if (rc < rd) { t = rc; rc = rd; rd = t; }
  if (rb < re) { t = rb; rb = re; re = t; }
  if (ra < rd) { t = ra; ra = rd; rd = t; }
  if (ra < rc) { t = ra; ra = rc; rc = t; }
  if (rb < rd) { t = rb; rb = rd; rd = t; }
  if (rb < rc) { t = rb; rb = rc; rc = t; }
  const flush = (sa === sb && sb === sc && sc === sd && sd === se);
  const straight = (ra - re === 4 && rb === ra - 1 && rc === ra - 2 && rd === ra - 3) || (ra === 14 && rb === 5 && rc === 4 && rd === 3 && re === 2);
  if (flush && straight) return (ra === 14 && re === 10) ? 4000 : 250;
  if ((ra === rb && rb === rc && rc === rd) || (rb === rc && rc === rd && rd === re)) return 125;
  if ((ra === rb && rb === rc && rd === re) || (ra === rb && rc === rd && rd === re)) return 45;
  if (flush) return 30;
  if (straight) return 20;
  if ((ra === rb && rb === rc) || (rb === rc && rc === rd) || (rc === rd && rd === re)) return 15;
  const pairs = (ra === rb ? 1 : 0) + (rb === rc ? 1 : 0) + (rc === rd ? 1 : 0) + (rd === re ? 1 : 0);
  if (pairs === 2) return 10;
  if (pairs === 1) {
    const pr = (ra === rb) ? ra : (rb === rc) ? rb : (rc === rd) ? rc : rd;
    return pr >= 11 ? 5 : 0;
  }
  return 0;
}

function vpEvalHand(cards) {
  const c = cards.slice().sort((a, b) => b.r - a.r || a.s - b.s);
  const pay = vpPay5(c[0].r, c[1].r, c[2].r, c[3].r, c[4].r, c[0].s, c[1].s, c[2].s, c[3].s, c[4].s);
  const key = pay === 4000 ? 'royal' : pay === 250 ? 'sf' : pay === 125 ? 'quads' : pay === 45 ? 'full' :
    pay === 30 ? 'flush' : pay === 20 ? 'straight' : pay === 15 ? 'trips' : pay === 10 ? 'twopair' : pay === 5 ? 'job' : null;
  const names = { royal: 'Royal Flush!', sf: 'Straight Flush!', quads: 'Four of a Kind!', full: 'Full House', flush: 'Flush', straight: 'Straight', trips: 'Three of a Kind', twopair: 'Two Pair', job: 'Jacks or Better' };
  const rows = VP_PAY_ROWS.filter((x) => x.key === key);
  return { key: key, name: key ? names[key] : 'No winning hand', pay: pay, row: rows.length ? rows[0] : null };
}

/* ---------- exact best-hold hint engine ---------- */
const vpSingleCache = {};
function vpHoldEV(held, rem) {
  const h = held.length;
  const hr = held.map((c) => c.r);
  const hs = held.map((c) => c.s);
  const N = rem.length;
  const rr = new Array(N), rs = new Array(N);
  for (let i = 0; i < N; i++) { rr[i] = rem[i].r; rs[i] = rem[i].s; }
  let sum = 0, cnt = 0;
  if (h === 5) {
    return { ev: vpPay5(hr[0], hr[1], hr[2], hr[3], hr[4], hs[0], hs[1], hs[2], hs[3], hs[4]), cnt: 1 };
  }
  if (h === 4) {
    for (let i = 0; i < N; i++) { sum += vpPay5(hr[0], hr[1], hr[2], hr[3], rr[i], hs[0], hs[1], hs[2], hs[3], rs[i]); cnt++; }
    return { ev: sum / cnt, cnt: cnt };
  }
  if (h === 3) {
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      sum += vpPay5(hr[0], hr[1], hr[2], rr[i], rr[j], hs[0], hs[1], hs[2], rs[i], rs[j]); cnt++;
    }
    return { ev: sum / cnt, cnt: cnt };
  }
  if (h === 2) {
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) for (let k = j + 1; k < N; k++) {
      sum += vpPay5(hr[0], hr[1], rr[i], rr[j], rr[k], hs[0], hs[1], rs[i], rs[j], rs[k]); cnt++;
    }
    return { ev: sum / cnt, cnt: cnt };
  }
  if (h === 1) {
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) for (let k = j + 1; k < N; k++) for (let l = k + 1; l < N; l++) {
      sum += vpPay5(hr[0], rr[i], rr[j], rr[k], rr[l], hs[0], rs[i], rs[j], rs[k], rs[l]); cnt++;
    }
    return { ev: sum / cnt, cnt: cnt };
  }
  for (let a = 0; a < N - 4; a++) for (let b = a + 1; b < N - 3; b++) for (let c = b + 1; c < N - 2; c++) for (let d = c + 1; d < N - 1; d++) for (let e = d + 1; e < N; e++) {
    sum += vpPay5(rr[a], rr[b], rr[c], rr[d], rr[e], rs[a], rs[b], rs[c], rs[d], rs[e]); cnt++;
  }
  return { ev: sum / cnt, cnt: cnt };
}
function vpBestHold(hand) {
  const full = vpMakeDeck();
  const rem = full.filter((c) => !hand.some((h) => h.r === c.r && h.s === c.s));
  let bestMask = 0, bestEv = -1;
  for (let mask = 0; mask < 32; mask++) {
    const held = [];
    for (let i = 0; i < 5; i++) if (mask & (1 << i)) held.push(hand[i]);
    let ev;
    if (held.length === 1) {
      const key = held[0].r;
      if (vpSingleCache[key] == null) vpSingleCache[key] = vpHoldEV(held, rem).ev;
      ev = vpSingleCache[key];
    } else {
      ev = vpHoldEV(held, rem).ev;
    }
    if (ev > bestEv + 1e-12) { bestEv = ev; bestMask = mask; }
  }
  return { mask: bestMask, ev: bestEv };
}

/* ---------- UI ---------- */
function vpSetText(id, text) { const el = document.getElementById(id); if (el) el.textContent = text; }
function vpDollar(n, digits) { return (typeof csMoney === 'function') ? csMoney(n, digits) : '$' + (+n).toFixed(2); }
function vpMsg(text, kind) { vp.message = text; vp.msgKind = kind || ''; }
function vpSfx(name) { if (typeof sfx === 'function') { try { sfx(name); } catch (e) {} } }

function vpCardHTML(card, i) {
  const held = !!vp.held[i];
  const hintOn = vp.hint && vp.phase === 'draw' && vp.hintMask >= 0 && !vp.hintBusy;
  const hint = hintOn && !!(vp.hintMask & (1 << i));
  const label = vpRankLabel(card.r);
  return '<button type="button" class="vp-card' + (card.red ? ' red' : '') + (held ? ' is-held' : '') + (hint ? ' is-hint' : '') + '" data-vp-card="' + i + '" aria-pressed="' + (held ? 'true' : 'false') + '" title="' + (held ? 'Held — click to release' : 'Click to hold') + '">' +
    '<span class="vp-corner">' + label + '<small>' + card.sym + '</small></span>' +
    '<span class="vp-pip">' + card.sym + '</span>' +
    (held ? '<span class="vp-hold-tag">HELD</span>' : '<span class="vp-hold-tag ghost">HOLD</span>') +
    (hint ? '<span class="vp-hint-tag">BEST</span>' : '') +
  '</button>';
}
function vpEmptyHTML() {
  return '<div class="vp-card vp-empty" aria-hidden="true"><span class="vp-empty-mark">♠</span></div>';
}

function vpRenderCards() {
  const host = document.getElementById('vpCards');
  if (!host) return;
  if (!vp.hand.length) {
    host.innerHTML = vpEmptyHTML() + vpEmptyHTML() + vpEmptyHTML() + vpEmptyHTML() + vpEmptyHTML();
    return;
  }
  host.innerHTML = vp.hand.map((c, i) => vpCardHTML(c, i)).join('');
}

function vpRenderPayRow() {
  const host = document.getElementById('vpPayRow');
  if (!host || host.dataset.built) return;
  host.dataset.built = '1';
  host.innerHTML = VP_PAY_ROWS.map((r) =>
    '<div class="vp-pay-cell" data-vp-pay="' + r.key + '"><span>' + r.short + '</span><b>' + r.pay + '</b></div>'
  ).join('');
}

function vpRender() {
  if (typeof document === 'undefined' || !document.getElementById('vpBank')) return;
  vpSetText('vpBank', vpDollar(vp.bankroll));
  vpSetText('vpWin', vp.win > 0 ? '+' + vpDollar(vp.win) : '$0');
  vpSetText('vpHands', String(vp.hands));
  const msg = document.getElementById('vpMsg');
  if (msg) { msg.textContent = vp.message; msg.className = 'gm-msg' + (vp.msgKind ? ' ' + vp.msgKind : ''); }
  vpRenderCards();
  document.querySelectorAll('#vpPayRow .vp-pay-cell').forEach((el) => {
    el.classList.toggle('is-win', vp.phase === 'done' && el.dataset.vpPay === vp.winKey);
  });
  const dealBtn = document.getElementById('vpDeal');
  if (dealBtn) {
    const label = vp.phase === 'draw' ? 'DRAW' : (vp.phase === 'done' ? 'DEAL AGAIN' : 'DEAL');
    dealBtn.innerHTML = '<span class="gm-go-dot" aria-hidden="true"></span>' + label;
    dealBtn.minWidth = '122px';
  }
  const hintBtn = document.getElementById('vpHint');
  if (hintBtn) {
    hintBtn.textContent = vp.hint ? 'Best hold: On' : 'Best hold: Off';
    hintBtn.classList.toggle('on', vp.hint);
    hintBtn.setAttribute('aria-pressed', vp.hint ? 'true' : 'false');
  }
  const reloadBtn = document.getElementById('vpReload');
  if (reloadBtn) reloadBtn.hidden = !(vp.bankroll < VP_BET - 1e-9 && vp.phase !== 'draw');
  const soundBtn = document.getElementById('vpSound');
  if (soundBtn && typeof snd !== 'undefined') {
    soundBtn.textContent = snd.on ? 'Sound: On' : 'Sound: Off';
    soundBtn.setAttribute('aria-pressed', snd.on ? 'true' : 'false');
  }
}

function vpDeny(text) { vpMsg(text, 'lose'); vpSfx('deny'); vpRender(); }

function vpToggleHint() {
  vp.hint = !vp.hint;
  vpSfx('tick');
  if (vp.hint && vp.phase === 'draw') vpRequestHint();
  vpRender();
}

function vpRequestHint() {
  if (vp.phase !== 'draw' || !vp.hand.length) return;
  vp.hintBusy = true;
  vp.hintMask = -1;
  vp.hintEv = 0;
  const tok = ++vp.token;
  const snapshot = vp.hand.slice();
  const run = () => {
    let res = null;
    try { res = vpBestHold(snapshot); } catch (e) { res = null; }
    if (tok !== vp.token || vp.phase !== 'draw' || !vp.hint) { vp.hintBusy = false; return; }
    vp.hintBusy = false;
    if (res) {
      vp.hintMask = res.mask;
      vp.hintEv = res.ev;
      vpRender();
    }
  };
  setTimeout(run, 30);
}

function vpDeal() {
  if (vp.phase === 'draw') return;
  if (vp.bankroll + 1e-9 < VP_BET) { vpDeny('Not enough credits for a $5 hand — reload your vault.'); return; }
  vp.bankroll = vp.bankroll - VP_BET;
  if (typeof Casino !== 'undefined') Casino.recordWager('videopoker', VP_BET, VP_EDGE);
  vp.deck = vpShuffle(vpMakeDeck());
  vp.hand = [];
  for (let i = 0; i < 5; i++) vp.hand.push(vp.deck.pop());
  vp.held = [false, false, false, false, false];
  vp.phase = 'draw';
  vp.win = 0;
  vp.winKey = null;
  vp.hintMask = -1;
  vp.hintEv = 0;
  vp.hintBusy = false;
  vp.token++;
  vpMsg('Choose the cards to HOLD, then press DRAW.', 'info');
  vpSfx('deal');
  if (vp.hint) vpRequestHint();
  vpRender();
}

function vpToggleHold(i) {
  if (vp.phase !== 'draw') return;
  if (i < 0 || i > 4) return;
  vp.held[i] = !vp.held[i];
  vpSfx('chip');
  vpRender();
}

function vpDraw() {
  if (vp.phase !== 'draw') return;
  for (let i = 0; i < 5; i++) {
    if (!vp.held[i]) vp.hand[i] = vp.deck.pop();
  }
  const ev = vpEvalHand(vp.hand);
  vp.phase = 'done';
  vp.win = ev.pay;
  vp.winKey = ev.key;
  vp.hands += 1;
  vp.token++;
  vp.hintBusy = false;
  if (ev.pay > 0) vp.bankroll = vp.bankroll + ev.pay;
  const net = ev.pay - VP_BET;
  if (typeof Casino !== 'undefined') Casino.recordResult('videopoker', net);
  if (ev.pay > 0) {
    vpMsg(ev.name + ' — ' + vpDollar(ev.pay) + ' paid. Net ' + ((typeof csSigned === 'function') ? csSigned(net) : (net >= 0 ? '+' : '') + '$' + net.toFixed(2)) + '.', net > 0.004 ? 'win' : 'info');
  } else {
    vpMsg('No winning hand — the pair was lower than jacks. Net -' + vpDollar(VP_BET) + '. Press DEAL AGAIN for a fresh hand.', 'lose');
  }
  vpSfx(ev.pay >= 5 ? (ev.pay >= 30 ? 'win' : 'chip') : 'lose');
  vpRender();
}

function vpPrimary() {
  if (vp.phase === 'draw') vpDraw();
  else vpDeal();
}

function vpInit() {
  vpRenderPayRow();
  const cards = document.getElementById('vpCards');
  if (cards) cards.addEventListener('click', (e) => {
    const b = e.target.closest('[data-vp-card]');
    if (b) vpToggleHold(+b.dataset.vpCard);
  });
  const dealBtn = document.getElementById('vpDeal');
  if (dealBtn) dealBtn.addEventListener('click', vpPrimary);
  const hintBtn = document.getElementById('vpHint');
  if (hintBtn) hintBtn.addEventListener('click', vpToggleHint);
  const reloadBtn = document.getElementById('vpReload');
  if (reloadBtn) reloadBtn.addEventListener('click', () => {
    if (vp.phase === 'draw') return;
    vp.bankroll = vp.bankroll + 500;
    if (typeof Casino !== 'undefined') Casino.noteReload(500);
    vpSfx('chip');
    vpMsg('Reload accepted — +$500 credits.', 'info');
    vpRender();
  });
  const soundBtn = document.getElementById('vpSound');
  if (soundBtn) soundBtn.addEventListener('click', () => {
    if (typeof snd === 'undefined') return;
    snd.on = !snd.on;
    if (typeof snd.save === 'function') snd.save();
    vpRender();
    if (snd.on) vpSfx('tick');
  });
  document.addEventListener('keydown', (e) => {
    if (typeof activeTab === 'undefined' || activeTab !== 'videopoker') return;
    if (document.querySelector('.round-modal:not([hidden])')) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
    if (typing) return;
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) {
        const primary = document.getElementById('vpDeal');
        if (e.target && e.target !== primary && e.target.blur) { try { e.target.blur(); } catch (err) {} }
        vpPrimary();
      }
    }
  });
  vpRender();
}

window.vpPay5 = vpPay5;
window.vpEvalHand = vpEvalHand;
window.vpBestHold = vpBestHold;
window.vpDeal = vpDeal;
window.vpDraw = vpDraw;
window.vpToggleHold = vpToggleHold;
window.vpRender = vpRender;
window.vp = vp;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vpInit);
else vpInit();
