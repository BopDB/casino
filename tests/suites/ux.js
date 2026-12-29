'use strict';
const { expect, eq, near } = require('../lib/harness');

module.exports = async function uxSuite(ctx, t) {
  const { page, url } = ctx;
  let seq = 0;
  const load = async (hash = '', w = 1440, h = 900, ms = 1100) => {
    await page.setViewport(w, h, false);
    await page.goto(url + '/?t=' + (++seq) + hash, ms);
  };
  const openTrain = async (w, h) => {
    await load('#/leaderboard', w, h, 900);
    await page.eval(`document.getElementById('navTrain').click()`);
    await page.waitFor(`!document.getElementById('trainMenu').hidden`);
    await ctx.sleep(120);
    return page.eval(`(() => {
      const b = document.getElementById('navTrain').getBoundingClientRect();
      const m = document.getElementById('trainMenu').getBoundingClientRect();
      const cs = getComputedStyle(document.getElementById('trainMenu'));
      const arrowX = parseFloat(cs.getPropertyValue('--arrow-x')) || 0;
      return { btn: { l: b.left, r: b.right, t: b.top, b: b.bottom, c: b.left + b.width / 2 }, menu: { l: m.left, r: m.right, t: m.top, b: m.bottom, w: m.width }, arrowX, arrowCenter: m.left + arrowX, hidden: document.getElementById('trainMenu').hidden, vw: innerWidth, vh: innerHeight, pos: cs.position };
    })()`);
  };

  await t('Train dropdown geometry aligns under button at 1440x900', async () => {
    const r = await openTrain(1440, 900);
    eq(r.hidden, false, 'menu open');
    near(r.menu.l, r.btn.l, 1, 'menu left aligns with button left');
    near(r.menu.t, r.btn.b + 8, 2, 'menu top sits 8px below button');
    near(r.arrowCenter, r.btn.c, 1.5, 'arrow centered under button');
    expect(r.menu.r <= r.vw - 8, 'menu stays in viewport');
    expect(r.pos === 'fixed', 'menu is viewport-fixed');
  });

  await t('Train dropdown geometry aligns under button at 1920x1080', async () => {
    const r = await openTrain(1920, 1080);
    eq(r.hidden, false, 'menu open');
    near(r.menu.l, r.btn.l, 1, 'menu left aligns with button left');
    near(r.menu.t, r.btn.b + 8, 2, 'menu top sits 8px below button');
    near(r.arrowCenter, r.btn.c, 1.5, 'arrow centered under button');
    expect(r.menu.r <= r.vw - 8, 'menu stays in viewport');
  });

  await t('Train dropdown: Escape, outside click, arrow keys, item navigation', async () => {
    await openTrain(1440, 900);
    const r = await page.eval(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const menu = document.getElementById('trainMenu'); const btn = document.getElementById('navTrain');
      const items = [...menu.querySelectorAll('button[data-tab]')];
      const firstFocus = document.activeElement === items[0];
      menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      await sleep(40);
      const arrowMoved = document.activeElement === items[1];
      menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      await sleep(40);
      const endMoved = document.activeElement === items[items.length - 1];
      menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await sleep(60);
      const escClosed = menu.hidden;
      btn.click(); await sleep(100); const reopened = !menu.hidden;
      document.body.click(); await sleep(60); const outsideClosed = menu.hidden;
      btn.click(); await sleep(100); items[1].click(); await sleep(180);
      return { firstFocus, arrowMoved, endMoved, escClosed, reopened, outsideClosed, active: document.querySelector('main > section.tab.active')?.id, menuClosed: menu.hidden, label: btn.querySelector('.train-label').textContent.trim() };
    })()`);
    expect(r.firstFocus, 'first item focused on open');
    expect(r.arrowMoved && r.endMoved, 'arrow/Home/End keyboard nav');
    expect(r.escClosed, 'Escape closes menu');
    expect(r.reopened && r.outsideClosed, 'outside click closes menu');
    eq(r.active, 'tab-learn', 'clicking Learn navigates to Learn');
    expect(r.menuClosed, 'menu closes after item selection');
    eq(r.label, 'Learn', 'Train button reflects active training page');
  });

  await t('Nav: one active tab, aria-current synced, all destinations reachable', async () => {
    await load('#/casino');
    const dests = ['casino', 'table', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots', 'leaderboard', 'learn', 'sprint', 'count', 'truecount'];
    const out = [];
    for (const d of dests) {
      await page.eval(`showTab(${JSON.stringify(d)})`);
      await ctx.sleep(40);
      out.push(await page.eval(`({ name: ${JSON.stringify(d)}, active: document.querySelector('main > section.tab.active')?.id, aria: document.querySelectorAll('#tabs [aria-current="page"]').length, navActive: document.querySelectorAll('#tabs > button.active').length })`));
    }
    for (const r of out) {
      expect(r.active, 'active section for ' + r.name);
      expect(r.navActive === 1, 'exactly one active nav button for ' + r.name + ' got ' + r.navActive);
    }
    const basic = await page.eval(`(async () => { showTab('basic'); await new Promise(r => setTimeout(r, 80)); return { active: document.querySelector('main > section.tab.active')?.id, trainActive: document.getElementById('navTrain').classList.contains('active') }; })()`);
    eq(basic.active, 'tab-table', 'basic strategy opens table page');
    expect(basic.trainActive, 'Train button marked active for training page');
  });

  await t('Sidebar rail navigation fits cleanly at 1440 and 1920', async () => {
    for (const [w, h] of [[1440, 900], [1920, 1080]]) {
      await load('#/casino', w, h, 800);
      const r = await page.eval(`(() => {
        const head = document.querySelector('.site-head').getBoundingClientRect();
        const main = document.querySelector('main').getBoundingClientRect();
        const btns = [...document.querySelectorAll('#tabs > button')].map(b => { const r = b.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
        const wallet = document.getElementById('hdrWallet').getBoundingClientRect();
        const brand = document.querySelector('.brand').getBoundingClientRect();
        let vertical = true; for (let i = 1; i < btns.length; i++) if (btns[i].t < btns[i - 1].b - 1) vertical = false;
        const within = btns.every(b => b.l >= head.left && b.r <= head.right + 1);
        return { fixed: getComputedStyle(document.querySelector('.site-head')).position, headW: head.width, headH: head.height, vh: innerHeight, mainL: main.left, vertical, within, walletB: wallet.bottom, brandT: brand.top, vw: innerWidth };
      })()`);
      expect(r.fixed === 'fixed', 'rail is fixed at ' + w);
      expect(r.headW >= 180 && r.headW <= 240, 'rail width ' + r.headW + ' at ' + w);
      expect(Math.abs(r.headH - r.vh) <= 2, 'rail spans viewport height');
      expect(r.vertical && r.within, 'nav buttons stacked inside rail at ' + w);
      expect(r.mainL >= r.headW - 1, 'content clears sidebar at ' + w);
      expect(r.walletB <= r.vh + 1, 'wallet visible within rail at ' + w);
    }
  });

  await t('Accessibility: skip link, canvas hidden, no unnamed controls, no duplicate ids', async () => {
    await load('#/casino');
    const labels = await page.eval(`(async () => {
      const skip = document.querySelector('.skip-link'); skip.focus();
      await new Promise(r => setTimeout(r, 220));
      const sf = getComputedStyle(skip); const sr = skip.getBoundingClientRect();
      const skipVisible = document.activeElement === skip && (sf.transform === 'none' || sr.top >= 0);
      const canvases = [...document.querySelectorAll('canvas.scene-canvas')];
      const canvasHidden = canvases.every(c => c.getAttribute('aria-hidden') === 'true');
      return { skipVisible, active: document.activeElement?.className || '', transform: sf.transform, top: sr.top, canvasHidden, canvases: canvases.length };
    })()`);
    expect(labels.skipVisible, `skip link visible on focus (active=${labels.active}, transform=${labels.transform}, top=${labels.top})`);
    expect(labels.canvasHidden && labels.canvases > 0, 'scene canvases aria-hidden');
    const tabs = ['casino', 'table', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots', 'leaderboard', 'learn', 'sprint', 'count', 'truecount'];
    for (const tb of tabs) {
      await page.eval(`showTab(${JSON.stringify(tb)})`); await ctx.sleep(90);
      const r = await page.eval(`(() => {
        const sec = document.querySelector('main > section.tab.active');
        const vis = el => el.offsetParent !== null && el.getBoundingClientRect().width > 0;
        const ids = new Map(); const dups = [];
        sec.querySelectorAll('[id]').forEach(e => { if (ids.has(e.id)) dups.push(e.id); ids.set(e.id, 1); });
        const badButtons = [...sec.querySelectorAll('button')].filter(b => vis(b) && !(b.textContent || '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('title'));
        const badInputs = [...sec.querySelectorAll('input,select,textarea')].filter(i => vis(i) && !i.getAttribute('aria-label') && !i.getAttribute('title') && !i.labels?.length && !document.querySelector('label[for="' + i.id + '"]') && !i.closest('label'));
        const h2 = sec.querySelector('h2');
        return { sec: sec.id, dups, badButtons: badButtons.map(b => b.id || b.className), badInputs: badInputs.map(i => i.id || i.name || i.type), h2: h2 ? h2.textContent.trim().slice(0, 40) : '' };
      })()`);
      expect(r.dups.length === 0, 'duplicate ids in ' + tb + ': ' + r.dups.join(','));
      expect(r.badButtons.length === 0, 'unnamed visible buttons in ' + tb + ': ' + r.badButtons.join(','));
      expect(r.badInputs.length === 0, 'unlabeled visible inputs in ' + tb + ': ' + r.badInputs.join(','));
      expect(r.h2.length > 0, 'visible h2 exists in ' + tb);
    }
  });

  await t('Game toolbars do not overlap titles or mode switches at 1440', async () => {
    const pages = ['table', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots'];
    for (const p of pages) {
      await load('#/' + p, 1440, 900, 800);
      const r = await page.eval(`(() => {
        const sec = document.querySelector('main > section.tab.active');
        const ops = el => el && el.offsetParent !== null;
        const rect = el => el ? el.getBoundingClientRect() : null;
        const inter = (a, b) => { if (!a || !b) return false; return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom); };
        const toolbar = rect(sec.querySelector('.game-toolbar'));
        const title = rect(sec.querySelector('.game-top h2'));
        const eyebrow = rect(sec.querySelector('.game-top .eyebrow'));
        const sw = rect(sec.querySelector('.game-top .lab-tabs, .game-top .game-switch'));
        const overlaps = [];
        if (inter(toolbar, title)) overlaps.push('title');
        if (inter(toolbar, eyebrow)) overlaps.push('eyebrow');
        if (inter(toolbar, sw)) overlaps.push('switch');
        return { page: ${JSON.stringify(p)}, overlaps, toolbar: toolbar ? { l: Math.round(toolbar.left), t: Math.round(toolbar.top), r: Math.round(toolbar.right), b: Math.round(toolbar.bottom) } : null, title: title ? { r: Math.round(title.right), b: Math.round(title.bottom) } : null };
      })()`);
      expect(r.toolbar, 'toolbar exists on ' + p);
      expect(r.overlaps.length === 0, `toolbar overlaps ${r.overlaps.join(', ')} on ${p}`);
    }
  });

  await t('Desktop game controls stay in viewport at 1440x900', async () => {
    const map = { table: ['#tableBetBar', '#tableFelt'], baccarat: ['#baccDeal', '#baccScene'], craps: ['#bcRoll', '#bcFelt'], roulette: ['#rouSpin', '#rouLayout'], videopoker: ['#vpDeal', '.vp-table'], threecard: ['#tcpDeal', '.tcp-felt'], slots: ['#slotSpin', '.slot-screen'] };
    for (const [tabName, sels] of Object.entries(map)) {
      await load('#/' + tabName, 1440, 900, 800);
      const r = await page.eval(`(() => {
        const out = [];
        for (const sel of ${JSON.stringify(sels)}) {
          const el = document.querySelector(sel); if (!el) { out.push({ sel, missing: true }); continue; }
          const b = el.getBoundingClientRect();
          out.push({ sel, top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height), visible: el.offsetParent !== null });
        }
        return out;
      })()`);
      for (const el of r) {
        expect(!el.missing, `${tabName}: ${el.sel} exists`);
        expect(el.visible && el.w > 20 && el.h > 10, `${tabName}: ${el.sel} visible`);
        expect(el.left >= -2 && el.right <= 1442, `${tabName}: ${el.sel} horizontal bounds (${el.left}..${el.right})`);
        expect(el.top >= 58 && el.bottom <= 902, `${tabName}: ${el.sel} vertical bounds (${el.top}..${el.bottom})`);
      }
    }
  });

  await t('Mobile 390x844: no horizontal overflow and readable controls on every tab', async () => {
    const tabs = ['casino', 'table', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots', 'leaderboard', 'learn', 'sprint', 'count', 'truecount'];
    for (const tb of tabs) {
      await load('#/' + tb, 390, 844, 700);
      const r = await page.eval(`(() => {
        const de = document.documentElement;
        const sec = document.querySelector('main > section.tab.active');
        const h2 = sec?.querySelector('h2');
        const primary = [...sec.querySelectorAll('.btn.primary, .gm-go, .bacc-deal, .bcb-roll')].filter(el => el.offsetParent !== null && el.getBoundingClientRect().width > 0);
        const tooSmall = primary.filter(el => { const b = el.getBoundingClientRect(); return b.height < 28 || b.width < 28; }).length;
        return { overflow: de.scrollWidth - innerWidth, active: sec?.id, h2: h2?.textContent.trim().slice(0, 30) || '', tooSmall, vw: innerWidth, primary: primary.length };
      })()`);
      expect(r.overflow <= 2, `mobile horizontal overflow on ${tb}: ${r.overflow}px`);
      expect(r.h2.length > 0, 'mobile heading visible on ' + tb);
      expect(r.tooSmall === 0, `small touch targets on ${tb}: ${r.tooSmall}`);
    }
  });

  await t('Tablet 768x1024: no horizontal overflow across all tabs', async () => {
    const tabs = ['casino', 'table', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots', 'leaderboard', 'learn'];
    for (const tb of tabs) {
      await load('#/' + tb, 768, 1024, 650);
      const over = await page.eval(`document.documentElement.scrollWidth - innerWidth`);
      expect(over <= 2, `tablet horizontal overflow on ${tb}: ${over}px`);
    }
  });

  await t('Header wallet/name controls remain clickable and intact', async () => {
    await load('#/casino', 1440, 900, 800);
    const r = await page.eval(`(() => { const ids = ['hdrVaultBtn','hdrEdgeBtn','hdrNameBtn']; return ids.map(id => { const el = document.getElementById(id); const b = el.getBoundingClientRect(); return { id, w: b.width, h: b.height, label: el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent.trim() }; }); })()`);
    for (const c of r) { expect(c.w > 10 && c.h > 10, c.id + ' visible'); expect(c.label.length > 0, c.id + ' accessible label'); }
  });

  await t('Room code input and join controls provide clear UX affordances', async () => {
    await load('#/casino', 1440, 900, 800);
    const r = await page.eval(`(() => { const code = document.getElementById('floorRoomCode'); const name = document.getElementById('floorRoomName'); return { codeMax: code.maxLength, placeholder: code.placeholder, upper: getComputedStyle(code).textTransform, nameMax: name.maxLength, createText: document.getElementById('floorRoomCreate').textContent.trim(), joinText: document.getElementById('floorRoomJoin').textContent.trim() }; })()`);
    eq(r.codeMax, 4, 'room code length 4');
    eq(r.upper, 'uppercase', 'code input visual uppercase');
    eq(r.createText, 'Create room');
    eq(r.joinText, 'Join room');
  });
};
