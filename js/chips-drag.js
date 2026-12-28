'use strict';
/* ============================================================
   Draggable casino chips for table games.
   - Drag a denomination chip from the rack onto a betting spot:
     selects that chip, snaps a chip ghost to the spot, places the bet.
   - Drag the chip badge sitting on a spot back to the chip rack:
     removes the top chip from that bet.
   Works with mouse, pen and touch through Pointer Events.
   Existing game click handlers remain the single source of truth.
   ============================================================ */
(function () {
  const GAMES = [
    {
      section: '#tab-threecard',
      chips: '#tcpChips .gm-chip',
      spots: '#tcpSpots [data-tcp-spot]',
      racks: '#tcpChips, #tcpClear',
      badges: '.tcp-spot em:not([hidden])'
    },
    {
      section: '#tab-baccarat',
      chips: '#baccChips .bcb-chip',
      spots: '#baccSpots [data-bacc-spot]',
      racks: '#baccChips, #baccClear',
      badges: '#baccSpots .bacc-spot-badge:not([hidden])'
    },
    {
      section: '#tab-roulette',
      chips: '#rouChips .gm-chip',
      spots: '#rouLayout [data-rou-bet]',
      racks: '#rouChips, #rouClear',
      badges: '#rouLayout .rou-badge:not([hidden])'
    },
    {
      section: '#tab-craps',
      chips: '#bcChips .bcb-chip',
      spots: '#bcFelt button[data-spot], #bcHopPanel button[data-hop]',
      racks: '#bcChips, #bcClear',
      badges: '#bcFelt .bcb-spot-bet:not([hidden]), #bcFelt .bcb-bar-bet:not([hidden]), #bcHopPanel [data-hop-badge]:not([hidden])'
    },
    {
      section: '#tab-table',
      chips: '#betChips .chip',
      spots: '#tableFelt, #tbYou, #betChips',
      racks: '#betChips',
      badges: null,
      addOnly: true
    }
  ];

  let drag = null;
  let suppressClick = false;

  function textOf(el) { return (el && el.textContent ? el.textContent : '').trim(); }

  function makeGhost(label, cls) {
    const g = document.createElement('div');
    g.className = 'chip-drag-ghost ' + (cls || '');
    g.textContent = label;
    document.body.appendChild(g);
    return g;
  }

  function moveGhost(x, y) {
    if (!drag || !drag.ghost) return;
    drag.ghost.style.transform = 'translate3d(' + (x - drag.offsetX) + 'px,' + (y - drag.offsetY) + 'px,0) scale(1.08)';
  }

  function clearHighlights() {
    document.querySelectorAll('.chip-drop-target').forEach((el) => el.classList.remove('chip-drop-target'));
    document.querySelectorAll('.chip-rack-target').forEach((el) => el.classList.remove('chip-rack-target'));
  }

  function spotFor(config, x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const spot = el.closest(config.spots);
    return spot && spot.closest(config.section) ? spot : null;
  }

  function overRack(config, x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const rack = el.closest(config.racks);
    return rack && rack.closest(config.section) ? rack : null;
  }

  function startDrag(e, source, cfg, mode) {
    if (e.button != null && e.button !== 0) return;
    if (source.disabled) return;
    const rect = source.getBoundingClientRect();
    const label = mode === 'remove' ? (textOf(source.querySelector('b') || source) || '$') : textOf(source);
    drag = {
      cfg, source, mode,
      startX: e.clientX, startY: e.clientY,
      offsetX: Math.max(12, Math.min(rect.width || 36, 22)),
      offsetY: Math.max(12, Math.min(rect.height || 36, 22)),
      started: false,
      ghost: null,
      label
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp, { passive: false });
    window.addEventListener('pointercancel', onCancel);
  }

  function beginVisual() {
    if (!drag || drag.started) return;
    drag.started = true;
    const src = drag.source;
    let cls = '';
    if (src.classList.contains('c5') || src.classList.contains('c10') || src.classList.contains('c25') || src.classList.contains('c50') || src.classList.contains('c100') || src.classList.contains('c500')) {
      cls = Array.from(src.classList).find((c) => /^c\d+$/.test(c)) || '';
    }
    if (drag.mode === 'remove') cls = 'remove';
    drag.ghost = makeGhost(drag.label, cls);
    document.body.classList.add('chip-is-dragging');
    src.classList.add('chip-dragging');
    if (navigator.vibrate) { try { navigator.vibrate(4); } catch (err) {} }
  }

  function onMove(e) {
    if (!drag) return;
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (!drag.started && Math.hypot(dx, dy) < 6) return;
    e.preventDefault();
    beginVisual();
    moveGhost(e.clientX, e.clientY);
    clearHighlights();
    if (drag.mode === 'add') {
      const spot = spotFor(drag.cfg, e.clientX, e.clientY);
      if (spot) spot.classList.add('chip-drop-target');
    } else {
      const rack = overRack(drag.cfg, e.clientX, e.clientY);
      if (rack) rack.classList.add('chip-rack-target');
    }
  }

  function finishHandle(x, y) {
    if (!drag) return;
    if (drag.mode === 'add') {
      const spot = spotFor(drag.cfg, x, y);
      if (spot) {
        /* choose the dragged denomination, then place it through the game's own handler */
        if (drag.source && drag.source.click) drag.source.click();
        spot.click();
        spot.classList.add('chip-just-dropped');
        setTimeout(() => spot.classList.remove('chip-just-dropped'), 280);
      }
    } else {
      const rack = overRack(drag.cfg, x, y);
      if (rack) {
        const spot = drag.source.closest(drag.cfg.spots);
        if (spot) {
          spot.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true }));
          spot.classList.add('chip-just-dropped');
          setTimeout(() => spot.classList.remove('chip-just-dropped'), 280);
        }
      }
    }
  }

  function onUp(e) {
    if (!drag) return;
    const wasStarted = drag.started;
    if (wasStarted) {
      e.preventDefault();
      finishHandle(e.clientX, e.clientY);
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 80);
      const g = drag.ghost;
      if (g) {
        g.classList.add('chip-drop-snap');
        setTimeout(() => { try { g.remove(); } catch (err) {} }, 150);
      }
    }
    cleanup();
  }

  function onCancel() { cleanup(); }

  function cleanup() {
    if (drag) {
      try { drag.source.classList.remove('chip-dragging'); } catch (e) {}
      if (drag.ghost && !drag.ghost.classList.contains('chip-drop-snap')) drag.ghost.remove();
    }
    drag = null;
    document.body.classList.remove('chip-is-dragging');
    clearHighlights();
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
  }

  function wire(cfg) {
    const sec = document.querySelector(cfg.section);
    if (!sec) return;
    sec.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      const chip = e.target.closest(cfg.chips);
      if (chip && chip.closest(cfg.section)) {
        startDrag(e, chip, cfg, 'add');
        return;
      }
      if (!cfg.badges) return;
      const badge = e.target.closest(cfg.badges);
      if (badge && badge.closest(cfg.section)) {
        e.stopPropagation();
        startDrag(e, badge, cfg, 'remove');
      }
    });
    sec.addEventListener('dragstart', (e) => {
      if (e.target.closest && e.target.closest(cfg.chips + ',' + (cfg.badges || '.never'))) e.preventDefault();
    });
    sec.addEventListener('click', (e) => {
      if (suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
      const badge = e.target.closest && e.target.closest('.bacc-spot-badge,.rou-badge,.tcp-spot em,.bcb-spot-bet,.bcb-bar-bet,[data-hop-badge]');
      if (badge) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }

  function init() {
    if (!window.PointerEvent) return;
    GAMES.forEach(wire);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
