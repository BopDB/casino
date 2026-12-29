'use strict';
const fs = require('fs');
const path = require('path');
const { expect, eq, near } = require('../lib/harness');

const TABS = ['casino', 'table', 'basic', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots', 'leaderboard', 'learn', 'sprint', 'count', 'truecount'];

module.exports = async function visualSuite(ctx, t, options = {}) {
  const { page, url, artifactsDir } = ctx;
  const baselineDir = options.baselineDir || path.resolve(__dirname, '..', 'baseline');
  const updateBaseline = !!options.updateBaseline;
  const shots = {};
  let seq = 0;
  const load = async (tab, w, h) => { await page.setViewport(w, h, false); await page.goto(url + '/?t=' + (++seq) + '#/' + tab, 1300); };

  await t('old visual layers are retired and new shell owns the page', async () => {
    await load('casino', 1440, 900);
    const r = await page.eval(`(() => {
      const sheets = [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute('href'));
      const retired = ['css/production.css','css/immersive.css','css/casino-hub.css','css/room-scene.css','css/ui-consistency.css'];
      const loadedRetired = retired.filter(x => sheets.includes(x));
      const app = document.querySelector('.app').getBoundingClientRect();
      const oldEls = ['.room-art', '.dealer-zone', '.dealer-arms', '.seat-figures', '.scene-dealer'];
      const visibleOld = oldEls.filter(sel => [...document.querySelectorAll(sel)].some(el => getComputedStyle(el).display !== 'none' && el.offsetParent !== null));
      const head = document.querySelector('.site-head');
      const hb = head.getBoundingClientRect();
      const navLast = document.getElementById('navTrain').getBoundingClientRect();
      const menu = document.getElementById('trainMenu');
      return { sheets, loadedRetired, appW: app.width, vw: innerWidth, visibleOld, headH: hb.height, headW: hb.width, headPos: getComputedStyle(head).position, vh: innerHeight, mainL: document.querySelector('main').getBoundingClientRect().left, menuInHeader: !!head.querySelector('#trainMenu'), navStyle: getComputedStyle(document.querySelector('#tabs > button.active')).backgroundImage };
    })()`);
    expect(r.loadedRetired.length === 0, 'retired stylesheets still loaded: ' + r.loadedRetired.join(','));
    expect(r.sheets.includes('css/rebuilt.css'), 'rebuilt.css loaded');
    expect(r.appW >= r.vw - 20, `app should be full width: ${r.appW} vs ${r.vw}`);
    expect(r.visibleOld.length === 0, 'old cartoon layers visible: ' + r.visibleOld.join(','));
    if (r.headPos === 'fixed') {
      expect(r.headW >= 180 && r.headW <= 250 && r.headH >= r.vh - 2, 'sidebar rail sized: ' + r.headW + 'x' + r.headH);
      expect(r.mainL >= r.headW - 1, 'content clears sidebar: ' + r.mainL + ' vs ' + r.headW);
    } else expect(r.headH <= 68, 'editorial header compact: ' + r.headH);
    expect(!r.menuInHeader, 'train menu must live outside header (backdrop-filter containing block bug)');
    if (r.headPos !== 'fixed') expect(r.navStyle === 'none', 'active nav should be underline, not gradient pill: ' + r.navStyle);
  });

  await t('scene canvases are painted with non-uniform pixel content', async () => {
    for (const tab of ['casino', 'table', 'baccarat', 'craps', 'roulette', 'videopoker', 'threecard', 'slots', 'leaderboard', 'learn']) {
      await load(tab, 1440, 900);
      const st = await page.eval(`(() => {
        const sec = document.querySelector('main > section.tab.active');
        const c = sec?.querySelector(':scope > canvas.scene-canvas');
        if (!c) return { missing: true };
        const g = c.getContext('2d', { willReadFrequently: true });
        const d = g.getImageData(0, 0, 1600, 900).data;
        let sum = 0, min = 255, max = 0; const set = new Set();
        for (let y = 0; y < 900; y += 24) for (let x = 0; x < 1600; x += 24) {
          const i = (y * 1600 + x) * 4; const l = (d[i] + d[i+1] + d[i+2]) / 3;
          sum += l; if (l < min) min = l; if (l > max) max = l; set.add((d[i] >> 4) + ',' + (d[i+1] >> 4) + ',' + (d[i+2] >> 4));
        }
        const n = Math.ceil(900 / 24) * Math.ceil(1600 / 24);
        return { w: c.width, h: c.height, avg: sum / n, min, max, colors: set.size, cssW: c.getBoundingClientRect().width, cssH: c.getBoundingClientRect().height, aria: c.getAttribute('aria-hidden') };
      })()`);
      expect(!st.missing, 'scene canvas present on ' + tab);
      eq(st.w, 1600, 'scene canvas width');
      eq(st.h, 900, 'scene canvas height');
      expect(st.avg > 8 && st.avg < 210, `${tab} scene brightness in range: ${st.avg.toFixed(1)}`);
      expect(st.max - st.min > 45, `${tab} scene contrast range too low: ${st.min.toFixed(0)}-${st.max.toFixed(0)}`);
      expect(st.colors > 22, `${tab} scene color variety too low: ${st.colors}`);
      expect(st.cssW > 1000 && st.cssH > 500, `${tab} scene fills viewport: ${st.cssW}x${st.cssH}`);
      eq(st.aria, 'true', 'scene canvas aria-hidden');
    }
  });

  await t('scene canvases cover one viewport only (people/props are not zoomed or cropped)', async () => {
    for (const tab of ['table', 'baccarat', 'craps', 'roulette', 'threecard', 'videopoker', 'slots']) {
      await load(tab, 1440, 900);
      const r = await page.eval(`(() => {
        const sec = document.querySelector('main > section.tab.active');
        const c = sec.querySelector(':scope > canvas.scene-canvas');
        const cb = c.getBoundingClientRect();
        const sb = sec.getBoundingClientRect();
        const head = document.querySelector('.site-head');
        const railW = getComputedStyle(head).position === 'fixed' ? head.getBoundingClientRect().width : 0;
        return { secH: Math.round(sb.height), top: Math.round(cb.top), bottom: Math.round(cb.bottom), h: Math.round(cb.height), w: Math.round(cb.width), vh: innerHeight, vw: innerWidth, railW, fit: getComputedStyle(c).objectFit };
      })()`);
      expect(r.fit === 'cover', tab + ' canvas uses object-fit cover');
      expect(r.w >= r.vw - r.railW - 20, tab + ' canvas width covers content viewport: ' + r.w);
      const maxH = r.railW ? r.vh : r.vh - 54;
      expect(r.h <= maxH && r.h >= 600, tab + ' canvas height should match visible viewport, not full scrolling section: ' + r.h + ' (vh ' + r.vh + ')');
      expect(r.bottom <= r.vh + 2, tab + ' canvas bottom inside viewport: ' + r.bottom);
      if (r.secH > r.vh) expect(r.h < r.secH, tab + ' canvas must not stretch to scrolling section height (' + r.h + ' vs ' + r.secH + ')');
    }
  });

  await t('blackjack status text does not overlap the player bet circle', async () => {
    await load('table', 1440, 900);
    const r = await page.eval(`(() => {
      const g = s => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      const inter = (a, b) => a && b && !(a.r <= b.l || a.l >= b.r || a.b <= b.t || a.t >= b.b);
      const status = g('.table-status'), you = g('.you-area');
      return { overlap: inter(status, you), status, you };
    })()`);
    expect(r.status && r.you, 'blackjack status and player area exist');
    expect(!r.overlap, 'blackjack status overlaps player bet circle');
  });

  for (const [w, h] of [[1440, 900], [1920, 1080]]) {
    await t(`visual snapshots: all views render non-blank at ${w}x${h}`, async () => {
      const dir = path.join(artifactsDir, 'current', String(w));
      fs.mkdirSync(dir, { recursive: true });
      for (const tab of TABS) {
        await load(tab, w, h);
        const buf = await page.screenshot('jpeg', 82);
        fs.writeFileSync(path.join(dir, tab + '.jpg'), buf);
        shots[w + ':' + tab] = buf;
        const st = await page.imageStats(buf, 'image/jpeg');
        eq(st.w, w, 'screenshot width ' + tab);
        eq(st.h, h, 'screenshot height ' + tab);
        expect(st.variance > 60, `${tab}@${w} looks blank/flat (variance ${st.variance.toFixed(1)})`);
        expect(st.colors >= 45, `${tab}@${w} has too little color variety (${st.colors})`);
        expect(st.avg > 6 && st.avg < 215, `${tab}@${w} exposure out of range (${st.avg.toFixed(1)})`);
      }
    });

    await t(`visual regression baseline: ${w}x${h} screenshots match baseline`, async () => {
      if (process.env.SKIP_BASELINE === '1') { ctx.log && ctx.log('SKIP_BASELINE=1 — baseline diff skipped'); return; }
      const baseDir = path.join(baselineDir, String(w));
      fs.mkdirSync(baseDir, { recursive: true });
      const results = [];
      for (const tab of TABS) {
        const cur = shots[w + ':' + tab] || fs.readFileSync(path.join(artifactsDir, 'current', String(w), tab + '.jpg'));
        const bp = path.join(baseDir, tab + '.jpg');
        if (!fs.existsSync(bp) || updateBaseline) {
          fs.writeFileSync(bp, cur);
          results.push({ tab, seeded: true, changedPct: 0 });
          continue;
        }
        const base = fs.readFileSync(bp);
        const diff = await page.imageDiff(base, cur, 'image/jpeg');
        results.push({ tab, seeded: false, changedPct: +diff.changedPct.toFixed(2), meanDelta: +diff.meanDelta.toFixed(2) });
      }
      const changed = results.filter(r => !r.seeded && r.changedPct > 10);
      expect(changed.length === 0, `visual drift >10% on ${w}: ` + changed.map(r => `${r.tab} ${r.changedPct}%`).join(', '));
      ctx.log && ctx.log('baseline ' + w + ': ' + results.map(r => `${r.tab}:${r.seeded ? 'seeded' : r.changedPct + '%'}`).join(' '));
    });
  }

  await t('key pages look distinct from one another (not a copied template)', async () => {
    const pairs = [['casino', 'leaderboard'], ['table', 'baccarat'], ['roulette', 'slots']];
    for (const [a, b] of pairs) {
      const d = await page.imageDiff(shots['1440:' + a], shots['1440:' + b], 'image/jpeg');
      expect(d.changedPct > 12, `${a} vs ${b} too similar (${d.changedPct.toFixed(1)}% changed)`);
    }
  });

  await t('layout geometry: Baccarat result clears betting spots and fits stage', async () => {
    await load('baccarat', 1440, 900);
    const r = await page.eval(`(() => {
      const g = s => { const b = document.querySelector(s)?.getBoundingClientRect(); return b ? { l: b.left, r: b.right, t: b.top, b: b.bottom, width: b.width, height: b.height } : null; };
      const inter = (a, b) => a && b && !(a.r <= b.l || a.l >= b.r || a.b <= b.t || a.t >= b.b);
      const res = g('.bacc-result'), spots = g('.bacc-spots'), scene = g('.bacc-scene'), deck = g('.bacc-deck');
      return { overlap: inter(res, spots), res, spots, scene, deck, resText: document.querySelector('.bacc-result')?.textContent.trim(), vw: innerWidth, vh: innerHeight };
    })()`);
    expect(!r.overlap, 'baccarat result overlaps spots');
    expect(r.scene.width > 1000 && r.scene.height > 300, 'baccarat scene sized');
    expect(r.deck.b <= r.vh + 2, 'baccarat deck in viewport: ' + r.deck.b);
    expect(r.deck.t >= r.scene.b - 4, 'deck clears scene');
    expect(r.resText.length > 0, 'result message present');
  });

  await t('layout geometry: Craps panels do not overlap number grid and deck fits', async () => {
    await load('craps', 1440, 900);
    const r = await page.eval(`(() => {
      const g = s => { const b = document.querySelector(s)?.getBoundingClientRect(); return b ? { l: b.left, r: b.right, t: b.top, b: b.bottom, width: b.width, height: b.height } : null; };
      const inter = (a, b) => a && b && !(a.r <= b.l || a.l >= b.r || a.b <= b.t || a.t >= b.b);
      const hard = g('#bcHardwaysPanel'), nums = g('#bcNumberSpots'), felt = g('#bcFelt'), deck = g('.bcb-deck'), msg = g('#bcMessage'), roll = g('#bcRoll');
      return { overlap: inter(hard, nums), hard, nums, felt, deck, msg, roll, vh: innerHeight, feelsEmpty: !document.querySelector('#bcFelt .bcb-layout-grid') };
    })()`);
    expect(!r.overlap, 'hardways panel overlaps number spots');
    expect(r.felt.width > 1000 && r.felt.height > 250, 'craps felt sized: ' + JSON.stringify(r.felt));
    expect(r.deck.b <= r.vh + 2, 'craps deck in viewport: ' + r.deck.b);
    expect(r.roll.b <= r.vh + 2, 'ROLL button visible');
    expect(!r.feelsEmpty, 'craps layout rendered');
  });

  await t('layout geometry: Roulette stage/layout/deck all within viewport', async () => {
    await load('roulette', 1440, 900);
    const r = await page.eval(`(() => { const g = s => { const b = document.querySelector(s)?.getBoundingClientRect(); return b ? { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height } : null; }; return { stage: g('.rou-stage'), layout: g('#rouLayout'), deck: g('.gm-deck'), cells: document.querySelectorAll('#rouLayout [data-rou-bet]').length, vh: innerHeight, vw: innerWidth }; })()`);
    expect(r.stage && r.stage.w > 1000 && r.stage.h > 200, 'roulette stage sized');
    expect(r.layout && r.layout.w > 900 && r.layout.h > 120, 'roulette layout sized');
    expect(r.layout.b <= r.deck.t + 2, 'layout clears deck: ' + r.layout.b + ' vs ' + r.deck.t);
    expect(r.deck.b <= r.vh + 2, 'roulette deck visible');
    expect(r.cells >= 38, 'roulette cells rendered: ' + r.cells);
  });

  await t('layout geometry: Slots grid + Video Poker cards visible on load', async () => {
    await load('slots', 1440, 900);
    const s = await page.eval(`(() => { const g = s => { const b = document.querySelector(s)?.getBoundingClientRect(); return b ? { w: b.width, h: b.height, t: b.top, b: b.bottom } : null; }; const cells = [...document.querySelectorAll('#slotGrid .slot-cell')].map(c => c.getBoundingClientRect()); return { cab: g('.slot-cabinet'), screen: g('.slot-screen'), cells: cells.length, cellsVisible: cells.filter(b => b.width > 20 && b.height > 20).length, spin: g('#slotSpin'), vh: innerHeight }; })()`);
    eq(s.cells, 15, 'slot cells');
    eq(s.cellsVisible, 15, 'slot cells all visible size');
    expect(s.screen.h > 200, 'slot screen tall enough: ' + s.screen.h);
    expect(s.spin.b <= s.vh + 2, 'SPIN visible');
    await load('videopoker', 1440, 900);
    const v = await page.eval(`(() => { const cards = [...document.querySelectorAll('#vpCards .vp-card')].map(c => c.getBoundingClientRect()); const pay = document.querySelectorAll('#vpPayRow .vp-pay-cell').length; return { cards: cards.length, visible: cards.filter(b => b.width > 40 && b.height > 60).length, pay, tableH: document.querySelector('.vp-table').getBoundingClientRect().height }; })()`);
    eq(v.cards, 5, 'vp idle cards');
    eq(v.visible, 5, 'vp idle cards visible');
    expect(v.pay >= 9, 'vp paytable present');
    expect(v.tableH > 150, 'vp card area tall enough');
  });

  await t('layout geometry: Blackjack felt, bet bar and toolbar visible', async () => {
    await load('table', 1440, 900);
    const r = await page.eval(`(() => { const g = s => { const b = document.querySelector(s)?.getBoundingClientRect(); return b ? { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) } : null; }; return { felt: g('#tableFelt'), betbar: g('#tableBetBar'), toolbar: g('.game-toolbar'), title: g('#tableTitle'), dealer: !!document.getElementById('dealerZone'), vh: innerHeight }; })()`);
    expect(r.felt && r.felt.w > 1000 && r.felt.h > 400, 'blackjack felt sized');
    expect(r.betbar && r.betbar.b <= r.vh + 2 && r.betbar.h > 40, 'blackjack betbar visible');
    expect(r.toolbar && r.toolbar.r <= 1440, 'toolbar in bounds');
    expect(r.title && r.title.t < 200, 'title in top band');
  });

  await t('layout geometry: 3-Card felt + spots and deck fit at 1440', async () => {
    await load('threecard', 1440, 900);
    const r = await page.eval(`(() => { const g = s => { const b = document.querySelector(s)?.getBoundingClientRect(); return b ? { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height } : null; }; return { felt: g('.tcp-felt'), spots: g('.tcp-spots'), deck: g('.gm-deck'), cards: document.querySelectorAll('.tcp-card').length, vh: innerHeight }; })()`);
    expect(r.felt && r.felt.w > 1000 && r.felt.h > 300, '3-card felt sized');
    expect(r.spots && r.spots.b <= r.felt.b + 1, 'spots inside felt');
    expect(r.deck && r.deck.b <= r.vh + 2, '3-card deck in viewport');
    expect(r.cards >= 6, 'card placeholders rendered');
  });

  await t('visual consistency: dark venue palette and typography tokens on every tab', async () => {
    for (const tab of ['casino', 'leaderboard', 'table', 'slots']) {
      await load(tab, 1440, 900);
      const r = await page.eval(`(() => { const b = getComputedStyle(document.body); const h = document.querySelector('main > section.tab.active h2'); const hb = h ? getComputedStyle(h) : null; return { bodyBg: b.backgroundColor, font: hb?.fontFamily || '', color: hb?.color || '', headerBg: getComputedStyle(document.querySelector('.site-head')).backgroundImage }; })()`);
      expect(r.font.includes('Playfair'), 'display font Playfair on ' + tab + ': ' + r.font);
      const rgb = (r.color.match(/\d+/g) || []).map(Number);
      expect(rgb.length >= 3 && (rgb[0] + rgb[1] + rgb[2]) / 3 > 170, 'heading is light on dark (' + tab + '): ' + r.color);
      expect(r.bodyBg === 'rgb(5, 8, 10)', 'body palette consistent on ' + tab + ': ' + r.bodyBg);
    }
  });
};
