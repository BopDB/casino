'use strict';
const fs = require('fs');
const path = require('path');
const { createEnv, sleep } = require('./lib/harness');

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, def) => { const a = args.find(x => x.startsWith(name + '=')); return a ? a.split('=').slice(1).join('=') : def; };
const updateBaseline = flag('--update-baseline') || process.env.UPDATE_BASELINE === '1';
const only = opt('--suite', '');
const quiet = flag('--quiet');

const suites = { logic: require('./suites/logic'), ux: require('./suites/ux'), visual: require('./suites/visual') };

(async () => {
  const started = Date.now();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const artifactsDir = path.join(__dirname, 'artifacts');
  const runDir = path.join(artifactsDir, stamp);
  fs.mkdirSync(runDir, { recursive: true });
  const results = [];
  const ctx = await createEnv();
  ctx.artifactsDir = runDir;
  ctx.sleep = sleep;
  ctx.log = (...a) => { if (!quiet) console.log('   ', ...a); };
  const t = (suite) => async (name, fn) => {
    const ts = Date.now();
    try {
      await Promise.race([
        fn(ctx),
        new Promise((_, rej) => setTimeout(() => rej(new Error('test timeout (45s)')), 45000))
      ]);
      results.push({ suite, name, ok: true, ms: Date.now() - ts });
      if (!quiet) console.log(`  ✓ ${name} (${Date.now() - ts}ms)`);
    } catch (e) {
      const err = { message: e && e.message ? e.message : String(e), stack: e && e.stack ? String(e.stack).split('\n').slice(0, 5).join('\n') : '' };
      results.push({ suite, name, ok: false, ms: Date.now() - ts, error: err });
      if (!quiet) console.log(`  ✗ ${name} (${Date.now() - ts}ms)\n      ${err.message}`);
      try { ctx.page.clearEvents && ctx.page.clearEvents(); } catch (e2) {}
    }
  };

  try {
    for (const key of ['logic', 'ux', 'visual']) {
      if (only && only !== key) continue;
      console.log(`\n▸ ${key.toUpperCase()} suite`);
      await suites[key](ctx, t(key), { updateBaseline, baselineDir: path.join(__dirname, 'baseline') });
    }
  } catch (e) {
    results.push({ suite: 'runner', name: 'runner crashed', ok: false, ms: 0, error: { message: String(e && e.stack || e), stack: '' } });
    console.error('Runner error:', e);
  }
  await ctx.close();

  const passed = results.filter(r => r.ok).length;
  const failed = results.length - passed;
  const report = { startedAt: new Date(started).toISOString(), durationMs: Date.now() - started, passed, failed, total: results.length, updateBaseline, results };
  fs.writeFileSync(path.join(runDir, 'report.json'), JSON.stringify(report, null, 2));
  fs.copyFileSync(path.join(runDir, 'report.json'), path.join(artifactsDir, 'latest-report.json'));

  const md = [
    '# CountLab E2E Report', '',
    `- When: ${report.startedAt} (${(report.durationMs / 1000).toFixed(1)}s)`,
    `- Result: **${passed}/${results.length} passed**, ${failed} failed`,
    `- Artifacts: \`${path.relative(process.cwd(), runDir)}\``, '',
    '| Suite | Status | Test | Detail |', '|---|---|---|---|',
    ...results.map(r => `| ${r.suite} | ${r.ok ? 'PASS' : 'FAIL'} | ${r.name.replace(/\|/g, '/')} | ${r.ok ? (r.ms + 'ms') : (r.error.message || '').replace(/\|/g, '/').replace(/\n/g, ' ')} |`), ''
  ].join('\n');
  fs.writeFileSync(path.join(runDir, 'report.md'), md);
  fs.writeFileSync(path.join(artifactsDir, 'latest-report.md'), md);

  console.log(`\n${passed}/${results.length} passed, ${failed} failed in ${(report.durationMs / 1000).toFixed(1)}s — ${path.relative(process.cwd(), runDir)}`);
  process.exit(failed ? 1 : 0);
})();
