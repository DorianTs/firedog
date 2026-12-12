#!/usr/bin/env node
'use strict';
/*
 * Render a screen of the real app, against the fake cluster data, into a PNG. No window appears on screen,
 * so an agent (or a person) can check how a UI change looks.
 *
 *   npm run snap -- --kind=pods --ns=checkout --keys=Enter,ArrowDown --out=/tmp/snap.png
 *
 *   --ctx=payments-east-1   cluster from the fake data (payments-east-1, payments-staging-east-1, payments-dev-east-1, orders-east-1 ...)
 *   --ns=checkout           namespace (or _all)
 *   --kind=pods             resource id: pods, deployments, services, secrets, httproutes.gateway.networking.k8s.io ...
 *   --jump=httproute        same as typing ":httproute" in the command bar (overrides --kind)
 *   --keys=Enter,ArrowDown  keys pressed after load; "ctrl+d", "shift+G"; "menu:pane-new" runs a menu item (see main.js)
 *   --width=1500 --height=900 --out=test-results/snap.png
 */
const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const ROOT = path.resolve(__dirname, '..');
const cfg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || 'true']; }));
const out = path.resolve(cfg.out || path.join(ROOT, 'test-results', 'snap.png'));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'firedog-snap-'));
const results = path.join(work, 'results');
const r = spawnSync(require('electron'), [path.join(ROOT, 'test/e2e/launch.js')], {
  stdio: 'inherit', cwd: ROOT,
  env: { ...process.env, FIREDOG_SUITE: path.join(__dirname, 'snap.test.js'), FIREDOG_WORKDIR: path.join(work, 'work'), FIREDOG_RESULTS: results, FIREDOG_PATH_PREPEND: path.join(ROOT, 'test/fixtures/bin'), FIREDOG_SNAP: JSON.stringify(cfg) },
});
const shot = path.join(results, 'snap', 'snap.png');
if (r.status === 0 && fs.existsSync(shot)) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.copyFileSync(shot, out); console.log(`snapshot written to ${out}`); }
else console.error('snapshot failed (see output above)');
fs.rmSync(work, { recursive: true, force: true });
process.exit(r.status || (fs.existsSync(out) ? 0 : 1));
