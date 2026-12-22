'use strict';
/* ============================================================
   CountLab — Roulette
   American (0, 00 · 5.26% edge) and European (single 0 · 2.70%)
   wheels with exact payouts: straight 35:1, dozen/column 2:1,
   even-money 1:1. Virtual credits only.
   ============================================================ */

const ROU_RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const ROU_WHEELS = {
  american: {
    key: 'american', label: 'American wheel (0 & 00)', edge: 2 / 38, edgeText: '5.26%',
    order: [0, 28, 9, 14, 7, 12, 35, 3, 26, '00', 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 18, 22, 31, 29],
    zeros: [0, '00']
  },
  european: {
    key: 'european', label: 'European wheel (single 0)', edge: 1 / 37, edgeText: '2.70%',
    order: [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26],
    zeros: [0]
  }
};

const rouFallback = { bankroll: 1000 };
const rou = {
  get bankroll() { return (typeof Casino !== 'undefined') ? Casino.bank() : rouFallback.bankroll; },
  set bankroll(v) { if (typeof Casino !== 'undefined') Casino.setBank(v); else rouFallback.bankroll = v; },
  wheel: 'american',
  chip: 25,
  bets: {},
  lastBets: null,
  spinning: false,
  win: 0,
  winKeys: [],
  winning: null,
  history: [],
  stats: { spins: 0, red: 0, black: 0, green: 0, numbers: {} },
  message: 'Pick a chip, tap the layout, then press SPIN.',
  msgKind: '',
  token: 0,
  angle: 0,
  timer: null
};

function rouColorOf(n) {
  if (n === 0 || n === '00') return 'green';
  return ROU_RED.indexOf(n) >= 0 ? 'red' : 'black';
}
function rouTotalBet() {
  let t = 0;
  Object.keys(rou.bets).forEach((k) => { t += rou.bets[k] || 0; });
  return t;
}
function rouDollar(n) { return (typeof csMoney === 'function') ? csMoney(n) : '$' + n; }
function rouSetText(id, text) { const el = document.getElementById(id); if (el) el.textContent = text; }
function rouMsg(text, kind) { rou.message = text; rou.msgKind = kind || ''; }

function rouBetMeta(key) {
  const p = key.split(':');
  if (p[0] === 'straight') {
    const n = p[1] === '00' ? '00' : +p[1];
    return { type: 'straight', mult: 35, label: 'Straight ' + n };
  }
  if (p[0] === 'col') return { type: 'col', n: +p[1], mult: 2, label: 'Column ' + p[1] };
  if (p[0] === 'dozen') return { type: 'dozen', n: +p[1], mult: 2, label: ['1st 12', '2nd 12', '3rd 12'][+p[1] - 1] };
  const names = { low: '1–18', high: '19–36', even: 'Even', odd: 'Odd', red: 'Red', black: 'Black' };
  return { type: 'even', n: p[0], mult: 1, label: names[p[0]] || key };
}

function rouBetWins(key, win) {
  const m = rouBetMeta(key);
  if (win === 0 || win === '00') return m.type === 'straight' && String(win) === String(key.split(':')[1]);
  const n = +win;
  if (m.type === 'straight') return +key.split(':')[1] === n;
  if (m.type === 'col') return ((n - 1) % 3) + 1 === m.n;
  if (m.type === 'dozen') return Math.floor((n - 1) / 12) + 1 === m.n;
  if (m.n === 'low') return n <= 18;
  if (m.n === 'high') return n >= 19;
  if (m.n === 'even') return n % 2 === 0;
  if (m.n === 'odd') return n % 2 === 1;
  if (m.n === 'red') return ROU_RED.indexOf(n) >= 0;
  if (m.n === 'black') return ROU_RED.indexOf(n) < 0;
  return false;
}

function rouBadgeHTML(key) {
  return '<em class="rou-badge" data-badge="' + key + '" hidden></em>';
}
function rouSpotAttrs(key) {
  return ' data-rou-bet="' + key + '"';
}

function rouBuildLayout() {
  const host = document.getElementById('rouLayout');
  if (!host) return;
  const W = ROU_WHEELS[rou.wheel];
  let zeros = W.zeros.map((z) =>
    '<button type="button" class="rou-num rou-zero green' + (W.zeros.length === 1 ? ' solo' : '') + '"' + rouSpotAttrs('straight:' + z) + '><span>' + z + '</span>' + rouBadgeHTML('straight:' + z) + '</button>'
  ).join('');
  let nums = '';
  for (let n = 1; n <= 36; n++) {
    nums += '<button type="button" class="rou-num ' + rouColorOf(n) + '"' + rouSpotAttrs('straight:' + n) + '><span>' + n + '</span>' + rouBadgeHTML('straight:' + n) + '</button>';
  }
  let colBets = '';
  [1, 2, 3].forEach((c) => {
    const first = c, last = c + 33;
    colBets += '<button type="button" class="rou-outbtn rou-col" data-rou-bet="col:' + c + '"><b>2:1</b><small>COL ' + c + ' · ' + first + '–' + last + '</small>' + rouBadgeHTML('col:' + c) + '</button>';
  });
  let dozens = '';
  ['1st 12', '2nd 12', '3rd 12'].forEach((lab, i) => {
    dozens += '<button type="button" class="rou-outbtn" data-rou-bet="dozen:' + (i + 1) + '"><b>' + lab + '</b><small>2:1</small>' + rouBadgeHTML('dozen:' + (i + 1)) + '</button>';
  });
  let evens = '';
  [['low', '1–18'], ['even', 'EVEN'], ['red', 'RED'], ['black', 'BLACK'], ['odd', 'ODD'], ['high', '19–36']].forEach((it) => {
    const sw = it[0] === 'red' ? '<i class="rou-swatch red"></i>' : it[0] === 'black' ? '<i class="rou-swatch black"></i>' : '';
    evens += '<button type="button" class="rou-outbtn rou-even' + (it[0] === 'red' ? ' red' : it[0] === 'black' ? ' black' : '') + '" data-rou-bet="' + it[0] + '"><b>' + sw + it[1] + '</b><small>1:1</small>' + rouBadgeHTML(it[0]) + '</button>';
  });
  host.innerHTML =
    '<div class="rou-board"><div class="rou-zeros">' + zeros + '</div><div class="rou-nums">' + nums + '</div><div class="rou-colbets">' + colBets + '</div></div>' +
    '<div class="rou-dozens">' + dozens + '</div>' +
    '<div class="rou-evenbets">' + evens + '</div>';
  rouRenderSpots();
}

function rouPolar(cx, cy, r, deg) {
  const a = (deg - 90) * Math.PI / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}
function rouBuildWheel() {
  const host = document.getElementById('rouWheel');
  if (!host) return;
  const W = ROU_WHEELS[rou.wheel];
  const n = W.order.length;
  const seg = 360 / n;
  const cx = 150, cy = 150;
  let s = '<svg viewBox="0 0 300 300" class="rou-svg" aria-hidden="true">' +
    '<defs><radialGradient id="rouHub" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="#f6dc9f"/><stop offset=".55" stop-color="#b88a3c"/><stop offset="1" stop-color="#5e4215"/></radialGradient>' +
    '<radialGradient id="rouRim" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#8f6528"/><stop offset=".5" stop-color="#3a2a15"/><stop offset="1" stop-color="#16110a"/></radialGradient></defs>' +
    '<circle cx="150" cy="150" r="147" fill="url(#rouRim)" stroke="#e0b25a" stroke-width="2.5"/>' +
    '<circle cx="150" cy="150" r="128" fill="#0d0b09"/>' +
    '<g class="rou-rotor" id="rouRotor">';
  W.order.forEach((num, i) => {
    const a0 = i * seg - seg / 2;
    const a1 = a0 + seg;
    const p0 = rouPolar(cx, cy, 128, a0);
    const p1 = rouPolar(cx, cy, 128, a1);
    const p2 = rouPolar(cx, cy, 96, a1);
    const p3 = rouPolar(cx, cy, 96, a0);
    const col = rouColorOf(num) === 'red' ? '#b3252f' : rouColorOf(num) === 'black' ? '#17191f' : '#12734a';
    s += '<path d="M' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + ' A128 128 0 0 1 ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2) +
      ' L' + p2[0].toFixed(2) + ' ' + p2[1].toFixed(2) + ' A96 96 0 0 0 ' + p3[0].toFixed(2) + ' ' + p3[1].toFixed(2) + ' Z" fill="' + col + '" stroke="#d8b264" stroke-width=".8"/>';
    const tp = rouPolar(cx, cy, 112, i * seg);
    const rot = i * seg;
    s += '<text x="' + tp[0].toFixed(2) + '" y="' + tp[1].toFixed(2) + '" text-anchor="middle" dominant-baseline="central" font-size="' + (n > 37 ? 8.4 : 9.2) + '" font-weight="800" fill="#fff7e4" transform="rotate(' + rot.toFixed(2) + ' ' + tp[0].toFixed(2) + ' ' + tp[1].toFixed(2) + ')">' + num + '</text>';
  });
  s += '</g>' +
    '<circle cx="150" cy="150" r="86" fill="url(#rouRim)" stroke="#d8ae5a" stroke-width="2"/>' +
    '<circle cx="150" cy="150" r="69" fill="url(#rouHub)" stroke="#6d4d1d" stroke-width="2"/>' +
    '<g stroke="#6d4d1d" stroke-width="3" opacity=".65"><line x1="150" y1="82" x2="150" y2="218"/><line x1="82" y1="150" x2="218" y2="150"/><line x1="102" y1="102" x2="198" y2="198"/><line x1="198" y1="102" x2="102" y2="198"/></g>' +
    '<circle cx="150" cy="150" r="20" fill="url(#rouHub)" stroke="#5c4015" stroke-width="2"/>' +
    '<circle cx="150" cy="150" r="7" fill="#2a1d0d"/>' +
    '</svg>';
  host.innerHTML = s;
  host.style.transform = 'rotate(' + rou.angle + 'deg)';
  /* The pointer and ball sit outside the spinning rotor so they always stay at 12 o'clock. */
  const wrap = host.parentElement;
  if (wrap) {
    wrap.querySelectorAll('.rou-pointer,.rou-ball-orbit').forEach((n) => n.remove());
    wrap.insertAdjacentHTML('beforeend',
      '<span class="rou-pointer" aria-hidden="true"></span>' +
      '<div class="rou-ball-orbit" aria-hidden="true"><span class="rou-ball" id="rouBall"></span></div>');
  }
}

function rouRenderSpots() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('#rouLayout [data-rou-bet]').forEach((btn) => {
    const key = btn.dataset.rouBet;
    const amt = rou.bets[key] || 0;
    btn.classList.toggle('has-bet', amt > 0);
    btn.classList.toggle('is-win', rou.winKeys.indexOf(key) >= 0);
    btn.disabled = rou.spinning;
  });
  document.querySelectorAll('#rouLayout [data-badge]').forEach((b) => {
    const amt = rou.bets[b.dataset.badge] || 0;
    b.hidden = amt <= 0;
    if (amt > 0) b.textContent = rouDollar(amt);
  });
}

function rouRender() {
  if (typeof document === 'undefined' || !document.getElementById('rouBank')) return;
  const W = ROU_WHEELS[rou.wheel];
  rouSetText('rouBank', rouDollar(rou.bankroll));
  rouSetText('rouTotalBet', rouDollar(rouTotalBet()));
  rouSetText('rouWin', rou.win > 0.004 ? '+' + rouDollar(rou.win) : '$0');
  rouSetText('rouEdge', W.edgeText);
  rouSetText('rouWheelLabel', W.label);
  const res = document.getElementById('rouResult');
  if (res) {
    res.textContent = rou.message;
    res.className = 'rou-result' + (rou.msgKind ? ' ' + rou.msgKind : '');
  }
  const out = document.getElementById('rouOutcome');
  if (out) {
    out.textContent = rou.message;
    out.className = 'gm-msg' + (rou.msgKind ? ' ' + rou.msgKind : '');
  }
  const hist = document.getElementById('rouHistory');
  if (hist) {
    if (!rou.history.length) hist.innerHTML = '<span class="rou-hist-empty">No spins yet</span>';
    else hist.innerHTML = rou.history.map((h) =>
      '<span class="rou-hist ' + h.color + '">' + h.n + '</span>'
    ).join('');
  }
  const rouStatsEl = document.getElementById('rouStats');
  if (rouStatsEl) {
    const st = rou.stats;
    if (!st || !st.spins) {
      rouStatsEl.innerHTML = '<div class="adv-empty">Wheel tracker: spin to start tracking colours and numbers.</div>';
    } else {
      const hotReady = st.spins >= 18;
      const hot = hotReady ? Object.keys(st.numbers).map((n) => ({ n: n, c: st.numbers[n] }))
        .sort((a, b) => b.c - a.c).slice(0, 3).map((x) => x.n + ' ×' + x.c).join(' · ') || '—' : '';
      rouStatsEl.innerHTML =
        '<div class="adv-title">Wheel tracker <span>' + st.spins + ' spin' + (st.spins === 1 ? '' : 's') + '</span></div>' +
        '<div class="adv-grid"><span>Red <b>' + Math.round((st.red || 0) / st.spins * 100) + '%</b></span>' +
        '<span>Black <b>' + Math.round((st.black || 0) / st.spins * 100) + '%</b></span>' +
        '<span>Green <b>' + Math.round((st.green || 0) / st.spins * 100) + '%</b></span>' +
        '<span>Unique <b>' + Object.keys(st.numbers).length + '</b></span></div>' +
        (hotReady ? '<div class="adv-seq">Most seen: ' + hot + '</div>' : '<div class="adv-seq">Collecting spins (' + st.spins + ' of 18)…</div>') +
        '<p class="adv-note">Short samples regress toward wheel maths — tracker is history, not a prediction.</p>';
    }
  }
  const wheelEl = document.getElementById('rouWheel');
  if (wheelEl) {
    wheelEl.classList.toggle('is-spinning', rou.spinning);
    const ball = document.getElementById('rouBall');
    if (ball) ball.classList.toggle('is-spinning', rou.spinning);
  }
  document.querySelectorAll('#rouWheelCtl button').forEach((b) => {
    const on = b.dataset.rouWheel === rou.wheel;
    b.classList.toggle('on', on);
    b.disabled = rou.spinning;
  });
  document.querySelectorAll('#rouChips [data-rou-chip]').forEach((b) => {
    const on = +b.dataset.rouChip === rou.chip;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.disabled = rou.spinning;
  });
  const clearBtn = document.getElementById('rouClear');
  if (clearBtn) clearBtn.disabled = rou.spinning || rouTotalBet() <= 0;
  const rebetBtn = document.getElementById('rouRebet');
  if (rebetBtn) {
    const canRebet = !rou.spinning && rouTotalBet() <= 0 && !!rou.lastBets && Object.keys(rou.lastBets).some((k) => rou.lastBets[k] > 0);
    rebetBtn.disabled = !canRebet;
  }
  const reloadBtn = document.getElementById('rouReload');
  if (reloadBtn) reloadBtn.hidden = !(rou.bankroll < 5 - 1e-9 && rouTotalBet() <= 0 && !rou.spinning);
  const spinBtn = document.getElementById('rouSpin');
  if (spinBtn) {
    spinBtn.disabled = rou.spinning;
    spinBtn.classList.toggle('is-rolling', rou.spinning);
    spinBtn.innerHTML = '<span class="gm-go-dot" aria-hidden="true"></span>' + (rou.spinning ? 'SPINNING…' : 'SPIN');
  }
  const soundBtn = document.getElementById('rouSound');
  if (soundBtn && typeof snd !== 'undefined') {
    soundBtn.textContent = snd.on ? 'Sound: On' : 'Sound: Off';
    soundBtn.setAttribute('aria-pressed', snd.on ? 'true' : 'false');
  }
  rouRenderSpots();
}

function rouSfx(name) { if (typeof sfx === 'function') { try { sfx(name); } catch (e) {} } }
function rouDeny(text) { rouMsg(text, 'lose'); rouSfx('deny'); rouRender(); }

function rouRemoveOne(key) {
  if (rou.spinning) return;
  const cur = rou.bets[key] || 0;
  if (cur <= 0) return;
  const W = ROU_WHEELS[rou.wheel];
  const meta = rouBetMeta(key);
  const amt = Math.min(rou.chip, cur);
  rou.bankroll = rou.bankroll + amt;
  rou.bets[key] = cur - amt;
  if (rou.bets[key] <= 1e-9) delete rou.bets[key];
  if (typeof Casino !== 'undefined') Casino.unrecordWager('roulette', amt, -W.edge);
  rouSfx('chip');
  rouMsg('Removed ' + rouDollar(amt) + ' from ' + (meta ? meta.label : key) + '.', 'info');
  rouRender();
}

function rouPlace(key) {
  if (rou.spinning) return;
  const W = ROU_WHEELS[rou.wheel];
  const chip = rou.chip;
  if (!rouBetMeta(key)) return;
  if ((rou.bets[key] || 0) + chip > 500 + 1e-9) { rouDeny('Table maximum is $500 per spot.'); return; }
  if (rou.bankroll + 1e-9 < chip) { rouDeny('Not enough credits for a ' + rouDollar(chip) + ' chip.'); return; }
  rou.bankroll = rou.bankroll - chip;
  rou.bets[key] = (rou.bets[key] || 0) + chip;
  rou.winKeys = [];
  if (typeof Casino !== 'undefined') Casino.recordWager('roulette', chip, -W.edge);
  rouSfx('chip');
  const m = rouBetMeta(key);
  rouMsg(m.label + ' ' + rouDollar(rou.bets[key]) + ' — pays ' + m.mult + ':1.', 'info');
  rouRender();
}

function rouClear() {
  if (rou.spinning) return;
  const refund = rouTotalBet();
  if (refund <= 0) return;
  rou.bankroll = rou.bankroll + refund;
  rou.bets = {};
  rou.winKeys = [];
  rouSfx('chip');
  rouMsg('Bets cleared — ' + rouDollar(refund) + ' returned to your vault.', 'info');
  rouRender();
}

function rouRebet() {
  if (rou.spinning || !rou.lastBets || rouTotalBet() > 0) return;
  const need = Object.keys(rou.lastBets).reduce((s, k) => s + (rou.lastBets[k] || 0), 0);
  if (need <= 0) return;
  if (rou.bankroll + 1e-9 < need) { rouDeny('Not enough credits to repeat the last bet (' + rouDollar(need) + ').'); return; }
  const W = ROU_WHEELS[rou.wheel];
  rou.bankroll = rou.bankroll - need;
  rou.bets = Object.assign({}, rou.lastBets);
  rou.winKeys = [];
  Object.keys(rou.bets).forEach((k) => { if (rou.bets[k] > 0 && typeof Casino !== 'undefined') Casino.recordWager('roulette', rou.bets[k], -W.edge); });
  rouSfx('chip');
  rouMsg('Rebet placed — same layout as last spin (' + rouDollar(need) + ').', 'info');
  rouRender();
}

function rouSetWheel(wheel) {
  if (rou.spinning || !ROU_WHEELS[wheel] || rou.wheel === wheel) return;
  const refund = rouTotalBet();
  if (refund > 0) rou.bankroll = rou.bankroll + refund;
  rou.bets = {};
  rou.lastBets = null;
  rou.winKeys = [];
  rou.wheel = wheel;
  rou.winning = null;
  rou.win = 0;
  rou.history = [];
  rou.stats = { spins: 0, red: 0, black: 0, green: 0, numbers: {} };
  rou.angle = 0;
  try { localStorage.setItem('countlab_rou_wheel', wheel); } catch (e) {}
  rouMsg('Switched to the ' + ROU_WHEELS[wheel].label + ' — ' + ROU_WHEELS[wheel].edgeText + ' house edge.', 'info');
  rouBuildLayout();
  rouBuildWheel();
  rouRender();
}

function rouSpin() {
  if (rou.spinning) return;
  const W = ROU_WHEELS[rou.wheel];
  const stake = rouTotalBet();
  if (stake <= 0) {
    rouMsg('Place a bet first — choose a chip and tap the layout.', 'info');
    rouSfx('deny');
    rouRender();
    return;
  }
  const idx = (typeof randInt === 'function') ? randInt(W.order.length) : Math.floor(Math.random() * W.order.length);
  const win = W.order[idx];
  const tok = ++rou.token;
  rou.spinning = true;
  rou.win = 0;
  rou.winKeys = [];
  rou.winning = win;
  rouMsg('No more bets…', 'info');
  rouSfx('shuffle');
  const seg = 360 / W.order.length;
  const targetMod = ((-idx * seg) % 360 + 360) % 360;
  const curMod = ((rou.angle % 360) + 360) % 360;
  const delta = (targetMod - curMod + 360) % 360;
  rou.angle += 360 * 6 + delta;
  const wheelEl = document.getElementById('rouWheel');
  if (wheelEl) {
    wheelEl.style.transition = 'transform 3.15s cubic-bezier(.16,.76,.18,1)';
    wheelEl.style.transform = 'rotate(' + rou.angle + 'deg)';
  }
  rouRender();
  clearTimeout(rou.timer);
  rou.timer = setTimeout(() => {
    if (tok !== rou.token) return;
    rou.spinning = false;
    if (wheelEl) wheelEl.style.transition = '';
    rouResolveSpin(win, stake);
  }, 3250);
}

function rouResolveSpin(win, stake) {
  let profitTotal = 0;
  let returned = 0;
  const winKeys = [];
  const lines = [];
  Object.keys(rou.bets).forEach((key) => {
    const amt = rou.bets[key] || 0;
    if (amt <= 0) return;
    const m = rouBetMeta(key);
    if (rouBetWins(key, win)) {
      const profit = Math.round(amt * m.mult * 100) / 100;
      profitTotal += profit;
      returned += amt + profit;
      winKeys.push(key);
      lines.push(m.label + ' +' + rouDollar(profit));
    }
  });
  const net = Math.round((returned - stake) * 100) / 100;
  rou.bankroll = rou.bankroll + returned;
  rou.lastBets = Object.assign({}, rou.bets);
  rou.bets = {};
  rou.winKeys = winKeys;
  rou.win = Math.round(profitTotal * 100) / 100;
  const color = rouColorOf(win);
  rou.history.unshift({ n: win, color: color });
  if (rou.history.length > 14) rou.history.length = 14;
  rou.stats = rou.stats || { spins: 0, red: 0, black: 0, green: 0, numbers: {} };
  rou.stats.spins += 1;
  rou.stats[color] = (rou.stats[color] || 0) + 1;
  rou.stats.numbers[String(win)] = (rou.stats.numbers[String(win)] || 0) + 1;
  if (typeof Casino !== 'undefined') Casino.recordResult('roulette', net);
  const head = String(win) + ' ' + color + (color === 'green' ? ' — house number' : '');
  const kind = net > 0.004 ? 'win' : net < -0.004 ? 'lose' : 'info';
  const tail = lines.length ? ' · ' + lines.join(' · ') : ' · no winning bets';
  rouMsg(head + tail + '. Net ' + ((typeof csSigned === 'function') ? csSigned(net) : (net >= 0 ? '+' : '') + '$' + net.toFixed(2)) + '.', kind);
  rouSfx(net > 0.004 ? 'win' : net < -0.004 ? 'lose' : 'tick');
  rouRender();
}

function rouInit() {
  try {
    const saved = localStorage.getItem('countlab_rou_wheel');
    if (saved && ROU_WHEELS[saved]) rou.wheel = saved;
  } catch (e) {}
  rouBuildLayout();
  rouBuildWheel();
  const ctl = document.getElementById('rouWheelCtl');
  if (ctl) ctl.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-rou-wheel]');
    if (b && !b.disabled) { rouSetWheel(b.dataset.rouWheel); rouSfx('tick'); }
  });
  const layout = document.getElementById('rouLayout');
  if (layout) {
    layout.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rou-bet]');
      if (!b || b.disabled) return;
      if (e.shiftKey || e.altKey) { e.preventDefault(); rouRemoveOne(b.dataset.rouBet); }
      else rouPlace(b.dataset.rouBet);
    });
    layout.addEventListener('contextmenu', (e) => {
      const b = e.target.closest('[data-rou-bet]');
      if (!b || b.disabled) return;
      e.preventDefault();
      rouRemoveOne(b.dataset.rouBet);
    });
  }
  const chips = document.getElementById('rouChips');
  if (chips) chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-rou-chip]');
    if (!b || b.disabled) return;
    rou.chip = +b.dataset.rouChip;
    rouSfx('chip');
    rouRender();
  });
  const clearBtn = document.getElementById('rouClear');
  if (clearBtn) clearBtn.addEventListener('click', () => { if (!clearBtn.disabled) rouClear(); });
  const rebetBtn = document.getElementById('rouRebet');
  if (rebetBtn) rebetBtn.addEventListener('click', () => { if (!rebetBtn.disabled) rouRebet(); });
  const reloadBtn = document.getElementById('rouReload');
  if (reloadBtn) reloadBtn.addEventListener('click', () => {
    if (rou.spinning) return;
    rou.bankroll = rou.bankroll + 500;
    if (typeof Casino !== 'undefined') Casino.noteReload(500);
    rouSfx('chip');
    rouMsg('Reload accepted — +$500 credits.', 'info');
    rouRender();
  });
  const spinBtn = document.getElementById('rouSpin');
  if (spinBtn) spinBtn.addEventListener('click', rouSpin);
  const soundBtn = document.getElementById('rouSound');
  if (soundBtn) soundBtn.addEventListener('click', () => {
    if (typeof snd === 'undefined') return;
    snd.on = !snd.on;
    if (typeof snd.save === 'function') snd.save();
    rouRender();
    if (snd.on) rouSfx('tick');
  });
  document.addEventListener('keydown', (e) => {
    if (typeof activeTab === 'undefined' || activeTab !== 'roulette') return;
    if (document.querySelector('.round-modal:not([hidden])')) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
    if (typing) return;
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat && !rou.spinning) {
        const primary = document.getElementById('rouSpin');
        if (e.target && e.target !== primary && e.target.blur) { try { e.target.blur(); } catch (err) {} }
        rouSpin();
      }
    }
  });
  rouRender();
}

window.rouRender = rouRender;
window.rouSpin = rouSpin;
window.rou = rou;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', rouInit);
else rouInit();
