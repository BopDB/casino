'use strict';
/* ============================================================
   CountLab — Gambling Math Lab
   Baccarat house-edge calculator + 8-deck shoe simulator
   Crapless bubble craps dice/edge analyzer + roll simulator
   ============================================================ */

function gm(n, digits) {
  const d = digits == null ? (Math.abs(n % 1) > 1e-9 ? 2 : 0) : digits;
  const sign = n < 0 ? '−' : '';
  return sign + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
function gmSigned(n) {
  const v = Math.abs(n) < 0.005 ? 0 : n;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function pct2(x) { return (x * 100 + 1e-9).toFixed(2) + '%'; }
function edgeLabel(edge) {
  if (edge > 0.00005) return 'House edge ' + (edge * 100 + 1e-9).toFixed(2) + '%';
  if (edge < -0.00005) return 'Player edge ' + (-edge * 100 + 1e-9).toFixed(2) + '%';
  return 'Even (0.00%)';
}
function edgeClass(edge) { return edge > 0.00005 ? 'bad' : edge < -0.00005 ? 'good' : 'neutral'; }
function simCell(label, value, sub, cls) {
  return '<div class="sim-cell"><span>' + label + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</b>' +
    (sub ? '<small>' + sub + '</small>' : '') + '</div>';
}
function setSegOn(wrapId, attr, value) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  wrap.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.getAttribute(attr) === String(value)));
}

/* ============================================================
   BACCARAT
   Standard 8-deck punto banco outcome frequencies (ties push P/B).
   ============================================================ */
const BAC_PROB = { player: 0.446247, banker: 0.458597, tie: 0.095156 };
const bac = { comm: 5, tiePay: 8, wager: 10, simBet: 'banker', simHands: 1000 };

function bacStatsFor(bet, commPct, tiePay, wager) {
  const c = commPct / 100, tp = tiePay, w = wager;
  const pP = BAC_PROB.player, pB = BAC_PROB.banker, pT = BAC_PROB.tie;
  const evP = pP - pB;
  const varP = pP * Math.pow(1 - evP, 2) + pB * Math.pow(-1 - evP, 2) + pT * Math.pow(-evP, 2);
  const bw = 1 - c;
  const evB = pB * bw - pP;
  const varB = pB * Math.pow(bw - evB, 2) + pP * Math.pow(-1 - evB, 2) + pT * Math.pow(-evB, 2);
  const evT = pT * tp - (1 - pT);
  const varT = pT * Math.pow(tp - evT, 2) + (1 - pT) * Math.pow(-1 - evT, 2);
  const out = {
    player: { edge: -evP, ev: -evP * w, sd: Math.sqrt(varP) * w, evUnit: evP, win: pP, push: pT, lose: pB },
    banker: { edge: -evB, ev: -evB * w, sd: Math.sqrt(varB) * w, evUnit: evB, win: pB, push: pT, lose: pP, winProfit: bw },
    tie: { edge: -evT, ev: -evT * w, sd: Math.sqrt(varT) * w, evUnit: evT, win: pT, lose: 1 - pT, push: 0 }
  };
  return out;
}

function renderBac() {
  const s = bacStatsFor('', bac.comm, bac.tiePay, bac.wager);
  const pP = BAC_PROB.player, pB = BAC_PROB.banker, pT = BAC_PROB.tie;
  const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setTxt('bacPWin', pct2(pP));
  setTxt('bacBWin', pct2(pB));
  setTxt('bacTie', pct2(pT));
  setTxt('bacBEdge', (s.banker.edge < 0 ? '−' : '') + (Math.abs(s.banker.edge) * 100 + 1e-9).toFixed(2) + '%');
  setTxt('bacPEdge', pct2(s.player.edge));
  setTxt('bacTEdge', pct2(s.tie.edge));
  setTxt('bacSimStake', gm(bac.wager, 0));
  const bp = document.getElementById('bacBarP'), bb = document.getElementById('bacBarB'), bt = document.getElementById('bacBarT');
  if (bp) bp.style.width = (pP * 100).toFixed(2) + '%';
  if (bb) bb.style.width = (pB * 100).toFixed(2) + '%';
  if (bt) bt.style.width = (pT * 100).toFixed(2) + '%';

  const c = bac.comm, bw = (1 - c / 100).toFixed(2);
  const cards = document.getElementById('bacBetCards');
  if (cards) {
    cards.innerHTML =
      '<div class="bet-card"><div class="bc-head"><b>Player</b><span>pays 1:1</span></div>' +
        '<div class="bc-edge ' + edgeClass(s.player.edge) + '">' + edgeLabel(s.player.edge) + '</div>' +
        '<p><b>Win</b> ' + pct2(s.player.win) + ' · <b>Push</b> ' + pct2(s.player.push) + ' · <b>Lose</b> ' + pct2(s.player.lose) + '<br>' +
        'EV per ' + gm(bac.wager, 0) + ' = <b>' + gmSigned(s.player.ev) + '</b> · SD ' + gm(s.player.sd) + '</p>' +
        '<p class="bc-formula">EV = P(win) − P(lose) = ' + pct2(pP) + ' − ' + pct2(pB) + ' = ' + pct2(s.player.evUnit) + '</p></div>' +
      '<div class="bet-card is-focus"><div class="bc-head"><b>Banker</b><span>' + bw + ':1 after ' + c + '% commission</span></div>' +
        '<div class="bc-edge ' + edgeClass(s.banker.edge) + '">' + edgeLabel(s.banker.edge) + '</div>' +
        '<p><b>Win</b> ' + pct2(s.banker.win) + ' · <b>Push</b> ' + pct2(s.banker.push) + ' · <b>Lose</b> ' + pct2(s.banker.lose) + '<br>' +
        'EV per ' + gm(bac.wager, 0) + ' = <b>' + gmSigned(s.banker.ev) + '</b> · SD ' + gm(s.banker.sd) + '</p>' +
        '<p class="bc-formula">EV = ' + pct2(pB) + ' × (1 − ' + c + '%) − ' + pct2(pP) + ' = ' + pct2(s.banker.evUnit) + '</p>' +
        '<span class="bc-tag">' + (c === 0 ? 'No commission = player edge' : c === 5 ? 'Standard commission' : c + '% commission') + '</span></div>' +
      '<div class="bet-card"><div class="bc-head"><b>Tie</b><span>pays ' + bac.tiePay + ':1</span></div>' +
        '<div class="bc-edge ' + edgeClass(s.tie.edge) + '">' + edgeLabel(s.tie.edge) + '</div>' +
        '<p><b>Win</b> ' + pct2(s.tie.win) + ' · <b>Lose</b> ' + pct2(s.tie.lose) + '<br>' +
        'EV per ' + gm(bac.wager, 0) + ' = <b>' + gmSigned(s.tie.ev) + '</b> · SD ' + gm(s.tie.sd) + '</p>' +
        '<p class="bc-formula">EV = ' + pct2(pT) + ' × ' + bac.tiePay + ' − ' + pct2(1 - pT) + ' = ' + pct2(s.tie.evUnit) + '</p></div>';
  }
  const note = document.getElementById('bacCommissionNote');
  if (note) {
    const be = pct2(s.banker.edge).replace('%', ''), pe = pct2(s.player.edge).replace('%', ''), te = pct2(s.tie.edge).replace('%', '');
    if (c === 0) {
      note.innerHTML = '<b>Zero commission flips the edge.</b> With no commission, Banker has a <b>' + pct2(-s.banker.edge).replace('%', '') + '% player edge</b> (45.86% win vs 44.62% lose; ties push) — which is exactly why real baccarat charges commission. At 5% the house takes ' + be + '%.';
    } else if (c === 5) {
      note.innerHTML = '<b>Standard 5% commission.</b> A $100 Banker win returns $95 profit. EV = 45.86% × 0.95 − 44.62% = <b>−1.06%</b> (house edge ' + be + '%). Even at 5% the Banker bet is the lowest-edge bet in the game.';
    } else {
      note.innerHTML = '<b>' + c + '% commission.</b> Banker house edge: <b>' + be + '%</b> · Player: ' + pe + '% · Tie (' + bac.tiePay + ':1): ' + te + '%. Commission is normally rounded down to 25¢ per $5 wagered, which nudges the real edge slightly.';
    }
  }
}

function bacShuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function bacMakeShoe() {
  const s = [];
  for (let d = 0; d < 8; d++) {
    for (let v = 1; v <= 9; v++) for (let k = 0; k < 4; k++) s.push(v);
    for (let k = 0; k < 16; k++) s.push(0);
  }
  return bacShuffle(s);
}

function runBacSim() {
  const stake = bac.wager, comm = bac.comm / 100, tp = bac.tiePay, bet = bac.simBet, hands = bac.simHands;
  let shoe = bacMakeShoe(), idx = 0, shoes = 1;
  const draw = () => {
    if (shoe.length - idx < 12) { shoe = bacMakeShoe(); idx = 0; shoes++; }
    return shoe[idx++];
  };
  let net = 0, peak = 0, maxDD = 0, win = 0, lose = 0, push = 0, loseStreak = 0, maxLose = 0;
  for (let h = 0; h < hands; h++) {
    const p1 = draw(), p2 = draw(), b1 = draw(), b2 = draw();
    let pv = (p1 + p2) % 10, bv = (b1 + b2) % 10;
    let outcome;
    if (pv >= 8 || bv >= 8) {
      outcome = pv > bv ? 'player' : bv > pv ? 'banker' : 'tie';
    } else {
      let p3 = null;
      if (pv <= 5) { p3 = draw(); pv = (pv + p3) % 10; }
      let drawB;
      if (p3 === null) drawB = bv <= 5;
      else if (bv <= 2) drawB = true;
      else if (bv === 3) drawB = p3 !== 8;
      else if (bv === 4) drawB = p3 >= 2 && p3 <= 7;
      else if (bv === 5) drawB = p3 >= 4 && p3 <= 7;
      else if (bv === 6) drawB = p3 === 6 || p3 === 7;
      else drawB = false;
      if (drawB) { bv = (bv + draw()) % 10; }
      outcome = pv > bv ? 'player' : bv > pv ? 'banker' : 'tie';
    }
    let delta;
    if (bet === 'player') delta = outcome === 'player' ? stake : outcome === 'banker' ? -stake : 0;
    else if (bet === 'banker') delta = outcome === 'banker' ? stake * (1 - comm) : outcome === 'player' ? -stake : 0;
    else delta = outcome === 'tie' ? stake * tp : -stake;
    net += delta;
    if (delta > 0) { win++; loseStreak = 0; }
    else if (delta < 0) { lose++; loseStreak++; if (loseStreak > maxLose) maxLose = loseStreak; }
    else push++;
    if (net > peak) peak = net;
    const dd = peak - net;
    if (dd > maxDD) maxDD = dd;
  }
  const s = bacStatsFor(bet, bac.comm, bac.tiePay, stake);
  const theo = bet === 'player' ? s.player.edge : bet === 'banker' ? s.banker.edge : s.tie.edge;
  return { hands, shoes, net, maxDD, win, lose, push, maxLose, realized: -(net / (hands * stake)) * 100, theo: theo * 100 };
}

function renderBacSim(r) {
  const box = document.getElementById('bacSimResults');
  if (!box) return;
  const netCls = r.net > 0.005 ? 'pos' : r.net < -0.005 ? 'neg' : '';
  box.innerHTML =
    simCell('Net result', gmSigned(r.net), r.hands.toLocaleString() + ' hands · ' + r.shoes + ' shoe' + (r.shoes === 1 ? '' : 's'), netCls) +
    simCell('Realized house edge', r.realized.toFixed(2) + '%', r.realized >= 0 ? 'house won this run' : 'player won this sample', r.realized >= 0 ? 'neg' : 'pos') +
    simCell('Theoretical edge', r.theo.toFixed(2) + '%', 'long-run expectation') +
    simCell('Max drawdown', gm(r.maxDD, 2), 'from peak bankroll') +
    simCell('Resolutions', r.win + ' W · ' + r.push + ' P · ' + r.lose + ' L', 'pushes return the stake') +
    simCell('Worst losing streak', String(r.maxLose), 'consecutive losing hands');
}

function bacClearSim(msg) {
  const box = document.getElementById('bacSimResults');
  if (box) box.innerHTML = '';
  const st = document.getElementById('bacSimStatus');
  if (st) st.textContent = msg || 'Ready.';
}

/* ============================================================
   CRAPLESS BUBBLE CRAPS
   ============================================================ */
const DICE_WAYS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
const CRAP_PLACE = {
  '2': { label: 'Place 2 / 12', ways: 1, payout: 11 / 2, payoutLabel: '11:2', trueLabel: '6:1' },
  '3': { label: 'Place 3 / 11', ways: 2, payout: 11 / 4, payoutLabel: '11:4', trueLabel: '3:1' },
  '4': { label: 'Place 4 / 10', ways: 3, payout: 9 / 5, payoutLabel: '9:5', trueLabel: '2:1' },
  '5': { label: 'Place 5 / 9', ways: 4, payout: 7 / 5, payoutLabel: '7:5', trueLabel: '3:2' },
  '6': { label: 'Place 6 / 8', ways: 5, payout: 7 / 6, payoutLabel: '7:6', trueLabel: '6:5' }
};
const crap = { bet: 'pass', stake: 10, simBet: 'pass', cycles: 200 };

function crapPassStats(mode) {
  if (mode === 'stdpass') {
    let win = 8 / 36, lose = 4 / 36;
    [3, 3, 4, 4, 5, 5].forEach((w) => {
      win += (w / 36) * (w / (w + 6));
      lose += (w / 36) * (6 / (w + 6));
    });
    const ev = win - lose;
    return { win, lose, ev, edge: -ev, payout: 1, payoutLabel: '1:1', variance: win * Math.pow(1 - ev, 2) + lose * Math.pow(-1 - ev, 2) };
  }
  let win = 6 / 36, lose = 0;
  [1, 1, 2, 2, 3, 3, 4, 4, 5, 5].forEach((w) => {
    win += (w / 36) * (w / (w + 6));
    lose += (w / 36) * (6 / (w + 6));
  });
  const ev = win - lose;
  return { win, lose, ev, edge: -ev, payout: 1, payoutLabel: '1:1', variance: win * Math.pow(1 - ev, 2) + lose * Math.pow(-1 - ev, 2) };
}

function crapBetStats(key, stake) {
  if (key === 'pass' || key === 'stdpass') {
    const s = crapPassStats(key);
    return {
      key, label: key === 'pass' ? 'Crapless pass line' : 'Standard pass line',
      isPass: true, mode: key, payoutLabel: '1:1', winProb: s.win, loseProb: s.lose,
      edge: s.edge, ev: -s.edge * stake, sd: Math.sqrt(s.variance) * stake,
      trueLabel: '1:1', payout: 1
    };
  }
  const d = CRAP_PLACE[key];
  const p = d.ways / (d.ways + 6);
  const evUnit = p * d.payout - (1 - p);
  const variance = p * Math.pow(d.payout - evUnit, 2) + (1 - p) * Math.pow(-1 - evUnit, 2);
  return {
    key, label: d.label, isPass: false, ways: d.ways, payout: d.payout, payoutLabel: d.payoutLabel, trueLabel: d.trueLabel,
    winProb: p, loseProb: 1 - p, edge: -evUnit, ev: -evUnit * stake, sd: Math.sqrt(variance) * stake
  };
}

function renderCrapDice() {
  const el = document.getElementById('crapDice');
  if (!el) return;
  let html = '';
  for (let s = 2; s <= 12; s++) {
    const w = DICE_WAYS[s];
    const pct = (w / 36 * 100).toFixed(1);
    const barW = Math.round(w / 6 * 100);
    html += '<div class="die-cell' + (s === 7 ? ' is-seven' : '') + '" title="' + s + ': ' + w + ' of 36 ways">' +
      '<b>' + s + '</b><span>' + pct + '%</span><span>' + w + '/36</span>' +
      '<div class="dbar" style="width:' + barW + '%"></div></div>';
  }
  el.innerHTML = html;
}

function renderCraps() {
  const pass = crapPassStats('pass');
  const std = crapPassStats('stdpass');
  const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setTxt('crapPassEdge', pct2(pass.edge));
  setTxt('crapStdEdge', pct2(std.edge));
  setTxt('crapPassWin', pct2(pass.win));
  setTxt('crapSimStake', gm(crap.stake, 0));
  const s = crapBetStats(crap.bet, crap.stake);
  const cards = document.getElementById('crapBetCards');
  if (cards) {
    let detail;
    if (s.isPass) {
      detail = '<b>Win</b> ' + pct2(s.winProb) + ' · <b>Lose</b> ' + pct2(s.loseProb) + ' · pays 1:1<br>' +
        'EV per ' + gm(crap.stake, 0) + ' = <b>' + gmSigned(s.ev) + '</b> · SD ' + gm(s.sd);
      if (s.mode === 'pass') {
        detail += '<br><span class="bc-formula">Win = 7 on come-out (6/36) + each point made before 7: 2/12 (1 way), 3/11 (2), 4/10 (3), 5/9 (4), 6/8 (5)</span>';
      } else {
        detail += '<br><span class="bc-formula">Win = 7 or 11 on come-out (8/36) + points 4, 5, 6, 8, 9, 10 made before 7; 2, 3, 12 lose on come-out</span>';
      }
    } else {
      detail = '<b>Hit before 7</b> ' + pct2(s.winProb) + ' · true odds ' + s.trueLabel + ' · pays ' + s.payoutLabel + '<br>' +
        'EV per ' + gm(crap.stake, 0) + ' = <b>' + gmSigned(s.ev) + '</b> · SD ' + gm(s.sd) + '<br>' +
        '<span class="bc-formula">Win chance = ' + s.ways + ' / (' + s.ways + ' + 6) = ' + pct2(s.winProb) + ' · fair payout = 6:' + s.ways + ' = ' + s.trueLabel + ' · offered ' + s.payoutLabel + '</span>';
    }
    cards.innerHTML =
      '<div class="bet-card is-focus"><div class="bc-head"><b>' + s.label + '</b><span>' + (s.isPass ? 'pays 1:1' : 'pays ' + s.payoutLabel + ' · true ' + s.trueLabel) + '</span></div>' +
        '<div class="bc-edge ' + edgeClass(s.edge) + '">' + edgeLabel(s.edge) + '</div>' +
        '<p>' + detail + '</p></div>';
  }
  const note = document.getElementById('crapNote');
  if (note) {
    if (crap.bet === 'pass') {
      note.innerHTML = '<b>Crapless pass line.</b> Come-out 7 wins, but 2, 3, 11 and 12 all become points instead of craps losses / an 11 win. That adds points that are hard to make (2 and 12 are 6:1 against; 3 and 11 are 3:1 against) and pushes the house edge to <b>' + pct2(pass.edge) + '</b> — ' + ((pass.edge - std.edge) * 100).toFixed(2) + ' points worse than the standard pass line (' + pct2(std.edge) + '). Taking or laying odds is fair (0%), but it does not reduce the base edge.';
    } else if (crap.bet === 'stdpass') {
      note.innerHTML = '<b>Standard pass line.</b> Come-out 7 or 11 wins; 2, 3 and 12 lose; 4, 5, 6, 8, 9 and 10 become points that must repeat before 7. House edge <b>' + pct2(std.edge) + '</b> — the benchmark against which crapless craps loses by nearly 4 points.';
    } else {
      const d = CRAP_PLACE[crap.bet];
      note.innerHTML = '<b>' + d.label + '.</b> True odds are <b>' + d.trueLabel + '</b> (fair payout 6:' + d.ways + '), but the casino pays <b>' + d.payoutLabel + '</b>. That gap produces a <b>' + pct2(s.edge) + '</b> house edge — ' + (s.edge < 0.02 ? 'the least costly place bet on a crapless layout.' : s.edge > 0.06 ? 'one of the worst bets on the layout.' : 'a mid-range crapless place bet.');
    }
  }
}

function crapRoll() {
  const a = 1 + Math.floor(Math.random() * 6);
  const b = 1 + Math.floor(Math.random() * 6);
  return a + b;
}

function runCrapSim() {
  const stake = crap.stake, cycles = crap.cycles, bet = crap.simBet;
  const isPass = bet === 'pass' || bet === 'stdpass';
  const place = isPass ? null : CRAP_PLACE[bet];
  let net = 0, peak = 0, maxDD = 0, win = 0, lose = 0, loseStreak = 0, maxLose = 0, rolls = 0;
  for (let c = 0; c < cycles; c++) {
    let delta = 0;
    if (isPass) {
      let point = 0;
      for (;;) {
        const r = crapRoll();
        rolls++;
        if (!point) {
          if (r === 7) { delta = stake; break; }
          if (bet === 'stdpass') {
            if (r === 11) { delta = stake; break; }
            if (r === 2 || r === 3 || r === 12) { delta = -stake; break; }
          }
          point = r;
        } else {
          if (r === point) { delta = stake; break; }
          if (r === 7) { delta = -stake; break; }
        }
      }
    } else {
      const target = +bet;
      for (;;) {
        const r = crapRoll();
        rolls++;
        if (r === target) { delta = stake * place.payout; break; }
        if (r === 7) { delta = -stake; break; }
      }
    }
    net += delta;
    if (delta > 0) { win++; loseStreak = 0; }
    else { lose++; loseStreak++; if (loseStreak > maxLose) maxLose = loseStreak; }
    if (net > peak) peak = net;
    const dd = peak - net;
    if (dd > maxDD) maxDD = dd;
  }
  const stat = crapBetStats(bet, stake);
  return { cycles, rolls, net, maxDD, win, lose, maxLose, realized: -(net / (cycles * stake)) * 100, theo: stat.edge * 100 };
}

function renderCrapSim(r) {
  const box = document.getElementById('crapSimResults');
  if (!box) return;
  const netCls = r.net > 0.005 ? 'pos' : r.net < -0.005 ? 'neg' : '';
  box.innerHTML =
    simCell('Net result', gmSigned(r.net), r.cycles.toLocaleString() + ' cycles · ' + r.rolls.toLocaleString() + ' dice rolls', netCls) +
    simCell('Realized house edge', r.realized.toFixed(2) + '%', r.realized >= 0 ? 'house won this run' : 'player won this sample', r.realized >= 0 ? 'neg' : 'pos') +
    simCell('Theoretical edge', r.theo.toFixed(2) + '%', 'long-run expectation') +
    simCell('Max drawdown', gm(r.maxDD, 2), 'from peak bankroll') +
    simCell('Resolved', r.win + ' W · ' + r.lose + ' L', 'each cycle resolves win or loss') +
    simCell('Worst losing streak', String(r.maxLose), 'consecutive losing cycles');
}

function crapClearSim(msg) {
  const box = document.getElementById('crapSimResults');
  if (box) box.innerHTML = '';
  const st = document.getElementById('crapSimStatus');
  if (st) st.textContent = msg || 'Ready.';
}

/* ============================================================
   WIRING
   ============================================================ */
function initGamblingGames() {
  /* Baccarat controls */
  const bc = document.getElementById('bacCommCtl');
  if (bc) bc.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-comm]');
    if (!b) return;
    bac.comm = +b.dataset.comm;
    setSegOn('bacCommCtl', 'data-comm', bac.comm);
    renderBac(); bacClearSim('Commission changed — run the simulation again.');
  });
  const bt = document.getElementById('bacTieCtl');
  if (bt) bt.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tie]');
    if (!b) return;
    bac.tiePay = +b.dataset.tie;
    setSegOn('bacTieCtl', 'data-tie', bac.tiePay);
    renderBac(); bacClearSim('Tie payout changed — run the simulation again.');
  });
  const bw = document.getElementById('bacBetCtl');
  if (bw) bw.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-bet]');
    if (!b) return;
    bac.wager = +b.dataset.bet;
    setSegOn('bacBetCtl', 'data-bet', bac.wager);
    renderBac(); bacClearSim('Wager changed — run the simulation again.');
  });
  const bsb = document.getElementById('bacSimBetCtl');
  if (bsb) bsb.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-sim-bet]');
    if (!b) return;
    bac.simBet = b.dataset.simBet;
    setSegOn('bacSimBetCtl', 'data-sim-bet', bac.simBet);
    bacClearSim('Bet changed — run the simulation again.');
  });
  const bsh = document.getElementById('bacSimHandsCtl');
  if (bsh) bsh.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-hands]');
    if (!b) return;
    bac.simHands = +b.dataset.hands;
    setSegOn('bacSimHandsCtl', 'data-hands', bac.simHands);
    bacClearSim('Hands changed — run the simulation again.');
  });
  const bacRun = document.getElementById('bacSimRun');
  if (bacRun) bacRun.addEventListener('click', () => {
    bacRun.disabled = true;
    const st = document.getElementById('bacSimStatus');
    if (st) st.textContent = 'Simulating ' + bac.simHands.toLocaleString() + ' hands…';
    setTimeout(() => {
      try {
        const r = runBacSim();
        renderBacSim(r);
        if (st) st.textContent = 'Done — ' + r.hands.toLocaleString() + ' hands across ' + r.shoes + ' shoes.';
      } catch (err) {
        if (st) st.textContent = 'Simulation error: ' + (err.message || err);
      }
      bacRun.disabled = false;
    }, 20);
  });

  /* Craps controls */
  renderCrapDice();
  const cb = document.getElementById('crapBetCtl');
  if (cb) cb.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cbet]');
    if (!b) return;
    crap.bet = b.dataset.cbet;
    setSegOn('crapBetCtl', 'data-cbet', crap.bet);
    renderCraps();
  });
  const cs = document.getElementById('crapStakeCtl');
  if (cs) cs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cstake]');
    if (!b) return;
    crap.stake = +b.dataset.cstake;
    setSegOn('crapStakeCtl', 'data-cstake', crap.stake);
    renderCraps(); crapClearSim('Wager changed — roll again.');
  });
  const csb = document.getElementById('crapSimBetCtl');
  if (csb) csb.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-csim]');
    if (!b) return;
    crap.simBet = b.dataset.csim;
    setSegOn('crapSimBetCtl', 'data-csim', crap.simBet);
    crapClearSim('Bet changed — roll again.');
  });
  const ccy = document.getElementById('crapCyclesCtl');
  if (ccy) ccy.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cycles]');
    if (!b) return;
    crap.cycles = +b.dataset.cycles;
    setSegOn('crapCyclesCtl', 'data-cycles', crap.cycles);
    crapClearSim('Cycles changed — roll again.');
  });
  const crapRun = document.getElementById('crapSimRun');
  if (crapRun) crapRun.addEventListener('click', () => {
    crapRun.disabled = true;
    const st = document.getElementById('crapSimStatus');
    if (st) st.textContent = 'Rolling…';
    setTimeout(() => {
      try {
        const r = runCrapSim();
        renderCrapSim(r);
        if (st) st.textContent = 'Done — ' + r.cycles.toLocaleString() + ' cycles · ' + r.rolls.toLocaleString() + ' dice rolls.';
      } catch (err) {
        if (st) st.textContent = 'Simulation error: ' + (err.message || err);
      }
      crapRun.disabled = false;
    }, 20);
  });

  renderBac();
  renderCraps();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initGamblingGames);
else initGamblingGames();
