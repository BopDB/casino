'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'application/javascript', '.mjs':'application/javascript', '.json':'application/json', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.woff':'font/woff', '.ico':'image/x-icon' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function startServer(root = ROOT) {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent((req.url || '/').split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.join(root, p);
      if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('No Chrome/Chromium found. Set CHROME_PATH.');
}

function httpJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, res => { let d = ''; res.on('data', c => d += c); res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } }); }).on('error', reject);
  });
}

class Page {
  constructor(cdp, info) {
    this.cdp = cdp; this.id = info.id; this.sessionId = info.sessionId;
    this.consoleErrors = []; this.exceptions = []; this.failedRequests = [];
    this._onMessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.id && cdp._pending.has(m.id)) { cdp._pending.get(m.id)(m); cdp._pending.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        this.exceptions.push((d.exception && (d.exception.description || d.exception.value)) || d.text || 'exception');
      }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.consoleErrors.push(m.params.args.map(a => a.value != null ? String(a.value) : (a.description || '')).join(' '));
      }
      if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
        this.failedRequests.push({ url: m.params.response.url, status: m.params.response.status });
      }
      if (m.method === 'Network.loadingFailed' && !m.params.canceled) {
        this.failedRequests.push({ url: m.params.requestId, error: m.params.errorText });
      }
      if (m.method === 'Page.javascriptDialogOpening') {
        this.lastDialog = { type: m.params.type, message: m.params.message };
        this.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
      }
    };
  }
  async init() {
    await this.send('Page.enable'); await this.send('Runtime.enable'); await this.send('Network.enable');
    // Never read or write the public live leaderboard during tests (keeps test data out of production).
    try { await this.send('Network.setBlockedURLs', { urls: ['*jsonstorage.com*'] }); } catch (e) {}
    try { await this.send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
  }
  send(method, params = {}) { return this.cdp._send(method, params, this.sessionId); }
  clearEvents() { this.consoleErrors = []; this.exceptions = []; this.failedRequests = []; this.lastDialog = null; }
  async setViewport(width, height, mobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  }
  async goto(url, waitMs = 1600) {
    this.clearEvents();
    await this.send('Page.navigate', { url });
    await this.waitFor('document.readyState === "complete" && !!window.showTab && !!document.querySelector("main > section.tab.active")', 8000);
    await sleep(waitMs);
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.result && r.result.exceptionDetails) {
      const d = r.result.exceptionDetails;
      throw new Error((d.exception && (d.exception.description || d.exception.value)) || d.text || 'evaluate failed');
    }
    return r.result ? r.result.result.value : undefined;
  }
  async waitFor(expression, timeout = 6000, interval = 80) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try { const v = await this.eval(`Boolean(${expression})`); if (v) return true; } catch (e) {}
      await sleep(interval);
    }
    return false;
  }
  async screenshot(format = 'jpeg', quality = 82) {
    const params = { format };
    if (format === 'jpeg') params.quality = quality;
    const r = await this.send('Page.captureScreenshot', params);
    return Buffer.from(r.result.data, 'base64');
  }
  async imageStats(buffer, mime = 'image/jpeg') {
    const dataUrl = `data:${mime};base64,${buffer.toString('base64')}`;
    return this.eval(`(async () => {
      const img = new Image(); img.src = ${JSON.stringify(dataUrl)};
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
      const c = document.createElement('canvas'); c.width = 160; c.height = 90;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 160, 90);
      const d = g.getImageData(0, 0, 160, 90).data;
      let sum = 0, min = 255, max = 0; const colors = new Set();
      for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i+1] + d[i+2]) / 3; sum += l; if (l < min) min = l; if (l > max) max = l; colors.add((d[i] >> 4) + ',' + (d[i+1] >> 4) + ',' + (d[i+2] >> 4)); }
      const avg = sum / (d.length / 4);
      let variance = 0;
      for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i+1] + d[i+2]) / 3; variance += (l - avg) ** 2; }
      return { w: img.naturalWidth, h: img.naturalHeight, avg, min, max, variance: variance / (d.length / 4), colors: colors.size };
    })()`);
  }
  async imageDiff(bufA, bufB, mime = 'image/jpeg') {
    const a = `data:${mime};base64,${bufA.toString('base64')}`;
    const b = `data:${mime};base64,${bufB.toString('base64')}`;
    return this.eval(`(async () => {
      const load = async (src) => { const img = new Image(); img.src = src; await new Promise((res, rej) => { img.onload = res; img.onerror = rej; }); const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 320, 200); return g.getImageData(0, 0, 320, 200).data; };
      const da = await load(${JSON.stringify(a)}); const db = await load(${JSON.stringify(b)});
      let changed = 0, total = da.length / 4, sum = 0;
      for (let i = 0; i < da.length; i += 4) { const df = Math.abs(da[i]-db[i]) + Math.abs(da[i+1]-db[i+1]) + Math.abs(da[i+2]-db[i+2]); sum += df; if (df > 45) changed++; }
      return { changedPct: changed / total * 100, meanDelta: sum / total / 3 };
    })()`);
  }
}

class Cdp {
  constructor() { this._id = 0; this._pending = new Map(); this.ws = null; this.page = null; this.proc = null; this.port = 0; this.profileDir = null; this.extraPages = []; }
  async launch() {
    const port = 9400 + Math.floor(Math.random() * 400);
    this.port = port;
    this.profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'countlab-e2e-'));
    const chrome = findChrome();
    this.proc = spawn(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--disable-extensions', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + port, '--user-data-dir=' + this.profileDir, 'about:blank'], { stdio: 'ignore' });
    let tabs = null;
    for (let i = 0; i < 60; i++) { try { tabs = await httpJson(`http://127.0.0.1:${port}/json`); if (tabs && tabs.some(t => t.type === 'page')) break; } catch (e) {} await sleep(250); }
    if (!tabs) throw new Error('Chrome did not expose remote debugging');
    const info = tabs.find(t => t.type === 'page');
    await this.connect();
    const s = await this._send('Target.attachToTarget', { targetId: info.id, flatten: true });
    this.page = new Page(this, { id: info.id, sessionId: s.result.sessionId });
    this.ws.addEventListener('message', this.page._onMessage);
    await this.page.init();
    return this.page;
  }
  async connect() {
    const ver = await httpJson(`http://127.0.0.1:${this.port}/json/version`);
    this.ws = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.addEventListener('message', ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.id && this._pending.has(m.id)) { this._pending.get(m.id)(m); this._pending.delete(m.id); }
    });
  }
  _send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++this._id;
      const msg = { id, method, params };
      if (sessionId) msg.sessionId = sessionId;
      const timer = setTimeout(() => { if (this._pending.has(id)) { this._pending.delete(id); reject(new Error('CDP timeout: ' + method)); } }, 30000);
      this._pending.set(id, (m) => { clearTimeout(timer); resolve(m); });
      this.ws.send(JSON.stringify(msg));
    });
  }
  async close() {
    try { if (this.ws) this.ws.close(); } catch (e) {}
    try { if (this.proc) this.proc.kill(); } catch (e) {}
    await sleep(250);
    try { if (this.profileDir) fs.rmSync(this.profileDir, { recursive: true, force: true }); } catch (e) {}
  }
}

async function createEnv() {
  const srv = await startServer();
  const cdp = new Cdp();
  const page = await cdp.launch();
  return {
    url: srv.url, page, cdp, sleep,
    async close() { await cdp.close(); await new Promise(r => srv.server.close(r)); }
  };
}

function expect(cond, msg) { if (!cond) throw new Error(msg || 'expectation failed'); }
function eq(actual, expected, msg) { if (actual !== expected) throw new Error((msg || 'not equal') + ` (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`); }
function includes(hay, needle, msg) { if (!String(hay || '').includes(needle)) throw new Error((msg || 'missing text') + ` (wanted "${needle}" in "${String(hay || '').slice(0, 200)}")`); }
function near(actual, expected, tol, msg) { if (Math.abs(actual - expected) > tol) throw new Error((msg || 'not near') + ` (expected ${expected} ±${tol}, got ${actual})`); }
function truthy(v, msg) { if (!v) throw new Error(msg || 'expected truthy'); }

module.exports = { ROOT, sleep, startServer, createEnv, expect, eq, includes, near, truthy };
