'use strict';
/* ============================================================
   CountLab — Punto Banco Baccarat table game
   8-deck shoe, real third-card rules, Player / Banker / Tie /
   Dragon 7 / Panda 8 bets, dealer scene, real card visuals.
   ============================================================ */

const BACC_SPOTS = ['player', 'banker', 'tie', 'dragon', 'panda'];
const BACC_SPOT_META = {
  player: { id: 'baccSpotPlayer', badge: 'baccBetPlayer', label: 'Player' },
  banker: { id: 'baccSpotBanker', badge: 'baccBetBanker', label: 'Banker' },
  tie: { id: 'baccSpotTie', badge: 'baccBetTie', label: 'Tie' },
  dragon: { id: 'baccSpotDragon', badge: 'baccBetDragon', label: 'Dragon 7' },
  panda: { id: 'baccSpotPanda', badge: 'baccBetPanda', label: 'Panda 8' }
};

/* 8-deck house edges (5% Banker commission, 8:1 Tie, 40:1 Dragon 7, 25:1 Panda 8) */
const BACC_EDGE = { player: -0.01235, banker: -0.01058, tie: -0.1436, dragon: -0.0761, panda: -0.1019 };
const baccFallback = { bankroll: 1000 };
const bacc = {
  get bankroll() { return (typeof Casino !== 'undefined') ? Casino.bank() : baccFallback.bankroll; },
  set bankroll(v) { if (typeof Casino !== 'undefined') Casino.setBank(v); else baccFallback.bankroll = v; },
  chip: 5,
  bets: { player: 0, banker: 0, tie: 0, dragon: 0, panda: 0 },
  lastBets: null,
  shoe: [],
  shoeNo: 0,
  dealing: false,
  player: [],
  banker: [],
  newCard: null,
  result: null,
  winSpots: [],
  beads: [],
  message: 'Place your bet — tap the layout, then press DEAL.',
  msgKind: '',
  win: 0,
  token: 0
};

function baccSleep(ms) { return new Promise((res) => setTimeout(() => res(true), ms)); }
function baccSetText(id, text) { const el = document.getElementById(id); if (el) el.textContent = text; }
function baccMsg(text, kind) { bacc.message = text; bacc.msgKind = kind || ''; }
function baccTotal(cards) {
  let t = 0;
  cards.forEach((c) => { t += c.v; });
  return t % 10;
}
function baccTotalBet() {
  let t = 0;
  BACC_SPOTS.forEach((k) => { t += bacc.bets[k] || 0; });
  return t;
}

function baccMakeShoe() {
  const ranks = [['A', 1], ['2', 2], ['3', 3], ['4', 4], ['5', 5], ['6', 6], ['7', 7], ['8', 8], ['9', 9], ['10', 0], ['J', 0], ['Q', 0], ['K', 0]];
  const suits = [['♠', false], ['♥', true], ['♦', true], ['♣', false]];
  const a = [];
  for (let d = 0; d < 8; d++) {
    ranks.forEach((rk) => {
      suits.forEach((su) => { a.push({ r: rk[0], v: rk[1], s: su[0], red: su[1] }); });
    });
  }
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

function baccResetShoe() {
  bacc.shoe = baccMakeShoe();
  bacc.shoeNo++;
  bacc.beads = [];
}

function baccCardHTML(card, isNew) {
  return '<div class="bacc-card' + (card.red ? ' red' : '') + (isNew ? ' is-new' : '') + '">' +
    '<div class="bacc-card-face bacc-front">' +
      '<span class="bacc-card-corner">' + card.r + '<small>' + card.s + '</small></span>' +
      '<span class="bacc-card-pip">' + card.s + '</span>' +
    '</div>' +
    '<div class="bacc-card-face bacc-back" aria-hidden="true"></div>' +
  '</div>';
}

function baccRenderHand(hand, cardsSel, totalSel) {
  const cardsEl = document.querySelector(cardsSel);
  const totalEl = document.querySelector(totalSel);
  const cards = bacc[hand];
  if (cardsEl && cardsEl.children.length !== cards.length) {
    cardsEl.innerHTML = cards.map((c) => baccCardHTML(c, false)).join('');
  }
  if (totalEl) {
    if (!cards.length) {
      totalEl.textContent = '—';
      totalEl.className = 'bacc-total';
    } else {
      const t = baccTotal(cards);
      const natural = cards.length === 2 && t >= 8;
      const won = !!(bacc.result && bacc.result.winner === hand);
      totalEl.textContent = t + (natural ? ' · NATURAL' : '');
      totalEl.className = 'bacc-total' + (natural ? ' natural' : '') + (won ? ' win-total' : '');
    }
  }
}

function baccRender() {
  const totalBet = baccTotalBet();
  baccSetText('baccBalance', gm(bacc.bankroll));
  baccSetText('baccTotalBet', gm(totalBet));
  baccSetText('baccWin', bacc.win > 0.004 ? '+' + gm(bacc.win) : '$0');
  baccSetText('baccShoeCount', String(bacc.shoe.length));
  baccSetText('baccShoeNo', 'SHOE ' + bacc.shoeNo);

  baccRenderHand('player', '#baccPlayerCards', '#baccPlayerTotal');
  baccRenderHand('banker', '#baccBankerCards', '#baccBankerTotal');

  const res = document.getElementById('baccResult');
  if (res) {
    res.textContent = bacc.message;
    res.className = 'bacc-result' + (bacc.msgKind ? ' ' + bacc.msgKind : '');
  }

  BACC_SPOTS.forEach((k) => {
    const meta = BACC_SPOT_META[k];
    const btn = document.getElementById(meta.id);
    if (!btn) return;
    btn.disabled = bacc.dealing;
    btn.classList.toggle('has-bet', (bacc.bets[k] || 0) > 0);
    btn.classList.toggle('is-win', bacc.winSpots.indexOf(k) >= 0);
    const badge = document.getElementById(meta.badge);
    if (badge) {
      badge.hidden = (bacc.bets[k] || 0) <= 0;
      badge.textContent = gm(bacc.bets[k] || 0);
    }
  });

  const beadsEl = document.getElementById('baccBeads');
  if (beadsEl) {
    if (!bacc.beads.length) beadsEl.innerHTML = '<span class="bacc-bead-empty">No hands yet</span>';
    else beadsEl.innerHTML = bacc.beads.map((x) =>
      '<span class="bacc-bead ' + x.t + (x.bonus ? ' bonus' : '') + '" title="' + (x.t === 'B' ? 'Banker' : x.t === 'P' ? 'Player' : 'Tie') + (x.bonus ? ' · bonus hit' : '') + '">' + x.t + '</span>'
    ).join('');
  }

  const baccStatsEl = document.getElementById('baccStats');
  if (baccStatsEl) {
    const arr = bacc.beads;
    if (!arr.length) {
      baccStatsEl.innerHTML = '<div class="adv-empty">Pattern tracker: play a hand to start.</div>';
    } else {
      const p = arr.filter((x) => x.t === 'P').length;
      const b = arr.filter((x) => x.t === 'B').length;
      const t = arr.filter((x) => x.t === 'T').length;
      const last = arr[arr.length - 1].t;
      let streak = 0;
      for (let i = arr.length - 1; i >= 0 && arr[i].t === last; i--) streak++;
      let longest = 0, run = 0, prev = null;
      arr.forEach((x) => { if (x.t === prev) run++; else { run = 1; prev = x.t; } if (run > longest) longest = run; });
      const seq = arr.slice(-8).map((x) => x.t).join(' · ');
      baccStatsEl.innerHTML =
        '<div class="adv-title">Shoe patterns <span>' + arr.length + ' hands</span></div>' +
        '<div class="adv-grid"><span>Banker <b>' + Math.round(b / arr.length * 100) + '%</b></span><span>Player <b>' + Math.round(p / arr.length * 100) + '%</b></span>' +
        '<span>Tie <b>' + Math.round(t / arr.length * 100) + '%</b></span><span>Streak <b>' + last + ' ×' + streak + '</b></span>' +
        '<span>Longest <b>×' + longest + '</b></span></div>' +
        '<div class="adv-seq">Last ' + Math.min(8, arr.length) + ': ' + seq + '</div>' +
        '<p class="adv-note">Patterns are history, not a future edge.</p>';
    }
  }

  document.querySelectorAll('#baccChips .bcb-chip').forEach((b) => {
    const on = +b.dataset.baccChip === bacc.chip;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.disabled = bacc.dealing;
  });

  const clearBtn = document.getElementById('baccClear');
  if (clearBtn) clearBtn.disabled = bacc.dealing || totalBet <= 0;
  const rebetBtn = document.getElementById('baccRebet');
  if (rebetBtn) {
    const hasLast = !!bacc.lastBets && BACC_SPOTS.some((k) => (bacc.lastBets[k] || 0) > 0);
    rebetBtn.disabled = bacc.dealing || !hasLast;
  }
  const cashBtn = document.getElementById('baccCashin');
  if (cashBtn) cashBtn.hidden = !(bacc.bankroll < 5 - 1e-9 && totalBet <= 0 && !bacc.dealing);
  const dealBtn = document.getElementById('baccDeal');
  if (dealBtn) {
    dealBtn.disabled = bacc.dealing || totalBet <= 0;
    dealBtn.classList.toggle('is-dealing', bacc.dealing);
    dealBtn.innerHTML = '<span class="bacc-deal-dot" aria-hidden="true"></span>' + (bacc.dealing ? 'DEALING…' : 'DEAL');
  }
  const soundBtn = document.getElementById('baccSound');
  if (soundBtn && typeof snd !== 'undefined') {
    soundBtn.textContent = snd.on ? 'Sound: On' : 'Sound: Off';
    soundBtn.setAttribute('aria-pressed', snd.on ? 'true' : 'false');
  }
}

function baccDeny(text) {
  baccMsg(text, 'lose');
  if (typeof sfx === 'function') { try { sfx('deny'); } catch (e) {} }
  baccRender();
}

function baccPlace(spot) {
  if (bacc.dealing || !BACC_SPOT_META[spot]) return;
  const chip = bacc.chip;
  if (bacc.bets[spot] + chip > 500 + 1e-9) { baccDeny('Table maximum is $500 per spot.'); return; }
  if (bacc.bankroll + 1e-9 < chip) { baccDeny('Not enough credits for a ' + gm(chip) + ' chip.'); return; }
  bacc.bankroll -= chip;
  bacc.bets[spot] += chip;
  bacc.winSpots = [];
  if (typeof Casino !== 'undefined') Casino.recordWager('baccarat', chip, BACC_EDGE[spot] || 0);
  if (typeof sfx === 'function') { try { sfx('chip'); } catch (e) {} }
  const label = BACC_SPOT_META[spot].label;
  const notes = {
    player: 'Pays 1:1 — tie pushes.',
    banker: 'Pays 0.95:1 after 5% commission — tie pushes.',
    tie: 'Pays 8:1.',
    dragon: 'Wins if Banker wins with a three-card 7 — pays 40:1.',
    panda: 'Wins if Player wins with a three-card 8 — pays 25:1.'
  };
  baccMsg(label + ' ' + gm(bacc.bets[spot]) + ' — ' + notes[spot], 'info');
  baccRender();
}

function baccRemoveOne(spot) {
  if (bacc.dealing || !BACC_SPOT_META[spot]) return;
  const cur = bacc.bets[spot] || 0;
  if (cur <= 0) return;
  const amt = Math.min(bacc.chip, cur);
  bacc.bankroll += amt;
  bacc.bets[spot] = cur - amt;
  if (bacc.bets[spot] <= 1e-9) bacc.bets[spot] = 0;
  if (typeof Casino !== 'undefined') Casino.unrecordWager('baccarat', amt, BACC_EDGE[spot] || 0);
  if (typeof sfx === 'function') { try { sfx('chip'); } catch (e) {} }
  baccMsg('Removed ' + gm(amt) + ' from ' + BACC_SPOT_META[spot].label + '.', 'info');
  baccRender();
}

function baccClear() {
  if (bacc.dealing) return;
  const refund = baccTotalBet();
  if (refund <= 0) return;
  bacc.bankroll += refund;
  BACC_SPOTS.forEach((k) => {
    if (bacc.bets[k] > 0 && typeof Casino !== 'undefined') Casino.unrecordWager('baccarat', bacc.bets[k], BACC_EDGE[k] || 0);
    bacc.bets[k] = 0;
  });
  bacc.winSpots = [];
  if (typeof sfx === 'function') { try { sfx('chip'); } catch (e) {} }
  baccMsg('Bets cleared — ' + gm(refund) + ' returned to your Vault.', 'info');
  baccRender();
}

function baccRebet() {
  if (bacc.dealing || !bacc.lastBets) return;
  const lb = bacc.lastBets;
  const need = BACC_SPOTS.reduce((s, k) => s + (lb[k] || 0), 0);
  if (need <= 0) return;
  const available = bacc.bankroll + baccTotalBet();
  if (available + 1e-9 < need) { baccDeny('Not enough credits to repeat the last bet (' + gm(need) + ').'); return; }
  BACC_SPOTS.forEach((k) => {
    if (bacc.bets[k] > 0 && typeof Casino !== 'undefined') Casino.unrecordWager('baccarat', bacc.bets[k], BACC_EDGE[k] || 0);
  });
  bacc.bankroll = available - need;
  BACC_SPOTS.forEach((k) => {
    bacc.bets[k] = lb[k] || 0;
    if (bacc.bets[k] > 0 && typeof Casino !== 'undefined') Casino.recordWager('baccarat', bacc.bets[k], BACC_EDGE[k] || 0);
  });
  bacc.winSpots = [];
  if (typeof sfx === 'function') { try { sfx('chip'); } catch (e) {} }
  baccMsg('Rebet placed — same layout as the last hand (' + gm(need) + ').', 'info');
  baccRender();
}

function baccFinishHand(pTotal, bTotal, prefix) {
  const bets = bacc.bets;
  const totalStake = baccTotalBet();
  const winner = pTotal > bTotal ? 'player' : bTotal > pTotal ? 'banker' : 'tie';
  const dragon = bacc.banker.length === 3 && bTotal === 7 && bTotal > pTotal;
  const panda = bacc.player.length === 3 && pTotal === 8 && pTotal > bTotal;
  let winTotal = 0;
  let returned = 0;
  const lines = [];

  if (bets.player > 0) {
    if (winner === 'player') { winTotal += bets.player; returned += bets.player; lines.push('Player +' + gm(bets.player)); }
    else if (winner === 'tie') { returned += bets.player; lines.push('Player pushes'); }
    else lines.push('Player loses ' + gm(bets.player));
  }
  if (bets.banker > 0) {
    if (winner === 'banker') {
      const profit = Math.round(bets.banker * 0.95 * 100) / 100;
      winTotal += profit; returned += bets.banker;
      lines.push('Banker +' + gm(profit) + ' (5% comm ' + gm(bets.banker - profit) + ')');
    } else if (winner === 'tie') { returned += bets.banker; lines.push('Banker pushes'); }
    else lines.push('Banker loses ' + gm(bets.banker));
  }
  if (bets.tie > 0) {
    if (winner === 'tie') { const profit = bets.tie * 8; winTotal += profit; returned += bets.tie; lines.push('Tie +' + gm(profit)); }
    else lines.push('Tie loses ' + gm(bets.tie));
  }
  if (bets.dragon > 0) {
    if (dragon) { const profit = bets.dragon * 40; winTotal += profit; returned += bets.dragon; lines.push('Dragon 7 +' + gm(profit)); }
    else lines.push('Dragon 7 loses');
  }
  if (bets.panda > 0) {
    if (panda) { const profit = bets.panda * 25; winTotal += profit; returned += bets.panda; lines.push('Panda 8 +' + gm(profit)); }
    else lines.push('Panda 8 loses');
  }

  bacc.bankroll += returned + winTotal;
  bacc.win = Math.round(winTotal * 100) / 100;
  const net = Math.round((returned + winTotal - totalStake) * 100) / 100;
  const winSpots = [];
  if (winner === 'player') winSpots.push('player');
  if (winner === 'banker') winSpots.push('banker');
  if (winner === 'tie') winSpots.push('tie');
  if (dragon) winSpots.push('dragon');
  if (panda) winSpots.push('panda');
  bacc.winSpots = winSpots;
  bacc.result = { winner: winner, p: pTotal, b: bTotal, dragon: dragon, panda: panda, net: net, winTotal: winTotal };

  bacc.beads.push({ t: winner === 'player' ? 'P' : winner === 'banker' ? 'B' : 'T', bonus: dragon || panda });
  if (bacc.beads.length > 42) bacc.beads.shift();

  let head = winner === 'player' ? 'PLAYER WINS' : winner === 'banker' ? 'BANKER WINS' : 'TIE';
  if (dragon) head += ' · DRAGON 7!';
  if (panda) head += ' · PANDA 8!';
  const msg = prefix + head + ' — Player ' + pTotal + ' · Banker ' + bTotal + '. ' +
    (lines.length ? lines.join(' · ') + '.' : '') + ' Net ' + gmSigned(net) + '.';
  const kind = net > 0.004 ? 'win' : net < -0.004 ? 'lose' : 'info';
  baccMsg(msg, kind);
  if (typeof Casino !== 'undefined') Casino.recordResult('baccarat', net);
  if (typeof sfx === 'function') {
    try { if (net > 0.004) sfx('win'); else if (net < -0.004) sfx('lose'); else sfx('push'); } catch (e) {}
  }
  BACC_SPOTS.forEach((k) => { bacc.bets[k] = 0; });
}

function baccDealCard(hand, card) {
  const host = document.querySelector(hand === 'player' ? '#baccPlayerCards' : '#baccBankerCards');
  if (!host) return;
  const holder = document.createElement('div');
  holder.innerHTML = baccCardHTML(card, false);
  const el = holder.firstElementChild;
  host.appendChild(el);
  const totalEl = document.querySelector(hand === 'player' ? '#baccPlayerTotal' : '#baccBankerTotal');
  if (totalEl) {
    const cards = bacc[hand];
    const t = baccTotal(cards);
    const natural = cards.length === 2 && t >= 8;
    totalEl.textContent = t + (natural ? ' · NATURAL' : '');
    totalEl.className = 'bacc-total' + (natural ? ' natural' : '');
  }
  if (typeof el.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  const fromLeft = -(180 + (hand === 'banker' ? 150 : 0));
  const elAnim = el.animate([
    { transform: 'translate3d(' + fromLeft + 'px,-86px,0) rotateY(180deg) rotateZ(-13deg) scale(.86)', opacity: 0 },
    { transform: 'translate3d(' + (fromLeft * 0.34) + 'px,-26px,0) rotateY(132deg) rotateZ(-4deg) scale(.97)', opacity: 1, offset: 0.46 },
    { transform: 'translate3d(0,0,0) rotateY(0deg) rotateZ(0deg) scale(1)', opacity: 1 }
  ], { duration: 430, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'both' });
  return elAnim.finished.catch(() => {}).then(() => { try { elAnim.cancel(); } catch (e) {} });
}

function baccRenderDealState() {
  baccSetText('baccShoeCount', String(bacc.shoe.length));
  const res = document.getElementById('baccResult');
  if (res) {
    res.textContent = bacc.message;
    res.className = 'bacc-result' + (bacc.msgKind ? ' ' + bacc.msgKind : '');
  }
  const dealBtn = document.getElementById('baccDeal');
  if (dealBtn) {
    dealBtn.disabled = bacc.dealing || baccTotalBet() <= 0;
    dealBtn.classList.toggle('is-dealing', bacc.dealing);
    dealBtn.innerHTML = '<span class="bacc-deal-dot" aria-hidden="true"></span>' + (bacc.dealing ? 'DEALING…' : 'DEAL');
  }
  document.querySelectorAll('#baccChips .bcb-chip').forEach((b) => { b.disabled = bacc.dealing; });
}

async function baccDeal() {
  if (bacc.dealing) return;
  const totalBet = baccTotalBet();
  if (totalBet <= 0) {
    baccMsg('Place a bet first — choose a chip and tap the layout.', 'info');
    if (typeof sfx === 'function') { try { sfx('deny'); } catch (e) {} }
    baccRender();
    return;
  }
  bacc.dealing = true;
  const tok = ++bacc.token;
  bacc.lastBets = Object.assign({}, bacc.bets);
  bacc.player = [];
  bacc.banker = [];
  bacc.newCard = null;
  bacc.result = null;
  bacc.winSpots = [];
  bacc.win = 0;
  const pCards = document.getElementById('baccPlayerCards');
  const bCards = document.getElementById('baccBankerCards');
  if (pCards) pCards.innerHTML = '';
  if (bCards) bCards.innerHTML = '';
  baccSetText('baccPlayerTotal', '—');
  baccSetText('baccBankerTotal', '—');
  let prefix = '';
  if (bacc.shoe.length < 14) { baccResetShoe(); prefix = 'New shoe — 8 decks shuffled. '; }
  baccMsg(prefix + 'Dealing…', 'info');
  const scene = document.getElementById('baccScene');
  if (scene) scene.classList.add('is-dealing');
  baccRender();
  baccRenderDealState();

  const pause = 500;
  let dealerAnim = null;
  const nudgeDealer = () => {
    const dealer = document.querySelector('#baccMachine .scene-dealer');
    if (!dealer || typeof dealer.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (dealerAnim) { try { dealerAnim.cancel(); } catch (e) {} }
    dealerAnim = dealer.animate([
      { transform: 'translateX(-50%) translateY(0)' },
      { transform: 'translateX(-50%) translateY(7px)' },
      { transform: 'translateX(-50%) translateY(0)' }
    ], { duration: 380, easing: 'ease-in-out' });
  };

  const drawTo = async (hand) => {
    if (tok !== bacc.token) return false;
    const card = bacc.shoe.pop();
    bacc[hand].push(card);
    if (typeof sfx === 'function') { try { sfx('card'); } catch (e) {} }
    baccMsg((hand === 'player' ? 'Player' : 'Banker') + ' draws ' + card.r + card.s + '…', 'info');
    baccRenderDealState();
    nudgeDealer();
    const anim = baccDealCard(hand, card);
    const started = performance.now();
    await anim;
    const rest = Math.max(40, pause - (performance.now() - started));
    await baccSleep(rest);
    return tok === bacc.token;
  };

  try {
    await baccSleep(220);

    /* initial four cards: Player, Banker, Player, Banker */
    if (!(await drawTo('player'))) return;
    if (!(await drawTo('banker'))) return;
    if (!(await drawTo('player'))) return;
    if (!(await drawTo('banker'))) return;

    let pTotal = baccTotal(bacc.player);
    let bTotal = baccTotal(bacc.banker);
    const natural = pTotal >= 8 || bTotal >= 8;
    let playerThird = null;

    if (!natural) {
      if (pTotal <= 5) {
        baccMsg('Player draws a third card…', 'info');
        baccRenderDealState();
        await baccSleep(180);
        if (!(await drawTo('player'))) return;
        playerThird = bacc.player[2];
        pTotal = baccTotal(bacc.player);
      }
      let bankerDraws = false;
      if (!playerThird) {
        bankerDraws = bTotal <= 5;
      } else {
        const t = playerThird.v;
        if (bTotal <= 2) bankerDraws = true;
        else if (bTotal === 3) bankerDraws = t !== 8;
        else if (bTotal === 4) bankerDraws = t >= 2 && t <= 7;
        else if (bTotal === 5) bankerDraws = t >= 4 && t <= 7;
        else if (bTotal === 6) bankerDraws = t === 6 || t === 7;
        else bankerDraws = false;
      }
      if (bankerDraws) {
        baccMsg('Banker draws a third card…', 'info');
        baccRenderDealState();
        await baccSleep(180);
        if (!(await drawTo('banker'))) return;
        bTotal = baccTotal(bacc.banker);
      }
    }

    if (tok !== bacc.token) return;
    pTotal = baccTotal(bacc.player);
    bTotal = baccTotal(bacc.banker);
    baccFinishHand(pTotal, bTotal, prefix);
  } finally {
    if (tok === bacc.token) {
      if (scene) scene.classList.remove('is-dealing');
      if (dealerAnim) { try { dealerAnim.cancel(); } catch (e) {} }
      bacc.dealing = false;
      baccRender();
    }
  }
}

function baccSetMode(mode) {
  const tabs = document.getElementById('bacModeTabs');
  if (tabs) {
    tabs.querySelectorAll('button[data-bac-mode]').forEach((b) => {
      const on = b.dataset.bacMode === mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  const play = document.getElementById('bacPlayPane');
  const lab = document.getElementById('bacLabPane');
  if (play) play.hidden = mode !== 'play';
  if (lab) lab.hidden = mode !== 'lab';
}

function baccInit() {
  baccResetShoe();
  const tabs = document.getElementById('bacModeTabs');
  if (tabs) tabs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-bac-mode]');
    if (!b) return;
    baccSetMode(b.dataset.bacMode);
    if (typeof sfx === 'function') { try { sfx('tick'); } catch (err) {} }
  });
  const spots = document.getElementById('baccSpots');
  if (spots) spots.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-bacc-spot]');
    if (!b || b.disabled) return;
    if (e.shiftKey || e.altKey) { e.preventDefault(); baccRemoveOne(b.dataset.baccSpot); }
    else baccPlace(b.dataset.baccSpot);
  });
  if (spots) spots.addEventListener('contextmenu', (e) => {
    const b = e.target.closest('button[data-bacc-spot]');
    if (!b || b.disabled) return;
    e.preventDefault();
    baccRemoveOne(b.dataset.baccSpot);
  });
  const chips = document.getElementById('baccChips');
  if (chips) chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-bacc-chip]');
    if (!b || b.disabled) return;
    bacc.chip = +b.dataset.baccChip;
    if (typeof sfx === 'function') { try { sfx('chip'); } catch (err) {} }
    baccRender();
  });
  const clearBtn = document.getElementById('baccClear');
  if (clearBtn) clearBtn.addEventListener('click', () => { if (!clearBtn.disabled) baccClear(); });
  const rebetBtn = document.getElementById('baccRebet');
  if (rebetBtn) rebetBtn.addEventListener('click', () => { if (!rebetBtn.disabled) baccRebet(); });
  const cashBtn = document.getElementById('baccCashin');
  if (cashBtn) cashBtn.addEventListener('click', () => {
    if (bacc.dealing) return;
    bacc.bankroll += 500;
    if (typeof Casino !== 'undefined') Casino.noteReload(500);
    if (typeof sfx === 'function') { try { sfx('chip'); } catch (err) {} }
    baccMsg('Reloaded — +$500 to your Vault.', 'info');
    baccRender();
  });
  const dealBtn = document.getElementById('baccDeal');
  if (dealBtn) dealBtn.addEventListener('click', () => { if (!dealBtn.disabled) baccDeal(); });
  const soundBtn = document.getElementById('baccSound');
  if (soundBtn) soundBtn.addEventListener('click', () => {
    if (typeof snd === 'undefined') return;
    snd.on = !snd.on;
    snd.save();
    baccRender();
    if (snd.on && typeof sfx === 'function') { try { sfx('tick'); } catch (err) {} }
  });

  document.addEventListener('keydown', (e) => {
    if (typeof activeTab === 'undefined' || activeTab !== 'baccarat') return;
    const play = document.getElementById('bacPlayPane');
    if (!play || play.hidden) return;
    if (document.querySelector('.round-modal:not([hidden])')) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
    if (typing) return;
    if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat && !bacc.dealing && baccTotalBet() > 0) {
        const primary = document.getElementById('baccDeal');
        if (e.target && e.target !== primary && e.target.blur) { try { e.target.blur(); } catch (err) {} }
        baccDeal();
      }
    }
  });

  baccSetMode('play');
  baccRender();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', baccInit);
else baccInit();
