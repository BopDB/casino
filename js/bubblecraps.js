'use strict';
/* ============================================================
   CountLab — Crapless Bubble Craps machine (playable simulation)
   - Bubble dome with two tumbling dice
   - Crapless Pass Line + 2x true-odds Odds + Place bets 2-12
   - Virtual credits, chips, felt layout, history and LED message screen
   ============================================================ */

const BC_NUMS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
const BC_PLACE_PAY = {
  2: { payout: 11 / 2, label: '11:2' },
  3: { payout: 11 / 4, label: '11:4' },
  4: { payout: 9 / 5, label: '9:5' },
  5: { payout: 7 / 5, label: '7:5' },
  6: { payout: 7 / 6, label: '7:6' },
  8: { payout: 7 / 6, label: '7:6' },
  9: { payout: 7 / 5, label: '7:5' },
  10: { payout: 9 / 5, label: '9:5' },
  11: { payout: 11 / 4, label: '11:4' },
  12: { payout: 11 / 2, label: '11:2' }
};
const BC_ODDS_PAY = { 2: 6, 12: 6, 3: 3, 11: 3, 4: 2, 10: 2, 5: 1.5, 9: 1.5, 6: 1.2, 8: 1.2 };
const BC_ODDS_LABEL = { 2: '6:1', 12: '6:1', 3: '3:1', 11: '3:1', 4: '2:1', 10: '2:1', 5: '3:2', 9: '3:2', 6: '6:5', 8: '6:5' };
const BC_HARD_PAY = { 4: { payout: 7, label: '7:1' }, 6: { payout: 9, label: '9:1' }, 8: { payout: 9, label: '9:1' }, 10: { payout: 7, label: '7:1' } };
/* Hop bets: call the exact next roll. Easy hop (two different dice) pays 15:1, hard hop (a double) pays 30:1. */
const BC_HOP_PAY = { easy: 15, hard: 30 };
const BC_HOP_EDGE = { easy: -1 / 9, hard: -5 / 36 };
const BC_HOPS = [];
for (let ha = 1; ha <= 6; ha++) for (let hb = ha; hb <= 6; hb++) {
  BC_HOPS.push({ key: ha + '-' + hb, a: ha, b: hb, hard: ha === hb, payout: ha === hb ? BC_HOP_PAY.hard : BC_HOP_PAY.easy });
}
const BC_HOP_BY_KEY = {};
BC_HOPS.forEach((h) => { BC_HOP_BY_KEY[h.key] = h; });
const BC_PIPS = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]],
  5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [1, 3], [2, 1], [2, 3], [3, 1], [3, 3]]
};

/* Exact house edges for every crapless bet offered on the machine. */
const BC_EDGE = {
  pass: -0.0538239538, odds: 0, come: -0.0538239538,
  field: -2 / 36, any7: -6 / 36, anycraps: -4 / 36,
  hard4: -1 / 9, hard6: -1 / 11, hard8: -1 / 11, hard10: -1 / 9,
  place2: -1 / 14, place3: -1 / 16, place4: -1 / 15, place5: -0.04, place6: -1 / 66,
  place8: -1 / 66, place9: -0.04, place10: -1 / 15, place11: -1 / 16, place12: -1 / 14
};
const bcFallback = { bankroll: 1000 };
const bcApp = {
  get bankroll() { return (typeof Casino !== 'undefined') ? Casino.bank() : bcFallback.bankroll; },
  set bankroll(v) { if (typeof Casino !== 'undefined') Casino.setBank(v); else bcFallback.bankroll = v; },
  chip: 5,
  passBet: 0,
  oddsBet: 0,
  comeBet: 0,
  comePoints: {},
  fieldBet: 0,
  anySeven: 0,
  anyCraps: 0,
  hard: { 4: 0, 6: 0, 8: 0, 10: 0 },
  hops: {},
  hopView: false,
  place: {},
  point: null,
  rolling: false,
  lastRoll: null,
  history: [],
  message: 'Place your bets — press ROLL for the come-out.',
  msgKind: '',
  win: 0,
  hitNumber: null,
  spinTimer: null
};
BC_NUMS.forEach((n) => { bcApp.place[n] = 0; });

function bcDieHTML(face) {
  return BC_PIPS[face].map((p) => '<i class="bcb-pip" style="grid-area:' + p[0] + ' / ' + p[1] + '"></i>').join('');
}
function bcSetDie(el, face) {
  if (!el) return;
  el.dataset.face = String(face);
  el.innerHTML = bcDieHTML(face);
}
function bcSetText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}
function bcTotalBet() {
  let t = bcApp.passBet + bcApp.oddsBet + bcApp.comeBet + bcApp.fieldBet + bcApp.anySeven + bcApp.anyCraps;
  BC_NUMS.forEach((n) => { t += bcApp.place[n] || 0; t += bcApp.comePoints[n] || 0; });
  [4, 6, 8, 10].forEach((n) => { t += bcApp.hard[n] || 0; });
  Object.keys(bcApp.hops || {}).forEach((k) => { t += bcApp.hops[k] || 0; });
  return t;
}
function bcComePointsTotal() {
  let t = 0;
  BC_NUMS.forEach((n) => { t += bcApp.comePoints[n] || 0; });
  return t;
}
function bcHopTotal() {
  let t = 0;
  Object.keys(bcApp.hops || {}).forEach((k) => { t += bcApp.hops[k] || 0; });
  return t;
}
function bcHopLabel(key) {
  const h = BC_HOP_BY_KEY[key];
  return h ? h.a + ' + ' + h.b : key;
}
function bcMsg(text, kind) {
  bcApp.message = text;
  bcApp.msgKind = kind || '';
}

function bcBuildSpots() {
  const wrap = document.getElementById('bcNumberSpots');
  if (!wrap) return;
  wrap.innerHTML = BC_NUMS.map((n) =>
    '<button type="button" class="bcb-num" id="bcSpot' + n + '" data-spot="' + n + '" title="Place ' + n + ' - pays ' + BC_PLACE_PAY[n].label + '">' +
      '<b>' + n + '</b><small>' + BC_PLACE_PAY[n].label + '</small>' +
      '<span class="bcb-spot-bet" id="bcBet' + n + '" hidden></span>' +
    '</button>'
  ).join('');
}

function bcBuildHopPanel() {
  const hard = document.getElementById('bcHopHard');
  const easy = document.getElementById('bcHopEasy');
  if (!hard || !easy) return;
  const opt = (h) =>
    '<button type="button" class="bcb-hop-opt' + (h.hard ? ' is-hard' : '') + '" data-hop="' + h.key + '" aria-label="Hop ' + h.a + ' + ' + h.b + ', pays ' + h.payout + ' to 1">' +
      '<b>' + h.a + '<span>+</span>' + h.b + '</b>' +
      '<em data-hop-badge="' + h.key + '" hidden></em>' +
    '</button>';
  hard.innerHTML = BC_HOPS.filter((h) => h.hard).map(opt).join('');
  easy.innerHTML = BC_HOPS.filter((h) => !h.hard).map(opt).join('');
}

function bcMiniDie(face) {
  return '<span class="die-mini" aria-hidden="true">' + bcDieHTML(face) + '</span>';
}
function bcDecorateDice() {
  const hardMap = { bcSpotHard4: 4, bcSpotHard6: 6, bcSpotHard8: 8, bcSpotHard10: 10 };
  Object.keys(hardMap).forEach((id) => {
    const el = document.getElementById(id);
    if (!el || el.querySelector('.bcb-dice-pair')) return;
    const half = hardMap[id] / 2;
    el.insertAdjacentHTML('afterbegin', '<span class="bcb-dice-pair" aria-hidden="true">' + bcMiniDie(half) + bcMiniDie(half) + '</span>');
  });
  document.querySelectorAll('#bcHopPanel button[data-hop]').forEach((btn) => {
    const h = BC_HOP_BY_KEY[btn.dataset.hop];
    const b = btn.querySelector('b');
    if (h && b && !b.querySelector('.die-mini')) {
      b.innerHTML = bcMiniDie(h.a) + '<span class="plus" aria-hidden="true">+</span>' + bcMiniDie(h.b);
    }
  });
  const hardBtn = document.getElementById('bcHardToggle');
  const hopBtn = document.getElementById('bcSpotHop');
  if (hardBtn && !hardBtn.querySelector('b')) hardBtn.insertAdjacentHTML('beforeend', ' <b id="bcHardAmt" hidden></b>');
  if (hopBtn && !hopBtn.querySelector('b')) hopBtn.insertAdjacentHTML('beforeend', ' <b id="bcHopAmt" hidden></b>');
}
function bcHardTotal() {
  let t = 0;
  [4, 6, 8, 10].forEach((n) => { t += (bcApp.hard && bcApp.hard[n]) || 0; });
  return t;
}

function bcSetHopView(open) {
  bcApp.hopView = !!open;
  const hard = document.getElementById('bcHardwaysPanel');
  const hop = document.getElementById('bcHopPanel');
  if (hard) hard.hidden = bcApp.hopView;
  if (hop) hop.hidden = !bcApp.hopView;
  const machine = document.getElementById('bcMachine');
  if (machine) machine.classList.toggle('hop-open', bcApp.hopView);
  const hopBtn = document.getElementById('bcSpotHop');
  if (hopBtn) { hopBtn.classList.toggle('on', bcApp.hopView); hopBtn.setAttribute('aria-pressed', bcApp.hopView ? 'true' : 'false'); }
  const hardBtn = document.getElementById('bcHardToggle');
  if (hardBtn) { hardBtn.classList.toggle('on', !bcApp.hopView); hardBtn.setAttribute('aria-pressed', bcApp.hopView ? 'false' : 'true'); }
  bcRenderHops();
}

function bcToggleHopView() {
  if (bcApp.rolling) return;
  bcSetHopView(!bcApp.hopView);
  if (typeof sfx === 'function') { try { sfx('tick'); } catch (e) {} }
}

function bcRenderHops() {
  const hops = bcApp.hops || {};
  const total = bcHopTotal();
  const bar = document.getElementById('bcSpotHop');
  if (bar) {
    bar.disabled = bcApp.rolling;
    bar.classList.toggle('has-bet', total > 0);
    bar.classList.toggle('is-open', !!bcApp.hopView);
    bar.setAttribute('aria-pressed', bcApp.hopView ? 'true' : 'false');
  }
  const hardBtn = document.getElementById('bcHardToggle');
  if (hardBtn) {
    hardBtn.disabled = bcApp.rolling;
    hardBtn.classList.toggle('on', !bcApp.hopView);
    hardBtn.setAttribute('aria-pressed', bcApp.hopView ? 'false' : 'true');
  }
  const bbadge = document.getElementById('bcBetHop');
  if (bbadge) { bbadge.hidden = total <= 0; bbadge.textContent = gm(total); }
  const hardAmt = document.getElementById('bcHardAmt');
  if (hardAmt) { const ht = bcHardTotal(); hardAmt.hidden = ht <= 0; hardAmt.textContent = gm(ht); }
  const hopAmt = document.getElementById('bcHopAmt');
  if (hopAmt) { hopAmt.hidden = total <= 0; hopAmt.textContent = gm(total); }
  const strip = document.getElementById('bcHopBets');
  if (strip) {
    const keys = Object.keys(hops).filter((k) => (hops[k] || 0) > 0);
    if (!keys.length) { strip.hidden = true; strip.innerHTML = ''; }
    else {
      strip.hidden = false;
      strip.innerHTML = '<span class="lbl">Hop bets · next roll</span>' + keys.map((k) => {
        const h = BC_HOP_BY_KEY[k];
        return '<span class="bcb-hop-chip' + (h && h.hard ? ' hard' : '') + '">' + bcHopLabel(k) + ' · <b>' + gm(hops[k]) + '</b><i>' + (h ? h.payout : 0) + ':1</i></span>';
      }).join('');
    }
  }
  document.querySelectorAll('#bcHopPanel [data-hop]').forEach((b) => {
    const key = b.dataset.hop;
    const amt = hops[key] || 0;
    b.disabled = bcApp.rolling;
    b.classList.toggle('has-bet', amt > 0);
    const badge = b.querySelector('[data-hop-badge]');
    if (badge) { badge.hidden = amt <= 0; badge.textContent = gm(amt); }
  });
}

function bcRender() {
  bcSetText('bcCredits', gm(bcApp.bankroll));
  bcSetText('bcTotalBet', gm(bcTotalBet()));
  bcSetText('bcWin', bcApp.win > 0.004 ? '+' + gm(bcApp.win) : '$0');
  bcSetText('bcPoint', bcApp.point != null ? String(bcApp.point) : 'OFF');
  const pointMeter = document.querySelector('.bcb-meter.point');
  if (pointMeter) pointMeter.classList.toggle('is-on', bcApp.point != null);

  /* last roll + history */
  const lr = document.getElementById('bcLastRoll');
  if (lr) {
    if (!bcApp.lastRoll) {
      lr.innerHTML = '<span class="lr-empty">—</span>';
    } else {
      const r = bcApp.lastRoll;
      lr.innerHTML = '<span class="lr-parts">' + r.d1 + ' + ' + r.d2 + ' =</span>' +
        '<b class="lr-total ' + (r.cls || '') + '">' + r.total + '</b>';
    }
  }
  const hist = document.getElementById('bcHistory');
  if (hist) {
    if (!bcApp.history.length) hist.innerHTML = '<span class="bcb-hist-empty">No rolls yet</span>';
    else hist.innerHTML = bcApp.history.map((h) => '<span class="bcb-hist ' + (h.cls || '') + '">' + h.total + '</span>').join('');
  }

  /* LED message */
  const msg = document.getElementById('bcMessage');
  if (msg) {
    msg.textContent = bcApp.message;
    msg.className = 'bcb-message' + (bcApp.msgKind ? ' ' + bcApp.msgKind : '');
  }

  /* number spots */
  BC_NUMS.forEach((n) => {
    const btn = document.getElementById('bcSpot' + n);
    if (!btn) return;
    btn.classList.toggle('is-point', bcApp.point === n);
    btn.classList.toggle('is-hit', bcApp.hitNumber === n);
    btn.disabled = bcApp.rolling;
    const badge = document.getElementById('bcBet' + n);
    const bet = bcApp.place[n] || 0;
    if (badge) {
      badge.hidden = bet <= 0;
      badge.textContent = gm(bet);
    }
  });

  /* pass line spot */
  const passSpot = document.getElementById('bcSpotPass');
  if (passSpot) {
    passSpot.disabled = bcApp.rolling;
    passSpot.classList.toggle('has-bet', bcApp.passBet > 0);
    const badge = document.getElementById('bcBetPass');
    if (badge) { badge.hidden = bcApp.passBet <= 0; badge.textContent = gm(bcApp.passBet); }
  }

  /* odds spot */
  const oddsSpot = document.getElementById('bcSpotOdds');
  const oddsAvailable = bcApp.point != null && bcApp.passBet > 0;
  const oddsMaxed = oddsAvailable && bcApp.oddsBet >= bcApp.passBet * 2 - 1e-9;
  if (oddsSpot) {
    oddsSpot.disabled = bcApp.rolling || !oddsAvailable || oddsMaxed || bcApp.bankroll + 1e-9 < bcApp.chip;
    oddsSpot.classList.toggle('has-bet', bcApp.oddsBet > 0);
    const badge = document.getElementById('bcBetOdds');
    if (badge) { badge.hidden = bcApp.oddsBet <= 0; badge.textContent = gm(bcApp.oddsBet); }
  }
  const oddsSub = document.getElementById('bcOddsSub');
  if (oddsSub) {
    if (bcApp.point == null) oddsSub.textContent = 'Available once a point is on — pays true odds';
    else if (bcApp.passBet <= 0) oddsSub.textContent = 'Needs a Pass Line bet — pays true odds';
    else if (oddsMaxed) oddsSub.textContent = 'Max 2× Odds placed (' + gm(bcApp.oddsBet) + ') — pays ' + BC_ODDS_LABEL[bcApp.point];
    else oddsSub.textContent = 'Point ' + bcApp.point + ' pays ' + BC_ODDS_LABEL[bcApp.point] + ' · max ' + gm(bcApp.passBet * 2);
  }

  /* come bet box */
  const comeSpot = document.getElementById('bcSpotCome');
  const comeAvailable = bcApp.point != null;
  if (comeSpot) {
    comeSpot.disabled = bcApp.rolling || !comeAvailable || bcApp.bankroll + 1e-9 < bcApp.chip;
    comeSpot.classList.toggle('has-bet', bcApp.comeBet > 0);
    const badge = document.getElementById('bcBetCome');
    if (badge) { badge.hidden = bcApp.comeBet <= 0; badge.textContent = gm(bcApp.comeBet); }
  }
  const comeSub = document.getElementById('bcComeSub');
  if (comeSub) {
    if (!comeAvailable) comeSub.textContent = 'Available once a point is on — 7 wins, other totals travel';
    else if (bcApp.comeBet > 0) comeSub.textContent = 'Next roll: 7 wins 1:1 · any other total travels to that number';
    else comeSub.textContent = '7 wins 1:1 on the next roll · other totals travel to that number';
  }
  /* one-roll + hardways spots */
  const setMini = (id, amount, extraDisable) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.disabled = bcApp.rolling || !!extraDisable;
    btn.classList.toggle('has-bet', amount > 0);
    const badge = document.getElementById('bcBet' + id.replace('bcSpot', ''));
    if (badge) { badge.hidden = amount <= 0; badge.textContent = gm(amount); }
  };
  setMini('bcSpotField', bcApp.fieldBet);
  setMini('bcSpotAny7', bcApp.anySeven);
  setMini('bcSpotAnyCraps', bcApp.anyCraps);
  [4, 6, 8, 10].forEach((n) => setMini('bcSpotHard' + n, bcApp.hard[n] || 0));

  /* traveling come bets strip */
  const cpEl = document.getElementById('bcComePoints');
  if (cpEl) {
    const entries = BC_NUMS.filter((n) => (bcApp.comePoints[n] || 0) > 0);
    if (!entries.length) { cpEl.hidden = true; cpEl.innerHTML = ''; }
    else {
      cpEl.hidden = false;
      cpEl.innerHTML = '<span class="lbl">Come bets on numbers</span>' +
        entries.map((n) => '<span class="bcb-come-chip">' + n + ' · <b>' + gm(bcApp.comePoints[n]) + '</b></span>').join('');
    }
  }

  bcRenderHops();

  /* deck */
  document.querySelectorAll('#bcChips .bcb-chip').forEach((b) => {
    const on = +b.dataset.chip === bcApp.chip;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.disabled = bcApp.rolling;
  });
  const clearBtn = document.getElementById('bcClear');
  if (clearBtn) {
    const locked = (bcApp.point != null && bcApp.passBet > 0) || bcComePointsTotal() > 0;
    let removable = bcApp.oddsBet + bcApp.comeBet + bcApp.fieldBet + bcApp.anySeven + bcApp.anyCraps + bcHopTotal();
    BC_NUMS.forEach((n) => { removable += bcApp.place[n] || 0; });
    [4, 6, 8, 10].forEach((n) => { removable += bcApp.hard[n] || 0; });
    if (bcApp.point == null) removable += bcApp.passBet;
    clearBtn.textContent = (bcApp.point != null || bcComePointsTotal() > 0) ? 'Take down' : 'Clear bets';
    clearBtn.disabled = bcApp.rolling || removable <= 0;
    clearBtn.title = locked ? 'Locked Pass Line / traveling Come bets stay up until they resolve' : '';
  }
  const rollBtn = document.getElementById('bcRoll');
  if (rollBtn) {
    rollBtn.disabled = bcApp.rolling;
    rollBtn.classList.toggle('is-rolling', bcApp.rolling);
    rollBtn.innerHTML = '<span class="bcb-roll-dot" aria-hidden="true"></span>' + (bcApp.rolling ? 'ROLLING…' : 'ROLL');
  }
  const reloadBtn = document.getElementById('bcReload');
  if (reloadBtn) reloadBtn.hidden = !(bcApp.bankroll < 5 - 1e-9 && bcTotalBet() <= 0 && !bcApp.rolling);
  const soundBtn = document.getElementById('bcSound');
  if (soundBtn && typeof snd !== 'undefined') {
    soundBtn.textContent = snd.on ? 'Sound: On' : 'Sound: Off';
    soundBtn.setAttribute('aria-pressed', snd.on ? 'true' : 'false');
  }
}

function bcDeny(text) {
  bcMsg(text, 'lose');
  if (typeof sfx === 'function') { try { sfx('deny'); } catch (e) {} }
  bcRender();
}

function bcCheckChip() {
  if (bcApp.bankroll + 1e-9 < bcApp.chip) { bcDeny('Not enough credits for a ' + gm(bcApp.chip) + ' chip.'); return false; }
  return true;
}
function bcDebitChip() {
  const chip = bcApp.chip;
  bcApp.bankroll -= chip;
  bcApp.hitNumber = null;
  if (typeof sfx === 'function') { try { sfx('chip'); } catch (e) {} }
  return chip;
}
function bcTake(edge) {
  if (!bcCheckChip()) return false;
  const chip = bcDebitChip();
  if (typeof Casino !== 'undefined') Casino.recordWager('craps', chip, edge);
  return true;
}

function bcPlaceBet(spot) {
  if (bcApp.rolling) return;
  const chip = bcApp.chip;
  if (bcTotalBet() + chip > 500 + 1e-9) { bcDeny('Table maximum is $500 total per roll.'); return; }

  if (spot === 'pass') {
    if (bcApp.point != null) {
      bcMsg('Pass Line is locked while the point is on — use ODDS or COME.', 'info');
      if (typeof sfx === 'function') { try { sfx('deny'); } catch (e) {} }
      bcRender();
      return;
    }
    if (!bcTake(BC_EDGE.pass)) return;
    bcApp.passBet += chip;
    bcMsg('Pass Line ' + gm(bcApp.passBet) + ' — press ROLL for the come-out.', 'info');
    bcRender();
    return;
  }

  if (spot === 'odds') {
    if (bcApp.point == null || bcApp.passBet <= 0) {
      bcMsg('Odds need a point on and a Pass Line bet.', 'info');
      bcRender();
      return;
    }
    const max = bcApp.passBet * 2;
    if (bcApp.oddsBet + chip > max + 1e-9) {
      bcMsg('Max odds is 2× Pass Line (' + gm(max) + ').', 'info');
      if (typeof sfx === 'function') { try { sfx('deny'); } catch (e) {} }
      bcRender();
      return;
    }
    if (!bcTake(BC_EDGE.odds)) return;
    bcApp.oddsBet += chip;
    bcMsg('Odds ' + gm(bcApp.oddsBet) + ' on point ' + bcApp.point + ' — pays ' + BC_ODDS_LABEL[bcApp.point] + ' if the point repeats.', 'info');
    bcRender();
    return;
  }

  if (spot === 'come') {
    if (bcApp.point == null) {
      bcMsg('Come bet is available once a point is on — use Pass Line on the come-out.', 'info');
      if (typeof sfx === 'function') { try { sfx('deny'); } catch (e) {} }
      bcRender();
      return;
    }
    if (!bcTake(BC_EDGE.come)) return;
    bcApp.comeBet += chip;
    bcMsg('Come ' + gm(bcApp.comeBet) + ' — next roll: 7 wins 1:1; any other total travels to that number.', 'info');
    bcRender();
    return;
  }

  if (spot === 'field') {
    if (!bcTake(BC_EDGE.field)) return;
    bcApp.fieldBet += chip;
    bcMsg('Field ' + gm(bcApp.fieldBet) + ' — one roll: 2 or 12 pays 2:1 · 3, 4, 9, 10, 11 pay 1:1.', 'info');
    bcRender();
    return;
  }

  if (spot === 'any7') {
    if (!bcTake(BC_EDGE.any7)) return;
    bcApp.anySeven += chip;
    bcMsg('Any 7 ' + gm(bcApp.anySeven) + ' — one roll, pays 4:1.', 'info');
    bcRender();
    return;
  }

  if (spot === 'anycraps') {
    if (!bcTake(BC_EDGE.anycraps)) return;
    bcApp.anyCraps += chip;
    bcMsg('Any Craps ' + gm(bcApp.anyCraps) + ' — one roll, 2/3/12 pays 7:1.', 'info');
    bcRender();
    return;
  }

  if (spot.indexOf('hop:') === 0) {
    const key = spot.slice(4);
    const h = BC_HOP_BY_KEY[key];
    if (!h) return;
    if (!bcTake(h.hard ? BC_HOP_EDGE.hard : BC_HOP_EDGE.easy)) return;
    if (!bcApp.hops) bcApp.hops = {};
    bcApp.hops[key] = (bcApp.hops[key] || 0) + chip;
    bcMsg('Hop ' + h.a + ' + ' + h.b + ' (' + (h.hard ? 'hard' : 'easy') + ') ' + gm(bcApp.hops[key]) + ' — next roll only, pays ' + h.payout + ':1.', 'info');
    bcRender();
    return;
  }

  if (spot.indexOf('hard') === 0) {
    const hn = +spot.slice(4);
    if (!BC_HARD_PAY[hn]) return;
    if (!bcTake(BC_EDGE['hard' + hn] || 0)) return;
    bcApp.hard[hn] = (bcApp.hard[hn] || 0) + chip;
    bcMsg('Hard ' + hn + ' — ' + gm(bcApp.hard[hn]) + ' pays ' + BC_HARD_PAY[hn].label + ' (working once a point is on).', 'info');
    bcRender();
    return;
  }

  const num = +spot;
  if (!BC_PLACE_PAY[num]) return;
  if (!bcTake(BC_EDGE['place' + num] || 0)) return;
  bcApp.place[num] = (bcApp.place[num] || 0) + chip;
  bcMsg('Place ' + num + ' — ' + gm(bcApp.place[num]) + (bcApp.point == null ? ' (working once a point is on).' : ' (working).'), 'info');
  bcRender();
}

function bcClearBets() {
  if (bcApp.rolling) return;
  const un = (amt, edge) => { if (amt > 0 && typeof Casino !== 'undefined') Casino.unrecordWager('craps', amt, edge); };
  let refund = bcApp.oddsBet + bcApp.comeBet + bcApp.fieldBet + bcApp.anySeven + bcApp.anyCraps + bcHopTotal();
  un(bcApp.oddsBet, BC_EDGE.odds); un(bcApp.comeBet, BC_EDGE.come); un(bcApp.fieldBet, BC_EDGE.field);
  un(bcApp.anySeven, BC_EDGE.any7); un(bcApp.anyCraps, BC_EDGE.anycraps);
  Object.keys(bcApp.hops || {}).forEach((k) => {
    const amt = bcApp.hops[k] || 0;
    const h = BC_HOP_BY_KEY[k];
    if (amt > 0 && h) un(amt, h.hard ? BC_HOP_EDGE.hard : BC_HOP_EDGE.easy);
  });
  bcApp.oddsBet = 0; bcApp.comeBet = 0; bcApp.fieldBet = 0; bcApp.anySeven = 0; bcApp.anyCraps = 0;
  bcApp.hops = {};
  BC_NUMS.forEach((n) => {
    const amt = bcApp.place[n] || 0;
    un(amt, BC_EDGE['place' + n] || 0);
    refund += amt; bcApp.place[n] = 0;
  });
  [4, 6, 8, 10].forEach((n) => {
    const amt = bcApp.hard[n] || 0;
    un(amt, BC_EDGE['hard' + n] || 0);
    refund += amt; bcApp.hard[n] = 0;
  });
  const lockedPass = bcApp.point != null && bcApp.passBet > 0;
  if (!lockedPass) { un(bcApp.passBet, BC_EDGE.pass); refund += bcApp.passBet; bcApp.passBet = 0; }
  const lockedCome = bcComePointsTotal() > 0;
  if (refund <= 0 && !lockedPass && !lockedCome) return;
  bcApp.bankroll += refund;
  bcApp.hitNumber = null;
  if (typeof sfx === 'function') { try { sfx('chip'); } catch (e) {} }
  if (lockedPass || lockedCome) {
    bcMsg('Taken down' + (refund > 0 ? ' — ' + gm(refund) + ' returned.' : '.') +
      (lockedPass ? ' Pass Line stays locked while the point is on.' : '') +
      (lockedCome ? ' Come bets on numbers stay working until they resolve.' : ''), 'info');
  } else {
    bcMsg('Bets cleared — ' + gm(refund) + ' returned to your Vault.', 'info');
  }
  bcRender();
}

function bcRemoveBet(spot) {
  if (bcApp.rolling) return;
  const chip = bcApp.chip;
  const un = (amt, edge) => { if (amt > 0 && typeof Casino !== 'undefined') Casino.unrecordWager('craps', amt, edge); };
  let amt = 0;
  if (spot === 'pass') {
    if (bcApp.point != null) { bcMsg('Pass Line is locked while the point is on.', 'info'); bcRender(); return; }
    amt = Math.min(chip, bcApp.passBet); bcApp.passBet -= amt; un(amt, BC_EDGE.pass);
  } else if (spot === 'odds') {
    amt = Math.min(chip, bcApp.oddsBet); bcApp.oddsBet -= amt; un(amt, BC_EDGE.odds);
  } else if (spot === 'come') {
    amt = Math.min(chip, bcApp.comeBet); bcApp.comeBet -= amt; un(amt, BC_EDGE.come);
  } else if (spot === 'field') {
    amt = Math.min(chip, bcApp.fieldBet); bcApp.fieldBet -= amt; un(amt, BC_EDGE.field);
  } else if (spot === 'any7') {
    amt = Math.min(chip, bcApp.anySeven); bcApp.anySeven -= amt; un(amt, BC_EDGE.any7);
  } else if (spot === 'anycraps') {
    amt = Math.min(chip, bcApp.anyCraps); bcApp.anyCraps -= amt; un(amt, BC_EDGE.anycraps);
  } else if (spot.indexOf('hop:') === 0) {
    const k = spot.slice(4); const h = BC_HOP_BY_KEY[k];
    const cur = (bcApp.hops && bcApp.hops[k]) || 0;
    amt = Math.min(chip, cur);
    if (amt > 0 && h) { un(amt, h.hard ? BC_HOP_EDGE.hard : BC_HOP_EDGE.easy); bcApp.hops[k] = cur - amt; if (bcApp.hops[k] <= 0) delete bcApp.hops[k]; }
  } else if (spot.indexOf('hard') === 0) {
    const hn = +spot.slice(4); const cur = (bcApp.hard && bcApp.hard[hn]) || 0;
    amt = Math.min(chip, cur); if (amt > 0) { un(amt, BC_EDGE['hard' + hn] || 0); bcApp.hard[hn] = cur - amt; }
  } else {
    const n = +spot; if (!BC_PLACE_PAY[n]) return;
    const cur = (bcApp.place && bcApp.place[n]) || 0;
    amt = Math.min(chip, cur); if (amt > 0) { un(amt, BC_EDGE['place' + n] || 0); bcApp.place[n] = cur - amt; }
  }
  if (amt <= 0) { bcRender(); return; }
  bcApp.bankroll += amt;
  bcApp.hitNumber = null;
  if (typeof sfx === 'function') { try { sfx('chip'); } catch (e) {} }
  bcMsg('Removed ' + gm(amt) + ' from that bet.', 'info');
  bcRender();
}

function bcResolveRoll(d1, d2) {
  const total = d1 + d2;
  const pointBefore = bcApp.point;
  let winTotal = 0;
  let returned = 0;
  let resolvedStake = 0; /* stakes that finish on this roll (lost or returned) */
  const wins = [];
  const losses = [];
  let kind = 'info';
  let histCls = '';
  const addProfit = (label, profit) => { winTotal += profit; wins.push(label + ' +' + gm(profit)); };
  const addReturn = (amount) => { returned += amount; };

  /* ---- one-roll bets: resolve on every roll ---- */
  if (bcApp.fieldBet > 0) {
    const fb = bcApp.fieldBet;
    resolvedStake += fb;
    let profit = 0;
    if (total === 2 || total === 12) profit = fb * 2;
    else if (total === 3 || total === 4 || total === 9 || total === 10 || total === 11) profit = fb;
    if (profit > 0) { addProfit('Field', profit); addReturn(fb); }
    else losses.push('Field');
    bcApp.fieldBet = 0;
  }
  if (bcApp.anySeven > 0) {
    const ab = bcApp.anySeven;
    resolvedStake += ab;
    if (total === 7) { addProfit('Any 7', ab * 4); addReturn(ab); } else losses.push('Any 7');
    bcApp.anySeven = 0;
  }
  if (bcApp.anyCraps > 0) {
    const ab = bcApp.anyCraps;
    resolvedStake += ab;
    if (total === 2 || total === 3 || total === 12) { addProfit('Any Craps', ab * 7); addReturn(ab); } else losses.push('Any Craps');
    bcApp.anyCraps = 0;
  }

  /* ---- hop bets: one roll on the exact dice combination, working on every roll ---- */
  const hopKeys = Object.keys(bcApp.hops || {});
  if (hopKeys.length) {
    hopKeys.forEach((key) => {
      const amt = bcApp.hops[key] || 0;
      const h = BC_HOP_BY_KEY[key];
      if (amt <= 0 || !h) return;
      resolvedStake += amt;
      const hit = h.hard ? (d1 === h.a && d2 === h.b) : ((d1 === h.a && d2 === h.b) || (d1 === h.b && d2 === h.a));
      if (hit) { addProfit('Hop ' + h.a + ' + ' + h.b, amt * h.payout); addReturn(amt); }
      else losses.push('Hop ' + h.a + ' + ' + h.b);
    });
    bcApp.hops = {};
  }

  /* ---- hardways: working while a point is on ---- */
  if (pointBefore != null) {
    [4, 6, 8, 10].forEach((n) => {
      const hb = bcApp.hard[n] || 0;
      if (hb <= 0) return;
      if (total === 7) { losses.push('Hard ' + n); resolvedStake += hb; bcApp.hard[n] = 0; return; }
      if (total === n) {
        if (d1 === d2) {
          addProfit('Hard ' + n, hb * BC_HARD_PAY[n].payout);
          bcApp.hitNumber = n;
        } else {
          losses.push('Hard ' + n);
          resolvedStake += hb;
          bcApp.hard[n] = 0;
        }
      }
    });
  }

  /* ---- come bets already on numbers: working every roll ---- */
  BC_NUMS.forEach((n) => {
    const cb = bcApp.comePoints[n] || 0;
    if (cb <= 0) return;
    if (total === 7) { losses.push('Come ' + n); resolvedStake += cb; bcApp.comePoints[n] = 0; return; }
    if (total === n) {
      addProfit('Come ' + n, cb);
      addReturn(cb);
      resolvedStake += cb;
      bcApp.comePoints[n] = 0;
    }
  });

  const base = [];
  if (pointBefore === null) {
    /* ---- come-out roll ---- */
    if (total === 7) {
      base.push('Seven on the come-out!');
      if (bcApp.passBet > 0) addProfit('Pass Line', bcApp.passBet);
      else base.push('No Pass Line bet.');
      base.push('Place and Hardway bets are off on the come-out.');
      bcApp.point = null;
      kind = 'win';
      histCls = 'seven';
    } else {
      bcApp.point = total;
      base.push('Point is ' + total + '!');
      base.push('Place and Hardway bets are ON — roll until ' + total + ' repeats or 7 shows.');
      kind = 'info';
      histCls = 'pt';
    }
  } else {
    /* ---- point is on ---- */
    if (total === 7) {
      let lostPlace = 0;
      BC_NUMS.forEach((n) => { lostPlace += bcApp.place[n] || 0; bcApp.place[n] = 0; });
      const lostPass = bcApp.passBet;
      const lostOdds = bcApp.oddsBet;
      if (lostPass > 0) losses.push('Pass Line ' + gm(lostPass));
      if (lostOdds > 0) losses.push('Odds ' + gm(lostOdds));
      if (lostPlace > 0) losses.push('Place bets ' + gm(lostPlace));
      resolvedStake += lostPass + lostOdds + lostPlace;
      bcApp.passBet = 0;
      bcApp.oddsBet = 0;
      bcApp.point = null;
      base.push('Seven out!');
      base.push('Puck OFF — next roll is a new come-out.');
      kind = 'lose';
      histCls = 'seven';
    } else if (total === pointBefore) {
      base.push('Point ' + total + ' made!');
      if (bcApp.passBet > 0) addProfit('Pass Line', bcApp.passBet);
      if (bcApp.oddsBet > 0) {
        const profit = Math.round(bcApp.oddsBet * BC_ODDS_PAY[total] * 100) / 100;
        addReturn(bcApp.oddsBet);
        resolvedStake += bcApp.oddsBet;
        addProfit('Odds ' + BC_ODDS_LABEL[total], profit);
        bcApp.oddsBet = 0;
      }
      if ((bcApp.place[total] || 0) > 0) {
        const pw = Math.round(bcApp.place[total] * BC_PLACE_PAY[total].payout * 100) / 100;
        addProfit('Place ' + total, pw);
        bcApp.hitNumber = total;
      }
      bcApp.point = null;
      base.push('Puck OFF — next roll is a new come-out.');
      kind = 'win';
      histCls = 'hit';
    } else if ((bcApp.place[total] || 0) > 0) {
      const pw = Math.round(bcApp.place[total] * BC_PLACE_PAY[total].payout * 100) / 100;
      addProfit('Place ' + total, pw);
      bcApp.hitNumber = total;
      base.push('Roll ' + total + ' — Place ' + total + ' pays!');
      base.push('Point is still ' + pointBefore + '.');
      kind = 'win';
      histCls = 'hit';
    } else {
      base.push('Roll ' + total + '.');
      base.push('Point is still ' + pointBefore + '.');
    }
  }

  /* ---- come bet sitting in the COME box resolves after the roll ---- */
  if (bcApp.comeBet > 0) {
    if (total === 7) {
      addProfit('Come (in box)', bcApp.comeBet);
      addReturn(bcApp.comeBet);
      resolvedStake += bcApp.comeBet;
      bcApp.comeBet = 0;
    } else {
      const cb = bcApp.comeBet;
      bcApp.comePoints[total] = (bcApp.comePoints[total] || 0) + cb;
      bcApp.comeBet = 0;
      base.push('Come bet travels to ' + total + '.');
    }
  }

  /* ---- accounting + display ---- */
  if (winTotal > 0 || returned > 0) bcApp.bankroll += winTotal + returned;
  if ((resolvedStake > 0 || winTotal > 0) && typeof Casino !== 'undefined') {
    Casino.recordResult('craps', Math.round((winTotal + returned - resolvedStake) * 100) / 100);
  }
  bcApp.win = Math.round(winTotal * 100) / 100;
  bcApp.lastRoll = { d1: d1, d2: d2, total: total, cls: histCls };
  bcApp.history.unshift({ total: total, cls: histCls });
  if (bcApp.history.length > 12) bcApp.history.length = 12;

  const parts = base.slice();
  if (wins.length) parts.push(wins.join(' · ') + '.');
  if (losses.length) parts.push('Lost: ' + losses.join(', ') + '.');
  if (kind === 'win' && winTotal <= 0) kind = 'info';
  if (wins.length && kind === 'info' && pointBefore === null && total !== 7) kind = 'win';
  if (pointBefore != null && total === 7) kind = 'lose';
  bcMsg(parts.join(' '), kind);
  if (typeof sfx === 'function') {
    try {
      if (winTotal > 0) sfx('win');
      else if (kind === 'lose') sfx('lose');
      else sfx('tick');
    } catch (e) {}
  }
}

function bcRollDice() {
  if (bcApp.rolling) return;
  bcApp.rolling = true;
  bcApp.win = 0;
  bcApp.hitNumber = null;
  bcApp.lastRoll = null;
  bcApp.message = 'Rolling…';
  bcApp.msgKind = '';
  bcRender();

  const die1El = document.getElementById('bcDie1');
  const die2El = document.getElementById('bcDie2');
  const dome = document.getElementById('bcDome');
  const d1 = 1 + Math.floor(Math.random() * 6);
  const d2 = 1 + Math.floor(Math.random() * 6);

  if (dome) dome.classList.add('is-rolling');
  bcSetDie(die1El, 1 + Math.floor(Math.random() * 6));
  bcSetDie(die2El, 1 + Math.floor(Math.random() * 6));
  if (typeof sfx === 'function') { try { sfx('shuffle'); } catch (e) {} }
  clearInterval(bcApp.spinTimer);
  bcApp.spinTimer = setInterval(() => {
    bcSetDie(die1El, 1 + Math.floor(Math.random() * 6));
    bcSetDie(die2El, 1 + Math.floor(Math.random() * 6));
  }, 70);

  const dur = 950;
  setTimeout(() => {
    clearInterval(bcApp.spinTimer);
    bcApp.spinTimer = null;
    if (dome) dome.classList.remove('is-rolling');
    bcSetDie(die1El, d1);
    bcSetDie(die2El, d2);
    bcResolveRoll(d1, d2);
    bcApp.rolling = false;
    bcRender();
  }, dur);
}

function bcSetMode(mode) {
  const tabs = document.getElementById('crapModeTabs');
  if (tabs) {
    tabs.querySelectorAll('button[data-crap-mode]').forEach((b) => {
      const on = b.dataset.crapMode === mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  const play = document.getElementById('crapPlayPane');
  const lab = document.getElementById('crapLabPane');
  if (play) play.hidden = mode !== 'play';
  if (lab) lab.hidden = mode !== 'lab';
}

function bcInit() {
  bcBuildSpots();
  bcBuildHopPanel();
  bcDecorateDice();
  bcSetHopView(false);
  bcSetDie(document.getElementById('bcDie1'), 1);
  bcSetDie(document.getElementById('bcDie2'), 6);

  const tabs = document.getElementById('crapModeTabs');
  if (tabs) tabs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-crap-mode]');
    if (!b) return;
    bcSetMode(b.dataset.crapMode);
    if (typeof sfx === 'function') { try { sfx('tick'); } catch (err) {} }
  });

  const nums = document.getElementById('bcNumberSpots');
  if (nums) nums.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-spot]');
    if (!b || b.disabled) return;
    if (e.shiftKey || e.altKey) { e.preventDefault(); bcRemoveBet(b.dataset.spot); }
    else bcPlaceBet(b.dataset.spot);
  });
  const passSpot = document.getElementById('bcSpotPass');
  if (passSpot) passSpot.addEventListener('click', (e) => { if (!passSpot.disabled) { if (e.shiftKey || e.altKey) bcRemoveBet('pass'); else bcPlaceBet('pass'); } });
  const oddsSpot = document.getElementById('bcSpotOdds');
  if (oddsSpot) oddsSpot.addEventListener('click', (e) => { if (!oddsSpot.disabled) { if (e.shiftKey || e.altKey) bcRemoveBet('odds'); else bcPlaceBet('odds'); } });
  /* COME, FIELD, Any 7, Any Craps and the four Hardways buttons */
  ['bcSpotCome', 'bcSpotField', 'bcSpotAny7', 'bcSpotAnyCraps', 'bcSpotHard4', 'bcSpotHard6', 'bcSpotHard8', 'bcSpotHard10'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', (e) => { if (!el.disabled) { if (e.shiftKey || e.altKey) bcRemoveBet(el.dataset.spot); else bcPlaceBet(el.dataset.spot); } });
  });
  const felt = document.getElementById('bcFelt');
  if (felt) felt.addEventListener('contextmenu', (e) => {
    const opt = e.target.closest('button[data-hop], button[data-spot]');
    if (!opt || opt.disabled) return;
    e.preventDefault();
    bcRemoveBet(opt.dataset.hop ? 'hop:' + opt.dataset.hop : opt.dataset.spot);
  });

  /* Hardways / Hop bets selector swaps the side-bet panel */
  const hopBtn = document.getElementById('bcSpotHop');
  if (hopBtn) hopBtn.addEventListener('click', () => { if (!hopBtn.disabled) bcSetHopView(true); });
  const hardBtn = document.getElementById('bcHardToggle');
  if (hardBtn) hardBtn.addEventListener('click', () => { if (!hardBtn.disabled && bcApp.hopView) bcSetHopView(false); });
  const hopPanel = document.getElementById('bcHopPanel');
  if (hopPanel) hopPanel.addEventListener('click', (e) => {
    const opt = e.target.closest('button[data-hop]');
    if (!opt || opt.disabled) return;
    if (e.shiftKey || e.altKey) { e.preventDefault(); bcRemoveBet('hop:' + opt.dataset.hop); }
    else bcPlaceBet('hop:' + opt.dataset.hop);
  });

  const chips = document.getElementById('bcChips');
  if (chips) chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-chip]');
    if (!b || b.disabled) return;
    bcApp.chip = +b.dataset.chip;
    if (typeof sfx === 'function') { try { sfx('chip'); } catch (err) {} }
    bcRender();
  });
  const clearBtn = document.getElementById('bcClear');
  if (clearBtn) clearBtn.addEventListener('click', () => { if (!clearBtn.disabled) bcClearBets(); });
  const reloadBtn = document.getElementById('bcReload');
  if (reloadBtn) reloadBtn.addEventListener('click', () => {
    if (bcApp.rolling) return;
    bcApp.bankroll += 500;
    if (typeof Casino !== 'undefined') Casino.noteReload(500);
    if (typeof sfx === 'function') { try { sfx('chip'); } catch (err) {} }
    bcMsg('Reloaded — +$500 to your Vault.', 'info');
    bcRender();
  });
  const rollBtn = document.getElementById('bcRoll');
  if (rollBtn) rollBtn.addEventListener('click', () => bcRollDice());
  const soundBtn = document.getElementById('bcSound');
  if (soundBtn) soundBtn.addEventListener('click', () => {
    if (typeof snd === 'undefined') return;
    snd.on = !snd.on;
    snd.save();
    bcRender();
    if (snd.on && typeof sfx === 'function') { try { sfx('tick'); } catch (err) {} }
  });

  document.addEventListener('keydown', (e) => {
    if (typeof activeTab === 'undefined' || activeTab !== 'craps') return;
    const play = document.getElementById('crapPlayPane');
    if (!play || play.hidden) return;
    if (document.querySelector('.round-modal:not([hidden])')) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
    if (typing) return;
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) {
        const primary = document.getElementById('bcRoll');
        if (e.target && e.target !== primary && e.target.blur) { try { e.target.blur(); } catch (err) {} }
        bcRollDice();
      }
    }
  });

  bcSetMode('play');
  bcRender();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bcInit);
else bcInit();
