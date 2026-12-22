'use strict';
/* ============================================================
   CountLab — Three Card Poker
   Ante + Play (dealer qualifies queen-high or better; play
   Q-6-4 or better; ante bonus 1/4/5) and Pair Plus (40/30/6/3/1).
   House edges: Ante+Play 3.37% of the ante (2.01% element of
   risk with optimal folding); Pair Plus 2.32%.
   ============================================================ */

const TCP_PAIR_PAY = { 6: 40, 5: 30, 4: 6, 3: 3, 2: 1 };
const TCP_ANTE_BONUS = { 6: 5, 5: 4, 4: 1 };
const TCP_ANTE_EDGE = -0.033734; /* 3.37% of the ante with Q-6-4 strategy */
const TCP_PAIR_EDGE = -0.0232;   /* Pair Plus 40/30/6/3/1 */
const TCP_RANK_LABEL = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: '10' };
const TCP_SUITS = [['♠', false], ['♥', true], ['♦', true], ['♣', false]];

const tcpFallback = { bankroll: 1000 };
const tcp = {
  get bankroll() { return (typeof Casino !== 'undefined') ? Casino.bank() : tcpFallback.bankroll; },
  set bankroll(v) { if (typeof Casino !== 'undefined') Casino.setBank(v); else tcpFallback.bankroll = v; },
  chip: 25,
  bets: { ante: 0, pair: 0 },
  playBet: 0,
  lastBets: null,
  phase: 'bet',
  player: [],
  dealer: [],
  playerHand: null,
  dealerHand: null,
  win: 0,
  hands: 0,
  outcome: null,
  message: 'Place an Ante and/or Pair Plus, then press DEAL.',
  msgKind: '',
  token: 0
};

function tcpLabel(r) { return TCP_RANK_LABEL[r] || String(r); }
function tcpDollar(n, digits) { return (typeof csMoney === 'function') ? csMoney(n, digits) : '$' + (+n).toFixed(2); }
function tcpSigned(n) { return (typeof csSigned === 'function') ? csSigned(n) : (n >= 0 ? '+' : '-') + '$' + Math.abs(n).toFixed(2); }
function tcpSetText(id, text) { const el = document.getElementById(id); if (el) el.textContent = text; }
function tcpMsg(text, kind) { tcp.message = text; tcp.msgKind = kind || ''; }
function tcpSfx(name) { if (typeof sfx === 'function') { try { sfx(name); } catch (e) {} } }

function tcpMakeDeck() {
  const d = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r: r, s: s, sym: TCP_SUITS[s][0], red: TCP_SUITS[s][1] });
  return d;
}
function tcpShuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (typeof randInt === 'function') ? randInt(i + 1) : Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function tcpEval3(cards) {
  const ranks = cards.map((c) => c.r).sort((a, b) => b - a);
  const flush = cards[0].s === cards[1].s && cards[1].s === cards[2].s;
  const wheel = ranks[0] === 14 && ranks[1] === 3 && ranks[2] === 2;
  const straight = (ranks[0] - ranks[1] === 1 && ranks[1] - ranks[2] === 1) || wheel;
  let cat;
  if (flush && straight) cat = 6;
  else if (ranks[0] === ranks[1] && ranks[1] === ranks[2]) cat = 5;
  else if (straight) cat = 4;
  else if (flush) cat = 3;
  else if (ranks[0] === ranks[1] || ranks[1] === ranks[2]) cat = 2;
  else cat = 1;
  const tie = wheel ? [3, 2, 1] : ranks.slice();
  let name;
  if (cat === 6) name = 'Straight Flush';
  else if (cat === 5) name = 'Three ' + tcpLabel(ranks[0]) + 's';
  else if (cat === 4) name = 'Straight';
  else if (cat === 3) name = 'Flush (' + tcpLabel(ranks[0]) + ' high)';
  else if (cat === 2) name = 'Pair of ' + tcpLabel(ranks[0] === ranks[1] ? ranks[0] : ranks[1]) + 's';
  else name = tcpLabel(ranks[0]) + '-' + tcpLabel(ranks[1]) + '-' + tcpLabel(ranks[2]) + ' high';
  return { cat: cat, ranks: tie, name: name };
}
function tcpCompare(a, b) {
  if (a.cat !== b.cat) return a.cat - b.cat;
  for (let i = 0; i < 3; i++) if (a.ranks[i] !== b.ranks[i]) return a.ranks[i] - b.ranks[i];
  return 0;
}
function tcpDealerQualifies(h) { return h.cat >= 2 || h.ranks[0] >= 12; }
/* Optimal ante strategy: play Q-6-4 or better, fold Q-6-3 or worse. */
function tcpShouldPlay(h) {
  if (h.cat >= 2) return true;
  const a = h.ranks[0], b = h.ranks[1], c = h.ranks[2];
  if (a > 12) return true;
  if (a < 12) return false;
  if (b > 6) return true;
  if (b === 6) return c >= 4;
  return false;
}

function tcpTotalBet() { return (tcp.bets.ante || 0) + (tcp.bets.pair || 0) + (tcp.playBet || 0); }
function tcpStakeOnTable() { return (tcp.bets.ante || 0) + (tcp.bets.pair || 0) + (tcp.playBet || 0); }

/* ---------- UI ---------- */
function tcpCardHTML(card, opts) {
  opts = opts || {};
  if (opts.back) {
    return '<div class="tcp-card is-back" aria-label="Face-down dealer card"><span class="tcp-back-mark">♠</span></div>';
  }
  if (!card) return '<div class="tcp-card tcp-empty" aria-hidden="true"></div>';
  const label = tcpLabel(card.r);
  return '<div class="tcp-card' + (card.red ? ' red' : '') + (opts.cls ? ' ' + opts.cls : '') + '" aria-label="' + label + ' of ' + card.sym + '">' +
    '<span class="tcp-corner">' + label + '<small>' + card.sym + '</small></span>' +
    '<span class="tcp-pip">' + card.sym + '</span>' +
  '</div>';
}

function tcpRenderCards() {
  const dEl = document.getElementById('tcpDealerCards');
  const pEl = document.getElementById('tcpPlayerCards');
  const hasPlayer = tcp.player.length === 3;
  const hasDealer = tcp.dealer.length === 3;
  const hiddenDealer = tcp.phase === 'decide';
  if (dEl) {
    if (!hasDealer) dEl.innerHTML = tcpCardHTML(null) + tcpCardHTML(null) + tcpCardHTML(null);
    else if (hiddenDealer) dEl.innerHTML = tcpCardHTML(null, { back: true }) + tcpCardHTML(null, { back: true }) + tcpCardHTML(null, { back: true });
    else dEl.innerHTML = tcp.dealer.map((c) => tcpCardHTML(c, { cls: tcp.outcome === 'player' ? 'is-lost' : tcp.outcome === 'dealer' ? 'is-won' : '' })).join('');
  }
  if (pEl) {
    if (!hasPlayer) pEl.innerHTML = tcpCardHTML(null) + tcpCardHTML(null) + tcpCardHTML(null);
    else pEl.innerHTML = tcp.player.map((c) => tcpCardHTML(c, { cls: tcp.outcome === 'player' ? 'is-won' : tcp.outcome === 'dealer' ? 'is-lost' : '' })).join('');
  }
  const dn = document.getElementById('tcpDealerName');
  if (dn) {
    if (!hasDealer) dn.textContent = '—';
    else if (hiddenDealer) dn.textContent = 'Face down';
    else dn.textContent = tcp.dealerHand ? tcp.dealerHand.name + (tcpDealerQualifies(tcp.dealerHand) ? '' : ' · does not qualify') : '—';
  }
  const pn = document.getElementById('tcpPlayerName');
  if (pn) pn.textContent = hasPlayer && tcp.playerHand ? tcp.playerHand.name : '—';
  const dtag = document.getElementById('tcpDealerTag');
  if (dtag) dtag.textContent = hiddenDealer ? 'Queen-high or better qualifies' : (hasDealer && !tcpDealerQualifies(tcp.dealerHand) && tcp.phase !== 'bet' ? 'Did not qualify' : 'Queen-high or better qualifies');
  const ptag = document.getElementById('tcpPlayerTag');
  if (ptag) {
    if (tcp.phase === 'decide' && tcp.playerHand) ptag.textContent = 'Book says: ' + (tcpShouldPlay(tcp.playerHand) ? 'PLAY' : 'FOLD');
    else if (tcp.phase === 'bet') ptag.textContent = 'Tap Ante or Pair Plus to bet';
    else if (tcp.phase === 'done' && tcp.playerHand) ptag.textContent = tcp.playerHand.name;
    else ptag.textContent = '';
  }
}

function tcpRender() {
  if (typeof document === 'undefined' || !document.getElementById('tcpBank')) return;
  tcpSetText('tcpBank', tcpDollar(tcp.bankroll));
  tcpSetText('tcpTotalBet', tcpDollar(tcpStakeOnTable()));
  tcpSetText('tcpWin', tcp.win > 0.004 ? '+' + tcpDollar(tcp.win) : '$0');
  tcpSetText('tcpHands', String(tcp.hands));
  const msg = document.getElementById('tcpMsg');
  if (msg) { msg.textContent = tcp.message; msg.className = 'tcp-msg gm-msg' + (tcp.msgKind ? ' ' + tcp.msgKind : ''); }
  tcpRenderCards();

  const betting = tcp.phase === 'bet' || tcp.phase === 'done';
  ['ante', 'pair'].forEach((spot) => {
    const btn = document.getElementById('tcpSpot' + (spot === 'ante' ? 'Ante' : 'Pair'));
    const badge = document.getElementById('tcpBet' + (spot === 'ante' ? 'Ante' : 'Pair'));
    const amt = tcp.bets[spot] || 0;
    if (btn) { btn.disabled = tcp.phase === 'decide'; btn.classList.toggle('has-bet', amt > 0); }
    if (badge) { badge.hidden = amt <= 0; badge.textContent = tcpDollar(amt); }
  });
  const pb = document.getElementById('tcpSpotPlay');
  const pbadge = document.getElementById('tcpBetPlay');
  if (pb) {
    pb.classList.toggle('has-bet', tcp.playBet > 0);
    pb.classList.toggle('is-live', tcp.phase === 'decide');
    pb.disabled = true;
  }
  if (pbadge) { pbadge.hidden = tcp.playBet <= 0; pbadge.textContent = tcpDollar(tcp.playBet); }
  const psub = document.getElementById('tcpPlaySub');
  if (psub) {
    if (tcp.phase === 'decide') psub.textContent = tcpShouldPlay(tcp.playerHand) ? 'Book: raise — press Play 1×' : 'Book: fold — Q-6-3 or worse';
    else if (tcp.playBet > 0) psub.textContent = 'Matched your ante — dealer revealed below';
    else psub.textContent = 'Match your ante after you see your cards';
  }

  document.querySelectorAll('#tcpChips [data-tcp-chip]').forEach((b) => {
    const on = +b.dataset.tcpChip === tcp.chip;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.disabled = !betting;
  });
  const clearBtn = document.getElementById('tcpClear');
  if (clearBtn) clearBtn.disabled = !betting || (tcp.bets.ante + tcp.bets.pair) <= 0;
  const rebetBtn = document.getElementById('tcpRebet');
  if (rebetBtn) {
    const hasLast = !!tcp.lastBets && (tcp.lastBets.ante > 0 || tcp.lastBets.pair > 0);
    rebetBtn.disabled = !betting || (tcp.bets.ante + tcp.bets.pair) > 0 || !hasLast;
  }
  const dealBtn = document.getElementById('tcpDeal');
  if (dealBtn) {
    const canDealAgain = tcp.phase === 'done' && !!tcp.lastBets && (tcp.lastBets.ante > 0 || tcp.lastBets.pair > 0);
    const haveBet = (tcp.bets.ante + tcp.bets.pair) > 0;
    dealBtn.hidden = tcp.phase === 'decide';
    dealBtn.disabled = tcp.phase === 'decide' || (!haveBet && !canDealAgain);
    dealBtn.innerHTML = '<span class="gm-go-dot" aria-hidden="true"></span>' + (tcp.phase === 'done' ? 'DEAL AGAIN' : 'DEAL');
  }
  const foldBtn = document.getElementById('tcpFold');
  if (foldBtn) foldBtn.hidden = tcp.phase !== 'decide';
  const playBtn = document.getElementById('tcpPlay');
  if (playBtn) {
    playBtn.hidden = tcp.phase !== 'decide';
    playBtn.innerHTML = 'Play 1× &middot; ' + tcpDollar(tcp.bets.ante || 0);
    playBtn.disabled = tcp.phase === 'decide' && tcp.bankroll + 1e-9 < (tcp.bets.ante || 0);
    playBtn.title = playBtn.disabled ? 'Not enough credits to match your ante — fold or reload after the hand.' : 'Match your Ante to see the dealer’s cards';
  }
  const reloadBtn = document.getElementById('tcpReload');
  if (reloadBtn) reloadBtn.hidden = !(tcp.bankroll < 5 - 1e-9 && tcp.phase !== 'decide');
  const soundBtn = document.getElementById('tcpSound');
  if (soundBtn && typeof snd !== 'undefined') {
    soundBtn.textContent = snd.on ? 'Sound: On' : 'Sound: Off';
    soundBtn.setAttribute('aria-pressed', snd.on ? 'true' : 'false');
  }
  const foldEl = document.getElementById('tcpFelt');
  if (foldEl) foldEl.classList.toggle('is-decide', tcp.phase === 'decide');
}

function tcpDeny(text) { tcpMsg(text, 'lose'); tcpSfx('deny'); tcpRender(); }

function tcpPlace(spot) {
  if (tcp.phase === 'decide') return;
  if (spot !== 'ante' && spot !== 'pair') return;
  const chip = tcp.chip;
  if ((tcp.bets[spot] || 0) + chip > 500 + 1e-9) { tcpDeny('Table maximum is $500 per spot.'); return; }
  if (tcp.bankroll + 1e-9 < chip) { tcpDeny('Not enough credits for a ' + tcpDollar(chip) + ' chip.'); return; }
  tcp.bankroll = tcp.bankroll - chip;
  tcp.bets[spot] += chip;
  if (typeof Casino !== 'undefined') Casino.recordWager('threecard', chip, spot === 'ante' ? TCP_ANTE_EDGE : TCP_PAIR_EDGE);
  tcpSfx('chip');
  if (spot === 'ante') tcpMsg('Ante ' + tcpDollar(tcp.bets.ante) + ' — beat the dealer’s queen-high qualifying hand. Pairs or better add an ante bonus.', 'info');
  else tcpMsg('Pair Plus ' + tcpDollar(tcp.bets.pair) + ' — pays 40/30/6/3/1 on your three cards alone.', 'info');
  tcpRender();
}

function tcpRemoveOne(spot) {
  if (tcp.phase === 'decide') return;
  if (spot !== 'ante' && spot !== 'pair') return;
  const cur = tcp.bets[spot] || 0;
  if (cur <= 0) return;
  const amt = Math.min(tcp.chip, cur);
  tcp.bankroll = tcp.bankroll + amt;
  tcp.bets[spot] = cur - amt;
  if (tcp.bets[spot] <= 1e-9) tcp.bets[spot] = 0;
  if (typeof Casino !== 'undefined') Casino.unrecordWager('threecard', amt, spot === 'ante' ? TCP_ANTE_EDGE : TCP_PAIR_EDGE);
  tcpSfx('chip');
  tcpMsg('Removed ' + tcpDollar(amt) + ' from ' + (spot === 'ante' ? 'Ante' : 'Pair Plus') + '.', 'info');
  tcpRender();
}

function tcpClear() {
  if (tcp.phase === 'decide') return;
  const refund = (tcp.bets.ante || 0) + (tcp.bets.pair || 0);
  if (refund <= 0) return;
  tcp.bankroll = tcp.bankroll + refund;
  tcp.bets.ante = 0; tcp.bets.pair = 0; tcp.playBet = 0;
  tcpSfx('chip');
  tcpMsg('Bets cleared — ' + tcpDollar(refund) + ' returned to your vault.', 'info');
  tcpRender();
}

function tcpApplyLastBets() {
  const lb = tcp.lastBets;
  if (!lb) return false;
  const need = (lb.ante || 0) + (lb.pair || 0);
  if (need <= 0) return false;
  if (tcp.bankroll + 1e-9 < need) return false;
  tcp.bankroll = tcp.bankroll - need;
  tcp.bets.ante = lb.ante || 0;
  tcp.bets.pair = lb.pair || 0;
  if (lb.ante > 0 && typeof Casino !== 'undefined') Casino.recordWager('threecard', lb.ante, TCP_ANTE_EDGE);
  if (lb.pair > 0 && typeof Casino !== 'undefined') Casino.recordWager('threecard', lb.pair, TCP_PAIR_EDGE);
  return true;
}

function tcpRebet() {
  if (tcp.phase === 'decide' || !tcp.lastBets) return;
  if ((tcp.bets.ante + tcp.bets.pair) > 0) return;
  if (!tcpApplyLastBets()) { tcpDeny('Not enough credits to repeat the last bet.'); return; }
  tcpSfx('chip');
  tcpMsg('Rebet placed — same Ante and Pair Plus as last hand.', 'info');
  tcpRender();
}

function tcpDeal() {
  if (tcp.phase === 'decide') return;
  let ante = tcp.bets.ante || 0, pair = tcp.bets.pair || 0;
  if (tcp.phase === 'done' && ante + pair <= 0 && tcp.lastBets) {
    if (!tcpApplyLastBets()) { tcpDeny('Not enough credits to repeat the last bet. Place a smaller bet or reload.'); return; }
    ante = tcp.bets.ante || 0; pair = tcp.bets.pair || 0;
  }
  if (ante + pair <= 0) { tcpDeny('Place an Ante and/or Pair Plus bet first.'); return; }
  const deck = tcpShuffle(tcpMakeDeck());
  tcp.player = [deck.pop(), deck.pop(), deck.pop()];
  tcp.dealer = [deck.pop(), deck.pop(), deck.pop()];
  tcp.playerHand = tcpEval3(tcp.player);
  tcp.dealerHand = tcpEval3(tcp.dealer);
  tcp.playBet = 0;
  tcp.win = 0;
  tcp.outcome = null;
  tcp.token++;
  tcpSfx('deal');
  if (ante <= 0) {
    /* Pair Plus only: no decision, reveal and settle right away. */
    tcp.phase = 'decide';
    tcpSettle(true);
    return;
  }
  tcp.phase = 'decide';
  const book = tcpShouldPlay(tcp.playerHand) ? 'Play' : 'Fold';
  tcpMsg('Your ' + tcp.playerHand.name + '. Book says ' + book + ' — Play 1× to face the dealer, or Fold.', 'info');
  tcpRender();
}

function tcpPlay() {
  if (tcp.phase !== 'decide') return;
  const ante = tcp.bets.ante || 0;
  if (ante <= 0) return;
  if (tcp.bankroll + 1e-9 < ante) { tcpDeny('Not enough credits to match your Ante — fold, or reload after the hand.'); return; }
  tcp.bankroll = tcp.bankroll - ante;
  tcp.playBet = ante;
  if (typeof Casino !== 'undefined') Casino.recordWager('threecard', ante, 0);
  tcpSfx('chip');
  tcpSettle(false);
}

function tcpFold() {
  if (tcp.phase !== 'decide') return;
  tcpSettle(true);
}

function tcpSettle(folded) {
  const ante = tcp.bets.ante || 0, pair = tcp.bets.pair || 0, play = tcp.playBet || 0;
  const totalStake = ante + pair + play;
  const ph = tcp.playerHand, dh = tcp.dealerHand;
  let returns = 0;
  const lines = [];
  let outcome = 'push';

  if (pair > 0) {
    const mult = TCP_PAIR_PAY[ph.cat] || 0;
    if (mult > 0) {
      const profit = Math.round(pair * mult * 100) / 100;
      returns += pair + profit;
      lines.push('Pair Plus ' + ph.name + ' +' + tcpDollar(profit));
    } else {
      lines.push('Pair Plus loses');
    }
  }
  if (ante > 0) {
    if (folded && play <= 0) {
      lines.push('Ante folded (' + tcpDollar(ante) + ' lost)');
      outcome = 'dealer';
    } else {
      const bonusMult = TCP_ANTE_BONUS[ph.cat] || 0;
      const bonus = Math.round(ante * bonusMult * 100) / 100;
      const qual = tcpDealerQualifies(dh);
      if (!qual) {
        returns += ante * 2 + play + bonus;
        lines.push('Dealer does not qualify — Ante pays 1:1, Play pushes' + (bonus > 0 ? ', ante bonus +' + tcpDollar(bonus) : ''));
        outcome = 'player';
      } else {
        const cmp = tcpCompare(ph, dh);
        if (cmp > 0) {
          returns += ante * 2 + play * 2 + bonus;
          lines.push('You beat the dealer — Ante and Play pay 1:1' + (bonus > 0 ? ', ante bonus +' + tcpDollar(bonus) : ''));
          outcome = 'player';
        } else if (cmp === 0) {
          returns += ante + play + bonus;
          lines.push('Tie — Ante and Play push' + (bonus > 0 ? ', ante bonus +' + tcpDollar(bonus) : ''));
          outcome = 'push';
        } else {
          returns += bonus;
          lines.push('Dealer wins' + (bonus > 0 ? ' — ante bonus still pays +' + tcpDollar(bonus) : ''));
          outcome = 'dealer';
        }
      }
    }
  }
  const net = Math.round((returns - totalStake) * 100) / 100;
  tcp.bankroll = tcp.bankroll + returns;
  if (typeof Casino !== 'undefined') Casino.recordResult('threecard', net);
  tcp.lastBets = { ante: ante, pair: pair };
  tcp.bets.ante = 0; tcp.bets.pair = 0; tcp.playBet = 0;
  tcp.phase = 'done';
  tcp.hands += 1;
  tcp.win = Math.max(0, net);
  tcp.outcome = outcome;
  const kind = net > 0.004 ? 'win' : net < -0.004 ? 'lose' : 'info';
  tcpMsg('Dealer: ' + dh.name + ' · You: ' + ph.name + '. ' + lines.join(' · ') + '. Net ' + tcpSigned(net) + '.', kind);
  if (kind === 'win') tcpSfx('win'); else if (kind === 'lose') tcpSfx('lose'); else tcpSfx('push');
  tcpRender();
}

function tcpInit() {
  const spots = document.getElementById('tcpSpots');
  if (spots) spots.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tcp-spot]');
    if (!b || b.disabled) return;
    if (b.dataset.tcpSpot === 'play') return;
    if (e.shiftKey || e.altKey) { e.preventDefault(); tcpRemoveOne(b.dataset.tcpSpot); }
    else tcpPlace(b.dataset.tcpSpot);
  });
  if (spots) spots.addEventListener('contextmenu', (e) => {
    const b = e.target.closest('button[data-tcp-spot]');
    if (!b || b.disabled || b.dataset.tcpSpot === 'play') return;
    e.preventDefault();
    tcpRemoveOne(b.dataset.tcpSpot);
  });
  const chips = document.getElementById('tcpChips');
  if (chips) chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tcp-chip]');
    if (!b || b.disabled) return;
    tcp.chip = +b.dataset.tcpChip;
    tcpSfx('chip');
    tcpRender();
  });
  const clearBtn = document.getElementById('tcpClear');
  if (clearBtn) clearBtn.addEventListener('click', () => { if (!clearBtn.disabled) tcpClear(); });
  const rebetBtn = document.getElementById('tcpRebet');
  if (rebetBtn) rebetBtn.addEventListener('click', () => { if (!rebetBtn.disabled) tcpRebet(); });
  const dealBtn = document.getElementById('tcpDeal');
  if (dealBtn) dealBtn.addEventListener('click', () => { if (!dealBtn.disabled) tcpDeal(); });
  const playBtn = document.getElementById('tcpPlay');
  if (playBtn) playBtn.addEventListener('click', () => { if (!playBtn.disabled) tcpPlay(); });
  const foldBtn = document.getElementById('tcpFold');
  if (foldBtn) foldBtn.addEventListener('click', tcpFold);
  const reloadBtn = document.getElementById('tcpReload');
  if (reloadBtn) reloadBtn.addEventListener('click', () => {
    if (tcp.phase === 'decide') return;
    tcp.bankroll = tcp.bankroll + 500;
    if (typeof Casino !== 'undefined') Casino.noteReload(500);
    tcpSfx('chip');
    tcpMsg('Reload accepted — +$500 credits.', 'info');
    tcpRender();
  });
  const soundBtn = document.getElementById('tcpSound');
  if (soundBtn) soundBtn.addEventListener('click', () => {
    if (typeof snd === 'undefined') return;
    snd.on = !snd.on;
    if (typeof snd.save === 'function') snd.save();
    tcpRender();
    if (snd.on) tcpSfx('tick');
  });
  document.addEventListener('keydown', (e) => {
    if (typeof activeTab === 'undefined' || activeTab !== 'threecard') return;
    if (document.querySelector('.round-modal:not([hidden])')) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
    if (typing) return;
    if (tcp.phase === 'decide') {
      if (e.key === 'p' || e.key === 'P') { e.preventDefault(); tcpPlay(); }
      else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); tcpFold(); }
      return;
    }
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      const btn = document.getElementById('tcpDeal');
      if (!e.repeat && btn && !btn.disabled) {
        if (e.target && e.target !== btn && e.target.blur) { try { e.target.blur(); } catch (err) {} }
        tcpDeal();
      }
    }
  });
  tcpRender();
}

window.tcpEval3 = tcpEval3;
window.tcpShouldPlay = tcpShouldPlay;
window.tcpDealerQualifies = tcpDealerQualifies;
window.tcpDeal = tcpDeal;
window.tcpPlay = tcpPlay;
window.tcpFold = tcpFold;
window.tcpRender = tcpRender;
window.tcp = tcp;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tcpInit);
else tcpInit();
