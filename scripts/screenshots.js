#!/usr/bin/env node
'use strict';
// Regenerates docs/screenshots/*.png from the fake cluster data (no real cluster, nothing visible on screen).
const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const ROOT = path.resolve(__dirname, '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'firedog-shots-'));
const r = spawnSync(require('electron'), [path.join(ROOT, 'test/e2e/launch.js')], {
  stdio: 'inherit', cwd: ROOT,
  env: { ...process.env, FIREDOG_SUITE: path.join(__dirname, 'screenshots.test.js'), FIREDOG_WORKDIR: work, FIREDOG_RESULTS: path.join(ROOT, 'docs'), FIREDOG_PATH_PREPEND: path.join(ROOT, 'test/fixtures/bin'), FIREDOG_OFFSCREEN: '1' },
});
fs.rmSync(work, { recursive: true, force: true });
process.exit(r.status || 0);
