'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: 'checkout', kind: 'pods' }, { ctx: 'payments-staging-east-1', ns: '_all', kind: 'pods' }, { ctx: 'orders-east-1', ns: '_all', kind: 'pods' }], active: 0, nsByCtx: {} },
  width: 1700,
  async run(t) {
    const kinds = () => t.ev(`JSON.stringify(APP.panes.map(p => p.kind.split('.')[0]))`).then(JSON.parse);
    const jump = (q) => t.ev(`(async () => { openBar(':'); cmd.value = ':${q}'; hintSel = 0; updHints(); const label = hintList[0] && hintList[0].label; cmd.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 300)); return label; })()`);
    await t.waitFor(`APP.panes.length === 3 && APP.panes.every(p => p.items.length > 0)`, 30000);
    await t.waitFor(`APP.crds['orders-east-1'] && APP.crds['orders-east-1'].ids && APP.crds['payments-staging-east-1'] && APP.crds['payments-staging-east-1'].ids`, 20000, 'CRD discovery');

    await t.test('without linking a jump only changes the active pane', async () => {
      await jump('svc'); t.eq(await kinds(), ['services', 'pods', 'pods']); await t.ev(`APP.panes[0].setKind('pods')`);
    });
    await t.test('⇧⌘A links all panes and marks each of them', async () => {
      t.menu('pane-link'); await t.sleep(300);
      t.eq(await t.ev(`JSON.stringify(APP.panes.map(p => p.el.classList.contains('linked')))`), '[true,true,true]'); t.eq(await t.ev(`document.getElementById('linkBtn').textContent`), '⛓ Linked');
      t.ok(await t.ev(`APP.panes.every(p => getComputedStyle(p.$('.linkmark')).display !== 'none')`), 'every header shows the chain mark');
    });
    await t.test('a resource jump applies to every linked pane', async () => {
      const label = await jump('deploy'); t.ok(/→ all panes/.test(label), `the hint says so: ${label}`); t.eq(await kinds(), ['deployments', 'deployments', 'deployments']);
    });
    await t.test('panes whose cluster lacks the resource are skipped with a notice', async () => {
      await jump('httproute'); t.eq(await kinds(), ['httproutes', 'httproutes', 'deployments'], 'the cluster without Gateway API stays put');
      t.ok(/HTTPRoutes isn't installed in pane 3/.test(await t.ev(`document.getElementById('toast').textContent`)));
    });
    await t.test('only the resource is shared: cluster, namespace and filters stay per pane', async () => {
      await jump('po'); await t.sleep(500);
      await t.ev(`APP.panes[0].setNs('payments'); APP.panes[1].setContext('payments-west-2'); APP.panes[2].filter = 'checkout'; APP.panes[2].renderHead()`); await t.sleep(300);
      t.eq(await t.ev(`JSON.stringify(APP.panes.map(p => [p.ctx, p.ns, p.filter]))`), JSON.stringify([['payments-east-1', 'payments', ''], ['payments-west-2', '_all', ''], ['orders-east-1', '_all', 'checkout']]));
    });
    await t.test('a new pane joins the link', async () => {
      t.menu('pane-new'); await t.waitFor(`APP.panes.length === 4`); t.eq(await t.ev(`APP.panes[APP.active].el.classList.contains('linked')`), true);
    });
    await t.test('⇧⌘A again unlinks, and jumps are local again', async () => {
      t.menu('pane-link'); await t.sleep(200); t.eq(await t.ev(`APP.panes.some(p => p.el.classList.contains('linked'))`), false); await jump('cm');
      const k = await kinds(); t.eq(k.filter((x) => x === 'configmaps').length, 1, 'only the active pane changed');
    });
    await t.test('closing down to one pane unlinks automatically; linking one pane explains', async () => {
      t.menu('pane-link'); for (let i = 0; i < 3; i++) { t.menu('pane-close'); await t.sleep(250); }
      t.eq(await t.ev(`[APP.panes.length, APP.linked]`), [1, false]); t.menu('pane-link'); t.eq(await t.ev(`APP.linked`), false); t.ok(/second pane first/.test(await t.ev(`document.getElementById('toast').textContent`)));
    });
  },
};
