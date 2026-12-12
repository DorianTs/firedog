'use strict';
module.exports = {
  scope: { panes: [{ ctx: 'payments-east-1', ns: '_all', kind: 'pods' }], active: 0, nsByCtx: {}, usage: { 'payments-west-2': 5, 'orders-east-1': 3, minikube: 1 } },
  async run(t) {
    await t.test('starts on the saved cluster and loads its pods', async () => {
      await t.loaded();
      const s = JSON.parse(await t.ev(`JSON.stringify({ctx: APP.panes[0].ctx, kind: APP.panes[0].kind, items: APP.panes[0].items.length, tag: APP.panes[0].$('.envtag').textContent, cls: APP.panes[0].el.className})`));
      t.eq(s.ctx, 'payments-east-1'); t.eq(s.kind, 'pods'); t.eq(s.items, 171, 'pod count from the fixture');
      t.eq(s.tag, 'PROD', 'a "<name>-<region>" cluster is production'); t.ok(/env-prod/.test(s.cls), 'pane is styled as production');
    });

    await t.test('menu shortcuts are registered', async () => {
      const acc = { 'pane-new': 'CmdOrCtrl+D', 'pane-new-below': 'Shift+CmdOrCtrl+D', 'pane-close': 'CmdOrCtrl+W', 'pane-link': 'Shift+CmdOrCtrl+A', 'pane-next': 'CmdOrCtrl+]', 'pane-prev': 'CmdOrCtrl+[' };
      for (const [id, a] of Object.entries(acc)) t.eq(t.menuAccelerator(id), a, `accelerator of ${id}`);
    });

    await t.test('sidebar lists clusters most-used first', async () => {
      const order = JSON.parse(await t.ev(`JSON.stringify([...document.querySelectorAll('.ctx .t')].map(e => e.textContent))`));
      t.eq(order.slice(0, 4), ['payments-west-2', 'orders-east-1', 'minikube', 'payments-east-1'], 'usage 5, 3, 1, 1 (ties alphabetical)');
      t.eq(order.length, 8, 'all contexts listed');
    });

    await t.test('environment follows the naming convention', async () => {
      const env = JSON.parse(await t.ev(`JSON.stringify(Object.fromEntries(APP.contexts.map(c => [c, envOf(c)])))`));
      t.eq(env, {
        'broken-east-1': 'prod', minikube: 'dev', 'orders-east-1': 'prod', 'payments-dev-east-1': 'dev', 'payments-east-1': 'prod',
        'payments-staging-east-1': 'stg', 'payments-west-2': 'prod', 'legacy-production-main': 'prod',
      });
    });

    await t.test('dots are coloured by environment, also for the active cluster', async () => {
      const dot = (c) => t.ev(`getComputedStyle([...document.querySelectorAll('.ctx')].find(e => e.dataset.c === '${c}').querySelector('.dot')).backgroundColor`);
      t.eq(await dot('payments-east-1'), 'rgb(255, 59, 48)', 'production is red even while selected');
      t.eq(await dot('payments-staging-east-1'), 'rgb(255, 194, 71)', 'staging is amber');
      t.eq(await dot('minikube'), 'rgb(201, 138, 91)', 'dev is tan');
      t.eq(await t.ev(`[...document.querySelectorAll('#ctxLegend span')].map(e => e.textContent).join(',')`), 'production,staging,dev,other');
    });

    await t.test('branding shows the logo and the name', async () => {
      t.eq(await t.ev(`document.title`), 'Firedog');
      t.eq(await t.ev(`document.querySelector('.brand b').textContent`), 'Firedog');
      t.ok(await t.ev(`(() => { const i = document.querySelector('.brand .logo'); return i.complete && i.naturalWidth > 0 })()`), 'logo image loaded');
    });

    await t.test('cluster and namespace in the pane header are large', async () => {
      t.eq(await t.ev(`getComputedStyle(APP.panes[0].$('.pctx')).fontSize`), '18px');
      t.eq(await t.ev(`getComputedStyle(APP.panes[0].$('.ns')).fontSize`), '14px');
    });

    await t.test('an unreachable cluster explains what to do', async () => {
      await t.ev(`APP.panes[0].setContext('broken-east-1')`);
      await t.waitFor(`APP.panes[0].error`, 15000, 'the error to appear');
      const msg = await t.ev(`APP.panes[0].$('.empty').textContent`);
      t.ok(/Could not reach broken-east-1/.test(msg), 'names the cluster'); t.ok(/credentials look expired or missing/.test(msg), 'explains expired credentials');
      t.ok(!/memcache/.test(msg), 'klog noise is filtered out');
    });

    await t.test('settings are saved immediately (and survive a hard quit)', async () => {
      await t.ev(`APP.panes[0].setContext('payments-west-2')`); await t.sleep(300);
      const sc = t.scopeFile();
      t.eq(sc.panes[0].ctx, 'payments-west-2'); t.ok(sc.usage['payments-west-2'] >= 6, 'usage count increased when the cluster was opened');
    });
  },
};
