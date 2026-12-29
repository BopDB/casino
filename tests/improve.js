'use strict';
/* ============================================================
   CountLab self-improvement loop
   Runs the full E2E suite, turns failures into a structured fix
   brief, optionally invokes a fixer command, and re-runs until
   green or no progress. Works standalone with zero dependencies.

   Usage:
     node tests/improve.js
     node tests/improve.js --iterations=5 --suite=logic
     node tests/improve.js --fix-cmd="opencode run --agent build"
     set COUNTALAB_FIX_CMD=your-agent-command && node tests/improve.js
   ============================================================ */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const args = process.argv.slice(2);
const flag = n => args.includes(n);
const opt = (n, d) => { const a = args.find(x => x.startsWith(n + '=')); return a ? a.split('=').slice(1).join('=') : d; };
const iterations = Math.max(1, parseInt(opt('--iterations', '3'), 10) || 3);
const suite = opt('--suite', '');
const fixCmd = opt('--fix-cmd', process.env.COUNTALAB_FIX_CMD || '');
const updateBaseline = flag('--update-baseline');
const quiet = flag('--quiet');
const ROOT = path.resolve(__dirname, '..');
const ART = path.join(__dirname, 'artifacts');
const LATEST_JSON = path.join(ART, 'latest-report.json');
const LATEST_MD = path.join(ART, 'latest-report.md');
const HISTORY = path.join(ART, 'improve-history.json');
const FIX_PROMPT = path.join(ART, 'latest-fix-prompt.md');
fs.mkdirSync(ART, { recursive: true });

function loadHistory() { try { return JSON.parse(fs.readFileSync(HISTORY, 'utf8')); } catch (e) { return []; } }
function saveHistory(h) { fs.writeFileSync(HISTORY, JSON.stringify(h, null, 2)); }

function classifier(result) {
  const text = (result.error && result.error.message || '') + ' ' + result.name;
  const rules = [
    [/Train dropdown|arrow|menu left|menu top/i, ['js/scenes.js', 'css/rebuilt.css'], 'Train menu anchoring / CSS variables'],
    [/overflow/i, ['css/rebuilt.css'], 'Horizontal overflow / responsive rules'],
    [/overlap/i, ['css/rebuilt.css'], 'Element collision / geometry'],
    [/viewport|bounds|clipped|fits|sized/i, ['css/rebuilt.css'], 'Viewport fitting / stage height'],
    [/console errors|exceptions/i, ['js/scenes.js', 'js/app.js'], 'Runtime error'],
    [/baseline|drift|blank|contrast|color variety|brightness/i, ['js/scenes.js', 'css/rebuilt.css'], 'Visual regression / rendering'],
    [/async|timeout|wait/i, ['js/app.js', 'js/table.js'], 'Timing / state transition'],
    [/vault|bank|round|hand|card|slot|roll|spin|bet/i, ['js/table.js', 'js/baccarat.js', 'js/bubblecraps.js', 'js/roulette.js', 'js/videopoker.js', 'js/threecard.js', 'js/slots.js'], 'Game logic / settlement']
  ];
  for (const [re, files, area] of rules) if (re.test(text)) return { area, files };
  return { area: 'General UI/logic', files: ['index.html', 'css/rebuilt.css', 'js/scenes.js'] };
}

function buildFixPrompt(report, iteration, prevSignature) {
  const failures = report.results.filter(r => !r.ok);
  const lines = [
    '# CountLab E2E — Fix Brief (iteration ' + iteration + ')',
    '',
    `Runner: \`${report.passed}/${report.total} passed\`, ${report.failed} failed.`,
    `Artifacts: \`tests/artifacts/latest/\` (report.md, report.json, current screenshots).`,
    '',
    '## Failing tests',
    ''
  ];
  failures.forEach((f, i) => {
    const c = classifier(f);
    lines.push(`### ${i + 1}. [${f.suite}] ${f.name}`);
    lines.push('- **Error:** `' + (f.error && f.error.message || '').replace(/`/g, "'") + '`');
    lines.push('- **Area:** ' + c.area + ' — likely files: ' + c.files.map(x => '`' + x + '`').join(', '));
    if (f.error && f.error.stack) lines.push('- **Stack:** `' + f.error.stack.split('\n').slice(0, 3).join(' | ').replace(/`/g, "'") + '`');
    lines.push('');
  });
  lines.push('## Rules for the fixer',
    '- Fix the root cause in site code, not the test, unless the test itself is demonstrably wrong (then explain why and update the assertion).',
    '- Do NOT lower visual quality or delete features to make tests pass.',
    '- Do NOT update screenshots/baseline unless the visual change is intentional (use `--update-baseline` deliberately).',
    '- After fixing, run `node tests/run.js' + (suite ? ' --suite=' + suite : '') + '` (or `node tests/improve.js --iterations=1`) and confirm 0 failures.',
    '- Keep `js/scenes.js`, `css/rebuilt.css`, game logic and accessibility intact.', '');
  if (prevSignature) lines.push('Previous failure signature (no progress check): `' + prevSignature + '`', '');
  return { text: lines.join('\n'), failures, signature: failures.map(f => f.suite + '::' + f.name + '::' + (f.error && f.error.message)).join('||') };
}

function runSuite(extra = []) {
  const a = [path.join(__dirname, 'run.js')];
  if (suite) a.push('--suite=' + suite);
  if (updateBaseline) a.push('--update-baseline');
  if (quiet) a.push('--quiet');
  a.push(...extra);
  const r = spawnSync(process.execPath, a, { cwd: ROOT, stdio: 'inherit', timeout: 30 * 60 * 1000 });
  return r.status == null ? 1 : r.status;
}

function runFixer(promptPath, iteration, report) {
  if (!fixCmd) return false;
  console.log(`\n🤖 Invoking fixer command (iteration ${iteration}): ${fixCmd}`);
  const cmd = fixCmd + ' "' + promptPath.replace(/"/g, '\\"') + '"';
  const r = spawnSync(cmd, { cwd: ROOT, shell: true, stdio: 'inherit', env: { ...process.env, COUNTALAB_REPORT: LATEST_JSON, COUNTALAB_ITERATION: String(iteration), COUNTALAB_FIX_PROMPT: promptPath }, timeout: 20 * 60 * 1000 });
  if (r.status !== 0) console.log('Fixer exited with status', r.status);
  return r.status === 0;
}

function main() {
  const history = loadHistory();
  let signature = '';
  for (let iter = 1; iter <= iterations; iter++) {
    console.log(`\n════════ Self-improvement loop ${iter}/${iterations} ════════`);
    const code = runSuite();
    let report = null;
    try { report = JSON.parse(fs.readFileSync(LATEST_JSON, 'utf8')); } catch (e) {}
    if (code === 0 && report && report.failed === 0) {
      console.log(`\n✅ All ${report.total} checks passed on iteration ${iter}.`);
      history.push({ at: new Date().toISOString(), iteration: iter, passed: report.passed, failed: 0, total: report.total, status: 'green', durationMs: report.durationMs });
      saveHistory(history);
      console.log('History saved:', path.relative(ROOT, HISTORY));
      process.exit(0);
    }
    if (!report) {
      console.error('\n❌ Test runner did not produce a report. Check console output above.');
      process.exit(2);
    }
    const brief = buildFixPrompt(report, iter, signature);
    fs.writeFileSync(FIX_PROMPT, brief.text);
    console.log(`\n❌ ${report.failed}/${report.total} failed. Fix brief: ${path.relative(ROOT, FIX_PROMPT)}`);
    const targets = [...new Set(brief.failures.flatMap(f => classifier(f).files))];
    console.log('Likely files: ' + targets.join(', '));
    history.push({ at: new Date().toISOString(), iteration: iter, passed: report.passed, failed: report.failed, total: report.total, status: 'failed', signatureHash: Buffer.from(brief.signature).toString('base64').slice(0, 24), targets, fixCmd: !!fixCmd, durationMs: report.durationMs });
    saveHistory(history);
    if (fixCmd) {
      runFixer(FIX_PROMPT, iter, report);
      if (iter < iterations) console.log('Fixer finished — re-running suite…');
      continue;
    }
    if (iter === 1) {
      console.log('\nNo --fix-cmd configured. The fix brief is ready for an agent/human:');
      console.log('  - Open: ' + path.relative(ROOT, FIX_PROMPT));
      console.log('  - Or run: node tests/improve.js --fix-cmd="<your-agent-command>" --iterations=3');
      console.log('  - Or hand the brief to OpenCode / your coding agent, apply fixes, then re-run this command.');
      process.exit(1);
    }
    if (brief.signature === signature) {
      console.log('\n⚠️  No progress since previous iteration (same failures) — stopping loop to avoid spinning.');
      process.exit(1);
    }
    signature = brief.signature;
  }
  console.error('\n❌ Loop exhausted iterations without reaching green. See ' + path.relative(ROOT, FIX_PROMPT));
  process.exit(1);
}
main();
