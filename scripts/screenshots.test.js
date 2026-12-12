'use strict';
// Used by `npm run screenshots` (through test/e2e/launch.js): composes a few representative screens and saves them to docs/screenshots.
module.exports = {
  width: 1600, height: 960,
  scope: {
    panes: [{ ctx: 'payments-east-1', ns: '_all', kind: 'pods' }, { ctx: 'payments-staging-east-1', ns: 'checkout', kind: 'deployments' }, { ctx: 'payments-east-1', ns: '_all', kind: 'httproutes.gateway.networking.k8s.io' }, { ctx: 'payments-dev-east-1', ns: '_all', kind: 'services' }],
    active: 0, nsByCtx: {}, usage: { 'payments-east-1': 12, 'payments-staging-east-1': 8, 'payments-dev-east-1': 3, 'payments-west-2': 2 },
    layout: { d: 'row', c: [{ d: 'col', c: [0, 2], s: [3, 2] }, { d: 'col', c: [1, 3], s: [2, 3] }], s: [1.15, 1] },
  },
  async run(t) {
    await t.waitFor(`APP.panes.length === 4 && APP.panes.every(p => p.items.length > 0)`, 30000);
    await t.ev(`APP.panes[0].tiles.add('bad'); APP.panes[0].tiles.add('warn'); APP.panes[0].renderHead(); APP.panes[0].render()`);
    await t.sleep(800); await t.screenshot('overview');

    // one pane: a pod's containers, keyboard-driven
    await t.ev(`(() => { while (APP.panes.length > 1) closePane(APP.panes.length - 1); })()`);
    await t.ev(`APP.panes[0].setContext('payments-staging-east-1'); APP.panes[0].setNs('checkout'); APP.panes[0].setKind('pods')`);
    await t.waitFor(`APP.panes[0].items.length === 10`, 15000);
    await t.ev(`APP.panes[0].sel = APP.panes[0].rows.findIndex(o => o.metadata.name === 'checkout-api-7d9f8b6c4-x2k9p'); APP.panes[0].render()`);
    await t.key('Enter'); await t.waitFor(`APP.panes[0].el.querySelectorAll('.ccard').length === 3`); await t.key('ArrowDown'); await t.key('ArrowDown'); await t.sleep(600); await t.screenshot('containers');

    // a shell inside the highlighted container
    await t.key('Enter'); await t.waitFor(`APP.panes[0].term && APP.panes[0].$('.tstat').textContent === 'connected'`, 15000); await t.sleep(800);
    await t.ev(`APP.panes[0].term.xt.input("clear; echo 'checkout-api  v1.4.2'; printf 'GET /healthz -> 200 OK\\\\n'; echo $((6*7)) workers ready\\r")`);
    await t.sleep(1500); await t.screenshot('shell');
  },
};
