'use strict';
/* ============================================================
   CountLab - simple odds labs
   Baccarat house-edge calculator + 8-deck shoe simulator
   Crapless bubble craps bet explorer + roll simulator
   ============================================================ */

function gm(n, digits) {
  const d = digits == null ? (Math.abs(n % 1) > 1e-9 ? 2 : 0) : digits;
  const sign = n < 0 ? '-' : '';
  return sign + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
function gmSigned(n) {
  const v = Math.abs(n) < 0.005 ? 0 : n;
  return (v > 0 ? '+' : v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function pct2(x) { return (Math.abs(x) < 1e-9 ? 0 : x * 100 + (x >= 0 ? 1e-9 : -1e-9)).toFixed(2) + '%'; }
function simCell(label, value, sub, cls) {
  return '<div class="sim-cell"><span>' + label + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</b>' +
    (sub ? '<small>' + sub + '</small>' : '') + '</div>';
}
function setSegOn(wrapId, attr, value) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  wrap.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.getAttribute(attr) === String(value)));
}
function setLabTab(tabsId, attr, paneAttr, value) {
  setSegOn(tabsId, attr, value);
  document.querySelectorAll('[' + paneAttr + ']').forEach((p) => { p.hidden = p.getAttribute(paneAttr) !== value; });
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
  return {
    player: { edge: -evP, ev: evP * w, sd: Math.sqrt(varP) * w, evUnit: evP, win: pP, push: pT, lose: pB },
    banker: { edge: -evB, ev: evB * w, sd: Math.sqrt(varB) * w, evUnit: evB, win: pB, push: pT, lose: pP, winProfit: bw },
    tie: { edge: -evT, ev: evT * w, sd: Math.sqrt(varT) * w, evUnit: evT, win: pT, lose: 1 - pT, push: 0 }
  };
}

function renderBac() {
  const s = bacStatsFor('', bac.comm, bac.tiePay, bac.wager);
  const pP = BAC_PROB.player, pB = BAC_PROB.banker, pT = BAC_PROB.tie;
  const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setTxt('bacSimStake', gm(bac.wager, 0));

  const grid = document.getElementById('bacBetGrid');
  if (grid) {
    const bw = Math.round((1 - bac.comm / 100) * 100) / 100;
    const bets = [
      { key: 'player', name: 'Player', pay: 'Pays 1:1', st: s.player, win: pP, push: pT, lose: pB },
      { key: 'banker', name: 'Banker', pay: (bac.comm === 0 ? 'No commission' : 'Pays ' + bw + ':1 after ' + bac.comm + '% commission'), st: s.banker, win: pB, push: pT, lose: pP },
      { key: 'tie', name: 'Tie', pay: 'Pays ' + bac.tiePay + ':1', st: s.tie, win: pT, push: 0, lose: 1 - pT }
    ];
    let bestKey = bets[0].key;
    bets.forEach((b) => { if (b.st.edge < bets.find((x) => x.key === bestKey).st.edge) bestKey = b.key; });
    grid.innerHTML = bets.map((b) => {
      const playerEdge = b.st.edge < -0.00005;
      const tone = playerEdge ? 'pos' : b.st.edge < 0.02 ? 'good' : b.st.edge < 0.10 ? 'mid' : 'bad';
      const sub = b.key === 'tie'
        ? 'Win ' + pct2(b.win) + ' · Lose ' + pct2(b.lose)
        : 'Win ' + pct2(b.win) + ' · Push ' + pct2(b.push) + ' · Lose ' + pct2(b.lose);
      return '<div class="lab-bet' + (b.key === bestKey ? ' is-best' : '') + '">' +
        (b.key === bestKey ? '<span class="lab-best-tag">Lowest edge</span>' : '') +
        '<div class="lab-bet-head"><b>' + b.name + '</b><span>' + b.pay + '</span></div>' +
        '<div class="lab-bet-edge ' + tone + '"><small>' + (playerEdge ? 'Player edge' : 'House edge') + '</small>' + pct2(b.st.edge) + '</div>' +
        '<div class="lab-bet-sub">' + sub + '</div>' +
        '<div class="lab-bet-ev">Expected ' + gmSigned(b.st.ev) + ' per ' + gm(bac.wager, 0) + ' bet</div>' +
      '</div>';
    }).join('');
  }

  const note = document.getElementById('bacCommissionNote');
  if (note) {
    const be = pct2(s.banker.edge), te = pct2(s.tie.edge);
    let txt;
    if (bac.comm === 0) txt = '<b>No commission:</b> Banker flips to a +' + be + ' player edge — that is exactly why real tables charge 5%.';
    else if (bac.comm === 5) txt = '<b>Standard 5% commission:</b> Banker is the best bet at ' + be + ' house edge. A ' + gm(bac.wager, 0) + ' Banker win pays ' + gm(bac.wager * 0.95, 2) + ' profit.';
    else txt = '<b>' + bac.comm + '% commission:</b> Banker house edge is ' + be + '.';
    if (bac.tiePay !== 8) txt += ' Tie at ' + bac.tiePay + ':1 carries a ' + te + ' house edge.';
    note.innerHTML = txt;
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
  let net = 0, peak = 0, maxDD = 0, win = 0, lose = 0, push = 0;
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
      if (drawB) bv = (bv + draw()) % 10;
      outcome = pv > bv ? 'player' : bv > pv ? 'banker' : 'tie';
    }
    let delta;
    if (bet === 'player') delta = outcome === 'player' ? stake : outcome === 'banker' ? -stake : 0;
    else if (bet === 'banker') delta = outcome === 'banker' ? stake * (1 - comm) : outcome === 'player' ? -stake : 0;
    else delta = outcome === 'tie' ? stake * tp : -stake;
    net += delta;
    if (delta > 0) win++;
    else if (delta < 0) lose++;
    else push++;
    if (net > peak) peak = net;
    const dd = peak - net;
    if (dd > maxDD) maxDD = dd;
  }
  const s = bacStatsFor(bet, bac.comm, bac.tiePay, stake);
  const theo = bet === 'player' ? s.player.edge : bet === 'banker' ? s.banker.edge : s.tie.edge;
  return { hands, shoes, net, maxDD, win, lose, push, realized: -(net / (hands * stake)) * 100, theo: theo * 100 };
}

function renderBacSim(r) {
  const box = document.getElementById('bacSimResults');
  if (!box) return;
  const netCls = r.net > 0.005 ? 'pos' : r.net < -0.005 ? 'neg' : '';
  const diff = r.realized - r.theo;
  box.innerHTML =
    simCell('Net result', gmSigned(r.net), r.hands.toLocaleString() + ' hands · ' + r.shoes + ' shoe' + (r.shoes === 1 ? '' : 's'), netCls) +
    simCell('Realized house edge', r.realized.toFixed(2) + '%', Math.abs(diff) < 0.1 ? 'right on theory' : diff > 0 ? 'house ran hot this run' : 'player ran lucky this run', r.realized >= 0 ? 'neg' : 'pos') +
    simCell('Theoretical edge', r.theo.toFixed(2) + '%', 'long-run average') +
    simCell('Max drawdown', gm(r.maxDD, 2), 'worst dip from a peak');
}

function bacClearSim(msg) {
  const box = document.getElementById('bacSimResults');
  if (box) box.innerHTML = '';
  const st = document.getElementById('bacSimStatus');
  if (st) st.textContent = msg || 'Run the simulation to see a result.';
}

/* ============================================================
   CRAPLESS BUBBLE CRAPS
   ============================================================ */
const CRAP_PLACE = {
  '2': { ways: 1, payout: 11 / 2, payoutLabel: '11:2', trueLabel: '6:1' },
  '3': { ways: 2, payout: 11 / 4, payoutLabel: '11:4', trueLabel: '3:1' },
  '4': { ways: 3, payout: 9 / 5, payoutLabel: '9:5', trueLabel: '2:1' },
  '5': { ways: 4, payout: 7 / 5, payoutLabel: '7:5', trueLabel: '3:2' },
  '6': { ways: 5, payout: 7 / 6, payoutLabel: '7:6', trueLabel: '6:5' }
};
const crap = { bet: 'pass', stake: 10, simBet: 'pass', cycles: 200 };

const CRAP_ORDER = ['odds', 'stdpass', '6', '5', 'pass', 'field', '3', '4', '2', 'hard6', 'hard4', 'anycraps', 'hopEasy', 'hopHard', 'any7'];
const CRAP_SIM_ORDER = ['pass', 'stdpass', '6', '5', '4', '3', '2', 'hard6', 'hard4', 'field', 'any7', 'anycraps', 'hopEasy', 'hopHard'];
const CRAP_TEXT = {
  odds: { name: 'Odds (true odds)', note: 'Paid at true odds, so the house edge is 0%. You need a Pass Line bet and a point on before you can take Odds.' },
  stdpass: { name: 'Standard pass line', note: '7 or 11 wins on the come-out; 2, 3 and 12 lose. The classic benchmark at 1.41% — 4 points cheaper than crapless.' },
  '6': { name: 'Place 6 / 8', note: 'Pays 7:6 but true odds are 6:5. That small gap is the 1.52% edge — the best crapless place bet.' },
  '5': { name: 'Place 5 / 9', note: 'Pays 7:5 but true odds are 3:2, giving a 4.00% house edge.' },
  pass: { name: 'Crapless pass line', note: '7 wins on the come-out, but 2, 3, 11 and 12 all become points. Those hard-to-make points push the edge to 5.38%.' },
  field: { name: 'Field (one roll)', note: 'One roll. 2 and 12 pay 2:1, while 3, 4, 9, 10 and 11 pay 1:1. Rolling 5, 6, 7 or 8 loses.' },
  '3': { name: 'Place 3 / 11', note: 'Pays 11:4 but true odds are 3:1, giving a 6.25% house edge.' },
  '4': { name: 'Place 4 / 10', note: 'Pays 9:5 but true odds are 2:1, giving a 6.67% house edge.' },
  '2': { name: 'Place 2 / 12', note: 'Pays 11:2 but true odds are 6:1, giving a 7.14% edge — the worst place bet on the layout.' },
  hard6: { name: 'Hard 6 / 8', note: 'Wins on 3+3 (or 4+4) before 7 or an easy way. True odds need 10:1; it pays 9:1, a 9.09% edge.' },
  hard4: { name: 'Hard 4 / 10', note: 'Wins on 2+2 (or 5+5) before 7 or an easy way. True odds need 8:1; it pays 7:1, an 11.11% edge.' },
  anycraps: { name: 'Any craps (one roll)', note: 'One roll on 2, 3 or 12. True odds are 8:1; it pays 7:1, an 11.11% edge.' },
  hopEasy: { name: 'Easy hop (one roll)', note: 'One roll on an exact non-double pair like 2 + 4 (either order). True odds are 17:1; it pays 15:1, an 11.11% edge.' },
  hopHard: { name: 'Hard hop (one roll)', note: 'One roll on an exact double like 3 + 3. True odds are 35:1; it pays 30:1, a 13.89% edge.' },
  any7: { name: 'Any 7 (one roll)', note: 'One roll on 7. True odds are 5:1; it pays 4:1, a 16.67% house edge.' }
};
const CRAP_SIMPLE = {
  hard4: { win: 1 / 9, pay: 7, payoutLabel: '7:1', trueLabel: '8:1', kind: 'hard' },
  hard6: { win: 1 / 11, pay: 9, payoutLabel: '9:1', trueLabel: '10:1', kind: 'hard' },
  any7: { win: 6 / 36, pay: 4, payoutLabel: '4:1', trueLabel: '5:1', kind: 'roll' },
  anycraps: { win: 4 / 36, pay: 7, payoutLabel: '7:1', trueLabel: '8:1', kind: 'roll' },
  hopEasy: { win: 2 / 36, pay: 15, payoutLabel: '15:1', trueLabel: '17:1', kind: 'roll' },
  hopHard: { win: 1 / 36, pay: 30, payoutLabel: '30:1', trueLabel: '35:1', kind: 'roll' }
};

function crapPassStats(mode) {
  if (mode === 'stdpass') {
    let win = 8 / 36, lose = 4 / 36;
    [3, 3, 4, 4, 5, 5].forEach((w) => {
      win += (w / 36) * (w / (w + 6));
      lose += (w / 36) * (6 / (w + 6));
    });
    const ev = win - lose;
    return { win, lose, ev, edge: -ev, variance: win * Math.pow(1 - ev, 2) + lose * Math.pow(-1 - ev, 2) };
  }
  let win = 6 / 36, lose = 0;
  [1, 1, 2, 2, 3, 3, 4, 4, 5, 5].forEach((w) => {
    win += (w / 36) * (w / (w + 6));
    lose += (w / 36) * (6 / (w + 6));
  });
  const ev = win - lose;
  return { win, lose, ev, edge: -ev, variance: win * Math.pow(1 - ev, 2) + lose * Math.pow(-1 - ev, 2) };
}

function crapBetStats(key, stake) {
  const txt = CRAP_TEXT[key];
  if (!txt) return null;
  if (key === 'odds') return { key, label: txt.name, kind: 'odds', edge: 0, ev: 0, winProb: null, payoutLabel: 'True odds', trueLabel: 'True odds', note: txt.note };
  if (key === 'pass' || key === 'stdpass') {
    const s = crapPassStats(key);
    return { key, label: txt.name, kind: 'pass', edge: s.edge, ev: -s.edge * stake, winProb: s.win, payoutLabel: '1:1', trueLabel: '1:1', note: txt.note };
  }
  if (CRAP_PLACE[key]) {
    const d = CRAP_PLACE[key];
    const p = d.ways / (d.ways + 6);
    const evUnit = p * d.payout - (1 - p);
    return { key, label: txt.name, kind: 'place', ways: d.ways, edge: -evUnit, ev: evUnit * stake, winProb: p, payoutLabel: d.payoutLabel, trueLabel: d.trueLabel, note: txt.note };
  }
  if (key === 'field') {
    const evUnit = (2 * 2 + 14 * 1 - 20) / 36;
    return { key, label: txt.name, kind: 'roll', edge: -evUnit, ev: evUnit * stake, winProb: 16 / 36, payoutLabel: '2:1 or 1:1', trueLabel: 'varies', note: txt.note };
  }
  const d = CRAP_SIMPLE[key];
  if (d) {
    const evUnit = d.win * d.pay - (1 - d.win);
    return { key, label: txt.name, kind: d.kind, edge: -evUnit, ev: evUnit * stake, winProb: d.win, payoutLabel: d.payoutLabel, trueLabel: d.trueLabel, note: txt.note };
  }
  return null;
}

function crapFact(label, value, sub) {
  return '<div class="crap-fact"><span>' + label + '</span><b>' + value + '</b><small>' + sub + '</small></div>';
}
function crapFactsHTML(s) {
  if (s.key === 'odds') {
    return crapFact('House edge', '0.00%', 'fair payout') +
      crapFact('Point 4 / 10', '2:1', 'true odds') +
      crapFact('Point 5 / 9', '3:2', 'Point 6 / 8: 6:5');
  }
  if (s.key === 'field') {
    return crapFact('Win chance', pct2(s.winProb), '16 of 36 rolls') +
      crapFact('Pays', '2:1 or 1:1', '2 or 12 pay 2:1') +
      crapFact('Loses on', '5, 6, 7, 8', '20 of 36 rolls');
  }
  if (s.kind === 'pass') {
    return crapFact('Win chance', pct2(s.winProb), 'comes out ahead 47% of the time') +
      crapFact('Pays', '1:1', 'stake stays up on a win') +
      crapFact('Resolves', '7 or point', 'can take several rolls');
  }
  if (s.kind === 'place') {
    return crapFact('Win chance', pct2(s.winProb), s.ways + ' ways vs 6 ways to roll 7') +
      crapFact('Casino pays', s.payoutLabel, 'true odds ' + s.trueLabel) +
      crapFact('House edge', pct2(s.edge), 'lower is better');
  }
  if (s.kind === 'hard') {
    return crapFact('Win chance', pct2(s.winProb), s.key === 'hard6' ? 'hard 6 before 7 or easy 6' : 'hard 4 before 7 or easy 4') +
      crapFact('Casino pays', s.payoutLabel, 'true odds ' + s.trueLabel) +
      crapFact('Resolves', 'hard, easy or 7', 'other rolls wait');
  }
  const waysTxt = s.key === 'hopEasy' ? '2 of 36 rolls' : s.key === 'hopHard' ? '1 of 36 rolls' : s.key === 'any7' ? '6 of 36 rolls' : '4 of 36 rolls';
  return crapFact('Win chance', pct2(s.winProb), waysTxt) +
    crapFact('Casino pays', s.payoutLabel, 'true odds ' + s.trueLabel) +
    crapFact('Resolves', 'next roll', 'win or lose once');
}

function buildCrapControls() {
  const groups = [
    { label: 'Low edge (under 2%)', test: (e) => e <= 0.02 },
    { label: 'Mid edge (4% – 9%)', test: (e) => e > 0.02 && e <= 0.10 },
    { label: 'High edge (avoid)', test: (e) => e > 0.10 }
  ];
  const optionsFor = (order) => {
    let html = '';
    groups.forEach((g) => {
      const items = order.map((k) => crapBetStats(k, 10)).filter((s) => s && g.test(s.edge));
      if (!items.length) return;
      html += '<optgroup label="' + g.label + '">' + items.map((s) => '<option value="' + s.key + '">' + s.label + ' — ' + pct2(s.edge) + '</option>').join('') + '</optgroup>';
    });
    return html;
  };
  const sel = document.getElementById('crapBetSelect');
  if (sel && !sel.dataset.built) { sel.innerHTML = optionsFor(CRAP_ORDER); sel.dataset.built = '1'; }
  if (sel) sel.value = crap.bet;
  const simSel = document.getElementById('crapSimSelect');
  if (simSel && !simSel.dataset.built) {
    simSel.innerHTML = CRAP_SIM_ORDER.map((k) => { const s = crapBetStats(k, 10); return '<option value="' + s.key + '">' + s.label + ' — ' + pct2(s.edge) + '</option>'; }).join('');
    simSel.dataset.built = '1';
  }
  if (simSel) simSel.value = crap.simBet;
  const bars = document.getElementById('crapEdgeBars');
  if (bars && !bars.dataset.built) {
    const maxPct = 16.67;
    bars.innerHTML = CRAP_ORDER.map((k) => {
      const s = crapBetStats(k, 10);
      const p = s.edge * 100;
      const tone = p <= 0.001 ? 'good' : p <= 2 ? 'good' : p <= 7 ? 'mid' : 'bad';
      const shortName = s.label.replace(/ \(.*\)$/, '').replace('true odds', '').trim();
      return '<button type="button" class="edge-bar-row" data-cbet="' + k + '">' +
        '<span class="edge-bar-name">' + shortName + '</span>' +
        '<span class="edge-bar-track"><i class="' + tone + '" style="width:' + Math.max(2, Math.min(100, p / maxPct * 100)).toFixed(1) + '%"></i></span>' +
        '<b>' + pct2(s.edge) + '</b></button>';
    }).join('');
    bars.dataset.built = '1';
  }
}

function renderCraps() {
  const s = crapBetStats(crap.bet, crap.stake);
  if (!s) return;
  const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setTxt('crapSimStake', gm(crap.stake, 0));
  setTxt('crapEdgeLabel', s.kind === 'odds' ? 'No house edge' : 'House edge');
  setTxt('crapEdgeBig', pct2(s.edge));
  const big = document.getElementById('crapEdgeBig');
  if (big) big.className = s.edge <= 0.001 ? 'pos' : s.edge <= 0.02 ? 'good' : s.edge <= 0.07 ? 'mid' : 'neg';
  setTxt('crapEv', 'Expected ' + (Math.abs(s.ev) < 0.005 ? gm(0, 2) : gmSigned(s.ev)) + ' per ' + gm(crap.stake, 0) + ' bet');
  const facts = document.getElementById('crapFacts');
  if (facts) facts.innerHTML = crapFactsHTML(s);
  const note = document.getElementById('crapNote');
  if (note) note.innerHTML = s.note;
  const sel = document.getElementById('crapBetSelect');
  if (sel && sel.value !== crap.bet) sel.value = crap.bet;
  document.querySelectorAll('#crapQuick [data-cbet]').forEach((b) => b.classList.toggle('is-active', b.dataset.cbet === crap.bet));
}

function crapRollPair() {
  return [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
}

function runCrapSim() {
  const stake = crap.stake, cycles = crap.cycles, bet = crap.simBet;
  let net = 0, peak = 0, maxDD = 0, win = 0, lose = 0, rolls = 0;
  for (let c = 0; c < cycles; c++) {
    let delta = 0;
    if (bet === 'pass' || bet === 'stdpass') {
      let point = 0;
      for (;;) {
        const [d1, d2] = crapRollPair();
        const r = d1 + d2;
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
    } else if (bet === 'hard4' || bet === 'hard6') {
      const target = bet === 'hard4' ? 4 : 6;
      const pay = bet === 'hard4' ? 7 : 9;
      for (;;) {
        const [d1, d2] = crapRollPair();
        const r = d1 + d2;
        rolls++;
        if (r === target && d1 === d2) { delta = stake * pay; break; }
        if (r === target || r === 7) { delta = -stake; break; }
      }
    } else if (bet === 'field') {
      const [d1, d2] = crapRollPair();
      const r = d1 + d2;
      rolls++;
      delta = (r === 2 || r === 12) ? stake * 2 : (r === 3 || r === 4 || r === 9 || r === 10 || r === 11) ? stake : -stake;
    } else if (bet === 'any7') {
      const [d1, d2] = crapRollPair();
      rolls++;
      delta = d1 + d2 === 7 ? stake * 4 : -stake;
    } else if (bet === 'anycraps') {
      const [d1, d2] = crapRollPair();
      const r = d1 + d2;
      rolls++;
      delta = (r === 2 || r === 3 || r === 12) ? stake * 7 : -stake;
    } else if (bet === 'hopEasy') {
      const [d1, d2] = crapRollPair();
      rolls++;
      delta = ((d1 === 2 && d2 === 4) || (d1 === 4 && d2 === 2)) ? stake * 15 : -stake;
    } else if (bet === 'hopHard') {
      const [d1, d2] = crapRollPair();
      rolls++;
      delta = (d1 === 3 && d2 === 3) ? stake * 30 : -stake;
    } else {
      const target = +bet, pay = CRAP_PLACE[bet].payout;
      for (;;) {
        const [d1, d2] = crapRollPair();
        const r = d1 + d2;
        rolls++;
        if (r === target) { delta = stake * pay; break; }
        if (r === 7) { delta = -stake; break; }
      }
    }
    net += delta;
    if (delta > 0) win++; else lose++;
    if (net > peak) peak = net;
    const dd = peak - net;
    if (dd > maxDD) maxDD = dd;
  }
  const stat = crapBetStats(bet, stake);
  return { cycles, rolls, net, maxDD, win, lose, realized: -(net / (cycles * stake)) * 100, theo: stat.edge * 100 };
}

function renderCrapSim(r) {
  const box = document.getElementById('crapSimResults');
  if (!box) return;
  const netCls = r.net > 0.005 ? 'pos' : r.net < -0.005 ? 'neg' : '';
  const diff = r.realized - r.theo;
  box.innerHTML =
    simCell('Net result', gmSigned(r.net), r.cycles.toLocaleString() + ' cycles · ' + r.rolls.toLocaleString() + ' rolls', netCls) +
    simCell('Realized house edge', r.realized.toFixed(2) + '%', Math.abs(diff) < 0.75 ? 'close to theory' : diff > 0 ? 'house ran hot this run' : 'player ran lucky this run', r.realized >= 0 ? 'neg' : 'pos') +
    simCell('Theoretical edge', r.theo.toFixed(2) + '%', 'long-run average') +
    simCell('Max drawdown', gm(r.maxDD, 2), 'worst dip from a peak');
}

function crapClearSim(msg) {
  const box = document.getElementById('crapSimResults');
  if (box) box.innerHTML = '';
  const st = document.getElementById('crapSimStatus');
  if (st) st.textContent = msg || 'Roll the dice to see a result.';
}

/* ============================================================
   WIRING
   ============================================================ */
function initGamblingGames() {
  /* lab tool switches */
  const bacTabs = document.getElementById('bacLabTabs');
  if (bacTabs) bacTabs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-lab-tab]');
    if (b) setLabTab('bacLabTabs', 'data-lab-tab', 'data-bac-lab', b.dataset.labTab);
  });
  const crapTabs = document.getElementById('crapLabTabs');
  if (crapTabs) crapTabs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-lab-tab]');
    if (b) setLabTab('crapLabTabs', 'data-lab-tab', 'data-crap-lab', b.dataset.labTab);
  });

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
        if (st) st.textContent = 'Done — ' + r.hands.toLocaleString() + ' hands across ' + r.shoes + ' shoe' + (r.shoes === 1 ? '' : 's') + '.';
      } catch (err) {
        if (st) st.textContent = 'Simulation error: ' + (err.message || err);
      }
      bacRun.disabled = false;
    }, 20);
  });

  /* Craps controls */
  buildCrapControls();
  const cs = document.getElementById('crapStakeCtl');
  if (cs) cs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cstake]');
    if (!b) return;
    crap.stake = +b.dataset.cstake;
    setSegOn('crapStakeCtl', 'data-cstake', crap.stake);
    renderCraps(); crapClearSim('Wager changed — roll again.');
  });
  const csel = document.getElementById('crapBetSelect');
  if (csel) csel.addEventListener('change', () => {
    crap.bet = csel.value;
    renderCraps();
  });
  const quick = document.getElementById('crapQuick');
  if (quick) quick.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cbet]');
    if (!b) return;
    crap.bet = b.dataset.cbet;
    renderCraps();
  });
  const bars = document.getElementById('crapEdgeBars');
  if (bars) bars.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cbet]');
    if (!b) return;
    crap.bet = b.dataset.cbet;
    setLabTab('crapLabTabs', 'data-lab-tab', 'data-crap-lab', 'edge');
    renderCraps();
  });
  const csb = document.getElementById('crapSimSelect');
  if (csb) csb.addEventListener('change', () => {
    crap.simBet = csb.value;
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
