'use strict';
/* CountLab UI Dev menu — test friends, state tools, live board sync, quick navigation */
(function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function money(n) {
    const v = +n || 0;
    return '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function init() {
    const drawer = document.getElementById('devDrawer');
    const openBtn = document.getElementById('openDevMenu');
    if (!drawer || !openBtn) return;
    const devAllowed = /(?:\?|&)dev=1(?:&|$)/.test(location.search) || location.hash === '#dev';
    if (!devAllowed) openBtn.hidden = true;
    let lastFocus = null;

    function updateStatus() {
      const st = document.getElementById('devStatus');
      if (st && window.Casino) {
        const edge = Casino.edgePct();
        st.textContent = 'Vault ' + money(Casino.bank()) + ' · Wagered ' + money(Casino.state.handle) + ' · Edge ' + (edge == null ? '—' : edge.toFixed(2) + '%') + ' · Rounds ' + Casino.state.rounds;
      }
      const bs = document.getElementById('devBoardStatus');
      if (bs && window.Casino && typeof Casino.liveStatus === 'function') {
        const s = Casino.liveStatus();
        if (s.loading) bs.textContent = 'Live board: syncing…';
        else if (s.error) bs.textContent = 'Live board offline (' + s.error + ') · showing cached/local players';
        else if (s.loaded) bs.textContent = 'Live board: ' + s.players + ' player' + (s.players === 1 ? '' : 's') + ' · ' + s.testFriends + ' test friend' + (s.testFriends === 1 ? '' : 's');
        else bs.textContent = 'Live board: connecting…';
      }
    }
    function renderFriends() {
      const list = document.getElementById('devFriendList');
      if (!list || !window.Casino) return;
      const arr = Casino.getTestFriends();
      if (!arr.length) { list.innerHTML = '<p class="dev-empty">No test friends yet.</p>'; return; }
      list.innerHTML = arr.map((f) => {
        const edge = f.snap.handle > 0 ? (f.snap.ev / f.snap.handle) * 100 : 0;
        return '<div class="dev-friend"><span><b>' + esc(f.name) + '</b><small>' +
          (edge >= 0 ? '+' : '') + edge.toFixed(2) + '% edge · ' + money(f.snap.handle) + ' wagered · net ' +
          (f.snap.net >= 0 ? '+' : '-') + money(f.snap.net) + '</small></span>' +
          '<button type="button" class="btn small ghost" data-remove-friend="' + esc(f.id) + '">Remove</button></div>';
      }).join('');
    }
    function refreshAll() { renderFriends(); updateStatus(); }
    function open() {
      lastFocus = document.activeElement;
      drawer.hidden = false;
      refreshAll();
      const n = document.getElementById('devFriendName');
      if (n) { try { n.focus(); } catch (e) {} }
    }
    function close() {
      drawer.hidden = true;
      if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    }
    openBtn.addEventListener('click', open);
    drawer.addEventListener('click', (e) => { if (e.target.closest('[data-dev-close]')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !drawer.hidden) close(); });

    const form = document.getElementById('devFriendForm');
    if (form) form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = (document.getElementById('devFriendName').value || '').trim() || 'Test Friend';
      const edge = parseFloat(document.getElementById('devFriendEdge').value);
      const handle = parseFloat(document.getElementById('devFriendHandle').value);
      const net = parseFloat(document.getElementById('devFriendNet').value);
      Casino.addTestFriend({ name, edge: isFinite(edge) ? edge : -1.5, handle: isFinite(handle) ? handle : 150, net: isFinite(net) ? net : -12 });
      form.reset();
      refreshAll();
    });
    const samples = document.getElementById('devAddSamples');
    if (samples) samples.addEventListener('click', () => {
      [
        ['AceHigh', 2.10, 420, 35],
        ['LuckyLou', -0.85, 280, -9],
        ['CardShark', -2.40, 190, -14],
        ['Test Whale', 0.75, 900, 48]
      ].forEach((s) => Casino.addTestFriend({ name: s[0], edge: s[1], handle: s[2], net: s[3] }));
      refreshAll();
    });
    const clearFriends = document.getElementById('devClearFriends');
    if (clearFriends) clearFriends.addEventListener('click', () => { Casino.clearTestFriends(); refreshAll(); });
    const friendList = document.getElementById('devFriendList');
    if (friendList) friendList.addEventListener('click', (e) => {
      const b = e.target.closest('[data-remove-friend]');
      if (!b) return;
      Casino.removeTestFriend(b.dataset.removeFriend);
      refreshAll();
    });

    const resetAll = document.getElementById('devResetAll');
    if (resetAll) resetAll.addEventListener('click', () => {
      if (!window.confirm('Reset all training stats and your Casino Floor career?')) return;
      if (typeof window.CountLabResetAll === 'function') window.CountLabResetAll();
      refreshAll();
    });
    const resetCareer = document.getElementById('devResetCareer');
    if (resetCareer) resetCareer.addEventListener('click', () => {
      if (!window.confirm('Reset your Casino Floor career (vault back to $1,000, stats cleared)?')) return;
      Casino.resetCareer();
      refreshAll();
    });
    const addVault = document.getElementById('devAddVault');
    if (addVault) addVault.addEventListener('click', () => { Casino.addBank(500); refreshAll(); });
    const setVault = document.getElementById('devSetVault');
    if (setVault) setVault.addEventListener('click', () => {
      const raw = window.prompt('Set vault amount ($)', String(Math.round(Casino.bank())));
      if (raw == null) return;
      const n = parseFloat(raw);
      if (!isFinite(n) || n < 0) return;
      Casino.setBank(n);
      refreshAll();
    });
    const refreshBoard = document.getElementById('devRefreshBoard');
    if (refreshBoard) refreshBoard.addEventListener('click', () => {
      if (typeof Casino.refreshLiveBoard === 'function') Casino.refreshLiveBoard().then(refreshAll, refreshAll);
    });
    const pushBoard = document.getElementById('devPushBoard');
    if (pushBoard) pushBoard.addEventListener('click', () => {
      if (typeof Casino.pushLiveBoard === 'function') Casino.pushLiveBoard().then(refreshAll, refreshAll);
    });

    const tabs = document.getElementById('devJumpTabs');
    if (tabs) {
      tabs.innerHTML = Array.from(document.querySelectorAll('#tabs > button[data-tab]')).map((b) =>
        '<button type="button" class="btn small ghost" data-dev-tab="' + esc(b.dataset.tab) + '">' + esc(b.textContent.trim()) + '</button>'
      ).join('');
      tabs.addEventListener('click', (e) => {
        const b = e.target.closest('[data-dev-tab]');
        if (!b) return;
        if (typeof showTab === 'function') showTab(b.dataset.devTab);
        window.scrollTo({ top: 0, behavior: 'auto' });
        close();
      });
    }
    setInterval(() => { if (!drawer.hidden) updateStatus(); }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
