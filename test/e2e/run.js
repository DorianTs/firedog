#!/usr/bin/env node
'use strict';
/*
 * End-to-end runner: launches the real Firedog app once per suite in test/e2e/suites/*.test.js,
 * against the fake kubectl / claude in test/fixtures/bin (no cluster needed).
 *
 *   npm test                 run everything
 *   npm test -- layout       only suites whose file name contains "layout"
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const electron = require('electron'); // path to the electron binary
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const suitesDir = path.join(__dirname, 'suites');
const files = fs.readdirSync(suitesDir).filter((f) => f.endsWith('.test.js')).sort().filter((f) => !only.length || only.some((o) => f.includes(o)));
const results = path.join(ROOT, 'test-results');
fs.rmSync(results, { recursive: true, force: true }); fs.mkdirSync(results, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'firedog-e2e-'));
const fakeBin = path.join(ROOT, 'test/fixtures/bin');
for (const f of fs.readdirSync(fakeBin)) fs.chmodSync(path.join(fakeBin, f), 0o755);
for (const helper of ['node-pty/prebuilds/darwin-arm64/spawn-helper', 'node-pty/prebuilds/darwin-x64/spawn-helper']) { try { fs.chmodSync(path.join(ROOT, 'node_modules', helper), 0o755); } catch { /* not installed for this arch */ } }

let failedSuites = 0; const seenKeys = new Set(); const t0 = Date.now();
for (const f of files) {
  const file = path.join(suitesDir, f);
  const key = require(file).workKey || f; // suites sharing a workKey share settings (used to test restart persistence)
  const work = path.join(tmp, key.replace(/\W+/g, '_'));
  if (!seenKeys.has(key)) { fs.rmSync(work, { recursive: true, force: true }); seenKeys.add(key); }
  fs.mkdirSync(work, { recursive: true });
  console.log(`\n# ── ${f}`);
  const r = spawnSync(electron, [path.join(__dirname, 'launch.js')], {
    stdio: 'inherit', cwd: ROOT, timeout: 240000,
    env: { ...process.env, FIREDOG_SUITE: file, FIREDOG_WORKDIR: work, FIREDOG_RESULTS: results, FIREDOG_PATH_PREPEND: fakeBin, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' },
  });
  if (r.status !== 0) { failedSuites++; console.log(`# ✗ ${f} failed (exit ${r.status}${r.signal ? ', ' + r.signal : ''})`); }
}
console.log(`\n# ${files.length - failedSuites}/${files.length} suites passed in ${Math.round((Date.now() - t0) / 1000)}s`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failedSuites ? 1 : 0);
