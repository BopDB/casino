'use strict';
/* ============================================================
   Shared game page chrome: one top toolbar pattern for every game.
   Moves each game's existing controls into the same toolbar slot
   (keeping their IDs/listeners), adds a rules/paytable opener, and
   normalises the bottom action row.
   ============================================================ */
(function () {
  const MAP = [
    { section: 'tab-table', toolbar: ['tableSettings', 'tableFriends', 'tableIron', 'tableSound', 'tableNewShoe'], rules: null, reloadToDeck: 'tableReload', deckSel: '#tableBetBar' },
    { section: 'tab-baccarat', toolbar: ['baccSound'], rules: '#tab-baccarat .rules-details', rulesLabel: 'Rules & payouts' },
    { section: 'tab-craps', toolbar: ['bcSound'], rules: '#tab-craps .rules-details', rulesLabel: 'Rules & payouts' },
    { section: 'tab-roulette', toolbar: ['rouSound'], rules: '#tab-roulette details.gm-fold', rulesLabel: 'Payouts & odds' },
    { section: 'tab-videopoker', toolbar: ['vpHint', 'vpSound'], rules: '#tab-videopoker details.gm-fold', rulesLabel: 'Paytable' },
    { section: 'tab-threecard', toolbar: ['tcpSound'], rules: '#tab-threecard details.gm-fold', rulesLabel: 'Paytable' },
    { section: 'tab-slots', toolbar: ['slotSound'], rules: '#tab-slots details.gm-fold', rulesLabel: 'Paytable' }
  ];

  function buildToolbar(cfg) {
    const sec = document.getElementById(cfg.section);
    if (!sec || sec.querySelector('.game-toolbar')) return;
    const top = sec.querySelector('.game-top');
    if (!top) return;
    const bar = document.createElement('div');
    bar.className = 'game-toolbar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Game controls');

    (cfg.toolbar || []).forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.classList.add('btn', 'ghost', 'small', 'gt-btn');
        if (el.classList.contains('primary')) el.classList.remove('primary');
        bar.appendChild(el);
      }
    });
    if (cfg.rules) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ghost small gt-btn gt-info';
      btn.textContent = cfg.rulesLabel || 'Rules';
      btn.addEventListener('click', () => {
        const details = sec.querySelector(cfg.rules.replace(/^[^ ]+\s*/, '')) || document.querySelector(cfg.rules);
        if (!details) return;
        details.open = !details.open;
        btn.setAttribute('aria-expanded', details.open ? 'true' : 'false');
        if (details.open) {
          try { details.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
        }
      });
      bar.appendChild(btn);
    }
    if (!bar.children.length) return;
    top.insertAdjacentElement('afterend', bar);

    if (cfg.reloadToDeck) {
      const rel = document.getElementById(cfg.reloadToDeck);
      const deck = sec.querySelector(cfg.deckSel);
      const clear = sec.querySelector('#betClear');
      if (rel && deck) {
        if (clear) clear.insertAdjacentElement('beforebegin', rel); else deck.appendChild(rel);
      }
    }
    const oldActions = sec.querySelector('.head-actions');
    if (oldActions && !oldActions.children.length) oldActions.hidden = true;
  }

  function init() {
    MAP.forEach(buildToolbar);
    /* subtle haptic tick on primary game actions where supported */
    document.addEventListener('pointerdown', (e) => {
      const t = e.target && e.target.closest ? e.target.closest('.chip, .gm-chip, .bcb-chip, .gm-go, .bacc-deal, .bcb-roll, .act') : null;
      if (t && navigator.vibrate) { try { navigator.vibrate(6); } catch (err) {} }
    }, { passive: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.GameUI = { init };
})();
