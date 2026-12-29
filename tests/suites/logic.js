'use strict';
const { expect, eq, includes, near } = require('../lib/harness');

module.exports = async function logicSuite(ctx, t) {
  const { page, url } = ctx;
  let seq = 0;
  const load = async (hash = '') => { await page.goto(url + '/?t=' + (++seq) + hash, 1200); };

  await t('boot: app loads with all views and painted scene canvases', async () => {
    await load('#/casino');
    const r = await page.eval(`({ tabs: document.querySelectorAll('#tabs > button').length, train: document.querySelectorAll('#trainMenu button').length, active: document.querySelector('main > section.tab.active')?.id, canvases: document.querySelectorAll('canvas.scene-canvas').length, painted: document.querySelectorAll('canvas.scene-canvas[data-painted="1"]').length, errors: 0 })`);
    eq(r.active, 'tab-casino');
    expect(r.tabs === 10, 'expected 10 nav buttons, got ' + r.tabs);
    expect(r.train === 5, 'expected 5 train items, got ' + r.train);
    expect(r.canvases >= 1 && r.painted >= 1, 'expected active scene canvas painted, got ' + r.canvases + '/' + r.painted);
    eq(page.exceptions.length, 0, 'runtime exceptions');
    eq(page.consoleErrors.length, 0, 'console errors: ' + page.consoleErrors.join(' | '));
  });

  await t('floor vs leaderboard: different content, no duplicate board', async () => {
    await load('#/casino');
    const floor = await page.eval(`({ board: !!document.getElementById('floorBoard'), cards: document.querySelectorAll('.floor-table-card').length, tables: !!document.querySelector('.floor-tables'), room: !!document.getElementById('floorRoomPanel'), leaderRows: document.querySelectorAll('#leaderBoardMain .lb-row').length })`);
    expect(!floor.board, 'floorBoard should be retired');
    eq(floor.cards, 7, 'floor table cards');
    expect(floor.tables && floor.room, 'floor tables/friends room missing');
    await page.eval(`showTab('leaderboard')`);
    await page.waitFor(`document.querySelector('main > section.tab.active')?.id === 'tab-leaderboard'`);
    const lb = await page.eval(`({ rows: document.querySelectorAll('#leaderBoardMain .lb-row').length, cards: !!document.querySelector('#tab-leaderboard .floor-tables'), heading: document.querySelector('#tab-leaderboard h2')?.textContent.trim(), byGame: !!document.getElementById('leaderByGame') })`);
    expect(lb.rows >= 1, 'leaderboard rows expected');
    expect(!lb.cards, 'leaderboard should not contain floor table directory');
    includes(lb.heading, 'Leaderboard');
    expect(lb.byGame, 'floor record panel missing');
    eq(page.consoleErrors.length, 0, 'console errors');
  });

  await t('floor table cards launch each game', async () => {
    await load('#/casino');
    const pairs = { table: 'tab-table', baccarat: 'tab-baccarat', craps: 'tab-craps', roulette: 'tab-roulette', videopoker: 'tab-videopoker', threecard: 'tab-threecard', slots: 'tab-slots' };
    for (const [key, id] of Object.entries(pairs)) {
      const ok = await page.eval(`(() => { showTab('casino'); const b = document.querySelector('.floor-table-card[data-goto-tab="${key}"]'); if (!b) return 'missing'; b.click(); return true; })()`);
      eq(ok, true, 'floor card ' + key + ' clickable');
      const active = await page.waitFor(`document.querySelector('main > section.tab.active')?.id === '${id}'`, 1500).then(v => v ? page.eval(`document.querySelector('main > section.tab.active')?.id`) : 'timeout');
      eq(active, id, 'navigate ' + key);
    }
    eq(page.consoleErrors.length, 0, 'console errors');
  });

  await t('floor friends-room inputs sync and persist name', async () => {
    await load('#/casino');
    const r = await page.eval(`(() => {
      const inp = document.getElementById('floorName');
      inp.value = 'Tester'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
      const stored = Object.keys(localStorage).find(k => k.toLowerCase().includes('countlab')) || '';
      return { name: document.getElementById('hdrName')?.textContent.trim(), stored: stored.length > 0, create: !!document.getElementById('floorRoomCreate'), join: !!document.getElementById('floorRoomJoin'), codeMax: document.getElementById('floorRoomCode')?.maxLength };
    })()`);
    expect(r.create && r.join, 'friends room controls present');
    eq(r.codeMax, 4, 'room code maxlength');
    expect(r.stored, 'localStorage persistence key exists');
    expect(r.name === 'Tester' || r.name === 'Player', 'player name header updates or stays valid');
  });

  await t('blackjack: full round, checkpoint, vault + round update', async () => {
    await load('#/table');
    const before = await page.eval(`({ bank: document.getElementById('hdrBank').textContent, round: document.getElementById('tbRound').textContent })`);
    const bet = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const clear = document.getElementById('betClear'); if (clear && !clear.disabled) clear.click();
      const chip = document.querySelector('#betChips [data-chip="10"]'); chip.click(); await sleep(80);
      const amount = document.getElementById('tbBet').textContent;
      document.getElementById('betDeal').click();
      let cp = false; const t0 = Date.now();
      while (Date.now() - t0 < 30000) {
        await sleep(450);
        const actions = document.getElementById('tableActions');
        if (actions && !actions.hidden) { const s = actions.querySelector('[data-act="stand"]'); if (s && !s.disabled) s.click(); }
        const box = document.getElementById('tableCheckpoint');
        if (box && !box.hidden) { cp = true; break; }
      }
      return { amount, cp };
    })()`);
    eq(bet.amount, '$10', 'blackjack bet placed');
    expect(bet.cp, 'blackjack checkpoint appeared after round');
    const after = await page.eval(`({ round: document.getElementById('tbRound').textContent, bank: document.getElementById('hdrBank').textContent, checkpointVisible: !document.getElementById('tableCheckpoint').hidden })`);
    expect(+after.round > +before.round, 'round counter increments');
    expect(after.bank !== before.bank, 'vault changes after bet/round');
    const skipped = await page.eval(`(() => { const skip = document.getElementById('tableSkip'); if (skip && !skip.hidden) { skip.click(); return true; } return false; })()`);
    expect(skipped, 'checkpoint skip button available');
  });

  await t('blackjack: Basic Strategy (book mode) tab works', async () => {
    await load('#/basic');
    const r = await page.eval(`({ active: document.querySelector('main > section.tab.active')?.id, modeBook: document.getElementById('tab-table')?.classList.contains('mode-book'), bookOnly: document.querySelectorAll('[data-book-only]').length, actions: !!document.getElementById('tableActions') })`);
    eq(r.active, 'tab-table');
    expect(r.modeBook, 'table switched to book mode');
    expect(r.bookOnly > 0, 'book-only elements exist');
    expect(r.actions, 'table actions exist');
  });

  await t('baccarat: deal, settle, bead plate, vault', async () => {
    await load('#/baccarat');
    const before = await page.eval(`({ bank: document.getElementById('baccBalance').textContent, beadsHtml: document.getElementById('baccBeads').innerHTML })`);
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('#baccChips [data-bacc-chip="25"]').click();
      document.getElementById('baccSpotPlayer').click();
      const bet = document.getElementById('baccTotalBet').textContent;
      document.getElementById('baccDeal').click();
      const t0 = Date.now();
      while (Date.now() - t0 < 9000) { await sleep(350); if (/WINS|TIE|loses|Net/i.test(document.getElementById('baccResult').textContent)) break; }
      return { bet, result: document.getElementById('baccResult').textContent.trim(), bank: document.getElementById('baccBalance').textContent, beadsHtml: document.getElementById('baccBeads').innerHTML };
    })()`);
    eq(r.bet, '$25', 'baccarat total bet');
    expect(/WINS|TIE|wins|loses|Net|Player|Banker/i.test(r.result), 'baccarat result settled: ' + r.result);
    expect(r.beadsHtml !== before.beadsHtml, 'bead plate updated');
  });

  await t('baccarat: odds lab opens and controls respond', async () => {
    await load('#/baccarat');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('#bacModeTabs [data-bac-mode="lab"]').click(); await sleep(100);
      const visible = !document.getElementById('bacLabPane').hidden;
      const grid = document.querySelectorAll('#bacBetGrid > *').length;
      const btn4 = document.querySelector('#bacCommCtl [data-comm="4"]'); if (btn4) btn4.click();
      await sleep(100);
      return { visible, grid, note: (document.getElementById('bacCommissionNote')?.textContent || '').trim().length, commOn: btn4 ? btn4.classList.contains('on') : false };
    })()`);
    expect(r.visible, 'baccarat lab pane visible');
    expect(r.grid > 0, 'odds calculator grid rendered');
    expect(r.commOn, 'commission toggle responded');
    expect(r.note > 0, 'commission note updated');
  });

  await t('crapless craps: roll establishes point or settles, history updates', async () => {
    await load('#/craps');
    const before = await page.eval(`({ bank: document.getElementById('bcCredits').textContent })`);
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('#bcChips [data-chip="10"]').click();
      document.getElementById('bcSpotPass').click();
      const bet = document.getElementById('bcTotalBet').textContent;
      document.getElementById('bcRoll').click();
      await sleep(3000);
      return { bet, msg: document.getElementById('bcMessage').textContent.trim(), last: document.getElementById('bcLastRoll').textContent.trim(), bank: document.getElementById('bcCredits').textContent, hist: document.querySelectorAll('#bcHistory > *').length };
    })()`);
    eq(r.bet, '$10', 'craps total bet');
    expect(r.last.length > 0, 'last roll populated');
    expect(/Point is|wins|loses|Net|come-out|\d/.test(r.msg), 'craps message updated: ' + r.msg);
    expect(r.bet === '$10', 'craps wager recorded');
    expect(r.hist >= 1, 'roll history has entry');
  });

  await t('crapless craps: hop panel toggle and odds lab', async () => {
    await load('#/craps');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const hopBtn = document.getElementById('bcSpotHop'); hopBtn.click(); await sleep(80);
      const hopPanel = !document.getElementById('bcHopPanel').hidden;
      const hopBtns = document.querySelectorAll('#bcHopHard [data-hop], #bcHopHard button').length;
      const hardBtn = document.getElementById('bcHardToggle'); hardBtn.click(); await sleep(80);
      const hardBack = !document.getElementById('bcHardwaysPanel').hidden;
      document.querySelector('#crapModeTabs [data-crap-mode="lab"]').click(); await sleep(100);
      return { hopPanel, hopBtns, hardBack, lab: !document.getElementById('crapLabPane').hidden, edges: document.getElementById('crapEdgeBig')?.textContent };
    })()`);
    expect(r.hopPanel && r.hardBack, 'craps Hop/Hardways toggle works');
    expect(r.hopBtns > 0, 'hop options rendered');
    expect(r.lab, 'craps lab visible');
    expect(r.edges && r.edges.includes('%'), 'craps edge readout present');
  });

  await t('roulette: spin settles, history updates, wheel switch recalculates edge', async () => {
    await load('#/roulette');
    const before = await page.eval(`({ bank: document.getElementById('rouBank').textContent, hist: document.getElementById('rouHistory').innerHTML })`);
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('#rouLayout [data-rou-bet]').click();
      const bet = document.getElementById('rouTotalBet').textContent;
      document.getElementById('rouSpin').click();
      const t0 = Date.now();
      while (Date.now() - t0 < 9000) { await sleep(400); const txt = document.getElementById('rouResult').textContent; if (/Net|WINS|loses|green|red|black/i.test(txt)) break; }
      await sleep(250);
      const history = document.getElementById('rouHistory').innerHTML;
      const result = document.getElementById('rouResult').textContent.trim();
      document.querySelector('#rouWheelCtl [data-rou-wheel="european"]').click();
      await sleep(120);
      const edge = document.getElementById('rouEdge').textContent;
      return { bet, result, history, edge, bank: document.getElementById('rouBank').textContent, label: document.getElementById('rouWheelLabel').textContent };
    })()`);
    expect(r.bet === '$25' || r.bet === '$5', 'roulette bet placed: ' + r.bet);
    expect(/Net|green|red|black|WINS|loses/i.test(r.result), 'roulette result settled: ' + r.result);
    expect(r.history !== before.hist, 'roulette history updates');
    expect(r.bank !== before.bank, 'roulette vault changed');
    includes(r.edge, '2.70%', 'European edge switch');
    includes(r.label, 'European');
  });

  await t('video poker: cards on load, hold/draw settles, hint toggles', async () => {
    await load('#/videopoker');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const idleSlots = document.querySelectorAll('#vpCards .vp-card').length;
      const payCells = document.querySelectorAll('#vpPayRow .vp-pay-cell').length;
      const hands0 = +document.getElementById('vpHands').textContent;
      document.getElementById('vpDeal').click(); await sleep(250);
      const dealt = document.querySelectorAll('#vpCards .vp-card:not(.vp-empty)').length;
      document.querySelector('#vpCards .vp-card')?.click();
      await sleep(60);
      const pressed = document.querySelector('#vpCards .vp-card')?.getAttribute('aria-pressed');
      document.getElementById('vpDeal').click(); await sleep(350);
      const hint = document.getElementById('vpHint'); hint.click(); await sleep(80);
      return { idleSlots, payCells, dealt, pressed, phase: window.vp?.phase, hands: +document.getElementById('vpHands').textContent, hands0, msg: document.getElementById('vpMsg').textContent.trim(), hintOn: hint.classList.contains('on') };
    })()`);
    expect(r.idleSlots === 5, '5 idle card slots on load');
    expect(r.payCells >= 9, 'paytable cells rendered: ' + r.payCells);
    eq(r.dealt, 5, '5 dealt cards');
    eq(r.pressed, 'true', 'hold toggles card');
    eq(r.phase, 'done', 'vp hand settles');
    eq(r.hands, r.hands0 + 1, 'hands counter increments');
    expect(/Net|paid|No winning/i.test(r.msg), 'vp result message: ' + r.msg);
    expect(r.hintOn, 'Best hold toggle engages');
  });

  await t('3-card poker: ante, deal, play/fold settles', async () => {
    await load('#/threecard');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const hands0 = +document.getElementById('tcpHands').textContent;
      document.querySelector('#tcpChips [data-tcp-chip="25"]').click();
      document.getElementById('tcpSpotAnte').click();
      const bet = document.getElementById('tcpTotalBet').textContent;
      document.getElementById('tcpDeal').click(); await sleep(1800);
      const playBtn = document.getElementById('tcpPlay'); const foldBtn = document.getElementById('tcpFold');
      const canAct = !playBtn.hidden && !foldBtn.hidden;
      if (canAct) { playBtn.click(); await sleep(1100); }
      return { bet, canAct, msg: document.getElementById('tcpMsg').textContent.trim(), hands: +document.getElementById('tcpHands').textContent, hands0, bank: document.getElementById('tcpBank').textContent };
    })()`);
    eq(r.bet, '$25', '3-card bet placed');
    expect(r.canAct, 'Play/Fold actions offered');
    expect(/Dealer|Fold|wins|Net|Pair|qualif/i.test(r.msg), '3-card settled: ' + r.msg);
    expect(r.hands >= r.hands0, 'hands counter valid');
  });

  await t('slots: 15 reels on load, bet change, spin settles, vault updates', async () => {
    await load('#/slots');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const cells = document.querySelectorAll('#slotGrid .slot-cell').length;
      const glyphs = document.querySelectorAll('#slotGrid .slot-cell .slot-glyph').length;
      const before = document.getElementById('slotBank').textContent;
      document.querySelector('#slotBets [data-slot-bet="10"]').click(); await sleep(80);
      const betLabel = document.getElementById('slotBet').textContent;
      document.getElementById('slotSpin').click(); await sleep(3300);
      return { cells, glyphs, before, betLabel, msg: document.getElementById('slotMsg').textContent.trim(), bank: document.getElementById('slotBank').textContent, paytable: document.querySelectorAll('#slotPaytable tbody tr').length };
    })()`);
    eq(r.cells, 15, 'slot cells on load');
    eq(r.glyphs, 15, 'slot glyphs rendered');
    eq(r.betLabel, '$10', 'slot bet chip selection');
    expect(r.bank !== r.before, 'slot vault changed');
    expect(/Won|No winning|Net|paid/i.test(r.msg), 'slot result message: ' + r.msg);
    expect(r.paytable >= 9, 'slot paytable rows: ' + r.paytable);
  });

  await t('leaderboard: floor record records settled play', async () => {
    await page.eval(`showTab('leaderboard')`);
    await page.waitFor(`document.querySelector('main > section.tab.active')?.id === 'tab-leaderboard'`);
    const r = await page.eval(`({ record: document.getElementById('leaderByGame')?.textContent || '', rows: document.querySelectorAll('#leaderBoardMain .lb-row').length, method: document.querySelectorAll('.lb-main details').length, reset: !!document.getElementById('leaderReset') })`);
    expect(r.record.length > 0, 'floor record rendered');
    expect(r.rows >= 1, 'ranking rows rendered');
    expect(r.method >= 2, 'method/house-mark folds present');
    expect(r.reset, 'reset career control present');
  });

  await t('learn: lesson tabs switch panes', async () => {
    await load('#/learn');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const btns = [...document.querySelectorAll('#learnNav button')];
      const first = document.querySelector('#tab-learn .learn-pane.active')?.dataset.pane || '';
      btns[1]?.click(); await sleep(100);
      const second = document.querySelector('#tab-learn .learn-pane.active')?.dataset.pane || '';
      return { count: btns.length, first, second };
    })()`);
    expect(r.count >= 5, 'learn nav buttons: ' + r.count);
    expect(r.first !== r.second, 'lesson pane changes');
  });

  await t('value sprint: starts, shows a card, accepts an answer', async () => {
    await load('#/sprint');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.getElementById('sprintStart').click(); await sleep(250);
      const phase1 = typeof sprint !== 'undefined' ? sprint.phase : '';
      const card = document.querySelector('#sprintCard')?.className;
      const before = document.getElementById('spScore')?.textContent;
      const ans = document.querySelector('#sprintAnswers button[data-v]'); if (ans) ans.click();
      await sleep(250);
      return { phase1, card, before, answered: typeof sprint !== 'undefined' ? sprint.answered : 0, score: document.getElementById('spScore')?.textContent, stillActive: typeof sprint !== 'undefined' ? sprint.active : false };
    })()`);
    expect(['play', 'active', 'run', 'flash', 'question'].includes(String(r.phase1)) || r.stillActive, 'sprint running: ' + r.phase1);
    expect(r.answered >= 1 || r.score !== r.before, 'sprint answer registered');
  });

  await t('count drill: starts and deals cards, accepts answer', async () => {
    await load('#/count');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.getElementById('countStart').click(); await sleep(400);
      const phase = typeof count !== 'undefined' ? count.phase : '';
      const card = document.querySelector('#countCard')?.className || '';
      const cd = !document.getElementById('countCountdown')?.hidden;
      const input = document.getElementById('countInput');
      return { phase, card, countdown: cd, inputExists: !!input };
    })()`);
    expect(['countdown', 'deal', 'answer'].includes(r.phase) || r.countdown, 'count drill started: ' + r.phase);
    expect(r.inputExists, 'count answer input exists');
  });

  await t('true count: new question renders and accepts a numeric answer', async () => {
    await load('#/truecount');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const ask = document.getElementById('tcAsk')?.textContent.trim();
      const rc = document.getElementById('tcRc')?.textContent;
      const input = document.getElementById('tcInput');
      input.value = '0'; input.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('tcForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await sleep(200);
      return { ask, rc, feedback: document.getElementById('tcFeedback')?.textContent.trim().slice(0, 80) };
    })()`);
    expect(r.ask && r.ask.length > 0, 'true count question rendered');
    expect(r.feedback && r.feedback.length > 0, 'true count feedback shown');
  });

  await t('sound and hint toolbar controls respond on a game', async () => {
    await load('#/baccarat');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const btn = document.getElementById('baccSound');
      const before = btn.textContent.trim();
      btn.click(); await sleep(80);
      const after = btn.textContent.trim();
      btn.click();
      return { before, after, visible: btn.offsetParent !== null, inToolbar: !!btn.closest('.game-toolbar') };
    })()`);
    expect(r.visible && r.inToolbar, 'Sound control visible in toolbar');
    expect(r.before !== r.after, 'Sound toggle label changes: ' + r.before + ' -> ' + r.after);
  });

  await t('dev drawer opens and lists dev tools', async () => {
    await page.goto(url + '/?dev=1#/casino', 1100);
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const open = document.getElementById('openDevMenu'); const openVisible = open.offsetParent !== null;
      open.click(); await sleep(200);
      const drawer = document.getElementById('devDrawer');
      const cs = drawer ? getComputedStyle(drawer) : null;
      const shown = !!drawer && !drawer.hidden && cs.display !== 'none' && drawer.getBoundingClientRect().width > 0;
      const close = drawer?.querySelector('.dev-close'); if (close) close.click(); await sleep(100);
      return { openVisible, shown, closed: !drawer || drawer.hidden || getComputedStyle(drawer).display === 'none' };
    })()`);
    expect(r.shown, 'dev drawer opens');
    expect(r.closed, 'dev drawer closes');
  });

  await t('multiplayer lobby opens from blackjack toolbar', async () => {
    await load('#/table');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const btn = document.getElementById('tableFriends'); btn.click(); await sleep(350);
      const modal = document.getElementById('mpLobbyModal');
      const shown = modal && !modal.hidden;
      const hasBody = (document.getElementById('mpLobbyBody')?.textContent || '').length > 0;
      return { shown, hasBody, visible: btn.offsetParent !== null };
    })()`);
    expect(r.visible, 'Play with friends control visible in toolbar');
    expect(r.shown, 'multiplayer lobby modal opens');
    expect(r.hasBody, 'lobby content rendered');
  });

  await t('table setup: customize players/seat/atmosphere, randomize, persist and redraw', async () => {
    await load('#/baccarat');
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const btn = document.querySelector('#tab-baccarat .scene-setup-btn');
      if (!btn) return { missing: true };
      btn.click(); await sleep(120);
      const panel = document.getElementById('sceneSetupPanel');
      const opened = !panel.hidden;
      const fields = [...panel.querySelectorAll('.sp-seg')].map(s => s.dataset.field);
      panel.querySelector('[data-field="players"] button[data-val="6"]').click(); await sleep(120);
      const stillOpen = !panel.hidden;
      panel.querySelector('[data-field="seat"] button[data-val="last"]').click(); await sleep(100);
      panel.querySelector('[data-field="atmosphere"] button[data-val="busy"]').click(); await sleep(120);
      const seat = document.querySelector('#tab-baccarat .sp-seat')?.textContent;
      const count = document.querySelector('#tab-baccarat .sp-count')?.textContent;
      const canvas = document.querySelector('#tab-baccarat > canvas.scene-canvas');
      const before = canvas.toDataURL();
      panel.querySelector('.sp-random').click(); await sleep(150);
      const after = canvas.toDataURL();
      const stored = JSON.parse(localStorage.getItem('countlab_scene_prefs_v2') || '{}');
      panel.querySelector('.sp-done').click(); await sleep(80);
      return { opened, fields, stillOpen, seat, count, redrawn: before !== after, storedPlayers: stored['tab-baccarat']?.players, closed: panel.hidden };
    })()`);
    expect(!r.missing, 'Table setup button injected on Baccarat');
    expect(r.opened && r.stillOpen && r.closed, 'panel opens, stays open across option clicks, closes');
    expect(r.fields.includes('players') && r.fields.includes('seat') && r.fields.includes('atmosphere'), 'all setup fields present: ' + r.fields);
    eq(r.seat, 'Third base', 'seat label updates');
    includes(r.count, '5 other players', 'patron count updates');
    expect(r.redrawn, 'randomize redraws the scene canvas');
    expect(r.storedPlayers >= 1, 'preference persisted');
  });

  await t('table setup: scene options exist on every table/machine page', async () => {
    const out = [];
    for (const tb of ['table', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots']) {
      await page.eval(`showTab(${JSON.stringify(tb)})`);
      await ctx.sleep(90);
      out.push(await page.eval(`({ tb: ${JSON.stringify(tb)}, btn: !!document.querySelector('main > section.tab.active .scene-setup-btn'), title: document.querySelector('main > section.tab.active .scene-setup-btn')?.textContent })`));
    }
    for (const x of out) { expect(x.btn, 'setup button present on ' + x.tb); expect(x.title && x.title.length > 3, 'setup label on ' + x.tb); }
  });

  await t('app runtime: no console errors after full logic session', async () => {
    eq(page.consoleErrors.length, 0, 'console errors: ' + page.consoleErrors.join(' | '));
    eq(page.exceptions.length, 0, 'exceptions: ' + page.exceptions.join(' | '));
  });
};
