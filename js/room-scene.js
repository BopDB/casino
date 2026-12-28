'use strict';
/* Shared casino-room table scene decor.
   Clones the Blackjack room backdrop + dealer, and reuses the Blackjack seat-figure
   generator so Baccarat, Roulette and 3-Card Poker share one visual style. */
(function () {
  let sceneSeq = 0;

  /* SVG paints are referenced by id (url(#rmWall), url(#dlSkin)).
     Duplicate ids across cloned scenes make Chrome resolve fills against the
     hidden Blackjack scene and paint black. Rename every id + reference per scene. */
  function scopeSvgIds(svg, prefix) {
    const map = new Map();
    svg.querySelectorAll('[id]').forEach((el) => {
      const old = el.id;
      if (!old) return;
      const neu = prefix + '-' + old;
      map.set(old, neu);
      el.id = neu;
    });
    if (!map.size) return svg;
    svg.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        if (attr.name === 'id') return;
        const v = attr.value;
        let nv = v.replace(/url\(\s*#([^)\s]+)\s*\)/g, (m, id) => (map.has(id) ? 'url(#' + map.get(id) + ')' : m));
        if ((attr.name === 'href' || attr.name === 'xlink:href') && nv.startsWith('#') && map.has(nv.slice(1))) {
          nv = '#' + map.get(nv.slice(1));
        }
        if (nv !== v) el.setAttribute(attr.name, nv);
      });
    });
    return svg;
  }

  const THEME_SIGNS = {
    baccarat: 'BACCARAT · PUNTO BANCO',
    roulette: 'ROULETTE · 0 / 00',
    threecard: 'THREE CARD POKER',
    slots: 'SLOTS · LUCKY REELS',
    videopoker: 'VIDEO POKER · 9/6'
  };

  /* The shared room art started as the blackjack pit. Strip its game-specific
     props for other games so Roulette never sits under a framed "21" or a
     CASHIER sign, then let CSS add each room's own light and vignette. */
  function prepareRoom(svg, theme) {
    if (!theme || theme === 'blackjack') return svg;
    svg.querySelectorAll('text').forEach((t) => {
      const txt = String(t.textContent || '').trim();
      if (txt === 'CASHIER' || txt === '21' || txt === '♠ ♣') {
        const g = t.closest('g') || t;
        g.style.display = 'none';
      }
    });
    return svg;
  }

  function addScene(container, opts) {
    if (!container || container.dataset.sceneReady === '1') return;
    const o = opts || {};
    const theme = o.theme || 'generic';
    const seq = ++sceneSeq;
    container.dataset.sceneReady = '1';
    container.classList.add('casino-room-scene', 'theme-' + theme);

    const roomSrc = document.querySelector('#tableFelt .room-art');
    if (roomSrc) {
      const room = document.createElement('div');
      room.className = 'scene-room';
      room.setAttribute('aria-hidden', 'true');
      const svg = scopeSvgIds(roomSrc.cloneNode(true), 'sc' + seq + 'room');
      svg.removeAttribute('style');
      prepareRoom(svg, theme);
      room.appendChild(svg);
      if (THEME_SIGNS[theme]) {
        const sign = document.createElement('div');
        sign.className = 'scene-sign';
        sign.textContent = THEME_SIGNS[theme];
        room.appendChild(sign);
      }
      container.insertBefore(room, container.firstChild);
    }

    const dealerSrc = document.querySelector('#dealerZone .dealer-svg');
    if (dealerSrc && o.dealer !== false) {
      const dealer = document.createElement('div');
      dealer.className = 'scene-dealer';
      dealer.setAttribute('aria-hidden', 'true');
      dealer.appendChild(scopeSvgIds(dealerSrc.cloneNode(true), 'sc' + seq + 'dealer'));
      container.appendChild(dealer);
    }

    const figures = o.figures || [0, 1, 2, 3];
    if (figures.length && typeof seatFigureSVG === 'function') {
      const seats = document.createElement('div');
      seats.className = 'scene-seats';
      seats.setAttribute('aria-hidden', 'true');
      figures.forEach((variant, i) => {
        const fig = document.createElement('div');
        fig.className = 'scene-fig fig-' + (i + 1) + (i % 2 === 1 ? ' flip' : '');
        fig.innerHTML = seatFigureSVG(variant);
        seats.appendChild(fig);
      });
      container.appendChild(seats);
    }
  }

  function init() {
    addScene(document.getElementById('baccMachine'), { theme: 'baccarat', figures: [1, 3, 0, 2] });
    addScene(document.querySelector('#tab-roulette .rou-machine'), { theme: 'roulette', figures: [0, 1, 3, 2] });
    addScene(document.querySelector('#tab-threecard .tcp-machine'), { theme: 'threecard', figures: [1, 0, 2, 3] });
    addScene(document.getElementById('slotMachine'), { theme: 'slots', dealer: false, figures: [] });
    addScene(document.querySelector('#tab-videopoker .vp-machine'), { theme: 'videopoker', dealer: false, figures: [] });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
