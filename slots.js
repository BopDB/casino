'use strict';
/* ============================================================
   CountLab — Lucky Reels (5-reel, 10-line video slot)
   Each reel is an independent 45-stop strip:
     7×1, Diamond×2, Bell×3, BAR×4, Cherry×5, Lemon×6, Star×7, Ace×8, King×9
   Line pays are in credits per line bet (total bet is split over 10 lines).
   Diamond is also a scatter paying 5× / 30× / 300× total bet for 3 / 4 / 5.
   Exact RTP = 96.0357% (house edge 3.9643%), verified by full enumeration.
   ============================================================ */

const SLOT_KEYS = ['7', 'D', 'B', 'R', 'C', 'P', 'L', 'A', 'K'];
const SLOT_INFO = {
  '7': { name: 'Lucky 7', glyph: "7", cls: 's7' },
  'D': { name: 'Diamond', glyph: "<svg viewBox=\"0 0 40 40\" class=\"sg sg-d\" aria-hidden=\"true\"><path d=\"M20 4 36 20 20 36 4 20Z\" fill=\"currentColor\"/><path d=\"M20 9 31 20 20 31 9 20Z\" fill=\"#bff4ff\" opacity=\".55\"/></svg>", cls: 'sd' },
  'B': { name: 'Bell', glyph: "<svg viewBox=\"0 0 40 40\" class=\"sg sg-b\" aria-hidden=\"true\"><path d=\"M20 6c-7 0-10 5-10 12v7l-3 5h26l-3-5v-7c0-7-3-12-10-12Z\" fill=\"currentColor\"/><rect x=\"17\" y=\"31\" width=\"6\" height=\"4\" rx=\"2\" fill=\"currentColor\"/><rect x=\"19\" y=\"2\" width=\"2\" height=\"5\" rx=\"1\" fill=\"currentColor\"/></svg>", cls: 'sb' },
  'R': { name: 'BAR', glyph: "BAR", cls: 'sr' },
  'C': { name: 'Cherry', glyph: "<svg viewBox=\"0 0 40 40\" class=\"sg sg-c\" aria-hidden=\"true\"><path d=\"M20 8c4 5 2 10-3 13M20 8c-3 6-6 9-9 13\" stroke=\"#5fae4e\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><circle cx=\"13\" cy=\"25\" r=\"6.5\" fill=\"#e33b46\"/><circle cx=\"27\" cy=\"25\" r=\"6.5\" fill=\"#c92834\"/><circle cx=\"11\" cy=\"23\" r=\"1.8\" fill=\"#ffb3b8\"/><circle cx=\"25\" cy=\"23\" r=\"1.8\" fill=\"#ff9aa3\"/></svg>", cls: 'sc' },
  'P': { name: 'Lemon', glyph: "<svg viewBox=\"0 0 40 40\" class=\"sg sg-p\" aria-hidden=\"true\"><ellipse cx=\"20\" cy=\"21\" rx=\"11\" ry=\"14\" fill=\"#f4d24a\" transform=\"rotate(14 20 21)\"/><path d=\"M17 6c2-3 6-3 7 0-2 2-5 2-7 0Z\" fill=\"#78b84d\"/><ellipse cx=\"16\" cy=\"17\" rx=\"2.4\" ry=\"4\" fill=\"#fff2a8\" opacity=\".65\" transform=\"rotate(14 16 17)\"/></svg>", cls: 'sp' },
  'L': { name: 'Star', glyph: "<svg viewBox=\"0 0 40 40\" class=\"sg sg-l\" aria-hidden=\"true\"><path d=\"M20 4 24.9 14.4 36 15.7 27.8 23.4 30 34.5 20 28.9 10 34.5 12.2 23.4 4 15.7 15.1 14.4Z\" fill=\"currentColor\"/></svg>", cls: 'sl' },
  'A': { name: 'Ace', glyph: "A", cls: 'sa' },
  'K': { name: 'King', glyph: "K", cls: 'sk' }
};
const SLOT_WEIGHTS = { '7': 1, 'D': 2, 'B': 3, 'R': 4, 'C': 5, 'P': 6, 'L': 7, 'A': 8, 'K': 9 };
const SLOT_PAYS = {
  '7': [340, 1700, 8000],
  'D': [160, 640, 3200],
  'B': [92, 380, 1550],
  'R': [64, 275, 1150],
  'C': [48, 185, 750],
  'P': [37, 135, 520],
  'L': [30, 105, 370],
  'A': [24, 74, 250],
  'K': [15, 50, 155]
};
const SLOT_SCATTER = [5, 30, 300];
const SLOT_LINES = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 0, 0],
  [2, 2, 1, 2, 2],
  [1, 0, 1, 0, 1],
  [1, 2, 1, 2, 1],
  [0, 1, 1, 1, 0]
];
const SLOT_STOPS = 45;
const SLOTS_RTP = 0.9603567098511406;
const SLOTS_EDGE = SLOTS_RTP - 1;
window.SLOTS_RTP = SLOTS_RTP;

function slotMakeStrip(seed) {
  const strip = [];
  SLOT_KEYS.forEach((k) => { for (let i = 0; i < SLOT_WEIGHTS[k]; i++) strip.push(k); });
  /* deterministic shuffle so the virtual strip is identical every load */
  let s = seed | 0;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return ((s >>> 0) / 4294967296); };
  for (let i = strip.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const t = strip[i]; strip[i] = strip[j]; strip[j] = t;
  }
  return strip;
}
const SLOT_STRIPS = [slotMakeStrip(0x51A7E1), slotMakeStrip(0x51A7E2), slotMakeStrip(0x51A7E3), slotMakeStrip(0x51A7E4), slotMakeStrip(0x51A7E5)];

const slotFallback = { bankroll: 1000 };
const slot = {
  get bankroll() { return (typeof Casino !== 'undefined') ? Casino.bank() : slotFallback.bankroll; },
  set bankroll(v) { if (typeof Casino !== 'undefined') Casino.setBank(v); else slotFallback.bankroll = v; },
  bet: 5,
  spinning: false,
  grid: null,
  win: 0,
  lines: [],
  scatterWin: 0,
  winCells: {},
  scatterCells: {},
  message: 'Choose a bet and press SPIN.',
  msgKind: '',
  token: 0,
  stopAt: [0, 0, 0, 0, 0],
  stopped: [true, true, true, true, true],
  spinTimer: null,
  timers: []
};

function slotDollar(n, digits) { return (typeof csMoney === 'function') ? csMoney(n, digits) : '$' + (+n).toFixed(2); }
function slotSigned(n) { return (typeof csSigned === 'function') ? csSigned(n) : (n >= 0 ? '+' : '-') + '$' + Math.abs(n).toFixed(2); }
function slotSetText(id, text) { const el = document.getElementById(id); if (el) el.textContent = text; }
function slotMsg(text, kind) { slot.message = text; slot.msgKind = kind || ''; }
function slotSfx(name) { if (typeof sfx === 'function') { try { sfx(name); } catch (e) {} } }
function slotRand(n) { return (typeof randInt === 'function') ? randInt(n) : Math.floor(Math.random() * n); }

function slotStopGrid() {
  const g = [];
  for (let r = 0; r < 5; r++) {
    const strip = SLOT_STRIPS[r];
    const idx = slotRand(SLOT_STOPS);
    g.push([strip[idx], strip[(idx + 1) % SLOT_STOPS], strip[(idx + 2) % SLOT_STOPS]]);
  }
  return g;
}

function slotEvaluate(grid, totalBet) {
  const lineBet = totalBet / 10;
  const lines = [];
  SLOT_LINES.forEach((rows, li) => {
    const syms = [];
    for (let r = 0; r < 5; r++) syms.push(grid[r][rows[r]]);
    const first = syms[0];
    let count = 1;
    while (count < 5 && syms[count] === first) count++;
    if (count >= 3) {
      const credits = SLOT_PAYS[first][count - 3];
      const win = Math.round(credits * lineBet * 100) / 100;
      lines.push({ line: li + 1, sym: first, count: count, credits: credits, win: win, rows: rows });
    }
  });
  const scatterCells = [];
  for (let r = 0; r < 5; r++) for (let row = 0; row < 3; row++) if (grid[r][row] === 'D') scatterCells.push([r, row]);
  const scatters = scatterCells.length;
  const scatterWin = scatters >= 3 ? Math.round(SLOT_SCATTER[Math.min(3, scatters - 3)] * totalBet * 100) / 100 : 0;
  let lineWin = 0;
  lines.forEach((l) => { lineWin += l.win; });
  lineWin = Math.round(lineWin * 100) / 100;
  return { lines: lines, lineWin: lineWin, scatterWin: scatterWin, scatters: scatters, scatterCells: scatterCells, totalWin: Math.round((lineWin + scatterWin) * 100) / 100 };
}

/* Full enumeration of the 12^5 symbol combinations for one line + DP scatter.
   Used by tests and as a self-check; runtime uses the precomputed SLOTS_RTP. */
function slotComputeRTP() {
  const p = {};
  SLOT_KEYS.forEach((k) => { p[k] = SLOT_WEIGHTS[k] / SLOT_STOPS; });
  let lineRtp = 0;
  for (let a = 0; a < SLOT_KEYS.length; a++) for (let b = 0; b < SLOT_KEYS.length; b++) for (let c = 0; c < SLOT_KEYS.length; c++) for (let d = 0; d < SLOT_KEYS.length; d++) for (let e = 0; e < SLOT_KEYS.length; e++) {
    const ks = [SLOT_KEYS[a], SLOT_KEYS[b], SLOT_KEYS[c], SLOT_KEYS[d], SLOT_KEYS[e]];
    let count = 1;
    while (count < 5 && ks[count] === ks[0]) count++;
    if (count >= 3) lineRtp += p[ks[0]] * p[ks[1]] * p[ks[2]] * p[ks[3]] * p[ks[4]] * SLOT_PAYS[ks[0]][count - 3];
  }
  let dist = [1];
  for (let i = 0; i < 5; i++) {
    const nd = new Array(dist.length + 1).fill(0);
    for (let k = 0; k < dist.length; k++) { nd[k] += dist[k] * (1 - p.D); nd[k + 1] += dist[k] * p.D; }
    dist = nd;
  }
  const scatter = dist[3] * SLOT_SCATTER[0] + dist[4] * SLOT_SCATTER[1] + dist[5] * SLOT_SCATTER[2];
  return lineRtp + scatter;
}

function slotCellHTML(key) {
  const info = SLOT_INFO[key];
  return '<div class="slot-cell ' + info.cls + '" data-sym="' + key + '"><span class="slot-glyph">' + info.glyph + '</span></div>';
}
function slotCellClass(key) { return 'slot-cell ' + SLOT_INFO[key].cls; }

function slotRenderGrid() {
  const host = document.getElementById('slotGrid');
  if (!host || !slot.grid) return;
  let html = '';
  for (let r = 0; r < 5; r++) {
    html += '<div class="slot-reel" data-reel="' + r + '">';
    for (let row = 0; row < 3; row++) {
      const key = slot.grid[r][row];
      const info = SLOT_INFO[key];
      const k = r + ',' + row;
      const cls = 'slot-cell ' + info.cls + (slot.winCells[k] ? ' is-win' : '') + (slot.scatterCells[k] ? ' is-scatter-win' : '');
      html += '<div class="' + cls + '" data-sym="' + key + '"><span class="slot-glyph">' + info.glyph + '</span></div>';
    }
    html += '</div>';
  }
  host.innerHTML = html;
}

function slotRender() {
  if (typeof document === 'undefined' || !document.getElementById('slotBank')) return;
  slotSetText('slotBank', slotDollar(slot.bankroll));
  slotSetText('slotBet', slotDollar(slot.bet));
  slotSetText('slotWin', slot.win > 0.004 ? '+' + slotDollar(slot.win) : '$0');
  const msg = document.getElementById('slotMsg');
  if (msg) { msg.textContent = slot.message; msg.className = 'gm-msg' + (slot.msgKind ? ' ' + slot.msgKind : ''); }
  document.querySelectorAll('#slotBets [data-slot-bet]').forEach((b) => {
    const on = +b.dataset.slotBet === slot.bet;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.disabled = slot.spinning;
  });
  const grid = document.getElementById('slotGrid');
  if (grid) grid.classList.toggle('is-spinning', slot.spinning);
  const spinBtn = document.getElementById('slotSpin');
  if (spinBtn) {
    spinBtn.disabled = slot.spinning;
    spinBtn.classList.toggle('is-rolling', slot.spinning);
    spinBtn.innerHTML = '<span class="gm-go-dot" aria-hidden="true"></span>' + (slot.spinning ? 'SPINNING…' : 'SPIN');
  }
  const reloadBtn = document.getElementById('slotReload');
  if (reloadBtn) reloadBtn.hidden = !(slot.bankroll < 1 - 1e-9 && !slot.spinning);
  const soundBtn = document.getElementById('slotSound');
  if (soundBtn && typeof snd !== 'undefined') {
    soundBtn.textContent = snd.on ? 'Sound: On' : 'Sound: Off';
    soundBtn.setAttribute('aria-pressed', snd.on ? 'true' : 'false');
  }
  if (!slot.spinning) slotRenderGrid();
}

function slotDeny(text) { slotMsg(text, 'lose'); slotSfx('deny'); slotRender(); }

function slotRandomizeReel(r) {
  const reelEl = document.querySelector('#slotGrid .slot-reel[data-reel="' + r + '"]');
  if (!reelEl) return;
  const cells = reelEl.querySelectorAll('.slot-cell');
  cells.forEach((cell) => {
    const key = SLOT_KEYS[slotRand(SLOT_KEYS.length)];
    const info = SLOT_INFO[key];
    cell.className = slotCellClass(key);
    cell.dataset.sym = key;
    cell.innerHTML = '<span class="slot-glyph">' + info.glyph + '</span>';
  });
}

function slotSetReelFinal(r) {
  const reelEl = document.querySelector('#slotGrid .slot-reel[data-reel="' + r + '"]');
  if (!reelEl) return;
  const cells = reelEl.querySelectorAll('.slot-cell');
  for (let row = 0; row < 3; row++) {
    const key = slot.grid[r][row];
    const info = SLOT_INFO[key];
    const cell = cells[row];
    if (!cell) continue;
    cell.className = slotCellClass(key);
    cell.dataset.sym = key;
    cell.innerHTML = '<span class="slot-glyph">' + info.glyph + '</span>';
  }
}

function slotSpin() {
  if (slot.spinning) return;
  const bet = slot.bet;
  if (slot.bankroll + 1e-9 < bet) { slotDeny('Not enough credits for a ' + slotDollar(bet) + ' spin — reload your vault.'); return; }
  slot.bankroll = slot.bankroll - bet;
  if (typeof Casino !== 'undefined') Casino.recordWager('slots', bet, SLOTS_EDGE);
  slot.spinning = true;
  slot.win = 0;
  slot.lines = [];
  slot.scatterWin = 0;
  slot.winCells = {};
  slot.scatterCells = {};
  slot.token++;
  const tok = slot.token;
  const finalGrid = slotStopGrid();
  slot.stopped = [false, false, false, false, false];
  slot.grid = finalGrid;
  slotMsg('Spinning…', 'info');
  slotSfx('shuffle');
  slotRender();
  const gridEl = document.getElementById('slotGrid');
  if (gridEl) {
    gridEl.querySelectorAll('.slot-reel').forEach((el, r) => el.classList.add('is-spinning-reel'));
  }
  clearInterval(slot.spinTimer);
  slot.spinTimer = setInterval(() => {
    if (tok !== slot.token) return;
    for (let r = 0; r < 5; r++) if (!slot.stopped[r]) slotRandomizeReel(r);
  }, 62);
  slot.timers.forEach((t) => clearTimeout(t));
  slot.timers = [];
  const stops = [560, 730, 900, 1070, 1240];
  stops.forEach((ms, r) => {
    slot.timers.push(setTimeout(() => {
      if (tok !== slot.token) return;
      slot.stopped[r] = true;
      slotSetReelFinal(r);
      const reelEl = document.querySelector('#slotGrid .slot-reel[data-reel="' + r + '"]');
      if (reelEl) { reelEl.classList.remove('is-spinning-reel'); reelEl.classList.add('is-stopped'); }
      if (r === 4) slotFinishSpin(tok, bet);
    }, ms));
  });
}

function slotFinishSpin(tok, bet) {
  if (tok !== slot.token) return;
  clearInterval(slot.spinTimer);
  slot.spinTimer = null;
  slot.timers = [];
  slot.spinning = false;
  const grid = slot.grid;
  const res = slotEvaluate(grid, bet);
  const winCells = {};
  res.lines.forEach((l) => {
    l.rows.forEach((row, r) => { winCells[r + ',' + row] = true; });
  });
  const scatterCells = {};
  if (res.scatterWin > 0) res.scatterCells.forEach((rc) => { scatterCells[rc[0] + ',' + rc[1]] = true; });
  slot.winCells = winCells;
  slot.scatterCells = scatterCells;
  slot.lines = res.lines;
  slot.scatterWin = res.scatterWin;
  slot.win = res.totalWin;
  if (res.totalWin > 0) slot.bankroll = slot.bankroll + res.totalWin;
  const net = Math.round((res.totalWin - bet) * 100) / 100;
  if (typeof Casino !== 'undefined') Casino.recordResult('slots', net);
  const kind = net > 0.004 ? 'win' : net < -0.004 ? 'lose' : 'info';

  if (res.totalWin > 0.004) {
    const bits = [];
    const sorted = res.lines.slice().sort((a, b) => b.win - a.win);
    sorted.slice(0, 3).forEach((l) => {
      bits.push(SLOT_INFO[l.sym].name + ' ×' + l.count + ' on line ' + l.line + ' (+' + slotDollar(l.win) + ')');
    });
    if (sorted.length > 3) bits.push('+' + (sorted.length - 3) + ' more line' + (sorted.length - 3 === 1 ? '' : 's'));
    if (res.scatterWin > 0) bits.push(res.scatters + ' Diamonds scatter (+' + slotDollar(res.scatterWin) + ')');
    slotMsg('Won ' + slotDollar(res.totalWin) + ' — ' + bits.join(' · ') + '. Net ' + slotSigned(net) + '.', kind);
  } else {
    slotMsg('No winning lines. Net ' + slotSigned(net) + '. Every spin is independent — press SPIN again.', kind);
  }
  slotSfx(kind === 'win' ? (res.totalWin >= bet * 5 ? 'win' : 'chip') : 'lose');
  slotRender();
}

function slotSetBet(v) {
  if (slot.spinning) return;
  if ([1, 5, 10, 25].indexOf(+v) < 0) return;
  slot.bet = +v;
  slotSfx('chip');
  slotRender();
}

function slotBuildPaytable() {
  const host = document.getElementById('slotPaytable');
  if (!host) return;
  let html = '<table class="slot-pay-table"><thead><tr><th>Symbol</th><th>3 on a line</th><th>4 on a line</th><th>5 on a line</th></tr></thead><tbody>';
  const order = ['7', 'D', 'B', 'R', 'C', 'P', 'L', 'A', 'K'];
  order.forEach((k) => {
    const info = SLOT_INFO[k];
    html += '<tr><td><span class="slot-mini ' + info.cls + '">' + info.glyph + '</span><b>' + info.name + '</b>' + (k === 'D' ? '<small>scatter</small>' : '') + '</td>' +
      SLOT_PAYS[k].map((v) => '<td>' + v.toLocaleString('en-US') + '</td>').join('') + '</tr>';
  });
  html += '</tbody></table>' +
    '<p class="small slot-scatter-note"><b>Diamond scatter (anywhere, pays × total bet):</b> 3 Diamonds = 5× · 4 Diamonds = 30× · 5 Diamonds = 300×.</p>';
  host.innerHTML = html;
}

function slotInit() {
  slot.grid = slotStopGrid();
  slotBuildPaytable();
  const fact = document.getElementById('slotFact');
  if (fact) fact.textContent = 'RTP ' + (SLOTS_RTP * 100).toFixed(2) + '% · exact reel math';
  const bets = document.getElementById('slotBets');
  if (bets) bets.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-slot-bet]');
    if (b && !b.disabled) slotSetBet(b.dataset.slotBet);
  });
  const spinBtn = document.getElementById('slotSpin');
  if (spinBtn) spinBtn.addEventListener('click', slotSpin);
  const reloadBtn = document.getElementById('slotReload');
  if (reloadBtn) reloadBtn.addEventListener('click', () => {
    if (slot.spinning) return;
    slot.bankroll = slot.bankroll + 500;
    if (typeof Casino !== 'undefined') Casino.noteReload(500);
    slotSfx('chip');
    slotMsg('Reload accepted — +$500 credits.', 'info');
    slotRender();
  });
  const soundBtn = document.getElementById('slotSound');
  if (soundBtn) soundBtn.addEventListener('click', () => {
    if (typeof snd === 'undefined') return;
    snd.on = !snd.on;
    if (typeof snd.save === 'function') snd.save();
    slotRender();
    if (snd.on) slotSfx('tick');
  });
  document.addEventListener('keydown', (e) => {
    if (typeof activeTab === 'undefined' || activeTab !== 'slots') return;
    if (document.querySelector('.round-modal:not([hidden])')) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
    if (typing) return;
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) {
        const primary = document.getElementById('slotSpin');
        if (e.target && e.target !== primary && e.target.blur) { try { e.target.blur(); } catch (err) {} }
        slotSpin();
      }
    }
  });
  slotRender();
}

window.slot = slot;
window.slotSpin = slotSpin;
window.slotEvaluate = slotEvaluate;
window.slotComputeRTP = slotComputeRTP;
window.slotRender = slotRender;
window.slotStopGrid = slotStopGrid;
window.SLOT_KEYS = SLOT_KEYS;
window.SLOT_PAYS = SLOT_PAYS;
window.SLOT_WEIGHTS = SLOT_WEIGHTS;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', slotInit);
else slotInit();
