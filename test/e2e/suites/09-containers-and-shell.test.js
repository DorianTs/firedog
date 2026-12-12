'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: 'checkout', kind: 'pods' }], active: 0, nsByCtx: {} },
  async run(t) {
    const P = `APP.panes[0]`;
    const C = () => t.ev(`JSON.stringify((() => { const p = ${P}, cards = [...p.el.querySelectorAll('.ccard')]; return { tab: p.drawer && p.drawer.tab, focus: p.drawerFocus, contSel: p.contSel, cards: cards.length, hl: cards.findIndex(c => c.classList.contains('sel')), names: cards.map(c => c.querySelector('.cname').textContent), kinds: cards.map(c => (c.querySelector('.ckind') || {}).textContent || 'main') }; })())`).then(JSON.parse);
    const buf = () => t.ev(`(() => { const b = ${P}.term.xt.buffer.active; let s = ''; for (let i = 0; i < b.length; i++) { const l = b.getLine(i); if (l) s += l.translateToString(true) + '\\n'; } return s; })()`);
    await t.loaded();
    await t.ev(`${P}.sel = ${P}.rows.findIndex(o => o.metadata.name === 'checkout-api-7d9f8b6c4-x2k9p'); ${P}.render()`);

    await t.test('Enter on a pod opens its containers with the first one highlighted', async () => {
      await t.key('Enter'); await t.waitFor(`${P}.el.querySelectorAll('.ccard').length === 3`); const c = await C();
      t.eq(c.tab, 'containers'); t.eq(c.kinds, ['init', 'main', 'main'], 'init container first, then the regular ones'); t.eq(c.names, ['migrate', 'app', 'sidecar']); t.ok(c.focus && c.hl === 0);
    });
    await t.test('↑ ↓ pick a container, the pod list does not move', async () => {
      const sel = await t.ev(`${P}.sel`); await t.key('ArrowDown'); t.eq((await C()).hl, 1); await t.key('ArrowDown'); await t.key('ArrowDown'); t.eq((await C()).hl, 2, 'clamped at the last container'); await t.key('ArrowUp'); t.eq((await C()).hl, 1);
      t.eq(await t.ev(`${P}.sel`), sel, 'the selected pod is unchanged');
    });
    await t.test('← closes the pane, → reopens it', async () => {
      await t.key('ArrowLeft'); t.eq((await C()).tab, null); await t.key('ArrowRight'); await t.waitFor(`${P}.el.querySelectorAll('.ccard').length === 3`); t.eq((await C()).focus, true);
    });
    await t.test('Enter on a container that is not running explains instead of opening a shell', async () => {
      await t.key('Enter'); await t.sleep(200); t.eq((await C()).tab, 'containers', 'no shell for the finished init container');
      t.ok(/not running/.test(await t.ev(`document.getElementById('toast').textContent`)), 'a toast says why');
    });
    await t.test('shell into a production container asks first; Esc cancels', async () => {
      await t.key('ArrowDown'); await t.key('Enter'); await t.waitFor(`!document.getElementById('modal').hidden`);
      t.eq(await t.ev(`document.querySelector('#modalCard h3').textContent`), 'Open a shell in PRODUCTION?'); t.eq(t.fakeLog().filter((l) => l.startsWith('exec')).length, 0, 'nothing has been started yet');
      await t.key('Escape'); await t.sleep(300); const c = await C(); t.eq(c.tab, 'containers', 'back on the containers'); t.ok(c.focus && c.hl === 1, 'with the container you picked still highlighted, so Enter retries');
    });
    await t.test('confirming opens a real terminal inside the container', async () => {
      await t.key('Enter'); await t.waitFor(`!document.getElementById('modal').hidden`); await t.key('ArrowRight'); await t.key('Enter');
      await t.waitFor(`${P}.term && ${P}.$('.tstat').textContent === 'connected'`, 15000, 'the shell to connect');
      await t.waitUntil(() => t.fakeLog().some((l) => l.startsWith('exec')), 10000, 'kubectl exec to be started');
      const exec = t.fakeLog().filter((l) => l.startsWith('exec')); t.eq(exec.length, 1); t.ok(/-n checkout -c app\b/.test(exec[0]), `kubectl exec targets container "app": ${exec[0]}`);
      await t.ev(`${P}.term.xt.input('echo MARK_$((6*7))\\r')`); await t.waitFor(`false || (() => { const b = ${P}.term.xt.buffer.active; for (let i = 0; i < b.length; i++) { const l = b.getLine(i); if (l && /MARK_42/.test(l.translateToString(true)) && !/echo/.test(l.translateToString(true))) return true; } return false; })()`, 8000, 'the command output');
    });
    await t.test('the terminal follows the pane size', async () => {
      await t.ev(`${P}.term.xt.input('stty size\\r')`); await t.sleep(800); const m = (await buf()).match(/(\d+) (\d+)\n/g); const dims = await t.ev(`${P}.term.xt.rows + ' ' + ${P}.term.xt.cols`);
      t.eq((m || []).slice(-1)[0].trim(), dims, 'the pty reports the same size as the terminal');
    });
    await t.test('keys typed in the terminal never trigger app shortcuts', async () => {
      const sel = await t.ev(`${P}.sel`);
      await t.ev(`(() => { const ta = ${P}.el.querySelector('.xterm-helper-textarea'); ta.focus(); ['j', 'j', 's', 'Escape'].forEach(k => ta.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))); })()`);
      t.eq(await t.ev(`${P}.sel`), sel); t.eq(await t.ev(`${P}.drawer.tab`), 'shell', 'Esc and s did not leave the terminal');
    });
    await t.test('Ctrl+D ends the shell and returns to the same container', async () => {
      await t.ev(`${P}.term.xt.input('\\x04')`); await t.waitFor(`${P}.drawer && ${P}.drawer.tab === 'containers'`, 10000, 'return to the containers');
      const c = await C(); t.eq(c.hl, 1, 'the container you were in is highlighted'); t.ok(c.focus); t.eq(await t.ev(`${P}.term`), null);
    });
    await t.test('closing the pane kills the shell process', async () => {
      await t.key('Enter'); await t.waitFor(`${P}.term && ${P}.$('.tstat').textContent === 'connected'`, 15000); t.eq(await t.ev(`!document.getElementById('modal').hidden`), false, 'no second confirmation for the same pod');
      await t.waitUntil(() => t.fakePids().length >= 2, 10000, 'the second session to start'); const pid = t.fakePids().slice(-1)[0]; t.ok(t.alive(pid), 'the session is running');
      await t.ev(`${P}.closeDrawer()`); let dead = false; for (let i = 0; i < 30 && !dead; i++) { await t.sleep(100); dead = !t.alive(pid); } t.ok(dead, 'the process is gone');
    });
    await t.test('logs of a chosen container follow live output and stop following when you scroll up', async () => {
      await t.key('l'); await t.waitFor(`${P}.drawer && ${P}.drawer.tab === 'logs' && ${P}.logBuf.length > 50`, 10000); t.eq(await t.ev(`${P}.logFollow`), true);
      await t.key('ArrowUp'); t.eq(await t.ev(`${P}.logFollow`), false, 'scrolling up stops auto-follow'); await t.key('End'); t.eq(await t.ev(`${P}.logFollow`), true, 'End resumes it');
      await t.waitFor(`${P}.$('.dbody').innerHTML.includes('l-err')`, 5000, 'error lines to be highlighted');
    });
  },
};
