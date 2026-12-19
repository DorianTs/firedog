'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-staging-east-1', ns: 'checkout', kind: 'deployments' }], active: 0, nsByCtx: {} },
  async run(t) {
    const P = `APP.panes[0]`;
    const S = () => t.ev(`JSON.stringify((() => { const p = ${P}, b = p.$('.dbody'); return { sel: p.sel, tab: p.drawer && p.drawer.tab, pod: p.drawer && p.drawer.name, focus: p.drawerFocus, focusClass: p.$('.drawer').classList.contains('focus'), scroll: Math.round(b.scrollTop), max: Math.round(b.scrollHeight - b.clientHeight) }; })())`).then(JSON.parse);
    const loadedBody = () => t.waitFor(`${P}.$('.dbody').textContent.length > 50 && !/^Loading/.test(${P}.$('.dbody').textContent)`, 15000, 'the document to load');
    await t.loaded();

    await t.test('Enter opens Describe first and moves inside the side pane', async () => {
      await t.key('Enter'); await loadedBody(); const s = await S();
      t.eq(s.tab, 'describe', 'describe, not yaml, is the first view'); t.ok(s.focus && s.focusClass, 'the pane has the keyboard');
      t.eq(await t.ev(`[...${P}.el.querySelectorAll('.dtabs button')].map(b => b.textContent).join()`), 'describe,yaml,logs,related', 'describe comes before yaml; workloads also get merged logs');
    });
    await t.test('arrow keys scroll the document and never jump between resources', async () => {
      const a = await S(); t.ok(a.max > 200, 'the document is long enough to scroll');
      for (let i = 0; i < 3; i++) await t.key('ArrowDown'); const d = await S(); t.ok(d.scroll > a.scroll, 'down scrolls'); t.eq(d.sel, a.sel, 'the selected resource did not change'); t.eq(d.pod, a.pod);
      await t.key('ArrowUp'); t.ok((await S()).scroll < d.scroll, 'up scrolls back');
      await t.key('j'); await t.key('j'); const j = (await S()).scroll; await t.key('k'); t.ok((await S()).scroll < j, 'j and k scroll too');
    });
    await t.test('page, home/end and gg/G jump around the document', async () => {
      await t.key('PageDown'); t.ok((await S()).scroll > 200, 'PageDown');
      await t.key('End'); let s = await S(); t.ok(s.scroll >= s.max - 1, 'End = bottom'); await t.key('Home'); t.eq((await S()).scroll, 0, 'Home = top');
      await t.key('G'); s = await S(); t.ok(s.scroll >= s.max - 1, 'G = bottom'); await t.key('g'); await t.key('g'); t.eq((await S()).scroll, 0, 'gg = top');
    });
    await t.test('← closes the pane and returns to the list; ↑↓ browse resources; → reopens', async () => {
      await t.key('ArrowLeft'); let s = await S(); t.eq(s.tab, null, 'closed'); t.eq(s.focus, false);
      await t.key('ArrowDown'); s = await S(); t.eq(s.sel, 1, 'arrows move between resources again'); t.eq(s.tab, null, 'without opening anything');
      await t.key('ArrowRight'); await loadedBody(); s = await S(); t.eq(s.tab, 'describe'); t.ok(s.focus, '→ opens the pane and steps inside'); t.eq(s.sel, 1);
      await t.key('ArrowDown'); t.eq((await S()).sel, 1, 'inside again: arrows scroll, selection stays');
    });
    await t.test('y / d switch the view and keep the focus inside', async () => {
      await t.key('y'); await t.waitFor(`${P}.drawer.tab === 'yaml' && ${P}.$('.dbody').textContent.includes('metadata')`); t.eq((await S()).focus, true);
      await t.key('d'); await loadedBody(); t.eq((await S()).tab, 'describe');
    });
    await t.test('find: / opens it, Esc closes only the find bar and scrolling keeps working', async () => {
      await t.key('/'); t.eq(await t.ev(`!${P}.$('.dfind').hidden`), true, 'the find bar opened');
      await t.ev(`${P}.$('.fq').value = 'Detail line 042'; ${P}.$('.fq').dispatchEvent(new Event('input'))`); t.eq(await t.ev(`${P}.find.total`), 1, 'one match');
      await t.ev(`${P}.$('.fq').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`); await t.sleep(200);
      t.eq(await t.ev(`${P}.$('.dfind').hidden`), true); t.ok(await t.ev(`!!${P}.drawer`), 'the pane stays open'); const before = (await S()).scroll; await t.key('ArrowDown'); t.ok((await S()).scroll > before, 'arrows still scroll');
    });
    await t.test('find counts matches and matches across syntax highlighting', async () => {
      await t.key('y'); await t.waitFor(`${P}.$('.dbody').textContent.includes('metadata')`);
      await t.key('/'); const set = (q) => t.ev(`${P}.$('.fq').value = ${JSON.stringify(q)}; ${P}.$('.fq').dispatchEvent(new Event('input')); ${P}.find.total`);
      const name = await set('name'); const manual = await t.ev(`(${P}.$('.dbody').textContent.match(/name/gi) || []).length`); t.eq(name, manual, 'match count equals an independent count'); t.ok(name > 0);
      t.ok((await set('metadata:')) >= 1, 'a key plus its colon spans two highlighted spans'); t.eq(await t.ev(`${P}.$('.fcount').textContent`).then((x) => /^1\/\d+$/.test(x)), true, 'counter reads 1/N');
      await t.ev(`${P}.$('.frx').click()`); await set('('); t.eq(await t.ev(`${P}.$('.fq').classList.contains('bad')`), true, 'an invalid regex is flagged');
      await t.ev(`${P}.$('.frx').click()`); await t.ev(`${P}.$('.fq').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`); await t.sleep(150);
    });
    await t.test('Esc closes the pane', async () => { await t.key('Escape'); t.eq((await S()).tab, null); });
    await t.test('clicking a row keeps browsing (the pane follows); clicking inside the pane focuses it', async () => {
      await t.ev(`${P}.$('tbody tr:nth-child(1) td').click()`); await loadedBody(); let s = await S(); t.eq(s.focus, false, 'a click in the list leaves the list focused');
      await t.key('ArrowDown'); await t.waitFor(`${P}.drawer && ${P}.drawer.name !== ${JSON.stringify(s.pod)}`); t.eq((await S()).sel, 1, 'the arrow moved to the next resource and the pane followed');
      await t.ev(`${P}.$('.dbody').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`); await t.key('ArrowDown'); s = await S(); t.eq(s.focus, true); t.eq(s.sel, 1, 'now the arrow scrolls instead');
    });
    await t.test('← → inside the pane move between the tabs at once, even while the current one is still loading', async () => {
      await t.ev(`${P}.closeDrawer()`); await t.key('Enter'); await t.waitFor(`${P}.drawer && ${P}.drawerFocus`);
      const tab = () => t.ev(`${P}.drawer && ${P}.drawer.tab`);
      await t.key('ArrowRight'); await t.key('ArrowRight'); await t.key('ArrowRight'); // three presses in a row, without waiting for anything to load
      t.eq(await tab(), 'related', 'describe → yaml → logs → related');
      await t.waitFor(`${P}.rel && ${P}.rel.data`, 15000, 'the related tab'); t.ok(!/Detail line/.test(await t.ev(`${P}.$('.drel').textContent`)), 'a describe that finished late did not paint over it');
      await t.key('ArrowRight'); t.eq(await tab(), 'related', 'nothing after the last tab');
      await t.key('ArrowLeft'); t.eq(await tab(), 'logs'); await t.key('ArrowLeft'); await t.key('ArrowLeft'); t.eq(await tab(), 'describe');
      await t.key('ArrowLeft'); t.eq(await t.ev(`${P}.drawer`), null, '← before the first tab goes back to the list');
    });
    await t.test('s in the logs view stops following and follows again, like k9s', async () => {
      await t.key('Enter'); await t.waitFor(`${P}.drawer && ${P}.drawerFocus`); await t.key('ArrowRight'); await t.key('ArrowRight'); await t.waitFor(`${P}.drawer.tab === 'logs' && ${P}.$('.lgF')`, 10000, 'the logs tab');
      const on = () => t.ev(`${P}.logFollow`); const was = await on();
      await t.key('s'); t.eq(await on(), !was, 's flips following'); t.eq(await t.ev(`${P}.$('.lgF').classList.contains('on')`), !was, 'and the button shows it');
      await t.key('s'); t.eq(await on(), was, 's again flips it back');
      await t.ev(`${P}.setDrawerFocus(false)`); await t.key('s'); t.eq(await on(), !was, 'it also works while the list has the focus');
      t.eq(await t.ev(`${P}.drawer.tab`), 'logs', 'and it never opened a shell or a scale dialog'); t.eq(await t.ev(`!document.getElementById('modal').hidden`), false);
      await t.ev(`${P}.closeDrawer()`);
    });
  },
};
