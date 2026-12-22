'use strict';
/* Shared casino-room table scene decor.
   Clones the Blackjack room backdrop + dealer, and reuses the Blackjack seat-figure
   generator so Baccarat, Roulette, 3-Card Poker and Craps share one visual style. */
(function () {
  function addScene(container, opts) {
    if (!container || container.dataset.sceneReady === '1') return;
    const o = opts || {};
    container.dataset.sceneReady = '1';
    container.classList.add('casino-room-scene', 'theme-' + (o.theme || 'generic'));

    const roomSrc = document.querySelector('#tableFelt .room-art');
    if (roomSrc) {
      const room = document.createElement('div');
      room.className = 'scene-room';
      room.setAttribute('aria-hidden', 'true');
      const svg = roomSrc.cloneNode(true);
      svg.removeAttribute('style');
      room.appendChild(svg);
      container.insertBefore(room, container.firstChild);
    }

    const dealerSrc = document.querySelector('#dealerZone .dealer-svg');
    if (dealerSrc && o.dealer !== false) {
      const dealer = document.createElement('div');
      dealer.className = 'scene-dealer';
      dealer.setAttribute('aria-hidden', 'true');
      dealer.appendChild(dealerSrc.cloneNode(true));
      container.appendChild(dealer);
    }

    const seats = document.createElement('div');
    seats.className = 'scene-seats';
    seats.setAttribute('aria-hidden', 'true');
    const figures = o.figures || [0, 1, 2, 3];
    if (typeof seatFigureSVG === 'function') {
      figures.forEach((variant, i) => {
        const fig = document.createElement('div');
        fig.className = 'scene-fig fig-' + (i + 1) + (i % 2 === 1 ? ' flip' : '');
        fig.innerHTML = seatFigureSVG(variant);
        seats.appendChild(fig);
      });
    }
    container.appendChild(seats);
  }

  function init() {
    addScene(document.getElementById('baccMachine'), { theme: 'baccarat', figures: [1, 3, 0, 2] });
    addScene(document.querySelector('#tab-roulette .rou-machine'), { theme: 'roulette', figures: [0, 1, 3, 2] });
    addScene(document.querySelector('#tab-threecard .tcp-machine'), { theme: 'threecard', figures: [1, 0, 2, 3] });
    addScene(document.getElementById('bcMachine'), { theme: 'craps', figures: [0, 1, 3, 2] });
    addScene(document.getElementById('slotMachine'), { theme: 'slots', dealer: false, figures: [0, 1] });
    addScene(document.querySelector('#tab-videopoker .vp-machine'), { theme: 'videopoker', dealer: false, figures: [1, 0] });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
