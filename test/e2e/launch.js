'use strict';
/*
 * Runs ONE e2e suite inside Electron (launched by test/e2e/run.js).
 * The real app (main.js) starts with an isolated settings folder and a fake kubectl / claude on PATH;
 * the suite then drives the real window through executeJavaScript, key events and the real application menu.
 */
const { app, BrowserWindow, Menu } = require('electron');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const suiteFile = process.env.FIREDOG_SUITE;
const work = process.env.FIREDOG_WORKDIR;
const outDir = process.env.FIREDOG_RESULTS || path.join(ROOT, 'test-results');
const suite = require(suiteFile);
const suiteName = path.basename(suiteFile).replace(/\.test\.js$/, '');

const userData = path.join(work, 'userData'), appData = path.join(work, 'appData');
fs.mkdirSync(userData, { recursive: true }); fs.mkdirSync(appData, { recursive: true });
app.setPath('userData', userData); app.setPath('appData', appData);
process.env.FIREDOG_FAKE_LOG = path.join(work, 'fake.log');
if (suite.scope && !fs.existsSync(path.join(userData, 'scope.json'))) fs.writeFileSync(path.join(userData, 'scope.json'), JSON.stringify(suite.scope));
if (suite.oldAppScope) { fs.mkdirSync(path.join(appData, 'ember'), { recursive: true }); fs.writeFileSync(path.join(appData, 'ember', 'scope.json'), JSON.stringify(suite.oldAppScope)); }
// Never disturb whoever is at the keyboard: no Dock icon, never activated, and the window is created hidden (FIREDOG_E2E_SHOW=1 to watch).
if (process.platform === 'darwin') { app.setActivationPolicy('accessory'); if (app.dock) app.dock.hide(); }
if (!process.env.FIREDOG_E2E_SHOW) process.env.FIREDOG_HIDE_WINDOW = '1';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stable = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x)); // key-order independent
const results = [];
const consoleErrors = [];

app.whenReady().then(async () => {
  require(path.join(ROOT, 'main.js'));
  let win;
  for (let i = 0; i < 100 && !(win = BrowserWindow.getAllWindows()[0]); i++) await sleep(100);
  if (!win) { console.log('not ok - the app window never opened'); return app.exit(1); }
  win.setSize(suite.width || 1500, suite.height || 900);
  win.webContents.setBackgroundThrottling(false); // a covered window must not slow timers down and make tests flaky
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) consoleErrors.push(`${e.message || ''} (${path.basename(e.sourceId || '')}:${e.lineNumber})`); });

  const fail = (name, msg) => { results.push({ name, ok: false, msg }); console.log(`not ok - ${name}${msg ? ': ' + msg : ''}`); };
  const pass = (name) => { results.push({ name, ok: true }); console.log(`ok - ${name}`); };
  let current = '(setup)';

  const t = {
    win, sleep, userData, appData, work, suiteName,
    ev: (js) => win.webContents.executeJavaScript(js),
    async key(k, mods = {}, target = 'document') {
      const init = JSON.stringify({ key: k, bubbles: true, cancelable: true, ...mods });
      await t.ev(`${target}.dispatchEvent(new KeyboardEvent('keydown', ${init}))`);
    },
    menu(id) { const item = Menu.getApplicationMenu().getMenuItemById(id); if (!item) throw new Error(`no menu item ${id}`); item.click(); },
    menuAccelerator: (id) => Menu.getApplicationMenu().getMenuItemById(id)?.accelerator,
    async waitFor(expr, ms = 20000, what = expr) {
      const end = Date.now() + ms;
      while (Date.now() < end) { try { if (await t.ev(`!!(${expr})`)) return true; } catch { /* page busy */ } await sleep(100); }
      throw new Error(`timed out waiting for: ${what}`);
    },
    async waitUntil(fn, ms = 10000, what = 'condition') { // like waitFor, but for a predicate evaluated in this (main) process
      const end = Date.now() + ms;
      while (Date.now() < end) { if (await fn()) return true; await sleep(100); }
      throw new Error(`timed out waiting for: ${what}`);
    },
    loaded: (i = 0) => t.waitFor(`APP.panes[${i}] && APP.panes[${i}].items.length > 0`, 30000, `pane ${i + 1} to load`),
    async screenshot(name) { fs.mkdirSync(path.join(outDir, suiteName), { recursive: true }); fs.writeFileSync(path.join(outDir, suiteName, `${name}.png`), (await win.webContents.capturePage()).toPNG()); },
    fakeLog: () => (fs.existsSync(process.env.FIREDOG_FAKE_LOG) ? fs.readFileSync(process.env.FIREDOG_FAKE_LOG, 'utf8').trim().split('\n').filter(Boolean) : []),
    fakePids: () => (fs.existsSync(process.env.FIREDOG_FAKE_LOG + '.pids') ? fs.readFileSync(process.env.FIREDOG_FAKE_LOG + '.pids', 'utf8').trim().split('\n').filter(Boolean).map(Number) : []),
    claudeLog: () => (fs.existsSync(process.env.FIREDOG_FAKE_LOG + '.claude') ? fs.readFileSync(process.env.FIREDOG_FAKE_LOG + '.claude', 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []),
    scopeFile: () => JSON.parse(fs.readFileSync(path.join(userData, 'scope.json'), 'utf8')),
    alive: (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } },
    // soft assertions: record the failure and keep going, so one run reports everything that is wrong
    ok(cond, msg) { if (!cond) fail(current, msg || 'assertion failed'); return !!cond; },
    eq(actual, expected, msg) { const a = stable(actual), e = stable(expected); if (a !== e) fail(current, `${msg || 'values differ'}: expected ${e}, got ${a}`); return a === e; },
    async test(name, fn) {
      current = name; const before = results.filter((r) => !r.ok).length;
      try { await fn(); } catch (e) { fail(name, e.message); try { await t.screenshot(`FAILED-${name.replace(/\W+/g, '_').slice(0, 40)}`); } catch { /* ignore */ } }
      if (results.filter((r) => !r.ok).length === before) pass(name);
    },
  };

  try { await suite.run(t); } catch (e) { fail(current, `suite crashed: ${e.stack || e.message}`); }
  current = 'no unexpected console errors';
  const unexpected = consoleErrors.filter((m) => !(suite.allowConsoleErrors || []).some((a) => m.includes(a)));
  if (unexpected.length) fail(current, unexpected.slice(0, 3).join(' | ')); else pass(current);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`# ${suiteName}: ${results.length - failed} passed, ${failed} failed`);
  app.exit(failed ? 1 : 0);
});
setTimeout(() => { console.log('not ok - suite timed out'); app.exit(1); }, (Number(process.env.FIREDOG_SUITE_TIMEOUT) || 150) * 1000);
