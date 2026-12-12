'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: '_all', kind: 'pods' }], active: 0, nsByCtx: {} },
  async run(t) {
    const P = `APP.panes[0]`;
    const hints = (q) => t.ev(`JSON.stringify((() => { openBar(':'); cmd.value = ${JSON.stringify(q)}; hintSel = 0; updHints(); const l = hintList.map(h => h.label); closeBar(true); return l; })())`).then(JSON.parse);
    await t.loaded();

    await t.test(':ns ranks Namespaces first (not DaemonSets)', async () => {
      const h = await hints(':ns'); t.ok(/^ns\s+Namespaces/.test(h[0]), `first hint was "${h[0]}"`);
      t.ok(!h.some((x) => /DaemonSets/.test(x)), 'no substring matches');
    });
    await t.test('aliases resolve to exactly the right resource', async () => {
      t.ok(/Pods$/.test((await hints(':po'))[0])); t.eq((await hints(':po')).length, 1);
      t.ok(/Deployments/.test((await hints(':deploy'))[0])); t.ok(/HTTPRoutes/.test((await hints(':httproute'))[0]));
      t.ok(/SecurityPolicies/.test((await hints(':sp'))[0]));
    });
    await t.test(':ctx and :context open the context switcher', async () => {
      for (const c of [':ctx', ':context']) t.ok((await hints(c)).some((x) => /context <name>/.test(x)), `${c} offers the switcher`);
      const l = await hints(':context pay'); t.eq(l.length, 4, 'filters by text'); t.ok(l.every((x) => x.startsWith('context payments-')));
    });
    await t.test('picking a cluster from the bar switches the pane and is remembered', async () => {
      await t.ev(`openBar(':'); cmd.value = ':context payments-staging'; hintSel = 0; updHints(); cmd.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
      await t.waitFor(`${P}.ctx === 'payments-staging-east-1'`); await t.loaded();
      t.eq(t.scopeFile().panes[0].ctx, 'payments-staging-east-1');
      t.ok(/STAGING/.test(await t.ev(`${P}.$('.envtag').textContent`)), 'the pane now shows STAGING');
    });
    await t.test('a resource jump does not open a row', async () => {
      await t.ev(`openBar(':'); cmd.value = ':deploy'; hintSel = 0; updHints(); cmd.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
      await t.waitFor(`${P}.kind === 'deployments' && ${P}.items.length > 0`); await t.sleep(300);
      t.eq(await t.ev(`!!${P}.drawer`), false, 'no side pane opened by the same Enter key');
    });
    await t.test('Enter on a namespace drills into its pods', async () => {
      await t.ev(`${P}.setKind('namespaces')`); await t.waitFor(`${P}.items.length === 6`);
      await t.ev(`${P}.sel = ${P}.rows.findIndex(o => o.metadata.name === 'checkout'); ${P}.render()`); await t.key('Enter');
      await t.waitFor(`${P}.kind === 'pods' && ${P}.ns === 'checkout' && ${P}.items.length === 10`, 10000, 'checkout pods');
    });
    await t.test('help lists the shortcuts', async () => {
      await t.key('?'); const txt = await t.ev(`document.getElementById('modalCard').textContent`);
      for (const k of [':context', 'new pane', 'link', 'decode a secret', 'side pane']) t.ok(txt.toLowerCase().includes(k.toLowerCase()), `help mentions "${k}"`);
      await t.key('Escape');
    });
  },
};
