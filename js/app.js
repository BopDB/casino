'use strict';
/* ============================================================
   CountLab — Hi-Lo blackjack counting trainer
   ============================================================ */
const $  = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const SUITS = [
  { s: '♠', red: false },
  { s: '♥', red: true },
  { s: '♦', red: true },
  { s: '♣', red: false }
];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function rankValue(r) {
  if (r === 'A') return -1;
  if (r === '2' || r === '3' || r === '4' || r === '5' || r === '6') return 1;
  if (r === '7' || r === '8' || r === '9') return 0;
  return -1; // 10, J, Q, K
}

function buildDeck(copies = 1) {
  const d = [];
  for (let c = 0; c < copies; c++) {
    for (const su of SUITS) {
      for (const r of RANKS) d.push({ r, s: su.s, red: su.red, v: rankValue(r) });
    }
  }
  return d;
}

function randInt(n) {
  try {
    if (window.crypto && window.crypto.getRandomValues) {
      const limit = Math.floor(0x100000000 / n) * n;
      const buf = new Uint32Array(1);
      let x;
      do { window.crypto.getRandomValues(buf); x = buf[0]; } while (x >= limit);
      return x % n;
    }
  } catch (e) { /* fall through */ }
  return Math.floor(Math.random() * n);
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* display formatting */
const fmt = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0');
const fmtDec = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
const fmtNum = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + String(Math.round(v * 100) / 100);
const num1 = (x) => String(Math.round(x * 10) / 10);
/* True count the way it is counted at a real table: divide, then drop the
   fraction and keep the whole number (truncate toward zero). +9 ÷ 6 = +1.5 → +1; −9 ÷ 6 → −1. */
function tcWhole(rc, decks) {
  if (!decks || decks <= 0) return 0;
  const n = Math.floor(Math.abs(rc) / decks + 1e-9);
  return rc < 0 ? -n : n;
}
const tcRaw1 = (rc, decks) => (!decks || decks <= 0 ? 0 : Math.round((rc / decks) * 10) / 10);
const pct = (a, b) => Math.round((a / b) * 100) + '%';

function parseIntLoose(s) {
  s = String(s).trim().replace(/[−–—]/g, '-').replace(/^\+/, '').replace(/\s+/g, '');
  if (!/^-?\d+$/.test(s)) return NaN;
  return parseInt(s, 10);
}

function parseFloatLoose(s) {
  s = String(s).trim().replace(/[−–—]/g, '-').replace(/,/g, '.').replace(/^\+/, '').replace(/\s+/g, '');
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(s)) return NaN;
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : NaN;
}

function cardEl(card, opts = {}) {
  const d = document.createElement('div');
  d.className = 'card' + (card.red ? ' red' : '') + (opts.cls ? ' ' + opts.cls : '');
  d.innerHTML = '<div class="corner">' + card.r + '<small>' + card.s + '</small></div>' +
                '<div class="pip">' + card.s + '</div>';
  return d;
}

/* ============================================================
   Stats (localStorage)
   ============================================================ */
const STORE_KEY = 'countlab_v1';
function defaultStats() {
  return { sprintBest: 0, sprintRounds: 0, countRounds: 0, countCorrect: 0, tcRounds: 0, tcCorrect: 0, tableRounds: 0, tableCorrect: 0, tableEstRounds: 0, tableEstGood: 0, freezeRounds: 0, freezeCorrect: 0, freezeMoves: 0, freezeMovesCorrect: 0, bookHands: 0, bookMoves: 0, bookMovesCorrect: 0 };
}
let stats = defaultStats();
try {
  const raw = localStorage.getItem(STORE_KEY);
  if (raw) stats = Object.assign(defaultStats(), JSON.parse(raw));
} catch (e) { /* storage unavailable — keep in-memory */ }

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(stats)); } catch (e) {}
  refreshStatsUI();
}

function refreshStatsUI() {
  $('#lrnSprintBest').textContent = stats.sprintBest;
  $('#lrnTableAcc').textContent = stats.tableRounds ? pct(stats.tableCorrect, stats.tableRounds) : '—';
  $('#lrnTableAcc').title = stats.tableRounds ? stats.tableCorrect + ' of ' + stats.tableRounds + ' correct' : '';
  $('#lrnCountAcc').textContent = stats.countRounds ? pct(stats.countCorrect, stats.countRounds) : '—';
  $('#lrnCountAcc').title = stats.countRounds ? stats.countCorrect + ' of ' + stats.countRounds + ' correct' : '';
  $('#lrnTcAcc').textContent = stats.tcRounds ? pct(stats.tcCorrect, stats.tcRounds) : '—';
  $('#lrnTcAcc').title = stats.tcRounds ? stats.tcCorrect + ' of ' + stats.tcRounds + ' correct' : '';
  $('#spBest').textContent = stats.sprintBest;
  $('#ctRounds').textContent = stats.countRounds;
  $('#ctAcc').textContent = stats.countRounds ? pct(stats.countCorrect, stats.countRounds) : '—';
  $('#ctStreak').textContent = count.streak;
  $('#tcRounds').textContent = stats.tcRounds;
  $('#tcAcc').textContent = stats.tcRounds ? pct(stats.tcCorrect, stats.tcRounds) : '—';
  $('#tcStreak').textContent = tc.streak;
  $('#tbAcc').textContent = stats.tableRounds ? pct(stats.tableCorrect, stats.tableRounds) : '—';
  $('#tbAcc').title = stats.tableRounds ? stats.tableCorrect + ' of ' + stats.tableRounds + ' running counts right' : '';
  const estEl = $('#tbEstAcc');
  if (estEl) {
    estEl.textContent = stats.tableEstRounds ? pct(stats.tableEstGood, stats.tableEstRounds) : '—';
    estEl.title = stats.tableEstRounds ? stats.tableEstGood + ' of ' + stats.tableEstRounds + ' tray reads within half a deck' : '';
  }
  if ($('#fzRounds')) freezeUpdateHud();
  const bbAcc = $('#bbAcc');
  if (bbAcc) {
    bbAcc.textContent = stats.bookMoves ? pct(stats.bookMovesCorrect || 0, stats.bookMoves) : '—';
    bbAcc.title = stats.bookMoves ? (stats.bookMovesCorrect || 0) + ' of ' + stats.bookMoves + ' decisions matched basic strategy' : '';
  }
  const bbStreak = $('#bbStreak');
  if (bbStreak) bbStreak.textContent = (typeof tbl !== 'undefined' && tbl) ? (tbl.bookStreak || 0) : 0;
}

/* ============================================================
   Tabs
   ============================================================ */
let activeTab = 'casino';
const TRAIN_TABS = { basic: 'Basic Strategy', learn: 'Learn', sprint: 'Value Sprint', count: 'Count Drill', truecount: 'True Count' };

function showTab(name) {
  if (name === activeTab) return;
  if (window.mpActive && typeof mpLeaveOnTabSwitch === 'function') mpLeaveOnTabSwitch();
  if (activeTab === 'sprint') sprintAbort();
  if (activeTab === 'count') countAbort();
  if (activeTab === 'learn') freezeAbort();
  activeTab = name;
  const section = name === 'basic' ? 'table' : name;
  $$('#tabs > button[data-tab]').forEach((b) => {
    const on = b.dataset.tab === name;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const trainBtn = document.getElementById('navTrain');
  if (trainBtn) {
    const isTrain = Object.prototype.hasOwnProperty.call(TRAIN_TABS, name);
    trainBtn.classList.toggle('active', isTrain);
    trainBtn.setAttribute('aria-expanded', 'false');
    trainBtn.title = isTrain ? 'Training: ' + TRAIN_TABS[name] : 'Blackjack training: basic strategy, counting lessons and drills';
    const lab = trainBtn.querySelector('.train-label');
    if (lab) lab.textContent = isTrain ? TRAIN_TABS[name] : 'Train';
    const menu = document.getElementById('trainMenu');
    if (menu) menu.hidden = true;
    $$('#trainMenu button[data-tab]').forEach((b) => { b.classList.toggle('on', b.dataset.tab === name); b.setAttribute('aria-current', b.dataset.tab === name ? 'true' : 'false'); });
  }
  $$('.tab').forEach((s) => s.classList.toggle('active', s.id === 'tab-' + section));
  if (typeof tableSetMode === 'function') tableSetMode(name === 'basic' ? 'book' : 'count');
  if ((name === 'table' || name === 'basic') && typeof window.tableEnsureStarted === 'function') window.tableEnsureStarted();
  if ((name === 'table' || name === 'basic') && typeof updateTableUI === 'function') updateTableUI();
  if (name === 'truecount') {
    if (tc.phase === 'dev') tcNew();
    else if (tc.phase === 'ask') setTimeout(() => $('#tcInput').focus(), 30);
  }
  if (name === 'learn') refreshStatsUI();
  if (typeof tableFitLater === 'function') requestAnimationFrame(tableFitLater);
  if (typeof Casino !== 'undefined' && Casino.onShowTab) Casino.onShowTab(name);
  try { sessionStorage.setItem('countlab_tab', name); } catch (err) {}
  try { if (location.hash !== '#/' + name) history.replaceState(null, '', '#/' + name); } catch (err) { try { location.hash = '#/' + name; } catch (e2) {} }
  window.scrollTo(0, 0);
  const tabsEl = document.getElementById('tabs');
  if (tabsEl) {
    const activeBtn = tabsEl.querySelector('button.active');
    if (activeBtn) {
      const r = activeBtn.getBoundingClientRect();
      const tr = tabsEl.getBoundingClientRect();
      if (r.left < tr.left || r.right > tr.right) {
        tabsEl.scrollLeft += (r.left + r.width / 2) - (tr.left + tr.width / 2);
      }
    }
  }
}

/* ============================================================
   VALUE SPRINT
   ============================================================ */
const SPRINT_SECONDS = 60;
const sprint = {
  active: false, phase: 'idle', score: 0, answered: 0, correct: 0,
  streak: 0, bestStreak: 0, deck: [], current: null, locked: false,
  endAt: 0, timer: null, lockTimer: null
};

function sprintSetPhase(phase) {
  sprint.phase = phase;
  $('#sprintIdle').hidden = phase !== 'idle';
  $('#sprintPlay').hidden = phase !== 'play';
  $('#sprintDone').hidden = phase !== 'done';
  $('#sprintAnswers').classList.toggle('off', phase !== 'play');
  $('#sprintStart').disabled = phase === 'play';
  $('#sprintStart').textContent = phase === 'play' ? 'Sprint running…' : 'Start 60s sprint';
  if (phase !== 'play') {
    $('#sprintFlash').textContent = '';
    $('#sprintFlash').className = 'flash';
  }
}

function updateSprintHud() {
  $('#spScore').textContent = sprint.score;
  $('#spStreak').textContent = sprint.streak;
  $('#spAcc').textContent = sprint.answered ? pct(sprint.correct, sprint.answered) : '—';
  $('#spBest').textContent = stats.sprintBest;
}

function sprintStart() {
  clearInterval(sprint.timer);
  clearTimeout(sprint.lockTimer);
  sprint.active = true;
  sprint.score = 0;
  sprint.answered = 0;
  sprint.correct = 0;
  sprint.streak = 0;
  sprint.bestStreak = 0;
  sprint.locked = false;
  sprint.deck = shuffle(buildDeck(6));
  sprint.endAt = performance.now() + SPRINT_SECONDS * 1000;
  sprintSetPhase('play');
  $('#spBar').style.width = '100%';
  $('#spTime').textContent = SPRINT_SECONDS.toFixed(1);
  sprintNextCard();
  updateSprintHud();
  sprint.timer = setInterval(sprintTick, 100);
}

function sprintNextCard() {
  if (!sprint.deck.length) sprint.deck = shuffle(buildDeck(6));
  sprint.current = sprint.deck.pop();
  sprint.locked = false;
  const holder = $('#sprintCard');
  holder.innerHTML = '';
  holder.appendChild(cardEl(sprint.current, { cls: 'flip' }));
}

function sprintAnswer(v) {
  if (!sprint.active || sprint.locked || sprint.phase !== 'play') return;
  sprint.answered++;
  const flash = $('#sprintFlash');
  if (v === sprint.current.v) {
    sprint.correct++;
    sprint.score++;
    sprint.streak++;
    if (sprint.streak > sprint.bestStreak) sprint.bestStreak = sprint.streak;
    flash.textContent = '';
    flash.className = 'flash';
    sprintNextCard();
    updateSprintHud();
  } else {
    sprint.locked = true;
    sprint.streak = 0;
    flash.textContent = '✗  ' + sprint.current.r + ' = ' + fmt(sprint.current.v);
    flash.className = 'flash bad';
    updateSprintHud();
    sprint.lockTimer = setTimeout(() => {
      if (!sprint.active) return;
      sprintNextCard();
      flash.textContent = '';
      flash.className = 'flash';
    }, 600);
  }
}

function sprintTick() {
  const left = Math.max(0, sprint.endAt - performance.now());
  $('#spTime').textContent = (left / 1000).toFixed(1);
  $('#spBar').style.width = (left / (SPRINT_SECONDS * 1000)) * 100 + '%';
  if (left <= 0) sprintEnd();
}

function sprintEnd() {
  if (!sprint.active) return;
  sprint.active = false;
  clearInterval(sprint.timer);
  clearTimeout(sprint.lockTimer);
  $('#spTime').textContent = '0.0';
  $('#spBar').style.width = '0%';

  const isBest = sprint.score > stats.sprintBest;
  if (isBest) stats.sprintBest = sprint.score;
  stats.sprintRounds++;

  sprintSetPhase('done');
  const acc = sprint.answered ? Math.round((sprint.correct / sprint.answered) * 100) : 0;
  $('#srScore').textContent = sprint.score;
  $('#srAcc').textContent = sprint.answered ? acc + '%' : '—';
  $('#srStreak').textContent = sprint.bestStreak;
  $('#srBest').textContent = stats.sprintBest;

  const msg = $('#srMsg');
  if (isBest && sprint.score > 0) {
    msg.textContent = '★ New personal best!';
    msg.className = 'pill gold';
  } else if (acc >= 95) {
    msg.textContent = 'Lightning fast and accurate';
    msg.className = 'pill';
  } else if (acc >= 85) {
    msg.textContent = 'Solid — speed comes with reps';
    msg.className = 'pill';
  } else {
    msg.textContent = 'Aim for accuracy first, then speed';
    msg.className = 'pill';
  }
  updateSprintHud();
  save();
}

function sprintAbort() {
  sprint.active = false;
  sprint.locked = false;
  clearInterval(sprint.timer);
  clearTimeout(sprint.lockTimer);
  sprint.score = 0;
  sprint.answered = 0;
  sprint.correct = 0;
  sprint.streak = 0;
  sprint.bestStreak = 0;
  $('#sprintCard').innerHTML = '';
  $('#spTime').textContent = SPRINT_SECONDS.toFixed(1);
  $('#spBar').style.width = '100%';
  sprintSetPhase('idle');
  updateSprintHud();
}

/* ============================================================
   COUNT DRILL
   ============================================================ */
const count = {
  active: false, phase: 'idle', n: 20, hand: 1, start: 0, speed: 900, manual: false,
  cards: [], chain: [], idx: -1, total: 0, streak: 0, timer: null, timers: []
};

function countClearTimers() {
  if (count.timer) { clearTimeout(count.timer); count.timer = null; }
  count.timers.forEach((t) => clearTimeout(t));
  count.timers = [];
}

function countSetPhase(phase) {
  count.phase = phase;
  $('#countIdle').hidden = phase !== 'idle';
  $('#countDeal').hidden = !(phase === 'countdown' || phase === 'deal');
  $('#countAnswer').hidden = phase !== 'answer';
  $('#countFeedback').hidden = phase !== 'feedback';
  $('#countStart').disabled = !(phase === 'idle' || phase === 'feedback');
  const locked = phase === 'countdown' || phase === 'deal' || phase === 'answer';
  $$('#countHandCtl button, #countStartCtl button').forEach((b) => { b.disabled = locked; });
  if (phase !== 'deal') $('#countNextBtn').hidden = true;
}

function setCountN(n) {
  count.n = n;
  $$('#countNCtl button').forEach((b) => b.classList.toggle('on', +b.dataset.n === n));
  if (count.phase === 'idle') $('#ctProgress').textContent = '0 / ' + n;
}

function countRefreshHint() {
  const hint = $('#countModeHint');
  if (!hint) return;
  let t = count.hand === 1
    ? 'One card at a time. Pick 2, 3 or 5 cards per hand to practise full hands.'
    : 'Each step shows a full ' + count.hand + '-card hand — add the whole hand\u2019s value to your running count, then continue.';
  if (count.start < 0) {
    const hole = Math.abs(count.start);
    t += ' Starting at ' + fmt(count.start) + ' (' + hole + ' in the hole): a high card digs 1 deeper, a low card pays off 1.';
  }
  hint.textContent = t;
}

function setCountHand(v) {
  v = +v;
  count.hand = [1, 2, 3, 5].indexOf(v) >= 0 ? v : 1;
  $$('#countHandCtl button').forEach((b) => b.classList.toggle('on', +b.dataset.hand === count.hand));
  countRefreshHint();
  const btn = $('#countNextBtn');
  if (btn) btn.innerHTML = (count.hand > 1 ? 'Next hand' : 'Next card') + ' <kbd>Space</kbd>';
  if (count.phase === 'idle') $('#ctProgress').textContent = '0 / ' + count.n;
}

function setCountStart(v) {
  v = +v;
  count.start = [-6, -3, 0].indexOf(v) >= 0 ? v : 0;
  $$('#countStartCtl button').forEach((b) => b.classList.toggle('on', +b.dataset.start === count.start));
  countRefreshHint();
}

function setCountSpeed(v) {
  v = String(v);
  count.manual = v === 'manual';
  count.speed = count.manual ? 0 : +v;
  $$('#countSpeedCtl button').forEach((b) => b.classList.toggle('on', b.dataset.speed === v));
}

function countStart() {
  countClearTimers();
  count.active = true;
  count.cards = shuffle(buildDeck(1)).slice(0, count.n);
  count.chain = [];
  count.total = count.start;
  count.idx = -1;
  $('#countCard').innerHTML = '';
  $('#countCard').className = '';
  $('#countNextBtn').hidden = true;
  $('#countNextBtn').innerHTML = (count.hand > 1 ? 'Next hand' : 'Next card') + ' <kbd>Space</kbd>';
  countSetPhase('countdown');
  $('#countCountdown').hidden = false;
  $('#ctProgress').textContent = '0 / ' + count.n;
  $('#ctBar').style.width = '0%';

  const seq = ['3', '2', '1', 'GO'];
  let step = 0;
  const tick = () => {
    if (!count.active) return;
    if (step < seq.length) {
      const cd = $('#countCountdown');
      cd.textContent = seq[step];
      cd.classList.remove('pulse');
      void cd.offsetWidth;
      cd.classList.add('pulse');
      step++;
      count.timers.push(setTimeout(tick, 520));
    } else {
      $('#countCountdown').hidden = true;
      count.phase = 'deal';
      if (count.manual) {
        countRevealNext();
      } else {
        count.timer = setTimeout(countDealLoop, 220);
      }
    }
  };
  tick();
}

function countDealLoop() {
  if (!count.active || count.phase !== 'deal') return;
  countRevealNext();
  if (!count.active) return;
  if (count.idx >= count.n - 1) {
    count.timers.push(setTimeout(() => { if (count.active) countFinishDeal(); }, 450));
  } else {
    count.timer = setTimeout(countDealLoop, count.speed);
  }
}

function countRevealNext() {
  if (!count.active || count.phase !== 'deal' || count.idx >= count.n - 1) return;
  const batch = [];
  for (let k = 0; k < count.hand && count.idx < count.n - 1; k++) {
    count.idx++;
    const card = count.cards[count.idx];
    count.chain.push(card);
    batch.push(card);
  }
  if (!batch.length) return;
  const holder = $('#countCard');
  holder.innerHTML = '';
  holder.className = 'count-hand hand-' + batch.length;
  batch.forEach((card, i) => {
    const el = cardEl(card, { cls: 'flip' });
    el.style.animationDelay = (i * 45) + 'ms';
    holder.appendChild(el);
  });
  $('#ctProgress').textContent = (count.idx + 1) + ' / ' + count.n;
  $('#ctBar').style.width = ((count.idx + 1) / count.n) * 100 + '%';

  if (count.idx >= count.n - 1) {
    $('#countNextBtn').hidden = true;
    if (count.manual) {
      count.timers.push(setTimeout(() => { if (count.active) countFinishDeal(); }, count.hand > 1 ? 700 : 350));
    }
  } else if (count.manual) {
    $('#countNextBtn').hidden = false;
    $('#countNextBtn').innerHTML = (count.hand > 1 ? 'Next hand' : 'Next card') + ' <kbd>Space</kbd>';
  }
}

function countFinishDeal() {
  if (!count.active) return;
  count.total = count.start + count.cards.reduce((s, c) => s + c.v, 0);
  countSetPhase('answer');
  const inp = $('#countInput');
  inp.value = '';
  inp.classList.remove('bad');
  inp.placeholder = 'e.g. ' + (count.total === 0 ? '0' : fmt(count.total > 0 ? 2 : -2));
  setTimeout(() => inp.focus(), 40);
}

function countSubmit() {
  if (count.phase !== 'answer') return;
  const inp = $('#countInput');
  const val = parseIntLoose(inp.value);
  if (Number.isNaN(val)) {
    inp.classList.add('bad');
    inp.value = '';
    inp.placeholder = 'Whole number, e.g. -3';
    inp.focus();
    return;
  }
  const ok = val === count.total;
  count.active = false;
  countClearTimers();
  stats.countRounds++;
  if (ok) { stats.countCorrect++; count.streak++; } else { count.streak = 0; }

  let run = count.start;
  let items = '';
  const seqItem = (c) => {
    run += c.v;
    const cls = c.v > 0 ? 'plus' : c.v < 0 ? 'minus' : 'zero';
    return '<div class="seq-item">' +
      '<span class="mini' + (c.red ? ' red' : '') + '"><b>' + c.r + '</b><i>' + c.s + '</i></span>' +
      '<span class="tag ' + cls + '">' + fmt(c.v) + '</span>' +
      '<span class="run">RC ' + fmt(run) + '</span>' +
      '</div>';
  };
  if (count.hand > 1) {
    for (let h = 0, i = 0; i < count.chain.length; h++) {
      const batch = count.chain.slice(i, i + count.hand);
      let handSum = 0;
      let inner = '';
      batch.forEach((c) => { handSum += c.v; inner += seqItem(c); });
      items += '<div class="seq-hand">' +
        '<span class="seq-hand-tag">Hand ' + (h + 1) + '<b>' + fmt(handSum) + '</b></span>' +
        inner + '</div>';
      i += count.hand;
    }
  } else {
    count.chain.forEach((c) => { items += seqItem(c); });
  }
  const diff = val - count.total;
  const startHole = count.start < 0 ? ' (' + Math.abs(count.start) + ' in the hole)' : '';
  const startNote = count.start !== 0 ? ' Started at ' + fmt(count.start) + startHole + '.' : '';
  const startChip = count.start !== 0
    ? '<div class="seq-start">Start <b>' + fmt(count.start) + '</b>' + startHole + '</div>'
    : '';
  const fb = $('#countFeedback');
  fb.innerHTML =
    '<div class="fb-head ' + (ok ? 'ok' : 'bad') + '">' +
      '<span class="fb-icon">' + (ok ? '✓' : '✗') + '</span>' +
      '<div><b>' + (ok ? 'Correct!' : 'Not quite — off by ' + Math.abs(diff)) + '</b>' +
      '<span>Running count was <b>' + fmt(count.total) + '</b> (you said ' + fmt(val) + ').' + startNote + '</span></div>' +
    '</div>' +
    '<div class="seq">' + startChip + items + '</div>' +
    '<div class="fb-actions"><button class="btn primary" id="countNextRound" type="button">Next round <kbd>Enter</kbd></button></div>';
  countSetPhase('feedback');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  save();
}

function countAbort() {
  count.active = false;
  countClearTimers();
  count.idx = -1;
  count.chain = [];
  $('#countCard').innerHTML = '';
  $('#countCard').className = '';
  $('#countNextBtn').innerHTML = (count.hand > 1 ? 'Next hand' : 'Next card') + ' <kbd>Space</kbd>';
  $('#countCountdown').hidden = true;
  $('#ctBar').style.width = '0%';
  $('#ctProgress').textContent = '0 / ' + count.n;
  countSetPhase('idle');
}

/* ============================================================
   TRUE COUNT
   ============================================================ */
const tc = { rc: 0, total: 6, dealt: 2, remaining: 4, answer: 0, phase: 'dev', streak: 0 };

function betAdvice(t) {
  if (t >= 4) return { bet: '4+ units', ins: true, units: 4 };
  if (t >= 3) return { bet: '3 units', ins: true, units: 3 };
  if (t >= 2) return { bet: '2 units', ins: false, units: 2 };
  return { bet: '1 unit (min)', ins: false, units: 1 };
}

function edgeTxt(t) {
  const e = 0.5 * t - 0.5;
  return (e > 0 ? '+' : e < 0 ? '−' : '') + Math.abs(e).toFixed(1) + '%';
}

/* plain-English shortcut for dividing by a whole number of decks (1-6) */
function tcShortcut(rem) {
  return rem === 1 ? 'the RC stays the same'
    : rem === 2 ? 'halve the RC'
    : rem === 3 ? 'split the RC into thirds (3 → 1, 6 → 2, 9 → 3, 12 → 4)'
    : rem === 4 ? 'quarter the RC (halve it twice)'
    : rem === 5 ? 'double the RC, then divide by 10'
    : rem === 6 ? 'halve the RC, then divide by 3'
    : 'divide the RC by ' + rem;
}
function tcHow(rc, rem) {
  const a = tcWhole(rc, rem);
  const raw = tcRaw1(rc, rem);
  const end = raw === a ? fmt(a) + '.' : fmtDec(raw) + ' → drop the fraction → ' + fmt(a) + '.';
  if (rem === 1) return 'Easy way: 1 deck left → the RC stays the same → ' + fmt(a) + '.';
  if (rem === 2) return 'Easy way: 2 decks left → halve ' + fmt(rc) + ' → ' + end;
  if (rem === 3) return 'Easy way: 3 decks left → thirds: “3 × what = ' + fmt(rc) + '?” → ' + end + ' (3→+1 · 6→+2 · 9→+3 · 12→+4)';
  if (rem === 4) return 'Easy way: 4 decks left → quarter it: halve ' + fmt(rc) + ' twice → ' + end;
  if (rem === 5) return 'Easy way: 5 decks left → double ' + fmt(rc) + ' to ' + fmtNum(rc * 2) + ', then ÷10 → ' + end;
  if (rem === 6) return 'Easy way: 6 decks left → halve ' + fmt(rc) + ' to ' + fmtNum(rc / 2) + ', then ÷3 → ' + end;
  return 'TC = ' + fmt(rc) + ' ÷ ' + rem + ' = ' + end;
}

function tcNew() {
  /* whole-deck scenarios only: 1-5 whole decks remain, so the division is simple */
  tc.total = [4, 5, 6][Math.floor(Math.random() * 3)];
  tc.dealt = 1 + Math.floor(Math.random() * (tc.total - 1));   /* 1 .. total-1 full decks in the tray */
  tc.remaining = tc.total - tc.dealt;                          /* 1 .. total-1 whole decks left */

  const maxNeg = Math.min(10, Math.max(2, tc.remaining * 2));
  const maxPos = Math.min(20, Math.max(4, tc.remaining * 4));
  let rc = Math.floor(Math.random() * (maxPos + maxNeg + 1)) - maxNeg;
  if (rc === 0 && Math.random() < 0.7) rc = Math.random() < 0.5 ? -1 : 1;
  tc.rc = rc;
  tc.answer = tcWhole(tc.rc, tc.remaining);
  tc.phase = 'ask';

  $('#tcShoe').textContent = tc.total + ' decks';
  $('#tcDealt').textContent = String(tc.dealt);
  $('#tcRemain').textContent = String(tc.remaining);
  $('#tcRc').textContent = fmt(tc.rc);

  let slots = '';
  for (let i = 0; i < tc.total; i++) {
    const filled = i < tc.dealt;
    slots += '<span class="trayslot' + (filled ? ' filled' : '') + '" title="' + (filled ? 'dealt' : 'still in the shoe') + '"></span>';
  }
  $('#tcTray').innerHTML = slots;

  const askHint = $('#tcAskHint');
  if (askHint) {
    askHint.innerHTML = 'Whole-deck shortcut for <b>' + tc.remaining + '</b> deck' + (tc.remaining === 1 ? '' : 's') + ' left: <b>' + tcShortcut(tc.remaining) + '</b>.';
  }

  const inp = $('#tcInput');
  inp.value = '';
  inp.classList.remove('bad');
  inp.placeholder = 'e.g. 2';
  $('#tcAsk').hidden = false;
  $('#tcFeedback').hidden = true;
  refreshStatsUI();
  setTimeout(() => inp.focus(), 30);
}

function tcSubmit() {
  if (tc.phase !== 'ask') return;
  const inp = $('#tcInput');
  const val = parseIntLoose(inp.value);
  if (Number.isNaN(val)) {
    inp.classList.add('bad');
    inp.value = '';
    inp.placeholder = 'Whole number, e.g. 2';
    inp.focus();
    return;
  }
  const ok = val === tc.answer;
  tc.phase = 'feedback';
  stats.tcRounds++;
  if (ok) { stats.tcCorrect++; tc.streak++; } else { tc.streak = 0; }

  const adv = betAdvice(tc.answer);
  const rawAns = tcRaw1(tc.rc, tc.remaining);
  const eqTxt = rawAns === tc.answer
    ? fmt(tc.rc) + ' ÷ ' + tc.remaining + ' = <b>' + fmt(tc.answer) + '</b>'
    : fmt(tc.rc) + ' ÷ ' + tc.remaining + ' = ' + fmtDec(rawAns) + ' → <b>' + fmt(tc.answer) + '</b> (drop the fraction)';
  const fb = $('#tcFeedback');
  fb.innerHTML =
    '<div class="fb-head ' + (ok ? 'ok' : 'bad') + '">' +
      '<span class="fb-icon">' + (ok ? '✓' : '✗') + '</span>' +
      '<div><b>' + (ok ? 'Correct!' : 'Not quite') + '</b>' +
      '<span>' + (ok ? '' : 'You said ' + fmt(val) + ' — ') +
      'TC = RC ÷ decks left = ' + eqTxt + '</span></div>' +
    '</div>' +
    '<div class="tc-how"><b>' + tcHow(tc.rc, tc.remaining) + '</b><span>True count is always a whole number — divide, then drop the fraction. Only 1-6 whole decks left? Use the shortcut chips under the question instead of long division.</span></div>' +
    '<div class="tc-advice">' +
      '<div><span>Recommended bet</span><b>' + adv.bet + '</b></div>' +
      '<div><span>Insurance</span><b>' + (adv.ins ? 'Take it' : 'Decline') + '</b></div>' +
      '<div><span>Approx. edge</span><b>' + edgeTxt(tc.answer) + '</b></div>' +
    '</div>' +
    '<div class="fb-actions"><button class="btn primary" id="tcNext" type="button">Next question <kbd>Enter</kbd></button></div>';

  $('#tcAsk').hidden = true;
  fb.hidden = false;
  $('#tcNext').addEventListener('click', tcNew);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  save();
}

/* ============================================================
   LEARN PANES (sub-tabs)
   ============================================================ */
function showLearnPane(name) {
  const nav = $('#learnNav');
  if (!nav) return;
  const known = $$('#learnNav button[data-learn]').some((b) => b.dataset.learn === name);
  if (!known) name = 'count';
  $$('#learnNav button[data-learn]').forEach((b) => {
    const on = b.dataset.learn === name;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  $$('#tab-learn .learn-pane').forEach((p) => {
    const on = p.dataset.pane === name;
    p.classList.toggle('active', on);
    p.hidden = !on;
  });
}
$('#learnNav').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-learn]');
  if (b) showLearnPane(b.dataset.learn);
});
$$('[data-learn-goto]').forEach((b) => b.addEventListener('click', () => showLearnPane(b.dataset.learnGoto)));

/* ============================================================
   FREEZE DRILL (Learn tab)
   Deals a small round (Player 2 + You vs dealer) one card at a
   time, stops on your move, then makes you keep the count through
   your hit and the dealer's draw. Trains the "freeze & count"
   routine and the "lost it? reset to 0" recovery habit.
   ============================================================ */
const freeze = {
  phase: 'idle', deck: [], p2: [], you: [], dealer: [], hole: null, holeEl: null, up: null,
  holeRevealed: false, pos: 0, neg: 0, rc: 0, cards: [], timers: [], streak: 0,
  move: null, moveBest: null, moveCorrect: null, moveCounted: false
};

function freezeClearTimers() {
  freeze.timers.forEach((t) => clearTimeout(t));
  freeze.timers = [];
}
function freezeAfter(ms, fn) {
  freeze.timers.push(setTimeout(fn, ms));
}
function fzIsTen(r) { return r === '10' || r === 'J' || r === 'Q' || r === 'K'; }
function fzUpValue(card) { return card.r === 'A' ? 11 : fzIsTen(card.r) ? 10 : +card.r; }
function fzCardTotal(cards) {
  let total = 0, aces = 0;
  for (const c of cards) {
    if (c.r === 'A') { aces++; total += 11; }
    else if (fzIsTen(c.r)) total += 10;
    else total += +c.r;
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return { total, soft: aces > 0 && total <= 21 };
}
/* simple hit/stand basic strategy chart (doubling hands count as Hit here) */
function freezeBestStand(cards, up) {
  const v = fzCardTotal(cards);
  const u = fzUpValue(up);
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

function fzCardEl(card, down) {
  if (down) {
    const d = document.createElement('div');
    d.className = 'card back fz-card';
    d.innerHTML = '<div class="backmark">♠</div>';
    return d;
  }
  return cardEl(card, { cls: 'fz-card flip' });
}
function fzAppend(sel, card, down) {
  const holder = $(sel);
  if (!holder) return null;
  const el = fzCardEl(card, down);
  el.style.zIndex = String(holder.children.length + 1);
  holder.appendChild(el);
  return el;
}
function fzCountCard(card) {
  if (card.v > 0) freeze.pos++;
  else if (card.v < 0) freeze.neg++;
  freeze.rc += card.v;
  freeze.cards.push({ r: card.r, s: card.s, red: !!card.red, v: card.v });
}
function fzTotals() {
  const y = $('#fzYTotal'), d = $('#fzDTotal'), p = $('#fzPTotal');
  if (y) {
    if (!freeze.you.length) { y.textContent = ''; y.className = ''; }
    else {
      const v = fzCardTotal(freeze.you);
      y.textContent = v.total > 21 ? v.total + ' BUST' : v.total + (v.soft && v.total < 21 ? ' soft' : '');
      y.className = v.total > 21 ? 'bust' : '';
    }
  }
  if (d) {
    if (!freeze.up) { d.textContent = ''; d.className = ''; }
    else if (!freeze.holeRevealed) { d.textContent = fzUpValue(freeze.up) + ' showing'; d.className = ''; }
    else {
      const dv = fzCardTotal(freeze.dealer);
      d.textContent = dv.total > 21 ? dv.total + ' BUST' : String(dv.total);
      d.className = dv.total > 21 ? 'bust' : '';
    }
  }
  if (p) {
    if (!freeze.p2.length) p.textContent = '';
    else {
      const pv = fzCardTotal(freeze.p2);
      p.textContent = pv.total > 21 ? pv.total + ' BUST' : String(pv.total);
      p.className = pv.total > 21 ? 'bust' : '';
    }
  }
}
function fzPrompt(html) { const el = $('#freezePrompt'); if (el) el.innerHTML = html; }
function freezeTake() { return freeze.deck.length ? freeze.deck.pop() : null; }

function freezeUpdateHud() {
  const r = $('#fzRounds');
  if (!r) return;
  r.textContent = stats.freezeRounds || 0;
  const a = $('#fzAcc');
  a.textContent = stats.freezeRounds ? pct(stats.freezeCorrect || 0, stats.freezeRounds) : '—';
  const m = $('#fzMoves');
  m.textContent = stats.freezeMoves ? pct(stats.freezeMovesCorrect || 0, stats.freezeMoves) : '—';
  m.title = stats.freezeMoves ? (stats.freezeMovesCorrect || 0) + ' of ' + stats.freezeMoves + ' moves matched basic strategy' : '';
  const st = $('#fzStreak');
  st.textContent = freeze.streak || 0;
}

function freezeStart() {
  if (freeze.phase === 'dealing' || freeze.phase === 'resolving') return;
  showLearnPane('drill');
  freezeClearTimers();
  freeze.phase = 'dealing';
  freeze.deck = shuffle(buildDeck(6));
  freeze.p2 = []; freeze.you = []; freeze.dealer = []; freeze.hole = null; freeze.holeEl = null; freeze.up = null;
  freeze.holeRevealed = false;
  freeze.pos = 0; freeze.neg = 0; freeze.rc = 0; freeze.cards = [];
  freeze.move = null; freeze.moveBest = null; freeze.moveCorrect = null; freeze.moveCounted = false;
  freeze.streak = freeze.streak || 0;
  ['#fzP2', '#fzDealer', '#fzYou'].forEach((sel) => { const h = $(sel); if (h) h.innerHTML = ''; });
  const fb = $('#freezeFeedback');
  if (fb) { fb.hidden = true; fb.innerHTML = ''; }
  $('#freezeActions').hidden = true;
  $('#freezeForm').hidden = true;
  $('#freezeLost').hidden = false;
  const inp = $('#freezeInput');
  if (inp) { inp.value = ''; inp.classList.remove('bad'); inp.placeholder = 'e.g. -3'; }
  const startBtn = $('#freezeStart');
  startBtn.disabled = true;
  startBtn.textContent = 'Dealing…';
  fzTotals();
  fzPrompt('Dealing… count every face-up card. The hole card stays face down.');
  const steps = [
    () => { const c = freezeTake(); if (!c) return; freeze.p2.push(c); fzAppend('#fzP2', c); fzCountCard(c); fzTotals(); },
    () => { const c = freezeTake(); if (!c) return; freeze.you.push(c); fzAppend('#fzYou', c); fzCountCard(c); fzTotals(); },
    () => { const c = freezeTake(); if (!c) return; freeze.up = c; freeze.dealer.push(c); fzAppend('#fzDealer', c); fzCountCard(c); fzTotals(); },
    () => { const c = freezeTake(); if (!c) return; freeze.p2.push(c); fzAppend('#fzP2', c); fzCountCard(c); fzTotals(); },
    () => { const c = freezeTake(); if (!c) return; freeze.you.push(c); fzAppend('#fzYou', c); fzCountCard(c); fzTotals(); },
    () => { const c = freezeTake(); if (!c) return; freeze.hole = c; freeze.holeEl = fzAppend('#fzDealer', c, true); fzTotals(); }
  ];
  steps.forEach((fn, i) => freezeAfter(180 + i * 320, fn));
  freezeAfter(180 + steps.length * 320 + 180, freezeYourTurn);
}

function freezeYourTurn() {
  if (freeze.phase !== 'dealing') return;
  freeze.phase = 'act';
  const v = fzCardTotal(freeze.you);
  fzPrompt('Your turn — <b>freeze the count</b> in your head first. You have <b>' + v.total + (v.soft ? ' soft' : '') + '</b> vs dealer <b>' + fzUpValue(freeze.up) + '</b>. Hit or Stand?');
  $('#freezeActions').hidden = false;
  $('#freezeHit').disabled = false;
  $('#freezeStand').disabled = false;
  $('#freezeLost').hidden = false;
  fzTotals();
}

function freezeAct(move) {
  if (freeze.phase !== 'act') return;
  freeze.move = move;
  const best = freezeBestStand(freeze.you, freeze.up) ? 'stand' : 'hit';
  freeze.moveBest = best;
  freeze.moveCorrect = move === best;
  if (!freeze.moveCounted) {
    freeze.moveCounted = true;
    stats.freezeMoves = (stats.freezeMoves || 0) + 1;
    if (freeze.moveCorrect) stats.freezeMovesCorrect = (stats.freezeMovesCorrect || 0) + 1;
  }
  freeze.phase = 'resolving';
  $('#freezeActions').hidden = true;
  if (move === 'hit') {
    fzPrompt('You <b>hit</b> — add only this new card to your frozen count.');
    freezeAfter(380, () => {
      if (freeze.phase !== 'resolving') return;
      const c = freezeTake();
      if (c) { freeze.you.push(c); fzAppend('#fzYou', c); fzCountCard(c); fzTotals(); }
      freezeAfter(560, freezeRevealHole);
    });
  } else {
    fzPrompt('You <b>stand</b> — the count stays frozen. Dealer reveals the hole card…');
    freezeAfter(520, freezeRevealHole);
  }
  freezeUpdateHud();
}

function freezeRevealHole() {
  if (freeze.phase !== 'resolving') return;
  const hole = freeze.hole;
  if (hole && freeze.holeEl) {
    const face = fzCardEl(hole, false);
    face.style.zIndex = freeze.holeEl.style.zIndex || '2';
    freeze.holeEl.replaceWith(face);
    freeze.holeEl = face;
    freeze.holeRevealed = true;
    fzCountCard(hole);
    fzTotals();
  }
  fzPrompt('Dealer reveals the hole card' + (hole ? ' (' + hole.r + ')' : '') + ' — add it now.');
  freezeAfter(500, freezeP2Draw);
}

/* Player 2 plays basic hit/stand — their hits are the classic mid-count interruption */
function freezeP2Draw() {
  if (freeze.phase !== 'resolving') return;
  const pv = fzCardTotal(freeze.p2);
  const stands = pv.total >= 21 || freezeBestStand(freeze.p2, freeze.up);
  if (!stands && freeze.p2.length < 7) {
    fzPrompt('Player 2 hits — an interruption! Add just this new card, then keep your place.');
    freezeAfter(520, () => {
      if (freeze.phase !== 'resolving') return;
      const c = freezeTake();
      if (c) { freeze.p2.push(c); fzAppend('#fzP2', c); fzCountCard(c); fzTotals(); }
      freezeAfter(300, freezeP2Draw);
    });
  } else {
    freezeAfter(220, freezeDealerDraw);
  }
}

function freezeDealerDraw() {
  if (freeze.phase !== 'resolving') return;
  const youLive = freeze.you.length > 0 && fzCardTotal(freeze.you).total <= 21;
  const p2Live = freeze.p2.length > 0 && fzCardTotal(freeze.p2).total <= 21;
  const dv = fzCardTotal(freeze.dealer);
  if ((youLive || p2Live) && dv.total < 17) {
    fzPrompt('Dealer has ' + dv.total + ' and must hit… keep counting.');
    freezeAfter(470, () => {
      if (freeze.phase !== 'resolving') return;
      const c = freezeTake();
      if (c) { freeze.dealer.push(c); fzAppend('#fzDealer', c); fzCountCard(c); fzTotals(); }
      freezeAfter(220, freezeDealerDraw);
    });
  } else {
    fzPrompt('Deal complete — report the running count.');
    freezeAfter(260, freezeReport);
  }
}

function freezeReport() {
  if (freeze.phase !== 'resolving') return;
  freeze.phase = 'report';
  const startBtn = $('#freezeStart');
  startBtn.disabled = false;
  startBtn.textContent = 'Deal a round';
  $('#freezeLost').hidden = true;
  $('#freezeForm').hidden = false;
  fzPrompt('What is the running count? <b>Freeze + add</b> — then type it.');
  const inp = $('#freezeInput');
  inp.value = '';
  inp.classList.remove('bad');
  setTimeout(() => { try { if (freeze.phase === 'report') inp.focus({ preventScroll: true }); } catch (e) {} }, 40);
}

function fzPairSummary() {
  const cancels = Math.min(freeze.pos, freeze.neg);
  const lo = freeze.pos - cancels;
  const hi = freeze.neg - cancels;
  let leftovers = 'none (everything cancelled)';
  if (lo > 0) leftovers = lo + ' low card' + (lo === 1 ? '' : 's') + ' left (+' + lo + ')';
  else if (hi > 0) leftovers = hi + ' high card' + (hi === 1 ? '' : 's') + ' left (−' + hi + ')';
  return '<b>' + freeze.pos + '</b> low' + (freeze.pos === 1 ? '' : 's') + ' (+1) vs <b>' + freeze.neg + '</b> high' + (freeze.neg === 1 ? '' : 's') +
    ' (−1) → <b>' + cancels + '</b> cancel-pair' + (cancels === 1 ? '' : 's') + ' → ' + leftovers + ' → <b>RC ' + fmt(freeze.rc) + '</b>';
}

function fzChipsHtml() {
  if (!freeze.cards.length) return '';
  return '<div class="fz-chips">' + freeze.cards.map((c) => {
    const cls = c.v > 0 ? 'plus' : c.v < 0 ? 'minus' : 'zero';
    return '<span class="fz-chip ' + cls + '">' + c.r + c.s + ' <b>' + fmt(c.v) + '</b></span>';
  }).join('') + '</div>';
}

function fzRenderFeedback(ok, val, lost) {
  const fb = $('#freezeFeedback');
  if (!fb) return;
  let html = '';
  if (lost) {
    html += '<div class="fb-head neutral"><span class="fb-icon">↺</span><div><b>Lost the count? Use the reset rule.</b>' +
      '<span>Never guess and never re-add from memory. Start again at <b>0</b> from the very next card, keep playing basic strategy, and let big bets wait for the shuffle. In Table Play, press <b>Reveal answer</b> to see the exact breakdown and spot where you drifted.</span></div></div>';
    html += '<div class="fz-summary"><b>Face-up count at that moment:</b> ' + fzPairSummary() +
      (freeze.holeRevealed || !freeze.hole ? '' : ' <em>(hole card not counted yet)</em>') + '</div>';
    html += fzChipsHtml();
    html += '<div class="fb-actions"><button class="btn primary" id="freezeAgain" type="button">Try another round</button></div>';
  } else {
    const diff = val - freeze.rc;
    const bestTxt = freeze.moveBest === 'hit' ? 'Hit' : 'Stand';
    const moveTxt = freeze.move === 'hit' ? 'Hit' : 'Stand';
    html += '<div class="fb-head ' + (ok ? 'ok' : 'bad') + '"><span class="fb-icon">' + (ok ? '✓' : '✗') + '</span><div>' +
      '<b>' + (ok ? 'Count correct!' : 'Count off by ' + Math.abs(diff)) + '</b>' +
      '<span>Running count was <b>' + fmt(freeze.rc) + '</b>; you said <b>' + fmt(val) + '</b>. Your move: <b>' + moveTxt + '</b> — ' +
      (freeze.moveCorrect ? '<b class="fz-ok">by the book ✓</b>' : '<b class="fz-bad">off the book ✗</b> (basic strategy: ' + bestTxt + ')') + '.</span></div></div>';
    html += '<div class="fz-summary"><b>Cancelling the whole round:</b> ' + fzPairSummary() + '</div>';
    html += fzChipsHtml();
    html += '<div class="fb-actions"><button class="btn primary" id="freezeAgain" type="button">Deal another round</button></div>';
  }
  fb.innerHTML = html;
  fb.hidden = false;
}

function freezeSubmit() {
  if (freeze.phase !== 'report') return;
  const inp = $('#freezeInput');
  const val = parseIntLoose(inp.value);
  if (Number.isNaN(val)) {
    inp.classList.add('bad');
    inp.value = '';
    inp.placeholder = 'Whole number, e.g. -3';
    inp.focus();
    return;
  }
  freeze.phase = 'done';
  const ok = val === freeze.rc;
  stats.freezeRounds = (stats.freezeRounds || 0) + 1;
  if (ok) { stats.freezeCorrect = (stats.freezeCorrect || 0) + 1; freeze.streak++; }
  else freeze.streak = 0;
  $('#freezeForm').hidden = true;
  fzPrompt('Round graded — check your count and the cancel-pairs below.');
  fzRenderFeedback(ok, val, false);
  freezeUpdateHud();
  save();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

function freezeLost() {
  if (freeze.phase === 'idle' || freeze.phase === 'done') return;
  freezeClearTimers();
  freeze.phase = 'done';
  $('#freezeActions').hidden = true;
  $('#freezeForm').hidden = true;
  $('#freezeLost').hidden = true;
  const startBtn = $('#freezeStart');
  startBtn.disabled = false;
  startBtn.textContent = 'Deal a round';
  stats.freezeRounds = (stats.freezeRounds || 0) + 1;
  freeze.streak = 0;
  fzTotals();
  fzPrompt('Reset rule: start again at <b>0</b> from the very next card — never guess.');
  fzRenderFeedback(false, null, true);
  freezeUpdateHud();
  save();
}

function freezeAbort() {
  freezeClearTimers();
  if (freeze.phase === 'idle') return;
  freeze.phase = 'idle';
  const a = $('#freezeActions'); if (a) a.hidden = true;
  const f = $('#freezeForm'); if (f) f.hidden = true;
  const l = $('#freezeLost'); if (l) l.hidden = true;
  const st = $('#freezeStart');
  if (st) { st.disabled = false; st.textContent = 'Deal a round'; }
  const fb = $('#freezeFeedback'); if (fb) { fb.hidden = true; fb.innerHTML = ''; }
  fzPrompt('Press <b>Deal a round</b> to start.');
}

$('#freezeStart').addEventListener('click', freezeStart);
$('#freezeHit').addEventListener('click', () => freezeAct('hit'));
$('#freezeStand').addEventListener('click', () => freezeAct('stand'));
$('#freezeForm').addEventListener('submit', (e) => { e.preventDefault(); freezeSubmit(); });
$('#freezeInput').addEventListener('input', (e) => e.target.classList.remove('bad'));
$('#freezeLost').addEventListener('click', freezeLost);
$('#freezeFeedback').addEventListener('click', (e) => { if (e.target.closest('#freezeAgain')) freezeStart(); });
$$('[data-freeze-start]').forEach((b) => b.addEventListener('click', () => {
  showLearnPane('drill');
  const el = $('#freezePanel');
  if (el) { try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) {} }
  freezeStart();
}));

/* ============================================================
   WIRING
   ============================================================ */
$$('#tabs button[data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
$$('#trainMenu button[data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
document.addEventListener('click', (e) => {
  const btn = e.target && e.target.closest ? e.target.closest('[data-goto-tab]') : null;
  if (!btn) return;
  e.preventDefault();
  showTab(btn.dataset.gotoTab);
});
(function restoreLastTab() {
  let wanted = '';
  try { wanted = (location.hash || '').replace(/^#\/?/, ''); } catch (e) {}
  const valid = ['casino', 'table', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots', 'leaderboard', 'basic', 'learn', 'sprint', 'count', 'truecount'];
  if (!valid.includes(wanted)) {
    try { wanted = sessionStorage.getItem('countlab_tab') || ''; } catch (e) { wanted = ''; }
  }
  if (valid.includes(wanted) && wanted !== activeTab) {
    if (document.readyState === 'complete') showTab(wanted);
    else window.addEventListener('DOMContentLoaded', () => showTab(wanted));
  }
})();
window.addEventListener('hashchange', () => {
  const wanted = (location.hash || '').replace(/^#\/?/, '');
  const valid = ['casino', 'table', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots', 'leaderboard', 'basic', 'learn', 'sprint', 'count', 'truecount'];
  if (valid.includes(wanted) && wanted !== activeTab) showTab(wanted);
});

const presets = {
  beginner: { n: 10, speed: 'manual', start: 0 },
  medium: { n: 20, speed: '900', start: 0 },
  fast: { n: 26, speed: '600', start: 0 },
  negative: { n: 15, speed: 'manual', start: -6 }
};
$$('[data-goto]').forEach((b) => b.addEventListener('click', () => {
  const target = b.dataset.goto;
  if (target === 'count' && b.dataset.preset && presets[b.dataset.preset]) {
    setCountN(presets[b.dataset.preset].n);
    setCountSpeed(presets[b.dataset.preset].speed);
    setCountStart(presets[b.dataset.preset].start || 0);
  }
  showTab(target);
  if (target === 'sprint') sprintStart();
  if (target === 'count') countStart();
  if (target === 'table') tableStart();
}));

/* sprint */
$('#sprintStart').addEventListener('click', sprintStart);
$('#sprintAgain').addEventListener('click', sprintStart);
$('#sprintAnswers').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-v]');
  if (b) sprintAnswer(+b.dataset.v);
});

/* count */
$('#countStart').addEventListener('click', countStart);
$('#countNCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-n]');
  if (b) setCountN(+b.dataset.n);
});
$('#countHandCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-hand]');
  if (!b || b.disabled || count.active) return;
  setCountHand(+b.dataset.hand);
});
$('#countStartCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-start]');
  if (!b || b.disabled || count.active) return;
  setCountStart(+b.dataset.start);
});
$('#countSpeedCtl').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-speed]');
  if (b) setCountSpeed(b.dataset.speed);
});
$('#countNextBtn').addEventListener('click', () => {
  if (count.active && count.manual) countRevealNext();
});
$('#countForm').addEventListener('submit', (e) => {
  e.preventDefault();
  countSubmit();
});
$('#countInput').addEventListener('input', (e) => e.target.classList.remove('bad'));
$('#countFeedback').addEventListener('click', (e) => {
  if (e.target.closest('#countNextRound')) countStart();
});

/* true count */
$('#tcSkip').addEventListener('click', tcNew);
$('#tcForm').addEventListener('submit', (e) => {
  e.preventDefault();
  tcSubmit();
});
$('#tcInput').addEventListener('input', (e) => e.target.classList.remove('bad'));

/* reset */
function countLabResetAll() {
  stats = defaultStats();
  count.streak = 0;
  tc.streak = 0;
  try { if (typeof freeze !== 'undefined' && freeze) { freeze.streak = 0; freezeClearTimers && freezeClearTimers(); } } catch (e) {}
  save();
  if (window.Casino && typeof Casino.resetCareer === 'function') Casino.resetCareer();
  try { if (typeof freezeUpdateHud === 'function') freezeUpdateHud(); } catch (e) {}
}
window.CountLabResetAll = countLabResetAll;
$('#resetStats').addEventListener('click', () => {
  if (!window.confirm('Reset all CountLab stats and your Casino Floor career on this device?')) return;
  countLabResetAll();
});

/* keyboard shortcuts */
document.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName ? e.target.tagName : '').toUpperCase();
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  if (activeTab === 'sprint') {
    if (!typing && (e.key === '1' || e.key === '2' || e.key === '3')) {
      e.preventDefault();
      sprintAnswer(e.key === '1' ? 1 : e.key === '2' ? 0 : -1);
    } else if (!typing && (e.key === 'Enter' || e.key === ' ')) {
      if (!sprint.active) {
        e.preventDefault();
        sprintStart();
      }
    }
  } else if (activeTab === 'count') {
    if (e.key === ' ' && !typing) {
      if (count.active && count.phase === 'deal' && count.manual && count.idx >= 0 && count.idx < count.n - 1) {
        e.preventDefault();
        countRevealNext();
      } else if (count.phase === 'idle') {
        e.preventDefault();
        countStart();
      }
    } else if (e.key === 'Enter' && !typing && count.phase === 'feedback') {
      e.preventDefault();
      countStart();
    }
  } else if (activeTab === 'truecount') {
    if (e.key === 'Enter' && !typing && tc.phase === 'feedback') {
      e.preventDefault();
      tcNew();
    }
  }
});

/* init */
setCountN(20);
setCountHand(1);
setCountStart(0);
setCountSpeed('900');
refreshStatsUI();
